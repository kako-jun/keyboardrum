/* 設定窓。キーボード図・凡例（ZONES から生成＝二重管理しない）・音量・オンオフ・案内。
 * 割り当ての編集は第1段に含めない（表示のみ）。 */
(() => {
  "use strict";
  const { ZONES, pieceFor, createHitFilter, LAYOUT_MAIN, LAYOUT_NAV } = KRCore;
  const T = window.__TAURI__;
  const VOLUME_KEY = "kr.volume";
  const $ = id => document.getElementById(id);

  // ---------- キーボード図 ----------
  const keyEls = {};   // code -> element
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

  const LEGEND_ORDER = ["kick","snare","hihat","pedalHat","openhat","ride","crash","tomHi","tomFloor","rim"];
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

  // ---------- 発音（プレビュー） ----------
  const filter = createHitFilter();
  // クリック＝そのキーの音をプレビュー（設定窓自身の音声。ユーザー操作内なので確実に鳴る）
  $("kbd").addEventListener("pointerdown", e => {
    const k = e.target.closest(".key"); if (!k) return;
    KRAudio.unlock(); KRAudio.play(k.dataset.piece); flash(k.dataset.code);
  });
  KRInput.start(({ code, down }) => {
    if (!down) { filter.release(code); return; }
    flash(code); // 実キー（Tauri ではグローバル）の打鍵を図に光らせる
    // Tauri では音声窓が鳴らす（ここで鳴らすと二重）。Web 版ではこのページ自身が鳴らす。
    if (!KRInput.inTauri) {
      const piece = filter.press(code);
      if (piece) KRAudio.play(piece);
    }
  });

  // ---------- 設定タブ（グループ切替。兄弟アプリ medroa と同じ骨格） ----------
  const tabs = [...document.querySelectorAll(".settings-tab[data-tab-target]")];
  function selectTab(tab, { focus = false } = {}) {
    if (!document.getElementById(tab.dataset.tabTarget)) return;
    for (const other of tabs) {
      const selected = other === tab;
      other.setAttribute("aria-selected", selected ? "true" : "false");
      other.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(other.dataset.tabTarget);
      if (panel) panel.hidden = !selected;
    }
    if (focus) tab.focus();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", e => {
      let next = null;
      if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
      else if (e.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;
      if (next !== null) { e.preventDefault(); selectTab(tabs[next], { focus: true }); }
    });
  });
  if (tabs.length) selectTab(tabs.find(t => t.getAttribute("aria-selected") === "true") || tabs[0]);

  // ---------- 音量（即反映・保存） ----------
  const vol = $("volume");
  const savedVol = parseFloat(localStorage.getItem(VOLUME_KEY));
  const initial = Number.isNaN(savedVol) ? 1 : Math.min(1, Math.max(0, savedVol));
  if (!Number.isNaN(savedVol) && initial !== savedVol) localStorage.setItem(VOLUME_KEY, String(initial));
  vol.value = Math.round(initial * 100); $("volume-value").textContent = vol.value + "%"; KRAudio.setVolume(initial);
  vol.addEventListener("input", () => {
    const v = vol.value / 100;
    $("volume-value").textContent = vol.value + "%";
    KRAudio.setVolume(v);
    localStorage.setItem(VOLUME_KEY, String(v));
    if (T) T.event.emit("kr-volume", { volume: v });
  });

  // ---------- 状態・案内（暗黙にしない：問題がある間は常に表示） ----------
  let status = { paused: false, hook: { kind: "starting" }, os: "" };

  function notice(cls, title, body) {
    const d = document.createElement("div"); d.className = "notice " + cls;
    const s = document.createElement("strong"); s.textContent = title;
    const p = document.createElement("span"); p.textContent = body;
    d.append(s, p); return d;
  }
  function render() {
    const box = $("notices"); box.textContent = "";
    const pill = $("pill");
    let pillText = "", pillCls = "";
    if (!T) {
      box.appendChild(notice("info", "ブラウザで開いています",
        "このページにフォーカスがある間だけ鳴ります。他のアプリで打っても鳴らすには、デスクトップ版（常駐）を使ってください。"));
      pillText = "ブラウザ（フォーカス時のみ）"; pillCls = "off";
    } else {
      const h = status.hook;
      if (h.kind === "needs_permission") {
        box.appendChild(notice("", "権限が必要です（macOS）",
          "システム設定 › プライバシーとセキュリティ › 「入力監視」（と「アクセシビリティ」）で keyboardrum を許可してください。許可すると自動で有効になります。反映されない時は、アプリを一度終了して起動し直してください。"));
        pillText = "権限待ち"; pillCls = "warn";
      } else if (h.kind === "wayland_limited") {
        box.appendChild(notice("", "Wayland セッションです",
          "X11 経由（XWayland）で動くアプリでの打鍵しか拾えません。すべてのアプリで鳴らすには、ログイン時に X11 セッションを選んでください。"));
        pillText = "一部のみ動作"; pillCls = "warn";
      } else if (h.kind === "unsupported") {
        box.appendChild(notice("error", "キー入力を取得できません",
          "X11 のディスプレイ（DISPLAY）が見つかりません。X11 セッションで起動してください（Wayland のみの環境では動きません）。"));
        pillText = "動作不可"; pillCls = "warn";
      } else if (h.kind === "error") {
        box.appendChild(notice("error", "キーフックの開始に失敗しました", h.message || ""));
        pillText = "エラー"; pillCls = "warn";
      } else if (h.kind === "starting") {
        box.appendChild(notice("info", "起動中", "キー入力の監視を開始しています。"));
        pillText = "起動中"; pillCls = "off";
      } else {
        pillText = status.paused ? "一時停止中" : "動作中"; pillCls = status.paused ? "off" : "ok";
      }
    }
    pill.textContent = pillText; pill.className = "pill " + pillCls;
    $("enabled").checked = !status.paused;
  }

  $("enabled").addEventListener("change", e => {
    status.paused = !e.target.checked; render();
    if (T) T.core.invoke("set_paused", { paused: status.paused });
  });

  if (T) {
    T.core.invoke("get_status").then(s => { status = s; render(); });
    T.event.listen("kr-hook", ev => { status.hook = ev.payload; render(); });
    T.event.listen("kr-state", ev => { status.paused = ev.payload.paused; render(); });
  }
  render();
})();
