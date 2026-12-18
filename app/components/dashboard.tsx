"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { openDraftStore, readDraft } from "@/lib/drafts/local";
import { defaultCoverTemplate } from "@/presets/cover-templates";
import { REPORT_KINDS } from "@/presets/report-kinds";
import type { ReportConfig } from "@/types/report";
import { Icon, type IconName } from "./ui-icon";

export function Dashboard() {
  const [saved, setSaved] = useState<ReportConfig>();
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    let disposed = false;
    async function load() {
      try {
        const db = await openDraftStore();
        try {
          const draft = await readDraft(db);
          if (!disposed) { setSaved(draft?.report); setStatus("ready"); }
        } finally { db.close(); }
      } catch {
        if (!disposed) setStatus("unavailable");
      }
    }
    void load();
    return () => { disposed = true; };
  }, []);

  const metrics: { label: string; value: number; icon: IconName; detail: string }[] = [
    { label: "Saved report", value: saved ? 1 : 0, icon: "file", detail: "On this device" },
    { label: "Chapters", value: saved?.chapters.length ?? 0, icon: "book", detail: "In your current draft" },
    { label: "Report pages", value: saved?.pages.filter(page => page.enabled).length ?? 0, icon: "layers", detail: "Enabled templates" },
  ];

  return (
    <main className="landing dashboard">
      <div className="dashboard-top"><span><Icon name="home" width="16" height="16" /> Home</span></div>
      <section className="hero" aria-labelledby="welcome-heading">
        <div className="hero-copy">
          <h1 id="welcome-heading">Your reports,<br /><em>beautifully crafted.</em></h1>
          <p>From the first page to the final PDF. Create a polished academic report with thoughtful templates, effortless formatting and a workspace built for your ideas.</p>
          <div className="hero-actions">
            <Link href="/builder?new=1" className="button"><Icon name="plus" /> New Report</Link>
            <a href="#templates" className="button secondary"><Icon name="templates" /> Use Template</a>
          </div>
        </div>
        <div className="paper-stage" aria-label="Example report covers">
          <div className="hero-paper rear-paper"><Image unoptimized loading="eager" src="/structured-covers/minimal-academic.png" alt="" width={369} height={523} /></div>
          <div className="hero-paper front-paper"><Image unoptimized loading="eager" src="/structured-covers/university-bordered.png" alt="Example academic report cover" width={369} height={523} /></div>
        </div>
      </section>
      <section className="dashboard-metrics" aria-label="Draft statistics">
        {metrics.map(metric => <article className="metric-card" key={metric.label}>
          <div className="metric-label"><span>{metric.label}</span><span className="metric-icon"><Icon name={metric.icon} /></span></div>
          <strong>{status === "ready" ? metric.value : "—"}</strong>
          <p>{metric.detail}</p>
        </article>)}
      </section>
      <section className="dashboard-section" id="reports" aria-labelledby="recent-title">
        <div className="section-heading"><div><h2 id="recent-title">Recent reports</h2><p>Pick up where you left off.</p></div><Link href="/builder" className="text-link">Open builder <Icon name="arrow" width="17" height="17" /></Link></div>
        <div className="recent-card">
          {status === "loading" ? <p role="status">Looking for your saved draft…</p> : status === "unavailable" ? <p role="alert">Local storage is unavailable. You can still open the builder.</p> : saved ? (
            <div className="recent-row">
              <span className="document-icon"><Icon name="file" /></span>
              <div className="document-name"><strong>{saved.academic.projectTitle.trim() || "Untitled report"}</strong><p>{saved.name} · {saved.chapters.length} {saved.chapters.length === 1 ? "chapter" : "chapters"}</p></div>
              <span className="saved-badge"><Icon name="check" width="16" height="16" /> Saved locally</span>
              <Link href="/builder" className="button secondary">Continue <Icon name="arrow" width="17" height="17" /></Link>
            </div>
          ) : <div className="empty-report"><span className="document-icon"><Icon name="file" /></span><div><strong>No saved report yet</strong><p>Start a report and it will appear here as you work.</p></div><Link href="/builder" className="button secondary">Start building <Icon name="arrow" width="17" height="17" /></Link></div>}
        </div>
      </section>
      <section className="dashboard-section" id="templates" aria-labelledby="templates-title">
        <div className="section-heading"><div><h2 id="templates-title">Start with a template</h2><p>Choose a structure for your academic work.</p></div></div>
        <div className="template-grid">
          {REPORT_KINDS.map(kind => <Link href={`/builder?template=${kind.id}`} key={kind.id} className="template-card">
            <div className="template-image"><Image unoptimized loading="eager" src={`/structured-covers/${defaultCoverTemplate(kind.id)}.png`} alt="" width={369} height={523} /></div>
            <div className="template-copy"><h3>{kind.name}</h3><p>{kind.description}</p><span className="text-link">Use template <Icon name="arrow" width="16" height="16" /></span></div>
          </Link>)}
        </div>
      </section>
    </main>
  );
}
