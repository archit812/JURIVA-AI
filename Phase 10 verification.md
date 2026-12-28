# Phase 10 desktop verification

The **Specialist** tab combines the earlier linked document review with a register for each practice area. The [desktop guide](README.md) covers how to use the controls. Verification used fictional cases and temporary accounts.

## Scope

| Practice | Register and working output |
| --- | --- |
| Criminal | Custody orders, grounds, conditions and bail preparation alongside FIR and charge-sheet review |
| Civil | Allegations, responses, proof and issues brief |
| Corporate | Diligence exceptions, responsible parties, closing conditions and report |
| Banking | Simple interest, payments, fees, security and facility review |
| Tax | Notice field suggestions, responses, enclosures and single-notice reply |
| Intellectual property | Local mark search, supervised registry window, classes, proprietor and renewal tasks |
| Family | Monthly and period gaps, proposed terms and settlement outline |
| Labour | Compliance obligations, dispute status, corrective action and dispute brief |
| Property | Parcel history, transfer continuity warnings and title review |
| Constitutional | Authority research, grounds, pinpoints and writ outline |
| Arbitration | Local award search and disclosure schedule with objections and decisions |
| Privacy | Incident response log and report |
| Competition | Filing requirements, thresholds, supporting materials and merger filing outline |
| Environment | Permit conditions, monitoring, dates and clearance report |
| Immigration | Route-specific requirements entered by counsel, proof, outstanding items and visa checklist |
| Injury | Documented losses, payments, compensation estimate and schedule |
| Healthcare | Medical chronology, consent, opinion and evidence brief |
| Estates | Per-asset shares, allocation, residual checks and distribution plan |
| Insolvency | IBC milestone tasks, creditor claim balances and claims register |
| Maritime and aviation | Performance, delays, obligations and carriage contract review |
| Human rights | Assistance intake, consent, public impact and petition outline |
| Media and sports | Licence scope, deductions, royalties, payments and statement |

## Test evidence

- `node tests/phase10-entries.cjs` exercised entry creation and editable draft generation across all 22 presets. Further checks included edit, remove, filtering, duplicate tasks, invalid page numbers, isolated and archived cases, local citation and mark search, tax reply separation, private note exclusion, estate share limits, title gaps, leap dates and closure handling.
- `node tests/phase10-specialist.cjs` tested 69 review topics, preset retention, paired excerpts, source highlights, stale OCR detection, saved findings, drafts, follow-ups and layout at reduced width.
- The other 23 passing browser suites were `phase9-voice`, `phase9-live`, `phase9-work`, `desk`, `phase2-navigation`, `hearing-home`, `workspace-search`, `studio`, `case-chat`, `zoom`, `phase3-practice`, `phase8-practice`, `phase8-integrations`, `preparation`, `hearing-outcome`, `studio-review`, `recycle`, `client-intake`, `case-management`, `court-integrity`, `document-review`, `research` and `research-reader`. Run with the loopback preview and Playwright. Temporary copies used bundled Chromium where the scripts specified Chrome.
- `python3 -B tests/specialist-amounts.py` compared 6,000 deterministic examples against Python decimal arithmetic across all six calculators. It requires Node 22 or later. This checks the implementation of the stated arithmetic only.
- 43 Rust tests passed under `cargo test --locked --manifest-path src-tauri/Cargo.toml`. Register validation rejected malformed fields, invalid dates, duplicate records and foreign files. Rust formatting and Clippy with warnings treated as errors passed. Nine Python tests passed under `python3 -B -m unittest discover -s tests -p 'test_*.py'`.
- The Mac smoke build and `tests/native-backend.py` passed with an isolated vault and local inbox. Checks included restoring a linked record, editing the copy, keeping the original unchanged, a rounded royalty calculation and scheduling from 28 February 2032. The normal debug app was rebuilt without smoke mode. Its plist, executable, packaged service modules and Python imports passed verification.

## Limits and external verification

The Mac portal harness loaded the real [IP India public search](https://tmrsearch.ipindia.gov.in/tmrpublicsearch/) over HTTPS in the nonpersistent WebKit window. It checked the host and title and closed without returning page contents. For an opt-in repeat, compile `tests/trademark-window.m` on macOS with Clang, ARC, blocks and the AppKit, PDFKit, Vision, WebKit, ImageIO and CoreGraphics frameworks. No OTP, CAPTCHA, authenticated query or real mark search was completed. A lawyer must verify access and enter results manually.

Local searches cover supplied text, OCR and saved research. No external award database, automatic legal eligibility determination, filing or statutory rules feed was tested or bundled. Schedules require counsel to supply verified periods and closures. Drafts and estimates require review. Generated tasks and drafts are snapshots. No real client files, external mail delivery or public release were used in these checks.
