#[test]
fn shared_folders_require_local_identity_and_secret_and_enforce_roles() {
    let vault = fixture();
    let mut st = vault.0.lock().unwrap();
    let mut sessions = Vec::new();
    for name in [
        "owner",
        "client",
        "partner",
        "associate",
        "clerk",
        "outsider",
    ] {
        signup(&mut st, name);
        sessions.push(st.session.take().unwrap());
    }
    let owner = &sessions[0];
    store(&mut st.db, owner, "save", "personal", &doc(&owner.token)).unwrap();
    let mut f=firm::manage(&mut st.db,owner,&json!({"op":"create","firm":"Practice","name":"Shared sample","cid":"one","confirmed":true}),T).unwrap();
    let fid = f["fid"].clone();
    let raw: Vec<u8> = st
        .db
        .query_row(
            "SELECT sealed FROM folders WHERE fid=?",
            [fid.as_str().unwrap()],
            |r| r.get(0),
        )
        .unwrap();
    assert!(!String::from_utf8_lossy(&raw).contains("Shared sample"));
    let mut op = |person: usize, op: &str, rev: &Value, mut data: Value| {
        data["op"] = json!(op);
        data["fid"] = fid.clone();
        data["revision"] = rev["revision"].clone();
        firm::manage(&mut st.db, &sessions[person], &data, T)
    };
    assert!(op(5, "read", &f, json!({})).is_err());
    for (n, role) in [
        (1, "client"),
        (2, "partner"),
        (3, "associate"),
        (4, "clerk"),
    ] {
        let result = op(
            0,
            "invite",
            &f,
            json!({"role":role,"email":sessions[n].email,"confirmed":true}),
        )
        .unwrap();
        let input = json!({"invite":result["invite"]});
        assert!(op(5, "accept", &f, input.clone()).is_err());
        assert!(op(n, "read", &f, json!({})).is_err());
        assert!(op(n, "accept", &f, json!({"invite":format!("{}.bad",fid)})).is_err());
        let view = op(n, "accept", &f, input.clone()).unwrap();
        assert_eq!(view["role"], role);
        assert!(op(n, "accept", &f, input).is_err());
        f = op(0, "read", &f, json!({})).unwrap();
    }
    let publication = json!({"title":"Draft A","text":"Notice","confirmed":true});
    for n in [1, 4, 5] {
        assert!(op(n, "publish", &f, publication.clone()).is_err());
    }
    f = op(3, "publish", &f, publication).unwrap();
    let id = f["documents"][0]["id"].clone();
    let stale = f.clone();
    f = op(2, "edit", &f, json!({"id":id,"text":"Review first"})).unwrap();
    assert!(op(
        3,
        "edit",
        &stale,
        json!({"id":id,"text":"Conflicting change"})
    )
    .is_err());
    assert_eq!(f["documents"][0]["history"][0]["text"], "Notice");
    let task = json!({"uid":sessions[4].uid,"title":"Check index"});
    assert!(op(3, "task", &f, task.clone()).is_err());
    assert!(op(2, "task", &f, task.clone()).is_err());
    assert!(op(
        2,
        "request",
        &f,
        json!({"uid":sessions[4].uid,"id":id,"confirmed":true})
    )
    .is_err());
    let task = json!({"uid":sessions[4].uid,"title":"Hearing Friday 10am","diary":true});
    f = op(2, "task", &f, task).unwrap();
    let tid = f["tasks"][0]["id"].clone();
    assert!(op(3, "complete", &f, json!({"id":tid})).is_err());
    f = op(
        2,
        "task",
        &f,
        json!({"uid":sessions[3].uid,"title":"Private assignment"}),
    )
    .unwrap();
    let clerk = op(4, "read", &f, json!({})).unwrap();
    assert_eq!(
        clerk["tasks"],
        json!([{"id":tid,"title":"Hearing Friday 10am","done":false}])
    );
    for key in ["documents", "members", "audit", "cid", "me"] {
        assert!(clerk.get(key).is_none());
    }
    for secret in [
        "Notice",
        "Review first",
        "Private assignment",
        "@example.test",
    ] {
        assert!(!clerk.to_string().contains(secret));
    }
    let done = op(4, "complete", &f, json!({"id":tid})).unwrap();
    assert_eq!(done["tasks"][0]["done"], true);
    assert!(done.get("documents").is_none());
    f = op(0, "read", &f, json!({})).unwrap();
    assert_eq!(
        op(1, "read", &f, json!({})).unwrap()["documents"],
        json!([])
    );
    f = op(
        2,
        "request",
        &f,
        json!({"uid":sessions[1].uid,"id":id,"confirmed":true}),
    )
    .unwrap();
    let view = op(1, "read", &f, json!({})).unwrap();
    for hidden in [
        "private case name",
        "private document",
        "Check index",
        "Notice",
        "@example.test",
    ] {
        assert!(!view.to_string().contains(hidden))
    }
    let request = json!({"id":id,"decision":"Changes requested","comment":"Correct the date"});
    let stale = f.clone();
    op(1, "decide", &f, request).unwrap();
    f = op(0, "read", &f, json!({})).unwrap();
    assert_eq!(
        f["documents"][0]["reviews"][0]["comment"],
        "Correct the date"
    );
    assert!(op(0, "edit", &stale, json!({"id":id,"text":"Stale"})).is_err());
    f = op(0, "edit", &f, json!({"id":id,"text":"Revised date"})).unwrap();
    let version = f["documents"][0]["version"].clone();
    f = op(
        2,
        "request",
        &f,
        json!({"uid":sessions[1].uid,"id":id,"confirmed":true}),
    )
    .unwrap();
    assert!(!op(1, "read", &f, json!({}))
        .unwrap()
        .to_string()
        .contains("Correct the date"));
    let yes = json!({"id":id,"decision":"Approved"});
    assert!(op(4, "decide", &f, yes.clone()).is_err());
    f = op(1, "decide", &f, yes.clone()).unwrap();
    assert!(op(1, "decide", &f, yes).is_err());
    f = op(
        0,
        "edit",
        &f,
        json!({"id":id,"text":"Confidential follow-up"}),
    )
    .unwrap();
    assert_eq!(f["documents"][0]["status"], "Draft");
    assert_eq!(f["documents"][0]["reviews"][1]["version"], version);
    assert_eq!(
        op(1, "read", &f, json!({})).unwrap()["documents"],
        json!([])
    );
    assert!(op(
        2,
        "revoke",
        &f,
        json!({"uid":sessions[1].uid,"confirmed":true})
    )
    .is_err());
    f = op(
        0,
        "revoke",
        &f,
        json!({"uid":sessions[1].uid,"confirmed":true}),
    )
    .unwrap();
    assert!(op(1, "read", &f, json!({})).is_err());
    assert_eq!(op(1, "list", &f, json!({})).unwrap(), json!([]));
    assert_eq!(
        f["audit"].as_array().unwrap().len() as u64,
        f["revision"].as_u64().unwrap()
    );
    assert!(op(0, "close", &f, json!({"confirmed":true,"name":"wrong"})).is_err());
    op(
        0,
        "close",
        &f,
        json!({"confirmed":true,"name":"Shared sample"}),
    )
    .unwrap();
    assert!(op(3, "read", &f, json!({})).is_err());
}

#[test]
fn local_credentials_and_file_signatures_are_isolated() {
    let vault = fixture();
    let mut st = vault.0.lock().unwrap();
    let token = signup(&mut st, "owner");
    let mut d = json!({"token":token,"op":"connect","service":"gmail","label":"office","accessToken":"secret-token-never-returned"});
    assert!(st.dispatch("connections", &d, T).is_err());
    d["confirmed"] = json!(true);
    st.dispatch("connections", &d, T).unwrap();
    assert!(st.dispatch("connections", &d, T).is_err());
    let raw: Vec<u8> = st
        .db
        .query_row(
            "SELECT sealed FROM connections WHERE service='gmail'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert!(!String::from_utf8_lossy(&raw).contains("secret-token"));
    let list = json!({"token":token,"op":"list"});
    let v = st.dispatch("connections", &list, T).unwrap();
    assert_eq!(v["gmail"]["label"], "office");
    assert!(!v.to_string().contains("secret-token"));
    let digest = format!("{:x}", Sha256::digest("Example file"));
    let mut sign = json!({"token":token,"op":"sign","name":"Example.pdf","digest":digest});
    assert!(st.dispatch("connections", &sign, T).is_err());
    sign["confirmed"] = json!(true);
    let proof = st.dispatch("connections", &sign, T).unwrap();
    assert_eq!(
        st.dispatch("connections", &sign, T).unwrap()["publicKey"],
        proof["publicKey"]
    );
    let mut remove = json!({"token":token,"op":"disconnect","service":"gmail","confirmed":true,"connection":"stale"});
    assert!(st.dispatch("connections", &remove, T).is_err());
    remove["connection"] = v["gmail"]["id"].clone();
    st.dispatch("connections", &remove, T).unwrap();
    assert_eq!(st.dispatch("connections", &list, T).unwrap(), json!({}));
    st.dispatch("connections", &d, T).unwrap();
    st.dispatch("logout", &json!({}), T).unwrap();
    let other = signup(&mut st, "second");
    assert_eq!(
        st.dispatch("connections", &json!({"token":other,"op":"list"}), T)
            .unwrap(),
        json!({})
    );
    assert!(st.dispatch("connections", &list, T).is_err());
    sign["token"] = json!(other);
    assert_ne!(
        st.dispatch("connections", &sign, T).unwrap()["publicKey"],
        proof["publicKey"]
    );
    let mut verify = json!({"token":other,"op":"verify","proof":proof,"digest":digest});
    assert_eq!(
        st.dispatch("connections", &verify, T).unwrap()["fingerprint"],
        proof["fingerprint"]
    );
    verify["digest"] = json!("1".repeat(64));
    assert!(st.dispatch("connections", &verify, T).is_err());
    verify["digest"] = json!(digest);
    verify["proof"]["statement"] = json!("different");
    assert!(st.dispatch("connections", &verify, T).is_err());
}
