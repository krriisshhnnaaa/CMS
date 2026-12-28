import crypto from 'node:crypto';
import { getFirestore } from '../config/firebase.js';
import { getRedisClient } from '../config/redis.js';
import { Errors } from '../utils/appError.js';
import { redisKeys } from './cache.service.js';

const WEBSITES_COLLECTION = 'websites';

function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function generateApiKey(prefix) {
  return `${prefix}_${crypto.randomBytes(24).toString('base64url')}`;
}

/**
 * Registers a new website under an account and issues scoped read/write API keys.
 * @param {string} accountGuid
 * @param {{ name: string, domains: string[], allowedOrigins: string[] }} payload
 */
export async function createWebsite(accountGuid, { name, domains, allowedOrigins }) {
  const db = getFirestore();
  const websiteId = `web_${crypto.randomBytes(8).toString('hex')}`;
  const readKey = generateApiKey('cms_read');
  const writeKey = generateApiKey('cms_write');
  const readKeyHash = hashApiKey(readKey);
  const writeKeyHash = hashApiKey(writeKey);
  const now = new Date().toISOString();

  const websiteRecord = {
    websiteId,
    accountGuid,
    name,
    domains,
    allowedOrigins,
    readKeyHash,
    writeKeyHash,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  await db.collection(WEBSITES_COLLECTION).doc(websiteId).set(websiteRecord);

  const redis = getRedisClient();
  await Promise.all([
    redis.set(
      redisKeys.apiKeyLookup(readKeyHash),
      JSON.stringify({ accountGuid, websiteId, scope: 'read', allowedOrigins }),
      'EX',
      3600
    ),
    redis.set(
      redisKeys.apiKeyLookup(writeKeyHash),
      JSON.stringify({ accountGuid, websiteId, scope: 'write', allowedOrigins }),
      'EX',
      3600
    ),
  ]);

  return {
    website: {
      websiteId,
      accountGuid,
      name,
      domains,
      allowedOrigins,
      status: 'active',
      createdAt: now,
    },
    apiKeys: {
      readKey,
      writeKey,
    },
  };
}

/**
 * Lists all active websites owned by the given account GUID.
 * @param {string} accountGuid
 */
export async function listWebsites(accountGuid) {
  const db = getFirestore();
  const snapshot = await db
    .collection(WEBSITES_COLLECTION)
    .where('accountGuid', '==', accountGuid)
    .where('status', '==', 'active')
    .get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      websiteId: data.websiteId,
      accountGuid: data.accountGuid,
      name: data.name,
      domains: data.domains,
      allowedOrigins: data.allowedOrigins,
      status: data.status,
      createdAt: data.createdAt,
    };
  });
}

/**
 * Verifies that a website exists and belongs to the given account GUID.
 * @param {string} accountGuid
 * @param {string} websiteId
 */
export async function assertWebsiteOwnership(accountGuid, websiteId) {
  const db = getFirestore();
  const doc = await db.collection(WEBSITES_COLLECTION).doc(websiteId).get();
  if (!doc.exists || doc.data().status !== 'active') {
    throw Errors.notFound(`Website "${websiteId}" not found`);
  }
  if (doc.data().accountGuid !== accountGuid) {
    throw Errors.forbidden('Website does not belong to this account GUID');
  }
  return doc.data();
}

/**
 * Deactivates a website and invalidates its cached API keys.
 * @param {string} accountGuid
 * @param {string} websiteId
 */
export async function deleteWebsite(accountGuid, websiteId) {
  const website = await assertWebsiteOwnership(accountGuid, websiteId);
  const db = getFirestore();
  await db.collection(WEBSITES_COLLECTION).doc(websiteId).update({
    status: 'deleted',
    updatedAt: new Date().toISOString(),
  });

  const redis = getRedisClient();
  await Promise.all([
    redis.del(redisKeys.apiKeyLookup(website.readKeyHash)),
    redis.del(redisKeys.apiKeyLookup(website.writeKeyHash)),
  ]);

  return { websiteId, deleted: true };
}

/**
 * Resolves a raw Website API key via Redis cache or Firestore fallback.
 * @param {string} rawApiKey
 */
export async function resolveApiKey(rawApiKey) {
  const keyHash = hashApiKey(rawApiKey);
  const redis = getRedisClient();
  const cacheKey = redisKeys.apiKeyLookup(keyHash);
  const cached = await redis.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const db = getFirestore();
  let snapshot = await db
    .collection(WEBSITES_COLLECTION)
    .where('readKeyHash', '==', keyHash)
    .where('status', '==', 'active')
    .limit(1)
    .get();

  let scope = 'read';
  if (snapshot.empty) {
    snapshot = await db
      .collection(WEBSITES_COLLECTION)
      .where('writeKeyHash', '==', keyHash)
      .where('status', '==', 'active')
      .limit(1)
      .get();
    scope = 'write';
  }

  if (snapshot.empty) {
    return null;
  }

  const site = snapshot.docs[0].data();
  const resolved = {
    accountGuid: site.accountGuid,
    websiteId: site.websiteId,
    scope,
    allowedOrigins: site.allowedOrigins || [],
  };

  await redis.set(cacheKey, JSON.stringify(resolved), 'EX', 3600);
  return resolved;
}
