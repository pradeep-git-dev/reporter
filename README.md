# Reporter

Reporter builds academic project reports and seminars. Enter your academic details, write in chapters, and download the finished A4 PDF for free.

## Build a report

1. Open `/builder` and replace the sample academic details and team members with your own.
2. Choose the report pages and cover style. Edit template text and chapter content with TipTap. The toolbar supports headings, lists, tables, and explicit page breaks.
3. Choose a formatting preset and adjust fonts, spacing, margins, borders, or page numbering.
4. Generate a preview, inspect the rendered PDF page by page, and choose **Download PDF**. Generate a new preview after editing to refresh the file.

Reporter restores the latest draft from IndexedDB on the same browser profile and site. Generating a PDF sends the current report to the same-origin server for rendering. The server returns the PDF directly without storing the draft.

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
- The builder exposes common formatting controls. Some advanced numbering and table-of-contents options are available only through the report model.
- The preview shows the last generated PDF. Edited content appears after generating it again.
