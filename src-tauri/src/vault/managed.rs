//! Optional managed builds route online requests through one pinned organisation.
//! Neither a price selection nor a webview-provided URL can grant access.
use super::*;

const UNAVAILABLE: &str = "Organisation service unavailable. Local files are still available.";
const LINK: &str = "Link your desktop in Plans & usage.";

pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS managed_access(
        uid TEXT PRIMARY KEY REFERENCES accounts(uid) ON DELETE CASCADE, sealed BLOB NOT NULL
    )",
    )
    .map_err(err)
}

pub fn configured() -> bool {
    option_env!("JURIVA_SERVICE_ORIGIN").is_some()
}

fn origin() -> Result<String> {
    let u = reqwest::Url::parse(option_env!("JURIVA_SERVICE_ORIGIN").ok_or(UNAVAILABLE)?)
        .map_err(err)?;
    if u.scheme() != "https"
        || !u.username().is_empty()
        || u.password().is_some()
        || u.path() != "/"
        || u.query().is_some()
        || u.fragment().is_some()
    {
        return Err(UNAVAILABLE.into());
    }
    Ok(u.origin().ascii_serialization())
}

impl Vault {
    pub(super) fn credential(
        &self,
        session: &str,
        site: &str,
        change: Option<&str>,
    ) -> Result<Option<Zeroizing<String>>> {
        let mut st = self.0.lock().map_err(err)?;
        st.expire(now())?;
        let s = st
            .session
            .as_ref()
            .filter(|s| s.token == session)
            .ok_or(LOCKED)?;
        let context = format!("managed/{}/{site}", s.uid);
        if let Some(value) = change {
            if value.is_empty() {
                st.db
                    .execute("DELETE FROM managed_access WHERE uid=?", [&s.uid])
                    .map_err(err)?;
            } else {
                if value.len() != 43 || checked_id(value).is_err() {
                    return Err(LINK.into());
                }
                let raw = seal(&s.key, &context, value.as_bytes())?;
                st.db
                    .execute(
                        "INSERT OR REPLACE INTO managed_access VALUES(?,?)",
                        params![s.uid, raw],
                    )
                    .map_err(err)?;
            }
            return Ok(None);
        }
        let bytes: Option<Vec<u8>> = st
            .db
            .query_row(
                "SELECT sealed FROM managed_access WHERE uid=?",
                [&s.uid],
                |r| r.get(0),
            )
            .optional()
            .map_err(err)?;
        bytes
            .map(|raw| {
                let plain = open(&s.key, &context, &raw)?;
                Ok(Zeroizing::new(
                    std::str::from_utf8(&plain).map_err(err)?.to_owned(),
                ))
            })
            .transpose()
    }
}

async fn post(site: &str, path: &str, secret: Option<&str>, data: Value) -> Result<Value> {
    let client = reqwest::Client::builder()
        .no_proxy()
        .timeout(std::time::Duration::from_secs(
            if matches!(path, "desktop/chat" | "desktop/agent") {
                93
            } else if path == "desktop/live" {
                24
            } else {
                8
            },
        ))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(err)?;
    let mut req = client.post(format!("{site}/{path}")).json(&data);
    if let Some(value) = secret {
        req = req.bearer_auth(value);
    }
    let mut response = req.send().await.map_err(|_| UNAVAILABLE)?;
    match response.status().as_u16() {
        200 => {}
        401 | 403 => return Err(LINK.into()),
        402 => return Err("Plan inactive or allowance exhausted. Open Plans & usage.".into()),
        _ => return Err(UNAVAILABLE.into()),
    }
    let mut bytes = vec![];
    while let Some(part) = response.chunk().await.map_err(|_| UNAVAILABLE)? {
        if bytes.len() + part.len() > 2_000_000 {
            return Err(UNAVAILABLE.into());
        }
        bytes.extend_from_slice(&part)
    }
    serde_json::from_slice(&bytes).map_err(|_| UNAVAILABLE.into())
}

pub async fn online(vault: &Vault, session: &str, path: &str, data: Value) -> Result<Value> {
    let site = origin()?;
    let token = vault.credential(session, &site, None)?.ok_or(LINK)?;
    let reply = post(&site, &format!("desktop/{path}"), Some(&token), data).await?;
    if vault.export_session()? != session {
        return Err(LOCKED.into());
    }
    Ok(reply)
}

#[tauri::command]
pub async fn membership(
    vault: tauri::State<'_, Managed>,
    token: String,
    op: String,
    data: Value,
) -> Result<Value> {
    if vault.export_session()? != token {
        return Err(LOCKED.into());
    }
    if !configured() {
        return Ok(json!({"configured":false}));
    }
    let site = origin()?;
    match op.as_str() {
        "open" => {
            #[cfg(target_os = "macos")]
            std::process::Command::new("/usr/bin/open")
                .arg(&site)
                .spawn()
                .map_err(err)?;
            #[cfg(target_os = "windows")]
            std::process::Command::new("rundll32.exe")
                .args(["url.dll,FileProtocolHandler", &site])
                .spawn()
                .map_err(err)?;
            return Ok(Value::Null);
        }
        "link" => {
            let code = field(&data, "code")?.trim();
            if code.len() != 43 || checked_id(code).is_err() {
                return Err(LINK.into());
            }
            let result = post(&site, "link", None, json!({"code":code})).await?;
            vault.credential(&token, &site, Some(field(&result, "token")?))?;
        }
        "disconnect" => {
            match online(&vault, &token, "disconnect", json!({})).await {
                Ok(_) => {}
                Err(e) if e == LINK => {}
                Err(e) => return Err(e),
            }
            vault.credential(&token, &site, Some(""))?;
        }
        "duration" => return online(&vault, &token, "duration", data).await,
        "status" => {}
        _ => return Err(UNAVAILABLE.into()),
    }
    let mut view = json!({"configured":true,"site":site});
    if vault.credential(&token, &site, None)?.is_some() {
        match online(&vault, &token, "status", json!({})).await {
            Ok(plan) => view["plan"] = plan,
            Err(e) if e == LINK => view["expired"] = json!(true),
            Err(_) => view["offline"] = json!(true),
        }
    }
    Ok(view)
}
