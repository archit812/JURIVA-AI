#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod vault;
mod voice;
mod zoom;
use tauri::Manager;
mod agent;
mod documents;
mod practice;
mod research;
mod updates;

use base64::{engine::general_purpose::STANDARD, Engine};
use tauri::ipc::{InvokeBody, Request};
use tauri_plugin_dialog::DialogExt;

// The webview can suggest a filename. Only a native save panel supplies a destination.
#[tauri::command]
async fn save_copy(
    vault: tauri::State<'_, crate::vault::Managed>,
    window: tauri::WebviewWindow,
    request: Request<'_>,
) -> Result<bool, String> {
    let session = vault.export_session()?;
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) if !bytes.is_empty() && bytes.len() <= 25 * 1024 * 1024 => {
            bytes.clone()
        }
        _ => return Err("Invalid document.".into()),
    };
    let name = request
        .headers()
        .get("x-juriva-name")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| STANDARD.decode(v).ok())
        .and_then(|v| String::from_utf8(v).ok())
        .unwrap_or_else(|| "Juriva.txt".into())
        .replace(['/', '\\', ':', '\0'], "_");
    if name.to_ascii_lowercase().ends_with(".html") {
        return Err("Use the client portal export.".into());
    }
    save_document(&vault, &session, window, name, bytes)
}

fn save_document(
    vault: &vault::Vault,
    session: &str,
    window: tauri::WebviewWindow,
    name: String,
    bytes: Vec<u8>,
) -> Result<bool, String> {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    if !matches!(
        ext.as_str(),
        "pdf" | "txt" | "docx" | "png" | "jpg" | "jpeg" | "html"
    ) {
        return Err("Unsupported document type.".into());
    }
    // In the isolated smoke build, exercise real document generation and publication
    // without opening a save panel or writing outside the temporary test run.
    #[cfg(feature = "smoke-test")]
    if matches!(
        name.as_str(),
        "Hearing file.pdf"
            | "Juriva client.html"
            | "Juriva hearing.txt"
            | "Invoice.pdf"
            | "Payment receipt.pdf"
            | "Revised fictional draft.docx"
            | "Fictional terms - tracked.docx"
            | "Fictional practice.pdf"
    ) {
        let root = std::env::var_os("JURIVA_TEST_OUTPUT").ok_or("Missing test folder.")?;
        vault.publish_document(session, &std::path::PathBuf::from(root).join(name), &bytes)?;
        return Ok(true);
    }
    let Some(dest) = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_file_name(name)
        .add_filter("Document", &[&ext])
        .blocking_save_file()
    else {
        return Ok(false);
    };
    let path = dest.into_path().map_err(|_| "No file selected.")?;
    vault.publish_document(session, &path, &bytes)?;
    Ok(true)
}

#[tauri::command]
fn print_brief(
    vault: tauri::State<'_, crate::vault::Managed>,
    window: tauri::WebviewWindow,
) -> Result<(), String> {
    vault.require()?;
    window
        .print()
        .map_err(|_| "Could not open the print dialog.".into())
}

#[cfg(feature = "smoke-test")]
#[tauri::command]
fn sample_pdf() -> Result<Vec<u8>, String> {
    #[cfg(target_os = "macos")]
    return documents::pdf("Test hearing brief", "Fictional delivery date is 14 March.");
    #[cfg(not(target_os = "macos"))]
    Err("macOS test only".into())
}

#[cfg(feature = "smoke-test")]
#[tauri::command]
fn check_result(app: tauri::AppHandle, window: tauri::WebviewWindow, result: String) {
    // In the smoke app only, resume a backgrounded preview via normal session validation.
    if result.starts_with("progress: Concealed session before ") {
        let _ = window.set_focus();
    }
    println!("Juriva desktop check: {}", result);
    if result.starts_with("progress:") {
        return;
    }
    app.exit(if result == "pass" { 0 } else { 1 });
}

fn main() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            #[cfg(feature = "smoke-test")]
            let dir = std::env::temp_dir().join("juriva-test-local");
            #[cfg(not(feature = "smoke-test"))]
            let dir = app.path().app_local_data_dir()?.join("vault-v1");
            let vault = vault::Vault::init(&dir).map_err(std::io::Error::other)?;
            app.manage(std::sync::Arc::new(vault));
            #[cfg(feature = "smoke-test")]
            updates::check_fixture(app);
            #[cfg(all(target_os = "macos", not(feature = "smoke-test")))]
            if !vault::managed::configured() {
                agent::launch(app);
            }
            #[cfg(any(not(target_os = "macos"), feature = "smoke-test"))]
            let _ = app;
            Ok(())
        })
        .menu(zoom::menu)
        .on_menu_event(zoom::menu_action);
    #[cfg(feature = "smoke-test")]
    let builder = builder
        .on_page_load(|window, payload| {
            if payload.event() == tauri::webview::PageLoadEvent::Finished {
                if std::env::var_os("JURIVA_TEST_DELHI").is_some() {
                    window
                        .eval("window.__testDelhi=true")
                        .expect("Delhi court test flag");
                }
                if std::env::var_os("JURIVA_TEST_COURT_PDF").is_some() {
                    window
                        .eval("window.__testCourtPdf=true")
                        .expect("Court test flag");
                }
                window
                    .eval(include_str!("../../tests/native-smoke.js"))
                    .expect("Smoke test failed");
            }
        })
        .invoke_handler(tauri::generate_handler![
            vault::account,
            vault::backup::transfer,
            vault::mail::hearing_mail,
            vault::links::provider_action,
            vault::mobile::mobile_device,
            vault::managed::membership,
            updates::release_update,
            check_result,
            sample_pdf,
            agent::chat_status,
            agent::reviewed_chat,
            save_copy,
            print_brief,
            agent::agent_step,
            documents::read_pdf,
            documents::case_pages,
            documents::page_image,
            practice::sync_calendar,
            practice::court_pdf,
            practice::court_feed,
            practice::verify_receipt,
            practice::whatsapp_draft,
            practice::portal_page,
            vault::document_portal::document_portal,
            research::research_pdf,
            research::research_data,
            research::research_web,
            research::research_distances,
            documents::scan_document,
            documents::court_bundle,
            documents::court_portal,
            documents::trademark_portal,
            documents::client_email,
            documents::export_pdf,
            agent::live_status,
            agent::live_session,
            voice::voice_capture,
            zoom::set_page_zoom
        ]);
    #[cfg(not(feature = "smoke-test"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        vault::account,
        vault::backup::transfer,
        vault::mail::hearing_mail,
        vault::links::provider_action,
        vault::mobile::mobile_device,
        vault::managed::membership,
        updates::release_update,
        agent::chat_status,
        agent::reviewed_chat,
        save_copy,
        print_brief,
        agent::agent_step,
        documents::read_pdf,
        documents::case_pages,
        documents::page_image,
        practice::sync_calendar,
        practice::court_pdf,
        practice::court_feed,
        practice::verify_receipt,
        practice::whatsapp_draft,
        practice::portal_page,
        vault::document_portal::document_portal,
        research::research_pdf,
        research::research_data,
        research::research_web,
        research::research_distances,
        documents::scan_document,
        documents::court_bundle,
        documents::court_portal,
        documents::trademark_portal,
        documents::client_email,
        documents::export_pdf,
        agent::live_status,
        agent::live_session,
        voice::voice_capture,
        zoom::set_page_zoom
    ]);
    builder
        .run(tauri::generate_context!())
        .expect("Juriva could not start");
}
