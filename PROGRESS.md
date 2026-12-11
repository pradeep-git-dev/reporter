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
