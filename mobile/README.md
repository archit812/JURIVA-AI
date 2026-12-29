# Juriva mobile and tablet companions

Start on the Mac. There are two ways to take hearing material away from the desktop. Use fictional matters until device and deployment verification are complete.

## Independent hearing file

In an active case, open **Prepare for court → Mobile brief**. Select non-private material, review the heading and save the encrypted text file. Send the key separately. A new export gets a fresh key. Open the file in the Swift reader’s **Brief** tab or choose **Read offline brief** in the unlocked mobile workspace. If already paired, that command is under **Device**.

The file contains the heading, timestamp, fictional flag and chosen passages with source labels. Free text and file names can identify people. Review them before sharing. An export excludes raw case IDs, contact lists, private notes, chats and original attachments. The file header is `JURIVA-HEARING-1` and the following line is the encoded AES-GCM envelope scoped to `hearing-brief`. The Swift reader keeps the file in memory. Locking clears the key field, open text, search and temporary checks. **Forget file** leaves the source file on disk. Anyone retaining both file and key can read this independent copy after a device is revoked.

## Paired case

1. Configure a relay as described below. Sign into a personal workspace on the Mac. In **Security & backups → Paired devices**, select **Pair device**. Confirm the active case and device label. The code is private and expires in five minutes.
2. Open **Paired case** on Apple devices or launch the Android app. Unlock with enrolled biometrics. Scan the QR, verify the relay address and choose **Connect**. Enter the six digits shown by the phone on the original Mac. A lost or intercepted QR warrants immediate revocation.
3. Select **Device status → Send update**. Review the heading and select passages, an optional PDF page or a JPEG or PNG image. Review the rendered preview. This replaces the paired snapshot. Only the explicit selection and heading are sent. Each pairing has a distinct key. One paired case is stored per mobile workspace.
4. Unlock or tap **Refresh** to retrieve the latest version. Check the date before relying on a cached copy. Search, enlarge text and check items for this reading session. A tablet shows the brief and page side by side. **Expand page** enlarges a document. **Mark up a copy** allows ink, highlighting, rectangular cropping and reset. A shared page is a rendered image. Original desktop files stay unchanged.
5. **Scan page** uses the camera. **Choose photo** accepts images up to 16 MB. Automatic cropping works best with light paper against a darker surface. Inspect the result. Reset or crop manually if needed. **Review destination** saves one encrypted pending copy locally. **Keep offline** retains it. Confirm the current case before uploading. If the version changed, refresh and review again. Uploading sends a JPEG copy to the desktop inbox. Scans are reviewed one page at a time.
6. On the Mac, choose **Device status → Review scan**. Check the title and image before importing. A lost acknowledgement leaves the item available for cleanup. Retry with the same item to avoid duplicate attachments. The relay limits each envelope to 6 MiB encoded and each device to 12 outstanding scans.
7. For a lost device, use **Revoke** on the Mac and verify the device disappears. This deletes the relay link, pending items and current snapshot. The mobile app drops its local pairing and queued scan when it receives the revocation on a subsequent request. A disconnected device cannot be wiped remotely. **Forget device** only clears local state. Revoke on the Mac too, before deleting the desktop account. Desktop backups and restored case copies exclude pairing credentials.

## Private relay

The paired workflow requires an operator-managed HTTPS origin. The desktop and mobile apps do not use a public default server. For isolated tests, the smoke build alone allows a loopback HTTP desktop endpoint. The actual mobile app requires HTTPS.

- Set `JURIVA_RELAY_SECRET` on the relay and Mac using a private environment or secret manager. Use an independent, randomly generated provisioning secret of at least 32 characters. Keep secrets out of source control and shell history.
- Set `JURIVA_RELAY_DB` on the relay to a private SQLite path outside any web root. Start `python3 -B relay/server.py` from the repository root. It binds to loopback, port 8137 by default. Override with `JURIVA_PORT`. Use a trusted TLS proxy for `POST /v1` and `OPTIONS /v1`. Disable body logging, restrict network access, apply rate and concurrency limits, and allow requests up to 6 MiB plus 4 KiB. The built-in service is a single-organisation development backend. Review proxying, retention, backups and abuse controls before production.
- Set `JURIVA_RELAY_URL` to the HTTPS origin without a path on the Mac and launch the Juriva executable with both desktop variables in its environment. Changing the origin does not transfer existing links. Revoke them at the original address first.
- The relay stores versioned ciphertext, random identifiers, hashed access tokens, pending confirmation digits, timestamps and optional notification destinations. It sees timing, sizes and request metadata. Never log request bodies or QR images. The QR carries the content key and one-time invitation. The desktop keeps device secrets sealed to its signed-in local account. The handset uses a biometric-protected key and encrypted IndexedDB. Re-enrollment or storage loss can make a local copy unreadable. Revoke and re-pair from the Mac. Unsubmitted changes on a lost device cannot be recovered.
- The transfer is deliberately selective. Publishing replaces a snapshot and mobile uploads return for desktop review. There is no background mirroring of the entire vault or live multi-author document editing.

## Optional update notifications

Install `relay/requirements.txt` in an isolated Python environment and set `JURIVA_PUSH=1` on the relay. Credentials stay on the server. Notifications contain a generic instruction to open Juriva. A provider acceptance does not establish delivery. The relay returns notification failure separately from the saved update.

- For APNs set `JURIVA_APNS_TEAM`, `JURIVA_APNS_KEY_ID` and `JURIVA_APNS_P8` (private key path). Sandbox is the default. Set `JURIVA_APNS_MODE=production` only for a production-signed build. The default topic is `com.juriva.briefreader`. Override with `JURIVA_APNS_TOPIC` if the identifier differs. Enable the Push Notifications capability and select `mobile/JurivaPush.entitlements` for a provisioned development iOS target. Use the correct entitlement in distribution.
- For Firebase, set `JURIVA_FCM_FILE` to the service-account file on the relay. Put the app configuration `google-services.json` in `mobile/android/app` locally before building with Gradle. The direct debug APK omits Firebase. Automatic messaging initialization is disabled. Choose **Device → Notifications → Enable** on the handset to register. Disable to clear the relay destination. Re-enable if the OS replaces the device token.

## Building

Run `npm ci` and `node mobile/bundle.mjs` at the repository root. The embedded page bundles its scripts and QR decoder locally.

- **Mac reader** · `sh mobile/build-mac.sh` with Swift 6 and macOS 14+. Open `mobile/build/Juriva Brief Reader.app`. This local build is unnotarised.
- **iPhone and iPad** · Open `mobile/JurivaBrief.xcodeproj` in full Xcode after bundling. Choose JurivaBrief and a development team. Use iOS or iPadOS 17+. Check permissions, file selection, real camera focus, enrollment changes, backgrounding, split view, rotation and large type.
- **Android** · Use an Android SDK with platform 35 and build tools 35.0.0 and a JDK supporting Java 11 compilation. Set `ANDROID_HOME` and run `sh mobile/build-android.sh` for a debug APK under `mobile/build/android`. For the Firebase variant use `gradle -p mobile/android :app:assembleDebug` with JDK 17 and Gradle 8.11.1. The app targets Android 15, requires Android 11+ and strong biometric enrollment, and uses the installed system WebView.
- **Desktop** · Run `python3 -B serve.py --prepare` before building, then `npm run desktop:build -- --debug --bundles app` on macOS.

## Repeating the checks

Use a disposable test directory, local test accounts and fictional data. See [verification notes](VERIFICATION.md). Start `python3 -B serve.py` in a separate terminal for browser tests. Make Playwright and Chromium available to Node.

```sh
node mobile/bundle.mjs
node tests/phase11-sync.cjs
python3 -B -m unittest discover -s tests -p 'test_*.py'
# Optional provider libraries installed, all network calls mocked
PYTHONPATH=. python3 -B tests/push_adapters.py
# On an Apple Silicon Mac
swiftc -swift-version 6 -parse-as-library -D BRIEF_TEST -target arm64-apple-macosx14.0 \
  mobile/BriefReader/HearingBrief.swift mobile/BriefReader/BriefReader.swift tests/BriefInterop.swift -o mobile/build/brief-check
BRIEF_CHECK=mobile/build/brief-check node tests/phase11-brief.cjs
swiftc -swift-version 6 -parse-as-library -D WORKSPACE_TEST -target arm64-apple-macosx14.0 \
  mobile/BriefReader/Devices.swift tests/MobileWebKit.swift -o mobile/build/assets/wk-test
mobile/build/assets/wk-test
```
