"""Authority for one private deployment. Store identifiers and counters, never AI inputs."""

import calendar
import hashlib
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from datetime import UTC, datetime

PLANS = {"starter": (500, 299), "professional": (1500, 799), "premium": (3500, 1499)}


class Refused(Exception):
    def __init__(self, reason, status=403):
        super().__init__(reason)
        self.status = status


def require(ok, reason="Access denied.", status=403):
    if not ok:
        raise Refused(reason, status)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def instant():
    return int(time.time())


def cycle(start, now):
    """UTC subscription anniversaries, anchored even after a short month."""
    anchor = datetime.fromtimestamp(start, UTC)
    current = datetime.fromtimestamp(now, UTC)

    def edge(offset):
        year, m = divmod(current.year * 12 + current.month - 1 + offset, 12)
        day = min(anchor.day, calendar.monthrange(year, m + 1)[1])
        return int(anchor.replace(year=year, month=m + 1, day=day).timestamp())

    return (edge(-1), edge(0)) if now < edge(0) else (edge(0), edge(1))


SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, workspace TEXT NOT NULL, trial INTEGER DEFAULT 0,
 disabled INTEGER NOT NULL DEFAULT 0, generation INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS plans (
 owner TEXT PRIMARY KEY REFERENCES users(id), tier TEXT NOT NULL, start INTEGER NOT NULL,
 expiry INTEGER NOT NULL, credits INTEGER NOT NULL, seconds INTEGER NOT NULL, seats INTEGER NOT NULL,
 subscription TEXT UNIQUE, customer TEXT UNIQUE, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS access (
 key TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, expiry INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spending (
 owner TEXT, period INTEGER, credits INTEGER DEFAULT 0, seconds INTEGER DEFAULT 0,
 PRIMARY KEY(owner,period));
CREATE TABLE IF NOT EXISTS calls (
 id TEXT PRIMARY KEY, user TEXT, owner TEXT, period INTEGER, start INTEGER, until INTEGER);
CREATE TABLE IF NOT EXISTS checkout (
 owner TEXT PRIMARY KEY, ref TEXT UNIQUE, price TEXT, expiry INTEGER, url TEXT, session TEXT);
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, stamp INTEGER);
CREATE TABLE IF NOT EXISTS tickets (
 id INTEGER PRIMARY KEY, user TEXT, created INTEGER, category TEXT, body TEXT, reply TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS audit (stamp INTEGER, actor TEXT, action TEXT, target TEXT);
"""


class Store:
    def __init__(self, path):
        self.path = path
        with closing(sqlite3.connect(path)) as db:
            db.executescript(SCHEMA)

    @contextmanager
    def transaction(self):
        with closing(sqlite3.connect(self.path, timeout=8)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()


def user(db, uid):
    row = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    require(row and not row["disabled"])
    return row


def owner(db, uid):
    return user(db, user(db, uid)["workspace"])["id"]


def issue(db, uid, kind):
    now = instant()
    db.execute(
        "DELETE FROM access WHERE expiry<=? OR (user=? AND kind=?)",
        (now, uid, "code" if kind == "desktop" else kind),
    )
    value = secrets.token_urlsafe(32)
    db.execute(
        "INSERT INTO access VALUES(?,?,?,?)",
        (
            digest(value),
            uid,
            kind,
            now + (300 if kind in ("code", "invite") else 43200),
        ),
    )
    return value


def identify(db, token, kind="desktop"):
    require(isinstance(token, str) and len(token) == 43)
    row = db.execute(
        "SELECT user FROM access WHERE key=? AND kind=? AND expiry>?",
        (digest(token), kind, instant()),
    ).fetchone()
    require(row, "Link this device again.", 401)
    uid = row["user"]
    owner(db, uid)
    return uid


def log(db, actor, action, target):
    db.execute("INSERT INTO audit VALUES(?,?,?,?)", (instant(), actor, action, target))


def summary(db, uid):
    who = owner(db, uid)
    row = db.execute("SELECT * FROM plans WHERE owner=?", (who,)).fetchone()
    now = instant()
    if (
        not row
        or row["state"] not in ("active", "trial")
        or not row["start"] <= now < row["expiry"]
    ):
        return {"active": False, "owner": who, "tier": row["tier"] if row else "none"}
    start, end = cycle(row["start"], now)
    spent = db.execute(
        "SELECT * FROM spending WHERE owner=? AND period=?", (who, start)
    ).fetchone()
    return {
        "active": True,
        "owner": who,
        "tier": row["tier"],
        "state": row["state"],
        "period": start,
        "reset": min(row["expiry"], end),
        "expiry": row["expiry"],
        "seats": row["seats"],
        "limit": row["credits"],
        "voiceLimit": row["seconds"],
        "remaining": max(0, row["credits"] - (spent["credits"] if spent else 0)),
        "seconds": max(0, row["seconds"] - (spent["seconds"] if spent else 0)),
    }


def trial(db, uid, days, credits):
    member = user(db, uid)
    require(
        0 < days <= 30
        and 0 < credits <= 3500
        and member["workspace"] == uid
        and not member["trial"]
    )
    require(not db.execute("SELECT 1 FROM plans WHERE owner=?", (uid,)).fetchone())
    db.execute("UPDATE users SET trial=1 WHERE id=?", (uid,))
    now = instant()
    db.execute(
        "INSERT INTO plans VALUES(?,?,?,?,?,0,1,NULL,NULL,'trial')",
        (uid, "trial", now, now + days * 86400, credits),
    )
    log(db, uid, "trial", uid)


def manage(db, actor, action, target, seats=0, credits=0, days=0):
    require(db.execute("SELECT 1 FROM users WHERE id=?", (target,)).fetchone())
    if action in ("disable", "enable", "revoke"):
        require(actor != target or action == "revoke")
        if action != "revoke":
            db.execute(
                "UPDATE users SET disabled=? WHERE id=?",
                (int(action == "disable"), target),
            )
        db.execute(
            "UPDATE users SET generation=generation+1 WHERE id=? OR workspace=?",
            (target, target),
        )
        db.execute(
            "DELETE FROM access WHERE user IN (SELECT id FROM users WHERE id=? OR workspace=?)",
            (target, target),
        )
    elif action == "firm":
        require(
            not db.execute("SELECT 1 FROM checkout WHERE owner=?", (target,)).fetchone()
        )
        require(
            1 <= seats <= 500
            and 1 <= credits <= 1000000
            and 1 <= days <= 366
            and owner(db, target) == target
        )
        require(
            not db.execute(
                "SELECT 1 FROM plans WHERE owner=? AND (tier NOT IN ('firm','trial') OR expiry>?)",
                (target, instant()),
            ).fetchone()
        )
        require(
            db.execute(
                "SELECT count(*) FROM users WHERE workspace=?", (target,)
            ).fetchone()[0]
            <= seats
        )
        now = instant()
        db.execute(
            "INSERT OR REPLACE INTO plans VALUES(?,'firm',?,?,?,?,?,NULL,NULL,'active')",
            (target, now, now + days * 86400, credits, 0, seats),
        )
    elif action in ("join", "remove"):
        plan = summary(db, actor)
        require(actor != target and plan["owner"] == actor and plan["tier"] == "firm")
        if action == "join":
            require(plan["active"] and owner(db, target) == target)
            require(
                not db.execute(
                    "SELECT 1 FROM checkout WHERE owner=?", (target,)
                ).fetchone()
            )
            require(
                not db.execute(
                    "SELECT 1 FROM plans WHERE owner=?", (target,)
                ).fetchone()
            )
            require(
                db.execute(
                    "SELECT count(*) FROM users WHERE workspace=?", (actor,)
                ).fetchone()[0]
                < plan["seats"]
            )
        else:
            require(
                db.execute(
                    "SELECT workspace FROM users WHERE id=?", (target,)
                ).fetchone()[0]
                == actor
            )
        db.execute(
            "UPDATE users SET workspace=?,generation=generation+1 WHERE id=?",
            (actor if action == "join" else target, target),
        )
        db.execute("DELETE FROM access WHERE user=?", (target,))
    else:
        raise Refused("Unknown action.")
    log(db, actor, action, target)


def reserve(db, uid, credits=0, seconds=0):
    p = summary(db, uid)
    require(p["active"], "No active subscription.", 402)
    require(
        0 <= credits <= p["remaining"] and 0 <= seconds <= p["seconds"],
        "Allowance exhausted.",
        402,
    )
    key = p["owner"], p["period"]
    db.execute(
        "INSERT INTO spending VALUES(?,?,?,?) ON CONFLICT(owner,period) DO UPDATE SET "
        "credits=credits+excluded.credits, seconds=seconds+excluded.seconds",
        (*key, credits, seconds),
    )
    return key


def voice(db, uid, call, action):
    now = instant()
    db.execute("DELETE FROM calls WHERE until<=?", (now,))
    row = db.execute(
        "SELECT * FROM calls WHERE id=? AND user=?", (call, uid)
    ).fetchone()
    require(isinstance(call, str) and 1 <= len(call) <= 64)
    if action == "offer":
        require(
            not db.execute("SELECT 1 FROM calls WHERE user=?", (uid,)).fetchone(),
            "Call already open.",
            409,
        )
        plan = summary(db, uid)
        require(plan["active"] and plan["seconds"] > 0, "No voice time available.", 402)
        db.execute(
            "INSERT INTO calls VALUES(?,?,?,?,NULL,?)",
            (call, uid, plan["owner"], plan["period"], now + 50),
        )
        return {}
    if not row and action == "end":
        return {}
    require(row)
    if action == "end":
        if row["start"] is not None:
            db.execute(
                "UPDATE spending SET seconds=seconds-? WHERE owner=? AND period=?",
                (row["until"] - now, row["owner"], row["period"]),
            )
        db.execute("DELETE FROM calls WHERE id=?", (call,))
        return {}
    require(
        action in ("start", "renew") and (row["start"] is None) == (action == "start")
    )
    p = summary(db, uid)
    require(p["active"] and p["owner"] == row["owner"] and p["period"] == row["period"])
    baseline = now if action == "start" else row["until"]
    extra = min(p["seconds"], p["reset"] - baseline, now + 30 - baseline)
    require(extra > 0, "No further voice time.", 402)
    reserve(db, uid, seconds=extra)
    db.execute(
        "UPDATE calls SET start=coalesce(start,?),until=? WHERE id=?",
        (now, baseline + extra, call),
    )
    return {"seconds": baseline + extra - now}
