# Phase 3 · Case and practice management

The local workflows were exercised on Apple Silicon with disposable accounts and fictional cases. External service checks are listed separately.

| Area | Verification |
| --- | --- |
| Intake and contacts | Created and edited folders, assigned a primary client, reused contacts and tested unlinking. Checked private and archived exclusions, duplicate identifiers and a conflicting write across two cases. |
| Case file | Tested chronology order, service and counsel information, multiple exhibit responses, document links, page bookmarks and refusal to remove a referenced file. |
| Hearings and tasks | Recorded an outcome and next listing. Tested same-time warnings, all-day and timed order, overdue work, a day with more than eight deadlines, assignee filters, completion and reopening. |
| Billing | Tested creation, corrections, payment, reversal, status filters, narrow windows and archived records. Two cases were given the same invoice ID to verify that a payment affected only its intended folder. |
| Archive and recovery | Tested closure, reopening without reinstating a cancelled hearing, trash recovery with files, expiry, isolation between accounts and backup restoration. |
| Case Agent | Tested source review, rejected evidence, cancellation, editing, saving and an offline proposal. Online planning and drafting used simulated responses. |
| Hearing file | Selected exhibits and open tasks, reloaded selections and checked private exclusions. Read a generated three-page PDF, confirmed the two outline destinations and checked the hearing notes and exhibit text. A separate merge test rejected an invalid source page. |
| Client communication | Checked the review step, a single fictional message in a loopback inbox and delivery history. Provider delivery left the acknowledgement field empty. Manual dates rejected future or out-of-order entries. |

## Evidence and limits

- The browser suite covers 28 Playwright scripts. Tests configured for installed Chrome were run from temporary copies using Playwright Chromium. The suite includes UI previews as well as functional workflows.
- The native test run covers 26 Rust tests, including Apple Vision recognition on a synthetic page, plus Clippy with warnings treated as errors. Two Python service tests and a separate Mac smoke test cover application integration. The smoke build writes three PDFs to its disposable directory and verifies the hearing file, invoice and receipt with pypdf. The normal save panel was not exercised.
- The official eCourts entry page responded over HTTPS. Pasted fictional results exercised conflict checks, changed form values, selective application, cancellation and saving. A live user-authorized lookup through the CAPTCHA remains unverified.
- No external email was sent. Provider delivery outside the local inbox and real AI answer quality remain unverified. No physical phone scan, Windows run, signed installer or production deployment was tested.

## Repeat the local checks

Start the [local preview](README.md#browser-preview) on port 5184. With Playwright and Chrome installed, run the following from the repository root. The Mac tests need access to the local Apple Vision framework.

```sh
for test in tests/*.cjs; do node "$test" || exit 1; done
python3 -B -m unittest discover -s tests -p 'test_*.py'
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
```

Use a separate build identifier and the test-only feature for the Mac smoke test. Run it only with the fixture harness and pypdf installed. Rebuild without the smoke-test feature for regular development.

```sh
TAURI_CONFIG='{"identifier":"com.juriva.phase3.smoketest"}' cargo build --locked --manifest-path src-tauri/Cargo.toml --features custom-protocol,smoke-test
python3 -B tests/native-backend.py "${CARGO_TARGET_DIR:-src-tauri/target}/debug/juriva"
cargo build --locked --manifest-path src-tauri/Cargo.toml --features custom-protocol
```
