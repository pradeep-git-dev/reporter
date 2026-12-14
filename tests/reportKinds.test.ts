import { describe, expect, it } from "vitest";
import { createReport, REPORT_KINDS } from "@/presets/report-kinds";
import { generateReportPdf } from "@/lib/pdf/renderer";
import { reportConfigSchema } from "@/lib/validation/reportSchema";

describe("report types", () => {
  it.each(REPORT_KINDS)("starts a distinct editable $name and generates it with its own layout", async (kind) => {
    const report = createReport(kind.id);
    expect(report.reportKind).toBe(kind.id);
    expect(report.academic.reportType).toBe(kind.type);
    expect(report.formatting.presetId).toBe(kind.preset);
    expect(report.pages[0].coverVariant).toBe(kind.cover);
    expect(report.chapters).toHaveLength(0);
    expect(report.academic.students[0].name).toBe("");
    expect(report.pages.find((page) => page.type === "bonafide")?.enabled).toBe(kind.id !== "seminar");
    Object.assign(report.academic, {
      projectTitle: "Transit Access and Timetable Reliability",
      collegeName: "Sample College", university: "Sample University", department: "Computer Science",
      degree: "Bachelor of Technology", academicYear: "2025–2026",
      students: [{ id: "sample", name: "Sample Student", rollNumber: "DEMO-1" }],
      organization: "Sample Transit Lab", internshipDuration: "May to July 2026",
    });
    report.chapters = [
      { id: "hidden", title: "Hidden chapter", enabled: false, content: { type: "doc", content: [] } },
      { id: "visible", title: "Visible chapter", content: { type: "doc", content: [] } },
    ];
    const result = await generateReportPdf(reportConfigSchema.parse(report));
    expect(result.pageCount).toBeGreaterThanOrEqual(report.pages.filter(page => page.enabled).length + 1);
    expect(result.sections.filter(([kind]) => kind === "chapter")).toHaveLength(1);
    expect(result.tocEntries.some((entry) => entry.title.includes("Hidden chapter"))).toBe(false);
    expect(result.tocEntries.some((entry) => entry.title.includes("Visible chapter"))).toBe(true);
  });
});
