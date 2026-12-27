use crate::vault::Managed;
use serde_json::Value;
use sha2::{Digest, Sha256};

fn valid(id: &str, op: &str, language: &str) -> bool {
    id.len() == 36
        && id.bytes().all(|ch| ch.is_ascii_hexdigit() || ch == b'-')
        && matches!(op, "start" | "poll" | "finish" | "cancel")
        && matches!(language, "en-IN" | "en-US" | "en-GB" | "hi-IN")
}

#[tauri::command]
pub async fn voice_capture(
    vault: tauri::State<'_, Managed>,
    id: String,
    op: String,
    language: String,
) -> Result<Value, String> {
    if !valid(&id, &op, &language) {
        return Err("Invalid voice request.".into());
    }
    let session = vault.export_session()?;
    let key = format!("{:x}", Sha256::digest(format!("{session}/{id}")));
    #[cfg(target_os = "macos")]
    {
        let reply = tauri::async_runtime::spawn_blocking(move || capture(&key, &op, &language))
            .await
            .map_err(|_| "Speech unavailable.")??;
        if vault.export_session()? != session {
            return Err("Voice session ended.".into());
        }
        Ok(reply)
    }
    #[cfg(not(target_os = "macos"))]
    Err("Use typed commands on this device.".into())
}

#[cfg(target_os = "macos")]
fn capture(key: &str, op: &str, language: &str) -> Result<Value, String> {
    use std::ffi::{c_char, CStr, CString};
    extern "C" {
        fn juriva_voice(
            key: *const c_char,
            op: *const c_char,
            language: *const c_char,
        ) -> *mut c_char;
        fn free(ptr: *mut std::ffi::c_void);
    }
    let strings = [key, op, language].map(|x| CString::new(x).expect("validated voice fields"));
    let reply = unsafe {
        juriva_voice(
            strings[0].as_ptr(),
            strings[1].as_ptr(),
            strings[2].as_ptr(),
        )
    };
    if reply.is_null() {
        return Err("Speech session unavailable. Try again in a few seconds.".into());
    }
    let result = unsafe { serde_json::from_slice(CStr::from_ptr(reply).to_bytes()) };
    unsafe { free(reply.cast()) };
    result.map_err(|_| "Speech result unavailable.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn microphone_commands_are_limited() {
        let id = "dddddddd-cccc-bbbb-aaaa-000000000000";
        assert!(valid(id, "start", "hi-IN"));
        assert!(valid(id, "finish", "en-IN"));
        assert!(!valid(id, "start", "auto"));
        assert!(!valid(id, "send", "en-US"));
        assert!(!valid("", "poll", "en-US"));
    }
}
