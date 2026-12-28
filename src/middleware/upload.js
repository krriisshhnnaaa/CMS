import multer from 'multer';
import { Errors } from '../utils/appError.js';

/**
 * Creates a category-aware multipart upload middleware (accepts JSON or multipart/form-data).
 * @param {import('../constants/contentCategories.js').CONTENT_CATEGORIES[keyof typeof import('../constants/contentCategories.js').CONTENT_CATEGORIES]} category
 * @returns {import('express').RequestHandler}
 */
export function createCategoryUploadMiddleware(category) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: category.maxFileSizeBytes,
      files: 10,
    },
    fileFilter: (_req, file, cb) => {
      if (!category.allowedMimeTypes.includes(file.mimetype)) {
        cb(
          Errors.validation(
            `Unsupported MIME type "${file.mimetype}" for ${category.uploadId}. Allowed: ${category.allowedMimeTypes.join(', ')}`
          )
        );
        return;
      }
      cb(null, true);
    },
  }).any();

  return (req, res, next) => {
    if (req.is('multipart/form-data')) {
      return upload(req, res, next);
    }
    return next();
  };
}
