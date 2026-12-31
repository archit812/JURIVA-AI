# Phase 13E-C · Limitation calculator

## Scope and legal references

Juriva proposes dates for lawyer review. The calculator does not decide whether a proceeding is maintainable, which statute applies, when a limitation period legally starts or whether a court will accept a filing.

| Indian proceeding preset | Schedule article | Base period |
| --- | --- | --- |
| CPC appeal to a High Court | 116(a) | 90 days |
| CPC appeal to another court | 116(b) | 30 days |
| Appeal within the same High Court | 117 | 30 days |
| Review of judgment outside the Supreme Court | 124 | 30 days |

The presets use the decree or order date and exclude the starting day. See the Limitation Act, 1963, [schedule for appeals](https://indiacode.gov.in/server/api/core/bitstreams/ad4711f7-2ef9-41c3-8b7a-30050493cbb2/content#page=11) and [review applications](https://indiacode.gov.in/server/api/core/bitstreams/ad4711f7-2ef9-41c3-8b7a-30050493cbb2/content#page=12). The selected rule fixes the base count and counting method. For a different governing rule, choose the manual calculator and record the basis.

- [Section 12](https://indiacode.gov.in/server/api/core/bitstreams/8c2f3bc0-5daf-4d11-971f-ad5f9b78b74b/content#page=8) informs the starting day and copy exclusion controls. Juriva accepts one lawyer-confirmed inclusive interval. The user must determine the eligible period separately, including any distinction between pronouncement and the decree date. Preparation before requesting the copy is outside this interval. Juriva does not infer eligible time from application and receipt dates.
- Check [Section 29](https://indiacode.gov.in/server/api/core/bitstreams/8c2f3bc0-5daf-4d11-971f-ad5f9b78b74b/content#page=12) and any special or local limitation rules. Juriva does not automatically apply extensions, condonation, stays, disabilities, other excluded periods, court directions or filing cutoffs.
- For final-day court closure, see [Supreme Court discussion of Section 4, paragraph 25.2](https://api.sci.gov.in/supremecourt/2021/19909/19909_2021_44_1501_33366_Judgement_14-Feb-2022.pdf#page=50). Verify which closures count for the particular filing. No official holiday feed or automatic weekend assumption is used.

## Calculation and calendar changes

**JV-189.** Review the trigger, basis, base expiry, exclusions, skipped dates and proposed deadline before saving. Editing inputs clears approval. Date changes are recorded on the same task. Ordinary task edits preserve the reviewed date, category and calculation.

**JV-190.** Civil-day arithmetic avoids device daylight-saving shifts. Manual months and years use the matching day, clamped to month end if necessary. Including the starting day subtracts a day from that result. These are calculator conventions and may differ from the governing rule. Working days omit selected closures throughout. Other periods can roll a closed final day forward. The copy interval cannot start after the base date. Overlap with an already excluded starting day or nonworking days in a working-day count is counted once.

**Court holidays** applies to the selected case. A special opening overrides the weekly pattern. A date cannot be explicitly open and closed. Changing a calendar previews affected open calculated tasks, including earlier dates. Confirmation saves the revised calendar and dates in one case update. Additional task-specific closures remain in effect. Completed tasks are left alone until reopened. Older or manually entered dates without calculation inputs require manual review.

**JV-191.** Saving a reviewed calculation adds a dated task to the diary. The default three alerts use the selected morning time, falling back to the day-before clock and then 08:00. Quiet hours and paused in-app notifications apply. In-app alerts require an open, visible and unlocked workspace. Missed alerts can collapse to one current reminder. Optional Mac Calendar sync sends generic titles and revised alarms. Check the external calendar after sync, especially after a permission or delivery failure.

## Local verification

- `tests/phase13ec.cjs` checks all four rules, invalid inputs, 400 years of date boundaries, working days, overlapping exclusions, changed calendar confirmation, earlier and later revisions, alert timing, task editing and persistence.
- `tests/phase8-integrations.cjs` uses simulated Calendar access. The test checks all three alarm times and their replacement on the same event after a closure moves the date. No real calendar is written.
- Rust tests cover register validation and alarm bounds. The native smoke fixture saves and reads a leap-day calculation and the staged reminder setting in a temporary Mac vault. No client data, live provider or external message is involved.
- Across full and focused runs, 63 distinct Chromium suites passed, including 1,236 checks in the new deadline suite. All 52 Rust tests, 20 Python tests and two Mac smoke runs passed. The normal Mac development bundle, executable and packaged services were checked separately. These tests do not establish legal correctness for any matter or confirm real delivery by Calendar.
