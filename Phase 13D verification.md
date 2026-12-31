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
