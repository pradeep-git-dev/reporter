import DOMPurify from "dompurify";
import type { ReportConfig } from "@/types/report";

export interface Figure {
  kind: string;
  source: string;
  width: number;
  caption: string;
}
export function figure(attrs: Record<string, unknown> = {}): Figure {
  return {
    kind: String(attrs.kind),
    source: String(attrs.source ?? ""),
    width: Math.max(72, Math.min(520, Number(attrs.width) || 440)),
    caption: String(attrs.caption ?? ""),
  };
}

export function safeSvg(raw: string) {
  if (raw.length > 2_000_000 || /<foreignObject\b/i.test(raw))
    throw new Error("This diagram uses unsupported labels or is too large.");
  const clean = DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: [
      "image",
      "a",
      "use",
      "animate",
      "animateTransform",
      "set",
      "feImage",
    ],
  });
  const root = new DOMParser().parseFromString(
    clean,
    "image/svg+xml",
  ).documentElement;
  if (root.localName !== "svg") throw new Error("Invalid diagram output.");
  for (const el of [root, ...root.querySelectorAll("*")]) {
    for (const attr of [...el.attributes]) {
      if (attr.localName === "href" || attr.localName === "src")
        el.removeAttributeNode(attr);
    }
  }
  const xml = new XMLSerializer().serializeToString(root);
  if (
    /@import|@font-face|\\|url\(\s*['"]?(?!#)[^)]*\)/i.test(
      xml.replace(/url\(['"]?#[\w:.-]+['"]?\)/g, ""),
    )
  )
    throw new Error("External figure resources are unsupported.");
  const box = (root.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const w = box[2] ?? Number(root.getAttribute("width")),
    h = box[3] ?? Number(root.getAttribute("height"));
  if (![w, h].every((n) => Number.isFinite(n) && n > 0))
    throw new Error("Invalid diagram dimensions.");
  root.setAttribute("width", String(w));
  root.setAttribute("height", String(h));
  root.removeAttribute("style");
  return { root, w, h };
}

async function raster(f: Figure) {
  if (!f.source.trim() || f.source.length > 32000)
    throw new Error("Enter up to 32,000 characters of figure source.");
  let raw: string;
  if (f.kind === "mermaid") {
    if (
      /\b(?:img|icon)\s*:|\b(?:href|src)\s*=|%%\s*\{|^\s*---|\bclick\s|https?:\/\/|<(?:img|script|iframe)\b/i.test(
        f.source,
      )
    )
      throw new Error(
        "Diagram directives, links and external resources are disabled.",
      );
    const { default: mermaid } = await import("mermaid");
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      htmlLabels: false,
      suppressErrorRendering: true,
      maxEdges: 500,
    });
    await mermaid.parse(f.source);
    raw = (
      await mermaid.render(
        "fig" + crypto.randomUUID().replaceAll("-", ""),
        f.source,
      )
    ).svg;
  } else if (f.kind === "chart")
    raw = (await import("./chart-svg")).chartSvg(f.source);
  else throw new Error("Unknown figure format.");
  const { root, w, h } = safeSvg(raw);
  const scale = Math.min((f.width * 3) / w, 2400 / w, 2400 / h);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  root.setAttribute("width", String(canvas.width));
  root.setAttribute("height", String(canvas.height));
  const svg = new XMLSerializer().serializeToString(root);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image conversion is unavailable.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
const cache = new Map<string, Promise<string>>();
export async function renderFigure(f: Figure) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify([1, f.kind, f.width, f.source])),
  );
  const key = Array.from(new Uint8Array(hash)).join(".");
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size >= 16) cache.delete(cache.keys().next().value!);
  const pending = raster(f);
  cache.set(key, pending);
  try {
    return await pending;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

export async function prepareFigures(report: ReportConfig, onProgress?: (done: number, total: number) => void) {
  const copy = structuredClone(report);
  const chapters = copy.chapters.filter(ch => ch.enabled !== false);
  const total = chapters.reduce((count, chapter) => count + chapter.content.content.filter(block => block.type === "reportFigure").length, 0);
  let done = 0;
  for (const chapter of chapters) {
    for (const block of chapter.content.content) {
      if (block.type !== "reportFigure") continue;
      try {
        block.attrs = {
          ...block.attrs,
          png: await renderFigure(figure(block.attrs)),
        };
        onProgress?.(++done, total);
        // Yield between figures so the browser can paint progress and handle navigation.
        await new Promise<void>(resolve => setTimeout(resolve, 0));
      } catch (error) {
        throw new Error(
          `Check the figure in “${chapter.title}”. ${error instanceof Error ? error.message : "Rendering failed."}`,
        );
      }
    }
  }
  return copy;
}
