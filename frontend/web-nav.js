/* 公開サイト専用のページ間導線（トップ ⇔ 設定）。
 * 要素は HTML では hidden 始まりで、公開サイト（ブラウザの http/https）でのみ出す。
 * Tauri デスクトップアプリでは出さない（設定窓からトップへ遷移させない／footer-meta.js と同じ判定）。
 * 判定の正本は DESIGN.md「兄弟アプリ共通の規則」の導線の項と footer-meta.js の isWebBuild。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRWebNav = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 公開サイト（ブラウザの http/https）でだけ true。Tauri は __TAURI__ / __TAURI_INTERNALS__ で判定する
  // （Windows の WebView2 は http://tauri.localhost なのでプロトコルだけでは区別できない）。
  // footer-meta.js の isWebBuild と同じ規則。
  function isWebBuild(win) {
    if (!win || "__TAURI__" in win || "__TAURI_INTERNALS__" in win) return false;
    const proto = win.location && win.location.protocol;
    return proto === "http:" || proto === "https:";
  }

  function init(win) {
    if (!isWebBuild(win)) return;
    for (const el of win.document.querySelectorAll("[data-web-nav]")) el.hidden = false;
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") init(window);

  return { isWebBuild, init };
});
