"""Single-practice encrypted document drop. Run separately from the billing site."""
import base64
import hashlib
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit

import requests
from flask import Flask, abort, jsonify, request, send_file
from waitress import serve
from werkzeug.security import check_password_hash, generate_password_hash

ROOT = Path(__file__).resolve().parents[1]
MB = 1024 * 1024
DAY = 86400


def require(ok, code=400):
    if not ok:
        abort(code)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def token():
    return secrets.token_urlsafe(32)


def identifier(value):
    require(isinstance(value, str) and re.fullmatch(r'[a-zA-Z0-9_-]{12,80}', value))
    return value


def envelope(value, maximum):
    require(isinstance(value, str) and 40 <= len(value) <= maximum)
    try:
        base64.b64decode(value, validate=True)
    except ValueError:
        abort(400)
    return value


@contextmanager
def transaction(path):
    db = sqlite3.connect(path, timeout=8)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        yield db
        db.commit()
    finally:
        db.close()


def send_sms(opts, phone, url):
    sid = opts.get("TWILIO_ACCOUNT_SID", "")
    if not (re.fullmatch("AC[0-9a-fA-F]{32}", sid) and opts.get("TWILIO_AUTH_TOKEN")
            and opts.get("TWILIO_FROM")):
        return "unconfigured"
    try:
        with requests.post("https://api.twilio.com/2010-04-01/Accounts/"+sid+"/Messages.json",
                           auth=(sid, opts["TWILIO_AUTH_TOKEN"]), timeout=10, allow_redirects=False,
                           data={"From": opts["TWILIO_FROM"], "To": phone,
                                 "Body": "Juriva document request. Open your private link "+url+
                                         " and use the key provided separately."}) as response:
            if response.status_code == 201 and response.json().get("sid"):
                return "accepted"
            return "rejected" if 400 <= response.status_code < 500 else "unconfirmed"
    except (requests.RequestException, ValueError):
        return "unconfirmed"


def create(opts, *, testing=False, transport=None):
    path = opts["DOCUMENT_DB"]
    origin = opts["DOCUMENT_ORIGIN"]
    parts = urlsplit(origin)
    local = testing and parts.hostname == "127.0.0.1" and parts.scheme == "http"
    if not ((local or parts.scheme == "https") and parts.hostname and not parts.username
            and not parts.password and origin == parts.scheme + "://" + parts.netloc
            and re.fullmatch(r"[A-Za-z0-9_-]{40,128}", opts["DOCUMENT_TOKEN"])):
        raise ValueError("Set a dedicated HTTPS origin and a random practice token.")
    app = Flask(__name__, static_folder=None)
    app.config.update(TRUSTED_HOSTS=[parts.hostname], MAX_CONTENT_LENGTH=10*MB, TESTING=testing)
    # Keep independent requests usable in separate tabs.
    prefix = "drop-" if local else "__Host-juriva-drop-"
    with transaction(path) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS shares(
              id TEXT PRIMARY KEY, scope TEXT UNIQUE, role TEXT, revision INTEGER,
              snapshot TEXT, expires INTEGER, invitation TEXT, deadline INTEGER, password TEXT,
              last_sms INTEGER DEFAULT 0, failures INTEGER DEFAULT 0, cooldown INTEGER DEFAULT 0);
            CREATE TABLE IF NOT EXISTS visits(
              token TEXT PRIMARY KEY, sid TEXT REFERENCES shares(id) ON DELETE CASCADE, expires INTEGER);
            CREATE TABLE IF NOT EXISTS inbox(
              sid TEXT REFERENCES shares(id) ON DELETE CASCADE, ticket TEXT, submitted INTEGER,
              body TEXT, state TEXT, reviewed INTEGER, PRIMARY KEY(sid,ticket));
        """)

    @app.after_request
    def headers(res):
        res.headers.update({"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
                            "Referrer-Policy": "no-referrer",
                            "Content-Security-Policy": "default-src 'none'; script-src 'self'; "
                            "style-src 'self'; connect-src 'self'; frame-ancestors 'none'; "
                            "form-action 'none'; base-uri 'none'"})
        return res

    @app.before_request
    def guard():
        if request.method == "POST":
            if request.path == "/login":
                require(request.content_length is not None and request.content_length <= 8192, 413)
            require(request.is_json, 415)
            if request.path == "/desk":
                require(secrets.compare_digest(request.headers.get("Authorization", "").encode(),
                                               ("Bearer "+opts["DOCUMENT_TOKEN"]).encode()), 403)
            else:
                require(request.headers.get("Origin") == origin, 403)
            require(isinstance(request.json, dict))

    @app.get("/open/<sid>")
    def page(sid):
        identifier(sid)
        return send_file(ROOT / "service/templates/documents.html")

    @app.get("/assets/<name>")
    def asset(name):
        require(name in ("documents.js", "documents.css", "exchange.js"), 404)
        return send_file(ROOT / ("app" if name == "exchange.js" else "service/templates") / name)

    def cleanup(db, now):
        db.execute("DELETE FROM visits WHERE expires<=?", (now,))
        db.execute("DELETE FROM shares WHERE expires<=?", (now,))

    @app.post("/desk")
    def desk():
        d, now = request.json, int(time.time())
        op, role = d.get("op"), d.get("role")
        require(role in ("client", "staff"))
        scope = identifier(d.get("scope")) + "/" + role
        sms = None
        with transaction(path) as db:
            cleanup(db, now)
            share = db.execute("SELECT * FROM shares WHERE scope=?", (scope,)).fetchone()
            if op == "revoke":
                db.execute("DELETE FROM shares WHERE scope=?", (scope,))
                return jsonify(revoked=True)
            if op == "sync":
                snapshot = envelope(d.get("snapshot"), 128*1024)
                revision = d.get("revision")
                require(type(revision) is int and 0 < revision < 2**63)
                if share is None:
                    db.execute("INSERT INTO shares(id,scope,role,revision,snapshot,expires) VALUES(?,?,?,?,?,?)",
                               (token(), scope, role, revision, snapshot, now+30*DAY))
                else:
                    require(share["revision"] <= revision, 409)
                    db.execute("UPDATE shares SET revision=?,snapshot=?,expires=? WHERE scope=?",
                               (revision, snapshot, now+30*DAY, scope))
                share = db.execute("SELECT * FROM shares WHERE scope=?", (scope,)).fetchone()
            require(share is not None, 404)
            sid = share["id"]
            url = origin + "/open/" + sid
            if op in ("invite", "sms"):
                if op == "sms":
                    phone = d.get("phone", "")
                    require(role == "client" and d.get("consent") is True and
                            isinstance(phone, str) and re.fullmatch(r"\+[1-9]\d{6,14}", phone))
                    require(now - share["last_sms"] >= 300, 429)
                    require(transport or all(opts.get(k) for k in
                            ("TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM")), 503)
                    db.execute("UPDATE shares SET last_sms=? WHERE id=?", (now, sid))
                    sms = phone
                if not share["password"]:
                    invitation = token()
                    db.execute("UPDATE shares SET invitation=?,deadline=? WHERE id=?",
                               (digest(invitation),now+DAY,sid))
                    url += "#" + invitation
                result = dict(url=url, registered=bool(share["password"]))
            elif op == "fetch":
                row = db.execute("SELECT body FROM inbox WHERE sid=? AND ticket=? AND state='pending'",
                                 (sid,identifier(d.get("ticket")))).fetchone()
                require(row, 404)
                return jsonify(body=row["body"])
            elif op in ("accept","reject"):
                ticket = identifier(d.get("ticket"))
                state = "accepted" if op == "accept" else "declined"
                changed = db.execute("UPDATE inbox SET body=NULL, state=?, reviewed=? "
                                     "WHERE sid=? AND ticket=? AND state='pending'",
                                     (state,now,sid,ticket))
                if not changed.rowcount:
                    require(db.execute("SELECT 1 FROM inbox WHERE sid=? AND ticket=? AND state=?",
                                       (sid,ticket,state)).fetchone(),409)
                return jsonify(state=state)
            else:
                require(op == "sync")
                return jsonify(registered=bool(share["password"]),expires=share["expires"],
                               history=history(db,sid))
        if sms:
            result["sms"] = (transport or send_sms)(opts, sms, url)
        return jsonify(result)

    def history(db, sid):
        return [dict(row) for row in db.execute(
            "SELECT ticket,submitted,state,reviewed FROM inbox WHERE sid=? ORDER BY submitted DESC,rowid DESC",
            (sid,))]

    @app.post("/login")
    def login():
        now, d = int(time.time()), request.json
        sid = identifier(d.get("sid"))
        password, invite = d.get("password"), d.get("invite", "")
        require(isinstance(password, str) and 12 <= len(password) <= 128 and isinstance(invite, str))
        with transaction(path) as db:
            cleanup(db,now)
            share = db.execute("SELECT * FROM shares WHERE id=?", (sid,)).fetchone()
            require(share,403)
            require(share["cooldown"] <= now,429)
            if share["password"]:
                ok = check_password_hash(share["password"],password)
            else:
                ok = bool(share["invitation"] and share["deadline"]>now and
                          secrets.compare_digest(share["invitation"],digest(invite)))
                if ok:
                    db.execute("UPDATE shares SET password=?,invitation=NULL WHERE id=?",
                               (generate_password_hash(password),sid))
            if not ok:
                count = share["failures"]+1
                db.execute("UPDATE shares SET failures=?,cooldown=? WHERE id=?",
                           (count%5,now+300 if count>=5 else 0,sid))
                return jsonify(error="Check your invitation and password."),403
            db.execute("UPDATE shares SET failures=0,cooldown=0 WHERE id=?", (sid,))
            db.execute("DELETE FROM visits WHERE sid=?", (sid,))
            session = token()
            db.execute("INSERT INTO visits VALUES(?,?,?)",(digest(session),sid,now+1800))
        res = jsonify(ok=True)
        res.set_cookie(prefix+sid,session,secure=not local,httponly=True,samesite="Strict",max_age=1800)
        return res

    @app.post("/account")
    def account():
        d, now = request.json, int(time.time())
        sid = identifier(d.get("sid"))
        cookie = prefix+sid
        session = digest(request.cookies.get(cookie,""))
        with transaction(path) as db:
            share = db.execute("SELECT s.* FROM shares s JOIN visits v ON v.sid=s.id "
                               "WHERE v.token=? AND v.sid=? AND s.expires>? AND v.expires>?",
                               (session,sid,now,now)).fetchone()
            require(share,401)
            if d.get("op") == "logout":
                db.execute("DELETE FROM visits WHERE token=?", (session,))
                res = jsonify(ok=True)
                res.delete_cookie(cookie,secure=not local,httponly=True,samesite="Strict")
                return res
            if d.get("op") == "submit":
                role = share["role"]
                require(d.get("role")==role,403)
                ticket = identifier(d.get("ticket"))
                body = envelope(d.get("body"), 10*MB if role=="client" else 8192)
                existing = db.execute("SELECT body FROM inbox WHERE sid=? AND ticket=?",(sid,ticket)).fetchone()
                if existing:
                    require(existing["body"]==body,409)
                else:
                    require(db.execute("SELECT count(*) FROM inbox WHERE sid=?",(sid,)).fetchone()[0]<64,429)
                    require(db.execute("SELECT count(*) FROM inbox WHERE sid=? AND state='pending'",
                                       (sid,)).fetchone()[0]<12,429)
                    db.execute("INSERT INTO inbox VALUES(?,?,?,?,'pending',NULL)",(sid,ticket,now,body))
            else:
                require(d.get("op")=="read")
            return jsonify(role=share["role"],snapshot=share["snapshot"],history=history(db,sid))
    return app


if __name__ == "__main__":
    os.umask(0o077)
    opts = {k[7:]:v for k,v in os.environ.items() if k.startswith("JURIVA_")}
    serve(create(opts),host="127.0.0.1",port=int(opts.get("DOCUMENT_PORT","7852")),
          max_request_body_size=10*MB)
