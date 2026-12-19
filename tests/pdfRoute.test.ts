import { gzipSync } from "node:zlib";
import { MAX_PDF_BYTES, COMPRESSED_REPORT_TYPE, MAX_DECODED_REPORT_BYTES, validatePdfLimits } from "@/lib/pdf/limits";
import { serializeReportAssets } from "@/lib/pdf/request-assets";
import { readPdfResponse } from "@/lib/pdf/response";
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

  it("accepts compressed asset-deduplicated reports and streams validated PDF bytes", async () => {
    const report = buildRealisticAcademicReport({ includeLogo: true });
    const text = serializeReportAssets(report);
    const response = await POST(new Request("http://localhost/api/pdf/generate", {
      method: "POST",
      headers: { "Content-Type": COMPRESSED_REPORT_TYPE },
      body: new Uint8Array(gzipSync(text)),
    }));
    expect(response.status).toBe(200);
    const { bytes, count } = await readPdfResponse(response);
    expect(bytes.byteLength).toBe(Number(response.headers.get("X-PDF-Bytes")));
    expect(count).toBe((await PDFDocument.load(bytes)).getPageCount());
    expect(bytes.byteLength).toBeLessThan(MAX_PDF_BYTES);
  });

  it("rejects a gzip body that expands beyond the decoded request limit", async () => {
    const response = await POST(new Request("http://localhost/api/pdf/generate", {
      method: "POST", headers: { "Content-Type": COMPRESSED_REPORT_TYPE },
      body: new Uint8Array(gzipSync(Buffer.alloc(MAX_DECODED_REPORT_BYTES + 1, 32))),
    }));
    expect(response.status).toBe(413);
  });

  it("enforces strict page and byte boundaries", () => {
    expect(() => validatePdfLimits(120, MAX_PDF_BYTES - 1)).not.toThrow();
    expect(() => validatePdfLimits(120, MAX_PDF_BYTES)).toThrow(/below 5 MB/);
    expect(() => validatePdfLimits(121, 1000)).toThrow(/120 pages/);
  });

  it("rejects malformed, invalid, and oversized requests", async () => {
    expect((await submit("{")).status).toBe(400);
    expect((await submit("{}")).status).toBe(400);
    expect((await submit("{}", { "content-length": String(MAX_REPORT_PAYLOAD_BYTES + 1) })).status).toBe(413);
    expect((await submit(" ".repeat(MAX_REPORT_PAYLOAD_BYTES + 1))).status).toBe(413);
  });
});
