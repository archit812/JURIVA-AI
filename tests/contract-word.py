"""Create a fictional Word agreement or inspect exports made by contract-word.cjs."""
from pathlib import Path
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from docx import Document
from docx.shared import Mm

root = Path(sys.argv[1])
source = root / "fixture.docx"
if "--create" in sys.argv:
    root.mkdir(exist_ok=True, parents=True)
    doc = Document()
    section = doc.sections[0]
    section.left_margin = Mm(31)
    section.header.paragraphs[0].text = "Fictional private header"
    section.footer.paragraphs[0].text = "Fictional schedule"
    doc.add_heading("Services agreement", 1)
    p = doc.add_paragraph(style="List Number")
    p.add_run("Termination on ")
    p.add_run("10").bold = True
    p.add_run(" days notice.").italic = True
    doc.add_paragraph("Liability is limited.")
    t = doc.add_table(rows=1, cols=2)
    t.style = "Table Grid"
    t.cell(0, 0).text = "Acceptance"
    t.cell(0, 1).text = "Inspection within 5 days"
    doc.add_page_break()
    doc.add_paragraph("Surviving terms & dates.")
    doc.save(source)
    sys.exit()

ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
for kind in ("clean", "tracked"):
    path = root / (kind + ".docx")
    with ZipFile(source) as a, ZipFile(path) as b:
        assert b.testzip() is None
        assert set(a.namelist()) == set(b.namelist())
        for name in b.namelist():
            if name != "word/document.xml":
                assert a.read(name) == b.read(name), name
        data = b.read("word/document.xml")
        assert b"do not export" not in data
        tree = ET.fromstring(data)
    x = Document(path)
    assert x.paragraphs[0].style.name == "Heading 1"
    assert x.paragraphs[1].style.name == "List Number"
    assert x.tables[0].style.name == "Table Grid"
    assert round(x.sections[0].left_margin.mm) == 31
    assert tree.find(".//w:br[@w:type='page']", ns) is not None
    if kind == "clean":
        assert not tree.findall(".//w:del", ns) and not tree.findall(".//w:ins", ns)
        assert x.paragraphs[1].text == "Termination on 30 days notice."
        assert next(r for r in x.paragraphs[1].runs if r.text == "30").bold
        assert x.paragraphs[1].runs[-1].italic
        assert x.tables[0].cell(0, 1).text == "Inspection within 7 days"
        assert x.paragraphs[-1].text == "Ownership remains with A & B."
    else:
        assert [e.text for e in tree.findall(".//w:del/w:r/w:delText", ns)] == ["10", "5"]
        assert [e.text for e in tree.findall(".//w:ins/w:r/w:t", ns)] == [
            "30", "7", "Ownership remains with A & B."
        ]
        assert len(tree.findall(".//*[@w:author='Fictional reviewer']", ns)) == 5
    print(kind, "Word structure, styles, unchanged package parts and revisions passed")
