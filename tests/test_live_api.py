import io
import json
import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from unittest.mock import patch

from owner_server import PrivateAPI
from owner_keychain import provision_live

OFFER = "v=0\r\nm=audio 9 RTP/AVP 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n"
KEY = "fictional-live-project"


class LiveTests(unittest.TestCase):
    def setUp(self):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), PrivateAPI)
        self.server.credential = "router-test"
        self.server.live_key = KEY
        self.addCleanup(self.server.server_close)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.shutdown)

    def request(self, data=None, origin=False):
        conn = HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        self.addCleanup(conn.close)
        headers = {"Host": "localhost", "Content-Type": "application/json"}
        if origin:
            headers["Origin"] = "https://example.test"
        if data is None:
            conn.request("GET", "/api/ai/live-status", headers=headers)
        else:
            conn.request("POST", "/api/ai/live", json.dumps(data), headers=headers)
        response = conn.getresponse()
        raw = response.read()
        self.assertNotIn(KEY.encode(), raw)
        self.assertNotIn(b"router-test", raw)
        return response.status, json.loads(raw)

    @patch("live_api.urlopen")
    def test_only_owner_audio(self, urlopen):
        body = {"sdp": OFFER, "consent": True}
        self.assertEqual(self.request(), (200, {"enabled": True}))
        self.assertEqual(self.request(body, True)[0], 404)
        for bad in [dict(body, consent=False), dict(body, consent=1), dict(body, context="Private notes"),
                    dict(body, sdp=OFFER+"m=video 9 RTP/AVP 0"), dict(body, sdp="test")]:
            self.assertEqual(self.request(bad)[0], 400)
        self.server.live_key = ""
        self.assertEqual(self.request()[1]["enabled"], False)
        self.assertEqual(self.request(body)[0], 503)
        urlopen.assert_not_called()

    @patch("live_api.urlopen")
    def test_offer_and_answer(self, urlopen):
        answer = {"transport": {"sdp": OFFER}, "session": {"id": "opaque"}}
        urlopen.return_value = io.BytesIO(json.dumps(answer).encode())
        self.assertEqual(self.request({"sdp": OFFER, "consent": True}), (200, {"sdp": OFFER}))
        req = urlopen.call_args.args[0]
        self.assertEqual(req.get_header("Authorization"), "Bearer " + KEY)
        self.assertEqual(req.full_url, "https://api.openai.com/v1/live/sessions")
        self.assertEqual(json.loads(req.data)["session"]["delegation"], {"type": "client"})

    @patch("live_api.urlopen")
    def test_invalid_provider_response(self, urlopen):
        for raw in [b"{}", b"not json", KEY.encode(), b"x"*256001, b'{"transport":{"sdp":"bad"}}']:
            urlopen.return_value = io.BytesIO(raw)
            self.assertEqual(self.request({"sdp": OFFER, "consent": True})[0], 502)

    @patch("owner_keychain._call")
    def test_distinct_key(self, keychain):
        with self.assertRaises(ValueError):
            provision_live("sk-or-" + "x"*64)
        keychain.assert_not_called()
        provision_live("sk-proj-" + "x"*64)
        self.assertEqual(keychain.call_args.kwargs["account"], b"openai-live")
