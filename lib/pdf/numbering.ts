import type { PageNumberingSettings, ReportPage } from "@/types/report";
import { toRoman } from "./units";

export interface PageAnchor {
  kind: "page" | "chapter";
  id: string;
  placement?: ReportPage["placement"];
  pageType?: ReportPage["type"];
  startPhysicalPage: number;
}

export interface PhysicalPageMeta {
  physicalPage: number;
  visible: boolean;
  label: string;
  ownerPageId?: string;
  ownerPageType?: ReportPage["type"];
  chapterId?: string;
  preliminary: boolean;
  isCover: boolean;
  isBlank: boolean;
}

export interface PageNumberPlan {
  totalPages: number;
  byPhysicalPage: Map<number, PhysicalPageMeta>;
  displayForPhysicalPage: (physicalPage: number) => string;
}

/**
 * Resolves exact display page labels (Roman/Arabic/hidden) for every physical page
 * based on measured anchor positions from Pass 1.
 */
export function computePageNumberPlan(
  totalPages: number,
  anchors: PageAnchor[],
  blankPhysicalPages: Set<number>,
  numbering: PageNumberingSettings
): PageNumberPlan {
  const sortedAnchors = [...anchors].sort(
    (a, b) => a.startPhysicalPage - b.startPhysicalPage
  );

  const pageAnchorMap = new Map<string, number>();
  const chapterAnchorMap = new Map<string, number>();
  let firstChapterStart: number | null = null;

  for (const anchor of sortedAnchors) {
    if (anchor.kind === "page") {
      pageAnchorMap.set(anchor.id, anchor.startPhysicalPage);
    } else {
      chapterAnchorMap.set(anchor.id, anchor.startPhysicalPage);
      if (firstChapterStart === null) {
        firstChapterStart = anchor.startPhysicalPage;
      }
    }
  }

  let arabicStartPage: number | null = null;
  if (numbering.arabicStartTarget.kind === "first_chapter") {
    arabicStartPage = firstChapterStart;
  } else if (numbering.arabicStartTarget.kind === "page") {
    arabicStartPage = pageAnchorMap.get(numbering.arabicStartTarget.pageId) ?? null;
  } else if (numbering.arabicStartTarget.kind === "chapter") {
    arabicStartPage =
      chapterAnchorMap.get(numbering.arabicStartTarget.chapterId) ?? null;
  }

  arabicStartPage ??= firstChapterStart;
  const romanStartPage = numbering.romanStartPageId
    ? (pageAnchorMap.get(numbering.romanStartPageId)
      ?? sortedAnchors.find((anchor) => anchor.placement === "front" && anchor.pageType !== "cover")?.startPhysicalPage
      ?? null)
    : null;

  const hiddenSet = new Set(numbering.hiddenPageIds);
  const byPhysicalPage = new Map<number, PhysicalPageMeta>();

  for (let p = 1; p <= totalPages; p++) {
    let owner: PageAnchor | undefined;
    for (const anchor of sortedAnchors) {
      if (anchor.startPhysicalPage <= p) {
        owner = anchor;
      } else {
        break;
      }
    }

    const isBlank = blankPhysicalPages.has(p);
    const isCover = owner?.kind === "page" && owner.pageType === "cover";
    const ownerPageId = owner?.kind === "page" ? owner.id : undefined;

    let label = "";
    let visible = numbering.enabled && !isBlank;

    if ((isCover && numbering.hideCover) || (ownerPageId && hiddenSet.has(ownerPageId))) {
      visible = false;
    }

    if (arabicStartPage !== null && p >= arabicStartPage) {
      const value = numbering.arabicStartNumber + (p - arabicStartPage);
      label = numbering.mainStyle === "roman" ? toRoman(value) : String(value);
    } else if (
      romanStartPage !== null &&
      p >= romanStartPage &&
      (arabicStartPage === null || p < arabicStartPage)
    ) {
      const value = numbering.romanStartNumber + (p - romanStartPage);
      label = numbering.preliminaryStyle === "arabic" ? String(value) : toRoman(value);
    } else if (arabicStartPage === null && romanStartPage === null) {
      label = String(p);
    } else if (isCover && numbering.hideCover === false) {
      label = numbering.preliminaryStyle === "arabic" ? String(p) : toRoman(p);
    } else {
      // Preliminary page before Roman/Arabic start
      visible = false;
    }

    byPhysicalPage.set(p, {
      physicalPage: p,
      visible: visible && label !== "",
      label,
      ownerPageId,
      chapterId: owner?.kind === "chapter" ? owner.id : undefined,
      preliminary: owner?.placement === "front",
      ownerPageType: owner?.kind === "page" ? owner.pageType : undefined,
      isCover,
      isBlank,
    });
  }

  return {
    totalPages,
    byPhysicalPage,
    displayForPhysicalPage: (physicalPage: number) =>
      byPhysicalPage.get(physicalPage)?.label ?? String(physicalPage),
  };
}
