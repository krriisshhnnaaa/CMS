import * as websiteService from '../services/website.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Registers a new website under the authenticated account GUID.
 */
export async function createWebsite(req, res, next) {
  try {
    const result = await websiteService.createWebsite(req.auth.accountGuid, req.body);
    return sendSuccess(res, 201, result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Lists all active websites belonging to the authenticated account GUID.
 */
export async function listWebsites(req, res, next) {
  try {
    const websites = await websiteService.listWebsites(req.auth.accountGuid);
    return sendSuccess(res, 200, { websites });
  } catch (err) {
    return next(err);
  }
}

/**
 * Deactivates a website owned by the authenticated account GUID.
 */
export async function deleteWebsite(req, res, next) {
  try {
    const result = await websiteService.deleteWebsite(req.auth.accountGuid, req.params.websiteId);
    return sendSuccess(res, 200, result);
  } catch (err) {
    return next(err);
  }
}
