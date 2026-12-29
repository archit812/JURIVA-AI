"""Hosted checkout. Browser redirects never grant access."""

import secrets

import stripe

from .ledger import PLANS, Refused, instant, log, owner, require


class Billing:
    def __init__(self, options):
        self.origin = options["ORIGIN"]
        self.secret = options.get("WEBHOOK_SECRET")
        self.prices = options.get("PRICES", {})
        self.live = options.get("PAYMENTS") == "live"
        key = options.get("STRIPE_KEY", "")
        self.client = None
        if key:
            require(
                key.startswith("sk_live_" if self.live else "sk_test_") and self.secret
            )
            self.client = stripe.StripeClient(
                key, http_client=stripe.RequestsClient(timeout=8)
            ).v1
        self.enabled = bool(
            self.client and options.get("PAYMENTS") in ("test", "live") and self.prices
        )
        require(len(set(self.prices.values())) == len(self.prices))
        for key in self.prices:
            require(key in {p + "-" + t for p in PLANS for t in ("month", "year")})

    @staticmethod
    def validate_price(price, option):
        tier, interval = option.split("-")
        credits, monthly = PLANS[tier]
        require(
            price.currency == "inr"
            and price.unit_amount == monthly * (1000 if interval == "year" else 100)
            and price.recurring.interval == interval
            and price.recurring.interval_count == 1
        )
        return tier, credits

    def checkout(self, db, uid, option):
        require(self.enabled and option in self.prices and owner(db, uid) == uid)
        row = db.execute("SELECT * FROM plans WHERE owner=?", (uid,)).fetchone()
        require(
            not row or row["tier"] == "trial" or row["state"] == "canceled",
            "Manage the existing plan first.",
            409,
        )
        price = self.prices[option]
        old = db.execute("SELECT * FROM checkout WHERE owner=?", (uid,)).fetchone()
        if old and old["expiry"] <= instant():
            # A completed checkout may still be waiting on its subscription webhook.
            session = self.client.checkout.sessions.retrieve(old["session"])
            require(
                session.status == "expired", "Checkout pending reconciliation.", 409
            )
        if old and old["expiry"] > instant():
            require(
                old["price"] == price,
                "Finish the open checkout or wait for it to expire.",
                409,
            )
            return old["url"]
        current = self.client.prices.retrieve(price)
        require(
            current.id == price
            and current.active
            and current.livemode == self.live
            and current.recurring
        )
        self.validate_price(current, option)
        ref = secrets.token_hex(24)
        values = {
            "mode": "subscription",
            "line_items": [{"price": price, "quantity": 1}],
            "success_url": self.origin + "/",
            "cancel_url": self.origin + "/",
            "subscription_data": {"metadata": {"juriva_ref": ref}},
            "expires_at": instant() + 2100,
        }
        if row and row["customer"]:
            values["customer"] = row["customer"]
        result = self.client.checkout.sessions.create(
            values, options={"idempotency_key": ref}
        )
        require(result.url.startswith("https://checkout.stripe.com/"))
        db.execute(
            "INSERT OR REPLACE INTO checkout VALUES(?,?,?,?,?,?)",
            (uid, ref, price, result.expires_at, result.url, result.id),
        )
        log(db, uid, "checkout", option)
        return result.url

    def portal(self, db, uid):
        row = db.execute("SELECT customer FROM plans WHERE owner=?", (uid,)).fetchone()
        require(self.enabled and row and row["customer"])
        url = self.client.billing_portal.sessions.create(
            {"customer": row["customer"], "return_url": self.origin + "/"}
        ).url
        require(url.startswith("https://billing.stripe.com/"))
        return url

    def webhook(self, db, payload, signature):
        require(self.enabled)
        try:
            event = stripe.Webhook.construct_event(payload, signature, self.secret)
        except (ValueError, stripe.SignatureVerificationError, KeyError):
            require(False, "Invalid payment event.", 400)
        require(event.livemode == self.live)
        if not event.type.startswith("customer.subscription."):
            return
        if db.execute("SELECT 1 FROM events WHERE id=?", (event.id,)).fetchone():
            return
        # Re-read current provider state so delayed cancellation or activation
        # events cannot overwrite a newer subscription state.
        self.refresh(db, event.data.object.id, event.id)

    def refresh(self, db, subscription, event_id=None):
        require(self.enabled)
        sub = self.client.subscriptions.retrieve(subscription)
        require(sub.livemode == self.live and sub.id == subscription)
        prior = db.execute(
            "SELECT * FROM plans WHERE subscription=?", (sub.id,)
        ).fetchone()
        pending = db.execute(
            "SELECT * FROM checkout WHERE ref=?",
            (sub.metadata.to_dict().get("juriva_ref"),),
        ).fetchone()
        if not prior and not pending:
            return
        uid = prior["owner"] if prior else pending["owner"]
        if event_id:
            db.execute("INSERT INTO events VALUES(?,?)", (event_id, instant()))
        if prior:
            require(prior["customer"] == sub.customer)
        if sub.status != "active":
            if prior:
                db.execute("UPDATE plans SET state=? WHERE owner=?", (sub.status, uid))
            elif sub.status in ("canceled", "incomplete_expired"):
                db.execute("DELETE FROM checkout WHERE owner=?", (uid,))
            log(db, "stripe", sub.status, uid)
            return
        if prior:
            db.execute("UPDATE plans SET state='review' WHERE owner=?", (uid,))
        try:
            self.activate(db, uid, sub, prior, pending)
        except Refused:
            log(db, "stripe", "review", uid)

    def activate(self, db, uid, sub, prior, pending):
        items = sub["items"].data
        require(len(items) == 1 and items[0].quantity == 1)
        item = items[0]
        price = item.price
        if not prior:
            require(price.id == pending["price"])
        option = next(
            (name for name, value in self.prices.items() if value == price.id), None
        )
        require(option)
        tier, credits = self.validate_price(price, option)
        require(item.current_period_start <= instant() < item.current_period_end)
        db.execute(
            """INSERT INTO plans VALUES(?,?,?,?,?,?,1,?,?,'active')
          ON CONFLICT(owner) DO UPDATE SET tier=excluded.tier,start=excluded.start,expiry=excluded.expiry,
          credits=excluded.credits, seconds=excluded.seconds, seats=1, subscription=excluded.subscription,
          customer=excluded.customer, state='active'""",
            (
                uid,
                tier,
                item.current_period_start,
                item.current_period_end,
                credits,
                3600 if tier == "premium" else 0,
                sub.id,
                sub.customer,
            ),
        )
        db.execute("DELETE FROM checkout WHERE owner=?", (uid,))
        log(db, "stripe", "active", uid)
