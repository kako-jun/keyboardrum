/* 公開サイト専用のフッタ: 左に訪問カウンタ(N views)、右にビルド日(vYYYY-MM-DD)。
 * Tauri デスクトップアプリでは何も出さず、何も取得しない（DESIGN.md「フッタ」参照）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRFooterMeta = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const COUNTER_URL = "https://api.nostalgic.llll-ll.com/visit?action=increment&id=keyboardrum-663f54e8&format=text";

  // 公開サイト（ブラウザの http/https）でだけ true。Tauri は __TAURI__ / __TAURI_INTERNALS__ で判定する
  // （Windows の WebView2 は http://tauri.localhost なのでプロトコルだけでは区別できない）。
  function isWebBuild(win) {
    if (!win || "__TAURI__" in win || "__TAURI_INTERNALS__" in win) return false;
    const proto = win.location && win.location.protocol;
    return proto === "http:" || proto === "https:";
  }

  // 応答本文が数字だけのときだけ "1,234" 形式にして返す。それ以外は null。
  function formatCount(body) {
    const t = String(body).trim();
    return /^\d+$/.test(t) ? Number(t).toLocaleString() : null;
  }

  function formatVersion(data) {
    return data && typeof data.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? "v" + data.date : null;
  }

  async function init(win, fetchFn) {
    const doc = win.document;
    if (!isWebBuild(win)) return;
    const box = doc.getElementById("footer-meta");
    const counter = doc.getElementById("visit-counter");
    const count = doc.getElementById("visit-count");
    const version = doc.getElementById("build-version");
    if (!box) return;
    box.hidden = false;

    const visit = (async () => {
      try {
        const res = await fetchFn(COUNTER_URL, { cache: "no-store" });
        if (!res.ok) return;
        const text = formatCount(await res.text());
        if (text === null) return;
        count.textContent = text;
        counter.hidden = false;
      } catch { /* カウンタは任意。失敗しても何も出さない */ }
    })();
    const build = (async () => {
      try {
        const res = await fetchFn("build-date.json", { cache: "no-store" });
        if (!res.ok) return;
        const v = formatVersion(await res.json());
        if (v === null) return;
        version.textContent = v;
        version.hidden = false;
      } catch { /* ファイルが無ければ非表示 */ }
    })();
    await Promise.all([visit, build]);
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") init(window, window.fetch.bind(window));

  return { COUNTER_URL, isWebBuild, formatCount, formatVersion, init };
});
