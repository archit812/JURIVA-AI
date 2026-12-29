"""Offline acceptance tests. No tokens, card data or provider calls."""

import hashlib
import hmac
import json
import re
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlparse

import stripe

from service import ledger as L
from service import portal, recovery

BASE = "https://portal.test"
ISSUER = "https://login.test"
CHAT = {"context": "", "question": "Summarise the fictional record."}


def uid(name):
    return L.digest(ISSUER + "\0" + name)


class Portal(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "ledger"
        self.options = {
            "ORIGIN": BASE,
            "ISSUER": ISSUER,
            "COOKIE_KEY": "a" * 40,
            "DB": self.db,
            "CLIENT_ID": "test",
            "CLIENT_SECRET": "secret",
            "ADMINS": [uid("admin")],
            "AI_KEY": "fake",
            "LIVE_KEY": "fake",
            "COSTS": {"chat": 2, "plan": 2, "write": 4, "digest": 3},
            "TRIAL_DAYS": 7,
            "TRIAL_CREDITS": 4,
            "STRIPE_KEY": "sk_test_fixture",
            "PAYMENTS": "test",
            "WEBHOOK_SECRET": "whsec_fixture",
            "PRICES": {"premium-year": "price_1"},
        }
        self.app = portal.create(self.options)
        self.app.config.update(TESTING=True, SERVER_NAME="portal.test")
        self.store = self.app.store
        self.billing = self.app.billing.client = Mock()
        self.client = self.login("user")

    def login(self, name, issuer=ISSUER):
        c = self.app.test_client()
        claims = {"id_token": "fixture", "userinfo": {"iss": issuer, "sub": name}}
        with patch.object(self.app.sso, "authorize_access_token", return_value=claims):
            r = c.get("/callback", base_url=BASE)
            self.assertEqual(r.status_code, 302 if issuer == ISSUER else 403)
        return c

    def action(self, c, op, status=303, **kw):
        with c.session_transaction(base_url=BASE) as s:
            csrf = s["csrf"]
        r = c.post(
            "/action",
            base_url=BASE,
            data=dict(csrf=csrf, op=op, **kw),
            headers={"Origin": BASE},
        )
        self.assertEqual(r.status_code, status, r.data[:200])
        return r

    def code(self, c, kind="code"):
        r = self.action(c, kind, 200)
        return re.search(r"<code>([\w-]{43})</code>", r.text)[1]

    def link(self, c):
        code = self.code(c)
        r = c.post("/link", base_url=BASE, json={"code": code})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(
            c.post("/link", base_url=BASE, json={"code": code}).status_code, 401
        )
        return r.json["token"]

    def api(self, key, op="status", status=200, **data):
        r = self.client.post(
            "/desktop/" + op,
            base_url=BASE,
            json=data,
            headers={"Authorization": "Bearer " + key},
        )
        self.assertEqual(r.status_code, status, r.data[:120])
        return r.json

    def test_bad_configuration(self):
        for opts in [
            {"ISSUER": "http://login.test"},
            {"ORIGIN": BASE + "/path"},
            {"COOKIE_KEY": "short"},
            {"COSTS": {"chat": -1}},
            {"PAYMENTS": "live"},
        ]:
            with self.assertRaises(L.Refused):
                portal.create({**self.options, **opts})

    def test_oidc_state_pkce_and_issuer(self):
        self.login("admin", "https://other.test")
        sso = self.app.sso
        metadata = {
            "issuer": ISSUER,
            "authorization_endpoint": ISSUER + "/auth",
            "token_endpoint": ISSUER + "/token",
        }
        with patch.object(sso, "load_server_metadata", return_value=metadata):
            auth = self.client.get("/login", base_url=BASE)
            query = parse_qs(urlparse(auth.location).query)
            self.assertTrue(
                query["state"] and query["nonce"] and query["code_challenge"]
            )
            self.assertEqual(query["code_challenge_method"], ["S256"])
            self.assertEqual(
                self.client.get(
                    "/callback?state=wrong&code=foo", base_url=BASE
                ).status_code,
                403,
            )

    def test_support_roles_and_csrf(self):
        admin = self.login("admin")
        self.assertEqual(
            self.client.post("/action", base_url=BASE, data={"op": "code"}).status_code,
            403,
        )
        self.action(self.client, "disable", 403, target=uid("admin"))
        self.action(
            self.client, "support", category="Access", body="<script>secret</script>"
        )
        self.action(self.client, "reply", 403, target="1", reply="no")
        self.assertNotIn("secret", self.login("other").get("/", base_url=BASE).text)
        page = admin.get("/", base_url=BASE)
        self.assertIn("&lt;script&gt;secret", page.text)
        self.assertIn("no-store", page.headers["Cache-Control"])
        self.action(admin, "reply", target="1", reply="Resolved safely")
        self.assertIn("Resolved safely", self.client.get("/", base_url=BASE).text)

    def test_trial_expiry_and_refund(self):
        token = self.link(self.client)
        self.api(token, "chat", 402, **CHAT)
        self.action(self.client, "trial")
        self.action(self.client, "trial", 403)
        with patch("service.portal.complete", side_effect=TimeoutError):
            self.api(token, "chat", 502, **CHAT)
        self.assertEqual(self.api(token)["remaining"], 4)
        with patch("service.portal.complete", return_value={"answer": "ok"}):
            self.api(token, "chat", **CHAT)
        self.assertEqual(self.api(token)["remaining"], 2)
        with patch("service.ledger.instant", return_value=L.instant() + 8 * 86400):
            self.api(token, status=401)
            fresh = self.link(self.client)
            self.api(fresh, "chat", 402, **CHAT)
            self.assertFalse(self.api(fresh)["active"])
            self.action(self.client, "trial", 403)

    def test_atomic_limit(self):
        self.action(self.client, "trial")

        def spend(_):
            try:
                with self.store.transaction() as db:
                    L.reserve(db, uid("user"), credits=2)
                return 1
            except L.Refused as e:
                self.assertEqual(e.status, 402)
                return 0

        with ThreadPoolExecutor(max_workers=8) as pool:
            self.assertEqual(sum(pool.map(spend, range(12))), 2)
        self.api(self.link(self.client), "chat", 402, **CHAT)

    def test_seats_shared_balance_and_revocation(self):
        admin = self.login("admin")
        self.action(admin, "firm", target=uid("user"), days=45, seats=2, credits=5)
        other = self.login("other")
        old = self.link(other)
        self.action(other, "join", invite=self.code(self.client, "invite"))
        self.api(old, status=401)
        self.action(
            self.login("third"), "join", 403, invite=self.code(self.client, "invite")
        )
        other = self.login("other")
        key = self.link(other)
        with patch("service.portal.complete", return_value={"answer": "ok"}):
            self.api(key, "chat", **CHAT)
        self.assertEqual(self.api(self.link(self.client))["remaining"], 3)
        self.action(self.client, "remove", target=uid("other"))
        self.api(key, status=401)
        token = self.link(self.client)
        self.action(admin, "disable", target=uid("user"))
        self.api(token, status=401)
        self.assertEqual(self.client.get("/", base_url=BASE).status_code, 403)
        self.action(admin, "enable", target=uid("user"))
        self.api(token, status=401)
        self.assertIn("Sign in with SSO", self.client.get("/", base_url=BASE).text)

    def test_revoked_during_call(self):
        self.action(self.client, "trial")
        key = self.link(self.client)

        def revoke(*args):
            self.action(self.client, "unlink")
            return {"answer": "private"}

        with patch("service.portal.complete", side_effect=revoke):
            self.api(key, "chat", 401, **CHAT)

    def test_price_before_checkout(self):
        self.billing.prices.retrieve.return_value = Mock(
            id="price_1",
            active=True,
            livemode=False,
            currency="inr",
            unit_amount=1,
            recurring=Mock(interval="year", interval_count=1),
        )
        self.action(self.client, "checkout", 403, option="premium-year")
        self.billing.checkout.sessions.create.assert_not_called()

    def checkout(self):
        self.billing.prices.retrieve.return_value = Mock(
            id="price_1",
            active=True,
            livemode=False,
            currency="inr",
            unit_amount=1499000,
            recurring=Mock(interval="year", interval_count=1),
        )
        self.billing.checkout.sessions.create.return_value = Mock(
            url="https://checkout.stripe.com/test",
            id="cs_1",
            expires_at=L.instant() + 2100,
        )
        for _ in range(2):
            self.action(self.client, "checkout", 303, option="premium-year")
        self.billing.checkout.sessions.create.assert_called_once()
        values = self.billing.checkout.sessions.create.call_args.args[0]
        self.assertFalse(self.api(self.link(self.client))["active"])
        self.sub = {
            "object": "subscription",
            "id": "sub_1",
            "livemode": False,
            "status": "active",
            "customer": "cus_1",
            "metadata": values["subscription_data"]["metadata"],
            "items": {
                "data": [
                    {
                        "quantity": 1,
                        "current_period_start": L.instant(),
                        "current_period_end": L.instant() + 365 * 86400,
                        "price": {
                            "currency": "inr",
                            "unit_amount": 1499000,
                            "id": "price_1",
                            "recurring": {"interval": "year", "interval_count": 1},
                        },
                    }
                ]
            },
        }

    def hook(self, number, bad=False):
        self.billing.subscriptions.retrieve.return_value = (
            stripe.Subscription.construct_from(self.sub, "fake")
        )
        event = {
            "object": "event",
            "type": "customer.subscription.updated",
            "livemode": False,
            "id": f"evt_{number}",
            "data": {"object": {"id": "sub_1", "object": "subscription"}},
        }
        data = json.dumps(event).encode()
        t = int(time.time())
        sig = hmac.new(
            b"whsec_fixture", str(t).encode() + b"." + data, hashlib.sha256
        ).hexdigest()
        r = self.client.post(
            "/webhook",
            base_url=BASE,
            data=data,
            headers={"Stripe-Signature": f"t={t},v1=" + ("bad" if bad else sig)},
        )
        self.assertEqual(r.status_code, 400 if bad else 204)

    def test_stripe_confirmation_replay_and_cancellation(self):
        self.checkout()
        key = self.link(self.client)
        self.hook(1, bad=True)
        self.assertFalse(self.api(key)["active"])
        self.hook(1)
        self.hook(1)
        self.billing.subscriptions.retrieve.assert_called_once()
        self.assertEqual(self.api(key)["remaining"], 3500)
        self.billing.billing_portal.sessions.create.return_value = Mock(
            url="https://billing.stripe.com/test"
        )
        self.action(self.client, "portal", 303)
        self.action(self.client, "checkout", 409, option="premium-year")
        self.sub["status"] = "canceled"
        self.hook(2)
        self.hook(1)
        self.api(key, "chat", 402, **CHAT)

    def test_price_mismatch(self):
        self.checkout()
        self.hook(1)
        key = self.link(self.client)
        self.sub["items"]["data"][0]["price"]["unit_amount"] = 1
        self.hook(2)
        self.assertFalse(self.api(key)["active"])
        self.sub["items"]["data"][0]["price"]["unit_amount"] = 1499000
        self.billing.subscriptions.retrieve.return_value = (
            stripe.Subscription.construct_from(self.sub, "fake")
        )
        self.action(self.client, "reconcile", 403, target=uid("user"))
        self.action(self.login("admin"), "reconcile", target=uid("user"))
        self.assertTrue(self.api(key)["active"])

    def test_voice_leases(self):
        self.checkout()
        self.hook(1)
        key = self.link(self.client)
        now = L.instant()
        with (
            patch("service.ledger.instant", return_value=now) as clock,
            patch("service.portal.negotiate", return_value="ok"),
        ):
            data = {"sdp": "v=0\r\nm=audio 1\r\nm=application 2", "consent": True}
            call = self.api(key, "live", **data)["call"]
            self.api(key, "live", 409, **data)
            self.api(key, "duration", call=call, action="start")
            clock.return_value += 15
            self.api(key, "duration", call=call, action="renew")
            self.assertEqual(self.api(key)["seconds"], 3555)
            self.api(key, "duration", call=call, action="end")
            self.api(key, "duration", call=call, action="end")
            self.assertEqual(self.api(key)["seconds"], 3585)

    def test_restore_preserves_activity_invalidates_sessions(self):
        key = self.link(self.client)
        self.action(self.client, "trial")
        with self.store.transaction() as db:
            L.reserve(db, uid("user"), credits=1)
        backup = self.db.with_suffix(".bak")
        restored = self.db.with_suffix(".new")
        recovery.copy(self.db, backup)
        recovery.copy(backup, restored, True)
        with self.assertRaises(FileExistsError):
            recovery.copy(backup, restored, True)
        with L.Store(restored).transaction() as db:
            self.assertEqual(L.summary(db, uid("user"))["remaining"], 3)
            self.assertEqual(L.user(db, uid("user"))["generation"], 1)
            with self.assertRaises(L.Refused):
                L.identify(db, key)

    def test_leap_year_anniversary(self):
        def epoch(d):
            return int(datetime.fromisoformat(d + "T10:00:00+00:00").timestamp())

        self.assertEqual(
            L.cycle(epoch("2024-01-31"), epoch("2024-02-29")),
            (epoch("2024-02-29"), epoch("2024-03-31")),
        )

    def test_signed_oidc_with_fictional_identity_provider(self):
        from joserfc import jwt
        from joserfc.jwk import RSAKey

        key = RSAKey.generate_key(2048, parameters={"kid": "test"})
        sso = self.app.sso
        metadata = {
            "issuer": ISSUER,
            "authorization_endpoint": ISSUER + "/auth",
            "token_endpoint": ISSUER + "/token",
            "jwks_uri": ISSUER + "/keys",
            "id_token_signing_alg_values_supported": ["RS256"],
        }
        with (
            patch.object(sso, "load_server_metadata", return_value=metadata),
            patch.object(
                sso,
                "fetch_jwk_set",
                return_value={"keys": [key.as_dict(private=False)]},
            ),
        ):
            for extra in [
                {},
                {"aud": "other"},
                {"nonce": "other"},
                {"iss": "https://other.test"},
                {"exp": 1},
            ]:
                c = self.app.test_client()
                query = parse_qs(
                    urlparse(c.get("/login", base_url=BASE).location).query
                )
                now = int(time.time())
                claims = {
                    "iss": ISSUER,
                    "sub": "fictional",
                    "aud": "test",
                    "iat": now,
                    "exp": now + 300,
                    "nonce": query["nonce"][0],
                }
                claims.update(extra)
                token = jwt.encode({"alg": "RS256", "kid": "test"}, claims, key)
                with patch.object(
                    sso,
                    "fetch_access_token",
                    return_value={"id_token": token, "access_token": "x"},
                ) as exchange:
                    r = c.get(
                        "/callback",
                        base_url=BASE,
                        query_string={"code": "fixture", "state": query["state"][0]},
                    )
                    self.assertTrue(exchange.call_args.kwargs["code_verifier"])
                    self.assertEqual(r.status_code, 403 if extra else 302)
                    if not extra:
                        self.assertIn(uid("fictional"), c.get("/", base_url=BASE).text)

    def test_no_checkout_or_trial_by_default(self):
        options = {
            k: v
            for k, v in self.options.items()
            if k
            not in (
                "PAYMENTS",
                "STRIPE_KEY",
                "PRICES",
                "TRIAL_CREDITS",
                "TRIAL_DAYS",
                "AI_KEY",
                "LIVE_KEY",
                "COSTS",
            )
        }
        self.app = portal.create(options)
        self.app.config.update(TESTING=True, SERVER_NAME="portal.test")
        c = self.client = self.login("default")
        self.action(c, "checkout", 403, option="premium-year")
        self.action(c, "trial", 403)
        self.assertFalse(self.api(self.link(c))["enabled"])

    def test_bad_backup_and_disconnect(self):
        key = self.link(self.client)
        self.api(key, "disconnect")
        self.api(key, status=401)
        bad = self.db.with_suffix(".bad")
        bad.write_bytes(b"corrupt")
        target = self.db.with_suffix(".copy")
        import sqlite3

        with self.assertRaises(sqlite3.DatabaseError):
            recovery.copy(bad, target, True)
        self.assertFalse(target.exists())
