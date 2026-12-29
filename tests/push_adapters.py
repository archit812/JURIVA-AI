"""Optional provider integration checks. Network requests are replaced in-process."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import httpx
import jwt
from google.auth.transport.requests import Request
from google.auth.transport import Response
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from relay.push import send, MESSAGE


def pem(key):
    return key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                             serialization.NoEncryption())


class FakeToken(Response):
    status = 200
    data = b'{"access_token":"fake","expires_in":3600}'
    headers = {}


class Push(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'fictional'
        self.content = {'title': 'Juriva', 'body': MESSAGE}

    def test_apple(self):
        key = ec.generate_private_key(ec.SECP256R1())
        self.path.write_bytes(pem(key))
        device = 'f'*64
        env = dict(JURIVA_APNS_P8=str(self.path), JURIVA_APNS_TEAM='TEST', JURIVA_APNS_KEY_ID='K')
        with patch.dict(os.environ, env, clear=True), patch.object(httpx.Client, 'post') as post:
            post.return_value.status_code = 200
            self.assertTrue(send('apns:'+device))
            args, kwargs = post.call_args
            self.assertEqual(args[0], 'https://api.sandbox.push.apple.com/3/device/'+device)
            self.assertEqual(kwargs['json'], {'aps': {'alert': self.content}})
            headers = kwargs['headers']
            self.assertEqual(headers['apns-topic'], 'com.juriva.briefreader')
            jwt.decode(headers['authorization'].split()[1], key.public_key(), algorithms=['ES256'], issuer='TEST')
            post.return_value.status_code = 403
            self.assertFalse(send('apns:'+device))

    def test_firebase(self):
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.path.write_text(json.dumps(dict(project_id='fictional', private_key=pem(key).decode(),
            client_email='fixture@example.invalid', token_uri='https://oauth2.googleapis.com/token')))
        with patch.dict(os.environ, JURIVA_FCM_FILE=str(self.path)), \
                patch.object(Request, '__call__', return_value=FakeToken()) as auth, \
                patch.object(httpx.Client, 'post') as post:
            post.return_value.status_code = 200
            device = 'X'*80
            self.assertTrue(send('fcm:'+device))
            self.assertFalse(auth.call_args.kwargs['allow_redirects'])
            args, kwargs = post.call_args
            self.assertEqual(args[0], 'https://fcm.googleapis.com/v1/projects/fictional/messages:send')
            self.assertEqual(kwargs['headers']['authorization'], 'Bearer fake')
            message = kwargs['json']['message']
            self.assertEqual(message['token'], device)
            self.assertEqual(message['notification'], self.content)
            self.assertNotIn('data', message)


if __name__ == '__main__':
    unittest.main()
