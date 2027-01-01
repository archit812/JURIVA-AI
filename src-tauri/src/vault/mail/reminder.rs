//! Reviewed hearing reminders. Build the exact text from the current personal
//! record, never from free-form case notes supplied by the webview.
use super::*;
use time::{macros::format_description, PrimitiveDateTime, UtcOffset};

fn phone(raw: &str) -> Option<String> {
    let digits: String = raw
        .trim()
        .strip_prefix('+')?
        .chars()
        .filter(|c| !matches!(c, ' ' | '-' | '(' | ')'))
        .collect();
    ((7..=15).contains(&digits.len())
        && !digits.starts_with('0')
        && digits.bytes().all(|c| c.is_ascii_digit()))
    .then_some(digits)
}
fn request(s: &Session, cid: &str, pid: &str, c: &Value, channel: &str) -> String {
    let scope = json!([
        s.uid,
        cid,
        pid,
        c["register"]["hearings"][0]["id"],
        c["date"],
        c["time"].as_str().unwrap_or(""),
        channel
    ]);
    format!(
        "notice.{}",
        URL_SAFE_NO_PAD.encode(Sha256::digest(scope.to_string().as_bytes()))
    )
}
fn listing(c: &Value, t: u64) -> Result<(String, bool)> {
    let date = field(c, "date")?;
    let time = c["time"].as_str().unwrap_or("");
    let clock = if time.is_empty() { "23:59" } else { time };
    let dt = PrimitiveDateTime::parse(
        &format!("{date}T{clock}"),
        format_description!("[year]-[month]-[day]T[hour]:[minute]"),
    )
    .map_err(|_| STALE)?;
    let start = dt
        .assume_offset(UtcOffset::from_hms(5, 30, 0).unwrap())
        .unix_timestamp();
    let when = if time.is_empty() {
        format!("{date} · Time to be confirmed")
    } else {
        format!("{date} · {time} IST")
    };
    let court = c["court"]
        .as_str()
        .unwrap_or("")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let mut body = format!("Hearing reminder\n{when}");
    if !court.is_empty() {
        if court.chars().count() > 180 {
            return Err("Shorten the court name before sending a reminder.".into());
        }
        body.push('\n');
        body.push_str(&court);
    }
    Ok((
        body,
        start + if time.is_empty() { 60 } else { 0 } > t as i64,
    ))
}
pub(super) fn review(db: &Connection, s: &Session, d: &Value, t: u64) -> Result<Value> {
    let (cid, pid) = keys(d)?;
    let (case, person) = client_record(db, s, cid, pid)?;
    if case["revision"] != d["revision"]
        || !matches!(
            person["role"].as_str(),
            Some("Client" | "Represented party")
        )
    {
        return Err(STALE.into());
    }
    let (body, upcoming) = listing(&case, t)?;
    let email = person["email"].as_str().and_then(|v| address(v).ok());
    let number = person["phone"].as_str().and_then(phone);
    let mut out = json!({"subject":"Hearing reminder","body":body,"upcoming":upcoming,
        "email":{"to":email,"from":config(db,s)?.map(|cfg|cfg["sender"].clone())},
        "whatsapp":{"to":number}});
    if let Some(cfg) = links::metadata(db, s, "whatsapp")? {
        out["whatsapp"]["connection"] = cfg["id"].clone();
        out["whatsapp"]["senderId"] = cfg["phone"].clone();
        out["whatsapp"]["from"] = cfg["account"]
            .as_str()
            .map(|a| json!(a))
            .unwrap_or_else(|| cfg["label"].clone());
    }
    for channel in ["email", "whatsapp"] {
        let id = request(s, cid, pid, &case, channel);
        if let Some(msg) = read(db, s, cid, pid, &id)? {
            let row = &mut out[channel];
            row["status"] = msg["status"].clone();
            row["created"] = msg["created"].clone();
            // Both transports time out after 15 seconds. Hold off on another
            // channel while a previous submission could still be in flight.
            let attempted = msg["attempted"]
                .as_u64()
                .or_else(|| msg["created"].as_u64())
                .unwrap_or(0);
            row["pending"] =
                json!(msg["status"] == "unconfirmed" && t.saturating_sub(attempted) < 20);
            row["same"] =
                json!(row["to"] == msg["to"] && row["from"] == msg["from"] && msg["body"] == body);
            row["retry"] = json!(
                channel == "email"
                    && msg["status"] == "unconfirmed"
                    && row["same"] == true
                    && t.saturating_sub(msg["created"].as_u64().unwrap_or(0)) < 23 * 3600
            );
            row["check"] = json!(
                channel == "email" && msg["provider"].is_string() && row["from"] == msg["from"]
            );
        }
        out[channel]["request"] = json!(id);
    }
    Ok(out)
}
pub(super) fn authorize(
    db: &Connection,
    s: &Session,
    d: &Value,
    channel: &str,
    t: u64,
) -> Result<String> {
    let view = review(db, s, d, t)?;
    let row = &view[channel];
    if d["channel"] != channel || d["request"] != row["request"] || d.get("hearing").is_some() {
        return Err(STALE.into());
    }
    let id = field(row, "request")?.to_owned();
    if d["action"] == "check" && channel == "email" && row["check"] == true {
        return Ok(id);
    }
    if view["email"]["pending"] == true || view["whatsapp"]["pending"] == true {
        return Err(
            "A request may still be in progress. Refresh the reminder in 20 seconds.".into(),
        );
    }
    if d["action"] != "send"
        || d["confirmed"] != true
        || view["upcoming"] != true
        || d["subject"] != view["subject"]
        || d["body"] != view["body"]
        || !row["to"].is_string()
        || !row["from"].is_string()
        || d["to"] != row["to"]
        || d["from"] != row["from"]
    {
        return Err("Review the current hearing and recipient again.".into());
    }
    if row["status"].is_string() && !(row["retry"] == true && d["retry"] == true) {
        return Err("This channel already has a reminder record. Review its status.".into());
    }
    if channel == "whatsapp" && (d["consent"] != true || row["connection"] != d["connection"]) {
        return Err("Confirm WhatsApp permission and check the connected sender.".into());
    }
    let other = if channel == "email" {
        "whatsapp"
    } else {
        "email"
    };
    if let Some(status) = view[other]["status"].as_str() {
        if !matches!(
            status,
            "rejected" | "failed" | "bounced" | "canceled" | "unconfirmed"
        ) || d["fallback"] != true
            || d["previous"] != status
        {
            return Err("Check the previous channel before choosing a fallback.".into());
        }
    }
    Ok(id)
}
pub(super) async fn whatsapp(vault: &Managed, token: &str, d: &Value) -> Result<Value> {
    let (cid, pid) = keys(d)?;
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|_| UNKNOWN)?;
    let (mut msg, req) = {
        let mut state = vault.0.lock().map_err(err)?;
        state.expire(now())?;
        let s = state
            .session
            .as_ref()
            .filter(|s| s.token == token)
            .ok_or(LOCKED)?;
        let id = authorize(&state.db, s, d, "whatsapp", now())?;
        let cfg = links::metadata(&state.db, s, "whatsapp")?.ok_or(STALE)?;
        let action = json!({"op":"send","connection":d["connection"],"confirmed":true,"to":d["to"],"text":d["body"]});
        let req = links::build(&client, "whatsapp", &action, &cfg)?
            .build()
            .map_err(|_| UNKNOWN)?;
        let msg = json!({"request":id,"to":d["to"],"from":d["from"],"body":d["body"],"created":now(),
            "consentConfirmed":true,"fallback":d["fallback"]==true,"status":"unconfirmed"});
        // Persist before dispatch. A timeout never enables a second WhatsApp send.
        write(&state.db, s, cid, pid, &msg)?;
        (msg, req)
    };
    #[cfg(feature = "smoke-test")]
    let req = {
        let mut req = req;
        *req.url_mut() =
            reqwest::Url::parse(&endpoint()?.replace("/emails", "/whatsapp")).map_err(err)?;
        req
    };
    let mut response = client.execute(req).await.map_err(|_| UNKNOWN)?;
    msg["status"] = if response.status().is_success() {
        let mut body = Vec::new();
        while let Some(part) = response.chunk().await.map_err(|_| UNKNOWN)? {
            if body.len() + part.len() > 500000 {
                return Err(UNKNOWN.into());
            }
            body.extend_from_slice(&part);
        }
        links::result("whatsapp", &json!({"op":"send"}), &body)?;
        json!("accepted")
    } else if matches!(
        response.status().as_u16(),
        400 | 401 | 403 | 404 | 422 | 429
    ) {
        json!("rejected")
    } else {
        return Err(UNKNOWN.into());
    };
    let mut state = vault.0.lock().map_err(err)?;
    state.expire(now())?;
    let s = state
        .session
        .as_ref()
        .filter(|s| s.token == token)
        .ok_or(LOCKED)?;
    if !exists(&state.db, s, cid)? {
        return Err(STALE.into());
    }
    write(&state.db, s, cid, pid, &msg)?;
    Ok(json!({"status":msg["status"]}))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn time_and_contact_boundaries() {
        let c = json!({"date":"2032-02-29","time":"10:00","court":"Demo\n Court","title":"SECRET","number":"PRIVATE"});
        let start = PrimitiveDateTime::parse(
            "2032-02-29T04:30",
            format_description!("[year]-[month]-[day]T[hour]:[minute]"),
        )
        .unwrap()
        .assume_utc()
        .unix_timestamp() as u64;
        assert_eq!(
            listing(&c, start - 1).unwrap(),
            (
                "Hearing reminder\n2032-02-29 · 10:00 IST\nDemo Court".into(),
                true
            )
        );
        assert!(!listing(&c, start).unwrap().1);
        assert!(listing(&json!({"date":"2031-02-29"}), start).is_err());
        assert!(listing(&json!({"date":"2032-02-29"}), start).unwrap().1);
        assert_eq!(phone("+1 (202) 555-0111").unwrap(), "12025550111");
        for bad in [
            "2025550111",
            "+12345",
            "+0000000001",
            "+1+2345678",
            "+1234567890123456",
        ] {
            assert!(phone(bad).is_none());
        }
    }

    #[test]
    fn native_review_and_retry_controls() {
        let v = Vault::new(Connection::open_in_memory().unwrap()).unwrap();
        let mut st = v.0.lock().unwrap();
        let t = now();
        st.dispatch(
            "signup",
            &json!({"email":"lawyer@example.test","password":"fictional passphrase"}),
            t,
        )
        .unwrap();
        let code = st.challenge.as_ref().unwrap().otp.generate(t);
        st.dispatch("verify", &json!({"code":code}), t).unwrap();
        let token = st.session.as_ref().unwrap().token.clone();
        let person = json!({"id":"person","title":"Client A","role":"Client","email":"client@example.test","phone":"+1 202 555 0111"});
        let c = json!({"id":"one","archived":false,"title":"PRIVATE","docs":[],"date":"2090-05-10","court":"Demo Court","time":"11:30",
            "register":{"people":[person,{"id":"opp","title":"Other side","role":"Opponent","email":"opponent@example.test"}]}});
        st.dispatch(
            "save",
            &json!({"token":token,"space":"personal","record":c,"additions":[],"removals":[]}),
            t,
        )
        .unwrap();
        let db = &st.db;
        let s = st.session.as_ref().unwrap();
        manage(
            db,
            s,
            "mail_config",
            &json!({"sender":"lawyer@example.test","apiKey":"re_local_fixture"}),
        )
        .unwrap();
        links::manage(db,s,&json!({"op":"connect","service":"whatsapp","confirmed":true,"accessToken":"local-fixture-secret","phone":"123456789","label":"Chambers"}),t).unwrap();
        let mut d = json!({"cid":"one","pid":"person","revision":1,"reminder":true,"channel":"email","action":"send","confirmed":true});
        let view = review(db, s, &d, t).unwrap();
        assert!(!["fixture", "PRIVATE", "opponent"]
            .iter()
            .any(|text| view.to_string().contains(text)));
        for field in ["subject", "body"] {
            d[field] = view[field].clone();
        }
        for key in ["from", "to", "request"] {
            d[key] = view["email"][key].clone();
        }
        let mut wa = d.clone();
        wa["channel"] = json!("whatsapp");
        for key in ["from", "to", "request", "connection"] {
            wa[key] = view["whatsapp"][key].clone();
        }
        assert!(authorize(db, s, &wa, "whatsapp", t).is_err());
        wa["consent"] = json!(true);
        assert!(authorize(db, s, &wa, "whatsapp", t).is_ok());
        for (k, val) in [
            ("revision", json!(0)),
            ("pid", json!("opp")),
            ("to", json!("another@example.test")),
            ("body", json!("case notes")),
            ("confirmed", json!(false)),
            ("subject", json!("case title")),
            ("request", json!("other")),
        ] {
            let mut bad = d.clone();
            bad[k] = val;
            assert!(prepare(db, s, &bad).is_err(), "{k}");
        }
        let (mut msg, _, send) = prepare(db, s, &d).unwrap();
        assert!(send);
        assert!(prepare(db, s, &d).is_err());
        assert!(authorize(db, s, &wa, "whatsapp", t).is_err());
        d["retry"] = json!(true);
        assert!(prepare(db, s, &d).is_err());
        wa["fallback"] = json!(true);
        wa["previous"] = json!("unconfirmed");
        assert!(authorize(db, s, &wa, "whatsapp", t).is_err());
        let attempted = msg["attempted"].as_u64().unwrap();
        assert!(authorize(db, s, &wa, "whatsapp", attempted + 19).is_err());
        assert!(authorize(db, s, &wa, "whatsapp", attempted + 20).is_ok());
        msg["attempted"] = json!(t - 30);
        write(db, s, "one", "person", &msg).unwrap();
        assert_eq!(prepare(db, s, &d).unwrap().0["request"], msg["request"]);
        assert!(authorize(db, s, &d, "email", t + 24 * 3600).is_err());
        msg["status"] = json!("accepted");
        write(db, s, "one", "person", &msg).unwrap();
        wa["fallback"] = json!(true);
        wa["previous"] = json!("accepted");
        assert!(authorize(db, s, &wa, "whatsapp", t).is_err());
        msg["status"] = json!("bounced");
        write(db, s, "one", "person", &msg).unwrap();
        assert!(authorize(db, s, &wa, "whatsapp", t).is_err());
        wa["previous"] = json!("bounced");
        assert!(authorize(db, s, &wa, "whatsapp", t).is_ok());
        assert_eq!(manage(db, s, "mail_history", &d).unwrap(), json!([]));
        let mut moved = c.clone();
        moved["date"] = json!("2090-05-11");
        assert_ne!(
            request(s, "one", "person", &moved, "email"),
            view["email"]["request"]
        );
    }
}
