import type { ChapterItem, ReportPage } from "@/types/report";
import { RichEditor } from "./rich-editor";

export function Templates({ pages, onChange }: {
  pages: ReportPage[];
  onChange: (pages: ReportPage[]) => void;
}) {
  function update(id: string, changes: Partial<ReportPage>) {
    onChange(pages.map((page) => page.id === id ? { ...page, ...changes } : page));
  }

  return (
    <>
      <h2>Report templates</h2>
      {pages.map((page) => (
        <fieldset key={page.id}>
          <legend>{page.title}</legend>
          <label className="check"><input type="checkbox" checked={page.enabled} onChange={(event) => update(page.id, { enabled: event.target.checked })} /> Include {page.title}</label>
          {page.enabled && page.type === "cover" && (
            <label>Cover style
              <select value={page.coverVariant} onChange={(event) => update(page.id, { coverVariant: event.target.value as ReportPage["coverVariant"] })}>
                <option value="classic">Classic</option><option value="bordered">Bordered</option>
                <option value="modern">Modern</option><option value="university">University</option>
              </select>
            </label>
          )}
          {page.enabled && ["acknowledgement", "abstract", "references", "appendix", "custom"].includes(page.type) && (
            <details><summary>Edit {page.title.toLowerCase()}</summary>
              <RichEditor content={page.content} onChange={(content) => update(page.id, { content })} />
            </details>
          )}
        </fieldset>
      ))}
    </>
  );
}

export function Chapters({ chapters, onChange }: {
  chapters: ChapterItem[];
  onChange: (chapters: ChapterItem[]) => void;
}) {
  function update(id: string, changes: Partial<ChapterItem>) {
    onChange(chapters.map((chapter) => chapter.id === id ? { ...chapter, ...changes } : chapter));
  }

  function move(index: number, offset: number) {
    const reordered = [...chapters];
    [reordered[index], reordered[index + offset]] = [reordered[index + offset], reordered[index]];
    onChange(reordered);
  }

  return (
    <>
      <h2>Chapters</h2>
      {chapters.map((chapter, index) => (
        <fieldset key={chapter.id}>
          <legend>Chapter {index + 1}</legend>
          <label>Chapter title
            <input maxLength={200} value={chapter.title} onChange={(event) => update(chapter.id, { title: event.target.value })} />
          </label>
          <RichEditor content={chapter.content} onChange={(content) => update(chapter.id, { content })} />
          <div className="toolbar">
            <button type="button" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
            <button type="button" disabled={index === chapters.length - 1} onClick={() => move(index, 1)}>Move down</button>
            <button type="button" onClick={() => onChange(chapters.filter((item) => item.id !== chapter.id))}>Remove chapter</button>
          </div>
        </fieldset>
      ))}
      <button type="button" disabled={chapters.length >= 30} onClick={() => onChange([
        ...chapters, { id: crypto.randomUUID(), title: "New chapter", content: { type: "doc", content: [] } },
      ])}>Add chapter</button>
    </>
  );
}
