# Juriva managed service

This optional single-site service runs separately from the desktop vault and the Phase 11 device relay. Standard builds continue to use local accounts and the owner service. Enabling managed access does not upload a vault, share a matter or convert an existing local account to a cloud account.

## Private staging

1. Use a dedicated unprivileged OS user, an encrypted local volume with a private directory outside the checkout, Python 3.12 and a TLS reverse proxy on the same host. Run the commands below from the repository root. Keep the service and its database off public file servers.
2. Register the exact HTTPS callback at `<origin>/callback` with the organisation's OpenID Connect provider. Require MFA and restrict access at the provider. Use a separate issuer or deployment per trust boundary. The portal derives account references from issuer and subject. Local vault passwords and authenticator codes stay on the desktop.
3. Inject only the service settings below from a secret manager. Proxy the original Host and Origin without rewriting the request body. Block direct backend access. Rate-limit login, linking, checkout, support and AI. Disable logging of query strings, request bodies, cookies, authorization headers and response content. Allow the signed payment webhook at `/webhook` only when configured.
4. Run as a supervised service on loopback. Use one writable SQLite ledger and one service instance. Avoid network filesystems. Provider calls during checkout and subscription refresh hold a write transaction. Load testing and failure recovery are required before a wider rollout.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r service/requirements.txt
.venv/bin/python -B -m service.portal
```

| Setting | Purpose |
| --- | --- |
| `JURIVA_ORIGIN`, `JURIVA_ISSUER` | HTTPS site origin without a trailing slash and exact trusted issuer |
| `JURIVA_CLIENT_ID`, `JURIVA_CLIENT_SECRET` | Confidential OIDC client |
| `JURIVA_COOKIE_KEY` | Unique high-entropy session secret from at least 32 random bytes |
| `JURIVA_DB`, `JURIVA_PORT` | Absolute database filename in a private directory and optional loopback port, default 8140 |
| `JURIVA_ADMINS` | Comma-separated verified account references. Empty grants no administration rights. Verify the identity independently before assigning access |
| `JURIVA_TRIAL_DAYS`, `JURIVA_TRIAL_CREDITS` | Both required for a one-time, non-renewing trial. Use 1–30 days and 1–3500 credits |
| `JURIVA_AI_KEY`, `JURIVA_COSTS` | Server-side OpenRouter key and JSON object with positive integer costs for chat, plan, write and digest. A multi-step workflow can consume multiple charges |
| `JURIVA_LIVE_KEY` | Optional OpenAI service key for controlled voice tests. Disabled in live payment mode |
| `JURIVA_PAYMENTS`, `JURIVA_STRIPE_KEY`, `JURIVA_WEBHOOK_SECRET`, `JURIVA_PRICES` | Use `test` with an isolated test account, signing secret and JSON mapping of plan and interval to recurring price IDs. Keep production billing disabled pending approval |

Build the desktop with `JURIVA_SERVICE_ORIGIN` equal to the portal origin at compile time. Changing the organisation requires rebuilding and relinking. Open **Plans & usage → Open portal**, sign in, create a five-minute device code and paste it into the app. The encrypted device credential lasts twelve hours. Use **Disconnect** or revoke all desktop links from the portal. Revoke a paired mobile device separately in Juriva. A stolen computer may still hold local data and exports.

Administrators can suspend accounts, revoke workspace sessions, grant finite firm seats and monthly shared credits, resolve tickets and refresh provider subscriptions. The owner occupies a seat. Joining requires an invitation and invalidates prior links. There is no automatic firm billing. Support is visible in the portal. Do not enter client material or secrets in a ticket.

## Billing test checklist

Configure Stripe Checkout, the billing portal and signed `customer.subscription.created`, `updated` and `deleted` events under the customer.subscription prefix. Use recurring INR prices with a single unit and a one-month or one-year interval. Supported keys combine `starter`, `professional` or `premium` with `-month` or `-year`. Amounts are checked before checkout and when granting access. Disable unreviewed discounts, quantity changes, trials, payment methods and plan switches in provider settings. Confirm taxes, receipts and renewal terms with the billing owner.

Verify a completed checkout, abandoned and delayed payment, customer cancellation, past-due state, replay, renewal, wrong amount and retry with an isolated test tenant. A redirect grants nothing. Access depends on retrieved subscription status and dates. Disputes, chargebacks, refunds, orphaned checkouts and usage interrupted by a process failure require operator reconciliation. The current provider integration cannot establish final settlement for every payment method. Reconcile before enabling real charges.

## Backups and recovery

Use a unique destination on encrypted storage for each snapshot. Store a separately protected off-device copy. The ledger includes support text, subscription identifiers, activity counters, checkout links and hashed credentials. SQLite stores these on disk without application-level encryption. Keep backups and credentials under separate access controls.

```sh
python -B -m service.recovery backup /private/live.db /private/snapshot.db
python -B -m service.recovery restore /private/snapshot.db /private/recovered.db
```

Restore in isolation. Reject damaged or incomplete backups. Stop the old process before cutover, rotate the cookie key, reapply changes since the snapshot including suspensions, reconcile usage and payment events, refresh each paid subscription, relink devices and confirm correct access. Restoration invalidates links, invitations and active calls and places paid access under review. Keep the previous database for rollback. This procedure is separate from recovery of encrypted desktop case files. Verify the correct matter, attachment bytes and account before retiring any backup.

The optional document exchange uses a separate service, origin and database. See [document portal setup](../Phase%2013F%20online%20verification.md).
