//! Explicit, one-operation-at-a-time connectors. No arbitrary URL, header,
//! method, key retrieval or automatic retry is exposed to the webview.
mod calendar;
use super::*;
use reqwest::{Client, RequestBuilder};
use ring::signature::{self, Ed25519KeyPair, KeyPair};
use std::time::Duration;
const BAD: &str = "Check the connection, fields and confirmation.";
const UNKNOWN: &str = "No confirmation. Check the provider before retrying.";
const INVALID: &str = "The signature or file does not match.";
const GRAPH: &str = "https://graph.microsoft.com/v1.0/me";
const DRIVE: &str = "https://www.googleapis.com";
const SERVICES: [&str; 9] = [
    "outlookCalendar",
    "gmail",
    "outlook",
    "calendar",
    "teams",
    "zoom",
    "whatsapp",
    "drive",
    "onedrive",
];
pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS connections(
        uid TEXT REFERENCES accounts(uid) ON DELETE CASCADE, service TEXT, sealed BLOB NOT NULL, PRIMARY KEY(uid,service));").map_err(err)
}
fn save(db: &Connection, s: &Session, service: &str, body: &[u8]) -> Result<()> {
    let blob = seal(&s.key, &format!("connection/{}/{service}", s.uid), body)?;
    db.execute(
        "INSERT OR REPLACE INTO connections VALUES(?,?,?)",
        params![s.uid, service, blob],
    )
    .map_err(err)?;
    Ok(())
}
fn get(db: &Connection, s: &Session, service: &str) -> Result<Option<Zeroizing<Vec<u8>>>> {
    let raw: Option<Vec<u8>> = db
        .query_row(
            "SELECT sealed FROM connections WHERE uid=? AND service=?",
            params![s.uid, service],
            |r| r.get(0),
        )
        .optional()
        .map_err(err)?;
    raw.map(|r| open(&s.key, &format!("connection/{}/{service}", s.uid), &r))
        .transpose()
}
fn provider(d: &Value) -> Result<&str> {
    let p = field(d, "service")?;
    if !SERVICES.contains(&p) {
        return Err(BAD.into());
    }
    Ok(p)
}
fn required<'a>(d: &'a Value, k: &str, n: usize) -> Result<&'a str> {
    let value = field(d, k)?;
    if value.trim().is_empty() || value.chars().count() > n || value.contains('\0') {
        return Err(BAD.into());
    }
    Ok(value)
}
fn number(v: &str) -> Result<&str> {
    if !(7..=22).contains(&v.len()) || !v.bytes().all(|n| n.is_ascii_digit()) {
        return Err(BAD.into());
    }
    Ok(v)
}
fn signed_file(db: &Connection, s: &Session, d: &Value, t: u64) -> Result<Value> {
    let digest = field(d, "digest")?;
    if digest.len() != 64 || !digest.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(INVALID.into());
    }
    if d["op"] == "verify" {
        let proof = &d["proof"];
        let msg = required(proof, "statement", 2500)?;
        let key = STANDARD
            .decode(required(proof, "publicKey", 64)?)
            .map_err(|_| INVALID)?;
        let sig = STANDARD
            .decode(required(proof, "signature", 120)?)
            .map_err(|_| INVALID)?;
        signature::UnparsedPublicKey::new(&signature::ED25519, &key)
            .verify(msg.as_bytes(), &sig)
            .map_err(|_| INVALID)?;
        let parsed: Value = serde_json::from_str(msg).map_err(|_| INVALID)?;
        if parsed["sha256"] != digest || parsed["format"] != "Juriva file 1" {
            return Err(INVALID.into());
        }
        return Ok(json!({"fingerprint":format!("{:x}",Sha256::digest(&key)),"statement":parsed}));
    }
    if d["confirmed"] != true {
        return Err(BAD.into());
    }
    let private = match get(db, s, "signing")? {
        Some(value) => value,
        None => {
            let v =
                Ed25519KeyPair::generate_pkcs8(&ring::rand::SystemRandom::new()).map_err(err)?;
            db.execute(
                "INSERT INTO connections VALUES(?,'signing',?)",
                params![
                    s.uid,
                    seal(&s.key, &format!("connection/{}/signing", s.uid), v.as_ref())?
                ],
            )
            .map_err(err)?;
            Zeroizing::new(v.as_ref().to_vec())
        }
    };
    let pair = Ed25519KeyPair::from_pkcs8(&private).map_err(err)?;
    let msg=json!({"format":"Juriva file 1","sha256":digest,"name":required(d,"name",255)?,"account":s.email,"time":t}).to_string();
    let sig = pair.sign(msg.as_bytes());
    backup::record(db, s, "Created detached signature");
    Ok(
        json!({"statement":msg,"publicKey":STANDARD.encode(pair.public_key().as_ref()),"signature":STANDARD.encode(sig.as_ref()),
        "fingerprint":format!("{:x}",Sha256::digest(pair.public_key().as_ref()))}),
    )
}
pub(super) fn metadata(db: &Connection, s: &Session, p: &str) -> Result<Option<Value>> {
    get(db, s, p)?
        .map(|v| serde_json::from_slice(&v).map_err(err))
        .transpose()
}
pub(super) fn manage(db: &Connection, s: &Session, d: &Value, t: u64) -> Result<Value> {
    match field(d, "op")? {
        "sign" | "verify" => return signed_file(db, s, d, t),
        "diary_links" | "diary_unlink" => return calendar::manage(db, s, d),
        "list" => {
            let mut result = json!({});
            for p in SERVICES {
                if let Some(v) = metadata(db, s, p)? {
                    result[p] = json!({"label":v["label"],"id":v["id"],"phone":v["phone"],"files":v["files"],"account":v["account"],"checked":v["checked"]});
                }
            }
            return Ok(result);
        }
        _ => {}
    }
    let p = provider(d)?;
    if d["confirmed"] != true {
        return Err(BAD.into());
    }
    if d["op"] == "connect" {
        let label = required(d, "label", 160)?;
        let token = required(d, "accessToken", 12288)?;
        if !token.bytes().all(|c| c.is_ascii_graphic()) || token.len() < 12 || label.contains(token)
        {
            return Err(BAD.into());
        }
        let phone = if p == "whatsapp" {
            number(field(d, "phone")?)?
        } else {
            ""
        };
        let value = json!({"id":URL_SAFE_NO_PAD.encode(bytes::<18>()),"label":label,"phone":phone,"token":token,"files":[]});
        let raw = seal(
            &s.key,
            &format!("connection/{}/{p}", s.uid),
            value.to_string().as_bytes(),
        )?;
        db.execute(
            "INSERT INTO connections VALUES(?,?,?)",
            params![s.uid, p, raw],
        )
        .map_err(|_| "Disconnect the previous account first.")?;
        backup::record(db, s, &format!("Configured {p}"));
    } else {
        let previous = metadata(db, s, p)?.ok_or(BAD)?;
        if previous["id"] != d["connection"] {
            return Err(BAD.into());
        }
        if d["op"] == "disconnect" {
            db.execute(
                "DELETE FROM connections WHERE uid=? AND service=?",
                params![s.uid, p],
            )
            .map_err(err)?;
            backup::record(db, s, &format!("Removed local {p} access"));
        } else {
            return Err(BAD.into());
        }
    }
    Ok(Value::Null)
}

fn utc<'a>(d: &'a Value, k: &str) -> Result<&'a str> {
    let v = field(d, k)?;
    let pattern = "0000-00-00T00:00:00.000Z";
    if v.len() != pattern.len()
        || !v.bytes().zip(pattern.bytes()).all(|(b, p)| {
            if p == b'0' {
                b.is_ascii_digit()
            } else {
                b == p
            }
        })
    {
        return Err(BAD.into());
    }
    Ok(v)
}
fn file_id(v: &str) -> Result<&str> {
    if v.is_empty()
        || v.len() > 255
        || !v
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_!".contains(&b))
    {
        return Err(BAD.into());
    }
    Ok(v)
}
pub(super) fn build(client: &Client, p: &str, d: &Value, config: &Value) -> Result<RequestBuilder> {
    if d["confirmed"] != true || d["connection"] != config["id"] {
        return Err(BAD.into());
    }
    let op = field(d, "op")?;
    let req = match (p, op) {
        ("gmail" | "calendar" | "drive", "identity") => {
            client.get("https://openidconnect.googleapis.com/v1/userinfo")
        }
        ("outlook" | "outlookCalendar" | "teams" | "onedrive", "identity") => {
            client.get(format!("{GRAPH}?$select=mail,userPrincipalName,id"))
        }
        ("zoom", "identity") => client.get("https://api.zoom.us/v2/users/me"),
        ("whatsapp", "identity") => {
            let phone = number(field(config, "phone")?)?;
            client.get(format!("https://graph.facebook.com/v24.0/{phone}?fields=display_phone_number,verified_name"))
        }
        ("gmail" | "outlook", "draft") => {
            let recipient = address(field(d, "to")?)?;
            let subject = required(d, "title", 160)?;
            if subject.contains(['\r', '\n']) {
                return Err(BAD.into());
            }
            let body = required(d, "text", 100000)?;
            if p == "gmail" {
                let headline = STANDARD.encode(subject);
                let content = STANDARD
                    .encode(body)
                    .as_bytes()
                    .chunks(76)
                    .map(|s| String::from_utf8_lossy(s).to_string())
                    .collect::<Vec<_>>()
                    .join("\r\n");
                let mime=format!("To: {recipient}\r\nSubject: =?UTF-8?B?{headline}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n{content}\r\n");
                client
                    .post("https://gmail.googleapis.com/gmail/v1/users/me/drafts")
                    .json(&json!({"message":{"raw":URL_SAFE_NO_PAD.encode(mime)}}))
            } else {
                client.post(format!("{GRAPH}/messages")).json(&json!({"subject":subject,"body":{"contentType":"Text","content":body},"toRecipients":[{"emailAddress":{"address":recipient}}]}))
            }
        }
        ("whatsapp", "send") => {
            let sender = number(field(config, "phone")?)?;
            let to = number(field(d, "to")?)?;
            let text = required(d, "text", 4096)?;
            client.post(format!("https://graph.facebook.com/v24.0/{sender}/messages")).json(&json!({"messaging_product":"whatsapp","to":to,"type":"text","text":{"body":text,"preview_url":false}}))
        }
        ("calendar" | "zoom" | "teams", "schedule") => {
            let title = required(d, "title", 160)?;
            let start = utc(d, "start")?;
            let end = utc(d, "end")?;
            if start >= end {
                return Err(BAD.into());
            }
            match p{
                "calendar"=>client.post(format!("{DRIVE}/calendar/v3/calendars/primary/events?sendUpdates=none"))
                    .json(&json!({"summary":title,"start":{"dateTime":start},"end":{"dateTime":end},"visibility":"private"})),
                "zoom"=>{
                    let duration=d["minutes"].as_u64().filter(|x|(1..=1440).contains(x)).ok_or(BAD)?;
                    client.post("https://api.zoom.us/v2/users/me/meetings").json(&json!({"topic":title,"type":2,"start_time":format!("{}Z",&start[..19]),"duration":duration,"timezone":"UTC"}))
                }
                _=>client.post(format!("{GRAPH}/onlineMeetings")).json(&json!({"subject":title,"startDateTime":start,"endDateTime":end})),
            }
        }
        ("drive" | "onedrive", "upload") => {
            let text = required(d, "text", 100000)?;
            let name = format!("Juriva-{}.txt", URL_SAFE_NO_PAD.encode(bytes::<15>()));
            if p == "drive" {
                let boundary = URL_SAFE_NO_PAD.encode(bytes::<24>());
                let metadata = json!({"name":name,"mimeType":"text/plain"});
                let body=format!("--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{metadata}\r\n--{boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n{text}\r\n--{boundary}--\r\n");
                client
                    .post(format!(
                        "{DRIVE}/upload/drive/v3/files?uploadType=multipart&fields=id,name"
                    ))
                    .header(
                        "Content-Type",
                        format!("multipart/related; boundary={boundary}"),
                    )
                    .body(body)
            } else {
                client.put(format!("{GRAPH}/drive/root:/{name}:/content?@microsoft.graph.conflictBehavior=fail")).header("Content-Type","text/plain; charset=UTF-8").body(text.to_owned())
            }
        }
        ("drive" | "onedrive", "download") => {
            let id = file_id(field(d, "file")?)?;
            if p == "drive" {
                client.get(format!("{DRIVE}/drive/v3/files/{id}?alt=media"))
            } else {
                client.get(format!("{GRAPH}/drive/items/{id}/content"))
            }
        }
        _ => return Err(BAD.into()),
    };
    Ok(req.bearer_auth(field(config, "token")?))
}
fn approved_download(link: &str) -> Result<reqwest::Url> {
    let url = reqwest::Url::parse(link).map_err(|_| BAD)?;
    let host = url.host_str().ok_or(BAD)?;
    if url.scheme() != "https"
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
        || ![".sharepoint.com", ".1drv.com", ".onedrive.com"]
            .iter()
            .any(|suffix| host.ends_with(suffix))
    {
        return Err("Unsupported OneDrive download host.".into());
    }
    Ok(url)
}
pub(super) fn result(p: &str, d: &Value, body: &[u8]) -> Result<Value> {
    if d["op"] == "download" {
        let text = std::str::from_utf8(body).map_err(|_| "Choose a UTF-8 text file.")?;
        if text.contains('\0') || text.trim().is_empty() || text.chars().count() > 100000 {
            return Err("Choose a non-empty text file under 100,000 characters.".into());
        }
        return Ok(json!({"text":text,"hash":format!("{:x}",Sha256::digest(body))}));
    }
    let value: Value = serde_json::from_slice(body).map_err(|_| UNKNOWN)?;
    if d["op"] == "identity" {
        let account = match p {
            "whatsapp" => value["display_phone_number"].as_str(),
            "outlook" | "outlookCalendar" | "teams" | "onedrive" => value["mail"]
                .as_str()
                .or_else(|| value["userPrincipalName"].as_str()),
            _ => value["email"].as_str(),
        }
        .filter(|v| !v.is_empty() && v.len() <= 254 && !v.chars().any(char::is_control))
        .ok_or("The provider did not return an account. Check profile permissions.")?;
        let subject = if p == "calendar" {
            &value["sub"]
        } else {
            &value["id"]
        };
        return Ok(
            json!({"account":account,"checked":now(),"subject":subject.as_str().filter(|x|x.len()<=256)}),
        );
    }
    let rid = if p == "whatsapp" {
        &value["messages"][0]["id"]
    } else {
        &value["id"]
    };
    let id = match rid {
        Value::Number(n) => n.to_string(),
        Value::String(v) if !v.is_empty() && v.len() <= 1024 => v.clone(),
        _ => return Err(UNKNOWN.into()),
    };
    if d["op"] == "upload" {
        file_id(&id)?;
    }
    let mut v = json!({"id":id});
    if matches!(p, "teams" | "zoom") {
        let link = value[if p == "teams" {
            "joinWebUrl"
        } else {
            "join_url"
        }]
        .as_str()
        .ok_or(UNKNOWN)?;
        if !link.starts_with("https://") || link.len() > 4096 {
            return Err(UNKNOWN.into());
        }
        v["join"] = json!(link)
    }
    Ok(v)
}
async fn send(client: &Client, p: &str, d: &Value, config: &Value) -> Result<Value> {
    let req = build(client, p, d, config)?;
    deliver(client, p, d, config, req).await
}
async fn deliver(
    client: &Client,
    p: &str,
    d: &Value,
    config: &Value,
    req: RequestBuilder,
) -> Result<Value> {
    let mut res = req.send().await.map_err(|_| UNKNOWN)?;
    if p == "onedrive" && d["op"] == "download" && res.status().as_u16() == 302 {
        let link = res
            .headers()
            .get("Location")
            .and_then(|v| v.to_str().ok())
            .ok_or(BAD)?;
        // The signed download URL needs no Graph token.
        res = client
            .get(approved_download(link)?)
            .send()
            .await
            .map_err(|_| UNKNOWN)?;
    }
    if !res.status().is_success() {
        return Err(match res.status().as_u16() {
            401 | 403 => "Access refused. Check the token, permissions and provider account.",
            404 => "Provider could not find the requested resource.",
            429 => "Provider rate limit reached. Try again later.",
            400 | 422 => {
                "Provider rejected the request. Check the fields and provider requirements."
            }
            _ => UNKNOWN,
        }
        .into());
    }
    let mut body = Vec::new();
    while let Some(part) = res.chunk().await.map_err(|_| UNKNOWN)? {
        if body.len() + part.len() > 500000 {
            return Err("Provider response exceeds the size limit.".into());
        }
        body.extend_from_slice(&part)
    }
    let v = result(p, d, &body)?;
    if v.to_string().contains(field(config, "token")?) {
        return Err(UNKNOWN.into());
    }
    Ok(v)
}
fn bind_calendar(latest: &mut Value, config: &Value, profile: &Value, data: &Value) -> Result<()> {
    if latest["token"] != config["token"]
        || profile["subject"].as_str().is_none_or(str::is_empty)
        || (latest["subject"].is_string() && latest["subject"] != profile["subject"])
    {
        return Err("Account verification failed. Use the original calendar account.".into());
    }
    latest["subject"] = profile["subject"].clone();
    if data["op"] == "renew" {
        latest["token"] = data["accessToken"].clone();
    }
    Ok(())
}
#[tauri::command]
pub async fn provider_action(
    vault: tauri::State<'_, Managed>,
    token: String,
    data: Value,
) -> Result<Value> {
    let p = provider(&data)?;
    let config = {
        let mut st = vault.0.lock().map_err(err)?;
        st.expire(now())?;
        let s = st
            .session
            .as_ref()
            .filter(|s| s.token == token)
            .ok_or(LOCKED)?;
        metadata(&st.db, s, p)?.ok_or(BAD)?
    };
    let client = Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(25))
        .build()
        .map_err(|_| UNKNOWN)?;
    let op = field(&data, "op")?;
    if op.starts_with("diary_") {
        return calendar::sync(&vault, &client, &token, p, &data, &config).await;
    }
    let outcome = if op == "renew" {
        if !calendar::supported(p) || !config["subject"].is_string() {
            return Err(BAD.into());
        }
        let access = required(&data, "accessToken", 12288)?;
        if access.len() < 12 || !access.bytes().all(|b| b.is_ascii_graphic()) {
            return Err(BAD.into());
        }
        let auth = json!({"id":config["id"],"token":access});
        let request =
            json!({"connection":data["connection"],"confirmed":data["confirmed"],"op":"identity"});
        send(&client, p, &request, &auth).await
    } else {
        send(&client, p, &data, &config).await
    };
    let mut st = vault.0.lock().map_err(err)?;
    st.expire(now())?;
    let s = st
        .session
        .as_ref()
        .filter(|s| s.token == token)
        .ok_or(LOCKED)?;
    let tx = st.db.unchecked_transaction().map_err(err)?;
    let mut latest = metadata(&tx, s, p)?
        .filter(|v| v["id"] == config["id"])
        .ok_or(UNKNOWN)?;
    if let Ok(ref v) = outcome {
        if matches!(op, "identity" | "renew") {
            if calendar::supported(p) {
                bind_calendar(&mut latest, &config, v, &data)?;
            }
            latest["account"] = v["account"].clone();
            latest["checked"] = v["checked"].clone();
            save(&tx, s, p, latest.to_string().as_bytes())?;
        }
        if op == "upload" {
            let files = latest["files"].as_array_mut().ok_or(BAD)?;
            files.push(json!({"id":v["id"],"time":now(),"hash":format!("{:x}",Sha256::digest(field(&data,"text")?.as_bytes()))}));
            if files.len() > 100 {
                files.remove(0);
            }
            save(&tx, s, p, latest.to_string().as_bytes())?;
        }
        backup::record(&tx, s, &format!("Provider accepted {p} {op}"));
    } else {
        backup::record(&tx, s, &format!("No confirmation for {p} {op}"));
    }
    tx.commit().map_err(err)?;
    outcome.map(|mut v| {
        if let Some(obj) = v.as_object_mut() {
            obj.remove("subject");
        }
        v
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn loopback_confirmations_refusals_and_malformed_replies() {
        use std::{
            io::{Read, Write},
            net::TcpListener,
        };
        let client = Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(4))
            .build()
            .unwrap();
        let config = json!({"id":"link","token":"fixture-only-token"});
        let data = json!({"op":"draft","confirmed":true,"connection":"link","to":"office@example.test","title":"Meeting","text":"Fictional minutes"});
        for (code, body, expected) in [
            (201, r#"{"id":"draft123"}"#, "draft123"),
            (201, r#"{"id":"fixture-only-token"}"#, "No confirmation"),
            (
                201,
                r#"{"message":"provider internal error"}"#,
                "No confirmation",
            ),
            (401, "Secret server error", "Access refused"),
            (403, "Private information", "Access refused"),
            (429, "Please wait", "rate limit"),
            (302, "Redirect", "No confirmation"),
            (500, "Internal error", "No confirmation"),
        ] {
            let socket = TcpListener::bind("127.0.0.1:0").unwrap();
            let addr = socket.local_addr().unwrap();
            let fake = std::thread::spawn(move || {
                let (mut stream, _) = socket.accept().unwrap();
                stream
                    .set_read_timeout(Some(Duration::from_secs(3)))
                    .unwrap();
                let mut packet = Vec::new();
                while !packet.windows(4).any(|w| w == b"\r\n\r\n") {
                    let mut buf = [0; 2048];
                    let n = stream.read(&mut buf).unwrap();
                    assert!(n > 0);
                    packet.extend_from_slice(&buf[..n]);
                }
                let request = String::from_utf8(packet).unwrap();
                assert!(request.starts_with("POST /v1.0/me/messages "));
                assert!(request.contains("Bearer fixture-only-token"));
                write!(stream,"HTTP/1.1 {code} Fixture\r\nConnection: close\r\nContent-Length: {}\r\nLocation: http://127.0.0.1:1/\r\n\r\n{body}",body.len()).unwrap();
            });
            let mut req = build(&client, "outlook", &data, &config)
                .unwrap()
                .build()
                .unwrap();
            *req.url_mut() = format!("http://{addr}/v1.0/me/messages").parse().unwrap();
            let req = RequestBuilder::from_parts(client.clone(), req);
            let outcome =
                tauri::async_runtime::block_on(deliver(&client, "outlook", &data, &config, req));
            fake.join().unwrap();
            if expected == "draft123" {
                assert_eq!(outcome.unwrap()["id"], expected)
            } else {
                let e = outcome.unwrap_err();
                assert!(e.contains(expected) && !e.contains("fixture-only-token"))
            }
        }
    }
    #[test]
    fn provider_contracts_are_scoped() {
        let client = Client::builder().no_proxy().build().unwrap();
        let config = json!({"id":"link","token":"fake-token","phone":"9988776655"});
        for p in SERVICES {
            let d = json!({"op":"identity","confirmed":true,"connection":"link","text":"PRIVATE"});
            let req = build(&client, p, &d, &config).unwrap().build().unwrap();
            assert_eq!(req.method(), "GET");
            assert!(req.body().is_none() && !req.url().as_str().contains("PRIVATE"));
            let fake = json!({"email":"a@b.test","userPrincipalName":"a@b.test","display_phone_number":"+1 555 123456","other":"PRIVATE"});
            let profile = result(p, &d, fake.to_string().as_bytes()).unwrap();
            assert!(!profile.to_string().contains("PRIVATE"));
            assert!(result(p, &d, b"{}").is_err());
        }
        for (p, op, host, path) in [
            ("gmail", "draft", "gmail.googleapis.com", "/users/me/drafts"),
            ("outlook", "draft", "graph.microsoft.com", "/me/messages"),
            (
                "calendar",
                "schedule",
                "www.googleapis.com",
                "/primary/events",
            ),
            (
                "teams",
                "schedule",
                "graph.microsoft.com",
                "/me/onlineMeetings",
            ),
            ("zoom", "schedule", "api.zoom.us", "/me/meetings"),
            (
                "whatsapp",
                "send",
                "graph.facebook.com",
                "/9988776655/messages",
            ),
            (
                "drive",
                "upload",
                "www.googleapis.com",
                "/upload/drive/v3/files",
            ),
            ("onedrive", "upload", "graph.microsoft.com", ":/content"),
            ("drive", "download", "www.googleapis.com", "/files/safe_id"),
            (
                "onedrive",
                "download",
                "graph.microsoft.com",
                "/safe_id/content",
            ),
        ] {
            let mut d = json!({"op":op,"connection":"link","to":if p=="whatsapp"{"1234567890"}else{"fiction@example.test"},"title":"Test subject","text":"Test note",
                "start":"2028-12-28T10:15:00.000Z","end":"2028-12-28T10:45:00.000Z","minutes":30,"file":"safe_id","private":"MUST_NOT_LEAK"});
            assert!(build(&client, p, &d, &config).is_err());
            d["confirmed"] = json!(true);
            let r = build(&client, p, &d, &config).unwrap().build().unwrap();
            assert_eq!(r.url().scheme(), "https");
            assert_eq!(r.url().host_str().unwrap(), host);
            assert!(r.url().path().ends_with(path));
            assert_eq!(r.headers()["Authorization"], "Bearer fake-token");
            assert!(!r.url().as_str().contains("fake-token"));
            if let Some(body) = r.body() {
                let text = String::from_utf8_lossy(body.as_bytes().unwrap());
                assert!(!text.contains("MUST_NOT_LEAK"));
                if p == "gmail" {
                    let obj: Value = serde_json::from_str(&text).unwrap();
                    let decoded = URL_SAFE_NO_PAD
                        .decode(obj["message"]["raw"].as_str().unwrap())
                        .unwrap();
                    assert!(String::from_utf8(decoded)
                        .unwrap()
                        .starts_with("To: fiction@example.test\r\n"));
                }
            }
            let fake = json!({"id":"safe_id","messages":[{"id":"wa.id"}],"join_url":"https://zoom.us/j/1","joinWebUrl":"https://teams.microsoft.com/meet/1","start_url":"MUST_NOT_LEAK"});
            if op == "download" {
                assert!(result(p, &d, b"bad\xff").is_err());
                assert_eq!(result(p, &d, b"Cloud text").unwrap()["text"], "Cloud text");
                d["file"] = json!("../files?key=x");
                assert!(build(&client, p, &d, &config).is_err())
            } else {
                assert!(!result(p, &d, fake.to_string().as_bytes())
                    .unwrap()
                    .to_string()
                    .contains("MUST_NOT_LEAK"));
                assert!(result(p, &d, b"{}").is_err())
            }
            d["connection"] = json!("different");
            assert!(build(&client, p, &d, &config).is_err())
        }
        for u in [
            "http://office.sharepoint.com/file",
            "https://office.sharepoint.com.example.test/x",
            "https://127.0.0.1",
            "https://x@office.sharepoint.com",
        ] {
            assert!(approved_download(u).is_err())
        }
        assert!(approved_download("https://office.sharepoint.com/file").is_ok());
    }
}
