import { coverField, coverSections, syncCoverStudents } from "@/presets/cover-templates";
import { z } from "zod";
import { templateParagraphs } from "@/lib/pdf/template-content";
import type { AcademicDetails, ReportConfig, ReportPage } from "@/types/report";
import { academicDetailsSchema, chapterItemSchema, reportConfigSchema, reportPageSchema } from "./reportSchema";

const optionalText = (max: number) => z.string().trim().max(max).default("");
const optionalFaculty = z.object({
  name: optionalText(120), designation: optionalText(120), department: z.string().trim().max(160).optional(),
}).optional();

const standaloneReport = reportConfigSchema.extend({
  academic: academicDetailsSchema.extend({
    collegeName: optionalText(200), university: optionalText(200), department: optionalText(160),
    degree: optionalText(120), academicYear: optionalText(40), projectTitle: optionalText(300),
    students: z.array(z.object({
      id: z.string().max(64), name: optionalText(120), rollNumber: optionalText(40),
    })).max(12).default([]),
    guide: optionalFaculty, coGuide: optionalFaculty, hod: optionalFaculty, principal: optionalFaculty,
  }),
  pages: z.array(reportPageSchema).max(30),
  chapters: z.array(chapterItemSchema).max(30),
});

export const standaloneRequest = z.object({ mode: z.literal("standalone"), report: standaloneReport });

export class StandaloneDetailsError extends Error {}

const fieldLabels = {
  projectTitle: "title",
  collegeName: "college name",
  university: "university",
  department: "department",
  degree: "degree",
  academicYear: "academic year",
  organization: "company or organization",
  internshipDuration: "internship duration",
} satisfies Partial<Record<keyof AcademicDetails, string>>;

function defaultStandalonePage(page: ReportPage, academic: AcademicDetails): ReportPage {
  if (page.content) return page;
  if (page.type === "bonafide" && ![academic.university, academic.degree, academic.department, academic.academicYear].every(Boolean)) {
    const text = "This certifies that {{students}} completed the report entitled “{{projectTitle}}” at {{collegeName}}.";
    return { ...page, content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] } };
  }
  return page;
}

export function prepareStandalone(report: ReportConfig): ReportConfig {
  const academic = { ...report.academic };
  academic.students = academic.students.filter((student) => student.name || student.rollNumber);
  for (const role of ["guide", "coGuide", "hod", "principal"] as const) {
    const faculty = academic[role];
    if (!faculty?.name) delete academic[role];
  }

  const pages = report.pages.map((page) => page.enabled ? defaultStandalonePage(page, academic) : page);
  for (const page of pages.filter((item) => item.enabled)) {
    if (page.type === "cover" && page.coverTemplate) {
      const sections = page.coverSections ? syncCoverStudents(page.coverSections, academic) : coverSections(page.coverTemplate, academic);
      const missing = new Set<string>();
      for (const section of sections) {
        if (!section.enabled) continue;
        if (!page.coverSections && section.id === "students" && !academic.students.length) missing.add("student name and roll number");
        for (const item of section.elements) {
          if (!item.field || item.text !== undefined || item.rich || coverField(item.field, academic)) continue;
          const requiredLabel = fieldLabels[item.field as keyof typeof fieldLabels];
          if (item.field === "projectTitle" || item.field === "organization" ||
              item.field.startsWith("student:") || item.field.startsWith("roll:")) {
            missing.add(requiredLabel ?? item.label.toLowerCase());
          }
        }
      }
      if (missing.size) throw new StandaloneDetailsError(`Enter ${[...missing].join(", ")} for ${page.title}, or edit the cover section.`);
      continue;
    }
    const required = new Set<keyof typeof fieldLabels>();
    const defaultCover = !page.content && (page.type === "cover" || page.type === "title");
    const text = defaultCover ? "" : JSON.stringify(page.content ?? templateParagraphs[page.type] ?? []);
    for (const key of Object.keys(fieldLabels) as (keyof typeof fieldLabels)[]) {
      if (text.includes(`{{${key}}}`)) required.add(key);
    }
    if (defaultCover) {
      required.add("collegeName");
      required.add("projectTitle");
      if (report.reportKind === "internship") {
        required.add("organization");
        required.add("internshipDuration");
      }
    }
    const missing = [...required].filter((key) => !academic[key]).map((key) => fieldLabels[key]);
    const needsStudents = defaultCover || text.includes("{{students}}");
    const needsName = needsStudents || text.includes("{{studentName}}");
    const needsRoll = needsStudents || text.includes("{{rollNumber}}");
    const students = needsStudents ? academic.students : academic.students.slice(0, 1);
    if (needsName && (!students.length || students.some((item) => !item.name))) missing.push("student name");
    if (needsRoll && (!students.length || students.some((item) => !item.rollNumber))) missing.push("roll number");
    if (missing.length) throw new StandaloneDetailsError(`Enter ${missing.join(", ")} for ${page.title}.`);
  }
  return { ...report, academic, pages };
}
