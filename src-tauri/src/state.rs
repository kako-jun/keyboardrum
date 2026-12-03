use serde::Serialize;
use std::sync::atomic::AtomicBool;
use std::sync::Mutex;

#[derive(Clone, Serialize, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum HookStatus {
    /// 開始前
    Starting,
    Running,
    /// macOS: 入力監視（アクセシビリティ）の許可待ち。macOS でのみ生成される
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    NeedsPermission,
    /// Linux/Wayland: XWayland 経由の入力しか拾えない。Linux でのみ生成される
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    WaylandLimited,
    /// Linux: X11 の DISPLAY が無い。Linux でのみ生成される
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    Unsupported,
    Error { message: String },
}

pub struct AppState {
    pub paused: AtomicBool,
    pub hook: Mutex<HookStatus>,
}

impl Default for AppState {
    fn default() -> Self {
        Self { paused: AtomicBool::new(false), hook: Mutex::new(HookStatus::Starting) }
    }
}

#[derive(Serialize)]
pub struct Status {
    pub paused: bool,
    pub hook: HookStatus,
    pub os: &'static str,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_serializes_with_kind_tag() {
        let s = serde_json::to_string(&HookStatus::NeedsPermission).unwrap();
        assert_eq!(s, r#"{"kind":"needs_permission"}"#);
    }
}
