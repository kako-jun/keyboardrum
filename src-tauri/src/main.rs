#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod hook;
mod keymap;
mod state;

use state::{AppState, Status};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
fn get_status(state: tauri::State<Arc<AppState>>) -> Status {
    Status {
        paused: state.paused.load(Ordering::Relaxed),
        hook: state.hook.lock().unwrap().clone(),
        os: std::env::consts::OS,
    }
}

#[tauri::command]
fn set_paused(app: AppHandle, paused: bool) {
    apply_paused(&app, paused);
}

fn apply_paused(app: &AppHandle, paused: bool) {
    let state = app.state::<Arc<AppState>>();
    state.paused.store(paused, Ordering::Relaxed);
    if let Some(item) = app.try_state::<PauseItem>() {
        let _ = item.0.set_text(if paused { "再開" } else { "一時停止" });
    }
    let _ = app.emit("kr-state", serde_json::json!({ "paused": paused }));
}

struct PauseItem(MenuItem<tauri::Wry>);

fn open_settings(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("settings.html".into()))
        .title("keyboardrum")
        .inner_size(980.0, 720.0)
        .min_inner_size(760.0, 560.0)
        .build();
}

fn main() {
    let app = tauri::Builder::default()
        .manage(Arc::new(AppState::default()))
        .invoke_handler(tauri::generate_handler![get_status, set_paused])
        .setup(|app| {
            // macOS: Dock に出さずメニューバー常駐にする
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            // 音を鳴らす担当の非表示ウィンドウ（Web Audio は webview 内で動く）
            #[allow(unused_mut)] // Windows だけ追加の引数を足す
            let mut audio = WebviewWindowBuilder::new(
                app,
                "audio",
                WebviewUrl::App("audio.html".into()),
            )
            .title("keyboardrum audio")
            .visible(false)
            .inner_size(100.0, 100.0);
            // WebView2 は既定だとユーザー操作前の音声再生を止めるので許可する
            #[cfg(target_os = "windows")]
            {
                audio = audio.additional_browser_args(
                    "--autoplay-policy=no-user-gesture-required --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection",
                );
            }
            audio.build()?;

            let settings = MenuItem::with_id(app, "settings", "設定を開く", true, None::<&str>)?;
            let pause = MenuItem::with_id(app, "pause", "一時停止", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "終了", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let menu = Menu::with_items(app, &[&settings, &pause, &sep, &quit])?;
            app.manage(PauseItem(pause));

            TrayIconBuilder::new()
                .icon(app.default_window_icon().cloned().ok_or("no icon")?)
                .tooltip("keyboardrum")
                .menu(&menu)
                .on_menu_event(|app, ev| match ev.id().as_ref() {
                    "settings" => open_settings(app),
                    "pause" => {
                        let now = app.state::<Arc<AppState>>().paused.load(Ordering::Relaxed);
                        apply_paused(app, !now);
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            hook::start(app.handle().clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building keyboardrum");

    app.run(|_app, event| {
        // 窓を全部閉じても常駐し続ける（終了はトレイの「終了」だけ）
        if let RunEvent::ExitRequested { api, code, .. } = event {
            if code.is_none() {
                api.prevent_exit();
            }
        }
    });
}
