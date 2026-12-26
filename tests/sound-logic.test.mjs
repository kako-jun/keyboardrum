import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { KEYMAP, COALESCE_MS, routeKey, shouldCoalesce, pieceFor, createHitFilter, FALLBACK_PIECE } =
  require("../frontend/kr-core.js");

// Issue #3: 発音ロジックの純粋関数化の恒久テスト。
// 検証点4ケース:
//   1. 異なるパーツ同時押し → 両方鳴る（ポリフォニック）
//   2. 同一パーツに当たるキー2つ同時 → 1回だけ（合流）
//   3. オートリピート → 無視
//   4. 未マップキー → 無視（routeKey が null を返す）
// 注意: 「どの物理キーも鳴る」は pieceFor / createHitFilter 側の既存政策
// （未マップは FALLBACK_PIECE で鳴る。kr-core.test.mjs で固定済み）であり変えない。
// routeKey は KEYMAP の厳密な参照なので、未マップに対しては null = route として無視する。

function clock() {
  let t = 0;
  return { now: () => t, set: (v) => { t = v; } };
}

describe("routeKey（純粋関数）", () => {
  it("マップ済みキーは KEYMAP のパーツを返す", () => {
    expect(routeKey("Space")).toBe("kick");
    expect(routeKey("KeyA")).toBe("snare");
    expect(routeKey("KeyS")).toBe("snare");
    for (const [code, piece] of Object.entries(KEYMAP)) {
      expect(routeKey(code)).toBe(piece);
    }
  });

  it("ケース4: 未マップキーは null（無視）", () => {
    expect(routeKey("Numpad5")).toBeNull();
    expect(routeKey("NumpadEnter")).toBeNull();
    expect(routeKey("Unknown")).toBeNull();
    expect(routeKey("")).toBeNull();
    expect(routeKey(undefined)).toBeNull();
    expect(routeKey(null)).toBeNull();
  });

  it("Object.prototype の継承キーは未マップとして null を返す", () => {
    for (const code of ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"]) {
      expect(routeKey(code)).toBeNull();
      expect(pieceFor(code)).toBe(FALLBACK_PIECE);
    }
  });

  it("pieceFor は routeKey の上にフォールバック政策を重ねたもの（既存の振る舞い）", () => {
    expect(pieceFor("KeyA")).toBe(routeKey("KeyA"));
    expect(pieceFor("Numpad5")).toBe(FALLBACK_PIECE);
  });
});

describe("shouldCoalesce（純粋関数）", () => {
  it("未発音のパーツは合流しない", () => {
    expect(shouldCoalesce("snare", 100, {})).toBe(false);
    expect(shouldCoalesce("snare", 100, { kick: 99 })).toBe(false);
    expect(shouldCoalesce("snare", 100, null)).toBe(false);
    expect(shouldCoalesce("snare", 100, undefined)).toBe(false);
    expect(shouldCoalesce("snare", 100, { snare: null })).toBe(false);
  });

  it("同一パーツが 14ms 窓の中なら合流し、窓ちょうど・窓の外では合流しない", () => {
    const lastHit = { snare: 1000 };
    expect(shouldCoalesce("snare", 1000, lastHit)).toBe(true);
    expect(shouldCoalesce("snare", 1000 + COALESCE_MS - 1, lastHit)).toBe(true);
    expect(shouldCoalesce("snare", 1000 + COALESCE_MS, lastHit)).toBe(false);
    expect(shouldCoalesce("snare", 2000, lastHit)).toBe(false);
  });

  it("異なるパーツの時刻は干渉しない", () => {
    const lastHit = { kick: 1000 };
    expect(shouldCoalesce("snare", 1001, lastHit)).toBe(false);
    expect(shouldCoalesce("kick", 1001, lastHit)).toBe(true);
  });

  it("窓幅を明示できる", () => {
    expect(shouldCoalesce("snare", 105, { snare: 100 }, 14)).toBe(true);
    expect(shouldCoalesce("snare", 105, { snare: 100 }, 5)).toBe(false);
  });
});

describe("検証点4ケース（routeKey / shouldCoalesce / createHitFilter）", () => {
  it("ケース1: 異なるパーツ同時押し → 両方鳴る", () => {
    // 純粋関数レベル: 別パーツに route され、互いに合流しない
    expect(routeKey("Space")).toBe("kick");
    expect(routeKey("KeyA")).toBe("snare");
    const lastHit = { kick: 0 };
    expect(shouldCoalesce(routeKey("KeyA"), 0, lastHit)).toBe(false);
    // フィルタレベル: 同時刻でも両方鳴る
    const c = clock();
    const f = createHitFilter({ now: c.now });
    expect(f.press("Space")).toBe("kick");
    expect(f.press("KeyA")).toBe("snare");
    expect(f.stats.total).toBe(2);
  });

  it("ケース2: 同一パーツに当たるキー2つ同時 → 1回だけ", () => {
    // 純粋関数レベル: 2キーとも同じパーツに route され、窓内は合流する
    expect(routeKey("KeyA")).toBe("snare");
    expect(routeKey("KeyS")).toBe("snare");
    expect(shouldCoalesce("snare", 5, { snare: 0 })).toBe(true);
    // フィルタレベル: 2回目は鳴らず合流として数える
    const c = clock();
    const f = createHitFilter({ now: c.now });
    expect(f.press("KeyA")).toBe("snare");
    c.set(5);
    expect(f.press("KeyS")).toBeNull();
    expect(f.stats.total).toBe(1);
    expect(f.stats.coalesced).toBe(1);
    // 窓を過ぎれば再び鳴る
    f.release("KeyS");
    c.set(COALESCE_MS);
    expect(f.press("KeyS")).toBe("snare");
  });

  it("ケース3: オートリピート → 無視", () => {
    const c = clock();
    const f = createHitFilter({ now: c.now });
    expect(f.press("KeyA")).toBe("snare");
    // 離していない（release していない）再押下は、時刻が進んでも無視する
    c.set(1000);
    expect(f.press("KeyA")).toBeNull();
    expect(f.stats.total).toBe(1);
    // release で再武装すれば鳴る
    f.release("KeyA");
    expect(f.press("KeyA")).toBe("snare");
  });

  it("ケース4: 未マップキー → routeKey が null（route レベルで無視）", () => {
    // このケースが固定するのは routeKey の契約（未マップ → null）まで。
    // 「null を受けて無視する」消費者は現状なく、発音フィルタは pieceFor 経由で
    // フォールバックする既存政策を取る（次の行がその範囲の境界）。
    expect(routeKey("Numpad5")).toBeNull();
    expect(routeKey("SomeUnmappedCode")).toBeNull();
    // createHitFilter.press は既存政策どおり pieceFor 経由で
    // FALLBACK_PIECE として鳴る（kr-core.test.mjs で固定済み・本変更で変えない）。
  });
});
