import * as contentService from '../services/content.service.js';
import { resolveCategory } from '../constants/contentCategories.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { Errors } from '../utils/appError.js';

function resolveTargetWebsiteId(req) {
  if (req.auth?.type === 'api_key') {
    return req.auth.websiteId;
  }
  return req.query.websiteId || req.get('x-website-id') || req.body?.websiteId;
}

function getCategoryOrThrow(identifier) {
  const category = resolveCategory(identifier);
  if (!category) {
    throw Errors.badRequest(`Unsupported content category "${identifier}"`);
  }
  return category;
}

/**
 * Builds an upload handler for a specific category (uBLOG, uPRODS, uRPAPR, uLVID, uSVID).
 */
export function createUploadHandler(category) {
  return async (req, res, next) => {
    try {
      const payload = { ...req.body };
      if (req.auth?.type === 'api_key') {
        payload.websiteId = req.auth.websiteId;
      }

      const created = await contentService.uploadContent({
        accountGuid: req.auth.accountGuid,
        userId: req.auth.userId,
        category,
        payload,
        files: req.files || [],
      });
      return sendSuccess(res, 201, created);
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Builds a paginated list fetch handler for a specific category (fBLOG..fSVID).
 */
export function createFetchListHandler(category) {
  return async (req, res, next) => {
    try {
      const websiteId = resolveTargetWebsiteId(req);
      if (!websiteId) {
        throw Errors.validation('websiteId query parameter or x-website-id header is required');
      }

      const allowUnpublished = req.auth?.type === 'jwt';
      const result = await contentService.fetchContentList({
        accountGuid: req.auth.accountGuid,
        websiteId,
        category,
        query: req.query,
        allowUnpublished,
      });

      return sendSuccess(res, 200, result.items, {
        cached: result.cached,
        pagination: result.pagination,
      });
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Builds a single-item fetch handler for a specific category (fBLOG/:id..fSVID/:id).
 */
export function createFetchByIdHandler(category) {
  return async (req, res, next) => {
    try {
      const websiteId = req.auth?.type === 'api_key' ? req.auth.websiteId : req.query.websiteId;
      const allowUnpublished = req.auth?.type === 'jwt';
      const item = await contentService.fetchContentById({
        accountGuid: req.auth.accountGuid,
        websiteId,
        category,
        id: req.params.id,
        allowUnpublished,
      });
      return sendSuccess(res, 200, item);
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Updates metadata or status for an existing content item.
 */
export async function updateContent(req, res, next) {
  try {
    const category = getCategoryOrThrow(req.params.category);
    const updated = await contentService.updateContent({
      accountGuid: req.auth.accountGuid,
      category,
      id: req.params.id,
      updates: req.body,
    });
    return sendSuccess(res, 200, updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * Soft-deletes (or hard-deletes with ?hard=true) an existing content item.
 */
export async function deleteContent(req, res, next) {
  try {
    const category = getCategoryOrThrow(req.params.category);
    const hard = req.query.hard === 'true';
    const result = await contentService.deleteContent({
      accountGuid: req.auth.accountGuid,
      category,
      id: req.params.id,
      hard,
    });
    return sendSuccess(res, 200, result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Lists archived version snapshots for a content item.
 */
export async function listVersions(req, res, next) {
  try {
    const category = getCategoryOrThrow(req.params.category);
    const versions = await contentService.listContentVersions({
      accountGuid: req.auth.accountGuid,
      category,
      id: req.params.id,
    });
    return sendSuccess(res, 200, { versions });
  } catch (err) {
    return next(err);
  }
}
