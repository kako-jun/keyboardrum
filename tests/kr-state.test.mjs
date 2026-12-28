import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const STATE = require("../frontend/kr-state.js");
const appWebJs = readFileSync(new URL("../frontend/app-web.js", import.meta.url), "utf8");
const appSettingsJs = readFileSync(new URL("../frontend/app-settings.js", import.meta.url), "utf8");
const indexHtml = readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
const settingsHtml = readFileSync(new URL("../frontend/settings.html", import.meta.url), "utf8");
const i18nJs = readFileSync(new URL("../frontend/kr-i18n.js", import.meta.url), "utf8");

// localStorage の最小モック（ページ間共有の正本として振る舞わせる）
function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    _map: map,
  };
}

describe("loadPaused / savePaused（保存状態の読み書き）", () => {
  it("未保存なら一時停止していない（false）", () => {
    expect(STATE.loadPaused(fakeStorage())).toBe(false);
  });
  it("savePaused(true) → loadPaused が true、savePaused(false) → false に戻る", () => {
    const s = fakeStorage();
    STATE.savePaused(s, true);
    expect(s._map.get(STATE.PAUSED_KEY)).toBe("1");
    expect(STATE.loadPaused(s)).toBe(true);
    STATE.savePaused(s, false);
    expect(STATE.loadPaused(s)).toBe(false);
  });
  it("壊れた値（\"1\" 以外）は一時停止していないとして扱う", () => {
    expect(STATE.loadPaused(fakeStorage({ [STATE.PAUSED_KEY]: "yes" }))).toBe(false);
  });
  it("ストレージが例外を投げても落ちない（読む側は false、書く側は無言）", () => {
    const broken = {
      getItem() { throw new Error("denied"); },
      setItem() { throw new Error("denied"); },
    };
    expect(STATE.loadPaused(broken)).toBe(false);
    expect(() => STATE.savePaused(broken, true)).not.toThrow();
  });
});

describe("playUnlessPaused（発音ゲートの振る舞い）", () => {
  it("一時停止していない時は play が呼ばれ、true を返す", () => {
    const play = vi.fn();
    const played = STATE.playUnlessPaused(fakeStorage(), play, "snare");
    expect(play).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledWith("snare");
    expect(played).toBe(true);
  });
  it("一時停止中は play が呼ばれず、false を返す", () => {
    const play = vi.fn();
    const s = fakeStorage({ [STATE.PAUSED_KEY]: "1" });
    const played = STATE.playUnlessPaused(s, play, "snare");
    expect(play).not.toHaveBeenCalled();
    expect(played).toBe(false);
  });
  it("設定窓で保存した状態をトップ側のゲートがそのまま参照する（ページ間共有）", () => {
    // 設定窓側の操作（savePaused）とトップ側の発音（playUnlessPaused）が同じストレージを共有する想定
    const shared = fakeStorage();
    const play = vi.fn();
    STATE.savePaused(shared, true); // 設定でオフにした
    expect(STATE.playUnlessPaused(shared, play, "kick")).toBe(false);
    expect(play).not.toHaveBeenCalled();
    STATE.savePaused(shared, false); // 設定でオンに戻した
    expect(STATE.playUnlessPaused(shared, play, "kick")).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });
});

describe("loadOutputMode / saveOutputMode（出力モード #9）", () => {
  it("OUTPUT_KEY は \"kr.output\"", () => {
    expect(STATE.OUTPUT_KEY).toBe("kr.output");
  });
  it("未保存なら \"drum\"", () => {
    expect(STATE.loadOutputMode(fakeStorage())).toBe("drum");
  });
  it("save → load の往復（drum / speech / both）", () => {
    for (const mode of ["drum", "speech", "both"]) {
      const s = fakeStorage();
      expect(STATE.saveOutputMode(s, mode)).toBe(mode);
      expect(s._map.get(STATE.OUTPUT_KEY)).toBe(mode);
      expect(STATE.loadOutputMode(s)).toBe(mode);
    }
  });
  it("保存済みの不正値は \"drum\" に倒れる", () => {
    for (const bad of ["DRUM", "voice", "", "1", " drum", "both "]) {
      expect(STATE.loadOutputMode(fakeStorage({ [STATE.OUTPUT_KEY]: bad }))).toBe("drum");
    }
  });
  it("saveOutputMode は不正値を正規化して \"drum\" を保存し、その値を返す", () => {
    const s = fakeStorage();
    expect(STATE.saveOutputMode(s, "voice")).toBe("drum");
    expect(s._map.get(STATE.OUTPUT_KEY)).toBe("drum");
    expect(STATE.loadOutputMode(s)).toBe("drum");
    expect(STATE.saveOutputMode(s, undefined)).toBe("drum");
    expect(STATE.saveOutputMode(s, null)).toBe("drum");
  });
  it("ストレージが例外を投げても落ちない（読む側は \"drum\"、書く側は正規化値を返す）", () => {
    const broken = {
      getItem() { throw new Error("denied"); },
      setItem() { throw new Error("denied"); },
    };
    expect(STATE.loadOutputMode(broken)).toBe("drum");
    expect(STATE.saveOutputMode(broken, "speech")).toBe("speech");
    expect(STATE.saveOutputMode(broken, "voice")).toBe("drum");
  });
});

describe("結線（静的）", () => {
  it("トップページ: 発音はゲート経由のみで、KRAudio.play の直呼びが残っていない", () => {
    expect(appWebJs).toContain("KRState.playUnlessPaused(localStorage");
    expect(appWebJs).not.toContain("KRAudio.play(piece)");
  });
  it("設定画面: 初期状態を保存値から読み、スイッチ変更で保存し、Web 発音はゲート経由", () => {
    expect(appSettingsJs).toContain("KRState.loadPaused(localStorage)");
    expect(appSettingsJs).toContain("KRState.savePaused(localStorage, status.paused)");
    expect(appSettingsJs).toContain("KRState.playUnlessPaused(localStorage");
  });
  it("設定画面: Tauri 側の経路（set_paused 呼び出しとプレビューの直接発音）は従来どおり残っている", () => {
    expect(appSettingsJs).toContain('T.core.invoke("set_paused"');
    expect(appSettingsJs).toContain("if (T) KRAudio.play(k.dataset.piece, { code: k.dataset.code }); else webPlay(k.dataset.piece, { code: k.dataset.code });");
  });
  it("両ページとも kr-state.js を本体スクリプトより前に読み込む", () => {
    expect(indexHtml.indexOf('src="kr-state.js"')).toBeGreaterThan(-1);
    expect(indexHtml.indexOf('src="kr-state.js"')).toBeLessThan(indexHtml.indexOf('src="app-web.js"'));
    expect(settingsHtml.indexOf('src="kr-state.js"')).toBeGreaterThan(-1);
    expect(settingsHtml.indexOf('src="kr-state.js"')).toBeLessThan(settingsHtml.indexOf('src="app-settings.js"'));
  });
  it("index.html: 案内文の初期文が辞書と同じ日本語で複製されていない（正本は kr-i18n.js）", () => {
    const jaBody = "このページにフォーカスがある間だけ鳴ります。他のアプリで打っても鳴らすには、デスクトップ版（常駐）を使ってください。";
    expect(i18nJs).toContain(jaBody); // 正本は辞書側にある
    expect(indexHtml).not.toContain(jaBody); // HTML 側に複製しない
    expect(indexHtml).not.toContain("ブラウザで開いています");
  });
});
