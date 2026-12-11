import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/pdf/generate/route";
import { extractPdfPages } from "@/lib/pdf/extract-pages";
import { parsePageSelection, type SectionPages } from "@/lib/pdf/page-selection";
import { generateReportPdf } from "@/lib/pdf/renderer";
import { createReport } from "@/presets/report-kinds";
import { createDefaultReportConfig } from "@/presets";
import type { ReportConfig, TipTapNode } from "@/types/report";

function paragraph(text: string): TipTapNode {
  return { type: "paragraph", content: [{ type: "text", text }] };
}

function request(report: ReportConfig, standalone = false) {
  return POST(new Request("http://localhost/api/pdf/generate", {
    method: "POST",
    body: JSON.stringify(standalone ? { mode: "standalone", report } : report),
  }));
}

async function pdfText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdf = await task.promise;
    return await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
      const page = await pdf.getPage(index + 1);
      return (await page.getTextContent()).items.flatMap((item) => "str" in item ? [item.str] : []).join(" ");
    }));
  } finally {
    await task.destroy();
  }
}

describe("PDF downloads", () => {
  it("validates custom ranges and sorts and deduplicates physical pages", () => {
    expect(parsePageSelection("8–10, 2, 3-5, 4, 8", 10)).toEqual({ pages: [2, 3, 4, 5, 8, 9, 10] });
    for (const invalid of ["", "0", "11", "6-2", "3,,4", "2.5", "-1", "1-"]) {
      expect(parsePageSelection(invalid, 10).pages).toEqual([]);
      expect(parsePageSelection(invalid, 10).error).toBeTruthy();
    }
  });

  it("reports all pages of a section and shared boundaries, then copies pages in original order", async () => {
    const report = createDefaultReportConfig();
    report.pages = [report.pages[0]];
    report.formatting.chapterPageBreak = false;
    report.chapters = [
      { id: "route-one", title: "Route one", content: { type: "doc", content: [
        paragraph("First route observation"), { type: "pageBreak" }, paragraph("Second route observation"),
        { type: "pageBreak" }, paragraph("Third route observation"),
      ] } },
      { id: "route-two", title: "Route two", content: { type: "doc", content: [paragraph("Shared sheet observation")] } },
    ];
    const result = await generateReportPdf(report);
    expect(result.sections).toEqual([["page", 0, 1, 1], ["chapter", 0, 2, 4], ["chapter", 1, 4, 4]]);
    const response = await request(report);
    expect(JSON.parse(response.headers.get("X-Report-Sections")!)).toEqual(result.sections);
    const sourceText = await pdfText(result.buffer);
    const output = await extractPdfPages(result.buffer, [4, 2, 4]);
    const outputText = await pdfText(output);
    expect(outputText).toEqual([sourceText[1], sourceText[3]]);
    expect(outputText[1]).toContain("Shared sheet observation");
    expect((await PDFDocument.load(result.buffer)).getPageCount()).toBe(4);
    await expect(extractPdfPages(result.buffer, [5])).rejects.toThrow(/valid PDF page/);
    await expect(extractPdfPages(result.buffer, [])).rejects.toThrow(/valid PDF page/);
  });

  it("generates just a cover and a certificate from relevant details only", async () => {
    const report = createReport("academic");
    report.pages = report.pages.filter((page) => page.type === "cover" || page.type === "bonafide");
    report.chapters = [];
    report.academic.projectTitle = "Bus reliability survey";
    report.academic.collegeName = "Example College";
    report.academic.students = [{ id: "sample", name: "Sample Surveyor", rollNumber: "DEMO-1" }];
    const full = await request(report);
    expect(full.status).toBe(400);
    const partial = await request(report, true);
    expect(partial.status).toBe(200);
    expect(partial.headers.get("X-Page-Count")).toBe("2");
    expect(partial.headers.get("Content-Disposition")).toContain("selected-pages.pdf");
    expect(JSON.parse(partial.headers.get("X-Report-Sections")!) as SectionPages[]).toEqual([
      ["page", 0, 1, 1], ["page", 1, 2, 2],
    ]);
    const text = await pdfText(new Uint8Array(await partial.arrayBuffer()));
    expect(text[1]).toContain("This certifies that Sample Surveyor");
    expect(text[1]).not.toContain("degree of  in");
    expect(text[1]).not.toContain("DEPARTMENT OF");
    expect(text[1]).not.toContain("Dept. of");
    report.pages = report.pages.slice(0, 1);
    const cover = await request(report, true);
    expect(cover.headers.get("X-Page-Count")).toBe("1");
    expect(cover.headers.get("Content-Disposition")).toContain("Cover-Page.pdf");
    report.academic.students[0].rollNumber = "";
    const missing = await request(report, true);
    expect(missing.status).toBe(400);
    expect((await missing.json()).error).toMatch(/roll number.*Cover Page/);
  });

  it("renders a standalone edited abstract without requiring a project, student, or department", async () => {
    const report = createReport("seminar");
    report.pages = [{
      ...report.pages.find((page) => page.type === "abstract")!,
      content: { type: "doc", content: [paragraph("Technical abstract with no placeholders.")] },
    }];
    report.chapters = [];
    const response = await request(report, true);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Page-Count")).toBe("1");
  });

  it("generates a standalone chapter without including any report templates", async () => {
    const report = createReport("seminar");
    report.pages = [];
    report.chapters = [{ id: "hidden", title: "Hidden", enabled: false, content: { type: "doc", content: [] } }, { id: "notes", title: "Seminar notes", content: { type: "doc", content: [paragraph("Seminar notes.")] } }];
    const response = await request(report, true);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Report-Sections")).toBe('[["chapter",1,1,1]]');
  });

});
