/* Web 版（フォーカス専用）。ドラムキット風の領域パネルを表示し、打鍵で鳴らす。 */
(() => {
  "use strict";
  const { ZONES, createHitFilter } = KRCore;
  const filter = createHitFilter();
  const SYM = {}; for (const p in ZONES) SYM[p] = ZONES[p].sym;
  window.__kr = filter.stats; // 既存のデバッグ用フック（total / hits / coalesced）

  // Web 版の制約の案内（フォーカス時のみ鳴る・常駐版への案内）はトップページで出す（設定窓には出さない）。
  // 文言は設定窓と共通の辞書（kr-i18n.js）が正本で、保存済みの言語選択（kr.lang）・自動認識に追随する。
  // 要素は data-web-nav で Web のときだけ web-nav.js が hidden を外す（文言の流し込みは表示と無関係に行う）。
  const noteMsg = KRI18n.messagesFor(KRI18n.resolveLocale({
    saved: localStorage.getItem(KRI18n.LANG_KEY),
    languages: navigator.languages && navigator.languages.length ? [...navigator.languages] : [navigator.language],
  }));
  document.getElementById("web-note-title").textContent = noteMsg.webNoteTitle;
  // 本文中の「デスクトップ版（常駐）」は使い方（#get）へのリンクにする。リンク文言も辞書が正本。
  const noteBody = document.getElementById("web-note-body");
  const linkAt = noteMsg.webNoteBody.indexOf(noteMsg.webNoteLinkText);
  if (linkAt >= 0) {
    const link = document.createElement("a");
    link.href = "#get";
    link.textContent = noteMsg.webNoteLinkText;
    noteBody.append(
      noteMsg.webNoteBody.slice(0, linkAt),
      link,
      noteMsg.webNoteBody.slice(linkAt + noteMsg.webNoteLinkText.length)
    );
  } else {
    noteBody.textContent = noteMsg.webNoteBody;
  }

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
    // 割り当てキー一覧はトップに出さない（どのキーがどの楽器かは設定画面のキー図が担う）
    el.innerHTML = `<span class="sym">${z.sym}</span><span class="name">${z.label}</span>`;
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

  // キー経路とタップ経路で共通の「鳴らす」処理（発音・光る・カウント）
  // 発音だけは設定窓のオンオフと連動させる：一時停止中（localStorage の kr.paused）は鳴らさない。
  // ゲートは打つたびに保存値を読むので、設定窓で切り替えた状態がそのまま効く。
  function hit(piece) {
    KRState.playUnlessPaused(localStorage, p => KRAudio.play(p), piece);
    flash(piece);
    document.getElementById("count").textContent = filter.stats.total;
  }

  // グルーヴロック（#5）: オンなら発音・点滅・カウントごと 16 分グリッドへ遅らせる
  // （音だけ遅らせると表示とずれるため、hit 全体を予約する）。
  // グリッドの原点は epoch（anchor = 0, Date.now() の時刻系。DESIGN.md 参照）。
  // オフ（生モード）・遅延 0 のときは従来どおり即時に鳴らす。
  // 設定は打つたびに保存値を読むので、設定窓での切替がそのまま効く。
  function playHit(piece) {
    if (!KRState.loadGrooveEnabled(localStorage)) { hit(piece); return; }
    const delay = KRCore.quantizeDelay(Date.now(), 0, KRState.loadBpm(localStorage));
    if (delay <= 0) { hit(piece); return; }
    setTimeout(() => hit(piece), delay);
  }

  KRInput.start(({ code, down }) => {
    if (!down) { filter.release(code); return; }
    hint.classList.add("off");
    const piece = filter.press(code);
    if (piece) playHit(piece);
  });

  // タッチ/マウス/ペン共通。pointerdown は指ごとに発火するので複数指の同時タップは全部鳴る。
  // タップは filter.tap（合流・オートリピートの対象外）を通す。
  for (const piece in cells) {
    cells[piece].addEventListener("pointerdown", e => {
      e.preventDefault();
      KRAudio.unlock();
      if (filter.tap(piece)) playHit(piece);
    });
  }
  const dismiss = () => { KRAudio.unlock(); hint.classList.add("off"); };
  hint.addEventListener("pointerdown", dismiss); // 最初のタップ内で unlock（iOS のジェスチャ要件）
  hint.addEventListener("click", dismiss);
})();
