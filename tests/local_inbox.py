"""Loopback-only Resend contract with an isolated RFC 5322 mailbox. No outbound transport."""
import json
from email.message import EmailMessage
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def inbox(directory):
    requests = {}
    class Delivery(BaseHTTPRequestHandler):
        def log_message(self,*args):
            pass

        def reply(self,status,body):
            self.send_response(status)
            self.send_header("Content-Type","application/json")
            self.end_headers()
            self.wfile.write(json.dumps(body).encode())

        def do_POST(self):
            if self.path == "/whatsapp":
                assert self.headers["Authorization"] == "Bearer fictional-whatsapp"
                data=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                assert data["to"] == "12025550111"
                assert data["text"]["body"].startswith("Hearing reminder\n2032-03-08")
                assert "Internal note" not in str(data)
                self.server.refused=True
                return self.reply(403,{"error":"fixture refusal"})
            assert self.path == "/emails"
            assert self.headers["Authorization"] == "Bearer re_local_fixture"
            key=self.headers["Idempotency-Key"]
            assert key.startswith("hearing/")
            data=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert data["to"] == ["client@example.test"]
            assert data["from"] == "lawyer@example.test"
            assert set(data)=={"from","to","subject","text"}
            if key.startswith("hearing/notice."):
                assert self.server.refused and not self.server.reminded
                assert data["subject"] == "Hearing reminder"
                assert data["text"].startswith("Hearing reminder\n2032-03-08")
                assert "Internal note" not in data["text"]
                self.server.reminded=True
                return self.reply(200,{"id":"inbox-2"})
            if key in requests:
                assert requests[key]==data
            else:
                requests[key]=data
                mail=EmailMessage()
                mail["To"]=data["to"][0]
                mail["From"]=data["from"]
                mail["Subject"]=data["subject"]
                mail.set_content(data["text"])
                (Path(directory)/"test.eml").write_bytes(mail.as_bytes())
            self.reply(200,{"id":"inbox-1"})

        def do_GET(self):
            assert self.headers["Authorization"] == "Bearer re_local_fixture"
            if self.path=="/emails/inbox-2":
                assert self.server.reminded
                self.server.reminder_checked=True
                return self.reply(200,{"id":"inbox-2","last_event":"delivered","to":["client@example.test"]})
            assert self.path=="/emails/inbox-1"
            mail=BytesParser(policy=default).parsebytes((Path(directory)/"test.eml").read_bytes())
            assert mail.get_content().strip()=="Fictional hearing update for local verification."
            assert str(mail["Subject"]).startswith("Hearing update")
            assert len(requests)==1
            self.server.checked=True
            self.reply(200,{"id":"inbox-1","last_event":"delivered","to":[str(mail["To"])]})

    server=ThreadingHTTPServer(("127.0.0.1",0),Delivery)
    server.refused=server.reminded=server.reminder_checked=False
    server.checked=False
    return server
