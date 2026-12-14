import type { ChapterItem, TipTapNode } from "@/types/report";

export function blockText(node: TipTapNode): string {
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
  for (const block of blocks) {
    const text = blockText(block).trim();
    const line =
      ["paragraph", "heading"].includes(block.type) && !text.includes("\n");
    const explicit = line && /^chapter\s+\d+\b[\s.:–—-]*(.*)$/i.exec(text);
    if (
      explicit ||
      (block.type === "heading" && block.attrs?.level === 1) ||
      (line && numbered && /^\d+\.\s+[A-Z][^.!?]{0,150}$/.test(text))
    ) {
      chapter(explicit ? explicit[1] || text : text.replace(/^\d+\.\s+/, ""));
      continue;
    }
    const section = line && numbered && /^(\d+(?:\.\d+)+)\s+\S/.exec(text);
    const current = chapters.at(-1) ?? chapter("Untitled chapter");
    current.content.content.push(
      section
        ? {
            ...block,
            type: "heading",
            attrs: { level: Math.min(4, section[1].split(".").length) },
          }
        : figureFromCode(block),
    );
  }
  return chapters;
}
