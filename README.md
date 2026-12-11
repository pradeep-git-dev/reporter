# Reporter

Reporter is an early-stage academic PDF generator for college project reports and seminars. The PDF engine is available as a server-side library under `lib/pdf/`. The browser opens the default Next.js starter page.

## Implemented features

- Three formatting presets for engineering reports, general academic reports, and compact seminars.
- Zod report schemas, rich-text sanitization, and validation of embedded PNG and JPEG logos.
- PDF templates for academic front and back matter, including four cover styles, certificates, references, and appendices.
- TipTap JSON conversion for chapters, lists, tables, and page breaks. The renderer supports configurable Roman and Arabic page numbering, a table of contents, and lists of figures and tables.
- A rendered page count, optional enforcement of the 50-page limit, and pricing metadata.

## Technology stack

Next.js 16.5.1 App Router, React 19, TypeScript, Tailwind CSS 4, Zod 4, pdfmake, and pdf-lib. Report fonts are bundled with their licenses. ESLint and Vitest cover repository checks.

## Local setup

Use Node.js 24 LTS and npm from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Local setup requires no environment variables. The production build needs access to Google Fonts for the starter page's Geist fonts.

```sh
npm run lint
npx tsc --noEmit
npm test
npm run build
```

The tests cover validation, pricing, and PDF generation. The PDF tests show how to invoke the library with sample report data.

## Known limitations

- The report builder, rich-text editor, PDF preview and download API, and browser draft persistence are pending.
- Payments, authentication, and database integration are outside the current implementation.
