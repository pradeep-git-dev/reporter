import { useState } from "react";
import { parseReport } from "@/lib/import/parse";
import type { ChapterItem, FormattingSettings } from "@/types/report";
import type { ImportDraft } from "@/lib/drafts/local";
import { ChapterList } from "./chapter-list";

export function ReportImport({
  format,
  existing,
  onImport,
  draft,
  onDraft,
}: {
  format: FormattingSettings;
  existing: number;
  draft?: ImportDraft;
  onDraft: (change: (draft?: ImportDraft) => ImportDraft) => void;
  onImport: (chapters: ChapterItem[]) => void;
}) {
  const current = draft ?? { source: "", html: "", numbered: true };
  const { source, html, numbered, review } = current;
  const [error, setError] = useState("");
  return (
    <section className="report-import">
      <label>
        Paste your report
        <textarea
          rows={9}
          value={source}
          onChange={(e) => {
            onDraft(() => ({ ...current, html: "", source: e.target.value }));
          }}
          onPaste={(e) => {
            const rich = e.clipboardData.getData("text/html");
            if (rich && !source) {
              e.preventDefault();
              onDraft(() => ({
                ...current,
                html: rich,
                source: e.clipboardData.getData("text/plain"),
              }));
            }
          }}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={numbered}
          onChange={(e) => {
            onDraft(() => ({ ...current, numbered: e.target.checked }));
          }}
        />
        Recognize numbered headings
      </label>
      <button
        type="button"
        onClick={() => {
          try {
            const parsed = parseReport(html || source, Boolean(html), numbered);
            if (!parsed.length) throw new Error("Paste a report first.");
            if (
              review &&
              !window.confirm(
                "Reparse the pasted report and replace your reviewed outline?",
              )
            )
              return;
            onDraft(() => ({ ...current, review: parsed }));
            setError("");
          } catch (problem) {
            setError(
              problem instanceof Error
                ? problem.message
                : "Check the pasted report.",
            );
          }
        }}
      >
        Review structure
      </button>
      {error && <p role="alert">{error}</p>}
      {review && (
        <>
          <h3>Review chapters and headings</h3>
          <p>
            Check chapter boundaries and use Edit to correct the outline before
            adding these chapters to your report.
          </p>
          <ChapterList
            chapters={review}
            format={format}
            onChange={(change) =>
              onDraft((latest) => ({
                ...(latest ?? current),
                review:
                  typeof change === "function"
                    ? change(latest?.review ?? review)
                    : change,
              }))
            }
          />
          {existing + review.length > 30 && (
            <p>A report supports up to 30 chapters.</p>
          )}
          <button
            type="button"
            disabled={!review.length || existing + review.length > 30}
            onClick={() => onImport(review)}
          >
            Confirm import · add {review.length} chapters
          </button>
        </>
      )}
    </section>
  );
}
