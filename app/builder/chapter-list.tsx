import { useState } from "react";
import type { ChapterItem, FormattingSettings } from "@/types/report";
import { numberedHeadingCount } from "@/lib/pdf/heading-labels";
import { blockText } from "@/lib/import/structure";
import { SectionOutline } from "./section-outline";
import { Check } from "./format-fields";
import { RichEditor } from "./rich-editor";

export type ChapterChange = ChapterItem[] | ((chapters: ChapterItem[]) => ChapterItem[]);

export function ChapterList({
  chapters,
  format,
  onChange,
}: {
  format: FormattingSettings;
  chapters: ChapterItem[];
  onChange: (change: ChapterChange) => void;
}) {
  const [revision, setRevision] = useState(0);
  const [selection, setSelection] = useState<string>();

  function move(index: number, offset: number) {
    const reordered = [...chapters];
    [reordered[index], reordered[index + offset]] = [
      reordered[index + offset],
      reordered[index],
    ];
    onChange(reordered);
  }

  return (
    <>
      <ul className="report-page-list chapter-list">
        {chapters.map((chapter, index) => {
          const open = selection === chapter.id;
          const earlier = chapters
            .slice(0, index)
            .filter((item) => item.enabled !== false);
          const update = (patch: Partial<ChapterItem>) =>
            onChange(
              current => current.map((item) =>
                item.id === chapter.id ? { ...item, ...patch } : item,
              ),
            );
          return (
            <li key={chapter.id}>
              <div className="report-page-row chapter-list-row">
                <strong>
                  {index + 1}. {chapter.title || "Untitled chapter"}
                </strong>
                <button
                  type="button"
                  className="quiet-button"
                  aria-expanded={open}
                  onClick={() => setSelection(open ? undefined : chapter.id)}
                >
                  {open ? "Done" : "Edit"}
                </button>
                <button
                  type="button"
                  disabled={index === 0}
                  aria-label={`Move chapter ${index + 1} up`}
                  onClick={() => move(index, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={index + 1 === chapters.length}
                  aria-label={`Move chapter ${index + 1} down`}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="quiet-button"
                  aria-label={`Delete chapter ${index + 1}`}
                  onClick={() => {
                    if (
                      !window.confirm(
                        `Delete “${chapter.title || "Untitled chapter"}” from this report?`,
                      )
                    )
                      return;
                    if (open) setSelection(undefined);
                    onChange(chapters.filter((item) => item.id !== chapter.id));
                  }}
                >
                  Delete
                </button>
              </div>
              <ul>
                {chapter.content.content
                  .filter((n) => n.type === "heading")
                  .map((n, i) => (
                    <li
                      key={i}
                      style={{
                        marginLeft: (Number(n.attrs?.level ?? 2) - 2) * 12,
                      }}
                    >
                      {blockText(n)}
                    </li>
                  ))}
              </ul>
              {open && (
                <section
                  className="page-edit"
                  aria-label={`Chapter ${index + 1}`}
                >
                  <label>
                    Chapter title
                    <input
                      maxLength={200}
                      value={chapter.title}
                      onChange={(event) =>
                        update({ title: event.target.value })
                      }
                    />
                  </label>
                  <Check
                    label="Include this chapter"
                    value={chapter.enabled !== false}
                    onChange={(enabled) => update({ enabled })}
                  />
                  <Check
                    label="Show chapter in contents"
                    value={!chapter.excludeToc}
                    onChange={(included) => update({ excludeToc: !included })}
                  />
                  {index > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const previous = chapters[index - 1];
                        onChange([
                          ...chapters.slice(0, index - 1),
                          {
                            ...previous,
                            content: {
                              type: "doc",
                              content: [
                                ...previous.content.content,
                                {
                                  type: "heading",
                                  attrs: { level: 2 },
                                  content: [
                                    {
                                      type: "text",
                                      text: chapter.title || "Untitled section",
                                    },
                                  ],
                                },
                                ...chapter.content.content,
                              ],
                            },
                          },
                          ...chapters.slice(index + 1),
                        ]);
                        setSelection(previous.id);
                      }}
                    >
                      Merge into previous chapter
                    </button>
                  )}
                  <SectionOutline
                    onSplit={
                      chapters.length >= 30
                        ? undefined
                        : (at) => {
                            const nodes = chapter.content.content;
                            onChange([
                              ...chapters.slice(0, index),
                              {
                                ...chapter,
                                content: {
                                  type: "doc",
                                  content: nodes.slice(0, at),
                                },
                              },
                              {
                                id: crypto.randomUUID(),
                                title:
                                  blockText(nodes[at]) || "Untitled chapter",
                                content: {
                                  type: "doc",
                                  content: nodes.slice(at + 1),
                                },
                              },
                              ...chapters.slice(index + 1),
                            ]);
                            setRevision(revision + 1);
                          }
                    }
                    blocks={chapter.content.content}
                    onChange={(nodes) => {
                      update({ content: { type: "doc", content: nodes } });
                      setRevision(revision + 1);
                    }}
                  />
                  <RichEditor
                    key={revision}
                    heading={{
                      format,
                      chapter: earlier.length + 1,
                      offset: earlier.reduce(
                        (total, item) =>
                          total + numberedHeadingCount(item.content, format),
                        0,
                      ),
                    }}
                    content={chapter.content}
                    onChange={(content) => update({ content })}
                  />
                </section>
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        disabled={chapters.length >= 30}
        onClick={() => {
          onChange([
            ...chapters,
            {
              id: crypto.randomUUID(),
              title: "Untitled chapter",
              content: { type: "doc", content: [] },
            },
          ]);
        }}
      >
        Add Chapter
      </button>
    </>
  );
}
