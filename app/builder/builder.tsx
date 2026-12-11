"use client";

import { useEffect, useRef, useState } from "react";
import { openDraftStore, readDraft, saveDraft } from "@/lib/drafts/local";
import { createDefaultReportConfig } from "@/presets";
import type { ReportConfig } from "@/types/report";
import { AcademicFields } from "./academic-fields";
import { FormatFields } from "./format-fields";
import { PdfPreview } from "./pdf-preview";
import { Chapters, Templates } from "./report-sections";

const sections = ["Details", "Templates", "Chapters", "Formatting"] as const;

interface Preview {
  bytes: ArrayBuffer;
  filename: string;
  snapshot: ReportConfig;
  version: number;
}

export function Builder() {
  const [report, setReport] = useState<ReportConfig>();
  const [section, setSection] = useState<(typeof sections)[number]>("Details");
  const [draftStatus, setDraftStatus] = useState("Opening local draft…");
  const [previewPage, setPreviewPage] = useState(1);
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const store = useRef<IDBDatabase>(null);
  const latest = useRef<ReportConfig>(null);
  const [draftKey, setDraftKey] = useState(0);
  const pending = useRef<AbortController>(null);

  useEffect(() => {
    let disposed = false;
    async function restore() {
      try {
        const db = await openDraftStore();
        if (disposed) {
          db.close();
          return;
        }
        store.current = db;
        const saved = await readDraft(db);
        if (disposed) return;
        latest.current = saved ?? createDefaultReportConfig();
        setReport(latest.current);
        setDraftStatus(saved ? "Draft restored" : "Sample report ready");
      } catch {
        if (disposed) return;
        store.current?.close();
        store.current = null;
        latest.current = createDefaultReportConfig();
        setReport(latest.current);
        setDraftStatus("Local storage unavailable");
      }
    }
    void restore();
    return () => {
      disposed = true;
      store.current?.close();
      store.current = null;
      pending.current?.abort();
    };
  }, []);

  function update(changes: Partial<ReportConfig> | ((current: ReportConfig) => Partial<ReportConfig>)) {
    if (!latest.current) return;
    const next = { ...latest.current, ...(typeof changes === "function" ? changes(latest.current) : changes) };
    latest.current = next;
    setReport(next);
    if (!store.current) return;
    setDraftStatus("Saving…");
    void saveDraft(store.current, next).then(
      () => { if (latest.current === next) setDraftStatus("All changes saved"); },
      () => { if (latest.current === next) setDraftStatus("Draft could not be saved"); },
    );
  }

  function resetDraft() {
    if (!window.confirm("Reset this draft to the sample report? Your edits will be replaced.")) return;
    update(createDefaultReportConfig());
    setDraftKey((key) => key + 1);
    setPreviewPage(1);
    setPreview(undefined);
    setSection("Details");
    setError("");
  }

  async function generate() {
    if (!report || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/pdf/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(report),
        signal: controller.signal,
      });
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.error ?? "PDF generation failed.");
      }
      const bytes = await response.arrayBuffer();
      const filename = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "report.pdf";
      setPreview((previous) => ({ bytes, filename, snapshot: report, version: (previous?.version ?? 0) + 1 }));
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "PDF generation failed.");
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <main className="builder">
      <div className="builder-intro">
        <div><h1>Report builder</h1><p role="status">{draftStatus}</p></div>
        <div className="toolbar"><button type="button" onClick={resetDraft} disabled={!report || busy}>Reset draft</button>
        <button className="button" type="button" onClick={generate} disabled={!report || busy}>{busy ? "Generating…" : "Generate preview"}</button></div>
      </div>
      {error && <p role="alert" className="notice">{error}</p>}
      {report && (
        <div className="workspace">
          <div className="edit-panel">
            <nav className="tabs" aria-label="Report sections">
              {sections.map((label) => <button key={label} type="button" aria-pressed={section === label} onClick={() => setSection(label)}>{label}</button>)}
            </nav>
            <section className="panel" key={draftKey}>
              {section === "Details" && <AcademicFields academic={report.academic} onChange={(academic) => update((current) => ({ academic: { ...current.academic, ...academic } }))} />}
              {section === "Templates" && <Templates pages={report.pages} format={report.formatting} onChange={(pages) => update({ pages })} />}
              {section === "Chapters" && <Chapters chapters={report.chapters} format={report.formatting} onChange={(chapters) => update({ chapters })} />}
              {section === "Formatting" && <FormatFields academic={report.academic} pages={report.pages} chapters={report.chapters} onAcademic={(academic) => update((current) => ({ academic: { ...current.academic, ...academic } }))} format={report.formatting} numbering={report.numbering} onFormat={(formatting) => update({ formatting })} onNumbering={(numbering) => update({ numbering })} />}
            </section>
          </div>
          <section className="panel preview-panel" aria-label="PDF preview">
            <h2>PDF preview</h2>
            {preview ? (
              <>
                {preview.snapshot !== report && <p className="notice">This PDF is from an earlier draft. Generate a new preview to include your edits.</p>}
                <PdfPreview key={preview.version} bytes={preview.bytes} filename={preview.filename} initialPage={previewPage} onPageChange={setPreviewPage} />
              </>
            ) : <div className="preview-empty">Generate a preview to review your report page by page.</div>}
          </section>
        </div>
      )}
    </main>
  );
}
