import { CoverLayoutError } from "@/lib/pdf/cover";
import { generateReportPdf, PageLimitError } from "@/lib/pdf/renderer";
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

    let report;
    try {
      report = reportConfigSchema.safeParse(JSON.parse(body));
    } catch {
      return Response.json({ error: "Invalid or excessively nested JSON report." }, { status: 400 });
    }
    if (!report.success) {
      const issue = report.error.issues[0];
      return Response.json({ error: `${issue.path.join(".")}: ${issue.message}` }, { status: 400 });
    }
    if (report.data.reportKind === "internship" && (!report.data.academic.organization || !report.data.academic.internshipDuration)) {
      return Response.json({ error: "Enter the internship organization and duration in Details." }, { status: 400 });
    }
    if (!report.data.chapters.some((chapter) => chapter.enabled !== false) && !report.data.pages.some((page) => page.enabled)) {
      return Response.json({ error: "Enable a template or add a chapter first." }, { status: 400 });
    }

    const pdf = await generateReportPdf(report.data, { enforcePageLimit: true });
    return new Response(new Uint8Array(pdf.buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${pdf.filename}"`,
        "X-Page-Count": String(pdf.pageCount),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof PageLimitError || error instanceof CoverLayoutError) {
      return Response.json({ error: error.message }, { status: 422 });
    }
    return Response.json({ error: "Could not generate the PDF. Check the report content and try again." }, { status: 500 });
  } finally {
    activeRenders -= 1;
  }
}
