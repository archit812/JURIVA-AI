# Phase 13E · Court diary and reminders

## A · Calendar views (JV-183)

Day, rolling seven-day week, Monday-first month and 30-day agenda use the same active cases, hearing register and dated open tasks. Changing views keeps the selected date and filter during navigation. Selecting a day opens its full list. The dashboard keeps a seven-day summary. The diary reflects saved changes when redrawn. It does not continuously synchronize separate devices or windows.

Time conflicts are based on equal start date and time across cases, including different assigned lawyers. They exclude recorded outcomes, untimed listings and tasks. The entry forms warn before saving a conflicting slot. Juriva does not estimate hearing lengths or travel times. The record model still has one current next listing per case plus recorded outcomes.

## B · Reminder timing (JV-187) and local delivery (part of JV-186)

- In-app settings are stored separately for each account and workspace. The native vault checks revisions. The browser preview uses local IndexedDB for fictional cases. Account preferences live outside individual case exports.
- The default day-before alert is at 18:00. Same-day alerts default to 08:00, with an additional 30-minute lead for timed events. Select IST or device time. Time zone selection interprets saved wall times for that alert channel. It does not convert the times printed in case files.
- The default quiet window is 22:00–07:00. An alert falling in quiet hours moves to the quiet period’s end if possible. For earlier starts it moves to the preceding minute before quiet hours. Alerts after a timed event starts are skipped. Coincident alerts merge. An untimed event uses 09:00 or the configured later morning time as its scheduling reference.
- In-app checks run about every 30 seconds and on focus. Concealment, dialogs and an existing status message defer checks. Missed stages collapse into one current reminder. Duplicate suppression lasts for the open session. Reopening can show a still-due reminder again. Post-hearing review prompts cover the last seven days and are separately switchable.
- Mac Calendar sync is opt-in and one-way. Existing case settings retain the previous relative alarm until changed. New schedules use up to three absolute alarms per event with generic titles. Delivery depends on system permissions and Calendar. No real calendar was modified during verification.
- Automated client messaging, retry and SMS or email fallback remain open. No third-party delivery, live court feed or two-way calendar integration is claimed.

## Checks

- `tests/phase13e-diary.cjs` exercises leap-day navigation, history, filtering, scheduling warnings, moved listings, sizing at four widths, reminder previews, pause and persistence, and demo separation.
- `tests/phase13e-alerts.cjs` runs 4,349 checks, including every minute under three quiet-hour settings, an unrelated device time zone, merged alarms, dismissal of stale entries and private titles.
- `tests/phase8-integrations.cjs` simulates permission refusal, opt-in, timing changes, rescheduling, generic event titles and removal. Native tests exercise alarm bounds, encrypted settings and account separation. Two Mac smoke runs used temporary vaults and local service fixtures. The normal Mac development bundle was rebuilt and checked separately.
- The original [Phase 13 register](audit/phase13.csv) remains a historical baseline.
- Results across the full and focused runs were 62 distinct Chromium suites, 51 Rust tests and 20 Python tests passed. The Mac service fixtures used fictional data, simulated providers and a loopback inbox.
