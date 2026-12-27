# Phase 9 desktop verification

The local desktop workflows passed the acceptance checks below. Live provider verification remains open. Test data was fictional. No external email, WhatsApp message, calendar entry, meeting, paid AI request or client upload was made.

## Acceptance checks

| Area | Passing evidence | Boundary |
| --- | --- | --- |
| Voice | The roadmap's compound command resolves the selected case, compiles a brief and requires review. Ambiguous names require selection. Private notes are omitted. | The local brief uses saved facts and arguments. It does not invent missing submissions. |
| GPT Live | Local WebRTC peers exchanged synthetic audio. WebKit created an offer and negotiated with a private socket fixture. Consent, mute, cancellation, lock, excerpt sharing and transcript review were checked. | No OpenAI Live credential was available. No real microphone or provider audio was used. |
| Meeting | Simulated speech rolled over to a second segment. Consent gates, summary edits, duplicate tasks, interrupted save and retry passed. The Mac app persisted a private note and just the selected task. | Extractive, rule-based summary. Speech restarts can miss words. No speaker identification or retained audio. |
| Collaboration | Six local accounts exercised the owner, client, partner, associate, clerk and outsider paths. Wrong account, wrong code, unauthorized writes, stale edits, approval invalidation, role visibility and revocation were checked. | Shared folders are local to a single Mac vault. Editing uses version checks and manual refresh. Revocation blocks subsequent access and cannot recall previously seen text. |
| Case protection | The Mac test published a selected text copy, revised it, checked private draft isolation, checked activity and blocked case deletion while the folder was open. | Save necessary work to private drafts before closing. Shared history is outside portable backups. |
| Integrations | All eight service forms, confirmation, identity checks, disconnection, rejection recovery, account-scoped credential storage and fixed request destinations were tested with fixtures. A local HTTP server exercised success, access refusal, rate limits, malformed data, redirected and failed requests. | Tokens are entered manually. Disconnect removes local access. The provider controls grant revocation. No live account was used. |
| Cloud copies | Upload, compare and reconciliation preserved the original draft in a simulated two-sided conflict. The native code checks response sizes and OneDrive redirect hosts. | Manual UTF-8 text sync. No automatic drive mirror or whole-vault sync. |
| Word and signatures | A DOCX was generated. Native tests checked separate keys for two accounts, stable keys, verification across accounts, altered files and altered statements. | No Microsoft Word application automation or certificate-backed signing. Verify the signer’s fingerprint independently. |

## Runs

- 40 Rust tests and 9 Python tests passed. Rust formatting and Clippy with warnings treated as errors passed.
- 17 Chromium suites passed. The three Phase 9 suites were `phase9-voice`, `phase9-live` and `phase9-work`. Regressions covered `desk`, `phase2-navigation`, `hearing-home`, `workspace-search`, `studio`, `case-chat`, `zoom`, `phase3-practice`, `phase8-practice`, `phase8-integrations`, `preparation`, `hearing-outcome`, `studio-review` and `recycle`. Chrome-specific launch settings were adapted in temporary test copies for bundled Chromium. The connector UI suite passed again after adding identity checks.
- Two full Mac smoke runs passed after correcting the fixture and increasing the overall time limit for the expanded desktop suite. Coverage included isolated accounts, encrypted restore, local inbox delivery, document search, OCR, exhibits, billing and receipt scope. The final run included all changes.
- Reproduce with `cargo test --locked --manifest-path src-tauri/Cargo.toml`, `python3 -B -m unittest discover -s tests -p 'test_*.py'`, and the browser tests under `tests/` with the loopback preview running. Use the separate smoke-test build with `tests/native-backend.py` for Mac verification.

## Outstanding live checks

1. Configure GPT Live through the private Keychain prompt in the [setup guide](README.md). Check device permission denial and grant, actual English, Hindi and mixed-language speech, audio quality, interruption, latency and segment boundaries with fictional material.
2. Use authorized test accounts for each provider. Confirm the account label against the returned profile and verify the resulting resource inside the provider. Check expiration, disconnection and provider-side revocation. Obtain specific permission before any external message or charge.
3. Change each cloud copy independently and then both copies together. Review the conflict and import a separate draft. Confirm that neither original changed.
4. Open an exported DOCX in Word and compare it with the selected draft. Verify a file and signature on another machine using an independently exchanged fingerprint.

The [desktop guide](README.md) describes operation, data boundaries and requested permissions.
