//! Local Mac accounts. Only the native process holds the unlocked workspace key.
//! SQLite stores authenticated ciphertext for case records and file bodies.
pub mod backup;
pub mod document_portal;
mod firm;
pub mod links;
pub mod mail;
pub mod managed;
pub mod mobile;
mod recovery;
mod requests;
mod trash;
mod usage;
use aes_gcm::{
    aead::{Aead, Payload},
    Aes256Gcm, KeyInit, Nonce,
};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{
    engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD},
    Engine,
};
use rand::{rngs::OsRng, RngCore};
use rusqlite::{params, Connection, OpenFlags, OptionalExtension, TransactionBehavior};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::Path,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use totp_rs::{Algorithm as OtpAlgorithm, TOTP};
use zeroize::Zeroizing;

type Result<T> = std::result::Result<T, String>;
type Key = Zeroizing<[u8; 32]>;
const LOCKED: &str = "Workspace locked. Sign in again.";
const DB_ERR: &str =
    "Could not finish saving or opening local data. Check available disk space and try again.";
const INVALID: &str = "Check your email and password and try again.";
const WAIT: &str = "Too many attempts. Try again in 15 minutes.";
const STALE: &str = "This case changed in another tab. Copy your edits, then reload.";
const INTEGRITY: &str = "This record could not be opened. Your saved data was left unchanged.";
const IDLE: u64 = 1800;
const LIMIT: u64 = 43200;
const MAX_FILE: usize = 25 * 1024 * 1024;

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
fn err<T>(_: T) -> String {
    DB_ERR.to_string()
}
fn bytes<const N: usize>() -> [u8; N] {
    let mut b = [0; N];
    OsRng.fill_bytes(&mut b);
    b
}
fn id(email: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(email.as_bytes()))
}
fn address(email: &str) -> Result<String> {
    let name = email.trim().to_ascii_lowercase();
    let (local, domain) = name.split_once('@').ok_or("Enter a valid email address.")?;
    if name.len() > 254
        || local.is_empty()
        || local.len() > 64
        || !domain.contains('.')
        || !local
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b".!#$%&'*+/=?^_`{|}~-".contains(&b))
        || local.starts_with('.')
        || local.ends_with('.')
        || local.contains("..")
        || !domain.split('.').all(|s| {
            !s.is_empty()
                && s.len() <= 63
                && !s.starts_with('-')
                && !s.ends_with('-')
                && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        })
    {
        return Err("Enter a valid email address.".into());
    }
    Ok(name)
}
fn derive(pwd: &str, salt: &[u8]) -> Result<Key> {
    let mut k = Zeroizing::new([0; 32]);
    let params = Params::new(65536, 3, 1, Some(32)).map_err(err)?;
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(pwd.as_bytes(), salt, &mut *k)
        .map_err(err)?;
    Ok(k)
}
fn seal(key: &Key, context: &str, data: &[u8]) -> Result<Vec<u8>> {
    let nonce = bytes::<12>();
    let mut blob = nonce.to_vec();
    let ct = Aes256Gcm::new_from_slice(&**key)
        .map_err(err)?
        .encrypt(
            Nonce::from_slice(&nonce),
            Payload {
                msg: data,
                aad: context.as_bytes(),
            },
        )
        .map_err(err)?;
    blob.extend_from_slice(&ct);
    Ok(blob)
}
fn open(key: &Key, context: &str, blob: &[u8]) -> Result<Zeroizing<Vec<u8>>> {
    if blob.len() < 28 {
        return Err(INTEGRITY.into());
    }
    Aes256Gcm::new_from_slice(&**key)
        .map_err(err)?
        .decrypt(
            Nonce::from_slice(&blob[..12]),
            Payload {
                msg: &blob[12..],
                aad: context.as_bytes(),
            },
        )
        .map(Zeroizing::new)
        .map_err(|_| INTEGRITY.into())
}
struct Enrollment {
    salt: [u8; 16],
    wrapped: Vec<u8>,
    recovery: Vec<u8>,
    previous: Option<Vec<u8>>,
}
struct Challenge {
    email: String,
    key: Key,
    otp: TOTP,
    issued: u64,
    expires: u64,
    attempts: u8,
    enrollment: Option<Enrollment>,
    generation: Vec<u8>,
}
struct Session {
    activity_gap: bool,
    legacy_until: u64,
    email: String,
    uid: String,
    token: String,
    key: Key,
    started: u64,
    active: u64,
    generation: Vec<u8>,
}
struct State {
    db: Connection,
    challenge: Option<Challenge>,
    session: Option<Session>,
}
pub struct Vault(Mutex<State>);
fn otp(secret: Vec<u8>, email: &str) -> Result<TOTP> {
    TOTP::new(
        OtpAlgorithm::SHA1,
        6,
        0,
        30,
        secret,
        Some("Juriva".to_string()),
        email.into(),
    )
    .map_err(err)
}
fn field<'a>(v: &'a Value, name: &str) -> Result<&'a str> {
    v[name]
        .as_str()
        .ok_or_else(|| "Missing required field.".into())
}
impl Vault {
    pub fn init(folder: &Path) -> Result<Self> {
        fs::create_dir_all(folder).map_err(err)?;
        if !folder.symlink_metadata().map_err(err)?.is_dir() {
            return Err(DB_ERR.into());
        }
        // Resolve system aliases such as /var on macOS before SQLite's no-follow open.
        let folder = folder.canonicalize().map_err(err)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&folder, fs::Permissions::from_mode(0o700)).map_err(err)?;
        }
        let path = folder.join("accounts.sqlite3");
        #[cfg(unix)]
        if let Ok(info) = path.symlink_metadata() {
            use std::os::unix::fs::MetadataExt;
            if !info.is_file() || info.nlink() != 1 {
                return Err(DB_ERR.into());
            }
        }
        let db = Connection::open_with_flags(
            &path,
            OpenFlags::default() | OpenFlags::SQLITE_OPEN_NOFOLLOW,
        )
        .map_err(err)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(path, fs::Permissions::from_mode(0o600)).map_err(err)?;
        }
        Self::new(db)
    }
    fn new(mut db: Connection) -> Result<Self> {
        db.execute_batch(
            "PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA temp_store=MEMORY;",
        )
        .map_err(err)?;
        let version: u32 = db
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .map_err(err)?;
        if version > 1 {
            return Err("This vault needs a newer version of Juriva.".into());
        }
        if version == 0 {
            let tx = db
                .transaction_with_behavior(TransactionBehavior::Immediate)
                .map_err(err)?;
            tx.execute_batch("CREATE TABLE IF NOT EXISTS accounts (
            uid TEXT PRIMARY KEY, salt BLOB NOT NULL, wrapped BLOB NOT NULL, recovery BLOB NOT NULL,
            last_step INTEGER NOT NULL, failed INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS records(
            uid TEXT REFERENCES accounts(uid), space TEXT, cid TEXT, sealed BLOB NOT NULL,
            PRIMARY KEY(uid,space,cid));
        CREATE TABLE IF NOT EXISTS documents(
            uid TEXT, space TEXT, cid TEXT, fid TEXT, sealed BLOB NOT NULL,
            PRIMARY KEY(uid,space,cid,fid),
            FOREIGN KEY(uid,space,cid) REFERENCES records(uid,space,cid));
        CREATE TABLE activity(seq INTEGER PRIMARY KEY,uid TEXT NOT NULL REFERENCES accounts(uid) ON DELETE CASCADE,sealed BLOB NOT NULL);
        CREATE INDEX account_events ON activity(uid,seq);
        CREATE TABLE pending_backup(uid TEXT PRIMARY KEY REFERENCES accounts(uid) ON DELETE CASCADE);
        CREATE TRIGGER new_personal AFTER INSERT ON records WHEN NEW.space='personal'
        BEGIN INSERT INTO pending_backup(uid) VALUES(NEW.uid) ON CONFLICT(uid) DO NOTHING; END;
        CREATE TRIGGER updated_personal AFTER UPDATE ON records WHEN NEW.space='personal'
        BEGIN INSERT INTO pending_backup(uid) VALUES(NEW.uid) ON CONFLICT(uid) DO NOTHING; END;
        CREATE TABLE working(uid TEXT,space TEXT,cid TEXT,slot TEXT,sealed BLOB NOT NULL,
          PRIMARY KEY(uid,space,cid,slot), FOREIGN KEY(uid,space,cid) REFERENCES records(uid,space,cid) ON DELETE CASCADE);
        PRAGMA user_version=1;").map_err(err)?;
            tx.commit().map_err(err)?;
        }
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS account_deletions(
            uid TEXT PRIMARY KEY REFERENCES accounts(uid) ON DELETE CASCADE,
            deadline INTEGER NOT NULL, snapshots TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS expired_snapshots(label TEXT PRIMARY KEY);",
        )
        .map_err(err)?;
        mail::init(&db)?;
        firm::init(&db)?;
        links::init(&db)?;
        mobile::init(&db)?;
        usage::init(&db)?;
        managed::init(&db)?;
        Ok(Vault(Mutex::new(State {
            db,
            challenge: None,
            session: None,
        })))
    }
    fn call(&self, action: &str, data: &Value) -> Result<Value> {
        self.0.lock().map_err(err)?.dispatch(action, data, now())
    }
    // A native save panel can outlive the session that opened it.
    pub fn calendar_scope(&self, cid: &str) -> Result<String> {
        use sha2::{Digest, Sha256};
        let mut st = self.0.lock().map_err(err)?;
        st.expire(now())?;
        let uid = &st.session.as_ref().ok_or(LOCKED)?.uid;
        Ok(format!(
            "{:x}",
            Sha256::digest(format!("{uid}/{}", checked_id(cid)?))
        ))
    }
    pub fn ai_session(&self, scope: &Value) -> Result<String> {
        let mut st = self.0.lock().map_err(err)?;
        st.expire(now())?;
        st.authorize_ai(scope)
    }
    pub fn export_session(&self) -> Result<String> {
        let mut st = self.0.lock().map_err(err)?;
        st.expire(now())?;
        Ok(st.session.as_ref().ok_or(LOCKED)?.token.clone())
    }

    pub fn publish_document(&self, token: &str, path: &Path, data: &[u8]) -> Result<()> {
        use std::io::Write;
        let mut st = self.0.lock().map_err(err)?;
        st.expire(now())?;
        if !st.session.as_ref().is_some_and(|s| s.token == token) {
            return Err(LOCKED.into());
        }
        let parent = path.parent().ok_or(DB_ERR)?.canonicalize().map_err(err)?;
        if let Some(root) = st.db.path().and_then(|p| Path::new(p).parent()) {
            if parent.starts_with(root) {
                return Err("Choose a location outside the Juriva vault.".into());
            }
        }
        let dest = parent.join(path.file_name().ok_or(DB_ERR)?);
        let failed = |_| "Could not save the file.".to_string();
        let mut tmp = tempfile::NamedTempFile::new_in(parent).map_err(failed)?;
        tmp.write_all(data).map_err(failed)?;
        tmp.as_file().sync_all().map_err(failed)?;
        // Keep the session guard through publication and discard the temp file on error.
        st.expire(now())?;
        st.session.as_ref().ok_or(LOCKED)?;
        tmp.persist(dest).map_err(|e| failed(e.error))?;
        Ok(())
    }

    pub fn require(&self) -> Result<()> {
        let mut st = self.0.lock().map_err(err)?;
        st.expire(now())?;
        if st.session.is_some() {
            Ok(())
        } else {
            Err(LOCKED.into())
        }
    }
}
fn checked_id(value: &str) -> Result<&str> {
    if value.is_empty()
        || value.len() > 100
        || !value
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
    {
        return Err("Invalid record identifier.".into());
    }
    Ok(value)
}
fn validate_password(password: &str) -> Result<()> {
    if password.len() > 512
        || password.chars().count() > 128
        || password.trim().chars().count() < 12
    {
        return Err("Use a password with 12 to 128 characters.".into());
    }
    Ok(())
}
fn otp_step(auth: &TOTP, code: &str, t: u64) -> Option<u64> {
    let step = t / 30;
    [step, step.saturating_sub(1), step + 1]
        .into_iter()
        .find(|n| code.len() == 6 && auth.check(code, n * 30))
}
impl State {
    fn authorize_ai(&self, scope: &Value) -> Result<String> {
        let s = self.session.as_ref().ok_or(LOCKED)?;
        if scope == &json!({"kind":"general"}) {
            return Ok(s.token.clone());
        }
        let denied = "Online AI is disabled or this case is unavailable.";
        let space = field(scope, "space")?;
        let cid = checked_id(field(scope, "cid")?)?;
        if scope["kind"] != "case" || !matches!(space, "personal" | "demo" | "desk-demo") {
            return Err(denied.into());
        }
        let raw: Vec<u8> = self
            .db
            .query_row(
                "SELECT sealed FROM records WHERE uid=? AND space=? AND cid=?",
                params![s.uid, space, cid],
                |r| r.get(0),
            )
            .map_err(|_| denied)?;
        let case: Value = serde_json::from_slice(&open(
            &s.key,
            &format!("case/{}/{space}/{cid}", s.uid),
            &raw,
        )?)
        .map_err(err)?;
        if case["id"] != cid
            || case["archived"] == true
            || case.get("aiDisabled").is_some_and(|v| v != false)
        {
            return Err(denied.into());
        }
        Ok(s.token.clone())
    }

    fn change_password(&mut self, data: &Value, t: u64, delete: bool) -> Result<Value> {
        let s = self.session.as_ref().ok_or(LOCKED)?;
        let uid = &s.uid;
        let current = field(data, "password")?;
        let next = if delete {
            if data["confirm"].as_str() != Some(s.email.as_str()) {
                return Err("Type your exact account email to confirm.".into());
            }
            ""
        } else {
            let value = field(data, "next")?;
            validate_password(value)?;
            value
        };
        if !delete && current == next {
            return Err("Choose a different password.".into());
        }
        let (wrapped, until) = self
            .db
            .query_row(
                "SELECT wrapped,until FROM accounts WHERE uid=? AND salt=?",
                params![uid, s.generation],
                |r| Ok((r.get::<_, Vec<u8>>(0)?, r.get::<_, u64>(1)?)),
            )
            .map_err(err)?;
        if until > t {
            return Err(WAIT.into());
        }
        let context = format!("login/{uid}");
        let decoded = open(&derive(current, &s.generation)?, &context, &wrapped)
            .map_err(|_| self.reject(uid, t, "Check your current password."))?;
        if decoded.len() != 52 {
            return Err(INTEGRITY.into());
        }
        let authenticator = otp(decoded[32..].to_vec(), &s.email)?;
        let counter = otp_step(&authenticator, field(data, "code")?, t)
            .ok_or_else(|| self.reject(uid, t, "Check the code in your authenticator."))?;
        if delete {
            // Rotate the generation to keep old sessions locked even after recovery.
            let salt = bytes::<16>();
            let wrapped = seal(&derive(current, &salt)?, &context, &decoded)?;
            let tx = self.db.unchecked_transaction().map_err(err)?;
            let changed=tx.execute("UPDATE accounts SET salt=?,wrapped=?,last_step=? WHERE uid=? AND salt=? AND last_step<? AND until<=?",params![salt,wrapped,counter,uid,s.generation,counter,t]).map_err(err)?;
            if changed != 1 {
                return Err("Wait for a fresh authenticator code.".into());
            }
            tx.execute(
                "INSERT INTO account_deletions VALUES(?,?,?)",
                params![uid, t + 30 * 86400, backup::snapshot_id(&tx, s)?],
            )
            .map_err(err)?;
            tx.commit().map_err(err)?;
            self.session = None;
            return Ok(Value::Null);
        }
        let salt = bytes::<16>();
        let replacement = seal(&derive(next, &salt)?, &context, &decoded)?;
        let changed = self
            .db
            .execute(
                "UPDATE accounts SET salt=?,wrapped=?,failed=0,until=0,last_step=?
            WHERE uid=? AND salt=? AND last_step<? AND until<=?",
                params![salt, replacement, counter, uid, s.generation, counter, t],
            )
            .map_err(err)?;
        if changed != 1 {
            return Err("Wait for a fresh authenticator code and try again.".into());
        }
        backup::record(&self.db, s, "Password changed");
        self.session.as_mut().ok_or(LOCKED)?.generation = salt.to_vec();
        Ok(Value::Null)
    }

    fn expire(&mut self, t: u64) -> Result<()> {
        if let Some(s) = &self.session {
            let current = self
                .db
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM accounts WHERE uid=? AND salt=?)",
                    params![s.uid, s.generation],
                    |r| r.get::<_, bool>(0),
                )
                .map_err(err)?;
            if !current {
                self.session = None;
            } else if t < s.active || t - s.active >= IDLE || t - s.started >= LIMIT {
                backup::record(&self.db, s, "Session expired");
                self.session = None;
            }
        }
        if self
            .challenge
            .as_ref()
            .is_some_and(|c| t < c.issued || t >= c.expires)
        {
            self.challenge = None
        }
        Ok(())
    }
    fn purge_due(&mut self, t: u64) -> Result<()> {
        let pending:bool=self.db.query_row("SELECT EXISTS(SELECT 1 FROM account_deletions WHERE deadline<=?) OR EXISTS(SELECT 1 FROM expired_snapshots)",[t],|r|r.get(0)).map_err(err)?;
        if !pending {
            return Ok(());
        }
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(err)?;
        let due = {
            let mut q = tx
                .prepare("SELECT uid,snapshots FROM account_deletions WHERE deadline<=?")
                .map_err(err)?;
            let rows = q
                .query_map([t], |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
                })
                .map_err(err)?;
            rows.collect::<std::result::Result<Vec<_>, _>>()
                .map_err(err)?
        };
        for (uid, label) in due {
            tx.execute("INSERT OR IGNORE INTO expired_snapshots VALUES(?)", [label])
                .map_err(err)?;
            for sql in [
                "DELETE FROM documents WHERE uid=?",
                "DELETE FROM records WHERE uid=?",
                "DELETE FROM accounts WHERE uid=?",
            ] {
                tx.execute(sql, [&uid]).map_err(err)?;
            }
        }
        tx.commit().map_err(err)?;
        // A locked snapshot directory must not prevent other users from signing in.
        let labels = {
            let mut q = self
                .db
                .prepare("SELECT label FROM expired_snapshots")
                .map_err(err)?;
            let rows = q.query_map([], |r| r.get::<_, String>(0)).map_err(err)?;
            rows.collect::<std::result::Result<Vec<_>, _>>()
                .map_err(err)?
        };
        for label in labels {
            if backup::purge(&self.db, &label).is_ok() {
                self.db
                    .execute("DELETE FROM expired_snapshots WHERE label=?", [label])
                    .map_err(err)?;
            }
        }
        Ok(())
    }
    fn dispatch(&mut self, action: &str, data: &Value, t: u64) -> Result<Value> {
        if action == "logout" {
            // A second process may already have rotated or deleted this account.
            let current = self.expire(t).is_ok();
            if let Some(s) = self.session.take().filter(|_| current) {
                backup::record(&self.db, &s, "Signed out");
            }
            self.challenge = None;
            return Ok(Value::Null);
        }
        self.expire(t)?;
        if matches!(
            action,
            "status" | "signup" | "signin" | "recover" | "verify"
        ) {
            self.purge_due(t)?;
        }
        if action == "status" {
            return Ok(match &self.session {
                Some(s) => json!({"email":s.email,"token":s.token}),
                None => {
                    let registered = self
                        .db
                        .query_row("SELECT EXISTS(SELECT 1 FROM accounts)", [], |r| {
                            r.get::<_, bool>(0)
                        })
                        .map_err(err)?;
                    json!({"registered":registered,"verificationPending":self.challenge.is_some()})
                }
            });
        }
        if self.session.is_none() {
            match action {
                "signup" | "signin" | "recover" => return self.begin(action, data, t),
                "verify" => return self.verify(field(data, "code")?, t, data["restore"] == true),
                "cancel" => {
                    self.challenge = None;
                    return Ok(Value::Null);
                }
                _ => return Err(LOCKED.into()),
            }
        }
        let session = self.session.as_mut().ok_or(LOCKED)?;
        if data["token"].as_str() != Some(&session.token) {
            return Err(LOCKED.into());
        }
        if !matches!(action, "auto_backup" | "trash_list") {
            session.active = t;
        }
        match action {
            "ai_activity" => return usage::summary(&self.db, session, t),
            "change_password" | "delete_account" => {
                return self.change_password(data, t, action == "delete_account")
            }
            "legacy_authorize" => {
                recovery::confirm_owner()?;
                session.legacy_until = now() + 600;
                return Ok(Value::Null);
            }
            "legacy_end" => {
                session.legacy_until = 0;
                return Ok(Value::Null);
            }
            "legacy" => return recovery::legacy(&mut self.db, session, data, t),
            "mail_config" | "mail_remove" | "mail_settings" | "mail_history"
            | "reminder_review" => return mail::manage(&self.db, session, action, data),
            "connections" => return links::manage(&self.db, session, data, t),
            "firm" => return firm::manage(&mut self.db, session, data, t),
            "backup_status" => return backup::summary(&self.db, session),
            "auto_backup" => return backup::automatic(&self.db, session, t),
            "check_local" | "restore_local" => {
                return backup::local(&self.db, session, data, action == "restore_local")
            }
            _ => {}
        }
        if action == "touch" {
            return Ok(Value::Null);
        }
        let space = match field(data, "space")? {
            "personal" => "personal",
            "demo" => "demo",
            "desk-demo" => "desk-demo",
            name @ ("chat-personal" | "chat-demo" | "chat-desk-demo" | "studio-personal"
            | "studio-demo" | "studio-desk-demo" | "moot-personal" | "moot-demo"
            | "moot-desk-demo" | "diary-personal" | "diary-demo" | "diary-desk-demo")
                if matches!(action, "list" | "save") =>
            {
                name
            }
            _ => return Err("Unknown space.".into()),
        };
        if matches!(action, "trash_case" | "recover_case" | "trash_list") {
            return trash::manage(&mut self.db, session, space, action, data, t);
        }
        if matches!(action, "working_save" | "working_list" | "working_delete") {
            return recovery::working(&self.db, session, action, space, data);
        }
        store(&mut self.db, session, action, space, data)
    }
    fn reject(&self, uid: &str, t: u64, message: &str) -> String {
        let result=self.db.query_row("UPDATE accounts SET
          until=CASE WHEN failed>=4 THEN ? ELSE 0 END, failed=CASE WHEN failed>=4 THEN 0 ELSE failed+1 END
          WHERE uid=? AND until<=? RETURNING until",params![t+900,uid,t],|r|r.get::<_,u64>(0));
        match result {
            Ok(0) => message.into(),
            Ok(_) => WAIT.into(),
            Err(_) => message.into(),
        }
    }
    fn begin(&mut self, action: &str, data: &Value, t: u64) -> Result<Value> {
        self.challenge = None;
        let email = address(field(data, "email")?)?;
        let uid = id(&email);
        let password = field(data, "password")?;
        validate_password(password)?;
        let row = self
            .db
            .query_row(
                "SELECT salt,wrapped,recovery,until FROM accounts WHERE uid=?",
                [&uid],
                |r| {
                    Ok((
                        r.get::<_, Vec<u8>>(0)?,
                        r.get::<_, Vec<u8>>(1)?,
                        r.get::<_, Vec<u8>>(2)?,
                        r.get::<_, u64>(3)?,
                    ))
                },
            )
            .optional()
            .map_err(err)?;
        if action == "signup" && row.is_some() {
            return Err("This email already has an account on this Mac. Sign in instead.".into());
        }
        if row.as_ref().is_some_and(|r| r.3 > t) {
            return Err(WAIT.into());
        }
        let mut result = json!({});
        let challenge = if action == "signin" {
            let Some((salt, wrapped, _, _)) = row else {
                derive(password, &bytes::<16>())?;
                return Err(INVALID.into());
            };
            let decoded = open(&derive(password, &salt)?, &format!("login/{uid}"), &wrapped)
                .map_err(|_| self.reject(&uid, t, INVALID))?;
            if decoded.len() != 52 {
                return Err(INTEGRITY.into());
            }
            let key = Zeroizing::new(decoded[..32].try_into().map_err(err)?);
            let otp = otp(decoded[32..].to_vec(), &email)?;
            Challenge {
                email,
                key,
                otp,
                issued: t,
                expires: t + 300,
                attempts: 0,
                enrollment: None,
                generation: salt,
            }
        } else {
            let (key, previous) = if action == "recover" {
                let msg = "Check your email and recovery key.";
                let Some((salt, _, saved, _)) = row else {
                    return Err(msg.into());
                };
                let raw = Zeroizing::new(
                    URL_SAFE_NO_PAD
                        .decode(field(data, "recovery")?.trim())
                        .unwrap_or_default(),
                );
                let recovery = Zeroizing::new(
                    raw.as_slice()
                        .try_into()
                        .map_err(|_| self.reject(&uid, t, msg))?,
                );
                let restored = open(&recovery, &format!("restore/{uid}"), &saved)
                    .map_err(|_| self.reject(&uid, t, msg))?;
                (
                    Zeroizing::new(restored.as_slice().try_into().map_err(err)?),
                    Some(salt),
                )
            } else {
                (Zeroizing::new(bytes::<32>()), None)
            };
            let otp = otp(bytes::<20>().to_vec(), &email)?;
            let salt = bytes::<16>();
            let mut combined = Zeroizing::new(key.to_vec());
            combined.extend_from_slice(&otp.secret);
            let wrapped = seal(
                &derive(password, &salt)?,
                &format!("login/{uid}"),
                &combined,
            )?;
            let backup = Zeroizing::new(bytes::<32>());
            let recovery = seal(&backup, &format!("restore/{uid}"), &*key)?;
            result = json!({"qr":otp.get_qr_base64().map_err(err)?,"manual":otp.get_secret_base32(),
                          "recovery":URL_SAFE_NO_PAD.encode(backup.as_slice())});
            Challenge {
                email,
                key,
                otp,
                issued: t,
                expires: t + 600,
                attempts: 0,
                generation: salt.to_vec(),
                enrollment: Some(Enrollment {
                    salt,
                    wrapped,
                    recovery,
                    previous,
                }),
            }
        };
        let deadline: Option<u64> = self
            .db
            .query_row(
                "SELECT deadline FROM account_deletions WHERE uid=?",
                [&uid],
                |r| r.get(0),
            )
            .optional()
            .map_err(err)?;
        if let Some(deadline) = deadline {
            result["deleteAt"] = json!(deadline * 1000);
        }
        result["expiresAt"] = json!(challenge.expires * 1000);
        self.challenge = Some(challenge);
        Ok(result)
    }
    fn verify(&mut self, code: &str, t: u64, restore: bool) -> Result<Value> {
        let mut c = self
            .challenge
            .take()
            .ok_or("Start again to get a new verification session.")?;
        let uid = id(&c.email);
        let hit = otp_step(&c.otp, code, t);
        let Some(counter) = hit else {
            let mut message =
                "Incorrect code. Check the time on your device and try again.".to_string();
            c.attempts += 1;
            if c.enrollment.is_none() {
                message = self.reject(&uid, t, &message)
            }
            if c.attempts < 5 && message != WAIT {
                self.challenge = Some(c)
            } else if message != WAIT {
                message = "Too many attempts. Go back and start again.".into()
            }
            return Err(message);
        };
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(err)?;
        let pending: Option<u64> = tx
            .query_row(
                "SELECT deadline FROM account_deletions WHERE uid=?",
                [&uid],
                |r| r.get(0),
            )
            .optional()
            .map_err(err)?;
        if let Some(deadline) = pending {
            if !restore || t >= deadline {
                return Err("Restart sign-in and confirm account restoration.".into());
            }
            tx.execute("DELETE FROM account_deletions WHERE uid=?", [&uid])
                .map_err(err)?;
        }
        let event = match c.enrollment.as_ref() {
            _ if pending.is_some() => "Account deletion cancelled",
            Some(e) if e.previous.is_some() => "Account recovered",
            Some(_) => "Account created",
            None => "Signed in",
        };
        if let Some(e) = c.enrollment {
            let changed=if let Some(old)=e.previous{
                tx.execute("UPDATE accounts SET salt=?,wrapped=?,recovery=?,last_step=?,failed=0,until=0
                    WHERE uid=? AND salt=? AND until<=?",params![e.salt,e.wrapped,e.recovery,counter,uid,old,t])
            }else{
                tx.execute("INSERT OR IGNORE INTO accounts(uid,salt,wrapped,recovery,last_step) VALUES(?,?,?,?,?)",
                    params![uid,e.salt,e.wrapped,e.recovery,counter])
            }.map_err(err)?;
            if changed != 1 {
                return Err("Account changed. Start sign-in again.".into());
            }
        } else {
            let updated = tx
                .execute(
                    "UPDATE accounts SET last_step=?,failed=0,until=0
                WHERE uid=? AND salt=? AND last_step<? AND until<=?",
                    params![counter, uid, c.generation, counter, t],
                )
                .map_err(err)?;
            if updated != 1 {
                self.challenge = Some(c);
                return Err("Wait for a fresh authenticator code or restart sign-in.".into());
            }
        }
        tx.commit().map_err(err)?;
        self.session = Some(Session {
            activity_gap: false,
            legacy_until: 0,
            email: c.email,
            uid,
            key: c.key,
            token: URL_SAFE_NO_PAD.encode(bytes::<32>()),
            started: t,
            active: t,
            generation: c.generation,
        });
        if let Some(s) = &self.session {
            backup::record(&self.db, s, event);
        }
        Ok(json!({"ok":true}))
    }
}

fn store(
    db: &mut Connection,
    s: &Session,
    action: &str,
    space: &str,
    data: &Value,
) -> Result<Value> {
    let uid = &s.uid;
    let key = &s.key;
    if action == "list" {
        let mut q = db
            .prepare("SELECT cid,sealed FROM records WHERE uid=? AND space=? ORDER BY cid")
            .map_err(err)?;
        let mut rows = q.query(params![uid, space]).map_err(err)?;
        let mut items = Vec::new();
        while let Some(row) = rows.next().map_err(err)? {
            let cid: String = row.get(0).map_err(err)?;
            let raw: Vec<u8> = row.get(1).map_err(err)?;
            let bytes = open(key, &format!("case/{uid}/{space}/{cid}"), &raw)?;
            let mut item = serde_json::from_slice::<Value>(&bytes).map_err(err)?;
            if space == "personal" {
                backup::normalize_restored(&mut item);
            }
            items.push(item);
        }
        return Ok(Value::Array(items));
    }
    if action == "file" {
        let cid = checked_id(field(data, "cid")?)?;
        let fid = checked_id(field(data, "fid")?)?;
        let raw = db
            .query_row(
                "SELECT sealed FROM documents WHERE uid=? AND space=? AND cid=? AND fid=?",
                params![uid, space, cid, fid],
                |r| r.get::<_, Vec<u8>>(0),
            )
            .optional()
            .map_err(err)?;
        return match raw {
            Some(blob) => Ok(Value::String(STANDARD.encode(
                open(key, &format!("file/{uid}/{space}/{cid}/{fid}"), &blob)?.as_slice(),
            ))),
            None => Ok(Value::Null),
        };
    }
    if action != "save" {
        return Err("Unsupported operation.".into());
    }
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(err)?;
    write_case(&tx, s, space, data)?;
    if let Some(related) = data["linked"].as_array() {
        for record in related {
            write_case(
                &tx,
                s,
                space,
                &json!({"record":record,"additions":[],"removals":[]}),
            )?;
        }
    }
    tx.commit().map_err(err)?;
    Ok(Value::Null)
}
fn write_case(tx: &Connection, s: &Session, space: &str, data: &Value) -> Result<()> {
    let uid = &s.uid;
    let key = &s.key;
    let mut record = data["record"].clone();
    backup::validate_register(&record)?;
    let cid = checked_id(field(&record, "id")?)?.to_string();
    let context = format!("case/{uid}/{space}/{cid}");
    let prev = tx
        .query_row(
            "SELECT sealed FROM records WHERE uid=? AND space=? AND cid=?",
            params![uid, space, cid],
            |r| r.get::<_, Vec<u8>>(0),
        )
        .optional()
        .map_err(err)?;
    if prev.is_none()
        && tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM records WHERE uid=? AND space=? AND cid=?)",
                params![uid, format!("trash-{space}"), cid],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
    {
        return Err(STALE.into());
    }
    let revision = match prev {
        None if record.get("revision").is_none() => {
            requests::changes(&Value::Null, &record, &s.email, space, data)?;
            0
        }
        Some(raw) => {
            let old: Value = serde_json::from_slice(&open(key, &context, &raw)?).map_err(err)?;
            if old["revision"] != record["revision"] {
                return Err(STALE.into());
            }
            if old["archived"] == true && record["archived"] != false {
                return Err("Restore this case before editing.".into());
            }
            requests::changes(&old, &record, &s.email, space, data)?;
            old["revision"].as_u64().ok_or(STALE)?
        }
        _ => return Err(STALE.into()),
    };
    record["revision"] = json!(revision + 1);
    record["updated"] = json!(SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64);
    let blob = seal(key, &context, &serde_json::to_vec(&record).map_err(err)?)?;
    tx.execute(
        "INSERT INTO records(uid,space,cid,sealed) VALUES(?,?,?,?)
        ON CONFLICT(uid,space,cid) DO UPDATE SET sealed=excluded.sealed",
        params![uid, space, cid, blob],
    )
    .map_err(err)?;
    for addition in data["additions"].as_array().ok_or("Invalid attachments.")? {
        let fid = checked_id(field(addition, "id")?)?;
        let raw = STANDARD.decode(field(addition, "body")?).map_err(err)?;
        if raw.is_empty() || raw.len() > MAX_FILE {
            return Err("Choose a file up to 25 MB.".into());
        }
        let bytes = seal(key, &format!("file/{uid}/{space}/{cid}/{fid}"), &raw)?;
        tx.execute(
            "INSERT INTO documents(uid,space,cid,fid,sealed) VALUES(?,?,?,?,?)",
            params![uid, space, cid, fid, bytes],
        )
        .map_err(err)?;
    }
    for removal in data["removals"].as_array().ok_or("Invalid attachments.")? {
        let fid = checked_id(removal.as_str().ok_or("Invalid file.")?)?;
        tx.execute(
            "DELETE FROM documents WHERE uid=? AND space=? AND cid=? AND fid=?",
            params![uid, space, cid, fid],
        )
        .map_err(err)?;
    }
    if let Some(slot) = data["completed"].as_str() {
        recovery::clear(tx, s, space, &cid, checked_id(slot)?)?;
    }
    if space == "personal" {
        backup::record(
            tx,
            s,
            if revision == 0 {
                "Case created"
            } else {
                "Case updated"
            },
        );
    }
    Ok(())
}

pub type Managed = std::sync::Arc<Vault>;

#[tauri::command]
pub async fn account(
    vault: tauri::State<'_, Managed>,
    action: String,
    mut data: Value,
) -> Result<Value> {
    use zeroize::Zeroize;
    let vault = vault.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let response = vault.call(&action, &data);
        for key in [
            "password",
            "next",
            "recovery",
            "code",
            "token",
            "apiKey",
            "invite",
            "accessToken",
        ] {
            if let Some(Value::String(text)) = data.get_mut(key) {
                text.zeroize()
            }
        }
        response
    })
    .await
    .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    include!("vault/phase9_tests.rs");
    include!("vault/usage_tests.rs");
    const T: u64 = 1800000000;
    fn fixture() -> Vault {
        Vault::new(Connection::open_in_memory().unwrap()).unwrap()
    }
    fn user(name: &str) -> Value {
        json!({"email":format!("{name}@example.test"),"password":"fictional passphrase"})
    }
    fn finish(st: &mut State, t: u64) -> String {
        let code = st.challenge.as_ref().unwrap().otp.generate(t);
        st.dispatch("verify", &json!({"code":code}), t).unwrap();
        st.session.as_ref().unwrap().token.clone()
    }
    fn signup(st: &mut State, name: &str) -> String {
        st.dispatch("signup", &user(name), T).unwrap();
        finish(st, T)
    }
    #[test]
    fn ai_policy_reads_current_encrypted_case() {
        let v = fixture();
        let mut st = v.0.lock().unwrap();
        let token = signup(&mut st, "caseowner");
        let mut save = doc(&token);
        let scope = json!({"kind":"case","space":"personal","cid":"one"});
        assert!(st.authorize_ai(&scope).is_err());
        st.dispatch("save", &save, T).unwrap();
        assert_eq!(st.authorize_ai(&scope).unwrap(), token);
        save["record"]["aiDisabled"] = json!(true);
        save["record"]["revision"] = json!(1);
        save["additions"] = json!([]);
        st.dispatch("save", &save, T).unwrap();
        assert!(st.authorize_ai(&scope).is_err());
        assert!(st
            .authorize_ai(&json!({"kind":"general","cid":"one"}))
            .is_err());
        assert!(st.authorize_ai(&json!({"kind":"general"})).is_ok());
        assert_eq!(
            st.dispatch("list", &save, T).unwrap()[0]["aiDisabled"],
            true
        );
    }
    fn doc(token: &str) -> Value {
        json!({"token":token,"space":"personal","record":{"id":"one","title":"private case name","archived":false},
          "additions":[{"id":"a","body":STANDARD.encode("private document bytes")}],"removals":[],"cid":"one","fid":"a"})
    }
    #[cfg(unix)]
    #[test]
    fn private_vault_paths_and_permissions() {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("vault");
        let link = dir.path().join("linked");
        fs::create_dir(&root).unwrap();
        symlink(&root, &link).unwrap();
        assert!(Vault::init(&link).is_err());
        let db = root.join("accounts.sqlite3");
        let other = dir.path().join("unrelated");
        fs::write(&other, b"unchanged").unwrap();
        symlink(&other, &db).unwrap();
        assert!(Vault::init(&root).is_err());
        assert_eq!(fs::read(&other).unwrap(), b"unchanged");
        fs::remove_file(&db).unwrap();
        let _vault = Vault::init(&root).unwrap();
        assert_eq!(root.metadata().unwrap().permissions().mode() & 0o777, 0o700);
        assert_eq!(db.metadata().unwrap().permissions().mode() & 0o777, 0o600);
    }

    #[test]
    fn document_save_requires_the_original_live_session() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("vault");
        let vault = Vault::init(&root).unwrap();
        let dest = dir.path().join("draft.txt");
        let login = |name| {
            let mut st = vault.0.lock().unwrap();
            let t = now();
            st.dispatch("signup", &user(name), t).unwrap();
            finish(&mut st, t)
        };
        assert!(vault.export_session().is_err());
        let token = login("alice");
        assert_eq!(vault.export_session().unwrap(), token);
        assert!(vault
            .publish_document(&token, &root.join("draft.txt"), b"private")
            .is_err());
        vault.publish_document(&token, &dest, b"first").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(dest.metadata().unwrap().permissions().mode() & 0o077, 0);
        }
        vault.call("logout", &Value::Null).unwrap();
        assert!(vault
            .publish_document(&token, &dest, b"signed out")
            .is_err());
        let other = login("bob");
        assert!(vault
            .publish_document(&token, &dest, b"old session")
            .is_err());
        vault.0.lock().unwrap().session.as_mut().unwrap().active = now() - IDLE;
        assert!(vault.publish_document(&other, &dest, b"expired").is_err());
        assert_eq!(fs::read(dest).unwrap(), b"first");
    }

    #[test]
    fn credential_rotation_revokes_other_windows_and_preserves_history() {
        let dir = tempfile::tempdir().unwrap();
        let first = Vault::init(dir.path()).unwrap();
        let second = Vault::init(dir.path()).unwrap();
        let mut a = first.0.lock().unwrap();
        let mut b = second.0.lock().unwrap();
        let old = doc(&signup(&mut a, "alice"));
        a.dispatch("save", &old, T).unwrap();
        b.dispatch("signin", &user("alice"), T + 60).unwrap();
        let fresh = b.challenge.as_ref().unwrap().otp.generate(T + 120);
        let mut change = user("alice");
        change["token"] = json!(finish(&mut b, T + 60));
        change["next"] = json!("replacement passphrase");
        change["code"] = json!(fresh);
        b.dispatch("change_password", &change, T + 120).unwrap();
        assert_eq!(a.dispatch("list", &old, T + 121).unwrap_err(), LOCKED);
        assert!(a.session.is_none());
        let events = b.dispatch("backup_status", &change, T + 122).unwrap();
        assert_eq!(events["events"][0]["event"], "Password changed");
        assert_eq!(b.dispatch("list", &old, T + 123).unwrap_err(), LOCKED);
        assert_eq!(
            b.dispatch("list", &doc(change["token"].as_str().unwrap()), T + 124)
                .unwrap()[0]["title"],
            "private case name"
        );
    }

    #[test]
    fn cancelled_setup_and_recovery_do_not_replace_credentials() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        st.dispatch("signup", &user("alice"), T).unwrap();
        st.dispatch("cancel", &Value::Null, T).unwrap();
        assert_eq!(
            st.dispatch("status", &Value::Null, T).unwrap()["registered"],
            false
        );
        let setup = st.dispatch("signup", &user("alice"), T).unwrap();
        finish(&mut st, T);
        st.dispatch("logout", &Value::Null, T).unwrap();
        let mut reset = user("alice");
        reset["password"] = json!("new recovery password");
        reset["recovery"] = setup["recovery"].clone();
        st.dispatch("recover", &reset, T + 1).unwrap();
        st.dispatch("cancel", &Value::Null, T + 2).unwrap();
        st.dispatch("recover", &reset, T + 3).unwrap();
        let status = st.dispatch("status", &Value::Null, T + 603).unwrap();
        assert_eq!(status["verificationPending"], false);
        assert!(st.dispatch("signin", &reset, T + 604).is_err());
        st.dispatch("signin", &user("alice"), T + 605).unwrap();
        finish(&mut st, T + 605);
    }

    #[test]
    fn enrollment_requires_code_and_session_expires() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        assert!(st
            .dispatch("signup", &json!({"email":"abc","password":"short"}), T)
            .is_err());
        assert!(st.dispatch("list", &doc(""), T).is_err());
        st.dispatch("signup", &user("Alice"), T).unwrap();
        assert!(st.dispatch("verify", &json!({"code":"000"}), T).is_err());
        assert_eq!(
            st.dispatch("status", &Value::Null, T).unwrap()["registered"],
            false
        );
        assert!(st
            .dispatch("verify", &json!({"code":"000"}), T + 601)
            .is_err());
        assert!(st.challenge.is_none());
        let token = signup(&mut st, "Alice");
        assert!(st.dispatch("touch", &doc("bad"), T + 20).is_err());
        st.dispatch("touch", &doc(&token), T + 30).unwrap();
        assert!(st.dispatch("list", &doc(&token), T + 30 + IDLE).is_err());
        assert!(st.dispatch("signup", &user("alice"), T + 2000).is_err());
    }
    #[test]
    fn verification_deadlines_and_clock_rollback() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let setup = st.dispatch("signup", &user("alice"), T).unwrap();
        assert_eq!(setup["expiresAt"], (T + 600) * 1000);
        let code = st.challenge.as_ref().unwrap().otp.generate(T + 600);
        let status = st.dispatch("status", &Value::Null, T + 599).unwrap();
        assert_eq!(status["verificationPending"], true);
        assert!(st
            .dispatch("verify", &json!({"code":code}), T + 600)
            .is_err());
        let status = st.dispatch("status", &Value::Null, T + 600).unwrap();
        assert_eq!(status["verificationPending"], false);
        assert_eq!(status["registered"], false);

        signup(&mut st, "alice");
        st.dispatch("logout", &Value::Null, T).unwrap();
        let login = st.dispatch("signin", &user("alice"), T + 60).unwrap();
        assert_eq!(login["expiresAt"], (T + 360) * 1000);
        let code = st.challenge.as_ref().unwrap().otp.generate(T + 360);
        assert!(st
            .dispatch("verify", &json!({"code":code}), T + 360)
            .is_err());
        assert!(st.session.is_none());
        st.dispatch("signin", &user("alice"), T + 400).unwrap();
        let status = st.dispatch("status", &Value::Null, T + 399).unwrap();
        assert_eq!(status["verificationPending"], false);
        assert!(st.session.is_none());
    }
    #[test]
    fn background_checks_do_not_extend_idle_or_absolute_session_limits() {
        let dir = tempfile::tempdir().unwrap();
        let vault = Vault::init(dir.path()).unwrap();
        let mut st = vault.0.lock().unwrap();
        let token = signup(&mut st, "alice");
        let item = doc(&token);
        st.dispatch("auto_backup", &item, T + IDLE - 2).unwrap();
        let status = st.dispatch("status", &Value::Null, T + IDLE - 1).unwrap();
        assert_eq!(status["token"], token);
        assert!(st.dispatch("list", &item, T + IDLE).is_err());
        assert!(st.session.is_none());

        let start = T + IDLE + 60;
        st.dispatch("signin", &user("alice"), start).unwrap();
        let new = doc(&finish(&mut st, start));
        let history = st.dispatch("backup_status", &new, start).unwrap();
        assert_eq!(history["events"][1]["event"], "Session expired");
        for elapsed in (0..LIMIT).step_by((IDLE / 2) as usize) {
            st.dispatch("touch", &new, start + elapsed).unwrap();
        }
        st.dispatch("list", &new, start + LIMIT - 1).unwrap();
        assert!(st.dispatch("touch", &new, start + LIMIT).is_err());
        assert!(st.session.is_none());
    }
    #[test]
    fn lockout_survives_restart_and_leaves_other_accounts_available() {
        let dir = tempfile::tempdir().unwrap();
        let mut reset = user("alice");
        {
            let vault = Vault::init(dir.path()).unwrap();
            let mut st = vault.0.lock().unwrap();
            let setup = st.dispatch("signup", &user("alice"), T).unwrap();
            reset["recovery"] = setup["recovery"].clone();
            finish(&mut st, T);
            st.dispatch("logout", &Value::Null, T).unwrap();
            st.dispatch("signin", &user("alice"), T + 30).unwrap();
            for _ in 0..5 {
                assert!(st
                    .dispatch("verify", &json!({"code":"invalid"}), T + 30)
                    .is_err());
            }
            assert!(st.challenge.is_none());
        }
        let vault = Vault::init(dir.path()).unwrap();
        let mut st = vault.0.lock().unwrap();
        assert_eq!(
            st.dispatch("signin", &user("alice"), T + 31).unwrap_err(),
            WAIT
        );
        assert_eq!(st.dispatch("recover", &reset, T + 31).unwrap_err(), WAIT);
        st.dispatch("signup", &user("bob"), T + 32).unwrap();
        finish(&mut st, T + 32);
        st.dispatch("logout", &Value::Null, T + 33).unwrap();
        assert_eq!(
            st.dispatch("signin", &user("alice"), T + 929).unwrap_err(),
            WAIT
        );
        st.dispatch("signin", &user("alice"), T + 930).unwrap();
        finish(&mut st, T + 930);
    }
    #[test]
    fn login_replay_and_rate_limit() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let old = signup(&mut st, "alice");
        st.dispatch("logout", &Value::Null, T).unwrap();
        let mut wrong = user("alice");
        wrong["password"] = json!("different password");
        for _ in 0..4 {
            assert_eq!(st.dispatch("signin", &wrong, T).unwrap_err(), INVALID);
        }
        st.dispatch("signin", &user("alice"), T).unwrap();
        assert_eq!(
            st.dispatch("verify", &json!({"code":"000"}), T)
                .unwrap_err(),
            WAIT
        );
        assert_eq!(
            st.dispatch("signin", &user("alice"), T + 899).unwrap_err(),
            WAIT
        );
        st.dispatch("signin", &user("ALICE"), T + 901).unwrap();
        let code = st.challenge.as_ref().unwrap().otp.generate(T + 901);
        finish(&mut st, T + 901);
        st.dispatch("logout", &Value::Null, T + 902).unwrap();
        st.dispatch("signin", &user("alice"), T + 903).unwrap();
        assert!(st
            .dispatch("verify", &json!({"code":code}), T + 903)
            .is_err());
        let new = finish(&mut st, T + 940);
        assert_ne!(new, old);
        assert!(st.dispatch("list", &doc(&old), T + 940).is_err());
    }
    #[test]
    fn password_change_requires_fresh_code_and_preserves_records() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        st.dispatch("signup", &user("alice"), T).unwrap();
        let auth = &st.challenge.as_ref().unwrap().otp;
        let old = auth.generate(T);
        let fresh = auth.generate(T + 60);
        let token = finish(&mut st, T);
        st.dispatch("save", &doc(&token), T).unwrap();
        let mut change = user("alice");
        change["token"] = json!(token);
        change["code"] = json!(old);
        change["next"] = json!("a new passphrase");
        assert!(st.dispatch("change_password", &change, T).is_err());
        change["code"] = json!(fresh);
        st.dispatch("change_password", &change, T + 60).unwrap();
        st.dispatch("logout", &Value::Null, T + 61).unwrap();
        assert!(st.dispatch("signin", &user("alice"), T + 90).is_err());
        change["password"] = change["next"].clone();
        st.dispatch("signin", &change, T + 90).unwrap();
        let new = finish(&mut st, T + 90);
        assert_eq!(
            st.dispatch("list", &doc(&new), T + 90).unwrap()[0]["title"],
            "private case name"
        );
    }
    #[test]
    fn deleted_case_moves_files_and_drafts_and_rejects_stale_writes() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let mut item = doc(&signup(&mut st, "first"));
        st.dispatch("save", &item, T).unwrap();
        item["slot"] = json!("slot");
        item["title"] = json!("Draft");
        item["text"] = json!("unsaved");
        st.dispatch("working_save", &item, T).unwrap();
        item["revision"] = json!(1);
        assert!(st.dispatch("trash_case", &item, T).is_err());
        item["confirmed"] = json!(true);
        item["revision"] = json!(2);
        assert!(st.dispatch("trash_case", &item, T).is_err());
        item["revision"] = json!(1);
        st.dispatch("trash_case", &item, T).unwrap();
        assert_eq!(st.dispatch("list", &item, T).unwrap(), json!([]));
        assert_eq!(st.dispatch("working_list", &item, T).unwrap(), json!([]));
        assert_eq!(st.dispatch("file", &item, T).unwrap(), Value::Null);
        assert!(st.dispatch("save", &item, T).is_err());
        let list = st.dispatch("trash_list", &item, T).unwrap();
        assert_eq!(list[0]["expiresAt"], (T + 30 * 86400) * 1000);
        assert!(st.dispatch("recover_case", &item, T).is_err());
        item["revision"] = list[0]["revision"].clone();
        item["space"] = json!("demo");
        assert_eq!(st.dispatch("trash_list", &item, T).unwrap(), json!([]));
        item["space"] = json!("personal");
        st.dispatch("recover_case", &item, T).unwrap();
        assert_eq!(st.dispatch("list", &item, T).unwrap()[0]["revision"], 3);
        assert_eq!(
            st.dispatch("working_list", &item, T).unwrap()[0]["text"],
            "unsaved"
        );
        assert_eq!(
            st.dispatch("file", &item, T).unwrap(),
            item["additions"][0]["body"]
        );
        assert!(st.dispatch("recover_case", &item, T).is_err());
    }
    #[test]
    fn trash_expiry_is_scoped_and_final_at_day_thirty() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let mut item = doc(&signup(&mut st, "first"));
        st.dispatch("save", &item, T).unwrap();
        item["confirmed"] = json!(true);
        item["revision"] = json!(1);
        st.dispatch("trash_case", &item, T).unwrap();
        st.dispatch("logout", &Value::Null, T).unwrap();
        item["token"] = json!(signup(&mut st, "second"));
        assert_eq!(st.dispatch("trash_list", &item, T).unwrap(), json!([]));
        st.dispatch("save", &item, T).unwrap();
        st.dispatch("logout", &Value::Null, T).unwrap();
        let end = T + 30 * 86400;
        st.dispatch("signin", &user("first"), end - 1).unwrap();
        item["token"] = json!(finish(&mut st, end - 1));
        assert_eq!(
            st.dispatch("trash_list", &item, end - 1)
                .unwrap()
                .as_array()
                .unwrap()
                .len(),
            1
        );
        item["revision"] = json!(2);
        assert!(st.dispatch("recover_case", &item, end).is_err());
        assert_eq!(st.dispatch("trash_list", &item, end).unwrap(), json!([]));
        assert_eq!(
            st.db
                .query_row("SELECT count(*) FROM documents", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            1
        );
        assert_eq!(
            st.db
                .query_row("SELECT count(*) FROM records", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            1
        );
    }
    #[test]
    fn drafting_library_is_isolated_and_rejects_stale_saves() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let mut data = doc(&signup(&mut st, "alice"));
        data["space"] = json!("studio-personal");
        data["additions"] = json!([]);
        data["record"] = json!({"id":"draft-library","archived":false,
           "items":[{"kind":"clause","text":"Fictional library clause"}]});
        st.dispatch("save", &data, T).unwrap();
        assert_eq!(st.dispatch("save", &data, T).unwrap_err(), STALE);
        assert_eq!(
            st.dispatch("list", &data, T).unwrap()[0]["items"][0]["text"],
            "Fictional library clause"
        );
        assert!(st.dispatch("trash_case", &data, T).is_err());
        for space in [
            "personal",
            "studio-demo",
            "studio-desk-demo",
            "chat-personal",
        ] {
            data["space"] = json!(space);
            assert_eq!(st.dispatch("list", &data, T).unwrap(), json!([]))
        }
        st.dispatch("logout", &Value::Null, T).unwrap();
        data["token"] = json!(signup(&mut st, "other"));
        data["space"] = json!("studio-personal");
        assert_eq!(st.dispatch("list", &data, T).unwrap(), json!([]))
    }
    #[test]
    fn moot_files_are_distinct_from_all_case_and_demo_data() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let mut data = doc(&signup(&mut st, "speaker"));
        data["space"] = json!("moot-personal");
        data["additions"] = json!([]);
        data["record"] = json!({"id":"moot-files","archived":false,
           "items":[{"title":"Simulation","rounds":[]}]});
        st.dispatch("save", &data, T).unwrap();
        assert_eq!(st.dispatch("save", &data, T).unwrap_err(), STALE);
        assert_eq!(
            st.dispatch("list", &data, T).unwrap()[0]["items"][0]["title"],
            "Simulation"
        );
        for space in [
            "personal",
            "moot-demo",
            "moot-desk-demo",
            "studio-personal",
            "chat-personal",
        ] {
            data["space"] = json!(space);
            assert_eq!(st.dispatch("list", &data, T).unwrap(), json!([]))
        }
        st.dispatch("logout", &Value::Null, T).unwrap();
        data["token"] = json!(signup(&mut st, "another"));
        data["space"] = json!("moot-personal");
        assert_eq!(st.dispatch("list", &data, T).unwrap(), json!([]))
    }
    #[test]
    fn diary_settings_are_scoped_and_revision_checked() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let mut data = doc(&signup(&mut st, "diary"));
        data["space"] = json!("diary-personal");
        data["additions"] = json!([]);
        data["record"] = json!({"id":"diary-alerts","archived":false,"timing":{"morning":"08:15"}});
        st.dispatch("save", &data, T).unwrap();
        assert_eq!(st.dispatch("save", &data, T).unwrap_err(), STALE);
        assert_eq!(
            st.dispatch("list", &data, T).unwrap()[0]["timing"]["morning"],
            "08:15"
        );
        for space in ["personal", "diary-demo", "diary-desk-demo", "moot-personal"] {
            data["space"] = json!(space);
            assert_eq!(st.dispatch("list", &data, T).unwrap(), json!([]));
        }
        st.dispatch("logout", &Value::Null, T).unwrap();
        data["token"] = json!(signup(&mut st, "other"));
        data["space"] = json!("diary-personal");
        assert_eq!(st.dispatch("list", &data, T).unwrap(), json!([]));
    }
    #[test]
    fn general_conversations_are_account_and_space_scoped() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let mut data = doc(&signup(&mut st, "alice"));
        data["space"] = json!("chat-personal");
        data["additions"] = json!([]);
        data["record"] = json!({"id":"general-conversations","archived":false,
           "chat":[{"question":"Test","answer":"Answer","thread":"evidence"}]});
        assert!(st.dispatch("save", &data, T).is_err());
        data["record"]["threads"] = json!([{"id":"evidence","title":"Evidence"}]);
        st.dispatch("save", &data, T).unwrap();
        assert_eq!(
            st.dispatch("list", &data, T).unwrap()[0]["chat"][0]["answer"],
            "Answer"
        );
        for space in ["personal", "chat-demo", "chat-desk-demo"] {
            data["space"] = json!(space);
            assert_eq!(st.dispatch("list", &data, T).unwrap(), json!([]))
        }
        st.dispatch("logout", &Value::Null, T).unwrap();
        data["token"] = json!(signup(&mut st, "other"));
        data["space"] = json!("chat-personal");
        assert_eq!(st.dispatch("list", &data, T).unwrap(), json!([]))
    }
    #[test]
    fn hearing_batch_rolls_back_on_stale_linked_case() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let mut data = doc(&signup(&mut st, "alice"));
        data["linked"] = json!([{"id":"two","title":"Second","archived":false}]);
        st.dispatch("save", &data, T).unwrap();
        let before = st.dispatch("list", &data, T).unwrap();
        data["additions"] = json!([]);
        data["record"]["revision"] = json!(1);
        data["linked"][0]["revision"] = json!(2);
        let updated = json!({"hearings":[{"id":"h","title":"Adjourned","date":"2028-02-29","itemNumber":"12A"}]});
        data["record"]["docs"] = json!([]);
        data["linked"][0]["docs"] = json!([]);
        data["record"]["register"] = updated.clone();
        data["linked"][0]["register"] = updated;
        assert_eq!(st.dispatch("save", &data, T).unwrap_err(), STALE);
        assert_eq!(st.dispatch("list", &data, T).unwrap(), before);
        data["linked"][0]["revision"] = json!(1);
        st.dispatch("save", &data, T).unwrap();
        let after = st.dispatch("list", &data, T).unwrap();
        assert_eq!(after.as_array().unwrap().len(), 2);
        for record in after.as_array().unwrap() {
            assert_eq!(record["revision"], 2);
            assert_eq!(record["register"]["hearings"][0]["itemNumber"], "12A");
        }
    }
    #[test]
    fn isolated_records_and_atomic_edits() {
        let vault = fixture();
        let mut st = vault.0.lock().unwrap();
        let mut item = doc(&signup(&mut st, "alice"));
        st.dispatch("save", &item, T).unwrap();
        assert_eq!(st.dispatch("save", &item, T).unwrap_err(), STALE);
        item["record"]["revision"] = json!(1);
        item["record"]["title"] = json!("unsaved edit");
        item["additions"][0]["body"] = json!("invalid");
        assert!(st.dispatch("save", &item, T).is_err());
        assert_eq!(
            st.dispatch("list", &item, T).unwrap()[0]["title"],
            "private case name"
        );
        item["space"] = json!("demo");
        assert_eq!(st.dispatch("list", &item, T).unwrap(), json!([]));
        assert_eq!(st.dispatch("file", &item, T).unwrap(), Value::Null);
        st.dispatch("logout", &Value::Null, T).unwrap();
        let other = doc(&signup(&mut st, "bob"));
        assert_eq!(st.dispatch("list", &other, T).unwrap(), json!([]));
        assert_eq!(st.dispatch("file", &other, T).unwrap(), Value::Null);
        st.dispatch("save", &other, T).unwrap();
        st.db
            .execute("UPDATE documents SET sealed=zeroblob(70)", [])
            .unwrap();
        assert_eq!(st.dispatch("file", &other, T).unwrap_err(), INTEGRITY);
    }
    #[test]
    fn encrypted_reopen_and_recovery_rotation() {
        let folder = std::env::temp_dir().join(format!(
            "juriva-test-{}",
            URL_SAFE_NO_PAD.encode(bytes::<12>())
        ));
        let recovery = {
            let vault = Vault::init(&folder).unwrap();
            let mut st = vault.0.lock().unwrap();
            let setup = st.dispatch("signup", &user("alice"), T).unwrap();
            let item = doc(&finish(&mut st, T));
            st.dispatch("save", &item, T).unwrap();
            setup
        };
        let disk = fs::read(folder.join("accounts.sqlite3")).unwrap();
        for secret in [
            "private case name",
            "private document bytes",
            "fictional passphrase",
            "alice@example.test",
            recovery["recovery"].as_str().unwrap(),
            recovery["manual"].as_str().unwrap(),
        ] {
            assert!(!disk.windows(secret.len()).any(|w| w == secret.as_bytes()));
        }
        {
            let vault = Vault::init(&folder).unwrap();
            let mut st = vault.0.lock().unwrap();
            let reset = json!({"email":"alice@example.test","password":"replacement password","recovery":recovery["recovery"]});
            let new = st.dispatch("recover", &reset, T + 50).unwrap();
            assert_ne!(new["manual"], recovery["manual"]);
            let item = doc(&finish(&mut st, T + 50));
            assert_eq!(
                st.dispatch("list", &item, T + 51).unwrap()[0]["title"],
                "private case name"
            );
            assert_eq!(
                st.dispatch("file", &item, T + 51).unwrap(),
                item["additions"][0]["body"]
            );
            st.dispatch("logout", &Value::Null, T + 52).unwrap();
            assert!(st.dispatch("recover", &reset, T + 52).is_err());
            assert!(st.dispatch("signin", &user("alice"), T + 52).is_err());
            st.dispatch("signin", &reset, T + 90).unwrap();
            finish(&mut st, T + 90);
        }
        fs::remove_file(folder.join("accounts.sqlite3")).unwrap();
        fs::remove_dir(folder).unwrap();
    }
}
