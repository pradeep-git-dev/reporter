import sharp from "sharp";
import type { ReportConfig, TipTapDoc } from "@/types/report";

export class FigureImageError extends Error {}

/** Only decoded, size-bounded PNGs reach pdfmake, including for direct API clients. */
export async function validateFigureImages(report: ReportConfig) {
  const docs: (TipTapDoc | undefined)[] = [
    ...report.chapters
      .filter((ch) => ch.enabled !== false)
      .map((ch) => ch.content),
    ...report.pages
      .filter((page) => page.enabled)
      .flatMap((page) => [
        page.content,
        ...(page.coverSections ?? []).flatMap((section) =>
          section.elements.map((el) => el.rich),
        ),
      ]),
  ];
  let pixels = 0;
  for (const doc of docs) {
    for (const node of doc?.content ?? []) {
      if (node.type !== "reportFigure") continue;
      const uri = node.attrs?.png;
      if (
        typeof uri !== "string" ||
        !uri.startsWith("data:image/png;base64,")
      ) {
        throw new FigureImageError(
          "Regenerate the diagram or chart before creating the PDF.",
        );
      }
      try {
        const decoder = sharp(Buffer.from(uri.slice(22), "base64"), {
          limitInputPixels: 2400 * 2400,
          failOn: "warning",
        });
        const metadata = await decoder.metadata();
        if (
          metadata.format !== "png" ||
          metadata.width > 2400 ||
          metadata.height > 2400 ||
          (metadata.pages ?? 1) > 1
        )
          throw new Error("Unsupported PNG");
        pixels += metadata.width * metadata.height;
        if (pixels > 40_000_000)
          throw new FigureImageError(
            "Reduce figure widths or export fewer chapters at once.",
          );
        const png = await decoder
          .flatten({ background: "white" })
          .png()
          .toBuffer();
        node.attrs = {
          ...node.attrs,
          png: "data:image/png;base64," + png.toString("base64"),
        };
      } catch (error) {
        if (error instanceof FigureImageError) throw error;
        throw new FigureImageError(
          "A figure contains an invalid PNG. Regenerate it before exporting.",
        );
      }
    }
  }
}
