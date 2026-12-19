export const MAX_REPORT_PAGES = 120;
export const MAX_PDF_BYTES = 5_000_000; // The finished file must be strictly below 5 MB.
export const MAX_REPORT_PAYLOAD_BYTES = 4_400_000; // Below Vercel's 4.5 MB request limit.
export const COMPRESSED_REPORT_TYPE = "application/x-reporter-gzip";
export const MAX_DECODED_REPORT_BYTES = 48_000_000;

export function formatPdfSize(bytes: number) {
  return bytes < 1_000_000 ? `${Math.floor(bytes / 100) / 10} KB` : `${(Math.floor(bytes / 10_000) / 100).toFixed(2)} MB`;
}

export class PdfSizeError extends Error {
  constructor() {
    super("The PDF could not be compressed below 5 MB. Reduce the number or complexity of images, or export selected pages.");
  }
}

export function validatePdfLimits(count: number, bytes: number) {
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_REPORT_PAGES) {
    throw new Error(`The PDF must contain between 1 and ${MAX_REPORT_PAGES} pages.`);
  }
  if (bytes >= MAX_PDF_BYTES) throw new PdfSizeError();
}
