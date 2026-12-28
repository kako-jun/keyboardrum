//! OS 差の変換表（唯一の場所）。
//!
//! rdev は Windows の仮想キー/スキャンコード、macOS の keycode、Linux(X11) の keycode を
//! すでに物理キー位置ベースの `rdev::Key` に正規化している。ここではその `Key` を、
//! Web 版が使う `KeyboardEvent.code`（`KeyA` 等）の文字列に 1 回だけ変換する。
//! フロント側（ZONES の正本は `frontend/kr-kit.js`。`frontend/kr-core.js` はそれを再公開する）はこの文字列だけを知っていればよい。

use rdev::Key;

/// 物理キー → `KeyboardEvent.code`。未対応（JIS 固有キー等の `Unknown`）は `None`。
pub fn code_for(key: Key) -> Option<&'static str> {
    use Key::*;
    Some(match key {
        // rdev は左右 Alt を Alt / AltGr と呼ぶ（Windows/Linux の右 Alt、macOS の右 Option）
        Alt => "AltLeft",
        AltGr => "AltRight",
        Backspace => "Backspace",
        CapsLock => "CapsLock",
        ControlLeft => "ControlLeft",
        ControlRight => "ControlRight",
        Delete => "Delete",
        DownArrow => "ArrowDown",
        UpArrow => "ArrowUp",
        LeftArrow => "ArrowLeft",
        RightArrow => "ArrowRight",
        End => "End",
        Escape => "Escape",
        F1 => "F1",
        F2 => "F2",
        F3 => "F3",
        F4 => "F4",
        F5 => "F5",
        F6 => "F6",
        F7 => "F7",
        F8 => "F8",
        F9 => "F9",
        F10 => "F10",
        F11 => "F11",
        F12 => "F12",
        Home => "Home",
        MetaLeft => "MetaLeft",
        MetaRight => "MetaRight",
        PageDown => "PageDown",
        PageUp => "PageUp",
        Return => "Enter",
        ShiftLeft => "ShiftLeft",
        ShiftRight => "ShiftRight",
        Space => "Space",
        Tab => "Tab",
        BackQuote => "Backquote",
        Num1 => "Digit1",
        Num2 => "Digit2",
        Num3 => "Digit3",
        Num4 => "Digit4",
        Num5 => "Digit5",
        Num6 => "Digit6",
        Num7 => "Digit7",
        Num8 => "Digit8",
        Num9 => "Digit9",
        Num0 => "Digit0",
        Minus => "Minus",
        Equal => "Equal",
        KeyQ => "KeyQ",
        KeyW => "KeyW",
        KeyE => "KeyE",
        KeyR => "KeyR",
        KeyT => "KeyT",
        KeyY => "KeyY",
        KeyU => "KeyU",
        KeyI => "KeyI",
        KeyO => "KeyO",
        KeyP => "KeyP",
        LeftBracket => "BracketLeft",
        RightBracket => "BracketRight",
        KeyA => "KeyA",
        KeyS => "KeyS",
        KeyD => "KeyD",
        KeyF => "KeyF",
        KeyG => "KeyG",
        KeyH => "KeyH",
        KeyJ => "KeyJ",
        KeyK => "KeyK",
        KeyL => "KeyL",
        SemiColon => "Semicolon",
        Quote => "Quote",
        BackSlash => "Backslash",
        IntlBackslash => "IntlBackslash",
        KeyZ => "KeyZ",
        KeyX => "KeyX",
        KeyC => "KeyC",
        KeyV => "KeyV",
        KeyB => "KeyB",
        KeyN => "KeyN",
        KeyM => "KeyM",
        Comma => "Comma",
        Dot => "Period",
        Slash => "Slash",
        Insert => "Insert",
        // 以下は ZONES に無く、フロント側で既定の「クロススティック」に落ちる
        // （どの物理キーも鳴る、という既存仕様を維持）
        KpReturn => "NumpadEnter",
        KpMinus => "NumpadSubtract",
        KpPlus => "NumpadAdd",
        KpMultiply => "NumpadMultiply",
        KpDivide => "NumpadDivide",
        Kp0 => "Numpad0",
        Kp1 => "Numpad1",
        Kp2 => "Numpad2",
        Kp3 => "Numpad3",
        Kp4 => "Numpad4",
        Kp5 => "Numpad5",
        Kp6 => "Numpad6",
        Kp7 => "Numpad7",
        Kp8 => "Numpad8",
        Kp9 => "Numpad9",
        KpDelete => "NumpadDecimal",
        PrintScreen => "PrintScreen",
        ScrollLock => "ScrollLock",
        Pause => "Pause",
        NumLock => "NumLock",
        F13 => "F13",
        F14 => "F14",
        F15 => "F15",
        F16 => "F16",
        F17 => "F17",
        F18 => "F18",
        F19 => "F19",
        F20 => "F20",
        F21 => "F21",
        F22 => "F22",
        F23 => "F23",
        F24 => "F24",
        Function | VolumeUp | VolumeDown | VolumeMute | BrightnessUp | BrightnessDown
        | PreviousTrack | PlayPause | PlayCd | NextTrack => "Media",
        Unknown(_) => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letters_and_basic_keys() {
        assert_eq!(code_for(Key::KeyA), Some("KeyA"));
        assert_eq!(code_for(Key::Space), Some("Space"));
        assert_eq!(code_for(Key::Return), Some("Enter"));
        assert_eq!(code_for(Key::Num0), Some("Digit0"));
        assert_eq!(code_for(Key::Dot), Some("Period"));
        assert_eq!(code_for(Key::SemiColon), Some("Semicolon"));
    }

    #[test]
    fn left_and_right_modifiers_are_distinct() {
        assert_eq!(code_for(Key::Alt), Some("AltLeft"));
        assert_eq!(code_for(Key::AltGr), Some("AltRight"));
        assert_eq!(code_for(Key::MetaLeft), Some("MetaLeft"));
        assert_eq!(code_for(Key::ShiftRight), Some("ShiftRight"));
    }

    #[test]
    fn arrows_use_web_names() {
        assert_eq!(code_for(Key::UpArrow), Some("ArrowUp"));
        assert_eq!(code_for(Key::LeftArrow), Some("ArrowLeft"));
    }

    #[test]
    fn unknown_keys_have_no_code() {
        assert_eq!(code_for(Key::Unknown(12345)), None);
    }

    #[test]
    fn text_keys_never_leak_character_info() {
        // 変換結果は物理キー名のみ。入力された文字そのもの（Event::name）は一切扱わない。
        assert!(code_for(Key::KeyA).unwrap().starts_with("Key"));
    }
}
