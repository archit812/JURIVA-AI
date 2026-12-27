# Phase 8 desktop verification

Open a case and select **Practice**. Use fictional matters when testing.

## Court and filing

- Record a hearing once under **Case file → Hearings**. Confirm the proposed listing and optional fee. Saving creates no outbound message. Review the update from the saved outcome.
- For status, open **Edit case** and review the eCourts result. Complete any court verification yourself. For cause lists, choose a document, paste text or monitor a supported direct PDF. Match the case number or CNR, enter the list date and verify the proposed change. Check spelling, spacing, OCR and date manually. Silence cannot establish that a case is absent.
- Monitoring checks the URL every 30 minutes while the personal Mac workspace is open and unlocked. Order downloads and monitoring accept public HTTPS PDFs up to 25 MB on sci.gov.in, ecourts.gov.in, delhihighcourt.nic.in, bombayhighcourt.nic.in and hcmadras.tn.gov.in and their subdomains. Redirects and authenticated downloads require manual import. Restored copies start with monitoring and Calendar disabled.
- Enter closure dates under **Court holidays**. The calculation stores the period, starting-day choice, closure assumptions and proposed result. Verify the applicable court rules independently.
- Calendar is opt-in and one-way. The default Mac calendar receives generic entries for future hearings, appointments and dated tasks. Untimed items start at 09:00 local time. Entries include a 30-minute alarm. Review calendar sharing and notifications before enabling. Refresh after changing permissions. Disable sync before deleting an account. Juriva cannot remove entries after losing access.
- Check selected PDFs against the size limit you enter, duplicate names, readability and the manual checklist. Prepare the numbered bundle separately. Review and submit through the court’s filing service yourself.

## Clients

Review possible conflicts in **Clients** using linked IDs, names, phones and email. Excluded cases stay out of matches. Log communications after confirming what actually happened. Mail and WhatsApp handoffs create drafts. Provider-based hearing updates use the separate reviewed delivery action.

The client portal is an offline exchange. Save the HTML page, share it with the intended client and provide the access key through a different channel. The client opens it in a browser with Web Crypto enabled, reviews the content and returns an encrypted text file. Each direction supports one PDF, JPEG, PNG or text attachment up to 5 MB. Review the response, verify the sender independently and treat attachments as untrusted. Only the first accepted reply is imported per request in that case. Closing a request cannot revoke a shared file. Someone with both the key and page can reply. This workflow provides neither identity verification nor digital signatures. Full case copies may contain open request keys.

## Billing

Review timer minutes, rates and costs before invoicing. GST is calculated on the selected subtotal with the supplied percentage. Split taxes round each component to the nearest paise. Check party details, rates, invoice numbering and tax treatment before use. Use separate invoices for different tax rates. Reports show billed value excluding tax less logged expenses, without overhead. Client totals group non-private cases by normalized client name. Check for namesakes and restored copies.

For optional Razorpay reconciliation the merchant must have a captured INR payment with `notes.invoice_id` equal to the Juriva invoice reference displayed in the payment form. Supply the live merchant key and secret for that lookup only. The app makes a read-only payment lookup and checks amount, ID, currency, status, refund amount and invoice reference before saving. It does not initiate charges or track later refunds automatically. Manual bank, cash and retainer entries remain available.

## Verification scope

- Run `python3 -B serve.py`, then `node tests/hearing-outcome.cjs`, `node tests/phase8-practice.cjs` and `node tests/phase8-integrations.cjs`. The integration suite simulates desktop commands, blocks external requests and checks four window widths. The portal test opens a downloaded file in a separate browser context and checks incorrect keys, altered replies and cross-request replay.
- Rust tests cover vault writes and restoration, billing invariants, payment matching, URL restrictions, portal rendering and delivery controls. Python tests cover the local service. The smoke-test Mac build uses disposable accounts, temporary storage and a loopback inbox. The native test verifies one delivery, duplicate prevention, a partial payment, encrypted page export, PDF output and account isolation.
- Live sign-off still requires an authorized court result and PDF, Mac Calendar permission and observed alarm delivery, a configured external mail sender, WhatsApp on the Mac and a matching merchant transaction. No external message, calendar edit, filing or charge is needed to run the isolated tests.
