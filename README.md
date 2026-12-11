# Reporter

Reporter builds academic project reports and seminars. Enter your academic details, write in chapters, and download the finished A4 PDF for free.

## Build a report

1. Open `/builder` and replace the sample academic details and team members with your own.
2. Choose the report pages and cover style. Edit preliminary sections and chapters with TipTap. Template text can insert report details with tokens such as `{{projectTitle}}` and `{{guideName}}`. Reset a template to restore its built-in content and styling.
3. Use **Formatting** to adjust margins in inches, centimetres, or millimetres, configure preliminary and main page numbering, and set headers, footers, borders, and heading styles. Choose a table, list, or dotted-leader TOC. The lists of figures and tables are optional and start disabled for new reports. An optional PNG, JPEG, or WebP logo keeps its aspect ratio.
4. Generate a preview, jump to any page, and zoom or fit the page before choosing **Download PDF**. Regenerating updates the TOC and page labels and keeps the current preview page when possible.

Reporter saves edits to IndexedDB and restores the latest draft on the same browser profile and site. Wait for **All changes saved** before closing the tab. **Reset draft** replaces the draft with the sample report after confirmation. Generating a PDF sends the current report to the same-origin server for rendering. The server returns the PDF directly without storing the draft.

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

`POST /api/pdf/generate` accepts a JSON `ReportConfig` and returns `application/pdf`, a suggested filename in `Content-Disposition`, and the rendered page count in `X-Page-Count`. Invalid reports return a JSON error. Requests are limited to 5 MB and generated reports to 50 pages.

## Known limitations

- Autosave keeps one report per browser profile and site. Clearing site data removes that copy. Draft history and import/export are pending.
- WebP uploads are converted to an aspect-preserving PNG in the browser. The PDF endpoint accepts embedded PNG and JPEG data.
- Reporter adjusts running text and border placement to fit available margins. Long headers and footers may be shortened.
- The preview shows the last generated PDF. Generate again after edits to refresh it.
