import { useState } from "react";
import type { ReportConfig } from "@/types/report";

export function StandalonePages({ report, busy, onGenerate, onCancel }: {
  report: ReportConfig;
  busy: boolean;
  onGenerate: (selection: ReportConfig) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const groups = [
    { label: "Preliminary pages", kind: "page", items: report.pages.filter((page) => page.placement === "front") },
    { label: "Chapters", kind: "chapter", items: report.chapters },
    { label: "Back matter", kind: "page", items: report.pages.filter((page) => page.placement === "back") },
  ] as const;

  return (
    <section className="panel standalone-picker" aria-labelledby="standalone-heading">
      <h2 id="standalone-heading">Generate selected pages</h2>
      <p>Choose sections to make a separate PDF.</p>
      <div className="standalone-choices">
        {groups.filter(({ items }) => items.length).map(({ label, kind, items }) => (
          <fieldset key={label}>
            <legend>{label}</legend>
            {items.map((item) => {
              const key = `${kind}:${item.id}`;
              return (
                <label className="check" key={key}>
                  <input type="checkbox" checked={selected.includes(key)} onChange={(event) => {
                    setSelected(event.target.checked ? [...selected, key] : selected.filter((value) => value !== key));
                  }} /> {item.title}
                </label>
              );
            })}
          </fieldset>
        ))}
      </div>
      <div className="toolbar">
        <button type="button" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="button" type="button" disabled={busy || !selected.length} onClick={() => onGenerate({
          ...report,
          pages: report.pages.filter((page) => selected.includes(`page:${page.id}`)).map((page) => ({ ...page, enabled: true })),
          chapters: report.chapters.filter((chapter) => selected.includes(`chapter:${chapter.id}`)).map((chapter) => ({ ...chapter, enabled: true })),
        })}>{busy ? "Generating…" : "Preview selected pages"}</button>
      </div>
    </section>
  );
}
