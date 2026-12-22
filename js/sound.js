/* CHILL 益智問答：介面音效（Web Audio 即時合成，不需要音檔，離線可用，無授權問題）
   每個主題用 theme.sound.voice 決定音色，讓同主題的音效風格一致。 */
(function () {
  const Q = window.QUIZ;
  let ctx = null, master = null, enabled = true, volume = 0.7, voice = 'glass', root = 659.25;

  const S = (Q.sound = {});
  S.unlock = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    S.apply();
  };
  S.config = (cfg) => { enabled = cfg.enabled; volume = cfg.volume; S.apply(); };
  S.apply = () => { if (master) master.gain.value = enabled ? volume : 0; };
  S.theme = (t) => { voice = (t && t.sound && t.sound.voice) || 'glass'; root = (t && t.sound && t.sound.root) || 659.25; };
  S.ready = () => !!ctx && ctx.state === 'running';

  const semi = (f, n) => f * Math.pow(2, n / 12);

  // 單一音：可疊加泛音做出玻璃 / 鐘聲質感
  function note(freq, t, dur, opt) {
    opt = opt || {};
    const partials = opt.partials || [[1, 1]];
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(opt.gain || 0.3, t + (opt.attack || 0.006));
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = out;
    if (opt.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opt.lp; out.connect(f); node = f; }
    node.connect(master);
    partials.forEach(([mul, g]) => {
      const o = ctx.createOscillator(); const og = ctx.createGain();
      o.type = opt.type || 'sine'; o.frequency.setValueAtTime(freq * mul, t);
      if (opt.slide) o.frequency.exponentialRampToValueAtTime(freq * mul * opt.slide, t + dur);
      og.gain.value = g; o.connect(og); og.connect(out); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  function noise(t, dur, opt) {
    opt = opt || {};
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = opt.filter || 'bandpass'; f.Q.value = opt.q || 1.2;
    f.frequency.setValueAtTime(opt.from || 800, t); f.frequency.exponentialRampToValueAtTime(opt.to || 4000, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(opt.gain || 0.2, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur);
  }

  const VOICES = {
    glass: { partials: [[1, 1], [2.76, 0.35], [5.4, 0.12]], type: 'sine' },   // 冷知識：清脆冰晶
    warm: { partials: [[1, 1], [2, 0.3], [3, 0.12]], type: 'triangle' },
    bright: { partials: [[1, 1], [2, 0.25]], type: 'square', lp: 2600 }
  };
  const v = () => VOICES[voice] || VOICES.glass;
  const bell = (f, t, dur, gain) => note(f, t, dur, Object.assign({ gain }, v()));

  const SFX = {
    start() { const t = ctx.currentTime; [0, 4, 7, 12].forEach((n, i) => bell(semi(root / 2, n), t + i * 0.07, 1.4, 0.22)); },
    whoosh() { noise(ctx.currentTime, 0.45, { from: 400, to: 5000, gain: 0.16 }); },
    question() { const t = ctx.currentTime; bell(semi(root, 7), t, 0.9, 0.18); bell(semi(root, 12), t + 0.09, 1.1, 0.14); },
    option(i) { bell(semi(root, [0, 3, 5, 7, 10, 12][(i || 0) % 6]), ctx.currentTime, 0.5, 0.16); },
    tick() { note(1900, ctx.currentTime, 0.05, { gain: 0.12, type: 'sine' }); },
    tickFinal() { const t = ctx.currentTime; note(1400, t, 0.12, { gain: 0.2, type: 'triangle' }); },
    timeUp() { const t = ctx.currentTime; note(520, t, 0.25, { gain: 0.25, type: 'square', lp: 1800 }); note(390, t + 0.22, 0.45, { gain: 0.25, type: 'square', lp: 1600 }); },
    whistle() {   // 裁判哨聲（倒數結束「GO」）：兩個很近的高音＋快速顫音＋一點氣音，約 0.45 秒
      const t = ctx.currentTime, end = t + 0.45;
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
      out.gain.setValueAtTime(0.22, t + 0.36); out.gain.exponentialRampToValueAtTime(0.0001, end);
      out.connect(master);
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 34; depth.gain.value = 110; lfo.connect(depth); lfo.start(t); lfo.stop(end);
      [[2750, 1], [2920, 0.7]].forEach(([freq, g]) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(freq, t); depth.connect(o.frequency);
        og.gain.value = g; o.connect(og); og.connect(out); o.start(t); o.stop(end);
      });
      noise(t, 0.45, { from: 2800, to: 2900, q: 6, gain: 0.12 });
    },
    eliminate() { const t = ctx.currentTime; noise(t, 0.35, { from: 6000, to: 700, gain: 0.18, filter: 'highpass' }); bell(semi(root, -5), t, 0.3, 0.1); },
    reveal() { const t = ctx.currentTime; noise(t, 0.3, { from: 2000, to: 9000, gain: 0.08 }); [0, 4, 7, 11, 14].forEach((n, i) => bell(semi(root, n), t + 0.05 + i * 0.06, 1.6, 0.2)); },
    plus() { const t = ctx.currentTime; note(880, t, 0.12, { gain: 0.18, type: 'triangle' }); note(1320, t + 0.08, 0.2, { gain: 0.18, type: 'triangle' }); },
    minus() { const t = ctx.currentTime; note(660, t, 0.12, { gain: 0.18, type: 'triangle' }); note(440, t + 0.08, 0.22, { gain: 0.18, type: 'triangle' }); },
    drum() { const t = ctx.currentTime; for (let i = 0; i < 10; i++) noise(t + i * 0.07, 0.08, { from: 300, to: 200, gain: 0.12 + i * 0.012, filter: 'lowpass' }); },
    fanfare() {
      const t = ctx.currentTime; const r = root / 2;
      [[0, 0], [4, 0.16], [7, 0.32], [12, 0.5]].forEach(([n, d]) => note(semi(r, n), t + d, 0.5, { gain: 0.2, type: 'sawtooth', lp: 2400, partials: [[1, 1], [1.005, 0.6]] }));
      [0, 4, 7, 12].forEach((n) => note(semi(r, n), t + 0.75, 1.8, { gain: 0.14, type: 'sawtooth', lp: 2200, partials: [[1, 1], [1.004, 0.6]] }));
      [12, 16, 19, 24].forEach((n, i) => bell(semi(r, n), t + 0.75 + i * 0.05, 2, 0.12));
    },
    error() { note(200, ctx.currentTime, 0.18, { gain: 0.15, type: 'square', lp: 900 }); }
  };

  S.play = (name, arg) => {
    if (!ctx || !enabled) return;
    if (ctx.state === 'suspended') ctx.resume();
    try { SFX[name] && SFX[name](arg); } catch (e) { /* 音效失敗不影響流程 */ }
  };
})();
