import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { generateReportPdf } from "@/lib/pdf/renderer";
import { reportConfigSchema } from "@/lib/validation/reportSchema";
import { createDefaultReportConfig } from "@/presets";
import { createSamplePngLogoDataUri } from "./fixtures/sampleReports";

describe("measured cover layout", () => {
  it.each(["classic", "bordered", "modern", "university"] as const)("balances the %s cover across the usable A4 height", async (coverVariant) => {
    const report = createDefaultReportConfig();
    report.pages = [{ ...report.pages[0], coverVariant }];
    report.chapters = [];
    report.academic.projectTitle = "Urban Mobility Analysis";
    report.academic.collegeName = "College of Engineering";
    report.academic.academicYear = "2030";
    report.academic.submissionDate = undefined;
    report.academic.place = undefined;
    report.academic.students = report.academic.students.slice(0, 1);
    const pdf = await generateReportPdf(report);
    expect(pdf.pageCount).toBe(1);
    const loading = getDocument({ data: new Uint8Array(pdf.buffer) });
    try {
      const page = await (await loading.promise).getPage(1);
      const { items } = await page.getTextContent();
      const text = items.filter((item) => "str" in item).filter((item) => item.str.trim());
      const viewHeight = page.getViewport({ scale: 1 }).height;
      const first = viewHeight - text[0].transform[5];
      const last = viewHeight - text.at(-1)!.transform[5];
      expect(text.at(-1)!.str).toBe("2030");
      expect(first).toBeGreaterThan(80);
      expect(last).toBeGreaterThan(620);
      expect(last).toBeLessThan(770);
      expect(Math.abs(first - (viewHeight - last))).toBeLessThan(38);
    } finally {
      await loading.destroy();
    }
  });

  it("keeps the upload on the certificate when the cover logo is hidden", async () => {
    const report = createDefaultReportConfig();
    report.pages = [{ ...report.pages[0], coverLogoSize: "large", coverLogoPosition: "hidden" },
      report.pages.find((page) => page.type === "bonafide")!];
    report.chapters = [];
    report.academic.collegeLogo = createSamplePngLogoDataUri();
    const validated = reportConfigSchema.parse(report);
    const pdf = await generateReportPdf(validated);
    const loading = getDocument({ data: new Uint8Array(pdf.buffer) });
    try {
      const document = await loading.promise;
      expect((await (await document.getPage(1)).getOperatorList()).fnArray).not.toContain(OPS.paintImageXObject);
      expect((await (await document.getPage(2)).getOperatorList()).fnArray).toContain(OPS.paintImageXObject);
    } finally {
      await loading.destroy();
    }
  });
});
