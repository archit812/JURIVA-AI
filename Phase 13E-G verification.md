# Phase 13E-G · Client hearing reminders

This increment covers the reviewed email and WhatsApp delivery, retry and fallback portions of [JV-186](audit/phase13.csv). The original audit remains a historical baseline.

## Workflow

Open **Court diary → Client reminders** in a signed-in personal desktop workspace. The list starts with upcoming active hearings in India time. Private cases are hidden until explicitly included. The lawyer chooses the hearing and an individual client or represented party. Add missing email addresses or international phone numbers under **Manage parties**.

The native process constructs the preview from the saved date, time and court. The subject is “Hearing reminder”. An untimed hearing says “Time to be confirmed” and remains eligible through the end of the listed day in IST. No client name, case title, case number, hearing notes or attachments are included in the message. The provider receives the selected address or number and sender information. Check the court field and destination before approving.

Each send requires a fresh review. WhatsApp also requires confirmation of the client's opt-in and conversation eligibility. The application records this confirmation. It cannot verify that the client actually granted permission. A WhatsApp acceptance only indicates that the provider accepted the request. Email delivery can be refreshed separately. Neither marks a client acknowledgement.

## Duplicate and fallback controls

- The native process reads the active account's personal case and checks the revision, role, schedule, recipient, sender and message. A moved listing or a new hearing cycle gets a separate request. An existing submission for the same hearing, party and channel is recorded before leaving the app. The encrypted journal separates upcoming reminders from hearing outcome messages.
- An unconfirmed attempt blocks another submission for 20 seconds. Wait, refresh and inspect the provider. An unchanged unconfirmed email can be retried with the same request ID for less than 23 hours after the first attempt, while the hearing is still upcoming. WhatsApp has no automatic or same-channel retry.
- A rejected, failed, bounced, cancelled or unconfirmed attempt can be reviewed for another channel. The lawyer must separately approve the fallback. An uncertain first attempt might still arrive. The app blocks fallback for accepted, pending provider delivery, delivered, suppressed and complaint states. Duplicate protection applies per registered party, not across distinct records that share an address.
- Review is manual. This screen does not automate scheduled sends, implement SMS or remote push, or process WhatsApp delivery webhooks. In-app alerts and Mac Calendar remain separate. Live sender setup, provider eligibility and real delivery have not been tested.

## Local verification

- [Native tests](src-tauri/src/vault/mail/reminder.rs) check time boundaries, international number handling, private-field exclusion, case revisions, recipient roles, changed messages, confirmation, duplicate prevention, the 20-second wait, expiry, fallback state and hearing changes.
- [Browser tests](tests/phase13eg.cjs) cover private cases, switching recipients during lookup, cancellation, consent, retry, fallback, receipt refresh and a reduced desktop window.
- The [Mac workflow](tests/native-smoke.js) uses a disposable account and a [loopback inbox](tests/local_inbox.py). A fictional WhatsApp refusal leads to a separately approved email and a simulated delivered receipt. The ordinary outcome log stays separate. No third-party messages were sent.

Across the full and focused runs, 67 distinct Chromium suites, 62 Rust tests, 20 Python tests and two Mac smoke runs passed. The regular development bundle passed plist validation. Its executable and six packaged service files matched their build inputs.
