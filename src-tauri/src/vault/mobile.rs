//! Owner credentials live outside case records and portable backups.
use super::*;
const BAD: &str = "Check the paired device and retry.";
const OFFLINE: &str = "Sync interrupted. Refresh device status before retrying.";
const CONFIG: &str = "Configure the organisation’s HTTPS Juriva relay on this Mac first.";

pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS mobile_devices(
        uid TEXT REFERENCES accounts(uid) ON DELETE CASCADE,id TEXT,sealed BLOB NOT NULL,PRIMARY KEY(uid,id));").map_err(err)
}

fn load(db: &Connection, s: &Session, id: &str) -> Result<Value> {
    let data: Vec<u8> = db
        .query_row(
            "SELECT sealed FROM mobile_devices WHERE uid=? AND id=?",
            params![s.uid, id],
            |r| r.get(0),
        )
        .map_err(|_| BAD)?;
    let plain = open(&s.key, &format!("mobile/{}/{id}", s.uid), &data)?;
    serde_json::from_slice(&plain).map_err(err)
}
fn active_case(db: &Connection, s: &Session, cid: &str) -> Result<()> {
    let raw: Vec<u8> = db
        .query_row(
            "SELECT sealed FROM records WHERE uid=? AND space='personal' AND cid=?",
            params![s.uid, cid],
            |r| r.get(0),
        )
        .map_err(|_| BAD)?;
    let plain = open(&s.key, &format!("case/{}/personal/{cid}", s.uid), &raw)?;
    let record: Value = serde_json::from_slice(&plain).map_err(err)?;
    if record["id"] != cid || record["archived"] == true || !record["expiresAt"].is_null() {
        return Err(BAD.into());
    }
    Ok(())
}
fn relay() -> Result<String> {
    let root = std::env::var("JURIVA_RELAY_URL").map_err(|_| CONFIG)?;
    let url = reqwest::Url::parse(&root).map_err(|_| CONFIG)?;
    let local = cfg!(any(test, feature = "smoke-test"))
        && url.scheme() == "http"
        && url.host_str() == Some("127.0.0.1");
    if (!local && url.scheme() != "https")
        || url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || url.path() != "/"
    {
        return Err(CONFIG.into());
    }
    Ok(url.origin().ascii_serialization())
}
fn info(r: &Value) -> Value {
    json!({"id":r["id"],"label":r["label"],"cid":r["cid"],"origin":r["origin"]})
}
fn devices(db: &Connection, s: &Session) -> Result<Value> {
    let mut q = db
        .prepare("SELECT id FROM mobile_devices WHERE uid=? ORDER BY rowid DESC")
        .map_err(err)?;
    let mut rows = vec![];
    for id in q
        .query_map([&s.uid], |r| r.get::<_, String>(0))
        .map_err(err)?
    {
        rows.push(info(&load(db, s, &id.map_err(err)?)?))
    }
    Ok(Value::Array(rows))
}

#[tauri::command]
pub async fn mobile_device(
    vault: tauri::State<'_, Managed>,
    token: String,
    data: Value,
) -> Result<Value> {
    let op = field(&data, "op")?;
    let (config, body, invite) = {
        let mut st = vault.0.lock().map_err(err)?;
        st.expire(now())?;
        let s = st
            .session
            .as_ref()
            .filter(|s| s.token == token)
            .ok_or(LOCKED)?;
        if op == "list" {
            return devices(&st.db, s);
        }
        let origin = relay()?;
        let mut invite = None;
        let r = if op == "create" {
            let cid = checked_id(field(&data, "cid")?)?;
            active_case(&st.db, s, cid)?;
            let label = field(&data, "label")?.trim();
            if label.is_empty() || label.chars().count() > 80 || data["confirmed"] != true {
                return Err(BAD.into());
            }
            let id = bytes::<16>()
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect::<String>();
            let r = json!({"id":id,"origin":origin,"label":label,"cid":cid,"auth":STANDARD.encode(bytes::<32>()),"key":STANDARD.encode(bytes::<32>())});
            let code = STANDARD.encode(bytes::<32>());
            let secret = std::env::var("JURIVA_RELAY_SECRET").map_err(|_| CONFIG)?;
            let sealed = seal(
                &s.key,
                &format!("mobile/{}/{id}", s.uid),
                r.to_string().as_bytes(),
            )?;
            // Persist before sending so an interrupted creation can be revoked.
            st.db
                .execute(
                    "INSERT INTO mobile_devices VALUES(?,?,?)",
                    params![s.uid, id, sealed],
                )
                .map_err(err)?;
            invite = Some((code, secret));
            r
        } else {
            load(&st.db, s, checked_id(field(&data, "id")?)?)?
        };
        if r["origin"] != origin {
            return Err("Restore the original relay configuration for this device.".into());
        }
        if matches!(op, "approve" | "publish" | "content_key" | "receive") {
            active_case(&st.db, s, field(&r, "cid")?)?;
        }
        let mut body = json!({"id":r["id"],"auth":r["auth"],"op":op});
        match op {
            "create" => {
                let (code, secret) = invite.as_ref().ok_or(BAD)?;
                body["invite"] = json!(code);
                body["secret"] = json!(secret);
            }
            "approve" => body["code"] = data["code"].clone(),
            "status" | "revoke" => {}
            "publish" | "receive" | "ack" => {
                if data["cid"] != r["cid"] {
                    return Err(BAD.into());
                }
                if op == "publish" {
                    body["payload"] = data["payload"].clone();
                    body["base"] = data["base"].clone();
                } else {
                    body["item"] = data["item"].clone()
                }
            }
            "content_key" if data["cid"] == r["cid"] => return Ok(r["key"].clone()),
            _ => return Err(BAD.into()),
        }
        (r, body, invite.map(|i| i.0))
    };
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|_| OFFLINE)?;
    let mut response = client
        .post(format!("{}/v1", field(&config, "origin")?))
        .json(&body)
        .send()
        .await
        .map_err(|_| OFFLINE)?;
    let status = response.status().as_u16();
    let mut result = match status {
        200 => {
            if response
                .content_length()
                .is_some_and(|size| size > 6_400_000)
            {
                return Err(BAD.into());
            }
            let mut data = Vec::new();
            while let Some(chunk) = response.chunk().await.map_err(|_| OFFLINE)? {
                if data.len() + chunk.len() > 6_400_000 {
                    return Err(BAD.into());
                }
                data.extend_from_slice(&chunk);
            }
            serde_json::from_slice::<Value>(&data).map_err(|_| OFFLINE)?
        }
        410 => json!({"gone":true}),
        409 => return Err("The device changed. Refresh before publishing again.".into()),
        403 => {
            return Err(
                "Device access denied. Check the confirmation code and relay configuration.".into(),
            )
        }
        _ => return Err(OFFLINE.into()),
    };
    let mut st = vault.0.lock().map_err(err)?;
    st.expire(now())?;
    let s = st
        .session
        .as_ref()
        .filter(|s| s.token == token)
        .ok_or(LOCKED)?;
    let id = field(&config, "id")?;
    load(&st.db, s, id)?;
    if op == "revoke" && (result["revoked"] == true || status == 410) {
        st.db
            .execute(
                "DELETE FROM mobile_devices WHERE uid=? AND id=?",
                params![s.uid, id],
            )
            .map_err(err)?;
        return Ok(json!({"revoked":true}));
    }
    if status == 410 && op != "status" {
        return Err("Link expired. Remove it and pair again.".into());
    }
    if let Some(invite) = invite {
        result =
            json!({"v":1,"id":id,"origin":config["origin"],"key":config["key"],"invite":invite});
    }
    Ok(result)
}
