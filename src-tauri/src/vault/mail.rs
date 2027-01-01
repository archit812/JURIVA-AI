//! Account-local sender and delivery journal. Neither is included in shared cases.
use super::*;
mod reminder;
use std::time::Duration;
const UNKNOWN: &str = "Delivery unconfirmed. Check the existing update before sending another.";
pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS mail_config(uid TEXT PRIMARY KEY REFERENCES accounts(uid) ON DELETE CASCADE,sealed BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS mail_log(uid TEXT REFERENCES accounts(uid) ON DELETE CASCADE,cid TEXT,pid TEXT,request TEXT,sealed BLOB NOT NULL,PRIMARY KEY(uid,cid,pid,request));").map_err(err)
}
fn config(db: &Connection, s: &Session) -> Result<Option<Value>> {
    let found: Option<Vec<u8>> = db
        .query_row(
            "SELECT sealed FROM mail_config WHERE uid=?",
            [&s.uid],
            |r| r.get(0),
        )
        .optional()
        .map_err(err)?;
    found
        .map(|bytes| {
            let raw = open(&s.key, &format!("sender/{}", s.uid), &bytes)?;
            serde_json::from_slice(&raw).map_err(err)
        })
        .transpose()
}
fn keys(data: &Value) -> Result<(&str, &str)> {
    Ok((
        checked_id(field(data, "cid")?)?,
        checked_id(field(data, "pid")?)?,
    ))
}
// One durable provider request per outcome and recipient, scoped to this vault.
fn outcome_request(s: &Session, cid: &str, pid: &str, data: &Value) -> Result<Option<String>> {
    if data.get("hearing").is_none() {
        return Ok(None);
    }
    let hid = checked_id(field(data, "hearing")?)?;
    let scope = format!("outcome/{}/{cid}/{pid}/{hid}", s.uid);
    Ok(Some(
        URL_SAFE_NO_PAD.encode(Sha256::digest(scope.as_bytes())),
    ))
}
fn read(
    db: &Connection,
    s: &Session,
    cid: &str,
    pid: &str,
    request: &str,
) -> Result<Option<Value>> {
    let row: Option<Vec<u8>> = db
        .query_row(
            "SELECT sealed FROM mail_log WHERE uid=? AND cid=? AND pid=? AND request=?",
            params![s.uid, cid, pid, request],
            |r| r.get(0),
        )
        .optional()
        .map_err(err)?;
    row.map(|bytes| {
        let raw = open(
            &s.key,
            &format!("delivery/{}/{cid}/{pid}/{request}", s.uid),
            &bytes,
        )?;
        serde_json::from_slice(&raw).map_err(err)
    })
    .transpose()
}
fn write(db: &Connection, s: &Session, cid: &str, pid: &str, msg: &Value) -> Result<()> {
    let request = field(msg, "request")?;
    let data = seal(
        &s.key,
        &format!("delivery/{}/{cid}/{pid}/{request}", s.uid),
        &serde_json::to_vec(msg).map_err(err)?,
    )?;
    db.execute("INSERT INTO mail_log(uid,cid,pid,request,sealed) VALUES(?,?,?,?,?) ON CONFLICT(uid,cid,pid,request) DO UPDATE SET sealed=excluded.sealed",params![s.uid,cid,pid,request,data]).map_err(err)?;
    Ok(())
}
pub(super) fn manage(db: &Connection, s: &Session, action: &str, data: &Value) -> Result<Value> {
    match action {
        "mail_config" => {
            let sender = address(field(data, "sender")?)?;
            let key = field(data, "apiKey")?;
            if !key.starts_with("re_")
                || key.len() < 12
                || key.len() > 256
                || !key
                    .bytes()
                    .all(|x| x.is_ascii_alphanumeric() || x == b'-' || x == b'_')
            {
                return Err("Check your Resend API key.".into());
            }
            let raw = Zeroizing::new(
                serde_json::to_vec(&json!({"sender":sender,"key":key})).map_err(err)?,
            );
            let data = seal(&s.key, &format!("sender/{}", s.uid), &raw)?;
            db.execute("INSERT INTO mail_config(uid,sealed) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET sealed=excluded.sealed",params![s.uid,data]).map_err(err)?;
            backup::record(db, s, "Email sender saved");
            Ok(json!(sender))
        }
        "mail_settings" => Ok(config(db, s)?
            .map(|c| c["sender"].clone())
            .unwrap_or(Value::Null)),
        "mail_remove" => {
            db.execute("DELETE FROM mail_config WHERE uid=?", [&s.uid])
                .map_err(err)?;
            backup::record(db, s, "Email sender removed");
            Ok(Value::Null)
        }
        "reminder_review" => reminder::review(db, s, data, now()),
        "mail_history" => {
            let (cid, pid) = keys(data)?;
            if !exists(db, s, cid)? {
                return Ok(json!([]));
            }
            if let Some(id) = outcome_request(s, cid, pid, data)? {
                return Ok(Value::Array(
                    read(db, s, cid, pid, &id)?.into_iter().collect(),
                ));
            }
            let mut q=db.prepare("SELECT request FROM mail_log WHERE uid=? AND cid=? AND pid=? AND request NOT LIKE 'notice.%' ORDER BY rowid DESC LIMIT 20").map_err(err)?;
            let mut rows = q.query(params![s.uid, cid, pid]).map_err(err)?;
            let mut result = Vec::new();
            while let Some(row) = rows.next().map_err(err)? {
                if let Some(value) = read(
                    db,
                    s,
                    cid,
                    pid,
                    row.get_ref(0).map_err(err)?.as_str().map_err(err)?,
                )? {
                    result.push(value)
                }
            }
            Ok(Value::Array(result))
        }
        _ => Err("Unknown mail action.".into()),
    }
}
fn exists(db: &Connection, s: &Session, cid: &str) -> Result<bool> {
    db.query_row(
        "SELECT EXISTS(SELECT 1 FROM records WHERE uid=? AND space='personal' AND cid=?)",
        params![s.uid, cid],
        |r| r.get(0),
    )
    .map_err(err)
}
fn client_record(db: &Connection, s: &Session, cid: &str, pid: &str) -> Result<(Value, Value)> {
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
    if c["archived"] != false {
        return Err("Restore the case first.".into());
    }
    let p = c["register"]["people"]
        .as_array()
        .and_then(|rows| rows.iter().find(|p| p["id"] == pid))
        .ok_or(STALE)?;
    let p = p.clone();
    Ok((c, p))
}
fn recipient(db: &Connection, s: &Session, cid: &str, pid: &str, data: &Value) -> Result<String> {
    let (c, p) = client_record(db, s, cid, pid)?;
    if let Some(hid) = data.get("hearing") {
        if data["revision"] != c["revision"]
            || !matches!(p["role"].as_str(), Some("Client" | "Represented party"))
            || !c["register"]["hearings"]
                .as_array()
                .is_some_and(|rows| rows.iter().any(|h| &h["id"] == hid))
        {
            return Err(STALE.into());
        }
    }
    address(field(&p, "email")?)
}
fn prepare(db: &Connection, s: &Session, data: &Value) -> Result<(Value, Zeroizing<String>, bool)> {
    let (cid, pid) = keys(data)?;
    let notice = data["reminder"] == true;
    let outcome = if notice {
        Some(reminder::authorize(db, s, data, "email", now())?)
    } else {
        outcome_request(s, cid, pid, data)?
    };
    let request = match outcome.as_deref() {
        Some(key) => key,
        None => checked_id(field(data, "request")?)?,
    };
    let cfg = config(db, s)?.ok_or("Set up a sender in Contacts first.")?;
    let key = Zeroizing::new(field(&cfg, "key")?.to_owned());
    let old = read(db, s, cid, pid, request)?;
    if data["action"] == "check" {
        if !exists(db, s, cid)? {
            return Err(STALE.into());
        }
        let msg = old.ok_or("Unknown delivery.")?;
        checked_id(field(&msg, "provider")?)?;
        if msg["from"] != cfg["sender"] {
            return Err("Reconnect the original sender to check this update.".into());
        }
        return Ok((msg, key, false));
    }
    if data["action"] != "send" || data["confirmed"] != true {
        return Err("Review the update first.".into());
    }
    let to = recipient(db, s, cid, pid, data)?;
    if data["to"] != to || data["from"] != cfg["sender"] {
        return Err("Sender or recipient changed. Reopen the update.".into());
    }
    let subject = field(data, "subject")?;
    let body = field(data, "body")?;
    if subject.is_empty()
        || subject.len() > 900
        || subject.contains(['\r', '\n', '\0'])
        || body.trim().is_empty()
        || body.len() > 50000
    {
        return Err("Check the subject and message.".into());
    }
    let mut msg = if let Some(existing) = old {
        if (outcome.is_some() && data["retry"] != true)
            || existing["status"] != "unconfirmed"
            || existing["body"] != body
            || existing["subject"] != subject
            || existing["to"] != to
            || existing["from"] != cfg["sender"]
            || now().saturating_sub(existing["created"].as_u64().unwrap_or(0)) >= 23 * 3600
        {
            return Err("This update cannot be retried. Check its delivery history.".into());
        }
        existing
    } else {
        json!({"request":request,"subject":subject,"body":body,"to":to,"from":cfg["sender"],"created":now(),"status":"unconfirmed"})
    };
    if notice {
        msg["attempted"] = json!(now());
        msg["fallback"] = json!(data["fallback"] == true);
    }
    write(db, s, cid, pid, &msg)?;
    Ok((msg, key, true))
}
fn status(value: &Value, msg: &Value) -> Result<String> {
    if value["id"] != msg["provider"]
        || value["to"]
            .as_array()
            .is_none_or(|a| a.len() != 1 || a[0] != msg["to"])
    {
        return Err("Delivery details do not match this update.".into());
    }
    let state = field(value, "last_event")?;
    match state {
        "sent" | "queued" | "scheduled" | "delivered" | "delivery_delayed" | "bounced"
        | "failed" | "canceled" | "suppressed" | "complained" | "opened" | "clicked" => {
            Ok(state.to_string())
        }
        _ => Err("Unknown provider status. Check again later.".into()),
    }
}
#[cfg(not(feature = "smoke-test"))]
fn endpoint() -> Result<String> {
    Ok("https://api.resend.com/emails".into())
}
#[cfg(feature = "smoke-test")]
fn endpoint() -> Result<String> {
    let port = std::env::var("JURIVA_INBOX_PORT")
        .ok()
        .and_then(|p| p.parse::<u16>().ok())
        .ok_or("Start the test inbox.")?;
    Ok(format!("http://127.0.0.1:{port}/emails"))
}
#[tauri::command]
pub async fn hearing_mail(
    vault: tauri::State<'_, Managed>,
    token: String,
    data: Value,
) -> Result<Value> {
    if data["reminder"] == true && data["channel"] == "whatsapp" {
        return reminder::whatsapp(&vault, &token, &data).await;
    }
    let (cid, pid) = keys(&data)?;
    let (mut msg, key, send) = {
        let mut state = vault.0.lock().map_err(err)?;
        state.expire(now())?;
        let s = state
            .session
            .as_ref()
            .filter(|s| s.token == token)
            .ok_or(LOCKED)?;
        prepare(&state.db, s, &data)?
    };
    let url = endpoint()?;
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .no_proxy()
        .timeout(Duration::from_secs(15))
        .user_agent(concat!("Juriva/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|_| UNKNOWN)?;
    let req = if send {
        client.post(url).header("Idempotency-Key",format!("hearing/{}",field(&msg,"request")?)).json(&json!({"from":msg["from"],"to":[msg["to"]],"subject":msg["subject"],"text":msg["body"]}))
    } else {
        client.get(format!("{url}/{}", field(&msg, "provider")?))
    };
    let response = req
        .bearer_auth(key.as_str())
        .send()
        .await
        .map_err(|_| UNKNOWN)?;
    if response.status().is_success() {
        let result: Value = response.json().await.map_err(|_| UNKNOWN)?;
        if send {
            msg["provider"] = json!(checked_id(field(&result, "id")?)?);
            msg["status"] = json!("accepted");
        } else {
            msg["status"] = json!(status(&result, &msg)?)
        }
    } else if send && matches!(response.status().as_u16(), 400 | 401 | 403 | 422) {
        msg["status"] = json!("rejected");
    } else {
        return Err(if send {
            UNKNOWN
        } else {
            "Status unavailable. Check the sender’s read permission and try again."
        }
        .into());
    }
    msg["checked"] = json!(now());
    let mut state = vault.0.lock().map_err(err)?;
    state.expire(now())?;
    let session = state
        .session
        .as_ref()
        .filter(|s| s.token == token)
        .ok_or(LOCKED)?;
    if !exists(&state.db, session, cid)? {
        return Err(STALE.into());
    }
    if data["reminder"] == true {
        let previous = read(&state.db, session, cid, pid, field(&msg, "request")?)?.ok_or(STALE)?;
        if send && previous["status"] != "unconfirmed"
            || !send && previous["provider"] != msg["provider"]
        {
            return Err(STALE.into());
        }
    }
    write(&state.db, session, cid, pid, &msg)?;
    Ok(msg)
}
