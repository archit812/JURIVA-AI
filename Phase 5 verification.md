# Phase 5 · AI drafting studio

All 33 Chromium suites, 28 Rust tests, two Python backend tests and the isolated Mac smoke test passed with fictional cases. Rust formatting and Clippy passed. The npm audit reported zero known vulnerabilities.

| Workflow | Checked result |
| --- | --- |
| Editing | Opened an older plain draft, saved formatting, edited tables, used undo, redo and find and replace, restored a version and checked autosave after reopening. Concurrent case edits blocked a stale save. |
| Review | Typed two changes in one paragraph, saved during tracking and confirmed the clean page was unchanged. Rejecting both preserved the original structured document, including bold text. Accepted an edit in a table cell. Tested overlap refusal, comments, detached ranges and version comparison. |
| AI | Inspected the outgoing request for an approved selection. Other text, pending edits and comments stayed out. A simulated response persisted as a suggestion. A response to an older draft could not overwrite newer text. |
| Reuse | Checked 15 starting outlines, required confirmation and corrected case data. Inserted an outline, a saved clause and a firm template in a second case. Applied a saved court layout without transferring the first header. Tested deletion, concurrent writes, separation from chat, demo workspaces and other accounts. |
| Exports | Parsed clean and tracked Word and A4 PDF files. Only tracked copies included pending wording. Neither mode included the private comment, rejected proposal or AI instruction. Confirmed Word insertion and deletion elements, bold text, 32 mm margins, double spacing, a header and page number field. Opened a third DOCX with numbered items, a 3 × 3 table and escaped characters. |
| Desktop | The isolated smoke build exercised the native vault, template save, DOCX publication, PDF preview, account separation, local inbox and database integrity. The regular Apple Silicon development bundle built with identifier `com.juriva.desktop` and included the local service files. |

## Reproduce

Run `npm ci`, then start the preview with `python3 serve.py`. With Playwright and Chrome available, run the tests below. The file checks use python-docx and pypdf.

```sh
shots=$(mktemp -d)
SHOTS="$shots" node tests/studio.cjs
SHOTS="$shots" node tests/studio-review.cjs
python3 tests/studio-exports.py "$shots"
```

## Boundaries

- Tracking covers text within paragraphs and table cells. Resolve pending edits before starting another batch. Structural changes and styling use ordinary editing. Tracked copies show pending revisions. Version comparisons show text differences.
- Templates are starting outlines. The user confirms case data and supplies the court layout and missing facts. Juriva does not certify filing compliance. Firm templates and clauses reuse plain text. The account library lives outside case backups.
- PDF uses the print dialog. Tests parsed Chromium PDFs and native Word downloads. Interactive printing, Microsoft Word rendering and round-trip editing in Word were not exercised. Each table row or list item must fit on one page.
- Live provider quality, distribution signing, notarization and real client use were outside these checks.
