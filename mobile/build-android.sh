#!/bin/sh
# Local APK without Firebase. Use Gradle for provider-enabled builds.
set -eu
umask 077
cd "$(dirname "$0")/.."
out=${1:-mobile/build/android}
mkdir -p "$out"
d=$(cd "$out" && pwd)
sdk=${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}
tools=${ANDROID_BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}
if [ ! -f "$sdk" ] || [ ! -x "$tools/aapt2" ]; then
  echo "Set ANDROID_HOME to an Android SDK with platform 35 and build tools 35.0.0." >&2
  exit 1
fi
tmp=$(mktemp -d "$d/build.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
a=mobile/android/app/src/main
mkdir -p "$tmp/classes" "$tmp/dex"
node mobile/bundle.mjs
javac --release 11 -classpath "$sdk" -d "$tmp/classes" "$a/java/com/juriva/mobile/Juriva.java"
"$tools/aapt2" link -I "$sdk" --manifest "$a/AndroidManifest.xml" -A mobile/build/assets -o "$tmp/base.apk"
"$tools/d8" --min-api 30 --lib "$sdk" --output "$tmp/dex" "$tmp/classes/com/juriva/mobile/"*.class
(cd "$tmp/dex" && zip -q "$tmp/base.apk" classes.dex)
"$tools/zipalign" -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
if [ ! -e "$d/debug.jks" ]; then keytool -genkeypair -alias androiddebugkey -keyalg RSA -keystore "$d/debug.jks" -storepass android -keypass android -validity 365 -dname "CN=Android Debug"; fi
"$tools/apksigner" sign --ks "$d/debug.jks" --ks-pass pass:android --out "$d/Juriva-debug.apk" "$tmp/aligned.apk"
"$tools/apksigner" verify -v "$d/Juriva-debug.apk"
