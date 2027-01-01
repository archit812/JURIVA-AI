"""Isolated hosted checklist tests. All provider calls are simulated."""
import base64
import secrets
import sqlite3
import tempfile
import unittest
import uuid
from unittest.mock import patch
from urllib.parse import urlsplit

from service.documents import create, send_sms


class DocumentTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.origin = "https://drop.example.test"
        self.opts = dict(DOCUMENT_DB=tmp.name+"/portal.db", DOCUMENT_TOKEN=secrets.token_urlsafe(40),
                         DOCUMENT_ORIGIN=self.origin)
        self.messages = []
        self.app = create(self.opts, testing=True, transport=self.sms)
        self.owner = self.app.test_client()
        self.user = self.app.test_client()
        self.scope = str(uuid.uuid4())
        self.ticket = str(uuid.uuid4())
        self.blob = base64.b64encode(secrets.token_bytes(128)).decode()
        self.pw = "Long example password"
        self.desk("sync", revision=3, snapshot=self.blob)

    def sms(self, _, phone, url):
        self.messages.append((phone, url))
        return "accepted"

    def desk(self, op, role="client", status=200, **args):
        r = self.owner.post("/desk", base_url=self.origin,
                            headers={"Authorization": "Bearer "+self.opts["DOCUMENT_TOKEN"]},
                            json=dict(op=op, scope=self.scope, role=role, **args))
        self.assertEqual(r.status_code, status)
        return r.get_json()

    def visit(self, path, status=200, **args):
        r = self.user.post("/"+path, base_url=self.origin, headers={"Origin": self.origin}, json=args)
        self.assertEqual(r.status_code, status)
        return r

    def invite(self, role="client"):
        url = urlsplit(self.desk("invite", role)["url"])
        return url.path.split("/")[-1], url.fragment

    def signup(self):
        sid, invite = self.invite()
        r = self.visit("login", sid=sid, invite=invite, password=self.pw)
        for item in ("Secure", "HttpOnly", "SameSite=Strict"):
            self.assertIn(item, r.headers["Set-Cookie"])
        return sid

    def test_auth_and_origin(self):
        for bad in ("http://example.test", "https://foo.test/path", "https://user:pw@example.test"):
            with self.assertRaises(ValueError):
                create(dict(self.opts, DOCUMENT_ORIGIN=bad))
        self.assertEqual(self.owner.post("/desk",base_url=self.origin,json={}).status_code,403)
        self.assertEqual(self.user.post("/login",base_url=self.origin,json={},
                                        headers={"Origin":"https://other.test"}).status_code,403)
        self.desk("sync",revision=2,snapshot=self.blob,status=409)
        self.desk("sync",revision=3,snapshot="invalid",status=400)
        self.desk("sync",revision=3,snapshot="A"*131076,status=400)
        self.visit("account",401,sid=self.scope,op="read")

    def test_invite_rotation_and_expiry(self):
        sid, old = self.invite()
        _, new = self.invite()
        self.assertNotEqual(old, new)
        self.visit("login",403,sid=sid,invite=old,password=self.pw)
        with sqlite3.connect(self.opts["DOCUMENT_DB"]) as db:
            db.execute("UPDATE shares SET deadline=0")
        self.visit("login",403,sid=sid,invite=new,password=self.pw)
        self.signup()
        self.assertEqual(self.invite(),(sid,""))
        self.visit("account",sid=sid,op="logout")
        self.visit("account",401,sid=sid,op="read")
        self.visit("login",403,sid=sid,password="Other password",invite=new)
        self.visit("login",sid=sid,password=self.pw)
        with sqlite3.connect(self.opts["DOCUMENT_DB"]) as db:
            db.execute("UPDATE visits SET expires=0")
        self.visit("account",401,sid=sid,op="read")
        self.visit("login",sid=sid,password=self.pw)
        with sqlite3.connect(self.opts["DOCUMENT_DB"]) as db:
            db.execute("UPDATE shares SET expires=0")
        self.visit("account",401,sid=sid,op="read")
        self.desk("invite",status=404)

    def test_throttle(self):
        sid = self.signup()
        for _ in range(5):
            self.visit("login",403,sid=sid,password="Incorrect password")
        self.visit("login",429,sid=sid,password=self.pw)

    def test_roles_history_and_revoke(self):
        sid = self.signup()
        self.desk("sync","staff",revision=3,snapshot=self.blob)
        other,_ = self.invite("staff")
        self.visit("account",401,sid=other,op="read")
        submit = dict(sid=sid,op="submit",role="client",ticket=self.ticket,body=self.blob)
        self.visit("account",403,**dict(submit,role="staff"))
        self.visit("account",400,**dict(submit,body="not a file"))
        for _ in range(2):
            result = self.visit("account",**submit).get_json()
            self.assertEqual(len(result["history"]),1)
            self.assertNotIn("body",result["history"][0])
        self.visit("account",409,**dict(submit,body="A"*64))
        self.desk("fetch","staff",ticket=self.ticket,status=404)
        self.assertEqual(self.desk("fetch",ticket=self.ticket)["body"],self.blob)
        for _ in range(2):
            self.desk("accept",ticket=self.ticket)
        self.desk("reject",ticket=self.ticket,status=409)
        self.desk("fetch",ticket=self.ticket,status=404)
        second = str(uuid.uuid4())
        self.visit("account",**dict(submit,ticket=second))
        self.desk("reject",ticket=second)
        result = self.visit("account",sid=sid,op="read").get_json()
        self.assertCountEqual([x["state"] for x in result["history"]],["accepted","declined"])
        with sqlite3.connect(self.opts["DOCUMENT_DB"]) as db:
            self.assertEqual(db.execute("SELECT count(body) FROM inbox").fetchone()[0],0)
        self.desk("revoke")
        self.visit("account",401,sid=sid,op="read")
        self.visit("login",403,sid=sid,password=self.pw)
        self.assertEqual(other,self.invite("staff")[0])
        self.desk("sync",revision=4,snapshot=self.blob)
        self.assertNotEqual(sid,self.invite()[0])

    def test_sms_consent_cooldown(self):
        number="+12345678900"
        self.desk("sms",phone=number,status=400)
        self.desk("sms",phone="invalid",consent=True,status=400)
        self.desk("sync","staff",revision=3,snapshot=self.blob)
        self.desk("sms","staff",phone=number,consent=True,status=400)
        self.assertFalse(self.messages)
        result=self.desk("sms",phone=number,consent=True)
        self.assertEqual(result["sms"],"accepted")
        self.desk("sms",phone=number,consent=True,status=429)
        self.assertEqual(self.messages,[(number,result["url"])])

    @patch("service.documents.requests.post")
    def test_provider_outcomes(self, post):
        self.assertEqual(send_sms({}, "phone", "link"), "unconfigured")
        post.assert_not_called()
        opts=dict(TWILIO_ACCOUNT_SID="AC"+"a"*32, TWILIO_AUTH_TOKEN="fixture", TWILIO_FROM="+12345678900")
        for code, expected in ((201,"accepted"),(400,"rejected"),(503,"unconfirmed")):
            response=post.return_value.__enter__.return_value
            response.status_code=code
            response.json.return_value={"sid":"fixture"}
            self.assertEqual(send_sms(opts,"+12345678901","https://example.test/open/id"),expected)
            self.assertFalse(post.call_args.kwargs["allow_redirects"])
            self.assertNotIn("fixture",post.call_args.kwargs["data"]["Body"])
