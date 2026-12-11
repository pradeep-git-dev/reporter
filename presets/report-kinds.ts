import type { ChapterItem, CoverVariant, ReportConfig, ReportKind, ReportPage, ReportType } from "@/types/report";
import { defaultCoverTemplate } from "./cover-templates";
import { applyPresetFormatting, createDefaultReportConfig } from "./index";

interface ReportKindConfig {
  id: ReportKind;
  name: string;
  description: string;
  preset: string;
  cover: CoverVariant;
  type: ReportType;
  chapters: string[];
  defaultPages?: ReportPage["type"][];
}

export const REPORT_KINDS: ReportKindConfig[] = [
  {
    id: "academic", name: "Academic Project Report", description: "For mini-projects and final-year projects.",
    preset: "generic-academic", cover: "classic", type: "major_project",
    chapters: ["Introduction", "Methodology", "Results and discussion", "Conclusion"],
  },
  {
    id: "internship", name: "Internship Report", description: "Document your placement, work, and skills.",
    preset: "ap-telangana-engineering", cover: "modern", type: "internship",
    chapters: ["Organization overview", "Work completed", "Skills acquired", "Conclusion"],
    defaultPages: ["cover", "bonafide", "declaration", "acknowledgement", "abstract", "toc", "references"],
  },
  {
    id: "seminar", name: "Seminar Report", description: "Present a topic, its background, and applications.",
    preset: "compact-seminar", cover: "university", type: "seminar",
    chapters: ["Introduction", "Technical background", "Main discussion", "Applications", "Conclusion"],
    defaultPages: ["cover", "acknowledgement", "abstract", "toc", "references"],
  },
];

const internshipCertificate = "This certifies that {{students}} completed the internship entitled “{{projectTitle}}” at {{organization}} during {{internshipDuration}}, under the guidance of {{industryMentor}} and faculty coordinator {{guideName}}.";

export function createReport(kind: ReportKind): ReportConfig {
  const config = REPORT_KINDS.find((item) => item.id === kind) ?? REPORT_KINDS[0];
  const base = createDefaultReportConfig();
  const chapters: ChapterItem[] = config.chapters.map((title, index) => ({
    id: `ch-${index + 1}`, title, content: { type: "doc", content: [] },
  }));
  const pages = base.pages.map((page): ReportPage => {
    const next = { ...page, enabled: config.defaultPages?.includes(page.type) ?? page.enabled };
    if (page.type === "cover") return { ...next, coverVariant: config.cover, coverTemplate: defaultCoverTemplate(kind) };
    if (kind === "internship") {
      if (page.type === "bonafide") return {
        ...next, title: "Internship Certificate",
        content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: internshipCertificate }] }] },
      };
      if (page.type === "abstract") return {
        ...next, title: "Executive Summary",
        content: { type: "doc", content: [{ type: "paragraph", content: [{
          type: "text", text: "This report summarizes the work completed during {{internshipDuration}} at {{organization}}.",
        }] }] },
      };
    }
    if (kind === "seminar" && page.type === "bonafide") return { ...next, title: "Seminar Certificate" };
    return next;
  });

  return {
    ...base,
    id: `draft-${kind}`,
    name: config.name,
    reportKind: kind,
    academic: {
      collegeName: "", university: "", department: "", degree: "", academicYear: "",
      projectTitle: "", reportType: config.type,
      students: [{ id: "stu-1", name: "", rollNumber: "" }],
    },
    pages,
    chapters,
    formatting: applyPresetFormatting(config.preset),
    numbering: {
      ...base.numbering,
      toc: { ...base.numbering.toc, includeSubSubsections: kind === "academic" },
    },
  };
}
