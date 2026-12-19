import { describe, expect, it } from "vitest";
import { calculateReportPricing, MAX_REPORT_PAGES } from "@/lib/pricing";

describe("calculateReportPricing", () => {
  it("quotes ₹10 for 1 to 25 pages", () => {
    expect(calculateReportPricing(1)).toMatchObject({
      allowed: true,
      tier: "standard",
      amountInr: 10,
    });
    expect(calculateReportPricing(25)).toMatchObject({
      allowed: true,
      tier: "standard",
      amountInr: 10,
    });
  });

  it("quotes ₹15 for 26 to 120 pages", () => {
    expect(calculateReportPricing(26)).toMatchObject({
      allowed: true,
      tier: "extended",
      amountInr: 15,
    });
    expect(calculateReportPricing(120)).toMatchObject({
      allowed: true,
      tier: "extended",
      amountInr: 15,
    });
  });

  it("marks > 120 pages as over limit", () => {
    expect(calculateReportPricing(121)).toMatchObject({
      allowed: false,
      tier: "over_limit",
      amountInr: null,
      maxPages: MAX_REPORT_PAGES,
    });
  });

  it("throws on non-positive or non-integer page counts", () => {
    expect(() => calculateReportPricing(0)).toThrow();
    expect(() => calculateReportPricing(-5)).toThrow();
    expect(() => calculateReportPricing(1.5)).toThrow();
  });
});
