"""Local protocol tests. All identifiers, documents and destinations are synthetic."""
import base64
import os
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from relay.server import Relay, Denied


def key():
    return base64.b64encode(os.urandom(32)).decode()


class DeviceTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = str(Path(directory.name) / 'relay.db')
        self.secret, self.owner, self.invite, self.phone = [key() for _ in range(4)]
        self.sent = []
        self.server = Relay(self.path, self.secret, lambda dst: not self.sent.append(dst))
        self.claim = dict(device=self.phone, code='012345')
        self.create = dict(secret=self.secret, invite=self.invite)
        self.item = 'a'*32
        self.link = 'b'*32

    def call(self, op, auth, now=100, **data):
        return self.server.call(dict(op=op, auth=auth, id=self.link, **data), now)

    def rejected(self, expected, *args, **kwargs):
        with self.assertRaises(Denied) as caught:
            self.call(*args, **kwargs)
        self.assertEqual(caught.exception.status, expected)

    def pair(self):
        self.call('create', self.owner, **self.create)
        self.call('claim', self.invite, **self.claim)
        self.call('approve', self.owner, code=self.claim['code'])

    def test_provisioning_and_expiry(self):
        self.rejected(403, 'create', self.owner, invite=self.invite, secret=key())
        self.rejected(400, 'create', self.owner, secret=self.secret, invite=self.owner)
        self.call('create', self.owner, **self.create)
        self.rejected(409, 'create', self.owner, **self.create)
        self.rejected(403, 'claim', self.invite, now=400, **self.claim)
        self.rejected(410, 'status', self.owner, now=400)
        self.call('revoke', self.owner, now=400)

    def test_approval_and_role_boundaries(self):
        self.call('create', self.owner, **self.create)
        self.call('claim', self.invite, **self.claim)
        self.rejected(403, 'claim', self.invite, **self.claim)
        self.rejected(403, 'approve', self.owner, code='654321')
        self.rejected(409, 'pull', self.phone)
        self.rejected(409, 'publish', self.owner, base=0, payload=key())
        self.call('approve', self.owner, code=self.claim['code'])
        for op in ['publish', 'receive', 'ack', 'approve', 'status', 'revoke']:
            self.rejected(403, op, self.phone)
            self.rejected(403, op, key())
        for op in ['upload', 'pull', 'notify']:
            self.rejected(403, op, self.owner)
        self.assertNotIn('code', self.call('status', self.owner))
        raw = Path(self.path).read_bytes()
        for token in (self.phone, self.invite, self.owner, self.secret):
            self.assertNotIn(token.encode(), raw)

    def test_only_one_claim_wins(self):
        self.call('create', self.owner, **self.create)
        def attempt(i):
            try:
                return self.call('claim', self.invite, device=key(), code=str(100000+i))['claimed']
            except Denied as e:
                self.assertEqual(e.status, 403)
                return False
        with ThreadPoolExecutor(5) as workers:
            self.assertEqual(sum(workers.map(attempt, range(5))), 1)

    def test_versions_and_retries(self):
        self.pair()
        data = key()
        self.rejected(400, 'publish', self.owner, base=0, payload='plaintext')
        self.call('publish', self.owner, payload=data, base=0)
        self.rejected(409, 'publish', self.owner, payload=key(), base=0)
        self.assertEqual(self.call('pull', self.phone, now=850)['payload'], data)
        self.assertIsNone(self.call('pull', self.phone, version=1)['payload'])
        self.rejected(409, 'upload', self.phone, item=self.item, payload=data, base=0)
        scan = dict(item=self.item, payload=data, base=1)
        self.call('upload', self.phone, **scan)
        self.call('publish', self.owner, base=1, payload=key())
        self.call('upload', self.phone, **scan)
        self.rejected(409, 'upload', self.phone, item=self.item, payload=key(), base=2)
        self.assertEqual(self.call('receive', self.owner, item=self.item)['payload'], data)
        for _ in range(2):
            self.call('ack', self.owner, item=self.item)
        self.call('upload', self.phone, **scan)
        self.assertFalse(self.call('status', self.owner)['items'])

    def test_capacity_and_revocation(self):
        self.pair()
        self.call('publish', self.owner, base=0, payload=key())
        for i in range(12):
            self.call('upload', self.phone, base=1, payload=key(), item=f'{i:032x}')
        self.rejected(429, 'upload', self.phone, base=1, payload=key(), item=self.item)
        self.call('revoke', self.owner)
        self.rejected(410, 'pull', self.phone)
        self.rejected(410, 'upload', self.phone, item=self.item, payload=key(), base=1)
        with sqlite3.connect(self.path) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM inbox').fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT count(*) FROM links').fetchone()[0], 0)
        db.close()

    def test_optional_alerts_and_delivery_failure(self):
        self.pair()
        self.rejected(400, 'notify', self.phone, push='https://invalid.test')
        dest = 'apns:' + 'a'*64
        self.call('notify', self.phone, push=dest)
        self.assertEqual(self.call('publish', self.owner, base=0, payload=key())['notification'], 'accepted')
        self.assertEqual(self.sent, [dest])
        self.server.push = lambda _: False
        self.assertEqual(self.call('publish', self.owner, base=1, payload=key())['notification'], 'failed')
        self.assertEqual(self.call('pull', self.phone)['version'], 2)
        self.call('notify', self.phone, push='')
        self.assertNotIn('notification', self.call('publish', self.owner, base=2, payload=key()))
