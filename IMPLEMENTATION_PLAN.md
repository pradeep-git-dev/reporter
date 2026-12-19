# Reporter — Implementation Plan

## Phase 1: Foundation
- [x] Initialize Next.js 16 (App Router, TypeScript, Tailwind CSS) and Git repository.
- [ ] Install core dependencies (`zod`, `pdfmake`, `pdf-lib`, `vitest`) and licensed TTF fonts (`fonts/`).
- [ ] Create `types/report.ts`, `presets/*.json`, `lib/pricing.ts`, and `lib/validation/` (Zod schemas + sanitization).

## Phase 2: PDF Engine
- [ ] Configure `lib/pdf/fonts.ts` with embedded fonts and strict URL/local access policies.
- [ ] Implement `lib/pdf/units.ts` and `lib/pdf/converter.ts` (TipTap AST -> pdfmake: headings, paragraphs, marks, lists, code blocks, multi-page tables with repeated headers + spans, page breaks, blank pages, screenshot placeholders).
- [ ] Implement `lib/pdf/templates.ts` (Cover variants 1–4, Title, Bonafide, Declaration, Submission, Approval, Acknowledgement, Abstract, TOC, LOF, LOT, References, Appendix, Custom).
- [ ] Implement `lib/pdf/numbering.ts` and `lib/pdf/renderer.ts` (multi-pass page number resolution, borders, `pdf-lib` verification, 120-page and strict 5 MB enforcement).
- [ ] Write automated Vitest suite + generate and visually inspect representative 1, 20, 25, 26, 50, 100, and 120-page sample PDFs.

## Phase 3: Report Builder UI
- [ ] Academic details form (dynamic students, optional faculty, logo uploader).
- [ ] Page manager (add, remove, duplicate, reorder, edit template content, cover variant selector).
- [ ] Chapter manager & formatting controls (presets, fonts, margins, spacing, borders, numbering, TOC).

## Phase 4: Rich-Text Editor
- [ ] TipTap editor with Markdown/Word/ChatGPT paste sanitization, tables + captions, manual page/blank breaks, and screenshot placeholders.

## Phase 5: Preview & Download API
- [ ] `POST /api/pdf/generate` with concurrency semaphore, validation, and direct PDF byte response.
- [ ] PDF.js previewer with zoom, fit-width, page navigation, fullscreen, outdated indicator, and sanitized filename download.

## Phase 6: Polish & Drafts
- [ ] IndexedDB auto-save, multi-draft management, JSON import/export.
- [ ] Landing page and responsive desktop/mobile builder layouts.

## Phase 7: Final Verification
- [ ] End-to-end verification, security review, lint, typecheck, test suite, and production build.
