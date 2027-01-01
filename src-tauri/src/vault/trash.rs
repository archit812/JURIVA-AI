//! Keep deleted records out of normal queries and new backups. Files and draft
//! slots move with their parent. Their authenticated context stays unchanged
//! because they can only be read back in the original account, space and case.
use super::*;
const RETENTION: u64 = 30 * 86400;

pub(super) fn manage(
    db: &mut Connection,
    s: &Session,
    space: &str,
    action: &str,
    data: &Value,
    t: u64,
) -> Result<Value> {
    let uid = &s.uid;
    let bin = format!("trash-{space}");
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(err)?;
    let mut list = Vec::new();
    let mut expired = Vec::new();
    {
        let mut q = tx
            .prepare("SELECT cid,sealed FROM records WHERE uid=? AND space=?")
            .map_err(err)?;
        let mut rows = q.query(params![uid, bin]).map_err(err)?;
        while let Some(row) = rows.next().map_err(err)? {
            let cid: String = row.get(0).map_err(err)?;
            let blob: Vec<u8> = row.get(1).map_err(err)?;
            let raw = open(&s.key, &format!("case/{uid}/{bin}/{cid}"), &blob)?;
            let item: Value = serde_json::from_slice(&raw).map_err(err)?;
            let deadline = item["expiresAt"].as_u64().ok_or(INTEGRITY)?;
            if deadline <= t * 1000 {
                expired.push(cid);
            } else {
                list.push(json!({"id":cid,"title":item["title"],"number":item["number"],"archived":item["archived"],
                    "revision":item["revision"],"expiresAt":deadline}));
            }
        }
    }
    for cid in expired {
        tx.execute(
            "DELETE FROM documents WHERE uid=? AND space=? AND cid=?",
            params![uid, bin, cid],
        )
        .map_err(err)?;
        tx.execute(
            "DELETE FROM records WHERE uid=? AND space=? AND cid=?",
            params![uid, bin, cid],
        )
        .map_err(err)?;
        if space == "personal" {
            tx.execute(
                "DELETE FROM mail_log WHERE uid=? AND cid=?",
                params![uid, cid],
            )
            .map_err(err)?;
        }
    }
    if action == "trash_list" {
        tx.commit().map_err(err)?;
        return Ok(Value::Array(list));
    }
    let cid = checked_id(field(data, "cid")?)?;
    let deleting = action == "trash_case";
    if deleting && data["confirmed"] != true {
        return Err("Confirm deletion first.".into());
    }
    if !deleting && !list.iter().any(|item| item["id"] == cid) {
        tx.commit().map_err(err)?;
        return Err("This case expired or was already recovered. Refresh Recently deleted.".into());
    }
    if deleting
        && space == "personal"
        && tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM folders WHERE owner=? AND cid=?)",
                params![uid, cid],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
    {
        return Err(
            "Close this case’s shared folders in Firm workspace before deleting it.".into(),
        );
    }
    let (from, to) = if deleting {
        (space, bin.as_str())
    } else {
        (bin.as_str(), space)
    };
    let blob: Vec<u8> = tx
        .query_row(
            "SELECT sealed FROM records WHERE uid=? AND space=? AND cid=?",
            params![uid, from, cid],
            |r| r.get(0),
        )
        .map_err(|_| STALE)?;
    let raw = open(&s.key, &format!("case/{uid}/{from}/{cid}"), &blob)?;
    let mut item: Value = serde_json::from_slice(&raw).map_err(err)?;
    if deleting {
        requests::check_inactive(&item)?;
    }
    let revision = item["revision"].as_u64().ok_or(INTEGRITY)?;
    if Some(revision) != data["revision"].as_u64() {
        return Err(STALE.into());
    }
    let label = if deleting {
        item["expiresAt"] = json!((t + RETENTION) * 1000);
        item["pinned"] = json!(false);
        "Case moved to Recently deleted"
    } else {
        item.as_object_mut().ok_or(INTEGRITY)?.remove("expiresAt");
        "Case recovered"
    };
    item["revision"] = json!(revision + 1);
    item["updated"] = json!(t * 1000);
    let mut events = item["activity"].as_array().cloned().unwrap_or_default();
    events.insert(0, json!({"label":label,"at":t*1000}));
    events.truncate(50);
    item["activity"] = Value::Array(events);
    let sealed = seal(
        &s.key,
        &format!("case/{uid}/{to}/{cid}"),
        &serde_json::to_vec(&item).map_err(err)?,
    )?;
    tx.execute(
        "INSERT INTO records(uid,space,cid,sealed) VALUES(?,?,?,?)",
        params![uid, to, cid, sealed],
    )
    .map_err(err)?;
    tx.execute(
        "UPDATE documents SET space=? WHERE uid=? AND space=? AND cid=?",
        params![to, uid, from, cid],
    )
    .map_err(err)?;
    tx.execute(
        "UPDATE working SET space=? WHERE uid=? AND space=? AND cid=?",
        params![to, uid, from, cid],
    )
    .map_err(err)?;
    tx.execute(
        "DELETE FROM records WHERE uid=? AND space=? AND cid=?",
        params![uid, from, cid],
    )
    .map_err(err)?;
    if space == "personal" {
        tx.execute("INSERT OR IGNORE INTO pending_backup(uid) VALUES(?)", [uid])
            .map_err(err)?;
        backup::record(&tx, s, label);
    }
    tx.commit().map_err(err)?;
    Ok(Value::Null)
}
