/* 音を鳴らす担当の非表示ウィンドウ（Tauri 専用）。
 * Rust のグローバルフックから届く打鍵（物理キー名だけ）を発音に変える。保存・送信はしない。 */
(() => {
  "use strict";
  if (!KRInput.inTauri) return;
  const { event } = window.__TAURI__;
  const filter = KRCore.createHitFilter();
  const VOLUME_KEY = "kr.volume";

  const saved = parseFloat(localStorage.getItem(VOLUME_KEY));
  if (!Number.isNaN(saved)) KRAudio.setVolume(saved);
  event.listen("kr-volume", ev => KRAudio.setVolume(ev.payload.volume));

  // グルーヴロック（#5）: 初期値は保存値（kr.groove / kr.bpm。KRState が正本）、
  // 以後の変更は設定窓からの "kr-groove" イベントで受ける（音量と同じ経路）。
  let grooveEnabled = KRState.loadGrooveEnabled(localStorage);
  let grooveBpm = KRState.loadBpm(localStorage);
  event.listen("kr-groove", ev => {
    grooveEnabled = !!ev.payload.enabled;
    grooveBpm = KRCore.normalizeBpm(ev.payload.bpm);
  });

  // 出力モード（#9。drum / speech / both）: 初期値は保存値（kr.output。KRState が正本）、
  // 以後の変更は設定窓からの "kr-output" イベントで受ける（グルーヴと同じ経路）。
  // Tauri 経路は code しか届かないので、読み上げは字名（KEY_NAMES）が背骨になる。
  function applyOutputMode(mode) {
    KRAudio.setOutputProvider(KRSpeech.outputForMode(mode, KRAudio.drumOutput(), KRAudio.createCombinedOutput));
  }
  applyOutputMode(KRState.loadOutputMode(localStorage));
  event.listen("kr-output", ev => applyOutputMode(ev.payload.mode));

  KRAudio.unlock();
  KRInput.start(({ code, down }) => {
    if (!down) { filter.release(code); return; }
    const piece = filter.press(code);
    if (!piece) return;
    if (!grooveEnabled) { KRAudio.play(piece, { code }); return; }
    // グリッドの原点は epoch（anchor = 0, Date.now() の時刻系。DESIGN.md 参照）
    const delay = KRCore.quantizeDelay(Date.now(), 0, grooveBpm);
    if (delay <= 0) KRAudio.play(piece, { code });
    else setTimeout(() => KRAudio.play(piece, { code }), delay);
  });
})();
