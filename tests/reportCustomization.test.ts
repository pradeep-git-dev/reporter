import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { headingLabeler } from "@/lib/pdf/heading-labels";
import { generateReportPdf } from "@/lib/pdf/renderer";
import { reportConfigSchema } from "@/lib/validation/reportSchema";
import { createDefaultReportConfig } from "@/presets";
import { buildRealisticAcademicReport } from "./fixtures/sampleReports";

describe("report customization", () => {
  it("defaults optional lists to off and avoids duplicate heading numbers", () => {
    const report = createDefaultReportConfig();
    expect(report.pages.filter((page) => page.enabled && page.type.startsWith("list_of_"))).toHaveLength(0);
    const labels = headingLabeler({ ...report.formatting, headingNumberStyle: "multilevel", headingLevels: [2, 3] }, 2);
    expect(labels(2, "2.1 Design")).toEqual({ label: "2.1", title: "Design" });
    expect(labels(3, "Data collection")).toEqual({ label: "2.1.1", title: "Data collection" });
    expect(labels(4, "Notes")).toEqual({ label: "", title: "Notes" });
  });

  it.each([
    ["classic", undefined], ["bordered", 1.5], ["modern", 4], ["university", undefined],
  ] as const)("keeps the selected %s cover style with edited text", async (coverVariant, lineWidth) => {
    const report = createDefaultReportConfig();
    report.chapters = [];
    report.pages = [{
      ...report.pages[0],
      coverVariant,
      content: { type: "doc", content: [{
        type: "paragraph", content: [{ type: "text", text: "Field notes from {{studentName}}" }],
      }] },
    }];
    const result = await generateReportPdf(report);
    const loading = getDocument({ data: new Uint8Array(result.buffer) });
    try {
      const pdf = await loading.promise;
      expect(pdf.numPages).toBe(1);
      const page = await pdf.getPage(1);
      const text = (await page.getTextContent()).items.flatMap((item) => "str" in item ? [item.str] : []).join(" ");
      expect(text).toContain("Field notes from Sample Student 1");
      if (coverVariant === "university") expect(text).toContain(report.academic.university.toUpperCase());
      if (lineWidth) {
        const { fnArray, argsArray } = await page.getOperatorList();
        expect(fnArray.some((operator, index) =>
          operator === OPS.setLineWidth && argsArray[index][0] === lineWidth
        )).toBe(true);
      }
    } finally {
      await loading.destroy();
    }
  });

  it.each(["table", "list", "dotted"] as const)("renders the %s TOC, custom text, and page labels", async (style) => {
    const report = buildRealisticAcademicReport({ targetChapterCount: 2, paragraphsPerChapter: 2 });
    report.pages = report.pages.map((page) => {
      if (page.type === "declaration") return { ...page, enabled: false };
      if (page.type !== "acknowledgement") return page;
      return {
        ...page,
        style: { textAlign: "left", bodyFontSize: 13 },
        content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Special thanks to {{guideName}} for reviewing the bus survey." }] }] },
      };
    });
    report.numbering.toc.style = style;
    report.numbering.romanStartNumber = 4;
    report.formatting.headingNumberStyle = "none";
    report.formatting.headers = {
      preliminary: { enabled: true, hideOnCover: true, text: "Preliminary review", alignment: "left", fontSize: 9, spacingPt: 4, separator: true },
      main: { enabled: true, hideOnCover: true, text: "Field study: {{chapterName}}", alignment: "left", fontSize: 9, spacingPt: 4, separator: true },
    };
    report.formatting.footers = {
      preliminary: { ...report.formatting.headers.preliminary, text: "Reviewed folio {{pageNumber}}" },
      main: { ...report.formatting.headers.main, text: "Field folio {{pageNumber}}" },
    };
    report.formatting.pageBorder = { ...report.formatting.pageBorder, enabled: true, scope: "main", style: "dashed" };
    const result = await generateReportPdf(reportConfigSchema.parse(report));
    expect(result.tocEntries.some((item) => item.title === "Declaration")).toBe(false);
    expect(result.tocEntries.find((item) => item.title === "Acknowledgement")?.pageLabel).toBe("iv");
    expect(result.tocEntries.filter((item) => item.level > 1).every((item) => !/^\d+\.\d+\s/.test(item.title))).toBe(true);

    const loading = getDocument({ data: new Uint8Array(result.buffer) });
    const pdf = await loading.promise;
    try {
      const textByPage = await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
        const page = await pdf.getPage(index + 1);
        const content = await page.getTextContent();
        return content.items.flatMap((item) => "str" in item ? [item.str] : []).join(" ").replace(/\s+/g, " ");
      }));
      expect(textByPage[0]).not.toContain("Preliminary review");
      const acknowledgement = textByPage.find((text) => text.includes("Special thanks to Sample Guide"));
      expect(acknowledgement).toContain("Reviewed folio iv");
      expect(textByPage.some((text) => text.includes("Field folio 1"))).toBe(true);
      expect(textByPage.join(" ")).not.toContain("We hereby declare");
    } finally {
      await loading.destroy();
    }
  });
});
