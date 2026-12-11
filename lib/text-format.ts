import type { FontFamilyKey } from "@/types/report";

export function documentFontSize(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) && value >= 8 && value <= 48 ? value : undefined;
  if (typeof value !== "string") return undefined;
  const match = /^(\d+(?:\.\d+)?)(pt|px)?$/i.exec(value.trim());
  if (!match) return undefined;
  return documentFontSize(Number(match[1]) * (match[2]?.toLowerCase() === "px" ? 0.75 : 1));
}

export function documentFont(value: unknown): FontFamilyKey | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.split(",")[0].trim().replace(/['"\s]/g, "").toLowerCase();
  switch (normalized) {
    case "liberationserif": case "timesnewroman": return "LiberationSerif";
    case "liberationsans": case "arial": return "LiberationSans";
    case "liberationmono": case "couriernew": return "LiberationMono";
    case "roboto": return "Roboto";
  }
}

export function documentFontCss(font: FontFamilyKey): string {
  return font === "Roboto" ? "Roboto" : font.replace("Liberation", "Liberation ");
}
