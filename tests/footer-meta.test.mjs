import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const FM = require("../frontend/footer-meta.js");
const design = readFileSync(new URL("../DESIGN.md", import.meta.url), "utf8");
const html = readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");

function fakeWin(extra = {}, protocol = "https:") {
  const els = {};
  for (const id of ["footer-meta", "visit-counter", "visit-count", "build-version"]) els[id] = { hidden: true, textContent: "" };
  return { els, location: { protocol }, document: { getElementById: id => els[id] }, ...extra };
}
const res = (body, ok = true) => ({ ok, text: async () => body, json: async () => JSON.parse(body) });
const router = (visit, build) => async url => {
  if (url.startsWith("https://api.nostalgic")) return typeof visit === "function" ? visit() : visit;
  return typeof build === "function" ? build() : build;
};

describe("isWebBuild（Tauri では出さない規則）", () => {
  it("http/https のブラウザだけ true", () => {
    expect(FM.isWebBuild(fakeWin({}, "https:"))).toBe(true);
    expect(FM.isWebBuild(fakeWin({}, "http:"))).toBe(true);
  });
  it("__TAURI__ / __TAURI_INTERNALS__ があれば http でも false（WebView2 の http://tauri.localhost 対策）", () => {
    expect(FM.isWebBuild(fakeWin({ __TAURI__: {} }, "http:"))).toBe(false);
    expect(FM.isWebBuild(fakeWin({ __TAURI_INTERNALS__: {} }))).toBe(false);
  });
  it("tauri: / file: プロトコルは false", () => {
    expect(FM.isWebBuild(fakeWin({}, "tauri:"))).toBe(false);
    expect(FM.isWebBuild(fakeWin({}, "file:"))).toBe(false);
  });
});

describe("formatCount / formatVersion", () => {
  it("数字だけを桁区切りにする", () => {
    expect(FM.formatCount("1234\n")).toBe((1234).toLocaleString());
    expect(FM.formatCount("0")).toBe("0");
  });
  it("非数字は null", () => {
    for (const b of ["", "abc", "12a", "-1", "1.5", "<html>"]) expect(FM.formatCount(b)).toBeNull();
  });
  it("YYYY-MM-DD だけ vYYYY-MM-DD", () => {
    expect(FM.formatVersion({ date: "2026-12-05" })).toBe("v2026-12-05");
    expect(FM.formatVersion({ date: "x" })).toBeNull();
    expect(FM.formatVersion(null)).toBeNull();
  });
});

describe("init", () => {
  it("成功: カウンタとバージョンを出す（increment・no-store で呼ぶ）", async () => {
    const w = fakeWin(); const calls = [];
    await FM.init(w, async (u, o) => { calls.push([u, o]); return router(res("1234"), res('{"date":"2026-12-05"}'))(u); });
    expect(w.els["visit-count"].textContent).toBe((1234).toLocaleString());
    expect(w.els["visit-counter"].hidden).toBe(false);
    expect(w.els["build-version"].textContent).toBe("v2026-12-05");
    expect(w.els["build-version"].hidden).toBe(false);
    expect(calls[0][0]).toBe("https://api.nostalgic.llll-ll.com/visit?action=increment&id=keyboardrum-663f54e8&format=text");
    expect(calls[0][1]).toEqual({ cache: "no-store" });
  });
  it("非数字・!ok・例外・build-date 無し: カウンタ/バージョンは hidden のまま", async () => {
    for (const visit of [res("<html>"), res("5", false), () => { throw new Error("net"); }]) {
      const w = fakeWin();
      await FM.init(w, async u => router(visit, res("", false))(u));
      expect(w.els["visit-counter"].hidden).toBe(true);
      expect(w.els["build-version"].hidden).toBe(true);
    }
  });
  it("Tauri: 何も取得せず何も出さない", async () => {
    const w = fakeWin({ __TAURI__: {} }); let n = 0;
    await FM.init(w, async () => { n++; return res("1"); });
    expect(n).toBe(0);
    expect(w.els["footer-meta"].hidden).toBe(true);
    expect(w.els["visit-counter"].hidden).toBe(true);
  });
});

describe("markup / docs", () => {
  it("index.html: 要素は hidden 始まりで、display を持つ要素には [hidden] 規則がある", () => {
    expect(html).toMatch(/id="footer-meta" hidden/);
    expect(html).toMatch(/id="visit-counter" hidden/);
    expect(html).toMatch(/id="build-version" hidden/);
    expect(html).toContain("[hidden] { display: none !important; }");
    expect(html).toContain('<script src="footer-meta.js">');
  });
  it("DESIGN.md にカウンタ ID と Pages 設定が書いてある", () => {
    expect(design).toContain("keyboardrum-663f54e8");
    expect(design).toContain("npm run build");
  });
});
