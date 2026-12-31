use super::*;
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::TcpListener,
    time::Duration,
};

fn event(p: &str, at: &str) -> Value {
    let mut v = payload(p, at, 45, None).unwrap();
    v["id"] = json!("abc123");
    v["etag"] = json!("\"v1\"");
    v["@odata.etag"] = json!("W/\"v1\"");
    v["type"] = json!("singleInstance");
    v["isOrganizer"] = json!(true);
    v
}

#[test]
fn provider_formats_dates_and_metadata() {
    for p in ["calendar", "outlookCalendar"] {
        for at in ["2032-02-29", "2032-02-29T23:55"] {
            let v = event(p, at);
            let parsed = parse(p, &v).unwrap();
            assert_eq!(parsed["at"], at);
            assert_eq!(parsed["minutes"], if at.len() == 10 { 1440 } else { 45 });
            for (key, value) in [
                ("recurrence", json!({})),
                ("attendees", json!([{}])),
                ("isOrganizer", json!(false)),
                ("attendeesOmitted", json!(true)),
                ("end", v["start"].clone()),
            ] {
                let mut bad = v.clone();
                bad[key] = value;
                assert!(parse(p, &bad).is_err());
            }
        }
        for at in ["2031-02-29", "2032-01-02T24:30", "2032-01-01T00:00:00", "x"] {
            assert!(payload(p, at, 30, None).is_err());
        }
        let mut v = event(p, "2032-02-29T10:00");
        v["start"] = if p == "calendar" {
            json!({"dateTime":"2032-02-28T20:45:00Z"})
        } else {
            json!({"dateTime":"2032-02-28T20:45:00.0000000","timeZone":"UTC"})
        };
        assert_eq!(parse(p, &v).unwrap()["at"], "2032-02-29T02:15");
        v["start"]["dateTime"] = json!("2032-02-28T20:45:25Z");
        assert!(parse(p, &v).is_err());
        v["isCancelled"] = json!(true);
        assert_eq!(parse(p, &v).unwrap(), json!({"missing":true}));
    }
    let client = Client::new();
    for p in ["calendar", "outlookCalendar"] {
        let cfg = json!({"token":"fictional-only"});
        let r = request(&client, p, &cfg, Some("a/b+c="), None, None)
            .unwrap()
            .build()
            .unwrap();
        assert_eq!(
            r.url().host_str().unwrap(),
            if p == "calendar" {
                "www.googleapis.com"
            } else {
                "graph.microsoft.com"
            }
        );
        assert!(r.url().path().ends_with("/a%2Fb+c="));
        assert!(request(&client, p, &cfg, Some("../bad"), None, None).is_err());
    }
}

#[test]
fn protects_calculated_and_previous_entries() {
    let mut c = json!({"date":"2032-02-29","register":{"hearings":[{"id":"new"}],"tasks":[
        {"id":"a","date":"2032-02-29","limitation":{}},
        {"id":"b","date":"2032-02-29","done":true},
        {"id":"c","date":"2032-02-29","title":"keep"}]}});
    let original = c.clone();
    for slot in ["hearing", "hearing-old", "task-a", "task-b", "task-unknown"] {
        assert!(import(&mut c, &json!({"slot":slot}), "2032-03-01").is_err());
        assert_eq!(c, original);
    }
    let d = json!({"slot":"task-c"});
    import(&mut c, &d, "2032-03-01T11:00").unwrap();
    assert_eq!(local(&mut c, &d).unwrap(), "2032-03-01T11:00");
    assert_eq!(c["register"]["tasks"][2]["title"], "keep");
    assert_eq!(
        local(&mut c, &json!({"slot":"hearing-new"})).unwrap(),
        "2032-02-29"
    );
}

#[test]
fn calendar_renewal_requires_same_subject_and_current_token() {
    for p in ["calendar", "outlookCalendar"] {
        let old = json!({"subject":"original","token":"original-token","events":{"one/hearing":{"version":"keep"}}});
        let mut cfg = old.clone();
        let d = json!({"op":"renew","accessToken":"new-token-only"});
        for subject in ["other", "", "original"] {
            let profile=result(p,&json!({"op":"identity"}),json!({"sub":subject,"id":subject,"mail":"alias@example.test","email":"alias@example.test"}).to_string().as_bytes()).unwrap();
            if subject != "original" {
                assert!(bind_calendar(&mut cfg, &old, &profile, &d).is_err());
                assert_eq!(cfg, old);
            } else {
                bind_calendar(&mut cfg, &old, &profile, &d).unwrap();
                assert_eq!(cfg["token"], d["accessToken"]);
                assert_eq!(cfg["events"], old["events"]);
                assert!(bind_calendar(&mut cfg, &old, &profile, &d).is_err());
            }
        }
    }
}

// A single-use loopback transport exercises the real HTTP client, including
// conditional PATCH headers and body parsing. Never talk to provider hosts.
async fn simulate(
    vault: &Managed,
    token: &str,
    p: &str,
    d: &Value,
    responses: Vec<(u16, Value)>,
) -> Result<Value> {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let cfg = json!({"id":"conn","token":"fictional-token","testPort":port});
    let google = p == "calendar";
    let server = std::thread::spawn(move || {
        for (code, body) in responses {
            let (mut stream, _) = listener.accept().unwrap();
            stream
                .set_read_timeout(Some(Duration::from_secs(5)))
                .unwrap();
            let mut reader = BufReader::new(&stream);
            let mut head = String::new();
            while !head.ends_with("\r\n\r\n") {
                assert!(reader.read_line(&mut head).unwrap() > 0);
            }
            let head = head.to_lowercase();
            assert!(head.contains("authorization: bearer fictional-token"));
            if !google {
                assert!(head.contains("immutableid"))
            }
            let length = head
                .lines()
                .find_map(|l| l.strip_prefix("content-length: "))
                .unwrap_or("0")
                .parse()
                .unwrap();
            let mut bytes = vec![0; length];
            reader.read_exact(&mut bytes).unwrap();
            let mut reply = body;
            if !bytes.is_empty() {
                let v: Value = serde_json::from_slice(&bytes).unwrap();
                assert!(!v.to_string().contains("PRIVATE"));
                if head.starts_with("patch ") {
                    assert!(head.contains(if google {
                        "if-match: \"v1\""
                    } else {
                        "if-match: w/\"v1\""
                    }));
                    assert!(v["summary"].is_null() && v["subject"].is_null());
                    assert_eq!(
                        v["end"],
                        payload(
                            if google {
                                "calendar"
                            } else {
                                "outlookCalendar"
                            },
                            "2032-02-29T10:00",
                            45,
                            None
                        )
                        .unwrap()["end"]
                    );
                } else {
                    assert!(head.starts_with("post "));
                    assert_eq!(
                        v[if google { "summary" } else { "subject" }],
                        "Juriva diary"
                    );
                    assert_eq!(
                        v[if google { "id" } else { "transactionId" }]
                            .as_str()
                            .unwrap()
                            .len(),
                        32
                    );
                    if google {
                        reply["id"] = v["id"].clone();
                    }
                }
            } else {
                assert!(head.starts_with("get "));
            }
            let text = reply.to_string();
            write!(stream,"HTTP/1.1 {code} Fixture\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}",text.len()).unwrap();
        }
    });
    let client = Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(5))
        .build()
        .unwrap();
    let result = sync(vault, &client, token, p, d, &cfg).await;
    if result.is_ok() || server.is_finished() {
        server.join().unwrap();
    }
    result
}

fn fixture(p: &str) -> (Managed, String, Value) {
    let vault = std::sync::Arc::new(Vault::new(Connection::open_in_memory().unwrap()).unwrap());
    let mut st = vault.0.lock().unwrap();
    let t = now();
    st.dispatch(
        "signup",
        &json!({"email":"alpha@example.test","password":"fictional passphrase"}),
        t,
    )
    .unwrap();
    let code = st.challenge.as_ref().unwrap().otp.generate(t);
    st.dispatch("verify", &json!({"code":code}), t).unwrap();
    let token = st.session.as_ref().unwrap().token.clone();
    st.dispatch("save",&json!({"token":token,"space":"personal","record":{"id":"one","title":"PRIVATE","archived":false,"date":"2032-02-29","time":"10:00","docs":[],"itemNumber":"A","courtReceipt":{"url":"private"}},"additions":[],"removals":[]}),t).unwrap();
    let cfg = json!({"id":"conn","token":"fictional-token","subject":"abc","account":"demo@example.test"});
    save(
        &st.db,
        st.session.as_ref().unwrap(),
        p,
        cfg.to_string().as_bytes(),
    )
    .unwrap();
    drop(st);
    let d = json!({"op":"diary_create","confirmed":true,"connection":"conn","cid":"one","revision":1,"at":"2032-02-29T10:00","slot":"hearing","service":p});
    (vault, token, d)
}
fn link(vault: &Managed, p: &str) -> Value {
    let st = vault.0.lock().unwrap();
    let v = manage(
        &st.db,
        st.session.as_ref().unwrap(),
        &json!({"service":p,"op":"diary_links","connection":"conn"}),
    )
    .unwrap();
    assert!(!v.to_string().contains("fictional-token") && v["rows"][0]["id"].is_null());
    v["rows"][0].clone()
}
#[test]
fn both_calendars_round_trip_with_revision_checks() {
    tauri::async_runtime::block_on(async {
        for p in ["calendar", "outlookCalendar"] {
            let (vault, t, mut d) = fixture(p);
            let original = event(p, "2032-02-29T10:00");
            simulate(&vault, &t, p, &d, vec![(201, original.clone())])
                .await
                .unwrap();
            let current = link(&vault, p);
            assert_eq!(current["base"], d["at"]);
            assert_eq!(current["pending"], false);
            let mut updated = event(p, "2032-03-01T12:00");
            let id = scoped(&vault, &t, p, &d, |_, _, cfg, key| {
                Ok(cfg["events"][key]["id"].clone())
            })
            .unwrap();
            updated["id"] = id.clone();
            let mut original = original;
            original["id"] = id;
            d["version"] = current["version"].clone();
            d["op"] = json!("diary_read");
            for (status, msg) in [
                (401, "refused"),
                (403, "refused"),
                (429, "rate limit"),
                (500, "No confirmation"),
            ] {
                assert!(simulate(&vault, &t, p, &d, vec![(status, json!({}))])
                    .await
                    .unwrap_err()
                    .contains(msg));
            }
            assert_eq!(
                simulate(&vault, &t, p, &d, vec![(404, json!({}))])
                    .await
                    .unwrap()["missing"],
                true
            );
            let read = simulate(&vault, &t, p, &d, vec![(200, updated.clone())])
                .await
                .unwrap();
            assert_eq!(read["at"], "2032-03-01T12:00");
            d["op"] = json!("diary_push");
            d["remote"] = read["at"].clone();
            d["etag"] = json!("\"obsolete\"");
            assert_eq!(
                simulate(&vault, &t, p, &d, vec![(200, updated.clone())])
                    .await
                    .unwrap_err(),
                CONFLICT
            );
            d["etag"] = read["etag"].clone();
            assert_eq!(
                simulate(
                    &vault,
                    &t,
                    p,
                    &d,
                    vec![(200, updated.clone()), (412, json!({}))]
                )
                .await
                .unwrap_err(),
                CONFLICT
            );
            assert_eq!(link(&vault, p), current);
            simulate(
                &vault,
                &t,
                p,
                &d,
                vec![(200, updated.clone()), (200, original)],
            )
            .await
            .unwrap();
            d["op"] = json!("diary_pull");
            assert_eq!(
                simulate(&vault, &t, p, &d, vec![]).await.unwrap_err(),
                CONFLICT
            );
            d["version"] = link(&vault, p)["version"].clone();
            let pulled = simulate(&vault, &t, p, &d, vec![(200, updated)])
                .await
                .unwrap();
            assert_eq!(pulled["pulled"], true);
            d["version"] = link(&vault, p)["version"].clone();
            assert!(simulate(&vault, &t, p, &d, vec![]).await.is_err());
            d["revision"] = json!(2);
            let case = scoped(&vault, &t, p, &d, |db, s, _, _| record(db, s, &d)).unwrap();
            assert_eq!(case["title"], "PRIVATE");
            assert_eq!(case["date"], "2032-03-01");
            assert_eq!(case["time"], "12:00");
            assert_eq!(case["itemNumber"], "");
            assert!(case["courtReceipt"].is_null());
            d["op"] = json!("diary_unlink");
            {
                let st = vault.0.lock().unwrap();
                manage(&st.db, st.session.as_ref().unwrap(), &d).unwrap();
            }
            assert!(link(&vault, p).is_null());
        }
    });
}
#[test]
fn failed_creation_is_recoverable_and_never_blindly_repeated() {
    tauri::async_runtime::block_on(async {
        let p = "calendar";
        let (vault, t, mut d) = fixture(p);
        assert!(simulate(&vault, "wrong-session", p, &d, vec![])
            .await
            .is_err());
        assert!(simulate(&vault, &t, p, &d, vec![(503, json!({}))])
            .await
            .is_err());
        let current = link(&vault, p);
        assert_eq!(current["pending"], true);
        assert_eq!(
            simulate(&vault, &t, p, &d, vec![]).await.unwrap_err(),
            CONFLICT
        );
        d["version"] = current["version"].clone();
        d["op"] = json!("diary_retry");
        let mut found = event(p, "2032-03-01T13:00");
        found["id"] = scoped(&vault, &t, p, &d, |_, _, cfg, key| {
            Ok(cfg["events"][key]["request"].clone())
        })
        .unwrap();
        let value = simulate(&vault, &t, p, &d, vec![(200, found)])
            .await
            .unwrap();
        assert_eq!(value["changed"], true);
        assert_eq!(link(&vault, p)["pending"], false);
    });
}

#[test]
fn provider_shaped_responses_and_malformed_variants() {
    let mut graph = json!({
        "@odata.etag":"W/\"abc123==\"","id":"AAMk-abc123==","isAllDay":false,
        "type":"singleInstance","isOrganizer":true,"attendees":[],"recurrence":null,
        "start":{"dateTime":"2032-02-29T15:00:00.0000000","timeZone":"India Standard Time"},
        "end":{"dateTime":"2032-02-29T16:15:00.0000000","timeZone":"India Standard Time"}
    });
    assert_eq!(parse("outlookCalendar", &graph).unwrap()["minutes"], 75);
    graph["isOrganizer"] = Value::Null;
    assert!(parse("outlookCalendar", &graph).is_err());
    let mut g = json!({"id":"abc123","etag":"\"999\"","status":"confirmed",
        "start":{"date":"2032-02-29"},"end":{"date":"2032-03-01"}});
    assert_eq!(parse("calendar", &g).unwrap()["at"], "2032-02-29");
    for tag in ["*", "\"a\", \"b\"", "\"injected\r\nheader\"", "W/\"\""] {
        g["etag"] = json!(tag);
        assert!(parse("calendar", &g).is_err());
    }
    g["etag"] = json!("\"999\"");
    g["end"]["date"] = json!("2032-03-02");
    assert!(parse("calendar", &g).is_err());
}
