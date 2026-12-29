"""Operator-only release build. Never upload an artifact or change a live manifest."""

import json
import os
import platform
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


def required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit("Missing " + name)
    return value


def configuration(system):
    url = urlsplit(required("JURIVA_UPDATE_URL"))
    if (
        url.scheme != "https"
        or not url.hostname
        or url.username is not None
        or url.query
        or url.fragment
        or not url.path.endswith("/latest.json")
    ):
        raise SystemExit("Expected an HTTPS URL ending in /latest.json")
    required("JURIVA_UPDATE_PUBLIC_KEY")
    required("TAURI_SIGNING_PRIVATE_KEY")
    bundle = {"createUpdaterArtifacts": True}
    if system == "darwin":
        for name in (
            "APPLE_SIGNING_IDENTITY",
            "APPLE_TEAM_ID",
            "APPLE_ID",
            "APPLE_PASSWORD",
            "JURIVA_NOTARY_PROFILE",
        ):
            required(name)
    elif system == "win32":
        cert = required("JURIVA_WINDOWS_THUMBPRINT")
        tsa = required("JURIVA_TIMESTAMP_URL")
        if not re.fullmatch("[a-fA-F0-9]{40}", cert) or not tsa.startswith("https://"):
            raise SystemExit("Check the certificate and timestamp service")
        bundle["windows"] = {
            "certificateThumbprint": cert,
            "timestampUrl": tsa,
            "digestAlgorithm": "sha256",
            "tsp": True,
            "allowDowngrades": False,
        }
    else:
        raise SystemExit("Requires a macOS or Windows signing host")
    return {"bundle": bundle}


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def one(folder, pattern):
    matches = list(folder.glob(pattern))
    if len(matches) != 1:
        raise SystemExit(
            f"Expected exactly one {pattern} in the clean release directory"
        )
    return matches[0]


def main():
    system = sys.platform
    config = configuration(system)
    arch = {"arm64": "aarch64", "amd64": "x86_64", "x86_64": "x86_64"}[
        platform.machine().lower()
    ]
    target = Path(
        os.environ.get("CARGO_TARGET_DIR", ROOT / "src-tauri" / "target")
    ).resolve()
    folder = target / "release" / "bundle"
    if folder.exists():
        raise SystemExit("Use a fresh absolute CARGO_TARGET_DIR for release builds")
    version = json.loads((ROOT / "src-tauri/tauri.conf.json").read_text())["version"]
    cli = ROOT / "node_modules/@tauri-apps/cli/tauri.js"
    run("node", cli, "build", "--config", json.dumps(config))
    if system == "darwin":
        key = "darwin-" + arch
        app = one(folder / "macos", "*.app")
        run("codesign", "--verify", "--deep", "--strict", app)
        run("xcrun", "stapler", "validate", app)
        run("spctl", "--assess", "--type", "execute", app)
        dmg = one(folder / "dmg", "*.dmg")
        run(
            "xcrun",
            "notarytool",
            "submit",
            dmg,
            "--keychain-profile",
            required("JURIVA_NOTARY_PROFILE"),
            "--wait",
        )
        run("xcrun", "stapler", "staple", dmg)
        run("xcrun", "stapler", "validate", dmg)
        package = one(folder / "macos", "*.app.tar.gz")
    else:
        key = "windows-" + arch
        package = one(folder / "nsis", "*.exe")
        for exe in (target / "release/juriva.exe", package):
            run("signtool", "verify", "/pa", "/all", "/tw", exe)
    signature = Path(str(package) + ".sig").read_text().strip()
    if not signature:
        raise SystemExit("No updater signature")
    root = required("JURIVA_UPDATE_URL").rsplit("/", 1)[0]
    entry = {
        "url": f"{root}/{version}/{key}/{quote(package.name)}",
        "signature": signature,
    }
    fragment = {"version": version, "platforms": {key: entry}}
    (folder / (key + ".json")).write_text(json.dumps(fragment, indent=2))
    print("Local manifest fragment ready for isolated install tests", folder)


if __name__ == "__main__":
    main()
