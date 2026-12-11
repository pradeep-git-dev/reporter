import { describe, expect, it } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { generateReportPdf } from "@/lib/pdf/renderer";
import { defaultTemplateContent } from "@/lib/pdf/template-content";
import { reportConfigSchema } from "@/lib/validation/reportSchema";
import { createDefaultReportConfig } from "@/presets";
import type { ReportConfig } from "@/types/report";

async function textItems(report: ReportConfig) {
  const { buffer } = await generateReportPdf(reportConfigSchema.parse(report));
  const loading = getDocument({ data: new Uint8Array(buffer) });
  try {
    const page = await (await loading.promise).getPage(1);
    await page.getOperatorList();
    const { items } = await page.getTextContent();
    return items.filter((item) => "str" in item).map((item) => ({
      text: item.str, height: item.height, position: item.transform.slice(4),
    }));
  } finally {
    await loading.destroy();
  }
}

describe("preliminary rich typography", () => {
  it.each(["bonafide", "declaration", "acknowledgement", "abstract", "submission", "approval"] as const)(
    "does not change the %s template when persisting its unchanged initial content", async (type) => {
      const report = createDefaultReportConfig();
      const page = { ...report.pages.find((item) => item.type === type)!, enabled: true };
      report.pages = [page];
      report.chapters = [];
      const before = await textItems(report);
      page.content = defaultTemplateContent(type);
      expect(await textItems(report)).toEqual(before);
    }
  );

  it("renders an explicitly styled heading and academic token without flattening their typography", async () => {
    const report = createDefaultReportConfig();
    report.pages = [{ ...report.pages.find((item) => item.type === "bonafide")!, content: {
      type: "doc",
      content: [{
        type: "heading", attrs: { level: 2, textAlign: "right" },
        content: [{ type: "text", text: "Placement Record", marks: [
          { type: "italic" }, { type: "underline" }, { type: "textStyle", attrs: { fontSize: "32px", fontFamily: "Roboto" } },
        ] }],
      }, {
        type: "paragraph", attrs: { textAlign: "center" },
        content: [{ type: "text", text: "{{students}}", marks: [
          { type: "bold" }, { type: "textStyle", attrs: { fontSize: 18 } },
        ] }],
      }],
    } }];
    report.chapters = [];
    const items = await textItems(report);
    const heading = items.find((item) => item.text === "Placement Record");
    expect(heading?.height).toBeCloseTo(24);
    expect(heading?.position[0]).toBeGreaterThan(280);
    expect(items.find((item) => item.text.includes("Sample Student 1"))?.height).toBeCloseTo(18);
    expect(items.some((item) => item.text.includes("Sample Guide"))).toBe(true);
  });
});
