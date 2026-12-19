"use client";

import { useEffect, useRef, useState } from "react";
import { openDraftStore, readDraft, saveDraft, type DraftWorkspace } from "@/lib/drafts/local";
import { createReport } from "@/presets/report-kinds";
import { Icon, type IconName } from "../components/ui-icon";
import { ReportPicker } from "./report-picker";
import type { ReportConfig, ReportKind } from "@/types/report";
import { AcademicFields } from "./academic-fields";
import { FormatFields } from "./format-fields";
import { PdfPreview } from "./pdf-preview";
import type { DownloadSection } from "./pdf-download";
import { readPdfResponse } from "@/lib/pdf/response";
import { formatPdfSize, MAX_REPORT_PAGES } from "@/lib/pdf/limits";
import { encodeReportRequest } from "@/lib/pdf/request-body";
import type { SectionPages } from "@/lib/pdf/page-selection";
import { StandalonePages } from "./standalone-pages";
import { Chapters, ReportPageSettings, Templates } from "./report-sections";

const sections = ["Details", "Templates", "Chapters", "Formatting"] as const;
const stepIcons: IconName[] = ["users", "templates", "pen", "sliders"];
const stepDescriptions = [
  "Enter the information that will appear throughout your report.",
  "Choose a cover design and the pages your report needs.",
  "Write chapter by chapter or import your complete report.",
  "Adjust the typography, page layout and numbering of your PDF.",
];

interface Preview {
  bytes: ArrayBuffer;
  filename: string;
  count: number;
  sections: DownloadSection[];
  standalone: boolean;
  snapshot: ReportConfig;
  version: number;
}

export function Builder() {
  const [choosing, setChoosing] = useState(false);
  const [suggestedKind, setSuggestedKind] = useState<ReportKind>();
  const [workspace, setWorkspace] = useState<DraftWorkspace>();
  const report = workspace?.report;
  const [section, setSection] = useState<(typeof sections)[number]>("Details");
  const [draftStatus, setDraftStatus] = useState("Opening local draft…");
  const [previewPage, setPreviewPage] = useState(1);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [selectingPages, setSelectingPages] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const showPreviewButton = useRef<HTMLButtonElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const stepIndex = sections.indexOf(section);
  const store = useRef<IDBDatabase>(null);
  const latest = useRef<DraftWorkspace>(null);
  const draftGeneration = useRef(0);
  const generation = draftGeneration.current;
  const [draftKey, setDraftKey] = useState(0);
  const pending = useRef<AbortController>(null);

  useEffect(() => {
    let disposed = false;
    async function restore() {
      const query = new URLSearchParams(window.location.search);
      const template = query.get("template");
      const suggested = template === "academic" || template === "seminar" || template === "internship" ? template : undefined;
      const openPicker = query.get("new") === "1" || Boolean(suggested);
      function showPicker() {
        setSuggestedKind(suggested);
        setChoosing(true);
      }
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
          setWorkspace(saved);
          setDraftStatus("Draft restored");
          if (openPicker) showPicker();
        } else {
          showPicker();
        }
        if (openPicker) window.history.replaceState(null, "", "/builder");
      } catch {
        if (disposed) return;
        store.current?.close();
        store.current = null;
        showPicker();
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
    const current = latest.current;
    if (!current || draftGeneration.current !== generation) return;
    const patch = typeof changes === "function" ? changes(current.report) : changes;
    persist({ ...current, report: { ...current.report, ...patch } });
  }

  function persist(next: DraftWorkspace) {
    latest.current = next;
    setWorkspace(next);
    if (!store.current) return;
    setDraftStatus("Saving…");
    void saveDraft(store.current, next).then(
      () => { if (latest.current === next) setDraftStatus("All changes saved"); },
      () => { if (latest.current === next) setDraftStatus("Draft could not be saved"); },
    );
  }

  function startReport(kind: ReportKind) {
    draftGeneration.current++;
    persist({ report: createReport(kind) });
    setChoosing(false);
    setDraftKey((key) => key + 1);
    setPreviewPage(1);
    setPreview(undefined);
    setPreviewOpen(false);
    setSelectingPages(false);
    setSection("Details");
    setError("");
  }

  function resetDraft() {
    if (window.confirm("Reset this draft? Your edits will be replaced.")) {
      startReport(report?.reportKind ?? "academic");
    }
  }

  function newReport() {
    setSuggestedKind(undefined);
    setChoosing(true);
  }

  async function generate(selection?: ReportConfig) {
    const report = latest.current?.report;
    if (!report || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      setProgress("Preparing report images…");
      const prepared = await (await import("@/lib/figures/render")).prepareFigures(selection ?? report, (done, total) => {
        if (!controller.signal.aborted) setProgress(`Preparing figures (${done} of ${total})…`);
      });
      setProgress("Compressing report data…");
      const body = await encodeReportRequest(selection ? { mode: "standalone", report: prepared } : prepared,
        () => setProgress("Optimizing images for upload…"));
      setProgress("Laying out pages, checking the table of contents and optimizing PDF…");
      const response = await fetch("/api/pdf/generate", {
        method: "POST",
        headers: { "Content-Type": body.type },
        body,
        signal: controller.signal,
      });
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.error ?? "PDF generation failed.");
      }
      const { bytes, count } = await readPdfResponse(response, (received, total) => {
        if (total > 0) setProgress(`Receiving PDF (${Math.min(100, Math.round(received / total * 100))}%)…`);
      });
      const filename = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "report.pdf";
      const rendered = selection ?? report;
      const ranges = JSON.parse(response.headers.get("X-Report-Sections") ?? "[]") as SectionPages[];
      const sections = ranges.map((range) => {
        const [kind, index] = range;
        return { range, title: (kind === "page" ? rendered.pages[index]?.title : rendered.chapters[index]?.title) ?? "Untitled section" };
      });
      if (selection || preview?.standalone) setPreviewPage(1);
      setSelectingPages(false);
      setPreviewOpen(true);
      setPreview((previous) => ({
        bytes, filename, sections, count, standalone: Boolean(selection),
        snapshot: report, version: (previous?.version ?? 0) + 1,
      }));
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "PDF generation failed.");
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) { setBusy(false); setProgress(""); }
    }
  }

  function goToStep(index: number) {
    setSection(sections[index]);
    requestAnimationFrame(() => stepHeading.current?.focus());
  }

  if (choosing) return <ReportPicker suggestedKind={suggestedKind} onChoose={kind => {
    if (report && !window.confirm("Start a new report? This will replace your saved draft.")) return;
    startReport(kind);
  }} onCancel={report ? () => setChoosing(false) : undefined} />;

  const stale = Boolean(preview && preview.snapshot !== report);
  const splitView = Boolean(preview && previewOpen);

  return (
    <main className="builder">
      <div className="builder-intro">
        <div className="builder-title">
          <div className="builder-breadcrumb"><Icon name="file" width="17" height="17" /> Report builder</div>
          <h1>{report?.academic.projectTitle.trim() || "Your report"}</h1>
          <p className="meta-text">Up to {MAX_REPORT_PAGES} pages · PDF under 5 MB</p>
          <p className="save-status" role="status"><span className={draftStatus.includes("unavailable") || draftStatus.includes("could not") ? "unsaved-dot" : "saved-dot"} />{draftStatus}</p>
        </div>
        <div className="toolbar builder-actions">
          {preview && !previewOpen && <button ref={showPreviewButton} type="button" aria-expanded="false" aria-controls="report-preview" onClick={() => setPreviewOpen(true)}>
            Show preview
          </button>}
          <button className="button" type="button" onClick={() => void generate()} disabled={!report || busy}>
            <Icon name="eye" width="18" height="18" />{busy ? "Generating…" : stale && !preview?.standalone ? "Update PDF" : "Generate PDF"}
          </button>
          {report && <button type="button" className="quiet-button" aria-expanded={selectingPages}
            onClick={() => setSelectingPages(!selectingPages)} disabled={busy}>Generate selected pages</button>}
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
      {busy && <p className="notice" role="status" aria-live="polite">{progress || "Preparing report…"}</p>}
      {error && <p role="alert" className="notice">{error}</p>}
      {stale && <p className="notice">Your PDF is out of date. Generate it again to include your edits.</p>}
      {report && selectingPages && <StandalonePages report={report} busy={busy} onGenerate={(selection) => void generate(selection)} onCancel={() => setSelectingPages(false)} />}
      {report && (
        <div className={`workspace${splitView ? " workspace-preview" : ""}`}>
          <div className="edit-panel">
            <nav className="tabs" aria-label="Report steps">
              {sections.map((label, index) => (
                <button key={label} type="button" aria-current={section === label ? "step" : undefined} onClick={() => goToStep(index)}><Icon name={stepIcons[index]} width="18" height="18" />{label}</button>
              ))}
            </nav>
            <section className="panel step-panel" key={draftKey} aria-labelledby="step-heading">
              <h2 id="step-heading" tabIndex={-1} ref={stepHeading}>{section === "Details" ? "Academic details" : section === "Templates" ? "Report pages" : section}</h2>
              <p className="step-description">{stepDescriptions[stepIndex]}</p>
              {section === "Details" && <AcademicFields kind={report.reportKind ?? "academic"} academic={report.academic} onChange={(academic) => update((current) => ({ academic: { ...current.academic, ...academic } }))} />}
              {section === "Templates" && <Templates kind={report.reportKind ?? "academic"} numbering={report.numbering} onNumbering={(numbering) => update({ numbering })} academic={report.academic} pages={report.pages} format={report.formatting} onChange={(change) => update(current => ({ pages: change(current.pages, current.academic) }))} />}
              {section === "Chapters" && <Chapters chapters={report.chapters} format={report.formatting}
                mode={workspace?.contentMode ?? "chapters"} importDraft={workspace?.importDraft}
                onMode={(contentMode) => { if (latest.current) persist({ ...latest.current, contentMode }); }}
                onImportDraft={(change) => {
                  const current = latest.current;
                  if (current) persist({ ...current, importDraft: change(current.importDraft) });
                }}
                onImport={(items) => {
                  const current = latest.current;
                  if (!current || current.report.chapters.length + items.length > 30) return;
                  persist({ report: { ...current.report, chapters: [...current.report.chapters, ...items] }, contentMode: "chapters" });
                }}
                onChange={(change) => update(current => ({
                  chapters: typeof change === "function" ? change(current.chapters) : change,
                }))} />}
              {section === "Formatting" && <FormatFields pages={report.pages} chapters={report.chapters} pageSettings={<ReportPageSettings pages={report.pages} format={report.formatting} onChange={(pages) => update({ pages })} />} format={report.formatting} numbering={report.numbering} onFormat={(formatting) => update({ formatting })} onNumbering={(numbering) => update({ numbering })} />}
              <div className="step-actions">
                {stepIndex > 0 && <button type="button" onClick={() => goToStep(stepIndex - 1)}>Back</button>}
                {stepIndex < sections.length - 1 && <button type="button" className="button" onClick={() => goToStep(stepIndex + 1)}>Continue <Icon name="arrow" width="17" height="17" /></button>}
              </div>
            </section>
          </div>
          {preview && (
            <section className="panel preview-panel" id="report-preview" aria-label="PDF preview" hidden={!previewOpen}>
              <div className="preview-title">
                <div><h2 tabIndex={-1} ref={previewHeading}>{preview.standalone ? "Selected pages preview" : "PDF preview"}</h2><p className="meta-text">{preview.count} pages · {formatPdfSize(preview.bytes.byteLength)}</p></div>
                <button type="button" className="quiet-button" onClick={() => {
                  setPreviewOpen(false);
                  requestAnimationFrame(() => showPreviewButton.current?.focus());
                }}>Hide preview</button>
              </div>
              <PdfPreview key={preview.version} bytes={preview.bytes} filename={preview.filename} count={preview.count} sections={preview.sections} initialPage={previewPage} onPageChange={setPreviewPage} />
            </section>
          )}
        </div>
      )}
    </main>
  );
}
