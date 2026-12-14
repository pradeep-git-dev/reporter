# Reporter — Progress Log

## 2026-12-11
- **Phase 1 (In Progress)**:
  - Scaffolded Next.js 16.5.1 + TypeScript + Tailwind CSS project.
  - Installed `zod@4.6.7`, `pdfmake@0.3.16`, `pdf-lib@1.17.1`, `vitest`.
  - Downloaded and bundled licensed TTF fonts (`LiberationSerif`, `LiberationSans`, `LiberationMono`, `Roboto`) under `fonts/` with `LICENSE` files.
  - Verified `pdfmake@0.3.16` `OutputDocumentServer`, `LayoutBuilder`, `section`, `toc`, and access policy APIs.

## Builder and PDF workflow

- Replaced the starter screen with a responsive landing page and built the report editor at `/builder`.
- Connected academic details, teams, selectable templates, chapter management, and formatting controls to the existing report model.
- Integrated TipTap tables and page breaks, IndexedDB autosave and restoration, and the PDF generation endpoint.
- Added a PDF.js preview with page navigation and free download of the generated file.
- Removed remote UI font downloads and the starter Tailwind loader. Production builds use Turbopack with plain CSS.
- Added endpoint tests for real PDF output, matching page counts, and input validation.
- Verified a 14-page urban bus reliability report in Chrome against the production server. The workflow covered team edits, template selection, a TipTap table and page break, draft restoration, preview navigation, a byte-for-byte download check, and mobile-width layout.
- Lint, TypeScript, all 17 tests, and the Turbopack production build passed.

## Phase 2 user feedback

- Hardened IndexedDB autosave, added backward-compatible draft restoration and a confirmed reset, and verified tab switching, refresh, and close/reopen against the production build.
- Added editable academic templates and placeholder substitution, logo upload and sizing, independent margins with unit conversion, numbering and running text controls, scoped borders, and three TOC styles.
- Added page jumps, first and last controls, zoom, fit-to-page, and page retention on PDF regeneration.
- Verified the production workflow in Chrome with a 20-page academic report containing four chapters and tables. Inspected the generated PDF for the requested margins, Roman numbering, TOC labels, edited acknowledgment, scoped running text, dashed borders, and logo removal. The download matched the preview response byte for byte.
- Lint, TypeScript, all 21 automated tests, and the Turbopack production build passed.

## Student workflow simplification

- Added step navigation, a secondary draft menu, a compact report page list, and one active template or chapter editor at a time.
- Rendered the four cover picker thumbnails from the PDF engine. Custom cover text keeps the selected design, and academic details can be inserted from the editor toolbar.
- Kept common formatting options visible and moved detailed settings into collapsible groups. The PDF preview can be hidden without losing its page position.
- Verified the full workflow in Chrome at 1440 px and 390 px, including tab switching, refresh, TOC exclusion, and byte-for-byte matching nine-page downloads.
- Lint, TypeScript, all 25 tests, and the production build passed.

## Phase 3.1 — Cover, certificate, tables, and contents

- Reworked the four A4 cover layouts and regenerated their thumbnails from PDF output. Oversized custom covers report a validation error instead of spilling onto another page.
- Added independent Bonafide Certificate visibility options, contextual table operations, and TOC editing in Templates.
- Inspected Poppler renders of all four covers with sample content and with a long title, long college name, logo, and 12 students. Chrome verified cell merge and split, rich HTML table paste, certificate and TOC draft restoration, and PDF generation.
- ESLint, TypeScript, 31 tests, and the production build passed.

## Phase 3.2 — Report types

- Added project, internship, and seminar report configurations to the shared builder, including distinct forms, cover defaults, templates, chapters, and formatting.
- Preserved legacy drafts as academic reports and verified that all three kinds reopen directly after restarting Chrome. Inspected their generated report covers.
- ESLint, TypeScript, 34 tests, and the production build passed.

## Phase 3.3 — Flexible downloads

- Added a bottom download action with full report, current page, section, and custom range modes. Section ranges come from final PDF layout, including cases where sections span or share pages.
- Extracted subsets directly from the preview PDF with pdf-lib. Added standalone generation with section-specific validation.
- Verified all download modes in Chrome with a 21-page report. Downloads did not trigger another render; the full download matched the preview bytes and the extracted current page matched the source page pixel for pixel in Poppler. On a mobile viewport, previewed and downloaded a cover and a cover-plus-certificate PDF from a partially completed draft.
- ESLint, TypeScript, all 39 tests, and the production build passed.

## Cover rendering corrections — Priority 1

- Root cause: cover templates used fixed gaps based on a compact-mode heuristic. The first PDF pass measured page positions for numbering, but cover layout never used the unoccupied height. With identical single-student inputs, the last text baseline was 423–452 points down the A4 page.
- The existing PDF layout pass now measures each cover after text wrapping, logo sizing, frame padding, and margins. A second pass assigns the free height to the groups that are present, balances exterior spacing, and places the academic year or final line lower. The same sample baselines now fall at 708–722 points. Oversized custom content still produces a one-page validation error with corrective guidance.
- The cover editor saves five logo placements and three size presets with the draft. The default uses a centred logo on centred covers, below the college name. It preserves the image aspect ratio and any existing saved logo dimensions until a preset is chosen. Hiding the cover logo leaves the shared upload available to the certificate.
- Regenerated the cover and report-type thumbnails from the corrected PDFs. Visually inspected 12 Poppler renders of all four designs across default, detailed, and edited scenarios. Checked short and long text, one to 12 students, optional fields, all logo placements and size presets, and one-page output. Desktop and mobile Chrome verified logo upload, persisted settings, and one-page PDF generation.
- ESLint, TypeScript, all 44 regression tests, and the production build passed. The manual-review PDFs are under `output/pdf/cover-review/`. Work stopped after Priority 1 for manual verification.

## Structured cover templates

- Added six report-type configurations with distinct section order, fonts, framing, and visual hierarchy. All use the existing measured A4 layout. Automatic gaps yield before explicit type sizes or spacing, and overfull covers return an actionable error.
- Generated and visually inspected the six default PDFs and twelve detailed or customized variants. Checked long names and titles, multiple students, increased and reduced logo sizes, an internship with both logos, reordered sections, extra captions, and per-element typography. Regenerated thumbnails from the default PDF exports.
- Added a structured cover editor with drag and drop, accessible move controls, optional sections, cover-specific text and typography, and individual logo controls. Switching asks before resetting a customized order and carries compatible edits and custom sections. Draft migration retains legacy cover content as rich text and preserves saved logo sizing and alignment.
- Preliminary-page root causes were two rendering paths for defaults and saved content, headings flattened to text, and dropped font attributes. Both paths now share the rich document, preserve heading inline styles and academic token formatting, and retain existing signature layouts.
- Verified template changes, draft restoration, organization and college logos, styled preliminary headings, and matching preview/download bytes in desktop and mobile Chrome. ESLint, TypeScript, all 60 tests, and the production build passed.
- The manual review packet is in `output/pdf/structured-cover-review/cover-review.pdf`. Chapter and preview UI work remain at the manual approval checkpoint.

### Complete report import and editable figures

Both chapter editing and reviewed imports write the existing IndexedDB chapter document. Figure blocks carry editable source, print width and captions. PNGs are generated for export, decoded with bounded Sharp inputs and inserted into pdfmake's existing multi-pass layout. The browser regression covers rich text, fourteen figures, correction of invalid Mermaid, draft restoration and full PDF download.
