/* Web 版（フォーカス専用）。ドラムキット風の領域パネルを表示し、打鍵で鳴らす。 */
(() => {
  "use strict";
  const { ZONES, createHitFilter } = KRCore;
  const filter = createHitFilter();
  const SYM = {}; for (const p in ZONES) SYM[p] = ZONES[p].sym;
  window.__kr = filter.stats; // 既存のデバッグ用フック（total / hits / coalesced）

  const cells = {};
  const kit = document.getElementById("kit");
  const hint = document.getElementById("hint");
  const ORDER = ["hihat","crash","snare","ride","tomHi","tomFloor","pedalHat","openhat","rim","kick"];
  const FULL = new Set(["rim","kick"]);
  for (const piece of ORDER) {
    const z = ZONES[piece];
    const el = document.createElement("div");
    el.className = "zone p-" + piece;
    el.style.setProperty("--c", z.color);
    if (FULL.has(piece)) el.style.gridColumn = "1 / span 2";
    const keys = z.keys.map(k => k.replace("Key","").replace("Digit","").replace("Arrow","")).slice(0, 8).join(" ");
    el.innerHTML = `<span class="name"><span class="sym">${z.sym}</span> ${z.label}</span>` +
      `<span class="keys">${keys}</span>`;
    kit.appendChild(el);
    cells[piece] = el;
  }

  let ticker = "";
  function flash(piece) {
    const el = cells[piece];
    if (el) { el.classList.add("hit"); setTimeout(() => el.classList.remove("hit"), 70); }
    ticker = ((SYM[piece] || "·") + ticker).slice(0, 60);
    document.getElementById("ticker").textContent = ticker;
  }

  KRInput.start(({ code, down }) => {
    if (!down) { filter.release(code); return; }
    hint.classList.add("off");
    const piece = filter.press(code);
    if (!piece) return;
    KRAudio.play(piece);
    flash(piece);
    document.getElementById("count").textContent = filter.stats.total;
  });
  hint.addEventListener("click", () => { KRAudio.unlock(); hint.classList.add("off"); });
})();
