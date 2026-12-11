import type { FormattingPreset, FormattingSettings, ReportConfig } from "@/types/report";
import genericAcademic from "./generic-academic.json";
import apTelanganaEngineering from "./ap-telangana-engineering.json";
import compactSeminar from "./compact-seminar.json";

export const FORMATTING_PRESETS: FormattingPreset[] = [
  genericAcademic as FormattingPreset,
  apTelanganaEngineering as FormattingPreset,
  compactSeminar as FormattingPreset,
];

export const DEFAULT_PRESET = FORMATTING_PRESETS[0];

export function getPresetById(id: string): FormattingPreset {
  return FORMATTING_PRESETS.find((preset) => preset.id === id) ?? DEFAULT_PRESET;
}

export function applyPresetFormatting(presetId: string): FormattingSettings {
  const preset = getPresetById(presetId);
  return {
    presetId: preset.id,
    ...structuredClone(preset.formatting),
  };
}

export function createDefaultReportConfig(): ReportConfig {
  const formatting = applyPresetFormatting(DEFAULT_PRESET.id);

  return {
    id: "default-report",
    name: "Untitled Academic Report",
    academic: {
      collegeName: "Jawaharlal Nehru Technological University College of Engineering",
      university: "Jawaharlal Nehru Technological University",
      department: "Computer Science and Engineering",
      degree: "Bachelor of Technology",
      specialization: "Computer Science and Engineering",
      academicYear: "2025-2026",
      projectTitle: "Design and Implementation of an Academic Report Generation System",
      reportType: "major_project",
      teamName: "",
      students: [
        { id: "stu-1", name: "Sample Student 1", rollNumber: "DEMO-001" },
        { id: "stu-2", name: "Sample Student 2", rollNumber: "DEMO-002" },
      ],
      guide: {
        name: "Sample Guide",
        designation: "Associate Professor",
        department: "Computer Science and Engineering",
      },
      hod: {
        name: "Sample Department Head",
        designation: "Professor & Head",
        department: "Computer Science and Engineering",
      },
      principal: {
        name: "Sample Principal",
        designation: "Principal",
      },
      submissionDate: "April 2026",
      place: "Hyderabad",
    },
    pages: [
      { id: "page-cover", type: "cover", title: "Cover Page", enabled: true, placement: "front", coverVariant: "classic" },
      { id: "page-title", type: "title", title: "Title Page", enabled: false, placement: "front" },
      { id: "page-bonafide", type: "bonafide", title: "Bonafide Certificate", enabled: true, placement: "front" },
      { id: "page-declaration", type: "declaration", title: "Declaration", enabled: true, placement: "front" },
      { id: "page-submission", type: "submission", title: "Submission Sheet", enabled: false, placement: "front" },
      { id: "page-approval", type: "approval", title: "Approval Sheet", enabled: false, placement: "front" },
      { id: "page-acknowledgement", type: "acknowledgement", title: "Acknowledgement", enabled: true, placement: "front" },
      { id: "page-abstract", type: "abstract", title: "Abstract", enabled: true, placement: "front" },
      { id: "page-toc", type: "toc", title: "Table of Contents", enabled: true, placement: "front" },
      { id: "page-lof", type: "list_of_figures", title: "List of Figures", enabled: false, placement: "front" },
      { id: "page-lot", type: "list_of_tables", title: "List of Tables", enabled: false, placement: "front" },
      { id: "page-references", type: "references", title: "References", enabled: true, placement: "back" },
      { id: "page-appendix", type: "appendix", title: "Appendix", enabled: false, placement: "back" },
    ],
    chapters: [
      {
        id: "ch-1",
        title: "Introduction",
        content: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [{ type: "text", text: "Overview" }],
            },
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "Academic project documentation requires strict adherence to institutional typography, margins, pagination, and structural conventions. This chapter introduces the motivation, problem statement, and objectives of the proposed work.",
                },
              ],
            },
          ],
        },
      },
    ],
    formatting,
    numbering: {
      enabled: true,
      position: "footer",
      alignment: "center",
      hideCover: true,
      hiddenPageIds: [
        "page-title",
        "page-bonafide",
        "page-declaration",
        "page-submission",
        "page-approval",
      ],
      romanStartPageId: "page-acknowledgement",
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
    },
  };
}
