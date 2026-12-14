import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/pdf/generate/route";
import { MAX_REPORT_PAYLOAD_BYTES } from "@/lib/validation/reportSchema";
import { buildRealisticAcademicReport } from "./fixtures/sampleReports";

function submit(body: string, headers?: HeadersInit) {
  return POST(new Request("http://localhost/api/pdf/generate", {
    method: "POST", body, headers,
  }));
}

describe("PDF generation endpoint", () => {
  it("returns a downloadable PDF and matching page count for a realistic report", async () => {
    const response = await submit(JSON.stringify(buildRealisticAcademicReport({ includeLogo: true })));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toMatch(/^inline; filename=".+\.pdf"$/);
    const pdf = await PDFDocument.load(await response.arrayBuffer());
    expect(pdf.getPageCount()).toBeGreaterThan(5);
    expect(response.headers.get("x-page-count")).toBe(String(pdf.getPageCount()));
  });

  it("rejects a selected but empty untitled chapter", async () => {
    const report = buildRealisticAcademicReport();
    report.pages = report.pages.map(page => ({ ...page, enabled: false }));
    report.chapters = [{ id: "empty", title: "Untitled chapter", content: { type: "doc", content: [{ type: "paragraph" }] } }];
    const response = await submit(JSON.stringify(report));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "Add report content or enable a report page before generating a PDF." });
  });

  it("does not insert a blank page ahead of a chapter followed by a page break", async () => {
    const report = buildRealisticAcademicReport();
    report.pages = report.pages.map(page => ({ ...page, enabled: false }));
    report.chapters = [{
      id: "outline", title: "CHAPTER I: Introduction", content: { type: "doc", content: [
        { type: "pageBreak" },
        { type: "paragraph", content: [{ type: "text", text: "Body on the next page." }] },
      ] },
    }];
    const response = await submit(JSON.stringify(report));
    expect(response.status).toBe(200);
    const pdf = await PDFDocument.load(await response.arrayBuffer());
    expect(pdf.getPageCount()).toBe(2);
    expect(response.headers.get("X-Page-Count")).toBe("2");
  });

  it("rejects figure data without a valid PNG before PDF composition", async () => {
    const report = buildRealisticAcademicReport();
    report.chapters[0].content.content = [{type: "reportFigure", attrs: {png: "data:image/png;base64,AAAA"}}];
    const response = await submit(JSON.stringify(report));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({error: "Regenerate the diagram or chart before creating the PDF."});
  });

  it("rejects malformed, invalid, and oversized requests", async () => {
    expect((await submit("{")).status).toBe(400);
    expect((await submit("{}")).status).toBe(400);
    expect((await submit("{}", { "content-length": String(MAX_REPORT_PAYLOAD_BYTES + 1) })).status).toBe(413);
    expect((await submit(" ".repeat(MAX_REPORT_PAYLOAD_BYTES + 1))).status).toBe(413);
  });
});
