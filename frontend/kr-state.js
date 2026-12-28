/* Web 版のオンオフ（一時停止）状態の共有。正本は localStorage の "kr.paused"。
 * 設定窓（app-settings.js）が書き、トップページ（app-web.js）が読む。
 * 音量（kr.volume）・言語（kr.lang）と同じ「ページ間は localStorage で共有」の流儀。
 * Tauri 版は Rust 側の状態が正本なので、この共有は Web 版でのみ使う。
 * グルーヴロック（#5）のオンオフ "kr.groove" と BPM "kr.bpm" も同じ流儀でここが正本。
 * Tauri 版は一時停止と違い Rust 側に状態が無いため、設定窓が "kr-groove" イベントで
 * 音声窓（app-audio.js）へ伝え、音声窓は起動時にこの保存値から初期化する（音量と同じ）。
 * 出力モード（#9）"kr.output"（drum / speech / both）も同じ流儀で、Tauri 版は
 * "kr-output" イベントで音声窓へ伝える。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRState = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PAUSED_KEY = "kr.paused";

  // 保存済みの一時停止状態を読む（未保存・壊れた値は「一時停止していない」として扱う）
  function loadPaused(storage) {
    try {
      return storage.getItem(PAUSED_KEY) === "1";
    } catch {
      return false;
    }
  }

  function savePaused(storage, paused) {
    try {
      storage.setItem(PAUSED_KEY, paused ? "1" : "0");
    } catch {
      /* 保存できなくても、そのページ内の表示・発音制御は呼び出し側の状態で続く */
    }
  }

  // 発音ゲート：一時停止中は play を呼ばない。戻り値は実際に鳴らしたかどうか。
  // 毎回ストレージを読むので、設定窓で切り替えた状態がトップページにもそのまま効く。
  function playUnlessPaused(storage, play, piece) {
    if (loadPaused(storage)) return false;
    play(piece);
    return true;
  }

  const GROOVE_KEY = "kr.groove";
  const BPM_KEY = "kr.bpm";
  // BPM の範囲・既定は KRCore（GROOVE_MIN_BPM 等）が正本。ここは kr-core を読まない
  // ページ・テストからも単独で使えるよう、同じ値を複製する（変えるときは両方変える）。
  const BPM_DEFAULT = 120;
  const BPM_MIN = 40;
  const BPM_MAX = 240;

  function normalizeBpmValue(bpm) {
    // 空文字・空白のみの文字列と null は Number() で 0 になり下限へ倒れてしまうので、
    // 数値化の前に「壊れた値」として既定値にする（KRCore.normalizeBpm と同じ規則）
    if (bpm === null || bpm === undefined) return BPM_DEFAULT;
    if (typeof bpm === "string" && bpm.trim() === "") return BPM_DEFAULT;
    const n = Number(bpm);
    if (!Number.isFinite(n)) return BPM_DEFAULT;
    return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(n)));
  }

  // 保存済みのグルーヴロック状態を読む（未保存・壊れた値は「オフ（生モード）」として扱う）
  function loadGrooveEnabled(storage) {
    try {
      return storage.getItem(GROOVE_KEY) === "1";
    } catch {
      return false;
    }
  }

  function saveGrooveEnabled(storage, enabled) {
    try {
      storage.setItem(GROOVE_KEY, enabled ? "1" : "0");
    } catch {
      /* 保存できなくても、そのページ内の発音制御は呼び出し側の状態で続く */
    }
  }

  // 保存済みの BPM を読む（未保存・壊れた値は既定 120、範囲外は範囲内に収める）
  function loadBpm(storage) {
    try {
      const raw = storage.getItem(BPM_KEY);
      if (raw === null || raw === undefined) return BPM_DEFAULT;
      return normalizeBpmValue(raw);
    } catch {
      return BPM_DEFAULT;
    }
  }

  // BPM を正規化して保存し、正規化後の値を返す
  function saveBpm(storage, bpm) {
    const normalized = normalizeBpmValue(bpm);
    try {
      storage.setItem(BPM_KEY, String(normalized));
    } catch {
      /* 保存できなくても、正規化後の値は呼び出し側で使える */
    }
    return normalized;
  }

  const OUTPUT_KEY = "kr.output";
  const OUTPUT_MODES = ["drum", "speech", "both"];
  const OUTPUT_DEFAULT = "drum";

  function normalizeOutputMode(mode) {
    return OUTPUT_MODES.includes(mode) ? mode : OUTPUT_DEFAULT;
  }

  // 保存済みの出力モードを読む（未保存・壊れた値は "drum" として扱う）
  function loadOutputMode(storage) {
    try {
      return normalizeOutputMode(storage.getItem(OUTPUT_KEY));
    } catch {
      return OUTPUT_DEFAULT;
    }
  }

  // 出力モードを正規化して保存し、正規化後の値を返す
  function saveOutputMode(storage, mode) {
    const normalized = normalizeOutputMode(mode);
    try {
      storage.setItem(OUTPUT_KEY, normalized);
    } catch {
      /* 保存できなくても、正規化後の値は呼び出し側で使える */
    }
    return normalized;
  }

  return { PAUSED_KEY, loadPaused, savePaused, playUnlessPaused, GROOVE_KEY, BPM_KEY, loadGrooveEnabled, saveGrooveEnabled, loadBpm, saveBpm, OUTPUT_KEY, loadOutputMode, saveOutputMode };
});
