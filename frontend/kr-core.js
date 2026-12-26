/* keyboardrum 共有コア（Web 版・音声窓・設定窓で共通）。
 * DOM にも音声にも触れない純粋な部分だけを置く（vitest で検証する）。
 * 割り当て表 ZONES は全アプリ・全画面の単一の真実。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRCore = api;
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

  /** 純粋関数: 物理キー名 → パーツ（KEYMAP の厳密な参照のみ）。
   *  マップ済みならそのパーツ、未マップなら null（route としては無視する）。
   *  「どの物理キーも鳴る」フォールバックは pieceFor 側の政策で、ここには混ぜない。 */
  function routeKey(code) {
    // KEYMAP 自身のキーだけを引く（"constructor" 等の Object.prototype 継承キーを未マップとして扱う）
    return Object.prototype.hasOwnProperty.call(KEYMAP, code) ? KEYMAP[code] : null;
  }

  /** 純粋関数: 同一パーツの合流判定。
   *  lastHit はパーツ名 → 最終発音時刻のマップ（createHitFilter が保持する形）。
   *  そのパーツが coalesceMs（既定 COALESCE_MS = 14ms）窓の中に発音済みなら true。
   *  未発音（lastHit に無い）なら false。異なるパーツは各自の時刻で判定するので干渉しない。 */
  function shouldCoalesce(piece, now, lastHit, coalesceMs) {
    const windowMs = coalesceMs ?? COALESCE_MS;
    const last = lastHit ? lastHit[piece] : undefined;
    if (last === undefined || last === null) return false;
    return now - last < windowMs;
  }

  /** 物理キー名 → パーツ。未マップは FALLBACK_PIECE（無音キーをゼロに）。 */
  function pieceFor(code) {
    return routeKey(code) || FALLBACK_PIECE;
  }

  // ---------- グルーヴロック（量子化, #5） ----------
  // クロックと量子化境界の設計は DESIGN.md「グルーヴロック（量子化）」が正本。
  // 要点: グリッドは anchor（原点）+ n × stepMs の点列。stepMs = 60000 / BPM / 4（16分音符）。
  // 演奏経路は anchor = 0（UNIX epoch, Date.now() の時刻系）に固定する。ページ・窓ごとに
  // 原点が違う performance.now() 系では位相が揃わないため使わない。
  const GROOVE_DEFAULT_BPM = 120;
  const GROOVE_MIN_BPM = 40;
  const GROOVE_MAX_BPM = 240;
  const GROOVE_DIVISION = 4; // 1拍を何等分するか（4 = 16分音符）

  /** 純粋関数: BPM の正規化。有限な数値は四捨五入して [MIN, MAX] に収め、
   *  それ以外（NaN・非数・無限大）は既定値にする。
   *  空文字・空白のみの文字列と null は Number() で 0 になり下限へ倒れてしまうので、
   *  数値化の前に「壊れた値」として既定値にする（kr-state の normalizeBpmValue と同じ規則）。 */
  function normalizeBpm(bpm) {
    if (bpm === null || bpm === undefined) return GROOVE_DEFAULT_BPM;
    if (typeof bpm === "string" && bpm.trim() === "") return GROOVE_DEFAULT_BPM;
    const n = Number(bpm);
    if (!Number.isFinite(n)) return GROOVE_DEFAULT_BPM;
    return Math.min(GROOVE_MAX_BPM, Math.max(GROOVE_MIN_BPM, Math.round(n)));
  }

  /** 純粋関数: 16分グリッドの間隔（ms）。 */
  function grooveStepMs(bpm) {
    return 60000 / normalizeBpm(bpm) / GROOVE_DIVISION;
  }

  /** 純粋関数: 時刻 time（ms）を最も近いグリッド点 anchor + n × stepMs に吸着させた時刻。
   *  ちょうど中点のときは後ろ（未来）のグリッド点に寄せる（Math.round の半数切り上げ）。
   *  anchor は既定 0（epoch）。 */
  function quantizeTime(time, anchor, bpm) {
    const origin = anchor ?? 0;
    const step = grooveStepMs(bpm);
    return origin + Math.round((time - origin) / step) * step;
  }

  /** 純粋関数: 時刻 time の打鍵をグリッドに乗せるために待つ遅延（ms）。
   *  最も近いグリッド点が過去のときは過去には鳴らせないので 0（即時）。
   *  したがって戻り値は常に 0 以上 stepMs / 2 以下。 */
  function quantizeDelay(time, anchor, bpm) {
    return Math.max(0, quantizeTime(time, anchor, bpm) - time);
  }

  /** 発音フィルタ。1押下＝1打（オートリピート無視）＋同一パーツ合流。
   *  press(code) は鳴らすべきパーツ名、鳴らさないなら null。release(code) で再武装。
   *  now は注入可能（テスト用）。 */
  function createHitFilter(opts) {
    const now = (opts && opts.now) || (() => performance.now());
    const windowMs = (opts && opts.coalesceMs) || COALESCE_MS;
    const pressed = new Set();
    const lastHit = {};
    const stats = { total: 0, coalesced: 0, hits: {} };
    return {
      stats,
      press(code) {
        if (pressed.has(code)) return null; // オートリピート
        pressed.add(code);
        const piece = pieceFor(code);
        const t = now();
        if (shouldCoalesce(piece, t, lastHit, windowMs)) { stats.coalesced++; return null; }
        lastHit[piece] = t;
        stats.total++;
        stats.hits[piece] = (stats.hits[piece] || 0) + 1;
        return piece;
      },
      /** タップ（pointerdown）用。パーツ名を直接受け、オートリピート判定も同一パーツの合流窓も通さない
       *  （指ごとに独立した 1 打。押し続けの再発火が無く、同時の指を間引かない）。stats だけ更新して piece を返す。 */
      tap(piece) {
        if (!ZONES[piece]) return null;
        stats.total++;
        stats.hits[piece] = (stats.hits[piece] || 0) + 1;
        return piece;
      },
      release(code) { pressed.delete(code); },
      reset() { pressed.clear(); },
    };
  }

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

  return { ZONES, KEYMAP, FALLBACK_PIECE, COALESCE_MS, routeKey, shouldCoalesce, pieceFor, createHitFilter, LAYOUT_MAIN, LAYOUT_NAV, GROOVE_DEFAULT_BPM, GROOVE_MIN_BPM, GROOVE_MAX_BPM, GROOVE_DIVISION, normalizeBpm, grooveStepMs, quantizeTime, quantizeDelay };
});
