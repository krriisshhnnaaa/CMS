import { Router } from 'express';
import { CATEGORY_LIST } from '../constants/contentCategories.js';
import * as contentController from '../controllers/content.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { createCategoryUploadMiddleware } from '../middleware/upload.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  uploadSchemasByCategory,
  updateContentSchema,
  fetchQuerySchema,
} from '../validators/content.validator.js';

const router = Router();

const uploadRateLimit = createRateLimiter({ scope: 'upload', maxRequests: 60, windowSeconds: 60 });
const fetchRateLimit = createRateLimiter({ scope: 'fetch', maxRequests: 600, windowSeconds: 60 });

// Register u* (POST) and f* (GET) endpoints dynamically from CATEGORY_LIST
for (const category of CATEGORY_LIST) {
  router.post(
    `/${category.uploadId}`,
    requireAuth({ allowReadKey: false }),
    uploadRateLimit,
    createCategoryUploadMiddleware(category),
    validateRequest(uploadSchemasByCategory[category.key]),
    contentController.createUploadHandler(category)
  );

  router.get(
    `/${category.fetchId}`,
    requireAuth({ allowReadKey: true }),
    fetchRateLimit,
    validateRequest(fetchQuerySchema, 'query'),
    contentController.createFetchListHandler(category)
  );

  router.get(
    `/${category.fetchId}/:id`,
    requireAuth({ allowReadKey: true }),
    fetchRateLimit,
    contentController.createFetchByIdHandler(category)
  );
}

// Content mutation & version inspection endpoints
router.patch(
  '/:category/:id',
  requireAuth({ allowReadKey: false }),
  uploadRateLimit,
  validateRequest(updateContentSchema),
  contentController.updateContent
);

router.delete(
  '/:category/:id',
  requireAuth({ allowReadKey: false }),
  uploadRateLimit,
  contentController.deleteContent
);

router.get(
  '/:category/:id/versions',
  requireAuth({ allowReadKey: false }),
  fetchRateLimit,
  contentController.listVersions
);

export default router;
