use crate::vault::Managed;
use serde_json::Value;
use std::time::Duration;
use zeroize::Zeroizing;

fn court_url(raw: &str) -> Option<String> {
    let url = reqwest::Url::parse(raw).ok()?;
    let host = url.host_str()?;
    (url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && url.port().is_none()
        && url.fragment().is_none()
        && raw.len() <= 2048
        && [
            "sci.gov.in",
            "ecourts.gov.in",
            "delhihighcourt.nic.in",
            "bombayhighcourt.nic.in",
            "hcmadras.tn.gov.in",
        ]
        .iter()
        .any(|h| host == *h || host.ends_with(&format!(".{h}"))))
    .then(|| url.to_string())
}
#[tauri::command]
pub async fn court_pdf(
    vault: tauri::State<'_, Managed>,
    url: String,
) -> Result<tauri::ipc::Response, String> {
    let approved =
        court_url(&url).ok_or("Use a supported HTTPS court link or import the PDF manually.")?;
    crate::research::fetch(&vault, approved, 25 * 1024 * 1024, b"%PDF-").await
}

// No search terms, case identifiers, cookies or caller-selected URLs.
fn feed_endpoint(source: &str) -> Option<(&'static str, &'static [u8])> {
    match source {
        "delhi-index" => Some((
            "https://delhihighcourt.nic.in/web/index.php/cause-lists/cause-list",
            b"<!DOCTYPE html>",
        )),
        "delhi-board" => Some(("https://delhihighcourt.nic.in/app/courtdata", b"{")),
        _ => None,
    }
}

#[tauri::command]
pub async fn court_feed(
    vault: tauri::State<'_, Managed>,
    source: String,
) -> Result<tauri::ipc::Response, String> {
    let (url, signature) = feed_endpoint(&source).ok_or("Unsupported court source.")?;
    crate::research::fetch(&vault, url.to_owned(), 1024 * 1024, signature).await
}

fn captured(data: &Value, id: &str, invoice: &str, amount: u64) -> bool {
    !invoice.is_empty()
        && amount > 0
        && data["id"] == id
        && data["currency"] == "INR"
        && data["status"] == "captured"
        && data["captured"] == true
        && data["amount"] == amount
        && data["amount_refunded"] == 0
        && data["notes"]["invoice_id"] == invoice
}
#[tauri::command]
pub async fn verify_receipt(
    vault: tauri::State<'_, Managed>,
    merchant: String,
    secret: String,
    reference: String,
    invoice: String,
    amount: u64,
) -> Result<(), String> {
    let secret = Zeroizing::new(secret);
    let session = vault.export_session()?;
    if !reference.strip_prefix("pay_").is_some_and(|s| {
        !s.is_empty() && s.len() <= 64 && s.bytes().all(|b| b.is_ascii_alphanumeric())
    }) || !merchant.starts_with("rzp_live_")
        || merchant.contains(':')
        || secret.is_empty()
    {
        return Err("Check the live key, secret and payment ID.".into());
    }
    let err = "Cannot verify this payment with Razorpay. No receipt recorded.";
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| err)?;
    let response = client
        .get(format!("https://api.razorpay.com/v1/payments/{reference}"))
        .basic_auth(merchant, Some(secret.as_str()))
        .send()
        .await
        .map_err(|_| err)?;
    if response.status() != 200 {
        return Err(err.into());
    }
    let data = response.json::<Value>().await.map_err(|_| err)?;
    if session != vault.export_session()? || !captured(&data, &reference, &invoice, amount) {
        return Err("Check captured status, INR amount, refunds and notes.invoice_id.".into());
    }
    Ok(())
}
fn whatsapp(number: &str, body: &str) -> Result<String, String> {
    if !(8..=15).contains(&number.len())
        || number.starts_with('0')
        || !number.bytes().all(|b| b.is_ascii_digit())
        || body.trim().is_empty()
        || body.len() > 4000
    {
        return Err(
            "Use an international number including country code and a short message.".into(),
        );
    }
    let mut url = reqwest::Url::parse("whatsapp://send").unwrap();
    url.query_pairs_mut()
        .append_pair("phone", number)
        .append_pair("text", body);
    Ok(url.into())
}
#[tauri::command]
pub async fn whatsapp_draft(
    vault: tauri::State<'_, Managed>,
    number: String,
    body: String,
) -> Result<(), String> {
    vault.require()?;
    let url = whatsapp(&number, &body)?;
    #[cfg(target_os = "macos")]
    {
        extern "C" {
            fn juriva_whatsapp(url: *const std::ffi::c_char) -> i32;
        }
        let url = std::ffi::CString::new(url).map_err(|_| "Invalid message.")?;
        if unsafe { juriva_whatsapp(url.as_ptr()) } == 1 {
            return Ok(());
        }
    }
    Err("Could not open WhatsApp. Use Copy instead.".into())
}

fn page(payload: &str) -> Result<Vec<u8>, String> {
    if !(48..=10 * 1024 * 1024).contains(&payload.len())
        || !payload
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"+/=".contains(&b))
    {
        return Err("Invalid portal payload.".into());
    }
    Ok(include_str!("../../app/client.html")
        .replace("/*EXCHANGE*/", include_str!("../../app/exchange.js"))
        .replace("PAYLOAD", payload)
        .into_bytes())
}
#[tauri::command]
pub async fn portal_page(
    vault: tauri::State<'_, Managed>,
    window: tauri::WebviewWindow,
    payload: String,
) -> Result<bool, String> {
    let session = vault.export_session()?;
    crate::save_document(
        &vault,
        &session,
        window,
        "Juriva client.html".into(),
        page(&payload)?,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn only_fixed_public_feeds() {
        for source in ["delhi-index", "delhi-board"] {
            let (url, signature) = feed_endpoint(source).unwrap();
            assert!(url.starts_with("https://delhihighcourt.nic.in/"));
            assert!(!url.contains('?') && !signature.is_empty());
        }
        for bad in ["delhi-board?case=1", "https://sci.gov.in", "board", ""] {
            assert!(feed_endpoint(bad).is_none());
        }
    }
    #[test]
    fn court_hosts() {
        assert!(court_url("https://www.sci.gov.in/file.pdf").is_some());
        for url in [
            "https://sci.gov.in.example.org/file",
            "https://other.test@sci.gov.in/x",
            "http://sci.gov.in/",
            "https://sci.gov.in:1234/",
        ] {
            assert!(court_url(url).is_none())
        }
    }
    #[test]
    fn receipt_matches_invoice() {
        let mut p = json!({"id":"pay_test","currency":"INR","amount":100,"captured":true,"status":"captured","amount_refunded":0,"notes":{"invoice_id":"inv"}});
        assert!(captured(&p, "pay_test", "inv", 100));
        assert!(!captured(&p, "pay_test", "other", 100));
        assert!(!captured(&p, "pay_other", "inv", 100));
        assert!(!captured(&p, "pay_test", "inv", 10));
        for (key, value) in [
            ("status", json!("failed")),
            ("amount_refunded", json!(1)),
            ("currency", json!("USD")),
            ("captured", json!(false)),
            ("notes", Value::Null),
        ] {
            let original = p[key].take();
            p[key] = value;
            assert!(!captured(&p, "pay_test", "inv", 100));
            p[key] = original;
        }
    }
    #[test]
    fn scoped_client_exports() {
        assert!(page(&"</script>".repeat(10)).is_err());
        let html = String::from_utf8(page(&"a".repeat(64)).unwrap()).unwrap();
        assert!(html.contains("async function unseal") && !html.contains("PAYLOAD"));
        assert!(whatsapp("12345&phone=1", "hello").is_err());
        assert_eq!(
            whatsapp("919999999999", "Review & sign").unwrap(),
            "whatsapp://send?phone=919999999999&text=Review+%26+sign"
        );
    }
}

fn valid_alarm_times(row: &Value) -> bool {
    let Some(start) = row["start"].as_i64() else {
        return false;
    };
    let Some(times) = row.get("alarms") else {
        return true; // Existing events use the original relative alarm.
    };
    times.as_array().is_some_and(|list| {
        list.len() <= 3
            && list.iter().all(|value| {
                value
                    .as_i64()
                    .is_some_and(|ms| ms <= start && ms >= start.saturating_sub(8 * 86_400_000))
            })
    })
}

#[test]
fn calendar_alarm_bounds() {
    use serde_json::json;
    assert!(valid_alarm_times(&json!({"start":123})));
    assert!(valid_alarm_times(
        &json!({"start":604800000,"alarms":[0,345600000,518400000]})
    ));
    assert!(valid_alarm_times(&json!({"start":123,"alarms":[1,2,123]})));
    for times in [
        json!([124]),
        json!([0, 1, 2, 3]),
        json!(null),
        json!([-800000000]),
        json!(["123"]),
    ] {
        assert!(!valid_alarm_times(&json!({"start":123,"alarms":times})));
    }
}

#[tauri::command]
pub async fn sync_calendar(
    vault: tauri::State<'_, Managed>,
    cid: String,
    events: Value,
    authorize: bool,
) -> Result<(), String> {
    let scope = vault.calendar_scope(&cid)?;
    let invalid = "Check the calendar entries.";
    let rows = events.as_object().ok_or(invalid)?;
    if rows.len() > 1000
        || rows.iter().any(|(key, row)| {
            key.len() > 128
                || !key
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
                || !matches!(
                    row["title"].as_str(),
                    Some("Juriva hearing" | "Juriva appointment" | "Juriva deadline")
                )
                || !valid_alarm_times(row)
        })
    {
        return Err(invalid.into());
    }
    let payload =
        serde_json::json!({"scope":scope,"events":events,"authorize":authorize}).to_string();
    #[cfg(target_os = "macos")]
    return tauri::async_runtime::spawn_blocking(move || {
        extern "C" {
            fn juriva_calendar(json: *const std::ffi::c_char) -> i32;
        }
        let input = std::ffi::CString::new(payload).map_err(|_| invalid)?;
        match unsafe { juriva_calendar(input.as_ptr()) } {
            1 => Ok(()),
            0 => Err("Calendar access required. Review Mac Privacy settings.".into()),
            _ => Err("Cannot update Calendar. Check the default calendar and retry sync.".into()),
        }
    })
    .await
    .map_err(|_| "Calendar unavailable.")?;
    #[cfg(not(target_os = "macos"))]
    Err("Mac only.".into())
}
