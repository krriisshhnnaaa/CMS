import admin from 'firebase-admin';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let initialized = false;

/**
 * Initializes Firebase Admin SDK once using service-account credentials from env.
 * @returns {admin.app.App}
 */
export function initFirebase() {
  if (initialized || admin.apps.length > 0) {
    initialized = true;
    return admin.app();
  }

  const { projectId, clientEmail, privateKey, storageBucket } = env.firebase;

  if (projectId && clientEmail && privateKey) {
    admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
      storageBucket: storageBucket || undefined,
    });
  } else {
    logger.warn('Firebase explicit credentials missing; falling back to application default credentials');
    admin.initializeApp({
      storageBucket: storageBucket || undefined,
    });
  }

  initialized = true;
  return admin.app();
}

/**
 * Returns Firestore database client.
 * @returns {admin.firestore.Firestore}
 */
export function getFirestore() {
  initFirebase();
  return admin.firestore();
}

/**
 * Returns Firebase Storage default bucket reference.
 * @returns {ReturnType<admin.storage.Storage['bucket']>}
 */
export function getStorageBucket() {
  initFirebase();
  return admin.storage().bucket(env.firebase.storageBucket || undefined);
}
