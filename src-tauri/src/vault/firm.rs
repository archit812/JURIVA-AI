//! Encrypted, selectively published matter folders. Neither the account key nor
//! the original case ever leaves the owner's vault. Invitations need both the
//! named local account and a random one-use secret supplied out of band.
use super::*;
const DENIED: &str = "No access to this folder. Refresh your workspace.";
const CONFLICT: &str =
    "This folder changed. Copy any edits, then refresh and compare before saving.";
const BAD: &str = "Check the requested action and selection.";
pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS folders(
      fid TEXT PRIMARY KEY, owner TEXT NOT NULL, space TEXT NOT NULL CHECK(space='personal'), cid TEXT NOT NULL, sealed BLOB NOT NULL,
      FOREIGN KEY(owner,space,cid) REFERENCES records(uid,space,cid) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS grants(
      fid TEXT REFERENCES folders(fid) ON DELETE CASCADE,uid TEXT REFERENCES accounts(uid) ON DELETE CASCADE,
      pending INTEGER NOT NULL, sealed BLOB NOT NULL, PRIMARY KEY(fid,uid));").map_err(err)
}
fn text<'a>(v: &'a Value, k: &str, n: usize) -> Result<&'a str> {
    let val = field(v, k)?.trim();
    if val.is_empty() || val.chars().count() > n {
        return Err(BAD.into());
    }
    Ok(val)
}
fn secret(buf: &[u8]) -> Result<Key> {
    Ok(Zeroizing::new(buf.try_into().map_err(|_| DENIED)?))
}
fn key_for(db: &Connection, s: &Session, fid: &str) -> Result<Key> {
    let blob: Vec<u8> = db
        .query_row(
            "SELECT sealed FROM grants WHERE fid=? AND uid=? AND pending=0",
            params![fid, s.uid],
            |r| r.get(0),
        )
        .map_err(|_| DENIED)?;
    secret(&open(&s.key, &format!("grant/{fid}/{}", s.uid), &blob)?)
}
fn issue(db: &Connection, s: &Session, fid: &str, key: &Key) -> Result<()> {
    let blob = seal(&s.key, &format!("grant/{fid}/{}", s.uid), key.as_ref())?;
    db.execute(
        "INSERT OR REPLACE INTO grants VALUES(?,?,0,?)",
        params![fid, s.uid, blob],
    )
    .map_err(err)?;
    Ok(())
}
fn read(db: &Connection, key: &Key, fid: &str) -> Result<Value> {
    let blob: Vec<u8> = db
        .query_row("SELECT sealed FROM folders WHERE fid=? AND owner NOT IN (SELECT uid FROM account_deletions)", [fid], |r| {
            r.get(0)
        })
        .map_err(|_| DENIED)?;
    serde_json::from_slice(&open(key, &format!("folder/{fid}"), &blob)?).map_err(err)
}
fn project(mut f: Value, s: &Session) -> Result<Value> {
    let role = field(&f["members"][&s.uid], "role")?.to_owned();
    f["role"] = json!(role);
    f["me"] = json!(s.uid);
    // Project from an allowlist. Legacy tasks were never explicitly shared as diary entries.
    if role == "clerk" {
        let entries: Vec<_> = f["tasks"]
            .as_array()
            .ok_or(INTEGRITY)?
            .iter()
            .filter(|x| x["assigned"] == s.uid && x["diary"] == true)
            .map(|x| json!({"title":x["title"],"id":x["id"],"done":x["done"]}))
            .collect();
        return Ok(
            json!({"fid":f["fid"],"name":f["name"],"firm":f["firm"],"role":role,
            "revision":f["revision"],"tasks":entries}),
        );
    }
    if role == "client" {
        f["documents"]
            .as_array_mut()
            .ok_or(INTEGRITY)?
            .retain(|d| d["reviewer"] == s.uid);
        for doc in f["documents"].as_array_mut().ok_or(INTEGRITY)? {
            doc["history"] = json!([]);
            doc["reviews"] = json!([]);
        }
        f["members"] = json!({});
        f["tasks"] = json!([]);
        f["audit"] = json!([]);
        f["cid"] = Value::Null;
    } else {
        f["members"]
            .as_object_mut()
            .ok_or(INTEGRITY)?
            .retain(|_, m| m["pending"] != true || role == "owner");
        if role != "owner" {
            f["cid"] = Value::Null;
        }
    }
    Ok(f)
}
fn item<'a>(f: &'a mut Value, k: &str, d: &Value) -> Result<&'a mut Value> {
    let id = field(d, "id")?;
    f[k].as_array_mut()
        .and_then(|items| items.iter_mut().find(|x| x["id"] == id))
        .ok_or(BAD.into())
}
fn add(f: &mut Value, k: &str, entry: Value) -> Result<()> {
    let rows = f[k].as_array_mut().ok_or(INTEGRITY)?;
    rows.push(entry);
    Ok(())
}
fn store_folder(
    db: &Connection,
    s: &Session,
    key: &Key,
    f: &mut Value,
    t: u64,
    event: &str,
) -> Result<()> {
    f["revision"] = json!(f["revision"].as_u64().ok_or(INTEGRITY)? + 1);
    let rev = f["revision"].clone();
    add(
        f,
        "audit",
        json!({"time":t,"by":s.email,"event":event,"revision":rev}),
    )?;
    let fid = field(f, "fid")?;
    let raw = serde_json::to_vec(f).map_err(err)?;
    if raw.len() > 12 * 1024 * 1024 {
        return Err("Folder is full. Create another folder.".into());
    }
    let blob = seal(key, &format!("folder/{fid}"), &raw)?;
    db.execute(
        "UPDATE folders SET sealed=? WHERE fid=?",
        params![blob, fid],
    )
    .map_err(err)?;
    Ok(())
}
pub(super) fn manage(db: &mut Connection, s: &Session, d: &Value, t: u64) -> Result<Value> {
    let op = field(d, "op")?;
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(err)?;
    if op == "list" {
        let mut q = tx
            .prepare("SELECT fid FROM grants WHERE uid=? AND pending=0 AND fid IN (SELECT fid FROM folders WHERE owner NOT IN (SELECT uid FROM account_deletions)) ORDER BY rowid DESC")
            .map_err(err)?;
        let mut out = vec![];
        for row in q
            .query_map([&s.uid], |r| r.get::<_, String>(0))
            .map_err(err)?
        {
            let fid = row.map_err(err)?;
            let f = read(&tx, &key_for(&tx, s, &fid)?, &fid)?;
            out.push(json!({"fid":fid,"name":f["name"],"firm":f["firm"],"role":f["members"][&s.uid]["role"]}));
        }
        return Ok(json!(out));
    }
    if op == "create" {
        let cid = checked_id(field(d, "cid")?)?;
        let raw: Vec<u8> = tx
            .query_row(
                "SELECT sealed FROM records WHERE uid=? AND space='personal' AND cid=?",
                params![s.uid, cid],
                |r| r.get(0),
            )
            .map_err(|_| DENIED)?;
        let case: Value = serde_json::from_slice(&open(
            &s.key,
            &format!("case/{}/personal/{cid}", s.uid),
            &raw,
        )?)
        .map_err(err)?;
        if case["archived"] == true || d["confirmed"] != true {
            return Err(BAD.into());
        }
        let fid = URL_SAFE_NO_PAD.encode(bytes::<18>());
        let key = Zeroizing::new(bytes::<32>());
        let mut f = json!({"fid":fid,"firm":text(d,"firm",120)?,"name":text(d,"name",180)?,"cid":cid,
          "revision":0,"members":{},"documents":[],"audit":[],"tasks":[]});
        f["members"][&s.uid] = json!({"role":"owner","email":s.email});
        tx.execute(
            "INSERT INTO folders VALUES(?,?,'personal',?,X'')",
            params![fid, s.uid, cid],
        )
        .map_err(err)?;
        issue(&tx, s, &fid, &key)?;
        store_folder(&tx, s, &key, &mut f, t, "Created shared folder")?;
        tx.commit().map_err(err)?;
        return project(f, s);
    }
    if op == "accept" {
        let (fid, code) = field(d, "invite")?.trim().split_once('.').ok_or(DENIED)?;
        let pass = secret(&URL_SAFE_NO_PAD.decode(code).map_err(|_| DENIED)?)?;
        let blob: Vec<u8> = tx
            .query_row(
                "SELECT sealed FROM grants WHERE fid=? AND uid=? AND pending=1",
                params![fid, s.uid],
                |r| r.get(0),
            )
            .map_err(|_| DENIED)?;
        let key =
            secret(&open(&pass, &format!("invite/{fid}/{}", s.uid), &blob).map_err(|_| DENIED)?)?;
        let mut f = read(&tx, &key, fid)?;
        let m = &mut f["members"][&s.uid];
        if m["pending"] != true || m["expires"].as_u64().unwrap_or_default() <= t {
            return Err("Invitation expired. Request a new code.".into());
        }
        m["pending"] = json!(false);
        issue(&tx, s, fid, &key)?;
        store_folder(&tx, s, &key, &mut f, t, "Joined folder")?;
        tx.commit().map_err(err)?;
        return project(f, s);
    }
    let fid = checked_id(field(d, "fid")?)?;
    let key = key_for(&tx, s, fid)?;
    let mut f = read(&tx, &key, fid)?;
    if op == "read" {
        return project(f, s);
    }
    if f["revision"] != d["revision"] {
        return Err(CONFLICT.into());
    }
    let role = field(&f["members"][&s.uid], "role")?.to_owned();
    let owner = role == "owner";
    let partner = owner || role == "partner";
    let editor = partner || role == "associate";
    if op == "close" && owner && d["confirmed"] == true && d["name"] == f["name"] {
        tx.execute("DELETE FROM folders WHERE fid=?", [fid])
            .map_err(err)?;
        backup::record(&tx, s, "Closed shared folder");
        tx.commit().map_err(err)?;
        return Ok(Value::Null);
    }
    let mut invite = None;
    let event = match op {
        "invite" if owner && d["confirmed"] == true => {
            let email = address(field(d, "email")?)?;
            let uid = id(&email);
            let role = field(d, "role")?;
            if !matches!(role, "partner" | "associate" | "clerk" | "client")
                || !f["members"][&uid].is_null()
            {
                return Err(BAD.into());
            }
            let pass = Zeroizing::new(bytes::<32>());
            let blob = seal(&pass, &format!("invite/{fid}/{uid}"), key.as_ref())?;
            tx.execute(
                "INSERT INTO grants VALUES(?,?,1,?)",
                params![fid, uid, blob],
            )
            .map_err(|_| "Check the local account address. It must already exist on this Mac.")?;
            f["members"][&uid] =
                json!({"role":role,"email":email,"pending":true,"expires":t+86400});
            invite = Some(format!("{fid}.{}", URL_SAFE_NO_PAD.encode(*pass)));
            format!("Invited {email} as {role}")
        }
        "revoke" if owner && d["confirmed"] == true => {
            let uid = checked_id(field(d, "uid")?)?;
            if uid == s.uid {
                return Err(DENIED.into());
            }
            let email = field(&f["members"][uid], "email")?.to_owned();
            tx.execute(
                "DELETE FROM grants WHERE fid=? AND uid=?",
                params![fid, uid],
            )
            .map_err(err)?;
            f["members"].as_object_mut().ok_or(INTEGRITY)?.remove(uid);
            for doc in f["documents"].as_array_mut().ok_or(INTEGRITY)? {
                if doc["reviewer"] == uid {
                    doc["reviewer"] = Value::Null;
                    if doc["status"] == "Pending" {
                        doc["status"] = json!("Review cancelled")
                    }
                }
            }
            for task in f["tasks"].as_array_mut().ok_or(INTEGRITY)? {
                if task["assigned"] == uid {
                    task["assigned"] = Value::Null
                }
            }
            format!("Revoked {email}")
        }
        "publish" if editor && d["confirmed"] == true => {
            let title = text(d, "title", 180)?;
            add(
                &mut f,
                "documents",
                json!({"id":URL_SAFE_NO_PAD.encode(bytes::<16>()),"title":title,"text":text(d,"text",100000)?,
                "version":1,"history":[],"status":"Draft"}),
            )?;
            format!("Published {title}")
        }
        "edit" if editor => {
            let doc = item(&mut f, "documents", d)?;
            let version = doc["version"].as_u64().ok_or(INTEGRITY)?;
            let body = text(d, "text", 100000)?;
            if doc["text"] == body {
                return Err("No changes to save.".into());
            }
            let previous = json!({"version":version,"text":doc["text"],"status":doc["status"]});
            add(doc, "history", previous)?;
            doc["version"] = json!(version + 1);
            doc["text"] = json!(body);
            doc["reviewer"] = Value::Null;
            doc["status"] = json!("Draft");
            format!("Edited {} · v{}", doc["title"], version + 1)
        }
        "task" | "request" if partner => {
            let uid = field(d, "uid")?;
            let m = &f["members"][uid];
            let target = field(m, "role")?.to_owned();
            if m["pending"] == true
                || target == "client" && op == "task"
                || target == "clerk" && (op != "task" || d["diary"] != true)
            {
                return Err(BAD.into());
            }
            let email = field(m, "email")?.to_owned();
            if op == "task" {
                let title = text(d, "title", 240)?;
                add(
                    &mut f,
                    "tasks",
                    json!({"id":URL_SAFE_NO_PAD.encode(bytes::<16>()),"title":title,"assigned":uid,"done":false,"diary":target=="clerk"}),
                )?;
                format!("Assigned {title} to {email}")
            } else {
                if uid == s.uid || d["confirmed"] != true {
                    return Err(BAD.into());
                }
                let doc = item(&mut f, "documents", d)?;
                doc["reviewer"] = json!(uid);
                doc["status"] = json!("Pending");
                format!(
                    "Requested approval from {email} for {} v{}",
                    doc["title"], doc["version"]
                )
            }
        }
        "complete" if role != "client" => {
            let task = item(&mut f, "tasks", d)?;
            if task["assigned"] != s.uid
                || task["done"] == true
                || role == "clerk" && task["diary"] != true
            {
                return Err(DENIED.into());
            }
            task["done"] = json!(true);
            format!("Completed {}", task["title"])
        }
        "decide" if role != "clerk" => {
            let doc = item(&mut f, "documents", d)?;
            if doc["reviewer"] != s.uid || doc["status"] != "Pending" {
                return Err(DENIED.into());
            }
            let decision = match field(d, "decision")? {
                "Approved" => "Approved",
                "Changes requested" => "Changes requested",
                _ => return Err(BAD.into()),
            };
            let comment = match d.get("comment") {
                None => "",
                Some(value) => value.as_str().ok_or(BAD)?.trim(),
            };
            if comment.chars().count() > 2000
                || (decision == "Changes requested" && comment.is_empty())
            {
                return Err("Describe the requested changes in up to 2,000 characters.".into());
            }
            let review = json!({"version":doc["version"],"decision":decision,
                "reviewer":s.email,"comment":comment,"at":now()});
            if doc["reviews"].is_null() {
                doc["reviews"] = json!([]);
            }
            add(doc, "reviews", review)?;
            doc["status"] = json!(decision);
            format!("{decision} · {} v{}", doc["title"], doc["version"])
        }
        _ => return Err(DENIED.into()),
    };
    store_folder(&tx, s, &key, &mut f, t, &event)?;
    tx.commit().map_err(err)?;
    let mut view = project(f, s)?;
    if let Some(code) = invite {
        view["invite"] = json!(code)
    }
    Ok(view)
}
