import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { COMPRESSED_REPORT_TYPE, MAX_DECODED_REPORT_BYTES, MAX_REPORT_PAYLOAD_BYTES } from "./limits";
import { restoreReportAssets } from "./request-assets";

export class RequestSizeError extends Error {}

export async function decodeReportRequest(request: Request): Promise<{ input: unknown; receivedBytes: number }> {
  if (Number(request.headers.get("content-length")) > MAX_REPORT_PAYLOAD_BYTES) throw new RequestSizeError();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("A JSON report is required.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_REPORT_PAYLOAD_BYTES) {
        void reader.cancel().catch(() => {});
        throw new RequestSizeError();
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }

  let data = Buffer.concat(chunks, length);
  if (request.headers.get("Content-Type") === COMPRESSED_REPORT_TYPE) {
    try {
      data = await promisify(gunzip)(data, { maxOutputLength: MAX_DECODED_REPORT_BYTES });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "ERR_BUFFER_TOO_LARGE") throw new RequestSizeError();
      throw new SyntaxError("Invalid compressed report.");
    }
  }
  return { input: restoreReportAssets(JSON.parse(data.toString("utf8"))), receivedBytes: length };
}
