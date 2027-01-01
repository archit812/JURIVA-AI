# Phase 13F · Client document checklists

This first desktop milestone covers the offline portions of [JV-197 through JV-200](audit/phase13.csv). See the [workflow](README.md#client-document-checklists).

## What lawyers and clients can do

- **Request documents.** Choose one client or represented party from the current case. Set a due date and instructions, then list up to 12 documents. Choose a digital copy, an original or both for each item. Suggestions use unlinked exhibits, outstanding originals and unresolved missing-document assessments. Only names selected by the lawyer go onto the page. Review them for sensitive details.
- **Return files.** The client opens a saved encrypted HTML page with a separately supplied key. The page accepts PDF, JPEG, PNG and plain text. Clients can choose a photo, scan or file for each requested digital copy and return partial batches of up to 5 MB total per response. Send the encrypted response file back through an agreed channel. No server receives it automatically.
- **Review and file.** The lawyer verifies the sender, opens the response in the corresponding checklist and confirms the page counts. A preview shows text excerpts, images and the first PDF page on Mac. The app checks extensions and basic file signatures. These checks cannot establish authenticity or guarantee file safety. The accepted batch and receipts are saved together with the current case revision. A name collision gets a numbered suffix. Responses cannot fill unrequested items or overwrite prior receipts.
- **Track originals.** In the personal Mac workspace, the signed-in case owner checks the physical original and records a date and location or receipt number. The vault checks the owner and preserves earlier receipts. A client upload cannot confirm paper delivery. The browser preview is for fictional cases. Separate delegated staff permissions remain outside this milestone.
- **Follow up.** Check outstanding digital and paper counts and draft a reminder for missing items. Copy it or hand it off to Mail or WhatsApp on Mac when contact details are present. No message is sent automatically. Share an updated page for the recipient to inspect receipts. Client pages omit private storage references, staff identity, internal assessments and unrelated case documents.

## Limits

This is an offline exchange. A shared page is a snapshot and cannot be revoked remotely. Anyone with the page and access key can read it and submit a response. Verify the sender separately. Closing the checklist removes its current key and blocks further imports. Native readable exports and restored case copies close these checklists. Keep earlier backups and previously shared files protected. For the subsequent hosted workflow, simulated SMS tests and remaining live checks, see [Phase 13F online verification](Phase%2013F%20online%20verification.md).

## Verification

- [Browser workflow](tests/phase13f.cjs) exercised partial replies, multiple files, stale and wrong-request submissions, disguised files, duplicate names, protected original status, recipient isolation, receipts, reminders and closure. The older [approval workflow](tests/phase8-practice.cjs) passed separately.
- [Native validation](src-tauri/src/vault/requests.rs) tested owner-only receipt recording, attachment binding, receipt immutability and removal of access keys from copies.
- The [Mac workflow](tests/native-smoke.js) saved a checklist, recorded an original, accepted an encrypted reply and read the saved file. [Storage checks](tests/native-backend.py) verified the extra document, isolation, SQLite integrity and absence of selected plaintext markers in the inspected storage.
- Across full and focused runs, 68 distinct Chromium suites, 63 Rust tests, 20 Python tests and the complete isolated Mac smoke run passed. The regular Mac development bundle passed plist validation, executable comparison and checks against six packaged service files. Tests used fictional records and local service fixtures. No client communications were sent.
