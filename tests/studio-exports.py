"""Inspect actual downloads from SHOTS=<dir> node tests/studio-review.cjs."""
from pathlib import Path
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

from docx import Document
from pypdf import PdfReader


root = Path(sys.argv[1])
ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
for mode in ("clean", "tracked", "structured"):
    path = root / (mode + ".docx")
    with ZipFile(path) as package:
        assert package.testzip() is None
        assert "word/comments.xml" not in package.namelist()
        for name in package.namelist():
            raw = package.read(name)
            ElementTree.fromstring(raw)
            assert all(marker not in raw for marker in (
                b"INTERNAL", b"Rejected language", b"Conflict", b"Improve the legal wording"
            ))
            if mode == "clean":
                assert b"PENDING ONLY" not in raw
        xml = ElementTree.fromstring(package.read("word/document.xml"))
        assert b'PAGE' in package.read("word/footer.xml")
    doc = Document(path)
    if mode == "structured":
        assert len(doc.tables) == 1 and len(doc.tables[0].rows) == 3
        assert doc.tables[0].cell(0, 0).text == "New <court> & ₹500"
        assert len(xml.findall(".//w:numPr", ns)) == 2
        continue
    assert abs(doc.sections[0].left_margin.mm - 32) < 0.1
    assert doc.sections[0].header.paragraphs[0].text == "Test court"
    assert doc.paragraphs[0].paragraph_format.line_spacing == 2
    assert any(run.bold and run.text == "records" for run in doc.paragraphs[0].runs)
    assert len(xml.findall(".//w:ins", ns)) == len(xml.findall(".//w:del", ns)) == int(mode == "tracked")
    if mode == "tracked":
        assert xml.findtext(".//w:ins/w:r/w:t", namespaces=ns) == "PENDING ONLY"
        assert xml.findtext(".//w:del/w:r/w:delText", namespaces=ns) == "amount"
    else:
        assert doc.paragraphs[0].text == "Await confirmation records & dates. Check the amount."
    pdf = PdfReader(root / (mode + ".pdf"))
    assert len(pdf.pages) == 1
    page = pdf.pages[0]
    assert abs(float(page.mediabox.width) - 595) < 2
    text = " ".join(page.extract_text().split())
    for marker in ("INTERNAL", "Rejected language", "Conflict", "Improve the legal wording"):
        assert marker not in text
    for marker in ("Test court", "Case A 1", "Await confirmation", "amount"):
        assert marker in text
    assert ("PENDING ONLY" in text) == (mode == "tracked")

print("Three Word files and two PDFs passed formatting, revision and privacy checks")
