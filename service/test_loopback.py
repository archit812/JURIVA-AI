"""Exercise the actual private service entry point using an ephemeral local database."""

import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from http.client import HTTPConnection


class Loopback(unittest.TestCase):
    def test_private_server(self):
        with tempfile.TemporaryDirectory() as temp:
            with socket.socket() as listener:
                listener.bind(("127.0.0.1", 0))
                port = listener.getsockname()[1]
            env = {
                "JURIVA_ORIGIN": "https://portal.test",
                "JURIVA_ISSUER": "https://login.test",
                "JURIVA_PORT": str(port),
                "JURIVA_COOKIE_KEY": secrets.token_urlsafe(40),
                "JURIVA_CLIENT_ID": "fixture",
                "JURIVA_CLIENT_SECRET": "test",
                "JURIVA_DB": temp + "/test.db",
            }
            with subprocess.Popen(
                [sys.executable, "-B", "-m", "service.portal"],
                env={
                    **{
                        k: v
                        for k, v in os.environ.items()
                        if not k.startswith("JURIVA_")
                    },
                    **env,
                },
            ) as proc:
                try:
                    for _ in range(100):
                        self.assertIsNone(proc.poll())
                        try:
                            with socket.create_connection(
                                ("127.0.0.1", port), timeout=1
                            ):
                                break
                        except ConnectionRefusedError:
                            time.sleep(0.05)
                    for method, host, path, status in [
                        ("GET", "portal.test", "/", 200),
                        ("GET", "invalid.test", "/", 400),
                        ("POST", "portal.test", "/desktop/chat", 403),
                        ("POST", "portal.test", "/webhook", 403),
                    ]:
                        conn = HTTPConnection("127.0.0.1", port, timeout=3)
                        try:
                            conn.request(method, path, headers={"Host": host})
                            response = conn.getresponse()
                            self.assertEqual(response.status, status)
                            body = response.read()
                            if status == 200:
                                self.assertIn(b"Sign in with SSO", body)
                                self.assertEqual(
                                    response.getheader("Cache-Control"), "no-store"
                                )
                        finally:
                            conn.close()
                finally:
                    proc.terminate()
                    proc.wait(timeout=5)
