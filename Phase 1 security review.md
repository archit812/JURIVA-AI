# Juriva Phase 1 security review

**25 December 2026 · macOS on Apple Silicon · Local desktop accounts**

The Phase 1 engineering checks passed on the local working tree based on commit `a8fca7f`. Only disposable accounts, temporary SQLite databases and fictional matters were used. The review covered the desktop app. The separate browser preview stores fictional records in IndexedDB and has no account vault.

## Changes and verification

| Area | Result |
|---|---|
| Local enrolment and sign-in | The native app created two accounts with authenticator setup, decoded a QR image, verified codes generated independently with WebCrypto, signed out and signed in again. Switching forms waits for the old setup to close. |
| Verification expiry | Native deadlines cover five minutes for sign-in and ten for enrolment or recovery. Expired forms clear the QR image and key. Tests covered failed cancellation, suspended timers, exhausted retries and delayed success and failure replies. Late success signs out and requires fresh verification. |
| Password and recovery | Tests required a fresh code for password changes and checked that another open connection lost access after rotation. Cancelling or abandoning recovery preserved the previous login. Successful recovery rotated the recovery key and authenticator while preserving files. |
| Session boundaries | Tests checked the 30-minute idle and 12-hour total limits using controlled time. Background checks did not extend them. Five failed verifications triggered a 15-minute cooldown that survived reopening the database and left a second account available. A resumed window concealed its contents until the native session check returned. |
| Vault and activity | Mac tests checked private vault and database permissions and rejection of linked vault paths. Activity recorded sign-in, sign-out, expiry, backups and restoration. SQLite integrity and foreign key checks passed. Selected fictional plaintext markers were absent in the database and snapshot. |
| Backup, restore and export | Native tests covered snapshot rotation, wrong passwords, incomplete or damaged archives, rollback, restore as copies, and readable exports. The Mac flow restored an attachment and checked its contents. A pending document save requires its original live session before writing. |
| Deletion and isolation | The Mac test deleted the second disposable account through the account settings screen. It verified one account remained, with the original two personal records, two attachments and one snapshot. Tests also checked account-specific drafts, general chat and trash. |
| Compatibility | An isolated build of the original commit generated a vault, local snapshot and portable archive. The patched code signed in, read the original attachment and recovered identical bytes from both backup formats. |

## Dependency review

Cargo Audit reported [RUSTSEC-2026-0459](https://rustsec.org/advisories/RUSTSEC-2026-0459.html) for the old bundled SQLite dependency. The patch moves rusqlite from 0.32.1 to 0.41.1 and libsqlite3-sys from 0.30.1 to 0.39.1. The repeat scan covered 458 locked dependencies against 1,691 advisories at RustSec revision `bc59f0e1a` and reported no findings. npm audit reported zero findings in the desktop build package lock. These results describe the databases available at review time.

## Evidence

- All 26 Rust tests passed, including 22 vault and backup tests. Clippy passed with warnings treated as errors.
- Both Playwright account suites passed with a simulated native bridge. The tests control time and window visibility.
- The expanded desktop test passed twice with the real Mac webview and Rust vault. The AI service was simulated. Delivery used an isolated local inbox. Both Python service tests passed.
- The review used the [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) to check idle and absolute expiry, logout and session invalidation.

## What the checks do not establish

This was an internal engineering review. It did not include independent penetration testing, macOS notarization, a physical authenticator phone, manual OS file-picker interaction or a live client database. The export and restore logic was tested directly with temporary paths. Sleep and timeout tests used controlled events and clocks.

Juriva encrypts case content, attachments, working drafts and account history at the application layer. SQLite metadata such as record IDs, sizes, counts and cooldown times remains visible. A recovery key helps reopen an existing vault. Losing the vault and its backups loses the underlying records. Readable exports and separately saved portable backups remain outside account deletion. The activity log is a limited local history.
