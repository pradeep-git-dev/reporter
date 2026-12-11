import { templateParagraphs } from "./template-content";
import type { Column, Content, TableCell } from "pdfmake/interfaces";
import type {
  AcademicDetails,
  CoverVariant,
  FormattingSettings,
  ReportConfig,
  ReportPage,
  TipTapDoc,
  TipTapNode,
} from "@/types/report";
import { convertTipTapToPdfMake } from "./converter";
import { getReportTypeLabel, withNodeId } from "./units";

export interface TocRenderEntry {
  id: string;
  title: string;
  level: 1 | 2 | 3 | 4;
  pageLabel: string;
}

export interface ListRenderEntry {
  id: string;
  numberLabel: string;
  caption: string;
  pageLabel: string;
}

export interface TemplateRenderContext {
  report: ReportConfig;
  page: ReportPage;
  isFirstPageInDoc: boolean;
  printableWidthPt: number;
  printableHeightPt: number;
  tocEntries: TocRenderEntry[];
  figureEntries: ListRenderEntry[];
  tableEntries: ListRenderEntry[];
  dotLeader: boolean;
}

function formatStudentsInline(academic: AcademicDetails): string {
  return academic.students
    .map((s) => `${s.name} (${s.rollNumber})`)
    .join(", ");
}

export function interpolateTemplateText(
  text: string,
  academic: AcademicDetails,
  extra: Record<string, string> = {}
): string {
  const reportTypeLabel = getReportTypeLabel(
    academic.reportType,
    academic.customReportTypeLabel
  );
  const replacements: Record<string, string> = {
    "{{projectTitle}}": academic.projectTitle,
    "{{collegeName}}": academic.collegeName,
    "{{university}}": academic.university,
    "{{department}}": academic.department,
    "{{degree}}": academic.degree,
    "{{specialization}}": academic.specialization ?? academic.department,
    "{{academicYear}}": academic.academicYear,
    "{{reportType}}": reportTypeLabel,
    "{{students}}": formatStudentsInline(academic),
    "{{teamName}}": academic.teamName ?? "",
    "{{guideName}}": academic.guide?.name ?? "the Project Guide",
    "{{hodName}}": academic.hod?.name ?? "the Head of the Department",
    "{{principalName}}": academic.principal?.name ?? "the Principal",
    "{{submissionDate}}": academic.submissionDate ?? "",
    "{{place}}": academic.place ?? "",
  };

  replacements["{{studentName}}"] = academic.students[0]?.name ?? "";
  replacements["{{rollNumber}}"] = academic.students[0]?.rollNumber ?? "";
  return text.replace(/\{\{(\w+)\}\}/g, (token, key: string) =>
    Object.hasOwn(extra, key) ? extra[key] : replacements[token] ?? token);

}

function interpolateTipTapDoc(
  doc: TipTapDoc,
  academic: AcademicDetails
): TipTapDoc {
  const walk = (node: TipTapNode): TipTapNode => {
    const next: TipTapNode = { ...node };
    if (typeof next.text === "string") {
      next.text = interpolateTemplateText(next.text, academic);
    }
    if (Array.isArray(next.content)) {
      next.content = next.content.map(walk);
    }
    return next;
  };
  return {
    type: "doc",
    content: (doc.content ?? []).map(walk),
  };
}

function buildLogoNode(
  academic: AcademicDetails,
  fitSize = 68,
  alignment: "center" | "left" | "right" = "center"
): Content | null {
  if (!academic.collegeLogo || !academic.collegeLogo.trim()) return null;
  return {
    image: academic.collegeLogo,
    fit: [academic.logoWidthPt ?? fitSize, academic.logoHeightPt ?? fitSize],
    alignment,
    margin: [0, 4, 0, 8],
  };
}

function buildStudentsTable(
  academic: AcademicDetails,
  fontSize: number,
  centered = true
): Content {
  const rows: TableCell[][] = academic.students.map((stu) => [
    {
      text: stu.name,
      fontSize,
      bold: true,
      alignment: "left",
      margin: [4, 2, 8, 2],
    },
    {
      text: stu.rollNumber,
      fontSize,
      alignment: "right",
      margin: [8, 2, 4, 2],
    },
  ]);

  return {
    table: {
      widths: ["*", "auto"],
      body: rows,
    },
    layout: "noBorders",
    alignment: centered ? "center" : "left",
    margin: centered ? [48, 4, 48, 8] : [0, 4, 0, 8],
  };
}

function buildDegreeFulfillmentText(academic: AcademicDetails): string {
  const reportLabel = getReportTypeLabel(
    academic.reportType,
    academic.customReportTypeLabel
  );
  const spec = academic.specialization?.trim()
    ? ` in ${academic.specialization}`
    : ` in ${academic.department}`;
  return `A ${reportLabel} submitted in partial fulfillment of the requirements for the award of the degree of ${academic.degree}${spec}`;
}

function renderCoverClassic(
  academic: AcademicDetails,
  formatting: FormattingSettings,
  isFirst: boolean
): Content {
  const logo = buildLogoNode(academic, 70, "center");
  const baseSize = Math.min(12.5, Math.max(10.5, formatting.bodyFontSize));
  const studentCount = academic.students.length;
  const compact = studentCount > 4 || academic.projectTitle.length > 110;
  const stack: Content[] = [];

  stack.push({
    text: academic.projectTitle.toUpperCase(),
    bold: true,
    fontSize: compact ? 15 : 17,
    alignment: "center",
    lineHeight: 1.3,
    margin: [12, compact ? 10 : 18, 12, 6],
  });

  if (academic.subtitle?.trim()) {
    stack.push({
      text: academic.subtitle.trim(),
      italics: true,
      fontSize: baseSize,
      alignment: "center",
      margin: [16, 0, 16, 8],
    });
  }

  stack.push({
    text: buildDegreeFulfillmentText(academic),
    fontSize: baseSize - 0.5,
    alignment: "center",
    lineHeight: 1.35,
    margin: [20, compact ? 8 : 14, 20, compact ? 8 : 14],
  });

  if (academic.teamName?.trim()) {
    stack.push({
      text: `Team: ${academic.teamName.trim()}`,
      bold: true,
      fontSize: baseSize,
      alignment: "center",
      margin: [0, 2, 0, 4],
    });
  }

  stack.push({
    text: "Submitted by",
    italics: true,
    fontSize: baseSize - 0.5,
    alignment: "center",
    margin: [0, 4, 0, 2],
  });

  stack.push(buildStudentsTable(academic, compact ? baseSize - 1 : baseSize));

  if (academic.guide) {
    stack.push({
      text: "Under the Esteemed Guidance of",
      italics: true,
      fontSize: baseSize - 0.5,
      alignment: "center",
      margin: [0, compact ? 6 : 12, 0, 2],
    });
    stack.push({
      text: academic.guide.name,
      bold: true,
      fontSize: baseSize + 0.5,
      alignment: "center",
    });
    stack.push({
      text: academic.guide.designation,
      fontSize: baseSize - 0.5,
      alignment: "center",
      margin: [0, 1, 0, 6],
    });
  }

  if (logo) {
    stack.push(logo);
  }

  stack.push({
    text: `DEPARTMENT OF ${academic.department.toUpperCase()}`,
    bold: true,
    fontSize: baseSize,
    alignment: "center",
    margin: [8, compact ? 8 : 14, 8, 2],
  });

  stack.push({
    text: academic.collegeName.toUpperCase(),
    bold: true,
    fontSize: baseSize + 0.5,
    alignment: "center",
    margin: [8, 2, 8, 2],
  });

  stack.push({
    text: `(Affiliated to ${academic.university})`,
    fontSize: baseSize - 1,
    alignment: "center",
    margin: [8, 0, 8, 4],
  });

  const footerLine = [academic.place, academic.submissionDate, academic.academicYear]
    .filter((v) => v && v.trim() !== "")
    .join("  •  ");
  stack.push({
    text: footerLine,
    bold: true,
    fontSize: baseSize,
    alignment: "center",
    margin: [0, 8, 0, 0],
  });

  return {
    stack,
    pageBreak: isFirst ? undefined : "before",
  };
}

const coverBorder = {
  hLineWidth: () => 1.5,
  vLineWidth: () => 1.5,
  hLineColor: () => "#0F172A",
  vLineColor: () => "#0F172A",
};

const modernCoverAccent = {
  hLineWidth: () => 0,
  vLineWidth: (index: number) => index === 0 ? 4 : 0,
  vLineColor: () => "#1E293B",
};

function renderCoverBordered(
  academic: AcademicDetails,
  formatting: FormattingSettings,
  isFirst: boolean
): Content {
  const logo = buildLogoNode(academic, 64, "center");
  const baseSize = Math.min(12, Math.max(10, formatting.bodyFontSize));
  const reportLabel = getReportTypeLabel(
    academic.reportType,
    academic.customReportTypeLabel
  );

  const innerStack: Content[] = [
    {
      text: reportLabel.toUpperCase(),
      bold: true,
      fontSize: baseSize + 1,
      alignment: "center",
      color: "#1E293B",
      margin: [0, 8, 0, 10],
    },
    {
      table: {
        widths: ["*"],
        body: [
          [
            {
              text: academic.projectTitle.toUpperCase(),
              bold: true,
              fontSize: academic.projectTitle.length > 100 ? 14 : 16,
              alignment: "center",
              lineHeight: 1.3,
              fillColor: "#F8FAFC",
              margin: [10, 12, 10, 12],
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 1,
        vLineWidth: () => 1,
        hLineColor: () => "#334155",
        vLineColor: () => "#334155",
      },
      margin: [12, 0, 12, 12],
    },
    {
      text: buildDegreeFulfillmentText(academic),
      fontSize: baseSize - 0.5,
      alignment: "center",
      lineHeight: 1.35,
      margin: [16, 4, 16, 12],
    },
  ];

  if (logo) innerStack.push(logo);

  innerStack.push({
    columns: [
      {
        width: "*",
        stack: [
          { text: "SUBMITTED BY", bold: true, fontSize: baseSize - 1, margin: [0, 0, 0, 4] },
          ...academic.students.map((s) => ({
            text: `${s.name} (${s.rollNumber})`,
            fontSize: baseSize - 0.5,
            margin: [0, 1, 0, 1] as [number, number, number, number],
          })),
        ],
      },
      {
        width: "*",
        stack: academic.guide
          ? [
              { text: "UNDER THE GUIDANCE OF", bold: true, fontSize: baseSize - 1, alignment: "right", margin: [0, 0, 0, 4] },
              { text: academic.guide.name, bold: true, fontSize: baseSize, alignment: "right" },
              { text: academic.guide.designation, fontSize: baseSize - 1, alignment: "right" },
            ]
          : [],
      },
    ],
    margin: [12, 8, 12, 14],
  });

  innerStack.push({
    text: `DEPARTMENT OF ${academic.department.toUpperCase()}`,
    bold: true,
    fontSize: baseSize,
    alignment: "center",
    margin: [0, 8, 0, 2],
  });
  innerStack.push({
    text: academic.collegeName.toUpperCase(),
    bold: true,
    fontSize: baseSize + 0.5,
    alignment: "center",
    margin: [8, 2, 8, 2],
  });
  innerStack.push({
    text: `${academic.university}  |  ${academic.academicYear}`,
    fontSize: baseSize - 1,
    alignment: "center",
    margin: [8, 2, 8, 6],
  });

  return {
    pageBreak: isFirst ? undefined : "before",
    table: {
      widths: ["*"],
      body: [[{ stack: innerStack, margin: [12, 16, 12, 16] }]],
    },
    layout: coverBorder,
  };
}

function renderCoverModern(
  academic: AcademicDetails,
  formatting: FormattingSettings,
  isFirst: boolean,
  printableWidthPt: number
): Content {
  const logo = buildLogoNode(academic, 56, "center");
  const baseSize = Math.min(12, Math.max(10, formatting.bodyFontSize));
  const reportLabel = getReportTypeLabel(
    academic.reportType,
    academic.customReportTypeLabel
  );

  const stack: Content[] = [];
  if (logo) stack.push(logo);

  stack.push({
    text: reportLabel.toUpperCase(),
    bold: true,
    fontSize: baseSize - 1,
    color: "#334155",
    margin: [0, 4, 0, 4],
  });

  stack.push({
    text: academic.academicYear,
    fontSize: baseSize - 1,
    color: "#475569",
    margin: [0, 0, 0, 16],
  });

  stack.push({
    table: {
      widths: ["*"],
      body: [
        [
          {
            stack: [
              {
                text: academic.projectTitle,
                bold: true,
                fontSize: academic.projectTitle.length > 100 ? 16 : 19,
                lineHeight: 1.25,
                color: "#0F172A",
              },
              ...(academic.subtitle?.trim()
                ? [
                    {
                      text: academic.subtitle.trim(),
                      fontSize: baseSize,
                      color: "#475569",
                      margin: [0, 6, 0, 0] as [number, number, number, number],
                    },
                  ]
                : []),
            ],
            margin: [12, 8, 4, 8],
          },
        ],
      ],
    },
    layout: modernCoverAccent,
    margin: [0, 0, 0, 18],
  });

  stack.push({
    text: buildDegreeFulfillmentText(academic),
    fontSize: baseSize,
    lineHeight: 1.4,
    margin: [0, 0, 0, 18],
  });

  stack.push({
    text: "PROJECT TEAM",
    bold: true,
    fontSize: baseSize - 1,
    color: "#475569",
    margin: [0, 4, 0, 4],
  });
  stack.push(buildStudentsTable(academic, baseSize, false));

  if (academic.guide || academic.hod) {
    stack.push({
      columns: [
        academic.guide
          ? {
              width: "*",
              stack: [
                { text: "GUIDE", bold: true, fontSize: baseSize - 1, color: "#475569", margin: [0, 0, 0, 2] },
                { text: academic.guide.name, bold: true, fontSize: baseSize },
                { text: academic.guide.designation, fontSize: baseSize - 1 },
              ],
            }
          : { width: "*", text: "" },
        academic.hod
          ? {
              width: "*",
              stack: [
                { text: "HEAD OF DEPARTMENT", bold: true, fontSize: baseSize - 1, color: "#475569", margin: [0, 0, 0, 2] },
                { text: academic.hod.name, bold: true, fontSize: baseSize },
                { text: academic.hod.designation, fontSize: baseSize - 1 },
              ],
            }
          : { width: "*", text: "" },
      ],
      margin: [0, 14, 0, 20],
    });
  }

  stack.push({
    canvas: [
      {
        type: "line",
        x1: 0,
        y1: 0,
        x2: printableWidthPt,
        y2: 0,
        lineWidth: 1,
        lineColor: "#CBD5E1",
      },
    ],
    margin: [0, 12, 0, 10],
  });

  stack.push({
    text: `Department of ${academic.department}`,
    bold: true,
    fontSize: baseSize,
  });
  stack.push({
    text: academic.collegeName,
    bold: true,
    fontSize: baseSize + 0.5,
    margin: [0, 2, 0, 2],
  });
  stack.push({
    text: `${academic.university}${academic.place ? ` • ${academic.place}` : ""}`,
    fontSize: baseSize - 1,
    color: "#475569",
  });

  return {
    stack,
    pageBreak: isFirst ? undefined : "before",
  };
}

function renderCoverUniversity(
  academic: AcademicDetails,
  formatting: FormattingSettings,
  isFirst: boolean
): Content {
  const logo = buildLogoNode(academic, 72, "center");
  const baseSize = Math.min(12, Math.max(10, formatting.bodyFontSize));
  const reportLabel = getReportTypeLabel(
    academic.reportType,
    academic.customReportTypeLabel
  );

  const stack: Content[] = [
    {
      text: academic.university.toUpperCase(),
      bold: true,
      fontSize: baseSize + 2,
      alignment: "center",
      margin: [8, 4, 8, 2],
    },
    {
      text: academic.collegeName.toUpperCase(),
      bold: true,
      fontSize: baseSize + 0.5,
      alignment: "center",
      margin: [8, 2, 8, 8],
    },
  ];

  if (logo) stack.push(logo);

  stack.push({
    text: `DEPARTMENT OF ${academic.department.toUpperCase()}`,
    bold: true,
    fontSize: baseSize,
    alignment: "center",
    margin: [0, 4, 0, 14],
  });

  stack.push({
    text: reportLabel.toUpperCase(),
    bold: true,
    fontSize: baseSize,
    alignment: "center",
    margin: [0, 0, 0, 8],
  });

  stack.push({
    text: academic.projectTitle.toUpperCase(),
    bold: true,
    fontSize: academic.projectTitle.length > 100 ? 15 : 17,
    alignment: "center",
    lineHeight: 1.3,
    margin: [14, 4, 14, 14],
  });

  stack.push({
    text: buildDegreeFulfillmentText(academic),
    fontSize: baseSize - 0.5,
    alignment: "center",
    lineHeight: 1.35,
    margin: [18, 0, 18, 12],
  });

  stack.push({
    text: "By",
    italics: true,
    fontSize: baseSize,
    alignment: "center",
    margin: [0, 2, 0, 2],
  });
  stack.push(buildStudentsTable(academic, baseSize));

  if (academic.guide || academic.hod) {
    const blocks: Column[] = [];
    if (academic.guide) {
      blocks.push({
        width: "*",
        stack: [
          { text: "Under the Guidance of", italics: true, fontSize: baseSize - 1, alignment: "center" },
          { text: academic.guide.name, bold: true, fontSize: baseSize, alignment: "center", margin: [0, 2, 0, 0] },
          { text: academic.guide.designation, fontSize: baseSize - 1, alignment: "center" },
        ],
      });
    }
    if (academic.hod) {
      blocks.push({
        width: "*",
        stack: [
          { text: "Head of the Department", italics: true, fontSize: baseSize - 1, alignment: "center" },
          { text: academic.hod.name, bold: true, fontSize: baseSize, alignment: "center", margin: [0, 2, 0, 0] },
          { text: academic.hod.designation, fontSize: baseSize - 1, alignment: "center" },
        ],
      });
    }
    stack.push({ columns: blocks, margin: [8, 12, 8, 12] });
  }

  stack.push({
    text: [academic.place, academic.submissionDate, academic.academicYear]
      .filter((x) => x && x.trim() !== "")
      .join("  •  "),
    bold: true,
    fontSize: baseSize,
    alignment: "center",
    margin: [0, 16, 0, 0],
  });

  return {
    stack,
    pageBreak: isFirst ? undefined : "before",
  };
}

function renderCoverPage(
  variant: CoverVariant,
  academic: AcademicDetails,
  formatting: FormattingSettings,
  isFirst: boolean,
  anchorId: string,
  printableWidthPt: number
): Content {
  switch (variant) {
    case "bordered": {
      const node = renderCoverBordered(academic, formatting, isFirst) as {
        table: { body: [[{ stack: Content[] }]] };
      };
      node.table.body[0][0].stack[0] = withNodeId(
        node.table.body[0][0].stack[0],
        anchorId
      );
      return node as unknown as Content;
    }
    case "modern": {
      const node = renderCoverModern(
        academic,
        formatting,
        isFirst,
        printableWidthPt
      ) as {
        stack: Content[];
      };
      const firstTextIdx = node.stack.findIndex(
        (item) => typeof item === "object" && item !== null && "text" in item
      );
      if (firstTextIdx >= 0) {
        node.stack[firstTextIdx] = withNodeId(
          node.stack[firstTextIdx],
          anchorId
        );
      }
      return node as Content;
    }
    case "university": {
      const node = renderCoverUniversity(academic, formatting, isFirst) as {
        stack: Content[];
      };
      node.stack[0] = withNodeId(node.stack[0], anchorId);
      return node as Content;
    }
    case "classic":
    default: {
      const node = renderCoverClassic(academic, formatting, isFirst) as {
        stack: Content[];
      };
      node.stack[0] = withNodeId(node.stack[0], anchorId);
      return node as Content;
    }
  }
}

function renderPageHeading(
  title: string,
  formatting: FormattingSettings,
  id: string,
  style?: ReportPage["style"]
): Content {
  return withNodeId(
    {
      headlineLevel: 1,
      text: style?.uppercaseHeading === false ? title : title.toUpperCase(),
      bold: true,
      fontSize: style?.headingSize ?? formatting.chapterHeadingSize,
      alignment: style?.headingAlign ?? "center",
      margin: [0, 4, 0, 16],
    },
    id
  );
}

function buildCustomOrDefaultBody(
  page: ReportPage,
  ctx: TemplateRenderContext
): Content[] {
  const { academic, formatting } = ctx.report;
  if (page.content) {
    const interpolated = interpolateTipTapDoc(page.content, academic);
    return convertTipTapToPdfMake(interpolated, {
      idPrefix: page.id,
      formatting,
      printableWidthPt: ctx.printableWidthPt,
      printableHeightPt: ctx.printableHeightPt,
    }).content;
  }

  return (templateParagraphs[page.type] ?? []).map((p) => ({
    text: interpolateTemplateText(p, academic),
    alignment: formatting.textAlign,
    lineHeight: formatting.lineHeight,
    margin: [0, 0, 0, formatting.paragraphSpacingPt + 4],
  }));
}

function renderSignaturePair(
  leftTitle: string,
  leftSubtitle: string | undefined,
  rightTitle: string,
  rightSubtitle: string | undefined,
  fontSize: number
): Content {
  return {
    columns: [
      {
        width: "*",
        stack: [
          { text: "__________________________", alignment: "left", fontSize },
          { text: leftTitle, bold: true, fontSize, margin: [0, 4, 0, 1] },
          ...(leftSubtitle ? [{ text: leftSubtitle, fontSize: fontSize - 1 }] : []),
        ],
      },
      {
        width: "*",
        stack: [
          { text: "__________________________", alignment: "right", fontSize },
          { text: rightTitle, bold: true, fontSize, alignment: "right", margin: [0, 4, 0, 1] },
          ...(rightSubtitle
            ? [{ text: rightSubtitle, fontSize: fontSize - 1, alignment: "right" as const }]
            : []),
        ],
      },
    ],
    margin: [0, 36, 0, 16],
  };
}

function renderTocRows(
  entries: { label: string; title: string; indent: number; bold: boolean }[],
  formatting: FormattingSettings,
  style: "table" | "list" | "dotted",
  emptyMessage: string,
  availableWidth: number
): Content {
  if (entries.length === 0) {
    return {
      text: emptyMessage,
      italics: true,
      color: "#64748B",
      alignment: "center",
      margin: [0, 24, 0, 0],
    };
  }

  const body: TableCell[][] = entries.map((entry) => [
    {
      text: entry.title,
      bold: entry.bold,
      fontSize: formatting.bodyFontSize - (entry.indent > 0 ? 0.5 : 0),
      margin: [entry.indent, 4, 8, 4],
    },
    {
      text: entry.label,
      bold: entry.bold,
      fontSize: formatting.bodyFontSize - (entry.indent > 0 ? 0.5 : 0),
      alignment: "right",
      margin: [8, 4, 0, 4],
    },
  ]);

  if (style === "dotted") {
    return {
      stack: body.map(([title, label], index) => ({
        table: {
          widths: [
            Math.min(availableWidth - 82, Math.max(46, entries[index].title.length * formatting.bodyFontSize * 0.52 + entries[index].indent)),
            "*",
            46,
          ],
          dontBreakRows: true,
          body: [[
            { ...title as object, border: [false, false, false, false] },
            { text: "", border: [false, false, false, true] },
            { ...label as object, border: [false, false, false, false] },
          ] as TableCell[]],
        },
        layout: {
          hLineWidth: () => 0.4,
          vLineWidth: () => 0,
          hLineColor: () => "#64748B",
          hLineStyle: () => ({ dash: { length: 1, space: 2 } }),
        },
      })),
    };
  }

  return {
    table: { widths: ["*", 46], dontBreakRows: true, body },
    layout: style === "table" ? "academicTable" : "noBorders",
  };
}

export function renderTemplatePage(ctx: TemplateRenderContext): Content {
  const { page, isFirstPageInDoc } = ctx;
  const academic = ctx.report.academic;
  const baseFormat = ctx.report.formatting;
  const formatting = {
    ...baseFormat,
    fontFamily: page.style?.fontFamily ?? baseFormat.fontFamily,
    bodyFontSize: page.style?.bodyFontSize ?? baseFormat.bodyFontSize,
    textAlign: page.style?.textAlign ?? (page.type === "cover" ? (page.coverVariant === "modern" ? "left" : "center") : baseFormat.textAlign),
    paragraphSpacingPt: page.style?.paragraphSpacingPt ?? baseFormat.paragraphSpacingPt,
  };
  ctx = { ...ctx, report: { ...ctx.report, formatting } };
  const anchorId = `page-start-${page.id}`;
  const baseSize = formatting.bodyFontSize;

  if (page.type === "cover" && page.content) {
    const variant = page.coverVariant ?? "classic";
    const logo = buildLogoNode(academic);
    const pageBreak = isFirstPageInDoc ? undefined : "before";
    const body = buildCustomOrDefaultBody(page, {
      ...ctx,
      printableWidthPt: ctx.printableWidthPt - (variant === "bordered" || variant === "modern" ? 38 : 0),
    });
    const anchor = withNodeId({ text: " ", fontSize: 1 }, anchorId);
    const leading: Content[] = [anchor, ...(logo ? [logo] : [])];

    if (variant === "bordered") {
      return {
        table: { widths: ["*"], body: [[{ stack: [...leading, ...body], margin: [12, 16, 12, 16] }]] },
        layout: coverBorder,
        font: formatting.fontFamily,
        pageBreak,
      };
    }
    if (variant === "modern") {
      return {
        stack: [...leading, {
          table: { widths: ["*"], body: [[{ stack: body, margin: [12, 8, 4, 8] }]] },
          layout: modernCoverAccent,
        }],
        font: formatting.fontFamily,
        pageBreak,
      };
    }
    if (variant === "university") {
      leading.splice(1, 0, {
        text: academic.university.toUpperCase(), bold: true, alignment: "center",
        fontSize: formatting.bodyFontSize + 2, margin: [8, 4, 8, 12],
      });
    }
    return { stack: [...leading, ...body], font: formatting.fontFamily, pageBreak };
  }

  if (page.replaceLayout || ((page.type === "cover" || page.type === "title") && page.content)) {
    const logo = buildLogoNode(academic);
    return {
      stack: [
        page.type === "cover" || page.type === "title"
          ? withNodeId({ text: " ", fontSize: 1 }, anchorId)
          : renderPageHeading(page.title, formatting, anchorId, page.style),
        ...(logo && page.type === "cover" ? [logo] : []),
        ...buildCustomOrDefaultBody(page, ctx),
      ],
      font: formatting.fontFamily,
      pageBreak: isFirstPageInDoc ? undefined : "before",
    };
  }
  if (page.type === "cover") {
    const cover = renderCoverPage(
      page.coverVariant ?? "classic",
      academic,
      formatting,
      isFirstPageInDoc,
      anchorId,
      ctx.printableWidthPt
    );
    return { stack: [cover], font: formatting.fontFamily };
  }

  const stack: Content[] = [];
  switch (page.type) {
    case "title": {
      const inner = renderCoverClassic(academic, formatting, true);
      stack.push(
        withNodeId({ text: " ", fontSize: 1, margin: [0, 0, 0, 0] }, anchorId)
      );
      stack.push(inner);
      break;
    }

    case "bonafide": {
      const logo = buildLogoNode(academic, 52, "center");
      if (logo) stack.push(logo);
      stack.push({
        text: academic.collegeName.toUpperCase(),
        bold: true,
        fontSize: baseSize + 1,
        alignment: "center",
        margin: [0, 0, 0, 2],
      });
      stack.push({
        text: `DEPARTMENT OF ${academic.department.toUpperCase()}`,
        bold: true,
        fontSize: baseSize,
        alignment: "center",
        margin: [0, 0, 0, 14],
      });
      stack.push(renderPageHeading(page.title || "Bonafide Certificate", formatting, anchorId, page.style));

      stack.push(...buildCustomOrDefaultBody(page, ctx));

      stack.push(
        renderSignaturePair(
          academic.guide?.name ?? "Internal Guide",
          academic.guide?.designation ?? "Project Guide",
          academic.hod?.name ?? "Head of the Department",
          academic.hod?.designation ?? `Dept. of ${academic.department}`,
          baseSize - 0.5
        )
      );

      if (academic.principal) {
        stack.push({
          stack: [
            { text: "__________________________", alignment: "center", fontSize: baseSize - 0.5 },
            { text: academic.principal.name, bold: true, fontSize: baseSize - 0.5, alignment: "center", margin: [0, 4, 0, 1] },
            { text: academic.principal.designation, fontSize: baseSize - 1.5, alignment: "center" },
          ],
          margin: [0, 20, 0, 0],
        });
      }
      break;
    }

    case "declaration": {
      stack.push(renderPageHeading(page.title || "Declaration", formatting, anchorId, page.style));
      stack.push(...buildCustomOrDefaultBody(page, ctx));

      const rowTopPad = academic.students.length > 4 ? 6 : 10;
      const studentSigRows: TableCell[][] = academic.students.map((stu) => [
        {
          text: stu.name,
          bold: true,
          fontSize: baseSize - 0.5,
          margin: [0, rowTopPad, 8, 2],
        },
        {
          text: stu.rollNumber,
          fontSize: baseSize - 0.5,
          margin: [4, rowTopPad, 8, 2],
        },
        {
          text: "________________________",
          alignment: "right",
          fontSize: baseSize - 0.5,
          margin: [8, rowTopPad, 0, 2],
        },
      ]);

      stack.push({
        columns: [
          {
            width: "*",
            text: `Place: ${academic.place || "________________"}`,
            fontSize: baseSize - 0.5,
          },
          {
            width: "*",
            text: `Date: ${academic.submissionDate || "________________"}`,
            fontSize: baseSize - 0.5,
            alignment: "right",
          },
        ],
        margin: [0, 18, 0, 14],
      });

      stack.push({
        table: {
          widths: ["*", 100, 145],
          body: studentSigRows,
        },
        layout: "noBorders",
        margin: [0, 4, 0, 0],
      });
      break;
    }

    case "submission": {
      stack.push(renderPageHeading(page.title || "Submission Sheet", formatting, anchorId, page.style));
      stack.push(...buildCustomOrDefaultBody(page, ctx));
      stack.push({
        table: {
          widths: [40, "*", 110, 110],
          headerRows: 1,
          body: [
            [
              { text: "S.No", bold: true, fontSize: formatting.tableFontSize, fillColor: "#F1F5F9" },
              { text: "Student Name", bold: true, fontSize: formatting.tableFontSize, fillColor: "#F1F5F9" },
              { text: "Roll Number", bold: true, fontSize: formatting.tableFontSize, fillColor: "#F1F5F9" },
              { text: "Signature", bold: true, fontSize: formatting.tableFontSize, fillColor: "#F1F5F9" },
            ],
            ...academic.students.map((stu, idx) => [
              { text: String(idx + 1), fontSize: formatting.tableFontSize, alignment: "center" as const },
              { text: stu.name, fontSize: formatting.tableFontSize },
              { text: stu.rollNumber, fontSize: formatting.tableFontSize },
              { text: " ", fontSize: formatting.tableFontSize, margin: [0, 8, 0, 8] as [number, number, number, number] },
            ]),
          ],
        },
        layout: "academicTable",
        margin: [0, 12, 0, 24],
      });
      stack.push(
        renderSignaturePair(
          academic.guide?.name ?? "Project Guide",
          academic.guide?.designation ?? "Faculty Supervisor",
          academic.hod?.name ?? "Head of the Department",
          academic.hod?.designation ?? "HOD",
          baseSize - 0.5
        )
      );
      break;
    }

    case "approval": {
      stack.push(renderPageHeading(page.title || "Approval Sheet", formatting, anchorId, page.style));
      stack.push(...buildCustomOrDefaultBody(page, ctx));
      stack.push(
        renderSignaturePair(
          "Internal Examiner",
          "Name & Signature",
          "External Examiner",
          "Name & Signature",
          baseSize - 0.5
        )
      );
      stack.push(
        renderSignaturePair(
          academic.guide?.name ?? "Internal Guide",
          academic.guide?.designation ?? "Guide",
          academic.hod?.name ?? "Head of the Department",
          academic.hod?.designation ?? "HOD",
          baseSize - 0.5
        )
      );
      break;
    }

    case "acknowledgement": {
      stack.push(renderPageHeading(page.title || "Acknowledgement", formatting, anchorId, page.style));
      stack.push(...buildCustomOrDefaultBody(page, ctx));
      stack.push({
        text: academic.students.map((s) => `${s.name} (${s.rollNumber})`).join("\n"),
        bold: true,
        fontSize: baseSize - 0.5,
        alignment: "right",
        margin: [0, 24, 0, 0],
      });
      break;
    }

    case "abstract": {
      stack.push(renderPageHeading(page.title || "Abstract", formatting, anchorId, page.style));
      stack.push(...buildCustomOrDefaultBody(page, ctx));
      break;
    }

    case "toc": {
      stack.push(renderPageHeading(page.title || "Table of Contents", formatting, anchorId, page.style));
      const rows = ctx.tocEntries.map((e) => ({
        label: e.pageLabel,
        title: e.title,
        indent: e.level === 1 ? 0 : e.level === 2 ? 14 : e.level === 3 ? 28 : 40,
        bold: e.level === 1,
      }));
      stack.push(
        renderTocRows(
          rows,
          formatting,
          ctx.report.numbering.toc.style ?? (ctx.dotLeader ? "dotted" : "list"),
          "No table of contents entries available.",
          ctx.printableWidthPt
        )
      );
      break;
    }

    case "list_of_figures": {
      stack.push(renderPageHeading(page.title || "List of Figures", formatting, anchorId, page.style));
      const rows = ctx.figureEntries.map((f) => ({
        label: f.pageLabel,
        title: `Figure ${f.numberLabel}   ${f.caption}`,
        indent: 0,
        bold: false,
      }));
      stack.push(
        renderTocRows(
          rows,
          formatting,
          ctx.dotLeader ? "dotted" : "list",
          "No figures or screenshot placeholders have been added.",
          ctx.printableWidthPt
        )
      );
      break;
    }

    case "list_of_tables": {
      stack.push(renderPageHeading(page.title || "List of Tables", formatting, anchorId, page.style));
      const rows = ctx.tableEntries.map((t) => ({
        label: t.pageLabel,
        title: `Table ${t.numberLabel}   ${t.caption}`,
        indent: 0,
        bold: false,
      }));
      stack.push(
        renderTocRows(
          rows,
          formatting,
          ctx.dotLeader ? "dotted" : "list",
          "No captioned tables have been added.",
          ctx.printableWidthPt
        )
      );
      break;
    }

    case "references":
    case "appendix":
    case "custom":
    default: {
      stack.push(renderPageHeading(page.title, formatting, anchorId, page.style));
      stack.push(...buildCustomOrDefaultBody(page, ctx));
      break;
    }
  }

  return {
    stack,
    font: formatting.fontFamily,
    pageBreak: isFirstPageInDoc ? undefined : "before",
  };
}
