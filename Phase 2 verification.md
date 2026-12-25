# Phase 2 · Desktop interface and navigation

Verified locally on Apple Silicon using fictional matters and disposable accounts.

| Roadmap item | Checks |
| --- | --- |
| Case folders | Hearing date and time ordering, undated cases last, grid and list, weekly navigation, filters surviving a round trip through a case |
| Sidebar | Collapse and reload, narrow menu, recent chats, Escape, pinned cases and library links |
| Workspace search | Command or Control + K, embedded tools, category filters, arrow keys, opening the exact item, scrolling and wrapping through 120 matching drafts |
| Separate conversations | General chat without a case, case chat, named threads, unsent prompts, switching and reopening |
| Current case | The active folder stays visible as the sidebar changes. Checked overview, chat, drafting, tools, research and billing with a long case name across six window widths |
| Resize and zoom | Desktop breakpoints, the minimum window at 200% zoom in Chromium, plus 50–200% zoom and reset using synthetic keyboard events in the Mac webview |
| Accounts and branding | Local registration, authenticator enrollment, sign-in and sign-out, two-account isolation and the shared Juriva SVG on account and workspace screens |

Search uses the current workspace in memory. It skips archived and search-excluded cases, notes, chat answers and file contents. For an unnamed chat it uses the latest question as the label.

## Verification runs

- 26 Playwright suites in isolated Chromium contexts. For tests that specify installed Chrome, temporary copies used Playwright Chromium instead.
- 26 Rust tests, Clippy with warnings treated as errors, and two Python backend tests.
- A separate Mac smoke-test build with a temporary database, simulated AI provider and loopback inbox. The normal debug build also compiled with the smoke-test feature off.

To repeat the main navigation checks, start the [browser preview](README.md#browser-preview) on port 5184. With Playwright installed, run the following from the repository root. Both tests use installed Chrome by default or Playwright Chromium when PLAYWRIGHT_BROWSERS_PATH is set.

```sh
node tests/workspace-search.cjs
node tests/phase2-navigation.cjs
```

Windows, release packaging, live AI answers, eCourts and external mail delivery were outside this verification. No real client records were used.
