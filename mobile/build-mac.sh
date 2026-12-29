#!/bin/sh
# Local developer build using Apple's command line tools. No provisioning profile.
set -eu
cd "$(dirname "$0")/.."
out=${1:-mobile/build}
mkdir -p "$out"
out=$(cd "$out" && pwd)
app="$out/Juriva Brief Reader.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources" "$out/swift-cache"
node mobile/bundle.mjs
cp mobile/build/assets/index.html "$app/Resources/index.html"
swiftc -swift-version 6 -warnings-as-errors -parse-as-library \
  -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$out/swift-cache" \
  mobile/BriefReader/*.swift -o "$app/MacOS/JurivaBrief"
cp src-tauri/icons/icon.icns "$app/Resources/Juriva.icns"
cat > "$app/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleExecutable</key><string>JurivaBrief</string>
  <key>CFBundleIdentifier</key><string>com.juriva.briefreader</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleName</key><string>Juriva Brief Reader</string>
  <key>CFBundleIconFile</key><string>Juriva.icns</string>
  <key>CFBundleShortVersionString</key><string>0.1</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSCameraUsageDescription</key><string>Scan a Juriva pairing code or case document.</string>
  <key>NSPrincipalClass</key><string>NSApplication</string>
</dict></plist>
PLIST
plutil -lint "$app/Info.plist"
