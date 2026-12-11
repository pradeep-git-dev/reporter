import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { generateReportPdf } from "@/lib/pdf/renderer";
import { createDefaultReportConfig } from "@/presets";
import type { TipTapNode } from "@/types/report";
import { createSamplePngLogoDataUri } from "./fixtures/sampleReports";

function paragraph(text: string): TipTapNode {
  return { type: "paragraph", content: [{ type: "text", text }] };
}

describe("rendering corrections", () => {
  it.each(["classic", "bordered", "modern", "university"] as const)("fits a long %s cover on one A4 page before the next template", async (coverVariant) => {
    const report = createDefaultReportConfig();
    report.pages = [{ ...report.pages[0], coverVariant }, report.pages.find((page) => page.type === "abstract")!];
    report.chapters = [];
    report.academic.collegeLogo = createSamplePngLogoDataUri();
    report.academic.logoHeightPt = 130;
    report.academic.collegeName = "Government Institute of Computing, Applied Intelligence, Integrated Transport Research and Engineering Studies";
    report.academic.projectTitle = "A Statistical Evaluation of Urban Bus Reliability and Passenger Waiting Time Using Repeated Observations from Interconnected Routes and Transfer Terminals";
    report.academic.students = Array.from({ length: 12 }, (_, index) => ({
      id: `s-${index}`, name: `Research Team Student ${index + 1}`, rollNumber: `DEMO-2026-${index + 1}`,
    }));
    const result = await generateReportPdf(report);
    expect(result.pageCount).toBe(2);
    const task = getDocument({ data: new Uint8Array(result.buffer) });
    try {
      const page = await (await task.promise).getPage(1);
      const text = (await page.getTextContent()).items.flatMap((item) => "str" in item ? [item.str] : []).join(" ");
      expect(page.getViewport({ scale: 1 }).width).toBeCloseTo(595.28, 1);
      expect(text).toContain("DEMO-2026-12");
      expect(text).not.toContain("ABSTRACT");
    } finally {
      await task.destroy();
    }
  });

  it("controls the certificate logo separately from the cover and leaves signatures in place", async () => {
    const report = createDefaultReportConfig();
    report.pages = [report.pages[0], {
      ...report.pages.find((page) => page.type === "bonafide")!,
      certificate: { showCollege: false, showDepartment: false, showLogo: false },
      content: { type: "doc", content: [paragraph("Certificate confirmed for {{studentName}}.")] },
    }];
    report.chapters = [];
    report.academic.collegeLogo = createSamplePngLogoDataUri();
    const result = await generateReportPdf(report);
    const task = getDocument({ data: new Uint8Array(result.buffer) });
    try {
      const pdf = await task.promise;
      const cover = await pdf.getPage(1);
      const certificate = await pdf.getPage(2);
      expect((await cover.getOperatorList()).fnArray).toContain(OPS.paintImageXObject);
      expect((await certificate.getOperatorList()).fnArray).not.toContain(OPS.paintImageXObject);
      const text = (await certificate.getTextContent()).items.flatMap((item) => "str" in item ? [item.str] : []).join(" ");
      expect(text).toContain("Certificate confirmed for Sample Student 1");
      expect(text).toContain("Sample Guide");
      expect(text).not.toContain(report.academic.collegeName.toUpperCase());
    } finally {
      await task.destroy();
    }
  });

  it("renders merged cells, long content, unequal widths and repeated headers inside the margins", async () => {
    const report = createDefaultReportConfig();
    report.pages = report.pages.map((page) => ({ ...page, enabled: false }));
    const cell = (text: string, attrs?: TipTapNode["attrs"]): TipTapNode => ({ type: "tableCell", attrs, content: [paragraph(text)] });
    const row = (...content: TipTapNode[]): TipTapNode => ({ type: "tableRow", content });
    const header = ["Route marker", "Observation", "Result"].map((text, index) => ({ ...cell(text, { colwidth: [[65, 220, 90][index]] }), type: "tableHeader" }));
    report.chapters[0].content = { type: "doc", content: [{
      type: "table",
      content: [
        row(...header),
        row(cell("Merged heading", { colspan: 2 }), cell("Merged right")),
        row(cell("Two-row label", { rowspan: 2 }), cell("First observation"), cell("First result")),
        row(cell("Second observation"), cell("Second result")),
        ...Array.from({ length: 31 }, (_, index) => row(cell(`Route ${index + 1}`),
          cell(("Passengers observed steady bus intervals in both directions. ").repeat(9)),
          cell(index === 30 ? "FINAL RESULT" : "Reviewed"))),
      ],
    }] };
    const result = await generateReportPdf(report);
    expect(result.pageCount).toBeGreaterThan(2);
    const task = getDocument({ data: new Uint8Array(result.buffer) });
    try {
      const pdf = await task.promise;
      const pageTexts = [];
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index);
        const strings = (await page.getTextContent()).items.flatMap((item) => "str" in item ? [item] : []);
        expect(strings.every((item) => item.transform[4] + item.width < 525)).toBe(true);
        pageTexts.push(strings.map((item) => item.str).join(" "));
      }
      expect(pageTexts.every((text) => text.includes("Route marker"))).toBe(true);
      expect(pageTexts.join(" ")).toContain("Second result");
      expect(pageTexts.at(-1)).toContain("FINAL RESULT");
    } finally {
      await task.destroy();
    }
  });
});
