# Phase 11 verification

All records were fictional. No live push, production relay or client account was used. The Android and Apple companions embed a shared offline workspace in native shells. The Apple app also includes a standalone SwiftUI hearing reader.

## Passed locally

| Check | Evidence |
| --- | --- |
| Desktop integration | The isolated Mac app created an authenticated device link through Tauri and a loopback relay. Invalid case, missing confirmation, incorrect digits, a mismatched case ID and a stale publication were rejected. The stored case survived backup and restore without copying pairing rights. The device was revoked. The existing document, invoice, recovery and account isolation checks passed. |
| Rust and Python | 43 Rust tests and Clippy with warnings denied passed. Python discovery passed 15 tests including six relay tests. Simultaneous claims produced a single winner. Revocation removed the relay row and outstanding inbox entries. |
| End-to-end paired screens | Chromium exercised both screens against the real disposable relay. The test substitutes the desktop IPC transport and supplies a test unlock key. It decodes a QR image, checks approval, transfers selected passages, renders a document page, tests phone and tablet layouts, exercises synthetic video, automatic and manual crops, ink, highlight, undo, reset, page expansion and case confirmation. |
| Loss and recovery | The browser test interrupted an upload after receipt, reopened offline, retried and interrupted the import acknowledgement. The case contained one attachment. A damaged update preserved the previous version. A changed case version required another destination review. A wrong device key left the stored ciphertext intact. A revoked phone could no longer pull or upload. Its local copy disappeared on reconnect. |
| Hearing export | Desktop and Swift checks covered Unicode, two exports with independent keys, exclusions, damaged files, wrong keys, search and background locking. The shared reader also rejected a wrong key, cleared it and opened a valid independent file. |
| Apple build | Built the local Swift 6 Mac reader with warnings denied. WKWebView loaded the embedded page, accessed Web Crypto and temporary IndexedDB, opened with a fixture key and locked. The iOS Swift syntax, entitlement plist and project file parsed. |
| Android build | Compiled the API 35 native shell and bundled web page, aligned the APK and verified its debug signature. The APK and Mac reader contained the same web bundle. |
| Android 15 emulator | The APK installed and launched locked. With no enrollment it stayed locked. Cancellation kept the workspace closed. The emulator’s enrolled fingerprint unlocked it. The updated build preserved access and kept the controls below the system bars. The system picker returned a fictional encrypted hearing file, biometric reauthentication succeeded, the supplied test key opened the expected text and returning after backgrounding showed only the lock screen. |
| Notifications | Two offline adapter tests used temporary keys and mocked HTTP transports. The Apple request and Firebase OAuth and message requests contained generic alerts. Relay tests covered disabled, accepted and failed delivery without rollback of the saved version. |
| Existing workflows | Twelve Chromium suites passed for the desk, hearing home, case management, court integrity, court packets, court work, preparation, specialist review and register, voice commands, chat and zoom. The regular Mac desktop app bundled and its packaged service imports passed. |

## Before a production rollout

- Build and sign iOS and iPadOS with full Xcode. Verify the actual iPhone and iPad app, camera, file providers, split view, biometric enrollment and lifecycle with disposable records. This Mac has Command Line Tools only.
- Test physical Android hardware, enrollment changes, real document photographs and OEM background behavior. The direct debug APK excludes Firebase. Build the Firebase variant with the organisation's project configuration.
- Test a privately hosted HTTPS relay across two real networks. Check revocation after offline use, backup retention, failure recovery and rate limits with the intended hosting configuration.
- Use provisioned test devices and configured credentials to verify APNs and FCM delivery, token replacement and opt-out. Provider delivery to real phones has not been verified.
- Review the entire system before entrusting real client information to it. A fully disconnected phone or independently exported file cannot be remotely erased by this workflow.
