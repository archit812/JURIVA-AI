# Phase 12 · Commercial launch and enterprise readiness

**0.8.0 development milestone. Production approval remains open.** No service was deployed, customer charged, external email sent or release published. See [managed service setup](service/README.md) and the [local activity baseline](Phase%2012A%20verification.md).

## Verification results

| Area | Verified in this checkout |
| --- | --- |
| Rust | 48 tests passed. Clippy passed with warnings denied. Tests cover account and origin binding, ciphertext storage, access after logout, changed update version and origin, vault restore and isolation. |
| Python | 20 existing and release tests plus 17 service tests passed. Ruff passed on the new service and release code. The loopback test launches the real Waitress entry point with a temporary database. |
| Browser | 12 Chromium suites passed. Plans and linking, update consent and retry, live voice, law library, phone sync, portable brief, desk, hearing home, commands, case chat, zoom, source reader and updates are covered. The Live suite uses synthetic audio with local WebRTC peers. |
| Native Mac | Isolated smoke build passed with fictional accounts and a loopback inbox. Verified backup and device revocation, restored source highlights, document and exhibit export, invoices, case isolation, SQLite integrity and activity totals. The normal debug app built and passed bundle metadata, executable comparison, resource and Python import checks. |
| Dependencies | npm audit, pip-audit on pinned service requirements and cargo audit reported no known vulnerabilities at check time. Updated withdrawn transitive field-offset 0.3.6 to 0.3.8 and rescanned. Python requirements passed pip check. Windows MSVC dependencies resolved. |
| Provider simulations | Authlib processed signed local identity tokens and rejected wrong audience, nonce, issuer and expiry. Stripe SDK checked locally signed events. Tests simulated provider prices, checkout sessions, subscription retrieval and AI responses. No real customer or provider tenant was used. |

## Critical scenarios

- **Lost device.** Pair a fictional device, approve selected material, revoke the pairing and try the old link. Confirm a backup cannot recreate the pairing. Revoke portal credentials separately and check a request still in flight. These paths passed separately. Physical device loss, remote disk erasure and managed laptop controls require field review.
- **Interrupted sync.** The local relay test interrupted upload, retained offline work, retried without duplicate import and confirmed revocation. Native case backup tests checked restore and rollback. The portal ledger test restored usage to a fresh database, invalidated former sessions and rejected corrupt input and overwrite attempts. A full off-site restore drill with an actual firm remains open.
- **Failed update.** A throwaway key signed a fictional package. The native Tauri verifier accepted the fixture and rejected changed bytes, mismatched signed version and downgrade. Chromium simulated cancellation and failed installation, then successfully checked again. No OS installer ran. Power loss during replacement, rollback and preservation of a real installed vault still require signed installation tests.
- **Allowance integrity.** Twelve simultaneous spend attempts against two available uses produced two grants. A failed provider call returned reserved credits. Trial expiry and replay, shared firm seats, disabled accounts, payment replay and price mismatch passed. Suspended or expired managed access leaves local vault operations independent. The local activity log and subscription allowance have different periods.
- **Voice.** The service reserves connected time in short leases, including mute. The desktop closes the call if renewal fails. Unexpected disconnects may consume the unused portion of a lease. A direct WebRTC peer is outside the service's control after negotiation. Live payment mode disables managed voice pending provider-side cutoff, metering and reconciliation.
- **Jurisdictions.** Research → Indian courts → Web research includes US federal and England & Wales selectors. Each has official source links and a working research memo saved to the selected case's Drafts. These are previews. Existing India coverage remains the default. No jurisdiction-specific pleading or foreign-law advice is approved.

## Release rehearsal

Use separate clean, native signing hosts with the matching architecture. Install the locked packages, use a fresh absolute `CARGO_TARGET_DIR` and inject secrets through the build host. Compile with `JURIVA_UPDATE_URL` pointing to a static HTTPS path ending in `/latest.json`, the matching Tauri public key in `JURIVA_UPDATE_PUBLIC_KEY` and private signing material in `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Set the managed origin only for the appropriate organisation. A standard unconfigured build has no update feed. Configured builds check after sign-in and allow manual rechecks in Plans & usage. Installation requires confirmation and the same version on a second check. The feed and package must share an origin without redirects.

Run `python scripts/release.py` only on an authorised signing host. The script can submit a DMG for Apple notarisation and contact a Windows timestamp service. It writes local manifest fragments without publishing them. This review ran configuration tests only.

1. On macOS provide a Developer ID identity, Apple team, account and app-specific password using the Apple variables in the script, plus `JURIVA_NOTARY_PROFILE`. Verify signature, notarisation, stapling and Gatekeeper on a clean Mac.
2. On Windows provide `JURIVA_WINDOWS_THUMBPRINT` and `JURIVA_TIMESTAMP_URL`. Confirm trusted, timestamped signatures for both the executable and NSIS installer. Test clean install, upgrade, repair and uninstall on Windows.
3. Use a private staging origin with a previously signed build, merge matching version fragments under one platforms map and stage each corresponding artifact. Verify successful and interrupted updates, offline restart, downgrade refusal, retained case attachments, rollback and fresh backups before public promotion.

## Outstanding launch approvals

- Validate the chosen Stripe integration with a merchant test tenant, configure the actual OIDC issuer, test a privately hosted installation and approve final pricing, firm agreements, trial terms, credit costs, metering and dispute handling. Review limits, concurrency and support response times under load.
- Commission independent security testing of vault and device boundaries, desktop IPC, support and administrator permissions, account recovery, identity and payment callbacks, and the signing pipeline. Retest findings. Dependency scans and internal tests cover only part of this work.
- Have privacy and regulatory reviewers assess the data flow from local accounts to optional managed AI, billing, identity and support processors. Approve notice and consent, retention and deletion, export and access procedures, incident handling, residency, professional confidentiality and backup custody. Obtain local counsel sign-off for each additional jurisdiction and its sources and templates.
- Record the owners, evidence, recovery time and recovery point from a supervised restore exercise. Require signed Windows and Mac installation results and independent approvals before describing the product as ready for client matters.
