"use client";

import { Extension, Mark, Node, type JSONContent } from "@tiptap/core";
import { documentFont, documentFontCss, documentFontSize } from "@/lib/text-format";
import { TableKit } from "@tiptap/extension-table";
import { TableTools } from "./table-tools";
import { EditorContent, useEditor, ReactNodeViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {Slice,Fragment} from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { headingLabeler, headingLevel } from "@/lib/pdf/heading-labels";
import type { FormattingSettings, TipTapDoc, TipTapNode } from "@/types/report";

import {useState} from "react";
import {FigureEditor,initialChart} from "./figure-editor";
import {parseBlocks} from "@/lib/import/parse";

// Figures occupy document-level positions so lists and table cells cannot swallow an image.
const ChapterDocument = Node.create({name:"doc",topNode:true,content:"(block | reportFigure)+"});
const ReportFigure = Node.create({
  name:"reportFigure", atom:true, draggable:true,
  addAttributes:()=>({kind:{default:"mermaid"},source:{default:""},caption:{default:""},width:{default:440}}),
  renderHTML:({node})=>["figure",{"data-report-figure":node.attrs.kind,"data-width":node.attrs.width},
    ["pre",["code",{class:"language-"+node.attrs.kind},node.attrs.source]],["figcaption",node.attrs.caption]],
  parseHTML:()=>[{tag:"figure[data-report-figure]",getAttrs:el=>({
    kind:el.getAttribute("data-report-figure")==="chart"?"chart":"mermaid",
    source:el.querySelector("code")?.textContent??"",caption:el.querySelector("figcaption")?.textContent??"",
    width:Number(el.getAttribute("data-width"))||440
  })}],
  addNodeView:()=>ReactNodeViewRenderer(FigureEditor),
});
const TocVisibility = Extension.create({name:"tocVisibility",addGlobalAttributes:()=>[{
  types:["heading"],attributes:{excludeToc:{default:false,rendered:false}}
}]});

const DocumentTextStyle = Mark.create({
  name: "textStyle",
  addAttributes: () => ({
    fontSize: { default: null, parseHTML: (element) => documentFontSize(element.style.fontSize) ?? null },
    fontFamily: { default: null, parseHTML: (element) => documentFont(element.style.fontFamily) ?? null },
  }),
  parseHTML: () => [{
    tag: "span[style]",
    getAttrs: (element) => element.style.fontSize || element.style.fontFamily ? {} : false,
  }],
  renderHTML: ({ mark }) => {
    const size = documentFontSize(mark.attrs.fontSize);
    const font = documentFont(mark.attrs.fontFamily);
    const style = [size && `font-size: ${size}pt`, font && `font-family: ${documentFontCss(font)}`].filter(Boolean).join("; ");
    return ["span", style ? { style } : {}, 0];
  },
});

const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "" }, "Page break"],
});

const academicLabels: Record<string, string> = {
  projectTitle: "Project title", collegeName: "College name", university: "University",
  department: "Department", degree: "Degree", specialization: "Specialization",
  academicYear: "Academic year", reportType: "Report type", students: "All students",
  studentName: "First student name", rollNumber: "First student roll number",
  teamName: "Team name", guideName: "Guide name", hodName: "Department head",
  principalName: "Principal name", organization: "Internship organization", internshipDuration: "Internship duration",
  industryMentor: "Industry mentor", submissionDate: "Submission date", place: "Place",
};

const AcademicField = Node.create({
  name: "academicField",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ field: { parseHTML: (element) => element.getAttribute("data-academic-field") } }),
  parseHTML: () => [{ tag: "span[data-academic-field]" }],
  renderHTML: ({ node }) => ["span", { "data-academic-field": node.attrs.field, class: "academic-token" }, academicLabels[node.attrs.field] ?? node.attrs.field],
  renderText: ({ node }) => `{{${node.attrs.field}}}`,
});

function showAcademicFields(node: JSONContent): JSONContent {
  const content = node.content?.flatMap((child) => {
    if (child.type !== "text" || !child.text) return [showAcademicFields(child)];
    return child.text.split(/(\{\{\w+\}\})/).filter(Boolean).map((text) => {
      const key = text.slice(2, -2);
      return text.startsWith("{{") && Object.hasOwn(academicLabels, key)
        ? { type: "academicField", attrs: { field: key }, marks: child.marks }
        : { ...child, text };
    });
  });
  return { ...node, content };
}

function storeAcademicFields(node: TipTapNode): TipTapNode {
  if (node.type === "academicField") {
    return { type: "text", text: `{{${node.attrs?.field}}}`, marks: node.marks };
  }
  return { ...node, content: node.content?.map(storeAcademicFields) };
}

const TextAlignment = Extension.create({
  name: "reportTextAlignment",
  addGlobalAttributes() {
    return [{
      types: ["paragraph", "heading"],
      attributes: {
        textAlign: {
          default: null,
          parseHTML: (element) => ["left", "center", "right", "justify"].includes(element.style.textAlign)
            ? element.style.textAlign : null,
          renderHTML: (attrs) => attrs.textAlign ? { style: `text-align: ${attrs.textAlign}` } : {},
        },
      },
    }];
  },
});

interface HeadingOptions {
  format: FormattingSettings;
  chapter: number;
  offset: number;
}

function HeadingNumbers(heading: HeadingOptions) {
  return Extension.create({
    name: "reportHeadingNumbers",
    addProseMirrorPlugins() {
      return [new Plugin({
        props: {
          decorations(state) {
            const labels = headingLabeler(heading.format, heading.chapter, heading.offset);
            const widgets: Decoration[] = [];
            state.doc.forEach((node, offset) => {
              if (node.type.name !== "heading" || !node.textContent.trim()) return;
              const title = node.textContent.trim();
              const { label, title: plain } = labels(headingLevel(node.attrs.level), title);
              if (!label || title !== plain) return;
              widgets.push(Decoration.widget(offset + 1, () => {
                const badge = document.createElement("span");
                badge.className = "heading-label";
                badge.textContent = label;
                badge.contentEditable = "false";
                return badge;
              }, { side: -1, key: label }));
            });
            return DecorationSet.create(state.doc, widgets);
          },
        },
      })];
    },
  });
}

export function RichEditor({ content, heading, academicFields, onChange }: {
  content?: TipTapDoc;
  heading?: HeadingOptions;
  academicFields?: boolean;
  onChange: (content: TipTapDoc) => void;
}) {
  const [pasteError, setPasteError] = useState("");
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ ...(heading ? {document:false as const} : {}), link: { openOnClick: false } }), TableKit, PageBreak, TextAlignment, DocumentTextStyle, ...(academicFields ? [AcademicField] : []), ...(heading ? [ChapterDocument, HeadingNumbers(heading), ReportFigure, TocVisibility] : [])],
    content: academicFields && content ? showAcademicFields(content) : content,
    editorProps: {
      handlePaste(view, event) {
        if (!heading) return false;
        const text = event.clipboardData?.getData("text/plain") ?? "";
        const html = event.clipboardData?.getData("text/html") ?? "";
        if (html.includes("data-report-figure=")) return false;
        if (!/^(?:`{3,}|~{3,})/m.test(text) && !/<pre\b/i.test(html)) return false;
        try {
          const rich = html ? parseBlocks(html, true, false) : [];
          const blocks = rich.some(n => n.type === "reportFigure") ? rich : parseBlocks(text, false, false);
          if (!blocks.some(n => n.type === "reportFigure")) return false;
          const nodes = blocks.map(n => view.state.schema.nodeFromJSON(n));
          view.dispatch(view.state.tr.replaceSelection(new Slice(Fragment.fromArray(nodes), 0, 0)));
          setPasteError("");
        } catch {
          setPasteError("Could not import the figure. Check the fence and paste up to 500,000 characters.");
        }
        return true;
      },
      attributes: { "aria-label": "Report content", role: "textbox", "aria-multiline": "true" },
    },
    onUpdate: ({ editor }) => {
      const json = academicFields ? storeAcademicFields(editor.getJSON()) : editor.getJSON();
      onChange({ type: "doc", content: json.content ?? [] });
    },
  }, [heading?.format, heading?.chapter, heading?.offset]);

  if (!editor) return null;

  function align(value: string) {
    editor?.chain().focus().command(({ tr }) => {
      const { from, to } = tr.selection;
      tr.doc.nodesBetween(from, to, (node, position) => {
        if (node.type.name === "paragraph" || node.type.name === "heading") {
          tr.setNodeMarkup(position, undefined, { ...node.attrs, textAlign: value || null });
        }
      });
      return true;
    }).run();
  }

  const inline = [
    ["Bold", "B", () => editor.chain().focus().toggleBold().run()],
    ["Italic", "I", () => editor.chain().focus().toggleItalic().run()],
    ["Underline", "U", () => editor.chain().focus().toggleUnderline().run()],
  ] as const;
  const menus = [
    ["Headings", [
      ["Body text", () => editor.chain().focus().setParagraph().run()],
      ["Section heading", () => editor.chain().focus().toggleHeading({ level: 2 }).run()],
      ["Subheading", () => editor.chain().focus().toggleHeading({ level: 3 }).run()],
      ["Small heading", () => editor.chain().focus().toggleHeading({ level: 4 }).run()],
    ]],
    ["Lists", [
      ["Bulleted list", () => editor.chain().focus().toggleBulletList().run()],
      ["Numbered list", () => editor.chain().focus().toggleOrderedList().run()],
    ]],
    ["Align", [
      ["Left", () => align("left")], ["Centre", () => align("center")],
      ["Right", () => align("right")], ["Justify", () => align("justify")],
      ["Report default", () => align("")],
    ]],
    ...(heading ? [["Figures", [
      ["Mermaid diagram",()=>editor.chain().focus().insertContent({type:"reportFigure",attrs:{kind:"mermaid",source:"flowchart TD\n  A[Start] --> B[Finish]"}}).run()],
      ["Data chart",()=>editor.chain().focus().insertContent({type:"reportFigure",attrs:{kind:"chart",source:initialChart}}).run()],
    ]] as const] : []),
    ["More", [
      ["Page break", () => editor.chain().focus().insertContent([{ type: "pageBreak" }, { type: "paragraph" }]).run()],
    ]],
    ...(academicFields ? [["Text size", [
      ["Default size", () => editor.chain().focus().setMark("textStyle", { fontSize: null }).run()] as const,
      ...[9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32].map((size) =>
        [`${size} pt`, () => editor.chain().focus().setMark("textStyle", { fontSize: size }).run()] as const),
    ]] as const] : []),
    ...(academicFields ? [["Insert report detail", Object.entries(academicLabels).map(([field, label]) =>
      [label, () => editor.chain().focus().insertContent({ type: "academicField", attrs: { field } }).run()] as const)] as const] : []),
  ] as const;

  return (
    <div className="editor">
      <div className="toolbar" role="group" aria-label="Text formatting">
        {inline.map(([label, text, action]) => (
          <button type="button" key={label} className={`format-${label.toLowerCase()}`} aria-label={label} title={label} onClick={action}>{text}</button>
        ))}
        <TableTools editor={editor} />
        {menus.map(([label, items]) => (
          <details key={label} className="action-menu editor-menu" onToggle={(event) => {
            const menu = event.currentTarget;
            if (menu.open) menu.parentElement?.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((other) => {
              if (other !== menu) other.open = false;
            });
          }}>
            <summary>{label}</summary>
            <div className="menu-content">
              {items.map(([name, action]) => (
                <button type="button" key={name} onClick={(event) => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  action();
                }}>{name}</button>
              ))}
            </div>
          </details>
        ))}
      </div>
      {pasteError && <p role="alert">{pasteError}</p>}
      <EditorContent editor={editor} />
    </div>
  );
}
