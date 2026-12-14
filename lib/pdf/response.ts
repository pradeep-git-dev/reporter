export function validatePdfResponse(response: Response, bytes: ArrayBuffer) {
  const count = Number(response.headers.get("X-Page-Count"));
  const signature = new TextDecoder().decode(bytes.slice(0, 5));
  if (
    !response.headers.get("Content-Type")?.startsWith("application/pdf") ||
    signature !== "%PDF-" ||
    !Number.isSafeInteger(count) ||
    count < 1
  ) {
    throw new Error("The server returned an invalid PDF. Generate it again.");
  }
  return count;
}
