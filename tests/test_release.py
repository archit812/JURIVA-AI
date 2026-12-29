"""Release preflight only. Neither tests nor development builds sign or upload."""

import unittest
from unittest.mock import patch

from scripts.release import configuration

COMMON = {
    "JURIVA_UPDATE_URL": "https://updates.test/latest.json",
    "JURIVA_UPDATE_PUBLIC_KEY": "fixture",
    "TAURI_SIGNING_PRIVATE_KEY": "fixture",
}


class Release(unittest.TestCase):
    def test_no_credentials(self):
        with patch.dict("os.environ", {}, clear=True):
            for system in ("darwin", "win32"):
                with self.assertRaises(SystemExit):
                    configuration(system)

    def test_windows(self):
        opts = {
            **COMMON,
            "JURIVA_WINDOWS_THUMBPRINT": "f" * 40,
            "JURIVA_TIMESTAMP_URL": "https://timestamp.test",
        }
        with patch.dict("os.environ", opts, clear=True):
            config = configuration("win32")["bundle"]
            self.assertTrue(config["createUpdaterArtifacts"])
            self.assertFalse(config["windows"]["allowDowngrades"])
            self.assertEqual(config["windows"]["digestAlgorithm"], "sha256")

    def test_macos(self):
        opts = dict.fromkeys(
            (
                "APPLE_TEAM_ID",
                "APPLE_SIGNING_IDENTITY",
                "APPLE_PASSWORD",
                "APPLE_ID",
                "JURIVA_NOTARY_PROFILE",
            ),
            "fixture",
        )
        with patch.dict("os.environ", {**opts, **COMMON}, clear=True):
            self.assertTrue(configuration("darwin")["bundle"]["createUpdaterArtifacts"])

    def test_insecure_feed(self):
        with patch.dict(
            "os.environ",
            {"JURIVA_UPDATE_URL": "http://updates.test/latest.json"},
            clear=True,
        ), self.assertRaisesRegex(SystemExit, "HTTPS"):
            configuration("darwin")
