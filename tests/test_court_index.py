"""Offline consistency checks for the redistributable court metadata."""
import datetime
import gzip
import json
from pathlib import Path
import unittest


class CourtIndex(unittest.TestCase):
    def test_public_partition_keys(self):
        root = Path(__file__).resolve().parents[1] / "app"
        data = json.loads(gzip.decompress((root / "india-courts.bin").read_bytes()))
        topics = set(json.loads((root / "law-topics.json").read_text()))
        prefixes = json.loads((root / "law-sources.json").read_text())["courts"]
        regions = {"India", *prefixes.values()}
        previous = datetime.date.fromisoformat(data["checked"])
        seen = set()
        self.assertEqual(regions, {r[0] for r in data["rows"]})
        for court, day, title, cite, neutral, cnr, judge, key, tags in data["rows"]:
            self.assertTrue(title.strip())
            prefix, filename = key.rsplit("/", 1)
            if court == "India":
                self.assertRegex(prefix, r"^year=(?:19[5-9]\d|20[01]\d|202[0-6])/english$")
                self.assertTrue(filename.endswith("_EN.pdf"))
            else:
                self.assertEqual(prefixes[prefix], court)
            self.assertRegex(filename, r"^[a-zA-Z0-9_-]{1,96}\.pdf$")
            self.assertNotIn(key, seen)
            seen.add(key)
            self.assertTrue(set(tags) <= topics)
            current = datetime.date.fromisoformat(day)
            self.assertLessEqual(current, previous)
            previous = current
        self.assertGreater(len(seen), 160000)

    def test_legislation_catalogue(self):
        root = Path(__file__).resolve().parents[1] / "app"
        catalogue = json.loads((root / "law-sources.json").read_text())
        acts = catalogue["acts"]
        for act in acts.values():
            self.assertRegex(act["url"], r"^https://[a-z0-9.-]+\.gov\.in/.*\.pdf$")
            self.assertTrue(act["edition"])
        for old, section, page, new, target, other, table in catalogue["links"]:
            for name in [old, new, new+"map"]:
                self.assertIn(name, acts)
            self.assertTrue(section and target and min(page, other, table) > 0)
        for name, url in catalogue["web"]:
            self.assertTrue(name and url.startswith("https://"))
