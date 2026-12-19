import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { MAX_PDF_BYTES } from "@/lib/pdf/limits";
import { PDFDocument } from "pdf-lib";
import { generateReportPdf, PageLimitError } from "@/lib/pdf/renderer";
import { computePageNumberPlan } from "@/lib/pdf/numbering";
import {
  buildRealisticAcademicReport,
  buildSinglePageReport,
} from "./fixtures/sampleReports";
import type { ReportConfig, TipTapNode } from "@/types/report";

function buildExactPageCountReport(targetPages: number): ReportConfig {
  // Base single-page report starts at 1 page; add explicit page breaks + realistic chapter content to hit exact targetPages
  const base = buildSinglePageReport();
  base.name = `Exact ${targetPages}-Page Report`;
  base.academic.projectTitle = `Verification Report (${targetPages} Pages)`;

  const nodes: TipTapNode[] = [];
  for (let p = 2; p <= targetPages; p++) {
    if (p > 2) {
      nodes.push({ type: "pageBreak" });
    }
    nodes.push({
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: `Section for Page ${p}` }],
    });
    nodes.push({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: `Verified academic content block rendered on physical page ${p} of ${targetPages}.`,
        },
      ],
    });
  }

  base.chapters =
    targetPages > 1
      ? [
          {
            id: "ch-1",
            title: "Verification Chapters",
            content: { type: "doc", content: nodes },
          },
        ]
      : [];

  return base;
}

describe("PDF Engine", () => {
  it("generates a valid 1-page PDF with exact page count and pricing", async () => {
    const report = buildSinglePageReport();
    const res = await generateReportPdf(report);

    expect(res.pageCount).toBe(1);
    expect(res.pricing.amountInr).toBe(10);
    expect(res.filename).toBe(
      "Design-and-Implementation-of-an-Academic-Report-Generation-System.pdf"
    );

    const loaded = await PDFDocument.load(res.buffer);
    expect(loaded.getPageCount()).toBe(1);
    const firstPage = loaded.getPage(0);
    expect(Math.round(firstPage.getWidth())).toBe(595); // A4 width
    expect(Math.round(firstPage.getHeight())).toBe(842); // A4 height
  });

  it("generates realistic multi-chapter report with TOC, LOF, LOT, Roman/Arabic numbering, and all 4 cover variants", async () => {
    for (const variant of ["classic", "bordered", "modern", "university"] as const) {
      const report = buildRealisticAcademicReport({
        coverVariant: variant,
        targetChapterCount: 5,
        paragraphsPerChapter: 4,
        includeLogo: true,
        includePageBorder: variant === "classic" || variant === "university",
        longTitle: variant === "bordered",
        studentCount: variant === "modern" ? 6 : 4,
      });

      const res = await generateReportPdf(report);
      expect(res.pageCount).toBeGreaterThanOrEqual(15);
      expect(res.tocEntries.length).toBeGreaterThan(5);
      expect(res.figureEntries.length).toBe(2);
      expect(res.tableEntries.length).toBe(2);

      // Acknowledgement should be Roman 'i'
      const ackEntry = res.tocEntries.find((e) => e.title === "Acknowledgement");
      expect(ackEntry?.pageLabel).toBe("i");

      // Chapter 1 should start Arabic '1'
      const ch1Entry = res.tocEntries.find((e) => e.title.startsWith("1. "));
      expect(ch1Entry?.pageLabel).toBe("1");

      // Verify embedded fonts exist in the PDF stream
      const pdfText = res.buffer.toString("latin1");
      expect(pdfText).toContain("LiberationSerif");
    }
  }, 30000);

  it("supports starting Arabic numbering from Abstract", async () => {
    const report = buildRealisticAcademicReport({
      targetChapterCount: 2,
      paragraphsPerChapter: 2,
    });
    report.numbering.romanStartPageId = null;
    report.numbering.arabicStartTarget = { kind: "page", pageId: "page-abstract" };
    report.numbering.arabicStartNumber = 1;

    const res = await generateReportPdf(report);
    const abstractEntry = res.tocEntries.find((e) => e.title === "Abstract");
    expect(abstractEntry?.pageLabel).toBe("1");

    const ch1Entry = res.tocEntries.find((e) => e.title.startsWith("1. "));
    expect(Number(ch1Entry?.pageLabel)).toBeGreaterThan(1);
  });

  it("supports manual page breaks, blank pages, and full-page screenshot placeholders", async () => {
    const report = buildRealisticAcademicReport({
      targetChapterCount: 1,
      paragraphsPerChapter: 1,
    });
    const extraNodes: TipTapNode[] = [
      { type: "pageBreak" },
      {
        type: "screenshotPlaceholder",
        attrs: {
          sizePreset: "full",
          caption: "Full Page Deployment Topology",
        },
      },
      { type: "blankPage" },
      {
        type: "paragraph",
        content: [{ type: "text", text: "Content immediately after blank page." }],
      },
    ];
    report.chapters[0].content.content.push(...extraNodes);

    const res = await generateReportPdf(report);
    expect(res.figureEntries.some((f) => f.caption === "Full Page Deployment Topology")).toBe(true);
    expect(res.pageCount).toBeGreaterThanOrEqual(10);
  });

  it("computes hidden, Roman, and Arabic page number plan accurately", () => {
    const plan = computePageNumberPlan(
      10,
      [
        { kind: "page", id: "p-cover", pageType: "cover", startPhysicalPage: 1 },
        { kind: "page", id: "p-cert", pageType: "bonafide", startPhysicalPage: 2 },
        { kind: "page", id: "p-ack", pageType: "acknowledgement", startPhysicalPage: 3 },
        { kind: "page", id: "p-abs", pageType: "abstract", startPhysicalPage: 4 },
        { kind: "chapter", id: "ch-1", startPhysicalPage: 5 },
      ],
      new Set([7]),
      {
        enabled: true,
        position: "footer",
        alignment: "center",
        hiddenPageIds: ["p-cover", "p-cert"],
        romanStartPageId: "p-ack",
        romanStartNumber: 1,
        arabicStartTarget: { kind: "first_chapter" },
        arabicStartNumber: 1,
        toc: {
          includeSubsections: true,
          includeSubSubsections: false,
          includeFrontMatter: true,
          includeBackMatter: true,
          dotLeader: true,
        },
      }
    );

    expect(plan.byPhysicalPage.get(1)?.visible).toBe(false);
    expect(plan.byPhysicalPage.get(2)?.visible).toBe(false);
    expect(plan.byPhysicalPage.get(3)).toMatchObject({ visible: true, label: "i" });
    expect(plan.byPhysicalPage.get(4)).toMatchObject({ visible: true, label: "ii" });
    expect(plan.byPhysicalPage.get(5)).toMatchObject({ visible: true, label: "1" });
    expect(plan.byPhysicalPage.get(7)?.visible).toBe(false); // blank page
    expect(plan.byPhysicalPage.get(8)).toMatchObject({ visible: true, label: "4" });
  });

  it("generates exact 20, 25, 26, 50, 100, and 120-page reports with matching pricing tiers", async () => {
    for (const [target, expectedInr] of [
      [20, 10],
      [25, 10],
      [26, 15],
      [50, 15],
      [100, 15],
      [120, 15],
    ] as const) {
      const report = buildExactPageCountReport(target);
      const res = await generateReportPdf(report, { enforcePageLimit: true });
      expect(res.pageCount).toBe(target);
      expect(res.pricing.amountInr).toBe(expectedInr);
      expect(res.pricing.allowed).toBe(true);
      expect(res.buffer.byteLength).toBeLessThan(MAX_PDF_BYTES);
      expect((await PDFDocument.load(res.buffer)).getPageCount()).toBe(target);
    }
  }, 30000);

  it("compresses and deduplicates an image-heavy 120-page report", async () => {
    const report = buildExactPageCountReport(120);
    // Deliberately high-entropy RGB fixtures exercise adaptive compression.
    const images: string[] = [];
    let seed = 123456789;
    for (let i = 0; i < 18; i++) {
      const pixels = Buffer.alloc(400 * 300 * 3);
      for (let j = 0; j < pixels.length; j++) {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        pixels[j] = seed & 255;
      }
      const png = await sharp(pixels, { raw: { width: 400, height: 300, channels: 3 } }).png().toBuffer();
      images.push("data:image/png;base64," + png.toString("base64"));
    }
    let figure = 0;
    const nodes = report.chapters[0].content.content.flatMap(node => node.type === "paragraph"
      ? [node, { type: "reportFigure", attrs: { png: images[figure++ % images.length], width: 260, caption: `Evidence ${figure}` } }]
      : [node]);
    report.chapters[0].content.content = nodes;
    const original = nodes.find(node => node.type === "reportFigure")?.attrs?.png;
    const result = await generateReportPdf(report, { enforcePageLimit: true });
    expect(result.pageCount).toBe(120);
    expect(result.figureEntries).toHaveLength(119);
    expect(result.figureEntries.at(-1)?.numberLabel).toBe("1.119");
    expect(result.buffer.byteLength).toBeLessThan(MAX_PDF_BYTES);
    expect(result.buffer.byteLength).toBeGreaterThan(1_000_000);
    expect((await PDFDocument.load(result.buffer)).getPageCount()).toBe(120);
    expect(nodes.find(node => node.type === "reportFigure")?.attrs?.png).toBe(original);
    console.log(`120-page image-heavy PDF: ${result.buffer.byteLength} bytes`);
  }, 120000);

  it("returns a size error when image compression cannot fit the report", async () => {
    const report = buildExactPageCountReport(10);
    const images: string[] = [];
    for (let i = 0; i < 9; i++) {
      const png = await sharp(randomBytes(1000 * 1000 * 3), {
        raw: { width: 1000, height: 1000, channels: 3 },
      }).png().toBuffer();
      images.push("data:image/png;base64," + png.toString("base64"));
    }
    let index = 0;
    report.chapters[0].content.content = report.chapters[0].content.content.flatMap(node =>
      node.type === "paragraph" ? [node, { type: "reportFigure", attrs: {
        png: images[index++], width: 250, caption: "Dense image",
      } }] : [node]);
    await expect(generateReportPdf(report, { enforcePageLimit: true })).rejects.toThrow(/below 5 MB/);
  }, 120000);

  it("enforces the 120-page cap when enforcePageLimit is enabled", async () => {
    const bigReport = buildExactPageCountReport(121);
    const unconstrained = await generateReportPdf(bigReport);
    expect(unconstrained.pageCount).toBe(121);
    expect(unconstrained.pricing.allowed).toBe(false);

    await expect(
      generateReportPdf(bigReport, { enforcePageLimit: true })
    ).rejects.toThrow(PageLimitError);
  }, 30000);
});
