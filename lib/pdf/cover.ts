import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import type { AcademicDetails, CoverVariant, FormattingSettings } from "@/types/report";
import { getReportTypeLabel, withNodeId } from "./units";

export class CoverLayoutError extends Error {
  constructor() {
    super("The cover text does not fit on one page. Shorten the cover text, reduce the logo size, or use smaller margins.");
    this.name = "CoverLayoutError";
  }
}

const border = {
  hLineWidth: () => 1.5,
  vLineWidth: () => 1.5,
  hLineColor: () => "#102b26",
  vLineColor: () => "#102b26",
};

function wrapLongWord(text: string): "normal" | "break-all" {
  return /\S{36}/u.test(text) ? "break-all" : "normal";
}

const inset = {
  hLineWidth: () => 0,
  vLineWidth: (index: number) => index === 0 ? 4 : 0,
  vLineColor: () => "#254f43",
};

export function coverBodyWidth(variant: CoverVariant, width: number) {
  return width - (variant === "bordered" ? 34 : variant === "modern" ? 30 : 0);
}

export function renderCover({
  variant, academic, formatting, first, anchor, height, width, custom,
}: {
  variant: CoverVariant;
  academic: AcademicDetails;
  formatting: FormattingSettings;
  first: boolean;
  anchor: string;
  height: number;
  width: number;
  custom?: Content[];
}): Content {
  const compact = academic.students.length > 6 || height < 575 || width < 360
    || academic.projectTitle.length + academic.collegeName.length > 260;
  const bodySize = compact ? Math.min(10, formatting.bodyFontSize) : Math.min(12, formatting.bodyFontSize);
  const gap = compact ? 6 : 16;
  const titleSize = compact ? 17 : 23;
  const alignment = variant === "modern" ? "left" : "center";
  const pageBreak = first ? undefined : "before";
  const subtitle = getReportTypeLabel(academic.reportType, academic.customReportTypeLabel);
  const logoSize = compact ? 72 : 104;
  const logo: Content[] = academic.collegeLogo ? [{
    image: academic.collegeLogo,
    fit: [Math.min(academic.logoWidthPt ?? 66, logoSize), Math.min(academic.logoHeightPt ?? 66, logoSize)],
    alignment: "center",
    margin: [0, 0, 0, gap],
  }] : [];
  const institution: Content = {
    stack: [
      { text: academic.collegeName, wordBreak: wrapLongWord(academic.collegeName), bold: true, fontSize: bodySize + 2 },
      ...(academic.department ? [{ text: academic.department, fontSize: bodySize }] : []),
      ...(academic.university && variant !== "university" ? [{ text: academic.university, fontSize: bodySize - 1 }] : []),
    ], margin: [0, 0, 0, gap * 2],
  };
  const year = [academic.submissionDate, academic.academicYear, academic.place].filter(Boolean).join("  •  ");
  const title: Content = {
    stack: [
      { text: subtitle.toUpperCase(), bold: true, color: "#345a4f", fontSize: bodySize - 0.5, margin: [0, 0, 0, gap] },
      { text: academic.projectTitle, wordBreak: wrapLongWord(academic.projectTitle), bold: true, fontSize: titleSize, lineHeight: 1.13 },
      ...(academic.subtitle ? [{ text: academic.subtitle, italics: true, fontSize: bodySize, margin: [0, gap, 0, 0] as [number, number, number, number] }] : []),
    ], margin: [0, 0, 0, gap * 2],
  };
  const studentBlocks: Content[] = academic.students.map((student) => ({
    text: [{ text: student.name, bold: true }, { text: `  ·  ${student.rollNumber}` }],
    fontSize: bodySize - (compact ? 0.5 : 0),
    lineHeight: 1.12,
    margin: [0, 0, 0, compact ? 3 : 5],
  }));
  const split = Math.ceil(studentBlocks.length / 2);
  const students: Content = studentBlocks.length > 6
    ? { columns: [{ stack: studentBlocks.slice(0, split) }, { stack: studentBlocks.slice(split) }], columnGap: 14 }
    : { stack: studentBlocks };
  const placement = academic.reportType === "internship"
    ? [academic.organization, academic.internshipDuration].filter(Boolean).join(" · ")
    : "";
  const details: Content[] = [
    ...(placement ? [{ text: placement, bold: true, margin: [0, 0, 0, gap] as [number, number, number, number] }] : []),
    ...(academic.degree ? [{ text: [academic.degree, academic.specialization].filter(Boolean).join(" · "), italics: true, margin: [0, 0, 0, gap] as [number, number, number, number] }] : []),
    { text: "Submitted by", color: "#345a4f", bold: true, margin: [0, 0, 0, 4] },
    students,
    ...(academic.teamName ? [{ text: academic.teamName, italics: true }] : []),
    ...(academic.reportType === "internship" && academic.industryMentor
      ? [{ text: `Industry mentor: ${academic.industryMentor}`, margin: [0, gap, 0, 0] as [number, number, number, number] }]
      : []),
    ...(academic.guide ? [{
      text: `${academic.reportType === "internship" ? "Faculty coordinator:" : "Under the guidance of"} ${academic.guide.name}${academic.guide.designation ? `, ${academic.guide.designation}` : ""}`,
      margin: [0, gap, 0, 0] as [number, number, number, number],
    }] : []),
    ...(year ? [{ text: year, bold: true, color: "#345a4f", margin: [0, gap * 2, 0, 0] as [number, number, number, number] }] : []),
  ];
  const top = withNodeId({ text: " ", fontSize: 1, margin: [0, compact ? 0 : 34, 0, 0] }, anchor);
  const university: Content[] = variant === "university" && academic.university ? [{
    text: academic.university.toUpperCase(),
    bold: true, fontSize: bodySize + 3, color: "#254f43", margin: [0, 0, 0, gap],
  }] : [];
  const common = { alignment, font: formatting.fontFamily, fontSize: bodySize, lineHeight: 1.16 } satisfies TDocumentDefinitions["defaultStyle"];

  if (variant === "bordered") {
    return {
      ...common, pageBreak, layout: border,
      table: {
        widths: ["*"],
        body: [[{ stack: [top, ...logo, ...(custom ?? [institution, title, ...details])], margin: [12, 13, 12, 13] }]],
      },
    };
  }
  if (variant === "modern") {
    return {
      ...common, pageBreak, stack: [top, ...logo, {
        table: {
          widths: ["*"],
          body: [[{ stack: custom ?? [title], margin: [12, 4, 4, 4] }]],
        },
        layout: inset,
        margin: [0, 0, 0, gap],
      }, ...(custom ? [] : [...details, { stack: [institution], margin: [0, gap * 2, 0, 0] as [number, number, number, number] }])],
    };
  }
  return { ...common, pageBreak, stack: [top, ...university, ...logo, ...(custom ?? [institution, title, ...details])] };
}
