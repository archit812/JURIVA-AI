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
        allowed = {
            "India": r"year=(?:19[5-9]\d|20[01]\d|202[0-5])/english/[A-Za-z0-9_-]+_EN",
            "Sikkim": r"year=2024/court=11_24/bench=sikkimhc_pg/[A-Za-z0-9_-]+",
            "Delhi": r"year=2024/court=7_26/bench=dhcdb/[A-Za-z0-9_-]+",
            "Meghalaya": r"year=2024/court=17_21/bench=meghalaya/[A-Za-z0-9_-]+",
        }
        previous = datetime.date.fromisoformat(data["checked"])
        seen = set()
        self.assertEqual(set(allowed), {r[0] for r in data["rows"]})
        for court, day, title, cite, neutral, cnr, judge, key, tags in data["rows"]:
            self.assertTrue(title.strip())
            self.assertRegex(key, "^" + allowed[court] + r"\.pdf$")
            self.assertNotIn(key, seen)
            seen.add(key)
            self.assertTrue(set(tags) <= topics)
            current = datetime.date.fromisoformat(day)
            self.assertLessEqual(current, previous)
            previous = current
        self.assertGreater(len(seen), 80000)
