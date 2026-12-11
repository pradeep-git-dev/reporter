"use client";

import { Node } from "@tiptap/core";
import { TableKit } from "@tiptap/extension-table";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { TipTapDoc } from "@/types/report";

const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "" }, "Page break"],
});

export function RichEditor({ content, onChange }: {
  content?: TipTapDoc;
  onChange: (content: TipTapDoc) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ link: { openOnClick: false } }), TableKit, PageBreak],
    content,
    editorProps: { attributes: { "aria-label": "Report content", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      onChange({ type: "doc", content: json.content ?? [] });
    },
  });

  if (!editor) return null;

  const actions = [
    ["Bold", () => editor.chain().focus().toggleBold().run()],
    ["Italic", () => editor.chain().focus().toggleItalic().run()],
    ["Heading", () => editor.chain().focus().toggleHeading({ level: 2 }).run()],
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
