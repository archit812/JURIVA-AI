# Phase 13 · Desktop capability audit

**Recommendation — continue with fictional cases.** Fix restricted roles and per-case AI controls before inviting a firm to use client material. Give lawyers a reliable route to the tools that already work. Do a separate live verification before relying on external services.

The baseline is [0c25f2e](https://github.com/archit812/JURIVA-AI/commit/0c25f2e53c282193137180373e63e266fb983e26), the Phase 12 development build (0.8.0). This audit changes tests and documentation only. No deployment or product fixes are included.

## Read the register

[All 329 requirements](audit/phase13.csv) retain the original IDs, wording, scope and reference codes recovered from the earlier Juriva capability register. From the repository root, run `python3 scripts/phase13-report.py` and open `Juriva-Phase-13.html` for a searchable offline view. Open any row for its requirement, finding and relevant files. Only the optional source links go online.

| Assessment | Count | Meaning |
| --- | ---: | --- |
| Working locally | 33 | The requested workflow is supported by local implementation and area tests. |
| Partial | 224 | Some functionality exists. At least one requested step is absent, disconnected or unconfirmed. |
| Missing or preview | 66 | No operational workflow found in the reviewed routes, including sample screens and deferred work. |
| Live check needed | 6 | A provider, official portal or physical device is the main outstanding check. |
| Total | 329 | 24 areas. Each original ID appears once. |

This is a source and workflow review. A related test may cover a neighbouring workflow or a preview. The 329 entries did not each receive an independent acceptance test. A capability can combine many steps. The original list also includes judicial, student, developer and optional requests. These counts cannot be used as a release percentage. The six live checks are JV-032, 049, 107, 194, 253 and 298. Other entries have integration dependencies as well.

The original user priorities were desktop editing, invoices and the payment register. Invoices and receipts work locally (JV-207 and 208). The editor supports formatting, tables and layout. Advanced numbering and references need more work (JV-144).

## Fix order and acceptance checks

1. **Restrict clerk access (JV-215).** [The folder projection](src-tauri/src/vault/firm.rs) filters documents for clients and returns shared documents to staff, including clerks. In an isolated copy of [the role test](src-tauri/src/vault/phase9_tests.rs), immediately after the conflicting edit check, a read as member 4 returned the current shared draft and its previous version. The owner's private document was absent. This breaks the diary-only requirement. Restrict the native response and actions, then assert that a clerk can view permitted diary entries while document bodies, revisions and assistant actions remain unavailable. Retest the other roles.
2. **Enforce the sensitive-case switch (JV-233).** Excluding a case from search and choosing excerpts do not enforce an AI prohibition. Require a case policy check for chat, files, voice and background requests. Verify zero provider calls for protected matters while diary and storage still work.
3. **Connect All tools to real work.** In the anonymous browser demo, [the directory probe](tests/phase13-directory.cjs) opened 18 links from the global directory and the same 18 from a case. In each pass, research opened its workspace and 17 opened fictional previews. Security can route differently when signed in on desktop. Several features work through separate case routes. Preserve the selected case, ask for a case if needed and label or hide previews. Verify each route by saving and reopening an item or exercising its intended action.
4. **Make unsupported claims visible (JV-061, 079, 082).** Document review checks excerpt matches. Ordinary chat can return free text without a checked source or an explicit unsupported label for each claim. Later treatment is incomplete. Test a known source, a missing source and an adversely treated decision through chat, research and drafting. Require a visible warning before reuse and prevent positive reliance on overruled decisions.
5. **Review scans and deletion (JV-108, 232).** The reader warns below 80% confidence. The register calls for warnings below 90% and on handwriting. Test 79, 80, 89 and 90 percent plus handwritten pages. Account deletion is permanent. The 30-day case trash workflow does not recover an account. Resolve the account recovery and backup expiry requirements before rollout.
6. **Complete the visible gaps.** Contract review (JV-156–164) has useful extraction, specialist review and tracked changes. Link party perspective, playbooks, clause findings and review decisions. Translation (JV-165–174) needs an operational first language pair, side-by-side review, glossary and number and citation checks before expanding coverage.

## Local verification

- **52 browser scripts passed after one test correction.** The first run passed 49 of 50 existing scripts. [The form check](tests/tools.cjs) missed Practice Area. It now waits for that field and expects 13, 15 and 19 fields in the three states. The rerun passed at widths 1280, 1034 and 390. The directory probe and journey below also passed. Tests used the loopback preview and bundled Chromium with temporary copies for Chrome-specific launch settings.
- **One continuous matter.** [The journey](tests/phase13-journey.cjs) created a fictional commercial case, imported a receipt, followed a dated source, added exhibit A-4, saved an internal draft, reloaded and prepared a court packet. A separate text extraction of its four-page PDF found R-402, the quantity, event, objective and exhibit number. Both private sentinels were absent. The private note remained in the case. This test uses a text receipt and internal routes, independent of the directory.
- **Exports.** The separate packet check covered an 11-page numbered bundle with links and privacy exclusions. Studio checks covered three Word exports and two PDFs, including revision handling. These samples cannot establish fidelity for arbitrary imported documents.
- **Native and service tests.** 48 Rust tests, 20 Python application checks and 17 Python portal tests passed. The isolated Mac smoke test covered account separation, storage integrity, scoped deletion, backup, PDF and billing outputs, device revocation and one fictional email delivered to a loopback inbox. The normal desktop debug binary was rebuilt after smoke mode. The clerk observation used a separate test copy and is outside those totals.
- **Usability and speed.** Resize and zoom checks passed. A temporary 1300 × 850 Chromium profile used six demo cases and 250 generated records with reduced motion. Six searches for a single exact title took 4–10 ms to reach one card, then 26–30 ms to restore 256 cards. These are Playwright wall times on one machine. Large scanned files, cold startup, memory use, keyboard-only navigation and lawyer usability remain open.

## Later additions reviewed separately

| Area | Local evidence | Still to verify |
| --- | --- | --- |
| [Specialist work](Phase%2010%20verification.md) | All 22 practice registers and draft generation, 69 review topics, notice reader, schedules and six calculators. 6,000 arithmetic examples matched decimal calculations. | Lawyer evaluation of source quality, legal assumptions and jurisdiction coverage. |
| [Voice and connected work](Phase%209%20verification.md) | Simulated WebRTC, consent, mute, lock, cancellation and local actions. | Real provider audio, interruption and usage cutoffs. Managed voice is disabled in live payment mode. |
| [Paired devices](mobile/README.md) | Approval, selected hearing briefs, crop and markup, interrupted uploads, duplicate prevention and revocation in fixtures. | Physical phones, offline caches and camera handling. |
| [Practice services](Phase%208%20verification.md) | Court PDF matching, rescheduling, draft messages, payment refusal and reconciliation in simulation. | Official lookup with user CAPTCHA, real cause lists, calendar accounts and delivery. |
| [Plans and enterprise access](Phase%2012%20verification.md) | Local portal, plan periods, allowances, account states, payment fixtures and recovery. | Live identity provider, merchant settlement, billing recovery and full off-site restore. |
| [Updates and regional previews](Phase%2012%20verification.md) | Signed fixture checks, update failure simulation and regional research selectors. | Signed Mac and Windows installation, interruption and rollback, regional source coverage. |

No real client data, live payment, external message or production provider was needed. This review does not certify security or legal accuracy. Schedule independent security review and a supervised pilot after the blocking issues are fixed.
