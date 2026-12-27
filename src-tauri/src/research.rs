use std::time::Duration;

const SC: &str = "https://indian-supreme-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/";
const HC: &str = "https://indian-high-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/";
const LIMIT: usize = 25 * 1024 * 1024;

// Accept only public archive keys. Neither a host nor a query string comes from the webview.
fn source(key: &str) -> Result<String, String> {
    let invalid = "Unknown court document.";
    for kind in ["order", "legalframwork"] {
        if let Some(id) = key.strip_prefix(&format!("ibbi:{kind}:")) {
            if !id.is_empty()
                && id.len() <= 110
                && id
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
            {
                return Ok(format!("https://ibbi.gov.in/uploads/{kind}/{id}.pdf"));
            }
            return Err(invalid.into());
        }
    }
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
    if valid_partition(prefix) && prefix.contains("/court=") {
        return Ok(format!("{HC}{key}"));
    }
    Err(invalid.into())
}

// Only permit the same public archive bench IDs as the reviewed catalogue.
fn valid_partition(path: &str) -> bool {
    let Some(s) = path.strip_prefix("year=") else {
        return false;
    };
    let (year, bench) = s.split_once('/').unwrap_or((s, ""));
    if year.len() != 4
        || !year.bytes().all(|c| c.is_ascii_digit())
        || !("1950"..="2026").contains(&year)
    {
        return false;
    }
    if bench.is_empty() {
        return !s.contains('/');
    }
    catalogue()["courts"]
        .get(format!("year=2024/{bench}"))
        .is_some()
}

fn data_url(key: &str, page: u16) -> Option<String> {
    if valid_partition(key) {
        let base = if key.contains('/') { HC } else { SC };
        return Some(format!(
            "{}metadata/parquet/{key}/metadata.parquet",
            base.strip_suffix("data/pdf/")?
        ));
    }
    if !(1..=1000).contains(&page) {
        return None;
    }
    let path = match key {
        "sc-index" | "hc-index" => {
            let (host, prefix) = if key == "sc-index" {
                (SC, "metadata/parquet/")
            } else {
                (HC, "metadata/parquet/year=2024/")
            };
            let mut url = reqwest::Url::parse(host.strip_suffix("data/pdf/")?).ok()?;
            url.query_pairs_mut()
                .append_pair("list-type", "2")
                .append_pair("prefix", prefix);
            return Some(url.to_string());
        }
        "sebi" => return Some("https://www.sebi.gov.in/sebirss.xml".into()),
        "nclat" => "orders/nclat",
        "nclt" => "orders/nclt",
        "ibc" => "legal-framework/act",
        "regulations" => "legal-framework/updated",
        "circulars" => "legal-framework/circulars",
        _ => return None,
    };
    let suffix = if page == 1 {
        String::new()
    } else {
        format!("?page={page}")
    };
    Some(format!("https://ibbi.gov.in/{path}{suffix}"))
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
    let url = source(&key)?;
    fetch(&vault, url, LIMIT, b"%PDF-").await
}

#[tauri::command]
pub async fn research_data(
    vault: tauri::State<'_, crate::vault::Managed>,
    key: String,
    page: u16,
) -> Result<tauri::ipc::Response, String> {
    let url = data_url(&key, page).ok_or("Unknown research collection.")?;
    if valid_partition(&key) {
        fetch(&vault, url, 96 * 1024 * 1024, b"PAR1").await
    } else {
        fetch(&vault, url, 2 * 1024 * 1024, b"").await
    }
}

pub(crate) async fn fetch(
    vault: &crate::vault::Managed,
    url: String,
    limit: usize,
    signature: &[u8],
) -> Result<tauri::ipc::Response, String> {
    let session = vault.export_session()?;
    let unavailable = "Source unavailable. Check your connection or retry later.";
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(if limit > LIMIT { 240 } else { 45 }))
        .build()
        .map_err(|_| unavailable)?;
    let mut response = client.get(url).send().await.map_err(|_| unavailable)?;
    if response.status() != reqwest::StatusCode::OK {
        return Err(unavailable.into());
    }
    let mut pdf = Vec::new();
    while let Some(bytes) = response.chunk().await.map_err(|_| unavailable)? {
        if pdf.len() + bytes.len() > limit {
            return Err(format!(
                "Source exceeds the {} MB limit.",
                limit / 1024 / 1024
            ));
        }
        pdf.extend_from_slice(&bytes);
    }
    if pdf.is_empty() || !pdf.starts_with(signature) || session != vault.export_session()? {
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
    query: Option<String>,
    article: Option<String>,
) -> Result<serde_json::Value, String> {
    let base = catalogue()["web"][index][1]
        .as_str()
        .ok_or("Unknown research source.")?;
    let url = web_url(base, query.as_deref(), article.as_deref())
        .ok_or("Check the research link or search terms.")?;
    research_call(&vault, url, true).await
}
fn web_url(base: &str, query: Option<&str>, article: Option<&str>) -> Option<String> {
    if let Some(link) = article {
        let parsed = reqwest::Url::parse(link).ok()?;
        if parsed.origin().ascii_serialization() != "https://www.sebi.gov.in"
            || !parsed.username().is_empty()
            || parsed.password().is_some()
        {
            return None;
        }
        return Some(parsed.to_string());
    }
    let mut url = reqwest::Url::parse(base).ok()?;
    if let Some(q) = query {
        if url.host_str() != Some("duckduckgo.com") || q.trim().is_empty() || q.len() > 1800 {
            return None;
        }
        url.query_pairs_mut().append_pair("q", q);
    }
    Some(url.to_string())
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
    fn research_endpoints_are_scoped() {
        assert!(data_url("year=2023/court=11_24/bench=sikkimhc_pg", 1)
            .unwrap()
            .ends_with("/metadata.parquet"));
        assert!(data_url("year=2026", 1).unwrap().contains("supreme-court"));
        assert!(data_url("nclat", 2).unwrap().ends_with("nclat?page=2"));
        for bad in [
            "year=2023/",
            "year=2023/court=11_24/bench=bad",
            "year=2026?foo",
            "https://example.org",
        ] {
            assert!(data_url(bad, 1).is_none());
        }
        assert!(source("ibbi:order:../x").is_err());
        assert!(source("ibbi:order:ad2401")
            .unwrap()
            .ends_with("/order/ad2401.pdf"));
        assert!(web_url("https://duckduckgo.com/", Some("a&b"), None)
            .unwrap()
            .ends_with("?q=a%26b"));
        assert!(web_url("", None, Some("https://www.sebi.gov.in.example.com/")).is_none());
    }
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
