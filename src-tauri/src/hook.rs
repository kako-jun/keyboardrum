//! グローバルキーフック。打鍵は「物理キー名＋押/離」だけを自分のウィンドウへ emit する。
//! 文字内容（rdev の Event::name）は読まない・保存しない・外部へ送らない。

use crate::keymap::code_for;
use crate::state::{AppState, HookStatus};
use rdev::{listen, Event, EventType};
use serde::Serialize;
use std::sync::atomic::Ordering;
use std::sync::Arc;
#[cfg(target_os = "macos")]
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize)]
struct KeyPayload {
    code: &'static str,
    down: bool,
}

#[cfg(target_os = "macos")]
mod mac {
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        pub fn CGPreflightListenEventAccess() -> bool;
        pub fn CGRequestListenEventAccess() -> bool;
    }
    pub fn granted() -> bool {
        unsafe { CGPreflightListenEventAccess() }
    }
    pub fn request() {
        unsafe {
            CGRequestListenEventAccess();
        }
    }
}

fn set_status(app: &AppHandle, st: HookStatus) {
    let state = app.state::<Arc<AppState>>();
    *state.hook.lock().unwrap() = st.clone();
    let _ = app.emit("kr-hook", st);
}

/// フックを別スレッドで開始する。状態は AppState.hook に反映（設定窓が案内を出す）。
pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        #[cfg(target_os = "macos")]
        {
            // 権限が無いまま listen すると macOS は黙って何も届けない。許可されるまで待ってから開始。
            if !mac::granted() {
                mac::request();
                set_status(&app, HookStatus::NeedsPermission);
                while !mac::granted() {
                    std::thread::sleep(Duration::from_secs(2));
                }
            }
            // Tauri はメインスレッド以外から listen するため必須（無いと macOS で落ちる）
            rdev::set_is_main_thread(false);
        }
        #[cfg(target_os = "linux")]
        {
            if std::env::var_os("DISPLAY").is_none() {
                set_status(&app, HookStatus::Unsupported);
                return;
            }
            if std::env::var("XDG_SESSION_TYPE").map(|v| v == "wayland").unwrap_or(false) {
                // XWayland 経由のイベントしか届かない。動くが一部しか拾えないため警告を出し続ける
                set_status(&app, HookStatus::WaylandLimited);
            } else {
                set_status(&app, HookStatus::Running);
            }
        }
        #[cfg(not(target_os = "linux"))]
        set_status(&app, HookStatus::Running);

        let handle = app.clone();
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            listen(move |ev: Event| on_event(&handle, ev))
        }));
        match result {
            Ok(Ok(())) => {}
            Ok(Err(e)) => set_status(&app, HookStatus::Error { message: format!("{e:?}") }),
            Err(_) => set_status(
                &app,
                HookStatus::Error { message: "keyboard hook panicked".into() },
            ),
        }
    });
}

fn on_event(app: &AppHandle, ev: Event) {
    let (key, down) = match ev.event_type {
        EventType::KeyPress(k) => (k, true),
        EventType::KeyRelease(k) => (k, false),
        _ => return,
    };
    let code = code_for(key).unwrap_or("Unknown");
    let state = app.state::<Arc<AppState>>();
    // 一時停止中は押下を捨てる。離す方は常に通す（JS 側の押下状態が取り残されないように）。
    if down && state.paused.load(Ordering::Relaxed) {
        return;
    }
    let payload = KeyPayload { code, down };
    // 自分の窓（音を鳴らす窓・設定窓）にだけ送る。ログにも残さない。
    let _ = app.emit_to("audio", "kr-key", payload.clone());
    let _ = app.emit_to("settings", "kr-key", payload);
}
