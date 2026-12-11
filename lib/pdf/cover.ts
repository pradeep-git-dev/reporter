import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import type { AcademicDetails, CoverVariant, FormattingSettings, ReportPage } from "@/types/report";
import { getReportTypeLabel, withNodeId } from "./units";

export class CoverLayoutError extends Error {
  constructor(message = "The cover does not fit on one A4 page. Shorten the text or reduce font sizes, logo size, or section spacing.") {
    super(message);
    this.name = "CoverLayoutError";
  }
}

const border = {
  hLineWidth: () => 1.5,
  vLineWidth: () => 1.5,
  hLineColor: () => "#102b26",
  vLineColor: () => "#102b26",
};

export function wrapLongWord(text: string): "normal" | "break-all" {
  return /\S{36}/u.test(text) ? "break-all" : "normal";
}

export const coverAccent = {
  hLineWidth: () => 0,
  vLineWidth: (index: number) => index === 0 ? 4 : 0,
  vLineColor: () => "#254f43",
};

const logoSizes = { small: 46, medium: 66, large: 94 } as const;

export function coverBodyWidth(variant: CoverVariant, width: number) {
  return width - (variant === "bordered" ? 34 : variant === "modern" ? 30 : 0);
}

export function coverEndId(anchor: string) {
  return `${anchor}-cover-end`;
}

export interface CoverGroup {
  content: Content;
  weight: number;
  spacing?: number;
}

function coverText(node: unknown): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(coverText).join("");
  if (node && typeof node === "object") {
    if ("text" in node) return coverText(node.text);
    if ("stack" in node) return coverText(node.stack);
  }
  return "";
}

export function renderCover({
  variant, academic, formatting, first, anchor, height, width, custom, logoPosition = "below", logoSize, freeSpace = 0,
}: {
  variant: CoverVariant;
  academic: AcademicDetails;
  formatting: FormattingSettings;
  first: boolean;
  anchor: string;
  height: number;
  width: number;
  custom?: Content[];
  logoPosition?: ReportPage["coverLogoPosition"];
  logoSize?: ReportPage["coverLogoSize"];
  freeSpace?: number;
}): Content {
  const compact = academic.students.length > 6 || height < 575 || width < 360
    || academic.projectTitle.length + academic.collegeName.length > 260;
  const bodySize = compact ? Math.min(10, formatting.bodyFontSize) : Math.min(12, formatting.bodyFontSize);
  const titleSize = compact ? 17 : 23;
  const alignment = variant === "modern" ? "left" : "center";
  const size = logoSizes[logoSize ?? "medium"];
  const maxLogo = Math.min(width / 3, height * 0.18);
  const logo: Content | undefined = academic.collegeLogo && logoPosition !== "hidden" ? {
    image: academic.collegeLogo,
    fit: [
      Math.min(!logoSize ? academic.logoWidthPt ?? size : size, maxLogo),
      Math.min(!logoSize ? academic.logoHeightPt ?? size : size, maxLogo),
    ],
    alignment: logoPosition === "top-left" ? "left" : logoPosition === "top-right" ? "right" : alignment,
  } : undefined;
  const groups: CoverGroup[] = [];
  const add = (content: Content, weight = 1) => groups.push({ content, weight });
  const institution = () => {
    if (logo && logoPosition === "above") add(logo, 0.55);
    if (academic.collegeName) add({
      text: academic.collegeName, wordBreak: wrapLongWord(academic.collegeName), bold: true, fontSize: bodySize + 2,
    }, 0.5);
    if (logo && logoPosition === "below") add(logo, 0.5);
    const department = [
      ...(academic.department ? [{ text: academic.department }] : []),
      ...(academic.university && variant !== "university" ? [{ text: academic.university, fontSize: bodySize - 1 }] : []),
    ];
    if (department.length) add({ stack: department }, 0.5);
  };
  if (logo && (logoPosition === "top-left" || logoPosition === "top-right")) add(logo);
  if (variant === "university" && academic.university) {
    add({ text: academic.university.toUpperCase(), bold: true, fontSize: bodySize + 3, color: "#254f43" }, 0.55);
  }
  if (custom) {
    const collegeIndex = custom.findIndex((block) =>
      academic.collegeName && coverText(block).includes(academic.collegeName));
    const logoIndex = Math.max(0, collegeIndex) + (logoPosition === "below" && custom.length ? 1 : 0);
    const blocks = [...custom];
    if (logo && (logoPosition === "above" || logoPosition === "below")) blocks.splice(logoIndex, 0, logo);
    blocks.forEach((block) => add(block));
  } else {
    institution();
    const title: Content = { stack: [
      { text: getReportTypeLabel(academic.reportType, academic.customReportTypeLabel).toUpperCase(), bold: true, color: "#345a4f", fontSize: bodySize - 0.5, margin: [0, 0, 0, 5] },
      { text: academic.projectTitle, wordBreak: wrapLongWord(academic.projectTitle), bold: true, fontSize: titleSize, lineHeight: 1.13 },
      ...(academic.subtitle ? [{ text: academic.subtitle, italics: true, fontSize: bodySize, margin: [0, 5, 0, 0] as [number, number, number, number] }] : []),
    ] };
    add(variant === "modern" ? {
      table: { widths: ["*"], body: [[{ stack: [title], margin: [12, 4, 4, 4] }]] },
      layout: coverAccent,
    } : title, 1.65);

    const placement = academic.reportType === "internship"
      ? [academic.organization, academic.internshipDuration].filter(Boolean).join(" · ") : "";
    const submission = [placement, [academic.degree, academic.specialization].filter(Boolean).join(" · ")].filter(Boolean);
    if (submission.length) add({ stack: submission.map((text) => ({ text, italics: true })) }, 1.4);

    if (academic.students.length) {
      const studentBlocks: Content[] = academic.students.map((student) => ({
        text: [{ text: student.name, bold: true }, { text: `  ·  ${student.rollNumber}` }],
        fontSize: bodySize - (compact ? 0.5 : 0),
        lineHeight: 1.12,
        margin: [0, 0, 0, compact ? 3 : 5],
      }));
      const split = Math.ceil(studentBlocks.length / 2);
      add({
        stack: [
          { text: "Submitted by", color: "#345a4f", bold: true, margin: [0, 0, 0, 4] },
          studentBlocks.length > 6 ? {
            columns: [{ stack: studentBlocks.slice(0, split) }, { stack: studentBlocks.slice(split) }], columnGap: 14,
          } : { stack: studentBlocks },
          ...(academic.teamName ? [{ text: academic.teamName, italics: true }] : []),
        ],
      }, 1.35);
    }
    const advisors = [
      ...(academic.reportType === "internship" && academic.industryMentor ? [`Industry mentor: ${academic.industryMentor}`] : []),
      ...(academic.guide ? [`${academic.reportType === "internship" ? "Faculty coordinator:" : "Under the guidance of"} ${academic.guide.name}${academic.guide.designation ? `, ${academic.guide.designation}` : ""}`] : []),
    ];
    if (advisors.length) add({ stack: advisors.map((text) => ({ text })) }, 1.35);
    const year = [academic.submissionDate, academic.academicYear, academic.place].filter(Boolean).join("  •  ");
    if (year) add({ text: year, bold: true, color: "#345a4f" }, 2.15);
  }

  return renderCoverFlow(groups, {
    common: { alignment, font: formatting.fontFamily, fontSize: bodySize, lineHeight: 1.16 },
    pageBreak: first ? undefined : "before", anchor, height, freeSpace, custom: Boolean(custom),
    frameStyle: variant === "bordered" ? "border" : variant === "modern" && custom ? "accent" : undefined,
  });
}

export function renderCoverFlow(groups: CoverGroup[], {
  common, pageBreak, anchor, height, freeSpace, custom = false, frameStyle,
}: {
  common: TDocumentDefinitions["defaultStyle"];
  pageBreak?: "before";
  anchor: string;
  height: number;
  freeSpace: number;
  custom?: boolean;
  frameStyle?: "border" | "accent";
}): Content {
  // A measurement pass uses the same natural flow with zero extra space.
  // Divide the remaining height between actual groups and balanced outer margins.
  const weights = groups.map(({ weight, spacing }, index) => index && spacing === undefined ? weight : 0);
  const marginWeight = custom ? 1.1 : 0.85;
  const share = freeSpace / (weights.reduce((sum, weight) => sum + weight, 0) + 2 * marginWeight);
  const gaps = weights.map((weight) => Math.min(weight * share, custom ? height * 0.18 : height * 0.27));
  const outer = (freeSpace - gaps.reduce((sum, gap) => sum + gap, 0)) / 2;
  const stack: Content[] = groups.map(({ content }, index) => ({
    stack: [content],
    margin: [0, groups[index].spacing ?? (index ? 4 + gaps[index] : 0), 0, 0],
  }));
  const frame: Content = frameStyle ? {
    table: { widths: ["*"], body: [[{ stack, margin: [12, 10, 12, 10] }]] },
    layout: frameStyle === "border" ? border : coverAccent,
  } : { stack };

  return {
    ...common,
    pageBreak,
    stack: [
      withNodeId({ text: " ", fontSize: 1 }, anchor),
      { stack: [frame], margin: [0, outer, 0, 0] },
      withNodeId({ text: " ", fontSize: 1 }, coverEndId(anchor)),
    ],
  };
}
