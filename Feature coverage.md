# Prototype vs feature specs – coverage

Reviewed 6–7 Dec 2026 by reading the prototype code against the 14 PDFs. Only a few items were tested by hand. Tablet and mobile layouts were not rechecked.

Every feature has its screens. "Workflow" means how much of the specified flow you can actually click through.

| # | Feature | Workflow | Main gaps left |
|---|---|---|---|
| 01 | AI Legal Assistant | Partial | Save, Use in draft and Translate only show a message; jurisdiction and language pickers are static; no low-confidence, error or offline states |
| 02 | Verified Research | Partial | Search and filters don't work; no sort or bench filter; no empty or no-results states |
| 03 | Summariser | Partial | Always shows the judgment layout (no charge-sheet, contract or record version); Export does nothing; no locked-PDF error |
| 04 | Ask Your Documents | Mostly | No document picker; no Save or "send to Arguments"; no "no documents" state |
| 05 | Drafting Studio | Partial | Only step 2 of the 4-step wizard exists; templates can't be selected; no "generating" state; Accept/Reject do nothing |
| 06 | Contract Review | Weak | No upload or "analysing" step; actions only show a message; no "not a contract" or "needs OCR" states |
| 07 | Matter Workspace | Mostly | Filters do nothing; no empty, archived or duplicate-case states |
| 08 | Court Diary | Mostly | The limitation calculator works; modal tabs don't change the fields; no "update next date" step; month arrows do nothing |
| 09 | Bare Acts | Weak | Search box isn't a real input; sections can't be clicked; the Hindi toggle doesn't change the text; no "copy citation" or "ask about this section" |
| 10 | Legal Translation | Weak | Every matter shows the same bail order; Export and "mark as reviewed" do nothing; no progress state |
| 11 | Security & Privacy | Partial | No locked-account screen, no MFA re-check before risky actions, no "restore account" banner |
| 12 | Arguments & Moot | Partial | The Advocate/Moot switch works; the rest is static; no empty or "mic denied" states |
| 13 | UI Animations | Strong | Theme fade only animates the background; no blur fallback; some transforms still move under reduced motion |
| 14 | Hover States | Strong | Visual states are all built. Keyboard access was fixed in PR #28. Missing: disabled icon-button rule, drop-zone copy change |

## Fixed in PR #28
- Buttons that did nothing now show a "not wired in this prototype" message.
- `href="#"` links no longer jump to Home.
- Enter sends a chat message, and Send stays disabled until you type.
- Ctrl F opens matter search. Ctrl N opens New case folder (in the desktop app only; Chrome reserves it).
- Create folder opens the workspace.
- Switches and source chips work with the keyboard. Tooltips show on keyboard focus.
- Contract Review's clause list says "8 of 18 shown".

## Left to do, in priority order
1. Empty, error and loading states across all features.
2. Flows that stop partway: drafting wizard steps 1, 3 and 4; contract upload and analysing step; diary "update next date"; MFA re-check before risky actions.
3. Real behaviour for search, filters, pickers and the Hindi toggle (they now only show a message).
4. Small fixes: Translation always shows the same document; source chips always jump to the same highlight.
5. Check the tablet and mobile layouts; test with a real keyboard and screen reader.
