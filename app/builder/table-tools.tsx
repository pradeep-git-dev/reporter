import { useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";

export function TableTools({ editor }: { editor: Editor }) {
  const [rows, setRows] = useState("3");
  const [columns, setColumns] = useState("3");
  const [header, setHeader] = useState(true);
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      inside: editor.isActive("table"),
      merge: editor.can().mergeCells(),
      split: editor.can().splitCell(),
    }),
  });
  const commands = [
    ["Add row above", () => editor.chain().focus().addRowBefore().run()],
    ["Add row below", () => editor.chain().focus().addRowAfter().run()],
    ["Add column left", () => editor.chain().focus().addColumnBefore().run()],
    ["Add column right", () => editor.chain().focus().addColumnAfter().run()],
    ["Delete row", () => editor.chain().focus().deleteRow().run()],
    ["Delete column", () => editor.chain().focus().deleteColumn().run()],
    ["Merge cells", () => editor.chain().focus().mergeCells().run(), !state.merge],
    ["Split cell", () => editor.chain().focus().splitCell().run(), !state.split],
    ["Toggle header row", () => editor.chain().focus().toggleHeaderRow().run()],
    ["Delete table", () => {
      if (window.confirm("Delete this table and its contents?")) editor.chain().focus().deleteTable().run();
    }],
  ] as const;

  return (
    <details key={String(state.inside)} className="action-menu editor-menu">
      <summary>{state.inside ? "Table options" : "Insert table"}</summary>
      <div className="menu-content">
        {state.inside ? <><p className="meta-text">Shift-click another cell to select a range.</p>{commands.map(([label, action, disabled]) => (
          <button key={label} type="button" disabled={disabled} onClick={(event) => {
            event.currentTarget.closest("details")?.removeAttribute("open");
            action();
          }}>{label}</button>
        ))}</> : (
          <form className="table-size" onSubmit={(event) => {
            event.preventDefault();
            event.currentTarget.closest("details")?.removeAttribute("open");
            editor.chain().focus().insertTable({ rows: Number(rows), cols: Number(columns), withHeaderRow: header }).run();
          }}>
            <label>Rows<input type="number" required min={1} max={50} value={rows} onChange={(event) => setRows(event.target.value)} /></label>
            <label>Columns<input type="number" required min={1} max={12} value={columns} onChange={(event) => setColumns(event.target.value)} /></label>
            <label className="check"><input type="checkbox" checked={header} onChange={(event) => setHeader(event.target.checked)} /> Header row</label>
            <button type="submit">Insert table</button>
          </form>
        )}
      </div>
    </details>
  );
}
