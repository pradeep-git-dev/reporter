import sharp from "sharp";
import type { ReportConfig, TipTapDoc } from "@/types/report";

export class FigureImageError extends Error {}

interface ImageSlot {
  uri: string;
  logo: boolean;
  replace: (image: string) => void;
}

/** Reference each enabled raster asset once while preserving every placement. */
function imageSlots(report: ReportConfig): ImageSlot[] {
  const slots: ImageSlot[] = [];
  if (report.academic.collegeLogo) slots.push({
    uri: report.academic.collegeLogo, logo: true,
    replace: image => { report.academic.collegeLogo = image; },
  });
  const docs: (TipTapDoc | undefined)[] = report.chapters
    .filter(ch => ch.enabled !== false).map(ch => ch.content);
  for (const page of report.pages.filter(page => page.enabled)) {
    docs.push(page.content);
    for (const section of page.coverSections ?? []) {
      if (!section.enabled) continue;
      docs.push(...section.elements.map(element => element.rich));
      const logo = section.logo;
      if (logo?.image) slots.push({ uri: logo.image, logo: true, replace: image => { logo.image = image; } });
    }
  }
  for (const doc of docs) {
    for (const node of doc?.content ?? []) {
      if (node.type !== "reportFigure") continue;
      const uri = node.attrs?.png;
      if (typeof uri !== "string" || !uri.startsWith("data:image/png;base64,")) {
        throw new FigureImageError("Regenerate the diagram or chart before creating the PDF.");
      }
      slots.push({ uri, logo: false, replace: image => { node.attrs = { ...node.attrs, png: image }; } });
    }
  }
  return slots;
}

/** Validate decoded assets, and optimize losslessly at the intended print resolution first.
 * Stronger passes use a limited palette and reduce resolution only when needed.
 */
export async function validateFigureImages(report: ReportConfig, compression = 0) {
  const cache = new Map<string, string>();
  let pixels = 0;
  for (const { uri, logo, replace } of imageSlots(report)) {
    const key = `${logo}:${uri}`;
    const cached = cache.get(key);
    if (cached) { replace(cached); continue; }
    try {
      const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(uri);
      if (!match || (!logo && match[1] !== "png")) throw new Error("Unsupported image");
      const decoder = sharp(Buffer.from(match[2], "base64"), {
        limitInputPixels: logo ? 16_000_000 : 2400 * 2400, failOn: "warning",
      });
      const metadata = await decoder.metadata();
      if ((metadata.format !== "png" && metadata.format !== "jpeg") ||
          (!logo && metadata.format !== "png") || (metadata.pages ?? 1) > 1 ||
          (!logo && (metadata.width > 2400 || metadata.height > 2400))) {
        throw new Error("Unsupported image");
      }
      pixels += metadata.width * metadata.height;
      if (pixels > 300_000_000) throw new FigureImageError("Report images exceed the processing limit. Reduce image resolution or export selected pages.");

      // Logos are printed small. Diagrams retain up to 3 pixels per PDF point on the first pass.
      const maximum = logo ? [512, 432, 360][compression] : [2400, 1400, 1000][compression];
      const resized = decoder.rotate().resize({ width: maximum, height: maximum, fit: "inside", withoutEnlargement: true });
      if (!logo) resized.flatten({ background: "white" });
      let encoded = await resized.clone().png({
        compressionLevel: 9, adaptiveFiltering: true,
        ...(compression ? { palette: true, colours: compression === 1 ? 256 : 128, dither: 0 } : {}),
      }).toBuffer();
      let mime = "png";
      // Preserve transparent logos and crisp chart/diagram edges in PNG.
      if (logo && !metadata.hasAlpha) {
        const jpeg = await resized.clone().jpeg({ quality: compression ? 85 : 92, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
        if (jpeg.length < encoded.length) { encoded = jpeg; mime = "jpeg"; }
      }
      const optimized = `data:image/${mime};base64,${encoded.toString("base64")}`;
      cache.set(key, optimized);
      replace(optimized);
    } catch (error) {
      if (error instanceof FigureImageError) throw error;
      throw new FigureImageError("An image could not be decoded. Replace the logo or regenerate the figure before exporting.");
    }
  }
}
