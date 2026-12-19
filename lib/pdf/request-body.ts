import { COMPRESSED_REPORT_TYPE, MAX_DECODED_REPORT_BYTES, MAX_REPORT_PAYLOAD_BYTES } from "./limits";
import { serializeReportAssets } from "./request-assets";

export class ReportPayloadError extends Error {
  constructor() {
    super("Report data is too large to transmit. Reduce image complexity or export selected pages.");
  }
}

async function gzip(json: Blob): Promise<Blob> {
  if (typeof CompressionStream === "undefined") return json;
  const compressed = await new Response(json.stream().pipeThrough(new CompressionStream("gzip"))).blob();
  return compressed.size < json.size
    ? new Blob([compressed], { type: COMPRESSED_REPORT_TYPE })
    : json;
}

async function optimizeRaster(uri: string, maxDimension: number, colourStep: number, logo: boolean): Promise<string> {
  const bitmap = await createImageBitmap(await (await fetch(uri)).blob());
  try {
    const scale = Math.min(1, (logo ? Math.min(512, maxDimension) : maxDimension) / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && uri.length < bitmap.width * bitmap.height / 3) return uri;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is unavailable.");
    if (!logo) { context.fillStyle = "white"; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // Only complex raster data needs colour reduction. Keep dimensions and
    // black/white edges as intact as possible on small diagram labels.
    if (!logo) {
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < image.data.length; i += 4) {
        for (let channel = 0; channel < 3; channel++) {
          const value = image.data[i + channel];
          image.data[i + channel] = value < colourStep / 2 ? 0
            : value > 255 - colourStep / 2 ? 255 : Math.round(value / colourStep) * colourStep;
        }
      }
      context.putImageData(image, 0, 0);
    }
    const png = logo && /^data:image\/(jpeg|jpg);/.test(uri)
      ? canvas.toDataURL("image/jpeg", 0.9) : canvas.toDataURL("image/png");
    return png.length < uri.length ? png : uri;
  } finally {
    bitmap.close();
  }
}

/** Serialize a detached export snapshot. The saved draft is never modified. */
export async function encodeReportRequest(input: unknown, onCompression?: () => void): Promise<Blob> {
  const copy = structuredClone(input);
  let json = serializeReportAssets(copy);
  let body = await gzip(new Blob([json], { type: "application/json" }));
  if (body.size <= MAX_REPORT_PAYLOAD_BYTES && new Blob([json]).size <= MAX_DECODED_REPORT_BYTES) return body;
  onCompression?.();

  for (const [maxDimension, colourStep] of [[1400, 8], [1000, 16], [800, 32]]) {
    const cache = new Map<string, string>();
    async function optimize(value: unknown) {
      if (!value || typeof value !== "object") return;
      for (const [key, child] of Object.entries(value)) {
        if (["png", "collegeLogo", "image"].includes(key) && typeof child === "string" && /^data:image\/(png|jpeg|jpg);base64,/.test(child)) {
          const cacheKey = `${key === "png"}:${child}`;
          let resized = cache.get(cacheKey);
          if (!resized) {
            resized = await optimizeRaster(child, maxDimension, colourStep, key !== "png");
            await new Promise<void>(resolve => setTimeout(resolve, 0));
            cache.set(cacheKey, resized);
          }
          (value as Record<string, unknown>)[key] = resized;
        } else if (child && typeof child === "object") await optimize(child);
      }
    }
    await optimize(copy);
    json = serializeReportAssets(copy);
    body = await gzip(new Blob([json], { type: "application/json" }));
    if (body.size <= MAX_REPORT_PAYLOAD_BYTES && new Blob([json]).size <= MAX_DECODED_REPORT_BYTES) return body;
  }
  throw new ReportPayloadError();
}
