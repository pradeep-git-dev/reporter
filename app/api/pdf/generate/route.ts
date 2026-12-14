import { FigureImageError } from "@/lib/pdf/figure-images";
import { prepareStandalone, standaloneRequest, StandaloneDetailsError } from "@/lib/validation/standaloneReport";
import { sanitizeFilename } from "@/lib/pdf/units";
import type { ReportConfig } from "@/types/report";
import { CoverLayoutError } from "@/lib/pdf/cover";
import { EmptyReportError, generateReportPdf, PageLimitError } from "@/lib/pdf/renderer";
import { MAX_REPORT_PAYLOAD_BYTES, reportConfigSchema } from "@/lib/validation/reportSchema";

let activeRenders = 0;
const maxActiveRenders = 2;

export async function POST(request: Request) {
  if (activeRenders >= maxActiveRenders) {
    return Response.json({ error: "The PDF renderer is busy. Try again shortly." }, { status: 503 });
  }

  activeRenders += 1;
  try {
    if (Number(request.headers.get("content-length")) > MAX_REPORT_PAYLOAD_BYTES) {
      return Response.json({ error: "Report data exceeds 5 MB." }, { status: 413 });
    }

    const reader = request.body?.getReader();
    if (!reader) {
      return Response.json({ error: "A JSON report is required." }, { status: 400 });
    }

    const decoder = new TextDecoder();
    let body = "";
    let bytes = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_REPORT_PAYLOAD_BYTES) {
          void reader.cancel().catch(() => {});
          return Response.json({ error: "Report data exceeds 5 MB." }, { status: 413 });
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    } finally {
      reader.releaseLock();
    }

    let input: unknown;
    try {
      input = JSON.parse(body);
    } catch {
      return Response.json({ error: "Invalid JSON report." }, { status: 400 });
    }

    const standalone = typeof input === "object" && input !== null && "mode" in input && input.mode === "standalone";
    let report: ReportConfig;
    try {
      if (standalone) {
        const parsed = standaloneRequest.parse(input);
        // Keep the submitted list order and indexes for the section table.
        report = prepareStandalone(parsed.report);
      } else {
        report = reportConfigSchema.parse(input);
      }
    } catch (cause) {
      if (cause instanceof StandaloneDetailsError) return Response.json({ error: cause.message }, { status: 400 });
      if (cause && typeof cause === "object" && "issues" in cause && Array.isArray(cause.issues)) {
        const issue = cause.issues[0];
        return Response.json({ error: `${issue.path.join(".")}: ${issue.message}` }, { status: 400 });
      }
      return Response.json({ error: "Invalid or excessively nested JSON report." }, { status: 400 });
    }
    if (!standalone && report.reportKind === "internship" && (!report.academic.organization || !report.academic.internshipDuration)) {
      return Response.json({ error: "Enter the internship organization and duration in Details." }, { status: 400 });
    }
    if (!report.chapters.some((chapter) => chapter.enabled !== false) && !report.pages.some((page) => page.enabled)) {
      return Response.json({ error: "Choose a report page or chapter to generate." }, { status: 400 });
    }

    const pdf = await generateReportPdf(report, { enforcePageLimit: true });
    const [onlySection] = pdf.sections;
    const sectionName = pdf.sections.length === 1 && onlySection
      ? (onlySection[0] === "page" ? report.pages[onlySection[1]]?.title : report.chapters[onlySection[1]]?.title)
      : undefined;
    const filename = standalone ? `${pdf.filename.replace(/\.pdf$/, "")}-${sanitizeFilename(sectionName ?? "selected pages")}.pdf` : pdf.filename;
    return new Response(new Uint8Array(pdf.buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "X-Page-Count": String(pdf.pageCount),
        "X-Report-Sections": JSON.stringify(pdf.sections),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof EmptyReportError || error instanceof FigureImageError || error instanceof PageLimitError || error instanceof CoverLayoutError) {
      return Response.json({ error: error.message }, { status: 422 });
    }
    return Response.json({ error: "Could not generate the PDF. Check the report content and try again." }, { status: 500 });
  } finally {
    activeRenders -= 1;
  }
}
