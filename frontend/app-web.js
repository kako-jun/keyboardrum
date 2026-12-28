/* Web 版（フォーカス専用）。結線だけを担う: パネルの生成・表示は KRView、
 * 入力の取り込みは KRInput、発音は KRAudio に委ねる。 */
(() => {
  "use strict";
  const { createHitFilter } = KRCore;
  const filter = createHitFilter();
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

  const hint = document.getElementById("hint");
  const view = KRView.createKitView({
    kitEl: document.getElementById("kit"),
    tickerEl: document.getElementById("ticker"),
    countEl: document.getElementById("count"),
  });

  // 出力モード（#9。drum / speech / both）: 保存値（kr.output）が変わっていたら
  // KRAudio へ適用し直す。グルーヴと同じく打つたびに保存値を確認するので、
  // 設定窓での切替がそのまま効く。
  let appliedOutputMode = null;
  function syncOutputMode() {
    const mode = KRState.loadOutputMode(localStorage);
    if (mode === appliedOutputMode) return;
    appliedOutputMode = mode;
    KRAudio.setOutputProvider(KRSpeech.outputForMode(mode, KRAudio.drumOutput(), KRAudio.createCombinedOutput));
  }
  syncOutputMode();

  // キー経路とタップ経路で共通の「鳴らす」処理（発音・光る・カウント）
  // 発音だけは設定窓のオンオフと連動させる：一時停止中（localStorage の kr.paused）は鳴らさない
  // （読み上げも鳴らさない）。ゲートは打つたびに保存値を読むので、設定窓で切り替えた状態がそのまま効く。
  // hitInfo は読み上げ用（キー経路は {code, key}、タップ経路は {piece}）。
  function hit(piece, hitInfo) {
    syncOutputMode();
    KRState.playUnlessPaused(localStorage, p => KRAudio.play(p, hitInfo), piece);
    view.flash(piece);
    view.setCount(filter.stats.total);
  }

  // グルーヴロック（#5）: オンなら発音・点滅・カウントごと 16 分グリッドへ遅らせる
  // （音だけ遅らせると表示とずれるため、hit 全体を予約する）。
  // グリッドの原点は epoch（anchor = 0, Date.now() の時刻系。DESIGN.md 参照）。
  // オフ（生モード）・遅延 0 のときは従来どおり即時に鳴らす。
  // 設定は打つたびに保存値を読むので、設定窓での切替がそのまま効く。
  function playHit(piece, hitInfo) {
    if (!KRState.loadGrooveEnabled(localStorage)) { hit(piece, hitInfo); return; }
    const delay = KRCore.quantizeDelay(Date.now(), 0, KRState.loadBpm(localStorage));
    if (delay <= 0) { hit(piece, hitInfo); return; }
    setTimeout(() => hit(piece, hitInfo), delay);
  }

  KRInput.start(({ code, key, down }) => {
    if (!down) { filter.release(code); return; }
    hint.classList.add("off");
    const piece = filter.press(code);
    if (piece) playHit(piece, { code, key });
  });

  // タッチ/マウス/ペン共通。pointerdown は指ごとに発火するので複数指の同時タップは全部鳴る。
  // タップは filter.tap（合流・オートリピートの対象外）を通す。
  KRInput.tapAdapter(
    Object.entries(view.cells).map(([piece, el]) => ({ piece, el })),
    ({ piece }) => {
      KRAudio.unlock();
      if (filter.tap(piece)) playHit(piece, { piece });
    }
  );
  const dismiss = () => { KRAudio.unlock(); hint.classList.add("off"); };
  hint.addEventListener("pointerdown", dismiss); // 最初のタップ内で unlock（iOS のジェスチャ要件）
  hint.addEventListener("click", dismiss);
})();
