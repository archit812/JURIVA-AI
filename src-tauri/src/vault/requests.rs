//! Only the signed-in owner can add a paper receipt in the personal vault.
//! Imported attachments cannot replace a receipt or change its recipient.
use super::*;
use std::collections::HashSet;
const BAD: &str = "Check the document request, attachments and original receipts.";
fn date(v: &Value, k: &str) -> Result<time::Date> {
    time::Date::parse(
        field(v, k)?,
        time::macros::format_description!("[year]-[month]-[day]"),
    )
    .map_err(|_| BAD.into())
}
fn rows(v: &Value) -> Result<&[Value]> {
    match v.get("documentRequests") {
        None => Ok(&[]),
        Some(v) => v.as_array().map(Vec::as_slice).ok_or_else(|| BAD.into()),
    }
}
fn text(v: &Value, k: &str, max: usize) -> Result<()> {
    let value = field(v, k)?;
    if value.trim().is_empty() || value.chars().count() > max {
        return Err(BAD.into());
    }
    Ok(())
}
pub(super) fn validate(c: &Value) -> Result<()> {
    let mut ids = HashSet::new();
    let mut files = HashSet::new();
    for request in rows(c)? {
        let created = date(request, "date")?;
        let key = field(request, "key")?;
        if !ids.insert(checked_id(field(request, "id")?)?)
            || date(request, "due")? < created
            || (if request["closed"] == true {
                !key.is_empty()
            } else {
                key.len() != 44 || STANDARD.decode(key).map_or(true, |b| b.len() != 32)
            })
        {
            return Err(BAD.into());
        }
        if let Some(online) = request.get("online") {
            if request["closed"] == true
                || !field(online, "origin")?.starts_with("https://")
                || (online["client"] != true && !online["staff"].is_object())
            {
                return Err(BAD.into());
            }
            if let Some(staff) = online.get("staff") {
                text(staff, "label", 100)?;
                let access = field(staff, "key")?;
                if access == key
                    || access.len() != 44
                    || STANDARD.decode(access).map_or(true, |b| b.len() != 32)
                {
                    return Err(BAD.into());
                }
            }
        }
        checked_id(field(request, "pid")?)?;
        text(request, "message", 2000)?;
        text(request, "recipient", 240)?;
        let items = request["items"]
            .as_array()
            .filter(|v| (1..=12).contains(&v.len()))
            .ok_or(BAD)?;
        let responses = request["responses"]
            .as_array()
            .filter(|v| v.len() <= items.len())
            .ok_or(BAD)?;
        for response in responses {
            date(response, "date")?;
            if !ids.insert(checked_id(field(response, "id")?)?)
                || field(response, "note")?.chars().count() > 4000
            {
                return Err(BAD.into());
            }
        }
        for item in items {
            text(item, "title", 180)?;
            if !ids.insert(checked_id(field(item, "id")?)?)
                || !matches!(item["mode"].as_str(), Some("digital" | "original" | "both"))
            {
                return Err(BAD.into());
            }
            if let Some(p) = item.get("paper") {
                text(p, "by", 254)?;
                text(p, "reference", 240)?;
                if item["mode"] == "digital" || p["confirmed"] != true || date(p, "date")? < created
                {
                    return Err(BAD.into());
                }
            }
            if let Some(d) = item.get("digital") {
                let fid = checked_id(field(d, "doc")?)?;
                date(d, "date")?;
                text(d, "name", 180)?;
                if item["mode"] == "original"
                    || !files.insert(fid)
                    || !d["pages"]
                        .as_u64()
                        .is_some_and(|n| (1..=99999).contains(&n))
                    || !c["docs"]
                        .as_array()
                        .is_some_and(|list| list.iter().any(|doc| doc["id"] == fid))
                {
                    return Err(BAD.into());
                }
            }
        }
    }
    Ok(())
}
pub(super) fn check_inactive(c: &Value) -> Result<()> {
    if rows(c)?.iter().any(|r| r["online"].is_object()) {
        return Err("Revoke online document access in Client portal before archiving or deleting this case.".into());
    }
    Ok(())
}

pub(super) fn changes(
    old: &Value,
    c: &Value,
    owner: &str,
    space: &str,
    data: &Value,
) -> Result<()> {
    let before = rows(old)?;
    let after = rows(c)?;
    if c["archived"] == true && old["archived"] != true {
        check_inactive(old)?;
        check_inactive(c)?;
    }
    if before == after {
        return Ok(());
    }
    if old["archived"] == true || before.len() > after.len() {
        return Err(BAD.into());
    }
    for r in before {
        let next = after.iter().find(|v| v["id"] == r["id"]).ok_or(BAD)?;
        if r == next {
            continue;
        }
        if r["online"] != next["online"] && (space != "personal" || next["closed"] == true) {
            return Err(BAD.into());
        }
        if r["closed"] == true
            || ["pid", "recipient", "date", "due", "message"]
                .iter()
                .any(|k| r[*k] != next[*k])
            || (next["closed"] != true && r["key"] != next["key"])
        {
            return Err(BAD.into());
        }
        let list = r["items"].as_array().ok_or(BAD)?;
        let current = next["items"].as_array().ok_or(BAD)?;
        if list.len() != current.len()
            || !next["responses"]
                .as_array()
                .ok_or(BAD)?
                .starts_with(r["responses"].as_array().ok_or(BAD)?)
        {
            return Err(BAD.into());
        }
        for (a, b) in list.iter().zip(current) {
            if ["id", "title", "mode"].iter().any(|k| a[*k] != b[*k]) {
                return Err(BAD.into());
            }
            if a["paper"] != b["paper"] {
                if b["paper"].get("delegate").is_some() || b["paper"].get("ticket").is_some() {
                    checked_id(field(&b["paper"], "ticket")?)?;
                    if field(&b["paper"], "delegate")? != field(&r["online"]["staff"], "label")? {
                        return Err(BAD.into());
                    }
                }
                if !a["paper"].is_null()
                    || space != "personal"
                    || b["paper"]["by"] != owner
                    || date(&b["paper"], "date")?
                        > time::OffsetDateTime::now_utc()
                            .to_offset(time::macros::offset!(+14))
                            .date()
                {
                    return Err(
                        "Only the signed-in case owner can confirm a paper original.".into(),
                    );
                }
            }
            if a["digital"] != b["digital"]
                && (!a["digital"].is_null()
                    || !data["additions"]
                        .as_array()
                        .is_some_and(|v| v.iter().any(|file| file["id"] == b["digital"]["doc"])))
            {
                return Err(BAD.into());
            }
        }
    }
    for r in after
        .iter()
        .filter(|r| !before.iter().any(|v| v["id"] == r["id"]))
    {
        if !c["register"]["people"].as_array().is_some_and(|v| {
            v.iter().any(|p| {
                p["id"] == r["pid"]
                    && p["title"] == r["recipient"]
                    && matches!(p["role"].as_str(), Some("Client" | "Represented party"))
            })
        }) || !r["responses"].as_array().ok_or(BAD)?.is_empty()
            || r["items"]
                .as_array()
                .ok_or(BAD)?
                .iter()
                .any(|x| !x["paper"].is_null() || !x["digital"].is_null())
        {
            return Err(BAD.into());
        }
    }
    Ok(())
}

// A readable export or a restored copy must not issue pages or accept old replies.
pub(super) fn close_copies(c: &mut Value) {
    if let Some(list) = c.get_mut("documentRequests").and_then(Value::as_array_mut) {
        for r in list {
            if let Some(obj) = r.as_object_mut() {
                obj.remove("online");
            }
            r["key"] = json!("");
            r["closed"] = json!(true);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn receipt_ownership_and_attachment_binding() {
        let mut c = json!({"register":{"people":[{"id":"p","title":"Example","role":"Client"}]},
            "documentRequests":[{"id":"a","pid":"p","recipient":"Example","key":STANDARD.encode(bytes::<32>()),"date":"2025-01-01","due":"2025-02-01","message":"Please provide","responses":[],
              "items":[{"id":"item","title":"Letter","mode":"both"}]}]});
        let empty = json!({});
        let valid = |old: &Value, new: &Value, space: &str, data: &Value| {
            validate(new).and_then(|_| changes(old, new, "owner@example.test", space, data))
        };
        valid(&empty, &c, "personal", &empty).unwrap();
        let first = c.clone();
        c["documentRequests"][0]["items"][0]["paper"] =
            json!({"date":"2025-01-20","by":"other","confirmed":true,"reference":"Box A"});
        assert!(valid(&first, &c, "personal", &empty).is_err());
        c["documentRequests"][0]["items"][0]["paper"]["by"] = json!("owner@example.test");
        assert!(valid(&first, &c, "demo", &empty).is_err());
        valid(&first, &c, "personal", &empty).unwrap();
        assert!(valid(&c, &first, "personal", &empty).is_err());
        let paper = c.clone();
        c["docs"] = json!([{"id":"doc"}]);
        c["documentRequests"][0]["items"][0]["digital"] =
            json!({"doc":"doc","date":"2025-02-02","pages":2,"name":"letter.pdf"});
        assert!(valid(&paper, &c, "personal", &empty).is_err());
        valid(&paper, &c, "personal", &json!({"additions":[{"id":"doc"}]})).unwrap();
        c["documentRequests"][0]["online"] = json!({"origin":"https://example.test","staff":{"label":"Clerk","key":STANDARD.encode(bytes::<32>())}});
        validate(&c).unwrap();
        assert!(check_inactive(&c).is_err());
        let mut forged = c.clone();
        forged["documentRequests"][0]["online"]["staff"]["key"] =
            c["documentRequests"][0]["key"].clone();
        assert!(validate(&forged).is_err());
        close_copies(&mut c);
        assert!(c["documentRequests"][0].get("online").is_none());
        check_inactive(&c).unwrap();
        assert_eq!(c["documentRequests"][0]["key"], "");
        validate(&c).unwrap();
    }
}
