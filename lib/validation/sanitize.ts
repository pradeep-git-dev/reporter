import { documentFont, documentFontSize } from "@/lib/text-format";
import type { TipTapDoc, TipTapMark, TipTapNode } from "@/types/report";

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_NODE_TYPES = new Set([
  "doc",
  "paragraph",
  "heading",
  "text",
  "bulletList",
  "orderedList",
  "listItem",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "hardBreak",
  "table",
  "tableRow",
  "tableHeader",
  "tableCell",
  "pageBreak",
  "blankPage",
  "reportFigure",
  "screenshotPlaceholder",
]);

const ALLOWED_MARK_TYPES = new Set([
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "link",
  "textStyle",
]);

const ALLOWED_TEXT_ALIGNS = new Set(["left", "center", "right", "justify"]);

/**
 * Strips null bytes and dangerous control characters while keeping tabs and newlines.
 */
export function sanitizePlainText(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

/**
 * Validates that a URL uses an allowed external scheme (http, https, mailto).
 */
export function sanitizeLinkUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:"
    ) {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates that a college logo is a genuine PNG or JPEG data URI within size limits.
 */
export function validateLogoDataUri(dataUri: string, maxBytes = MAX_LOGO_BYTES): {
  valid: boolean;
  reason?: string;
} {
  const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUri.trim()
  );
  if (!match) {
    return {
      valid: false,
      reason: "Logo must be a base64-encoded PNG or JPEG data URI.",
    };
  }

  const mimeSubtype = match[1];
  const base64 = match[2];
  const estimatedBytes = Math.floor((base64.length * 3) / 4);
  if (estimatedBytes > maxBytes) {
    return {
      valid: false,
      reason: "Logo exceeds maximum allowed size of 2 MB.",
    };
  }

  let bytes: Uint8Array;
  try {
    if (typeof Buffer !== "undefined") {
      bytes = Buffer.from(base64.slice(0, 24), "base64");
    } else {
      const bin = atob(base64.slice(0, 24));
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }
  } catch {
    return { valid: false, reason: "Invalid base64 encoding in logo." };
  }

  if (mimeSubtype === "png") {
    const isPng =
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
    if (!isPng) {
      return { valid: false, reason: "Logo bytes do not match PNG header." };
    }
  } else {
    const isJpeg =
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff;
    if (!isJpeg) {
      return { valid: false, reason: "Logo bytes do not match JPEG header." };
    }
  }

  return { valid: true };
}

/**
 * Strips scripts, iframes, SVG, event handlers, and unsafe URLs from pasted HTML.
 */
export function sanitizeHtmlString(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(
      /<\s*(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|meta|link|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
      ""
    )
    .replace(
      /<\s*(script|style|iframe|object|embed|svg|meta|link|base|img)\b[^>]*\/?>/gi,
      ""
    )
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data):[^"']*\2/gi, '$1="#"');
}

function sanitizeMarks(marks: TipTapMark[] | undefined): TipTapMark[] | undefined {
  if (!Array.isArray(marks) || marks.length === 0) return undefined;
  const cleaned: TipTapMark[] = [];

  for (const mark of marks) {
    if (!mark || typeof mark.type !== "string" || !ALLOWED_MARK_TYPES.has(mark.type)) {
      continue;
    }
    if (mark.type === "link") {
      const safeHref = sanitizeLinkUrl(mark.attrs?.href);
      if (safeHref) {
        cleaned.push({ type: "link", attrs: { href: safeHref } });
      }
      continue;
    }
    if (mark.type === "textStyle") {
      const fontSize = documentFontSize(mark.attrs?.fontSize);
      const fontFamily = documentFont(mark.attrs?.fontFamily);
      if (fontSize || fontFamily) cleaned.push({ type: mark.type, attrs: { fontSize, fontFamily } });
      continue;
    }
    cleaned.push({ type: mark.type });
  }

  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeAttrs(
  type: string,
  attrs: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!attrs || typeof attrs !== "object") return undefined;
  const out: Record<string, unknown> = {};

  if (
    typeof attrs.textAlign === "string" &&
    ALLOWED_TEXT_ALIGNS.has(attrs.textAlign)
  ) {
    out.textAlign = attrs.textAlign;
  }

  if (type === "heading") {
    if (attrs.excludeToc === true) out.excludeToc = true;
    const level = Number(attrs.level);
    out.level = Number.isInteger(level) && level >= 1 && level <= 4 ? level : 2;
  } else if (type === "orderedList") {
    const start = Number(attrs.start);
    if (Number.isInteger(start) && start >= 1 && start <= 9999) {
      out.start = start;
    }
  } else if (type === "codeBlock") {
    if (typeof attrs.language === "string") {
      out.language = sanitizePlainText(attrs.language).slice(0, 32);
    }
  } else if (type === "table") {
    if (typeof attrs.caption === "string") {
      out.caption = sanitizePlainText(attrs.caption).slice(0, 300);
    }
  } else if (type === "tableCell" || type === "tableHeader") {
    const colspan = Number(attrs.colspan);
    const rowspan = Number(attrs.rowspan);
    if (Number.isInteger(colspan) && colspan >= 1 && colspan <= 20) {
      out.colspan = colspan;
    }
    if (Number.isInteger(rowspan) && rowspan >= 1 && rowspan <= 50) {
      out.rowspan = rowspan;
    }
    if (Array.isArray(attrs.colwidth)) {
      out.colwidth = attrs.colwidth
        .map((w) => Number(w))
        .map((w) => Number.isFinite(w) && w > 0 && w < 2000 ? w : 0).slice(0, 20);
    }
  } else if (type === "reportFigure") {
    out.caption = sanitizePlainText(String(attrs.caption ?? "")).slice(0,300);
    out.width = Math.max(72,Math.min(520,Number(attrs.width)||440));
    if (typeof attrs.png === "string" && attrs.png.startsWith("data:image/png;base64,") && validateLogoDataUri(attrs.png, 12 * 1024 * 1024).valid) {
      const header = Buffer.from(attrs.png.slice(22,66),"base64");
      if (header.length >= 29 && header.toString("ascii",12,16)==="IHDR" &&
          [header.readUInt32BE(16),header.readUInt32BE(20)].every(n=>n>0 && n<=2400)) out.png = attrs.png;
    }
  } else if (type === "screenshotPlaceholder") {
    const preset = attrs.sizePreset;
    out.sizePreset =
      preset === "quarter" ||
      preset === "half" ||
      preset === "full" ||
      preset === "custom"
        ? preset
        : "half";
    if (out.sizePreset === "custom") {
      const h = Number(attrs.customHeightInches);
      out.customHeightInches = Number.isFinite(h)
        ? Math.min(8.5, Math.max(1, h))
        : 3.5;
    }
    if (typeof attrs.caption === "string") {
      out.caption = sanitizePlainText(attrs.caption).slice(0, 300);
    }
    if (typeof attrs.description === "string") {
      out.description = sanitizePlainText(attrs.description).slice(0, 300);
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeNode(node: TipTapNode, depth: number): TipTapNode | null {
  if (depth > 25 || !node || typeof node.type !== "string") return null;
  if (!ALLOWED_NODE_TYPES.has(node.type)) return null;

  if (node.type === "text") {
    const text = typeof node.text === "string" ? sanitizePlainText(node.text) : "";
    const marks = sanitizeMarks(node.marks);
    return marks ? { type: "text", text, marks } : { type: "text", text };
  }

  const attrs = sanitizeAttrs(node.type, node.attrs);
  const children = Array.isArray(node.content)
    ? node.content
        .map((child) => sanitizeNode(child, depth + 1))
        .filter((child): child is TipTapNode => child !== null)
    : undefined;

  const cleaned: TipTapNode = { type: node.type };
  if (attrs) cleaned.attrs = attrs;
  if (children && children.length > 0) cleaned.content = children;
  return cleaned;
}

/**
 * Sanitizes a TipTap document AST by whitelisting node types, marks, and attributes.
 */
export function sanitizeTipTapDoc(doc: TipTapDoc): TipTapDoc {
  const sanitized = sanitizeNode(doc, 0);
  if (!sanitized || sanitized.type !== "doc") {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
  return {
    type: "doc",
    content: sanitized.content ?? [{ type: "paragraph" }],
  };
}
