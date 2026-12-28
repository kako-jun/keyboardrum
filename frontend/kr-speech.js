/* トーキングキーボード・モード（#9）: 打鍵を可愛い声で読み上げる OutputProvider。
 * 読み上げエンジンは Web Speech API（speechSynthesis）。将来 Qwen3-TTS 等の事前合成
 * クリップ方式に差し替える場合も、この OutputProvider の内側に閉じる（呼び出し側は不変）。
 * 物理キーの字名（KEY_NAMES）が常時の背骨: Tauri 経路は code しか届かないため、
 * 生成文字（key）が無い環境でも code から必ず読めるようにする。 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRSpeech = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";

  // 英字の読み（「えー」「びー」式）
  const LETTER_NAMES = {
    A: "えー", B: "びー", C: "しー", D: "でぃー", E: "いー", F: "えふ", G: "じー",
    H: "えいち", I: "あい", J: "じぇー", K: "けー", L: "える", M: "えむ", N: "えぬ",
    O: "おー", P: "ぴー", Q: "きゅー", R: "あーる", S: "えす", T: "てぃー", U: "ゆー",
    V: "ぶい", W: "だぶりゅー", X: "えっくす", Y: "わい", Z: "ぜっと",
  };
  // 数字の読み（「いち」「に」式。キーは数字文字）
  const DIGIT_NAMES = {
    0: "ぜろ", 1: "いち", 2: "に", 3: "さん", 4: "よん",
    5: "ご", 6: "ろく", 7: "なな", 8: "はち", 9: "きゅう",
  };

  // event.code → 日本語の字名。ZONES（kr-kit.js）の全キーコード＋主要キーをカバーする。
  const KEY_NAMES = {};
  for (const letter of Object.keys(LETTER_NAMES)) KEY_NAMES["Key" + letter] = LETTER_NAMES[letter];
  for (const d of Object.keys(DIGIT_NAMES)) {
    KEY_NAMES["Digit" + d] = DIGIT_NAMES[d];
    KEY_NAMES["Numpad" + d] = DIGIT_NAMES[d];
  }
  for (let i = 1; i <= 12; i++) {
    // F1–F12 は「えふ」＋数字の読み（F10 以降は じゅう／じゅういち／じゅうに）
    KEY_NAMES["F" + i] = "えふ" + (i < 10 ? DIGIT_NAMES[i] : "じゅう" + (i === 10 ? "" : DIGIT_NAMES[i - 10]));
  }
  Object.assign(KEY_NAMES, {
    ShiftLeft: "ひだりしふと", ShiftRight: "みぎしふと",
    ControlLeft: "ひだりこんとろーる", ControlRight: "みぎこんとろーる",
    AltLeft: "ひだりおると", AltRight: "みぎおると",
    MetaLeft: "ひだりめた", MetaRight: "みぎめた",
    Enter: "えんたー", NumpadEnter: "えんたー",
    Backspace: "ばっくすぺーす", Tab: "たぶ", CapsLock: "きゃっぷすろっく",
    Escape: "えすけーぷ", Space: "すぺーす",
    ArrowUp: "うえ", ArrowDown: "した", ArrowLeft: "ひだり", ArrowRight: "みぎ",
    Minus: "まいなす", Equal: "いこーる",
    BracketLeft: "ひだりかくかっこ", BracketRight: "みぎかくかっこ",
    Backslash: "ばっくすらっしゅ", Semicolon: "セミコロン", Quote: "くぉーと",
    Comma: "かんま", Period: "ぴりおど", Slash: "すらっしゅ", Backquote: "ぐれーぶ",
    ContextMenu: "めにゅー", Delete: "でりーと", Insert: "いんさーと",
    Home: "ほーむ", End: "えんど", PageUp: "ぺーじあっぷ", PageDown: "ぺーじだうん",
    NumpadAdd: "ぷらす", NumpadSubtract: "まいなす", NumpadMultiply: "かける",
    NumpadDivide: "わる", NumpadDecimal: "てん",
  });
  Object.freeze(KEY_NAMES);

  // パーツ名の短い読み（タップ経路用。ZONES の label の括弧書きは読み上げに使わない）
  const PIECE_NAMES = Object.freeze({
    kick: "キック", snare: "スネア", hihat: "ハイハット", pedalHat: "ぺだるはっと",
    openhat: "おーぷんはっと", ride: "ライド", crash: "クラッシュ",
    tomHi: "ハイタム", tomFloor: "フロアタム", rim: "クロススティック",
  });

  // 生成文字（key）が記号のときの読み。物理キーの字名ではなく「打たれた記号」を読む。
  const CHAR_NAMES = Object.freeze({
    "!": "エクスクラメーション", "@": "アットマーク", "#": "しゃーぷ", "$": "どる",
    "%": "ぱーせんと", "^": "きゃれっと", "&": "あんぱさんど", "*": "あすたりすく",
    "(": "まるかっこひらき", ")": "まるかっことじ",
    "-": "ハイフン", "_": "あんだーばー", "=": "いこーる", "+": "ぷらす",
    "[": "かくかっこひらき", "]": "かくかっことじ",
    "{": "なみかっこひらき", "}": "なみかっことじ",
    "\\": "ばっくすらっしゅ", "|": "ばーちかるばー",
    ";": "セミコロン", ":": "ころん",
    "'": "しんぐるくぉーと", "\"": "だぶるくぉーと",
    ",": "かんま", ".": "ぴりおど", "<": "しょうなり", ">": "だいなり",
    "/": "すらっしゅ", "?": "くえすちょん", "`": "ぐれーぶ", "~": "ちるだ",
    " ": "すぺーす",
  });

  // 生成文字（長さ1）→ 読み。英字は大文字なら「おおもじ」を上乗せする。
  // 表に無い印字可能文字はその文字自体を返す（TTS に読ませる・ベストエフォート）。
  // 印字可能でなければ null（呼び出し側は code の字名へ落とす）。
  function charText(key) {
    if (/^[a-z]$/.test(key)) return LETTER_NAMES[key.toUpperCase()];
    if (/^[A-Z]$/.test(key)) return "おおもじ" + LETTER_NAMES[key];
    if (/^[0-9]$/.test(key)) return DIGIT_NAMES[key];
    if (Object.prototype.hasOwnProperty.call(CHAR_NAMES, key)) return CHAR_NAMES[key];
    const cp = key.codePointAt(0);
    if (cp >= 0x20 && cp !== 0x7f) return key;
    return null;
  }

  /** 読み上げる文字列を決める純粋関数。hitInfo = { code, key, piece }（各要素は欠けうる）。
   *  優先順位: 生成文字（key が長さ1の印字可能文字）→ 物理キーの字名（KEY_NAMES[code]）
   *  → パーツ名（PIECE_NAMES[piece]）。どれでも決まらなければ null（読み上げない）。
   *  key が "Shift" のような名前付きキー・"Dead" / "Unidentified" 等のときは code の字名を使う。
   *  パーツ名へのフォールバックはタップ経路（hitInfo が {piece} のみ）専用: code または
   *  key が提示されているキー経路では、辞書に無い code（F13・IntlRo 等）を piece の楽器名で
   *  代用せず null（無音）にする（押したキーと違う名前を読み上げるより黙る方が正しい）。 */
  function speechTextFor(hitInfo) {
    if (!hitInfo) return null;
    const { code, key, piece } = hitInfo;
    // key.length は UTF-16 コード単位の長さ。サロゲートペアで表される文字は length が
    // 2 になるため生成文字としては扱われず、code の字名へ落ちる（安全側の意図）。
    if (typeof key === "string" && key.length === 1) {
      const fromChar = charText(key);
      if (fromChar !== null) return fromChar;
    }
    if (typeof code === "string" && Object.prototype.hasOwnProperty.call(KEY_NAMES, code)) return KEY_NAMES[code];
    if (typeof code !== "string" && typeof key !== "string" &&
        typeof piece === "string" && Object.prototype.hasOwnProperty.call(PIECE_NAMES, piece)) return PIECE_NAMES[piece];
    return null;
  }

  // 発話に使う音声の言語が日本語かどうか（"ja" / "ja-JP" 等、主タグだけで判定する）
  function isJapaneseVoice(voice) {
    if (!voice || typeof voice.lang !== "string") return false;
    return voice.lang.toLowerCase().replace(/_/g, "-").split("-")[0] === "ja";
  }

  /** 発話に使う音声を選ぶ。優先順位: 日本語かつローカル音声 → ローカル音声（言語問わず）
   *  → 日本語の音声 → 既定（default）の音声。どれも無ければ null（音声を指定せず、
   *  ブラウザ既定に任せる）。ローカル音声（localService）を優先するのは、読み上げ文字列が
   *  ネットワーク音声経由で外部へ送られないようにするプライバシー上の配慮でもある。
   *  getVoices() が空を返す初期状態（音声一覧の読み込み前）でも null で安全に倒れる。
   *  割り切り: 起動直後など音声一覧の読み込み前は getVoices() が空を返し、その間の
   *  発話は voice 未指定＝ブラウザ既定になりうる。voiceschanged で事前に読み込まず、
   *  発話ごとの解決で割り切る（次回以降の発話で一覧が揃えば優先順位どおりに選ばれる）。 */
  function pickVoice(voices) {
    if (!Array.isArray(voices)) return null;
    return voices.find(v => isJapaneseVoice(v) && v.localService) ||
      voices.find(v => v && v.localService) ||
      voices.find(v => isJapaneseVoice(v)) ||
      voices.find(v => v && v.default) ||
      null;
  }

  /** speech の OutputProvider（契約 play(piece, hitInfo)）を作る。
   *  opts.speechSynthesis / opts.SpeechSynthesisUtterance で実装を注入できる
   *  （既定はブラウザのグローバル。無い環境では読み上げだけを静かに諦め、例外を投げない）。
   *  pitch 1.4 / rate 1.1: 「可愛い声」寄せに pitch を高めにしつつ、打鍵補助の即時性を
   *  損なわないよう rate は控えめに上げる（上げすぎると字名が聞き取りにくくなる）。
   *  音声は pickVoice で発話ごとに選ぶ（日本語のローカル音声を最優先する）。 */
  function createSpeechOutput(opts) {
    const o = opts || {};
    return {
      play(piece, hitInfo) {
        try {
          const info = hitInfo || {};
          const text = speechTextFor({
            code: info.code,
            key: info.key,
            piece: info.piece !== undefined ? info.piece : piece,
          });
          if (text === null) return;
          const synth = o.speechSynthesis !== undefined ? o.speechSynthesis : root.speechSynthesis;
          const Utterance = o.SpeechSynthesisUtterance !== undefined ? o.SpeechSynthesisUtterance : root.SpeechSynthesisUtterance;
          if (!synth || typeof synth.speak !== "function" || typeof Utterance !== "function") return;
          // 滞留対策: 待ち行列（pending）がある場合は cancel してから最新だけを話す
          // （古い字名を読み終わるのを待つと打鍵補助として遅すぎるため、即時性優先）。
          // cancel するのは滞留した待ち行列だけで、発話中（speaking）の字名は打ち切らない
          // ——短い字名は最後まで読んだ方が聞き取りやすい、という意図的な仕様。
          try { if (synth.pending) synth.cancel(); } catch { /* cancel の失敗は読み上げ自体を止めない */ }
          const u = new Utterance(text);
          u.lang = "ja-JP";
          u.pitch = 1.4;
          u.rate = 1.1;
          // 音声は発話ごとに選ぶ（getVoices() の結果は読み込み状況で変わるため）。
          // 選べなければ voice を指定せず、ブラウザ既定の音声に任せる。
          try {
            const voice = pickVoice(typeof synth.getVoices === "function" ? synth.getVoices() : null);
            if (voice) u.voice = voice;
          } catch { /* 音声一覧が取れなくても既定の音声で読む */ }
          synth.speak(u);
        } catch {
          /* 読み上げの失敗が入力処理を止めないようにする */
        }
      },
    };
  }

  // KRAudio.createCombinedOutput が手元に無い場合の束ね（provider 単位で例外を分離する。
  // 意味論は kr-audio.js の createCombinedOutput と揃える）。
  function combineOutputs(providers) {
    const snapshot = [...providers];
    return {
      play(piece, hitInfo) {
        for (const p of snapshot) {
          try { p.play(piece, hitInfo); } catch { /* この provider だけ失敗。残りは鳴らす */ }
        }
      },
    };
  }

  /** 出力モード（"drum" | "speech" | "both"）から OutputProvider を組む唯一の場所。
   *  drumOutput は KRAudio.drumOutput()、combine は KRAudio.createCombinedOutput を渡す
   *  （combine 省略時は同等の意味論の内部実装で束ねる）。不正なモードは drum に倒す。 */
  function outputForMode(mode, drumOutput, combine) {
    if (mode === "speech") return createSpeechOutput();
    if (mode === "both") {
      const combineFn = typeof combine === "function" ? combine : combineOutputs;
      return combineFn([drumOutput, createSpeechOutput()]);
    }
    return drumOutput;
  }

  return Object.freeze({ KEY_NAMES, PIECE_NAMES, speechTextFor, createSpeechOutput, outputForMode });
});
