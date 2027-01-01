# Phase 13F · Hosted document requests

This adds opt-in online exchange to the [offline checklist](Phase%2013F%20verification.md). The initial [audit](audit/phase13.csv) remains a historical baseline. [User instructions](README.md#client-document-checklists) cover both paths.

| Capability | Delivered locally | Live checks outstanding |
| --- | --- | --- |
| JV-197 · Request documents | Separate client sign-in, private invitations, consent per SMS and a five-minute cooldown | Real SMS acceptance and handset delivery |
| JV-198 · Uploads | Camera and file inputs, encrypted batches, per-request history and lawyer approval | Hosted HTTPS, phone camera and device compatibility |
| JV-199 · Originals | Separate staff key and account for paper items on one checklist. Lawyer verifies the staff reference before saving a receipt | Practice onboarding and access review |
| JV-200 · Outstanding items | Ask via local voice commands, see missing copies, draft reminders and send a reviewed link | Real recipient delivery |

## Set up one practice

1. Use an isolated HTTPS origin and a private writable database directory. Install [service dependencies](service/requirements.txt) in a virtual environment. Run from the repository root so the service can serve the shared [exchange module](app/exchange.js).
2. Supply `JURIVA_DOCUMENT_ORIGIN` as the exact HTTPS origin without a trailing slash. Supply `JURIVA_DOCUMENT_TOKEN` as a unique, randomly generated secret, e.g. `secrets.token_urlsafe(48)` from Python. Configure these in both the server process and the owner's Mac app process. Keep credentials out of Git, the renderer, browser build and shared launch scripts. The token grants practice-wide administrative access to this service. Use one isolated owner and database per deployment.
3. Set `JURIVA_DOCUMENT_DB` to a new absolute SQLite path on the server. Set `JURIVA_DOCUMENT_OWNER` on the Mac to the exact signed-in local account email. The smoke build disables the live connection. Unconfigured users retain offline exchange.
4. Run `python -B -m service.documents` behind a TLS reverse proxy. It listens on loopback port 7852 by default. Override with `JURIVA_DOCUMENT_PORT`. Preserve the public Host, Origin and authorization headers. Restrict the admin route `/desk` to trusted networks where possible. Disable sensitive URL, request and response logging. Use request limits, rate limiting and an operator-reviewed retention policy. Use a dedicated origin with no other scripts. The web service supplies the code that unlocks files, so a compromised host could expose plaintext. See [Flask security guidance](https://flask.palletsprojects.com/en/stable/web-security/).
5. Optional SMS requires server-only `JURIVA_TWILIO_ACCOUNT_SID`, `JURIVA_TWILIO_AUTH_TOKEN` and `JURIVA_TWILIO_FROM`. Configure an authorized sender. The [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource) receives the destination and a generic message containing the portal link, including the activation secret for an unused invitation. It never needs the document key. Review consent and destination each time. A provider acceptance is not proof of delivery. Check the provider before retrying an uncertain submission.

## Lifecycle and limits

- One client and one optional staff account per checklist. Unused invitations expire after 24 hours. Reissuing an unused link replaces the previous one. Access requires a password and a separate key to read the encrypted contents. Verify the recipient independently. For lost passwords, review pending uploads before revoking and creating a fresh invitation. For suspected key exposure, revoke, close the request and create a new checklist.
- The portal stores encrypted checklist snapshots and pending submissions. It also stores account verifiers, identifiers, timestamps, roles and review status. Staff receive paper item titles and receipt dates. The client never receives staff names or private storage references. Review document titles before publishing.
- Sessions last 30 minutes. Access expires 30 days after the last sync. Expired rows are cleaned on subsequent desktop or login traffic. Revoke explicitly to delete a role's active database records. Revocation cannot recall shared offline files, copies already downloaded or database backups.
- Reopen Online portal to publish changes, check submissions and retry interrupted acknowledgements. An open recipient page polls every 15 seconds while visible. Each batch allows 5 MB total. The service caps each account at 12 pending submissions and 64 history entries. Review pending items before revoking. Accepted and declined batches lose their stored upload bodies. The server retains receipt history until revocation or expiry.
- Keep operator credentials available until all accounts are revoked. Closing, archiving and deleting a case with active links requires revocation first. The Mac app and service must be configured separately. No automatic installation or production deployment is included.

## Verification

- [Hosted browser workflow](tests/phase13f-online.cjs) used a real temporary Flask server and SQLite database, a simulated desktop bridge and SMS fixture, and separate client and staff browser contexts. It tested isolated views at 375 px, camera file input with a sample PNG, review, simulated interruption after saving, reconciliation, local outstanding commands and revocation. Run from the repository root with `JURIVA_PORTAL_PYTHON` pointing to the service virtual environment's Python and Playwright available.
- [Service tests](service/test_documents.py) exercised authentication, role isolation, expiry, stale updates, invitations, duplicate submissions, conflicting reviews, body removal, throttling, SMS consent and mocked provider outcomes. Run `python -B -m unittest service.test_documents service.test_portal service.test_loopback` in the service environment.
- [Native tests](src-tauri/src/vault/document_portal.rs) covered owner-side request filtering, stale revisions, recipient matching and HTTP responses on loopback. [Vault checks](src-tauri/src/vault/requests.rs) covered key separation and removal on restored or readable copies.
- Across full and focused local runs, 69 distinct Chromium suites, 65 Rust tests, 20 application Python tests and 23 service tests passed. The isolated Mac smoke test passed, including the disabled live portal guard. The regular development bundle passed plist validation and executable and six service resource comparisons.
- No real accounts, external SMS or client documents were used. A packaged Mac connected to a production HTTPS service, physical phone camera capture and carrier delivery still require live verification.
