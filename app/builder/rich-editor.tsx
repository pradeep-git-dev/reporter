"use client";

import { Extension, Node } from "@tiptap/core";
import { TableKit } from "@tiptap/extension-table";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { headingLabeler, headingLevel } from "@/lib/pdf/heading-labels";
import type { FormattingSettings, TipTapDoc } from "@/types/report";

const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "" }, "Page break"],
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

export function RichEditor({ content, heading, onChange }: {
  content?: TipTapDoc;
  heading?: HeadingOptions;
  onChange: (content: TipTapDoc) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ link: { openOnClick: false } }), TableKit, PageBreak, ...(heading ? [HeadingNumbers(heading)] : [])],
    content,
    editorProps: { attributes: { "aria-label": "Report content", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      onChange({ type: "doc", content: json.content ?? [] });
    },
  }, [heading?.format, heading?.chapter, heading?.offset]);

  if (!editor) return null;

  const actions = [
    ["Bold", () => editor.chain().focus().toggleBold().run()],
    ["Italic", () => editor.chain().focus().toggleItalic().run()],
    ["Heading", () => editor.chain().focus().toggleHeading({ level: 2 }).run()],
    ["Subheading", () => editor.chain().focus().toggleHeading({ level: 3 }).run()],
    ["Level 4", () => editor.chain().focus().toggleHeading({ level: 4 }).run()],
    ["Bullets", () => editor.chain().focus().toggleBulletList().run()],
    ["Table", () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()],
    ["Add table row", () => editor.chain().focus().addRowAfter().run()],
    ["Delete table", () => editor.chain().focus().deleteTable().run()],
    ["Page break", () => editor.chain().focus().insertContent([{ type: "pageBreak" }, { type: "paragraph" }]).run()],
  ] as const;

  return (
    <div className="editor">
      <div className="toolbar" role="group" aria-label="Text formatting">
        {actions.map(([label, action]) => (
          <button type="button" key={label} onClick={action}>{label}</button>
        ))}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
