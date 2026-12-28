/* keyboardrum view（#2）: トップ画面のキットパネルの生成と表示更新だけを担う。
 * 発音・入力の判断は持たない。記号（sym）は KRKit.ZONES から引く。 */
(function (root, factory) {
  // CJS 経路では require の失敗（MODULE_NOT_FOUND）が下のガードより先に落ちてしまうため、
  // try/catch で包み、kr-kit.js 自体が無い場合だけ「未読込」として扱ってブラウザ経路と
  // 同じ明示的なエラーに一本化する。MODULE_NOT_FOUND でも、見つからなかったのが
  // kr-kit.js の内部 require の依存とは限らないため、コードだけで判定せず
  // require.resolve で kr-kit.js 自体の有無を確かめる: resolve が成功するのに require が
  // MODULE_NOT_FOUND なら内部依存の問題なので元のエラーをそのまま再 throw し、
  // resolve 自体が失敗した場合だけ未読込（kit = null）として下のガードに委ねる。
  // kr-kit.js が存在して内部で throw した・構文エラー等のそれ以外のエラーも同様に
  // 未読込と誤報せず、元のエラーをそのまま再 throw する。
  let kit = null;
  if (typeof module === "object" && module.exports) {
    try { kit = require("./kr-kit.js"); }
    catch (err) {
      if (!err || err.code !== "MODULE_NOT_FOUND") throw err;
      let kitExists = true;
      try { require.resolve("./kr-kit.js"); }
      catch { kitExists = false; }
      if (kitExists) throw err;
      kit = null;
    }
  } else {
    kit = root.KRKit;
  }
  if (!kit) throw new Error("kr-kit.js が読み込まれていません: KRKit が見つからないため kr-view.js を初期化できません。kr-kit.js を先に読み込んでください。");
  const api = factory(root, kit);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRView = api;
})(typeof self !== "undefined" ? self : this, function (root, kit) {
  "use strict";
  const { ZONES } = kit;

  // キットパネルの並びと全幅指定は view 側の定義（kr-kit 側の不変定義と揃えて freeze する）。
  const ORDER = Object.freeze(["hihat","crash","snare","ride","tomHi","tomFloor","pedalHat","openhat","rim","kick"]);
  // FULL は中身の Set を公開しない読み取り専用の facade にする。生の Set を渡すと
  // Object.freeze しても add/delete で中身を変えられてしまうため、has と反復だけを
  // 凍結したオブジェクトとして公開し、add/delete/clear 自体を持たせない。
  const FULL_SET = new Set(["rim","kick"]);
  const FULL = Object.freeze({
    has: piece => FULL_SET.has(piece),
    get size() { return FULL_SET.size; },
    [Symbol.iterator]: () => FULL_SET[Symbol.iterator](),
    values: () => FULL_SET.values(),
    keys: () => FULL_SET.keys(),
    entries: () => FULL_SET.entries(),
    // forEach は生の Set.prototype.forEach にそのまま委譲しない: コールバックの
    // 第3引数に生の FULL_SET が渡ると add で中身を変えられてしまうため、ラップして
    // 第3引数には facade 自身（FULL）を渡す。values/keys/entries/[Symbol.iterator] が
    // 返すイテレータは Set への参照を持たないので、そちらからは漏れない。
    forEach: (cb, thisArg) => FULL_SET.forEach((v) => cb.call(thisArg, v, v, FULL)),
  });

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

  // 公開オブジェクト自体も freeze し、ORDER / FULL の再代入で壊れないようにする。
  return Object.freeze({ createKitView, ORDER, FULL });
});
