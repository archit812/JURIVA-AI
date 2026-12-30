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
