import { blockText, hasChapterPrefix } from "@/lib/import/structure";
import {validateFigureImages} from "./figure-images";
import type { SectionPages } from "./page-selection";
import { coverEndId, CoverLayoutError } from "./cover";
import { MAX_PDF_BYTES, PdfSizeError } from "./limits";
import { PDFDocument } from "pdf-lib";
import type { CanvasElement, Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { calculateReportPricing, MAX_REPORT_PAGES, type PricingQuote } from "@/lib/pricing";
import { sanitizeTipTapDoc } from "@/lib/validation/sanitize";
import type { ChapterItem, FormattingSettings, ReportConfig, ReportPage } from "@/types/report";
import { convertTipTapToPdfMake } from "./converter";
import { numberedHeadingCount } from "./heading-labels";
import { ensurePdfMakeConfigured } from "./fonts";
import { computePageNumberPlan, type PageAnchor, type PageNumberPlan, type PhysicalPageMeta } from "./numbering";
import {
  interpolateTemplateText,
  renderTemplatePage,
  type ListRenderEntry,
  type TocRenderEntry,
} from "./templates";
import {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  inchesToPt,
  sanitizeFilename,
  withNodeId,
} from "./units";

export class PageLimitError extends Error {
  readonly pageCount: number;
  readonly maxPages: number;

  constructor(pageCount: number, maxPages = MAX_REPORT_PAGES) {
    super(
      `Generated report has ${pageCount} pages, which exceeds the maximum limit of ${maxPages} pages.`
    );
    this.name = "PageLimitError";
    this.pageCount = pageCount;
    this.maxPages = maxPages;
  }
}

export interface GeneratedPdfResult {
  buffer: Buffer;
  pageCount: number;
  sections: SectionPages[];
  pricing: PricingQuote;
  tocEntries: TocRenderEntry[];
  figureEntries: ListRenderEntry[];
  tableEntries: ListRenderEntry[];
  filename: string;
}

interface CollectedItemMeta {
  anchors: { kind: "page" | "chapter"; id: string; nodeId: string; contentStart: number; placement?: ReportPage["placement"]; pageType?: ReportPage["type"] }[];
  tocRaw: { id: string; title: string; level: 1 | 2 | 3 | 4; source: "front" | "chapter" | "back" }[];
  figureRaw: { id: string; numberLabel: string; caption: string }[];
  tableRaw: { id: string; numberLabel: string; caption: string }[];
  blankPageIds: string[];
}

function buildChapterHeadingContent(
  chapter: ChapterItem,
  chapterNum: number,
  formatting: FormattingSettings,
  chapterAnchorId: string,
  needsPageBreak: boolean
): Content {
  const autoNum = formatting.autoNumberChapters && !hasChapterPrefix(chapter.title);
  const pageBreak = needsPageBreak ? ("before" as const) : undefined;

  switch (formatting.chapterHeadingStyle) {
    case "chapter_prefix_centered":
      return withNodeId(
        {
          headlineLevel: 1,
          pageBreak,
          text: autoNum
            ? [
                {
                  text: `CHAPTER ${chapterNum}\n`,
                  fontSize: Math.max(12, formatting.chapterHeadingSize - 2),
                  bold: true,
                },
                {
                  text: chapter.title.toUpperCase(),
                  fontSize: formatting.chapterHeadingSize,
                  bold: true,
                },
              ]
            : chapter.title.toUpperCase(),
          bold: true,
          fontSize: formatting.chapterHeadingSize,
          alignment: "center",
          lineHeight: 1.35,
          margin: [0, 4, 0, 16],
        },
        chapterAnchorId
      );

    case "chapter_prefix_left":
      return withNodeId(
        {
          headlineLevel: 1,
          pageBreak,
          text: autoNum
            ? `CHAPTER ${chapterNum}: ${chapter.title.toUpperCase()}`
            : chapter.title.toUpperCase(),
          bold: true,
          fontSize: formatting.chapterHeadingSize,
          alignment: "left",
          lineHeight: 1.3,
          margin: [0, 4, 0, 14],
        },
        chapterAnchorId
      );

    case "numbered_uppercase":
      return withNodeId(
        {
          headlineLevel: 1,
          pageBreak,
          text: autoNum
            ? `${chapterNum}. ${chapter.title.toUpperCase()}`
            : chapter.title.toUpperCase(),
          bold: true,
          fontSize: formatting.chapterHeadingSize,
          alignment: "left",
          lineHeight: 1.3,
          margin: [0, 4, 0, 14],
        },
        chapterAnchorId
      );

    case "numbered_titlecase":
    default:
      return withNodeId(
        {
          headlineLevel: 1,
          pageBreak,
          text: autoNum ? `${chapterNum}. ${chapter.title}` : chapter.title,
          bold: true,
          fontSize: formatting.chapterHeadingSize,
          alignment: "left",
          lineHeight: 1.3,
          margin: [0, 4, 0, 14],
        },
        chapterAnchorId
      );
  }
}

function visitLayout(node: unknown, visit: (node: Record<string, unknown>) => void): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) visitLayout(item, visit);
    return;
  }
  if (typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  visit(obj);
  for (const key of ["content", "stack", "columns", "ul", "ol"]) visitLayout(obj[key], visit);
  if (obj.table && typeof obj.table === "object") visitLayout((obj.table as { body?: unknown }).body, visit);
}

function collectNodePositions(node: unknown, positionsMap: Map<string, number>): void {
  visitLayout(node, (obj) => {
    if (typeof obj.id !== "string" || !Array.isArray(obj.positions)) return;
    const first = obj.positions[0]?.pageNumber;
    if (typeof first === "number") positionsMap.set(obj.id, first);
  });
}

function measureCoverSpacing(content: Content, anchors: CollectedItemMeta["anchors"]): Map<string, number> {
  const spacing = new Map<string, number>();
  const covers = anchors.filter(({ pageType }) => pageType === "cover" || pageType === "title");
  if (!covers.length) return spacing;
  const markers = new Map<string, { pageNumber: number; verticalRatio: number; pageInnerHeight: number }>();
  visitLayout(content, (node) => {
    if (typeof node.id !== "string" || !Array.isArray(node.positions)) return;
    const point = node.positions[0];
    if (point && typeof point.verticalRatio === "number") markers.set(node.id, point);
  });
  for (const cover of covers) {
    const start = markers.get(cover.nodeId);
    const end = markers.get(coverEndId(cover.nodeId));
    if (start && end && start.pageNumber === end.pageNumber) {
      // The end marker already includes the margins, frame padding and wrapping
      // applied by pdfmake. Reserve a few points for its final line and rounding.
      spacing.set(cover.id, Math.max(0, (1 - end.verticalRatio) * end.pageInnerHeight - 5));
    } else if (cover.pageType === "cover") {
      throw new CoverLayoutError();
    }
  }
  return spacing;
}

function sectionRanges(
  content: Content, anchors: CollectedItemMeta["anchors"], positions: Map<string, number>, report: ReportConfig
): SectionPages[] {
  if (!Array.isArray(content)) return [];
  return anchors.flatMap((anchor, index) => {
    const first = positions.get(anchor.nodeId);
    if (first === undefined) return [];
    const source = anchor.kind === "page" ? report.pages : report.chapters;
    const sourceIndex = source.findIndex((item) => item.id === anchor.id);
    let last = first;
    visitLayout(content.slice(anchor.contentStart, anchors[index + 1]?.contentStart ?? content.length), (node) => {
      if (!Array.isArray(node.positions)) return;
      for (const position of node.positions) {
        if (typeof position?.pageNumber === "number") last = Math.max(last, position.pageNumber);
      }
    });
    return [[anchor.kind, sourceIndex, first, last]];
  });
}

function buildDocDefinition(
  report: ReportConfig,
  tocEntries: TocRenderEntry[],
  figureEntries: ListRenderEntry[],
  tableEntries: ListRenderEntry[],
  pageNumberPlan: PageNumberPlan | null,
  coverSpacing?: ReadonlyMap<string, number>
): { docDef: TDocumentDefinitions; meta: CollectedItemMeta } {
  const { formatting, numbering } = report;
  const leftPt = inchesToPt(formatting.marginsIn.left);
  const rightPt = inchesToPt(formatting.marginsIn.right);
  const topPt = inchesToPt(formatting.marginsIn.top);
  const bottomPt = inchesToPt(formatting.marginsIn.bottom);
  const printableWidthPt = A4_WIDTH_PT - leftPt - rightPt;
  const printableHeightPt = A4_HEIGHT_PT - topPt - bottomPt;

  const enabledPages = report.pages.filter((p) => p.enabled);
  const frontPages = enabledPages.filter((p) => p.placement === "front");
  const backPages = enabledPages.filter((p) => p.placement === "back");

  const content: Content[] = [];
  const meta: CollectedItemMeta = {
    anchors: [],
    tocRaw: [],
    figureRaw: [],
    tableRaw: [],
    blankPageIds: [],
  };

  let figureCounter = 0;
  let tableCounter = 0;
  let headingOffset = 0;
  let hasContentBefore = false;

  const appendPage = (page: ReportPage, placement: "front" | "back") => {
    const node = renderTemplatePage({
      report,
      page,
      isFirstPageInDoc: !hasContentBefore,
      printableWidthPt,
      printableHeightPt,
      tocEntries,
      figureEntries,
      tableEntries,
      dotLeader: numbering.toc.dotLeader,
      coverFreeSpace: coverSpacing?.get(page.id),
    });
    content.push(node);
    hasContentBefore = true;

    const anchorNodeId = `page-start-${page.id}`;
    meta.anchors.push({
      kind: "page",
      id: page.id,
      nodeId: anchorNodeId,
      pageType: page.type,
      contentStart: content.length - 1,
      placement,
    });

    const excludedFromToc =
      page.type === "cover" ||
      page.type === "title" ||
      page.type === "toc" ||
      page.type === "list_of_figures" ||
      page.type === "list_of_tables";

    if (!excludedFromToc) {
      if (placement === "front" && numbering.toc.includeFrontMatter) {
        meta.tocRaw.push({
          id: anchorNodeId,
          title: page.title,
          level: 1,
          source: "front",
        });
      } else if (placement === "back" && numbering.toc.includeBackMatter) {
        meta.tocRaw.push({
          id: anchorNodeId,
          title: page.title,
          level: 1,
          source: "back",
        });
      }
    }
  };

  for (const page of frontPages) {
    appendPage(page, "front");
  }

  report.chapters.filter((chapter) => chapter.enabled !== false).forEach((chapter, idx) => {
    const chapterNum = idx + 1;
    const chapterAnchorId = `chapter-start-${chapter.id}`;
    const needsPageBreak =
      hasContentBefore && (formatting.chapterPageBreak || idx === 0);

    content.push(
      buildChapterHeadingContent(
        chapter,
        chapterNum,
        formatting,
        chapterAnchorId,
        needsPageBreak
      )
    );
    hasContentBefore = true;

    meta.anchors.push({
      kind: "chapter",
      id: chapter.id,
      nodeId: chapterAnchorId,
      contentStart: content.length - 1,
    });

    const tocTitle = formatting.autoNumberChapters && !hasChapterPrefix(chapter.title)
      ? `${chapterNum}. ${chapter.title}`
      : chapter.title;
    if (!chapter.excludeToc) meta.tocRaw.push({
      id: chapterAnchorId,
      title: tocTitle,
      level: 1,
      source: "chapter",
    });

    const converted = convertTipTapToPdfMake(chapter.content, {
      idPrefix: `ch-${chapter.id}`,
      chapterNumber: formatting.autoNumberChapters ? chapterNum : undefined,
      headingChapter: chapterNum,
      headingOffset,
      formatting,
      printableWidthPt,
      printableHeightPt,
      figureCounterStart: formatting.autoNumberChapters ? 0 : figureCounter,
      tableCounterStart: formatting.autoNumberChapters ? 0 : tableCounter,
    });

    headingOffset += numberedHeadingCount(chapter.content, formatting);
    figureCounter += converted.figures.length;
    tableCounter += converted.tables.length;
    meta.blankPageIds.push(...converted.blankPageIds);

    for (const h of converted.headings) {
      if (h.level === 2 && !numbering.toc.includeSubsections) continue;
      if (h.level >= 3 && !numbering.toc.includeSubSubsections) continue;
      meta.tocRaw.push({
        id: h.id,
        title: h.numberLabel ? `${h.numberLabel}  ${h.title}` : h.title,
        level: h.level,
        source: "chapter",
      });
    }

    for (const fig of converted.figures) {
      meta.figureRaw.push(fig);
    }
    for (const tbl of converted.tables) {
      meta.tableRaw.push(tbl);
    }

    content.push(...converted.content);
  });

  for (const page of backPages) {
    appendPage(page, "back");
  }

  const templateStyles = new Map(enabledPages.map((page) => [page.id, page.style]));

  function borderInset(page: PhysicalPageMeta) {
    const border = formatting.pageBorder;
    if (!border.enabled || page.isBlank || (page.ownerPageId && templateStyles.get(page.ownerPageId)?.hideBorder)) return undefined;
    if (border.scope === "cover" && !page.isCover) return undefined;
    if (border.scope === "preliminary" && (!page.preliminary || page.isCover)) return undefined;
    if (border.scope === "main" && !page.chapterId) return undefined;
    if (!border.scope && page.isCover) return undefined;
    const part = page.preliminary ? "preliminary" : "main";
    const hasRunningText = page.visible || [formatting.headers, formatting.footers].some((matter) => {
      const line = matter?.[part];
      return line?.enabled && !(page.isCover && line.hideOnCover);
    });
    const clearance = hasRunningText ? 22 : 8;
    return Math.max(4, Math.min(border.insetPt, Math.min(leftPt, rightPt, topPt, bottomPt) - clearance));
  }

  const renderPageNumberHeaderOrFooter = (
    slot: "header" | "footer",
    currentPage: number
  ): Content | undefined => {
    const pageMeta = pageNumberPlan?.byPhysicalPage.get(currentPage);
    if (!pageMeta || pageMeta.isBlank) return undefined;

    const settings = slot === "header" ? formatting.headers : formatting.footers;
    const config = settings?.[pageMeta.preliminary ? "preliminary" : "main"];
    const number = pageMeta.visible && numbering.position === slot ? pageMeta.label : "";
    const template = pageMeta.ownerPageId ? templateStyles.get(pageMeta.ownerPageId) : undefined;
    const hiddenOnTemplate = slot === "header" ? template?.hideHeader : template?.hideFooter;
    const custom = config?.enabled && !hiddenOnTemplate && !(pageMeta.isCover && config.hideOnCover) ? config : undefined;
    if (!number && !custom) return undefined;

    const chapter = report.chapters.find((item) => item.id === pageMeta.chapterId);
    const label = interpolateTemplateText(custom?.text ?? "", report.academic, {
      chapterName: chapter?.title ?? "",
      pageNumber: pageMeta.visible ? pageMeta.label : "",
    }).replace(/\s+/g, " ").trim();
    const availableHeight = slot === "header" ? topPt : bottomPt;
    const inset = borderInset(pageMeta);
    const borderClearance = inset === undefined ? 0 : inset + formatting.pageBorder.widthPt
      + (formatting.pageBorder.style === "double" ? 3.5 : 0) + 1;
    const maxRunningSize = Math.max(7, Math.floor((availableHeight - borderClearance - 4) / 1.2));
    const numberSize = Math.min(numbering.fontSize ?? Math.max(9, formatting.bodyFontSize - 1), maxRunningSize);
    const fontSize = Math.min(custom?.fontSize ?? numberSize, maxRunningSize);
    const offset = Math.min(
      Math.max(borderClearance, custom?.spacingPt ?? 8),
      availableHeight - Math.max(fontSize, numberSize) * 1.2 - 3,
    );
    const maxChars = Math.floor(printableWidthPt / fontSize * (number && label ? 0.95 : 1.75));
    const shortLabel = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
    const ownNumber = number && !custom?.text.includes("{{pageNumber}}");
    const customText = { text: shortLabel, alignment: custom?.alignment ?? "left", fontSize, lineHeight: 1 };
    const numberText = { text: number, alignment: numbering.alignment, fontSize: numberSize, lineHeight: 1 };
    const stack: Content[] = [];
    if (custom?.separator && slot === "footer") {
      stack.push({ canvas: [{ type: "line", x1: 0, x2: printableWidthPt, y1: 0, y2: 0, lineWidth: 0.5 }], margin: [0, 0, 0, 2] });
    }
    if (shortLabel && ownNumber) {
      stack.push({ columns: custom?.alignment === "right" && numbering.alignment !== "right"
        ? [numberText, customText] : [customText, numberText], columnGap: 6 });
    } else if (shortLabel) stack.push(customText);
    else if (ownNumber) stack.push(numberText);
    if (custom?.separator && slot === "header") {
      stack.push({ canvas: [{ type: "line", x1: 0, x2: printableWidthPt, y1: 0, y2: 0, lineWidth: 0.5 }], margin: [0, 2, 0, 0] });
    }
    return { stack, margin: [leftPt, offset, rightPt, 0] };
  };

  const backgroundFn = (
    currentPage: number,
    pageSize: { width: number; height: number }
  ): Content | undefined => {
    const pageMeta = pageNumberPlan?.byPhysicalPage.get(currentPage);
    const safeInset = pageMeta && borderInset(pageMeta);
    if (safeInset === undefined) return undefined;
    const width = pageSize.width - safeInset * 2;
    const height = pageSize.height - safeInset * 2;

    const items: CanvasElement[] = [
      {
        type: "rect",
        x: safeInset,
        y: safeInset,
        w: width,
        h: height,
        lineWidth: formatting.pageBorder.widthPt,
        lineColor: formatting.pageBorder.color,
        dash: formatting.pageBorder.style === "dashed" ? { length: 5, space: 3 }
          : formatting.pageBorder.style === "dotted" ? { length: 1, space: 3 } : undefined,
      },
    ];

    if (formatting.pageBorder.style === "double") {
      const gap = 3.5;
      items.push({
        type: "rect",
        x: safeInset + gap,
        y: safeInset + gap,
        w: width - gap * 2,
        h: height - gap * 2,
        lineWidth: Math.max(0.4, formatting.pageBorder.widthPt * 0.7),
        lineColor: formatting.pageBorder.color,
      });
    }

    return { canvas: items };
  };

  // Use one named XObject per distinct image in each layout pass.
  const imageNames = new Map<string, string>();
  const images: Record<string, string> = {};
  visitLayout(content, node => {
    if (typeof node.image !== "string" || !node.image.startsWith("data:image/")) return;
    let name = imageNames.get(node.image);
    if (!name) {
      name = `asset-${imageNames.size + 1}`;
      imageNames.set(node.image, name);
      images[name] = node.image;
    }
    node.image = name;
  });
  const docDef: TDocumentDefinitions = {
    compress: true,
    images,
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [leftPt, topPt, rightPt, bottomPt],
    info: {
      title: report.academic.projectTitle,
      author: report.academic.students.map((s) => s.name).join(", "),
      subject: report.academic.department,
      creator: "Reporter Academic PDF Engine",
      producer: "Reporter / pdfmake",
    },
    defaultStyle: {
      font: formatting.fontFamily,
      fontSize: formatting.bodyFontSize,
      lineHeight: formatting.lineHeight,
      color: "#0F172A",
    },
    content: content.length > 0 ? content : [{ text: " " }],
    header: (currentPage) => renderPageNumberHeaderOrFooter("header", currentPage),
    footer: (currentPage) => renderPageNumberHeaderOrFooter("footer", currentPage),
    background: (currentPage, pageSize) => backgroundFn(currentPage, pageSize),
    pageBreakBefore: (currentNode, nodeQueries) => {
      // Prevent orphaned headings or table captions at the bottom of a page
      if (
        currentNode.headlineLevel &&
        currentNode.headlineLevel >= 1 &&
        currentNode.headlineLevel <= 5 &&
        nodeQueries.getPreviousNodesOnPage().some(node => !node.stack) &&
        nodeQueries.getFollowingNodesOnPage().length === 0 &&
        nodeQueries.getNodesOnNextPage().length > 0
      ) {
        return true;
      }
      return false;
    },
  };

  return { docDef, meta };
}

function buildPlaceholders(meta: CollectedItemMeta): {
  toc: TocRenderEntry[];
  figures: ListRenderEntry[];
  tables: ListRenderEntry[];
} {
  return {
    toc: meta.tocRaw.map((item) => ({
      id: item.id,
      title: item.title,
      level: item.level,
      pageLabel: "00",
    })),
    figures: meta.figureRaw.map((f) => ({
      id: f.id,
      numberLabel: f.numberLabel,
      caption: f.caption,
      pageLabel: "00",
    })),
    tables: meta.tableRaw.map((t) => ({
      id: t.id,
      numberLabel: t.numberLabel,
      caption: t.caption,
      pageLabel: "00",
    })),
  };
}

function resolveEntriesFromPositions(
  meta: CollectedItemMeta,
  positions: Map<string, number>,
  totalPages: number,
  report: ReportConfig
): {
  plan: PageNumberPlan;
  tocEntries: TocRenderEntry[];
  figureEntries: ListRenderEntry[];
  tableEntries: ListRenderEntry[];
} {
  const anchors: PageAnchor[] = meta.anchors
    .map((a) => ({
      kind: a.kind,
      id: a.id,
      pageType: a.pageType,
      placement: a.placement,
      startPhysicalPage: positions.get(a.nodeId) ?? 1,
    }))
    .filter((a) => a.startPhysicalPage >= 1);

  const blankPhysicalPages = new Set<number>();
  for (const blankId of meta.blankPageIds) {
    const pageNum = positions.get(blankId);
    if (pageNum) blankPhysicalPages.add(pageNum);
  }

  const plan = computePageNumberPlan(
    totalPages,
    anchors,
    blankPhysicalPages,
    report.numbering
  );

  const tocEntries: TocRenderEntry[] = meta.tocRaw.flatMap((item) => {
    const physical = positions.get(item.id);
    if (physical === undefined) return [];
    const page = plan.byPhysicalPage.get(physical);
    const label = page?.visible ? page.label : "";
    return [{
      id: item.id,
      title: item.title,
      level: item.level,
      pageLabel: label,
    }];
  });

  const figureEntries: ListRenderEntry[] = meta.figureRaw.map((f) => {
    const physical = positions.get(f.id) ?? 1;
    return {
      id: f.id,
      numberLabel: f.numberLabel,
      caption: f.caption,
      pageLabel: plan.displayForPhysicalPage(physical),
    };
  });

  const tableEntries: ListRenderEntry[] = meta.tableRaw.map((t) => {
    const physical = positions.get(t.id) ?? 1;
    return {
      id: t.id,
      numberLabel: t.numberLabel,
      caption: t.caption,
      pageLabel: plan.displayForPhysicalPage(physical),
    };
  });

  return { plan, tocEntries, figureEntries, tableEntries };
}

function sanitizeReportDocs(report: ReportConfig): ReportConfig {
  return {
    ...report,
    academic: { ...report.academic },
    pages: report.pages.map((p) => ({
        ...p,
        content: p.content && sanitizeTipTapDoc(p.content),
        coverSections: p.coverSections?.map((section) => ({
          ...section,
          logo: section.logo && { ...section.logo },
          elements: section.elements.map((item) => ({ ...item, rich: item.rich && sanitizeTipTapDoc(item.rich) })),
        })),
    })),
    chapters: report.chapters.map((ch) => ({
      ...ch,
      content: sanitizeTipTapDoc(ch.content),
    })),
  };
}

function positionsMatch(
  a: Map<string, number>,
  b: Map<string, number>
): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a.entries()) {
    if (b.get(k) !== v) return false;
  }
  return true;
}

export class EmptyReportError extends Error {
  constructor() {
    super("Add report content or enable a report page before generating a PDF.");
  }
}

/**
 * Generates an academic PDF from a validated ReportConfig using multi-pass
 * layout resolution for exact TOC, List of Figures/Tables, and Roman/Arabic numbering.
 */
export async function generateReportPdf(
  rawReport: ReportConfig,
  options?: { enforcePageLimit?: boolean }
): Promise<GeneratedPdfResult> {
  for (let compression = 0; compression < 3; compression++) {
    const report = sanitizeReportDocs(rawReport);
    const result = await renderReport(report, compression, options);
    if (result.buffer.byteLength < MAX_PDF_BYTES) return result;

    // Object streams reduce PDF structural overhead without changing any pages.
    const pdf = await PDFDocument.load(result.buffer);
    const compact = await pdf.save({ useObjectStreams: true });
    if (compact.byteLength < MAX_PDF_BYTES && pdf.getPageCount() === result.pageCount) {
      return { ...result, buffer: Buffer.from(compact) };
    }
  }
  throw new PdfSizeError();
}

async function renderReport(
  report: ReportConfig,
  compression: number,
  options?: { enforcePageLimit?: boolean }
): Promise<GeneratedPdfResult> {
  const pdfmake = ensurePdfMakeConfigured();
  if (!report.pages.some(page => page.enabled) && !report.chapters.some(chapter =>
    chapter.enabled !== false && ((chapter.title.trim() && chapter.title !== "Untitled chapter") ||
      chapter.content.content.some(block => blockText(block).trim() || block.type === "reportFigure" || block.type === "screenshotPlaceholder"))
  )) throw new EmptyReportError();
  await validateFigureImages(report, compression);

  // Pass 1: Measure layout positions with fixed-width TOC/LOF/LOT placeholders
  const skeleton = buildDocDefinition(report, [], [], [], null);
  const placeholders = buildPlaceholders(skeleton.meta);
  const pass1 = buildDocDefinition(
    report,
    placeholders.toc,
    placeholders.figures,
    placeholders.tables,
    null
  );

  const pass1Buffer = await pdfmake
    .createPdf(pass1.docDef)
    .getBuffer();
  const pass1Pdf = await PDFDocument.load(pass1Buffer);
  let totalPages = pass1Pdf.getPageCount();
  const coverSpacing = measureCoverSpacing(pass1.docDef.content, pass1.meta.anchors);

  let prevPositions = new Map<string, number>();
  collectNodePositions(pass1.docDef.content, prevPositions);

  let resolved = resolveEntriesFromPositions(
    pass1.meta,
    prevPositions,
    totalPages,
    report
  );

  let finalBuffer = pass1Buffer;

  // Re-render until the generated indexes and running matter match the output.
  let converged = false;
  let sections: SectionPages[] = [];
  for (let pass = 2; pass <= 8; pass++) {
    const nextBuild = buildDocDefinition(
      report,
      resolved.tocEntries,
      resolved.figureEntries,
      resolved.tableEntries,
      resolved.plan,
      coverSpacing
    );

    finalBuffer = await pdfmake
      .createPdf(nextBuild.docDef)
      .getBuffer();

    const loaded = await PDFDocument.load(finalBuffer);
    totalPages = loaded.getPageCount();

    const nextPositions = new Map<string, number>();
    collectNodePositions(nextBuild.docDef.content, nextPositions);

    if (totalPages === resolved.plan.totalPages && positionsMatch(prevPositions, nextPositions)) {
      const anchors = nextBuild.meta.anchors;
      for (const [index, anchor] of anchors.entries()) {
        if (anchor.pageType !== "cover") continue;
        const first = nextPositions.get(anchor.nodeId);
        const following = anchors[index + 1];
        const end = following ? nextPositions.get(following.nodeId) : totalPages + 1;
        if (first === undefined || end === undefined || end - first !== 1 || (index === 0 && first !== 1)) {
          throw new CoverLayoutError();
        }
      }
      sections = sectionRanges(nextBuild.docDef.content, anchors, nextPositions, report);
      converged = true;
      break;
    }

    prevPositions = nextPositions;
    resolved = resolveEntriesFromPositions(
      nextBuild.meta,
      nextPositions,
      totalPages,
      report
    );
  }

  if (!converged) throw new Error("Report pagination did not stabilize");
  if (totalPages < 1 || sections.length === 0) throw new EmptyReportError();

  if (options?.enforcePageLimit && totalPages > MAX_REPORT_PAGES) {
    throw new PageLimitError(totalPages, MAX_REPORT_PAGES);
  }

  const pricing = calculateReportPricing(totalPages);
  const filename = `${sanitizeFilename(report.academic.projectTitle)}.pdf`;

  return {
    buffer: finalBuffer,
    pageCount: totalPages,
    sections,
    pricing,
    tocEntries: resolved.tocEntries,
    figureEntries: resolved.figureEntries,
    tableEntries: resolved.tableEntries,
    filename,
  };
}
