import { z } from "zod";

export const chartTypes = [
  "pie",
  "bar",
  "line",
  "scatter",
  "histogram",
] as const;
const chartSchema = z.object({
  type: z.enum(chartTypes),
  title: z.string().max(160).default(""),
  data: z
    .array(
      z.object({
        name: z.string().max(80),
        value: z.number().finite(),
        x: z.number().finite().optional(),
      }),
    )
    .min(1)
    .max(500),
});
export type ChartData = z.infer<typeof chartSchema>;

export function parseChart(source: string) {
  const result = chartSchema.safeParse(JSON.parse(source));
  if (!result.success)
    throw new Error(
      "Choose a chart type and supply 1–500 rows with a name and numeric value.",
    );
  if (
    result.data.type === "pie" &&
    (result.data.data.some((row) => row.value < 0) ||
      !result.data.data.some((row) => row.value > 0))
  ) {
    throw new Error("Pie values must be nonnegative with a positive total.");
  }
  return result.data;
}

export function histogram(values: number[]) {
  const min = Math.min(...values),
    max = Math.max(...values);
  const count = min === max ? 1 : Math.ceil(Math.sqrt(values.length));
  const step = (max - min) / count || 1;
  const bins = Array.from({ length: count }, (_, i) => ({
    name: String(Number((min + step * i).toPrecision(4))),
    value: 0,
  }));
  for (const value of values)
    bins[Math.min(count - 1, Math.floor((value - min) / step))].value++;
  return bins;
}
