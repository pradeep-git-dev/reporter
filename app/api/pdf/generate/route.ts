import { FigureImageError } from "@/lib/pdf/figure-images";
import { prepareStandalone, standaloneRequest, StandaloneDetailsError } from "@/lib/validation/standaloneReport";
import { sanitizeFilename } from "@/lib/pdf/units";
import type { ReportConfig } from "@/types/report";
import { CoverLayoutError } from "@/lib/pdf/cover";
import { EmptyReportError, generateReportPdf, PageLimitError } from "@/lib/pdf/renderer";
import { reportConfigSchema } from "@/lib/validation/reportSchema";

import { decodeReportRequest, RequestSizeError } from "@/lib/pdf/request-decode";
import { PdfSizeError } from "@/lib/pdf/limits";

export const maxDuration = 120;

let activeRenders = 0;
const maxActiveRenders = 2;

export async function POST(request: Request) {
  if (activeRenders >= maxActiveRenders) {
    return Response.json({ error: "The PDF renderer is busy. Try again shortly." }, { status: 503 });
  }

  activeRenders += 1;
  try {
    let input: unknown;
    let receivedBytes: number;
    try {
      ({ input, receivedBytes } = await decodeReportRequest(request));
    } catch (error) {
      if (error instanceof RequestSizeError) return Response.json({ error: "Report data exceeds the request limit. Reduce image complexity or export selected pages." }, { status: 413 });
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
    // A genuine streamed response avoids Vercel's buffered-response limit.
    // The entire file has already been validated before sending headers.
    let offset = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        const end = Math.min(offset + 64 * 1024, pdf.buffer.byteLength);
        controller.enqueue(new Uint8Array(pdf.buffer.subarray(offset, end)));
        offset = end;
        if (offset === pdf.buffer.byteLength) controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "X-Page-Count": String(pdf.pageCount),
        "X-PDF-Bytes": String(pdf.buffer.byteLength),
        "X-Report-Request-Bytes": String(receivedBytes),
        "X-Report-Sections": JSON.stringify(pdf.sections),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof PdfSizeError || error instanceof EmptyReportError || error instanceof FigureImageError || error instanceof PageLimitError || error instanceof CoverLayoutError) {
      return Response.json({ error: error.message }, { status: 422 });
    }
    return Response.json({ error: "Could not generate the PDF. Check the report content and try again." }, { status: 500 });
  } finally {
    activeRenders -= 1;
  }
}
