export type SectionPages = [kind: "page" | "chapter", index: number, first: number, last: number];

export function uniquePages(pages: Iterable<number>): number[] {
  return [...new Set(pages)].sort((a, b) => a - b);
}

export function pagesInRange(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

export function parsePageSelection(input: string, pageCount: number): { pages: number[]; error?: string } {
  if (!input.trim()) return { pages: [], error: "Enter pages or ranges, separated by commas." };
  const pages = new Set<number>();
  for (const token of input.split(",")) {
    const match = /^(\d{1,4})(?:\s*[-–]\s*(\d{1,4}))?$/.exec(token.trim());
    if (!match) return { pages: [], error: "Use a format like 2, 5, 8–10." };
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first < 1 || last > pageCount || first > last) {
      return { pages: [], error: `Use ascending ranges between 1 and ${pageCount}.` };
    }
    pagesInRange(first, last).forEach((page) => pages.add(page));
  }
  return { pages: uniquePages(pages) };
}

export function pageRangeLabel(first: number, last: number): string {
  return first === last ? `Page ${first}` : `Pages ${first}–${last}`;
}
