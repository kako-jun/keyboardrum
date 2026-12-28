import { describe, it, expect } from "vitest";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JSDOM } from "jsdom";

// kr-view（#2 フェーズ1）: createKitView の生成・flash・count 表示を固定する。
// dom-integration.test.mjs と同じ流儀で、実物のスクリプトを jsdom の window で実行する。

const read = name => readFileSync(new URL(`../frontend/${name}`, import.meta.url), "utf8");

function loadView() {
  const dom = new JSDOM(
    `<!DOCTYPE html><body><div id="kit"></div><div id="ticker"></div><span id="count">0</span></body>`,
    { url: "https://keyboardrum.example/", runScripts: "outside-only" },
  );
  const { window } = dom;
  window.eval(read("kr-kit.js"));
  window.eval(read("kr-view.js"));
  const view = window.KRView.createKitView({
    kitEl: window.document.getElementById("kit"),
    tickerEl: window.document.getElementById("ticker"),
    countEl: window.document.getElementById("count"),
  });
  return { window, document: window.document, view };
}

describe("KRView.ORDER / FULL の不変性", () => {
  it("ORDER は freeze され、push でも中身が変わらない", () => {
    const { window } = loadView();
    const { ORDER } = window.KRView;
    expect(Object.isFrozen(ORDER)).toBe(true);
    // jsdom realm の TypeError なので instanceof ではなくメッセージで固定する
    expect(() => ORDER.push("nope")).toThrow(/not extensible/);
    expect([...ORDER]).toEqual(["hihat", "crash", "snare", "ride", "tomHi", "tomFloor", "pedalHat", "openhat", "rim", "kick"]);
  });

  it("FULL は has で rim/kick のみ true、追加・削除の手段を持たず、反復できる", () => {
    const { window } = loadView();
    const { FULL } = window.KRView;
    expect(Object.isFrozen(FULL)).toBe(true);
    expect(FULL.has("rim")).toBe(true);
    expect(FULL.has("kick")).toBe(true);
    expect(FULL.has("snare")).toBe(false);
    expect(FULL.size).toBe(2);
    expect([...FULL].sort()).toEqual(["kick", "rim"]);
    // 生の Set ではないので add/delete/clear では壊せない
    expect(FULL.add).toBeUndefined();
    expect(FULL.delete).toBeUndefined();
    expect(FULL.clear).toBeUndefined();
    expect(FULL.has("rim")).toBe(true);
  });

  it("forEach の第3引数は facade 自身で、それ経由では中身を変更できない", () => {
    const { window } = loadView();
    const { FULL } = window.KRView;
    const seen = [];
    FULL.forEach((v, k, s) => seen.push([v, k, s]));
    expect(seen.length).toBe(2);
    for (const [v, k, s] of seen) {
      expect(k).toBe(v);
      expect(s).toBe(FULL); // 生の Set ではなく facade が渡る
    }
    // thisArg はコールバックの this として渡る
    const thisArg = { marker: true };
    let gotThis;
    FULL.forEach(function () { gotThis = this; }, thisArg);
    expect(gotThis).toBe(thisArg);
    // 第3引数経由で add を試みても（facade に add は無い）中身は変わらない
    FULL.forEach((v, k, s) => { try { s.add("snare"); } catch { /* facade には add が無い */ } });
    expect(FULL.size).toBe(2);
    expect(FULL.has("snare")).toBe(false);
    expect([...FULL].sort()).toEqual(["kick", "rim"]);
  });

  it("KRView 自体が freeze され、ORDER / FULL を再代入できない", () => {
    const { window } = loadView();
    expect(Object.isFrozen(window.KRView)).toBe(true);
    expect(() => { window.KRView.ORDER = []; }).toThrow(TypeError);
    expect(() => { window.KRView.FULL = new Set(); }).toThrow(TypeError);
    expect(window.KRView.ORDER.length).toBe(10);
    expect(window.KRView.FULL.has("kick")).toBe(true);
  });
});

describe("KRKit 未読込時のガード", () => {
  it("kr-view.js は KRKit が無いと kr-kit.js の未読込が分かるエラーで落ちる", () => {
    const dom = new JSDOM(`<!DOCTYPE html><body></body>`, { url: "https://keyboardrum.example/", runScripts: "outside-only" });
    expect(() => dom.window.eval(read("kr-view.js"))).toThrow(/kr-kit\.js が読み込まれていません/);
  });

  it("kr-core.js は KRKit が無いと kr-kit.js の未読込が分かるエラーで落ちる", () => {
    const dom = new JSDOM(`<!DOCTYPE html><body></body>`, { url: "https://keyboardrum.example/", runScripts: "outside-only" });
    expect(() => dom.window.eval(read("kr-core.js"))).toThrow(/kr-kit\.js が読み込まれていません/);
  });

  it("CJS 経路でも kr-kit.js が無いと MODULE_NOT_FOUND ではなく未読込の明示エラーになる（kr-view.js / kr-core.js）", () => {
    // kr-kit.js の無い一時ディレクトリに対象ファイルだけを置き、別プロセスで require する。
    // モジュールキャッシュには触れないので、既存テストの読み込みには影響しない。
    const dir = mkdtempSync(join(tmpdir(), "kr-guard-"));
    try {
      for (const name of ["kr-view.js", "kr-core.js"]) {
        writeFileSync(join(dir, name), read(name));
        let stderr = "";
        try {
          execFileSync(process.execPath, ["-e", `require(${JSON.stringify(join(dir, name))})`], { encoding: "utf8" });
        } catch (e) { stderr = String(e.stderr || ""); }
        expect(stderr).toMatch(/kr-kit\.js が読み込まれていません/);
        expect(stderr).not.toMatch(/MODULE_NOT_FOUND|Cannot find module/);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("CJS 経路で kr-kit.js が存在し内部 require が失敗した場合は元の MODULE_NOT_FOUND が伝播する（kr-view.js / kr-core.js）", () => {
    // kr-kit.js 自体は存在するが、その内部 require 先が無い一時ディレクトリで別プロセス require する。
    // MODULE_NOT_FOUND でも見つからなかったのは kr-kit.js ではないので、未読込と誤分類せず
    // 元の MODULE_NOT_FOUND（見つからない内部依存の名前を含む）がそのまま伝播することを固定する。
    const dir = mkdtempSync(join(tmpdir(), "kr-guard-dep-"));
    try {
      writeFileSync(join(dir, "kr-kit.js"), `require("./no-such-dep.js");\n`);
      for (const name of ["kr-view.js", "kr-core.js"]) {
        writeFileSync(join(dir, name), read(name));
        let stderr = "";
        try {
          execFileSync(process.execPath, ["-e", `require(${JSON.stringify(join(dir, name))})`], { encoding: "utf8" });
        } catch (e) { stderr = String(e.stderr || ""); }
        expect(stderr).toMatch(/Cannot find module '\.\/no-such-dep\.js'/);
        expect(stderr).not.toMatch(/kr-kit\.js が読み込まれていません/);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("CJS 経路で kr-kit.js が内部で throw した場合は未読込と誤報せず元のエラーが出る（kr-view.js / kr-core.js）", () => {
    // kr-kit.js は存在するが読み込み時に throw する一時ディレクトリで別プロセス require する。
    // MODULE_NOT_FOUND 以外のエラーはガードで握り潰さず、そのまま伝播することを固定する。
    const dir = mkdtempSync(join(tmpdir(), "kr-guard-throw-"));
    try {
      writeFileSync(join(dir, "kr-kit.js"), `throw new Error("kit internal boom");\n`);
      for (const name of ["kr-view.js", "kr-core.js"]) {
        writeFileSync(join(dir, name), read(name));
        let stderr = "";
        try {
          execFileSync(process.execPath, ["-e", `require(${JSON.stringify(join(dir, name))})`], { encoding: "utf8" });
        } catch (e) { stderr = String(e.stderr || ""); }
        expect(stderr).toMatch(/kit internal boom/);
        expect(stderr).not.toMatch(/kr-kit\.js が読み込まれていません/);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("KRView.createKitView", () => {
  it("ZONES の全パーツ分のセルを生成し、cells が piece → 要素を返す", () => {
    const { window, document, view } = loadView();
    const pieces = Object.keys(window.KRKit.ZONES);
    expect(document.getElementById("kit").children.length).toBe(pieces.length);
    expect(Object.keys(view.cells).sort()).toEqual([...pieces].sort());
    for (const piece of pieces) {
      const el = view.cells[piece];
      expect(el.classList.contains("zone")).toBe(true);
      expect(el.classList.contains("p-" + piece)).toBe(true);
      expect(el.querySelector(".sym").textContent).toBe(window.KRKit.ZONES[piece].sym);
      expect(el.querySelector(".name").textContent).toBe(window.KRKit.ZONES[piece].label);
    }
  });

  it("flash(piece) で該当セルに hit が付き、ticker の先頭にそのパーツの記号が入る", async () => {
    const { view } = loadView();
    view.flash("hihat"); // 記号 ×
    view.flash("snare"); // 記号 ● が先頭へ
    expect(view.cells.snare.classList.contains("hit")).toBe(true);
    expect(view.cells.hihat.classList.contains("hit")).toBe(true);
    const ticker = view.cells.snare.ownerDocument.getElementById("ticker");
    expect(ticker.textContent).toBe("●×");

    // hit は短時間で外れる
    await new Promise(r => setTimeout(r, 120));
    expect(view.cells.snare.classList.contains("hit")).toBe(false);
  });

  it("未知のパーツの flash は例外なく、ticker に中点が入る", () => {
    const { document, view } = loadView();
    expect(() => view.flash("nope")).not.toThrow();
    expect(document.getElementById("ticker").textContent).toBe("·");
  });

  it("setCount(n) で count 要素の表示が変わる", () => {
    const { document, view } = loadView();
    const count = document.getElementById("count");
    view.setCount(7);
    expect(count.textContent).toBe("7");
    view.setCount(123);
    expect(count.textContent).toBe("123");
    view.setCount(0);
    expect(count.textContent).toBe("0");
  });
});
