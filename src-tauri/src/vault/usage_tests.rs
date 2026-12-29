#[test]
fn activity_is_account_bound_and_read_only() {
    let vault = fixture();
    let mut st = vault.0.lock().unwrap();
    let token = signup(&mut st, "first");
    let scope = json!({"token":token,"tokens":9999,"chat":95,"kind":"write"});
    assert!(st.dispatch("ai_activity", &json!({}), T).is_err());
    assert!(st.record_activity("wrong", "chat", Some(5), T).is_err());
    assert!(st.record_activity(&token, "invalid", Some(5), T).is_err());
    let before = st.dispatch("ai_activity", &scope, T).unwrap();
    assert_eq!(before["months"][0]["chat"], 0);
    for kind in ["chat", "plan", "write", "digest", "live"] {
        st.record_activity(&token, kind, Some(42), T).unwrap();
    }
    st.record_activity(&token, "chat", None, T).unwrap();
    let after = st.dispatch("ai_activity", &scope, T).unwrap();
    let month = &after["months"][0];
    assert_eq!(month["tokens"], 168);
    assert_eq!(month["reported"], 4);
    assert_eq!(month["chat"], 2);
    assert_eq!(month["live"], 1);
    let raw: Vec<u8> = st
        .db
        .query_row("SELECT sealed FROM ai_activity", [], |r| r.get(0))
        .unwrap();
    assert!(!raw.windows(8).any(|b| b == b"reported"));
    st.dispatch("logout", &json!({}), T).unwrap();
    let other = signup(&mut st, "second");
    assert!(st.record_activity(&token, "chat", Some(18), T).is_err());
    assert_eq!(
        st.dispatch("ai_activity", &json!({"token":other}), T)
            .unwrap(),
        before
    );
}

#[test]
fn activity_rolls_over_at_utc_boundary_and_rejects_corruption() {
    let vault = fixture();
    let mut st = vault.0.lock().unwrap();
    let token = signup(&mut st, "calendar");
    let scope = json!({"token":token});
    let midnight = 1_835_481_600; // 1 March 2028 UTC
    let move_to = |st: &mut State, time| {
        let s = st.session.as_mut().unwrap();
        s.active = time;
        s.started = time;
    };
    move_to(&mut st, midnight - 1);
    st.record_activity(&token, "chat", Some(8), midnight - 1)
        .unwrap();
    let after = st.dispatch("ai_activity", &scope, midnight).unwrap();
    assert_eq!(after["months"][0]["month"], "2028-03");
    assert_eq!(after["months"][0]["tokens"], 0);
    assert_eq!(after["months"][1]["month"], "2028-02");
    assert_eq!(after["months"][1]["tokens"], 8);
    let future = midnight + 366 * 86400;
    move_to(&mut st, future);
    st.record_activity(&token, "digest", None, future).unwrap();
    let next = st.dispatch("ai_activity", &scope, future).unwrap();
    assert_eq!(next["months"].as_array().unwrap().len(), 1);
    assert_eq!(next["months"][0]["digest"], 1);
    st.db
        .execute("UPDATE ai_activity SET sealed=zeroblob(80)", [])
        .unwrap();
    assert!(st.dispatch("ai_activity", &scope, future).is_err());
    assert!(st.record_activity(&token, "chat", Some(8), future).is_err());
}

#[test]
fn missing_statistics_write_does_not_lose_answers_or_allow_a_stale_session() {
    let vault = fixture();
    let token = {
        let mut st = vault.0.lock().unwrap();
        let token = signup(&mut st, "read-only");
        let s = st.session.as_mut().unwrap();
        s.active = now();
        s.started = s.active;
        st.db.execute_batch("CREATE TRIGGER unavailable BEFORE INSERT ON ai_activity BEGIN SELECT RAISE(ABORT,'write failed'); END;").unwrap();
        token
    };
    vault
        .record_activity(&token, "chat", &json!({"_tokens":25}))
        .unwrap();
    assert!(vault
        .record_activity("wrong", "chat", &Value::Null)
        .is_err());
    let mut st = vault.0.lock().unwrap();
    let result = st
        .dispatch("ai_activity", &json!({"token":token}), now())
        .unwrap();
    assert_eq!(result["incomplete"], true);
    assert_eq!(result["months"][0]["chat"], 0);
}

#[test]
fn managed_credential_is_encrypted_bound_to_account_host_and_session() {
    let v = fixture();
    let login = |name: &str| {
        let mut st = v.0.lock().unwrap();
        let t = now();
        st.dispatch("signup", &user(name), t).unwrap();
        finish(&mut st, t)
    };
    let token = login("lawyer");
    let secret = "x".repeat(43);
    let site = "https://firm.test";
    v.credential(&token, site, Some(&secret)).unwrap();
    assert_eq!(
        v.credential(&token, site, None).unwrap().unwrap().as_str(),
        secret
    );
    assert!(v.credential(&token, "https://other.test", None).is_err());
    assert!(v.credential("wrong", site, Some("")).is_err());
    {
        let mut st = v.0.lock().unwrap();
        let raw: Vec<u8> = st
            .db
            .query_row("SELECT sealed FROM managed_access", [], |row| row.get(0))
            .unwrap();
        assert!(!raw.windows(43).any(|w| w == secret.as_bytes()));
        st.dispatch("logout", &json!({}), now()).unwrap();
    }
    assert!(v.credential(&token, site, None).is_err());
    assert!(v.credential(&login("other"), site, None).unwrap().is_none());
}
