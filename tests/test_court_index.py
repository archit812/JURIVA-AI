"""Offline consistency checks for the redistributable court metadata."""
import datetime
import gzip
import json
from pathlib import Path
import unittest


class CourtIndex(unittest.TestCase):
    def test_public_partition_keys(self):
        root = Path(__file__).resolve().parents[1] / "app"
        topics = list(json.loads((root / "law-topics.json").read_text()))
        prefixes = json.loads((root / "law-sources.json").read_text())["courts"]
        regions = {"India", *prefixes.values()}
        self.assertEqual(len(regions), 26)
        seen, covered = set(), set()
        with gzip.open(root / "india-courts.bin") as stream:
            data = json.loads(stream.readline())
            self.assertEqual(data["version"], 2)
            self.assertEqual(topics, data["labels"])
            previous = datetime.date.fromisoformat(data["checked"])
            for court, path in data["partitions"]:
                if court == "India":
                    self.assertRegex(path, r"^year=(?:19[5-9]\d|20[01]\d|202[0-6])/english/$")
                else:
                    self.assertEqual(prefixes[path.rstrip("/")], court)
            for tags, terms in data["groups"]:
                self.assertTrue(all(0 <= i < len(topics) for i in tags))
                self.assertTrue(all(0 <= i < len(data["vocab"]) for i in terms))
            self.assertEqual(len(data["neighbors"]), len(data["vocab"]))
            for i, entries in enumerate(data["neighbors"]):
                for j, weight in entries:
                    self.assertTrue(i != j and 0 <= j < len(data["vocab"]) and 0 < weight <= 1)
            for chunk in stream:
                for part, day, title, cnr, judge, filename, group, *refs in json.loads(chunk):
                    court, path = data["partitions"][part]
                    covered.add(path)
                    self.assertTrue(title.strip())
                    self.assertEqual(len(refs), 2 if court == "India" else 0)
                    if court == "India":
                        self.assertTrue(filename.endswith("_EN.pdf"))
                    self.assertTrue(0 <= group < len(data["groups"]) and 0 <= judge < len(data["judges"]))
                    self.assertRegex(filename, r"^[a-zA-Z0-9_-]{1,96}\.pdf$")
                    self.assertNotIn(filename, seen)
                    seen.add(filename)
                    current = datetime.date.fromisoformat(day)
                    self.assertLessEqual(current, previous)
                    previous = current
        self.assertEqual({s.rstrip("/") for s in covered if "bench=" in s}, set(prefixes))
        self.assertEqual(len(seen), data["total"])
        self.assertGreater(len(seen), 1000000)

    def test_source_library(self):
        root = Path(__file__).resolve().parents[1] / "app"
        reports = json.loads((root / "law-reports.json").read_text())
        self.assertEqual({r["number"] for r in reports.values()}, set(range(1, 290)) - {288})
        for key, doc in reports.items():
            self.assertEqual(key, f"LCI{doc['number']}-" + Path(doc["url"]).stem)
            self.assertRegex(doc["url"], r"^https://cdnbbsr\.s3waas\.gov\.in/[\w./-]+\.pdf$")
        items = json.loads((root / "law-sources.json").read_text())["materials"]
        self.assertEqual({d["category"] for d in items.values()},
                         {"Tribunal decisions", "Regulations", "Rules", "Circulars"})
        for doc in items.values():
            self.assertRegex(doc["url"], r"^https://(nclat.nic|ibbi.gov|cdnbbsr.s3waas.gov)\.in/[\w./-]+\.pdf$")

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
        regions = {"us": set(), "ew": set()}
        for name, url, *scope in catalogue["web"]:
            self.assertTrue(name and url.startswith("https://"))
            if scope:
                self.assertEqual(len(scope), 1)
                regions[scope[0]].add(url.split("/")[2])
        self.assertEqual(regions["us"], {"uscode.house.gov", "www.supremecourt.gov"})
        self.assertEqual(regions["ew"], {"www.legislation.gov.uk", "caselaw.nationalarchives.gov.uk"})
