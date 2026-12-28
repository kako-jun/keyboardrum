/* Web Audio 手続き合成ドラム（本番採用。揺らぎは合成なら無限にタダ）。Web 版・音声窓・設定窓で共通。
 * audio-engine（#2）: 発音は VoiceProvider（契約 play(piece, variation)）、出力段は
 * OutputProvider（契約 play(piece)）に切り、KRAudio.setVoiceProvider / setOutputProvider で
 * 差し替えられる。AudioContext に触れるのは play 時だけ（読み込みだけでは Node でも落ちない）。 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KRAudio = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  let ctx = null, noiseBuf = null, master = null, volume = 1;

  function audio() {
    if (!ctx) {
      ctx = new (root.AudioContext || root.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
      const n = ctx.sampleRate * 1.0, buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      noiseBuf = buf;
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function gain(t0, peak, decay) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    g.connect(master);
    return g;
  }
  function noise(t0, peak, decay, type, freq, q) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    const g = gain(t0, peak, decay);
    src.connect(f); f.connect(g); src.start(t0); src.stop(t0 + decay + 0.02);
  }
  function tone(t0, peak, decay, type, f0, f1) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + decay * 0.9);
    const g = gain(t0, peak, decay);
    o.connect(g); o.start(t0); o.stop(t0 + decay + 0.02);
  }

  // v = { g: ゲイン倍率, k: ディケイ倍率, p: ピッチ倍率 }（ラウンドロビン用の揺らぎ）
  const VOICES = {
    kick:     v => tone(ctx.currentTime, 0.9*v.g, 0.18*v.k, "sine", 150*v.p, 48),
    snare:    v => { tone(ctx.currentTime, 0.35*v.g, 0.10*v.k, "triangle", 190*v.p);
                     noise(ctx.currentTime, 0.5*v.g, 0.16*v.k, "highpass", 1400*v.p); },
    tomHi:    v => tone(ctx.currentTime, 0.6*v.g, 0.22*v.k, "sine", 220*v.p, 120),
    tomFloor: v => tone(ctx.currentTime, 0.7*v.g, 0.30*v.k, "sine", 120*v.p, 70),
    hihat:    v => noise(ctx.currentTime, 0.28*v.g, 0.045*v.k, "highpass", 8000*v.p),
    pedalHat: v => noise(ctx.currentTime, 0.20*v.g, 0.030*v.k, "highpass", 9000*v.p),
    ride:     v => noise(ctx.currentTime, 0.22*v.g, 0.50*v.k, "bandpass", 6500*v.p, 1.2),
    openhat:  v => noise(ctx.currentTime, 0.26*v.g, 0.32*v.k, "highpass", 7000*v.p),
    crash:    v => noise(ctx.currentTime, 0.34*v.g, 0.90*v.k, "highpass", 5000*v.p),
    rim:      v => { tone(ctx.currentTime, 0.3*v.g, 0.03*v.k, "square", 420*v.p);
                     noise(ctx.currentTime, 0.18*v.g, 0.03*v.k, "highpass", 3000*v.p); },
  };

  /** VoiceProvider（契約 play(piece, variation)）の内蔵実装: 手続き合成。
   *  AudioContext の生成は従来どおり遅延（play 時に初めて作る）。 */
  function createSynthVoiceProvider() {
    return {
      play(piece, variation) {
        audio();
        (VOICES[piece] || (() => {}))(variation);
      },
    };
  }

  // ラウンドロビン：3バリアント巡回＋微ジッタ（合成なので無限に揺らせる）
  // 定義（RR）と巡回状態（rrIndex）は audio-engine 側が持ち、variation を計算して provider に渡す。
  const RR = [ { g:1.00, k:1.00, p:1.000 }, { g:0.92, k:1.10, p:0.985 }, { g:1.07, k:0.92, p:1.018 } ];
  const rrIndex = {};
  function variation(piece) {
    const i = rrIndex[piece] = ((rrIndex[piece] ?? -1) + 1) % RR.length;
    const base = RR[i], j = () => 1 + (Math.random() - 0.5) * 0.06;
    return { g: base.g * j(), k: base.k * j(), p: base.p * j() };
  }

  let voiceProvider = createSynthVoiceProvider();

  // 内蔵の drum 出力（OutputProvider）: 現在の VoiceProvider に variation を渡して鳴らす。
  // nit: variation は provider の play が成功して初めて消費する。play が throw したら
  // （内蔵 synth なら AudioContext の生成失敗がここに当たる）巡回位置を巻き戻すことで、
  // 従来の「audio() の確保が済んでから variation を進める」順序と観測上同じにする
  // （引数評価の時点で variation() を呼ぶため、失敗時に進んだままにしない）。
  const drumOutputProvider = {
    play(piece) {
      const prevIndex = rrIndex[piece];
      try {
        voiceProvider.play(piece, variation(piece));
      } catch (err) {
        if (prevIndex === undefined) delete rrIndex[piece];
        else rrIndex[piece] = prevIndex;
        throw err;
      }
    },
  };
  let outputProvider = drumOutputProvider;

  /** 複数の OutputProvider を束ねる（both 用）。各 provider の play(piece, hitInfo) を順に呼ぶ。
   *  provider 単位で例外を分離する: 1 つが throw しても残りを順に呼び、
   *  その例外で束ね全体は止めない（片方の故障でもう片方まで無音にしない）。
   *  生成時に各要素を assertProvider で検証する（setVoiceProvider 等と方針を揃える）:
   *  配列でない引数や play を持たない要素は TypeError で弾く。
   *  検証した配列はスナップショット（コピー）で保持する: 呼び出し側が生成後に
   *  元の配列を push / length=0 等で変更しても、検証済みの束ねの実効は変わらない。
   *  ただしスナップショットは浅いコピーに限る: 配列そのものは複製するが、要素の
   *  provider オブジェクト自体は参照のまま保持する。したがって生成後に provider の
   *  play を差し替えると、その差し替えは束ねの呼び先にも反映される。これは意図した
   *  意味論で、setVoiceProvider 等が provider オブジェクトを参照で保持する既存の
   *  差し替え口と揃えている（provider を丸ごと差し替えたい場合は createCombinedOutput
   *  を作り直して setOutputProvider で差し替える）。 */
  function createCombinedOutput(providers) {
    if (!Array.isArray(providers)) {
      throw new TypeError("createCombinedOutput の引数は OutputProvider の配列でなければなりません");
    }
    for (const p of providers) assertProvider(p, "OutputProvider");
    const snapshot = [...providers];
    return {
      play(piece, hitInfo) {
        for (const p of snapshot) {
          try { p.play(piece, hitInfo); } catch { /* この provider だけ失敗。残りは鳴らす */ }
        }
      },
    };
  }

  /** 差し替え口の検証: play 関数を持たない値は受理せず TypeError で弾く
   *  （受理してしまうと後の play が無音で吸収され、故障に気づけない）。 */
  function assertProvider(p, kind) {
    if (!p || typeof p.play !== "function") {
      throw new TypeError(`${kind} は play 関数を持つオブジェクトでなければなりません`);
    }
  }

  // 公開オブジェクト自体も freeze し、差し替え口などを再代入で差し替えられないようにする
  // （KRView / KRKit / KRCore と同方針。provider の差し替えは set*Provider 経由で行う）。
  return Object.freeze({
    /** ユーザー操作内で呼ぶと確実に鳴る状態にする */
    unlock() { try { audio(); } catch { /* 音が使えなくても入力処理は止めない */ } },
    /** hitInfo（{code, key, piece}。読み上げ等の provider 用）は現在の OutputProvider へ
     *  そのまま渡す。内蔵 drum 出力は無視する。第2引数なしの既存呼び出しは従来どおり。 */
    play(piece, hitInfo) {
      try { outputProvider.play(piece, hitInfo); }
      catch { /* 音声が使えなくても入力処理は止めない */ }
    },
    /** 内蔵の drum 出力（OutputProvider）そのもの。both 合成などを外から組むために公開する。 */
    drumOutput() { return drumOutputProvider; },
    /** 0..1。マスターゲインに反映（まだ ctx が無ければ作成時に反映） */
    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v)));
      if (master) master.gain.value = volume;
    },
    /** VoiceProvider（play(piece, variation)）の差し替え口。既定は synth provider。
     *  play を持たない値は TypeError で弾き、現在の provider は変更しない。 */
    setVoiceProvider(p) { assertProvider(p, "VoiceProvider"); voiceProvider = p; },
    getVoiceProvider() { return voiceProvider; },
    /** OutputProvider（play(piece, hitInfo)）の差し替え口。既定は drum 出力。
     *  play を持たない値は TypeError で弾き、現在の provider は変更しない。 */
    setOutputProvider(p) { assertProvider(p, "OutputProvider"); outputProvider = p; },
    getOutputProvider() { return outputProvider; },
    createSynthVoiceProvider,
    createCombinedOutput,
  });
});
