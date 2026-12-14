import type { TipTapNode } from "@/types/report";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { generateJSON, Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import {
  blockText,
  figureFromCode,
  isChapterLine,
  isNumberedChapter,
  recognizeChapters,
} from "./structure";

const pageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  parseHTML: () => [
    { tag: "br[data-page-break]" },
    { tag: "div[data-page-break]" },
  ],
});

export function parseBlocks(source: string, html: boolean, numbered: boolean) {
  if (source.length > 500_000)
    throw new Error("Paste up to 500,000 characters per import.");
  // Protect numbered chapter lines from Markdown's ordered-list parser.
  let fenced = "";
  const lines = html ? [] : source.split(/\r?\n/);
  const candidates = lines.map((line) => {
    const fence = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      fenced = fenced
        ? fence[1].startsWith(fenced) && line.trim() === fence[1]
          ? ""
          : fenced
        : fence[1];
      return "";
    }
    return fenced || /^(?: {4}|\t)/.test(line) ? "" : line.trim();
  });
  const markdown = lines
    .map((line, index) => {
      const text = candidates[index];
      if (!text) return line;
      if (numbered && isNumberedChapter(candidates, index))
        return "\n# " + text + "\n";
      if (
        isChapterLine(text) ||
        (numbered && /^\d+(?:\.\d+)+[.)]?\s+/.test(text))
      ) {
        return "\n" + text + "\n";
      }
      return line;
    })
    .join("\n");
  const clean = DOMPurify.sanitize(
    html ? source : marked.parse(markdown, { async: false }),
    {
      RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS: [
        "div",
        "span",
        "p",
        "br",
        "b",
        "strong",
        "i",
        "em",
        "u",
        "s",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "ul",
        "ol",
        "li",
        "table",
        "thead",
        "tbody",
        "tr",
        "td",
        "th",
        "pre",
        "code",
        "blockquote",
        "hr",
      ],
      ALLOWED_ATTR: [
        "class",
        "style",
        "start",
        "colspan",
        "rowspan",
        "data-page-break",
      ],
    },
  );
  if (!clean) throw new Error("Could not read the pasted report.");

  for (const p of clean.querySelectorAll("p[class]")) {
    const heading = /(?:^|\s)MsoHeading([1-6])\b/i.exec(p.className);
    if (heading) {
      const replacement = document.createElement("h" + heading[1]);
      replacement.append(...p.childNodes);
      p.replaceWith(replacement);
    }
  }
  // Word exports list markers in spans inside ordinary paragraphs.
  for (const p of clean.querySelectorAll("p")) {
    if (
      !/MsoListParagraph|mso-list\s*:/i.test(
        p.className + " " + p.getAttribute("style"),
      )
    )
      continue;
    const marker = [...p.querySelectorAll("[style]")].find((span) =>
      /mso-list\s*:\s*Ignore/i.test(span.getAttribute("style") ?? ""),
    );
    const prefix = (marker?.textContent ?? p.textContent ?? "").trimStart();
    const number = /^(\d+)[.)]\s*/.exec(prefix);
    const bullet = /^[•·▪●]\s*/.exec(prefix);
    if (!number && !bullet) continue;
    if (marker) marker.remove();
    else {
      const first = document
        .createTreeWalker(p, NodeFilter.SHOW_TEXT)
        .nextNode();
      if (first?.textContent)
        first.textContent = first.textContent
          .trimStart()
          .replace(/^(?:\d+[.)]|[•·▪●])\s*/, "");
    }
    const tag = number ? "ol" : "ul";
    let list = p.previousElementSibling;
    if (list?.localName !== tag) {
      list = document.createElement(tag);
      if (number) list.setAttribute("start", number[1]);
      p.before(list);
    }
    const li = document.createElement("li");
    list.append(li);
    li.append(p);
  }
  for (const element of clean.querySelectorAll<HTMLElement>("[style]")) {
    const style = element.style;
    if (style.pageBreakBefore === "always" || style.breakBefore === "page") {
      const br = document.createElement("div");
      br.dataset.pageBreak = "";
      element.before(br);
    }
    if (style.pageBreakAfter === "always" || style.breakAfter === "page") {
      const br = document.createElement("div");
      br.dataset.pageBreak = "";
      element.after(br);
    }
    // Word and Docs often use CSS spans for emphasis.
    for (const tag of [
      Number(style.fontWeight) >= 600 || style.fontWeight === "bold"
        ? "strong"
        : "",
      style.fontStyle === "italic" ? "em" : "",
    ]) {
      if (tag) {
        const wrapper = document.createElement(tag);
        wrapper.append(...element.childNodes);
        element.append(wrapper);
      }
    }
    element.removeAttribute("style");
  }
  const container = document.createElement("div");
  container.append(clean);
  const doc = generateJSON(container.innerHTML, [
    StarterKit,
    TableKit,
    pageBreak,
  ]);
  const blocks: TipTapNode[] = doc.content ?? [];
  // Office clipboard HTML can represent a fence as a series of ordinary paragraphs.
  const result = [];
  for (let i = 0; i < blocks.length; i++) {
    const node = blocks[i];
    const match =
      html &&
      node.type === "paragraph" &&
      /^```(mermaid|chart)\s*$/.exec(blockText(node));
    if (match) {
      const end = blocks.findIndex(
        (n, j) =>
          j > i && n.type === "paragraph" && blockText(n).trim() === "```",
      );
      if (end > i) {
        result.push(
          figureFromCode({
            type: "codeBlock",
            attrs: { language: match[1] },
            content: [
              {
                type: "text",
                text: blocks
                  .slice(i + 1, end)
                  .map(blockText)
                  .join("\n"),
              },
            ],
          }),
        );
        i = end;
        continue;
      }
    }
    result.push(figureFromCode(node));
  }
  return result;
}

export function parseReport(source: string, html: boolean, numbered: boolean) {
  return recognizeChapters(parseBlocks(source, html, numbered), numbered);
}
