# Phase 7 verification

The fixtures use invented cases, a disposable local account and simulated AI responses. The Mac test inbox listens on loopback. No external email or live provider call is required.

## Desktop acceptance checks

| Workflow | Verified behavior |
| --- | --- |
| Analysis and assessment | Merged dates in order, parties, disputed events, missing document and service flags, opposing exhibit positions and assessment persistence. |
| Arguments | Issue suggestion from a disputed event, separate positions, checked research selection, source links, editing, and rejection of invented or stale evidence. |
| Witnesses | Side-by-side comparisons, differing numbers and negatives, evidence-linked question prompts, private notes, archive read-only behavior. |
| Numbered bundle | Select content, reject unavailable pages and changed evidence, include issue-linked passages, physical page targets for both evidence and authority, checklist, speaking outline and private exclusions. |
| Practice | Memorial export, simulated questions, pause and resume, overtime, responses, feedback, history, deletion, account and demo separation. |
| AI approval | Inspect a proposed request before sending. A changed selection invalidates review. The local provider fixture checks the exact issue title and passage, without the private submission. |
| Native app | Isolated sign-in, encrypted storage and recovery, case preparation links, PDF and scan previews, practice file, exported memorial PDF, original indexed hearing file, local inbox and database integrity. |

## Reproduce

Start the preview with `python3 -B serve.py`. With Playwright and Chromium installed, run the following from the repository root. The PDF check uses Python with pypdf.

```sh
shots=$(mktemp -d)
node tests/preparation.cjs
SHOTS="$shots" node tests/court-packet.cjs
python3 -B tests/packet-pdf.py "$shots"
node tests/moot.cjs
python3 -B -m unittest discover -s tests -p 'test_*.py'
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

The print test checks the PDF page count and footer on every page, follows both paper references, verifies 1,000 unique tokens in sequence, and looks for excluded material. Additional browser coverage includes court work and integrity, research and its reader, search, navigation, case management, case chat, agent, AI, studio review, practice, resize, zoom and document review.

For native verification build with `custom-protocol,smoke-test` and an isolated test identifier. Run `tests/native-backend.py` with that binary only. Rebuild the app normally afterward. The smoke-only save destinations are disabled in normal builds.

## Boundaries

- Text matching checks extracted or corrected page text. It cannot authenticate a document. Review factual and legal content against the originals. The comparison tool highlights figures and common English negatives. It cannot determine a witness's credibility.
- Generated paper references cover linked passages and selected exhibits. Unlinked citations typed into free text do not gain page references. Authority excerpts use saved research, without a fresh remote lookup. The packet supports up to 100 selected exhibit pages and 200 total pages. PDF and image exhibit pages are rendered copies. Word and text exhibits use extracted text.
- The print output was verified using Chromium PDF and the numbered preview in the native Mac app. Physical printer margins and the system print dialog require a device check.
- The timed outline is a speaking guide. Moot feedback uses elapsed time, typed responses and self-assessment. No speech is recorded or evaluated. Unfinished rounds are not saved.
- Practice storage is independent of case backups. The browser preview uses local browser storage. Use fictional data for testing. Live AI quality, external sharing and production release signing were outside this run.
