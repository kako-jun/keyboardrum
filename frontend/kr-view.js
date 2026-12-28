/* keyboardrum view（#2）: トップ画面のキットパネルの生成と表示更新だけを担う。
 * 発音・入力の判断は持たない。記号（sym）は KRKit.ZONES から引く。 */
(function (root, factory) {
  const kit = typeof module === "object" && module.exports ? require("./kr-kit.js") : root.KRKit;
  const api = factory(root, kit);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRView = api;
})(typeof self !== "undefined" ? self : this, function (root, kit) {
  "use strict";
  const { ZONES } = kit;

  // キットパネルの並びと全幅指定は view 側の定義。
  const ORDER = ["hihat","crash","snare","ride","tomHi","tomFloor","pedalHat","openhat","rim","kick"];
  const FULL = new Set(["rim","kick"]);

  /** キットパネルを kitEl に生成し、表示更新の API を返す。
   *  戻り値: { flash(piece), setCount(n), cells }（cells は piece → 要素）。 */
  function createKitView({ kitEl, tickerEl, countEl }) {
    const doc = root.document;
    const cells = {};
    for (const piece of ORDER) {
      const z = ZONES[piece];
      const el = doc.createElement("div");
      el.className = "zone p-" + piece;
      el.style.setProperty("--c", z.color);
      if (FULL.has(piece)) el.style.gridColumn = "1 / span 2";
      // 割り当てキー一覧はトップに出さない（どのキーがどの楽器かは設定画面のキー図が担う）
      el.innerHTML = `<span class="sym">${z.sym}</span><span class="name">${z.label}</span>`;
      kitEl.appendChild(el);
      cells[piece] = el;
    }

    let ticker = "";
    return {
      cells,
      flash(piece) {
        const el = cells[piece];
        if (el) { el.classList.add("hit"); setTimeout(() => el.classList.remove("hit"), 70); }
        ticker = (((ZONES[piece] && ZONES[piece].sym) || "·") + ticker).slice(0, 60);
        tickerEl.textContent = ticker;
      },
      setCount(n) { countEl.textContent = n; },
    };
  }

  return { createKitView, ORDER, FULL };
});
