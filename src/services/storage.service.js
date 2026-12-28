import crypto from 'node:crypto';
import path from 'node:path';
import { getStorageBucket } from '../config/firebase.js';

/**
 * Builds the canonical Firebase Storage path for an uploaded asset.
 * @param {{ accountGuid: string, websiteId: string, uploadId: string, contentId: string, originalName: string }} params
 * @returns {string}
 */
export function buildStoragePath({ accountGuid, websiteId, uploadId, contentId, originalName }) {
  const ext = path.extname(originalName || '');
  const base = path.basename(originalName || 'file', ext).replace(/[^a-zA-Z0-9_-]/g, '_');
  const uniquePrefix = crypto.randomBytes(4).toString('hex');
  return `accounts/${accountGuid}/websites/${websiteId}/${uploadId}/${contentId}/${uniquePrefix}_${base}${ext}`;
}

/**
 * Uploads one or more multipart file buffers to Firebase Storage and returns metadata objects.
 * @param {object} params
 * @param {string} params.accountGuid
 * @param {string} params.websiteId
 * @param {string} params.uploadId
 * @param {string} params.contentId
 * @param {Array<Express.Multer.File>} [params.files]
 * @returns {Promise<Array<Record<string, unknown>>>}
 */
export async function uploadFilesToStorage({ accountGuid, websiteId, uploadId, contentId, files = [] }) {
  if (!files.length) return [];
  const bucket = getStorageBucket();

  const uploaded = await Promise.all(
    files.map(async (file) => {
      const storagePath = buildStoragePath({
        accountGuid,
        websiteId,
        uploadId,
        contentId,
        originalName: file.originalname,
      });
      const checksumSha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const gcsFile = bucket.file(storagePath);

      await gcsFile.save(file.buffer, {
        metadata: {
          contentType: file.mimetype,
          metadata: {
            accountGuid,
            websiteId,
            contentId,
            checksumSha256,
          },
        },
        resumable: false,
      });

      const [signedUrl] = await gcsFile.getSignedUrl({
        action: 'read',
        expires: '2099-12-31',
      });

      return {
        mediaId: crypto.randomUUID(),
        storagePath,
        url: signedUrl,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        checksumSha256,
        originalName: file.originalname,
      };
    })
  );

  return uploaded;
}

/**
 * Deletes all Firebase Storage files associated with a list of storage paths.
 * @param {Array<string>} storagePaths
 */
export async function deleteStorageFiles(storagePaths = []) {
  if (!storagePaths.length) return;
  const bucket = getStorageBucket();
  await Promise.all(
    storagePaths.map((storagePath) =>
      bucket.file(storagePath).delete({ ignoreNotFound: true })
    )
  );
}
