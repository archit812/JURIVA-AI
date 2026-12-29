"""Private subscription, SSO, support and managed AI service."""

import json
import os
import secrets
from datetime import timedelta
from urllib.parse import urlsplit

import stripe
from authlib.integrations.base_client.errors import OAuthError
from authlib.integrations.flask_client import OAuth
from flask import Flask, abort, jsonify, redirect, render_template, request, session
from joserfc.errors import JoseError
from waitress import serve

from agent_api import agent_payload
from chat_api import MODEL, chat_payload, complete
from live_api import audio_offer, negotiate

from . import ledger as L
from .payments import Billing


def settings():
    opts = {k[7:]: v for k, v in os.environ.items() if k.startswith("JURIVA_")}
    for key in ("PRICES", "COSTS"):
        opts[key] = json.loads(opts.get(key, "{}"))
    for key in ("TRIAL_DAYS", "TRIAL_CREDITS"):
        opts[key] = int(opts.get(key, 0))
    opts["ADMINS"] = opts.get("ADMINS", "").split(",")
    return opts


def create(opts):
    origin, issuer = opts["ORIGIN"], opts["ISSUER"]
    for url in (origin, issuer):
        parts = urlsplit(url)
        L.require(
            parts.scheme == "https"
            and parts.hostname
            and not parts.username
            and not parts.password
            and not parts.query
            and not parts.fragment
        )
    L.require(not urlsplit(origin).path and len(opts["COOKIE_KEY"]) >= 32)
    app = Flask(__name__, static_folder=None)
    app.config.update(
        SECRET_KEY=opts["COOKIE_KEY"],
        SESSION_COOKIE_SECURE=True,
        SESSION_COOKIE_NAME="__Host-juriva",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_REFRESH_EACH_REQUEST=False,
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
        MAX_CONTENT_LENGTH=900000,
        TRUSTED_HOSTS=[urlsplit(origin).hostname],
    )
    store = app.store = L.Store(opts["DB"])
    billing = app.billing = Billing(opts)
    live_key = opts.get("LIVE_KEY") if not billing.live else None
    costs = opts.get("COSTS", {})
    L.require(
        not costs
        or (
            set(costs) == {"chat", "plan", "write", "digest"}
            and all(type(v) is int and 0 < v <= 3500 for v in costs.values())
        )
    )
    client = app.sso = OAuth(app).register(
        "firm",
        client_id=opts["CLIENT_ID"],
        client_secret=opts["CLIENT_SECRET"],
        server_metadata_url=issuer.rstrip("/") + "/.well-known/openid-configuration",
        client_kwargs={"scope": "openid", "code_challenge_method": "S256"},
    )

    @app.after_request
    def headers(response):
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "Referrer-Policy": "no-referrer",
                "X-Content-Type-Options": "nosniff",
                "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
            }
        )
        return response

    @app.errorhandler(L.Refused)
    def refused(exc):
        if request.endpoint == "home" and exc.status == 403:
            session.clear()
            return render_template("portal.html"), 403
        return jsonify(error=str(exc)), exc.status

    @app.errorhandler(stripe.StripeError)
    def payment_failed(_):
        return jsonify(error="Payment provider unavailable."), 502

    @app.route("/login")
    def login():
        return client.authorize_redirect(origin + "/callback")

    @app.route("/callback")
    def callback():
        try:
            # Authlib checks OAuth state, PKCE, ID token signature, audience, nonce and expiry.
            token = client.authorize_access_token()
            profile = token.get("userinfo") or {}
            sub = profile.get("sub")
            L.require(
                token.get("id_token")
                and profile.get("iss") == issuer
                and isinstance(sub, str)
                and 0 < len(sub) <= 255
            )
        except (OAuthError, JoseError, ValueError, KeyError):
            abort(403)
        uid = L.digest(issuer + "\0" + sub)
        with store.transaction() as db:
            db.execute(
                "INSERT OR IGNORE INTO users(id,workspace) VALUES(?,?)", (uid, uid)
            )
            member = L.user(db, uid)
            session.clear()
            session.update(
                uid=uid, generation=member["generation"], csrf=secrets.token_urlsafe(24)
            )
            session.permanent = True
        return redirect("/")

    def authenticated(db):
        uid = session.get("uid")
        L.require(uid and L.user(db, uid)["generation"] == session.get("generation"))
        return uid

    @app.route("/")
    def home(code=None, invite=None):
        if not session.get("uid"):
            return render_template("portal.html")
        with store.transaction() as db:
            uid = authenticated(db)
            admin = uid in opts["ADMINS"]
            plan = L.summary(db, uid)
            mine = db.execute(
                "SELECT customer,state FROM plans WHERE owner=?", (uid,)
            ).fetchone()
            tickets = db.execute(
                "SELECT * FROM tickets WHERE user=? OR ? ORDER BY id DESC LIMIT 100",
                (uid, admin),
            ).fetchall()
            members = db.execute(
                "SELECT users.*,plans.subscription,plans.state FROM users LEFT JOIN plans ON owner=users.id WHERE workspace=? OR ? ORDER BY users.id",
                (uid, admin),
            ).fetchall()
            audit = (
                db.execute(
                    "SELECT * FROM audit ORDER BY rowid DESC LIMIT 25"
                ).fetchall()
                if admin
                else []
            )
            return render_template(
                "portal.html",
                uid=uid,
                admin=admin,
                plan=plan,
                code=code,
                invite=invite,
                trial=not mine
                and plan["owner"] == uid
                and opts.get("TRIAL_DAYS")
                and opts.get("TRIAL_CREDITS"),
                days=opts.get("TRIAL_DAYS"),
                offers=billing.prices
                if billing.enabled
                and plan["owner"] == uid
                and (not mine or mine["state"] in ("trial", "canceled"))
                else {},
                live=billing.live,
                payments=billing.enabled,
                manage=mine and mine["customer"] and billing.enabled,
                members=members,
                tickets=tickets,
                audit=audit,
            )

    @app.post("/action")
    def action():
        L.require(
            request.headers.get("Origin") == origin
            and session.get("csrf")
            and secrets.compare_digest(
                request.form.get("csrf", "").encode(), session["csrf"].encode()
            )
        )
        form = request.form
        op = form.get("op")
        if op == "logout":
            with store.transaction() as db:
                db.execute(
                    "UPDATE users SET generation=generation+1 WHERE id=? AND generation=?",
                    (session.get("uid"), session.get("generation")),
                )
            session.clear()
            return redirect("/")
        code = invite = None
        with store.transaction() as db:
            uid = authenticated(db)
            target = form.get("target")
            if op == "code":
                code = L.issue(db, uid, "code")
            elif op == "trial":
                L.trial(
                    db, uid, opts.get("TRIAL_DAYS", 0), opts.get("TRIAL_CREDITS", 0)
                )
            elif op in ("checkout", "portal"):
                dest = (
                    billing.checkout(db, uid, form.get("option"))
                    if op == "checkout"
                    else billing.portal(db, uid)
                )
                return redirect(dest, 303)
            elif op == "support":
                body = form.get("body", "").strip()
                category = form.get("category")
                L.require(
                    0 < len(body) <= 1200
                    and category in ("Billing", "Access", "Technical")
                )
                db.execute(
                    "INSERT INTO tickets(user,created,category,body) VALUES(?,?,?,?)",
                    (uid, L.instant(), category, body),
                )
            elif op == "invite":
                plan = L.summary(db, uid)
                L.require(
                    plan["owner"] == uid and plan["tier"] == "firm" and plan["active"]
                )
                invite = L.issue(db, uid, "invite")
            elif op == "join":
                key = form.get("invite", "")
                who = L.identify(db, key, "invite")
                L.manage(db, who, "join", uid)
                db.execute("DELETE FROM access WHERE key=?", (L.digest(key),))
                session.clear()
            elif op == "remove":
                L.manage(db, uid, op, target)
            elif op == "unlink":
                db.execute("DELETE FROM access WHERE user=?", (uid,))
                L.log(db, uid, op, uid)
            else:
                L.require(uid in opts["ADMINS"])
                if op == "reconcile":
                    row = db.execute(
                        "SELECT subscription FROM plans WHERE owner=?", (target,)
                    ).fetchone()
                    L.require(row and row["subscription"])
                    billing.refresh(db, row["subscription"])
                    L.log(db, uid, op, target)
                elif op == "reply":
                    reply = form.get("reply", "").strip()
                    L.require(
                        0 < len(reply) <= 1200
                        and db.execute(
                            "UPDATE tickets SET reply=? WHERE id=? AND reply=''",
                            (reply, target),
                        ).rowcount
                        == 1
                    )
                    L.log(db, uid, op, target)
                else:
                    L.require(op in ("firm", "revoke", "disable", "enable"))
                    L.manage(
                        db,
                        uid,
                        op,
                        target,
                        *(
                            form.get(k, 0, type=int)
                            for k in ("seats", "credits", "days")
                        ),
                    )
        return home(code, invite) if code or invite else redirect("/", 303)

    @app.post("/webhook")
    def webhook():
        with store.transaction() as db:
            billing.webhook(
                db, request.get_data(), request.headers.get("Stripe-Signature", "")
            )
        return "", 204

    @app.post("/link")
    def link():
        value = request.get_json()
        L.require(isinstance(value, dict))
        with store.transaction() as db:
            uid = L.identify(db, value.get("code"), "code")
            return jsonify(token=L.issue(db, uid, "desktop"))

    @app.post("/desktop/<op>")
    def desktop(op):
        auth = request.headers.get("Authorization", "")
        L.require(auth.startswith("Bearer "))
        token = auth[7:]
        data = request.get_json()
        L.require(isinstance(data, dict))
        with store.transaction() as db:
            uid = L.identify(db, token)
            p = L.summary(db, uid)
            if op == "disconnect":
                db.execute("DELETE FROM access WHERE key=?", (L.digest(token),))
                return jsonify(disconnected=True)
            if op == "status":
                p.pop("owner")
                return jsonify(
                    **p,
                    costs=costs,
                    enabled=bool(costs and opts.get("AI_KEY") and p["active"]),
                    model=MODEL,
                )
            if op == "live-status":
                return jsonify(enabled=bool(live_key and p.get("seconds")))
            if op == "duration":
                L.require(data.get("action") in ("start", "renew", "end"))
                return jsonify(L.voice(db, uid, data.get("call"), data.get("action")))
            if op == "live":
                L.require(
                    live_key
                    and data.get("consent") is True
                    and audio_offer(data.get("sdp"))
                )
                call = secrets.token_urlsafe(24)
                L.voice(db, uid, call, "offer")
            else:
                L.require(op in ("chat", "agent") and costs and opts.get("AI_KEY"))
                try:
                    stage = data["stage"] if op == "agent" else None
                    payload = agent_payload(data) if stage else chat_payload(data)
                    cost = costs[stage or "chat"]
                except (
                    TypeError,
                    AttributeError,
                    KeyError,
                    ValueError,
                    RecursionError,
                ):
                    abort(400)
                key = L.reserve(db, uid, credits=cost)
        try:
            if op == "live":
                result = {"sdp": negotiate(data["sdp"], live_key), "call": call}
            else:
                result = complete(payload, MODEL, opts["AI_KEY"], stage)
        except Exception:  # noqa: BLE001 - refund any failed provider call without logging its data
            with store.transaction() as db:
                if op == "live":
                    L.voice(db, uid, call, "end")
                else:
                    db.execute(
                        "UPDATE spending SET credits=credits-? WHERE owner=? AND period=?",
                        (cost, *key),
                    )
            return jsonify(error="Provider unavailable."), 502
        with store.transaction() as db:
            L.require(L.identify(db, token) == uid)
        return jsonify(result)

    return app


if __name__ == "__main__":
    os.umask(0o077)
    serve(
        create(settings()),
        host="127.0.0.1",
        port=int(os.getenv("JURIVA_PORT", "8140")),
        threads=8,
    )
