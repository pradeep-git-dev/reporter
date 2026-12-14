import { blockText } from "@/lib/import/structure";
import type { TipTapNode } from "@/types/report";

export function SectionOutline({
  blocks,
  onChange,
  onSplit,
}: {
  onSplit?: (at: number) => void;
  blocks: TipTapNode[];
  onChange: (nodes: TipTapNode[]) => void;
}) {
  const starts = blocks.flatMap((n, i) => (n.type === "heading" ? [i] : []));
  if (!starts.length) return null;
  return (
    <details>
      <summary>Organize sections</summary>
      {starts.map((start, i) => {
        const end = starts[i + 1] ?? blocks.length,
          node = blocks[start];
        function patch(attrs: Record<string, unknown>) {
          onChange(
            blocks.map((n, j) =>
              j === start ? { ...n, attrs: { ...n.attrs, ...attrs } } : n,
            ),
          );
        }
        return (
          <div className="toolbar" key={start}>
            <strong>{blockText(node)}</strong>
            <select
              aria-label="Heading level"
              value={node.attrs?.level as number}
              onChange={(e) => patch({ level: Number(e.target.value) })}
            >
              {[2, 3, 4].map((l) => (
                <option value={l} key={l}>
                  Level {l}
                </option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={!node.attrs?.excludeToc}
                onChange={(e) => patch({ excludeToc: !e.target.checked })}
              />
              In contents
            </label>
            <button
              type="button"
              disabled={!i}
              onClick={() =>
                onChange([
                  ...blocks.slice(0, starts[i - 1]),
                  ...blocks.slice(start, end),
                  ...blocks.slice(starts[i - 1], start),
                  ...blocks.slice(end),
                ])
              }
            >
              Move up
            </button>
            <button
              type="button"
              disabled={i + 1 === starts.length}
              onClick={() =>
                onChange([
                  ...blocks.slice(0, start),
                  ...blocks.slice(end, starts[i + 2]),
                  ...blocks.slice(start, end),
                  ...blocks.slice(starts[i + 2] ?? blocks.length),
                ])
              }
            >
              Move down
            </button>
            <button
              type="button"
              disabled={!onSplit}
              onClick={() => onSplit?.(start)}
            >
              Start new chapter here
            </button>
            <button
              type="button"
              onClick={() =>
                onChange(
                  blocks.map((n, j) =>
                    j === start ? { ...n, type: "paragraph", attrs: {} } : n,
                  ),
                )
              }
            >
              Merge with previous
            </button>
          </div>
        );
      })}
    </details>
  );
}
