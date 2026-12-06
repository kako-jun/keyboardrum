import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const NAV = require("../frontend/web-nav.js");
const design = readFileSync(new URL("../DESIGN.md", import.meta.url), "utf8");
const indexHtml = readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
const appWebJs = readFileSync(new URL("../frontend/app-web.js", import.meta.url), "utf8");
const settingsHtml = readFileSync(new URL("../frontend/settings.html", import.meta.url), "utf8");
const settingsCss = readFileSync(new URL("../frontend/settings.css", import.meta.url), "utf8");

// data-web-nav を持つ要素だけを返す fake document
function fakeWin(extra = {}, protocol = "https:", navCount = 1) {
  const els = Array.from({ length: navCount }, () => ({ hidden: true }));
  return {
    els,
    location: { protocol },
    document: { querySelectorAll: sel => (sel === "[data-web-nav]" ? els : []) },
    ...extra,
  };
}

describe("isWebBuild（Tauri では出さない規則。footer-meta と共通）", () => {
  it("http/https のブラウザだけ true", () => {
    expect(NAV.isWebBuild(fakeWin({}, "https:"))).toBe(true);
    expect(NAV.isWebBuild(fakeWin({}, "http:"))).toBe(true);
  });
  it("__TAURI__ / __TAURI_INTERNALS__ があれば http でも false（WebView2 の http://tauri.localhost 対策）", () => {
    expect(NAV.isWebBuild(fakeWin({ __TAURI__: {} }, "http:"))).toBe(false);
    expect(NAV.isWebBuild(fakeWin({ __TAURI_INTERNALS__: {} }))).toBe(false);
  });
  it("tauri: / file: プロトコルは false", () => {
    expect(NAV.isWebBuild(fakeWin({}, "tauri:"))).toBe(false);
    expect(NAV.isWebBuild(fakeWin({}, "file:"))).toBe(false);
  });
});

describe("init", () => {
  it("Web: data-web-nav の要素を全て出す", () => {
    const w = fakeWin({}, "https:", 2);
    NAV.init(w);
    expect(w.els.map(e => e.hidden)).toEqual([false, false]);
  });
  it("Tauri: 何も出さない（設定窓をトップへ遷移させない）", () => {
    const w = fakeWin({ __TAURI__: {} }, "http:", 2);
    NAV.init(w);
    expect(w.els.map(e => e.hidden)).toEqual([true, true]);
  });
});

describe("markup / docs", () => {
  it("index.html: ヘッダに設定への導線があり、hidden 始まりで web-nav.js を読む", () => {
    const m = indexHtml.match(/<a[^>]*\bhref="settings\.html"[^>]*>([^<]*)<\/a>/);
    expect(m).not.toBeNull();
    expect(m[0]).toContain("data-web-nav");
    expect(m[0]).toMatch(/\bhidden\b/);
    expect(m[1]).toBe("設定");
    // 導線はヘッダ内（常時見える位置）にある
    expect(indexHtml.indexOf('href="settings.html"')).toBeLessThan(indexHtml.indexOf("</header>"));
    expect(indexHtml).toContain('<script src="web-nav.js">');
    expect(indexHtml).toContain("[hidden] { display: none !important; }");
  });
  it("settings.html: ヘッダにトップへ戻る導線があり、hidden 始まりで web-nav.js を読む", () => {
    const m = settingsHtml.match(/<a[^>]*\bhref="index\.html"[^>]*>([^<]*)<\/a>/);
    expect(m).not.toBeNull();
    expect(m[0]).toContain("data-web-nav");
    expect(m[0]).toMatch(/\bhidden\b/);
    expect(m[1]).toContain("トップ");
    expect(settingsHtml.indexOf('href="index.html"')).toBeLessThan(settingsHtml.indexOf("</header>"));
    expect(settingsHtml).toContain('<script src="web-nav.js">');
  });
  it("index.html: ヘッダの z-index が #hint の覆いより大きい（導線が開始前でも押せる）", () => {
    const zIndex = (re) => {
      const m = indexHtml.match(re);
      expect(m).not.toBeNull();
      const z = m[1].match(/z-index:\s*(\d+)/);
      expect(z).not.toBeNull();
      return Number(z[1]);
    };
    expect(zIndex(/\bheader\s*\{([^}]*)\}/)).toBeGreaterThan(zIndex(/#hint\s*\{([^}]*)\}/));
  });
  it("settings.css: .nav-back がピルと同じ体裁（999px 角丸）で :focus-visible の輪郭がある", () => {
    const i = settingsCss.indexOf(".nav-back {");
    expect(i).toBeGreaterThanOrEqual(0);
    const block = settingsCss.slice(i, settingsCss.indexOf("}", i));
    expect(block).toContain("border-radius: 999px;");
    expect(settingsCss).toContain(".nav-back:focus-visible");
    // index.html 側と同じく [hidden] の display:none 規則がある（導線の hidden 始まりを担保）
    expect(settingsCss).toContain("[hidden] { display: none !important; }");
  });
  it("index.html: Web 版の制約の案内（web-note）が data-web-nav で hidden 始まり、文言は辞書から流し込む", () => {
    const m = indexHtml.match(/<div class="web-note"[^>]*>/);
    expect(m).not.toBeNull();
    expect(m[0]).toContain("data-web-nav");
    expect(m[0]).toMatch(/\bhidden\b/);
    expect(indexHtml).toContain('id="web-note-title"');
    expect(indexHtml).toContain('id="web-note-body"');
    // 辞書（kr-i18n.js）が app-web.js より前に読み込まれる
    expect(indexHtml.indexOf('src="kr-i18n.js"')).toBeGreaterThan(-1);
    expect(indexHtml.indexOf('src="kr-i18n.js"')).toBeLessThan(indexHtml.indexOf('src="app-web.js"'));
    // app-web.js が辞書の webNote* を流し込む（トップページ側に文言を直書きで増やさない）
    expect(appWebJs).toContain("KRI18n.resolveLocale(");
    expect(appWebJs).toContain("webNoteTitle");
    expect(appWebJs).toContain("webNoteBody");
  });
  it("DESIGN.md: 2 ページ構成と往復導線・Web 専用（Tauri では出さない）が書いてある", () => {
    expect(design).toContain("トップページと設定画面の 2 ページで成り立つ");
    expect(design).toContain("往復の導線を常時見える位置に置く");
    expect(design).toContain("ローカル版（Tauri）では出さない");
    expect(design).toContain("設定画面は設定だけにし");
  });
});
