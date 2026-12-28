import { Errors } from '../utils/appError.js';

/**
 * Dedicated preprocessing for Research Papers (uRPAPR / fRPAPR).
 * Validates PDF attachment presence and normalizes bibliographic fields.
 * @param {{ payload: Record<string, unknown>, files: Array<Express.Multer.File> }} input
 * @returns {Record<string, unknown>}
 */
export function prepareResearchPaperPayload({ payload, files }) {
  const hasPdf = files.some((file) => file.mimetype === 'application/pdf');
  if (!hasPdf && !payload.paperUrl) {
    throw Errors.validation('Research paper uploads (uRPAPR) require a PDF file attachment');
  }

  const rawAuthors = payload.authors;
  const authors = Array.isArray(rawAuthors)
    ? rawAuthors
    : String(rawAuthors)
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean);

  if (!authors.length) {
    throw Errors.validation('At least one author is required for a research paper');
  }

  return {
    ...payload,
    authors,
    documentType: 'research_paper',
  };
}
