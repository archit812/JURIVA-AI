"""Inspect the actual local downloads produced by phase13c.cjs with SHOTS set."""
import sys
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from docx import Document

root = Path(sys.argv[1])
ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
for name in ("contract", "translation", "numbering"):
    path = root / (name + ".docx")
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        for part in archive.namelist():
            data = archive.read(part)
            ET.fromstring(data)
            assert b"secret" not in data and b"Private" not in data
        content = ET.fromstring(archive.read("word/document.xml"))
        numbering = ET.fromstring(archive.read("word/numbering.xml"))
    doc = Document(path)
    if name == "contract":
        assert doc.paragraphs[0].text == "Payment to <Example> & Co."
        assert [e.text for e in content.findall(".//w:del/w:r/w:delText", ns)] == [
            "Termination on 10 days notice."
        ]
        assert [e.text for e in content.findall(".//w:ins/w:r/w:t", ns)] == [
            "Termination on 45 days notice.", "Acceptance after inspection."
        ]
        assert len(content.findall(".//*[@w:author='Test Reviewer']", ns)) == 3
    elif name == "translation":
        assert "not a certified translation" in doc.paragraphs[0].text
        assert "Test Reviewer" in doc.paragraphs[1].text
        assert [[c.text for c in row.cells] for row in doc.tables[0].rows] == [
            ["Ram sent ₹500.", "राम [Ram] ने ₹५०० भेजे।"],
            ["Paragraph two.", "अनुच्छेद दो।"],
        ]
    else:
        assert numbering.find(".//w:startOverride[@w:val='7']", ns) is not None
        assert content.find(".//w:ind[@w:left='1200']", ns) is not None
        assert content.find(".//w:jc[@w:val='right']", ns) is not None
        assert "Delivery dates" in doc.paragraphs[0].text
    print(name, "Word package and content checks passed")
