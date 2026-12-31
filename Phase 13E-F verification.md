# Phase 13E-F · Reviewed calendar sync

This milestone addresses [JV-196](audit/phase13.csv) in the signed-in personal Mac workspace. Open **Court diary → Calendar sync**. Google Calendar and Outlook Calendar each have their own connection and independent event links.

## What changes

- A lawyer picks a dated hearing or open task and confirms creation on the primary calendar. The initial event is private, has the generic title **Juriva diary**, and has no guests. The request includes the schedule and an opaque request identifier. Juriva leaves out case and task titles, case numbers, court details and documents. Check calendar sharing settings before linking.
- Dates use India time. A date with no time becomes a one-day, all-day event. Timed events initially last 30 minutes. Moving a timed event to another time preserves its current duration. Juriva compares start dates and times only. It does not import durations, event names or notes.
- **Compare** reads one linked event. **Compare linked events** reads the filtered list in order. A failed read stops the batch. The stop control lets the current read finish. Comparison makes no changes to the dates.
- Each entry shows the case time, the provider time and the last agreed time. If only one side moved, Juriva identifies it. If both moved differently, it flags a conflict. Review either direction and confirm each change individually. If the parties now agree, confirmation refreshes the local baseline without a remote write.
- Changing the hearing date clears its item number and court listing receipt. Recheck the room, bench and official listing. Calculated deadlines reject imports in both the interface and native code. Use **Recalculate deadline**. Existing Mac Calendar reminders use their own settings and may duplicate alerts or use device time.

## Failure handling and account boundaries

The native process rechecks the signed-in account, case revision, current hearing cycle or open task, link version and provider event before applying a change. A provider write sends an If-Match header with the reviewed version. A changed version or conflict response requires comparison again. A local import and its link update share a SQLite transaction. There is no distributed transaction with a provider. If connectivity fails or the case changes during a remote write, check both copies before retrying.

Event IDs, request IDs, provider identity and last agreed dates stay in the encrypted connection. If creation loses its response, the reserved request remains visible. Inspect the provider before using **Recover link**. Google recovery first looks up the reserved event ID. Outlook recovery reuses the transaction ID. Duplicate prevention depends on provider behavior. **Unlink** removes only the local association. Missing, cancelled, archived and completed entries never trigger automatic deletion. Recording a hearing outcome starts a separate hearing cycle.

A confirmed identity check binds the account to a provider identifier. Use **Manage → Renew calendar access** with a fresh token from the same account to preserve links. Disconnecting removes the local connection and all its links. It leaves provider events in place.

## Verification

Across full and focused runs, 66 distinct Chromium suites, 60 Rust tests, 20 Python tests and two Mac smoke runs passed. The regular Mac development bundle passed plist validation and its executable and six packaged service files matched their build inputs.

- [Native tests](src-tauri/src/vault/links/calendar/tests.rs) exercise both provider formats, leap days, time zones, all-day boundaries, unsupported meetings, invalid versions, credential renewal, stale revisions, interrupted creation and conditional updates. A disposable encrypted vault and loopback HTTP servers exercise the request and persistence paths, including 401, 403, 404, 412, 429 and server failures.
- [Browser tests](tests/phase13ef.cjs) use an isolated desktop bridge and fictional cases. They cover hidden private cases, cancellation, both directions of conflict resolution, matching times, failed and stopped batches, recovery, unlinking, protected deadlines and token entry. Screens were checked at 1320 and 850 pixels wide.
- [Mac smoke test](tests/native-smoke.js) checks local setup, the identity gate and disconnection without a real token.

## Limits and remaining checks

The feature runs on request for events created through this screen. It does not scan unrelated events, synchronize in the background, manage recurring events or meetings with guests, or automate OAuth sign-in. Live Google and Microsoft accounts were not used. Before real calendar use, verify delegated permissions and identity, provider-specific time conversions and all-day transitions, simultaneous edits and stale-version rejection, interrupted creation and token renewal in dedicated test accounts. In particular, confirm how Microsoft Graph handles conditional writes in the target tenant.

The implementation follows the documented request formats for [Google event creation](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert) and [resource versions](https://developers.google.com/workspace/calendar/api/guides/version-resources), and Microsoft Graph [creation](https://learn.microsoft.com/en-us/graph/api/user-post-events?view=graph-rest-1.0), [reads](https://learn.microsoft.com/en-us/graph/api/event-get?view=graph-rest-1.0) and [updates](https://learn.microsoft.com/en-us/graph/api/event-update?view=graph-rest-1.0).
