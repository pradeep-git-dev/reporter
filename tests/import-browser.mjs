// Run against npm start. Set CHROME_EXECUTABLE to a local Chromium binary.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE,
});
try {
  const page = await browser.newPage({
    viewport: {
      width: Number(process.env.VIEWPORT_WIDTH) || 1280,
      height: 900,
    },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(
    (process.env.REPORTER_URL ?? "http://localhost:3000") + "/builder",
  );
  await page.getByRole("button", { name: /^Academic Project Report/ }).click();
  for (const [label, value] of Object.entries({
    College: "Example College",
    University: "Example University",
    Degree: "Bachelor of Engineering",
    Department: "Computer Science",
    "Academic year": "2025–26",
    "Student 1 name": "Sample Author",
    "Roll number": "TEST-01",
    "Project title": "Campus transport analysis",
  }))
    await page.getByLabel(label, { exact: true }).fill(value);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Chapters").click();
  await page.getByLabel("Content creation").selectOption("import");
  const paste = page.getByLabel("Paste your report");
  await paste.evaluate((el) => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      '<h1>Observations</h1><p><span style="font-weight:700;font-style:italic">Campus survey</span></p><table><tr><td>Route</td><td>Passengers</td></tr></table>',
    );
    data.setData("text/plain", "Observations\nCampus survey\nRoute Passengers");
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await button("Review structure").click();
  await button("Edit").click();
  assert.equal(await page.locator(".tiptap table td").count(), 2);
  assert.equal(
    await page.locator(".tiptap strong em, .tiptap em strong").count(),
    1,
  );
  await page.getByRole("button", { name: /Confirm import/ }).click();
  await page.getByLabel("Content creation").selectOption("import");
  const diagrams = [
    "flowchart TD\n A --> B",
    "sequenceDiagram\n Alice->>Bob: Query",
    "classDiagram\n Student --> Project",
    "erDiagram\n STUDENT ||--o{ REPORT : writes",
    "stateDiagram-v2\n [*] --> Editing\n Editing --> Submitted",
    "gantt\n title Report schedule\n dateFormat YYYY-MM-DD\n section Fieldwork\n Survey :2026-01-01, 5d",
    'pie title Sample\n "Completed" : 40\n "Pending" : 10',
    "mindmap\n root((Transport))\n  Bus\n  Train",
    "timeline\n title Study\n 2025 : Survey\n 2026 : Results",
  ];
  const block = (lang, src) => "```" + lang + "\n" + src + "\n```";
  const charts = ["pie", "bar", "line", "scatter", "histogram"].map((type) =>
    block(
      "chart",
      JSON.stringify({
        type,
        title: "Analysis",
        data: [
          { name: "A", value: 12 },
          { name: "B", value: 18 },
        ],
      }),
    ),
  );
  await paste.fill(
    [
      "CHAPTER 2: Analysis",
      "2.1 Methods",
      "We model the report workflow.",
      ...diagrams.map((s) => block("mermaid", s)),
      "### Results",
      ...charts,
    ].join("\n\n"),
  );
  await button("Review structure").click();
  await page.getByRole("button", { name: /Confirm import/ }).click();
  await button("Edit").last().click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".report-figure img").length === 14 ||
      document.querySelector(".report-figure [role=alert]"),
    null,
    { timeout: 30000 },
  );
  assert.deepEqual(
    await page.locator(".report-figure [role=alert]").allTextContents(),
    [],
  );
  await page.waitForFunction(
    () => document.querySelectorAll(".report-figure img").length === 14,
  );
  const first = page.locator(".report-figure").first();
  await first.getByRole("button", { name: "Edit figure" }).click();
  const source = first.getByLabel("Mermaid source");
  await source.fill("invalid diagram");
  await first.getByRole("alert").waitFor();
  assert.equal(await source.inputValue(), "invalid diagram");
  await source.fill("%%{init: {}}%%\nflowchart TD\nA-->B");
  await first.getByText(/directives, links/).waitFor();
  await source.fill(diagrams[0]);
  await first.locator("img").waitFor();
  await first.getByLabel("Caption").fill("Campus architecture");
  await page.reload();
  await button("Chapters").click();
  assert.equal(await page.locator(".chapter-list-row").count(), 2);
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/pdf/generate"),
    { timeout: 30000 },
  );
  await button("Generate PDF").click();
  const pdf = await response;
  assert.equal(pdf.status(), 200, pdf.status() === 200 ? "" : await pdf.text());
  const bytes = await pdf.body();
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.ok(
    (bytes.toString("latin1").match(/\/Subtype \/Image/g) ?? []).length >= 14,
  );
  const download = page.waitForEvent("download");
  await button("Download PDF").click();
  assert.deepEqual(await readFile(await (await download).path()), bytes);
  assert.deepEqual(errors, []);
  console.log(
    "Rich text, tables, fourteen figures, draft restoration, PDF preview and download passed.",
  );
} finally {
  await browser.close();
}
