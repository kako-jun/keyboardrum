/* keyboardrum ブラウザ版デモ固有の結線。
 * キー図と凡例は KRCore（frontend/kr-core.js のコピー）から生成し（二重管理しない）、
 * キー図クリック／ページにフォーカス中の物理キー入力でキー点灯＋KRAudio で発音する。
 * 発音の判断（オートリピート無視・同一パーツ合流）は KRCore.createHitFilter に任せる。
 * タブ切り替えは共通シェル（shell.js）が担当する。 */
(() => {
  "use strict";
  const { ZONES, pieceFor, createHitFilter, LAYOUT_MAIN, LAYOUT_NAV } = KRCore;
  const VOLUME_KEY = "kr.volume";   // 本物と同じキー（frontend/app-settings.js と同じ）
  const ENABLED_KEY = "kr.enabled"; // デモには常駐側が無いので、スイッチの状態はここに保存する
  const $ = id => document.getElementById(id);

  // localStorage が使えない環境（プライベートモード・ストレージ無効等）でも
  // デモ自体は止めない。例外時は「保存できないだけ」に落とし、初期値で続行する。
  function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, value); } catch { /* 保存できないだけ */ }
  }

  // ---------- キーボード図（frontend/app-settings.js の生成方法を踏襲） ----------
  const keyEls = {};    // code -> element
  const legendEls = {}; // piece -> element
  function buildBlock(rows) {
    const block = document.createElement("div");
    for (const row of rows) {
      const r = document.createElement("div"); r.className = "krow";
      for (const item of row) {
        if (!Array.isArray(item)) {
          const sp = document.createElement("div"); sp.className = "spacer"; sp.style.setProperty("--w", item.gap); r.appendChild(sp); continue;
        }
        const [code, label, w] = item;
        const piece = pieceFor(code);
        const k = document.createElement("div");
        k.className = "key"; k.dataset.code = code; k.dataset.piece = piece;
        k.style.setProperty("--w", w); k.style.setProperty("--c", ZONES[piece].color);
        k.textContent = label; k.title = `${label} → ${ZONES[piece].label}`;
        r.appendChild(k); keyEls[code] = k;
      }
      block.appendChild(r);
    }
    return block;
  }
  $("kbd").append(buildBlock(LAYOUT_MAIN), buildBlock(LAYOUT_NAV));

  const LEGEND_ORDER = ["kick", "snare", "hihat", "pedalHat", "openhat", "ride", "crash", "tomHi", "tomFloor", "rim"];
  for (const piece of LEGEND_ORDER) {
    const z = ZONES[piece];
    const li = document.createElement("li"); li.style.setProperty("--c", z.color);
    li.innerHTML = '<span class="swatch"></span><span class="sym"></span><span class="lbl"></span>';
    li.querySelector(".sym").textContent = z.sym; li.querySelector(".lbl").textContent = z.label;
    $("legend").appendChild(li); legendEls[piece] = li;
  }

  function flash(code) {
    const k = keyEls[code], piece = pieceFor(code);
    for (const el of [k, legendEls[piece]]) {
      if (!el) continue;
      el.classList.add("hit"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("hit"), 110);
    }
  }

  // ---------- オンオフ（スイッチと状態ピルの連動・自動保存） ----------
  let enabled = safeGet(ENABLED_KEY) !== "0";
  function renderState() {
    $("enabled").checked = enabled;
    const pill = $("pill");
    pill.textContent = enabled ? "動作中" : "一時停止中";
    pill.className = "pill " + (enabled ? "ok" : "off");
  }
  $("enabled").addEventListener("change", e => {
    enabled = e.target.checked;
    safeSet(ENABLED_KEY, enabled ? "1" : "0");
    renderState();
  });
  renderState();

  // ---------- 発音 ----------
  const filter = createHitFilter();
  // キー図クリック＝そのキーの音をプレビュー。本物の設定画面と同じく、
  // スイッチ（オンオフ）に関係なく常に発音＋点灯する（ユーザー操作内なので確実に鳴る）
  $("kbd").addEventListener("pointerdown", e => {
    const k = e.target.closest(".key"); if (!k) return;
    flash(k.dataset.code);
    KRAudio.unlock(); KRAudio.play(k.dataset.piece);
  });
  // ページにフォーカス中の物理キー入力（デモはフォーカス専用）。
  // 点灯はスイッチに関係なく常時、発音はスイッチがオンのときだけ（デモには常駐エンジンが無いため）
  const PREVENT = new Set(["Space", "Backspace", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
  window.addEventListener("keydown", e => {
    if (e.repeat) return; // オートリピート無視（1押下＝1打）
    const t = e.target;
    // フォーム部品の操作キーは本来の操作を優先する（音量スライダーの矢印キー、ボタン・スイッチの Space / Enter）
    if (t && t.id === "volume" && (e.code.startsWith("Arrow") || e.code === "Home" || e.code === "End" || e.code === "PageUp" || e.code === "PageDown")) return;
    if ((e.code === "Space" || e.code === "Enter") && t && (t.tagName === "BUTTON" || t.tagName === "INPUT" || t.tagName === "A")) return;
    if (PREVENT.has(e.code)) e.preventDefault(); // スクロール等の抑止（Tab はフォーカス移動のため止めない）
    flash(e.code);
    if (!enabled) return;
    const piece = filter.press(e.code);
    if (piece) KRAudio.play(piece);
  });
  window.addEventListener("keyup", e => filter.release(e.code));
  // キーを押したままページを離れると keyup が届かず押下状態が残り、復帰後の
  // 最初の1打が欠落する。フォーカス喪失・非表示化のタイミングでフィルタを初期化する。
  window.addEventListener("blur", () => filter.reset());
  document.addEventListener("visibilitychange", () => { if (document.hidden) filter.reset(); });

  // ---------- 音量（即反映・保存。本物と同じ kr.volume） ----------
  const vol = $("volume");
  const savedVol = parseFloat(safeGet(VOLUME_KEY));
  const initial = Number.isNaN(savedVol) ? 1 : Math.min(1, Math.max(0, savedVol));
  if (!Number.isNaN(savedVol) && initial !== savedVol) safeSet(VOLUME_KEY, String(initial));
  vol.value = Math.round(initial * 100); $("volume-value").textContent = vol.value + "%"; KRAudio.setVolume(initial);
  vol.addEventListener("input", () => {
    const v = vol.value / 100;
    $("volume-value").textContent = vol.value + "%";
    KRAudio.setVolume(v);
    safeSet(VOLUME_KEY, String(v));
  });
})();
