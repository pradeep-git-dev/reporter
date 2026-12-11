import type { Content } from "pdfmake/interfaces";
import type { ReportType } from "@/types/report";

/**
 * Attaches an internal anchor `id` to a pdfmake Content node for pass-1 layout tracking.
 */
export function withNodeId<T extends Content>(node: T, id: string): T {
  return { ...(node as unknown as Record<string, unknown>), id } as unknown as T;
}

export const POINTS_PER_INCH = 72;
export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

export function inchesToPt(inches: number): number {
  return Math.round(inches * POINTS_PER_INCH * 100) / 100;
}

/**
 * Converts a positive integer into lowercase Roman numerals.
 */
export function toRoman(num: number): string {
  if (!Number.isInteger(num) || num <= 0) return String(num);
  const numerals: [number, string][] = [
    [1000, "m"],
    [900, "cm"],
    [500, "d"],
    [400, "cd"],
    [100, "c"],
    [90, "xc"],
    [50, "l"],
    [40, "xl"],
    [10, "x"],
    [9, "ix"],
    [5, "v"],
    [4, "iv"],
    [1, "i"],
  ];
  let remaining = num;
  let result = "";
  for (const [value, symbol] of numerals) {
    while (remaining >= value) {
      result += symbol;
      remaining -= value;
    }
  }
  return result;
}

export function sanitizeFilename(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return cleaned || "academic-report";
}

export function getReportTypeLabel(
  reportType: ReportType,
  customLabel?: string
): string {
  switch (reportType) {
    case "major_project":
      return "Major Project Report";
    case "minor_project":
      return "Minor Project Report";
    case "internship":
      return "Internship Report";
    case "seminar":
      return "Seminar Report";
    case "custom":
      return customLabel?.trim() || "Academic Report";
  }
}
