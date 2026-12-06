/* Web 版のオンオフ（一時停止）状態の共有。正本は localStorage の "kr.paused"。
 * 設定窓（app-settings.js）が書き、トップページ（app-web.js）が読む。
 * 音量（kr.volume）・言語（kr.lang）と同じ「ページ間は localStorage で共有」の流儀。
 * Tauri 版は Rust 側の状態が正本なので、この共有は Web 版でのみ使う。 */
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

  return { PAUSED_KEY, loadPaused, savePaused, playUnlessPaused };
});
