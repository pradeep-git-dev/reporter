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
  if (process.env.THEME_MODE) await page.getByRole("button", {name: process.env.THEME_MODE, exact:true}).click();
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
  const step = async (name) => button(name).click();
  await step("Details");
  await page.getByLabel("College", { exact: true }).fill("Earlier college");
  await page.getByLabel("College", { exact: true }).fill("Example College");
  await page.getByLabel("Roll number", { exact: true }).fill("TEST-02");
  await page.getByLabel("Roll number", { exact: true }).fill("TEST-01");
  await step("Templates");
  const designs = page.getByRole("group", { name: "Cover design" });
  await button("Edit Cover Page").click();
  await button("Edit Report title section").click();
  await page.getByLabel("Text to edit").selectOption("title");
  await page
    .getByLabel("Project or report title")
    .fill("Campus cover revision");
  page.once("dialog", (dialog) => dialog.accept());
  await designs.getByRole("radio").last().check();
  await button("Edit Report title section").click();
  await page.getByLabel("Text to edit").selectOption("title");
  assert.equal(
    await page.getByLabel("Project or report title").inputValue(),
    "Campus cover revision",
  );
  await button("Edit Acknowledgement").click();
  await page
    .getByRole("textbox", { name: "Report content" })
    .fill("Thanks to the transport team.");
  await step("Details");
  assert.equal(
    await page.getByLabel("College", { exact: true }).inputValue(),
    "Example College",
  );
  assert.equal(
    await page.getByLabel("Roll number", { exact: true }).inputValue(),
    "TEST-01",
  );
  await step("Chapters");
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
  await step("Formatting");
  await page.getByLabel("Font size", { exact: true }).fill("13");
  await step("Chapters");
  assert.match(await paste.inputValue(), /Campus survey/);
  await button("Review structure").click();
  await button("Edit").click();
  assert.equal(await page.locator(".tiptap table td").count(), 2);
  await page.locator(".tiptap table td").first().click();
  await page.getByText("Table options", {exact:true}).click();
  await button("Add row below").click();
  assert.equal(await page.locator(".tiptap table td").count(), 4);
  await page.locator(".tiptap table td").nth(2).click();
  await page.keyboard.insertText("Bus line");
  assert.match(await page.locator(".tiptap table").innerText(), /Bus line/);
  assert.equal(
    await page.locator(".tiptap strong em, .tiptap em strong").count(),
    1,
  );
  await page.getByLabel("Chapter title").fill("Survey observations");
  await page.getByLabel("Content creation").selectOption("chapters");
  await page.getByText("All changes saved", { exact: true }).waitFor();
  await page.reload();
  await step("Chapters");
  await page.getByLabel("Content creation").selectOption("import");
  assert.match(
    await page.locator(".chapter-list-row").innerText(),
    /Survey observations/,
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
  await page.getByText("All changes saved", { exact: true }).waitFor();
  await page.reload();
  await button("Chapters").click();
  assert.equal(await page.locator(".chapter-list-row").count(), 2);
  await button("Edit").first().click();
  assert.equal(
    await page.getByLabel("Chapter title").inputValue(),
    "Survey observations",
  );
  assert.match(
    await page.getByRole("textbox", { name: "Report content" }).innerText(),
    /Campus survey/,
  );
  await button("Edit").click();
  await button("Edit").click();
  await button("Done").click();
  await step("Templates");
  await button("Edit Acknowledgement").click();
  assert.match(
    await page.getByRole("textbox", { name: "Report content" }).innerText(),
    /transport team/,
  );
  await step("Formatting");
  assert.equal(
    await page.getByLabel("Font size", { exact: true }).inputValue(),
    "13",
  );
  await step("Chapters");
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
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdfTask = getDocument({ data: new Uint8Array(bytes) });
  const document = await pdfTask.promise;
  assert.equal(document.numPages, Number(pdf.headers()["x-page-count"]));
  const pages = await Promise.all(
    Array.from({ length: document.numPages }, async (_, index) => {
      const text = await (await document.getPage(index + 1)).getTextContent();
      return text.items.map((item) => item.str ?? "").join(" ");
    }),
  );
  assert.match(pages.join(" "), /Campus cover revision/i);
  assert.match(pages.join(" "), /Survey observations/i);
  assert.match(pages.join(" "), /Route.*Passengers/s);
  assert.match(pages.join(" "), /Bus line/);
  assert.match(pages.join(" "), /Campus architecture/);
  assert.match(pages.join(" "), /We model the report workflow/);
  await pdfTask.destroy();
  assert.equal(await page.locator(".chapter-list-row").count(), 2);
  await page.getByRole("group", {name:"PDF page navigation"}).getByText(/Page 1 of/).waitFor();
  const canvas = page.locator(".canvas-wrap canvas");
  await page.waitForFunction(() => {
    const node = document.querySelector(".canvas-wrap canvas");
    const pixel = node?.getContext("2d")?.getImageData(5, 5, 1, 1).data;
    return pixel && pixel[0] > 245 && pixel[1] > 245 && pixel[2] > 245 && pixel[3] === 255;
  });
  assert.equal(await canvas.evaluate(node => getComputedStyle(node).backgroundColor), "rgb(255, 255, 255)");
  await page.getByRole("group", {name:"PDF page navigation"}).getByRole("button",{name:"Next",exact:true}).click();
  await page.getByRole("group", {name:"PDF page navigation"}).getByText(/Page 2 of/).waitFor();
  if(process.env.SCREENSHOT_DIR) await page.screenshot({path: `${process.env.SCREENSHOT_DIR}/preview-${process.env.VIEWPORT_WIDTH ?? "1280"}-${process.env.THEME_MODE ?? "default"}.png`});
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
