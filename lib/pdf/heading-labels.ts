import type { FormattingSettings, TipTapDoc } from "@/types/report";

export function headingLevel(rawLevel: unknown): 2 | 3 | 4 {
  const level = Number(rawLevel ?? 2);
  return level <= 2 ? 2 : level === 3 ? 3 : 4;
}

export function headingLabeler(format: FormattingSettings, chapter: number | undefined, offset = 0) {
  const style = format.headingNumberStyle ?? (format.autoNumberSections && format.autoNumberChapters ? "multilevel" : "none");
  const levels = format.headingLevels ?? [2, 3, 4];
  const counters = [0, 0, 0];
  let sequence = offset;
  let chapterSequence = 0;
  return (level: 2 | 3 | 4, title: string): { label: string; title: string } => {
    const index = level - 2;
    counters[index]++;
    counters.fill(0, index + 1);
    if (!chapter || style === "none" || !levels.includes(level)) return { label: "", title };
    sequence++;
    chapterSequence++;
    const existing = title.match(/^((?:\d+\.)+\d+|\d+[.)])\s+/);
    if (existing) return { label: existing[1], title: title.slice(existing[0].length) };
    if (style === "sequential") return { label: String(sequence), title };
    if (style === "chapter") return { label: `${chapter}.${chapterSequence}`, title };
    const path = counters.slice(0, index + 1).map((part) => part || 1);
    return { label: [chapter, ...path].join("."), title };
  };
}

export function numberedHeadingCount(doc: TipTapDoc, format: FormattingSettings): number {
  if (format.headingNumberStyle !== "sequential") return 0;
  const levels = format.headingLevels ?? [2, 3, 4];
  return doc.content.filter((node) =>
    node.type === "heading" && levels.includes(headingLevel(node.attrs?.level))
    && node.content?.some((child) => child.text?.trim())
  ).length;
}
