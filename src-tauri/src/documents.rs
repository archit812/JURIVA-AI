use tauri::ipc::{InvokeBody, Request};

#[cfg(target_os = "macos")]
mod apple {
    use std::ffi::{c_char, CStr, CString};
    extern "C" {
        fn juriva_pdf(title: *const c_char, body: *const c_char) -> *mut c_char;
        fn juriva_read(bytes: *const u8, len: usize, max_pages: usize) -> *mut c_char;
        fn free(ptr: *mut std::ffi::c_void);
    }
    // The Objective-C bridge returns null or a strdup allocation.
    pub(super) unsafe fn take(ptr: *mut c_char) -> Option<String> {
        if ptr.is_null() {
            return None;
        }
        let result = CStr::from_ptr(ptr).to_string_lossy().into_owned();
        free(ptr.cast());
        Some(result)
    }
    pub fn pdf(title: &str, body: &str) -> Result<Vec<u8>, String> {
        use base64::Engine;
        let title = CString::new(title).map_err(|_| "Invalid title.")?;
        let body = CString::new(body).map_err(|_| "Invalid text.")?;
        let result = unsafe { take(juriva_pdf(title.as_ptr(), body.as_ptr())) }
            .ok_or("Could not paginate the draft.")?;
        base64::engine::general_purpose::STANDARD
            .decode(result)
            .map_err(|_| "Could not create PDF.".into())
    }
    pub fn pages(data: &[u8]) -> Result<Vec<String>, String> {
        read_pages(data, 250)
    }
    pub(super) fn read_pages(data: &[u8], max_pages: usize) -> Result<Vec<String>, String> {
        let json = unsafe { take(juriva_read(data.as_ptr(), data.len(), max_pages)) }.ok_or(
            "Could not read PDF. Use an unlocked, copyable PDF within page and text limits.",
        )?;
        serde_json::from_str(&json).map_err(|_| "Invalid PDF text.".into())
    }
}
#[cfg(target_os = "macos")]
pub use apple::*;

#[tauri::command]
pub async fn read_pdf(
    vault: tauri::State<'_, crate::vault::Managed>,
    request: Request<'_>,
) -> Result<Vec<String>, String> {
    vault.require()?;
    #[cfg(target_os = "macos")]
    if let InvokeBody::Raw(bytes) = request.body() {
        if !bytes.is_empty() && bytes.len() <= 25 * 1024 * 1024 {
            let data = bytes.clone();
            // The research reader can open longer judgments without increasing the text limit.
            let research = request.headers().contains_key("x-research");
            return tauri::async_runtime::spawn_blocking(move || {
                if research {
                    apple::read_pages(&data, 1000)
                } else {
                    pages(&data)
                }
            })
            .await
            .map_err(|_| "PDF reader stopped.")?;
        }
    }
    Err("Use a PDF up to 25 MB on macOS.".into())
}

#[tauri::command]
pub async fn export_pdf(
    vault: tauri::State<'_, crate::vault::Managed>,
    window: tauri::WebviewWindow,
    title: String,
    body: String,
) -> Result<bool, String> {
    let session = vault.export_session()?;
    if title.trim().is_empty()
        || body.trim().is_empty()
        || title.chars().count() > 180
        || body.chars().count() > 100000
    {
        return Err("Check the draft title and body length.".into());
    }
    #[cfg(target_os = "macos")]
    {
        let filename: String = title
            .chars()
            .take(64)
            .map(|c| {
                if c.is_control() || "/\\:".contains(c) {
                    '_'
                } else {
                    c
                }
            })
            .collect();
        let bytes = tauri::async_runtime::spawn_blocking(move || pdf(&title, &body))
            .await
            .map_err(|_| "PDF writer stopped.")??;
        super::save_document(&vault, &session, window, filename + ".pdf", bytes)
    }
    #[cfg(not(target_os = "macos"))]
    Err("Use Print to PDF on this platform.".into())
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;
    #[test]
    fn docx_table() {
        let data = include_bytes!("../../tests/fixtures/sample-table.docx");
        let result = court::pages(data, "docx").unwrap();
        assert!(result[0].contains("Item\tCount\nPens\t42"), "{result:?}");
    }

    #[test]
    fn pdf_round_trip() {
        let body = "Sample evidence entry for pagination. Review the file.\n".repeat(115)
            + "Final line for verification";
        let data = pdf("Hearing brief", &body).unwrap();
        assert!(data.starts_with(b"%PDF-"));
        let layout = court::layout(&data, "pdf").unwrap();
        assert!(layout[0]["regions"].as_array().unwrap().len() > 1);
        let result = pages(&data).unwrap();
        assert!(result.len() > 2);
        assert!(result[0].contains("Hearing brief"));
        assert!(result
            .last()
            .unwrap()
            .contains("Final line for verification"));
        assert_eq!(result.join("").matches("Sample evidence").count(), 115);
        if let Ok(path) = std::env::var("JURIVA_TEST_PDF") {
            std::fs::write(path, data).unwrap()
        }
    }
}

#[cfg(target_os = "macos")]
mod court {
    use super::apple::take;
    use base64::{engine::general_purpose::STANDARD, Engine};
    use std::ffi::{c_char, CString};
    extern "C" {
        fn juriva_pages(bytes: *const u8, size: usize, format: *const c_char) -> *mut c_char;
        fn juriva_merge(input: *const c_char) -> *mut c_char;
        fn juriva_scan() -> *mut c_char;
        fn juriva_page_image(bytes: *const u8, len: usize, index: usize) -> *mut c_char;
        fn juriva_lookup(trademark: i32) -> *mut c_char;
        fn juriva_mail(
            recipient: *const c_char,
            subject: *const c_char,
            body: *const c_char,
        ) -> i32;
    }
    pub fn layout(bytes: &[u8], ext: &str) -> Result<Vec<serde_json::Value>, String> {
        let format = CString::new(ext).map_err(|_| "Invalid file type.")?;
        let text=unsafe{take(juriva_pages(bytes.as_ptr(),bytes.len(),format.as_ptr()))}
            .ok_or("Could not read this document. Check file permissions and size. PDF limit is 250 pages.")?;
        serde_json::from_str(&text).map_err(|_| "Unable to extract text.".into())
    }
    pub fn pages(data: &[u8], ext: &str) -> Result<Vec<String>, String> {
        Ok(layout(data, ext)?
            .iter()
            .map(|row| row["text"].as_str().unwrap_or_default().to_owned())
            .collect())
    }
    pub fn merge(parts: serde_json::Value) -> Result<Vec<u8>, String> {
        let list = parts.as_array().ok_or("Missing exhibits.")?;
        if list.is_empty() || list.len() > 100 {
            return Err("Choose up to 99 documents.".into());
        }
        let mut size = 0;
        for item in list {
            for key in ["title", "name", "label", "body"] {
                let field = item[key].as_str().ok_or("Invalid hearing file.")?;
                if field.trim().is_empty()
                    || field.contains('\0')
                    || (key != "body" && field.len() > 2048)
                {
                    return Err("Check hearing file details.".into());
                }
                size += field.len();
            }
            if item["page"].as_u64().is_none() || size > 96 * 1024 * 1024 {
                return Err("Check page numbers and keep the combined sources below 72 MB.".into());
            }
        }
        let json = CString::new(parts.to_string()).map_err(|_| "Invalid file.")?;
        let text=unsafe{take(juriva_merge(json.as_ptr()))}
            .ok_or("Could not merge all files. Check page numbers, copy and print permissions and document formats. No file saved.")?;
        STANDARD.decode(text).map_err(|_| "Invalid PDF.".into())
    }
    pub fn scan() -> Option<String> {
        unsafe { take(juriva_scan()) }
    }
    pub fn image(data: &[u8], index: usize) -> Option<String> {
        unsafe { take(juriva_page_image(data.as_ptr(), data.len(), index)) }
    }
    pub fn lookup(trademark: bool) -> Option<String> {
        unsafe { take(juriva_lookup(i32::from(trademark))) }
    }
    pub fn email(recipient: String, subject: String, body: String) -> Result<(), String> {
        if recipient.len() > 320
            || !recipient.contains('@')
            || recipient.contains(['\r', '\n', ',', ';'])
            || subject.contains(['\r', '\n'])
            || body.len() > 50000
        {
            return Err("Check the email details.".into());
        }
        let clean = |s: String| CString::new(s).map_err(|_| "Invalid email.");
        if unsafe {
            juriva_mail(
                clean(recipient)?.as_ptr(),
                clean(subject)?.as_ptr(),
                clean(body)?.as_ptr(),
            )
        } == 0
        {
            return Err("Email composer unavailable. Copy the update instead.".into());
        }
        Ok(())
    }
}

#[tauri::command]
pub async fn case_pages(
    vault: tauri::State<'_, crate::vault::Managed>,
    request: Request<'_>,
) -> Result<serde_json::Value, String> {
    vault.require()?;
    #[cfg(target_os = "macos")]
    if let InvokeBody::Raw(bytes) = request.body() {
        let ext = request
            .headers()
            .get("x-format")
            .and_then(|s| s.to_str().ok())
            .unwrap_or("")
            .to_owned();
        if matches!(ext.as_str(), "pdf" | "docx" | "png" | "jpg" | "jpeg")
            && bytes.len() <= 25 * 1024 * 1024
        {
            let data = bytes.clone();
            let layout = request.headers().contains_key("x-layout");
            return tauri::async_runtime::spawn_blocking(move || {
                if layout {
                    court::layout(&data, &ext).map(serde_json::Value::Array)
                } else {
                    court::pages(&data, &ext).map(|rows| serde_json::json!(rows))
                }
            })
            .await
            .map_err(|_| "OCR interrupted.")?;
        }
    }
    Err("Unsupported file format.".into())
}
#[tauri::command]
pub async fn court_bundle(
    vault: tauri::State<'_, crate::vault::Managed>,
    window: tauri::WebviewWindow,
    parts: serde_json::Value,
) -> Result<bool, String> {
    let session = vault.export_session()?;
    #[cfg(target_os = "macos")]
    {
        let bytes = tauri::async_runtime::spawn_blocking(move || court::merge(parts))
            .await
            .map_err(|_| "PDF merge interrupted.")??;
        vault.require()?;
        super::save_document(&vault, &session, window, "Hearing file.pdf".into(), bytes)
    }
    #[cfg(not(target_os = "macos"))]
    Err("Mac only.".into())
}
#[tauri::command]
pub async fn trademark_portal(
    vault: tauri::State<'_, crate::vault::Managed>,
) -> Result<(), String> {
    vault.require()?;
    #[cfg(target_os = "macos")]
    {
        tauri::async_runtime::spawn_blocking(|| court::lookup(true))
            .await
            .map_err(|_| "Trademark portal interrupted.")?;
        vault.require()?;
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    Err("Mac only.".into())
}
#[tauri::command]
pub async fn court_portal(
    vault: tauri::State<'_, crate::vault::Managed>,
) -> Result<Option<String>, String> {
    vault.require()?;
    #[cfg(target_os = "macos")]
    {
        let text = tauri::async_runtime::spawn_blocking(|| court::lookup(false))
            .await
            .map_err(|_| "Portal closed.")?;
        vault.require()?;
        Ok(text)
    }
    #[cfg(not(target_os = "macos"))]
    Err("Mac only.".into())
}
#[tauri::command]
pub async fn client_email(
    vault: tauri::State<'_, crate::vault::Managed>,
    recipient: String,
    subject: String,
    body: String,
) -> Result<(), String> {
    vault.require()?;
    #[cfg(target_os = "macos")]
    return tauri::async_runtime::spawn_blocking(move || court::email(recipient, subject, body))
        .await
        .map_err(|_| "Composer unavailable.")?;
    #[cfg(not(target_os = "macos"))]
    Err("Mac only.".into())
}
#[cfg(all(test, target_os = "macos"))]
#[test]
fn offline_bundle() {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let file = pdf("Order", "Courtroom 5").unwrap();
    let mut parts = serde_json::json!([
        {"title":"Case A","label":"Brief","name":"brief.txt","body":STANDARD.encode("Hearing notes"),"page":1},
        {"title":"Case A","label":"P-1","name":"order.pdf","body":STANDARD.encode(&file),"page":1}
    ]);
    let merged = court::merge(parts.clone()).unwrap();
    assert!(court::image(&merged, 1).unwrap().starts_with("iVBOR"));
    let text = court::pages(&merged, "pdf").unwrap();
    assert_eq!(text.len(), 3);
    assert!(
        text[0].contains("P-1")
            && text[1].contains("Hearing notes")
            && text[2].contains("Courtroom 5")
    );
    parts[1]["page"] = serde_json::json!(2);
    assert!(court::merge(parts).is_err());
}

#[cfg(all(test, target_os = "macos"))]
#[test]
fn scan_fixture() {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let data = if let Ok(path) = std::env::var("JURIVA_TEST_SCAN") {
        std::fs::read(path).unwrap()
    } else {
        // Render a fictional page to a bitmap. The OCR check must run even
        // when the developer has not supplied an external scan.
        let file = pdf("Evidence", "Delivery evidence for a fictional hearing.").unwrap();
        STANDARD.decode(court::image(&file, 0).unwrap()).unwrap()
    };
    let layout = court::layout(&data, "png").unwrap();
    assert!(layout[0]["confidence"].as_u64().unwrap() <= 100);
    assert!(!layout[0]["regions"].as_array().unwrap().is_empty());
    let rows = court::pages(&data, "png").unwrap();
    assert!(
        rows[0].to_lowercase().contains("evidence"),
        "No matching OCR text"
    );
}

#[tauri::command]
pub async fn scan_document(
    vault: tauri::State<'_, crate::vault::Managed>,
) -> Result<Option<String>, String> {
    vault.require()?;
    #[cfg(target_os = "macos")]
    {
        let result = tauri::async_runtime::spawn_blocking(court::scan)
            .await
            .map_err(|_| "Capture interrupted.")?;
        vault.require()?;
        Ok(result)
    }
    #[cfg(not(target_os = "macos"))]
    Err("Use file import.".into())
}
#[tauri::command]
pub async fn page_image(
    vault: tauri::State<'_, crate::vault::Managed>,
    request: Request<'_>,
) -> Result<String, String> {
    vault.require()?;
    #[cfg(target_os = "macos")]
    if let InvokeBody::Raw(bytes) = request.body() {
        let page = request
            .headers()
            .get("x-page")
            .and_then(|p| p.to_str().ok())
            .and_then(|s| s.parse::<usize>().ok())
            .unwrap_or(0);
        if page > 0 && bytes.len() <= 25 * 1024 * 1024 {
            let data = bytes.clone();
            return tauri::async_runtime::spawn_blocking(move || court::image(&data, page - 1))
                .await
                .map_err(|_| "Preview interrupted.")?
                .ok_or_else(|| "Page unavailable.".into());
        }
    }
    Err("Invalid page.".into())
}
