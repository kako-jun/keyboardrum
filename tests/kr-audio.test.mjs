import { describe, it, expect, vi, afterEach, afterAll } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const KRAudio = require("../frontend/kr-audio.js");

// kr-audio（#2 フェーズ1）: VoiceProvider / OutputProvider の差し替え契約を固定する。
// AudioContext が無い Node 環境で、実音を鳴らさずに検証する（鳴らすのはフェイクだけ）。
// KRAudio はモジュール内状態を持つ単一物なので、各テスト後に既定 provider へ戻す。

const defaultVoiceProvider = KRAudio.getVoiceProvider();
const defaultOutputProvider = KRAudio.getOutputProvider();

afterEach(() => {
  KRAudio.setVoiceProvider(defaultVoiceProvider);
  KRAudio.setOutputProvider(defaultOutputProvider);
});

describe("VoiceProvider の差し替え", () => {
  it("既定は内蔵 synth provider で、getVoiceProvider がそれを返す", () => {
    expect(typeof defaultVoiceProvider.play).toBe("function");
    expect(KRAudio.getVoiceProvider()).toBe(defaultVoiceProvider);
  });

  it("createSynthVoiceProvider は play(piece, variation) を持つ provider を返す（生成だけでは鳴らさない）", () => {
    const p = KRAudio.createSynthVoiceProvider();
    expect(typeof p.play).toBe("function");
    expect(p).not.toBe(defaultVoiceProvider); // 呼ぶたびに新しい provider
  });

  it("差し替えると KRAudio.play(piece) が provider の play(piece, variation) を呼び、variation は g/k/p の数値", () => {
    const fake = { play: vi.fn() };
    KRAudio.setVoiceProvider(fake);
    expect(KRAudio.getVoiceProvider()).toBe(fake);

    KRAudio.play("snare");
    expect(fake.play).toHaveBeenCalledTimes(1);
    const [piece, variation] = fake.play.mock.calls[0];
    expect(piece).toBe("snare");
    for (const key of ["g", "k", "p"]) {
      expect(typeof variation[key]).toBe("number");
      expect(Number.isFinite(variation[key])).toBe(true);
    }
  });

  it("variation はラウンドロビンで巡回する（3 回の g が互いに異なる帯になる）", () => {
    const fake = { play: vi.fn() };
    KRAudio.setVoiceProvider(fake);
    KRAudio.play("kick");
    KRAudio.play("kick");
    KRAudio.play("kick");
    const gs = fake.play.mock.calls.map(c => c[1].g);
    expect(new Set(gs).size).toBe(3);
  });
});

describe("OutputProvider の差し替え", () => {
  it("既定の出力は drum 出力で、getOutputProvider がそれを返す", () => {
    expect(typeof defaultOutputProvider.play).toBe("function");
    expect(KRAudio.getOutputProvider()).toBe(defaultOutputProvider);
  });

  it("差し替えると play はそちらへだけ流れ、VoiceProvider には届かない", () => {
    const voice = { play: vi.fn() };
    const output = { play: vi.fn() };
    KRAudio.setVoiceProvider(voice);
    KRAudio.setOutputProvider(output);
    expect(KRAudio.getOutputProvider()).toBe(output);

    KRAudio.play("kick");
    expect(output.play).toHaveBeenCalledTimes(1);
    expect(output.play).toHaveBeenCalledWith("kick", undefined);
    expect(voice.play).not.toHaveBeenCalled();
  });

  it("createCombinedOutput は全 provider の play(piece) を順に呼ぶ", () => {
    const order = [];
    const mk = name => ({ play: piece => order.push([name, piece]) });
    const combined = KRAudio.createCombinedOutput([mk("a"), mk("b"), mk("c")]);
    combined.play("ride");
    expect(order).toEqual([["a", "ride"], ["b", "ride"], ["c", "ride"]]);
  });

  it("createCombinedOutput を出力に差し替えると KRAudio.play が全段へ流れる", () => {
    const a = { play: vi.fn() };
    const b = { play: vi.fn() };
    KRAudio.setOutputProvider(KRAudio.createCombinedOutput([a, b]));
    KRAudio.play("crash");
    expect(a.play).toHaveBeenCalledWith("crash", undefined);
    expect(b.play).toHaveBeenCalledWith("crash", undefined);
  });
});

describe("createCombinedOutput の生成時検証", () => {
  it("引数が配列でない場合は TypeError で弾く", () => {
    const p = { play: vi.fn() };
    for (const bad of [null, undefined, p, "providers", 42, { 0: p, length: 1 }]) {
      expect(() => KRAudio.createCombinedOutput(bad)).toThrow(TypeError);
    }
  });

  it("play を持たない要素を含む配列は TypeError で弾く", () => {
    const ok = { play: vi.fn() };
    for (const bad of [null, undefined, {}, { play: "x" }, 42]) {
      expect(() => KRAudio.createCombinedOutput([ok, bad])).toThrow(TypeError);
      expect(() => KRAudio.createCombinedOutput([bad])).toThrow(TypeError);
    }
  });

  it("空配列と正しい provider の配列は受理する", () => {
    expect(() => KRAudio.createCombinedOutput([])).not.toThrow();
    expect(() => KRAudio.createCombinedOutput([{ play: vi.fn() }]).play("kick")).not.toThrow();
  });
});

describe("createCombinedOutput のスナップショット（生成時の配列を保持しない）", () => {
  it("生成後に元配列を push / 要素差し替え / length=0 しても呼び先は変わらない", () => {
    const order = [];
    const a = { play: piece => order.push(["a", piece]) };
    const b = { play: piece => order.push(["b", piece]) };
    const c = { play: piece => order.push(["c", piece]) };
    const providers = [a, b];
    const combined = KRAudio.createCombinedOutput(providers);

    providers.push(c); // 後から足した provider は呼ばれない
    providers[0] = c; // 要素の差し替えも効かない
    combined.play("ride");
    expect(order).toEqual([["a", "ride"], ["b", "ride"]]);

    order.length = 0;
    providers.length = 0; // 元配列を空にしても検証済みの束ねはそのまま鳴る
    combined.play("kick");
    expect(order).toEqual([["a", "kick"], ["b", "kick"]]);
  });

  it("スナップショットは浅い: provider の play を差し替えると束ねにも反映される", () => {
    // 配列は複製するが provider オブジェクト自体は参照保持する（setVoiceProvider 等と
    // 同じ意味論）。生成後に provider.play を差し替えれば、束ねの呼び先も新しい play になる。
    const order = [];
    const a = { play: piece => order.push(["a-old", piece]) };
    const combined = KRAudio.createCombinedOutput([a]);
    a.play = piece => order.push(["a-new", piece]);
    combined.play("snare");
    expect(order).toEqual([["a-new", "snare"]]);
  });
});

describe("KRAudio の freeze", () => {
  it("公開オブジェクト自体が freeze され、再代入で差し替えられない", () => {
    expect(Object.isFrozen(KRAudio)).toBe(true);
    const play = KRAudio.play;
    const setVoiceProvider = KRAudio.setVoiceProvider;
    try { KRAudio.play = () => {}; } catch { /* 凍結による例外は想定内 */ }
    try { KRAudio.setVoiceProvider = () => {}; } catch { /* 同上 */ }
    try { KRAudio.newMethod = () => {}; } catch { /* 同上 */ }
    expect(KRAudio.play).toBe(play);
    expect(KRAudio.setVoiceProvider).toBe(setVoiceProvider);
    expect(KRAudio.newMethod).toBeUndefined();
    // 凍結後も差し替え口（set*Provider 経由）は通常どおり動く
    const fake = { play: vi.fn() };
    KRAudio.setVoiceProvider(fake);
    expect(KRAudio.getVoiceProvider()).toBe(fake);
  });
});

describe("createCombinedOutput の例外分離", () => {
  it("先頭の provider が throw しても後続 provider が順に呼ばれる", () => {
    const order = [];
    const bad = { play: () => { order.push("bad"); throw new Error("boom"); } };
    const b = { play: piece => order.push(["b", piece]) };
    const c = { play: piece => order.push(["c", piece]) };
    const combined = KRAudio.createCombinedOutput([bad, b, c]);
    expect(() => combined.play("ride")).not.toThrow();
    expect(order).toEqual(["bad", ["b", "ride"], ["c", "ride"]]);
  });

  it("途中の provider が throw しても最後まで呼ばれ、KRAudio.play 経由でも両方が鳴る側に残る", () => {
    const a = { play: vi.fn() };
    const bad = { play: vi.fn(() => { throw new Error("boom"); }) };
    const b = { play: vi.fn() };
    KRAudio.setOutputProvider(KRAudio.createCombinedOutput([a, bad, b]));
    expect(() => KRAudio.play("crash")).not.toThrow();
    expect(a.play).toHaveBeenCalledWith("crash", undefined);
    expect(bad.play).toHaveBeenCalledWith("crash", undefined);
    expect(b.play).toHaveBeenCalledWith("crash", undefined);
  });
});

describe("provider 差し替えの検証", () => {
  it("setVoiceProvider は play を持たない値を TypeError で弾き、現在の provider を変えない", () => {
    const before = KRAudio.getVoiceProvider();
    for (const bad of [null, undefined, {}, { play: "x" }, 42, "provider"]) {
      expect(() => KRAudio.setVoiceProvider(bad)).toThrow(TypeError);
      expect(KRAudio.getVoiceProvider()).toBe(before);
    }
  });

  it("setOutputProvider は play を持たない値を TypeError で弾き、現在の provider を変えない", () => {
    const before = KRAudio.getOutputProvider();
    for (const bad of [null, undefined, {}, { play: null }, 42, "provider"]) {
      expect(() => KRAudio.setOutputProvider(bad)).toThrow(TypeError);
      expect(KRAudio.getOutputProvider()).toBe(before);
    }
  });

  it("弾かれた後も正しい provider への差し替えと発音委譲は動く", () => {
    expect(() => KRAudio.setVoiceProvider(null)).toThrow(TypeError);
    const fake = { play: vi.fn() };
    KRAudio.setVoiceProvider(fake);
    KRAudio.play("snare");
    expect(fake.play).toHaveBeenCalledTimes(1);
  });
});

describe("variation の消費（nit: 音声確保の失敗で巡回だけ進めない）", () => {
  afterAll(() => { vi.restoreAllMocks(); });

  it("voiceProvider.play が throw したら巡回位置を巻き戻し、次回は同じバリアントから始まる", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5); // ジッタ = 1 に固定し RR を決定的にする
    let shouldThrow = true;
    const seen = [];
    const fake = {
      play(piece, variation) {
        seen.push(variation);
        if (shouldThrow) throw new Error("audio unavailable");
      },
    };
    KRAudio.setVoiceProvider(fake);
    // drum 出力経由。KRAudio.play は例外を吸収するので、throw 自体は見えない
    KRAudio.play("tomHi");
    expect(seen).toHaveLength(1);
    shouldThrow = false;
    KRAudio.play("tomHi");
    expect(seen).toHaveLength(2);
    // 失敗した 1 回目と成功した 2 回目が同じ RR バリアント（g/k/p とも一致）
    expect(seen[1]).toEqual(seen[0]);
    // 成功した後は通常どおり次のバリアントへ進む
    KRAudio.play("tomHi");
    expect(seen[2]).not.toEqual(seen[1]);
    vi.restoreAllMocks();
  });
});

describe("hitInfo の転送（#9: 読み上げ等の provider 用）", () => {
  it("play(piece, hitInfo) の hitInfo が現在の OutputProvider へそのまま（同一参照で）届く", () => {
    const output = { play: vi.fn() };
    KRAudio.setOutputProvider(output);
    const hitInfo = { code: "Digit1", key: "!", piece: "crash" };
    KRAudio.play("crash", hitInfo);
    expect(output.play).toHaveBeenCalledTimes(1);
    expect(output.play).toHaveBeenCalledWith("crash", hitInfo);
    expect(output.play.mock.calls[0][1]).toBe(hitInfo);
  });

  it("createCombinedOutput 経由でも各 provider に hitInfo がそのまま届く", () => {
    const a = { play: vi.fn() };
    const b = { play: vi.fn() };
    const combined = KRAudio.createCombinedOutput([a, b]);
    const hitInfo = { code: "KeyA", key: "A" };
    combined.play("snare", hitInfo);
    expect(a.play).toHaveBeenCalledWith("snare", hitInfo);
    expect(a.play.mock.calls[0][1]).toBe(hitInfo);
    expect(b.play).toHaveBeenCalledWith("snare", hitInfo);
    expect(b.play.mock.calls[0][1]).toBe(hitInfo);
  });

  it("束ねを出力に差し替えた KRAudio.play でも各 provider に hitInfo が届く", () => {
    const a = { play: vi.fn() };
    const b = { play: vi.fn() };
    KRAudio.setOutputProvider(KRAudio.createCombinedOutput([a, b]));
    const hitInfo = { code: "Space", key: " " };
    KRAudio.play("kick", hitInfo);
    expect(a.play.mock.calls[0][1]).toBe(hitInfo);
    expect(b.play.mock.calls[0][1]).toBe(hitInfo);
  });

  it("drumOutput() は内蔵 drum 出力そのものを返し、getOutputProvider の既定値と同一である", () => {
    expect(typeof KRAudio.drumOutput().play).toBe("function");
    expect(KRAudio.drumOutput()).toBe(KRAudio.drumOutput());
    expect(KRAudio.drumOutput()).toBe(defaultOutputProvider);
  });
});

describe("AudioContext の無い環境", () => {
  it("この環境には AudioContext が無く、それでも差し替えと委譲が動く", () => {
    expect(typeof globalThis.AudioContext).toBe("undefined");
    const output = { play: vi.fn() };
    KRAudio.setOutputProvider(output);
    expect(() => KRAudio.play("hihat")).not.toThrow();
    expect(output.play).toHaveBeenCalledWith("hihat", undefined);
  });
});
