use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Manager, WebviewWindow, Wry,
};

#[tauri::command]
pub fn set_page_zoom(window: WebviewWindow, percent: u16) -> Result<(), String> {
    if !(50..=200).contains(&percent) {
        return Err("Invalid zoom level".into());
    }
    window
        .set_zoom(f64::from(percent) / 100.0)
        .map_err(|e| e.to_string())
}

// Keep the standard app, Edit, Window and fullscreen actions intact.
pub fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let menu = Menu::default(app)?;
    let view = match menu.items()?.into_iter().find_map(|item| {
        item.as_submenu()
            .filter(|m| m.text().ok().as_deref() == Some("View"))
            .cloned()
    }) {
        Some(view) => view,
        None => {
            let view = Submenu::new(app, "View", true)?;
            menu.insert(&view, 2)?;
            view
        }
    };
    if !view.items()?.is_empty() {
        view.prepend(&PredefinedMenuItem::separator(app)?)?;
    }
    for (index, (id, label, key)) in [
        ("zoom-in", "Zoom In", "CmdOrCtrl+Equal"),
        ("zoom-out", "Zoom Out", "CmdOrCtrl+Minus"),
        ("zoom-reset", "Actual Size", "CmdOrCtrl+Digit0"),
    ]
    .into_iter()
    .enumerate()
    {
        view.insert(&MenuItem::with_id(app, id, label, true, Some(key))?, index)?;
    }
    Ok(menu)
}

pub fn menu_action(app: &AppHandle, event: tauri::menu::MenuEvent) {
    let step = match event.id().as_ref() {
        "zoom-in" => 1,
        "zoom-out" => -1,
        "zoom-reset" => 0,
        _ => return,
    };
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.eval(format!(
            "window.dispatchEvent(new CustomEvent('juriva:zoom',{{detail:{step}}}))"
        ));
    }
}
