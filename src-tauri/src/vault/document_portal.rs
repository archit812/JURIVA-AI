//! The practice credential stays in the native process. Only named operations
//! for a current, opted-in checklist may use it.
use super::*;
const BAD: &str = "Check the online request, recipient and portal settings.";
const DOWN: &str = "Portal unavailable. Refresh before retrying. SMS delivery is unconfirmed.";
fn prepare(case: &Value, d: &Value, origin: &str) -> Result<Value> {
    let op = field(d, "op")?;
    let role = field(d, "role")?;
    let scope = field(d, "scope")?;
    if case["revision"] != d["revision"]
        || case["id"] != d["cid"]
        || case["archived"] == true
        || d["confirmed"] != true
    {
        return Err(STALE.into());
    }
    let r = case["documentRequests"]
        .as_array()
        .and_then(|v| v.iter().find(|x| x["id"] == scope))
        .ok_or(BAD)?;
    let config = &r["online"];
    if r["closed"] == true
        || config["origin"] != origin
        || !match role {
            "client" => config["client"] == true,
            "staff" => config["staff"].is_object(),
            _ => false,
        }
    {
        return Err(BAD.into());
    }
    let mut body = json!({"op":op,"scope":scope,"role":role});
    if op == "revoke" {
        return Ok(body);
    }
    let person = case["register"]["people"]
        .as_array()
        .and_then(|list| {
            list.iter().find(|p| {
                p["id"] == r["pid"]
                    && p["title"] == r["recipient"]
                    && matches!(p["role"].as_str(), Some("Client" | "Represented party"))
            })
        })
        .ok_or(BAD)?;
    match op {
        "sync" => {
            let encrypted = field(d, "snapshot")?;
            if !(40..=131072).contains(&encrypted.len()) || STANDARD.decode(encrypted).is_err() {
                return Err(BAD.into());
            }
            body["snapshot"] = json!(encrypted);
            body["revision"] = case["revision"].clone();
        }
        "invite" => (),
        "fetch" | "accept" | "reject" => body["ticket"] = json!(checked_id(field(d, "ticket")?)?),
        "sms" => {
            let phone: String = field(person, "phone")?
                .chars()
                .filter(|c| !matches!(c, ' ' | '-' | '(' | ')'))
                .collect();
            if role != "client"
                || d["consent"] != true
                || d["phone"] != phone
                || !(8..=16).contains(&phone.len())
                || !phone.starts_with('+')
                || phone.starts_with("+0")
                || !phone[1..].bytes().all(|b| b.is_ascii_digit())
            {
                return Err(BAD.into());
            }
            body["phone"] = json!(phone);
            body["consent"] = json!(true);
        }
        _ => return Err(BAD.into()),
    }
    Ok(body)
}

#[tauri::command]
pub async fn document_portal(
    vault: tauri::State<'_, Managed>,
    token: String,
    data: Value,
) -> Result<Value> {
    let setting = |key: &str| std::env::var(format!("JURIVA_DOCUMENT_{key}")).unwrap_or_default();
    let origin = setting("ORIGIN");
    let secret = Zeroizing::new(setting("TOKEN"));
    let body = {
        let mut st = vault.0.lock().map_err(err)?;
        st.expire(now())?;
        let s = st
            .session
            .as_ref()
            .filter(|s| s.token == token)
            .ok_or(LOCKED)?;
        let configured = !cfg!(feature = "smoke-test")
            && setting("OWNER") == s.email
            && reqwest::Url::parse(&origin).is_ok_and(|url| {
                url.scheme() == "https" && url.origin().ascii_serialization() == origin
            })
            && (40..=128).contains(&secret.len())
            && secret
                .bytes()
                .all(|x| x.is_ascii_alphanumeric() || matches!(x, b'-' | b'_'));
        if !configured {
            return Err("Online portal unavailable for this owner. Configure JURIVA_DOCUMENT_ORIGIN, JURIVA_DOCUMENT_OWNER and JURIVA_DOCUMENT_TOKEN on this Mac. Offline exchange remains available.".into());
        }
        if data["op"] == "status" {
            return Ok(json!({"origin":origin}));
        }
        let cid = checked_id(field(&data, "cid")?)?;
        let raw: Vec<u8> = st
            .db
            .query_row(
                "SELECT sealed FROM records WHERE uid=? AND space='personal' AND cid=?",
                params![s.uid, cid],
                |row| row.get(0),
            )
            .map_err(|_| STALE)?;
        let case: Value = serde_json::from_slice(&open(
            &s.key,
            &format!("case/{}/personal/{cid}", s.uid),
            &raw,
        )?)
        .map_err(err)?;
        prepare(&case, &data, &origin)?
    };
    let result = post(&origin, secret.as_str(), &body).await?;
    let mut st = vault.0.lock().map_err(err)?;
    st.expire(now())?;
    st.session
        .as_ref()
        .filter(|s| s.token == token)
        .ok_or(LOCKED)?;
    Ok(result)
}
async fn post(origin: &str, secret: &str, body: &Value) -> Result<Value> {
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(25))
        .build()
        .map_err(|_| DOWN)?;
    let mut res = client
        .post(format!("{origin}/desk"))
        .bearer_auth(secret)
        .json(&body)
        .send()
        .await
        .map_err(|_| DOWN)?;
    if !res.status().is_success() {
        return Err(match res.status().as_u16() {
            429 => "Wait five minutes between SMS requests.",
            503 => "SMS is not configured on the portal.",
            409 => STALE,
            404 => "Request or submission expired. Refresh the portal.",
            _ => BAD,
        }
        .into());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|_| DOWN)? {
        if bytes.len() + chunk.len() > 10 * 1024 * 1024 {
            return Err(BAD.into());
        }
        bytes.extend_from_slice(&chunk);
    }
    if bytes
        .windows(secret.len())
        .any(|chunk| chunk == secret.as_bytes())
    {
        return Err(BAD.into());
    }
    let result: Value = serde_json::from_slice(&bytes).map_err(|_| BAD)?;
    let valid = match field(body, "op")? {
        "sync" => {
            result["history"].is_array()
                && result["expires"].is_u64()
                && result["registered"].is_boolean()
        }
        "revoke" => result["revoked"] == true,
        "accept" => result["state"] == "accepted",
        "reject" => result["state"] == "declined",
        "fetch" => result["body"].is_string(),
        "invite" | "sms" => result["registered"].is_boolean(),
        _ => false,
    };
    if !valid {
        return Err(BAD.into());
    }
    if matches!(body["op"].as_str(), Some("invite" | "sms"))
        && !field(&result, "url")?.starts_with(&format!("{origin}/open/"))
    {
        return Err(BAD.into());
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn portal_loopback() {
        use std::{
            io::{Read, Write},
            net::TcpListener,
        };
        for (status, data, ok) in [
            (200, r#"{"revoked":true}"#, true),
            (200, "{}", false),
            (200, r#"{"revoked":true,"other":"fixture-token"}"#, false),
            (302, "redirect", false),
            (503, "private", false),
        ] {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let origin = format!("http://{}", listener.local_addr().unwrap());
            let fake = std::thread::spawn(move || {
                let (mut socket, _) = listener.accept().unwrap();
                socket
                    .set_read_timeout(Some(std::time::Duration::from_secs(3)))
                    .unwrap();
                let mut packet = Vec::new();
                while !packet.windows(4).any(|w| w == b"\r\n\r\n") {
                    let mut buf = [0; 2048];
                    let n = socket.read(&mut buf).unwrap();
                    assert!(n > 0);
                    packet.extend_from_slice(&buf[..n]);
                }
                let request = String::from_utf8(packet).unwrap();
                assert!(request.starts_with("POST /desk "));
                assert!(request.contains("Bearer fixture-token"));
                write!(socket,"HTTP/1.1 {status} Fixture\r\nConnection: close\r\nContent-Length: {}\r\nLocation: http://127.0.0.1:1/\r\n\r\n{data}",data.len()).unwrap();
            });
            let reply = tauri::async_runtime::block_on(post(
                &origin,
                "fixture-token",
                &json!({"op":"revoke"}),
            ));
            fake.join().unwrap();
            assert_eq!(reply.is_ok(), ok);
        }
    }

    #[test]
    fn limit_destination_and_payload() {
        let mut c = json!({"id":"c","revision":3,"register":{"people":[{"id":"p","role":"Client","title":"Example","phone":"+1 (234) 567-8900"}]},
          "documentRequests":[{"id":"request","recipient":"Example","pid":"p","online":{"origin":"https://example.test","client":true}}]});
        let mut d = json!({"op":"sms","confirmed":true,"consent":true,"scope":"request","role":"client","cid":"c","revision":3,"phone":"+12345678900","key":"private"});
        let run = |c: &Value, d: &Value| prepare(c, d, "https://example.test");
        assert_eq!(
            run(&c, &d).unwrap(),
            json!({"op":"sms","scope":"request","role":"client","phone":"+12345678900","consent":true})
        );
        for (field, value) in [
            ("role", json!("staff")),
            ("phone", json!("+12345678901")),
            ("consent", json!(false)),
            ("confirmed", json!(false)),
            ("revision", json!(2)),
            ("cid", json!("other")),
            ("scope", json!("other")),
        ] {
            let mut changed = d.clone();
            changed[field] = value;
            assert!(run(&c, &changed).is_err());
        }
        assert!(prepare(&c, &d, "https://other.test").is_err());
        c["register"]["people"] = json!([]);
        assert!(run(&c, &d).is_err());
        d["op"] = json!("revoke");
        assert!(run(&c, &d).is_ok());
    }
}
