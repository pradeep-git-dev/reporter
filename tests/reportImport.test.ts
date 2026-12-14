import { describe, expect, it } from "vitest";
import { recognizeChapters, figureFromCode } from "@/lib/import/structure";
import { parseChart, histogram } from "@/lib/figures/chart";
import { chartSvg } from "@/lib/figures/chart-svg";
import { generateReportPdf } from "@/lib/pdf/renderer";
import { buildRealisticAcademicReport } from "./fixtures/sampleReports";
import type { TipTapNode } from "@/types/report";

const para = (text: string): TipTapNode => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const code = (language: string, text: string) =>
  figureFromCode({ ...para(text), type: "codeBlock", attrs: { language } });
describe("import structure", () => {
  it("retains ambiguous text and empty sections and recognizes numbered headings", () => {
    const chapter = recognizeChapters(
      [
        "UPPERCASE NOTE",
        "CHAPTER 2 – RESULTS",
        "2.1 Results",
        "2.1.1 Data",
        "3. Conclusions",
      ].map(para),
      true,
    );
    expect(chapter.map((c) => c.title)).toEqual([
      "Untitled chapter",
      "CHAPTER 2 – RESULTS",
    ]);
    expect(chapter[1].content.content.map((n) => n.attrs?.level)).toEqual([
      2, 3, undefined,
    ]);
    expect(recognizeChapters([para("1. Introduction")], false)[0].title).toBe(
      "Untitled chapter",
    );
  });
  it("recognizes figures without changing ordinary code", () => {
    expect(code("", "flowchart TD\nA-->B").attrs?.kind).toBe("mermaid");
    expect(code("json", '{"type":"bar","data":[]}').attrs?.kind).toBe("chart");
    expect(code("mermaid", "invalid").attrs?.source).toBe("invalid");
    expect(code("javascript", "return 42").type).toBe("codeBlock");
  });
});
describe("native data charts", () => {
  for (const type of ["pie", "bar", "line", "scatter", "histogram"])
    it("renders " + type + " as SVG", () => {
      expect(
        chartSvg(
          JSON.stringify({
            type,
            data: [
              { name: "A", value: 1 },
              { name: "B", value: 2 },
            ],
          }),
        ),
      ).toContain("<svg");
    });
  it("bounds datasets and validates numbers", () => {
    for (const value of [
      "{",
      '{"type":"line","data":[]}',
      JSON.stringify({
        type: "bar",
        data: Array(501).fill({ name: "A", value: 1 }),
      }),
    ])
      expect(() => parseChart(value)).toThrow();
    expect(histogram([0, 0, 2, 3, 4]).reduce((n, b) => n + b.value, 0)).toBe(5);
  });
});
it("numbers figures by chapter and retains final layout references", async () => {
  const report = buildRealisticAcademicReport({ includeLogo: true });
  const png = report.academic.collegeLogo!;
  report.pages = report.pages
    .filter((p) => ["toc", "list_of_figures"].includes(p.type))
    .map((p) => ({ ...p, enabled: true }));
  report.formatting.autoNumberChapters = false;
  report.numbering.toc.includeSubSubsections = true;
  report.chapters = [1, 2].map((i) => ({
    id: "ch" + i,
    title: "Study " + i,
    content: {
      type: "doc",
      content: [
        { ...para("Overview"), type: "heading", attrs: { level: 2 } },
        para("Before"),
        { type: "reportFigure", attrs: { png, caption: "Network" } },
        { type: "pageBreak" },
        { ...para("Methods"), type: "heading", attrs: { level: 4 } },
        {
          ...para("Private heading"),
          type: "heading",
          attrs: { level: 2, excludeToc: true },
        },
        { type: "reportFigure", attrs: { png, caption: "Results" } },
        para("After"),
      ],
    },
  }));
  const pdf = await generateReportPdf(report);
  expect(pdf.figureEntries.map((f) => f.numberLabel)).toEqual([
    "1.1",
    "1.2",
    "2.1",
    "2.2",
  ]);
  expect(pdf.tocEntries.some((e) => e.title.includes("Private heading"))).toBe(
    false,
  );
  const methods = pdf.tocEntries.filter((e) => e.title.includes("Methods"));
  expect(methods.map((e) => e.pageLabel)).toEqual([
    pdf.figureEntries[1].pageLabel,
    pdf.figureEntries[3].pageLabel,
  ]);
  expect(methods[0].pageLabel).not.toBe(pdf.figureEntries[0].pageLabel);
});
