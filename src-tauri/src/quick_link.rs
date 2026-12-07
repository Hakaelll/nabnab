use tauri::{AppHandle, Emitter, EventTarget, Manager, Webview};

const OVERLAY: &str = "quick-link";
const EVENT: &str = "quick-link-submitted";

#[derive(Default)]
pub struct QuickLink {
    #[cfg(windows)]
    shortcut: std::sync::Mutex<Option<crate::desktop_shortcut::Shortcut>>,
}

#[cfg(windows)]
fn show(app: &AppHandle) -> tauri::Result<()> {
    use tauri::{PhysicalPosition, WebviewUrl, WebviewWindowBuilder};
    if let Some(window) = app.get_webview_window(OVERLAY) {
        return window.set_focus();
    }
    let (english, opaque) = {
        let state = app.state::<std::sync::Arc<crate::AppState>>();
        let repository = state.repository.lock().unwrap();
        repository.as_ref().map_or((false, false), |repo| {
            (repo.data.settings.language == "en", repo.data.settings.reduced_transparency)
        })
    };
    let cursor = app.cursor_position()?;
    let monitor = app.monitor_from_point(cursor.x, cursor.y)?.or(app.primary_monitor()?);
    let window = WebviewWindowBuilder::new(app, OVERLAY, WebviewUrl::App("quick-link.html".into()))
        .title("nabnab")
        .initialization_script(format!("globalThis.quickLinkAppearance = {{english:{english}, opaque:{opaque}}};"))
        .inner_size(496., 80.)
        .decorations(false)
        .resizable(false)
        .shadow(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible(false)
        .build()?;
    let overlay = window.clone();
    window.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::Focused(false)) {
            let overlay = overlay.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_millis(120)).await;
                if matches!(overlay.is_focused(), Ok(false)) { let _ = overlay.destroy(); }
            });
        }
    });
    let placement = (|| {
        if let Some(monitor) = monitor {
            let area = monitor.work_area();
            let size = window.outer_size()?;
            window.set_position(PhysicalPosition::new(
                area.position.x + area.size.width.saturating_sub(size.width) as i32 / 2,
                area.position.y + area.size.height.saturating_sub(size.height) as i32 / 4,
            ))?;
        }
        window.show()?;
        window.set_focus()
    })();
    if placement.is_err() { let _ = window.destroy(); }
    placement
}

#[tauri::command]
pub fn quick_link_register(app: AppHandle, webview: Webview) -> Result<(), String> {
    if webview.label() != "main" { return Err("The quick link shortcut belongs to the main view.".into()); }
    #[cfg(windows)]
    {
        use crate::desktop_shortcut::Shortcut;
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::VK_SPACE;
        let state = app.state::<QuickLink>();
        let mut shortcut = state.shortcut.lock().unwrap();
        if shortcut.is_none() {
            let app = app.clone();
            *shortcut = Some(Shortcut::register(false, &[(VK_SPACE as u32, "Ctrl+Space")],
                "Ctrl+Space is already in use by another application.", move || {
                    let task = app.clone();
                    let _ = app.run_on_main_thread(move || {
                        if let Err(error) = show(&task) { let _ = task.emit("app-warning", error.to_string()); }
                    });
                })?);
        }
    }
    #[cfg(not(windows))]
    let _ = app;
    Ok(())
}

#[tauri::command]
pub fn quick_link_close(app: AppHandle, webview: Webview, url: Option<String>) -> Result<(), String> {
    if webview.label() != OVERLAY { return Err("Only the quick link window can submit an entry.".into()); }
    if let Some(url) = url {
        let parsed = url::Url::parse(&url).map_err(|_| "INVALID_QUICK_LINK")?;
        if url.len() > 8192 || !matches!(parsed.scheme(), "http" | "https") || parsed.host().is_none()
            || !parsed.username().is_empty() || parsed.password().is_some() {
            return Err("INVALID_QUICK_LINK".into());
        }
        crate::playback_mini::restore_main_view(&app)?;
        app.emit_to(EventTarget::webview("main"), EVENT, parsed.as_str()).map_err(|error| error.to_string())?;
    }
    webview.window().destroy().map_err(|error| error.to_string())
}

pub fn shutdown(app: &AppHandle) {
    #[cfg(windows)]
    app.state::<QuickLink>().shortcut.lock().unwrap().take();
    if let Some(window) = app.get_webview_window(OVERLAY) { let _ = window.destroy(); }
}
