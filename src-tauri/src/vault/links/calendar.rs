//! Explicit two-way sync for individual, private diary events.
//! Event identifiers and baselines stay inside the sealed connection.
use super::*;
use time::{
    format_description::well_known::Rfc3339, macros::format_description, Date, OffsetDateTime,
    PrimitiveDateTime, UtcOffset,
};

const CONFLICT: &str = "The event changed. Compare again before choosing a version.";
const UNSUPPORTED: &str =
    "Check the event in Calendar. Only single, unshared events with whole-minute times can sync.";
const PROTECTED: &str =
    "Recalculate this limitation date in Juriva. Calendar edits cannot set a legal deadline.";
const LOST: &str = "No local confirmation. Check the calendar and compare again before retrying.";
pub(super) fn supported(p: &str) -> bool {
    matches!(p, "calendar" | "outlookCalendar")
}

fn slot(d: &Value) -> Result<String> {
    let cid = checked_id(field(d, "cid")?)?;
    let item = field(d, "slot")?;
    if item != "hearing" {
        checked_id(
            item.strip_prefix("task-")
                .or_else(|| item.strip_prefix("hearing-"))
                .ok_or(BAD)?,
        )?;
    }
    Ok(format!("{cid}/{item}"))
}
fn nonce() -> String {
    URL_SAFE_NO_PAD.encode(bytes::<16>())
}

pub(super) fn manage(db: &Connection, s: &Session, d: &Value) -> Result<Value> {
    let p = provider(d)?;
    if !supported(p) {
        return Err(BAD.into());
    }
    let tx = db.unchecked_transaction().map_err(err)?;
    let mut cfg = metadata(&tx, s, p)?
        .filter(|v| v["id"] == d["connection"])
        .ok_or(BAD)?;
    if d["op"] == "diary_links" {
        let mut rows = Vec::new();
        if let Some(events) = cfg["events"].as_object() {
            for (key, row) in events {
                rows.push(json!({"key":key,"version":row["version"],"base":row["base"],"pending":row["id"].is_null()}));
            }
        }
        return Ok(json!({"rows":rows,"verified":cfg["subject"].is_string()}));
    }
    let key = slot(d)?;
    let link = &cfg["events"][&key];
    if d["confirmed"] != true || !link.is_object() || link["version"] != d["version"] {
        return Err(BAD.into());
    }
    cfg["events"].as_object_mut().ok_or(BAD)?.remove(&key);
    save(&tx, s, p, cfg.to_string().as_bytes())?;
    backup::record(&tx, s, "Unlinked calendar event locally");
    tx.commit().map_err(err)?;
    Ok(Value::Null)
}

fn record(db: &Connection, s: &Session, d: &Value) -> Result<Value> {
    let cid = checked_id(field(d, "cid")?)?;
    let raw: Vec<u8> = db
        .query_row(
            "SELECT sealed FROM records WHERE uid=? AND space='personal' AND cid=?",
            params![s.uid, cid],
            |r| r.get(0),
        )
        .map_err(|_| STALE)?;
    let c: Value = serde_json::from_slice(&open(
        &s.key,
        &format!("case/{}/personal/{cid}", s.uid),
        &raw,
    )?)
    .map_err(err)?;
    if c["revision"] != d["revision"] || c["archived"] == true {
        return Err(STALE.into());
    }
    Ok(c)
}

fn entry<'a>(c: &'a mut Value, d: &Value) -> Result<&'a mut Value> {
    let target = field(d, "slot")?;
    if let Some(id) = target.strip_prefix("task-") {
        return c["register"]["tasks"]
            .as_array_mut()
            .and_then(|tasks| {
                tasks
                    .iter_mut()
                    .find(|t| t["id"] == id && t["done"] != true)
            })
            .ok_or_else(|| STALE.into());
    }
    // Recording an outcome opens a new hearing cycle. Keep the old calendar
    // entry separate so a later date cannot overwrite a historic appearance.
    let expected = c["register"]["hearings"][0]["id"]
        .as_str()
        .map(|id| format!("hearing-{id}"))
        .unwrap_or_else(|| "hearing".into());
    if expected != target {
        return Err(STALE.into());
    }
    Ok(c)
}
fn local(c: &mut Value, d: &Value) -> Result<String> {
    let row = entry(c, d)?;
    let date = field(row, "date")?;
    let time = row["time"].as_str().unwrap_or("");
    let value = if time.is_empty() {
        date.to_owned()
    } else {
        format!("{date}T{time}")
    };
    instant(&value)?;
    Ok(value)
}
fn ist() -> UtcOffset {
    UtcOffset::from_hms(5, 30, 0).unwrap()
}
fn instant(raw: &str) -> Result<OffsetDateTime> {
    let dt = match raw.len() {
        10 => Date::parse(raw, format_description!("[year]-[month]-[day]")).map(|d| d.midnight()),
        16 => PrimitiveDateTime::parse(
            raw,
            format_description!("[year]-[month]-[day]T[hour]:[minute]"),
        ),
        _ => return Err(BAD.into()),
    }
    .map_err(|_| BAD)?;
    if !(1900..=9998).contains(&dt.year()) {
        return Err(BAD.into());
    }
    Ok(dt.assume_offset(ist()))
}
fn payload(p: &str, at: &str, minutes: i64, create: Option<&str>) -> Result<Value> {
    let day = at.len() == 10;
    let start = instant(at)?;
    let end = start + time::Duration::minutes(if day { 1440 } else { minutes });
    let mut body = if p == "calendar" {
        let part = |v: OffsetDateTime| {
            if day {
                json!({"date":v.date().to_string()})
            } else {
                json!({"dateTime":v.format(&Rfc3339).unwrap()})
            }
        };
        json!({"start":part(start),"end":part(end)})
    } else {
        let part = |v: OffsetDateTime| json!({"dateTime":v.format(format_description!("[year]-[month]-[day]T[hour]:[minute]:00")).unwrap(),"timeZone":"India Standard Time"});
        json!({"start":part(start),"end":part(end),"isAllDay":day})
    };
    if create.is_none() && p == "calendar" {
        // Clear obsolete fields when switching between timed and all-day events.
        for key in ["start", "end"] {
            if day {
                body[key]["dateTime"] = Value::Null;
                body[key]["timeZone"] = Value::Null;
            } else {
                body[key]["date"] = Value::Null;
            }
        }
    }
    if let Some(id) = create {
        if p == "calendar" {
            body["id"] = json!(id);
            body["summary"] = json!("Juriva diary");
            body["visibility"] = json!("private");
        } else {
            body["transactionId"] = json!(id);
            body["subject"] = json!("Juriva diary");
            body["sensitivity"] = json!("private");
        }
    }
    Ok(body)
}
fn event_id(id: &str) -> Result<&str> {
    if id.is_empty()
        || id.len() > 1024
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_=+/".contains(&b))
    {
        return Err(UNKNOWN.into());
    }
    Ok(id)
}
fn remote_time(p: &str, v: &Value, day: bool) -> Result<OffsetDateTime> {
    if day && p == "calendar" {
        return instant(field(v, "date")?);
    }
    let raw = field(v, "dateTime")?;
    let dt = if p == "calendar" {
        OffsetDateTime::parse(raw, &Rfc3339).map_err(|_| UNSUPPORTED)?
    } else {
        let zone = match field(v, "timeZone")? {
            "UTC" => UtcOffset::UTC,
            "India Standard Time" | "Asia/Kolkata" => ist(),
            _ => return Err(UNSUPPORTED.into()),
        };
        OffsetDateTime::parse(&format!("{raw}Z"), &Rfc3339)
            .map_err(|_| UNSUPPORTED)?
            .replace_offset(zone)
    };
    if dt.second() != 0 || dt.nanosecond() != 0 || !(1900..=9998).contains(&dt.year()) {
        return Err(UNSUPPORTED.into());
    }
    let local = dt.to_offset(ist());
    if !(1900..=9998).contains(&local.year()) {
        return Err(UNSUPPORTED.into());
    }
    Ok(local)
}
fn parse(p: &str, v: &Value) -> Result<Value> {
    let google = p == "calendar";
    let id = event_id(field(v, "id")?)?;
    if v["status"] == "cancelled" || v["isCancelled"] == true {
        return Ok(json!({"missing":true}));
    }
    if !v["recurrence"].is_null()
        || !v["recurringEventId"].is_null()
        || v["attendeesOmitted"] == true
        || v["attendees"].as_array().is_some_and(|a| !a.is_empty())
        || v["isOrganizer"] == false
        || (!google && (v["type"] != "singleInstance" || v["isOrganizer"] != true))
        || (!v["attendees"].is_null() && !v["attendees"].is_array())
    {
        return Err(UNSUPPORTED.into());
    }
    let etag = required(v, if google { "etag" } else { "@odata.etag" }, 1024)?;
    let tag = etag.strip_prefix("W/").unwrap_or(etag);
    if tag.len() < 3
        || !tag.starts_with('"')
        || !tag.ends_with('"')
        || !tag[1..tag.len() - 1]
            .bytes()
            .all(|b| b.is_ascii_graphic() && b != b'"')
    {
        return Err(UNKNOWN.into());
    }
    let day = if google {
        v["start"]["date"].is_string()
    } else {
        v["isAllDay"] == true
    };
    let start = remote_time(p, &v["start"], day)?;
    let end = remote_time(p, &v["end"], day)?;
    let minutes = (end - start).whole_minutes();
    if !(1..=1440).contains(&minutes)
        || day && (minutes != 1440 || start.hour() != 0 || start.minute() != 0)
    {
        return Err(UNSUPPORTED.into());
    }
    let at = if day {
        start.date().to_string()
    } else {
        start
            .format(format_description!("[year]-[month]-[day]T[hour]:[minute]"))
            .map_err(|_| UNKNOWN)?
    };
    Ok(json!({"id":id,"etag":etag,"at":at,"minutes":minutes}))
}

fn request(
    client: &Client,
    p: &str,
    cfg: &Value,
    id: Option<&str>,
    body: Option<Value>,
    tag: Option<&str>,
) -> Result<RequestBuilder> {
    let google = p == "calendar";
    let mut url = reqwest::Url::parse(if google {
        "https://www.googleapis.com/calendar/v3/calendars/primary/events"
    } else {
        "https://graph.microsoft.com/v1.0/me/events"
    })
    .map_err(err)?;
    if let Some(id) = id {
        url.path_segments_mut()
            .map_err(|_| BAD)?
            .push(event_id(id)?);
    }
    if google && body.is_some() {
        url.query_pairs_mut().append_pair("sendUpdates", "none");
    }
    if body.is_none() {
        if google {
            url.query_pairs_mut().append_pair("fields","id,etag,start,end,status,attendees(responseStatus),attendeesOmitted,recurrence,recurringEventId");
        } else {
            url.query_pairs_mut().append_pair(
                "$select",
                "id,start,end,isAllDay,isCancelled,attendees,isOrganizer,type,recurrence",
            );
        }
    }
    #[cfg(test)]
    if let Some(port) = cfg["testPort"].as_u64() {
        let mut local = reqwest::Url::parse(&format!("http://127.0.0.1:{port}")).unwrap();
        local.set_path(url.path());
        local.set_query(url.query());
        url = local;
    }
    let req = match (body, id, tag) {
        (None, Some(_), None) => client.get(url),
        (Some(v), None, None) => client.post(url).json(&v),
        (Some(v), Some(_), Some(etag)) => client.patch(url).header("If-Match", etag).json(&v),
        _ => return Err(BAD.into()),
    };
    let req = if google {
        req
    } else {
        req.header(
            "Prefer",
            r#"outlook.timezone="India Standard Time", IdType="ImmutableId""#,
        )
    };
    Ok(req.bearer_auth(field(cfg, "token")?))
}
async fn fetch(req: RequestBuilder, p: &str, reading: bool) -> Result<Value> {
    let mut response = req.send().await.map_err(|_| UNKNOWN)?;
    match response.status().as_u16() {
        200 | 201 => {}
        404 | 410 if reading => return Ok(json!({"missing":true})),
        401 | 403 => {
            return Err(
                "Calendar access refused. Check permissions or renew the token in Connections."
                    .into(),
            )
        }
        409 | 412 => return Err(CONFLICT.into()),
        429 => return Err("Calendar rate limit reached. Retry later.".into()),
        _ => return Err(UNKNOWN.into()),
    }
    let mut buf = Vec::new();
    while let Some(part) = response.chunk().await.map_err(|_| UNKNOWN)? {
        if buf.len() + part.len() > 500000 {
            return Err(UNKNOWN.into());
        }
        buf.extend_from_slice(&part)
    }
    parse(p, &serde_json::from_slice(&buf).map_err(|_| UNKNOWN)?)
}

// No database lock is held during HTTP. Before every write, recheck the
// session, connection, event link and case revision from the encrypted store.
fn scoped<T>(
    vault: &Managed,
    token: &str,
    p: &str,
    d: &Value,
    f: impl FnOnce(&Connection, &Session, &mut Value, &str) -> Result<T>,
) -> Result<T> {
    let mut state = vault.0.lock().map_err(err)?;
    state.expire(now())?;
    let s = state
        .session
        .as_ref()
        .filter(|s| s.token == token)
        .ok_or(LOCKED)?;
    let tx = state.db.unchecked_transaction().map_err(err)?;
    let mut cfg = metadata(&tx, s, p)?
        .filter(|v| v["id"] == d["connection"] && v["subject"].is_string())
        .ok_or("Check the calendar account in Connections first.")?;
    let key = slot(d)?;
    let out = f(&tx, s, &mut cfg, &key)?;
    tx.commit().map_err(err)?;
    Ok(out)
}
fn prepare(
    db: &Connection,
    s: &Session,
    cfg: &mut Value,
    p: &str,
    key: &str,
    d: &Value,
) -> Result<Value> {
    let mut c = record(db, s, d)?;
    let at = local(&mut c, d)?;
    if d["at"] != at {
        return Err(STALE.into());
    }
    let row = &cfg["events"][key];
    if row["version"] != d["version"] {
        return Err(CONFLICT.into());
    }
    if d["op"] == "diary_create" {
        if !row.is_null() {
            return Err(CONFLICT.into());
        }
        if cfg["events"].as_object().is_some_and(|v| v.len() >= 2000) {
            return Err("Unlink older calendar entries first.".into());
        }
        // Reserve before POST. The provider sees only this random identifier.
        let key_id = bytes::<16>()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>();
        cfg["events"][key] = json!({"base":at,"version":nonce(),"request":key_id});
        save(db, s, p, cfg.to_string().as_bytes())?;
    } else if !row.is_object() || (d["op"] == "diary_retry") != row["id"].is_null() {
        return Err(CONFLICT.into());
    }
    Ok(cfg["events"][key].clone())
}
fn check_link(cfg: &Value, key: &str, row: &Value) -> Result<()> {
    if cfg["events"][key] != *row {
        return Err(CONFLICT.into());
    }
    Ok(())
}
fn import(c: &mut Value, d: &Value, at: &str) -> Result<()> {
    instant(at)?;
    let r = entry(c, d)?;
    if r["limitation"].is_object() {
        return Err(PROTECTED.into());
    }
    if d["slot"].as_str().is_some_and(|v| v.starts_with("hearing")) && r["date"] != at[..10] {
        r["itemNumber"] = json!("");
        r["courtReceipt"] = Value::Null;
    }
    r["date"] = json!(&at[..10]);
    r["time"] = json!(at.get(11..).unwrap_or(""));
    if d["slot"].as_str().is_some_and(|v| v.starts_with("task-")) {
        r["updated"] = json!(now() * 1000)
    }
    let mut log = c["activity"].as_array().cloned().unwrap_or_default();
    log.insert(
        0,
        json!({"label":"Calendar change accepted","at":now()*1000}),
    );
    log.truncate(50);
    c["activity"] = json!(log);
    Ok(())
}

pub(super) async fn sync(
    vault: &Managed,
    client: &Client,
    token: &str,
    p: &str,
    d: &Value,
    config: &Value,
) -> Result<Value> {
    let op = field(d, "op")?;
    if !supported(p)
        || d["confirmed"] != true
        || config["id"] != d["connection"]
        || !matches!(
            op,
            "diary_create" | "diary_retry" | "diary_read" | "diary_push" | "diary_pull"
        )
    {
        return Err(BAD.into());
    }
    let row = scoped(vault, token, p, d, |db, s, cfg, key| {
        if cfg["token"] != config["token"] {
            return Err(CONFLICT.into());
        }
        prepare(db, s, cfg, p, key, d)
    })?;
    let at = field(d, "at")?;
    let creating = row["id"].is_null();
    let mut remote = if creating {
        let id = field(&row, "request")?;
        let mut event = json!({"missing":true});
        if op == "diary_retry" && p == "calendar" {
            event = fetch(request(client, p, config, Some(id), None, None)?, p, true).await?;
        }
        if event["missing"] == true {
            if row["base"] != at {
                return Err("The local time changed after the interrupted request. Check the provider and unlink this pending request first.".into());
            }
            let body = payload(p, at, 30, Some(id))?;
            event = fetch(
                request(client, p, config, None, Some(body), None)?,
                p,
                false,
            )
            .await?;
        }
        if p == "calendar" && event["id"] != id {
            return Err(UNKNOWN.into());
        }
        event
    } else {
        let id = field(&row, "id")?;
        let value = fetch(request(client, p, config, Some(id), None, None)?, p, true).await?;
        if value["missing"] != true && value["id"] != id {
            return Err(UNKNOWN.into());
        }
        value
    };
    if op == "diary_read" {
        return scoped(vault, token, p, d, |db, s, cfg, key| {
            check_link(cfg, key, &row)?;
            record(db, s, d)?;
            if remote["missing"] == true {
                return Ok(json!({"missing":true}));
            }
            let result = json!({"at":remote["at"],"etag":remote["etag"],"base":row["base"]});
            if result.to_string().contains(field(cfg, "token")?) {
                return Err(UNKNOWN.into());
            }
            Ok(result)
        });
    }
    if !creating {
        if remote["missing"] == true || remote["etag"] != d["etag"] || remote["at"] != d["remote"] {
            return Err(CONFLICT.into());
        }
        if op == "diary_push" {
            scoped(vault, token, p, d, |db, s, cfg, key| {
                check_link(cfg, key, &row)?;
                record(db, s, d)?;
                Ok(())
            })?;
            let minutes = if field(&remote, "at")?.len() == 10 {
                30
            } else {
                remote["minutes"].as_i64().ok_or(BAD)?
            };
            let body = payload(p, at, minutes, None)?;
            remote = fetch(
                request(
                    client,
                    p,
                    config,
                    Some(field(&row, "id")?),
                    Some(body),
                    Some(field(&remote, "etag")?),
                )?,
                p,
                false,
            )
            .await?;
            if remote["id"] != row["id"] || remote["at"] != at {
                return Err(LOST.into());
            }
        }
    }
    let applied = field(&remote, "at")?;
    scoped(vault, token, p, d, |db, s, cfg, key| {
        check_link(cfg, key, &row)?;
        let mut c = record(db, s, d).map_err(|_| LOST)?;
        let pull = op == "diary_pull" && applied != at;
        if pull {
            import(&mut c, d, applied)?;
            write_case(
                db,
                s,
                "personal",
                &json!({"record":c,"additions":[],"removals":[]}),
            )?;
        }
        let base = if creating {
            field(&row, "base")?
        } else {
            applied
        };
        cfg["events"][key] = json!({"base":base,"version":nonce(),"id":remote["id"]});
        save(db, s, p, cfg.to_string().as_bytes())?;
        backup::record(db, s, &format!("Reviewed calendar sync {p} {op}"));
        Ok(json!({"pulled":pull,"changed":applied!=base}))
    })
}

#[cfg(test)]
mod tests;
