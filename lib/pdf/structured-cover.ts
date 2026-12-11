import type { Content, TableCell } from "pdfmake/interfaces";
import { coverField, coverTemplate, isStudentElement, resolveCoverSections } from "@/presets/cover-templates";
import type { CoverTextStyle } from "@/types/report";
import { coverAccent, CoverLayoutError, renderCoverFlow, wrapLongWord, type CoverGroup } from "./cover";
import type { TemplateRenderContext } from "./templates";
import { sanitizePlainText } from "@/lib/validation/sanitize";

function pdfStyle(style: CoverTextStyle) {
  return {
    font: style.font,
    fontSize: style.size,
    bold: style.bold,
    italics: style.italic,
    decoration: style.underline ? "underline" as const : undefined,
    alignment: style.align,
    lineHeight: style.lineHeight,
  };
}

export function renderStructuredCover(
  ctx: TemplateRenderContext,
  anchor: string,
  convertRich: (doc: NonNullable<import("@/types/report").CoverElement["rich"]>, style: CoverTextStyle, width: number) => Content[]
): Content {
  const { page, report, printableWidthPt: width, printableHeightPt: height } = ctx;
  const template = coverTemplate(page.coverTemplate!);
  const sections = resolveCoverSections(page, report.academic);
  const base: CoverTextStyle = {
    font: report.formatting.fontFamily,
    size: report.formatting.bodyFontSize,
    ...template.style,
  };
  const innerWidth = width - (template.frame === "border" ? 34 : 0);
  const sideBySide = page.coverFacultyLayout === "side-by-side";
  const groups = sections.flatMap((section) => {
    const faculty = section.id === "guide" || section.id === "reviewed";
    const limit = faculty && sideBySide ? (innerWidth - 14) / 2 : innerWidth;
    if (!section.enabled) return [];
    if (faculty && !section.elements.some((item) =>
      item.id !== "guide-label" && item.id !== "review-label"
      && (item.rich || (item.text ?? (item.field ? coverField(item.field, report.academic) : "")).trim()))) return [];
    const style = { ...base, ...section.style };
    const renderElement = (item: (typeof section.elements)[number]): Content[] => {
      const itemStyle = { ...base, ...item.defaults, ...section.style, ...item.style };
      if (item.rich) return [{ stack: convertRich(item.rich, itemStyle, limit), ...pdfStyle(itemStyle) }];
      const text = sanitizePlainText(item.text ?? (item.field ? coverField(item.field, report.academic) : ""));
      return text.trim() ? [{ text, wordBreak: (faculty && sideBySide) || (section.id === "students" && layout !== "vertical") ? "break-all" : wrapLongWord(text), ...pdfStyle(itemStyle) }] : [];
    };
    const layout = section.teamLayout ?? "vertical";
    const members = section.id === "students" && layout !== "vertical" ? section.elements.filter(isStudentElement) : [];
    const lines = section.elements.flatMap<Content>((item) => {
      if (!members.includes(item)) return renderElement(item);
      if (item !== members[0]) return [];
      const dotted = layout === "dotted";
      const rows = report.academic.students.map(({ id }): TableCell[] => {
        const cell = (field: string) => {
          const element = members.find((member) => member.field === field);
          const stack = element ? renderElement(element) : [];
          return stack.length ? stack : [{ text: "" }];
        };
        const name = { stack: cell(`student:${id}`), wordBreak: "break-all" as const };
        const roll = { stack: cell(`roll:${id}`), wordBreak: "break-all" as const };
        return dotted ? [
          { ...name, border: [false, false, false, false] },
          { text: "", border: [false, false, false, true] },
          { ...roll, border: [false, false, false, false] },
        ] : [name, roll];
      });
      if (!rows.length) return [];
      if (!dotted && section.teamTableHeadings) {
        rows.unshift(["Student Name", "Roll Number"].map((text) => ({
          text, bold: true, fontSize: 12, alignment: "center",
        })));
      }
      return [{
        table: { widths: dotted ? [innerWidth * 0.48, "*", innerWidth * 0.33] : ["*", "*"], body: rows },
        layout: dotted ? {
          hLineWidth: () => 0.5, vLineWidth: () => 0,
          hLineStyle: () => ({ dash: { length: 1, space: 2 } }),
        } : {
          hLineWidth: () => 0.5, vLineWidth: () => 0.5,
          paddingLeft: () => 4, paddingRight: () => 4,
          paddingTop: () => 2, paddingBottom: () => 2,
        },
      }];
    });
    if (section.logo) {
      const image = section.logo.image ?? (section.logo.source === "college" ? report.academic.collegeLogo : undefined);
      const size = { small: 44, medium: 66, large: 92 }[section.logo.size ?? "medium"];
      if (image) lines.push({
        image, fit: [Math.min(section.logo.fit?.width ?? size, innerWidth / 3), Math.min(section.logo.fit?.height ?? size, height * 0.18)],
        alignment: section.logo.align ?? style.align,
      });
    }
    if (!lines.length) return [];
    let content: Content = { stack: lines };
    if (section.id === "title" && template.frame === "accent") {
      content = {
        table: { widths: ["*"], body: [[{ stack: lines, margin: [12, 4, 0, 4] }]] }, layout: coverAccent,
      };
    }
    if ((section.id === "university" || section.id === "title") && template.frame === "rule") {
      content = { stack: [...lines, {
        canvas: [{ type: "line", x1: 0, x2: innerWidth * 0.24, y1: 0, y2: 0, lineColor: "#426656", lineWidth: 0.7 }],
        alignment: "center",
        margin: [0, 6, 0, 0],
      }] };
    }
    return [{ faculty, content, weight: template.spacing[section.id] ?? 1, spacing: section.spacing }];
  });
  if (!groups.length) throw new CoverLayoutError("Include at least one cover section with text or a logo.");
  const facultyGroups = groups.filter(({ faculty }) => faculty);
  const flow: CoverGroup[] = sideBySide && facultyGroups.length > 1
    ? groups.flatMap<CoverGroup>((group) => {
      if (!group.faculty) return [group];
      if (group !== facultyGroups[0]) return [];
      return [{
        content: {
          columns: facultyGroups.map(({ content }) => ({ width: "*", stack: [content] })),
          columnGap: 14,
        },
        weight: group.weight,
        spacing: group.spacing,
      }];
    })
    : groups;
  return renderCoverFlow(flow, {
    anchor, height, common: pdfStyle(base), freeSpace: ctx.coverFreeSpace ?? 0,
    pageBreak: ctx.isFirstPageInDoc ? undefined : "before",
    frameStyle: template.frame === "border" ? "border" : undefined,
  });
}
