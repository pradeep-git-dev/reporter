import Image from "next/image";
import { useEffect, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { figure, renderFigure } from "@/lib/figures/render";
import { chartTypes, parseChart, type ChartData } from "@/lib/figures/chart";

export const initialChart = JSON.stringify(
  {
    type: "bar",
    title: "Results",
    data: [
      { name: "Baseline", value: 10 },
      { name: "Proposed", value: 15 },
    ],
  },
  null,
  2,
);

export function FigureEditor({
  node,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const f = figure(node.attrs);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);
  const { kind, source, width } = f;
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      renderFigure({ kind, source, width, caption: "" }).then(
        (png) => {
          if (active) {
            setPreview(png);
            setError("");
          }
        },
        (problem) => {
          if (active) {
            setPreview("");
            setError(String(problem.message ?? problem));
          }
        },
      );
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [kind, source, width, version]);
  let chart: ChartData | undefined;
  if (kind === "chart") {
    try {
      chart = parseChart(source);
    } catch {
      /* JSON remains editable. */
    }
  }
  const changeChart = (patch: Partial<ChartData>) =>
    updateAttributes({
      source: JSON.stringify({ ...chart, ...patch }, null, 2),
    });
  return (
    <NodeViewWrapper
      as="figure"
      contentEditable={false}
      className="report-figure"
    >
      {preview && (
        <Image
          unoptimized
          width={width}
          height={width}
          src={preview}
          alt={f.caption || kind}
          style={{ height: "auto", maxWidth: "100%", width: width + "pt" }}
        />
      )}
      {error && <p role="alert">{error}</p>}
      <figcaption>
        {f.caption || (kind === "chart" ? "Data chart" : "Mermaid diagram")}
      </figcaption>
      <button type="button" onClick={() => setOpen(!open)}>
        {open ? "Done" : "Edit figure"}
      </button>
      {open && (
        <div className="fields">
          {chart && (
            <>
              <label>
                Chart type
                <select
                  value={chart.type}
                  onChange={(e) =>
                    changeChart({ type: e.target.value as ChartData["type"] })
                  }
                >
                  {chartTypes.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <label>
                Chart title
                <input
                  value={chart.title}
                  onChange={(e) => changeChart({ title: e.target.value })}
                />
              </label>
              {chart.data.map((row, i) => (
                <div className="toolbar" key={i}>
                  {(
                    [
                      "name",
                      ...(chart.type === "scatter" ? ["x" as const] : []),
                      "value",
                    ] as const
                  ).map((key) => (
                    <label key={key}>
                      {key}
                      <input
                        type={key === "name" ? "text" : "number"}
                        value={row[key] ?? i + 1}
                        onChange={(e) =>
                          changeChart({
                            data: chart.data.map((r, j) =>
                              i === j
                                ? {
                                    ...r,
                                    [key]:
                                      key === "name"
                                        ? e.target.value
                                        : Number(e.target.value),
                                  }
                                : r,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    disabled={chart.data.length === 1}
                    onClick={() =>
                      changeChart({
                        data: chart.data.filter((_, j) => i !== j),
                      })
                    }
                  >
                    Remove row
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  changeChart({
                    data: [...chart.data, { name: "Category", value: 1 }],
                  })
                }
              >
                Add row
              </button>
            </>
          )}
          <label>
            {kind === "chart" ? "Chart JSON" : "Mermaid source"}
            <textarea
              value={source}
              maxLength={32000}
              onChange={(e) => updateAttributes({ source: e.target.value })}
            />
          </label>
          <label>
            Caption
            <input
              value={f.caption}
              maxLength={300}
              onChange={(e) => updateAttributes({ caption: e.target.value })}
            />
          </label>
          <label>
            Print width (pt)
            <input
              type="number"
              min={72}
              max={520}
              defaultValue={width}
              onBlur={(e) =>
                updateAttributes({
                  width: Math.max(
                    72,
                    Math.min(520, Number(e.target.value) || 440),
                  ),
                })
              }
            />
          </label>
          <button type="button" onClick={() => setVersion(version + 1)}>
            Validate and preview
          </button>
          <button type="button" onClick={deleteNode}>
            Delete figure
          </button>
        </div>
      )}
    </NodeViewWrapper>
  );
}
