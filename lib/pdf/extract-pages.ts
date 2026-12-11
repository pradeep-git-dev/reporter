import { uniquePages } from "./page-selection";

export async function extractPdfPages(bytes: ArrayBuffer | Uint8Array, selection: number[]): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const original = await PDFDocument.load(bytes);
  const pages = uniquePages(selection);
  if (!pages.length || pages.some((page) => !Number.isInteger(page) || page < 1 || page > original.getPageCount())) {
    throw new Error("Choose at least one valid PDF page.");
  }
  const extracted = await PDFDocument.create();
  const title = original.getTitle();
  if (title) extracted.setTitle(title);
  const author = original.getAuthor();
  if (author) extracted.setAuthor(author);
  const copied = await extracted.copyPages(original, pages.map((page) => page - 1));
  copied.forEach((page) => extracted.addPage(page));
  return extracted.save();
}
