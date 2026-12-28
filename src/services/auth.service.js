import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getFirestore } from '../config/firebase.js';
import { getRedisClient } from '../config/redis.js';
import { env } from '../config/env.js';
import { Errors } from '../utils/appError.js';
import { generateAccountGuid } from '../utils/guid.js';
import { redisKeys } from './cache.service.js';

const ACCOUNTS_COLLECTION = 'accounts';
const USERS_COLLECTION = 'users';
const MAX_GUID_RETRIES = 5;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueAccessToken(user) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    {
      sub: user.userId,
      accountGuid: user.accountGuid,
      role: user.role,
      jti,
    },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessTtl }
  );
}

async function issueRefreshToken(user) {
  const redis = getRedisClient();
  const rawToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashToken(rawToken);
  const payload = JSON.stringify({
    userId: user.userId,
    accountGuid: user.accountGuid,
    role: user.role,
    email: user.email,
  });

  await redis.set(redisKeys.refreshToken(tokenHash), payload, 'EX', env.jwt.refreshTtlSeconds);
  return rawToken;
}

async function createUniqueAccount(db, ownerUserId, displayName) {
  for (let attempt = 0; attempt < MAX_GUID_RETRIES; attempt += 1) {
    const accountGuid = generateAccountGuid();
    const accountRef = db.collection(ACCOUNTS_COLLECTION).doc(accountGuid);
    try {
      await accountRef.create({
        accountGuid,
        displayName,
        ownerUserId,
        status: 'active',
        createdAt: new Date().toISOString(),
      });
      return accountGuid;
    } catch (err) {
      if (err?.code === 6 || /ALREADY_EXISTS/i.test(err?.message || '')) {
        continue;
      }
      throw err;
    }
  }
  throw Errors.internal('Failed to allocate a unique 16-character account GUID');
}

/**
 * Registers a new CMS user and allocates a unique 16-character account GUID.
 * @param {{ email: string, password: string, displayName: string }} input
 */
export async function registerAccount({ email, password, displayName }) {
  const db = getFirestore();
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await db
    .collection(USERS_COLLECTION)
    .where('email', '==', normalizedEmail)
    .limit(1)
    .get();

  if (!existing.empty) {
    throw Errors.conflict('An account with this email already exists');
  }

  const userId = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(password, 12);
  const accountGuid = await createUniqueAccount(db, userId, displayName);

  const userDoc = {
    userId,
    accountGuid,
    email: normalizedEmail,
    displayName,
    passwordHash,
    role: 'owner',
    createdAt: new Date().toISOString(),
  };

  await db.collection(USERS_COLLECTION).doc(userId).set(userDoc);

  const redis = getRedisClient();
  await redis.set(
    redisKeys.accountLookup(accountGuid),
    JSON.stringify({ accountGuid, displayName, status: 'active' }),
    'EX',
    3600
  );

  const accessToken = issueAccessToken(userDoc);
  const refreshToken = await issueRefreshToken(userDoc);

  return {
    accountGuid,
    user: { userId, email: normalizedEmail, displayName, role: 'owner' },
    accessToken,
    refreshToken,
  };
}

/**
 * Authenticates an existing user and issues access + refresh tokens.
 * @param {{ email: string, password: string }} input
 */
export async function loginUser({ email, password }) {
  const db = getFirestore();
  const normalizedEmail = email.toLowerCase().trim();

  const snapshot = await db
    .collection(USERS_COLLECTION)
    .where('email', '==', normalizedEmail)
    .limit(1)
    .get();

  if (snapshot.empty) {
    throw Errors.unauthorized('Invalid email or password');
  }

  const user = snapshot.docs[0].data();
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw Errors.unauthorized('Invalid email or password');
  }

  const accessToken = issueAccessToken(user);
  const refreshToken = await issueRefreshToken(user);

  return {
    accountGuid: user.accountGuid,
    user: {
      userId: user.userId,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
    },
    accessToken,
    refreshToken,
  };
}

/**
 * Rotates a Redis-backed refresh token and returns a fresh token pair.
 * @param {string} refreshToken
 */
export async function rotateRefreshToken(refreshToken) {
  const redis = getRedisClient();
  const key = redisKeys.refreshToken(hashToken(refreshToken));
  const raw = await redis.get(key);
  if (!raw) {
    throw Errors.unauthorized('Refresh token is invalid or expired');
  }

  await redis.del(key);
  const session = JSON.parse(raw);

  return {
    accountGuid: session.accountGuid,
    accessToken: issueAccessToken(session),
    refreshToken: await issueRefreshToken(session),
  };
}

/**
 * Revokes a refresh token and optionally blacklists the current access JWT.
 * @param {string} refreshToken
 * @param {{ jti?: string, exp?: number } | null} [accessClaims]
 */
export async function logoutUser(refreshToken, accessClaims = null) {
  const redis = getRedisClient();
  await redis.del(redisKeys.refreshToken(hashToken(refreshToken)));

  if (accessClaims?.jti && accessClaims?.exp) {
    const remaining = Math.max(1, accessClaims.exp - Math.floor(Date.now() / 1000));
    await redis.set(redisKeys.revokedJwt(accessClaims.jti), '1', 'EX', remaining);
  }

  return { loggedOut: true };
}
