import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

// DOM レベルの統合テスト（#29 / #32 のフォローアップ）。
// 実物の HTML とスクリプトを jsdom で開いて実行し、実際の操作（セレクト切替・
// スイッチ切替・打鍵・タップ）に対する表示と発音の振る舞いを検証する。
// 音声（KRAudio）と実キーフックの start だけは観測用のスタブに差し替える
// （音声デバイスと OS フックは検証対象ではない）。tapAdapter は実物 kr-input.js の
// KRInput.tapAdapter を使う。localStorage は差し替え可能にし、
// 設定窓とトップページで同じ実物を共有させることで「ページ間共有」を再現する。
//
// テスト ID の接頭辞: DL=言語まわりの DOM 挙動 / DP=一時停止連動の DOM 統合

const read = name => readFileSync(new URL(`../frontend/${name}`, import.meta.url), "utf8");

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    _map: map,
  };
}

// ページを開き、共通スクリプト（正本）と対象ページのスクリプトを実物で実行する。
function loadPage(htmlFile, pageScript, storage) {
  const dom = new JSDOM(read(htmlFile), {
    url: "https://keyboardrum.example/",
    runScripts: "outside-only",
  });
  const { window } = dom;
  Object.defineProperty(window, "localStorage", { value: storage, configurable: true });
  const audio = {
    play: vi.fn(), unlock: vi.fn(), setVolume: vi.fn(),
    // 出力モード結線（#9）が使う面のスタブ（実物の検証は kr-speech 側のテストが担う）
    drumOutput: () => ({ play: vi.fn() }),
    setOutputProvider: vi.fn(),
    getOutputProvider: vi.fn(() => null),
    createCombinedOutput: providers => ({ play: (piece, hitInfo) => { for (const p of providers) p.play(piece, hitInfo); } }),
  };
  // 実物 kr-input.js を読み込み、実物の tapAdapter を取り出す（start だけ観測用に差し替える）
  window.eval(read("kr-input.js"));
  const realTapAdapter = window.KRInput.tapAdapter;
  const input = {
    inTauri: false,
    handler: null,
    start(h) { this.handler = h; },
    tapAdapter: realTapAdapter,
  };
  window.KRAudio = audio;
  window.KRInput = input;
  for (const src of ["kr-kit.js", "kr-core.js", "kr-i18n.js", "kr-state.js", "kr-speech.js", "kr-view.js"]) window.eval(read(src));
  window.eval(read(pageScript));
  return { window, document: window.document, audio, input };
}

const loadSettings = storage => loadPage("settings.html", "app-settings.js", storage);
const loadTop = storage => loadPage("index.html", "app-web.js", storage);

function pressKey(page, code) {
  page.input.handler({ code, down: true });
  page.input.handler({ code, down: false });
}

describe("言語セレクトの DOM 挙動（#29）", () => {
  it("DL1: セレクトには目に見えるラベルが結び付いている（aria-label だけに頼らない）", () => {
    const { document } = loadSettings(fakeStorage({ "kr.lang": "ja" }));
    const select = document.getElementById("lang");
    const label = document.querySelector('label[for="lang"]');
    expect(label).not.toBeNull();
    expect(label.control).toBe(select); // ラベルとセレクトが実際に結び付いている
    expect(label.hidden).toBe(false);
    expect(label.textContent).toBe("言語");
  });

  it("DL2: セレクトを切り替えると表示文言が実際に変わり、選択が保存される", () => {
    const storage = fakeStorage({ "kr.lang": "ja" });
    const { window, document } = loadSettings(storage);
    const select = document.getElementById("lang");
    const tab = document.getElementById("tab-keyboard");
    const label = document.querySelector('label[for="lang"]');
    const legendFirst = document.querySelector("#legend li .lbl");
    // 切替前（日本語）
    expect(document.documentElement.lang).toBe("ja");
    expect(tab.textContent).toBe("キーボード");
    expect(document.getElementById("pill").textContent).toBe("動作中");
    expect(legendFirst.textContent).toBe("キック (足)");

    select.value = "en";
    select.dispatchEvent(new window.Event("change"));

    // 切替後（英語）: 静的文言・ラベル・ピル・凡例・文書言語・タイトルが追随する
    expect(storage.getItem("kr.lang")).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe("keyboardrum Settings");
    expect(tab.textContent).toBe("Keyboard");
    expect(label.textContent).toBe("Language");
    expect(select.getAttribute("aria-label")).toBe("Language");
    expect(document.getElementById("pill").textContent).toBe("Running");
    expect(legendFirst.textContent).toBe("Kick (pedal)");

    // 戻すと日本語表示に復帰する
    select.value = "ja";
    select.dispatchEvent(new window.Event("change"));
    expect(storage.getItem("kr.lang")).toBe("ja");
    expect(tab.textContent).toBe("キーボード");
    expect(label.textContent).toBe("言語");
  });

  it("DL3: 保存済みの言語で開くと、最初からその言語で表示される", () => {
    const { document } = loadSettings(fakeStorage({ "kr.lang": "en" }));
    expect(document.getElementById("lang").value).toBe("en");
    expect(document.getElementById("tab-keyboard").textContent).toBe("Keyboard");
    expect(document.querySelector('label[for="lang"]').textContent).toBe("Language");
  });
});

describe("一時停止状態のページ間連動（#32）", () => {
  it("DP1: 設定でオフにすると保存され、トップページで鳴らなくなる。オンに戻すと再び鳴る", () => {
    const storage = fakeStorage({ "kr.lang": "ja" });

    // 設定窓: 初期はオン（動作中）
    const settings = loadSettings(storage);
    const enabled = settings.document.getElementById("enabled");
    const pill = settings.document.getElementById("pill");
    expect(enabled.checked).toBe(true);
    expect(pill.textContent).toBe("動作中");

    // オフにする → 正本（kr.paused）へ保存され、ピルも追随する
    enabled.checked = false;
    enabled.dispatchEvent(new settings.window.Event("change"));
    expect(storage.getItem("kr.paused")).toBe("1");
    expect(pill.textContent).toBe("一時停止中");

    // トップページ（同じ保存を共有）: 打鍵しても鳴らない。ただし光る表示とカウントは従来どおり動く
    const top = loadTop(storage);
    pressKey(top, "KeyA");
    expect(top.audio.play).not.toHaveBeenCalled();
    expect(top.document.getElementById("count").textContent).toBe("1");
    expect(top.document.getElementById("ticker").textContent).not.toBe("");

    // 設定窓を開き直すと保存状態が初期表示に反映され、オンに戻すと保存も戻る
    const settings2 = loadSettings(storage);
    const enabled2 = settings2.document.getElementById("enabled");
    expect(enabled2.checked).toBe(false);
    expect(settings2.document.getElementById("pill").textContent).toBe("一時停止中");
    enabled2.checked = true;
    enabled2.dispatchEvent(new settings2.window.Event("change"));
    expect(storage.getItem("kr.paused")).toBe("0");

    // トップページを開き直すと再び鳴る
    const top2 = loadTop(storage);
    pressKey(top2, "KeyA");
    expect(top2.audio.play).toHaveBeenCalledTimes(1);
    expect(top2.audio.play).toHaveBeenCalledWith("snare", { code: "KeyA" });
  });

  it("DP2: オフ保存済みで開くと、スイッチ・ピル・実発音が一致する（設定窓のプレビューもトップも鳴らない）", () => {
    const storage = fakeStorage({ "kr.lang": "ja", "kr.paused": "1" });

    const settings = loadSettings(storage);
    expect(settings.document.getElementById("enabled").checked).toBe(false);
    const pill = settings.document.getElementById("pill");
    expect(pill.textContent).toBe("一時停止中");
    expect(pill.className).toContain("off");
    // 実キーのプレビュー発音も止まる
    pressKey(settings, "KeyA");
    expect(settings.audio.play).not.toHaveBeenCalled();
    // キー図クリックのプレビュー発音も止まる
    const key = settings.document.querySelector('.key[data-code="KeyS"]');
    key.dispatchEvent(new settings.window.MouseEvent("pointerdown", { bubbles: true }));
    expect(settings.audio.play).not.toHaveBeenCalled();

    const top = loadTop(storage);
    pressKey(top, "KeyA");
    const zone = top.document.querySelector(".zone.p-snare");
    zone.dispatchEvent(new top.window.MouseEvent("pointerdown", { bubbles: true }));
    expect(top.audio.play).not.toHaveBeenCalled();
    // 発音以外の演出（カウント）は止まらない
    expect(top.document.getElementById("count").textContent).toBe("2");
  });

  it("DP3: オン（未保存）の状態では設定窓のプレビューもトップも鳴る（ゲートが常に閉じているのではないこと）", () => {
    const storage = fakeStorage({ "kr.lang": "ja" });

    const settings = loadSettings(storage);
    pressKey(settings, "KeyA");
    expect(settings.audio.play).toHaveBeenCalledTimes(1);
    expect(settings.audio.play).toHaveBeenCalledWith("snare", { code: "KeyA" });

    const top = loadTop(storage);
    pressKey(top, "KeyA");
    expect(top.audio.play).toHaveBeenCalledTimes(1);
    expect(top.audio.play).toHaveBeenCalledWith("snare", { code: "KeyA" });
  });
});
