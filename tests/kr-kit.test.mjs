import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const KRKit = require("../frontend/kr-kit.js");
const KRCore = require("../frontend/kr-core.js");

// kr-kit（#2 フェーズ1）: キット定義の不変性と、KRCore の再公開の同一性を固定する。
// 凍結の解除や定義のコピーへの退行（再公開が別オブジェクトになる等）を検出するのが目的。

// 凍結された対象への書き換えは strict mode では TypeError になる。成否ではなく
// 「試みた後に値が変わっていないこと」を検証するので、例外は握り潰してよい。
function attempt(fn) { try { fn(); } catch { /* 凍結による例外は想定内 */ } }

describe("KRKit の不変定義（freeze）", () => {
  it("ZONES / KEYMAP / LAYOUT_MAIN / LAYOUT_NAV が凍結されている", () => {
    expect(Object.isFrozen(KRKit.ZONES)).toBe(true);
    expect(Object.isFrozen(KRKit.KEYMAP)).toBe(true);
    expect(Object.isFrozen(KRKit.LAYOUT_MAIN)).toBe(true);
    expect(Object.isFrozen(KRKit.LAYOUT_NAV)).toBe(true);
  });

  it("各ゾーンと keys 配列、レイアウトの行・セルまで凍結されている", () => {
    for (const z of Object.values(KRKit.ZONES)) {
      expect(Object.isFrozen(z)).toBe(true);
      expect(Object.isFrozen(z.keys)).toBe(true);
    }
    for (const layout of [KRKit.LAYOUT_MAIN, KRKit.LAYOUT_NAV]) {
      for (const row of layout) {
        expect(Object.isFrozen(row)).toBe(true);
        for (const cell of row) expect(Object.isFrozen(cell)).toBe(true);
      }
    }
  });

  it("書き換えを試みても ZONES の値が変わらない", () => {
    attempt(() => { KRKit.ZONES.kick.label = "書き換えた"; });
    attempt(() => { KRKit.ZONES.kick.keys.push("DummyCode"); });
    attempt(() => { KRKit.ZONES.newPiece = { label: "x", sym: "x", color: "#000000", keys: [] }; });
    attempt(() => { delete KRKit.ZONES.kick; });
    expect(KRKit.ZONES.kick.label).toBe("キック (足)");
    expect(KRKit.ZONES.kick.keys).toEqual(["Space"]);
    expect(KRKit.ZONES.newPiece).toBeUndefined();
  });

  it("書き換えを試みても KEYMAP とレイアウトの値が変わらない", () => {
    attempt(() => { KRKit.KEYMAP.Space = "snare"; });
    attempt(() => { KRKit.KEYMAP.DummyCode = "kick"; });
    attempt(() => { KRKit.LAYOUT_MAIN[0][0][1] = "書き換えた"; });
    expect(KRKit.KEYMAP.Space).toBe("kick");
    expect(KRKit.KEYMAP.DummyCode).toBeUndefined();
    expect(KRKit.LAYOUT_MAIN[0][0][1]).toBe("Esc");
  });

  it("スカラー定義が公開されている", () => {
    expect(KRKit.FALLBACK_PIECE).toBe("rim");
    expect(KRKit.ZONES[KRKit.FALLBACK_PIECE]).toBeDefined();
    expect(KRKit.COALESCE_MS).toBe(14);
  });

  it("KRKit / KRCore の公開オブジェクト自体が freeze され、再代入で差し替えられない", () => {
    expect(Object.isFrozen(KRKit)).toBe(true);
    expect(Object.isFrozen(KRCore)).toBe(true);
    const zones = KRKit.ZONES;
    attempt(() => { KRKit.ZONES = {}; });
    attempt(() => { KRCore.ZONES = {}; });
    attempt(() => { KRCore.routeKey = () => null; });
    expect(KRKit.ZONES).toBe(zones);
    expect(KRCore.ZONES).toBe(zones);
    expect(KRCore.routeKey("Space")).toBe("kick");
  });
});

describe("KRCore の再公開（同一性）", () => {
  it("KRCore.ZONES 等は KRKit の同一オブジェクトである（コピーではない）", () => {
    expect(KRCore.ZONES).toBe(KRKit.ZONES);
    expect(KRCore.KEYMAP).toBe(KRKit.KEYMAP);
    expect(KRCore.LAYOUT_MAIN).toBe(KRKit.LAYOUT_MAIN);
    expect(KRCore.LAYOUT_NAV).toBe(KRKit.LAYOUT_NAV);
  });

  it("スカラーも KRKit と一致する", () => {
    expect(KRCore.FALLBACK_PIECE).toBe(KRKit.FALLBACK_PIECE);
    expect(KRCore.COALESCE_MS).toBe(KRKit.COALESCE_MS);
  });
});

describe("KEYMAP の畳み込み", () => {
  it("ZONES の全キーが、そのパーツへ引ける形で KEYMAP に入っている", () => {
    let total = 0;
    for (const [piece, z] of Object.entries(KRKit.ZONES)) {
      for (const k of z.keys) {
        expect(KRKit.KEYMAP[k]).toBe(piece);
        total++;
      }
    }
    expect(Object.keys(KRKit.KEYMAP).length).toBe(total);
  });
});
