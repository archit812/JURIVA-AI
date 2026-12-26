use std::time::Duration;

const SC: &str = "https://indian-supreme-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/";
const HC: &str = "https://indian-high-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/";
const LIMIT: usize = 25 * 1024 * 1024;

// Accept only public archive keys. Neither a host nor a query string comes from the webview.
fn source(key: &str) -> Result<String, String> {
    let invalid = "Unknown court document.";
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
            && ("1950"..="2025").contains(&year)
            && stem.ends_with("_EN")
        {
            return Ok(format!("{SC}{key}"));
        }
    }
    match prefix {
        "year=2024/court=7_26/bench=dhcdb"
        | "year=2024/court=17_21/bench=meghalaya"
        | "year=2024/court=11_24/bench=sikkimhc_pg" => Ok(format!("{HC}{key}")),
        _ => Err(invalid.into()),
    }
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
