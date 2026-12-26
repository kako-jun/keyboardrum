import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const {
  GROOVE_DEFAULT_BPM, GROOVE_MIN_BPM, GROOVE_MAX_BPM,
  normalizeBpm, grooveStepMs, quantizeTime, quantizeDelay,
} = require("../frontend/kr-core.js");
const STATE = require("../frontend/kr-state.js");

const appWebJs = readFileSync(new URL("../frontend/app-web.js", import.meta.url), "utf8");
const appAudioJs = readFileSync(new URL("../frontend/app-audio.js", import.meta.url), "utf8");
const appSettingsJs = readFileSync(new URL("../frontend/app-settings.js", import.meta.url), "utf8");
const settingsHtml = readFileSync(new URL("../frontend/settings.html", import.meta.url), "utf8");
const audioHtml = readFileSync(new URL("../frontend/audio.html", import.meta.url), "utf8");
const i18nJs = readFileSync(new URL("../frontend/kr-i18n.js", import.meta.url), "utf8");

// Issue #5: グルーヴロック（量子化）の恒久テスト。
// 完了条件: 量子化 ON で打鍵がグリッドに乗り、OFF で生のタイミングに戻る。
// 純粋関数（quantizeTime / quantizeDelay）でグリッド吸着を固定し、
// OFF = 遅延計算を通さず即時、という切替の結線は静的テストで固定する。

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    _map: map,
  };
}

describe("normalizeBpm / grooveStepMs（純粋関数）", () => {
  it("既定は 120、範囲は 40〜240、16分グリッドの間隔は 60000/BPM/4", () => {
    expect(GROOVE_DEFAULT_BPM).toBe(120);
    expect(GROOVE_MIN_BPM).toBe(40);
    expect(GROOVE_MAX_BPM).toBe(240);
    expect(grooveStepMs(120)).toBe(125);
    expect(grooveStepMs(60)).toBe(250);
    expect(grooveStepMs(240)).toBe(62.5);
  });

  it("normalizeBpm は四捨五入して範囲に収め、壊れた値は既定値にする", () => {
    expect(normalizeBpm(120)).toBe(120);
    expect(normalizeBpm(119.6)).toBe(120);
    expect(normalizeBpm(10)).toBe(GROOVE_MIN_BPM);
    expect(normalizeBpm(999)).toBe(GROOVE_MAX_BPM);
    expect(normalizeBpm("90")).toBe(90);
    expect(normalizeBpm("abc")).toBe(GROOVE_DEFAULT_BPM);
    expect(normalizeBpm(NaN)).toBe(GROOVE_DEFAULT_BPM);
    expect(normalizeBpm(Infinity)).toBe(GROOVE_DEFAULT_BPM);
    expect(normalizeBpm(undefined)).toBe(GROOVE_DEFAULT_BPM);
  });

  it("grooveStepMs は BPM を正規化してから計算する", () => {
    expect(grooveStepMs(999)).toBe(grooveStepMs(GROOVE_MAX_BPM));
    expect(grooveStepMs("abc")).toBe(grooveStepMs(GROOVE_DEFAULT_BPM));
  });
});

describe("quantizeTime（純粋関数）", () => {
  it("グリッド上の時刻はそのまま", () => {
    expect(quantizeTime(0, 0, 120)).toBe(0);
    expect(quantizeTime(125, 0, 120)).toBe(125);
    expect(quantizeTime(1000, 0, 120)).toBe(1000);
  });

  it("最も近いグリッド点に吸着する（前寄りは前へ、後寄りは後ろへ）", () => {
    expect(quantizeTime(110, 0, 120)).toBe(125); // 次の点まで 15ms、前まで 110ms
    expect(quantizeTime(130, 0, 120)).toBe(125);
    expect(quantizeTime(190, 0, 120)).toBe(250);
  });

  it("ちょうど中点では後ろのグリッド点に寄せる", () => {
    expect(quantizeTime(62.5, 0, 120)).toBe(125);
    expect(quantizeTime(187.5, 0, 120)).toBe(250);
  });

  it("anchor（原点）をずらすとグリッド全体がずれる", () => {
    expect(quantizeTime(110, 100, 120)).toBe(100);
    expect(quantizeTime(170, 100, 120)).toBe(225);
    expect(quantizeTime(160, 0, 120)).toBe(125);
  });

  it("anchor 省略時は 0（epoch）", () => {
    expect(quantizeTime(130, undefined, 120)).toBe(125);
  });

  it("BPM が変わるとグリッド間隔が変わる", () => {
    expect(quantizeTime(130, 0, 60)).toBe(250);
    expect(quantizeTime(130, 0, 240)).toBe(125);
  });

  it("epoch 級の大きな時刻でも吸着する（Date.now() の時刻系）", () => {
    const t = 1767225600123; // 2026-01-01T00:00:00.123Z 相当
    const q = quantizeTime(t, 0, 120);
    expect(q % 125).toBe(0);
    expect(Math.abs(q - t)).toBeLessThanOrEqual(62.5);
  });
});

describe("quantizeDelay（純粋関数）", () => {
  it("グリッド上の打鍵は遅延 0（即時）", () => {
    expect(quantizeDelay(1000, 0, 120)).toBe(0);
  });

  it("次のグリッド点が近い打鍵は、その点までの遅延を返す", () => {
    expect(quantizeDelay(110, 0, 120)).toBe(15);
    expect(quantizeDelay(187.5, 0, 120)).toBe(62.5);
  });

  it("最も近い点が過去の打鍵は遅延 0（過去には鳴らせない）", () => {
    expect(quantizeDelay(130, 0, 120)).toBe(0);
    expect(quantizeDelay(126, 0, 120)).toBe(0);
  });

  it("遅延は常に 0 以上 stepMs/2 以下", () => {
    for (const bpm of [40, 90, 120, 200, 240]) {
      const step = grooveStepMs(bpm);
      for (let t = 0; t < step * 4; t += 3.7) {
        const d = quantizeDelay(t, 0, bpm);
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThanOrEqual(step / 2);
      }
    }
  });

  it("遅延を足した時刻はグリッド点か打鍵時刻そのもの（吸着先が過去なら即時）", () => {
    for (let t = 0; t < 1000; t += 17) {
      const d = quantizeDelay(t, 0, 120);
      const at = t + d;
      expect(at === t || at % 125 === 0).toBe(true);
    }
  });
});

describe("KRState のグルーヴ保存（kr.groove / kr.bpm）", () => {
  it("未保存ならオフ（生モード）・BPM 既定 120", () => {
    const s = fakeStorage();
    expect(STATE.loadGrooveEnabled(s)).toBe(false);
    expect(STATE.loadBpm(s)).toBe(120);
  });

  it("save → load の往復が効く（ON で保存すれば ON、BPM も保持）", () => {
    const s = fakeStorage();
    STATE.saveGrooveEnabled(s, true);
    expect(s._map.get(STATE.GROOVE_KEY)).toBe("1");
    expect(STATE.loadGrooveEnabled(s)).toBe(true);
    STATE.saveGrooveEnabled(s, false);
    expect(STATE.loadGrooveEnabled(s)).toBe(false);
    expect(STATE.saveBpm(s, 90)).toBe(90);
    expect(s._map.get(STATE.BPM_KEY)).toBe("90");
    expect(STATE.loadBpm(s)).toBe(90);
  });

  it("壊れた値・範囲外は安全側に倒す（オフ扱い／BPM は正規化）", () => {
    expect(STATE.loadGrooveEnabled(fakeStorage({ [STATE.GROOVE_KEY]: "yes" }))).toBe(false);
    expect(STATE.loadBpm(fakeStorage({ [STATE.BPM_KEY]: "abc" }))).toBe(120);
    expect(STATE.loadBpm(fakeStorage({ [STATE.BPM_KEY]: "999" }))).toBe(240);
    expect(STATE.loadBpm(fakeStorage({ [STATE.BPM_KEY]: "10" }))).toBe(40);
    expect(STATE.saveBpm(fakeStorage(), 119.6)).toBe(120);
  });

  it("ストレージが例外を投げても落ちない", () => {
    const broken = {
      getItem() { throw new Error("denied"); },
      setItem() { throw new Error("denied"); },
    };
    expect(STATE.loadGrooveEnabled(broken)).toBe(false);
    expect(STATE.loadBpm(broken)).toBe(120);
    expect(() => STATE.saveGrooveEnabled(broken, true)).not.toThrow();
    expect(STATE.saveBpm(broken, 90)).toBe(90);
  });

  it("KRState の BPM 範囲は KRCore の正本と一致する", () => {
    expect(STATE.saveBpm(fakeStorage(), 1)).toBe(GROOVE_MIN_BPM);
    expect(STATE.saveBpm(fakeStorage(), 10000)).toBe(GROOVE_MAX_BPM);
    expect(STATE.saveBpm(fakeStorage(), "x")).toBe(GROOVE_DEFAULT_BPM);
  });
});

describe("結線（静的）", () => {
  it("設定画面: スイッチと BPM スライダーがあり、辞書キーを参照する", () => {
    expect(settingsHtml).toContain('id="groove"');
    expect(settingsHtml).toContain('id="bpm"');
    expect(settingsHtml).toContain('id="bpm-value"');
    expect(settingsHtml).toContain('data-locale-key="grooveLabel"');
    expect(settingsHtml).toContain('data-locale-key="bpmLabel"');
    expect(settingsHtml).toContain('data-locale-key="grooveNote"');
    expect(i18nJs).toContain("grooveLabel");
    expect(i18nJs).toContain("bpmLabel");
    expect(i18nJs).toContain("grooveNote");
  });

  it("設定画面: 初期値を保存値から読み、変更で保存し、Tauri では kr-groove を送る", () => {
    expect(appSettingsJs).toContain("KRState.loadGrooveEnabled(localStorage)");
    expect(appSettingsJs).toContain("KRState.loadBpm(localStorage)");
    expect(appSettingsJs).toContain("KRState.saveGrooveEnabled(localStorage, grooveEl.checked)");
    expect(appSettingsJs).toContain("KRState.saveBpm(localStorage, bpmEl.value)");
    expect(appSettingsJs).toContain('T.event.emit("kr-groove"');
  });

  it("トップページ: オフなら即時、オンなら quantizeDelay 経由で hit を遅らせる", () => {
    expect(appWebJs).toContain("KRState.loadGrooveEnabled(localStorage)");
    expect(appWebJs).toContain("KRCore.quantizeDelay(Date.now(), 0, KRState.loadBpm(localStorage))");
    // キー経路とタップ経路の両方が playHit を通る
    expect(appWebJs).toContain("if (piece) playHit(piece);");
    expect(appWebJs).toContain("if (filter.tap(piece)) playHit(piece);");
  });

  it("音声窓: 保存値で初期化し kr-groove を受け、オンなら quantizeDelay 経由で鳴らす", () => {
    expect(appAudioJs).toContain("KRState.loadGrooveEnabled(localStorage)");
    expect(appAudioJs).toContain('event.listen("kr-groove"');
    expect(appAudioJs).toContain("KRCore.quantizeDelay(Date.now(), 0, grooveBpm)");
    expect(audioHtml.indexOf('src="kr-state.js"')).toBeGreaterThan(-1);
    expect(audioHtml.indexOf('src="kr-state.js"')).toBeLessThan(audioHtml.indexOf('src="app-audio.js"'));
  });
});
