"""Run only against a temporary local socket and in-process provider fixture."""
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import threading
from local_inbox import inbox
from pypdf import PdfReader
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from relay.server import serve
from owner_server import Backend, PrivateAPI


def fixture(req, timeout):
    assert req.get_header("Authorization") == "Bearer fictional-test"
    body = json.loads(req.data)
    assert body["model"] == "openai/gpt-6.3-astra"
    if 'tools' in body:
        name=body['tool_choice']['function']['name']
        args={"skill":"Case summary","ids":[1]} if name=="read_sources" else {"title":"Mock draft","body":"Example","checks":[],"evidence":[]}
        data = json.loads(body["messages"][1]["content"])
        if data["task"].endswith("Which date is on the pleading?"):
            sources = data["records"]["sources"]
            assert len(sources) == 1 and sources[0]["label"] == "Pleading.pdf · p. 1"
            assert "14 March" in sources[0]["text"] and "Scan.png" not in str(data)
            args = {"title":"Check","body":"The pleading records 14 March. [S1]",
                    "checks":[],"evidence":[{"id":1,"quote":"14 March"}]}
        if name == "summarise_documents":
            sources = data["records"]["sources"]
            assert len(sources) == 1 and sources[0]["label"].startswith("Pleading.pdf")
            assert "14 March" in sources[0]["text"] and "Scan.png" not in str(data)
            args = {"points":[{"section":"Facts","text":"Delivery recorded on 14 March.",
                               "evidence":[{"id":1,"quote":"14 March"}]}]}
        call={"type":"function","function":{"name":name,"arguments":json.dumps(args)}}
        choice={"finish_reason":"tool_calls","message":{"tool_calls":[call]}}
    else:
        payload = json.loads(body["messages"][1]["content"])
        output = "Mock answer"
        if payload["question"].startswith("Draft a position and challenge"):
            selected = json.loads(payload["record"])
            assert selected == {"topic":"Receipt issue","sources":[{
                "id":"F1","kind":"Record","label":"Delivery register.txt · p. 1",
                "text":"Delivery register","opposing":False
            }]}
            quote = [{"id":"F1","quote":"Delivery register"}]
            output = json.dumps({"position":{"text":"Register exists","sources":quote},
                                 "weakness":{"text":"Private gap","sources":quote}})
        elif payload["question"].startswith("Prepare a cross-examination"):
            assert json.loads(payload["record"]) == [{"page":1,"quote":"Delivery register"}]
            output = json.dumps({"question":"Did you sign the register?","yes":"On which date?",
                                 "no":"Who signed it?","unknown":"Would the original help?",
                                 "quotes":["Delivery register"]})
        elif payload["question"].startswith("Simulate opposing counsel"):
            selected = json.loads(payload["record"])
            assert "Register exists" in selected["position"]
            assert "Private gap" not in payload["record"] and "Private submission" not in payload["record"]
            refs = [{"id":"F1","quote":"Delivery register"}]
            output = json.dumps({"objection":{"text":"Challenge the register","sources":refs},
                                 "reply":{"text":"Inspect the register","sources":refs}})
        elif payload["question"].startswith("Identify disputed issues"):
            selected = json.loads(payload["record"])
            assert len(selected["pages"]) == 1 and "Delivery register" in selected["pages"][0]["text"]
            output = json.dumps({"issues":[{"title":"Was delivery recorded?",
                                "sources":[{"id":"P1","quote":"Delivery register"}]}]})
        elif payload["question"].startswith("Draft only this section"):
            assert payload["record"] == "Topic · Receipt issue\n\nRecord · Delivery register.txt · p. 1\nDelivery register", payload
        else:
            assert payload == {"record":"","question":"Hi"}
        choice={"finish_reason":"stop","message":{"content":output}}
    return io.BytesIO(json.dumps({"choices":[choice],"usage":{"total_tokens":37}}).encode())


with tempfile.TemporaryDirectory(dir="/private/tmp") as d, patch("chat_api.urlopen",side_effect=fixture) as upstream:
    folder=Path(d)/'juriva-ai'
    folder.mkdir(mode=0o700)
    with Backend(str(folder/'service.sock'),PrivateAPI) as server, inbox(d) as mailbox, serve(str(Path(d)/'relay.db'),'r'*32) as relay:
        # Stand in for the handset only. Desktop requests still use the real native command.
        original = relay.relay.call
        def with_handset(data):
            reply = original(data)
            if data['op'] == 'create':
                original(dict(op='claim', id=data['id'], auth=data['invite'], device='a'*43+'=', code='012345'))
            return reply
        relay.relay.call = with_handset
        threading.Thread(target=relay.serve_forever,daemon=True).start()
        threading.Thread(target=mailbox.serve_forever,daemon=True).start()
        server.credential="fictional-test"
        server.live_key="test-live-credential"
        def live_fixture(req,timeout):
            assert req.full_url=="https://api.openai.com/v1/live/sessions"
            assert req.get_header("Authorization")=="Bearer test-live-credential"
            payload=json.loads(req.data)
            assert payload["session"]["model"]=="gpt-live-1.2"
            assert "m=audio" in payload["transport"]["sdp"]
            return io.BytesIO(json.dumps({"transport":{"sdp":payload["transport"]["sdp"]}}).encode())
        from unittest.mock import Mock
        import live_api
        live_api.urlopen=Mock(side_effect=live_fixture)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            subprocess.run([sys.argv[1]],env=dict(os.environ,TMPDIR=d+'/',JURIVA_RELAY_URL=f'http://127.0.0.1:{relay.server_port}',JURIVA_RELAY_SECRET='r'*32,JURIVA_TEST_OUTPUT=d,JURIVA_INBOX_PORT=str(mailbox.server_port)),timeout=360 if os.getenv('JURIVA_TEST_COURT_PDF') else 150,check=True)
            assert upstream.call_count==11 and mailbox.checked and mailbox.reminder_checked and live_api.urlopen.call_count==1
            from zipfile import ZipFile
            with ZipFile(Path(d) / "Revised fictional draft.docx") as archive:
                assert archive.testzip() is None
                assert b"A fictional unsaved draft" in archive.read("word/document.xml")
            with ZipFile(Path(d) / "Fictional terms - tracked.docx") as archive:
                assert archive.testzip() is None
                xml = archive.read("word/document.xml")
                assert b"delText" in xml and b">10<" in xml and b">30<" in xml
                assert b"Fictional header" in archive.read("word/header.xml")
            memorial = PdfReader(Path(d) / "Fictional practice.pdf")
            written = " ".join(" ".join(p.extract_text().split()) for p in memorial.pages)
            assert "Fictional issue" in written and "Excluded bench question" not in written
            print("Moot memorial PDF and selected preparation request passed")
            hearing = PdfReader(Path(d) / "Hearing file.pdf")
            pages = [" ".join(page.extract_text().split()) for page in hearing.pages]
            assert len(pages) == 3 and "P-1" in pages[0] and "Delivery evidence" in pages[0], pages[0]
            assert "supplier seeks payment" in pages[1] and "60 rolls received" in pages[2]
            assert [hearing.get_destination_page_number(b) for b in hearing.outline] == [1, 2]
            assert not any("Call the client" in page or "client@example.test" in page for page in pages)
            mobile = (Path(d) / "Juriva hearing.txt").read_bytes()
            assert mobile.startswith(b"JURIVA-HEARING-1\n") and len(mobile) > 120
            assert not any(s in mobile for s in [b"Sharma", b"supplier seeks", b"Call the client", b"Private submission"])
            portal = (Path(d) / "Juriva client.html").read_text()
            assert "async function unseal" in portal and "Isolated approval request" not in portal and "PAYLOAD" not in portal
            for name in ("Invoice", "Payment receipt"):
                pdf = PdfReader(Path(d) / (name + ".pdf"))
                text = " ".join(pdf.pages[0].extract_text().split())
                assert "Sharma v. Kapoor" in text and "Hearing fee" in text and "32000.00" in text and name in text, text
            print("Indexed PDF, bookmarks, exhibit contents, private exclusions, invoice and receipt passed")
            vault = Path(d) / "juriva-test-local"
            database = vault / "accounts.sqlite3"
            with sqlite3.connect(database.as_uri()+"?mode=ro", uri=True) as db:
                assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
                assert not db.execute("PRAGMA foreign_key_check").fetchall()
                assert db.execute("SELECT count(*) FROM accounts").fetchone() == (2,)
                assert db.execute("SELECT count(*) FROM account_deletions WHERE deadline>strftime('%s','now')").fetchone() == (1,)
                # Two cases plus one reviewed checklist attachment in the active vault.
                for table, expected in (("records", 2), ("documents", 3)):
                    assert db.execute(f"SELECT count(*) FROM {table} WHERE space='personal' AND uid NOT IN (SELECT uid FROM account_deletions)").fetchone() == (expected,)
                    assert db.execute(f"SELECT count(*) FROM {table} WHERE space='personal' AND uid IN (SELECT uid FROM account_deletions)").fetchone() == (1,)
            db.close()
            assert len(list(vault.glob("snapshots-*/*.juriva"))) == 2
            for path in [database, *vault.glob("snapshots-*/*.juriva")]:
                raw = path.read_bytes()
                for marker in [b"fixture@example.test", b"fictional only 123!", b"Sharma Textiles", b"Private submission", b"Fictional practice",
                               b"Fictional upload", b"Vault A", b"Bring a legible copy", b"Delivery register", b"A fictional unsaved draft", b"Temporary account only", b"Fictional local template", b"Fictional tablet"]:
                    assert marker not in raw, "Unexpected plaintext in fixture storage"
            print("Two-account isolation, scoped deletion scheduling, SQLite integrity and storage markers passed")
            print('Loopback inbox confirmed outcome, WhatsApp refusal and reviewed email reminder fallback')
        finally:
            relay.shutdown()
            mailbox.shutdown()
            server.shutdown()
