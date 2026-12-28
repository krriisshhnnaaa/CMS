import crypto from 'node:crypto';
import { getFirestore } from '../config/firebase.js';
import { Errors } from '../utils/appError.js';
import { assertWebsiteOwnership } from './website.service.js';
import { uploadFilesToStorage, deleteStorageFiles } from './storage.service.js';
import { prepareResearchPaperPayload } from './paper.service.js';
import {
  getCategoryCacheVersion,
  invalidateCategoryCache,
  getCachedJson,
  setCachedJson,
  hashQuery,
  redisKeys,
} from './cache.service.js';

/**
 * Creates a content item for any category (uBLOG, uPRODS, uRPAPR, uLVID, uSVID),
 * uploads attached media to Firebase Storage, and invalidates the Redis fetch cache.
 */
export async function uploadContent({ accountGuid, userId, category, payload, files = [] }) {
  await assertWebsiteOwnership(accountGuid, payload.websiteId);

  const normalizedPayload = category.dedicatedPipeline
    ? prepareResearchPaperPayload({ payload, files })
    : payload;

  const contentId = `cnt_${crypto.randomUUID()}`;
  const media = await uploadFilesToStorage({
    accountGuid,
    websiteId: payload.websiteId,
    uploadId: category.uploadId,
    contentId,
    files,
  });

  const now = new Date().toISOString();
  const document = {
    id: contentId,
    accountGuid,
    websiteId: payload.websiteId,
    category: category.key,
    createdBy: userId || 'api_key',
    version: 1,
    createdAt: now,
    updatedAt: now,
    ...normalizedPayload,
    media,
  };

  const db = getFirestore();
  await db.collection(category.collection).doc(contentId).set(document);
  await invalidateCategoryCache(accountGuid, payload.websiteId, category.key);

  return document;
}

/**
 * Fetches paginated content items for a website & category (fBLOG..fSVID) with Redis caching.
 */
export async function fetchContentList({ accountGuid, websiteId, category, query, allowUnpublished }) {
  await assertWebsiteOwnership(accountGuid, websiteId);

  const effectiveStatus = allowUnpublished ? query.status || null : 'published';
  const cacheVersion = await getCategoryCacheVersion(accountGuid, websiteId, category.key);
  const queryDigest = hashQuery({ ...query, status: effectiveStatus });
  const cacheKey = redisKeys.fetchCache(accountGuid, websiteId, category.key, cacheVersion, queryDigest);

  const cached = await getCachedJson(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const db = getFirestore();
  let firestoreQuery = db
    .collection(category.collection)
    .where('accountGuid', '==', accountGuid)
    .where('websiteId', '==', websiteId);

  if (effectiveStatus) {
    firestoreQuery = firestoreQuery.where('status', '==', effectiveStatus);
  }
  if (query.tag) {
    firestoreQuery = firestoreQuery.where('tags', 'array-contains', query.tag);
  }

  const snapshot = await firestoreQuery.get();
  const allItems = snapshot.docs
    .map((doc) => doc.data())
    .filter((item) => item.status !== 'deleted')
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const total = allItems.length;
  const offset = (query.page - 1) * query.limit;
  const items = allItems.slice(offset, offset + query.limit);

  const result = {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit) || 1,
    },
  };

  await setCachedJson(cacheKey, result);
  return { ...result, cached: false };
}

/**
 * Fetches a single content item by ID with tenant and publication checks.
 */
export async function fetchContentById({ accountGuid, websiteId, category, id, allowUnpublished }) {
  const db = getFirestore();
  const doc = await db.collection(category.collection).doc(id).get();
  if (!doc.exists) {
    throw Errors.notFound('Content item not found');
  }

  const item = doc.data();
  if (item.accountGuid !== accountGuid || (websiteId && item.websiteId !== websiteId)) {
    throw Errors.forbidden('You do not have access to this content item');
  }
  if (item.status === 'deleted' || (!allowUnpublished && item.status !== 'published')) {
    throw Errors.notFound('Content item not found');
  }

  return item;
}

/**
 * Updates a content item, archives a version snapshot when versioned, and busts cache.
 */
export async function updateContent({ accountGuid, category, id, updates }) {
  const db = getFirestore();
  const docRef = db.collection(category.collection).doc(id);

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef);
    if (!snap.exists) {
      throw Errors.notFound('Content item not found');
    }

    const current = snap.data();
    if (current.accountGuid !== accountGuid) {
      throw Errors.forbidden('Cannot modify content owned by another account');
    }
    if (current.status === 'deleted') {
      throw Errors.notFound('Content item has been deleted');
    }

    if (category.versioned) {
      const versionRef = docRef.collection('versions').doc(String(current.version));
      tx.set(versionRef, { ...current, archivedAt: new Date().toISOString() });
    }

    const nextDoc = {
      ...current,
      ...updates,
      version: (current.version || 1) + 1,
      updatedAt: new Date().toISOString(),
    };
    tx.set(docRef, nextDoc);
    return nextDoc;
  });

  await invalidateCategoryCache(accountGuid, updated.websiteId, category.key);
  return updated;
}

/**
 * Soft-deletes by default, or hard-deletes document + Firebase Storage assets when hard=true.
 */
export async function deleteContent({ accountGuid, category, id, hard = false }) {
  const db = getFirestore();
  const docRef = db.collection(category.collection).doc(id);
  const snap = await docRef.get();

  if (!snap.exists) {
    throw Errors.notFound('Content item not found');
  }

  const current = snap.data();
  if (current.accountGuid !== accountGuid) {
    throw Errors.forbidden('Cannot delete content owned by another account');
  }

  if (hard) {
    const storagePaths = (current.media || []).map((m) => m.storagePath).filter(Boolean);
    await deleteStorageFiles(storagePaths);
    await docRef.delete();
  } else {
    await docRef.update({
      status: 'deleted',
      deletedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  await invalidateCategoryCache(accountGuid, current.websiteId, category.key);
  return { id, deleted: true, mode: hard ? 'hard' : 'soft' };
}

/**
 * Lists archived version snapshots for a versioned content item.
 */
export async function listContentVersions({ accountGuid, category, id }) {
  const db = getFirestore();
  const docRef = db.collection(category.collection).doc(id);
  const snap = await docRef.get();

  if (!snap.exists) {
    throw Errors.notFound('Content item not found');
  }
  if (snap.data().accountGuid !== accountGuid) {
    throw Errors.forbidden('Cannot view versions for another account');
  }

  const versionsSnap = await docRef.collection('versions').orderBy('version', 'desc').get();
  return versionsSnap.docs.map((d) => d.data());
}
