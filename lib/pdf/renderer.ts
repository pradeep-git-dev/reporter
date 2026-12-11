import { PDFDocument } from "pdf-lib";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { calculateReportPricing, MAX_REPORT_PAGES, type PricingQuote } from "@/lib/pricing";
import { sanitizeTipTapDoc } from "@/lib/validation/sanitize";
import type { ChapterItem, FormattingSettings, ReportConfig, ReportPage } from "@/types/report";
import { convertTipTapToPdfMake } from "./converter";
import { ensurePdfMakeConfigured } from "./fonts";
import { computePageNumberPlan, type PageAnchor, type PageNumberPlan } from "./numbering";
import {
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
  pricing: PricingQuote;
  tocEntries: TocRenderEntry[];
  figureEntries: ListRenderEntry[];
  tableEntries: ListRenderEntry[];
  filename: string;
}

interface CollectedItemMeta {
  anchors: { kind: "page" | "chapter"; id: string; nodeId: string; pageType?: ReportPage["type"] }[];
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
  const autoNum = formatting.autoNumberChapters;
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

function collectNodePositions(
  node: unknown,
  positionsMap: Map<string, number>
): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectNodePositions(item, positionsMap);
    }
    return;
  }
  if (typeof node !== "object") return;

  const obj = node as Record<string, unknown>;
  if (
    typeof obj.id === "string" &&
    Array.isArray(obj.positions) &&
    obj.positions.length > 0
  ) {
    const firstPos = obj.positions[0] as { pageNumber?: number } | undefined;
    if (firstPos && typeof firstPos.pageNumber === "number") {
      positionsMap.set(obj.id, firstPos.pageNumber);
    }
  }

  for (const key of ["content", "stack", "columns", "ul", "ol"]) {
    if (key in obj) {
      collectNodePositions(obj[key], positionsMap);
    }
  }
  if (obj.table && typeof obj.table === "object") {
    const tableObj = obj.table as { body?: unknown };
    if (tableObj.body) {
      collectNodePositions(tableObj.body, positionsMap);
    }
  }
}

function buildDocDefinition(
  report: ReportConfig,
  tocEntries: TocRenderEntry[],
  figureEntries: ListRenderEntry[],
  tableEntries: ListRenderEntry[],
  pageNumberPlan: PageNumberPlan | null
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
    });
    content.push(node);
    hasContentBefore = true;

    const anchorNodeId = `page-start-${page.id}`;
    meta.anchors.push({
      kind: "page",
      id: page.id,
      nodeId: anchorNodeId,
      pageType: page.type,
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

  report.chapters.forEach((chapter, idx) => {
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
    });

    const tocTitle = formatting.autoNumberChapters
      ? `${chapterNum}. ${chapter.title}`
      : chapter.title;
    meta.tocRaw.push({
      id: chapterAnchorId,
      title: tocTitle,
      level: 1,
      source: "chapter",
    });

    const converted = convertTipTapToPdfMake(chapter.content, {
      idPrefix: `ch-${chapter.id}`,
      chapterNumber: formatting.autoNumberChapters ? chapterNum : undefined,
      formatting,
      printableWidthPt,
      printableHeightPt,
      figureCounterStart: formatting.autoNumberChapters ? 0 : figureCounter,
      tableCounterStart: formatting.autoNumberChapters ? 0 : tableCounter,
    });

    figureCounter += converted.figures.length;
    tableCounter += converted.tables.length;
    meta.blankPageIds.push(...converted.blankPageIds);

    for (const h of converted.headings) {
      if (h.level === 2 && !numbering.toc.includeSubsections) continue;
      if (h.level === 3 && !numbering.toc.includeSubSubsections) continue;
      if (h.level >= 4) continue;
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

  const renderPageNumberHeaderOrFooter = (
    slot: "header" | "footer",
    currentPage: number
  ): Content | undefined => {
    if (!pageNumberPlan || !numbering.enabled || numbering.position !== slot) {
      return undefined;
    }
    const pageMeta = pageNumberPlan.byPhysicalPage.get(currentPage);
    if (!pageMeta || !pageMeta.visible || !pageMeta.label) {
      return undefined;
    }

    const topOffset =
      slot === "header"
        ? Math.max(12, Math.round(topPt * 0.42))
        : Math.max(10, Math.round(bottomPt * 0.34));

    return {
      text: pageMeta.label,
      alignment: numbering.alignment,
      font: formatting.fontFamily,
      fontSize: Math.max(9, formatting.bodyFontSize - 1),
      color: "#1E293B",
      margin: [leftPt, topOffset, rightPt, 0],
    };
  };

  const backgroundFn = (
    currentPage: number,
    pageSize: { width: number; height: number }
  ): Content | undefined => {
    if (!formatting.pageBorder.enabled) return undefined;
    const pageMeta = pageNumberPlan?.byPhysicalPage.get(currentPage);
    if (pageMeta?.isCover || pageMeta?.isBlank) return undefined;

    const inset = Math.min(
      Math.min(leftPt, rightPt, topPt, bottomPt) - 6,
      formatting.pageBorder.insetPt
    );
    const safeInset = Math.max(8, inset);
    const width = pageSize.width - safeInset * 2;
    const height = pageSize.height - safeInset * 2;

    const items: {
      type: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      lineWidth: number;
      lineColor: string;
    }[] = [
      {
        type: "rect",
        x: safeInset,
        y: safeInset,
        w: width,
        h: height,
        lineWidth: formatting.pageBorder.widthPt,
        lineColor: formatting.pageBorder.color,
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

  const docDef: TDocumentDefinitions = {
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

  const tocEntries: TocRenderEntry[] = meta.tocRaw.map((item) => {
    const physical = positions.get(item.id) ?? 1;
    const label = plan.displayForPhysicalPage(physical);
    return {
      id: item.id,
      title: item.title,
      level: item.level,
      pageLabel: label || "—",
    };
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
    pages: report.pages.map((p) =>
      p.content ? { ...p, content: sanitizeTipTapDoc(p.content) } : p
    ),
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

/**
 * Generates an academic PDF from a validated ReportConfig using multi-pass
 * layout resolution for exact TOC, List of Figures/Tables, and Roman/Arabic numbering.
 */
export async function generateReportPdf(
  rawReport: ReportConfig,
  options?: { enforcePageLimit?: boolean }
): Promise<GeneratedPdfResult> {
  const pdfmake = ensurePdfMakeConfigured();
  const report = sanitizeReportDocs(rawReport);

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

  let prevPositions = new Map<string, number>();
  collectNodePositions(pass1.docDef.content, prevPositions);

  let resolved = resolveEntriesFromPositions(
    pass1.meta,
    prevPositions,
    totalPages,
    report
  );

  let finalBuffer = pass1Buffer;

  // Pass 2 & optional Pass 3 convergence if TOC growth shifts downstream pages
  for (let pass = 2; pass <= 3; pass++) {
    const nextBuild = buildDocDefinition(
      report,
      resolved.tocEntries,
      resolved.figureEntries,
      resolved.tableEntries,
      resolved.plan
    );

    finalBuffer = await pdfmake
      .createPdf(nextBuild.docDef)
      .getBuffer();

    const loaded = await PDFDocument.load(finalBuffer);
    totalPages = loaded.getPageCount();

    const nextPositions = new Map<string, number>();
    collectNodePositions(nextBuild.docDef.content, nextPositions);

    if (positionsMatch(prevPositions, nextPositions)) {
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

  if (options?.enforcePageLimit && totalPages > MAX_REPORT_PAGES) {
    throw new PageLimitError(totalPages, MAX_REPORT_PAGES);
  }

  const pricing = calculateReportPricing(totalPages);
  const filename = `${sanitizeFilename(report.academic.projectTitle)}.pdf`;

  return {
    buffer: finalBuffer,
    pageCount: totalPages,
    pricing,
    tocEntries: resolved.tocEntries,
    figureEntries: resolved.figureEntries,
    tableEntries: resolved.tableEntries,
    filename,
  };
}
