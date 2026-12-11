"use client";

import { useEffect, useRef, useState } from "react";
import { openDraftStore, readDraft, saveDraft } from "@/lib/drafts/local";
import { createReport } from "@/presets/report-kinds";
import { ReportPicker } from "./report-picker";
import type { ReportConfig, ReportKind } from "@/types/report";
import { AcademicFields } from "./academic-fields";
import { FormatFields } from "./format-fields";
import { PdfPreview } from "./pdf-preview";
import { Chapters, ReportPageSettings, Templates } from "./report-sections";

const sections = ["Details", "Templates", "Chapters", "Formatting"] as const;

interface Preview {
  bytes: ArrayBuffer;
  filename: string;
  snapshot: ReportConfig;
  version: number;
}

export function Builder() {
  const [choosing, setChoosing] = useState(false);
  const [report, setReport] = useState<ReportConfig>();
  const [section, setSection] = useState<(typeof sections)[number]>("Details");
  const [draftStatus, setDraftStatus] = useState("Opening local draft…");
  const [previewPage, setPreviewPage] = useState(1);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showPreviewButton = useRef<HTMLButtonElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const stepIndex = sections.indexOf(section);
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
        if (saved) {
          latest.current = saved;
          setReport(saved);
          setDraftStatus("Draft restored");
        } else {
          setChoosing(true);
        }
      } catch {
        if (disposed) return;
        store.current?.close();
        store.current = null;
        setChoosing(true);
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

  useEffect(() => {
    if (previewOpen && window.matchMedia("(max-width: 930px)").matches) {
      previewHeading.current?.focus();
    }
  }, [previewOpen, preview?.version]);

  function update(changes: Partial<ReportConfig> | ((current: ReportConfig) => Partial<ReportConfig>)) {
    if (!latest.current) return;
    const next = { ...latest.current, ...(typeof changes === "function" ? changes(latest.current) : changes) };
    persist(next);
  }

  function persist(next: ReportConfig) {
    latest.current = next;
    setReport(next);
    if (!store.current) return;
    setDraftStatus("Saving…");
    void saveDraft(store.current, next).then(
      () => { if (latest.current === next) setDraftStatus("All changes saved"); },
      () => { if (latest.current === next) setDraftStatus("Draft could not be saved"); },
    );
  }

  function startReport(kind: ReportKind) {
    persist(createReport(kind));
    setChoosing(false);
    setDraftKey((key) => key + 1);
    setPreviewPage(1);
    setPreview(undefined);
    setPreviewOpen(false);
    setSection("Details");
    setError("");
  }

  function resetDraft() {
    if (window.confirm("Reset this draft? Your edits will be replaced.")) {
      startReport(report?.reportKind ?? "academic");
    }
  }

  function newReport() {
    if (window.confirm("Start a new report? Choosing a report type will replace this draft.")) setChoosing(true);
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
      setPreviewOpen(true);
      setPreview((previous) => ({ bytes, filename, snapshot: report, version: (previous?.version ?? 0) + 1 }));
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "PDF generation failed.");
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function goToStep(index: number) {
    setSection(sections[index]);
    requestAnimationFrame(() => stepHeading.current?.focus());
  }

  if (choosing) return <ReportPicker onChoose={startReport} onCancel={report ? () => setChoosing(false) : undefined} />;

  const stale = Boolean(preview && preview.snapshot !== report);
  const splitView = Boolean(preview && previewOpen);

  return (
    <main className="builder">
      <div className="builder-intro">
        <div className="builder-title">
          <h1>Report builder</h1>
          <p className="save-status" role="status">{draftStatus}</p>
        </div>
        <div className="toolbar builder-actions">
          {preview && !previewOpen && <button ref={showPreviewButton} type="button" aria-expanded="false" aria-controls="report-preview" onClick={() => setPreviewOpen(true)}>
            Show preview
          </button>}
          <button className="button" type="button" onClick={generate} disabled={!report || busy}>
            {busy ? "Generating…" : stale ? "Update PDF" : "Generate PDF"}
          </button>
          {report && <details className="action-menu">
            <summary>Draft options</summary>
            <div className="menu-content">
              <button type="button" disabled={busy} onClick={newReport}>New report</button>
              <button type="button" disabled={busy} onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                resetDraft();
              }}>Reset draft</button>
            </div>
          </details>}
        </div>
      </div>
      {error && <p role="alert" className="notice">{error}</p>}
      {stale && <p className="notice">Your PDF is out of date. Update it to include your edits.</p>}
      {report && (
        <div className={`workspace${splitView ? " workspace-preview" : ""}`}>
          <div className="edit-panel">
            <nav className="tabs" aria-label="Report steps">
              {sections.map((label, index) => (
                <button key={label} type="button" aria-current={section === label ? "step" : undefined} onClick={() => goToStep(index)}>{label}</button>
              ))}
            </nav>
            <section className="panel step-panel" key={draftKey} aria-labelledby="step-heading">
              <h2 id="step-heading" tabIndex={-1} ref={stepHeading}>{section === "Details" ? "Academic details" : section === "Templates" ? "Report pages" : section}</h2>
              {section === "Details" && <AcademicFields kind={report.reportKind ?? "academic"} academic={report.academic} onChange={(academic) => update((current) => ({ academic: { ...current.academic, ...academic } }))} />}
              {section === "Templates" && <Templates kind={report.reportKind ?? "academic"} numbering={report.numbering} onNumbering={(numbering) => update({ numbering })} academic={report.academic} pages={report.pages} format={report.formatting} onAcademic={(academic) => update((current) => ({ academic: { ...current.academic, ...academic } }))} onChange={(pages) => update({ pages })} />}
              {section === "Chapters" && <Chapters chapters={report.chapters} format={report.formatting} onChange={(chapters) => update({ chapters })} />}
              {section === "Formatting" && <FormatFields pages={report.pages} chapters={report.chapters} pageSettings={<ReportPageSettings pages={report.pages} format={report.formatting} onChange={(pages) => update({ pages })} />} format={report.formatting} numbering={report.numbering} onFormat={(formatting) => update({ formatting })} onNumbering={(numbering) => update({ numbering })} />}
              <div className="step-actions">
                {stepIndex > 0 && <button type="button" onClick={() => goToStep(stepIndex - 1)}>Back</button>}
                {stepIndex < sections.length - 1 && <button type="button" className="button" onClick={() => goToStep(stepIndex + 1)}>Continue</button>}
              </div>
            </section>
          </div>
          {preview && (
            <section className="panel preview-panel" id="report-preview" aria-label="PDF preview" hidden={!previewOpen}>
              <div className="preview-title">
                <h2 tabIndex={-1} ref={previewHeading}>PDF preview</h2>
                <button type="button" className="quiet-button" onClick={() => {
                  setPreviewOpen(false);
                  requestAnimationFrame(() => showPreviewButton.current?.focus());
                }}>Hide preview</button>
              </div>
              <PdfPreview key={preview.version} bytes={preview.bytes} filename={preview.filename} initialPage={previewPage} onPageChange={setPreviewPage} />
            </section>
          )}
        </div>
      )}
    </main>
  );
}
