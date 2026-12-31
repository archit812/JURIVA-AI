# Phase 13D · Arguments and case weaknesses

This first desktop milestone addresses parts of JV-175 through JV-179. It leaves the original [audit register](audit/phase13.csv) unchanged.

## Try it with a fictional case

1. In **Preparation → Evidence**, select two passages from the record. In **Research**, save checked excerpts for relevant authorities.
2. Under **Arguments**, add an issue or start with a disputed event or exhibit. Select the record passages. Mark the opposing pleading if applicable. Choose supporting and contrary authorities separately. Each authority can take only one role per issue.
3. Enter a position and a private weakness manually. Alternatively select **Build argument and identify a weakness** in the AI drafting menu. Review the request, send only fictional excerpts, then inspect both suggestions. Append and edit before saving. No existing weakness is overwritten.
4. Check the issue for missing support, potential conflicts, an outstanding paper copy or an unanswered objection. Compare the original passages. Use **Review weakness** to edit or resolve a point. The assessment stays accessible after resolution.
5. **Create follow-up** opens a task without copying the private assessment into the task. Tasks have normal register visibility. Completing a task and resolving an assessment are separate decisions. Removing the assessment preserves the task and drops its link.
6. Reorder the issues, select an issue in **Court bundle** and verify the linked sources. Objections without a linked pleading are labelled hypothetical. Linked contrary authorities and pleadings are identified in the argument note. Private assessments stay out of the bundle.

## Safeguards and limits

- The paired request sends the issue title and selected passages with their source labels and roles. It does not include other arguments, assessments or private notes. The case AI policy is checked at dispatch. Each proposed section must carry matching quotations. The position must cite a supporting record and a supporting authority if one was selected. A quotation from opposing material cannot serve as a supporting reference in that position.
- These checks apply to the paired suggestion at review time. The lawyer can edit the wording and links afterward. Manual drafts and single-field suggestions require independent source review. Text matches cannot establish factual accuracy, document authenticity, or legal effect.
- Local warnings use recorded exhibit information, saved research treatment and page text. Document-level exhibit matches can be broader than the issue. Differences between numbers or wording require interpretation. The app cannot establish that a pleading is genuine or that a judgment is still good law.
- No paid provider or real case was used. Live quality, automatic issue generation from full pleadings, broader opposing argument simulation, expanded witness work and custom oral time budgets remain open.

## Test coverage

The browser test in `tests/phase13d.cjs` uses fictional records and intercepted responses. It checks invalid quotes, source roles, changed request previews, reviewer control, reordering, persistence, task privacy, unlinking, adverse research, changed page text, disabled AI and packet output. Run it against the loopback preview with Playwright installed. The Rust backup suite checks same-case links and rejects invalid records. The native smoke fixture exercises the paired request against a simulated provider and reopens the saved record in a temporary Mac vault.

## Local results

Fifteen distinct Chromium suites, 49 Rust tests and 20 Python tests passed. An independent PDF check confirmed physical page numbers, citations and private exclusions. The vault tests caught a regression for older case records without preparation data. Restoring the optional-field behaviour fixed it while keeping the new link checks.

The native fixture now expects eight simulated AI requests and 296 simulated tokens, including the paired suggestion. One Mac run timed out waiting for the packet preview. After adding diagnostic messages, two consecutive runs with fresh temporary vaults passed both the preview and the full native suite. The cause of the single timeout is unconfirmed.

## Second desktop milestone · Pleading issues and opposing counsel

**JV-175.** The issue finder works on selected documents and page ranges. Each document starts excluded. An offline pass looks for written questions and phrasing such as “whether” and “क्या”. The optional model pass uses an explicit request preview, the selected page text, document roles and an optional focus. Each response must quote its own batch. Saving selected questions creates case-local issues and reuses identical page passages. Regenerating a question in the editor changes the title only after review. Existing issue IDs, assessments and linked sources are retained unless the lawyer changes the links.

**JV-176 through JV-178.** Opposing counsel rehearsal uses the issue, the lawyer’s position and chosen excerpts. Testing a current rebuttal requires a separate opt-in. A simulated objection must quote the designated opposing pleading if selected. A proposed reply must cite supporting material and cannot use an opposing source as support. Both are labelled and reviewable before appending. The recorded opposing position is preserved. The lawyer should review the question and all saved text before including the issue in a court packet.

**Limits.** Review up to 100 pages and 100 text segments per selection. Long text is split into overlapping segments. The preview shows each request, limited to 30,000 context characters. Separate batches can miss relationships between distant passages. Stopping cancels further requests and discards unfinished results. Already transmitted text cannot be recalled. The finder accepts up to one opposing excerpt per proposed issue. Source matching does not validate the lawyer’s interpretation or establish the truth of an allegation.

**Checks.** Run `node tests/phase13d-pleadings.cjs` against a loopback preview. The test checks exclusions, incorrect source IDs and quotes, multi-batch completion and cancellation, opposing roles, rebuttal opt-in, selective saving, reframing, reload and offline operation. The native fixture checks reuse of a passage in the temporary vault, private field exclusions, simulation and accounting for ten simulated requests. The first milestone’s eight-request count describes the earlier fixture. No live provider was used.

**Results.** Sixteen distinct Chromium suites passed. The initial native run reached the new workflow and then failed to fit a paragraph in the court packet. The packet width check now allows a one-pixel rounding difference. A browser regression test accepts a simulated one-pixel difference and rejects a four-pixel overflow. The packet and both Phase 13D suites passed again, along with an independent check of the 11-page PDF. Two full native runs passed with fresh temporary vaults. Both measured zero horizontal overflow, so the original intermittent failure’s exact cause remains unconfirmed.

## Third desktop milestone · Cross-examination and timed hearing notes

**JV-180.** In **Preparation → Witnesses**, link saved evidence and choose **Add question**. Each question uses one or two passages linked to that witness. Add follow-ups for an admission, denial or uncertain response. Reorder, rehearse and edit the sequence in the case. A witness can have up to 100 questions. The desktop backup validator checks the witness links, question fields and allowed responses. Remove or revise dependent questions before unlinking a passage.

**Suggestions.** Local prompts work offline. The optional AI preview uses only the instruction and selected page numbers and excerpts. The suggestion must include an exact quote from each selected passage in order. Check the interpretation against the original before use. Quotation matching cannot establish accuracy. An excerpt itself may identify a witness or contain sensitive material.

**JV-181.** In **Court bundle**, select issues, specify the order sought and choose speaking time. The default is five minutes at 110 words per minute. Presets cover 5, 10, 15 and 30 minutes. Custom settings allow 1–60 whole minutes and 80–180 words per minute. Opening, record, submissions, reply and relief receive 10%, 20%, 40%, 20% and 10% respectively. Numbering and references are outside the spoken budget. Whitespace-based counts are estimates and can be unreliable for some languages. Ellipses mark shortened points. Check all shortened passages before rehearsal. The preview timer tracks the current stage and supports pause, resume and reset.

**JV-182.** Select **Output → Hearing note only** for the A4 note with numbered references. Use the full numbered bundle for the linked text and selected exhibits. Selecting a witness includes their name, prepared questions, conditional prompts and source references. The full bundle also includes the linked excerpts. Private rehearsal responses, notes and assessments are excluded. Always inspect what is written in selected material before printing. Selections last for this visit. The existing encrypted mobile brief is unchanged.

**Regression checks.** A Mac run logged a concealed document immediately before preview. Hidden content can report zero size during the session check. Pagination now waits for the document to become visible. `tests/court-packet.cjs` exercises concealment and restoration. Only the smoke-test build requests window focus during a concealed preview or workspace search. The normal app keeps its session checks.

**Local verification.** All 60 Chromium suites, 49 Rust tests and 20 Python tests passed. `tests/phase13d-hearing.cjs` covers 300 duration and pace combinations, private fields, changed evidence, mismatched quotes, saved questions, branching, timer controls and print selection. Independent PDF checks in `tests/packet-pdf.py` and `tests/phase13d-hearing.py` verified the numbered packet and two-page A4 hearing note, including source references and private exclusions. Tests use fictional data. No live model evaluation, legal validation, physical printing or phone testing was performed.

**Mac verification.** One repeat run failed the workspace search focus assertion after the hearing checks passed. A subsequent test process was killed on launch. With the focus handling above and a fresh copy of the test binary, two consecutive full runs passed in separate temporary vaults. Both checked saved witness questions, the 15-minute hearing note, private exclusions, exhibit previews, workspace search and 11 simulated AI requests. Neither final run reproduced the focus failure. The regular development app was rebuilt without smoke features and its executable, service files and property list were checked.
