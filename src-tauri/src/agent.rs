//! Desktop transport. The desktop never receives a provider credential.
use serde_json::{json, Value};
use std::time::Duration;

const UNAVAILABLE: &str = "Juriva AI is unavailable. Your local tools still work.";
const DEFAULT_MODEL: &str = "openai/gpt-6.3-astra";

#[cfg(all(target_os = "macos", not(feature = "smoke-test")))]
static SERVICE: std::sync::OnceLock<std::path::PathBuf> = std::sync::OnceLock::new();

// Local owner builds use a separate, isolated interpreter. The child sends only
// its fresh socket path over stdout. It shuts down when the parent pipe closes.
#[cfg(all(target_os = "macos", not(feature = "smoke-test")))]
pub fn launch(app: &tauri::App) {
    use std::io::{BufRead, BufReader};
    use std::process::{Command, Stdio};
    use tauri::Manager;
    let Ok(resources) = app.path().resource_dir() else {
        return;
    };
    let folder = resources.join("service");
    #[cfg(debug_assertions)]
    let folder = if folder.is_dir() {
        folder
    } else {
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
    };
    if !folder.join("owner_server.py").is_file() {
        return;
    }
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let Ok(mut child) = Command::new("/usr/bin/python3")
            .args(["-I","-S","-B","-u","-c","import runpy, sys; sys.path.insert(0, sys.argv[1]); runpy.run_module('owner_server', run_name='__main__')"])
            .arg(folder)
            .env_remove("OPENAI_API_KEY")
            .env_remove("OPENROUTER_API_KEY")
            .env_remove("JURIVA_MODEL")
            .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null())
            .spawn() else { return };
        let Some(out) = child.stdout.take() else {
            return;
        };
        let _pipe = child.stdin.take();
        let mut buf = String::new();
        if BufReader::new(out).read_line(&mut buf).is_ok() && buf.trim().ends_with("/api.sock") {
            let _ = SERVICE.set(std::path::PathBuf::from(buf.trim()));
        }
        let _ = tx.send(());
        let _ = child.wait();
    });
    let _ = rx.recv_timeout(Duration::from_secs(2));
}

#[cfg(unix)]
fn socket() -> Result<std::path::PathBuf, String> {
    #[cfg(feature = "smoke-test")]
    return Ok(std::env::temp_dir().join("juriva-ai/service.sock"));
    #[cfg(all(target_os = "macos", not(feature = "smoke-test")))]
    return SERVICE.get().cloned().ok_or_else(|| UNAVAILABLE.into());
    #[cfg(all(not(target_os = "macos"), not(feature = "smoke-test")))]
    return Err(UNAVAILABLE.into());
}

async fn request(
    vault: &crate::vault::Vault,
    session: &str,
    path: &str,
    payload: Option<Value>,
) -> Result<Value, String> {
    if crate::vault::managed::configured() {
        return crate::vault::managed::online(
            vault,
            session,
            path,
            payload.unwrap_or_else(|| json!({})),
        )
        .await;
    }
    local_request(path, payload).await
}

#[cfg(not(unix))]
async fn local_request(_path: &str, _payload: Option<Value>) -> Result<Value, String> {
    Err(UNAVAILABLE.into())
}

#[cfg(unix)]
async fn local_request(path: &str, payload: Option<Value>) -> Result<Value, String> {
    let seconds = if payload.is_some() { 93 } else { 3 };
    let builder = reqwest::Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(seconds))
        .redirect(reqwest::redirect::Policy::none());
    #[cfg(unix)]
    let builder = builder.unix_socket(socket()?);

    let client = builder.build().map_err(|_| UNAVAILABLE)?;
    let url = format!("http://localhost/api/ai/{}", path);
    let req = match payload {
        Some(data) => client.post(url).json(&data),
        None => client.get(url),
    };
    let response = req.send().await.map_err(|_| UNAVAILABLE)?;
    if !response.status().is_success() {
        return Err(match response.status().as_u16() {
            429 => "Juriva AI is busy. Please try again shortly.",
            400 | 413 => "Check your request and selected material.",
            _ => UNAVAILABLE,
        }
        .into());
    }
    response
        .json()
        .await
        .map_err(|_| "Incomplete Juriva AI response.".into())
}

#[tauri::command]
pub async fn chat_status(vault: tauri::State<'_, crate::vault::Managed>) -> Result<Value, String> {
    let session = vault.export_session()?;
    let state = request(&vault, &session, "status", None)
        .await
        .unwrap_or(Value::Null);
    Ok(json!({"enabled":state["enabled"]==true,
           "model":state["model"].as_str().unwrap_or(DEFAULT_MODEL),
           "mac":cfg!(target_os="macos")}))
}

#[tauri::command]
pub async fn reviewed_chat(
    vault: tauri::State<'_, crate::vault::Managed>,
    question: String,
    context: String,
    scope: Value,
) -> Result<Value, String> {
    let session = vault.ai_session(&scope)?;
    if question.trim().is_empty()
        || question.chars().count() > 2000
        || context.chars().count() > 30000
    {
        return Err("Check the question and selected material.".into());
    }
    let data = request(
        &vault,
        &session,
        "chat",
        Some(json!({"question":question,"context":context})),
    )
    .await?;
    let answer = data["answer"]
        .as_str()
        .filter(|s| !s.trim().is_empty())
        .ok_or("No response. Please retry.")?;
    vault.record_activity(&session, "chat", &data)?;
    Ok(json!({"answer":answer,"model":data["model"].as_str().unwrap_or(DEFAULT_MODEL)}))
}

fn task_payload(stage: &str, task: &str, records: &str) -> Result<Value, String> {
    if !matches!(stage, "plan" | "write" | "digest")
        || task.trim().is_empty()
        || task.chars().count() > 2400
        || records.is_empty()
        || records.len() > 400000
    {
        return Err("Check the task and source length.".into());
    }
    Ok(json!({"stage":stage,"task":task,"records":records}))
}

#[tauri::command]
pub async fn agent_step(
    vault: tauri::State<'_, crate::vault::Managed>,
    stage: String,
    task: String,
    records: String,
    scope: Value,
) -> Result<Value, String> {
    let session = vault.ai_session(&scope)?;
    let mut result = request(
        &vault,
        &session,
        "agent",
        Some(task_payload(&stage, &task, &records)?),
    )
    .await?;
    let valid = match stage.as_str() {
        "plan" => result["ids"].is_array() && result["skill"].is_string(),
        "write" => result["body"].is_string() && result["title"].is_string(),
        "digest" => result["points"].is_array(),
        _ => false,
    };
    if !valid {
        return Err("Incomplete Juriva AI response.".into());
    }
    vault.record_activity(&session, &stage, &result)?;
    if let Some(obj) = result.as_object_mut() {
        obj.remove("_tokens");
    }
    Ok(result)
}

#[tauri::command]
pub async fn live_status(vault: tauri::State<'_, crate::vault::Managed>) -> Result<bool, String> {
    let session = vault.export_session()?;
    Ok(request(&vault, &session, "live-status", None)
        .await
        .is_ok_and(|r| r["enabled"] == true))
}

#[tauri::command]
pub async fn live_session(
    vault: tauri::State<'_, crate::vault::Managed>,
    sdp: String,
    consent: bool,
    scope: Value,
) -> Result<Value, String> {
    let session = vault.ai_session(&scope)?;
    if !consent
        || !sdp.starts_with("v=0")
        || sdp.len() > 65536
        || sdp.lines().any(|s| s.starts_with("m=video"))
    {
        return Err("Confirm audio access before connecting.".into());
    }
    let response = request(
        &vault,
        &session,
        "live",
        Some(json!({"sdp":sdp,"consent":true})),
    )
    .await?;
    if vault.export_session()? != session {
        return Err("Voice session expired.".into());
    }
    let answer = response["sdp"]
        .as_str()
        .filter(|s| s.starts_with("v=0") && s.len() <= 65536)
        .map(String::from)
        .ok_or("Invalid Live session answer.")?;
    vault.record_activity(&session, "live", &response)?;
    if crate::vault::managed::configured() {
        return Ok(json!({"sdp":answer,"call":response["call"]}));
    }
    Ok(json!(answer))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restricted_steps() {
        assert!(task_payload("send", "task", "[]").is_err());
        assert!(task_payload("plan", "task", "[]").is_ok());
        assert!(task_payload("write", &"x".repeat(2401), "[]").is_err());
    }
}
