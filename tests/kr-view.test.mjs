import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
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
