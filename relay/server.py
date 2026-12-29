"""Single-organisation, opaque-envelope relay. Bind locally behind a TLS proxy."""
import base64
import hashlib
import hmac
import json
import os
import re
import sqlite3
import time
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX = 6 * 1024 * 1024


class Denied(Exception):
    def __init__(self, status=400):
        self.status = status


def require(condition, code=400):
    if not condition:
        raise Denied(code)


def token(text):
    require(isinstance(text, str) and re.fullmatch('[A-Za-z0-9+/]{43}=', text))
    return hashlib.sha256(text.encode()).hexdigest()


def identifier(text):
    require(isinstance(text, str) and re.fullmatch('[a-f0-9]{32}', text))
    return text


def envelope(body):
    require(isinstance(body, str) and 40 <= len(body) <= MAX)
    try:
        base64.b64decode(body, validate=True)
    except ValueError:
        raise Denied() from None
    return body


class Relay:
    def __init__(self, path, provisioning, push=None):
        if len(provisioning) < 32:
            raise ValueError('Configure JURIVA_RELAY_SECRET with at least 32 random characters.')
        self.path, self.secret, self.push = path, provisioning, push
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS links(
                  id TEXT PRIMARY KEY, owner TEXT, invite TEXT, expires INTEGER,
                  handset TEXT, code TEXT, approved INTEGER DEFAULT 0, version INTEGER DEFAULT 0,
                  brief TEXT, push TEXT);
                CREATE TABLE IF NOT EXISTS inbox(
                  link TEXT REFERENCES links(id) ON DELETE CASCADE, item TEXT, payload TEXT,
                  PRIMARY KEY(link,item));
            """)

    def call(self, data, now=None):
        require(isinstance(data, dict))
        stamp = int(time.time()) if now is None else now
        with closing(sqlite3.connect(self.path, timeout=10)) as db:
            db.row_factory = sqlite3.Row
            db.execute('PRAGMA foreign_keys=ON')
            db.execute('PRAGMA secure_delete=ON')
            db.execute('BEGIN IMMEDIATE')
            result = self._run(db, data, stamp)
            db.commit()
        destination = result.pop('_push', None)
        if destination:
            result['notification'] = 'unconfigured'
            if self.push:
                try:
                    result['notification'] = 'accepted' if self.push(destination) else 'failed'
                except Exception:
                    result['notification'] = 'failed'
        return result

    def _run(self, db, d, now):
        link = identifier(d.get('id'))
        op = d.get('op')
        auth = token(d.get('auth'))
        if op == 'create':
            secret = d.get('secret')
            require(isinstance(secret, str) and hmac.compare_digest(secret.encode(), self.secret.encode()), 403)
            db.execute('DELETE FROM links WHERE approved=0 AND expires<=?', (now,))
            require(not db.execute('SELECT 1 FROM links WHERE id=?', (link,)).fetchone(), 409)
            invite = token(d.get('invite'))
            require(auth != invite)
            db.execute('INSERT INTO links(id,owner,invite,expires) VALUES(?,?,?,?)',
                       (link, auth, invite, now+300))
            return {'expires': now+300}
        row = db.execute('SELECT * FROM links WHERE id=?', (link,)).fetchone()
        require(row is not None, 410)
        if op == 'claim':
            require(not row['handset'] and row['expires'] > now and
                    hmac.compare_digest(row['invite'], auth), 403)
            device = token(d.get('device'))
            code = d.get('code')
            require(device not in (row['owner'], auth) and isinstance(code, str) and re.fullmatch('[0-9]{6}', code))
            db.execute('UPDATE links SET handset=?,code=?,invite=NULL WHERE id=?', (device, code, link))
            return {'claimed': True}
        owner = op in ('status', 'approve', 'publish', 'receive', 'ack', 'revoke')
        expected = row['owner' if owner else 'handset']
        require(expected and hmac.compare_digest(auth, expected), 403)
        if op == 'revoke':
            db.execute('DELETE FROM links WHERE id=?', (link,))
            return {'revoked': True, '_push': row['push']}
        require(row['approved'] or row['expires'] > now, 410)
        pending = db.execute('SELECT item FROM inbox WHERE link=? AND payload IS NOT NULL ORDER BY rowid',
                             (link,)).fetchall()
        if op == 'status':
            return {'claimed': bool(row['handset']), 'approved': bool(row['approved']),
                    'version': row['version'], 'items': [r[0] for r in pending]}
        if op == 'approve':
            require(row['code'] and row['code'] == d.get('code'), 403)
            db.execute('UPDATE links SET approved=1,code=NULL WHERE id=?', (link,))
            return {'approved': True}
        require(row['approved'], 409)
        version = row['version']
        if op == 'publish':
            require(d.get('base') == version, 409)
            db.execute('UPDATE links SET brief=?,version=version+1 WHERE id=?',
                       (envelope(d.get('payload')), link))
            return {'version': version+1, '_push': row['push']}
        if op == 'pull':
            return {'version': version, 'payload': None if d.get('version') == version else row['brief']}
        if op == 'notify':
            value = d.get('push')
            require(isinstance(value, str) and (not value or
                    re.fullmatch(r'(apns:[0-9a-f]{64}|fcm:[A-Za-z0-9_:\-]{32,512})', value)))
            db.execute('UPDATE links SET push=? WHERE id=?', (value or None, link))
            return {'registered': bool(value), 'configured': bool(self.push)}
        item = identifier(d.get('item'))
        stored = db.execute('SELECT payload FROM inbox WHERE link=? AND item=?', (link, item)).fetchone()
        if op == 'upload':
            payload = envelope(d.get('payload'))
            if stored:
                require(stored[0] in (None, payload), 409)
                return {'received': True}
            require(version and d.get('base') == version, 409)
            require(len(pending) < 12, 429)
            db.execute('INSERT INTO inbox VALUES(?,?,?)', (link, item, payload))
            return {'received': True}
        if op == 'receive':
            require(stored and stored[0], 404)
            return {'payload': stored[0]}
        if op == 'ack':
            require(stored, 404)
            db.execute('UPDATE inbox SET payload=NULL WHERE link=? AND item=?', (link, item))
            return {'removed': True}
        raise Denied()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(25)

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.reply(200, {})

    def do_POST(self):
        try:
            require(self.path == '/v1', 404)
            require(self.headers.get_content_type() == 'application/json', 415)
            size = int(self.headers.get('Content-Length', '0'))
            require(0 < size <= MAX + 4096, 413)
            result = self.server.relay.call(json.loads(self.rfile.read(size)))
        except Denied as e:
            return self.reply(e.status, {})
        except (ValueError, TypeError, RecursionError):
            return self.reply(400, {})
        except sqlite3.Error:
            return self.reply(503, {})
        self.reply(200, result)


def serve(path, secret, port=0, push=None):
    relay = Relay(path, secret, push)
    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    server.relay = relay
    return server


if __name__ == '__main__':
    os.umask(0o077)
    sender = None
    if os.getenv('JURIVA_PUSH') == '1':
        if __package__:
            from .push import send
        else:
            from push import send
        sender = send
    with serve(os.environ['JURIVA_RELAY_DB'], os.environ['JURIVA_RELAY_SECRET'],
               int(os.getenv('JURIVA_PORT', '8137')), sender) as http:
        http.serve_forever()
