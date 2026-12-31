# Phase 13E-D · Daily cause lists and hearing updates

This milestone covers JV-192 and JV-193. The [original register](audit/phase13.csv) records the baseline before implementation.

## Daily list

Open **Court diary → Daily cause list**. The selected date comes from the diary. Change the date to plan tomorrow or finish earlier hearings. The courts menu filters active cases for this view and keeps the selection while moving between dates. Reopening the view resets the filters. Group by court, courtroom and bench or put the case lead first. The case lead is the advocate grouping field. Item numbers use numeric ordering within each group. Missing details and matching start times are flagged. The list cannot infer duration, availability or travel time.

Each outstanding row opens its case. The recorded section links to hearing history. The A4 print view uses only the date, group, item, time, case title and number, party names, purpose and lead, with a blank column for handwriting. A court group repeats its heading when it continues on another page. Cases marked **Exclude from global search** require explicit inclusion for this view and print. The sheet contains identifying information. Keep printed and exported copies safe.

## Batch changes

Review shows the original listing, outcome, order notes and proposed new listing. The relative shortcuts count calendar days from the hearing date. They apply no holiday adjustments. Same-day relisting requires a later start time. The new listing uses the details entered for it. Old item numbers and details remain in hearing history. Choosing **No next date** removes the current listing while keeping the case active. The individual hearing form remains available for attaching orders or charging fees.

One save writes the reviewed cases with their expected revisions in one IndexedDB or encrypted SQLite transaction. A rejected revision aborts all changes. The in-memory diary and reminder data update after commit. Mac Calendar sync runs separately for enabled cases. A failed sync leaves the saved records intact. Check Calendar and retry from the individual case. No message is sent by the batch.

## Verification

- `tests/phase13ed.cjs` exercises leap-day offsets, natural ordering, court and lead selection, confidentiality, missing details, conflicts, case links, narrow windows, validation, navigation, review, stale edits, double submission, partial selection and reloading. It generates single and multipage PDFs when `SHOTS` is set. Run `python3 tests/phase13ed.py <shots-directory>` to check page size, order, repeated headings and excluded fields.
- `tests/phase8-integrations.cjs` simulates failed and successful saves, an enabled calendar, changed alarms, preserved task alarms and a denied calendar update. The encrypted vault test `hearing_batch_rolls_back_on_stale_linked_case` checks rollback and successful retry across two cases.
- `tests/native-smoke.js` records a hearing from the list in a temporary Mac vault and checks the next date, new item number and prior hearing identity.

All test matters are fictional. The daily list uses stored listings. Automatic court imports and live sitting status are separate work. Physical printing, real Calendar delivery and production distribution were outside these tests.

Across the full and focused runs, 64 distinct Chromium suites, 53 Rust tests and 20 Python tests passed. Two Mac smoke runs passed. The PDF check verified 27 listings across four A4 pages. The normal Mac development build passed the executable, property list and packaged service checks.
