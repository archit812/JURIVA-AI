use std::time::Duration;

const SC: &str = "https://indian-supreme-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/";
const HC: &str = "https://indian-high-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/";
const LIMIT: usize = 25 * 1024 * 1024;

// Accept only public archive keys. Neither a host nor a query string comes from the webview.
fn source(key: &str) -> Result<String, String> {
    let invalid = "Unknown court document.";
    if let Some(id) = key.strip_prefix("act:") {
        return catalogue()["acts"][id]["url"]
            .as_str()
            .map(String::from)
            .ok_or_else(|| invalid.into());
    }
    if let Some(id) = key.strip_prefix("material:") {
        return catalogue()["materials"][id]["url"]
            .as_str()
            .map(String::from)
            .ok_or_else(|| invalid.into());
    }
    if let Some(id) = key.strip_prefix("report:") {
        static REPORTS: std::sync::OnceLock<serde_json::Value> = std::sync::OnceLock::new();
        let reports = REPORTS.get_or_init(|| {
            serde_json::from_str(include_str!("../../app/law-reports.json"))
                .expect("Invalid Law Commission catalogue")
        });
        return reports[id]["url"]
            .as_str()
            .map(String::from)
            .ok_or_else(|| invalid.into());
    }
    let (prefix, file) = key.rsplit_once('/').ok_or(invalid)?;
    let stem = file.strip_suffix(".pdf").ok_or(invalid)?;
    if stem.is_empty()
        || stem.len() > 96
        || !stem
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
    {
        return Err(invalid.into());
    }
    if let Some(year) = prefix
        .strip_prefix("year=")
        .and_then(|s| s.strip_suffix("/english"))
    {
        if year.len() == 4
            && year.bytes().all(|b| b.is_ascii_digit())
            && ("1950"..="2026").contains(&year)
            && stem.ends_with("_EN")
        {
            return Ok(format!("{SC}{key}"));
        }
    }
    if catalogue()["courts"].get(prefix).is_some() {
        return Ok(format!("{HC}{key}"));
    }
    Err(invalid.into())
}

fn catalogue() -> &'static serde_json::Value {
    static ITEMS: std::sync::OnceLock<serde_json::Value> = std::sync::OnceLock::new();
    ITEMS.get_or_init(|| {
        serde_json::from_str(include_str!("../../app/law-sources.json"))
            .expect("Invalid bundled catalogue")
    })
}

#[tauri::command]
pub async fn research_pdf(
    vault: tauri::State<'_, crate::vault::Managed>,
    key: String,
) -> Result<tauri::ipc::Response, String> {
    let session = vault.export_session()?;
    let url = source(&key)?;
    let unavailable = "Source unavailable. Check your connection or retry later.";
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(45))
        .build()
        .map_err(|_| unavailable)?;
    let mut response = client.get(url).send().await.map_err(|_| unavailable)?;
    if response.status() != reqwest::StatusCode::OK {
        return Err(unavailable.into());
    }
    let mut pdf = Vec::new();
    while let Some(bytes) = response.chunk().await.map_err(|_| unavailable)? {
        if pdf.len() + bytes.len() > LIMIT {
            return Err("This PDF exceeds the 25 MB preview limit.".into());
        }
        pdf.extend_from_slice(&bytes);
    }
    if !pdf.starts_with(b"%PDF-") || session != vault.export_session()? {
        return Err(unavailable.into());
    }
    Ok(tauri::ipc::Response::new(pdf))
}

#[cfg(target_os = "macos")]
fn native_research(input: String, web: bool) -> Result<serde_json::Value, String> {
    use std::ffi::{c_char, CStr, CString};
    extern "C" {
        fn juriva_research_web(start: *const c_char) -> *mut c_char;
        fn juriva_distances(input: *const c_char) -> *mut c_char;
        fn free(ptr: *mut std::ffi::c_void);
    }
    let input = CString::new(input).map_err(|_| "Invalid input.")?;
    let result = unsafe {
        if web {
            juriva_research_web(input.as_ptr())
        } else {
            juriva_distances(input.as_ptr())
        }
    };
    if result.is_null() {
        return if web {
            Ok(serde_json::Value::Null)
        } else {
            Err("English sentence embeddings are unavailable on this Mac. Try exact search.".into())
        };
    }
    let data = unsafe { serde_json::from_slice(CStr::from_ptr(result).to_bytes()) };
    unsafe { free(result.cast()) }
    data.map_err(|_| "Invalid reader response.".into())
}

async fn research_call(
    vault: &crate::vault::Managed,
    input: String,
    web: bool,
) -> Result<serde_json::Value, String> {
    #[cfg(target_os = "macos")]
    {
        let session = vault.export_session()?;
        let data = tauri::async_runtime::spawn_blocking(move || native_research(input, web))
            .await
            .map_err(|_| "Reader interrupted.")??;
        if vault.export_session()? != session {
            return Err("Reopen research in your current session.".into());
        }
        Ok(data)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (vault, input, web);
        Err("Open research on macOS.".into())
    }
}

#[tauri::command]
pub async fn research_web(
    vault: tauri::State<'_, crate::vault::Managed>,
    index: usize,
) -> Result<serde_json::Value, String> {
    let url = catalogue()["web"][index][1]
        .as_str()
        .ok_or("Unknown research source.")?;
    research_call(&vault, url.into(), true).await
}

#[tauri::command]
pub async fn research_distances(
    vault: tauri::State<'_, crate::vault::Managed>,
    items: Vec<String>,
) -> Result<serde_json::Value, String> {
    if !(2..=33).contains(&items.len())
        || items
            .iter()
            .any(|text| text.trim().is_empty() || text.len() > 4096)
    {
        return Err("Use a shorter search or passage.".into());
    }
    research_call(&vault, serde_json::json!(items).to_string(), false).await
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn source_is_limited_to_bundled_court_partitions() {
        assert!(source("year=2017/english/2017_10_569_999_EN.pdf")
            .unwrap()
            .starts_with(SC));
        assert!(
            source("year=2024/court=7_26/bench=dhcdb/DLHC010991802024_1_2024-12-30.pdf")
                .unwrap()
                .starts_with(HC)
        );
        assert!(source("act:BNS")
            .unwrap()
            .starts_with("https://www.mha.gov.in/"));
        assert!(source("act:../IPC").is_err());
        assert!(source("material:ncl0")
            .unwrap()
            .starts_with("https://nclat.nic.in/"));
        assert!(source("report:LCI2-2022080577-1")
            .unwrap()
            .starts_with("https://cdnbbsr.s3waas.gov.in/"));
        assert!(source("material:../ncl0").is_err());
        assert!(source("report:https://example.org").is_err());
        assert!(source("year=2024/court=24_17/bench=gujarathc/file.pdf").is_ok());
        for key in [
            "https://example.org/a.pdf",
            "year=2017/english/../other.pdf",
            "year=2017/english/x_EN.pdf?q=term",
            "year=2017/english/%2f_EN.pdf",
            "year=2027/english/x_EN.pdf",
            "year=2024/court=7_26/bench=unknown/file.pdf",
        ] {
            assert!(source(key).is_err());
        }
    }
}
