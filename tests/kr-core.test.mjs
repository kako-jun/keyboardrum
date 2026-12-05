import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { ZONES, KEYMAP, pieceFor, createHitFilter, LAYOUT_MAIN, LAYOUT_NAV, FALLBACK_PIECE } = require("../frontend/kr-core.js");

function clock() { let t = 0; return { now: () => t, set: v => { t = v; } }; }

describe("割り当て表 ZONES", () => {
  it("同じキーが 2 つの楽器に重複して割り当てられていない", () => {
    const seen = new Map();
    for (const [piece, z] of Object.entries(ZONES)) {
      for (const k of z.keys) {
        expect(seen.has(k), `${k} が ${seen.get(k)} と ${piece} に重複`).toBe(false);
        seen.set(k, piece);
      }
    }
  });
  it("全楽器に色・記号・ラベルがある", () => {
    for (const z of Object.values(ZONES)) {
      expect(z.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(z.sym).toBeTruthy();
      expect(z.label).toBeTruthy();
    }
  });
  it("スペースはキック、ホーム段左はスネア", () => {
    expect(pieceFor("Space")).toBe("kick");
    expect(pieceFor("KeyA")).toBe("snare");
  });
  it("未マップのキーはフォールバックの楽器で鳴る", () => {
    expect(pieceFor("Numpad5")).toBe(FALLBACK_PIECE);
    expect(pieceFor("Unknown")).toBe(FALLBACK_PIECE);
    expect(KEYMAP["Numpad5"]).toBeUndefined();
  });
});

describe("キーボード図のレイアウト", () => {
  it("全行の合計幅が同じ（キー列が揃う）", () => {
    const width = row => row.reduce((s, i) => s + (Array.isArray(i) ? i[2] : i.gap), 0);
    for (const row of LAYOUT_MAIN) expect(width(row)).toBe(15);
    for (const row of LAYOUT_NAV) expect(width(row)).toBe(3);
  });
  it("ナビ側の行数がメイン側と同じ（行が揃う）", () => {
    expect(LAYOUT_NAV.length).toBe(LAYOUT_MAIN.length);
  });
  it("図に出るキーは同じ code を二度使わない", () => {
    const codes = [...LAYOUT_MAIN, ...LAYOUT_NAV].flat().filter(Array.isArray).map(i => i[0]);
    expect(new Set(codes).size).toBe(codes.length);
  });
  it("ZONES で割り当てたキーは（ContextMenu 含め）ほぼ全部図に載っている", () => {
    const codes = new Set([...LAYOUT_MAIN, ...LAYOUT_NAV].flat().filter(Array.isArray).map(i => i[0]));
    const missing = Object.keys(KEYMAP).filter(k => !codes.has(k));
    expect(missing).toEqual([]);
  });
});

describe("発音フィルタ", () => {
  it("1押下＝1打：離すまで同じキーの再押下（オートリピート）は無視", () => {
    const c = clock(); const f = createHitFilter({ now: c.now });
    expect(f.press("KeyA")).toBe("snare");
    c.set(100);
    expect(f.press("KeyA")).toBeNull();
    f.release("KeyA");
    c.set(200);
    expect(f.press("KeyA")).toBe("snare");
  });
  it("reset() すると keyup を経なくても同じキーを再び押せる", () => {
    const c = clock(); const f = createHitFilter({ now: c.now });
    expect(f.press("KeyA")).toBe("snare");
    f.reset();
    // reset が消すのは押下中集合のみ。同一パーツの合流窓（14ms）を過ぎてから再押下する
    c.set(100);
    expect(f.press("KeyA")).toBe("snare");
  });
  it("異なるパーツの同時押しは両方鳴る（ポリフォニー）", () => {
    const c = clock(); const f = createHitFilter({ now: c.now });
    expect(f.press("Space")).toBe("kick");
    expect(f.press("KeyA")).toBe("snare");
  });
  it("同一パーツの 2 キー同時押しは 1 回だけ（14ms 窓で合流）", () => {
    const c = clock(); const f = createHitFilter({ now: c.now });
    expect(f.press("KeyA")).toBe("snare");
    c.set(5);
    expect(f.press("KeyS")).toBeNull();
    expect(f.stats.coalesced).toBe(1);
    c.set(14);
    expect(f.press("KeyD")).toBe("snare");
  });
  it("未マップのキーも鳴る（フォールバック）", () => {
    const c = clock(); const f = createHitFilter({ now: c.now });
    expect(f.press("NumpadEnter")).toBe(FALLBACK_PIECE);
  });
  it("統計だけを持ち、押されたキー名の履歴は持たない", () => {
    const c = clock(); const f = createHitFilter({ now: c.now });
    f.press("KeyA"); f.release("KeyA");
    expect(Object.keys(f.stats).sort()).toEqual(["coalesced", "hits", "total"]);
    expect(f.stats.hits).toEqual({ snare: 1 });
  });
});

describe("タップ入力（filter.tap）", () => {
  it("同一パーツの連続・同時タップも間引かない（合流・オートリピートの対象外）", () => {
    const c = clock(); const f = createHitFilter({ now: c.now });
    expect(f.tap("snare")).toBe("snare");
    expect(f.tap("snare")).toBe("snare");
    expect(f.tap("kick")).toBe("kick");
    expect(f.stats.total).toBe(3);
    expect(f.stats.hits.snare).toBe(2);
    expect(f.stats.coalesced).toBe(0);
  });
  it("未知のパーツは鳴らさない", () => {
    const f = createHitFilter();
    expect(f.tap("nope")).toBeNull();
    expect(f.stats.total).toBe(0);
  });
});

describe("Rust 側の変換表（src-tauri/src/keymap.rs）との整合", () => {
  it("ZONES の全キーを Rust 側が出力できる（rdev に無い ContextMenu を除く）", async () => {
    const { readFileSync } = await import("node:fs");
    const rs = readFileSync(new URL("../src-tauri/src/keymap.rs", import.meta.url), "utf8");
    const emitted = new Set([...rs.matchAll(/=> "([A-Za-z0-9]+)"/g)].map(m => m[1]));
    const missing = Object.keys(KEYMAP).filter(k => k !== "ContextMenu" && !emitted.has(k));
    expect(missing).toEqual([]);
  });
});
