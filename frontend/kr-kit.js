/* keyboardrum キット定義（kit-def, #2）。
 * 割り当て表・キー図レイアウトなど「キット」の定義だけを置く単一の真実。
 * DOM にも音声にも触れない。定義は不変として freeze する。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRKit = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 記号 sym はドラム譜の慣習: ● 打面（キック/スネア/タム）, × シンバル/ハット, ○ オープンハット, ⊗ クロススティック。
  // 実機どおり「ハイハットは左・ライドは右」。どの物理キーも鳴る（未マップは FALLBACK_PIECE）。
  // color は画面で使う楽器色（Web 版の領域パネルと設定窓のキーボード図・凡例で共通）。
  const ZONES = {
    hihat:    { label: "ハイハット (左手)", sym: "×", color: "#6fe3ff", keys: ["KeyQ","KeyW","KeyE","KeyR","KeyT"] },
    crash:    { label: "クラッシュ",        sym: "×", color: "#ff9f43", keys: ["KeyY","KeyU","KeyI","KeyO","KeyP","Enter","Backspace","Backquote","Digit1","Digit2","Digit3","Digit4","Digit5","Digit6","Digit7","Digit8","Digit9","Digit0","Minus","Equal","Escape","F1","F2","F3","F4","F5","F6","F7","F8","F9","F10","F11","F12","ShiftRight","ControlRight","AltRight","MetaRight","ContextMenu"] },
    snare:    { label: "スネア",            sym: "●", color: "#ffd24a", keys: ["KeyA","KeyS","KeyD","KeyF","KeyG"] },
    ride:     { label: "ライド (右手)",     sym: "×", color: "#6affc0", keys: ["KeyH","KeyJ","KeyK","KeyL","Semicolon"] },
    tomHi:    { label: "ハイタム",          sym: "●", color: "#b98bff", keys: ["KeyZ","KeyX","KeyC","KeyV","KeyB","ArrowUp"] },
    tomFloor: { label: "フロアタム",        sym: "●", color: "#8a7bff", keys: ["KeyN","KeyM","Comma","Period","Slash","ArrowDown"] },
    pedalHat: { label: "ハイハット (足)",   sym: "×", color: "#3fb8e6", keys: ["Tab","CapsLock","ShiftLeft","ControlLeft","AltLeft","MetaLeft"] },
    openhat:  { label: "オープンハット",    sym: "○", color: "#4ab8ff", keys: ["BracketLeft","BracketRight","Backslash","Quote"] },
    rim:      { label: "クロススティック",  sym: "⊗", color: "#c7ccda", keys: ["Delete","Insert","Home","End","PageUp","PageDown","ArrowLeft","ArrowRight"] },
    kick:     { label: "キック (足)",       sym: "●", color: "#ff5d5d", keys: ["Space"] },
  };
  const FALLBACK_PIECE = "rim";
  const COALESCE_MS = 14;

  const KEYMAP = {};
  for (const piece in ZONES) for (const k of ZONES[piece].keys) KEYMAP[k] = piece;

  // US 配列の物理キー位置（[code, ラベル, 幅(1=標準キー)]）。{ gap: n } は隙間。
  // JIS 固有キー（¥・ろ・変換 等）は含めない。ZONES に無いキーは FALLBACK_PIECE で鳴る。
  const LAYOUT_MAIN = [
    [["Escape","Esc",1],{gap:1},["F1","F1",1],["F2","F2",1],["F3","F3",1],["F4","F4",1],{gap:0.5},["F5","F5",1],["F6","F6",1],["F7","F7",1],["F8","F8",1],{gap:0.5},["F9","F9",1],["F10","F10",1],["F11","F11",1],["F12","F12",1]],
    [["Backquote","`",1],["Digit1","1",1],["Digit2","2",1],["Digit3","3",1],["Digit4","4",1],["Digit5","5",1],["Digit6","6",1],["Digit7","7",1],["Digit8","8",1],["Digit9","9",1],["Digit0","0",1],["Minus","-",1],["Equal","=",1],["Backspace","⌫",2]],
    [["Tab","Tab",1.5],["KeyQ","Q",1],["KeyW","W",1],["KeyE","E",1],["KeyR","R",1],["KeyT","T",1],["KeyY","Y",1],["KeyU","U",1],["KeyI","I",1],["KeyO","O",1],["KeyP","P",1],["BracketLeft","[",1],["BracketRight","]",1],["Backslash","\\",1.5]],
    [["CapsLock","Caps",1.75],["KeyA","A",1],["KeyS","S",1],["KeyD","D",1],["KeyF","F",1],["KeyG","G",1],["KeyH","H",1],["KeyJ","J",1],["KeyK","K",1],["KeyL","L",1],["Semicolon",";",1],["Quote","'",1],["Enter","Enter",2.25]],
    [["ShiftLeft","Shift",2.25],["KeyZ","Z",1],["KeyX","X",1],["KeyC","C",1],["KeyV","V",1],["KeyB","B",1],["KeyN","N",1],["KeyM","M",1],["Comma",",",1],["Period",".",1],["Slash","/",1],["ShiftRight","Shift",2.75]],
    [["ControlLeft","Ctrl",1.25],["MetaLeft","Win",1.25],["AltLeft","Alt",1.25],["Space","Space",6.25],["AltRight","Alt",1.25],["MetaRight","Win",1.25],["ContextMenu","Menu",1.25],["ControlRight","Ctrl",1.25]],
  ];
  // 6 行（メイン側と行が揃う）: F 行の隙間 / Ins 群 / Del 群 / 隙間 / ↑ / ← ↓ →
  const LAYOUT_NAV = [
    [{gap:3}],
    [["Insert","Ins",1],["Home","Home",1],["PageUp","PgUp",1]],
    [["Delete","Del",1],["End","End",1],["PageDown","PgDn",1]],
    [{gap:3}],
    [{gap:1},["ArrowUp","↑",1],{gap:1}],
    [["ArrowLeft","←",1],["ArrowDown","↓",1],["ArrowRight","→",1]],
  ];

  // 定義は不変: zone オブジェクトと keys 配列まで freeze する（利用側の書き換えを防ぐ）。
  for (const piece in ZONES) {
    Object.freeze(ZONES[piece].keys);
    Object.freeze(ZONES[piece]);
  }
  Object.freeze(ZONES);
  Object.freeze(KEYMAP);
  for (const layout of [LAYOUT_MAIN, LAYOUT_NAV]) {
    for (const row of layout) {
      for (const cell of row) Object.freeze(cell);
      Object.freeze(row);
    }
    Object.freeze(layout);
  }

  // 公開オブジェクト自体も freeze し、ZONES 等を再代入で差し替えられないようにする（KRView と同方針）。
  return Object.freeze({ ZONES, KEYMAP, FALLBACK_PIECE, COALESCE_MS, LAYOUT_MAIN, LAYOUT_NAV });
});
