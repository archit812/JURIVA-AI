# JURIVA AI

## Juriva desktop · 0.7.2

Quit any older Juriva app before opening this Apple Silicon build. It uses the same local macOS account vault as 0.4, 0.5 and 0.6. The new case sections are optional, so existing folders can be opened without reimporting them. Pre-account cases require an explicit import.

### Cases by hearing date

The desktop workspace opens with active cases sorted by hearing date, time and case name. Undated cases remain visible at the end. The seven-day strip highlights today and marks days with scheduled hearings. Choose a date to narrow the list and select it again to clear that date. The arrows move by one week. Open **Court diary** for hearings and deadlines together.

Use **Filters** for stage, client, matter type, case lead, team and scope. The selected week, date and filters stay in memory when you open a case and come back. Use the card menu to open case chat, hearings, documents or drafting and to pin or unpin the case. The Library shortcuts omit archived and private cases. **Refresh** reloads local records. It does not contact eCourts.

### Contract review and legal translation

Open an active case and choose **Documents → Contract review** or **Documents → Legal translation**. You can also start in **All tools** and choose a case. Work with fictional material during testing. Use **Save progress** before leaving. Each tool keeps one saved review per case. The review contains a text snapshot and does not follow later edits to the source. Full case copies include both reviews.

- For a contract, choose the contract type, side and minimum notice period. Inspect the English and Hindi keyword checks in **Overview and clause index**. Save notice preferences and up to 15 custom phrase checks per playbook. Use **Review the agreement with AI** only after inspecting the full extracted text and confirming permission to send it. Click **Review** beside any paragraph to add it to the queue. Switching sides keeps decisions separate.
- For optional AI assistance, expand **Ask AI** on a finding. Inspect the request before sending. A paragraph review includes that paragraph, the playbook, represented party and notice preference. A possible omission sends the topic instead of document text. Scores apply only to the selected material. **Preview in editor** leaves wording unconfirmed until you choose **Use revision** or **Add clause**.
- For supported DOCX attachments, **Tracked Word** and **Clean Word** use the original package. Both retain metadata, headers and other package contents. Inspect the copy before sharing. The original attachment must still match the review. Use **Save as new draft** for revised text. For unsupported Word files, choose the text-only option on Mac or paste verified text.
- For translation, choose a language and direction. Add optional glossary pairs, one per line, using `original = translation`. Edit manually or explicitly approve sending blank paragraphs' source text and the matching terms to the configured AI service. Stop prevents subsequent requests. It cannot recall a request already submitted. Review every difference before acknowledging it. Enter the reviewer name and export **Bilingual Word** for paired paragraphs. **Bilingual PDF** opens the print dialog. Choose **Translated Word** for a single-language copy. Supported DOCX files keep their metadata and untranslated headers and footers. Check those before sharing. The 12 languages work in either direction with English. Only simulated AI responses have been tested for this release.
- In **Drafting Studio**, use the files pane to insert references. Choose a numbered list to set its starting number. Open **Export → Reviewer & sign-off** to assign a draft, request revisions and approve a specific version. Check warnings against the originals. Studio names are self-reported. For authenticated decisions use a shared firm folder on this Mac. Working copies can be exported before approval.

See [Phase 13C verification](Phase%2013C%20verification.md) for the current limits.

### Workspace search

Choose **Search** in the desktop sidebar or press **⌘K** on Mac or **Ctrl K** on Windows. Type a client, case number, court, conversation title, filename, draft title or research citation. A case number or CNR also finds that case’s chats, documents, drafts and saved research. Use the arrow keys and Enter to open a result. Escape closes the search. Case results follow hearing order. The search bar within a case still filters that case.

The picker omits archived cases, cases excluded from global search, private notes and file contents. Unnamed conversations use the latest question as a label. General conversations open without attaching a case. Search terms stay in memory. The app remembers the sidebar’s collapsed state on this device. In compact layouts, the active case appears above your work. Select its name to return to the case overview.

### Recovery and conversations

- Archiving removes a case from the active diary, tasks and reminders. Open the archived case in your personal Mac workspace and choose **Save offline copy** for a password-protected case file. Juriva does not issue hosted client upload links yet.
- Choose **Delete case** and confirm. From **Archived → Recently deleted**, recover a case before the displayed expiry. Recovery preserves the active or archived state. Access expires after 30 days and Juriva clears expired records on the next check. Backups and exports you already made are separate.
- **General chat** sends your question to the configured AI service without attaching a case. Optionally include the last three exchanges in that conversation. Open **Chat** inside a case for case-specific context. Create, rename and switch conversations in either view. Unsent prompts are kept in memory while you switch. Saved case conversations travel with their case. General chat and recently deleted cases are excluded from new case backups.

### Case management

1. Choose **New case**. Add the client, court, case type, number or CNR, next hearing and initial documents. If Juriva finds a matching CNR or a matching number and court, it offers the saved case. Enter details manually or use **Look up on eCourts**. Complete the search and CAPTCHA on the official site in a separate Mac window. Click **Review result**, check the extracted fields against the order, then apply the selected fields. You can also paste case status text. The review shows existing values that would change. Applying a changed date clears the previous time. Recheck the courtroom and time before saving. There is no background court sync.
   Under **Client record**, keep **Name only** for a simple label, add a new client with optional phone and email, or select a client or represented party from another active, non-private folder. In **Edit case**, you can also choose an existing party from this folder. Private cases can use their own parties and create new ones.

   The primary client’s name appears on the folder and in billing. Edit that person in **Parties** to update linked active cases. Switching to **Name only** stops the folder label from following the party. To stop sharing contact edits between cases, choose **Stop syncing this contact before saving** in the party editor.

2. Open the folder and choose **Case file**. Use **Parties** for counsel, representation, filings and service. Phone and email fields are hidden until revealed and omitted from the case chat context and printed brief. This exclusion does not cover information you type into notes, names or prompts.
3. Add events to **Chronology** and connect them to documents by page. In **Exhibits**, record the exhibit number, source, witness, document history and current admission or denial. Link a pleading and choose which exhibits to include in the hearing index. Choose **Add response** for additional parties. The Mac reader previews extracted text from TXT, DOCX, images and PDFs. Use **View page** for a PDF or image. Check the original before relying on OCR.
4. Add dated **Tasks** and mark items to print. **My tasks** groups active work across cases and filters by assignee and status. **Court diary** shows all-day entries first and merges timed tasks and hearings in order. It flags hearings at the same time, including listings for different lawyers. Expand a busy day to see all entries. Names are local labels. Assigning a task does not notify anyone.
5. Use **Record hearing** to save the outcome and order and enter the next listing, or leave it blank until a date is set. Open **Prepare for court → Choose contents** to adjust the printed checklist and exhibit index together. The choices are saved with the case. Completed tasks stay off the checklist. On the Mac, **Export indexed PDF** merges the brief and selected exhibits with a numbered index and PDF outline. Each selected exhibit includes its full source, including any confidential pages. Word files are converted to text. Digital signatures are not transferred. Keep originals. Limit the export to 99 exhibits, 70 MB combined and 700 source pages including the brief.
6. Use **Closure** to record the outcome, final order, certified copy, return of originals and client communication. Closing archives the case, removes its tasks from the active queue and preserves the previous listing in the closure record. **Restore case** reopens it without reinstating the cancelled date. For simple storage, use **Archive case** without recording a closure.

### Manual billing

Open **Billing** in a case for its own invoices, or in the sidebar for the whole practice. The totals include archived invoices. Select a total to filter by payment status. Outstanding includes overdue invoices. Search by client, case, number or invoice description. A search across folders skips cases excluded from global search.

**Add invoice** records a description, amount in rupees and due date. Use the pencil to correct an unpaid invoice. **Mark paid** records full payment and its date. **Mark unpaid** reverses it. Archived entries are read-only. The Mac app saves an unpaid invoice or a paid receipt as a PDF. These actions do not collect payments or send email.

See [Phase 3 verification](Phase%203%20verification.md) for test coverage and the limits of external verification.

### Using the new case tools

- **Case folders → Filters → Team** uses the assigned team entered under **Edit case**. Team names and members live in the signed-in workspace. **Recent activity** lists the most recent changes recorded since this update.
- **Share case** creates a password-protected copy of one saved case including attachments, contacts, private notes, chats, drafts, saved contract reviews, translations, case activity and invoices. Only give it to someone authorized for the complete file. Use a separate channel for its password. **Security & backups → Restore file** opens it as a new copy. Changes between copies do not sync.
- **Dashboard** and **Court diary** show hearing dates, tasks, manually entered limitation dates and recent phone scans. Use **Scan document** for a file or the Mac scan panel. Phone capture depends on compatible Apple devices and Continuity Camera. File import also works independently. Missing times appear as all-day entries. Juriva checks due items and hearing outcomes while the workspace is open and visible. Optional Mac Calendar alerts are separate.
- **Contacts** lists parties from active non-private folders. **Link to case** syncs the name, phone and email across linked active, non-private cases. Roles, counsel, service details and message history stay separate. **Updates & receipts** prepares a hearing message for review. Use the Mac mail composer or the configured Resend integration. Provider delivery is separate from client acknowledgement. Record acknowledgement dates manually. Payment receipts come from paid invoices for that case.
- **Overview** and **Documents** search the current folder. Attachment text is extracted on demand and cached in memory for up to 24 files in the current case. Apple Vision reads images and PDF pages without embedded text. Text extraction may miss content on mixed pages, handwriting or low-quality scans. **Bookmark page** creates a private note with an optional link to a saved exchange. Review bookmarks from **Prepare for court**. They stay out of the printed brief and merged PDF.

### Local account setup

1. Choose **Create an account** if the sign-in screen appears. Enter an email address and a password of 12–128 characters. Juriva treats the email as a local identifier and does not verify mailbox ownership.
2. Save the recovery key privately, separate from your Mac. Anyone with the key and access to your database can recover your workspace. It is shown once.
3. Scan the QR code with a TOTP authenticator or enter the setup key manually. Enter the six-digit code to finish. Setup and recovery expire after 10 minutes. Sign-in verification expires after 5 minutes. Cancelling setup or letting it expire discards the pending enrollment.
4. Choose **New case** for your own folders or **Try demo cases** for isolated samples. Use fictional records while evaluating this local build.
5. Sign out from the sidebar. Next time, enter your password and a fresh authenticator code. Codes rotate every 30 seconds. If a code was just used, wait for the next one. Check your device clocks if verification fails.

**Security & backups** displays account settings. Change your password using your current password and a fresh authenticator code. To replace a lost authenticator or forgotten password, enter your account email on the sign-in screen and choose **Forgot password or lost authenticator?**. Enter the recovery key and a new password. Save the replacement key and enroll your authenticator again. Verification completes the reset and revokes the previous credentials. Without the required credentials or recovery key, there is no administrator or email reset.

### Storage and limits

- The desktop reads and writes an SQLite database in `~/Library/Application Support/com.juriva.desktop/vault-v1/accounts.sqlite3`. Saved case contents, chats, billing records and file bodies use AES-256-GCM with per-account keys. Account identifiers are hashed. Record IDs, sizes, workspace type, account counts and lockout metadata remain observable.
- Argon2id derives a wrapping key from the password using a random salt, 64 MiB of memory and three passes. The password protects the workspace key and TOTP seed. A separate random recovery key wraps the workspace key. OTP is enforced by the app at sign-in. It does not independently encrypt the database against someone who has both the database and the password.
- Five failed credential attempts for an existing account trigger a 15-minute cooldown. Sessions end at quit, after 30 minutes idle or after 12 hours. Save work before leaving. Sign out before sharing your Mac.
- There is no cloud sync. A recovery key cannot reconstruct a deleted database. Exported files, previously saved preview data and content sent to online AI fall outside local encryption. All local accounts can use the same owner-configured AI service. The Mac build is ad hoc signed, without notarization or an independent security audit.

### Security & backups

Open **Security & backups** in the sidebar while signed in to the personal workspace. The demo has separate data.

- **Create backup** saves a portable encrypted `.juriva` file. Use a unique 12–128 character backup password and keep it separate from the file. Choose a new filename on a separate drive. Juriva reads and verifies the temporary archive before publishing it. An existing file is never replaced. The password and the file are sufficient to import the cases into a different signed-in Juriva account. Losing this password makes the portable backup unusable.
- **Verify file** checks the password, format, encrypted case records and attachments without importing. **Restore file** adds copies of the cases and invoices to the signed-in account in a single transaction. Restore into an empty workspace to avoid duplicate cases and billing totals. A failed verification rolls back the import. Archived cases retain their archived status. Portable backups exclude credentials, activity history, unsaved drafts and demo data. A case record can contain up to 64 MiB of JSON and each attachment up to 25 MiB.
- **Local snapshots** are automatic, encrypted with the workspace key and stored beside the account database. Juriva checks on opening the personal workspace, after saves and every five minutes while the workspace is open. It keeps the latest three successful snapshots and makes at most one per hour when data changes. The first snapshot needs a saved case. Losing the database or Mac can also cost access to these snapshots. Use separate portable backups as well.
- **Unsaved drafts** shows recovery copies from the draft editor and Case Agent. Review a copy and save it as a new draft or discard it. The title and text are stored locally after a 400 ms pause in edits. Recent keystrokes and pending writes can be lost in a crash. The draft editor's Cancel button can leave a recovery copy. Other unsaved forms and chat inputs are outside this feature.
- **Import earlier cases** requests macOS owner authentication and copies the pre-account WebKit workspace for this Mac user. Only import cases you are authorized to use. The import commits each case with its attachments. If it stops, retrying skips IDs already present. Earlier copies remain in their original storage. Browser profiles use separate storage.
- **Export readable files** writes unencrypted JSON and original attachment bytes to a new folder. Each case JSON maps document IDs to original filenames. Protect the destination and remove readable copies when no longer needed.
- **Recent account activity** shows the latest 30 events from up to 200 encrypted local records. This is a convenience history of successful actions. It does not provide a tamper-proof audit trail.
- **Delete account** requires the exact local email, current password and a fresh authenticator code. The account locks immediately. Sign in with a fresh authenticator code and confirm restoration within 30 days to keep the account. After the deadline, the next account check on this Mac clears the account, owned shared folders, personal and demo records, drafts and activity. Juriva retries cleanup of unavailable local snapshots on later checks. Portable backups, readable exports, old app data and operating system backups remain separate.


### Case privacy and source review

In **New case** or **Edit case**, select **Disable online AI and Live for this case**. This is separate from excluding the case from global search. Existing cases retain their prior behaviour until you enable the switch. Local record lookup, files, drafts and diary remain available. General chat is separate. Avoid manually pasting sensitive information in other workspaces.

Open a chat point marked **Exact text match** to compare the excerpt with the selected record. This only confirms the wording. Check the interpretation, jurisdiction and later decisions yourself. Changes to source text can invalidate a matching excerpt. A saved assessment of **Overruled** or **Reversed** excludes the linked earlier decision from supporting authorities. Free text can contain references Juriva cannot recognise.

### Document index and reader

Scans with page or word confidence below 90% are flagged for review. Use **Flag handwriting** for handwritten pages. This creates a private reminder.

Open **Documents → Index** to check files on this device. Juriva compares file bytes within this case, flags duplicates, counts pages and suggests editable types from filenames and the opening text. Check the suggestions, edit the names, then choose **Save index**. Renaming preserves the file ID, attachment bytes and existing links.

Open a file to select text, save a private highlight or comment, bookmark a page, inspect detected tables or select a second document for comparison. **Dark** and **Paper** wrap extracted text. **Original** displays the page image for PDFs and images and preserves whitespace for text. The Mac reads DOCX as one text section. Download a Word file to check its exact layout. The reader remembers the current page, appearance and text position in the same window.

The Mac uses Apple Vision automatically on images and PDF pages without readable text. To retry a single scan choose a language and **Run OCR**. Inspect the confidence estimate, check handwriting against the original, and correct the text before choosing **Use for this page**. This saves a searchable copy in the case. Existing notes keep their old quotes. **Flag handwriting** adds a private reminder. Tesseract runs locally with English, Hindi, Bengali, Gujarati, Marathi, Tamil and Telugu packs prepared from pinned npm packages.

### Ask documents

Open a case and choose **Documents → Ask documents**. Select files and use **Find passages** to rank lines by matching keywords. Leave the field empty to browse. **Compare dates** highlights numeric dates and English day–month expressions in the matches. Two date expressions may describe different events or use different formats. Check the original page before marking a conflict.

Search runs locally. Each file shows up to eight passages, split at line breaks or 800 characters. Results show coverage and unreadable files. Use the page buttons to check highlighted extracted text. **Save private note** keeps the passages and links in the case. **Mark conflict** accepts two or more selected passages and an optional task. That task is visible in the case and task list. It sends no message. Editing a note lets you remove its links while retaining the copied text.

For an optional AI answer, select passages, enter a question and choose **Review for AI**. Check the question, filenames, page labels and excerpts before choosing **Send to AI**. This uses one provider request. Stop discards late replies. Juriva checks that source IDs and quoted text match selected passages. It cannot establish whether the answer is correct or complete. Use fictional material only.

**Summarize documents** uses all readable pages in the checked files. Choose a document type and short or detailed coverage. **Local extracts** groups matching sentences using keywords. **Review for AI summary** previews the full text, names, page labels, instructions and number of requests. Large files are split into independent requests and may incur multiple charges. Stop prevents later requests and discards pending responses. A summary point must have a matching source quotation. Open the page links to check the meaning before saving a private note.

See [Phase 4 verification](Phase%204%20verification.md) for the test scope and remaining limitations.

### Drafting studio · Phase 5

Open **Drafting → New draft** in an active case, or use the pencil on a saved draft. **Quick draft** keeps the simple text form. The studio stores formatting with the case and maintains a plain text copy for search, Case Agent and TXT downloads. Existing plain drafts remain editable.

- Read extracted case files beside the document. Select text and choose **Attach selection** to ask Juriva about that excerpt. **Review** shows the outgoing question and attachment. Each request stands alone. Replies stay in the open studio and never apply edits automatically. Use fictional material.
- The editor saves after a pause, on leaving the studio, or with Command/Ctrl + S. **Versions** keeps up to 12 snapshots per draft, including the original before editing and the copy before a restore. The native recovery slot holds plain text until a successful save. A conflicting case revision blocks the save. Copy your edits before leaving if the warning appears.
- Use page layout to set margins, headers, footers and page numbers. **Preview** paginates the continuous editor for A4 printing. Use the print dialog to save a PDF where supported. Keep individual list items and table rows within one page. The older PDF exporter for plain drafts and archived cases uses plain text.
- Run `npm ci` and `python3 serve.py --prepare` for the local editor bundle. With the preview running, `node tests/studio.cjs` exercises editing, autosave, restore, AI scope, resizing, pagination and stale writes using fictional data.

**Track changes** lets you type proposed text directly in the page. Finish tracking to review individual edits, change formatting or restructure paragraphs. Resolve open edits before starting another batch. In **Review**, select a passage to add a private comment or suggest a replacement. Leave the replacement empty to suggest deletion. Accept changes individually or reject them to keep the original. If a passage has changed, reject the detached edit and select the new text. **Versions → Compare** shows wording changes.

**Ask Juriva** offers rewriting, legal wording, shortening, expansion, tone and proofreading. Select within a paragraph, attach the passage, choose the task and review the outgoing prompt. A suggested edit appears for approval. If the draft changes during the request, the answer remains available in the conversation but cannot be applied to the new revision.

**Library** includes 15 starting outlines. Review the case fields, correct them and confirm before inserting. Complete the placeholders and check the filing requirements. Save selected clauses, plain-text firm templates and named A4 court layouts for other cases. Layouts reuse margins, line spacing and numbering. They leave the current header and footer in place. Saved items are shared across cases within the local account and workspace, separately from case-only backups. Check for identifying details before saving reusable text.

**Export** offers a clean or tracked copy. Word documents contain editable text and native revision markup in tracked mode. For PDF, use **Preview PDF / Print → Print / Save PDF**. Both formats exclude review comments, chat and version history. Visible highlights and any notes written into the document body remain in the document. Read the [Phase 5 verification report](Phase%205%20verification.md) for test coverage and limits.

### Indian legal research · Phase 6

Open **Research → Search Indian courts** in a case or from the desktop research tool. Search by party, keyword, reported citation, neutral citation or CNR. Smart search expands selected legal phrases into topic hints. **By meaning** also looks for words that appear in similar contexts in titles and descriptions, using a fixed English legal vocabulary and cosine similarity of positive pointwise mutual information vectors. For a recognized topic, the metadata must also match that topic. These are discovery hints. No query or case text is sent to a model. Related records use shared topics, similar terms and less common words in party titles. Filter by court, archive location where available, listed judges, number of listed judges and decision dates. Listed judge names may be incomplete. A count of listed names is not a verified bench size.

The local index contains 1,400,122 public metadata records linked to PDFs in the provider's archive. **Coverage & sources** shows dates, counts and gaps by court. The index is a snapshot of selected Supreme Court decisions from 1950–2026 and 2024 records from 45 archive partitions covering 25 High Courts. A location filter refers to the archive partition, which may differ from the place where the matter was heard. It does not establish current law, subsequent treatment, citation accuracy or coverage of every decision in a period.

| Court | Documents | Earliest and latest listed decision dates |
| --- | ---: | --- |
| Supreme Court of India | 38,434 | 1950-03-14 to 2026-12-04 |
| Allahabad High Court | 90,426 | 2024-01-01 to 2024-12-31 |
| Andhra Pradesh High Court | 56,751 | 2024-01-01 to 2024-12-31 |
| Bombay High Court | 84,681 | 2024-01-02 to 2024-12-31 |
| Calcutta High Court | 68,643 | 2024-01-02 to 2024-12-30 |
| Chhattisgarh High Court | 50,880 | 2024-01-01 to 2024-12-25 |
| Delhi High Court | 50,327 | 2024-01-02 to 2024-12-30 |
| Gauhati High Court | 26,442 | 2024-01-02 to 2024-12-23 |
| Gujarat High Court | 1,760 | 2024-01-01 to 2024-12-24 |
| Himachal Pradesh High Court | 27,910 | 2024-01-01 to 2024-12-31 |
| Jammu & Kashmir and Ladakh High Court | 10,960 | 2024-01-11 to 2024-12-31 |
| Jharkhand High Court | 46,519 | 2024-01-02 to 2024-12-20 |
| Karnataka High Court | 91,855 | 2024-01-02 to 2024-12-31 |
| Kerala High Court | 45,796 | 2024-01-03 to 2024-12-20 |
| Madhya Pradesh High Court | 12,272 | 2024-01-01 to 2024-12-20 |
| Madras High Court | 177,558 | 2024-01-02 to 2024-12-31 |
| Manipur High Court | 2,185 | 2024-01-03 to 2024-12-26 |
| Meghalaya High Court | 1,446 | 2024-01-11 to 2024-12-27 |
| Orissa High Court | 90,072 | 2024-01-02 to 2024-12-24 |
| Patna High Court | 123,106 | 2024-01-02 to 2024-12-20 |
| Punjab and Haryana High Court | 154,800 | 2024-01-01 to 2024-12-31 |
| Rajasthan High Court | 91,379 | 2024-01-02 to 2024-12-21 |
| Sikkim High Court | 131 | 2024-02-20 to 2024-12-12 |
| Telangana High Court | 38,930 | 2024-01-02 to 2024-12-31 |
| Tripura High Court | 2,149 | 2024-01-03 to 2024-12-19 |
| Uttarakhand High Court | 14,710 | 2024-01-02 to 2024-12-31 |

Search runs on the device. **Save search** stores a query and filters in the chosen case, up to 50 per case. **Save to case** stores the selected metadata, source URL and optional note in Research. **View court record** returns to that entry. **Open PDF** contacts the archive for the selected document. The Mac app renders pages locally and limits each download to 25 MB. The browser preview opens the archive link in a separate tab.

#### Refreshing court records on the Mac

**Coverage & sources → Check court archive updates** compares the bundled coverage date with the public Supreme Court and High Court file listings. Missing or newer partitions are reasons to recheck, not evidence of a change to the law. Use **Load court year** to fetch one court location and year from the provider. Supported years are 1950–2026 where the provider has that partition. For the High Courts the location identifiers are those in the 2024 catalogue. This sends the partition identifier only. The app reads selected Parquet columns on the device. The downloaded index replaces the search and citation scope for this session until cleared. Select **Use offline index** to return to the bundled data. Files above 96 MB, more than 400,000 rows, unsupported schemas or missing partitions may be unavailable. Saved archive searches require an explicit reload. PDF availability for live records is checked on opening.

**Index this page** requests up to 20 visible public judgment PDFs, one at a time. Stop cancels the queue after the current request. **Opened texts** searches the retained text. The offline metadata index does not include the full text of every judgment.

#### From reference to passage

- **Citation check** reads a saved draft or pasted text locally. Check up to 60 distinct references at a time. The recognizer looks for INSC, SCR, CNR, AIR (SC) and SCC forms. Reporter coverage is limited to identifiers actually supplied by the index. Unresolved references can be real. Select a match to inspect its court record.
- **Open PDF** in the Mac app to compare the rendered page and extracted text. A saved passage matches a single page after whitespace normalization. With a paragraph or section number the quote must occur inside a single identifiable numbered block. Check numbering against the page image. If extraction obscures numbering, omit the number to record a page-only match. A SHA-256 fingerprint on new passages flags a changed source file when reopened. Use **Check opened judgments for mentions** to locate supported citation formats in later opened decisions. To record subsequent treatment, save the earlier court record first, open the later judgment in the same case and associate its passage with the earlier record. These assessments are manual. Juriva does not certify current law.
- **Opened texts** searches up to 60 readable PDFs (12 million characters total) in the research session by phrase, possible paragraph or section number, or English sentence similarity using the local macOS model when available. Search results can include tables of contents and unrelated numbering. Mac research extraction is limited to 1,000 pages and 1.5 million UTF-16 units per document. Scans or non-copyable files may show images only. Leaving research clears this temporary library.
- **Source library** searches titles, publication details and identifiers. Alongside the Bare Acts collection it includes five [NCLAT](https://nclat.nic.in/) decisions, three sets of rules, one regulation and two circulars from [IBBI](https://ibbi.gov.in/) and the Supreme Court. The [Law Commission listings](https://lawcommissionofindia.nic.in/law-commission-reports/) contain 510 PDF links for 288 report numbers, including translations, separate parts and notes. Number 288 is absent from the listings checked. The catalogue links to public files and does not guarantee availability or completeness. The 25 MB limit also applies to these PDFs.
- **Bare Acts** links to seven central and state texts, one notification and three BPR&D comparison tables. Twenty selected references jump to both source pages and the corresponding table page. Always check wording, applicable date and amendments. **Versions and amendments** filters by publication date. It includes seven consolidated IBC editions, four IBC amendment Acts, the Supreme Court Rules and four amendments, and two editions of the IBBI corporate resolution regulations. This is a selected publication history. The applicable edition must be confirmed separately.
- **Web research** offers official sources for decisions, reports, gazettes and regulatory updates, plus general web search. The Mac app opens a separate temporary HTTPS window without the app bridge. Choose **Review reference** to bring the URL, title and selected text back for review. Check for sensitive URL parameters before saving. The browser preview uses external tabs and manual entry. Only send a public excerpt for AI explanation after reviewing the request. Saved excerpts and web references belong to the selected case.

**Search web** submits only the typed query to DuckDuckGo, with an optional restriction to government domains. On wider Mac screens the isolated browser tiles alongside the workspace and restores the original size when closed unless the user resized it. Expand the reference pane to keep a draft or previously opened text visible.

**Official updates** reads the [SEBI RSS feed](https://www.sebi.gov.in/rss.html), [IBBI publications](https://ibbi.gov.in/legal-framework/updated) and IBBI listings of NCLT and NCLAT orders. Select a source and check the page. Optional hourly refresh applies while that panel is open. The latest successful check is shown for each page. Source outages or changed formats can interrupt updates. Filters are local. Links and PDFs can be reviewed and saved to a matter.

#### Sources and refresh

Dattam Labs' [Indian Supreme Court Judgments](https://registry.opendata.aws/indian-supreme-court-judgments/) and [Indian High Court Judgments](https://registry.opendata.aws/indian-high-court-judgments/) were accessed on 26–27 December 2026 and adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The builder normalizes metadata, checks PDF listings, deduplicates filenames and derives topic hints from titles and available descriptions. PDFs and raw descriptions stay out of the index.

For a new snapshot install DuckDB 1.4.4 in a Python environment and run `python3 scripts/build-india.py "$(mktemp -d)"` with curl available. The builder selects Supreme Court partitions for 1950–2026 and the 45 High Court partitions for 2024 in `app/law-sources.json`. The version 2 gzip file has a JSON header followed by newline-separated batches of up to 4,096 rows. The header stores the vocabulary, term associations, unique sets of metadata features, judges and archive prefixes. A worker decompresses batches, retains compact columns and caches the last result for pagination. Use a fresh directory for each refresh. Rebuild the separate report index with `python3 scripts/build-reports.py "$(mktemp -d)"`. Check for changes in publication dates, coverage and links before distributing an update. Run `python3 -m unittest discover -s tests -p 'test_*.py'`, `node tests/law-library.cjs` and `node tests/research-reader.cjs` with the preview running. The native smoke test uses local fixtures by default. Set `JURIVA_TEST_COURT_PDF=1` to include public Delhi High Court and Supreme Court PDFs, a BPR&D comparison table, a tribunal order, a Law Commission report and the Commission website.

The live readers supplement the dated snapshot. Rebuilding and publishing a new bundled snapshot remains a maintainer task. No source supplies exhaustive treatment history. A lawyer must review subsequent authorities before relying on a judgment. Run the additional browser checks with node tests/research-updates.cjs. Live Mac verification also exercises publication dates, a Sikkim partition, SEBI and NCLAT listings, and selected full-text indexing.

### Case intelligence and court preparation · Phase 7

Open **Case → Preparation**. Case analysis combines events and hearings in date order and maps exhibits to documents, proof witnesses and related entries. Review points flag recorded gaps such as missing pages, incomplete service, opposing exhibit positions and overdue tasks. Empty registers and other omissions still require manual review.

In **Evidence**, select a document and page, highlight a passage, then choose **Use selected text**. Juriva checks the quote against the current extracted or corrected page text after normalizing whitespace. Check the original, especially for scans. Linked passages must be unlinked before the quote or source can change.

Use **Assessment** for strengths, weaknesses and gaps. **Arguments** can start from a disputed event or exhibit issue. Keep both positions, counterargument, rebuttal, fallback and oral submissions together. Link record passages separately from legal passages saved with **Save checked passage** in Research. **Witnesses** compares selected passages, highlights differing figures and English negatives, and offers question prompts. Counsel determines relevance and whether statements actually conflict.

In **Preparation → Arguments → Find issues**, choose the role and page range of each pleading. **Read selected pages** finds explicit questions locally. The optional **Review AI request** step shows the text before you send it. Review the quoted passages, edit the questions and select which issues to save. Use **Edit → Draft from selected passages with AI → Reframe this issue** to revise a single question.

Choose **Simulate opposition** on an issue, enter your position and select supporting evidence. Mark the other party’s pleading if you have one. Use **Also challenge my current rebuttal** for another round. Review the exact request, then inspect the proposed objection and reply. Appending adds them to the counterargument and rebuttal fields. It leaves the other party’s recorded position alone. Any simulation you save there will be included when you select that issue for the court bundle.

In **Preparation → Arguments**, use **Move up** and **Move down** to set issue order. Identify an opposing pleading among the selected record passages and keep contrary authorities separate from supporting ones. **Add weakness** creates an assessment linked to the issue. **Review weakness** lets you update or resolve it. **Create follow-up** opens an ordinary case task with a neutral title. Task contents have normal register visibility, so keep private analysis in the assessment.

To draft both sides of the review in one request, open an issue and choose **Draft from selected passages with AI → Build argument and identify a weakness**. Inspect the exact request before sending it. **Append both for review** fills the position and private weakness fields. Edit them before saving. Saving a nonempty new weakness creates a separate linked assessment. See [Phase 13D verification](Phase%2013D%20verification.md) for coverage and limits.

Preparation entries remain in the case and its encrypted desktop backup. They are excluded from automatic Case Agent context and the existing hearing brief. Underlying attachments and research retain their own inclusion rules. Archived cases are read-only. In assessment, argument and witness forms, **Draft from selected passages with AI** offers an optional, explicit preview. Only **Send to AI** sends the displayed instruction and context. Use fictional material. Check any suggestion before appending it and saving the form.

In **Preparation → Witnesses**, link saved evidence passages to a witness, then choose **Add question**. Pick one or two passages and write the question and follow-ups for admission, denial or uncertainty. You can use local prompts or review a request for an AI suggestion. Save and reorder questions, rehearse an answer and keep private notes.

**Preparation → Court bundle** or **Prepare for court → Build numbered bundle** opens the A4 preview builder. Enter today’s objectives and the order sought. Select issues and other material. **Output → Hearing note only** keeps numbered source references and omits the exhibit pages. The full bundle includes linked record and authority excerpts, an argument note and an index pointing to the first printed page of each passage. Specify exhibit pages such as `1, 3-5`.

Under **Speaking time**, select a preset or enter 1–60 minutes and 80–180 words per minute. Preview and choose **Start rehearsal**. Pause, resume or reset the timer as needed. Times are estimates. Check shortened passages marked with ellipses against your full submissions.

Selecting a witness under **Cross-examination** includes their name, questions, follow-ups and source references. The full bundle also prints linked passages. Witness profiles, rehearsal answers, private notes, assessments and chats stay out. Check the selected text and attachments for sensitive material, including annotations. Selection changes invalidate the preview and choices last for this visit. **Print / Save PDF** opens the system print dialog. Print the full preview on A4 at normal scale. The original indexed full-file export remains available in the hearing brief.

**Moot court** opens an independent practice workspace. Save the memorial and optional bench questions before leaving. **Save & start round** simulates questions locally. Pause or resume, write answers and finish to save the timing and self-review. The desktop memorial PDF omits bench questions and round history. Practice files are account-local and outside case backups.

See [Phase 7 verification](Phase%207%20verification.md) for tests, boundaries and limits.

### Court automation, clients and finance · Phase 8

**Case file → Hearings → Record hearing** shows the effect on the next listing. Keep the current listing when logging an earlier event. Leave the next date blank to clear the listing. The optional fee creates one linked unpaid invoice with the outcome in the same case save. Edit a saved hearing to add a fee later, or edit an existing unpaid fee in Billing. A billed hearing cannot be removed. Re-entering the same date and normalized title at the same time (or without a distinguishing time) is rejected. Use distinct times or outcomes for separate hearings.

Use **Update [client]** on the saved hearing to review the client message. It uses the outcome title and current listing. Check the title for sensitive information. Saving an outcome does not send anything. In the desktop app the provider request is scoped to the account, case, recipient and hearing. A confirmed delivery cannot be submitted a second time through that action. External mail drafts, copied text and separately composed updates are outside that protection. A restored case is a new case and does not inherit the delivery journal.

### Court diary and reminders

**Court diary** opens on the next seven days including today. Choose **Day**, **Week**, **Month** or **Agenda** (30 days). Use the date field or arrows to move through the diary. Select a date heading to open the day. Filter by hearings, deadlines and tasks, recorded hearings or conflicts. The filter applies to the calendar panel. Daily review and the lists below it cover all active cases.

A conflict means two or more active listings have the same date and start time. Check the assigned lawyers and courts before rescheduling. New case, edit case, schedule and hearing outcome forms warn about matching slots. The warning allows you to keep intentional overlaps.

**Court diary → Reminders** sets in-app timing for this workspace. Defaults are 18:00 the previous day, 08:00 on the day and 30 minutes before timed entries, with quiet hours from 22:00 to 07:00 IST. Change to device time if appropriate. The preview shows the next scheduled advance alert for entries in the next 30 days. In-app reminders require an open, visible, unlocked workspace. A suspended or closed app cannot deliver these alerts on time.

On a signed-in Mac, use **Case → Practice → Court & filing → Sync with Calendar** to choose a separate alert schedule for that case. Your default calendar may be shared. Check permissions, event times and alarm delivery in Calendar. See [Phase 13E verification](Phase%2013E%20verification.md) for limits and checks.

### Daily cause list and hearing updates

1. Choose **Court diary → Daily cause list** to open the diary’s selected date. Choose **Today**, **Tomorrow** or another date. Filter courts or group by case lead. Select any matter to open its file. Enter the item number in **Edit case** or **Schedule hearing**.
2. Check the list against the official court listing. Juriva builds this sheet from active cases on this device. **Print / Save PDF** includes only outstanding hearings in the selected courts. Cases excluded from global search stay out unless you explicitly include private cases. Check the recipient and destination before sharing.
3. Choose **Update hearings**. Enter outcomes for the matters you handled. Use the shortcuts to count 1, 7 or 30 calendar days from the listed hearing. Enter the next listing details, or select **No next date** to clear the listing. Leave the other rows untouched.
4. Choose **Review updates**. Check the changes and any new conflicts, then save below the last case. A stale case blocks the entire batch. Copy your edits before reloading. If Calendar reports a failure after saving, retry sync from **Practice → Court & filing** on the affected case.

See [Phase 13E-D verification](Phase%2013E-D%20verification.md) for data handling, test coverage and limitations.

### Court updates

On a signed-in Mac, open **Court diary → Court updates → Follow case**. Select an active Delhi High Court matter with a CNR or complete case number. Juriva checks the first page of the [Delhi High Court PDF index](https://delhihighcourt.nic.in/web/index.php/cause-lists/cause-list) for today and the next seven days in India. Use **Check now** for an immediate refresh. Automatic checks run every 30 minutes while the app is open and unlocked. Cases excluded from global search are hidden here by default.

Choose **Review listing → View published page** to inspect a match. Confirm identifiers and listing details before saving. Blank fields clear prior values. A missing match leaves the diary unchanged. For other courts, monitor a supported direct public PDF from **Practice → Court & filing** or use **Paste list**. Use **Stop following** to stop future checks for a case.

The [Delhi High Court display board](https://delhihighcourt.nic.in/app/display-board) shows room and item information that can be delayed. Check directly with the court. [Phase 13E-E verification](Phase%2013E-E%20verification.md) covers source limits, refresh and expiry.

### Client document checklists

1. Open **Case → Practice → Client portal → Request documents**. Select a client or represented party, set a deadline and add instructions. Review any suggested names before adding them. Each item can require a digital copy, paper original or both.
2. Choose **Save client page**. Give this encrypted HTML file to the recipient. Use **Show key** to share the access key separately. Anyone holding both can open it and prepare a reply.
3. The client opens the saved page in a browser, chooses requested files and saves an encrypted response to return. The recipient can send partial sets of up to 5 MB per response. For a paper-only request, arrange physical delivery separately.
4. Choose **Review uploads** on that checklist. Verify the sender independently, preview files, confirm the page counts and accept. Juriva saves the files to the case. Choose **Record original** separately after physical inspection. Keep the receipt reference private.
5. **Draft reminder** lists only outstanding copies. Save an updated page to share a receipt. Closing the checklist discards its key and stops new imports. Copies already shared remain accessible with the original key.

**Online option for a configured Mac.** Open **Online portal** on the checklist, choose **Enable client access**, verify the items and give the recipient their invitation link and key separately. For paper receipts choose **Delegate originals** and use the separate staff invitation. **Send SMS** asks for consent and uses the client number in Parties. The message contains a portal link. Share the access key through a different channel.

Reopen **Online portal** to publish updated receipts, review pending items or revoke access. Review and accept digital uploads and staff confirmations separately. Revoke both accounts before closing, archiving or deleting. To see what remains, open Voice assistant for the case and type or dictate “Which documents are missing?” or “Which originals are missing?”.

See [portal setup and verification](Phase%2013F%20online%20verification.md) for the optional service, privacy limits and outstanding live checks. See [Phase 13F verification](Phase%2013F%20verification.md) for scope and limitations.

### Client hearing reminders

1. In a signed-in personal Mac workspace, open **Court diary → Client reminders**. Select an upcoming hearing and a client or represented party from **Parties**. Include private cases only when needed.
2. Review the date, time in IST and court. Check the recorded client address. Configure Resend under **Contacts → Email settings**, or WhatsApp Business under **Connections**. WhatsApp needs an international number starting with `+`. Confirm the client's opt-in and conversation eligibility for each WhatsApp send.
3. Confirm the exact message. **Check delivery** refreshes an email receipt. WhatsApp acceptance does not prove delivery. If a request is unconfirmed, wait 20 seconds, refresh and check with the provider before choosing a retry or another channel. Every fallback requires a separate review.

These are manual reminders. No messages leave the app on a timer. See [Phase 13E-G verification](Phase%2013E-G%20verification.md) for safeguards and limits.

### Google and Outlook Calendar sync

1. Open **Court diary → Calendar sync** in the signed-in personal Mac workspace. Choose Google Calendar or Outlook Calendar. In **Connections**, save an authorized access token, then choose **Manage → Check account**. Check the address before continuing.
2. Select **Link event** beside a hearing or open dated task. Check the date and time in IST. Juriva creates a private event titled **Juriva diary** on the primary calendar. Check who else can view your calendar. Cases excluded from search stay hidden unless you include private cases.
3. Choose **Compare** for one event or **Compare linked events** for the visible list. Check the Juriva time, calendar time and last agreed time. If both sides changed, verify the correct date independently before choosing which time to keep. Calculated deadlines must be changed in the deadline calculator.
4. Choose **Unlink** to retain both copies independently. If a request was interrupted, inspect the calendar before choosing **Recover link**. Renew expired access under **Manage** using a token for the same account.

Comparison runs on request. Existing Mac Calendar alerts remain separate and can duplicate reminders. [Phase 13E-F verification](Phase%2013E-F%20verification.md) explains supported events, conflict handling and the remaining live checks.

### Limitation dates

1. In **Court diary → Calculate deadline**, choose an active matter. Select a proceeding or enter a manual period in calendar days, working days, months or years. **Add limitation** still records a date directly.
2. Confirm the trigger and basis. Four Indian civil appeal and review presets use the [Limitation Act schedule](https://indiacode.gov.in/server/api/core/bitstreams/ad4711f7-2ef9-41c3-8b7a-30050493cbb2/content#page=11). Verify the applicable law and any special rule. If a copy exclusion applies, enter only the confirmed eligible dates, inclusive.
3. Check the proposed date and each calculation step. Select weekly closures explicitly. Use **Practice → Court & filing → Court holidays** to maintain closures and special working dates from the court calendar. The preview shows which open calculated deadlines would move. Confirm changes before saving.
4. Review and save the task. The default advance alerts are seven, three and one day before the due date. Uncheck that option for standard timing. Configure Mac Calendar separately for delivery while Juriva is closed.
5. In the case task register, choose **Recalculate deadline** to revise a calculation. The task stays linked to the case and records date changes. Reopening a completed calculation requires another review.

See [Phase 13E-C verification](Phase%2013E-C%20verification.md) for assumptions, sources, coverage and limitations.

Open a case and choose **Practice**. Court & filing checks cause lists, retrieves orders from supported public PDF links and records filing reviews. Clients brings together party matches, appointments and contact history. Client portal supports multi-item document checklists as well as single-reply updates and approvals. Time & fees records work, retainers, expenses and receipts, and prepares itemised invoices with user-entered GST. See [Phase 8 verification](Phase%208%20verification.md) for provider setup, scope and limits.

Run `node tests/hearing-outcome.cjs` with the local preview running. The native smoke test uses disposable accounts and a loopback inbox for the hearing email. The Rust vault tests exercise invoice linkage through encrypted backup and restore.

### Plans and AI activity · Phase 12

Open **Plans & usage** in the sidebar. Compare monthly and annual reference prices from [Juriva’s public plans page](https://www.juriva.co.in/#pricing). Switching the price period has no effect on account access. Standard local builds leave subscriptions disabled. Managed builds add **Open portal** for organisation sign-in, device linking, support, trials, subscriptions and firm seats. The portal enforces managed AI allowances independently of the local activity tracker. Commercial launch is pending. See [private service setup](service/README.md) and [Phase 12 verification](Phase%2012%20verification.md).

The signed-in desktop shows successful AI requests by UTC calendar month for this account on this Mac. Expand **Request breakdown** to see replies, source selections, drafts and summaries. A single task can involve several requests. **Refresh** returns to the latest month. Only months with activity and the current month are offered within a twelve-month window. The tracker begins with this build and includes online calls made from demo cases.

Reported tokens include only provider responses that supplied valid totals. Live setups count successful session negotiations, including calls that never connected. Neither measure represents a credit balance or connected voice minutes. The encrypted local activity record contains aggregate counts and months. It excludes client text, identifiers of specific cases and provider credentials. It stays outside case backups. See [Phase 12A verification](Phase%2012A%20verification.md).

### Mobile hearing briefs and paired devices · Phase 11

Open an active case with non-private notes or items marked for the hearing bundle. Choose **Prepare for court → Mobile brief**. Review the case heading and select the individual notes, checklist items and exhibit labels you need. **Save encrypted copy** writes a text file with a new access key. Keep that key separately before closing the dialog. No automatic transfer occurs.

In **Juriva Brief Reader**, choose the file and enter its key. Search the text or source labels, enlarge the text and tick checklist items for this reading session. Locking clears temporary checks. This is a snapshot. Review the export time and confirm the current hearing date before relying on it. Anyone with both the key and the file can open it even if the case later changes or is deleted. If you lose the key, export another copy.

For a paired device, configure the [private relay](mobile/README.md) and open **Security & backups → Paired devices** in a signed-in personal workspace. Pair one case by QR and confirm the six digits from the phone. Choose **Device status → Send update** to share selected hearing material and an optional page. Review returning scans on the Mac. Use **Revoke** before removing an account or retiring a device. Disconnected devices can keep an offline copy until they reconnect.

See the [build, setup and verification notes](mobile/README.md). The paired workflow is for fictional test matters until the hosting, device, delivery and security checks are complete.

### Specialist review · Phase 10

Choose a **Practice area** when creating or editing a case. **Match matter type** uses the Civil, Criminal, Commercial, Writ or Family preset when applicable. Other types start with no preset. Choose **General** to disable defaults or select any of the 22 practice areas. This leaves the matter type, documents and common tools unchanged.

1. Open the case’s **Specialist** tab. Choose a topic. For example, in **Criminal → Incident and reporting**, compare the FIR with the charge sheet. Civil litigation pairs pleadings with evidence, and Corporate and commercial pairs agreements with diligence records.
2. Select files from this case and edit the comma-separated search terms as needed. **Find** shows up to 40 matching excerpts per side. Open the original page before using an excerpt. Text recognition and literal figure comparisons can miss details. They do not establish a contradiction or a legal conclusion.
3. Record the finding and select **Open**, **Follow up** or **Reviewed**. Save before leaving. Saved reviews are stored per case and per practice area. Switching back brings them back. Archived cases are read-only. To delete a linked document, remove the associated excerpts and save first.
4. Optionally create a task or prepare a separate editable review draft. If a saved excerpt no longer matches the current page, reselect or remove it before creating the draft. Existing drafts are independent snapshots.

Expand the named register above the review topics. **Add entry** records an item, a status, an optional date and a supporting page. Filter to the entries you want before choosing **Draft**. The register draft includes matching entries and source labels. It omits internal notes and the separate review findings. Check the preview, personal data and placeholders before saving to Drafting. Tasks and drafts remain independent if an entry changes or is removed.

- **Tax** finds passages in case files. **Read notice** suggests fields from labelled text on the chosen page. Check the reference, issuer, question, period and reply date. Numeric dates use day/month/year or ISO. Filter to one notice before drafting a reply.
- **Intellectual property** searches saved materials locally. **Open IP India** opens the [official public search](https://tmrsearch.ipindia.gov.in/tmrpublicsearch/) in a temporary Mac window for up to ten minutes. Complete verification there. Record public results manually. The window does not send case fields or import the website text. Use **Schedule task** to track a renewal.
- **Constitutional** and **Arbitration** search files and saved research, with a separate link to Indian court research. Searches use literal terms and return up to 40 passages per file and 60 overall. Unreadable pages require OCR or manual inspection.
- **Calculations** use up to two decimal places. Enter amounts without separators, including zero for unused amounts. Check all assumptions before saving. The six calculations cover simple interest, monthly support gaps, itemised losses, beneficiary allocations, admitted claim balances and royalties. Amounts are estimates based on your inputs. Eligibility, valuation, entitlement and applicable rules require professional review.
- **Build schedule** creates up to 24 tasks in one save. Supply a verified basis and one line per offset, for example `7 Review evidence`. Each line starts from the same date. Select whether to include the start and whether to move a closed final day forward. Review the preview before adding the tasks. Dates follow your existing calendar settings. Juriva does not select statutory periods, infer extensions or submit filings.

See [Phase 10 verification](Phase%2010%20verification.md) for checks and live-service limitations.

### Voice assistant · Phase 9A

Open **Voice assistant** in the desktop sidebar. From a case it starts with that matter selected. From the workspace it can find active cases by title, client, case number or CNR. Open an excluded case first to work on it. If several folders match, check the court and number before choosing.

Type or dictate **Open Sharma versus Kapoor and prepare a printable brief** in the demo workspace. Other examples include **Open court diary**, **Find Sharma**, **Last hearing**, **अगली सुनवाई** and **Prepare tomorrow’s arguments**. Briefs assemble saved material. Check any missing entries or mismatched dates. Edit the preview, save it to Drafting and review before printing or exporting. Choose **Private note** or **Draft** to dictate literal text instead of commands.

**Start listening** requests Speech and Microphone permissions in the Mac app. Each capture lasts up to 45 seconds. Use **Stop listening** to finish or **Discard audio** to cancel. The app requires on-device recognition for the selected language. Type instead when unavailable. No recording is stored. Commands cannot send client messages or change a case without review. Select **Meeting** for consented transcription and review. Juriva keeps no audio recording.

**Local case commands** can open documents, drafts, research, exhibits, the hearing history, client portal and ledger. Try **Show outstanding balance**, **Draft a client update**, **Open research for Sharma versus Kapoor** or **Add task Review witness list for case Sharma versus Kapoor**. Check the case and edit the proposed task and optional due date before saving. **Open Sharma versus Kapoor, summarise the last hearing, prepare tomorrow’s arguments and draft a client update** produces separate internal and client drafts for review. No message is sent.

#### Meetings

Confirm permission from everyone before transcribing. Start listening in **Meeting**, or paste a transcript that you have permission to use. On Mac the assistant restarts on-device recognition in short segments for up to an hour. Words can be missed between segments. Check the transcript before relying on it. The assistant extracts sentences and suggests follow-up tasks in English and Hindi using local rules. It does not identify speakers.

Check the date and edit the summary. Select only the tasks you want, or add your own. The private note excludes the raw transcript unless you opt in. One save writes the note and selected tasks together. The saved note is limited to 20,000 characters, including any transcript. Dated tasks follow existing Calendar preferences.

#### GPT Live on the owner Mac

The **GPT Live** tab uses a separate OpenAI project key. The local commands above work independently. To enable Live on the owner machine, open a local terminal in the repository and run `/usr/bin/python3 -I -S -B owner_keychain.py --setup-live`. Enter the project key only at the hidden prompt. Restart Juriva. The service reads the login Keychain entry `com.juriva.ai.backend` / `openai-live` separately from OpenRouter. The setup command only adds a new entry. Use Keychain Access to manage an existing one. A configured key still requires provider access and available billing.

Starting a call requires consent each time. Microphone audio goes to OpenAI through [GPT Live WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc), and API usage can incur charges. Check permissions and applicable data handling requirements before sharing anything confidential. Try fictional matters first. The local owner service negotiates an audio-only connection over its private socket. The webview gets the SDP answer without the provider credential. Juriva never appends the case automatically. **Preview last hearing** prefills a local excerpt for review in non-private matters. Only **Send excerpt to OpenAI** transmits that excerpt. Check the acknowledgement.

**End & review my command** brings the latest user transcript into the local command editor. The model cannot execute a workspace command, send a message or write case records. Check the target and transcript. Ending the call, changing tabs within the assistant, leaving the page or locking the workspace disconnects the peer and clears live captions. The Live conversation is independent of the on-device dictation timer.

Run `node tests/phase9-work.cjs`, `node tests/phase9-voice.cjs` and `node tests/phase9-live.cjs` with the preview server running. The latter uses real local WebRTC peers with synthetic silence and a simulated provider. The Mac smoke test checks WebKit offer generation, consent, the private socket and a reviewed draft in a disposable account. These checks do not exercise paid access, real microphone capture, speaker playback quality, recognition accuracy or live latency.

### Firm workspace · Phase 9B

Sign in to the personal Mac workspace. Select **Firm workspace → New shared folder**, choose the private matter and give the shared folder a name that every invited user may see. Staff receive only the shared copies. Open **Members**, choose a role and generate a one-time invitation for an existing Juriva account on this Mac. Give the code privately to that person. The code expires after 24 hours. The recipient signs in separately and uses **Join a folder**. Cancel a lost invitation with **Revoke**.

Owners manage members. Partners can assign tasks and request approval. Associates and partners can publish and revise shared text. Clerks see only their assigned diary entries. Partners and owners must mark these explicitly. A designated reviewer can approve a version or request changes. Clients see only current documents addressed to them, the folder name and firm name. Editing a reviewed document withdraws its review and requires a new request.

Use **Refresh** to see changes. If two people edit a document, the second save is refused. Copy pending edits before refreshing, compare versions and reconcile manually. An owner can save shared text as a new private draft. Closing a shared folder permanently removes the shared versions and activity. Shared folders are separate from personal backups. Save the revisions you need before closing a folder or deleting the owner's account.

### Connections · Phase 9C

Open **Connections** in the personal desktop workspace. For an external service, use an authorized access token from the provider and a local account label. The Mac stores this credential encrypted under the Juriva account. **Manage → Check account** requests the account identity without a document. Check the returned address or phone before sending data. An identity check alone does not establish permission to write. Tokens are supplied manually. For verified calendar accounts, use **Renew calendar access** to keep existing links. For other expired tokens, disconnect and reconnect. **Disconnect** removes the local token and associated file or event links. Revoke the provider grant separately in its own account settings.

| Service | Confirmed operation available | Token permission | Identity check |
| --- | --- | --- | --- |
| Gmail | Save a draft in the mailbox | `gmail.compose` | `openid email` |
| Outlook | Save a draft in the mailbox | `Mail.ReadWrite` | `User.Read` |
| Google Calendar | Add an event or sync selected diary dates | `calendar.events` | `openid email` required for sync |
| Outlook Calendar | Sync selected diary dates | `Calendars.ReadWrite` | `User.Read` required for sync |
| Zoom | Schedule a meeting and return a join link | `meeting:write:meeting` | `user:read:user` |
| Microsoft Teams | Create an online meeting and return a join link | `OnlineMeetings.ReadWrite` | `User.Read` |
| WhatsApp Business | Send a text to an eligible recipient | `whatsapp_business_messaging` and phone number ID | `whatsapp_business_management` |
| Google Drive | Upload and compare text copies | `drive.file` | `openid email` |
| OneDrive | Upload and compare text copies | `Files.ReadWrite` | `User.Read` |

For Google API scopes such as `drive.file` use the provider's full scope URI, for example `https://www.googleapis.com/auth/drive.file`. Check provider access and policy before using any integration. Calendar and meeting actions do not invite attendees. Never retry an unconfirmed operation without checking the provider first.

Cloud sync runs on request for selected UTF-8 text. Upload creates a separate file with a random name. Compare by provider file ID. Juriva keeps hashes for the last 100 uploads per connection. If both copies changed, compare the two versions, edit the proposed text and save a new private draft. No background mirror or automatic overwrite runs. Remote files are readable by the provider and anyone with access there.

**Word and digital signatures** works without a provider. Save a DOCX copy or sign the exact bytes of a chosen file up to 25 MB. Keep the resulting signature file separate. Verification checks the signature and file digest. Independently compare the displayed key fingerprint with the signer. These local signatures have no third-party certificate or trusted timestamp. The signing key and connected credentials stay outside portable case backups.

See [Phase 9 verification](Phase%209%20verification.md) for test coverage and remaining live checks.

### Case Agent

Open a case and select **Case Agent**. Add files in **Documents**. Choose a skill or write an instruction. Select the relevant notes, research, drafts or file sections. **Build template** copies records into a local outline. It does not interpret instructions. **Review AI task** previews the material before sending it.

Chat and Case Agent share the Juriva AI service. The default is Astra 6.3 (`openai/gpt-6.3-astra`) via OpenRouter. The company credential is managed outside the app. There is no user credential prompt or automatic fallback. A successful status check means the local service has a credential. Only an actual completion checks provider availability.

A task uses up to two billable calls. The first receives the task and approved source labels to choose a skill and source IDs. The second receives the task and the chosen records to propose a document. Stop prevents further steps and discards late results. It cannot recall a request already sent. Check the selected text, including prior drafts, for sensitive details. Juriva checks that returned excerpts occur in the referenced text after whitespace normalization. The lawyer must check meaning, claims and law independently.

Review and edit the working copy, then save a new draft or export a PDF. The desktop app keeps local recovery copies of working draft titles and text. Review questions and excerpts are separate from the saved title and text. **Include current draft** adds a snapshot for revision. Nothing is emailed, signed or filed. Mac uses PDFKit for text PDFs and Core Text for paginated A4 output. Upload limits are 25 MB per file. Text extraction accepts up to 250 pages and 1.5 million characters. Use up to 80 selected records and 60,000 characters per task. Case Agent and Ask documents share the Mac reader for TXT, PDF, DOCX, PNG and JPEG, including local OCR for images and scanned pages. The browser preview supports templates, TXT sources and printing. The browser preview is independent of the Mac owner service.

Run `node tests/agent.cjs` with the local server running and `cargo test --manifest-path src-tauri/Cargo.toml --release` for native checks. The browser tests simulate OpenRouter. Do not use real client material.

### Zoom

Use **View → Zoom Out**, **Zoom In** or **Actual Size** in the desktop app. Press Command or Control with **−**, **+** (or **=**) and **0**. Zoom ranges from 50% to 200%. The app remembers the last level across launches. The browser preview uses the browser’s own zoom shortcuts.

### Browser-only Horizon design preview

Choose **Sign in** at the bottom of the Folder Desk sidebar. Use **Fill sample email**, then **Continue** and **Fill sample password**, or try the one-time code `247815`. Choose **Sign up** to preview registration. **Workspace** or Escape closes the preview and returns to the open case. The preview has no authentication service, sends no email and does not change access to local cases. Use fictional details only.

### Developer builds

From the repository root, install the Tauri 2 platform prerequisites, stable Rust, Node with npm and Python 3. Python prepares the sandboxed assets during the build. Windows uses the Python command `python` and macOS uses `python3`.

```sh
npm ci
npm run desktop
npm run desktop:build
```

The platform configuration produces an app bundle and DMG on macOS and targets a per-user NSIS installer on Windows. Only the Apple Silicon build has been tested. Build outputs normally live under `src-tauri/target/release/bundle`. A custom `CARGO_TARGET_DIR` moves them to that directory's `release/bundle` folder. For an app-only macOS build use `npm run desktop:build -- --bundles app`.

On the owner Mac, the packaged service starts in an isolated Python interpreter and retrieves the dedicated credential from the login Keychain under `com.juriva.ai.backend` and account `openrouter-desktop`. The credential is never included in the package. The desktop client uses a private per-launch Unix socket. The service stops on app exit. The Mac needs /usr/bin/python3 with the standard library. Without this owner setup the offline workspace remains available. The installer alone does not enable AI for another user. A hosted authenticated service with per-account access and usage controls is still needed before multi-user distribution. Never ship a shared provider credential to clients.

Run `python3 -m unittest discover -s tests -p "test_*.py"` for service checks. The native smoke test requires the Python package `pypdf` to check PDF text and bookmark destinations. Run the smoke-test binary through `python3 tests/native-backend.py path/to/juriva` so it uses the test service with simulated responses.

The app uses the OS save panel for file and draft exports. The native smoke test is compiled separately with `custom-protocol,smoke-test` and a test identifier. It exercises desktop enrollment, a fresh sign-in, sign-out, the sample file, chat, billing and research with a temporary database. The browser tests in `tests/local-account.cjs` and `tests/verification-timeout.cjs` simulate desktop calls for account flows, delayed replies and expiry after sleep. Rust tests cover encrypted persistence, account separation, OTP replay, lockout, password changes and recovery. Do not enable that feature in distributed builds.

## Browser preview

Run from the repository root with Python 3.

```sh
python3 serve.py
```

Open [the workspace](http://127.0.0.1:5184/). Choose **Try a sample case** and **Prepare for court** to preview the A4 hearing brief. Use **New case** to start empty. Add documents, then link a note to a file and an optional page. The brief includes all non-private notes and their references. Review it before printing. Files remain separate.

- This is a single-browser preview for fictional data. IndexedDB is specific to the browser profile, host and port. Clearing site data or losing the profile can remove every case. No app-level encryption, login, backup or sync is provided.
- Case search looks at metadata. Within a case, overview search covers note text, filenames, research records and drafts. Excluding a case from global search does not restrict access to it. The desktop diary includes each active case’s next hearing, recorded hearing outcomes and dated open tasks.
- Uploads accept nonempty PDF, DOCX, TXT, JPEG or PNG files up to 25 MB each. The browser preview supports TXT and image OCR when the language packs are present. PDF and DOCX extraction require the Mac app. Quote matching does not check legal authority.
- To run the browser regression suite, start the server above and run `node tests/workspace.cjs`, `node tests/case-chat.cjs` and `node tests/tools.cjs` in an environment with Playwright and Google Chrome. It uses an isolated browser context and fictional fixtures.

## Folder Desk and chat

Folder Desk is the default layout. Open the [desktop demo](http://127.0.0.1:5184/?demo=1&ui=desk#cases) for six fictional matters with sample invoices. The demo and personal workspace use separate local databases. Billing is manual. On windows up to 990 pixels wide, Menu opens navigation above the current screen. The classic view is available at [this link](http://127.0.0.1:5184/?ui=classic#cases).

Folder Desk starts in **Astra 6.3** mode. Enter and the arrow send directly. Stop discards a pending response. A request already sent can still incur usage. Choose **Local** for offline lookup. Quick prompts follow the chosen mode. Shift+Enter adds a line. The separate browser preview can use a development server secret via `OPENROUTER_API_KEY` at server startup. Keep the preview loopback-only. Do not expose this development HTTP server publicly.

In AI mode, chat sends only the submitted question by default. Use **Context** to include specific sections for one message. Checkboxes reset after sending. No file bodies, private notes or invoices are attached automatically. Check the exact text, especially previous replies and drafts, for sensitive content before sending. Use fictional information only. API usage can incur costs. Answers are stored locally in the case chat and can be edited via **Save as draft**. Check every citation and factual claim. There is no live voice or web search.

For desktop navigation, see [Phase 2 verification](Phase%202%20verification.md). Run `node tests/client-intake.cjs`, `node tests/zoom.cjs`, `node tests/resize.cjs`, `node tests/desk.cjs` and `node tests/ai.cjs` with the server running. Use `python3 -m unittest discover -s tests` for backend checks. Chat tests simulate the external provider.

## Desktop colour comparison

[Try Sapphire, Jade, Iris and Ember](http://127.0.0.1:5184/?demo=1&compare=colors&look=sapphire#cases) in the fictional demo. The selection stays in the URL, separate from your own workspace. Tool previews receive only a palette name. Run `node tests/palettes.cjs` to check the picker, case chat and the sandboxed Bare Acts preview.

## Inside a case

The home screen lists all open cases. [Explore six fictional cases](http://127.0.0.1:5184/?demo=1&ui=desk#cases) in a separate demo database. Use **My workspace** to return to your own cases. Archived cases are available in **Archived**. Each folder owns its own conversation, research records and drafts alongside its documents and notes. All appear immediately in the workspace. Open **Chat** to expand the conversation. Enter sends a message and Shift+Enter inserts a line break.

The local chat looks up saved case details and non-private records using keywords. It does not read attachments, generate legal advice or call an AI provider. Replies are saved snapshots and may become outdated when records change. Unsent prompts stay in memory until the page is closed or reloaded. Research is a manual citation notebook. Drafts are editable plain text with a download option. Chat, research and drafts are excluded from the hearing brief.

## All tools

**All tools → Legal research** searches saved research, notes, drafts and filenames. It excludes private notes. Searches across cases also exclude archived and search-excluded cases. From **Case tools** the search is limited to that case. Use **Add research** to save a source and findings. Desktop tools open their working screens or prompt for a case. Access and security need a signed-in personal desktop account. The translation example and explicitly requested examples use sandboxed fictional previews. Run `node tests/research.cjs` for search and isolation checks. The working diary, files, notes and hearing brief remain in the main workspace. Preview controls do not connect to AI, account settings or other services.

Run `npm ci` before preparing the app. The server copies the prototype assets into `app/premium/` and builds the offline OCR packs in `app/ocr/` from the installed dependencies at startup. Both output directories are ignored by Git. Run `python3 serve.py --prepare` after changing the prototype while the server is running.

## Premium UI design reference


Design specs and a clickable prototype for the JURIVA Premium UI.

## What's here
- `Premium UI/` – 14 feature spec PDFs (how each feature works, UI animations, hover states), Desktop, Tablet and Mobile screens 01–32, hover references, theme previews.
- `Premium UI/Prototype/` – static HTML prototype (no build step).
- `Feature coverage.md` – what parts of each feature's workflow the prototype covers, and what's left.

## Run the prototype
```powershell
cd "Premium UI/Prototype"; python -m http.server 5173
```
Open http://localhost:5173. Add-ons: `?t=1`…`?t=5` palettes, `#/m/sharma/<tool>` to open a tool (overview, documents, assistant, research, summary, docqa, drafting, contract, diary, acts, translate, arguments, access), `&modal=new|export|hearing|delete|invite` for dialogs.

## Desktop AI design collection

Open [the desktop concepts](http://127.0.0.1:5184/concepts/) after starting the server. The assistant preview also has a **15 AI designs** link. Star favourites, use **Compare** to place two designs side by side, or open a design and press ← / → to switch, V for the voice demo and Esc to return. Commands and sample responses are scripted. The concepts have no microphone, network or case data access in their demo logic. Only the design shortlist is saved in the browser.

Run `node tests/concepts.cjs` with Chrome and Playwright to test the collection.
