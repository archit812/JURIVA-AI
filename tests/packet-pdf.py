"""Check the physical pages Chromium actually sent to PDF."""
from pathlib import Path
import re
import sys
from pypdf import PdfReader

root = Path(sys.argv[1])
pages = [" ".join(p.extract_text().split()) for p in PdfReader(root / "packet.pdf").pages]
assert len(pages) == int((root / "packet-count").read_text()), len(pages)
for n, text in enumerate(pages, 1):
    assert re.findall(r"Bundle p\. (\d+)", text) == [str(n)], (n, text[:70])
note = next(p for p in pages if "Argument note" in p)
for label, passage in [("Record", "60 rolls received"), ("Authority", "Judgment passage")]:
    index = int(re.search(r"p\.\s*(\d+)\s*" + label, note).group(1))
    assert passage in pages[index - 1], (index, pages[index - 1][:150])
full = " ".join(pages)
tokens = [int(x) for x in re.findall(r"Token(\d{4})", full)]
assert tokens == list(range(1000)) and "last words" in full, len(tokens)
for hidden in ("PRIVATE", "Call the client", "EXCLUDE ME", "Court diary", "Preview bundle"):
    assert hidden not in full, hidden
print("Physical page numbers, paper citations and private exclusions passed")
