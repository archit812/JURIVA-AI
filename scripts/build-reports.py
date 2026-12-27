"""Build a catalogue from the Law Commission's public indexes, without republishing PDFs."""
from html import unescape
import json
from pathlib import Path
import re
import subprocess
import sys

SITE = "https://lawcommissionofindia.nic.in/"
TARGET = Path(__file__).resolve().parents[1] / "app/law-reports.json"


def page(cache, name, slug):
    path = cache / (name+".check")
    if not path.exists():
        result = subprocess.check_output(["curl", "-q", "-fsS", "--retry", "2",
                                          "--max-time", "60", SITE+slug+"/"])
        path.write_bytes(result)
    return path.read_text(encoding="utf-8")


def plain(text):
    return " ".join(unescape(re.sub(r"<[^>]+>", "", text)).split())


def entries(html):
    # Some index rows lack the opening tr or the last closing td.
    for row in html.split("</tr>"):
        cells = re.split(r"<td\b[^>]*>", row)[1:]
        if not cells:
            continue
        num, title, date, links = cells
        num = plain(num).strip(". ")
        title = plain(title)
        if num == "–" and title in ("Dissent Note", "Supplementary Note"):
            # The unnumbered notes follow report 280 on the 22nd Commission page.
            num = "280"
        if not num.isdigit() or not title:
            raise ValueError("Review changed report numbering")
        for idx, (url, text) in enumerate(re.findall(r'<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>', links, re.S), 1):
            if not re.fullmatch(r"https://cdnbbsr\.s3waas\.gov\.in/[\w./-]+\.pdf", url):
                raise ValueError("Unexpected report host or file")
            part = re.split(r"\(|\d+\s*(?:KB|MB)", plain(text))[0]
            part = part.replace("Accessible", "").replace("Click Here", "").replace("_", " ").strip()
            if num == "1":
                part = f"Part {idx}"
            yield int(num), title, plain(date), part, url


def build(cache):
    cache.mkdir(exist_ok=True, parents=True)
    index = page(cache, "lci", "law-commission-reports")
    names = re.findall(re.escape(SITE)+r"(report_[a-z]+)/", index)
    reports = {}
    for name in names:
        for number, title, date, part, url in entries(page(cache, name, name)):
            # A stable key keeps a saved passage attached to its original PDF.
            key = "LCI"+str(number)+"-"+Path(url).stem
            if key in reports:
                raise ValueError("Duplicate report file")
            reports[key] = dict(number=number, title=title, edition=" · ".join(
                filter(None, [f"Law Commission report {number}", date, part])), url=url)
    if len(names) != 22 or {r["number"] for r in reports.values()} != set(range(1, 290)) - {288}:
        raise ValueError("Report list changed. Review new entries and missing numbers.")
    ordered = dict(sorted(reports.items(), key=lambda pair: -pair[1]["number"]))
    TARGET.write_text(json.dumps(ordered, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(len(ordered), "PDF links across 288 numbered reports")


if __name__ == "__main__":
    build(Path(sys.argv[1]))
