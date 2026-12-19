import { MAX_REPORT_PAGES } from "@/lib/pdf/limits";
import { z } from "zod";
import { validateLogoDataUri } from "./sanitize";

const safeText = (max: number) => z.string().trim().max(max);

export const studentMemberSchema = z.object({
  id: safeText(64).min(1),
  name: safeText(120).min(1, "Student name is required"),
  rollNumber: safeText(40).min(1, "Roll number is required"),
});

export const facultyMemberSchema = z.object({
  name: safeText(120).min(1, "Name is required"),
  designation: safeText(120).min(1, "Designation is required"),
  department: safeText(160).optional(),
});

export const academicDetailsSchema = z.object({
  collegeName: safeText(200).min(1, "College name is required"),
  logoWidthPt: z.number().min(16).max(144).optional(),
  logoHeightPt: z.number().min(16).max(144).optional(),
  collegeLogo: z
    .string()
    .optional()
    .refine(
      (val) => {
        if (!val || val.trim() === "") return true;
        return validateLogoDataUri(val).valid;
      },
      { message: "Invalid college logo. Only PNG/JPEG data URIs up to 2 MB are allowed." }
    ),
  university: safeText(200).min(1, "University name is required"),
  department: safeText(160).min(1, "Department is required"),
  degree: safeText(120).min(1, "Degree is required"),
  specialization: safeText(160).optional(),
  academicYear: safeText(40).min(1, "Academic year is required"),
  projectTitle: safeText(300).min(1, "Project title is required"),
  subtitle: safeText(300).optional(),
  reportType: z.enum([
    "major_project",
    "minor_project",
    "internship",
    "seminar",
    "custom",
  ]),
  customReportTypeLabel: safeText(80).optional(),
  organization: safeText(200).optional(),
  internshipDuration: safeText(100).optional(),
  industryMentor: safeText(120).optional(),
  industryMentorDesignation: safeText(120).optional(),
  organizationAddress: safeText(500).optional(),
  accreditation: safeText(280).optional(),
  collegeAddress: safeText(500).optional(),
  teamName: safeText(100).optional(),
  students: z
    .array(studentMemberSchema)
    .min(1, "At least one student is required")
    .max(12, "Maximum 12 students per report"),
  guide: facultyMemberSchema.optional(),
  coGuide: facultyMemberSchema.optional(),
  hod: facultyMemberSchema.optional(),
  principal: facultyMemberSchema.optional(),
  submissionDate: safeText(80).optional(),
  place: safeText(80).optional(),
});

export interface TipTapNodeInput {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNodeInput[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
}

export const tipTapNodeSchema: z.ZodType<TipTapNodeInput> = z.lazy(() =>
  z.object({
    type: z.string().min(1).max(40),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(tipTapNodeSchema).max(1000).optional(),
    marks: z
      .array(
        z.object({
          type: z.string().min(1).max(40),
          attrs: z.record(z.string(), z.unknown()).optional(),
        })
      )
      .max(10)
      .optional(),
    text: z.string().max(100_000).optional(),
  })
);

export const tipTapDocSchema = z.object({
  type: z.literal("doc"),
  content: z.array(tipTapNodeSchema).max(2000),
});

const coverAlignment = z.enum(["left", "center", "right"]);
const coverLogoSize = z.enum(["small", "medium", "large"]);
const coverTextStyle = z.object({
  font: z.enum(["LiberationSerif", "LiberationSans", "LiberationMono", "Roboto"]).optional(),
  size: z.number().min(8).max(48).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  align: coverAlignment.optional(),
  lineHeight: z.number().min(1).max(2.5).optional(),
});
const coverSection = z.object({
  teamTableHeadings: z.boolean().optional(),
  teamLayout: z.enum(["vertical", "table", "dotted"]).optional(),
  id: safeText(140).min(1), label: safeText(120).min(1), enabled: z.boolean(),
  elements: z.array(z.object({
    id: safeText(140).min(1), label: safeText(120).min(1), field: safeText(140).optional(),
    text: z.string().max(8000).optional(), rich: tipTapDocSchema.optional(),
    defaults: coverTextStyle.optional(), style: coverTextStyle.optional(),
  })).max(40),
  style: coverTextStyle.optional(),
  spacing: z.number().min(0).max(120).optional(),
  logo: z.object({
    source: z.enum(["college", "organization"]),
    image: z.string().refine((data) => !data || validateLogoDataUri(data).valid, "Invalid cover logo.").optional(),
    size: coverLogoSize.optional(), align: coverAlignment.optional(),
    fit: z.object({ width: z.number().min(16).max(144), height: z.number().min(16).max(144) }).optional(),
  }).optional(),
});

export const reportPageSchema = z.object({
  id: safeText(64).min(1),
  type: z.enum([
    "cover",
    "title",
    "bonafide",
    "declaration",
    "submission",
    "approval",
    "acknowledgement",
    "abstract",
    "toc",
    "list_of_figures",
    "list_of_tables",
    "references",
    "appendix",
    "custom",
  ]),
  title: safeText(160).min(1),
  enabled: z.boolean(),
  placement: z.enum(["front", "back"]),
  coverTemplate: z.enum(["classic-academic", "university-bordered", "industry-internship", "university-internship", "technical-seminar", "minimal-academic"]).optional(),
  coverFacultyLayout: z.enum(["stacked", "side-by-side"]).optional(),
  coverSections: z.array(coverSection).max(30).optional(),
  coverVariant: z.enum(["classic", "bordered", "modern", "university"]).optional(),
  coverLogoPosition: z.enum(["below", "above", "top-left", "top-right", "hidden"]).optional(),
  coverLogoSize: z.enum(["small", "medium", "large"]).optional(),
  replaceLayout: z.boolean().optional(),
  certificate: z.object({ showCollege: z.boolean(), showDepartment: z.boolean(), showLogo: z.boolean() }).optional(),
  style: z.object({
    fontFamily: z.enum(["LiberationSerif", "LiberationSans", "Roboto", "LiberationMono"]).optional(),
    bodyFontSize: z.number().min(8).max(20).optional(),
    textAlign: z.enum(["justify", "left", "center", "right"]).optional(),
    paragraphSpacingPt: z.number().min(0).max(36).optional(),
    headingAlign: z.enum(["justify", "left", "center", "right"]).optional(),
    headingSize: z.number().min(12).max(32).optional(),
    uppercaseHeading: z.boolean().optional(),
    hideHeader: z.boolean().optional(),
    hideFooter: z.boolean().optional(),
    hideBorder: z.boolean().optional(),
  }).optional(),
  content: tipTapDocSchema.optional(),
  subtitle: safeText(300).optional(),
});

export const chapterItemSchema = z.object({
  excludeToc: z.boolean().optional(),
  enabled: z.boolean().optional(),
  id: safeText(64).min(1),
  title: safeText(200).min(1, "Chapter title is required"),
  content: tipTapDocSchema,
});

const runningLineSchema = z.object({
  enabled: z.boolean(),
  text: safeText(240),
  alignment: z.enum(["left", "center", "right"]),
  separator: z.boolean(),
  fontSize: z.number().min(7).max(18),
  spacingPt: z.number().min(0).max(20),
  hideOnCover: z.boolean(),
});
const runningMatterSchema = z.object({ preliminary: runningLineSchema, main: runningLineSchema });

export const formattingSettingsSchema = z.object({
  presetId: safeText(64).min(1),
  pageSize: z.literal("A4"),
  fontFamily: z.enum([
    "LiberationSerif",
    "LiberationSans",
    "Roboto",
    "LiberationMono",
  ]),
  bodyFontSize: z.number().min(8).max(20),
  chapterHeadingSize: z.number().min(12).max(32),
  sectionHeadingSize: z.number().min(10).max(26),
  subsectionHeadingSize: z.number().min(9).max(22),
  lineHeight: z.number().min(1).max(2.5),
  paragraphSpacingPt: z.number().min(0).max(36),
  textAlign: z.enum(["justify", "left", "center", "right"]),
  firstLineIndentIn: z.number().min(0).max(1),
  marginsIn: z.object({
    top: z.number().min(0.4).max(2.5),
    right: z.number().min(0.4).max(2.5),
    bottom: z.number().min(0.4).max(2.5),
    left: z.number().min(0.4).max(2.5),
  }),
  pageBorder: z.object({
    enabled: z.boolean(),
    widthPt: z.number().min(0.25).max(4),
    insetPt: z.number().min(8).max(56),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color must be hex #RRGGBB"),
    style: z.enum(["single", "double", "dashed", "dotted"]),
    scope: z.enum(["all", "cover", "preliminary", "main"]).optional(),
  }),
  chapterHeadingStyle: z.enum([
    "chapter_prefix_centered",
    "chapter_prefix_left",
    "numbered_uppercase",
    "numbered_titlecase",
  ]),
  chapterPageBreak: z.boolean(),
  autoNumberChapters: z.boolean(),
  autoNumberSections: z.boolean(),
  headingNumberStyle: z.enum(["none", "chapter", "multilevel", "sequential"]).optional(),
  headingLevels: z.array(z.number().int().min(2).max(4)).max(3).optional(),
  headers: runningMatterSchema.optional(),
  footers: runningMatterSchema.optional(),
  tableFontSize: z.number().min(7).max(16),
});

export const pageNumberingSettingsSchema = z.object({
  enabled: z.boolean(),
  position: z.enum(["header", "footer"]),
  alignment: z.enum(["left", "center", "right"]),
  hiddenPageIds: z.array(safeText(64)).max(MAX_REPORT_PAGES),
  romanStartPageId: safeText(64).nullable(),
  preliminaryStyle: z.enum(["roman", "arabic"]).optional(),
  mainStyle: z.enum(["roman", "arabic"]).optional(),
  hideCover: z.boolean().optional(),
  fontSize: z.number().min(7).max(18).optional(),
  romanStartNumber: z.number().int().min(1).max(100),
  arabicStartTarget: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("first_chapter") }),
    z.object({ kind: z.literal("page"), pageId: safeText(64).min(1) }),
    z.object({ kind: z.literal("chapter"), chapterId: safeText(64).min(1) }),
  ]),
  arabicStartNumber: z.number().int().min(1).max(500),
  toc: z.object({
    includeSubsections: z.boolean(),
    includeSubSubsections: z.boolean(),
    includeFrontMatter: z.boolean(),
    includeBackMatter: z.boolean(),
    dotLeader: z.boolean(),
    style: z.enum(["table", "list", "dotted"]).optional(),
  }),
});

export const reportConfigSchema = z.object({
  reportKind: z.enum(["academic", "internship", "seminar"]).optional(),
  id: safeText(64).min(1),
  name: safeText(160).min(1),
  academic: academicDetailsSchema,
  pages: z.array(reportPageSchema).min(1).max(30),
  chapters: z.array(chapterItemSchema).max(30),
  formatting: formattingSettingsSchema,
  numbering: pageNumberingSettingsSchema,
  updatedAt: safeText(64).optional(),
});

export { MAX_REPORT_PAYLOAD_BYTES } from "@/lib/pdf/limits";
