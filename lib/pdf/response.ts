import { MAX_PDF_BYTES, validatePdfLimits, PdfSizeError } from "./limits";

export function validatePdfResponse(response: Response, bytes: ArrayBuffer) {
  const count = Number(response.headers.get("X-Page-Count"));
  const size = Number(response.headers.get("X-PDF-Bytes"));
  const signature = new TextDecoder().decode(bytes.slice(0, 5));
  if (!response.headers.get("Content-Type")?.startsWith("application/pdf") ||
      signature !== "%PDF-" || !Number.isSafeInteger(count) || count < 1 ||
      (response.headers.has("X-PDF-Bytes") && size !== bytes.byteLength)) {
    throw new Error("The server returned an invalid or incomplete PDF. Generate it again.");
  }
  validatePdfLimits(count, bytes.byteLength);
  return count;
}

export async function readPdfResponse(response: Response, onProgress?: (received: number, total: number) => void) {
  const expected = Number(response.headers.get("X-PDF-Bytes"));
  if (expected >= MAX_PDF_BYTES) throw new PdfSizeError();
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The server returned an empty PDF.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length >= MAX_PDF_BYTES) {
        void reader.cancel().catch(() => {});
        throw new PdfSizeError();
      }
      chunks.push(value);
      onProgress?.(length, expected);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const count = validatePdfResponse(response, bytes.buffer);
  await verifyPdfBytes(bytes.buffer, count);
  return { bytes: bytes.buffer, count };
}

export async function verifyPdfBytes(bytes: ArrayBuffer, expectedCount: number) {
  validatePdfLimits(expectedCount, bytes.byteLength);
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.load(bytes);
  if (pdf.getPageCount() !== expectedCount) throw new Error("The PDF page count is incorrect. Generate it again.");
}
