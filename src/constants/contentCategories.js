/**
 * Canonical content categories mapped to their u* (upload) and f* (fetch) identifiers.
 */
export const CONTENT_CATEGORIES = {
  BLOG: {
    key: 'BLOG',
    uploadId: 'uBLOG',
    fetchId: 'fBLOG',
    label: 'Blogs',
    collection: 'blogs',
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'text/markdown'],
    maxFileSizeBytes: 10 * 1024 * 1024,
    versioned: true,
  },
  PRODS: {
    key: 'PRODS',
    uploadId: 'uPRODS',
    fetchId: 'fPRODS',
    label: 'Products',
    collection: 'products',
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxFileSizeBytes: 10 * 1024 * 1024,
    versioned: true,
  },
  RPAPR: {
    key: 'RPAPR',
    uploadId: 'uRPAPR',
    fetchId: 'fRPAPR',
    label: 'Research Papers',
    collection: 'research_papers',
    allowedMimeTypes: ['application/pdf'],
    maxFileSizeBytes: 50 * 1024 * 1024,
    versioned: true,
    dedicatedPipeline: true,
  },
  LVID: {
    key: 'LVID',
    uploadId: 'uLVID',
    fetchId: 'fLVID',
    label: 'Long-Form Videos',
    collection: 'long_videos',
    allowedMimeTypes: ['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp'],
    maxFileSizeBytes: 2 * 1024 * 1024 * 1024,
    versioned: false,
  },
  SVID: {
    key: 'SVID',
    uploadId: 'uSVID',
    fetchId: 'fSVID',
    label: 'Short-Form Videos',
    collection: 'short_videos',
    allowedMimeTypes: ['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp'],
    maxFileSizeBytes: 100 * 1024 * 1024,
    versioned: false,
  },
};

export const CATEGORY_LIST = Object.values(CONTENT_CATEGORIES);

/**
 * Resolves a category definition by key, upload identifier (u*), or fetch identifier (f*).
 * @param {string} identifier
 * @returns {typeof CONTENT_CATEGORIES[keyof typeof CONTENT_CATEGORIES] | null}
 */
export function resolveCategory(identifier) {
  if (!identifier) return null;
  const upper = identifier.toUpperCase();
  return (
    CATEGORY_LIST.find(
      (cat) =>
        cat.key === upper ||
        cat.uploadId.toUpperCase() === upper ||
        cat.fetchId.toUpperCase() === upper
    ) || null
  );
}
