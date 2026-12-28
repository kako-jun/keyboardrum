/* InputAdapter（#2 の置き場）: Web / Tauri の差はここ 1 か所だけ。
 *   Web   = ページにフォーカスがある時の keydown / keyup
 *   Tauri = Rust のグローバルキーフックが emit する "kr-key"（{code, down}）
 * どちらも handler({ code, down }) に同じ形で渡す。Web の keydown は生成文字（key）も
 * 渡す（読み上げ #9 の上乗せ用。Tauri 経路は code のみ＝字名が背骨）。発音の判断（オートリピート・合流）は
 * KRCore.createHitFilter 側で行うので、ここは入力の取り込みだけ。 */
(function (root) {
  "use strict";
  const inTauri = typeof root.window !== "undefined" && "__TAURI_INTERNALS__" in root.window;
  const PREVENT = new Set(["Space","Tab","Backspace","Enter","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"]);

  // 公開オブジェクト自体を freeze し、start / tapAdapter を再代入で差し替えられない
  // ようにする（KRView / KRKit / KRCore / KRAudio と同方針）。
  root.KRInput = Object.freeze({
    inTauri,
    /** handler({code, down}) を登録する。Tauri の時は Promise（解除関数）を返す。 */
    start(handler) {
      if (inTauri) {
        return root.window.__TAURI__.event.listen("kr-key", ev => handler(ev.payload));
      }
      root.addEventListener("keydown", e => {
        if (e.repeat) return; // オートリピート無視（1押下=1打）
        if (PREVENT.has(e.code)) e.preventDefault(); // スクロール/ナビ抑止
        handler({ code: e.code, key: e.key, down: true });
      });
      root.addEventListener("keyup", e => handler({ code: e.code, down: false }));
      return Promise.resolve(() => {});
    },
    /** tap の InputAdapter: bindings = [{ piece, el }] の各 el の pointerdown で
     *  handler({ piece, down: true, tap: true }) を呼ぶ。戻り値は解除関数。 */
    tapAdapter(bindings, handler) {
      const bound = bindings.map(({ piece, el }) => {
        const onDown = e => {
          e.preventDefault();
          handler({ piece, down: true, tap: true });
        };
        el.addEventListener("pointerdown", onDown);
        return { el, onDown };
      });
      return () => { for (const { el, onDown } of bound) el.removeEventListener("pointerdown", onDown); };
    },
  });
})(typeof self !== "undefined" ? self : this);
