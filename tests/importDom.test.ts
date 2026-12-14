// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { parseReport } from "@/lib/import/parse";
import { safeSvg } from "@/lib/figures/render";

describe("pasted document hierarchy", () => {
  it("recognizes Markdown chapters, nested headings, lists, tables and fenced figures", () => {
    const [one, two] = parseReport(
      "# Introduction\n\n## Context\n\n### Prior work\n- Item\n\n1. First\n2. Second\n\n|A|B|\n|-|-|\n|1|2|\n\n```mermaid\nflowchart TD\n A-->B\n```\n\n2. CONCLUSIONS",
      false,
      true,
    );
    expect(one.title).toBe("Introduction");
    expect(one.content.content.map((n) => n.type)).toEqual([
      "heading",
      "heading",
      "bulletList",
      "orderedList",
      "table",
      "reportFigure",
    ]);
    expect(two.title).toBe("CONCLUSIONS");
  });
  it("preserves semantic Docs tables, styled spans and Word headings and breaks", () => {
    const [chapter] = parseReport(
      '<p class="MsoHeading1">Methods</p><h2>Table</h2><table><tr><td colspan="2"><span style="font-weight:700;font-style:italic">Trial</span></td></tr></table><div style="break-before:page">Results</div>',
      true,
      true,
    );
    expect(chapter.title).toBe("Methods");
    const cell = chapter.content.content[1].content?.[0].content?.[0];
    expect(cell?.attrs?.colspan).toBe(2);
    expect(
      cell?.content?.[0].content?.[0].marks?.map((m) => m.type).sort(),
    ).toEqual(["bold", "italic"]);
    expect(chapter.content.content.map((n) => n.type)).toContain("pageBreak");
  });
  it("converts Word list paragraphs and preserves numbering", () => {
    const [ch] = parseReport(
      '<h1>Tasks</h1><p class="MsoListParagraph"><span style="mso-list:Ignore">3. </span>Survey</p><p class="MsoListParagraph"><span style="mso-list:Ignore">4. </span>Review</p>',
      true,
      true,
    );
    expect(ch.content.content[0].type).toBe("orderedList");
    expect(ch.content.content[0].attrs?.start).toBe(3);
    expect(ch.content.content[0].content).toHaveLength(2);
  });
  it("bounds input and preserves fences pasted as office paragraphs", () => {
    expect(() => parseReport("a".repeat(500001), false, true)).toThrow();
    const [ch] = parseReport(
      "<h1>Flow</h1><p>```mermaid</p><p>invalid source</p><p>```</p>",
      true,
      true,
    );
    expect(ch.content.content[0].attrs?.source).toBe("invalid source");
  });
});

describe("SVG raster input", () => {
  it("removes active elements and external references", () => {
    const { root } = safeSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><script>alert(1)</script><image href="https://example.org/test"/><rect onclick="alert(1)" width="20" height="20"/></svg>',
    );
    expect(root.querySelector("script,image,[onclick],[href]")).toBeNull();
    expect(root.getAttribute("width")).toBe("200");
  });
  it("rejects CSS fetches, HTML labels and invalid dimensions", () => {
    for (const svg of [
      '<svg viewBox="0 0 1 1"><style>rect{fill:url(https://example.org)}</style></svg>',
      '<svg viewBox="0 0 1 1"><foreignObject/></svg>',
      '<svg viewBox="0 0 -1 10"/>',
    ])
      expect(() => safeSvg(svg)).toThrow();
  });
});
