# Phase 12A · Plan comparison and AI activity

The desktop price comparison uses the [public Juriva plan references](https://www.juriva.co.in/#pricing) checked during development. The price switch changes presentation only. It cannot start a trial, change access, set an allowance or charge anyone. Student and individual options are visible. The public catalogue has no firm offer, so no firm price was invented.

## Local verification

| Check | Result |
| --- | --- |
| Rust vault and desktop | 46 tests passed. The new tests cover stale and mismatched sessions, account isolation, sealed storage, read-only queries, a UTC leap-day rollover, the twelve-month display window, damaged records and a forced failure when writing statistics. Clippy passed with warnings denied. |
| Python | 16 tests passed. Only bounded integer token totals from successful provider replies are forwarded. Missing, malformed and unrelated provider metadata are excluded. |
| Native Mac integration | The isolated app made seven successful text requests to the fixture, each reporting 37 tokens. The screen showed seven requests, 259 tokens and one Live negotiation. Another account saw zero usage. The annual comparison displayed the expected reference price. |
| Browser | Seven Chromium suites passed. The plan test covers signed-out display, switching price periods, partial token coverage, unavailable counts, activity month selection, refresh, retry, a write warning and layout checks at 420, 800, 1000 and 1300 pixels. Other suites cover desktop layouts, hearing home, chat, voice commands, local WebRTC and zoom. |

## Boundaries

Activity is local to the desktop account. Only completed requests are recorded. A multi-step assistant task may generate several entries. UTC calendar months are independent of billing cycles. Older months drop from the display and are pruned on the next successful write. If statistics cannot be saved the app rechecks the session before returning the answer and flags incomplete totals for the remainder of that session. No prompts, replies or case content are added to the activity record.

Testing used fictional data, a simulated AI provider and local WebRTC peers. There is no payment integration or server-authoritative balance in this milestone. Credit conversion, subscription-month quotas, connected voice duration, paid entitlements, trial policy and firm access remain separate launch work. No live checkout, provider billing or release signing was tested.
