# Kavach PDF

**PDF tools that never upload your files.** 52 tools for PDFs, images and documents — including AI redaction for Indian documents — running entirely in your browser. No uploads, no account, no subscription.

Most online PDF tools make you upload your Aadhaar card, bank statements, marksheets and contracts to their servers, then push a subscription. Kavach PDF does the work in your browser tab instead. There is no server behind it to upload to. Load the page once and it keeps working with the internet switched off; install it as an app and it works offline like a native tool.

**Version 6.5.0** · Built by Nitesh Babu

## Headline feature: AI Redaction

Before you share a document, Kavach scans it for sensitive identifiers and blurs them out permanently:

- **Aadhaar numbers** — plain or 4-4-4 spaced, validated with the **Verhoeff checksum** UIDAI uses, so random 12-digit numbers (order IDs, reference numbers) are *not* flagged
- **ATM / debit / credit card numbers** — 13–19 digits, plain or grouped (4-4-4-4, Amex 4-6-5), validated with the **Luhn checksum**, network labelled (Visa / Mastercard / RuPay / Amex)
- **PAN** — with holder-type letter validation
- **Indian mobile numbers** — plain, 5-5 split, +91 / (+91) / 91- prefixes and trunk-zero (0…) forms; known landline shapes (080, 011, 079…) excluded unless labelled as mobile
- **Email addresses** and **IFSC codes**

You review grouped detections (values shown masked, e.g. `Visa •••• 1111`), toggle types on/off, preview the blur, and can drag your own manual boxes. Masking is **blur by default** (solid black is a toggle): pages with redactions are rasterised and the masked regions are destroyed in the pixels — strong pixelation followed by blur at export resolution, so digits cannot be recovered by sharpening or upscaling. The hidden text is not present in the output file at all. Clean pages are copied unchanged, keeping their selectable text. Scanned PDFs (no text layer) can be read with the built-in OCR engine first, then scanned for the same details.

## All 52 tools

**AI Tools (4):** AI Redaction (Aadhaar, ATM/debit/credit card, PAN, mobile, email, IFSC), AI Summarizer (extractive, on-device), Translate (Chrome's on-device Translator API; honest message where unavailable — text is never sent to a translation service), OCR PDF (Tesseract bundled locally; text output + searchable PDF)

**Organise PDF (12):** Merge, Split, Delete pages, Duplicate pages, Extract pages, Insert blank pages, Insert pages from another PDF, Replace pages, Reorder pages, Reverse page order, Rotate pages, Repair PDF

**Convert to PDF (5):** Images to PDF, Word to PDF (DOCX), PowerPoint to PDF, Excel to PDF, HTML to PDF (sandboxed render, external resources blocked)

**Convert from PDF (6):** PDF to images (JPG/PNG), PDF to Word, PDF to PowerPoint, PDF to Excel, PDF to Markdown, Extract text

**Edit & Annotate (6):** Annotate PDF (pen / highlight / arrows / text), Watermark, Page numbers, Metadata editor, Sign PDF, Compress PDF

**Secure (2):** Protect PDF (AES-256 password), Unlock PDF (with known password)

**Image Tools (7):** Compress, Resize, Crop, Rotate & flip, Convert format (JPG/PNG/WebP), Remove photo metadata (EXIF/GPS strip with a report of what was found), SVG converter — batch mode with ZIP download

**Automation (1):** Workflow builder — chain steps (merge, rotate, delete/extract pages, reverse, watermark, page numbers, compress, redact, clean/set metadata, protect), presets included (*Share safely*, *Assignment submit*, *Lock & send*), saved workflows stored only in your browser, passwords never saved

**Utilities (9):** QR Code Generator, Password Generator, Word Counter, JSON formatter/validator, Base64 encode/decode, Hash generator (SHA-1/256/384/512), UUID generator, Unit converter, CSV ↔ Excel

The header **Menu** button opens every tool in one panel, grouped by category with a filter, so you can jump straight to the tool you need from anywhere. Every tool is also deep-linkable, e.g. `#/tool/redact`. The site also has About and Privacy pages (`#/about`, `#/privacy`).

## Privacy model

- **No backend.** The app is a static page; there is no server to receive your files. Verify it yourself: watch the Network tab in devtools while using a tool, or disconnect after loading and keep working.
- **Nothing is uploaded, no analytics, no external calls** — the typefaces (Playfair Display, Inter, JetBrains Mono, all OFL-licensed) are bundled in `public/fonts/` rather than loaded from a font CDN. The OCR engine and its English data are bundled in `public/tesseract/` (about 11 MB) so OCR also works offline with no CDN.
- **localStorage** keeps only: pinned tool IDs, tool open-counts, recent file *names* (never contents), saved workflow step settings (never passwords), and a flag that the intro animation played this session.
- **Offline/PWA:** a service worker caches the app shell and assets on first use (the OCR engine is cached when first used, not forced into the install). Your documents are never cached. New versions prompt before refreshing.
- **Encryption** uses `@cantoo/pdf-lib` (maintained pdf-lib fork) for real AES-256 PDF encryption/decryption, fully offline.
- **Dependencies:** `npm audit` is clean. Spreadsheet reading/writing is a built-in module on top of JSZip (`src/lib/spreadsheet.ts`) — the SheetJS (`xlsx`) package was removed in v6.1 because both of its high-severity advisories have no patched version on npm. `image-size` (via pptxgenjs) is pinned to its fixed release through npm `overrides` in `package.json`.

## Run locally

```bash
npm install
npm run dev        # open the printed URL, usually http://localhost:5173
npm run build      # production build into dist/ (already included in the release zip)
npm run preview    # serve the production build locally
npm test           # detectors + ops + redaction positions + new tools + sample PDF + redaction export + spreadsheet/PowerPoint round-trips
npm audit          # should report 0 vulnerabilities
```

Requires Node 20+ (developed on Node 24). Tip for Windows: keep the project outside OneDrive — syncing `node_modules` through OneDrive can corrupt installs.

## Deploy

The built `dist/` is a static site with hash routing, so it deploys anywhere with no server config, no environment variables and correct behaviour from any sub-path (`base: './'`).

- **Vercel:** import the repo or drop `dist/` in. `vercel.json` is included (SPA fallback rewrite, no-cache for `sw.js`, immutable caching for hashed assets). Build command `npm run build`, output directory `dist`.
- **GitHub Pages:** publish `dist/` (branch or Actions). `public/404.html` redirects stray paths back into the app; hash deep links work as-is.
- **Netlify / any static host:** publish `dist/`; add an SPA fallback to `index.html` if your host needs one.

Before going live on a real domain, two placeholders to replace:

1. `public/sitemap.xml` and `public/robots.txt` — swap `your-domain.example` for the deployed domain.
2. `index.html` — social scrapers need absolute `og:image` / `twitter:image` URLs; point them at `https://your-domain/og-image.png`.

## Tech stack

Vite · React 19 · TypeScript · Tailwind CSS 4 · pdf-lib (page operations) · @cantoo/pdf-lib (AES-256 encryption) · pdfjs-dist (rendering + text extraction) · tesseract.js (OCR, bundled locally) · mammoth (DOCX → HTML) · docx (PDF → Word) · pptxgenjs (PDF → PowerPoint) · html2canvas (HTML → PDF) · jszip · qrcode. Heavy libraries load on demand per tool, so the home page stays light. Typography is self-hosted variable fonts (Playfair Display display serif, Inter UI sans, JetBrains Mono labels) in `public/fonts/` — no font CDN.

## Design

A crafted, product-grade dark interface — deliberately not a generic template look. One signature accent (emerald) on deep ink, editorial typography, small mono-spaced labels/numbers, one consistent inline SVG icon set, and a glass-envelope visual anchoring the Privacy section. Motion is purposeful (opening animation once per session, scroll reveals, tool transitions) and `prefers-reduced-motion` is respected throughout. Keyboard: press `/` to search; focus states are visible; tool pages are reachable by keyboard.

## Honest limitations

- **OCR is English-only** and misreads poor scans — check names and numbers before relying on it. The bundled engine adds about 11 MB; that is the cost of not sending scans to an OCR service.
- **Translate needs Chrome** with the on-device Translator API. Other browsers get a plain message instead of a silent upload to a translation service.
- **The summarizer is extractive.** It picks the document's own key sentences; it does not write new text.
- **Word → PDF is basic.** Headings, paragraphs, lists and table text carry over; exact layout, fonts and images are approximated.
- **PowerPoint ↔ PDF approximates layout.** PDF → PowerPoint slides are page images with text in the notes; PowerPoint → PDF carries slide text and images without exact positions or animations.
- **PDF → Excel** works best on simple tables and statements; merged-cell layouts need tidying afterwards. Excel reading handles shared/inline strings, dates, percents, booleans and formula cached values; exotic formatting (currency symbols, colours) is not reproduced.
- **HTML → PDF** blocks scripts and external resources on purpose; embed images as data URLs if you need them.
- **PDF → Word approximates layout.** Words carry over page by page as editable paragraphs; columns, images and tables are not cloned.
- **Compress PDF** re-encodes pages as images, so text becomes non-selectable. Best for scanned/image-heavy files.
- **Sign PDF** places a signature image — fine for everyday forms, not a cryptographic eSign (Aadhaar eSign/DSC).
- **Unlock PDF** only works with the correct password. It does not crack passwords.
- **Watermark / annotation text** is limited to Latin characters (standard PDF fonts).
- Redacted pages become images, so redacted files can be larger than the original.
- Very large files (over ~100 MB) depend on your device's memory and may be slow — there is no upload limit because there is no upload.

## Version history

v1 dark (16 tools) → v2 light minimal redesign → v3 light + rich home (20 tools) → v4 back to dark, major expansion (34 tools) + workflows → v5 complete premium redesign → v6: 52 tools in nine categories, blur masking, OCR/summarizer/translate, conversion both ways → **v6.1: clean `npm audit` (SheetJS removed), installable/offline PWA, About/Privacy pages, deep links, mobile header fix, clearer glass envelope, file board removed, drag-and-drop attach everywhere**.

Built by Nitesh Babu. © 2026 Nitesh Babu.
