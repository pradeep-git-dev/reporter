import { describe, expect, it } from "vitest";
import { reportConfigSchema } from "@/lib/validation/reportSchema";
import {
  sanitizeHtmlString,
  sanitizeLinkUrl,
  sanitizeTipTapDoc,
  validateLogoDataUri,
} from "@/lib/validation/sanitize";
import {
  buildSinglePageReport,
  createSamplePngLogoDataUri,
} from "./fixtures/sampleReports";

describe("Validation and Sanitization", () => {
  it("validates a well-formed report config with PNG logo", () => {
    const report = buildSinglePageReport();
    report.academic.collegeLogo = createSamplePngLogoDataUri();
    const parsed = reportConfigSchema.safeParse(report);
    expect(parsed.success).toBe(true);
  });

  it("rejects SVG or external HTTP URLs as college logo", () => {
    expect(validateLogoDataUri("https://example.com/logo.png").valid).toBe(false);
    expect(
      validateLogoDataUri("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=").valid
    ).toBe(false);
    expect(
      validateLogoDataUri("data:image/png;base64,notreallypngdata").valid
    ).toBe(false);

    const report = buildSinglePageReport();
    report.academic.collegeLogo = "https://evil.test/logo.png";
    const parsed = reportConfigSchema.safeParse(report);
    expect(parsed.success).toBe(false);
  });

  it("strips dangerous HTML tags, handlers, and javascript URLs", () => {
    const dirty =
      '<p onclick="alert(1)">Hello</p><script>evil()</script><a href="javascript:alert(1)">click</a><iframe src="https://x.test"></iframe>';
    const clean = sanitizeHtmlString(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
  });

  it("sanitizes TipTap AST nodes and unsafe link marks", () => {
    const clean = sanitizeTipTapDoc({
      type: "doc",
      content: [
        {
          type: "scriptNode",
          content: [{ type: "text", text: "bad" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Unsafe link",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
            {
              type: "text",
              text: "Safe link",
              marks: [{ type: "link", attrs: { href: "https://jntuh.ac.in" } }],
            },
          ],
        },
      ],
    });

    expect(clean.content).toHaveLength(1);
    const para = clean.content[0];
    expect(para.content?.[0].marks).toBeUndefined();
    expect(para.content?.[1].marks?.[0].attrs?.href).toBe("https://jntuh.ac.in");
    expect(sanitizeLinkUrl("data:text/html,<script>")).toBeNull();
  });
});
