use super::*;

// Working copies are isolated from the saved case until explicitly saved.
// The caller supplies a new random slot per editor, not a filename.
pub(super) fn working(
    db: &Connection,
    s: &Session,
    action: &str,
    space: &str,
    data: &Value,
) -> Result<Value> {
    let uid = &s.uid;
    if action == "working_list" {
        let mut q = db
            .prepare("SELECT cid,slot,sealed FROM working WHERE uid=? AND space=?")
            .map_err(err)?;
        let mut rows = q.query(params![uid, space]).map_err(err)?;
        let mut out = Vec::new();
        while let Some(row) = rows.next().map_err(err)? {
            let cid: String = row.get(0).map_err(err)?;
            let slot: String = row.get(1).map_err(err)?;
            let blob: Vec<u8> = row.get(2).map_err(err)?;
            let raw = open(&s.key, &format!("draft/{uid}/{space}/{cid}/{slot}"), &blob)?;
            out.push(serde_json::from_slice::<Value>(&raw).map_err(err)?);
        }
        return Ok(Value::Array(out));
    }
    let cid = checked_id(field(data, "cid")?)?;
    let slot = checked_id(field(data, "slot")?)?;
    if action == "working_delete" {
        clear(db, s, space, cid, slot)?;
        return Ok(Value::Null);
    }
    let title = field(data, "title")?;
    let text = field(data, "text")?;
    if title.len() > 2048 || text.len() > 500000 {
        return Err("Draft is too large for local recovery.".into());
    }
    let raw =
        serde_json::to_vec(&json!({"cid":cid,"slot":slot,"title":title,"text":text,"at":now()}))
            .map_err(err)?;
    let sealed = seal(&s.key, &format!("draft/{uid}/{space}/{cid}/{slot}"), &raw)?;
    db.execute(
        "INSERT INTO working(uid,space,cid,slot,sealed) VALUES(?,?,?,?,?)
        ON CONFLICT(uid,space,cid,slot) DO UPDATE SET sealed=excluded.sealed",
        params![uid, space, cid, slot, sealed],
    )
    .map_err(err)?;
    Ok(Value::Null)
}
pub(super) fn clear(
    db: &Connection,
    s: &Session,
    space: &str,
    cid: &str,
    slot: &str,
) -> Result<()> {
    db.execute(
        "DELETE FROM working WHERE uid=? AND space=? AND cid=? AND slot=?",
        params![s.uid, space, cid, slot],
    )
    .map_err(err)?;
    Ok(())
}

pub(super) fn legacy(db: &mut Connection, s: &Session, data: &Value, t: u64) -> Result<Value> {
    if s.legacy_until <= t {
        return Err("Confirm access on this Mac again.".into());
    }
    let mut payload = data.clone();
    let v = &mut payload["record"];
    backup::validate(v)?;
    let docs = v["docs"].as_array().ok_or(INTEGRITY)?;
    let files = data["additions"].as_array().ok_or(INTEGRITY)?;
    if docs.len() != files.len() {
        return Err(INTEGRITY.into());
    }
    for (doc, file) in docs.iter().zip(files) {
        if doc["id"] != file["id"]
            || STANDARD.decode(field(file, "body")?).map_err(err)?.len() as u64
                != doc["size"].as_u64().ok_or(INTEGRITY)?
        {
            return Err(INTEGRITY.into());
        }
    }
    let exists: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM records WHERE uid=? AND space='personal' AND cid=?)",
            params![s.uid, field(v, "id")?],
            |r| r.get(0),
        )
        .map_err(err)?;
    if exists {
        return Ok(json!(false));
    }
    v.as_object_mut().ok_or(INTEGRITY)?.remove("revision");
    payload["removals"] = json!([]);
    payload["completed"] = Value::Null;
    store(db, s, "save", "personal", &payload)?;
    backup::record(db, s, "Legacy case imported");
    Ok(json!(true))
}

pub(super) fn confirm_owner() -> Result<Value> {
    #[cfg(target_os = "macos")]
    {
        extern "C" {
            fn juriva_confirm_owner() -> i32;
        }
        // Invoked only from the blocking account worker, never the UI thread.
        if unsafe { juriva_confirm_owner() } == 1 {
            return Ok(Value::Null);
        }
    }
    Err("Mac owner verification was not completed.".into())
}
