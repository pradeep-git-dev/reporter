import { describe, expect, it } from "vitest";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { generateReportPdf } from "@/lib/pdf/renderer";
import { COVER_TEMPLATES, coverSections } from "@/presets/cover-templates";
import { migrateReportCover, switchCover } from "@/presets/cover-draft";
import { createDefaultReportConfig } from "@/presets";
import { reportConfigSchema } from "@/lib/validation/reportSchema";
import { buildCoverReport } from "./fixtures/coverReports";

async function inspect(buffer: Buffer) {
  const task = getDocument({ data: new Uint8Array(buffer) });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const operatorList = await page.getOperatorList();
    const items = (await page.getTextContent()).items.filter((item) => "str" in item);
    return { count: pdf.numPages, size: page.getViewport({ scale: 1 }), items, operators: operatorList.fnArray };
  } finally {
    await task.destroy();
  }
}

describe("structured A4 covers", () => {
  it.each(COVER_TEMPLATES)("keeps short, long and customized $name covers inside their margins", async ({ id }) => {
    for (const detailed of [false, true]) {
      const report = buildCoverReport(id, detailed);
      if (detailed) {
        const sections = coverSections(id, report.academic);
        const title = sections.find((item) => item.id === "title")!;
        title.style = { size: 17 };
        title.elements[1].style = { size: 19, bold: true };
        title.elements.push({ id: "caption", label: "Caption", text: "Independent survey caption", style: { size: 10, italic: true } });
        const logo = sections.find((item) => item.id === "college-logo")!;
        logo.enabled = false;
        sections.splice(sections.indexOf(title), 1);
        sections.unshift(title);
        sections.push({ id: "custom-note", label: "Notes", enabled: true, spacing: 9, elements: [
          { id: "note", label: "Note", text: "Prepared for the review panel", style: { underline: true, size: 9 } },
        ] });
        report.pages[0].coverSections = sections;
      }
      const pdf = await generateReportPdf(reportConfigSchema.parse(report));
      const { count, size, items, operators } = await inspect(pdf.buffer);
      expect(count).toBe(1);
      expect(size.width).toBeCloseTo(595.28, 1);
      expect(size.height).toBeCloseTo(841.89, 1);
      const { marginsIn } = report.formatting;
      const printable = items.filter(({ str }) => str.trim());
      expect(printable.every(({ transform, width }) => transform[4] >= marginsIn.left * 72 - 1
        && transform[4] + width <= size.width - marginsIn.right * 72 + 1
        && transform[5] > marginsIn.bottom * 72 - 1 && transform[5] < size.height - marginsIn.top * 72 + 1)).toBe(true);
      expect(size.height - printable.at(-1)!.transform[5]).toBeGreaterThan(610);
      if (detailed) {
        expect(items.find(({ str }) => str.includes("Measuring Urban Bus"))?.height).toBeCloseTo(19);
        expect(items.find(({ str }) => str.includes("Independent survey caption"))?.height).toBeCloseTo(10);
        expect(items.some(({ str }) => str.includes("Prepared for the review panel"))).toBe(true);
        expect(operators).not.toContain(OPS.paintImageXObject);
      }
    }
  });

  it("keeps the report layout deterministic and refuses overfull covers", async () => {
    const report = buildCoverReport("industry-internship", true);
    const original = await inspect((await generateReportPdf(report)).buffer);
    const another = await inspect((await generateReportPdf(report)).buffer);
    const metrics = ({ items }: Awaited<ReturnType<typeof inspect>>) => items.map(({ str, transform }) => [str, transform]);
    expect(metrics(another)).toEqual(metrics(original));

    report.pages[0].coverSections = coverSections("industry-internship", report.academic);
    report.pages[0].coverSections[0].elements.push({
      id: "overflow", label: "Overflow", text: "Project documentation, methodology and results. ".repeat(150), style: { size: 42 },
    });
    await expect(generateReportPdf(report)).rejects.toThrow(/does not fit on one A4 page/);
  });

  it("migrates original rich text and logo settings and keeps them after choosing another template", () => {
    const report = createDefaultReportConfig();
    const original = { type: "doc" as const, content: [{
      type: "paragraph", content: [{ type: "text", text: "Original cover text", marks: [{ type: "italic" }] }],
    }] };
    report.pages[0] = { ...report.pages[0], content: original, coverLogoPosition: "top-right" };
    report.academic.logoWidthPt = 87;
    report.academic.logoHeightPt = 43;
    const migrated = migrateReportCover(report);
    const page = migrated.pages[0];
    expect(page.coverSections?.find(({ id }) => id === "legacy-text")?.elements[0].rich).toEqual(original);
    expect(page.coverSections?.find(({ id }) => id === "college-logo")?.logo).toMatchObject({
      align: "right", fit: { width: 87, height: 43 },
    });
    expect(migrateReportCover(migrated)).toEqual(migrated);
    const switched = switchCover(page, "university-bordered", migrated.academic, "academic");
    expect(switched.coverSections?.find(({ id }) => id === "legacy-text")?.elements[0].rich).toEqual(original);
    expect(switched.coverSections?.find(({ id }) => id === "college-logo")?.logo?.align).toBe("right");
  });

  it("uses the new template defaults for unedited content when switching designs", () => {
    const report = buildCoverReport("industry-internship");
    const original = report.pages[0];
    original.coverSections = coverSections("industry-internship", report.academic);
    original.coverSections.find(({ id }) => id === "title")!.elements[1].text = "My internship";
    const switched = switchCover(original, "university-internship", report.academic, "internship");
    const sections = switched.coverSections!;
    expect(sections.flatMap(({ elements }) => elements).filter(({ field }) => field === "university")).toHaveLength(1);
    expect(sections.find(({ id }) => id === "title")?.elements[1].text).toBe("My internship");
    const minimal = switchCover(original, "minimal-academic", report.academic, "internship");
    expect(minimal.coverSections?.find(({ id }) => id === "department")?.enabled).toBe(false);
  });

});
