/* UI sounds are synthesized with Web Audio in a Chinese palette: guzheng plucks on the
   pentatonic scale, a woodblock for typing, temple bells for windows, a gong for the title.
   The soundtrack file runs through a lowpass filter for muffled moments, and one volume
   setting scales everything. */
window.Sound = (() => {
  let ctx, master, verb;
  let on = false;
  let vol = 0.8;
  // soundtrack: <audio> -> lowpass -> gain
  let musicEl = null, music = null;
  let muffled = false;
  const MUSIC_VOL = 0.62;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.55 * vol;
    master.connect(ctx.destination);
    // a short feedback delay standing in for a hall
    verb = ctx.createDelay(1);
    verb.delayTime.value = 0.21;
    const fb = ctx.createGain(); fb.gain.value = 0.28;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    verb.connect(lp); lp.connect(fb); fb.connect(verb);
    const wet = ctx.createGain(); wet.gain.value = 0.45;
    lp.connect(wet); wet.connect(master);
  }

  function env(node, t, attack, peak, decay, wet = false) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    node.connect(g);
    g.connect(master);
    if (wet) g.connect(verb);
    return g;
  }

  function tone(freq, type, attack, peak, decay, when = 0, wet = false) {
    if (!on) return null;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    env(o, t, attack, peak, decay, wet);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
    return { o, t };
  }

  function noise(dur, filterType, freq, q, peak, when = 0) {
    if (!on) return null;
    const t = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    src.connect(f);
    env(f, t, 0.004, peak, dur);
    src.start(t);
    return { src, f, t };
  }

  // a guzheng-like pluck: bright attack, a small bend into pitch, a long soft tail
  function pluck(freq, peak = 0.07, when = 0, decay = 1.4) {
    if (!on) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq * 1.012, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(freq * 9, t);
    f.frequency.exponentialRampToValueAtTime(freq * 1.6, t + 0.35);
    o.connect(f);
    env(f, t, 0.003, peak, decay, true);
    o.start(t); o.stop(t + decay + 0.1);
    tone(freq * 2, 'sine', 0.003, peak * 0.25, decay * 0.6, when, true);
  }

  // D major pentatonic (宫商角徵羽 on D)
  const PENTA = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77, 1174.66];

  function bell(freq, peak, when = 0, decay = 2.2) {
    // inharmonic partials of a small temple bell
    [[1, 1], [2.76, 0.42], [5.4, 0.18], [8.93, 0.08]].forEach(([r, a]) => tone(freq * r, 'sine', 0.004, peak * a, decay / Math.sqrt(r), when, true));
  }

  function startMusic() {
    if (!music) {
      const src = ctx.createMediaElementSource(musicEl);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = muffled ? 650 : 20000;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      music = { filter, gain };
    }
    const g = music.gain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(MUSIC_VOL * vol, t + 4);
    musicEl.play().catch(() => {});
  }
  function stopMusic() {
    if (!music) return;
    const g = music.gain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + 0.8);
    setTimeout(() => { if (!on) musicEl.pause(); }, 850);
  }

  return {
    get on() { return on; },
    get volume() { return vol; },
    useMusic(el) { musicEl = el; },
    enable() { init(); ctx.resume(); on = true; if (musicEl) startMusic(); },
    disable() { if (ctx) stopMusic(); on = false; },
    setVolume(v) {
      vol = Math.min(1, Math.max(0, v));
      if (!ctx) return;
      const t = ctx.currentTime;
      master.gain.setTargetAtTime(0.55 * vol, t, 0.05);
      if (music && on) {
        music.gain.gain.cancelScheduledValues(t);
        music.gain.gain.setTargetAtTime(MUSIC_VOL * vol, t, 0.05);
      }
    },
    // lowpass the soundtrack, as if heard from behind the palace wall
    muffle(state, seconds = 1.2) {
      muffled = state;
      if (!music) return;
      music.filter.frequency.setTargetAtTime(state ? 650 : 20000, ctx.currentTime, Math.max(0.001, seconds / 3));
    },
    // a brief drop-out, for ink ripples and rejections
    dropout(ms = 450) {
      if (!music || !on) return;
      const g = music.gain.gain, t = ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.03 * vol, t + 0.03);
      g.setValueAtTime(0.03 * vol, t + ms / 1000);
      g.linearRampToValueAtTime(MUSIC_VOL * vol, t + ms / 1000 + 0.6);
    },
    pauseMusic() { if (musicEl && on) musicEl.pause(); },
    resumeMusic() { if (musicEl && on) musicEl.play().catch(() => {}); },

    // woodblock tick for typing
    tick() { if (!on) return; noise(0.025, 'bandpass', 1500 + Math.random() * 500, 9, 0.12); },
    // a random pentatonic note, for hovering and small touches
    note(i) { pluck(PENTA[i == null ? Math.floor(Math.random() * 7) + 2 : i % PENTA.length], 0.045, 0, 1.1); },
    ping() { pluck(PENTA[7], 0.05); pluck(PENTA[9], 0.035, 0.07); },
    chime() { bell(1174.66, 0.07); pluck(PENTA[5], 0.04, 0.05); pluck(PENTA[8], 0.03, 0.12); },
    close() { pluck(PENTA[8], 0.045); pluck(PENTA[5], 0.05, 0.09); pluck(PENTA[3], 0.05, 0.18); },
    coin() { tone(2637, 'square', 0.002, 0.03, 0.06); tone(3520, 'sine', 0.002, 0.04, 0.35, 0.05, true); },
    // the title gong
    boom() {
      const r = tone(92, 'sine', 0.01, 0.5, 3.2, 0, true);
      if (r) r.o.frequency.exponentialRampToValueAtTime(70, r.t + 2.6);
      [[1.48, 0.12], [2.03, 0.08], [2.74, 0.05], [3.6, 0.03]].forEach(([k, a]) => tone(92 * k, 'sine', 0.02, a, 2.6, 0.01, true));
      noise(0.8, 'lowpass', 420, 0.7, 0.14);
      [0, 2, 4, 7].forEach((n, i) => pluck(PENTA[n], 0.05, 0.6 + i * 0.16, 2));
    },
    // a gust of wind through the moon gate
    whoosh() {
      const n = noise(1.4, 'bandpass', 240, 1.1, 0.14);
      if (n) n.f.frequency.exponentialRampToValueAtTime(2600, n.t + 1.2);
    },
    // ink ripple: a smear of noise under a sour low string
    glitch() {
      for (let i = 0; i < 5; i++) noise(0.03 + Math.random() * 0.06, 'bandpass', 300 + Math.random() * 3800, 4, 0.22, i * 0.07);
      pluck(146.83, 0.08); pluck(155.56, 0.06, 0.02);
    },
    // a seal stamped on paper
    stamp() {
      const r = tone(120, 'sine', 0.004, 0.42, 0.32);
      if (r) r.o.frequency.exponentialRampToValueAtTime(48, r.t + 0.28);
      noise(0.12, 'lowpass', 900, 0.8, 0.22);
    },
    thud() { const r = tone(84, 'sine', 0.005, 0.38, 0.7); if (r) r.o.frequency.exponentialRampToValueAtTime(40, r.t + 0.6); noise(0.3, 'lowpass', 500, 0.6, 0.1); bell(880, 0.05, 0.1, 2.6); },
    danger() { pluck(220, 0.07); pluck(207.65, 0.07, 0.12); },
    purr() {
      if (!on) return;
      const t = ctx.currentTime;
      const n = noise(1.2, 'lowpass', 170, 1, 0.24);
      if (!n) return;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 23;
      const lg = ctx.createGain(); lg.gain.value = 110;
      lfo.connect(lg); lg.connect(n.f.frequency); lfo.start(t); lfo.stop(t + 1.25);
      pluck(PENTA[8], 0.03, 0.25); pluck(PENTA[9], 0.025, 0.4);
    },
    petals() { const n = noise(1, 'bandpass', 700, 0.8, 0.06); if (n) n.f.frequency.exponentialRampToValueAtTime(3200, n.t + 0.9); },
  };
})();
