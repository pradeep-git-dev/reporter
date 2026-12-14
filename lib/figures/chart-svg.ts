import { init, use as registerCharts } from "echarts/core";
import { BarChart, PieChart, ScatterChart, LineChart } from "echarts/charts";
import { GridComponent, TitleComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { histogram, parseChart } from "./chart";

registerCharts([
  BarChart,
  PieChart,
  ScatterChart,
  LineChart,
  GridComponent,
  TitleComponent,
  SVGRenderer,
]);
export function chartSvg(source: string) {
  const { type, title, data } = parseChart(source);
  const chart = init(null, undefined, {
    renderer: "svg",
    ssr: true,
    width: 720,
    height: 440,
  });
  try {
    const rows =
      type === "histogram" ? histogram(data.map((row) => row.value)) : data;
    chart.setOption({
      animation: false,
      title: { text: title, left: "center" },
      ...(type === "pie"
        ? {}
        : {
            grid: { left: 70, bottom: 70 },
            yAxis: { type: "value" },
            xAxis:
              type === "scatter"
                ? { type: "value" }
                : { type: "category", data: rows.map((row) => row.name) },
          }),
      series: [
        {
          type: type === "histogram" ? "bar" : type,
          radius: "55%",
          data:
            type === "pie"
              ? rows
              : type === "scatter"
                ? data.map((row, i) => [row.x ?? i + 1, row.value])
                : rows.map((row) => row.value),
        },
      ],
    });
    return chart.renderToSVGString();
  } finally {
    chart.dispose();
  }
}
