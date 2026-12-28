import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const KRSpeech = require("../frontend/kr-speech.js");
const KRKit = require("../frontend/kr-kit.js");
const KRAudio = require("../frontend/kr-audio.js");

// kr-speech（#9）: 読み上げ OutputProvider の契約を固定する。
// speechTextFor は純粋関数として、createSpeechOutput / outputForMode は
// フェイク synth・フェイク provider で検証する（実音声は鳴らさない）。

// speechSynthesis のフェイク。speak / cancel の呼び出し順も記録する。
// voices は getVoices() が返す音声一覧（音声選択の検証用）。
function fakeSynth({ pending = false, voices = [] } = {}) {
  const order = [];
  const synth = {
    pending,
    speak: vi.fn(() => order.push("speak")),
    cancel: vi.fn(() => order.push("cancel")),
    getVoices: vi.fn(() => voices),
  };
  return { synth, order };
}

// SpeechSynthesisUtterance のフェイク。生成された実体を全部抱える。
function fakeUtteranceClass() {
  const instances = [];
  class FakeUtterance {
    constructor(text) {
      this.text = text;
      instances.push(this);
    }
  }
  return { FakeUtterance, instances };
}

function fakeSpeech(opts = {}) {
  const { synth, order } = fakeSynth(opts);
  const { FakeUtterance, instances } = fakeUtteranceClass();
  const provider = KRSpeech.createSpeechOutput({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: FakeUtterance,
  });
  return { provider, synth, order, instances };
}

describe("speechTextFor: 英字（生成文字 key 経由）", () => {
  it("小文字は字名だけを読む", () => {
    expect(KRSpeech.speechTextFor({ key: "a" })).toBe("えー");
    expect(KRSpeech.speechTextFor({ code: "KeyA", key: "a" })).toBe("えー");
    expect(KRSpeech.speechTextFor({ code: "KeyZ", key: "z" })).toBe("ぜっと");
  });

  it("大文字は「おおもじ」＋字名を読む", () => {
    expect(KRSpeech.speechTextFor({ code: "KeyA", key: "A" })).toBe("おおもじえー");
    expect(KRSpeech.speechTextFor({ code: "KeyM", key: "M" })).toBe("おおもじえむ");
  });

  it("生成文字があれば code より生成文字を優先する", () => {
    // Digit1 の位置で "a" が生成されたら、物理キーの字名ではなく生成文字を読む
    expect(KRSpeech.speechTextFor({ code: "Digit1", key: "a" })).toBe("えー");
  });
});

describe("speechTextFor: 数字キー", () => {
  it("code 経由で数字の読みになる", () => {
    expect(KRSpeech.speechTextFor({ code: "Digit1" })).toBe("いち");
    expect(KRSpeech.speechTextFor({ code: "Digit0" })).toBe("ぜろ");
    expect(KRSpeech.speechTextFor({ code: "Numpad7" })).toBe("なな");
  });

  it("key 経由（生成文字の数字）でも数字の読みになる", () => {
    expect(KRSpeech.speechTextFor({ key: "1" })).toBe("いち");
    expect(KRSpeech.speechTextFor({ code: "Digit1", key: "1" })).toBe("いち");
    expect(KRSpeech.speechTextFor({ code: "Numpad3", key: "3" })).toBe("さん");
  });
});

describe("speechTextFor: Shift+数字などの記号（生成文字 key 経由）", () => {
  it("Shift+Digit1 の \"!\" は記号名を読む（物理キーの字名ではない）", () => {
    expect(KRSpeech.speechTextFor({ code: "Digit1", key: "!" })).toBe("エクスクラメーション");
  });

  it("記号名の表にある記号はその名前を読む", () => {
    expect(KRSpeech.speechTextFor({ code: "Digit5", key: "%" })).toBe("ぱーせんと");
    expect(KRSpeech.speechTextFor({ code: "Slash", key: "?" })).toBe("くえすちょん");
    expect(KRSpeech.speechTextFor({ code: "Minus", key: "_" })).toBe("あんだーばー");
    expect(KRSpeech.speechTextFor({ code: "Space", key: " " })).toBe("すぺーす");
  });

  it("表に無い印字可能文字は文字自体を返す（TTS に読ませる）", () => {
    expect(KRSpeech.speechTextFor({ key: "€" })).toBe("€");
  });
});

describe("speechTextFor: code の字名へのフォールバック", () => {
  it("key が名前付きキー（\"Shift\" 等）のときは code の字名に倒れる", () => {
    expect(KRSpeech.speechTextFor({ code: "ShiftLeft", key: "Shift" })).toBe("ひだりしふと");
    expect(KRSpeech.speechTextFor({ code: "KeyA", key: "Shift" })).toBe("えー");
    expect(KRSpeech.speechTextFor({ code: "Enter", key: "Enter" })).toBe("えんたー");
  });

  it("key が \"Dead\" / \"Unidentified\" のときは code の字名に倒れる", () => {
    expect(KRSpeech.speechTextFor({ code: "Quote", key: "Dead" })).toBe("くぉーと");
    expect(KRSpeech.speechTextFor({ code: "KeyB", key: "Unidentified" })).toBe("びー");
  });

  it("key が印字可能でない長さ1の文字のときは code の字名に倒れる", () => {
    expect(KRSpeech.speechTextFor({ code: "Enter", key: "\n" })).toBe("えんたー");
  });

  it("修飾キー自体は code の字名を読む", () => {
    expect(KRSpeech.speechTextFor({ code: "ShiftLeft" })).toBe("ひだりしふと");
    expect(KRSpeech.speechTextFor({ code: "ShiftRight" })).toBe("みぎしふと");
    expect(KRSpeech.speechTextFor({ code: "ControlLeft" })).toBe("ひだりこんとろーる");
    expect(KRSpeech.speechTextFor({ code: "AltRight" })).toBe("みぎおると");
  });

  it("code があれば piece より code の字名を優先する", () => {
    expect(KRSpeech.speechTextFor({ code: "KeyA", piece: "kick" })).toBe("えー");
  });

  it("主な名前付きキーの字名（F キーは「えふ」＋数字）", () => {
    expect(KRSpeech.speechTextFor({ code: "Space" })).toBe("すぺーす");
    expect(KRSpeech.speechTextFor({ code: "Backspace" })).toBe("ばっくすぺーす");
    expect(KRSpeech.speechTextFor({ code: "F1" })).toBe("えふいち");
    expect(KRSpeech.speechTextFor({ code: "F10" })).toBe("えふじゅう");
    expect(KRSpeech.speechTextFor({ code: "F12" })).toBe("えふじゅうに");
  });
});

describe("speechTextFor: タップ経路（piece のみ）", () => {
  it("piece から PIECE_NAMES の短い読みになる", () => {
    expect(KRSpeech.speechTextFor({ piece: "kick" })).toBe("キック");
    expect(KRSpeech.speechTextFor({ piece: "rim" })).toBe("クロススティック");
    expect(KRSpeech.speechTextFor({ piece: "pedalHat" })).toBe("ぺだるはっと");
  });

  it("全パーツについて piece だけで PIECE_NAMES と同じ読みになる", () => {
    for (const [piece, name] of Object.entries(KRSpeech.PIECE_NAMES)) {
      expect(KRSpeech.speechTextFor({ piece })).toBe(name);
    }
  });
});

describe("speechTextFor: キー経路で未知の code は piece に化けない（タップ経路専用のフォールバック）", () => {
  it("code が提示されている場合は piece へ落とさず null", () => {
    expect(KRSpeech.speechTextFor({ code: "F13", piece: "crash" })).toBeNull();
    expect(KRSpeech.speechTextFor({ code: "IntlRo", piece: "rim" })).toBeNull();
  });

  it("key が提示されている場合も piece へ落とさない", () => {
    expect(KRSpeech.speechTextFor({ key: "Shift", piece: "rim" })).toBeNull();
    expect(KRSpeech.speechTextFor({ key: "Dead", piece: "kick" })).toBeNull();
  });

  it("タップ経路（piece のみ）は従来どおりパーツ名を読む", () => {
    expect(KRSpeech.speechTextFor({ piece: "rim" })).toBe("クロススティック");
  });
});

describe("読みの表記ゆれ統一（記号名はカタカナ）", () => {
  it("\";\" は code 経路でも生成文字経路でも「セミコロン」", () => {
    expect(KRSpeech.speechTextFor({ code: "Semicolon" })).toBe("セミコロン");
    expect(KRSpeech.speechTextFor({ code: "Semicolon", key: ";" })).toBe("セミコロン");
    expect(KRSpeech.speechTextFor({ key: ";" })).toBe(KRSpeech.speechTextFor({ code: "Semicolon" }));
  });

  it("\"@\" は「アットマーク」", () => {
    expect(KRSpeech.speechTextFor({ key: "@" })).toBe("アットマーク");
  });
});

describe("speechTextFor: 決まらない入力は null", () => {
  it("空・欠けた hitInfo は null", () => {
    expect(KRSpeech.speechTextFor(null)).toBeNull();
    expect(KRSpeech.speechTextFor(undefined)).toBeNull();
    expect(KRSpeech.speechTextFor({})).toBeNull();
  });

  it("未知の code / piece、名前だけの key は null", () => {
    expect(KRSpeech.speechTextFor({ code: "NoSuchCode" })).toBeNull();
    expect(KRSpeech.speechTextFor({ piece: "noSuchPiece" })).toBeNull();
    expect(KRSpeech.speechTextFor({ key: "Shift" })).toBeNull();
    expect(KRSpeech.speechTextFor({ key: "Dead" })).toBeNull();
    expect(KRSpeech.speechTextFor({ key: "\n" })).toBeNull();
  });
});

describe("辞書の網羅（kr-kit.js の ZONES とデータ駆動で突き合わせる）", () => {
  it("ZONES に現れる全キーコードが KEY_NAMES にあり、空でない文字列である", () => {
    const codes = new Set();
    for (const z of Object.values(KRKit.ZONES)) for (const k of z.keys) codes.add(k);
    expect(codes.size).toBeGreaterThan(0);
    for (const code of codes) {
      expect(Object.prototype.hasOwnProperty.call(KRSpeech.KEY_NAMES, code), code).toBe(true);
      expect(typeof KRSpeech.KEY_NAMES[code]).toBe("string");
      expect(KRSpeech.KEY_NAMES[code].length).toBeGreaterThan(0);
      // code だけで読み上げ文字列が決まることも合わせて固定する
      expect(KRSpeech.speechTextFor({ code })).toBe(KRSpeech.KEY_NAMES[code]);
    }
  });

  it("ZONES の全パーツが PIECE_NAMES にあり、空でない文字列である", () => {
    const pieces = Object.keys(KRKit.ZONES);
    expect(pieces.length).toBeGreaterThan(0);
    for (const piece of pieces) {
      expect(Object.prototype.hasOwnProperty.call(KRSpeech.PIECE_NAMES, piece), piece).toBe(true);
      expect(typeof KRSpeech.PIECE_NAMES[piece]).toBe("string");
      expect(KRSpeech.PIECE_NAMES[piece].length).toBeGreaterThan(0);
    }
  });

  it("KEY_NAMES / PIECE_NAMES は凍結されている", () => {
    expect(Object.isFrozen(KRSpeech.KEY_NAMES)).toBe(true);
    expect(Object.isFrozen(KRSpeech.PIECE_NAMES)).toBe(true);
    expect(Object.isFrozen(KRSpeech)).toBe(true);
  });
});

describe("createSpeechOutput", () => {
  it("play は正しい text / lang / pitch / rate の utterance を作って speak する", () => {
    const { provider, synth, instances } = fakeSpeech();
    provider.play("kick", { code: "KeyA", key: "a" });
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(instances).toHaveLength(1);
    expect(instances[0].text).toBe("えー");
    expect(instances[0].lang).toBe("ja-JP");
    expect(instances[0].pitch).toBe(1.4);
    expect(instances[0].rate).toBe(1.1);
    expect(synth.speak).toHaveBeenCalledWith(instances[0]);
  });

  it("hitInfo が無いときは play の第1引数（piece）から読む", () => {
    const { provider, synth, instances } = fakeSpeech();
    provider.play("snare");
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(instances[0].text).toBe("スネア");
  });

  it("hitInfo.piece があれば play の第1引数より優先する", () => {
    const { provider, instances } = fakeSpeech();
    provider.play("kick", { piece: "snare" });
    expect(instances[0].text).toBe("スネア");
  });

  it("pending のときは cancel してから speak する", () => {
    const { provider, synth, order } = fakeSpeech({ pending: true });
    provider.play("kick", { code: "Space" });
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["cancel", "speak"]);
  });

  it("pending でなければ cancel しない", () => {
    const { provider, synth } = fakeSpeech({ pending: false });
    provider.play("kick", { code: "Space" });
    expect(synth.cancel).not.toHaveBeenCalled();
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });

  it("cancel が例外を投げても speak は行われる", () => {
    const { synth } = fakeSynth({ pending: true });
    synth.cancel.mockImplementation(() => { throw new Error("cancel failed"); });
    const { FakeUtterance } = fakeUtteranceClass();
    const provider = KRSpeech.createSpeechOutput({
      speechSynthesis: synth,
      SpeechSynthesisUtterance: FakeUtterance,
    });
    expect(() => provider.play("kick", { code: "Space" })).not.toThrow();
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });

  it("speechTextFor が null のときは speak しない", () => {
    const { provider, synth, instances } = fakeSpeech();
    provider.play("noSuchPiece", {});
    provider.play("noSuchPiece", { code: "NoSuchCode" });
    expect(synth.speak).not.toHaveBeenCalled();
    expect(instances).toHaveLength(0);
  });

  it("synth が無い環境でも例外を投げない", () => {
    const { FakeUtterance } = fakeUtteranceClass();
    const noSynth = KRSpeech.createSpeechOutput({
      speechSynthesis: null,
      SpeechSynthesisUtterance: FakeUtterance,
    });
    expect(() => noSynth.play("kick", { code: "KeyA", key: "a" })).not.toThrow();
    // 注入なし（この Node 環境には speechSynthesis のグローバルが無い）でも同様
    const plain = KRSpeech.createSpeechOutput();
    expect(() => plain.play("kick", { code: "KeyA", key: "a" })).not.toThrow();
    expect(() => KRSpeech.createSpeechOutput({}).play("kick", { code: "Space" })).not.toThrow();
  });

  it("未知の code が piece と一緒に届いても読み上げない（provider 経路）", () => {
    const { provider, synth, instances } = fakeSpeech();
    provider.play("crash", { code: "F13", piece: "crash" });
    provider.play("rim", { code: "IntlRo", piece: "rim" });
    expect(synth.speak).not.toHaveBeenCalled();
    expect(instances).toHaveLength(0);
    // タップ経路（hitInfo が {piece} のみ）は従来どおり読む
    provider.play("rim", { piece: "rim" });
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(instances[0].text).toBe("クロススティック");
  });

  it("Utterance が無い環境では speak せず例外も投げない", () => {
    const { synth } = fakeSynth();
    const provider = KRSpeech.createSpeechOutput({
      speechSynthesis: synth,
      SpeechSynthesisUtterance: null,
    });
    expect(() => provider.play("kick", { code: "Space" })).not.toThrow();
    expect(synth.speak).not.toHaveBeenCalled();
  });
});

describe("createSpeechOutput: 音声の選択（発話ごと・ローカル音声優先）", () => {
  const voice = (lang, localService, extra = {}) => ({ lang, localService, ...extra });

  it("ja かつ localService の音声があれば、それが utterance.voice に入る", () => {
    const jaLocal = voice("ja-JP", true);
    const { provider, instances } = fakeSpeech({
      voices: [voice("en-US", true), voice("ja-JP", false), jaLocal],
    });
    provider.play("kick", { code: "KeyA", key: "a" });
    expect(instances).toHaveLength(1);
    expect(instances[0].voice).toBe(jaLocal);
  });

  it("ja のローカル音声が無ければ、言語問わずローカル音声を優先する", () => {
    const enLocal = voice("en-US", true);
    const { provider, instances } = fakeSpeech({
      voices: [voice("ja-JP", false), enLocal],
    });
    provider.play("kick", { code: "KeyA", key: "a" });
    expect(instances[0].voice).toBe(enLocal);
  });

  it("ローカル音声が無ければ ja の音声、それも無ければ既定（default）の音声を使う", () => {
    const jaNet = voice("ja-JP", false);
    const first = fakeSpeech({ voices: [voice("en-US", false, { default: true }), jaNet] });
    first.provider.play("kick", { code: "KeyA", key: "a" });
    expect(first.instances[0].voice).toBe(jaNet);

    const enDefault = voice("en-US", false, { default: true });
    const second = fakeSpeech({ voices: [voice("fr-FR", false), enDefault] });
    second.provider.play("kick", { code: "KeyA", key: "a" });
    expect(second.instances[0].voice).toBe(enDefault);
  });

  it("getVoices() が空（初期状態）でも壊れず、voice を指定せずに speak する", () => {
    const { provider, synth, instances } = fakeSpeech({ voices: [] });
    expect(() => provider.play("kick", { code: "KeyA", key: "a" })).not.toThrow();
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(instances[0].voice).toBeUndefined();
  });

  it("getVoices が無い／例外を投げる synth でも既定の音声で speak する", () => {
    const { FakeUtterance, instances } = fakeUtteranceClass();
    const noGetter = fakeSynth();
    delete noGetter.synth.getVoices;
    const p1 = KRSpeech.createSpeechOutput({ speechSynthesis: noGetter.synth, SpeechSynthesisUtterance: FakeUtterance });
    expect(() => p1.play("kick", { code: "Space" })).not.toThrow();
    expect(noGetter.synth.speak).toHaveBeenCalledTimes(1);

    const throwing = fakeSynth();
    throwing.synth.getVoices = vi.fn(() => { throw new Error("no voices"); });
    const p2 = KRSpeech.createSpeechOutput({ speechSynthesis: throwing.synth, SpeechSynthesisUtterance: FakeUtterance });
    expect(() => p2.play("kick", { code: "Space" })).not.toThrow();
    expect(throwing.synth.speak).toHaveBeenCalledTimes(1);
    expect(instances).toHaveLength(2);
  });
});

describe("outputForMode", () => {
  it("\"drum\" は渡した drumOutput そのものを返す", () => {
    const drum = { play: vi.fn() };
    expect(KRSpeech.outputForMode("drum", drum)).toBe(drum);
  });

  it("不正なモードは drum に倒す", () => {
    const drum = { play: vi.fn() };
    for (const bad of [undefined, null, "", "voice", "DRUM", "both "]) {
      expect(KRSpeech.outputForMode(bad, drum)).toBe(drum);
    }
  });

  it("\"speech\" は drumOutput とは別の speech provider を返す", () => {
    const drum = { play: vi.fn() };
    const speech = KRSpeech.outputForMode("speech", drum);
    expect(speech).not.toBe(drum);
    expect(typeof speech.play).toBe("function");
    // この環境には speechSynthesis が無いので、呼んでも例外なく drum へも流れない
    expect(() => speech.play("kick", { code: "KeyA", key: "a" })).not.toThrow();
    expect(drum.play).not.toHaveBeenCalled();
  });

  it("\"both\" は combine に [drumOutput, speech provider] を渡し、その戻り値を返す", () => {
    const drum = { play: vi.fn() };
    const combined = { play: vi.fn() };
    const combine = vi.fn(() => combined);
    const out = KRSpeech.outputForMode("both", drum, combine);
    expect(out).toBe(combined);
    expect(combine).toHaveBeenCalledTimes(1);
    const providers = combine.mock.calls[0][0];
    expect(providers).toHaveLength(2);
    expect(providers[0]).toBe(drum);
    expect(providers[1]).not.toBe(drum);
    expect(typeof providers[1].play).toBe("function");
  });

  it("\"both\" + KRAudio.createCombinedOutput では drum 側に (piece, hitInfo) が届く", () => {
    const drum = { play: vi.fn() };
    const out = KRSpeech.outputForMode("both", drum, KRAudio.createCombinedOutput);
    const hitInfo = { code: "KeyA", key: "a" };
    expect(() => out.play("kick", hitInfo)).not.toThrow();
    expect(drum.play).toHaveBeenCalledTimes(1);
    expect(drum.play).toHaveBeenCalledWith("kick", hitInfo);
    expect(drum.play.mock.calls[0][1]).toBe(hitInfo);
  });

  it("\"both\" で combine を省略すると内部の束ねで drum 側が呼ばれる", () => {
    const drum = { play: vi.fn() };
    const out = KRSpeech.outputForMode("both", drum);
    out.play("snare", { piece: "snare" });
    expect(drum.play).toHaveBeenCalledWith("snare", { piece: "snare" });
  });

  it("\"both\" の内部の束ねは drum 側が例外を投げても全体を止めない", () => {
    const drum = { play: vi.fn(() => { throw new Error("drum failed"); }) };
    const out = KRSpeech.outputForMode("both", drum);
    expect(() => out.play("kick", { code: "Space" })).not.toThrow();
    expect(drum.play).toHaveBeenCalledTimes(1);
  });
});
