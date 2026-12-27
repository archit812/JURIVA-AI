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
BENCHES = json.loads((ROOT / "app/law-sources.json").read_text())["courts"]

def sources():
    for year in range(1950, 2027):
        yield f"sc{year}", SC, f"year={year}", "english/"
    for folder in BENCHES:
        yield folder.split("bench=")[1], HC, folder, ""


def download(url, dest):
    if dest.exists():
        return
    tmp = dest.with_suffix(".download")
    subprocess.run(["curl", "-q", "-fsS", "--max-time", "1200", "--retry", "2", url, "-o", tmp], check=True)
    tmp.replace(dest)


def prepare(job):
    name, host, folder, suffix = job
    prefix = f"data/pdf/{folder}/{suffix}"
    args = {"list-type": 2, "prefix": prefix}
    keys = set()
    metadata = CACHE / f"{name}.parquet"
    download(f"{host}/metadata/parquet/{folder}/metadata.parquet", metadata)
    last = None
    if host == HC:
        import duckdb
        # S3 lists these keys lexicographically. Some partitions also contain
        # hundreds of thousands of orders_* files with no metadata rows.
        last = duckdb.read_parquet(str(metadata)).aggregate(
            "max(split_part(pdf_link, '/', -1))").fetchone()[0]
    for i in range(500):
        file = CACHE / f"{name}-{i}.xml"
        download(host + "/?" + urlencode(args), file)
        page = ET.parse(file)
        if page.findtext("{*}Prefix") != prefix:
            raise ValueError("Unexpected bucket prefix")
        for node in page.findall("{*}Contents"):
            key = node.findtext("{*}Key")
            if key.startswith(prefix) and key.endswith(".pdf"):
                keys.add(key[len(prefix):])
        if last and keys and max(keys) >= last:
            break
        if page.findtext("{*}IsTruncated") == "false":
            break
        args["continuation-token"] = page.findtext("{*}NextContinuationToken")
    else:
        raise ValueError("Incomplete PDF listing")
    print(name, len(keys), flush=True)
    return name, keys


def clean(value):
    return " ".join(str(value or "").split())


# Use a fixed legal vocabulary. Neither names learned from snippets nor
# document descriptions are exported as terms.
CONTEXT = """
termination wages worker salary gratuity provident promotion reinstatement disciplinary
service work industrial labourer dismissed appointment transfer seniority regularisation
retirement retired pensioner benefits employer suspension employees arrears worker
builder possession flat premises rent landlord lessee lessor tenancy eviction ejectment
occupation ownership title deed conveyance partition acquisition land revenue allotment
agricultural mutation tenant injunction sale residential acquisition housing developer
medical negligence accident injury injuries death deceased vehicle driver transport insurer
compensation disability fatal claimant tribunal hospital treatment discharge refund
arrest police jail custody imprisonment investigation punishment sentence conviction
acquittal accused prosecution offence offences evidence detention arrest applicant remand
murder assault kidnapping drugs narcotics bail complaint informant fraud cheating
wife husband spouse separation children custody daughter son father mother maintenance
maintenance inheritance deceased succession heirs minor guardianship matrimonial family
contract breach contractor award dispute commercial tender agreement arbitration payment
recovery insolvency creditor lender debtor borrower debt default secured mortgage loan
security interest auction bank assets money company corporate cheque dishonoured
assessment revenue penalty commissioner customs taxation dealer excise returns taxable
tax financial gst copyright trademark education examination students school admission
university admission environmental forest pollution mining electricity municipal water
""".split()


class Terms:
    """Distributional thesaurus from positive PMI context vectors and legal aliases."""

    def __init__(self):
        topics = json.loads((ROOT / "app/law-topics.json").read_text())
        self.labels = list(topics)
        self.owner = {term: i for i, (name, aliases) in enumerate(topics.items())
                      for term in [name.lower(), *aliases]}
        self.vocab = sorted(set(CONTEXT) | self.owner.keys())
        self.indices = {word: i for i, word in enumerate(self.vocab)}
        phrases = sorted((w for w in self.vocab if " " in w or "-" in w), key=len, reverse=True)
        self.phrases = re.compile(r"\b(?:" + "|".join(map(re.escape, phrases)) + r")\b")
        self.words = re.compile("[a-z]+")
        self.groups = {}
        self.counts = []

    def group(self, text):
        text = text.lower()
        terms = self.indices.keys() & set(self.words.findall(text))
        terms.update(self.phrases.findall(text))
        key = tuple(sorted(self.indices[w] for w in terms))
        if key not in self.groups:
            self.groups[key] = len(self.groups)
            self.counts.append(0)
        index = self.groups[key]
        self.counts[index] += 1
        return index

    def export(self):
        import math
        from collections import Counter
        counts = Counter()
        pairs = [Counter() for _ in self.vocab]
        groups = []
        for ids, n in zip(self.groups, self.counts):
            tags = sorted({self.owner[self.vocab[i]] for i in ids if self.vocab[i] in self.owner})
            groups.append([tags, ids])
            for i in ids:
                counts[i] += n
                for j in ids:
                    if i != j:
                        pairs[i][j] += n
        total = sum(self.counts)
        vectors = []
        for i, contexts in enumerate(pairs):
            # Discount rare coincidences and ignore negative associations.
            v = {j: max(0, math.log(n * total / (counts[i] * counts[j]))) * n / (n + 20)
                 for j, n in contexts.items() if n >= 5}
            length = math.hypot(*v.values()) or 1
            vectors.append({j: x / length for j, x in v.items() if x})
        neighbors = []
        for i, v in enumerate(vectors):
            scores = [(round(sum(x * u.get(k, 0) for k, x in v.items()), 3), j)
                      for j, u in enumerate(vectors) if i != j]
            neighbors.append([[j, score] for score, j in sorted(scores, reverse=True)[:6] if score >= .58])
        return dict(vocab=self.vocab, neighbors=neighbors, labels=self.labels, groups=groups)


def records(job, files, terms, judges, partition):
    import duckdb
    name, host, folder, suffix = job
    sc = host == SC
    query = "title, judge, description, decision_date, cnr, " + (
        "path, citation, case_id" if sc else "pdf_link, '', ''")
    data = duckdb.read_parquet(str(CACHE / f"{name}.parquet")).project(query).execute()
    while batch := data.fetchmany(4096):
        for raw in batch:
            title, judge, description, date, cnr, path, citation, neutral = map(clean, raw)
            try:
                day = (dt.datetime.strptime(date[:10], "%d-%m-%Y").date() if sc
                       else dt.date.fromisoformat(date[:10]))
            except ValueError:
                continue
            filename = path+"_EN.pdf" if sc else path.split("/")[-1]
            if (not title or filename not in files or
                    not re.fullmatch(r"[A-Za-z0-9_-]{1,96}\.pdf", filename)):
                continue
            judge = re.sub(r"(?:HON['’]?BLE\s+)?(?:(?:MR|MS|MRS)\.?\s+)?JUSTICE\s+", "", judge, flags=re.I)
            person = judges.setdefault(judge, len(judges))
            group = terms.group(title+" "+description)
            row = [partition, day.isoformat(), title, cnr, person, filename, group]
            if sc:
                row.extend([citation, neutral])
            yield filename, row[1], partition, encode(row)


def encode(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False)


def build(jobs):
    import sqlite3
    import tempfile
    # Sort on disk. Do not keep a million descriptions or PDF listings in RAM.
    terms = Terms()
    judges, partitions = {}, []
    with tempfile.TemporaryDirectory(dir=CACHE) as scratch:
        db = sqlite3.connect(str(Path(scratch) / "records.sqlite"))
        db.execute("CREATE TABLE docs (file TEXT PRIMARY KEY, day TEXT, partition INTEGER, record TEXT)")
        for job in jobs:
            name, host, folder, suffix = job
            _, files = prepare(job)
            region = "India" if host == SC else BENCHES[folder]
            partition = len(partitions)
            partitions.append([region, folder+"/"+suffix])
            db.executemany("INSERT OR REPLACE INTO docs VALUES (?,?,?,?)",
                           records(job, files, terms, judges, partition))
            db.commit()
        db.execute("CREATE INDEX chronology ON docs(day,file)")
        total = db.execute("SELECT count(*) FROM docs").fetchone()[0]
        if total < 1000000 or len(partitions) > 256:
            raise ValueError("Unexpected coverage. Check metadata and PDF listings.")
        checked = min(dt.date.fromtimestamp(path.stat().st_mtime)
                      for ext in ("*.parquet", "*-*.xml") for path in CACHE.glob(ext))
        target = ROOT / "app/india-courts.bin"
        tmp = target.with_suffix(".bin.tmp")
        header = dict(version=2, checked=checked.isoformat(), total=total, judges=list(judges),
                      partitions=partitions, **terms.export())
        with tmp.open("wb") as output, gzip.GzipFile(filename="", fileobj=output, mode="wb",
                                                    compresslevel=6, mtime=0) as stream:
            stream.write((encode(header)+"\n").encode())
            rows = db.execute("SELECT record FROM docs ORDER BY day DESC,file DESC")
            covered = {partitions[i][1].rstrip("/") for i, in db.execute("SELECT DISTINCT partition FROM docs")}
            while batch := rows.fetchmany(4096):
                stream.write(("["+",".join(r[0] for r in batch)+"]\n").encode())
        db.close()
        if not set(BENCHES) <= covered or not any(path.endswith("/english") for path in covered):
            raise ValueError("Missing court coverage")
        tmp.replace(target)
        print(total, "unique documents,", len(terms.groups), "feature sets,", target.stat().st_size, "bytes")


if __name__ == "__main__":
    CACHE = Path(sys.argv[1])
    CACHE.mkdir(parents=True, exist_ok=True)
    jobs = list(sources())
    with ThreadPoolExecutor(6) as pool:
        # Submit only metadata here. PDF listings are checked one bench at
        # a time so a refresh never retains all the sets of file names.
        futures = [pool.submit(download, f"{host}/metadata/parquet/{folder}/metadata.parquet",
                               CACHE / f"{name}.parquet") for name, host, folder, _ in jobs]
        for future in futures:
            future.result()
    build(jobs)
