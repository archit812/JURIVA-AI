//! Local activity only. No payment decisions, provider credentials or case data.
use super::*;

pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS ai_activity(
        uid TEXT PRIMARY KEY REFERENCES accounts(uid) ON DELETE CASCADE,
        sealed BLOB NOT NULL
    )",
    )
    .map_err(err)
}

fn context(s: &Session) -> String {
    format!("ai-activity/v1/{}", s.uid)
}

fn months(db: &Connection, s: &Session, time: u64) -> Result<Vec<Value>> {
    let raw: Option<Vec<u8>> = db
        .query_row(
            "SELECT sealed FROM ai_activity WHERE uid=?",
            [&s.uid],
            |r| r.get(0),
        )
        .optional()
        .map_err(err)?;
    let mut records: Vec<Value> = match raw {
        Some(blob) => serde_json::from_slice(&open(&s.key, &context(s), &blob)?).map_err(err)?,
        None => vec![],
    };
    let (current, oldest): (String,String) = db.query_row(
        "SELECT strftime('%Y-%m',?1,'unixepoch'),strftime('%Y-%m',?1,'unixepoch','start of month','-11 months')",
        [time], |r| Ok((r.get(0)?, r.get(1)?))
    ).map_err(err)?;
    if let Some(last) = records.first() {
        if field(last, "month")? > current.as_str() {
            return Err("Check this device’s clock before updating AI activity.".into());
        }
    }
    records.retain(|r| r["month"].as_str().is_some_and(|m| m >= oldest.as_str()));
    if !records.first().is_some_and(|r| r["month"] == current) {
        records.insert(
            0,
            json!({"month":current,"chat":0,"plan":0,"write":0,"digest":0,
            "live":0,"reported":0,"tokens":0}),
        );
    }
    Ok(records)
}

pub(super) fn summary(db: &Connection, s: &Session, time: u64) -> Result<Value> {
    Ok(json!({"months":months(db,s,time)?,"incomplete":s.activity_gap}))
}

fn increment(record: &mut Value, name: &str, amount: u64) -> Result<()> {
    let count = record[name]
        .as_u64()
        .and_then(|v| v.checked_add(amount))
        .ok_or(INTEGRITY)?;
    record[name] = json!(count);
    Ok(())
}

impl State {
    pub(super) fn record_activity(
        &mut self,
        session: &str,
        kind: &str,
        tokens: Option<u64>,
        time: u64,
    ) -> Result<()> {
        self.expire(time)?;
        let s = self
            .session
            .as_ref()
            .filter(|s| s.token == session)
            .ok_or(LOCKED)?;
        if !matches!(kind, "chat" | "plan" | "write" | "digest" | "live") {
            return Err("Unknown activity.".into());
        }
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(err)?;
        let mut records = months(&tx, s, time)?;
        let current = &mut records[0];
        increment(current, kind, 1)?;
        if let Some(n) = tokens.filter(|&n| kind != "live" && n <= 100_000_000) {
            increment(current, "reported", 1)?;
            increment(current, "tokens", n)?;
        }
        let payload = seal(
            &s.key,
            &context(s),
            &serde_json::to_vec(&records).map_err(err)?,
        )?;
        tx.execute("INSERT INTO ai_activity(uid,sealed) VALUES (?,?) ON CONFLICT(uid) DO UPDATE SET sealed=excluded.sealed",
            params![s.uid,payload]).map_err(err)?;
        tx.commit().map_err(err)
    }
}

impl Vault {
    pub fn record_activity(&self, session: &str, kind: &str, response: &Value) -> Result<()> {
        let mut state = self.0.lock().map_err(err)?;
        let saved = state.record_activity(session, kind, response["_tokens"].as_u64(), now());
        // A failed statistics write must not discard a finished answer. Always
        // revalidate the session, including after waiting on another writer.
        state.expire(now())?;
        let active = state
            .session
            .as_mut()
            .filter(|s| s.token == session)
            .ok_or(LOCKED)?;
        if saved.is_err() {
            active.activity_gap = true;
        }
        Ok(())
    }
}
