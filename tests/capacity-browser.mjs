// Run against a production server, with CHROME_EXECUTABLE pointing to Chromium.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto((process.env.REPORTER_URL ?? "http://localhost:3000") + "/builder");
  const button = name => page.getByRole("button", { name, exact: true });
  await page.getByRole("button", { name: /^Academic Project Report/ }).click();
  for (const [label, value] of Object.entries({
    College: "Example College", University: "Example University", Degree: "Bachelor of Engineering",
    Department: "Computer Science", "Academic year": "2025–26", "Student 1 name": "Sample Author",
    "Roll number": "TEST-01", "Project title": "Capacity validation report",
  })) await page.getByLabel(label, { exact: true }).fill(value);
  await button("Templates").click();
  const pages = page.locator(".report-page-list").getByRole("checkbox");
  for (const checkbox of await pages.all()) {
    if ((await checkbox.getAttribute("aria-label")) !== "Include Cover Page" && await checkbox.isChecked()) await checkbox.uncheck();
  }
  assert.equal(await pages.and(page.locator(":checked")).count(), 1);

  await button("Chapters").click();
  await page.getByLabel("Content creation").selectOption("import");
  const source = page.getByLabel("Paste your report");
  await source.evaluate(element => {
    const blocks = Array.from({ length: 119 }, (_, index) => {
      const number = index + 2;
      const chart = '{"type":"bar","title":"Student survey","data":[{"name":"A","value":17},{"name":"B","value":23}]}';
      const figure = index % 2 ? `<pre><code class="language-chart">${chart}</code></pre>`
        : '<pre><code class="language-mermaid">flowchart TD\n A --> B</code></pre>';
      return `${index ? "<div data-page-break></div>" : ""}<h2>Study section ${number}</h2><p>Verified report content on physical page ${number}.</p>${figure}`;
    });
    const data = new DataTransfer();
    data.setData("text/html", "<h1>Transport studies</h1>" + blocks.join(""));
    data.setData("text/plain", "Transport studies");
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await button("Review structure").click();
  await page.getByRole("button", { name: /Confirm import/ }).click();
  await page.getByText("All changes saved", { exact: true }).waitFor();

  const responsePromise = page.waitForResponse(response => response.url().endsWith("/api/pdf/generate"), { timeout: 120000 });
  await button("Generate PDF").click();
  const response = await responsePromise;
  assert.equal(response.status(), 200, response.status() === 200 ? "" : await response.text());
  const bytes = await response.body();
  assert.equal(Number(response.headers()["x-page-count"]), 120);
  assert.equal(Number(response.headers()["x-pdf-bytes"]), bytes.length);
  assert.ok(bytes.length < 5_000_000);
  const request = response.request();
  const requestBodySize = Number(response.headers()["x-report-request-bytes"]);
  assert.ok(requestBodySize > 0 && requestBodySize < 4_400_000);
  assert.equal(request.headers()["content-type"], "application/x-reporter-gzip");

  const loading = getDocument({ data: new Uint8Array(bytes) });
  const pdf = await loading.promise;
  assert.equal(pdf.numPages, 120);
  const lastPage = await (await pdf.getPage(120)).getTextContent();
  assert.match(lastPage.items.map(item => item.str ?? "").join(" "), /physical page 120/);
  await loading.destroy();

  await page.getByText(/120 pages ·/).first().waitFor();
  const download = page.waitForEvent("download");
  await button("Download PDF").click();
  assert.deepEqual(await readFile(await (await download).path()), bytes);
  await page.reload();
  await button("Chapters").click();
  assert.match(await page.locator(".chapter-list-row").innerText(), /Transport studies/);
  console.log(`120-page production browser PDF: ${bytes.length} bytes; compressed request: ${requestBodySize} bytes; 119 figure placements.`);
} finally { await browser.close(); }
