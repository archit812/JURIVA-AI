# Juriva Brief Reader · Phase 11A

The first mobile workflow is a read-only hearing snapshot. The desktop export and the SwiftUI reader work without a Juriva server or a cloud account. Use fictional cases for development.

## What moves

The desktop displays the case title, number, court and hearing details before selection. The snapshot includes that heading, a fictional-data flag, an export timestamp and the explicitly selected text and source labels. Notes come from the existing non-private hearing sections. Checklist items must be open and marked for the bundle. Exhibit entries include their numbers and titles. The app omits the contact list, original files, task details, case identifiers used internally, chats and private notes. Free text and filenames can themselves contain identifying information. Check the preview.

Each export has a fresh 32-byte random key. The first line is `JURIVA-HEARING-1`. The second is the desktop exchange helper's encoded AES-GCM payload scoped to `hearing-brief`. The key is separate from the file and is cleared from the dialog on close. The reader uses CryptoKit and keeps the imported ciphertext in memory. A failed unlock clears the entered key. An inactive or background window discards its open brief, key field, search and checks. **Forget file** discards the loaded copy without deleting the original. Do not store the key alongside the file. Clipboard history and OS file-provider copies are outside Juriva's control.

## Development

- On a Mac with Swift 6 and macOS 14 or later, run `sh mobile/build-mac.sh` from the repository root. Open `mobile/build/Juriva Brief Reader.app`. This command-line build is for local development and is not a notarised release.
- With full Xcode and the appropriate runtimes, open `mobile/JurivaBrief.xcodeproj` and choose the JurivaBrief target. Test iOS 17+ and iPadOS 17+ in both orientations, including file-provider cancellation, keyboard input, Dynamic Type, background locking and iPad split view. There are no bundled credentials, provisioning profiles or third-party Swift packages.
- Start the local desktop preview with `python3 serve.py`. Run the following with Playwright available to Node and a local browser installed.

```sh
mkdir -p mobile/build
swiftc -swift-version 6 -parse-as-library -D BRIEF_TEST \
  -target "$(uname -m)-apple-macosx14.0" \
  mobile/BriefReader/*.swift tests/BriefInterop.swift -o mobile/build/brief-check
BRIEF_CHECK=mobile/build/brief-check node tests/phase11-brief.cjs
```

## Verification scope

The browser test passed at 1270 and 520 pixels and supplied two fictional exports directly to the Swift interoperability check. Checks covered explicit selection, excluded fields, invalid sizes, cancel and retry, fresh keys, key masking and cleanup, wrong keys, damaged and incomplete files, Hindi text and references, and the session transitions for inactive and background windows. The Mac smoke test also saved a native encrypted file in its temporary output folder and cleared the key. Both the normal desktop app and local Mac reader built. Reader startup was checked on Mac.

Twelve surrounding Chromium suites passed using the bundled browser. They covered the desk, hearing home, case management, court integrity, court packets, court work, preparation, both specialist suites, voice commands, case chat and zoom.

The Xcode project passed a plist syntax check. This Mac has command line tools without Xcode, an iOS SDK or simulator. The iPhone and iPad build, real device lifecycle, system file picker and device transfer are unverified. Android, QR pairing, scanning, markup, sync, push, biometric unlock and managed-device revocation remain later Phase 11 work. This copy cannot be revoked remotely.
