import { MAX_REPORT_PAGES } from "@/lib/pdf/limits";
export { MAX_REPORT_PAGES } from "@/lib/pdf/limits";

export interface PricingQuote {
  pageCount: number;
  allowed: boolean;
  maxPages: number;
  tier: "standard" | "extended" | "over_limit";
  amountInr: number | null;
  currency: "INR";
  label: string;
}

/**
 * Computes the future pricing tier from actual rendered PDF page count.
 * Not enforced during development; returns metadata for UI/verification.
 */
export function calculateReportPricing(pageCount: number): PricingQuote {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new RangeError("pageCount must be a positive integer.");
  }

  if (pageCount <= 25) {
    return {
      pageCount,
      allowed: true,
      maxPages: MAX_REPORT_PAGES,
      tier: "standard",
      amountInr: 10,
      currency: "INR",
      label: "₹10 (1–25 pages)",
    };
  }

  if (pageCount <= MAX_REPORT_PAGES) {
    return {
      pageCount,
      allowed: true,
      maxPages: MAX_REPORT_PAGES,
      tier: "extended",
      amountInr: 15,
      currency: "INR",
      label: "₹15 (26–120 pages)",
    };
  }

  return {
    pageCount,
    allowed: false,
    maxPages: MAX_REPORT_PAGES,
    tier: "over_limit",
    amountInr: null,
    currency: "INR",
    label: `Exceeds ${MAX_REPORT_PAGES}-page limit`,
  };
}
