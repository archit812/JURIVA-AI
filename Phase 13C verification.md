# Phase 13C · First desktop milestone

This checkpoint extends the [Phase 13 audit](Phase%2013%20audit.md). The CSV describes the original baseline. No new completion total is inferred from these tests.

## Available now

- **JV-144, 148 and 150**. Studio supports six paragraph indent levels, list starting numbers, page references and saved research references filtered by known adverse treatment. Export flags common placeholders, invalid numeric day/month/year dates and known adverse references. The warnings are advisory. Bilingual Word output is available in Legal translation.
- **JV-156–164**. Six English playbooks cover NDA, employment, lease, services, construction and supply. Each checks two specific topics plus termination, liability and common warning signs. The lawyer can change sides without rereading the document. Findings navigate to the source paragraph. A simple notice period can be revised using a chosen minimum. The lawyer can replace a paragraph, append a missing clause or decline a change. Each side retains up to 100 decisions. Word files contain native insertions and deletions.
- **JV-165–172**. Start with a readable case document, a draft, a non-private note, a main case chat answer or pasted text. Unclear pages require review. Translation pairs English with Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada or Punjabi. The reviewer can supply glossary terms and choose formal or client language. The tool checks selected number, currency, citation and glossary patterns and asks for acknowledgement of differences. Changes clear that paragraph's review. Bilingual Word files contain aligned text, a reviewer name and a certification warning.

## Verification with fictional data

- All 53 existing Chromium suites passed. The additional Phase 13C suite passed. Repeated the directory, case journey, protection, Studio, Studio review, tools and Phase 13C tests after changes.
- The new suite checks six playbooks, all 16 language directions in setup, independent side decisions, unconfirmed wording, source preservation, stale saves, layout widths, offline editing, AI opt-in, cancellation, partial retry, disabled case enforcement and the outgoing fixture payload.
- The native smoke build and local backend suite saved both review types to a temporary Mac vault. Account isolation, recovery, PDF and scan fixtures and loopback delivery passed. No external email was sent.
- The export tests parsed six downloaded Word packages and two PDFs. They checked the revised clauses, reviewer attribution, absence of unrelated glossary terms, Unicode column contents, references, indents, numbering, tracked changes and existing Studio privacy fixtures. To repeat the new checks, run the preview with provider keys removed, set SHOTS to an existing test folder, run `node tests/phase13c.cjs`, then run `python3 tests/phase13c-exports.py "$SHOTS"` with python-docx installed.

## Remaining work

Use fictional material. The local checks can miss clauses, names, dates and citations. AI translation was simulated. Native-speaker evaluation, legal review, live provider behaviour and independent security review remain open. The language selector does not establish translation accuracy.

Review works on extracted text. Original page design, embedded tables and formatting are not reconstructed. Verify pagination and tracked revisions in desktop Word. The editor's warning list is incomplete. Broader contract analysis, firm-defined rules, multi-document negotiation history, Hindi clause analysis, additional languages and certified handoff are pending. This is a local development build.

## Second desktop milestone · Clause review and original Word files

The first milestone’s extracted-text limitation still applies to pasted text, drafts, PDF and scans. This checkpoint adds a separate path for supported DOCX attachments.

**JV-157, 159, 161 and 162**. The user can review any body paragraph or table-cell paragraph. The local queue works offline. Each optional online assessment uses the existing case AI permission check and requires an explicit send after a request preview. No automatic document upload occurs. Scores run from 1 to 5 and can be sorted. A proposed change to existing text needs a unique, exact quotation from that paragraph. A missing-topic request has no source paragraph and produces a proposal for manual review. The two sides retain separate scores, unconfirmed wording and decisions. Stopping a request discards its response. An already transmitted request cannot be recalled.

**JV-144 and 163**. A DOCX review reads the main document XML, including table paragraphs, and saves the attachment ID, fingerprint and extracted text. Word export reads the original again, checks the fingerprint and paragraph order, and edits the relevant runs in a copy. The exporter checks the accepted and rejected text of edits. The clean copy applies the decisions. The tracked copy includes Word revisions. Both retain the original package metadata and untouched content. These copies are unsuitable for redaction or anonymization.

**Limits**. Original-layout review supports up to 20 MB, 2,000 nonblank paragraphs and 400,000 characters. Editing is limited to plain text runs. Mixed special elements can make a paragraph read-only. Some packages, including those with existing revisions, comments, external relationships or unsupported parts, require a clean source or text-only review. Headers and footers remain outside the review queue. Source labels describe body or table position. The viewer does not render Word pages. Explicit page breaks are retained, while automatic pagination may change. Long or complex diffs can require a shorter edit.

**Verification**. Run the loopback preview, then run `node tests/contract-word.cjs` with `PY` pointing at Python with python-docx and `SHOTS` set to a scratch directory. The suite creates a fictional agreement and inspects both exported packages. It checks run formatting, list and heading styles, table cells, margins, page breaks, author attribution, unchanged package parts, source preservation, refusal on changed source and unsupported comments, reviewer changes, simulated AI scope, cancellation, quotation mismatch and the case AI switch. A second fixture checks 1,100 paragraphs, 99 page breaks and three separated revisions. The Mac smoke test reads a Word attachment from a temporary vault and exports its tracked copy through native file handling.

**Regression results**. All 55 Chromium suites passed with fictional data. The contract suite also passed after adding the 1,100-paragraph fixture and cancellation check. The temporary Mac backend suite passed, including a DOCX attachment round trip. The development app was rebuilt without smoke features and its executable, property list and service files were checked.

**Still open**. Live model quality, cross-clause legal reasoning, complete agreement risk coverage, complex Word features and visual verification in Microsoft Word remain unverified. A selected-clause score is a review priority. It does not rate the agreement or certify its legal effect.

## Phase 13C closeout · Local verification

This checkpoint updates the open items from both earlier milestones. It covers the local desktop workflows. All cases were fictional and all AI responses were simulated by request.

### What changed

- **Contract review** now has six playbooks, a nine-topic index, English and Hindi keyword cues, a review priority with counts, reusable notice settings and up to 15 custom phrase checks per playbook. Reviewers can preview saved Studio clauses. Replacing a review can retain up to ten prior negotiation records with bounded decision excerpts. Keep the original documents for a complete record.
- **Agreement analysis** requires case permission and confirmation before sending all extracted paragraphs. Long agreements are reviewed in batches. A follow-up comparison uses selected excerpts from flagged findings, so it can miss conflicts across batches. Each finding must match one to three exact source excerpts. This verifies the quotation, not its interpretation. Cancellation or a mismatched quote leaves the earlier report intact.
- **Drafting Studio** records assignments, revision requests, resubmissions and approvals against the draft and layout. The check covers unresolved edits, placeholders, missing required headings, invalid numeric dates and known adverse references. Warnings identify names, case numbers, amounts, quotations and citations to verify. Export options include omitting highlights. Print history records opening the dialog, not successful PDF creation.
- **Reviewer identity** is self-reported in Studio. Working copies remain available before approval. Shared firm folders on this Mac use authenticated reviewer accounts and versioned decisions. A request for changes needs a comment. Client views exclude review history and earlier versions.
- **Translation** supports English in both directions with Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Punjabi, Urdu, Odia, Malayalam and Assamese. Review protected terms and numbers before exporting. Bilingual PDF uses the print dialog. Translated Word preserves supported body structure, including lists and tables, while retaining original metadata and untranslated headers and footers. Inspect those separately.

### Verification results

All 57 Chromium suites, 49 Rust tests and 20 Python unit tests passed. Six focused browser suites passed again after the final edits. Independent Word and PDF checks covered tracked changes, privacy, numbering, Urdu text direction, bilingual output and retained structure. The Mac smoke test passed with a temporary vault, simulated providers and a loopback inbox. The development app was rebuilt without smoke features. Its executable and service files matched the build inputs and the property list passed validation.

For the added tests, run `node tests/phase13c-completion.cjs` and `node tests/phase13c-scale.cjs` against the loopback preview with provider keys removed. Use an existing scratch directory for `SHOTS` and a Python interpreter with python-docx and pypdf for `PY`. Inspect the completion exports with `"$PY" tests/phase13c-completion.py "$SHOTS"`. The scale test checks all 24 simulated directions, coverage of 100 sections, comparison of flagged excerpts and cancellation.

### Release limits

Simulations verify routing and safeguards only. Live response quality, linguistic accuracy, legal interpretation, independent security review and visual pagination in Microsoft Word remain unverified. These exports are not certified translations. Use fictional material pending those checks.
