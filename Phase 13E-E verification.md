# Phase 13E-E · Court monitoring

This desktop milestone addresses JV-194 and the read-only portion of JV-195 in the [original audit](audit/phase13.csv).

## What the Mac app checks

- Following a Delhi High Court case enables checks of the [public PDF index](https://delhihighcourt.nic.in/web/index.php/cause-lists/cause-list). The parser accepts dated links on the first page within today through seven calendar days ahead, India time. It accepts only the court’s own cause-list file paths. The native commands require an unlocked vault, bound the response size, and reject redirects. A shared PDF is downloaded once per scan. Identifiers are compared on the device.
- A direct PDF monitor follows a fixed URL entered by the user. A new publication at a different address requires a new URL. Pasted text is checked against active matters at the selected court. A hidden private matter can still be monitored if explicitly enrolled. The private-case checkbox controls visibility.
- Matching uses a CNR or case number with identifier boundaries. Formatting, missing case types, unrecognized headings, split lines, scans and partial lists can cause missed or ambiguous results. Each document contributes up to 25 matching lines per case. A proposed item or room needs confirmation. The automatic date comes from the index, so verify the printed date and any supplementary lists.
- Checks run on startup and at 30-minute intervals while unlocked. The latest matches stay in memory. Changed or missing matches and failed checks generate generic in-app notices outside Court updates. A check cannot cancel or move a hearing. Review expires after one hour or at the change of Indian date. Incomplete or changed results block confirmation. The published-page preview fetches the PDF again and checks the selected line. A reviewed update stores the new listing and a source receipt in the case. The receipt includes the URL, page, check and review times, match count and a fingerprint. Restored copies start with monitoring disabled.
- With a followed Delhi matter in view, Juriva requests the [court display board](https://delhihighcourt.nic.in/app/display-board) every minute while visible. The default view shows rooms for today’s saved hearings. **All rooms** includes the registrar rooms. The board legend distinguishes an exhausted board from a room out of session. Juriva discards a failed reading, an observation older than 90 seconds, or one from a previous Indian date. “First seen” refers to local observation of an item. The source may lag or repeat old data. Confirm status with the court.

## Verification and remaining limits

The opt-in Mac check with `JURIVA_TEST_DELHI=1` read 60 rooms and extracted one currently published PDF through the signed-in native command path. The identifier was fictional. The live check established retrieval and extraction only. No client information was used. Local tests in `tests/phase13ee.cjs` exercise positive matching, board mapping, source restrictions, stale updates, changing publications, page previews, expired readings, outages, scheduled checks, duplicate suppression, private and archived cases, manual review and narrow windows.

Across the full and focused runs, 65 distinct browser suites, 54 Rust tests, 20 Python tests and two Mac smoke runs passed. The normal development bundle, packaged services and executable were checked separately.

Automatic discovery currently covers Delhi High Court only. Verified sitting start times and a judge-authorized status switch require a trusted data source and court authorization. Juriva provides no control to change the official board. Closed-app notifications and production distribution are outside this milestone.
