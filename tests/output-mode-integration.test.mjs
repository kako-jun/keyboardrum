import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

// 出力モード（#9）の画面結線を検証する DOM 統合テスト。
// dom-integration.test.mjs と同じ流儀: 実物の HTML と結線スクリプト（app-web.js /
// app-audio.js / app-settings.js）を jsdom で実行し、KRAudio / KRSpeech だけを
// 観測用のフェイクに差し替える。フェイク KRAudio は実物と同じく
// 「現在の OutputProvider へ play(piece, hitInfo) を委ねる」動きを再現し、
// フェイク KRSpeech.outputForMode はモードごとに drum / speech / both の
// provider を返す（provider 自体の検証は kr-speech.test.mjs が担う）。
//
// テスト ID の接頭辞: DO=出力モードの DOM 結線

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

function loadPage(htmlFile, pageScript, storage, { tauri = false } = {}) {
  const dom = new JSDOM(read(htmlFile), {
    url: "https://keyboardrum.example/",
    runScripts: "outside-only",
  });
  const { window } = dom;
  Object.defineProperty(window, "localStorage", { value: storage, configurable: true });

  const drumProvider = { play: vi.fn() };
  const speechProvider = { play: vi.fn() };
  let currentProvider = drumProvider;
  const audio = {
    // 実物 KRAudio と同じく、play は現在の OutputProvider へ委ねる
    play: vi.fn((piece, hitInfo) => currentProvider.play(piece, hitInfo)),
    unlock: vi.fn(), setVolume: vi.fn(),
    drumOutput: () => drumProvider,
    setOutputProvider: vi.fn(p => { currentProvider = p; }),
    getOutputProvider: () => currentProvider,
    createCombinedOutput: providers => ({ play: (piece, hitInfo) => { for (const p of providers) p.play(piece, hitInfo); } }),
  };
  const speech = {
    outputForMode: vi.fn((mode, drum, combine) =>
      mode === "speech" ? speechProvider : mode === "both" ? combine([drum, speechProvider]) : drum),
  };
  // 実物 kr-input.js を読み込み、実物の tapAdapter を取り出す（start だけ観測用に差し替える）
  window.eval(read("kr-input.js"));
  const realTapAdapter = window.KRInput.tapAdapter;
  const input = {
    inTauri: tauri,
    handler: null,
    start(h) { this.handler = h; },
    tapAdapter: realTapAdapter,
  };
  const tauriHandlers = {};
  if (tauri) {
    window.__TAURI__ = { event: { listen: (name, cb) => { tauriHandlers[name] = cb; }, emit: vi.fn() } };
  }
  window.KRAudio = audio;
  window.KRInput = input;
  window.KRSpeech = speech;
  for (const src of ["kr-kit.js", "kr-core.js", "kr-i18n.js", "kr-state.js", "kr-view.js"]) window.eval(read(src));
  window.eval(read(pageScript));
  return { window, document: window.document, audio, input, drumProvider, speechProvider, speech, tauriHandlers };
}

function pressKey(page, code, key) {
  page.input.handler({ code, key, down: true });
  page.input.handler({ code, key, down: false });
}

describe("出力モードの画面結線（#9）", () => {
  it("DO1: app-web.js は保存されたモード（kr.output = speech）を出力先へ反映し、打鍵で speech provider が呼ばれる", () => {
    const storage = fakeStorage({ "kr.lang": "ja", "kr.output": "speech" });
    const top = loadPage("index.html", "app-web.js", storage);

    // 起動時に保存値が KRSpeech.outputForMode 経由で KRAudio の出力先になっている
    expect(top.speech.outputForMode).toHaveBeenCalledWith("speech", top.drumProvider, expect.any(Function));
    expect(top.audio.setOutputProvider).toHaveBeenCalled();
    expect(top.audio.getOutputProvider()).toBe(top.speechProvider);

    pressKey(top, "KeyA", "a");
    expect(top.speechProvider.play).toHaveBeenCalledTimes(1);
    expect(top.speechProvider.play).toHaveBeenCalledWith("snare", { code: "KeyA", key: "a" });
    expect(top.drumProvider.play).not.toHaveBeenCalled();
  });

  it("DO2: app-audio.js は kr-output イベントを受けて出力先を切り替える", () => {
    const storage = fakeStorage({ "kr.output": "drum" });
    const audioPage = loadPage("audio.html", "app-audio.js", storage, { tauri: true });

    // 初期値は保存値（drum）: 打鍵は drum provider へ行く
    expect(audioPage.audio.getOutputProvider()).toBe(audioPage.drumProvider);
    pressKey(audioPage, "KeyA");
    expect(audioPage.drumProvider.play).toHaveBeenCalledTimes(1);
    expect(audioPage.speechProvider.play).not.toHaveBeenCalled();

    // 設定窓からの kr-output イベントで speech へ切り替わる
    expect(typeof audioPage.tauriHandlers["kr-output"]).toBe("function");
    audioPage.tauriHandlers["kr-output"]({ payload: { mode: "speech" } });
    expect(audioPage.speech.outputForMode).toHaveBeenCalledWith("speech", audioPage.drumProvider, expect.any(Function));
    expect(audioPage.audio.getOutputProvider()).toBe(audioPage.speechProvider);

    // 別パーツのキーで打つ（同一パーツの合流窓 ~14ms に当たらないように）
    pressKey(audioPage, "Space");
    expect(audioPage.speechProvider.play).toHaveBeenCalledTimes(1);
    expect(audioPage.speechProvider.play).toHaveBeenCalledWith("kick", { code: "Space" });
    expect(audioPage.drumProvider.play).toHaveBeenCalledTimes(1); // 切替後は増えない
  });

  it("DO3: app-settings.js は select の変更を保存し、自窓のプレビュー発音が新しいモードに従う", () => {
    const storage = fakeStorage({ "kr.lang": "ja", "kr.output": "drum" });
    const settings = loadPage("settings.html", "app-settings.js", storage);
    const select = settings.document.getElementById("output");
    expect(select.value).toBe("drum");
    expect(settings.audio.getOutputProvider()).toBe(settings.drumProvider);

    // 変更前のプレビュー発音は drum
    pressKey(settings, "KeyA", "a");
    expect(settings.drumProvider.play).toHaveBeenCalledTimes(1);
    expect(settings.speechProvider.play).not.toHaveBeenCalled();

    // select を speech に変えると localStorage へ保存され、自窓の出力先も切り替わる
    select.value = "speech";
    select.dispatchEvent(new settings.window.Event("change"));
    expect(storage.getItem("kr.output")).toBe("speech");
    expect(select.value).toBe("speech");
    expect(settings.audio.getOutputProvider()).toBe(settings.speechProvider);

    // 実キーのプレビュー発音が speech に従う（別パーツのキーで打つ: 合流窓を避ける）
    pressKey(settings, "Space", " ");
    expect(settings.speechProvider.play).toHaveBeenCalledTimes(1);
    expect(settings.speechProvider.play).toHaveBeenCalledWith("kick", { code: "Space", key: " " });
    expect(settings.drumProvider.play).toHaveBeenCalledTimes(1);

    // キー図クリックのプレビュー発音も speech に従う
    const key = settings.document.querySelector('.key[data-code="KeyS"]');
    key.dispatchEvent(new settings.window.MouseEvent("pointerdown", { bubbles: true }));
    expect(settings.speechProvider.play).toHaveBeenCalledTimes(2);
    expect(settings.speechProvider.play).toHaveBeenLastCalledWith("snare", { code: "KeyS" });
    expect(settings.drumProvider.play).toHaveBeenCalledTimes(1);
  });
});
