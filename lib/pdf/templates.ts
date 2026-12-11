import { renderStructuredCover } from "./structured-cover";
import { coverBodyWidth, renderCover } from "./cover";
import { templateParagraphs } from "./template-content";
import type { Content, TableCell } from "pdfmake/interfaces";
import type {
  AcademicDetails,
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
  coverFreeSpace?: number;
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
    "{{organization}}": academic.organization ?? "",
    "{{internshipDuration}}": academic.internshipDuration ?? "",
    "{{industryMentor}}": academic.industryMentor || "the industry mentor",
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
    if (page.type === "cover") {
      for (const node of interpolated.content) {
        if (node.type === "heading" && !node.attrs?.textAlign) {
          node.attrs = { ...node.attrs, textAlign: formatting.textAlign };
        }
      }
    }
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

  if (page.type === "cover" && page.coverTemplate) {
    return renderStructuredCover(ctx, anchorId, (doc, style, width) => convertTipTapToPdfMake(
      interpolateTipTapDoc(doc, academic), {
        idPrefix: page.id,
        formatting: {
          ...formatting,
          fontFamily: style.font ?? formatting.fontFamily,
          bodyFontSize: style.size ?? formatting.bodyFontSize,
          lineHeight: style.lineHeight ?? formatting.lineHeight,
          textAlign: style.align ?? formatting.textAlign,
        },
        printableWidthPt: width, printableHeightPt: ctx.printableHeightPt,
      }
    ).content);
  }

  if (page.type === "cover" || (page.type === "title" && !page.content)) {
    const variant = page.type === "cover" ? page.coverVariant ?? "classic" : "classic";
    return renderCover({
      variant, academic, formatting, first: isFirstPageInDoc, anchor: anchorId,
      width: ctx.printableWidthPt, height: ctx.printableHeightPt,
      logoPosition: page.coverLogoPosition, logoSize: page.coverLogoSize, freeSpace: ctx.coverFreeSpace,
      custom: page.content ? buildCustomOrDefaultBody(page, {
        ...ctx, printableWidthPt: coverBodyWidth(variant, ctx.printableWidthPt),
      }) : undefined,
    });
  }

  if (page.replaceLayout || page.type === "title") {
    return {
      stack: [
        page.type === "title" ? withNodeId({ text: " ", fontSize: 1 }, anchorId)
          : renderPageHeading(page.title, formatting, anchorId, page.style),
        ...buildCustomOrDefaultBody(page, ctx),
      ],
      font: formatting.fontFamily,
      pageBreak: isFirstPageInDoc ? undefined : "before",
    };
  }

  const stack: Content[] = [];
  switch (page.type) {
    case "bonafide": {
      const logo = buildLogoNode(academic, 52, "center");
      if (logo && page.certificate?.showLogo !== false) stack.push(logo);
      if (academic.collegeName && page.certificate?.showCollege !== false) stack.push({
        text: academic.collegeName.toUpperCase(),
        bold: true,
        fontSize: baseSize + 1,
        alignment: "center",
        margin: [0, 0, 0, 2],
      });
      if (academic.department && page.certificate?.showDepartment !== false) stack.push({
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
          academic.hod?.designation || (academic.department ? `Dept. of ${academic.department}` : undefined),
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
