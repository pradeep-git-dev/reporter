import type { ChapterItem, TipTapNode } from "@/types/report";

export function blockText(node: TipTapNode): string {
  if (node.type === "hardBreak") return "\n";
  return node.text ?? (node.content ?? []).map(blockText).join("");
}

export function figureFromCode(node: TipTapNode): TipTapNode {
  if (node.type !== "codeBlock") return node;
  const source = blockText(node);
  let kind = node.attrs?.language;
  if (
    !kind &&
    /^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|mindmap|timeline)\b/m.test(
      source.trimStart().split("\n")[0],
    )
  )
    kind = "mermaid";
  if ((!kind || kind === "json") && /^\s*\{/.test(source)) {
    try {
      const data = JSON.parse(source);
      if (data && typeof data.type === "string" && Array.isArray(data.data))
        kind = "chart";
    } catch {
      /* Preserve ordinary code. */
    }
  }
  if (kind !== "mermaid" && kind !== "chart") return node;
  return {
    type: "reportFigure",
    attrs: { kind, source: blockText(node), caption: "", width: 440 },
  };
}

const chapterNumber = "(?:[0-9]+|[IVXLCDM]+)";
const explicitChapter = new RegExp(
  `^chapter[ \t]+${chapterNumber}(?=$|[ \t.:–—-])`,
  "i",
);
const numberedChapter = new RegExp(
  `^(${chapterNumber})[.)][ \t]+(\\S.*)$`,
  "i",
);
const numberedSection = /^(\d+(?:\.\d+)+)[.)]?[ \t]+\S/;

export function hasChapterPrefix(title: string) {
  return (
    explicitChapter.test(title.trim()) || numberedChapter.test(title.trim())
  );
}

export function isChapterLine(text: string) {
  return explicitChapter.test(text);
}

// A numbered paragraph alone is ambiguous. Require a matching section before
// the next chapter candidate so short numbered lists remain lists.
export function isNumberedChapter(lines: string[], index: number) {
  const match = numberedChapter.exec(lines[index]);
  if (!match || match[2].length > 160 || /[.!?]$/.test(match[2])) return false;
  for (let next = index + 1; next < lines.length; next++) {
    const line = lines[next];
    if (isChapterLine(line) || numberedChapter.test(line)) return false;
    const section = numberedSection.exec(line);
    if (section) return section[1].split(".")[0] === match[1];
  }
  return false;
}

export function recognizeChapters(
  blocks: TipTapNode[],
  numbered: boolean,
): ChapterItem[] {
  const chapters: ChapterItem[] = [];
  function chapter(title: string) {
    const item: ChapterItem = {
      id: crypto.randomUUID(),
      title,
      content: { type: "doc", content: [] },
    };
    chapters.push(item);
    return item;
  }
  const lines = blocks.map((block) =>
    block.type === "paragraph" || block.type === "heading"
      ? blockText(block).trim()
      : "",
  );
  for (const [index, block] of blocks.entries()) {
    const text = lines[index];
    const line =
      ["paragraph", "heading"].includes(block.type) && !text.includes("\n");
    if (
      line &&
      text &&
      (isChapterLine(text) ||
        (block.type === "heading" && block.attrs?.level === 1) ||
        (numbered && isNumberedChapter(lines, index)))
    ) {
      chapter(text);
      continue;
    }
    if (block.type === "paragraph" && !text && !chapters.length) continue;
    const section = line && numbered && numberedSection.exec(text);
    const current = chapters.at(-1) ?? chapter("Untitled chapter");
    current.content.content.push(
      section
        ? {
            ...block,
            type: "heading",
            attrs: {
              ...block.attrs,
              level: Math.min(4, section[1].split(".").length),
            },
          }
        : figureFromCode(block),
    );
  }
  return chapters;
}
