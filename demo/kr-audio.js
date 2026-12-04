/* Web Audio 手続き合成ドラム（本番採用。揺らぎは合成なら無限にタダ）。Web 版・音声窓・設定窓で共通。 */
(function (root) {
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

  // ラウンドロビン：3バリアント巡回＋微ジッタ（合成なので無限に揺らせる）
  const RR = [ { g:1.00, k:1.00, p:1.000 }, { g:0.92, k:1.10, p:0.985 }, { g:1.07, k:0.92, p:1.018 } ];
  const rrIndex = {};
  function variation(piece) {
    const i = rrIndex[piece] = ((rrIndex[piece] ?? -1) + 1) % RR.length;
    const base = RR[i], j = () => 1 + (Math.random() - 0.5) * 0.06;
    return { g: base.g * j(), k: base.k * j(), p: base.p * j() };
  }

  root.KRAudio = {
    /** ユーザー操作内で呼ぶと確実に鳴る状態にする */
    unlock() { try { audio(); } catch { /* 音が使えなくても入力処理は止めない */ } },
    play(piece) {
      try { audio(); (VOICES[piece] || (() => {}))(variation(piece)); }
      catch { /* 音声が使えなくても入力処理は止めない */ }
    },
    /** 0..1。マスターゲインに反映（まだ ctx が無ければ作成時に反映） */
    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v)));
      if (master) master.gain.value = volume;
    },
  };
})(typeof self !== "undefined" ? self : this);
