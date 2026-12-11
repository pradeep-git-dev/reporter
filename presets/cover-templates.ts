import { getReportTypeLabel } from "@/lib/pdf/units";
import type { AcademicDetails, CoverElement, CoverSection, CoverTemplateId, CoverTextStyle, ReportKind, ReportPage } from "@/types/report";

interface CoverTemplate {
  id: CoverTemplateId;
  name: string;
  description: string;
  kinds: ReportKind[];
  order: string[];
  style: CoverTextStyle;
  title: CoverTextStyle;
  spacing: Record<string, number>;
  frame: "none" | "border" | "accent" | "rule";
  hidden?: string[];
  logo: { college: "small" | "medium" | "large"; organization: "small" | "medium" | "large" };
}

const logo = { college: "medium", organization: "medium" } as const;
const academicType = { font: "LiberationSerif", size: 12, align: "center", lineHeight: 1.15 } as const;

export const COVER_TEMPLATES: CoverTemplate[] = [
  {
    id: "classic-academic", name: "Classic Academic", description: "Centred serif typography, with the college and logo above the title.",
    kinds: ["academic"], order: ["institution", "college-logo", "department", "title", "submission", "degree", "students", "guide", "year"],
    style: academicType, title: { size: 20, bold: true }, spacing: { title: 1.75, submission: 0.8, year: 1.85 }, frame: "none", logo,
  },
  {
    id: "university-bordered", name: "University Bordered", description: "University-first hierarchy framed by a fine academic border.",
    kinds: ["academic"], order: ["university", "institution", "college-logo", "department", "title", "degree", "submission", "students", "guide", "year"],
    style: academicType, title: { size: 20, bold: true }, spacing: { institution: 0.5, title: 1.7, guide: 1.4, year: 1.85 }, frame: "border", logo,
  },
  {
    id: "industry-internship", name: "Industry Internship", description: "A title-first, left-aligned cover with company and mentor details.",
    kinds: ["internship"], order: ["title", "submission", "degree", "students", "mentor", "duration", "company", "organization-logo", "college-logo", "institution", "department", "year"],
    style: { ...academicType, align: "left" }, title: { size: 20, bold: true },
    spacing: { submission: 0.65, company: 1.45, department: 0.55, year: 1.6 }, frame: "accent", logo,
  },
  {
    id: "university-internship", name: "University Internship", description: "A centred placement report with the university and department first.",
    kinds: ["internship"], order: ["university", "institution", "college-logo", "department", "title", "company", "organization-logo", "students", "mentor", "guide", "duration", "year"],
    style: academicType, title: { size: 20, bold: true }, spacing: { institution: 0.55, title: 1.65, company: 1.25, year: 1.55 }, frame: "rule", logo,
  },
  {
    id: "technical-seminar", name: "Technical Seminar", description: "Prominent sans-serif title and a compact author and coordinator block.",
    kinds: ["seminar"], order: ["institution", "college-logo", "department", "title", "submission", "students", "guide", "year"],
    style: academicType, title: { size: 20, bold: true },
    spacing: { title: 2.05, guide: 0.8, year: 1.75 }, frame: "rule", logo,
  },
  {
    id: "minimal-academic", name: "Minimal Academic", description: "A quiet, title-led layout with optional institution and logo sections.",
    kinds: ["academic", "internship", "seminar"], order: ["title", "submission", "students", "institution", "college-logo", "department", "year"],
    hidden: ["college-logo", "department"],
    style: { ...academicType, align: "left" }, title: { size: 20, bold: true },
    spacing: { submission: 0.65, institution: 1.3, year: 1.8 }, frame: "none", logo: { college: "small", organization: "small" },
  },
];

export function coverTemplate(id: CoverTemplateId) {
  return COVER_TEMPLATES.find((template) => template.id === id)!;
}

export function defaultCoverTemplate(kind: ReportKind): CoverTemplateId {
  return COVER_TEMPLATES.find((template) => template.kinds.includes(kind))!.id;
}

function element(id: string, label: string, field: string, style?: CoverTextStyle): CoverElement {
  return { id, label, field, defaults: style };
}

export function coverField(field: string, academic: AcademicDetails): string {
  const student = /^(student|roll):(.+)$/.exec(field);
  if (student) {
    const item = academic.students.find(({ id }) => id === student[2]);
    return (student[1] === "student" ? item?.name : item?.rollNumber) ?? "";
  }
  switch (field) {
    case "reportLabel": return getReportTypeLabel(academic.reportType, academic.customReportTypeLabel).toUpperCase();
    case "submission": return academic.reportType === "internship"
      ? "Submitted in partial fulfilment of the requirements of the internship."
      : academic.reportType === "seminar" ? "Submitted in partial fulfilment of the seminar requirements."
        : "Submitted in partial fulfilment of the requirements for the award of the degree.";
    case "guideLabel": return "Guided By";
    case "guideName": return academic.guide?.name ?? "";
    case "guideDesignation": return academic.guide?.designation ?? "";
    case "mentorLabel": return academic.industryMentor ? "Industry mentor" : "";
    case "collegeName": case "university": case "department": case "degree": case "specialization":
    case "projectTitle": case "subtitle": case "academicYear": case "submissionDate": case "collegeAddress":
    case "organization": case "organizationAddress": case "internshipDuration": case "accreditation":
    case "industryMentor": case "industryMentorDesignation":
      return academic[field] ?? "";
    default: return "";
  }
}

function studentElements(academic: AcademicDetails): CoverElement[] {
  return academic.students.flatMap(({ id }, index) => [
    element(`student-${id}`, `Student ${index + 1} name`, `student:${id}`, { bold: true }),
    element(`roll-${id}`, `Student ${index + 1} roll number`, `roll:${id}`),
  ]);
}

export function isStudentElement(item: CoverElement): boolean {
  return /^(student|roll):/.test(item.field ?? "");
}

export function syncCoverStudents(sections: CoverSection[], academic: AcademicDetails): CoverSection[] {
  return sections.map((section) => {
    if (section.id !== "students") return section;
    const defaults = studentElements(academic);
    const saved = new Map(section.elements.filter(isStudentElement).map((item) => [item.field, item]));
    const students = defaults.map((item) => {
      const previous = saved.get(item.field);
      return previous ? { ...previous, label: item.label } : item;
    });
    const start = section.elements.findIndex(isStudentElement);
    const elements = section.elements.filter((item) => !isStudentElement(item));
    elements.splice(start < 0 ? Math.min(1, elements.length) : start, 0, ...students);
    return { ...section, elements };
  });
}

export function coverSections(id: CoverTemplateId, academic: AcademicDetails): CoverSection[] {
  const template = coverTemplate(id);
  const students = studentElements(academic);
  const data: Record<string, [string, CoverElement[]]> = {
    institution: ["College information", [
      element("college", "College name", "collegeName", { size: 18, bold: true }),
      ...(template.order.includes("university") ? [] : [element("university-line", "University", "university", { size: 18, bold: true })]),
      element("accreditation", "Accreditation", "accreditation", { size: 10, italic: true }),
      element("college-address", "Institutional address", "collegeAddress", { size: 11 }),
    ]],
    university: ["University", [element("university", "University name", "university", { size: 18, bold: true })]],
    department: ["Department", [element("department", "Department name", "department", { size: 14, bold: true })]],
    title: ["Report title", [
      element("report-type", "Report label", "reportLabel"),
      element("title", "Project or report title", "projectTitle", template.title),
      element("subtitle", "Additional caption", "subtitle", { italic: true }),
    ]],
    submission: ["Submission", [element("statement", "Submission statement", "submission", { italic: true })]],
    degree: ["Degree and specialization", [
      element("degree", "Degree", "degree", { size: 16, bold: true }),
      element("specialization", "Specialization", "specialization", { bold: true }),
    ]],
    students: ["Students", [
      { id: "submitted-by", label: "Student heading", text: "Submitted by", defaults: { bold: true } }, ...students,
    ]],
    guide: ["Guided By", [
      element("guide-label", "Guide heading", "guideLabel", { italic: true }),
      element("guide", "Guide name", "guideName", { size: 14, bold: true }),
      element("guide-role", "Guide designation", "guideDesignation"),
    ]],
    reviewed: ["Reviewed By", [
      { id: "review-label", label: "Reviewer heading", text: "Reviewed By" },
      { id: "review-name", label: "Reviewer name", text: "", defaults: { size: 14, bold: true } },
      { id: "review-role", label: "Reviewer designation", text: "" },
    ]],
    mentor: ["Industry mentor", [
      element("mentor-label", "Mentor heading", "mentorLabel", { italic: true }),
      element("mentor", "Mentor name", "industryMentor", { size: 14, bold: true }),
      element("mentor-role", "Mentor designation", "industryMentorDesignation"),
    ]],
    company: ["Company information", [
      element("company", "Company name", "organization", { size: 16, bold: true }),
      element("company-address", "Company address", "organizationAddress", { size: 11 }),
    ]],
    duration: ["Internship duration", [element("duration", "Duration and dates", "internshipDuration")]],
    year: ["Academic year", [
      element("year", "Academic year", "academicYear", { size: 14, bold: true }),
      element("date", "Submission date", "submissionDate"),
    ]],
    "college-logo": ["College logo", []],
    "organization-logo": ["Organization logo", []],
  };
  const order = [...template.order];
  if (!order.includes("guide")) order.splice(order.indexOf("year"), 0, "guide");
  order.splice(order.indexOf("guide") + 1, 0, "reviewed");
  return order.map((key) => {
    const [label, elements] = data[key];
    const source = key === "college-logo" ? "college" : key === "organization-logo" ? "organization" : undefined;
    return {
      id: key, label, elements,
      enabled: key !== "reviewed" && (key !== "guide" || template.order.includes(key)) && !template.hidden?.includes(key),
      ...(source ? { logo: { source, size: template.logo[source], align: template.style.align } } : {}),
    };
  });
}

export function resolveCoverSections(page: ReportPage, academic: AcademicDetails): CoverSection[] {
  const defaults = coverSections(page.coverTemplate!, academic);
  if (!page.coverSections) return defaults;
  const sections = syncCoverStudents(page.coverSections, academic).map((section) => {
    const original = defaults.find(({ id }) => id === section.id);
    return {
      ...section,
      elements: section.elements.map((item) => {
        const standard = original?.elements.find(({ id }) => id === item.id);
        return standard ? { ...item, defaults: standard.defaults } : item;
      }),
    };
  });
  for (const id of ["guide", "reviewed"]) {
    if (!sections.some((section) => section.id === id)) {
      const guideIndex = sections.findIndex((section) => section.id === "guide");
      const yearIndex = sections.findIndex((section) => section.id === "year");
      sections.splice(guideIndex >= 0 ? guideIndex + 1 : yearIndex >= 0 ? yearIndex : sections.length,
        0, { ...defaults.find((section) => section.id === id)!, enabled: false });
    }
  }
  return sections;
}
