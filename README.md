# Reporter

Reporter builds academic project reports and seminars. Enter your academic details, write in chapters, and download the finished A4 PDF for free.

## Build a report

1. Open `/builder` and choose an academic project, internship, or seminar report. Enter the relevant details. Existing drafts open directly, and **New report** under **Draft options** lets you switch types after confirming.
2. In **Templates**, choose a cover designed for your report type. **Edit Cover Page** lets you reorder sections, hide optional details, add captions, or format individual text. Cover edits stay on the cover. Internship templates can show both college and organization logos. Edited preliminary pages preserve rich typography and their standard signatures.
3. Write in **Chapters**. Choose table dimensions when inserting a table, and use **Table options** from inside it to change the grid or merge selected cells. Then keep the default formatting or adjust the preset, font, spacing, page numbers, and border. **Advanced settings** contains margins, pagination, headers and footers, heading styles, TOC options, and individual page formatting. An optional PNG, JPEG, or WebP logo keeps its aspect ratio.
4. Choose **Generate PDF** and inspect the preview. Use **Download options** to save the full report, current page, selected sections, or a range such as `2, 5, 8–10`. Extracted pages retain their printed numbering.
5. To prepare a cover, certificate, or another section on its own, choose **Generate selected pages** and preview your selection. Reporter checks the details required for those sections.

Reporter saves edits to IndexedDB and restores the latest draft on the same browser profile and site. Wait for **All changes saved** before closing the tab. **Reset draft** under **Draft options** restores the selected report type’s defaults after confirmation. Generating a PDF sends the current report to the same-origin server for rendering. The server returns the PDF directly without storing the draft.

## Technology stack

Next.js 16.5.1 App Router, React 19, TypeScript, CSS, TipTap, IndexedDB, Zod, pdfmake, pdf-lib, and PDF.js. Report fonts are bundled with their licenses. The interface uses system fonts.

## Local setup

Use Node.js 24 LTS and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No environment variables are required. The build does not fetch fonts.

```sh
npm run lint
npx next typegen
npx tsc --noEmit
npm test
npm run build
npm start
```

## PDF endpoint

`POST /api/pdf/generate` accepts a JSON `ReportConfig` and returns `application/pdf`, a suggested filename in `Content-Disposition`, the rendered page count in `X-Page-Count`, and section ranges in `X-Report-Sections`. Each range is `[kind, index, firstPage, lastPage]`, with a zero-based index in the submitted template or chapter list and one-based physical page numbers. For standalone generation, send `{ "mode": "standalone", "report": ... }` with only the chosen sections enabled. Invalid reports return a JSON error. Reports support up to 120 physical pages and the finished PDF must be strictly under 5,000,000 bytes. The response includes the verified file size in `X-PDF-Bytes` and the actual received request size in `X-Report-Request-Bytes`. The API streams validated PDF bytes so the 4.5 MB buffered-response limit does not truncate files. Plain JSON or compressed JSON (`application/x-reporter-gzip`) is accepted within a 4.4 MB request limit and 48 MB decoded limit. The builder deduplicates assets, compresses requests and adaptively optimizes images when needed.

## Known limitations

- Autosave keeps one report per browser profile and site. Clearing site data removes that copy. Draft history and full draft-file backup are pending.
- WebP uploads are converted to an aspect-preserving PNG in the browser. The PDF endpoint accepts embedded PNG and JPEG data.
- Reporter adjusts running text and border placement to fit available margins. Long headers and footers may be shortened.
- The preview shows the last generated PDF. Generate again after edits to refresh it.
- Downloads include whole physical pages. When two sections share a page, selecting either includes that page.
- Covers are limited to one A4 page. If edited content exceeds that space, shorten the text or reduce font sizes, logo size, or section spacing. Legacy cover prose is kept as one editable rich-text section.

### Importing a report and adding figures

In **Chapters**, choose **Import complete report** and paste text, Markdown, or rich text copied from Word or Google Docs. Review chapter boundaries, edit the outline, then confirm to append chapters to the current draft. Existing chapters remain available. Use numbered headings, Markdown headings or document heading styles for the most predictable results. Lists and tables need structural markup to preserve their layout. The importer accepts up to 500,000 characters within Reporter's 30-chapter limit.

Use **Figures** in a chapter editor, or paste fenced `mermaid` and `chart` blocks. Chart JSON accepts a type (pie, bar, line, scatter or histogram), a title, and up to 500 data rows with a name and numeric value. Scatter rows can also specify a numeric x coordinate. Histograms group the values into equal-width bins. Edit a figure to preview changes, adjust its print width or add a caption.

Drafts store the source and chart data. Before submitting a PDF request the browser renders figures with Mermaid or ECharts, sanitizes the SVG and rasterizes it on a white canvas at three pixels per requested print point (up to 2,400 pixels per side). It caches recent PNGs by content hash. Reporter's existing pdfmake pagination resolves chapter, heading and figure references after layout. Enable **List of Figures** under Templates to print the index.

External resources, Mermaid configuration directives and diagrams requiring HTML labels are unsupported. Correct a figure flagged by the editor before exporting. The renderer compresses streams, subsets fonts, reuses identical image objects and optimizes images before layout. If the result is too large, progressively smaller or reduced-palette images are tried with pagination recalculated. Selectable text and tables stay as PDF content. The server limits decoded unique image area to 300 megapixels and individual figure dimensions to 2,400 pixels. Extremely complex reports may need smaller images or selected-page exports to meet the 5 MB limit. The rendering workflow requires a browser with Web Crypto on HTTPS or localhost.

Run the production browser checks with a local Chromium executable and a running Reporter server:

```sh
CHROME_EXECUTABLE=/path/to/chrome REPORTER_URL=http://localhost:3000 node tests/import-browser.mjs
```
