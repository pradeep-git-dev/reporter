import path from "node:path";
import fs from "node:fs";
import pdfmake from "pdfmake";
import type { CustomTableLayout, TFontDictionary } from "pdfmake/interfaces";

const FONTS_ROOT = path.resolve(process.cwd(), "fonts");

export const FONT_FAMILIES: TFontDictionary = {
  LiberationSerif: {
    normal: path.join(FONTS_ROOT, "liberation-serif", "LiberationSerif-Regular.ttf"),
    bold: path.join(FONTS_ROOT, "liberation-serif", "LiberationSerif-Bold.ttf"),
    italics: path.join(FONTS_ROOT, "liberation-serif", "LiberationSerif-Italic.ttf"),
    bolditalics: path.join(
      FONTS_ROOT,
      "liberation-serif",
      "LiberationSerif-BoldItalic.ttf"
    ),
  },
  LiberationSans: {
    normal: path.join(FONTS_ROOT, "liberation-sans", "LiberationSans-Regular.ttf"),
    bold: path.join(FONTS_ROOT, "liberation-sans", "LiberationSans-Bold.ttf"),
    italics: path.join(FONTS_ROOT, "liberation-sans", "LiberationSans-Italic.ttf"),
    bolditalics: path.join(
      FONTS_ROOT,
      "liberation-sans",
      "LiberationSans-BoldItalic.ttf"
    ),
  },
  Roboto: {
    normal: path.join(FONTS_ROOT, "roboto", "Roboto-Regular.ttf"),
    bold: path.join(FONTS_ROOT, "roboto", "Roboto-Medium.ttf"),
    italics: path.join(FONTS_ROOT, "roboto", "Roboto-Italic.ttf"),
    bolditalics: path.join(FONTS_ROOT, "roboto", "Roboto-MediumItalic.ttf"),
  },
  LiberationMono: {
    normal: path.join(FONTS_ROOT, "liberation-mono", "LiberationMono-Regular.ttf"),
    bold: path.join(FONTS_ROOT, "liberation-mono", "LiberationMono-Bold.ttf"),
    italics: path.join(FONTS_ROOT, "liberation-mono", "LiberationMono-Italic.ttf"),
    bolditalics: path.join(
      FONTS_ROOT,
      "liberation-mono",
      "LiberationMono-BoldItalic.ttf"
    ),
  },
};

const ACADEMIC_TABLE_LAYOUT: CustomTableLayout = {
  hLineWidth: () => 0.6,
  vLineWidth: () => 0.6,
  hLineColor: () => "#334155",
  vLineColor: () => "#334155",
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 4,
  paddingBottom: () => 4,
};

let initialized = false;

/**
 * Configures pdfmake fonts, table layouts, and strict security policies once per process.
 */
export function ensurePdfMakeConfigured(): typeof pdfmake {
  if (initialized) return pdfmake;

  for (const [family, variants] of Object.entries(FONT_FAMILIES)) {
    for (const [variant, fontPath] of Object.entries(variants)) {
      if (typeof fontPath === "string" && !fs.existsSync(fontPath)) {
        throw new Error(
          `Missing font file for ${family}.${variant}: ${fontPath}`
        );
      }
    }
  }

  pdfmake.setFonts(FONT_FAMILIES);
  pdfmake.setTableLayouts({ academicTable: ACADEMIC_TABLE_LAYOUT });
  pdfmake.setUrlAccessPolicy(() => false);
  pdfmake.setLocalAccessPolicy((requestedPath: string) => {
    const resolved = path.resolve(requestedPath);
    return resolved.startsWith(FONTS_ROOT + path.sep);
  });

  initialized = true;
  return pdfmake;
}
