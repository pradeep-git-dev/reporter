import type { ReportPage, TipTapDoc } from "@/types/report";

export const templateParagraphs: Partial<Record<ReportPage["type"], string[]>> = {
  bonafide: [
    `This is to certify that the {{reportType}} entitled "{{projectTitle}}" is a bonafide record of work carried out by {{students}} in partial fulfillment of the requirements for the award of the degree of {{degree}} in {{department}} at {{collegeName}}, affiliated to {{university}}, during the academic year {{academicYear}}.`,
  ],
  declaration: [
    `We hereby declare that the {{reportType}} entitled "{{projectTitle}}" submitted to {{collegeName}} (affiliated to {{university}}) in partial fulfillment of the requirements for the award of the degree of {{degree}} in {{department}} is an authentic record of our own work carried out under the supervision of {{guideName}} during the academic year {{academicYear}}.`,
    "The matter embodied in this report has not been submitted earlier for the award of any degree or diploma to any other university or institution.",
  ],
  submission: [
    `This {{reportType}} entitled "{{projectTitle}}" is formally submitted to the Department of {{department}}, {{collegeName}}, in partial fulfillment of the academic requirements for {{degree}} during {{academicYear}}.`,
  ],
  approval: [
    `The {{reportType}} entitled "{{projectTitle}}" submitted by {{students}} is approved for the award of the degree of {{degree}} in {{department}} at {{collegeName}}.`,
  ],
  acknowledgement: [
    "We express our sincere gratitude to our guide, {{guideName}}, for their continuous guidance, valuable suggestions, and encouragement throughout the completion of this work.",
    "We are grateful to {{hodName}}, Head of the Department of {{department}}, and {{principalName}}, Principal of {{collegeName}}, for providing the necessary facilities and academic environment.",
    "We also thank the faculty members, technical staff, our classmates, and our families for their constant support and cooperation.",
  ],
  abstract: [
    `This {{reportType}} presents "{{projectTitle}}" carried out in the Department of {{department}} at {{collegeName}}. Add your concise problem statement, methodology, implementation overview, and key results here.`,
  ],
  cover: ["{{collegeName}}", "Department of {{department}}", "{{projectTitle}}", "{{reportType}}", "Submitted by {{students}}", "Under the guidance of {{guideName}}", "{{academicYear}}"],
  title: ["{{projectTitle}}", "{{students}}", "{{collegeName}}"],
  references: ["[1] Author Name, \"Title of Paper or Book,\" Publisher/Journal, Year."],
  appendix: ["Add supplementary tables, code listings, or questionnaires here."],
  custom: [],
};

export function defaultTemplateContent(type: ReportPage["type"]): TipTapDoc {
  return {
    type: "doc",
    content: (templateParagraphs[type] ?? []).map((text) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  };
}
