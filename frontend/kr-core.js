/* keyboardrum 共有コア（Web 版・音声窓・設定窓で共通）。
 * DOM にも音声にも触れない純粋な部分だけを置く（vitest で検証する）。
 * 割り当て表などのキット定義は kr-kit.js（KRKit）が単一の真実で、ここはそれを参照し、
 * 従来名（ZONES 等）を再公開する（既存の利用側・テストを壊さない）。 */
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
  if (!kit) throw new Error("kr-kit.js が読み込まれていません: KRKit が見つからないため kr-core.js を初期化できません。kr-kit.js を先に読み込んでください。");
  const api = factory(kit);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRCore = api;
})(typeof self !== "undefined" ? self : this, function (kit) {
  "use strict";

  const { ZONES, KEYMAP, FALLBACK_PIECE, COALESCE_MS, LAYOUT_MAIN, LAYOUT_NAV } = kit;

  /** 純粋関数: 物理キー名 → パーツ（KEYMAP の厳密な参照のみ）。
   *  マップ済みならそのパーツ、未マップなら null（route としては無視する）。
   *  「どの物理キーも鳴る」フォールバックは pieceFor 側の政策で、ここには混ぜない。 */
  function routeKey(code) {
    // KEYMAP 自身のキーだけを引く（"constructor" 等の Object.prototype 継承キーを未マップとして扱う）
    return Object.prototype.hasOwnProperty.call(KEYMAP, code) ? KEYMAP[code] : null;
  }

  /** 純粋関数: 同一パーツの合流判定。
   *  lastHit はパーツ名 → 最終発音時刻のマップ（createHitFilter が保持する形）。
   *  そのパーツが coalesceMs（既定 COALESCE_MS = 14ms）窓の中に発音済みなら true。
   *  未発音（lastHit に無い）なら false。異なるパーツは各自の時刻で判定するので干渉しない。 */
  function shouldCoalesce(piece, now, lastHit, coalesceMs) {
    const windowMs = coalesceMs ?? COALESCE_MS;
    const last = lastHit ? lastHit[piece] : undefined;
    if (last === undefined || last === null) return false;
    return now - last < windowMs;
  }

  /** 物理キー名 → パーツ。未マップは FALLBACK_PIECE（無音キーをゼロに）。 */
  function pieceFor(code) {
    return routeKey(code) || FALLBACK_PIECE;
  }

  // ---------- グルーヴロック（量子化, #5） ----------
  // クロックと量子化境界の設計は DESIGN.md「グルーヴロック（量子化）」が正本。
  // 要点: グリッドは anchor（原点）+ n × stepMs の点列。stepMs = 60000 / BPM / 4（16分音符）。
  // 演奏経路は anchor = 0（UNIX epoch, Date.now() の時刻系）に固定する。ページ・窓ごとに
  // 原点が違う performance.now() 系では位相が揃わないため使わない。
  const GROOVE_DEFAULT_BPM = 120;
  const GROOVE_MIN_BPM = 40;
  const GROOVE_MAX_BPM = 240;
  const GROOVE_DIVISION = 4; // 1拍を何等分するか（4 = 16分音符）

  /** 純粋関数: BPM の正規化。有限な数値は四捨五入して [MIN, MAX] に収め、
   *  それ以外（NaN・非数・無限大）は既定値にする。
   *  空文字・空白のみの文字列と null は Number() で 0 になり下限へ倒れてしまうので、
   *  数値化の前に「壊れた値」として既定値にする（kr-state の normalizeBpmValue と同じ規則）。 */
  function normalizeBpm(bpm) {
    if (bpm === null || bpm === undefined) return GROOVE_DEFAULT_BPM;
    if (typeof bpm === "string" && bpm.trim() === "") return GROOVE_DEFAULT_BPM;
    const n = Number(bpm);
    if (!Number.isFinite(n)) return GROOVE_DEFAULT_BPM;
    return Math.min(GROOVE_MAX_BPM, Math.max(GROOVE_MIN_BPM, Math.round(n)));
  }

  /** 純粋関数: 16分グリッドの間隔（ms）。 */
  function grooveStepMs(bpm) {
    return 60000 / normalizeBpm(bpm) / GROOVE_DIVISION;
  }

  /** 純粋関数: 時刻 time（ms）を最も近いグリッド点 anchor + n × stepMs に吸着させた時刻。
   *  ちょうど中点のときは後ろ（未来）のグリッド点に寄せる（Math.round の半数切り上げ）。
   *  anchor は既定 0（epoch）。 */
  function quantizeTime(time, anchor, bpm) {
    const origin = anchor ?? 0;
    const step = grooveStepMs(bpm);
    return origin + Math.round((time - origin) / step) * step;
  }

  /** 純粋関数: 時刻 time の打鍵をグリッドに乗せるために待つ遅延（ms）。
   *  最も近いグリッド点が過去のときは過去には鳴らせないので 0（即時）。
   *  したがって戻り値は常に 0 以上 stepMs / 2 以下。 */
  function quantizeDelay(time, anchor, bpm) {
    return Math.max(0, quantizeTime(time, anchor, bpm) - time);
  }

  /** 発音フィルタ。1押下＝1打（オートリピート無視）＋同一パーツ合流。
   *  press(code) は鳴らすべきパーツ名、鳴らさないなら null。release(code) で再武装。
   *  now は注入可能（テスト用）。 */
  function createHitFilter(opts) {
    const now = (opts && opts.now) || (() => performance.now());
    const windowMs = (opts && opts.coalesceMs) || COALESCE_MS;
    const pressed = new Set();
    const lastHit = {};
    const stats = { total: 0, coalesced: 0, hits: {} };
    return {
      stats,
      press(code) {
        if (pressed.has(code)) return null; // オートリピート
        pressed.add(code);
        const piece = pieceFor(code);
        const t = now();
        if (shouldCoalesce(piece, t, lastHit, windowMs)) { stats.coalesced++; return null; }
        lastHit[piece] = t;
        stats.total++;
        stats.hits[piece] = (stats.hits[piece] || 0) + 1;
        return piece;
      },
      /** タップ（pointerdown）用。パーツ名を直接受け、オートリピート判定も同一パーツの合流窓も通さない
       *  （指ごとに独立した 1 打。押し続けの再発火が無く、同時の指を間引かない）。stats だけ更新して piece を返す。 */
      tap(piece) {
        if (!ZONES[piece]) return null;
        stats.total++;
        stats.hits[piece] = (stats.hits[piece] || 0) + 1;
        return piece;
      },
      release(code) { pressed.delete(code); },
      reset() { pressed.clear(); },
    };
  }

  // 公開オブジェクト自体も freeze し、ZONES 等を再代入で差し替えられないようにする（KRView と同方針）。
  return Object.freeze({ ZONES, KEYMAP, FALLBACK_PIECE, COALESCE_MS, routeKey, shouldCoalesce, pieceFor, createHitFilter, LAYOUT_MAIN, LAYOUT_NAV, GROOVE_DEFAULT_BPM, GROOVE_MIN_BPM, GROOVE_MAX_BPM, GROOVE_DIVISION, normalizeBpm, grooveStepMs, quantizeTime, quantizeDelay });
});
