import zlib from "node:zlib";
import { applyPresetFormatting, createDefaultReportConfig } from "@/presets";
import type { ChapterItem, ReportConfig, TipTapNode } from "@/types/report";

/**
 * Generates a valid, solid-navy 32x32 PNG data URI for testing college logo embedding.
 */
export function createSamplePngLogoDataUri(): string {
  const width = 32;
  const height = 32;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rawRows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    row[0] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const idx = 1 + x * 3;
      const isBorder = x < 3 || x >= width - 3 || y < 3 || y >= height - 3;
      const isCenterCross = Math.abs(x - width / 2) < 3 || Math.abs(y - height / 2) < 3;
      if (isBorder || isCenterCross) {
        row[idx] = 30;
        row[idx + 1] = 58;
        row[idx + 2] = 138;
      } else {
        row[idx] = 226;
        row[idx + 1] = 232;
        row[idx + 2] = 240;
      }
    }
    rawRows.push(row);
  }

  const compressed = zlib.deflateSync(Buffer.concat(rawRows));
  const pngBuffer = Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);

  return `data:image/png;base64,${pngBuffer.toString("base64")}`;
}

function paragraph(text: string): TipTapNode {
  return {
    type: "paragraph",
    content: [{ type: "text", text }],
  };
}

function makeLongParagraph(seed: string, repeats = 4): TipTapNode {
  const sentence =
    `${seed} In modern academic engineering workflows across Andhra Pradesh and Telangana colleges, structured technical reporting requires consistent typography, verifiable pagination, accurate figure indexing, and clear tabular presentation of experimental metrics. `;
  return paragraph(sentence.repeat(repeats).trim());
}

function makeRichTable(rowsCount: number, caption: string): TipTapNode {
  const headerRow: TipTapNode = {
    type: "tableRow",
    content: [
      { type: "tableHeader", content: [paragraph("Module / Metric")] },
      { type: "tableHeader", content: [paragraph("Baseline")] },
      { type: "tableHeader", content: [paragraph("Proposed System")] },
      { type: "tableHeader", content: [paragraph("Remarks")] },
    ],
  };

  const dataRows: TipTapNode[] = [];
  for (let i = 1; i <= rowsCount; i++) {
    dataRows.push({
      type: "tableRow",
      content: [
        { type: "tableCell", content: [paragraph(`Test Case ${i}: Evaluation Batch`)] },
        { type: "tableCell", content: [paragraph(`${72 + (i % 15)}%`)] },
        { type: "tableCell", content: [paragraph(`${91 + (i % 8)}%`)] },
        {
          type: "tableCell",
          content: [
            paragraph(
              `Verified latency ${(12 + (i % 9) * 1.4).toFixed(1)} ms under standard load.`
            ),
          ],
        },
      ],
    });
  }

  return {
    type: "table",
    attrs: { caption },
    content: [headerRow, ...dataRows],
  };
}

export function buildSinglePageReport(): ReportConfig {
  const base = createDefaultReportConfig();
  return {
    ...base,
    id: "single-page-report",
    name: "Single Page Abstract",
    pages: [
      {
        id: "page-abstract",
        type: "abstract",
        title: "Abstract",
        enabled: true,
        placement: "front",
        content: {
          type: "doc",
          content: [
            makeLongParagraph(
              "This concise single-page report summarizes the architecture and validation of Reporter.",
              2
            ),
          ],
        },
      },
    ],
    chapters: [],
    numbering: {
      ...base.numbering,
      enabled: true,
      hiddenPageIds: [],
      romanStartPageId: null,
      arabicStartTarget: { kind: "page", pageId: "page-abstract" },
      arabicStartNumber: 1,
    },
  };
}

export function buildRealisticAcademicReport(options?: {
  coverVariant?: "classic" | "bordered" | "modern" | "university";
  targetChapterCount?: number;
  paragraphsPerChapter?: number;
  includePageBorder?: boolean;
  includeLogo?: boolean;
  longTitle?: boolean;
  studentCount?: number;
}): ReportConfig {
  const base = createDefaultReportConfig();
  const formatting = applyPresetFormatting(
    options?.includePageBorder ? "ap-telangana-engineering" : "generic-academic"
  );
  if (options?.includePageBorder !== undefined) {
    formatting.pageBorder.enabled = options.includePageBorder;
  }

  const studentPool = [
    { id: "s1", name: "Sample Student 1", rollNumber: "DEMO-001" },
    { id: "s2", name: "Sample Student 2", rollNumber: "DEMO-002" },
    { id: "s3", name: "Sample Student 3", rollNumber: "DEMO-003" },
    { id: "s4", name: "Sample Student 4", rollNumber: "DEMO-004" },
    { id: "s5", name: "Sample Student 5", rollNumber: "DEMO-005" },
    { id: "s6", name: "Sample Student 6", rollNumber: "DEMO-006" },
  ];

  const students = studentPool.slice(0, options?.studentCount ?? 4);
  const chapterCount = options?.targetChapterCount ?? 5;
  const parasPerChapter = options?.paragraphsPerChapter ?? 5;

  const chapterTitles = [
    "Introduction",
    "Literature Survey",
    "System Analysis and Architecture",
    "Implementation and Core Modules",
    "Experimental Results and Testing",
    "Deployment and Performance Evaluation",
    "Security and Reliability Analysis",
    "Conclusion and Future Scope",
    "Extended Benchmarks",
    "Case Study Validation",
    "Regulatory Compliance",
    "Maintenance Guidelines",
  ];

  const chapters: ChapterItem[] = [];
  for (let c = 0; c < chapterCount; c++) {
    const title = chapterTitles[c % chapterTitles.length] + (c >= chapterTitles.length ? ` Part ${Math.floor(c / chapterTitles.length) + 1}` : "");
    const nodes: TipTapNode[] = [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Background and Objectives" }],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "This section outlines the primary design goals of " },
          { type: "text", text: title, marks: [{ type: "bold" }] },
          { type: "text", text: " with " },
          { type: "text", text: "verifiable academic formatting", marks: [{ type: "italic" }] },
          { type: "text", text: " and " },
          { type: "text", text: "deterministic pagination", marks: [{ type: "underline" }] },
          { type: "text", text: "." },
        ],
      },
      makeLongParagraph(`Chapter ${c + 1} primary context.`, parasPerChapter),
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [paragraph("Standardized A4 pagination with 1.5-inch binding left margin.")],
          },
          {
            type: "listItem",
            content: [paragraph("Multi-page tables with repeated column headers and no clipped rows.")],
          },
          {
            type: "listItem",
            content: [paragraph("Reserved screenshot placeholders synchronized with List of Figures.")],
          },
        ],
      },
      {
        type: "heading",
        attrs: { level: 3 },
        content: [{ type: "text", text: "Detailed Methodology" }],
      },
      makeLongParagraph(`Chapter ${c + 1} methodology details.`, Math.max(2, Math.floor(parasPerChapter / 2))),
    ];

    if (c === 0) {
      nodes.push({
        type: "codeBlock",
        attrs: { language: "typescript" },
        content: [
          {
            type: "text",
            text: "export function computePageMetrics(pages: number): string {\n  return pages <= 25 ? 'Tier-1 (₹10)' : 'Tier-2 (₹15)';\n}",
          },
        ],
      });
    }

    if (c === 1) {
      nodes.push({
        type: "screenshotPlaceholder",
        attrs: {
          sizePreset: "half",
          caption: "System Architecture Overview Diagram",
          description: "Insert high-resolution architecture diagram here",
        },
      });
    }

    if (c === 2) {
      nodes.push({
        type: "screenshotPlaceholder",
        attrs: {
          sizePreset: "quarter",
          caption: "Database Entity Relationship Flow",
          description: "Quarter-page ER diagram space",
        },
      });
      nodes.push(makeRichTable(28, "Multi-Page Performance Benchmark Comparison"));
    }

    if (c === 3) {
      nodes.push({
        type: "table",
        attrs: { caption: "Module Responsibility Matrix with Spanned Header" },
        content: [
          {
            type: "tableRow",
            content: [
              { type: "tableHeader", attrs: { colspan: 2 }, content: [paragraph("Core Pipeline")] },
              { type: "tableHeader", content: [paragraph("Owner")] },
            ],
          },
          {
            type: "tableRow",
            content: [
              { type: "tableCell", content: [paragraph("Validator")] },
              { type: "tableCell", content: [paragraph("Zod v4 Schema")] },
              { type: "tableCell", content: [paragraph("lib/validation")] },
            ],
          },
          {
            type: "tableRow",
            content: [
              { type: "tableCell", content: [paragraph("Renderer")] },
              { type: "tableCell", content: [paragraph("pdfmake 0.3")] },
              { type: "tableCell", content: [paragraph("lib/pdf")] },
            ],
          },
        ],
      });
    }

    chapters.push({
      id: `ch-${c + 1}`,
      title,
      content: { type: "doc", content: nodes },
    });
  }

  return {
    ...base,
    id: "realistic-report",
    name: "Realistic Academic Project Report",
    academic: {
      ...base.academic,
      collegeName: "Vasavi College of Engineering (Autonomous)",
      collegeLogo: options?.includeLogo ? createSamplePngLogoDataUri() : undefined,
      university: "Osmania University",
      department: "Computer Science and Engineering",
      degree: "Bachelor of Engineering",
      academicYear: "2025-2026",
      projectTitle: options?.longTitle
        ? "Design, Verification, and Scalable Multi-Pass Rendering of Automated Institutional Academic Documentation Workflows for Engineering Graduates"
        : "Intelligent Traffic Flow Prediction and Adaptive Signal Control Using Spatio-Temporal Graph Neural Networks",
      reportType: "major_project",
      teamName: "Batch B-07",
      students,
      place: "Hyderabad",
      submissionDate: "May 2026",
    },
    pages: base.pages.map((p) => {
      if (p.type === "cover") {
        return { ...p, coverVariant: options?.coverVariant ?? "classic" };
      }
      if (p.type === "title") {
        return { ...p, enabled: true };
      }
      if (p.type === "approval") {
        return { ...p, enabled: true };
      }
      if (p.type === "references") {
        return {
          ...p,
          enabled: true,
          content: {
            type: "doc",
            content: [
              paragraph("[1] Kipf, T. N., & Welling, M. (2017). Semi-Supervised Classification with Graph Convolutional Networks. ICLR."),
              paragraph("[2] Yu, B., Yin, H., & Zhu, Z. (2018). Spatio-Temporal Graph Convolutional Networks: A Deep Learning Framework for Traffic Forecasting. IJCAI."),
              paragraph("[3] Jawaharlal Nehru Technological University Hyderabad. Academic Project Report Formatting Guidelines (2024)."),
            ],
          },
        };
      }
      return p;
    }),
    chapters,
    formatting,
  };
}
