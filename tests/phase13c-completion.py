"""Inspect the output of phase13c-completion.cjs with independent readers."""
from pathlib import Path
import sys
from zipfile import ZipFile
from docx import Document
from pypdf import PdfReader

root = Path(sys.argv[1])
with ZipFile(root / 'draft.docx') as draft:
    assert all(b'Review note should stay private' not in draft.read(name) for name in draft.namelist())
with ZipFile(root / 'urdu.docx') as file:
    body = file.read('word/document.xml').decode()
    assert 'رقم 120' in body and 'w:rtl' in body and 'w:bidi' in body
    assert 'Machine-assisted translation' in body
doc = Document(root / 'structured-translation.docx')
assert 'not a certified translation' in doc.paragraphs[0].text
assert doc.paragraphs[1].style.name == 'Heading 1'
assert doc.paragraphs[2].style.name == 'List Number'
assert doc.tables[0].cell(0, 1).text == 'अनुवाद 4'
assert doc.sections[0].header.paragraphs[0].text == 'Fictional private header'
pdf = PdfReader(root / 'bilingual.pdf')
text = ' '.join(' '.join(p.extract_text().split()) for p in pdf.pages)
assert 'not a certified translation' in text and 'Amount 120' in text, text[:400]
assert 'Sharma' not in text and 'Send each' not in text and 'Print / Save PDF' not in text
print('Private notes, RTL, bilingual PDF, structured translation and attribution passed')
