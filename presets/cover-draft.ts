import { coverSections, defaultCoverTemplate } from "./cover-templates";
import type { AcademicDetails, CoverSection, CoverTemplateId, ReportKind, ReportPage } from "@/types/report";

export function editableCover(page: ReportPage, kind: ReportKind, academic: AcademicDetails) {
  if (page.coverTemplate) return {
    id: page.coverTemplate,
    sections: page.coverSections ?? coverSections(page.coverTemplate, academic),
  };
  const id: CoverTemplateId = kind === "academic" && (page.coverVariant === "bordered" || page.coverVariant === "university")
    ? "university-bordered" : kind === "academic" && page.coverVariant === "modern" ? "minimal-academic"
      : kind === "internship" && page.coverVariant === "university" ? "university-internship" : defaultCoverTemplate(kind);
  const base = coverSections(id, academic);
  const legacyStyle = page.style;
  const alignment = legacyStyle?.textAlign;
  const style = legacyStyle ? {
    ...(legacyStyle.fontFamily ? { font: legacyStyle.fontFamily } : {}),
    ...(legacyStyle.bodyFontSize ? { size: legacyStyle.bodyFontSize } : {}),
    ...(alignment && alignment !== "justify" ? { align: alignment } : {}),
  } : undefined;
  const logo = base.find((item) => item.id === "college-logo");
  if (logo?.logo) {
    const pointSize = Math.max(academic.logoWidthPt ?? 0, academic.logoHeightPt ?? 0);
    logo.logo.size = page.coverLogoSize ?? (pointSize > 80 ? "large" : pointSize && pointSize < 55 ? "small" : "medium");
    if (page.coverLogoPosition === "top-left") logo.logo.align = "left";
    if (page.coverLogoPosition === "top-right") logo.logo.align = "right";
    if (page.coverLogoPosition === "hidden") logo.enabled = false;
    else if (academic.collegeLogo || page.coverLogoPosition) logo.enabled = true;
  }

  if (page.content) {
    const existing: CoverSection = {
      id: "legacy-text", label: "Existing cover content", enabled: true, style,
      elements: [{ id: "legacy-rich", label: "Cover text", rich: page.content }],
    };
    return { id, sections: logo
      ? page.coverLogoPosition === "below" ? [existing, logo] : [logo, existing]
      : [existing] };
  }

  const sections = base.map((section) => section.logo ? section : { ...section, style });
  if (logo && page.coverLogoPosition && page.coverLogoPosition !== "below" && page.coverLogoPosition !== "hidden") {
    const ordered = sections.filter((section) => section.id !== logo.id);
    const institution = ordered.findIndex((section) => section.id === "institution");
    ordered.splice(page.coverLogoPosition === "above" ? Math.max(0, institution) : 0, 0, logo);
    return { id, sections: ordered };
  }
  return { id, sections };
}

export function switchCover(
  page: ReportPage, target: CoverTemplateId, academic: AcademicDetails, kind: ReportKind
): Partial<ReportPage> {
  if (!page.coverSections && !page.content) return { coverTemplate: target };
  const current = editableCover(page, kind, academic);
  const oldDefaults = coverSections(current.id, academic);
  const next = coverSections(target, academic);
  const sections = next.map((section) => {
    const old = current.sections.find((item) => item.id === section.id);
    if (!old) return section;
    const reference = oldDefaults.find((item) => item.id === section.id);
    const elements = section.elements.map((item) => {
      const previous = old.elements.find((candidate) => candidate.id === item.id);
      if (!previous) return item;
      const defaultItem = reference?.elements.find((candidate) => candidate.id === item.id);
      return {
        ...item,
        text: previous.text ?? item.text,
        rich: previous.rich,
        style: JSON.stringify(previous.style) === JSON.stringify(defaultItem?.style) ? item.style : previous.style,
      };
    });
    elements.push(...old.elements.filter((item) => !elements.some((candidate) => candidate.id === item.id)));
    return { ...section, elements, enabled: old.enabled, spacing: old.spacing, style: old.style, logo: old.logo ?? section.logo };
  });
  sections.push(...current.sections.filter((section) =>
    !sections.some((nextSection) => section.id === nextSection.id)
    && (section.id.startsWith("custom-") || !oldDefaults.some((item) => item.id === section.id)
      || section.elements.some((item) => !item.field && (item.id.startsWith("custom-") || item.rich))
      || section.elements.some((item) => item.field && item.text !== undefined)
      || Boolean(section.logo?.image))));
  return { coverTemplate: target, coverSections: sections, content: undefined };
}
