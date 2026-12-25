# Phase 4 · AI document intelligence

Tests ran on Apple Silicon using fictional matters, a temporary account database, local OCR, a simulated AI provider and a loopback inbox. No real client file or provider credential was used for these checks.

| Workflow | Verified result |
| --- | --- |
| Disputed dates | A pleading and receipt recorded different dates. Each opened at the correct passage. Both citations survived a reload. A private note and a follow-up task were saved together and excluded from the brief. |
| Index | Exact duplicates with different filenames were flagged. Changes to names and types persisted. Invalid duplicate names were rejected. Rules were exercised for judgments, FIRs, charge sheets, court orders and contracts. |
| Reading | Side-by-side text, Paper mode, text selection, private comment, page bookmark, scroll restoration after switching tools, narrower windows and linked source checks passed. A Mac test verified an overlay on the original PDF and an exact quotation in the reader. |
| Extraction | A native DOCX fixture retained its two rows and two columns. A paginated PDF retained line coordinates. A synthetic PNG returned Apple Vision confidence and location data. A second OCR pass was saved and reopened inside the desktop app. |
| Languages | The actual bundled Tesseract engine read one printed sample each in English, Hindi, Bengali, Gujarati, Marathi, Tamil and Telugu in Chromium without remote requests. The Tamil model added an optional Unicode join control. The comparison tolerates this while preserving the original OCR text. Some models reported ignored legacy settings. |
| Summaries and questions | Local extracts, short and detailed controls, large-file request preview, excluded documents, cancellation, missing answers, wrong source IDs, invented quotations, uncited points and unsupported conflicts were exercised. The Mac app sent an approved PDF through the local service and opened a simulated summary citation. |
| Regressions | All 31 browser suites passed in isolated Playwright Chromium. The two Python service tests, 27 native tests, Clippy with warnings denied and the desktop smoke test passed. The npm audit reported zero known vulnerabilities. |

## Boundaries

- OCR confidence is an estimate. Low-confidence spans and manual flags help review handwriting. Recognition of difficult handwriting, blurred scans and complex or merged tables needs testing on a representative corpus. The browser language samples are functional checks, not accuracy measurements.
- Tables require repeated row and column boundaries. Classification uses local rules. Duplicate detection covers identical bytes in one case. Scans and differently encoded copies of the same page can differ.
- A PDF or image overlay depends on usable coordinates. Rotated PDFs, long pages and manually corrected scans may only have extracted-text highlights. Native DOCX reading preserves text and basic table cells, without reproducing Word pagination.
- Summaries accept up to two million extracted characters and use separate batches of at most 80 segments and about 50,000 characters each. Conflicts spanning separate requests can be missed. Select the two passages together in Ask documents to compare them. Private notes have a 20,000-character limit.
- Citation validation establishes that quoted words occur on the cited page. It cannot assess whether a legal interpretation follows. Live provider quality, billing, signed distribution and real client use were outside these checks.

## Reproduction

Install the locked npm dependencies, then start the preview with `python3 serve.py`. Run `node tests/document-review.cjs`, `node tests/intelligence.cjs` and `node tests/ocr.cjs` with Playwright available. The new tests use installed Chrome by default or Playwright Chromium when `PLAYWRIGHT_BROWSERS_PATH` is set. See the README for the native test setup. The local development app bundle was built with `npm run desktop:build -- --debug --bundles app` and its application identifier and packaged service file were checked.
