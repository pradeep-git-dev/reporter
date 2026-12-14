import { useState } from "react";
import { parseReport } from "@/lib/import/parse";
import type { ChapterItem, FormattingSettings } from "@/types/report";
import { ChapterList } from "./chapter-list";

export function ReportImport({
  format,
  existing,
  onImport,
}: {
  format: FormattingSettings;
  existing: number;
  onImport: (chapters: ChapterItem[]) => void;
}) {
  const [source, setSource] = useState("");
  const [html, setHtml] = useState("");
  const [numbered, setNumbered] = useState(true);
  const [review, setReview] = useState<ChapterItem[]>();
  const [error, setError] = useState("");
  return (
    <section>
      <label>
        Paste your report
        <textarea
          rows={9}
          value={source}
          onChange={(e) => {
            setHtml("");
            setSource(e.target.value);
            setReview(undefined);
          }}
          onPaste={(e) => {
            const rich = e.clipboardData.getData("text/html");
            if (rich && !source) {
              e.preventDefault();
              setHtml(rich);
              setSource(e.clipboardData.getData("text/plain"));
              setReview(undefined);
            }
          }}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={numbered}
          onChange={(e) => {
            setNumbered(e.target.checked);
            setReview(undefined);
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
            setReview(parsed);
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
          <ChapterList chapters={review} format={format} onChange={setReview} />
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
