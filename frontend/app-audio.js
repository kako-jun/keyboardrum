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

  KRAudio.unlock();
  KRInput.start(({ code, down }) => {
    if (!down) { filter.release(code); return; }
    const piece = filter.press(code);
    if (piece) KRAudio.play(piece);
  });
})();
