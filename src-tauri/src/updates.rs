//! Only the distributor can set the update origin and verification key.
use crate::vault::Managed;
use reqwest::Url;
use serde_json::{json, Value};
use std::time::Duration;
use tauri_plugin_updater::UpdaterExt;

const ERROR: &str = "Update unavailable. Reopen Plans & usage to try again.";
const VERSION: &str = env!("CARGO_PKG_VERSION");

fn secure(url: &Url) -> bool {
    url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && url.fragment().is_none()
}
fn validate(
    manifest: &Url,
    artifact: &Url,
    requested: Option<&str>,
    offered: &str,
) -> Result<(), String> {
    if !secure(manifest)
        || !secure(artifact)
        || artifact.origin() != manifest.origin()
        || requested.is_some_and(|v| v != offered)
    {
        return Err(ERROR.into());
    }
    Ok(())
}

#[tauri::command]
pub async fn release_update(
    app: tauri::AppHandle,
    vault: tauri::State<'_, Managed>,
    token: String,
    install: Option<String>,
) -> Result<Value, String> {
    let check = || {
        if vault.export_session()? == token {
            Ok(())
        } else {
            Err(String::from("Sign in again."))
        }
    };
    check()?;
    let (Some(url), Some(key)) = (
        option_env!("JURIVA_UPDATE_URL"),
        option_env!("JURIVA_UPDATE_PUBLIC_KEY"),
    ) else {
        return Ok(json!({"configured":false,"version":VERSION}));
    };
    let url = Url::parse(url).map_err(|_| ERROR)?;
    if !secure(&url) || key.trim().is_empty() {
        return Err(ERROR.into());
    }
    let updater = app
        .updater_builder()
        .pubkey(key)
        .endpoints(vec![url.clone()])
        .map_err(|_| ERROR)?
        .timeout(Duration::from_secs(120))
        .configure_client(|b| b.redirect(update_http::redirect::Policy::none()))
        .build()
        .map_err(|_| ERROR)?;
    let next = updater.check().await.map_err(|_| ERROR)?;
    check()?;
    if let Some(next) = next {
        validate(&url, &next.download_url, install.as_deref(), &next.version)?;
        if install.is_some() {
            // Tauri checks the signature and signed version before returning bytes.
            let bytes = next.download(|_, _| {}, || {}).await.map_err(|_| ERROR)?;
            check()?;
            next.install(bytes).map_err(|_| ERROR)?;
            app.restart()
        }
        return Ok(json!({"configured":true,"version":VERSION,"available":next.version}));
    }
    if install.is_some() {
        return Err(ERROR.into());
    }
    Ok(json!({"configured":true,"version":VERSION}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_changed_update_or_origin() {
        let u = Url::parse("https://updates.test/latest.json").unwrap();
        let good = u.join("signed.tar.gz").unwrap();
        assert!(validate(&u, &good, Some("2.0.0"), "2.0.0").is_ok());
        assert!(validate(&u, &good, Some("2.0.0"), "3.0.0").is_err());
        for bad in [
            "http://updates.test/a",
            "https://updates.test:8000/a",
            "https://updates.test.other/a",
            "https://x@updates.test/a",
        ] {
            assert!(validate(&u, &Url::parse(bad).unwrap(), None, "2.0.0").is_err())
        }
    }
}

// Smoke builds verify a real offline fixture signed by a discarded test key.
// No endpoint is contacted and the synthetic package is never installed.
#[cfg(feature = "smoke-test")]
pub fn check_fixture(app: &tauri::App) {
    let fixture: Value =
        serde_json::from_str(include_str!("../../tests/update-fixture.json")).unwrap();
    let updater = app
        .updater_builder()
        .pubkey(fixture["public"].as_str().unwrap())
        .endpoints(vec![
            Url::parse("https://updates.invalid/latest.json").unwrap()
        ])
        .unwrap()
        .build()
        .unwrap();
    let restore = |version: &str| {
        updater.restore_update(json!({
        "version":version,"url":"https://updates.invalid/fixture","signature":fixture["signature"]
    })).unwrap()
    };
    let package = b"Juriva test update";
    let update = restore("99.0.0").unwrap();
    update.verify(package).unwrap();
    assert!(update.verify(b"corrupted").is_err());
    assert!(restore("99.0.1").unwrap().verify(package).is_err());
    assert!(restore("0.0.1").is_none());
}
