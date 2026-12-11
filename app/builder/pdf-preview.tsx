"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";

export function PdfPreview({ bytes, filename }: { bytes: ArrayBuffer; filename: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const downloadRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const download = downloadRef.current;
    download?.setAttribute("href", objectUrl);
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
        if (!disposed) setDocument(pdf);
      } catch {
        if (!disposed) setError("The preview could not be displayed. You can still download the PDF.");
      }
    }

    void load();
    return () => {
      disposed = true;
      URL.revokeObjectURL(objectUrl);
      void loading?.destroy().catch(() => {});
    };
  }, [bytes]);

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
      } catch {
        if (!disposed) setError("This page could not be displayed. You can still download the PDF.");
      }
    }

    void display(document, canvas);
    return () => {
      disposed = true;
      render?.cancel();
    };
  }, [document, page]);

  return (
    <>
      <div className="preview-controls">
        <div className="toolbar" aria-label="PDF page navigation" role="group">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span aria-live="polite">{document ? `Page ${page} of ${document.numPages}` : "PDF preview"}</span>
          <button type="button" disabled={!document || page >= document.numPages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
        <a ref={downloadRef} download={filename} className="button">Download PDF</a>
      </div>
      {error && <p role="alert">{error}</p>}
      {!document && !error && <p role="status">Loading PDF…</p>}
      <div className="canvas-wrap" hidden={!document || Boolean(error)}>
        <canvas ref={canvasRef} aria-label={`PDF page ${page}`} />
      </div>
    </>
  );
}
