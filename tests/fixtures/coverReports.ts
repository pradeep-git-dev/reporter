import { coverTemplate } from "@/presets/cover-templates";
import { createReport } from "@/presets/report-kinds";
import type { CoverTemplateId, ReportConfig } from "@/types/report";
import { createSamplePngLogoDataUri } from "./sampleReports";

export function buildCoverReport(templateId: CoverTemplateId, detailed = false): ReportConfig {
  const { kinds } = coverTemplate(templateId);
  const kind = kinds[0];
  const report = createReport(kind);
  report.pages = [{ ...report.pages[0], coverTemplate: templateId }];
  report.chapters = [];
  Object.assign(report.academic, {
    collegeName: detailed ? "National Institute of Transport Systems and Applied Computing" : "Example College of Engineering",
    university: "Example Technical University",
    department: detailed ? "Department of Computer Science, Transportation Analytics and Applied Engineering" : "Department of Computer Science",
    degree: "Bachelor of Technology",
    specialization: "Computer Science and Engineering",
    projectTitle: detailed
      ? "Measuring Urban Bus Reliability Across Multiple Connected Routes Using Passenger Counts and Departure Time Analysis"
      : kind === "internship" ? "Transit Operations Internship" : kind === "seminar" ? "Connected Transport Systems" : "Urban Mobility Analysis",
    academicYear: "2025–2026",
    submissionDate: "April 2026",
    collegeLogo: templateId === "minimal-academic" ? undefined : createSamplePngLogoDataUri(),
    students: Array.from({ length: detailed ? kind === "academic" ? 4 : 3 : 1 }, (_, index) => ({
      id: `student-${index + 1}`, name: `Sample Student ${index + 1}`, rollNumber: `DEMO-${index + 1}`,
    })),
    guide: { name: "Sample Faculty Guide", designation: "Associate Professor" },
    ...(kind === "internship" ? {
      organization: "Example Transit Research Lab",
      organizationAddress: "14 Research Avenue\nEngineering Park, Example City",
      internshipDuration: "12 weeks · 5 May to 25 July 2026",
      industryMentor: "Sample Industry Mentor",
      industryMentorDesignation: "Senior Operations Engineer",
    } : {}),
    ...(detailed ? {
      accreditation: "Accredited by the Example Technical Education Council",
      collegeAddress: "12 Campus Road\nExample City, 500000",
    } : {}),
  });
  return report;
}
