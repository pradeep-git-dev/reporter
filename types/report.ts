export type ReportKind = "academic" | "internship" | "seminar";

export type ReportType =
  | "major_project"
  | "minor_project"
  | "internship"
  | "seminar"
  | "custom";

export type CoverVariant = "classic" | "bordered" | "modern" | "university";

export type ReportPageType =
  | "cover"
  | "title"
  | "bonafide"
  | "declaration"
  | "submission"
  | "approval"
  | "acknowledgement"
  | "abstract"
  | "toc"
  | "list_of_figures"
  | "list_of_tables"
  | "references"
  | "appendix"
  | "custom";

export type FontFamilyKey =
  | "LiberationSerif"
  | "LiberationSans"
  | "Roboto"
  | "LiberationMono";

export type TextAlignment = "justify" | "left" | "center" | "right";

export type ChapterHeadingStyle =
  | "chapter_prefix_centered"
  | "chapter_prefix_left"
  | "numbered_uppercase"
  | "numbered_titlecase";

export type PageNumberPosition = "header" | "footer";

export type ScreenshotSizePreset = "quarter" | "half" | "full" | "custom";

export interface StudentMember {
  id: string;
  name: string;
  rollNumber: string;
}

export interface FacultyMember {
  name: string;
  designation: string;
  department?: string;
}

export interface AcademicDetails {
  collegeName: string;
  logoWidthPt?: number;
  logoHeightPt?: number;
  collegeLogo?: string; // PNG/JPEG base64 data URI only
  university: string;
  department: string;
  degree: string;
  specialization?: string;
  academicYear: string;
  projectTitle: string;
  subtitle?: string;
  reportType: ReportType;
  customReportTypeLabel?: string;
  organization?: string;
  internshipDuration?: string;
  industryMentor?: string;
  industryMentorDesignation?: string;
  organizationAddress?: string;
  accreditation?: string;
  collegeAddress?: string;
  teamName?: string;
  students: StudentMember[];
  guide?: FacultyMember;
  coGuide?: FacultyMember;
  hod?: FacultyMember;
  principal?: FacultyMember;
  submissionDate?: string;
  place?: string;
}

export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export interface TipTapDoc {
  type: "doc";
  content: TipTapNode[];
}

export interface ReportPage {
  id: string;
  type: ReportPageType;
  title: string;
  enabled: boolean;
  placement: "front" | "back";
  coverVariant?: CoverVariant;
  coverTemplate?: CoverTemplateId;
  coverSections?: CoverSection[];
  coverFacultyLayout?: "stacked" | "side-by-side";
  coverLogoPosition?: "below" | "above" | "top-left" | "top-right" | "hidden";
  coverLogoSize?: "small" | "medium" | "large";
  style?: TemplateStyle;
  replaceLayout?: boolean;
  certificate?: { showCollege: boolean; showDepartment: boolean; showLogo: boolean };
  content?: TipTapDoc;
  /** Optional subtitle or lead note for structured pages */
  subtitle?: string;
}

export interface ChapterItem {
  excludeToc?: boolean;
  enabled?: boolean;
  id: string;
  title: string;
  content: TipTapDoc;
}

export interface MarginsInches {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PageBorderSettings {
  enabled: boolean;
  widthPt: number;
  insetPt: number;
  color: string;
  style: "single" | "double" | "dashed" | "dotted";
  scope?: "all" | "cover" | "preliminary" | "main";
}

export interface FormattingSettings {
  presetId: string;
  pageSize: "A4";
  fontFamily: FontFamilyKey;
  bodyFontSize: number;
  chapterHeadingSize: number;
  sectionHeadingSize: number;
  subsectionHeadingSize: number;
  lineHeight: number;
  paragraphSpacingPt: number;
  textAlign: TextAlignment;
  firstLineIndentIn: number;
  marginsIn: MarginsInches;
  pageBorder: PageBorderSettings;
  chapterHeadingStyle: ChapterHeadingStyle;
  chapterPageBreak: boolean;
  autoNumberChapters: boolean;
  autoNumberSections: boolean;
  headingNumberStyle?: "none" | "chapter" | "multilevel" | "sequential";
  headingLevels?: number[];
  headers?: RunningMatter;
  footers?: RunningMatter;
  tableFontSize: number;
}

export type ArabicStartTarget =
  | { kind: "first_chapter" }
  | { kind: "page"; pageId: string }
  | { kind: "chapter"; chapterId: string };

export interface TocSettings {
  includeSubsections: boolean;
  includeSubSubsections: boolean;
  includeFrontMatter: boolean;
  includeBackMatter: boolean;
  dotLeader: boolean;
  style?: "table" | "list" | "dotted";
}

export interface PageNumberingSettings {
  enabled: boolean;
  position: PageNumberPosition;
  alignment: "left" | "center" | "right";
  hiddenPageIds: string[];
  romanStartPageId: string | null;
  preliminaryStyle?: "roman" | "arabic";
  mainStyle?: "roman" | "arabic";
  hideCover?: boolean;
  fontSize?: number;
  romanStartNumber: number;
  arabicStartTarget: ArabicStartTarget;
  arabicStartNumber: number;
  toc: TocSettings;
}

export interface ReportConfig {
  reportKind?: ReportKind;
  id: string;
  name: string;
  academic: AcademicDetails;
  pages: ReportPage[];
  chapters: ChapterItem[];
  formatting: FormattingSettings;
  numbering: PageNumberingSettings;
  updatedAt?: string;
}

export interface FormattingPreset {
  id: string;
  name: string;
  description: string;
  formatting: Omit<FormattingSettings, "presetId">;
  recommendedHiddenPageTypes?: ReportPageType[];
}

export interface TemplateStyle {
  fontFamily?: FontFamilyKey;
  bodyFontSize?: number;
  textAlign?: TextAlignment;
  paragraphSpacingPt?: number;
  headingAlign?: TextAlignment;
  headingSize?: number;
  uppercaseHeading?: boolean;
  hideHeader?: boolean;
  hideFooter?: boolean;
  hideBorder?: boolean;
}

export interface RunningLine {
  enabled: boolean;
  text: string;
  alignment: PageNumberingSettings["alignment"];
  separator: boolean;
  fontSize: number;
  spacingPt: number;
  hideOnCover: boolean;
}

export interface RunningMatter {
  preliminary: RunningLine;
  main: RunningLine;
}

export type CoverTemplateId = "classic-academic" | "university-bordered" | "industry-internship" |
  "university-internship" | "technical-seminar" | "minimal-academic";

export interface CoverTextStyle {
  font?: FontFamilyKey;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: Exclude<TextAlignment, "justify">;
  lineHeight?: number;
}

export interface CoverElement {
  id: string;
  label: string;
  field?: string;
  text?: string;
  rich?: TipTapDoc;
  defaults?: CoverTextStyle;
  style?: CoverTextStyle;
}

export interface CoverSection {
  teamTableHeadings?: boolean;
  teamLayout?: "vertical" | "table" | "dotted";
  id: string;
  label: string;
  enabled: boolean;
  elements: CoverElement[];
  style?: CoverTextStyle;
  spacing?: number;
  logo?: {
    source: "college" | "organization";
    image?: string;
    size?: "small" | "medium" | "large";
    fit?: { width: number; height: number };
    align?: "left" | "center" | "right";
  };
}
