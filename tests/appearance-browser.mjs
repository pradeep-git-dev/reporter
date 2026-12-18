// Run against the production server, with CHROME_EXECUTABLE pointing to Chromium.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE });
const url = process.env.REPORTER_URL ?? "http://localhost:3000";
try {
  for (const width of [1440, 1024, 768, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: "light" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const button = name => page.getByRole("button", { name, exact: true });
    const theme = expected => page.waitForFunction(value => document.documentElement.dataset.theme === value, expected);
    const noOverflow = async () => {
      const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(dimensions[0] <= dimensions[1] + 1, `Layout overflow at ${width}px: ${dimensions[0]}`);
    };

    await page.goto(url);
    await page.getByText("No saved report yet").waitFor();
    await theme("light");
    await noOverflow();
    await page.waitForFunction(() => [...document.querySelectorAll(".dashboard img")].every(img => img.complete && img.naturalWidth > 0));
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/dashboard-${width}-light.png`, fullPage: true });

    await button("Dark").click();
    await theme("dark");
    await page.reload();
    await theme("dark");
    await page.getByText("No saved report yet").waitFor();
    assert.equal(await button("Dark").getAttribute("aria-pressed"), "true");
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/dashboard-${width}-dark.png`, fullPage: true });
    await button("System").click();
    await theme("light");
    await page.emulateMedia({ colorScheme: "dark" });
    await theme("dark");
    await button("Light").click();
    await theme("light");
    await page.reload();
    await theme("light");
    await button("System").click();
    await theme("dark");

    await page.getByRole("link", { name: "New Report", exact: true }).click();
    await page.getByRole("button", { name: /^Academic Project Report/ }).click();
    await page.getByLabel("Project title").fill("Editorial sample draft");
    await page.getByLabel("College", { exact: true }).fill("Sample college");
    await page.getByText("All changes saved", { exact: true }).waitFor();
    await noOverflow();
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/builder-${width}-dark.png`, fullPage: true });
    await button("Light").click();
    await theme("light");
    await page.getByRole("button", { name: "Chapters", exact: true }).click();
    await button("Add Chapter").click();
    await button("Edit").click();
    await page.getByRole("textbox", { name: "Report content" }).fill("A saved chapter in the editorial workspace.");
    await page.getByText("All changes saved", { exact: true }).waitFor();
    await noOverflow();
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/editor-${width}-light.png`, fullPage: true });
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.locator(".recent-row").getByText("Editorial sample draft", { exact: true }).waitFor();
    assert.equal(await page.locator(".metric-card").filter({hasText:"Chapters"}).locator("strong").innerText(), "1");
    assert.match(await page.locator(".recent-row").innerText(), /Saved locally/);
    await page.getByRole("link", { name: /Internship Report/ }).click();
    const suggestion = page.getByRole("button", { name: /^Internship Report/ });
    await suggestion.waitFor();
    assert.match(await suggestion.getAttribute("class"), /suggested-template/);
    await button("Back to draft").click();
    await button("Details").click();
    assert.equal(await page.getByLabel("Project title").inputValue(), "Editorial sample draft");
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.getByRole("link", { name: "New Report", exact: true }).click();
    await page.getByRole("button", { name: /^Seminar Report/ }).waitFor();
    page.once("dialog", dialog => dialog.dismiss());
    await page.getByRole("button", { name: /^Seminar Report/ }).click();
    await button("Back to draft").click();
    await button("Details").click();
    assert.equal(await page.getByLabel("Project title").inputValue(), "Editorial sample draft");
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`Appearance, navigation and saved dashboard verified at ${width}px.`);
  }
} finally { await browser.close(); }
