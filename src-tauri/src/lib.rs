use serde_json::Value;
use std::{
    fs::File,
    io::{self, Read, Write},
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};
use tauri::{
    menu::{MenuBuilder, SubmenuBuilder},
    Manager, WebviewWindow,
};
use tempfile::NamedTempFile;

const LIMIT: usize = 8 * 1024 * 1024;
struct Ready(AtomicBool);

fn read_project(path: &Path) -> io::Result<String> {
    let mut contents = Vec::new();
    File::open(path)?
        .take((LIMIT + 1) as u64)
        .read_to_end(&mut contents)?;
    if contents.len() > LIMIT {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "8 MiB"));
    }
    String::from_utf8(contents).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
}
fn write_file(path: &Path, text: &str) -> io::Result<()> {
    let directory = path.parent().ok_or(io::ErrorKind::InvalidInput)?;
    let mut tmp = NamedTempFile::new_in(directory)?;
    tmp.write_all(text.as_bytes())?;
    tmp.as_file().sync_all()?;
    tmp.persist(path)?;
    Ok(())
}
fn dictionary(lang: &str) -> Value {
    serde_json::from_str(if lang == "ru" {
        include_str!("../../locales/ru.json")
    } else {
        include_str!("../../locales/en.json")
    })
    .expect("invalid bundled translations")
}
fn menu(window: &WebviewWindow, lang: &str) -> tauri::Result<()> {
    let strings = dictionary(lang);
    let t = |k: &str| strings[k].as_str().expect("missing menu translation");
    let file = SubmenuBuilder::new(window, t("file"))
        .text("add-sheet", t("addSheet"))
        .text("open", t("openMenu"))
        .text("save", t("saveMenu"))
        .text("svg-export", t("svgMenu"))
        .separator()
        .text("print", t("printMenu"))
        .build()?;
    let edit = SubmenuBuilder::new(window, t("edit"))
        .text("undo", t("undo"))
        .text("redo", t("redo"))
        .separator()
        .text("copy", t("copy"))
        .text("paste", t("paste"))
        .text("selectAll", t("selectAll"))
        .build()?;
    let langs = SubmenuBuilder::new(window, t("language"))
        .text("system", t("system"))
        .text("ru", "Русский")
        .text("en", "English")
        .build()?;
    window.set_menu(
        MenuBuilder::new(window)
            .items(&[&file, &edit, &langs])
            .build()?,
    )?;
    Ok(())
}

#[tauri::command]
async fn file_action(
    window: WebviewWindow,
    action: String,
    data: String,
) -> Result<Option<String>, String> {
    if window.label() != "main" || data.len() > LIMIT * 2 {
        return Err("Invalid editor request".into());
    }
    #[cfg(feature = "desktop-smoke")]
    eprintln!("Smoke command: {action}");
    match action.as_str() {
        "ready" | "language" => {
            window
                .state::<MenuLanguage>()
                .0
                .store(data == "ru", Ordering::Release);
            menu(&window, &data).map_err(|e| e.to_string())?;
            window.state::<Ready>().0.store(true, Ordering::Release);
            #[cfg(feature = "desktop-smoke")]
            if action == "ready" {
                window
                    .eval(include_str!("../../tests/desktop-smoke.js"))
                    .map_err(|e| e.to_string())?;
            }
        }
        #[cfg(feature = "desktop-smoke")]
        "smoke-diagnostic" => {
            eprintln!(
                "Test WebView: {}",
                data.chars().take(500).collect::<String>()
            );
        }
        #[cfg(feature = "desktop-smoke")]
        "smoke-result" => {
            eprintln!("Desktop smoke: {data}");
            window.app_handle().exit(if data == "ok" { 0 } else { 1 });
        }
        "openProject" => {
            if let Some(file) = rfd::AsyncFileDialog::new()
                .add_filter("JSON", &["json"])
                .pick_file()
                .await
            {
                return read_project(file.path())
                    .map(Some)
                    .map_err(|e| e.to_string());
            }
        }
        "saveSVG" | "saveProject" => {
            let ext = if action == "saveSVG" { "svg" } else { "json" };
            let languages = window.state::<MenuLanguage>();
            let dict = dictionary(if languages.0.load(Ordering::Acquire) {
                "ru"
            } else {
                "en"
            });
            let name = dict[if ext == "svg" { "svgName" } else { "jsonName" }]
                .as_str()
                .unwrap();
            if let Some(file) = rfd::AsyncFileDialog::new()
                .set_file_name(name)
                .add_filter(ext, &[ext])
                .save_file()
                .await
            {
                write_file(file.path(), &data).map_err(|e| e.to_string())?;
            }
        }

        "close" => window.destroy().map_err(|e| e.to_string())?,
        _ => return Err("Unknown editor action".into()),
    }
    Ok(None)
}
struct MenuLanguage(AtomicBool);

pub fn run() {
    tauri::Builder::default()
        .manage(Ready(AtomicBool::new(false)))
        .manage(MenuLanguage(AtomicBool::new(false)))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            let config = &app.config().app.windows[0];
            let window = tauri::WebviewWindowBuilder::from_config(app, config)?;
            #[cfg(feature = "desktop-smoke")]
            let window = window.data_directory(
                std::env::var_os("FLOWCHART_TEST_DIR")
                    .expect("isolated test profile")
                    .into(),
            );
            #[cfg(feature = "desktop-smoke")]
            let window = window.on_page_load(|webview, payload| {
                eprintln!("Test navigation: {:?} {}", payload.event(), payload.url());
                if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished) {
                    let _ = webview.eval(
                        r#"window.__TAURI__.core.invoke('file_action', {
                        action:'smoke-diagnostic',
                        data:JSON.stringify({origin:location.origin,ready:document.readyState,
                        editor:typeof zoomAt,lang:document.documentElement.lang,
                        warning:document.getElementById('status')?.textContent})
                    })"#,
                    );
                }
            });
            window
                .on_navigation(|url| {
                    let local = (url.scheme() == "tauri" && url.host_str() == Some("localhost"))
                        || (matches!(url.scheme(), "https" | "http")
                            && url.host_str() == Some("tauri.localhost"));
                    #[cfg(feature = "desktop-smoke")]
                    eprintln!("Test navigation decision: {local} {url}");
                    local && matches!(url.path(), "/" | "/index.html" | "")
                })
                .build()?;
            Ok(())
        })
        .on_menu_event(|app, event| {
            if let Some(window) = app.get_webview_window("main") {
                let id = event.id().as_ref();
                if [
                    "open",
                    "save",
                    "print",
                    "svg-export",
                    "add-sheet",
                    "undo",
                    "redo",
                    "copy",
                    "paste",
                    "selectAll",
                    "ru",
                    "en",
                    "system",
                ]
                .contains(&id)
                {
                    let _ = window.eval(format!("desktopMenu({})", serde_json::json!(id)));
                }
            }
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.state::<Ready>().0.load(Ordering::Acquire) {
                    if let Some(webview) = window.get_webview_window("main") {
                        if webview.eval("closeDesktopWindow()").is_ok() {
                            api.prevent_close();
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![file_action])
        .run(tauri::generate_context!())
        .expect("desktop editor startup failed");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn replaces_file_and_bounds_utf8_input() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.json");
        write_file(&path, "first").unwrap();
        write_file(&path, "second").unwrap();
        assert_eq!(read_project(&path).unwrap(), "second");
        std::fs::write(&path, vec![0; LIMIT + 1]).unwrap();
        assert!(read_project(&path).is_err());
        std::fs::write(&path, [0xff]).unwrap();
        assert!(read_project(&path).is_err());
    }
}
