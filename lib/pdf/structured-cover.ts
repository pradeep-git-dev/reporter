import type { Content } from "pdfmake/interfaces";
import { coverField, coverSections, coverTemplate } from "@/presets/cover-templates";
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
  const sections = page.coverSections ?? coverSections(template.id, report.academic);
  const base: CoverTextStyle = {
    font: report.formatting.fontFamily,
    size: report.formatting.bodyFontSize,
    ...template.style,
  };
  const innerWidth = width - (template.frame === "border" ? 34 : 0);
  const groups: CoverGroup[] = sections.flatMap((section) => {
    if (!section.enabled) return [];
    const style = { ...base, ...section.style };
    const lines: Content[] = section.elements.flatMap<Content>((item) => {
      const itemStyle = { ...base, ...item.defaults, ...section.style, ...item.style };
      if (item.rich) return [{ stack: convertRich(item.rich, itemStyle, innerWidth), ...pdfStyle(itemStyle) }];
      const text = sanitizePlainText(item.text ?? (item.field ? coverField(item.field, report.academic) : ""));
      return text.trim() ? [{ text, wordBreak: wrapLongWord(text), ...pdfStyle(itemStyle) }] : [];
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
    return [{ content, weight: template.spacing[section.id] ?? 1, spacing: section.spacing }];
  });
  if (!groups.length) throw new CoverLayoutError("Include at least one cover section with text or a logo.");
  return renderCoverFlow(groups, {
    anchor, height, common: pdfStyle(base), freeSpace: ctx.coverFreeSpace ?? 0,
    pageBreak: ctx.isFirstPageInDoc ? undefined : "before",
    frameStyle: template.frame === "border" ? "border" : undefined,
  });
}
