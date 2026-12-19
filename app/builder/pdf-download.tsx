import { useState } from "react";
import { pageRangeLabel, pagesInRange, parsePageSelection, uniquePages, type SectionPages } from "@/lib/pdf/page-selection";
import { verifyPdfBytes } from "@/lib/pdf/response";
import { formatPdfSize } from "@/lib/pdf/limits";
import { sanitizeFilename } from "@/lib/pdf/units";

export interface DownloadSection {
  title: string;
  range: SectionPages;
}

const modes = [
  ["full", "Full report"],
  ["current", "Current page only"],
  ["sections", "Selected report sections"],
  ["range", "Custom page range"],
] as const;
type DownloadMode = (typeof modes)[number][0];

export function PdfDownload({ bytes, filename, count, page, sections }: {
  bytes: ArrayBuffer;
  filename: string;
  count: number;
  page: number;
  sections: DownloadSection[];
}) {
  const [mode, setMode] = useState<DownloadMode>("full");
  const [chosen, setChosen] = useState<number[]>([]);
  const [range, setRange] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const custom = mode === "range" ? parsePageSelection(range, count) : undefined;
  const selected = sections.filter((_, index) => chosen.includes(index));
  const sectionPages = () => uniquePages(selected.flatMap(({ range }) => pagesInRange(range[2], range[3])));
  const pages = mode === "full" ? pagesInRange(1, count)
    : mode === "current" ? [page]
      : mode === "sections" ? sectionPages()
        : custom?.pages ?? [];

  async function download() {
    if (busy || !pages.length) return;
    setBusy(true);
    setFailure("");
    try {
      const stem = filename.replace(/\.pdf$/i, "");
      let output = bytes;
      let name = filename;
      if (mode !== "full") {
        const { extractPdfPages } = await import("@/lib/pdf/extract-pages");
        output = new Uint8Array(await extractPdfPages(bytes, pages)).buffer;
        if (mode === "sections") {
          name = `${stem}-${selected.length === 1 ? sanitizeFilename(selected[0].title) : "selected-sections"}.pdf`;
        } else if (pages.length === 1) {
          name = `${stem}-page-${pages[0]}.pdf`;
        } else {
          name = `${stem}-pages-${pages.join("-").slice(0, 100)}.pdf`;
        }
      }

      await verifyPdfBytes(output, pages.length);
      const url = URL.createObjectURL(new Blob([output], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not prepare the download. Try again or choose the full report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pdf-download">
      <details className="download-options">
        <summary>Download options</summary>
        <div>
          <label>Download mode
            <select value={mode} onChange={(event) => {
              setMode(event.target.value as DownloadMode);
              setFailure("");
            }}>
              {modes.map(([key, label]) => <option key={key} value={key} disabled={key === "sections" && !sections.length}>{label}</option>)}
            </select>
          </label>
          {mode === "sections" && <div className="section-choices" role="group" aria-label="Download sections">
            {sections.map(({ title, range }, index) => (
              <label className="check" key={`${range[0]}-${range[1]}`}>
                <input type="checkbox" checked={chosen.includes(index)} onChange={(event) => {
                  setChosen(event.target.checked ? [...chosen, index] : chosen.filter((item) => item !== index));
                }} />
                <span>{title} <small>{pageRangeLabel(range[2], range[3])}</small></span>
              </label>
            ))}
          </div>}
          {mode === "range" && <label>Pages
            <input value={range} maxLength={300} placeholder="2, 5, 8–10" onChange={(event) => setRange(event.target.value)} />
          </label>}
          {custom?.error && <p className="meta-text" role="status">{custom.error}</p>}
        </div>
      </details>
      {failure && <p role="alert">{failure}</p>}
      <div className="download-action">
        <span className="meta-text" aria-live="polite">{pages.length} {pages.length === 1 ? "page" : "pages"} selected{mode === "full" ? ` · ${formatPdfSize(bytes.byteLength)}` : ""}</span>
        <button className="button download-button" type="button" onClick={download} disabled={busy || !pages.length}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
          </svg>
          {busy ? "Preparing PDF…" : "Download PDF"}
        </button>
      </div>
    </div>
  );
}
