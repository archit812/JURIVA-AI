"""Check the exported hearing note with an independent PDF reader."""
import sys
from pathlib import Path
from pypdf import PdfReader

doc = PdfReader(Path(sys.argv[1]) / "hearing.pdf")
pages = []
for number, page in enumerate(doc.pages, 1):
    assert abs(float(page.mediabox.width) - 595) < 2
    assert abs(float(page.mediabox.height) - 842) < 2
    text = " ".join(page.extract_text().split())
    assert f"Bundle p. {number}" in text
    pages.append(text)
note = " ".join(pages)
for expected in [
    "Hearing note", "Order inspection", "7-minute oral brief", "7:00",
    "1. Receipt confirmed [1] [2]", "2. Condition disputed [3]",
    "[1] Record", "[2] Authority", "[3] Record", "PDF p. 6",
    "Were you present?", "If admitted", "If denied", "If unsure", "Inspect originals",
]:
    assert expected in note, expected
for excluded in [
    "PRIVATE", "FULL AUTHORITY TEXT", "Call the client", "Start rehearsal",
    "Preview hearing note", "Print / Save PDF", "Rehearsal response",
]:
    assert excluded not in note, excluded
print(f"{len(pages)} A4 pages, time budget, numbered sources, witness prompts and private exclusions passed")
