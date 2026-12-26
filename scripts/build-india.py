"""Build a dated local metadata snapshot from Dattam Labs' CC BY 4.0 datasets.

Use a fresh empty cache for every refresh. No vault, user queries or credentials.
Install duckdb==1.4.4, then run python3 scripts/build-india.py CACHE.
"""
import datetime as dt
import gzip
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urlencode
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SC = "https://indian-supreme-court-judgments.s3.ap-south-1.amazonaws.com"
HC = "https://indian-high-court-judgments.s3.ap-south-1.amazonaws.com"
BENCHES = {"sikkimhc_pg": ("11_24", "Sikkim"), "meghalaya": ("17_21", "Meghalaya"),
           "dhcdb": ("7_26", "Delhi")}


def sources():
    for year in range(1950, 2026):
        yield f"sc{year}", SC, f"year={year}", "english/"
    for bench, (code, _) in BENCHES.items():
        yield bench, HC, f"year=2024/court={code}/bench={bench}", ""


def download(url, dest):
    if dest.exists():
        return
    tmp = dest.with_suffix(".download")
    subprocess.run(["curl", "-q", "-fsS", "--max-time", "300", "--retry", "2", url, "-o", tmp], check=True)
    tmp.replace(dest)


def prepare(job):
    name, host, folder, suffix = job
    prefix = f"data/pdf/{folder}/{suffix}"
    args = {"list-type": 2, "prefix": prefix}
    keys = set()
    for i in range(200):
        file = CACHE / f"{name}-{i}.xml"
        download(host + "/?" + urlencode(args), file)
        page = ET.parse(file)
        if page.findtext("{*}Prefix") != prefix:
            raise ValueError("Unexpected bucket prefix")
        for node in page.findall("{*}Contents"):
            key = node.findtext("{*}Key")
            if key.startswith(prefix) and key.endswith(".pdf"):
                keys.add(key[len(prefix):])
        if page.findtext("{*}IsTruncated") == "false":
            break
        args["continuation-token"] = page.findtext("{*}NextContinuationToken")
    else:
        raise ValueError("Incomplete PDF listing")
    download(f"{host}/metadata/parquet/{folder}/metadata.parquet", CACHE / f"{name}.parquet")
    print(name, len(keys), flush=True)
    return name, keys


def clean(value):
    return " ".join(str(value or "").split())


def build(inventory):
    import duckdb
    topics = json.loads((ROOT / "app/law-topics.json").read_text())
    labels = {term: label for label, words in topics.items() for term in words}
    # Use metadata to derive discovery hints. Never bundle raw HTML, snippets,
    # addresses from descriptions, or the judgments themselves.
    pattern = re.compile(r"\b(?:" + "|".join(map(re.escape, sorted(labels, key=len, reverse=True))) + r")\b")
    rows = {}
    skipped = 0
    for name, host, folder, suffix in sources():
        sc = host == SC
        court = "India" if sc else BENCHES[name][1]
        query = "title, judge, description, decision_date, cnr, " + (
            "path, citation, case_id" if sc else "pdf_link, '', ''")
        data = duckdb.read_parquet(str(CACHE / f"{name}.parquet")).project(query)
        for raw in data.fetchall():
            title, judge, description, date, cnr, path, citation, neutral = map(clean, raw)
            try:
                day = dt.datetime.strptime(date[:10], "%d-%m-%Y" if sc else "%Y-%m-%d").date().isoformat()
            except ValueError:
                skipped += 1
                continue
            filename = path+"_EN.pdf" if sc else path.split("/")[-1]
            if not title or filename not in inventory[name] or not re.fullmatch(r"[\w.-]+\.pdf", filename, re.ASCII):
                skipped += 1
                continue
            link = f"{folder}/{suffix}{filename}"
            judge = re.sub(r"(?:HON['’]?BLE\s+)?(?:(?:MR|MS|MRS)\.?\s+)?JUSTICE\s+", "", judge, flags=re.I)
            tags = sorted({labels[t] for t in pattern.findall((title+" "+description).lower())})
            if not sc:
                citation = title.split(" of ")[0] if " of " in title else ""
            rows[filename] = [court, day, title, citation, neutral, cnr, judge, link, tags]
    values = sorted(rows.values(), key=lambda r: (r[1], r[7]), reverse=True)
    if len(values) < 80000 or {r[0] for r in values} != {"India","Sikkim","Delhi","Meghalaya"}:
        raise ValueError("Unexpected coverage. Check metadata and PDF listings.")
    # Reusing an old download must never advance the coverage date.
    checked = min(dt.date.fromtimestamp(path.stat().st_mtime)
                  for ext in ("*.parquet", "*-*.xml") for path in CACHE.glob(ext))
    data = {"checked": checked.isoformat(), "rows": values}
    blob = gzip.compress(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode(), compresslevel=6, mtime=0)
    target = ROOT / "app/india-courts.bin"
    tmp = target.with_suffix(".bin.tmp")
    tmp.write_bytes(blob)
    tmp.replace(target)
    print(len(values), "unique documents,", skipped, "excluded rows,", len(blob), "bytes")


if __name__ == "__main__":
    CACHE = Path(sys.argv[1])
    CACHE.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(5) as pool:
        inventory = dict(pool.map(prepare, sources()))
    build(inventory)
