# Reporter — Project Specification

## Overview
**Reporter** is a local-first academic PDF report generator built for college students (primarily AP and Telangana institutions). Students enter academic metadata, select and customize front/back matter templates, author or paste chapter content, configure academic formatting, preview the rendered PDF, and download it.

## Architecture
Modular monolith (Next.js App Router + TypeScript):
- `types/` — Shared TypeScript domain models (`ReportConfig`, `AcademicDetails`, `ReportPage`, `ChapterItem`, `FormattingSettings`, `PageNumberingSettings`, TipTap AST types).
- `presets/` — JSON formatting presets extensible per college/university.
- `lib/validation/` — Zod v4 schemas, HTML/URL/logo sanitization, payload limits.
- `lib/pricing.ts` — Isolated page-count pricing utility (1–25 pages: ₹10, 26–120 pages: ₹15, max 120 pages; not enforced).
- `lib/pdf/` — Server-side pdfmake 0.3.x engine, licensed font registry, TipTap-to-pdfmake converter, academic templates, multi-pass numbering/TOC/LOF/LOT resolver, and `pdf-lib` verification.
- `lib/drafts/` — IndexedDB local draft persistence + JSON import/export (Phase 3+).
- `app/api/pdf/generate/route.ts` — Single stateless PDF generation endpoint with concurrency and payload bounds (Phase 5).
- `app/` & `components/` — Landing page and responsive Report Builder UI (Phases 3–6).

## Key Technical Decisions
1. **pdfmake 0.3.16 + Multi-Pass Numbering**: pdfmake's built-in `toc` and `pageReference` only emit raw physical page indices. Reporter runs a deterministic multi-pass layout (Pass 1 measures exact node physical pages; Pass 2/3 resolves Roman front-matter numerals, custom Arabic start sections, hidden preliminary pages, TOC, List of Figures, and List of Tables).
2. **Embedded Licensed Fonts**: Bundles Liberation Serif (default Times-compatible academic serif), Liberation Sans, Liberation Mono, and Roboto (Apache/OFL/SIL) in `fonts/`.
3. **Security & Privacy**: Zero external URL fetching (`setUrlAccessPolicy(() => false)`), restricted local font access (`setLocalAccessPolicy`), strict PNG/JPEG data-URI logo validation, no permanent server storage, and no PII logging.
