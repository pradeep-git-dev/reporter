"use client";

import { useEffect, useRef, useState } from "react";
import { PdfDownload, type DownloadSection } from "./pdf-download";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";

export function PdfPreview({ bytes, filename, count, sections, initialPage, onPageChange }: {
  bytes: ArrayBuffer;
  filename: string;
  count: number;
  sections: DownloadSection[];
  initialPage: number;
  onPageChange: (page: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previousRender = useRef<Promise<void>>(Promise.resolve());
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [requestedPage, setPage] = useState(initialPage);
  const [jump, setJump] = useState("");
  const [navigationError, setNavigationError] = useState("");
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const page = Math.min(requestedPage, document?.numPages ?? count);
  function goTo(target: number) {
    if (!document || !Number.isInteger(target) || target < 1 || target > document.numPages) {
      setNavigationError(`Enter a whole page number from 1 to ${document?.numPages ?? 1}.`);
      return;
    }
    setPage(target);
    setJump("");
    setNavigationError("");
    onPageChange(target);
  }
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false;
    let loading: PDFDocumentLoadingTask | undefined;

    async function load() {
      try {
        const pdfjs = await import("pdfjs-dist");
        if (disposed) return;
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url
        ).href;
        loading = pdfjs.getDocument({ data: bytes.slice(0) });
        const pdf = await loading.promise;
        if (pdf.numPages !== count) throw new Error("Unexpected PDF page count.");
        if (!disposed) setDocument(pdf);
      } catch {
        if (!disposed) setError("The preview could not be displayed. You can still download the PDF.");
      }
    }

    void load();
    return () => {
      disposed = true;
      void loading?.destroy().catch(() => {});
    };
  }, [bytes, count]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!document || !canvas) return;
    let disposed = false;
    let render: RenderTask | undefined;

    async function display(pdf: PDFDocumentProxy, target: HTMLCanvasElement) {
      try {
        const sheet = await pdf.getPage(page);
        if (disposed) return;
        const viewport = sheet.getViewport({ scale: 1.65 });
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        render = sheet.render({ canvas: target, viewport });
        await render.promise;
        if (!disposed) setError("");
      } catch {
        if (!disposed) setError("This page could not be displayed. You can still download the PDF.");
      }
    }

    previousRender.current = previousRender.current.then(() => {
      if (!disposed) return display(document, canvas);
    });
    return () => {
      disposed = true;
      render?.cancel();
    };
  }, [document, page]);

  return (
    <>
      <div className="preview-body">
        <div className="preview-controls">
          <div className="toolbar" aria-label="PDF page navigation" role="group">
            <button type="button" disabled={!document || page === 1} onClick={() => goTo(1)}>First</button>
            <button type="button" disabled={!document || page === 1} onClick={() => goTo(page - 1)}>Previous</button>
            <span aria-live="polite">{document ? `Page ${page} of ${document.numPages}` : "PDF preview"}</span>
            <button type="button" disabled={!document || page >= document.numPages} onClick={() => goTo(page + 1)}>Next</button>
            <button type="button" disabled={!document || page >= document.numPages} onClick={() => goTo(document!.numPages)}>Last</button>
          </div>
        </div>
        {document && <div className="preview-tools">
          <form className="toolbar" onSubmit={(event) => {
            event.preventDefault();
            goTo(Number(jump || page));
          }}>
            <label>Jump to page<input inputMode="numeric" value={jump} placeholder={String(page)} onChange={(event) => setJump(event.target.value)} /></label>
            <button type="submit">Go</button>
          </form>
          <div className="toolbar" aria-label="PDF zoom" role="group">
            <button type="button" aria-label="Zoom out" disabled={zoom === 50} onClick={() => setZoom(Math.max(50, (zoom === "fit" ? 100 : zoom) - 25))}>−</button>
            <span>{zoom === "fit" ? "Fit" : `${zoom}%`}</span>
            <button type="button" aria-label="Zoom in" disabled={zoom === 200} onClick={() => setZoom(Math.min(200, (zoom === "fit" ? 100 : zoom) + 25))}>+</button>
            <button type="button" onClick={() => setZoom("fit")}>Fit to page</button>
          </div>
        </div>}
        {navigationError && <p role="alert">{navigationError}</p>}
        {error && <p role="alert">{error}</p>}
        {!document && !error && <p role="status">Loading PDF…</p>}
        <div className="canvas-wrap" hidden={!document || Boolean(error)}>
          <canvas ref={canvasRef} style={zoom === "fit" ? { width: "auto", maxWidth: "100%", maxHeight: "70vh", marginInline: "auto" } : { width: `${zoom}%` }} aria-label={`PDF page ${page}`} />
        </div>
      </div>
      <PdfDownload bytes={bytes} filename={filename} count={document?.numPages ?? count} page={page} sections={sections} />
    </>
  );
}
