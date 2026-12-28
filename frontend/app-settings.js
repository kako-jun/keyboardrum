/* 設定窓。キーボード図・凡例（ZONES から生成＝二重管理しない）・音量・オンオフ・案内・言語。
 * 割り当ての編集は第1段に含めない（表示のみ）。 */
(() => {
  "use strict";
  const { ZONES, pieceFor, createHitFilter, LAYOUT_MAIN, LAYOUT_NAV } = KRCore;
  const T = window.__TAURI__;
  const VOLUME_KEY = "kr.volume";
  const LANG_KEY = KRI18n.LANG_KEY;
  const $ = id => document.getElementById(id);

  // ---------- 言語（辞書は kr-i18n.js が正本。優先順位: 保存済み → 自動認識 → フォールバック） ----------
  let locale = KRI18n.resolveLocale({
    saved: localStorage.getItem(LANG_KEY),
    languages: navigator.languages && navigator.languages.length ? [...navigator.languages] : [navigator.language],
  });
  let msg = KRI18n.messagesFor(locale);
  const t = key => msg[key] || key;
  const zoneLabel = piece => (msg.zones && msg.zones[piece]) || ZONES[piece].label;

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
        k.textContent = label; k.title = `${label} → ${zoneLabel(piece)}`;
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
    li.querySelector(".sym").textContent = z.sym; li.querySelector(".lbl").textContent = zoneLabel(piece);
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
  // Web 版の発音はオンオフと連動させる：一時停止中は鳴らさない（正本は localStorage の
  // kr.paused。スイッチの変更ハンドラが即保存するので、ゲートは常に実状態と一致する）。
  const webPlay = (piece, hitInfo) => KRState.playUnlessPaused(localStorage, p => KRAudio.play(p, hitInfo), piece);
  // クリック＝そのキーの音をプレビュー（設定窓自身の音声。ユーザー操作内なので確実に鳴る）
  $("kbd").addEventListener("pointerdown", e => {
    const k = e.target.closest(".key"); if (!k) return;
    KRAudio.unlock();
    // Tauri のプレビューは従来どおり（実音は音声窓側で一時停止と連動）。Web 版はゲートを通す。
    // プレビューも現在の出力モードに従う（読み上げなら字名が読まれる）。
    if (T) KRAudio.play(k.dataset.piece, { code: k.dataset.code }); else webPlay(k.dataset.piece, { code: k.dataset.code });
    flash(k.dataset.code);
  });
  KRInput.start(({ code, key, down }) => {
    if (!down) { filter.release(code); return; }
    flash(code); // 実キー（Tauri ではグローバル）の打鍵を図に光らせる
    // Tauri では音声窓が鳴らす（ここで鳴らすと二重）。Web 版ではこのページ自身が鳴らす。
    if (!KRInput.inTauri) {
      const piece = filter.press(code);
      if (piece) webPlay(piece, { code, key });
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

  // ---------- グルーヴロック（量子化, #5。即反映・保存） ----------
  // 正本は localStorage の kr.groove / kr.bpm（KRState）。Web 版はトップページが
  // 打つたびに保存値を読む。Tauri 版は音声窓が鳴らすので、音量と同じくイベントで伝える
  // （音声窓は起動時に保存値から初期化する）。
  const grooveEl = $("groove");
  const bpmEl = $("bpm");
  grooveEl.checked = KRState.loadGrooveEnabled(localStorage);
  const initialBpm = KRState.loadBpm(localStorage);
  bpmEl.value = initialBpm; $("bpm-value").textContent = initialBpm + " BPM";
  function emitGroove() {
    if (T) T.event.emit("kr-groove", { enabled: grooveEl.checked, bpm: Number(bpmEl.value) });
  }
  grooveEl.addEventListener("change", () => {
    KRState.saveGrooveEnabled(localStorage, grooveEl.checked);
    emitGroove();
  });
  bpmEl.addEventListener("input", () => {
    const bpm = KRState.saveBpm(localStorage, bpmEl.value);
    bpmEl.value = bpm; $("bpm-value").textContent = bpm + " BPM";
    emitGroove();
  });

  // ---------- 出力モード（drum / speech / both, #9。即反映・保存） ----------
  // 正本は localStorage の kr.output（KRState）。自窓のプレビューにも即反映し、
  // Tauri 版は音声窓が鳴らすので、グルーヴと同じくイベントで伝える
  // （音声窓は起動時に保存値から初期化する）。Web 版はトップページが打つたびに保存値を読む。
  const outputEl = $("output");
  // 選択肢は言語セレクトと同じく JS が辞書から生成する（HTML に静的に埋め込まない）。
  // 言語が切り替わったら applyLocale から作り直す。
  const OUTPUT_OPTIONS = [
    { value: "drum", labelKey: "outputDrum" },
    { value: "speech", labelKey: "outputSpeech" },
    { value: "both", labelKey: "outputBoth" },
  ];
  function buildOutputOptions() {
    const current = outputEl.value || KRState.loadOutputMode(localStorage);
    outputEl.textContent = "";
    for (const { value, labelKey } of OUTPUT_OPTIONS) {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = t(labelKey);
      outputEl.appendChild(opt);
    }
    outputEl.value = current;
  }
  function applyOwnOutput(mode) {
    KRAudio.setOutputProvider(KRSpeech.outputForMode(mode, KRAudio.drumOutput(), KRAudio.createCombinedOutput));
  }
  applyOwnOutput(KRState.loadOutputMode(localStorage));
  outputEl.addEventListener("change", () => {
    const mode = KRState.saveOutputMode(localStorage, outputEl.value);
    outputEl.value = mode;
    applyOwnOutput(mode);
    if (T) T.event.emit("kr-output", { mode });
  });

  // ---------- 言語の適用と切替 ----------
  // 静的文言は data-locale-key / data-locale-aria-label-key で辞書から流し込む（兄弟アプリ medroa と同じ方式）。
  // 動的文言（案内・ピル・凡例・キーのツールチップ）は render() とここで現在の辞書から組み立てる。
  function applyLocale() {
    msg = KRI18n.messagesFor(locale);
    document.documentElement.lang = locale;
    document.title = `keyboardrum ${t("settings")}`;
    document.querySelectorAll("[data-locale-key]").forEach(el => {
      const key = el.getAttribute("data-locale-key");
      if (key && msg[key]) el.textContent = msg[key];
    });
    document.querySelectorAll("[data-locale-aria-label-key]").forEach(el => {
      const key = el.getAttribute("data-locale-aria-label-key");
      if (key && msg[key]) el.setAttribute("aria-label", msg[key]);
    });
    for (const code in keyEls) {
      const k = keyEls[code];
      k.title = `${k.textContent} → ${zoneLabel(k.dataset.piece)}`;
    }
    for (const piece in legendEls) {
      legendEls[piece].querySelector(".lbl").textContent = zoneLabel(piece);
    }
    $("lang").value = locale;
    buildOutputOptions();
    render();
  }
  const langSelect = $("lang");
  for (const code of KRI18n.SUPPORTED_LOCALES) {
    const opt = document.createElement("option");
    opt.value = code; opt.textContent = KRI18n.LOCALE_NAMES[code] || code;
    langSelect.appendChild(opt);
  }
  langSelect.addEventListener("change", e => {
    locale = e.target.value;
    localStorage.setItem(LANG_KEY, locale);
    applyLocale();
  });

  // ---------- 状態・案内（暗黙にしない：問題がある間は常に表示） ----------
  // Web 版の一時停止状態は localStorage（kr.paused）が正本で、開いた時点の保存値を初期値にする。
  // Tauri 版は get_status が正本なので初期値は従来どおり false（直後に上書きされる）。
  let status = { paused: T ? false : KRState.loadPaused(localStorage), hook: { kind: "starting" }, os: "" };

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
      // Web 版：ブラウザ版の制約（フォーカス時のみ鳴る等）の説明は設定窓に出さない
      // （トップページで案内する）。案内ボックスは空のまま、ピルはローカル版と同じ
      // 運用状態（オンオフ連動の 動作中／一時停止中）だけを出す。
      pillText = status.paused ? t("pillPaused") : t("pillRunning"); pillCls = status.paused ? "off" : "ok";
    } else {
      const h = status.hook;
      if (h.kind === "needs_permission") {
        box.appendChild(notice("", t("noticePermissionTitle"), t("noticePermissionBody")));
        pillText = t("pillPermission"); pillCls = "warn";
      } else if (h.kind === "wayland_limited") {
        box.appendChild(notice("", t("noticeWaylandTitle"), t("noticeWaylandBody")));
        pillText = t("pillPartial"); pillCls = "warn";
      } else if (h.kind === "unsupported") {
        box.appendChild(notice("error", t("noticeUnsupportedTitle"), t("noticeUnsupportedBody")));
        pillText = t("pillUnsupported"); pillCls = "warn";
      } else if (h.kind === "error") {
        box.appendChild(notice("error", t("noticeErrorTitle"), h.message || ""));
        pillText = t("pillError"); pillCls = "warn";
      } else if (h.kind === "starting") {
        box.appendChild(notice("info", t("noticeStartingTitle"), t("noticeStartingBody")));
        pillText = t("pillStarting"); pillCls = "off";
      } else {
        pillText = status.paused ? t("pillPaused") : t("pillRunning"); pillCls = status.paused ? "off" : "ok";
      }
    }
    pill.textContent = pillText; pill.className = "pill " + pillCls;
    $("enabled").checked = !status.paused;
  }

  $("enabled").addEventListener("change", e => {
    status.paused = !e.target.checked; render();
    if (T) T.core.invoke("set_paused", { paused: status.paused });
    else KRState.savePaused(localStorage, status.paused); // Web 版はトップページと共有する正本へ保存
  });

  if (T) {
    T.core.invoke("get_status").then(s => { status = s; render(); });
    T.event.listen("kr-hook", ev => { status.hook = ev.payload; render(); });
    T.event.listen("kr-state", ev => { status.paused = ev.payload.paused; render(); });
  }
  applyLocale();
})();
