//! An archive holds only saved personal cases. The encrypted header binds the
//! count, followed by each case and its attachments in document order.
use super::*;
use std::{
    collections::HashSet,
    fs::File,
    io::{Read, Seek, Write},
    path::PathBuf,
};
use tauri_plugin_dialog::DialogExt;
use tempfile::NamedTempFile;

const MAGIC: &[u8; 8] = b"JURIVA01";
const BAD: &str = "Cannot verify this backup. Check its password, version and file integrity.";
const IO: &str = "Could not read or write the backup. Check the destination and available space.";
const INVALID_RECORD: &str = "A case or attachment is incomplete. No cases were imported.";
const MAX_CASE: usize = 64 * 1024 * 1024;
const KEEP: usize = 3;
fn io<T>(_: T) -> String {
    IO.into()
}
fn bad<T>(_: T) -> String {
    BAD.into()
}

struct Archive<'a> {
    file: &'a mut File,
    key: Key,
    context: String,
    index: u64,
}
impl<'a> Archive<'a> {
    fn start(
        file: &'a mut File,
        s: &Session,
        password: Option<&str>,
        writing: bool,
    ) -> Result<Self> {
        let mut salt = [0u8; 16];
        if writing {
            salt = bytes();
            file.write_all(MAGIC).map_err(io)?;
            file.write_all(&salt).map_err(io)?;
        } else {
            file.rewind().map_err(io)?;
            let mut magic = [0u8; 8];
            file.read_exact(&mut magic).map_err(bad)?;
            if &magic != MAGIC {
                return Err(BAD.into());
            }
            file.read_exact(&mut salt).map_err(bad)?;
        }
        let key = match password {
            Some(p) => {
                validate_password(p)?;
                derive(p, &salt)?
            }
            None => s.key.clone(),
        };
        let context = format!(
            "backup/1/{}/{}",
            if password.is_some() {
                "portable"
            } else {
                "local"
            },
            URL_SAFE_NO_PAD.encode(salt)
        );
        Ok(Self {
            file,
            key,
            context,
            index: 0,
        })
    }
    fn aad(&mut self) -> String {
        self.index += 1;
        format!("{}/{}", self.context, self.index)
    }
    fn write(&mut self, raw: &[u8]) -> Result<()> {
        if raw.len() > MAX_CASE {
            return Err("Case exceeds the 64 MiB backup record limit.".into());
        }
        let label = self.aad();
        let blob = seal(&self.key, &label, raw)?;
        self.file
            .write_all(&(blob.len() as u32).to_be_bytes())
            .map_err(io)?;
        self.file.write_all(&blob).map_err(io)
    }
    fn read(&mut self, limit: usize) -> Result<Zeroizing<Vec<u8>>> {
        let mut n = [0; 4];
        self.file.read_exact(&mut n).map_err(bad)?;
        let size = u32::from_be_bytes(n) as usize;
        if size < 28 || size > limit + 28 {
            return Err(BAD.into());
        }
        let mut blob = vec![0; size];
        self.file.read_exact(&mut blob).map_err(bad)?;
        let label = self.aad();
        open(&self.key, &label, &blob).map_err(bad)
    }
}

fn records(v: &Value) -> Result<&Vec<Value>> {
    v.as_array().ok_or_else(|| INVALID_RECORD.into())
}
// Keep preparation links inside the same matter on save and on restore.
fn validate_preparation(v: &Value) -> Result<()> {
    let tasks = v["register"]["tasks"].as_array().into_iter().flatten();
    let Some(data) = v.get("preparation") else {
        if tasks.clone().any(|task| task.get("prepId").is_some()) {
            return Err(INVALID_RECORD.into());
        }
        return Ok(());
    };
    let rows = records(data)?;
    let docs: HashSet<_> = records(&v["docs"])?
        .iter()
        .filter_map(|r| r["id"].as_str())
        .collect();
    let authorities: HashSet<_> = v["research"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|r| {
            r["evidence"]["excerpt"]
                .as_str()
                .is_some_and(|s| !s.trim().is_empty())
                && r["evidence"]["page"].as_u64().is_some_and(|n| n > 0)
                && r["evidence"]["key"].is_string()
                && r["evidence"]["checked"].is_string()
        })
        .filter_map(|r| r["id"].as_str())
        .collect();
    let mut all = HashSet::new();
    let mut passages = HashSet::new();
    let mut issues = HashSet::new();
    let mut assessments = HashSet::new();
    for row in rows {
        let id = checked_id(field(row, "id")?)?;
        if !all.insert(id) || field(row, "title")?.trim().is_empty() {
            return Err(INVALID_RECORD.into());
        }
        if row["kind"] == "argument" {
            issues.insert(id);
        }
        if row["kind"] == "assessment" {
            assessments.insert(id);
        }
        if row["kind"] == "passage" {
            passages.insert(id);
            if !docs.contains(field(row, "source")?)
                || !field(row, "page")?
                    .parse::<u32>()
                    .is_ok_and(|p| (1..=99999).contains(&p))
                || field(row, "quote")?.trim().is_empty()
            {
                return Err("Check the preparation passage, document and page.".into());
            }
        }
    }
    for task in tasks {
        if let Some(id) = task.get("prepId") {
            if !assessments.contains(id.as_str().ok_or(INVALID_RECORD)?) {
                return Err(INVALID_RECORD.into());
            }
        }
    }
    let links = |ids: &Value, allowed: &HashSet<&str>| -> Result<()> {
        let mut used = HashSet::new();
        for id in records(ids)? {
            let key = id.as_str().ok_or(INVALID_RECORD)?;
            if !used.insert(key) || !allowed.contains(key) {
                return Err("Check the evidence and authority links in Preparation.".into());
            }
        }
        Ok(())
    };
    for row in rows {
        let keys: &[&str] = match field(row, "kind")? {
            "passage" => continue,
            "assessment" => {
                if let Some(id) = row.get("issueId") {
                    let id = id.as_str().ok_or(INVALID_RECORD)?;
                    if !id.is_empty() && !issues.contains(id) {
                        return Err(INVALID_RECORD.into());
                    }
                }
                if row.get("resolved").is_some_and(|v| !v.is_boolean()) {
                    return Err(INVALID_RECORD.into());
                }
                &["category", "detail"]
            }
            "argument" => {
                links(&row["authorities"], &authorities)?;
                if let Some(other) = row.get("contrary") {
                    links(other, &authorities)?;
                    let support = records(&row["authorities"])?;
                    if records(other)?.iter().any(|id| support.contains(id)) {
                        return Err(INVALID_RECORD.into());
                    }
                }
                if let Some(id) = row.get("pleading") {
                    if !id.as_str().ok_or(INVALID_RECORD)?.is_empty()
                        && !records(&row["facts"])?.contains(id)
                    {
                        return Err(INVALID_RECORD.into());
                    }
                }
                &[
                    "position",
                    "opponent",
                    "counter",
                    "reply",
                    "alternative",
                    "oral",
                ]
            }
            "witness" => {
                if let Some(plan) = row.get("cross") {
                    let steps = records(plan)?;
                    if steps.len() > 100 {
                        return Err(INVALID_RECORD.into());
                    }
                    for step in steps {
                        let ids = records(&step["facts"])?;
                        if !(1..=2).contains(&ids.len())
                            || ids.iter().any(|id| {
                                !row["facts"]
                                    .as_array()
                                    .is_some_and(|list| list.contains(id))
                            })
                            || field(step, "question")?.trim().is_empty()
                            || !matches!(field(step, "outcome")?, "" | "yes" | "no" | "unknown")
                        {
                            return Err(INVALID_RECORD.into());
                        }
                        links(&step["facts"], &passages)?;
                        for key in ["question", "yes", "no", "unknown", "answer"] {
                            if field(step, key)?.chars().count() > 2000 {
                                return Err(INVALID_RECORD.into());
                            }
                        }
                    }
                }
                &["role", "comparison", "questions", "notes"]
            }
            _ => return Err(INVALID_RECORD.into()),
        };
        links(&row["facts"], &passages)?;
        for key in keys {
            field(row, key)?;
        }
    }
    Ok(())
}

// Recheck the financial relationships on both normal writes and portable imports.
// Older invoices without detailed entries retain their single paid flag.
fn validate_finances(v: &Value) -> Result<()> {
    const INVALID: &str = "Review invoice lines, payments and retainer balance.";
    let amount = |r: &Value| {
        r["paise"]
            .as_u64()
            .filter(|n| (1..=99_999_999_900).contains(n))
            .ok_or(INVALID)
    };
    let mut entries = std::collections::HashMap::new();
    let mut credit = 0u64;
    let mut ids = HashSet::new();
    if let Some(rows) = v.get("ledger") {
        for e in records(rows)? {
            let id = checked_id(field(e, "id")?)?;
            let paise = amount(e)?;
            if !ids.insert(id) {
                return Err(INVALID.into());
            }
            match field(e, "kind")? {
                "Retainer" => credit += paise,
                "Expense" if e["internal"] == true => (),
                "Hourly" | "Expense" | "Fixed fee" => {
                    entries.insert(id, paise);
                }
                _ => return Err(INVALID.into()),
            }
        }
    }
    let mut references = HashSet::new();
    if let Some(rows) = v.get("invoices") {
        for r in records(rows)? {
            if let Some(lines) = r.get("lines") {
                let mut base = 0;
                for id in records(lines)? {
                    base += entries.remove(id.as_str().ok_or(INVALID)?).ok_or(INVALID)?;
                }
                let tax = r["tax"].as_u64().filter(|n| *n <= base).ok_or(INVALID)?;
                if base == 0
                    || r["base"] != base
                    || base + tax != amount(r)?
                    || records(&r["details"])?.len() != records(lines)?.len()
                {
                    return Err(INVALID.into());
                }
            }
            if let Some(payments) = r.get("payments") {
                let mut paid = 0;
                for p in records(payments)? {
                    let reference = field(p, "reference")?.trim().to_lowercase();
                    if reference.is_empty() || !references.insert(reference) {
                        return Err(INVALID.into());
                    }
                    let paise = amount(p)?;
                    paid += paise;
                    if p["kind"] == "Retainer" {
                        credit = credit.checked_sub(paise).ok_or(INVALID)?;
                    }
                }
                let total = amount(r)?;
                if paid > total || r["paid"] != (paid == total) {
                    return Err(INVALID.into());
                }
            }
        }
    }
    Ok(())
}

// Records introduced by 0.6 are optional on old vaults. Only case-local
// document identifiers may be referenced, including on a portable import.
// Reviews are case-bound, including those retained after changing a preset.
// The reader checks offsets against current OCR before reusing an excerpt.
fn validate_reviews(v: &Value) -> Result<()> {
    for k in ["practiceArea", "lastReview"] {
        if let Some(raw) = v.get(k) {
            let name = raw.as_str().ok_or(INVALID_RECORD)?;
            if !name.is_empty() {
                checked_id(name)?;
            }
        }
    }
    let Some(raw) = v.get("specialistReviews") else {
        return Ok(());
    };
    let rows = records(raw)?;
    if rows.len() > 256 {
        return Err(INVALID_RECORD.into());
    }
    let docs: HashSet<_> = records(&v["docs"])?
        .iter()
        .filter_map(|d| d["id"].as_str())
        .collect();
    let mut seen = HashSet::new();
    for row in rows {
        let area = checked_id(field(row, "area")?)?;
        let issue = checked_id(field(row, "issue")?)?;
        let state = field(row, "state")?;
        let finding = field(row, "finding")?;
        if !seen.insert((area, issue))
            || !matches!(state, "Open" | "Reviewed" | "Follow up")
            || finding.chars().count() > 6000
            || (state != "Open" && finding.trim().is_empty())
        {
            return Err(INVALID_RECORD.into());
        }
        for (side, clip) in row["clips"].as_object().ok_or(INVALID_RECORD)? {
            let quote = field(clip, "quote")?;
            if !matches!(side.as_str(), "left" | "right")
                || !docs.contains(field(clip, "source")?)
                || !matches!(clip["page"].as_u64(), Some(1..=99999))
                || !matches!(clip["offset"].as_u64(), Some(0..=100_000_000))
                || quote.trim().is_empty()
                || quote.chars().count() > 400
            {
                return Err(INVALID_RECORD.into());
            }
        }
    }
    Ok(())
}

#[test]
fn specialist_links_cannot_leave_the_case() {
    let row = json!({"area":"civil","issue":"facts","finding":"Check the receipt","state":"Reviewed","clips":{"left":{"source":"document1","page":1,"offset":0,"quote":"Received"}}});
    let case =
        json!({"docs":[{"id":"document1"}],"specialistReviews":[row],"practiceArea":"criminal"});
    validate_reviews(&case).unwrap();
    validate_reviews(&json!({"id":"old"})).unwrap();
    for (pointer, value) in [
        ("/practiceArea", json!({})),
        ("/specialistReviews/0/state", json!("approved")),
        ("/specialistReviews/0/finding", json!(" ")),
        ("/specialistReviews/0/clips/left/source", json!("elsewhere")),
        ("/specialistReviews/0/clips/left/page", json!(0)),
        ("/specialistReviews/0/clips/left/offset", json!(-1)),
        (
            "/specialistReviews/0/clips/left/quote",
            json!("a".repeat(401)),
        ),
        ("/specialistReviews", json!([row, row])),
    ] {
        let mut invalid = case.clone();
        *invalid.pointer_mut(pointer).unwrap() = value;
        assert!(validate_reviews(&invalid).is_err(), "{pointer}");
    }
}

// Entries survive preset changes. Reject dangling case links and malformed
// fields on both vault writes and imports. Derived totals are never trusted.
fn validate_entries(v: &Value) -> Result<()> {
    let Some(raw) = v.get("specialistEntries") else {
        return Ok(());
    };
    let rows = records(raw)?;
    if rows.len() > 1000 {
        return Err(INVALID_RECORD.into());
    }
    let docs: HashSet<_> = records(&v["docs"])?
        .iter()
        .filter_map(|d| d["id"].as_str())
        .collect();
    let mut ids = HashSet::new();
    for row in rows {
        let title = field(row, "title")?;
        let source = field(row, "source")?;
        let page = row["page"].as_u64().ok_or(INVALID_RECORD)?;
        let date = field(row, "date")?;
        let currency = field(row, "currency")?;
        let values = row["values"].as_object().ok_or(INVALID_RECORD)?;
        checked_id(field(row, "area")?)?;
        if !ids.insert(checked_id(field(row, "id")?)?)
            || title.trim().is_empty()
            || title.chars().count() > 240
            || field(row, "stage")?.trim().is_empty()
            || field(row, "stage")?.len() > 100
            || field(row, "detail")?.chars().count() > 12000
            || (!date.is_empty() && !valid_entry_date(date))
            || (!currency.is_empty()
                && (currency.len() != 3 || !currency.bytes().all(|b| b.is_ascii_uppercase())))
            || (source.is_empty() && page != 0)
            || (!source.is_empty() && (!(1..=99999).contains(&page) || !docs.contains(source)))
            || values.len() > 20
        {
            return Err(INVALID_RECORD.into());
        }
        for (name, text) in values {
            checked_id(name)?;
            if text.as_str().ok_or(INVALID_RECORD)?.chars().count() > 12000 {
                return Err(INVALID_RECORD.into());
            }
        }
    }
    Ok(())
}
fn valid_entry_date(date: &str) -> bool {
    let raw = date.as_bytes();
    if raw.len() != 10
        || raw[4] != b'-'
        || raw[7] != b'-'
        || !raw
            .iter()
            .enumerate()
            .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit())
    {
        return false;
    }
    let year = date[..4].parse::<u32>().unwrap_or_default();
    let limit = match &date[5..7] {
        "02" if year.is_multiple_of(400)
            || (year.is_multiple_of(4) && !year.is_multiple_of(100)) =>
        {
            29
        }
        "02" => 28,
        "04" | "06" | "09" | "11" => 30,
        "01" | "03" | "05" | "07" | "08" | "10" | "12" => 31,
        _ => 0,
    };
    year > 0 && (1..=limit).contains(&date[8..].parse::<u32>().unwrap_or_default())
}
#[test]
fn specialist_register_integrity() {
    let row = json!({"id":"entry","area":"tax","title":"Notice","date":"2028-02-29","stage":"Drafted","currency":"","source":"doc","page":1,"detail":"","values":{"reply":"Reply draft"}});
    let case = json!({"docs":[{"id":"doc"}],"specialistEntries":[row]});
    validate_entries(&case).unwrap();
    for (key, bad) in [
        ("page", json!(0)),
        ("source", json!("other")),
        ("source", json!("")),
        ("title", json!(" ")),
        ("date", json!("2027-02-29")),
        ("date", json!("2026-04-31")),
        ("values", json!({"a":false})),
        ("currency", json!("1")),
    ] {
        let mut invalid = case.clone();
        invalid["specialistEntries"][0][key] = bad;
        assert!(validate_entries(&invalid).is_err(), "{key}");
    }
    assert!(
        validate_entries(&json!({"docs":[{"id":"doc"}],"specialistEntries":[row,row]})).is_err()
    );
}
fn valid_limitation(task: &Value, p: &Value) -> Result<bool> {
    let count = field(p, "days")?.parse::<u32>().unwrap_or(0);
    let unit = field(p, "unit")?;
    let first = field(p, "first")?;
    let max = match unit {
        "days" | "working" => 36500,
        "months" => 1200,
        "years" => 100,
        _ => return Ok(false),
    };
    let proposed = match field(p, "rule")? {
        "manual" => None,
        "116a" => Some(90),
        "116b" | "117" | "124" => Some(30),
        _ => return Ok(false),
    };
    let start = field(p, "start")?;
    let from = field(p, "copyFrom")?;
    let to = field(p, "copyTo")?;
    Ok(field(task, "category")? == "Limitation date"
        && valid_entry_date(field(task, "date")?)
        && valid_entry_date(start)
        && !field(p, "basis")?.trim().is_empty()
        && (1..=max).contains(&count)
        && matches!(first, "exclude" | "include")
        && proposed.is_none_or(|n| n == count && first == "exclude" && unit == "days")
        && ((from.is_empty() && to.is_empty())
            || (valid_entry_date(from) && valid_entry_date(to) && start <= from && from <= to))
        && ["roll", "weekends", "sundays", "alerts"]
            .iter()
            .all(|k| p[*k].is_boolean())
        && field(p, "extra")?
            .split(", ")
            .all(|d| d.is_empty() || valid_entry_date(d)))
}

#[test]
fn limitation_record_review() {
    let task = json!({"date":"2028-03-30","category":"Limitation date"});
    let p = json!({"rule":"124","unit":"days","days":"30","first":"exclude","start":"2028-02-29",
        "basis":"Order","copyFrom":"","copyTo":"","extra":"","roll":true,"weekends":false,
        "sundays":true,"alerts":true});
    assert!(valid_limitation(&task, &p).unwrap());
    for (key, value) in [
        ("days", json!("90")),
        ("first", json!("include")),
        ("start", json!("2027-02-29")),
        ("copyTo", json!("2028-03-02")),
        ("alerts", json!("yes")),
    ] {
        let mut bad = p.clone();
        bad[key] = value;
        assert!(!valid_limitation(&task, &bad).unwrap());
    }
}

pub(super) fn validate_register(v: &Value) -> Result<()> {
    requests::validate(v)?;
    validate_entries(v)?;
    validate_reviews(v)?;
    validate_preparation(v)?;
    validate_finances(v)?;
    // Invoice IDs change on restore. Link fees by the case-local hearing ID.
    let mut charged = HashSet::new();
    if let Some(invoices) = v.get("invoices") {
        for invoice in records(invoices)? {
            if let Some(link) = invoice.get("hearingId") {
                let id = checked_id(link.as_str().ok_or(INVALID_RECORD)?)?;
                if !charged.insert(id)
                    || !v["register"]["hearings"]
                        .as_array()
                        .is_some_and(|rows| rows.iter().any(|h| h["id"] == id))
                    || !matches!(invoice["paise"].as_u64(), Some(1..=99_999_999_900))
                {
                    return Err(
                        "Check the hearing fee. Each hearing can have one linked invoice.".into(),
                    );
                }
            }
        }
    }
    if let Some(title) = v.get("mainTitle") {
        if title.as_str().is_none_or(|s| s.trim().is_empty()) {
            return Err(INVALID_RECORD.into());
        }
    }
    let mut threads = std::collections::HashSet::new();
    if let Some(items) = v.get("threads") {
        for thread in records(items)? {
            let id = checked_id(field(thread, "id")?)?;
            if id == "main"
                || id.bytes().all(|b| b.is_ascii_digit())
                || !threads.insert(id)
                || field(thread, "title")?.trim().is_empty()
            {
                return Err(INVALID_RECORD.into());
            }
        }
    }
    if let Some(chat) = v.get("chat") {
        for turn in records(chat)? {
            if let Some(thread) = turn.get("thread") {
                if !threads.contains(thread.as_str().ok_or(INVALID_RECORD)?) {
                    return Err(INVALID_RECORD.into());
                }
            }
        }
    }
    if let Some(activity) = v.get("activity") {
        for event in records(activity)? {
            field(event, "label")?;
            if !event["at"].is_u64() {
                return Err(INVALID_RECORD.into());
            }
        }
    }
    let Some(reg) = v.get("register") else {
        return Ok(());
    };
    let reg = reg.as_object().ok_or(INVALID_RECORD)?;
    let docs = records(&v["docs"])?
        .iter()
        .filter_map(|d| d["id"].as_str())
        .collect::<HashSet<_>>();
    for (group, rows) in reg {
        if !matches!(
            group.as_str(),
            "people" | "events" | "exhibits" | "tasks" | "hearings" | "closures"
        ) {
            return Err(INVALID_RECORD.into());
        }
        let mut ids = HashSet::new();
        let mut numbers = HashSet::new();
        for r in records(rows)? {
            if !ids.insert(checked_id(field(r, "id")?)?) || field(r, "title")?.trim().is_empty() {
                return Err(INVALID_RECORD.into());
            }
            for (key, value) in r.as_object().ok_or(INVALID_RECORD)? {
                let valid = match key.as_str() {
                    "bundle" | "informed" | "done" => value.is_boolean(),
                    "updated" => value.is_u64(),
                    "limitation" if group == "tasks" => valid_limitation(r, value)?,
                    "responses" if group == "exhibits" => {
                        let mut ids = HashSet::new();
                        for response in records(value)? {
                            let id = checked_id(field(response, "id")?)?;
                            if !ids.insert(id)
                                || field(response, "party")?.trim().is_empty()
                                || !response
                                    .as_object()
                                    .ok_or(INVALID_RECORD)?
                                    .values()
                                    .all(Value::is_string)
                            {
                                return Err(INVALID_RECORD.into());
                            }
                            if let Some(file) =
                                response["pleading"].as_str().filter(|v| !v.is_empty())
                            {
                                if !docs.contains(file) {
                                    return Err(INVALID_RECORD.into());
                                }
                            }
                        }
                        true
                    }
                    _ => value.is_string(),
                };
                if !valid {
                    return Err(INVALID_RECORD.into());
                }
            }
            if matches!(group.as_str(), "events" | "hearings" | "closures")
                && field(r, "date")?.is_empty()
            {
                return Err(INVALID_RECORD.into());
            }
            if group == "exhibits" {
                let number = field(r, "number")?
                    .split_whitespace()
                    .collect::<String>()
                    .to_lowercase();
                if number.is_empty() || !numbers.insert(number) {
                    return Err("Use a unique exhibit number.".into());
                }
            }
            for key in ["source", "pleading", "certifiedFile"] {
                if let Some(doc) = r[key].as_str().filter(|s| !s.is_empty()) {
                    if !docs.contains(doc) {
                        return Err("A linked document is missing from this case.".into());
                    }
                }
            }
        }
    }
    Ok(())
}

pub(super) fn validate(v: &Value) -> Result<()> {
    validate_register(v)?;
    checked_id(field(v, "id")?)?;
    field(v, "title")?;
    for k in [
        "client", "number", "stage", "court", "date", "time", "kind", "cnr", "owner", "bench",
        "room", "purpose", "team", "members",
    ] {
        if v.get(k).is_some() {
            field(v, k)?;
        }
    }
    for name in ["notes", "docs", "chat", "drafts", "research", "invoices"] {
        if v.get(name).is_none() && matches!(name, "research" | "drafts" | "invoices") {
            continue;
        }
        let mut seen = HashSet::new();
        for item in records(&v[name])? {
            if name != "chat" && !seen.insert(checked_id(field(item, "id")?)?) {
                return Err(INVALID_RECORD.into());
            }
            let required: &[&str] = match name {
                "docs" => &["name"],
                "chat" => &["question", "answer"],
                "notes" => &["section", "text"],
                "invoices" => &["title", "due"],
                _ => &["title", "text"],
            };
            for k in required {
                field(item, k)?;
            }
            if name == "docs"
                && !matches!(item["size"].as_u64(),Some(n) if n>0 && n<=MAX_FILE as u64)
            {
                return Err(INVALID_RECORD.into());
            }
            if name == "invoices" && !item["paise"].is_u64() {
                return Err(INVALID_RECORD.into());
            }
        }
    }
    Ok(())
}

// Older restores used mutable indexing on an absent invoice list. That
// inserted JSON null and prevented subsequent edits and new backups.
pub(super) fn normalize_restored(v: &mut Value) -> bool {
    if v.get("invoices") == Some(&Value::Null)
        && v.get("calendarEnabled").is_some()
        && v.get("watchUrl").is_some()
    {
        v["invoices"] = json!([]);
        return true;
    }
    false
}

fn walk(
    db: &Connection,
    s: &Session,
    only: Option<&str>,
    mut visit: impl FnMut(usize, Option<&Value>, &[u8]) -> Result<()>,
) -> Result<usize> {
    let uid = &s.uid;
    let mut q = db
        .prepare("SELECT cid,sealed FROM records WHERE uid=? AND space='personal' ORDER BY cid")
        .map_err(err)?;
    let mut rows = q.query([uid]).map_err(err)?;
    let mut count = 0;
    while let Some(row) = rows.next().map_err(err)? {
        let cid: String = row.get(0).map_err(err)?;
        if only.is_some_and(|id| id != cid) {
            continue;
        }
        let raw: Vec<u8> = row.get(1).map_err(err)?;
        let mut data = open(&s.key, &format!("case/{uid}/personal/{cid}"), &raw)?;
        let mut v: Value = serde_json::from_slice(&data).map_err(bad)?;
        if normalize_restored(&mut v) {
            data = Zeroizing::new(serde_json::to_vec(&v).map_err(bad)?);
        }
        validate(&v)?;
        if v["id"] != cid {
            return Err(INVALID_RECORD.into());
        }
        count += 1;
        visit(count, None, &data)?;
        for doc in records(&v["docs"])? {
            let fid = field(doc, "id")?;
            let raw:Vec<u8>=db.query_row("SELECT sealed FROM documents WHERE uid=? AND space='personal' AND cid=? AND fid=?",params![uid,cid,fid],|r|r.get(0)).map_err(|_|INVALID_RECORD)?;
            let body = open(&s.key, &format!("file/{uid}/personal/{cid}/{fid}"), &raw)?;
            if body.len() as u64 != doc["size"].as_u64().unwrap_or_default() {
                return Err(INVALID_RECORD.into());
            }
            visit(count, Some(doc), &body)?;
        }
    }
    Ok(count)
}

fn create(db: &Connection, s: &Session, path: &Path, password: Option<&str>) -> Result<Value> {
    create_selected(db, s, path, password, None)
}
fn create_selected(
    db: &Connection,
    s: &Session,
    path: &Path,
    password: Option<&str>,
    only: Option<&str>,
) -> Result<Value> {
    let folder = path.parent().ok_or(IO)?;
    let mut tmp = NamedTempFile::new_in(folder).map_err(io)?;
    let tx = db.unchecked_transaction().map_err(err)?;
    let count: usize = tx
        .query_row(
            "SELECT count(*) FROM records WHERE uid=? AND space='personal' AND (?2 IS NULL OR cid=?2)",
            params![&s.uid,only],
            |r| r.get(0),
        )
        .map_err(err)?;
    if count == 0 {
        return Err("There are no personal cases to back up yet.".into());
    }
    let mut archive = Archive::start(tmp.as_file_mut(), s, password, true)?;
    archive.write(&serde_json::to_vec(&json!({"cases":count,"at":now()})).map_err(err)?)?;
    walk(&tx, s, only, |_, _, data| archive.write(data))?;
    tx.commit().map_err(err)?;
    tmp.as_file().sync_all().map_err(io)?;
    let summary = inspect(tmp.as_file_mut(), s, password, None)?;
    tmp.persist_noclobber(path)
        .map_err(|_| "Choose a new filename. Existing files are never overwritten.")?;
    Ok(summary)
}

// An import runs in one SQLite transaction. Existing IDs are never replaced.
// Verify-only traverses exactly the same frames without executing any writes.
fn inspect(
    file: &mut File,
    s: &Session,
    password: Option<&str>,
    db: Option<&Connection>,
) -> Result<Value> {
    if !file.metadata().map_err(io)?.is_file() {
        return Err(BAD.into());
    }
    let mut archive = Archive::start(file, s, password, false)?;
    let header: Value = serde_json::from_slice(&archive.read(1024)?).map_err(bad)?;
    let count = header["cases"].as_u64().filter(|n| *n > 0).ok_or(BAD)?;
    let mut files = 0;
    let uid = &s.uid;
    let mut contacts = std::collections::HashMap::new();
    for _ in 0..count {
        let mut v: Value = serde_json::from_slice(&archive.read(MAX_CASE)?).map_err(bad)?;
        validate(&v)?;
        let cid = URL_SAFE_NO_PAD.encode(bytes::<18>());
        if let Some(tx) = db {
            v["id"] = json!(cid);
            requests::close_copies(&mut v);
            // Restored copies share links with each other only, never with pre-existing folders.
            if let Some(people) = v
                .get_mut("register")
                .and_then(|r| r.get_mut("people"))
                .and_then(Value::as_array_mut)
            {
                for person in people {
                    if let Some(Value::String(link)) = person.get_mut("contactId") {
                        *link = contacts
                            .entry(link.clone())
                            .or_insert_with(|| URL_SAFE_NO_PAD.encode(bytes::<18>()))
                            .clone();
                    }
                }
            }
            if let Some(rows) = v.get_mut("invoices").and_then(Value::as_array_mut) {
                for row in rows {
                    row["id"] = json!(URL_SAFE_NO_PAD.encode(bytes::<18>()));
                }
            }
            v["calendarEnabled"] = json!(false);
            v["watchUrl"] = json!("");
            v["courtFeed"] = json!("");
            v["courtReceipt"] = Value::Null;
            v["revision"] = json!(1);
            v["updated"] = json!(now() * 1000);
            validate(&v)?;
            let sealed = seal(
                &s.key,
                &format!("case/{uid}/personal/{cid}"),
                &serde_json::to_vec(&v).map_err(err)?,
            )?;
            tx.execute(
                "INSERT INTO records(uid,space,cid,sealed) VALUES(?,'personal',?,?)",
                params![uid, cid, sealed],
            )
            .map_err(err)?;
        }
        for doc in records(&v["docs"])? {
            let fid = field(doc, "id")?;
            let body = archive.read(MAX_FILE)?;
            if body.len() as u64 != doc["size"].as_u64().ok_or(BAD)? {
                return Err(INVALID_RECORD.into());
            }
            if let Some(tx) = db {
                let sealed = seal(&s.key, &format!("file/{uid}/personal/{cid}/{fid}"), &body)?;
                tx.execute(
                    "INSERT INTO documents(uid,space,cid,fid,sealed) VALUES(?,'personal',?,?,?)",
                    params![uid, cid, fid, sealed],
                )
                .map_err(err)?;
            }
            files += 1;
        }
    }
    if archive.file.read(&mut [0]).map_err(bad)? != 0 {
        return Err(BAD.into());
    }
    Ok(json!({"cases":count,"files":files,"at":header["at"]}))
}
fn restore(
    db: &Connection,
    s: &Session,
    path: &Path,
    password: Option<&str>,
    write: bool,
) -> Result<Value> {
    let mut file = File::open(path).map_err(io)?;
    if !write {
        return inspect(&mut file, s, password, None);
    }
    let tx = db.unchecked_transaction().map_err(err)?;
    let result = inspect(&mut file, s, password, Some(&tx))?;
    log_event(&tx, s, "Backup restored as copies")?;
    tx.commit().map_err(err)?;
    Ok(result)
}

fn export(db: &Connection, s: &Session, parent: &Path) -> Result<Value> {
    let target = parent.join(format!(
        "Juriva-export-{}-{}",
        now(),
        URL_SAFE_NO_PAD.encode(bytes::<6>())
    ));
    let tmp = tempfile::Builder::new()
        .prefix(".juriva-export-")
        .tempdir_in(parent)
        .map_err(io)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(tmp.path(), fs::Permissions::from_mode(0o700)).map_err(io)?;
    }
    let tx = db.unchecked_transaction().map_err(err)?;
    let mut files = 0;
    let count = walk(&tx, s, None, |index, doc, data| {
        let dir = tmp.path().join(format!("case-{index:04}"));
        let path = if let Some(doc) = doc {
            files += 1;
            let name = field(doc, "name")?;
            let ext = name
                .rsplit_once('.')
                .map(|p| p.1.to_ascii_lowercase())
                .unwrap_or_default();
            let ext = match ext.as_str() {
                "pdf" | "txt" | "jpg" | "jpeg" | "png" | "docx" => ext.as_str(),
                _ => "bin",
            };
            dir.join(format!("{}.{ext}", checked_id(field(doc, "id")?)?))
        } else {
            fs::create_dir(&dir).map_err(io)?;
            dir.join("case.json")
        };
        let mut out = File::create_new(path).map_err(io)?;
        if doc.is_none() {
            let mut record: Value = serde_json::from_slice(data).map_err(bad)?;
            requests::close_copies(&mut record);
            serde_json::to_writer(&mut out, &record).map_err(bad)?;
        } else {
            out.write_all(data).map_err(io)?;
        }
        out.sync_all().map_err(io)
    })?;
    tx.commit().map_err(err)?;
    if count == 0 {
        return Err("No personal cases to export.".into());
    }
    fs::rename(tmp.path(), &target).map_err(io)?;
    Ok(json!({"cases":count,"files":files}))
}

fn root(db: &Connection, s: &Session) -> Result<PathBuf> {
    let parent = db
        .path()
        .filter(|p| !p.is_empty())
        .and_then(|p| Path::new(p).parent())
        .ok_or(IO)?;
    // Unique per workspace key, including after deletion and re-registration.
    let label = URL_SAFE_NO_PAD.encode(Sha256::digest(
        [b"local-snapshots/".as_slice(), s.key.as_slice()].concat(),
    ));
    Ok(parent.join(format!("snapshots-{label}")))
}
fn snapshots(db: &Connection, s: &Session) -> Result<Vec<(u64, String)>> {
    snapshot_files(&root(db, s)?)
}
fn snapshot_files(dir: &Path) -> Result<Vec<(u64, String)>> {
    if !dir.try_exists().map_err(io)? {
        return Ok(vec![]);
    }
    if !dir.symlink_metadata().map_err(io)?.is_dir() {
        return Err(IO.into());
    }
    let mut items = Vec::new();
    for entry in fs::read_dir(dir).map_err(io)? {
        let entry = entry.map_err(io)?;
        if !entry.file_type().map_err(io)?.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if let Some((stamp, tag)) = name.strip_suffix(".juriva").and_then(|n| n.split_once('-')) {
            if let (Ok(t), Ok(_)) = (stamp.parse::<u64>(), checked_id(tag)) {
                items.push((t, name))
            }
        }
    }
    items.sort_unstable_by(|a, b| b.cmp(a));
    Ok(items)
}
pub(super) fn automatic(db: &Connection, s: &Session, t: u64) -> Result<Value> {
    let list = snapshots(db, s)?;
    let dirty: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pending_backup WHERE uid=?)",
            [&s.uid],
            |r| r.get(0),
        )
        .map_err(err)?;
    if let Some((last, _)) = list.first() {
        if !dirty || t.saturating_sub(*last) < 3600 {
            return Ok(Value::Null);
        }
    }
    let any: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM records WHERE uid=? AND space='personal')",
            [&s.uid],
            |r| r.get(0),
        )
        .map_err(err)?;
    if !any {
        return Ok(Value::Null);
    }
    let folder = root(db, s)?;
    fs::create_dir_all(&folder).map_err(io)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o700)).map_err(io)?;
    }
    let path = folder.join(format!(
        "{}-{}.juriva",
        t,
        URL_SAFE_NO_PAD.encode(bytes::<12>())
    ));
    let result = create(db, s, &path, None)?;
    for (_, old) in list.into_iter().skip(KEEP - 1) {
        fs::remove_file(folder.join(old)).map_err(io)?;
    }
    db.execute("DELETE FROM pending_backup WHERE uid=?", [&s.uid])
        .map_err(err)?;
    log_event(db, s, "Automatic backup verified")?;
    Ok(result)
}
pub(super) fn snapshot_id(db: &Connection, s: &Session) -> Result<String> {
    Ok(root(db, s)?
        .file_name()
        .and_then(|v| v.to_str())
        .ok_or(IO)?
        .to_owned())
}
pub(super) fn purge(db: &Connection, label: &str) -> Result<()> {
    if !label.starts_with("snapshots-") {
        return Err(IO.into());
    }
    let parent = db.path().and_then(|p| Path::new(p).parent()).ok_or(IO)?;
    let dir = parent.join(checked_id(label)?);
    for (_, name) in snapshot_files(&dir)? {
        fs::remove_file(dir.join(name)).map_err(io)?;
    }
    Ok(())
}
pub(super) fn summary(db: &Connection, s: &Session) -> Result<Value> {
    let items = snapshots(db, s)?
        .into_iter()
        .map(|(at, id)| json!({"at":at,"id":id}))
        .collect::<Vec<_>>();
    let mut q = db
        .prepare("SELECT sealed FROM activity WHERE uid=? ORDER BY seq DESC LIMIT 30")
        .map_err(err)?;
    let mut rows = q.query([&s.uid]).map_err(err)?;
    let mut events = vec![];
    while let Some(row) = rows.next().map_err(err)? {
        let raw: Vec<u8> = row.get(0).map_err(err)?;
        let msg = open(&s.key, "activity/1", &raw)?;
        events.push(serde_json::from_slice::<Value>(&msg).map_err(err)?);
    }
    Ok(json!({"items":items,"events":events}))
}
pub(super) fn local(db: &Connection, s: &Session, data: &Value, write: bool) -> Result<Value> {
    let name = field(data, "id")?;
    if !snapshots(db, s)?.iter().any(|(_, id)| id == name) {
        return Err("This snapshot is no longer available.".into());
    }
    restore(db, s, &root(db, s)?.join(name), None, write)
}
fn log_event(db: &Connection, s: &Session, text: &str) -> Result<()> {
    let event = serde_json::to_vec(&json!({"event":text,"at":now()})).map_err(err)?;
    let sealed = seal(&s.key, "activity/1", &event)?;
    db.execute(
        "INSERT INTO activity(uid,sealed) VALUES(?,?)",
        params![s.uid, sealed],
    )
    .map_err(err)?;
    db.execute("DELETE FROM activity WHERE uid=?1 AND seq NOT IN (SELECT seq FROM activity WHERE uid=?1 ORDER BY seq DESC LIMIT 200)",[&s.uid]).map_err(err)?;
    Ok(())
}
pub(super) fn record(db: &Connection, s: &Session, text: &str) {
    // A failed audit write must never turn a successful login or save into a reported failure.
    let _ = log_event(db, s, text);
}

#[tauri::command]
pub async fn transfer(
    window: tauri::WebviewWindow,
    vault: tauri::State<'_, Managed>,
    action: String,
    token: String,
    password: String,
    cid: Option<String>,
) -> Result<Value> {
    let password = Zeroizing::new(password);
    if vault.export_session()? != token {
        return Err(LOCKED.into());
    }
    let vault = vault.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let dialog = window.dialog().file().set_parent(&window);
        let selected = match action.as_str() {
            "backup" | "share" => dialog
                .add_filter("Encrypted Juriva backup", &["juriva"])
                .set_file_name(format!("Juriva-{}.juriva", now()))
                .blocking_save_file(),
            "verify" | "restore" => dialog
                .add_filter("Encrypted Juriva backup", &["juriva"])
                .blocking_pick_file(),
            "export" => dialog.blocking_pick_folder(),
            _ => return Err("Unknown operation.".into()),
        };
        let Some(selected) = selected else {
            return Ok(Value::Null);
        };
        let path = selected.into_path().map_err(io)?;
        let mut state = vault.0.lock().map_err(err)?;
        state.expire(now())?;
        let s = state
            .session
            .as_ref()
            .filter(|s| s.token == token)
            .ok_or(LOCKED)?;
        let db = &state.db;
        let (result, event) = match action.as_str() {
            "share" => {
                let id = checked_id(cid.as_deref().ok_or(INVALID_RECORD)?)?;
                (
                    create_selected(db, s, &path, Some(&password), Some(id))?,
                    "Encrypted case copy created",
                )
            }
            "backup" => (
                create(db, s, &path, Some(&password))?,
                "Encrypted backup verified",
            ),
            "export" => (export(db, s, &path)?, "Readable case files exported"),
            "verify" => (
                restore(db, s, &path, Some(&password), false)?,
                "Backup verified",
            ),
            "restore" => return restore(db, s, &path, Some(&password), true),
            _ => unreachable!(),
        };
        record(db, s, event);
        Ok(result)
    })
    .await
    .map_err(err)?
}

#[cfg(test)]
mod tests {
    #[test]
    fn ledger_requires_balanced_receipts_and_distinct_lines() {
        let valid = json!({"ledger":[{"id":"time","kind":"Hourly","paise":500},{"id":"deposit","kind":"Retainer","paise":200}],
            "invoices":[{"lines":["time"],"details":["Work"],"base":500,"tax":90,"paise":590,"paid":false,
                "payments":[{"reference":"First","kind":"Retainer","paise":200},{"reference":"Second","kind":"Bank","paise":300}]}]});
        validate_finances(&valid).unwrap();
        for (path, value) in [
            ("/invoices/0/base", json!(501)),
            ("/invoices/0/paid", json!(true)),
            ("/invoices/0/payments/0/paise", json!(201)),
            ("/invoices/0/payments/1/paise", json!(391)),
            ("/invoices/0/payments/1/reference", json!("first")),
            ("/invoices/0/lines", json!(["deposit"])),
            ("/invoices/0/lines", json!(["time", "time"])),
        ] {
            let mut bad = valid.clone();
            *bad.pointer_mut(path).unwrap() = value;
            assert!(validate_finances(&bad).is_err(), "{path}");
        }
    }

    use super::*;
    const T: u64 = 1800000000;
    const P: &str = "a fictional password";
    fn login(st: &mut State, name: &str) -> (String, String) {
        st.dispatch(
            "signup",
            &json!({"email":format!("{name}@example.test"),"password":P}),
            T,
        )
        .unwrap();
        let auth = &st.challenge.as_ref().unwrap().otp;
        let code = auth.generate(T);
        let next = auth.generate(T + 60);
        st.dispatch("verify", &json!({"code":code}), T).unwrap();
        (st.session.as_ref().unwrap().token.clone(), next)
    }
    fn case(token: &str) -> Value {
        json!({"token":token,"space":"personal","record":{"id":"one","title":"Confidential case","archived":false,"chat":[],"notes":[],"drafts":[],"docs":[{"id":"doc","name":"evidence.txt","size":14}],"invoices":[{"id":"original","title":"fee","due":"2026-12-15","paise":100}]},"additions":[{"id":"doc","body":STANDARD.encode("private record")}],"removals":[],"cid":"one","fid":"doc"})
    }
    #[test]
    fn archived_offline_copy_survives_removal_and_trash_stays_out_of_new_backups() {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::init(dir.path()).unwrap();
        let mut st = vault.0.lock().unwrap();
        let mut item = case(&login(&mut st, "archived").0);
        item["record"]["archived"] = json!(true);
        st.dispatch("save", &item, T).unwrap();
        let path = dir.path().join("archived.juriva");
        let s = st.session.as_ref().unwrap();
        let result = create_selected(&st.db, s, &path, Some(P), Some("one")).unwrap();
        assert_eq!(result["files"], 1);
        item["confirmed"] = json!(true);
        item["revision"] = json!(1);
        st.dispatch("trash_case", &item, T).unwrap();
        let s = st.session.as_ref().unwrap();
        assert!(create_selected(
            &st.db,
            s,
            &dir.path().join("deleted.juriva"),
            Some(P),
            Some("one")
        )
        .is_err());
        restore(&st.db, s, &path, Some(P), true).unwrap();
        let rows = st.dispatch("list", &item, T).unwrap();
        assert_eq!(rows.as_array().unwrap().len(), 1);
        assert_eq!(rows[0]["archived"], true);
        assert_ne!(rows[0]["id"], "one");
        let s = st.session.as_ref().unwrap();
        assert_eq!(
            create(&st.db, s, &dir.path().join("clean.juriva"), Some(P)).unwrap()["cases"],
            1
        );
    }
    #[test]
    fn matter_register_round_trip_and_reference_checks() {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::init(dir.path()).unwrap();
        let mut st = vault.0.lock().unwrap();
        let mut item = case(&login(&mut st, "counsel").0);
        let prep = json!([
            {"id":"issue","kind":"argument","title":"Receipt","position":"Delivered","opponent":"","counter":"","reply":"","alternative":"","oral":"","facts":["fact"],"authorities":["law"],"pleading":"fact","contrary":["opposite"]},
            {"id":"fact","kind":"passage","title":"Receipt","quote":"private record","source":"doc","page":"1"},
            {"id":"point","kind":"assessment","title":"Check dates","category":"Weakness","detail":"","facts":[],"issueId":"issue","resolved":false},
            {"id":"w","kind":"witness","title":"A","role":"","comparison":"","questions":"","notes":"private","facts":["fact"],"cross":[
                {"question":"Confirm receipt?","yes":"When?","no":"","unknown":"","answer":"private","outcome":"yes","facts":["fact"]}]}
        ]);
        item["record"]["research"] = json!([{"id":"law","title":"Source","text":"Example","source":"Citation","evidence":{"excerpt":"Example","page":1,"key":"demo","checked":"test"}}]);
        item["record"]["research"]
            .as_array_mut()
            .unwrap()
            .push(json!({
                "id":"opposite","title":"Contrary","text":"Other","source":"Other citation",
                "evidence":{"excerpt":"Other","page":2,"key":"other","checked":"test"}
            }));
        item["record"]["preparation"] = prep.clone();
        item["record"]["register"] = json!({"tasks":[{"id":"d","title":"Check","prepId":"issue"}]});
        assert!(st.dispatch("save", &item, T).is_err());
        item["record"]["register"] = json!({});
        for (index, key, invalid) in [
            (0, "contrary", json!(["law"])),
            (0, "contrary", json!(["foreign"])),
            (0, "pleading", json!("foreign")),
            (2, "issueId", json!("fact")),
            (2, "issueId", json!("foreign")),
            (2, "resolved", json!("yes")),
            (0, "authorities", json!(["foreign"])),
            (0, "facts", json!(["issue"])),
            (0, "facts", json!(["fact", "fact"])),
            (1, "page", json!("0")),
            (1, "source", json!("foreign")),
            (2, "id", json!("issue")),
            (3, "notes", json!(42)),
            (3, "facts", json!([])),
            (3, "cross", json!(false)),
        ] {
            item["record"]["preparation"] = prep.clone();
            item["record"]["preparation"][index as usize][key] = invalid;
            assert!(st.dispatch("save", &item, T).is_err());
        }
        for (field, bad) in [
            ("question", json!(" ")),
            ("answer", json!(42)),
            ("outcome", json!("unsupported")),
            ("facts", json!(["foreign"])),
            ("facts", json!(["fact", "fact"])),
        ] {
            item["record"]["preparation"] = prep.clone();
            item["record"]["preparation"][3]["cross"][0][field] = bad;
            assert!(st.dispatch("save", &item, T).is_err());
        }
        item["record"]["preparation"] = prep.clone();
        let reg = json!({
            "people":[{"id":"a","title":"Test Counsel","role":"Counsel","phone":"55512345"}],
            "events":[{"id":"b","date":"2026-02-09","title":"Receipt","position":"Disputed","source":"doc"}],
            "exhibits":[{"id":"c","title":"Delivery record","number":"P-1","source":"doc","bundle":true,"responses":[{"id":"x","party":"One","pleading":"doc"},{"id":"y","party":"Two"}]}],
            "tasks":[{"id":"d","title":"Take file","done":false,"prepId":"point"}],
            "hearings":[{"id":"e","date":"2026-02-11","title":"Directions"}],
            "closures":[{"id":"f","date":"2026-02-15","title":"Settled","informed":true}]
        });
        item["record"]["register"] = reg.clone();
        item["record"]["register"]["exhibits"][0]["source"] = json!("missing");
        assert!(st.dispatch("save", &item, T).is_err());
        item["record"]["register"] = reg.clone();
        let fee = json!({"id":"one-fee","hearingId":"e","title":"Hearing fee","due":"2026-02-11","paise":100});
        item["record"]["invoices"] = json!([fee, fee]);
        item["record"]["invoices"][1]["id"] = json!("second-fee");
        assert!(st.dispatch("save", &item, T).is_err());
        item["record"]["invoices"] = json!([fee]);
        item["record"]["invoices"][0]["hearingId"] = json!("missing");
        assert!(st.dispatch("save", &item, T).is_err());
        item["record"]["invoices"] = json!([fee]);
        st.dispatch("save", &item, T).unwrap();
        let s = st.session.as_ref().unwrap();
        let path = dir.path().join("case.juriva");
        create(&st.db, s, &path, Some(P)).unwrap();
        restore(&st.db, s, &path, Some(P), true).unwrap();
        let list = st.dispatch("list", &item, T).unwrap();
        assert_eq!(list.as_array().unwrap().len(), 2);
        for row in list.as_array().unwrap() {
            assert_eq!(row["register"], reg);
            assert_eq!(row["preparation"], prep);
            assert_eq!(row["invoices"][0]["hearingId"], "e");
        }
    }

    #[test]
    fn restored_cases_without_invoices_can_be_edited_and_backed_up_again() {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::init(dir.path()).unwrap();
        let mut st = vault.0.lock().unwrap();
        let mut item = case(&login(&mut st, "one").0);
        item["record"].as_object_mut().unwrap().remove("invoices");
        item["record"]["courtFeed"] = json!("delhi");
        item["record"]["courtReceipt"] = json!({"count":1});
        st.dispatch("save", &item, T).unwrap();
        let path = dir.path().join("first.juriva");
        let s = st.session.as_ref().unwrap();
        create(&st.db, s, &path, None).unwrap();
        restore(&st.db, s, &path, None, true).unwrap();
        let mut copies = st.dispatch("list", &item, T).unwrap();
        let restored = copies
            .as_array_mut()
            .unwrap()
            .iter_mut()
            .find(|x| x["id"] != "one")
            .unwrap();
        assert!(restored.get("invoices").is_none());
        assert_eq!(restored["courtFeed"], "");
        assert!(restored["courtReceipt"].is_null());
        let s = st.session.as_ref().unwrap();
        let cid = restored["id"].as_str().unwrap().to_owned();
        restored["invoices"] = Value::Null;
        let blob = seal(
            &s.key,
            &format!("case/{}/personal/{cid}", s.uid),
            &serde_json::to_vec(restored).unwrap(),
        )
        .unwrap();
        st.db
            .execute(
                "UPDATE records SET sealed=? WHERE uid=? AND space='personal' AND cid=?",
                params![blob, s.uid, cid],
            )
            .unwrap();
        let second = dir.path().join("second.juriva");
        create(&st.db, s, &second, None).unwrap();
        restore(&st.db, s, &second, None, false).unwrap();
        let copies = st.dispatch("list", &item, T).unwrap();
        let row = copies
            .as_array()
            .unwrap()
            .iter()
            .find(|x| x["id"] == cid)
            .unwrap();
        assert_eq!(row["invoices"], json!([]));
        item["record"] = row.clone();
        item["record"]["title"] = json!("New title");
        item["additions"] = json!([]);
        st.dispatch("save", &item, T).unwrap();
    }

    #[test]
    fn portable_verification_rollback_and_export() {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::init(dir.path()).unwrap();
        let mut st = vault.0.lock().unwrap();
        let item = case(&login(&mut st, "one").0);
        st.dispatch("save", &item, T).unwrap();
        let path = dir.path().join("copy.juriva");
        let s = st.session.as_ref().unwrap();
        assert_eq!(create(&st.db, s, &path, Some(P)).unwrap()["files"], 1);
        let bytes = fs::read(&path).unwrap();
        for plain in ["Confidential case", "private record", "evidence.txt", P] {
            assert!(!bytes.windows(plain.len()).any(|v| v == plain.as_bytes()));
        }
        assert!(create(&st.db, s, &path, Some(P)).is_err());
        assert_eq!(fs::read(&path).unwrap(), bytes);
        assert!(restore(&st.db, s, &path, Some("not correct password"), true).is_err());
        assert_eq!(
            restore(&st.db, s, &path, Some(P), false).unwrap()["cases"],
            1
        );
        let mut damaged = bytes.clone();
        *damaged.last_mut().unwrap() ^= 1;
        fs::write(&path, damaged).unwrap();
        assert!(restore(&st.db, s, &path, Some(P), true).is_err());
        fs::write(&path, &bytes[..bytes.len() - 1]).unwrap();
        assert!(restore(&st.db, s, &path, Some(P), true).is_err());
        assert_eq!(
            st.dispatch("list", &item, T)
                .unwrap()
                .as_array()
                .unwrap()
                .len(),
            1
        );
        let s = st.session.as_ref().unwrap();
        fs::write(&path, bytes).unwrap();
        let single = dir.path().join("single.juriva");
        assert!(create_selected(&st.db, s, &single, Some(P), Some("other")).is_err());
        restore(&st.db, s, &path, Some(P), true).unwrap();
        assert_eq!(
            create_selected(&st.db, s, &single, Some(P), Some("one")).unwrap()["cases"],
            1
        );
        assert_eq!(
            restore(&st.db, s, &single, Some(P), false).unwrap()["files"],
            1
        );
        st.dispatch("logout", &Value::Null, T).unwrap();
        let mut target = case(&login(&mut st, "other").0);
        let s = st.session.as_ref().unwrap();
        restore(&st.db, s, &path, Some(P), true).unwrap();
        let output = dir.path().join("output");
        fs::create_dir(&output).unwrap();
        export(&st.db, s, &output).unwrap();
        let entry = fs::read_dir(output)
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path()
            .join("case-0001");
        assert_eq!(fs::read(entry.join("doc.txt")).unwrap(), b"private record");
        let list = st.dispatch("list", &target, T).unwrap();
        assert_ne!(list[0]["id"], "one");
        assert_ne!(list[0]["invoices"][0]["id"], "original");
        target["cid"] = list[0]["id"].clone();
        assert_eq!(
            st.dispatch("file", &target, T).unwrap(),
            target["additions"][0]["body"]
        );
    }
    #[test]
    fn automatic_rotation_and_account_boundaries() {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::init(dir.path()).unwrap();
        let mut st = vault.0.lock().unwrap();
        let (token, _) = login(&mut st, "one");
        let mut item = case(&token);
        for n in 0..5 {
            st.dispatch("save", &item, T + n).unwrap();
            automatic(&st.db, st.session.as_ref().unwrap(), T + n * 3600).unwrap();
            item["record"]["revision"] = json!(n + 1);
            item["additions"] = json!([]);
        }
        let items = st.dispatch("backup_status", &item, T + 10).unwrap();
        assert_eq!(items["items"].as_array().unwrap().len(), KEEP);
        item["id"] = items["items"][0]["id"].clone();
        st.dispatch("restore_local", &item, T + 11).unwrap();
        assert_eq!(
            st.dispatch("list", &item, T + 12)
                .unwrap()
                .as_array()
                .unwrap()
                .len(),
            2
        );
        st.dispatch("logout", &Value::Null, T + 13).unwrap();
        item["token"] = json!(login(&mut st, "two").0);
        assert!(st.dispatch("restore_local", &item, T + 14).is_err());
        assert_eq!(
            st.dispatch("backup_status", &item, T + 15).unwrap()["items"],
            json!([])
        );
    }
    #[test]
    fn recovery_and_deletion_are_scoped() {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::init(dir.path()).unwrap();
        let mut st = vault.0.lock().unwrap();
        let (token, code) = login(&mut st, "alice");
        let mut item = case(&token);
        assert!(st.dispatch("legacy", &item, T).is_err());
        st.session.as_mut().unwrap().legacy_until = T + 10;
        assert_eq!(st.dispatch("legacy", &item, T).unwrap(), true);
        assert_eq!(st.dispatch("legacy", &item, T).unwrap(), false);
        st.dispatch("auto_backup", &item, T).unwrap();
        let folder = root(&st.db, st.session.as_ref().unwrap()).unwrap();
        let draft = json!({"token":token,"space":"personal","cid":"one","slot":"s","title":"draft","text":"unsaved text"});
        st.dispatch("working_save", &draft, T).unwrap();
        assert_eq!(
            st.dispatch("working_list", &draft, T).unwrap()[0]["text"],
            "unsaved text"
        );
        item["completed"] = json!("s");
        assert!(st.dispatch("save", &item, T).is_err());
        assert_eq!(
            st.dispatch("working_list", &draft, T).unwrap()[0]["text"],
            "unsaved text"
        );
        item["record"]["revision"] = json!(1);
        item["additions"] = json!([]);
        st.dispatch("save", &item, T).unwrap();
        assert_eq!(st.dispatch("working_list", &draft, T).unwrap(), json!([]));
        let mut del = json!({"token":token,"confirm":"bob@example.test","password":P,"code":code});
        assert!(st.dispatch("delete_account", &del, T + 60).is_err());
        del["confirm"] = json!("alice@example.test");
        st.dispatch("delete_account", &del, T + 60).unwrap();
        assert!(st.session.is_none());
        assert!(fs::read_dir(&folder).unwrap().count() > 0);
        let creds = json!({"email":"alice@example.test","password":P});
        let resume = st.dispatch("signin", &creds, T + 120).unwrap();
        assert_eq!(resume["deleteAt"], (T + 60 + 30 * 86400) * 1000);
        let code = st.challenge.as_ref().unwrap().otp.generate(T + 120);
        assert!(st
            .dispatch("verify", &json!({"code":code}), T + 120)
            .is_err());
        st.dispatch("signin", &creds, T + 120).unwrap();
        st.dispatch("verify", &json!({"code":code,"restore":true}), T + 120)
            .unwrap();
        let token = st.session.as_ref().unwrap().token.clone();
        assert_eq!(
            st.dispatch("list", &json!({"space":"personal","token":token}), T + 120)
                .unwrap()[0]["id"],
            "one"
        );
        st.dispatch("logout", &json!({}), T + 120).unwrap();
        st.dispatch("signin", &creds, T + 180).unwrap();
        let otp = &st.challenge.as_ref().unwrap().otp;
        let (first, second) = (otp.generate(T + 180), otp.generate(T + 240));
        st.dispatch("verify", &json!({"code":first}), T + 180)
            .unwrap();
        del["token"] = json!(st.session.as_ref().unwrap().token);
        del["code"] = json!(second);
        st.dispatch("delete_account", &del, T + 240).unwrap();
        let due = T + 240 + 30 * 86400;
        assert!(st.dispatch("signin", &creds, due - 1).is_ok());
        let temporarily_moved = folder.with_extension("moved");
        fs::rename(&folder, &temporarily_moved).unwrap();
        fs::write(&folder, b"unrelated file").unwrap();
        assert!(st.dispatch("signin", &creds, due).is_err());
        let count = |s: &State| {
            s.db.query_row("SELECT COUNT(*) FROM expired_snapshots", [], |r| {
                r.get::<_, usize>(0)
            })
            .unwrap()
        };
        assert_eq!(count(&st), 1);
        assert_eq!(fs::read(&folder).unwrap(), b"unrelated file");
        fs::remove_file(&folder).unwrap();
        fs::rename(temporarily_moved, &folder).unwrap();
        st.dispatch("status", &json!({}), due + 1).unwrap();
        assert_eq!(count(&st), 0);
        assert_eq!(fs::read_dir(folder).unwrap().count(), 0);
        assert_eq!(
            st.db
                .query_row("SELECT count(*) FROM documents", [], |r| r
                    .get::<_, usize>(0))
                .unwrap(),
            0
        );
    }
    #[test]
    fn reopened_vault_keeps_old_cases_and_draft_recovery() {
        let dir = tempfile::tempdir().unwrap();
        {
            let vault = Vault::init(dir.path()).unwrap();
            let mut st = vault.0.lock().unwrap();
            let item = case(&login(&mut st, "returning").0);
            st.dispatch("save", &item, T).unwrap();
            // Simulate the unversioned 0.4 database inside this temporary fixture.
            st.db.execute_batch("DROP TRIGGER new_personal; DROP TRIGGER updated_personal;
                DROP TABLE activity; DROP TABLE pending_backup; DROP TABLE working; PRAGMA user_version=0;").unwrap();
        }
        for t in [T + 60, T + 120] {
            let vault = Vault::init(dir.path()).unwrap();
            let mut st = vault.0.lock().unwrap();
            st.dispatch(
                "signin",
                &json!({"email":"returning@example.test","password":P}),
                t,
            )
            .unwrap();
            let code = st.challenge.as_ref().unwrap().otp.generate(t);
            st.dispatch("verify", &json!({"code":code}), t).unwrap();
            let mut item = case(&st.session.as_ref().unwrap().token);
            assert_eq!(
                st.dispatch("file", &item, t).unwrap(),
                item["additions"][0]["body"]
            );
            if t == T + 60 {
                item["slot"] = json!("new-draft");
                item["title"] = json!("title");
                item["text"] = json!("work in progress");
                st.dispatch("working_save", &item, t).unwrap();
                st.dispatch("auto_backup", &item, t).unwrap();
                assert!(st.dispatch("touch", &item, t + IDLE).is_err());
            } else {
                assert_eq!(
                    st.dispatch("working_list", &item, t).unwrap()[0]["text"],
                    "work in progress"
                );
                assert_eq!(
                    st.dispatch("backup_status", &item, t).unwrap()["items"]
                        .as_array()
                        .unwrap()
                        .len(),
                    1
                );
            }
        }
    }
    #[test]
    fn additive_schema_migration() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE accounts(uid TEXT PRIMARY KEY,salt BLOB,wrapped BLOB,recovery BLOB,last_step INTEGER,failed INTEGER,until INTEGER);
        INSERT INTO accounts(uid) VALUES('kept');").unwrap();
        let vault = Vault::new(db).unwrap();
        let st = vault.0.lock().unwrap();
        assert_eq!(
            st.db
                .query_row("SELECT uid FROM accounts", [], |r| r.get::<_, String>(0))
                .unwrap(),
            "kept"
        );
        assert_eq!(
            st.db
                .query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))
                .unwrap(),
            1
        );
        let newer = Connection::open_in_memory().unwrap();
        newer.execute_batch("PRAGMA user_version=2").unwrap();
        assert!(Vault::new(newer).is_err());
    }
}
