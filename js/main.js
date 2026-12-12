(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;
  const html = document.documentElement;
  html.classList.add('js');

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- storage (per-browser convenience only) ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  // a small seeded random, so the landscape and the plum branch look the same on every visit
  function seeded(seed) {
    return () => {
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const hexRgb = hex => { const n = parseInt(hex.replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const cssVar = name => getComputedStyle(html).getPropertyValue(name).trim();

  /* ---------- Thai-safe text tools ---------- */
  const hasSeg = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function';
  const segG = hasSeg ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
  const segW = hasSeg ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  const graphemes = t => segG ? [...segG.segment(t)].map(s => s.segment) : Array.from(t);
  // Thai has no spaces between words, so words come from the segmenter
  const words = t => segW ? [...segW.segment(t)].map(s => s.segment) : t.split(/(\s+)/);
  const GLYPHS = '梅月风花雪云山水心缘名猫菲拉'.split('');

  function splitWords(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const out = [];
    nodes.forEach(n => {
      const frag = document.createDocumentFragment();
      words(n.textContent).forEach(w => {
        if (!w) return;
        if (/^\s+$/.test(w)) { frag.append(w); return; }
        const s = document.createElement('span');
        s.className = 'w';
        s.textContent = w;
        frag.append(s);
        out.push(s);
      });
      n.replaceWith(frag);
    });
    return out;
  }

  function splitChars(el) {
    const text = el.textContent;
    el.setAttribute('aria-label', text);
    el.textContent = '';
    return graphemes(text).map(g => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = g;
      el.append(s);
      return s;
    });
  }
  $$('[data-split-chars]').forEach(splitChars);

  // resolve `text` in el from brush glyphs, left to right
  function scramble(el, text = el.dataset.text || el.textContent, duration = 0.8) {
    el.dataset.text = text;
    const g = graphemes(text);
    if (reduce) { el.textContent = text; return Promise.resolve(); }
    return new Promise(res => {
      const o = { p: 0 };
      gsap.to(o, {
        p: 1, duration, ease: 'none', overwrite: true,
        onUpdate: () => {
          const n = Math.floor(o.p * g.length);
          el.innerHTML = g.map((c, i) => i < n || c === ' ' ? c : `<span class="x">${pick(GLYPHS)}</span>`).join('');
        },
        onComplete: () => { el.textContent = text; res(); },
      });
    });
  }

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (window.Lenis && !reduce) {
    lenis = new Lenis({ lerp: 0.08, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }
  const lockScroll = () => { document.body.classList.add('is-locked'); lenis && lenis.stop(); };
  const unlockScroll = () => {
    // the story always starts at the top, even if something scrolled the page while it was locked
    document.body.classList.remove('is-locked');
    window.scrollTo(0, 0);
    if (lenis) { lenis.start(); lenis.scrollTo(0, { immediate: true, force: true }); }
    ScrollTrigger.refresh();
  };
  const scrollToY = y => lenis ? lenis.scrollTo(y, { duration: 2.6 }) : window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });

  /* ---------- letterbox bars ---------- */
  const barH = vh => `${Math.round(innerHeight * vh / 100)}px`;
  const bars = (vh, duration = 1.2) => gsap.to(html, { '--bar': barH(vh), duration: reduce ? 0 : duration, ease: 'power3.inOut', overwrite: 'auto' });

  /* ---------- toasts: the heavenly book speaks ---------- */
  const toastBox = $('#toasts');
  function sysMsg(content, kind = '', sound = true) {
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' toast--' + kind : '');
    el.innerHTML = `<span class="toast__b">「</span> ${content} <span class="toast__b">」</span>`;
    toastBox.append(el);
    while (toastBox.children.length > (innerWidth < 600 ? 3 : 4)) toastBox.firstElementChild.remove();
    if (sound) kind === 'danger' ? Sound.danger() : Sound.ping();
    gsap.fromTo(el,
      { clipPath: 'inset(0 0 0 100%)', x: 24 },
      { clipPath: 'inset(0 0 0 0%)', x: 0, duration: reduce ? 0 : 0.5, ease: 'expo.out' });
    gsap.to(el, { autoAlpha: 0, x: 16, delay: 4.8, duration: 0.5, ease: 'power2.in', onComplete: () => el.remove() });
  }
  const sayOnce = (() => { const said = new Set(); return (key, ...args) => { if (said.has(key)) return; said.add(key); sysMsg(...args); }; })();

  /* ---------- coins (铜钱) ---------- */
  let coins = store.get('meiyue.coins', 0);
  let fed = store.get('meiyue.fed', 0);
  const coinEls = [$('#coinCount'), $('#feedCoins')];
  const shown = { c: coins, f: fed };
  function renderCoins() {
    gsap.to(shown, {
      c: coins, f: fed, duration: 1.1, ease: 'power3.out', overwrite: true,
      onUpdate: () => {
        coinEls.forEach(el => (el.textContent = Math.round(shown.c).toLocaleString('th-TH')));
        $('#fedCount').textContent = Math.round(shown.f).toLocaleString('th-TH');
      },
    });
  }
  function addCoins(n, reason) {
    coins += n;
    store.set('meiyue.coins', coins);
    renderCoins();
    sysMsg(`${reason} <b>+${n.toLocaleString('th-TH')} อีแปะ</b>`, 'gold', false);
    Sound.coin();
  }
  coinEls.forEach(el => (el.textContent = coins.toLocaleString('th-TH')));
  $('#fedCount').textContent = fed.toLocaleString('th-TH');

  /* ---------- soundtrack ---------- */
  const musicEl = new Audio('assets/audio/muse.mp3');
  musicEl.loop = true;
  musicEl.preload = 'auto';
  Sound.useMusic(musicEl);
  let musicAnnounced = false;
  let storyStarted = false;
  document.addEventListener('visibilitychange', () => document.hidden ? Sound.pauseMusic() : Sound.resumeMusic());

  /* ---------- sound toggle ---------- */
  const soundBtn = $('#soundBtn');
  function setSound(onState) {
    onState ? Sound.enable() : Sound.disable();
    soundBtn.setAttribute('aria-pressed', String(onState));
    $('.hud__soundLabel').textContent = onState ? 'เสียงเปิด' : 'เสียงปิด';
    if (onState && storyStarted && !musicAnnounced) announceMusic();
  }
  function announceMusic() {
    musicAnnounced = true;
    sysMsg('กำลังบรรเลง <b>Muse</b> โดย Isabel LaRosa', '', false);
  }
  soundBtn.addEventListener('click', () => setSound(!Sound.on));

  /* ---------- volume ---------- */
  const volRange = $('#volRange');
  function setVolume(pct, fromUser) {
    pct = Math.min(100, Math.max(0, Math.round(pct / 5) * 5));
    volRange.value = pct;
    volRange.style.setProperty('--pct', pct + '%');
    Sound.setVolume(pct / 100);
    store.set('meiyue.volume', pct);
    // raising the volume while muted turns sound on
    if (fromUser && pct > 0 && !Sound.on && storyStarted) setSound(true);
    if (fromUser) Sound.note(Math.round(pct / 10));
  }
  setVolume(store.get('meiyue.volume', 80), false);
  volRange.addEventListener('input', () => setVolume(+volRange.value, true));
  $('#volDown').addEventListener('click', () => setVolume(+volRange.value - 10, true));
  $('#volUp').addEventListener('click', () => setVolume(+volRange.value + 10, true));

  /* ---------- heavenly-book window open animation ---------- */
  function sysOpen(el) {
    const rows = $$('.sys__head, .sys__lead, .sys__row, .sys__sub, .sys__actions, .dish__rank, .heart__state, .heart__title, .petition, .pigments, .heart__count', el);
    const tl = gsap.timeline();
    if (reduce) {
      tl.set(el, { autoAlpha: 1 }).add(() => Sound.chime());
      return tl;
    }
    tl.set(el, { autoAlpha: 1, clipPath: 'inset(50% 50% 50% 50%)' })
      .add(() => Sound.chime())
      .to(el, { clipPath: 'inset(49.4% -4% 49.4% -4%)', duration: 0.3, ease: 'power3.out' })
      .to(el, { clipPath: 'inset(-6% -4% -6% -4%)', duration: 0.42, ease: 'power3.inOut' })
      .to(el, { opacity: 0.4, duration: 0.04, repeat: 3, yoyo: true, ease: 'none' })
      .set(el, { clearProps: 'clipPath', opacity: 1 })
      .from(rows, { autoAlpha: 0, x: -10, duration: 0.32, stagger: 0.04, ease: 'power2.out' }, '-=0.25');
    return tl;
  }

  /* ---------- plum petals (global, fixed) ---------- */
  const Petals = (() => {
    const c = $('#petals');
    const ctx = c.getContext('2d');
    const state = { wind: 0 };
    const list = [];
    const mouse = { x: -999, y: -999, t: 0 };
    let w, h, d, palette = [];
    function recolor() { palette = [cssVar('--petal-a'), cssVar('--petal-a'), cssVar('--petal-b'), '#FFF7F0']; }
    function make(x, y, burst, color) {
      return {
        x, y, burst,
        s: rand(4, 8.5) * d,
        c: color || pick(palette),
        vx: burst ? rand(-5, 5) * d : rand(-0.3, 0.3) * d,
        vy: burst ? rand(-7, -1.5) * d : rand(0.3, 0.9) * d,
        r: rand(0, 6.28), vr: rand(-0.04, 0.04),
        f: rand(0, 6.28), vf: rand(0.02, 0.06),
        a: burst ? 1 : rand(0.45, 0.85),
      };
    }
    function resize() {
      d = Math.min(devicePixelRatio || 1, 1.5);
      w = c.width = Math.floor(innerWidth * d);
      h = c.height = Math.floor(innerHeight * d);
    }
    function petal(p) {
      const s = p.s;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.scale(Math.cos(p.f), 1);
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 1.1, -s * 1.05, s * 1.05, s * 0.55, 0, s);
      ctx.bezierCurveTo(-s * 1.05, s * 0.55, -s * 1.1, -s * 1.05, 0, -s);
      ctx.fill();
      // a little notch of colour at the base, like a plum petal
      ctx.globalAlpha = p.a * 0.5;
      ctx.fillStyle = '#E890B8';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.62, s * 0.22, s * 0.32, 0, 0, 6.28);
      ctx.fill();
      ctx.restore();
    }
    resize();
    recolor();
    addEventListener('resize', resize);
    const ambient = reduce ? 0 : (innerWidth < 700 ? 12 : 24);
    for (let i = 0; i < ambient; i++) list.push(make(Math.random() * w, Math.random() * h, false));
    // petals only dodge a moving cursor; a resting one would trap them in a ring
    addEventListener('pointermove', e => { mouse.x = e.clientX * d; mouse.y = e.clientY * d; mouse.t = performance.now(); });

    if (!reduce) gsap.ticker.add(() => {
      ctx.clearRect(0, 0, w, h);
      const moving = performance.now() - mouse.t < 200;
      const wind = state.wind;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        if (p.burst) { p.vy += 0.12 * d; p.vx *= 0.985; p.vy = Math.min(p.vy, 2.2 * d); }
        const dx = p.x - mouse.x, dy = p.y - mouse.y, dist = Math.hypot(dx, dy);
        if (moving && dist < 110 * d && dist > 0) { p.vx += (dx / dist) * 0.35; p.vy += (dy / dist) * 0.2; }
        if (!p.burst) { p.vx *= 0.97; p.vx += Math.sin(p.f * 0.5) * 0.02 * d; p.vy = Math.max(p.vy * 0.99, 0.3 * d); }
        p.x += p.vx + wind * 14 * d;
        p.y += p.vy + wind * 5 * d;
        p.r += p.vr + wind * 0.1; p.f += p.vf + wind * 0.15;
        if (p.y > h + 30 || p.x < -60 || p.x > w + 60) {
          if (p.burst) { list.splice(i, 1); continue; }
          Object.assign(p, wind > 0.1 ? make(-30, Math.random() * h, false) : make(Math.random() * w, -20, false));
        }
        petal(p);
      }
    });
    return {
      state, recolor,
      burst(x, y, n = 26, color) {
        if (reduce) return;
        for (let i = 0; i < n; i++) list.push(make(x * d, y * d, true, color));
        Sound.petals();
      },
      burstFrom(el, n, color) { const r = el.getBoundingClientRect(); this.burst(r.left + r.width / 2, r.top + r.height / 2, n, color); },
    };
  })();

  /* ---------- the landscape behind the moon gate ----------
     Painted once on a canvas (and again on resize or a new dye), so the scroll scene
     only moves a bitmap: karst peaks in ink wash, mist, a pagoda and the moon. */
  function gateGeometry() {
    const W = innerWidth, H = $('#hero').offsetHeight || innerHeight;
    const mobile = W < 900;
    return mobile
      ? { x: W * 0.5, y: innerHeight * 0.33, r: Math.min(innerHeight * 0.23, W * 0.38), W, H }
      : { x: W * 0.66, y: innerHeight * 0.53, r: Math.min(innerHeight * 0.33, W * 0.25), W, H };
  }
  function drawLand() {
    const c = $('#land');
    const ctx = c.getContext('2d');
    const d = Math.min(devicePixelRatio || 1, 1.5);
    const g = gateGeometry();
    const W = c.clientWidth || g.W, H = c.clientHeight || g.H;
    c.width = Math.floor(W * d); c.height = Math.floor(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const r = seeded(17022009);
    const deep = hexRgb(cssVar('--acc-deep') || '#4B2479');
    const acc = hexRgb(cssVar('--acc') || '#B48CFF');
    const zi = html.classList.contains('zi-hour');
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    const rgba = (c3, a) => `rgba(${c3[0]},${c3[1]},${c3[2]},${a})`;
    const bone = [239, 229, 207], ink = [11, 9, 16];

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#07060B');
    sky.addColorStop(0.5, rgba(mix(ink, deep, 0.55), 1));
    sky.addColorStop(1, '#0B0910');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // faint stars
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = `rgba(255,246,230,${r() * 0.5})`;
      const s = r() * 1.4 + 0.3;
      ctx.fillRect(r() * W, r() * H * 0.6, s, s);
    }

    // the moon, set high in the gate
    const mx = g.x + g.r * 0.2, my = g.y - g.r * 0.34, mr = g.r * 0.36;
    const moonC = zi ? [242, 150, 128] : [255, 246, 226];
    const halo = ctx.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 4.4);
    halo.addColorStop(0, rgba(moonC, 0.22));
    halo.addColorStop(0.4, rgba(mix(moonC, acc, 0.5), 0.07));
    halo.addColorStop(1, rgba(moonC, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    const disc = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
    disc.addColorStop(0, rgba(mix(moonC, [255, 255, 255], 0.4), 1));
    disc.addColorStop(1, rgba(mix(moonC, [200, 180, 150], 0.25), 1));
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.283); ctx.fill();
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = `rgba(150,130,110,${0.05 + r() * 0.07})`;
      ctx.beginPath(); ctx.arc(mx + (r() - 0.5) * mr * 1.1, my + (r() - 0.5) * mr * 1.1, mr * (0.08 + r() * 0.2), 0, 6.283); ctx.fill();
    }
    // thin soft clouds drifting low across the moon
    for (let i = 0; i < 3; i++) {
      const cx = mx + (r() - 0.5) * mr * 2.6, cy = my + mr * (0.35 + r() * 0.6), cw = mr * (1.2 + r() * 1.2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.09);
      const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, cw);
      cg.addColorStop(0, rgba(mix(ink, deep, 0.5), 0.55));
      cg.addColorStop(1, rgba(mix(ink, deep, 0.5), 0));
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(0, 0, cw, 0, 6.283); ctx.fill();
      ctx.restore();
    }

    // birds near the moon
    ctx.strokeStyle = 'rgba(20,16,24,.8)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const bx = mx - mr * (1.4 + i * 0.5), by = my + mr * (0.2 + i * 0.25), bs = 5 + r() * 3;
      ctx.beginPath(); ctx.moveTo(bx - bs, by - bs * 0.4); ctx.quadraticCurveTo(bx - bs * 0.4, by - bs * 0.5, bx, by); ctx.quadraticCurveTo(bx + bs * 0.4, by - bs * 0.5, bx + bs, by - bs * 0.4); ctx.stroke();
    }

    // karst peaks, far to near, each one fading into mist at its foot
    const R = g.r;
    const layers = [
      { base: g.y + R * 0.3, n: Math.ceil(W / (R * 0.32)), hMin: 0.3, hMax: 0.72, wMin: 0.05, wMax: 0.1, tone: 0.42, alpha: 0.5, blur: 2 },
      { base: g.y + R * 0.58, n: Math.ceil(W / (R * 0.42)), hMin: 0.25, hMax: 0.55, wMin: 0.07, wMax: 0.13, tone: 0.28, alpha: 0.72, blur: 1 },
      { base: g.y + R * 0.84, n: Math.ceil(W / (R * 0.55)), hMin: 0.22, hMax: 0.45, wMin: 0.08, wMax: 0.16, tone: 0.16, alpha: 0.9, blur: 0, pagoda: true },
      { base: g.y + R * 1.02, n: Math.ceil(W / (R * 0.8)), hMin: 0.12, hMax: 0.26, wMin: 0.14, wMax: 0.28, tone: 0.06, alpha: 1, blur: 0 },
    ];
    layers.forEach((L, li) => {
      const peaks = Array.from({ length: L.n }, (_, k) => {
        const c = (k + r()) * W / L.n;
        let h = R * (L.hMin + r() * (L.hMax - L.hMin));
        // keep the moon clear: the back ranges dip where it sits
        if (li < 2 && Math.abs(c - mx) < mr * 1.2) h *= 0.55;
        return { c, h, w: R * (L.wMin + r() * (L.wMax - L.wMin)) };
      });
      const yAt = x => {
        let y = L.base;
        for (const p of peaks) y -= p.h * Math.exp(-(((x - p.c) / p.w) ** 2));
        return y + Math.sin(x * 0.05 + li) * 2 + Math.sin(x * 0.013 + li * 3) * 5;
      };
      const top = Math.min(...peaks.map(p => L.base - p.h));
      // far ranges are pale with distance, near ones are nearly pure ink
      const col = mix(ink, mix(deep, bone, 0.35), [0.95, 0.6, 0.3, 0.1][li]);
      const grad = ctx.createLinearGradient(0, top, 0, L.base + g.r * 0.3);
      grad.addColorStop(0, rgba(col, L.alpha));
      grad.addColorStop(0.6, rgba(col, L.alpha * 0.9));
      grad.addColorStop(1, rgba(mix(col, bone, 0.12), li > 1 ? L.alpha * 0.8 : 0));
      ctx.save();
      if (L.blur) ctx.filter = `blur(${L.blur}px)`;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) ctx.lineTo(x, yAt(x));
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
      // a rim of moonlight on the side facing the moon
      ctx.strokeStyle = rgba(mix(moonC, acc, 0.3), 0.08 + L.tone * 0.2);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) x === 0 ? ctx.moveTo(x, yAt(x)) : ctx.lineTo(x, yAt(x));
      ctx.stroke();
      ctx.restore();

      if (L.pagoda) {
        // a small pagoda on the tallest peak close to the gate
        const near = peaks.filter(p => Math.abs(p.c - g.x) < g.r * 1.1).sort((a, b) => b.h - a.h)[0] || peaks[0];
        const px = near.c, py = yAt(near.c) + 2, u = g.r * 0.022;
        ctx.fillStyle = rgba(mix(col, ink, 0.4), 1);
        for (let k = 0; k < 4; k++) {
          const tw = u * (7 - k * 1.3), th = u * 2.6, ty = py - k * th * 1.25;
          ctx.fillRect(px - tw * 0.32, ty - th, tw * 0.64, th);
          ctx.beginPath();
          ctx.moveTo(px - tw * 0.62, ty - th + u * 0.2);
          ctx.quadraticCurveTo(px - tw * 0.4, ty - th - u * 0.4, px - tw * 0.3, ty - th - u * 0.9);
          ctx.lineTo(px + tw * 0.3, ty - th - u * 0.9);
          ctx.quadraticCurveTo(px + tw * 0.4, ty - th - u * 0.4, px + tw * 0.62, ty - th + u * 0.2);
          ctx.fill();
        }
        ctx.fillRect(px - u * 0.15, py - 4 * u * 2.6 * 1.25 - u * 2.4, u * 0.3, u * 2.6);
        // one lit window
        ctx.fillStyle = rgba(mix([255, 210, 140], acc, 0.25), 0.9);
        ctx.fillRect(px - u * 0.5, py - u * 1.9, u, u * 1.2);
      }

      // a band of mist between this range and the next
      const mist = ctx.createLinearGradient(0, L.base - g.r * 0.25, 0, L.base + g.r * 0.12);
      mist.addColorStop(0, rgba(bone, 0));
      mist.addColorStop(0.6, rgba(mix(bone, acc, 0.2), 0.07));
      mist.addColorStop(1, rgba(bone, 0));
      ctx.fillStyle = mist;
      ctx.fillRect(0, L.base - g.r * 0.25, W, g.r * 0.37);
    });

  }

  /* ---------- the plum branch reaching over the gate ---------- */
  (function buildBranch() {
    const svg = $('#branch');
    const NS = 'http://www.w3.org/2000/svg';
    const r = seeded(217);
    const twigs = [], blooms = [];
    function grow(x, y, ang, len, width, depth) {
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      const bend = (r() - 0.5) * len * 0.5;
      const cx = (x + x2) / 2 + Math.cos(ang + 1.57) * bend, cy = (y + y2) / 2 + Math.sin(ang + 1.57) * bend;
      twigs.push({ d: `M${x.toFixed(1)} ${y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, w: width });
      // blossoms cling along the twig and gather at its tip
      if (depth < 4 && r() < 0.8) blooms.push({ x: cx + (r() - 0.5) * 10, y: cy + (r() - 0.5) * 10, s: 0.55 + r() * 0.35 });
      if (depth <= 0) { blooms.push({ x: x2, y: y2, s: 0.7 + r() * 0.5 }); return; }
      grow(x2, y2, ang + (r() - 0.5) * 0.7, len * (0.72 + r() * 0.14), width * 0.72, depth - 1);
      if (r() < 0.75) grow(x2, y2, ang + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * (0.5 + r() * 0.2), width * 0.55, depth - 2);
    }
    grow(640, 22, Math.PI - 0.32, 120, 15, 6);
    grow(610, 8, Math.PI - 0.9, 70, 8, 3);
    const el = (tag, attrs, parent = svg) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
    twigs.forEach(t => el('path', { d: t.d, class: 'twig', 'stroke-width': t.w.toFixed(1) }));
    twigs.forEach(t => el('path', { d: t.d, class: 'twig twig--hi', 'stroke-width': Math.max(0.6, t.w * 0.18).toFixed(1), transform: 'translate(0 -1)' }));
    blooms.forEach((b, i) => {
      if (r() < 0.22) { el('circle', { cx: b.x.toFixed(1), cy: b.y.toFixed(1), r: (3 * b.s).toFixed(1), class: 'bud' }); return; }
      const g = el('g', { class: 'bloom' + (r() < 0.35 ? ' bloom--b' : ''), transform: `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${Math.floor(r() * 72)}) scale(${b.s.toFixed(2)})` });
      for (let k = 0; k < 5; k++) { const a = k * 1.2566; el('circle', { cx: (Math.cos(a) * 6).toFixed(2), cy: (Math.sin(a) * 6).toFixed(2), r: 6.2 }, g); }
      el('circle', { r: 2.6, class: 'core' }, g);
      g.dataset.i = i;
    });
  })();

  /* ---------- 十二时辰: a live clock of the twelve double hours ---------- */
  const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  (function buildClock() {
    const svg = $('#clock');
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, parent = svg) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
    const ring = el('g', { class: 'ck-outer' });
    el('circle', { r: 500, class: 'ck-ring', 'stroke-width': 2.5 }, ring);
    el('circle', { r: 486, class: 'ck-ring', 'stroke-width': 0.8 }, ring);
    el('circle', { r: 372, class: 'ck-ring', 'stroke-width': 0.8 }, ring);
    el('circle', { r: 318, class: 'ck-ring', 'stroke-width': 1.4 }, ring);
    // 96 quarter-hour ticks (刻); the long ones mark where one double hour hands over to the next
    for (let i = 0; i < 96; i++) {
      const major = i % 8 === 4;
      el('line', { x1: 0, y1: -486, x2: 0, y2: major ? -440 : -472, class: 'ck-ring', 'stroke-width': major ? 3.5 : 1, transform: `rotate(${i * 3.75})` }, ring);
    }
    const labels = BRANCHES.map((b, i) => {
      const t = el('text', { class: 'ck-branch', transform: `rotate(${i * 30}) translate(0 -405)`, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, ring);
      t.textContent = b;
      return t;
    });
    const script = el('g', { class: 'ck-script-ring' });
    el('path', { id: 'ckPath', d: 'M 0 -345 A 345 345 0 1 1 -0.1 -345', fill: 'none' }, script);
    const st = el('text', { class: 'ck-script' }, script);
    const tp = el('textPath', { href: '#ckPath' }, st);
    tp.textContent = 'เฟย์ล่า  ❀  ไป๋ลั่ว  ❀  ลั่วซาน  ❀  ปัง  ❀  หรงหรง  ❀  เฟย์ล่า  ❀  ไป๋ลั่ว  ❀  ลั่วซาน  ❀  ปัง  ❀  หรงหรง  ❀';

    const day = el('path', { class: 'ck-hand', d: 'M -11 34 L -6 -170 L 0 -298 L 6 -170 L 11 34 Z' });
    const min = el('line', { x1: 0, y1: 50, x2: 0, y2: -440, class: 'ck-min' });
    const bead = el('circle', { cx: 0, cy: -372, r: 11, class: 'ck-bead' });
    el('circle', { r: 30, class: 'ck-moon' });
    el('circle', { r: 9, fill: '#0B0910' });

    let lastIdx = -1;
    function update(first) {
      const t = new Date();
      const s = t.getHours() * 3600 + t.getMinutes() * 60 + t.getSeconds();
      const set = (node, rot, dur, ease) => first || reduce
        ? gsap.set(node, { rotation: rot, svgOrigin: '0 0' })
        : gsap.to(node, { rotation: rot, svgOrigin: '0 0', duration: dur, ease });
      set(bead, (s % 60) * 6, 0.4, 'back.out(3)');
      set(min, (s % 3600) * 0.1, 0.6, 'power2.out');
      set(day, s / 240, 0.6, 'power2.out');
      const idx = Math.floor(((t.getHours() + 1) % 24) / 2);
      if (idx !== lastIdx) { labels.forEach((l, i) => l.classList.toggle('is-now', i === idx)); lastIdx = idx; }
    }
    update(true);
    setInterval(() => update(false), 1000);
    if (!reduce) gsap.to(script, { rotation: -360, svgOrigin: '0 0', duration: 260, repeat: -1, ease: 'none' });
  })();

  /* ---------- custom cursor ---------- */
  if (finePointer && !reduce) {
    html.classList.add('has-cursor');
    const cur = $('.cursor');
    const ring = $('.cursor__ring'), dot = $('.cursor__dot');
    const rx = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3' });
    const ry = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3' });
    addEventListener('pointermove', e => {
      gsap.set(dot, { x: e.clientX, y: e.clientY });
      rx(e.clientX); ry(e.clientY);
    });
    document.addEventListener('pointerover', e => cur.classList.toggle('is-hover', !!e.target.closest('a, button, .tablet')));
  }

  /* ---------- dyes: 紫 purple, 翠 jade, 朱 cinnabar ---------- */
  const THEME_NAMES = { zi: 'สีม่วง', cui: 'สีเขียวหยก', zhu: 'สีแดงชาด' };
  function setTheme(t, announce) {
    if (!THEME_NAMES[t]) t = 'zi';
    html.dataset.theme = t;
    $$('.theme').forEach(b => { b.classList.toggle('is-on', b.dataset.t === t); b.setAttribute('aria-pressed', String(b.dataset.t === t)); });
    store.set('meiyue.theme', t);
    Petals.recolor();
    drawLand();
    if (announce) sysMsg(`ย้อมทั้งหอเป็น<b>${THEME_NAMES[t]}</b>แล้ว`);
  }
  $$('.theme').forEach(b => b.addEventListener('click', () => {
    if (html.dataset.theme === b.dataset.t) return;
    setTheme(b.dataset.t, true);
    Petals.burstFrom(b, 16);
  }));

  let landTimer;
  addEventListener('resize', () => { clearTimeout(landTimer); landTimer = setTimeout(drawLand, 180); });

  /* ============================================================
     INTRO: prologue -> invitation -> title card -> hero
     ============================================================ */
  const prologue = $('#prologue');
  const gateWin = $('#gateWin');
  let skipped = false;
  let gateShown = false;

  const PROLOGUE = [
    'ม้วนบันทึกนี้มีผู้อ่านเพียงคนเดียว',
    'เจ้าของหอไม่เคยรู้ว่าใครจะเป็นผู้เปิด',
    'แต่คืนนี้ ประตูจันทร์ได้เปิดออกแล้ว',
  ];

  async function typeLine(text) {
    const p = document.createElement('p');
    p.className = 'is-typing';
    prologue.append(p);
    for (const g of graphemes(text)) {
      if (skipped) break;
      p.textContent += g;
      if (g.trim()) Sound.tick();
      await wait(g === ' ' ? 240 : 52);
    }
    p.classList.remove('is-typing');
    return p;
  }

  async function runPrologue() {
    if (reduce) { showGate(); return; }
    bars(12, 2);
    await wait(900);
    for (const line of PROLOGUE) {
      if (skipped) return;
      const p = await typeLine(line);
      await wait(900);
      p.classList.add('is-past');
    }
    if (skipped) return;
    await wait(400);
    showGate();
  }

  function showGate() {
    if (gateShown) return;
    gateShown = true;
    bars(0, 0.8);
    gsap.to(prologue, { autoAlpha: 0, duration: 0.6 });
    gsap.to('#skipIntro', { autoAlpha: 0, duration: 0.4 });
    sysOpen(gateWin).add(() => $('#acceptSound').focus({ preventScroll: true }));
  }

  $('#skipIntro').addEventListener('click', () => { skipped = true; showGate(); });

  async function accept(withSound) {
    $$('#gateWin button').forEach(b => (b.disabled = true));
    // the song starts muffled under the title card and opens up when the story begins
    Sound.muffle(true, 0);
    if (withSound) setSound(true);
    await playTitle();
    startStory();
  }
  $('#acceptSound').addEventListener('click', () => accept(true));
  $('#acceptSilent').addEventListener('click', () => accept(false));

  function playTitle() {
    return new Promise(resolve => {
      const tc = $('#titlecard');
      if (reduce) {
        gsap.timeline({ onComplete: resolve })
          .to('#gate', { autoAlpha: 0, duration: 0.4 })
          .set('#gate', { display: 'none' });
        return;
      }
      const spin = gsap.to('.tc__ring', { rotation: 360, duration: 40, repeat: -1, ease: 'none', transformOrigin: '50% 50%' });

      gsap.timeline({ onComplete: resolve })
        .add(() => Sound.close())
        .to(gateWin, { clipPath: 'inset(49.4% -4% 49.4% -4%)', duration: 0.32, ease: 'power3.in' })
        .to(gateWin, { clipPath: 'inset(49.4% 50% 49.4% 50%)', duration: 0.22, ease: 'power3.in' })
        .set(gateWin, { autoAlpha: 0 })
        .add(() => bars(13, 1.4))
        .set(tc, { autoAlpha: 1 })
        .fromTo('.tc__flash', { scaleX: 0, opacity: 1 }, { scaleX: 1, duration: 0.35, ease: 'expo.out' })
        .add(() => Sound.boom())
        .to('.tc__flash', { scaleY: 120, opacity: 0, duration: 0.9, ease: 'expo.out' })
        // ink blooms out from the centre like a drop on wet paper
        .fromTo('.tc__blot', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 2.2, ease: 'expo.out' }, '<')
        .fromTo('.tc__ring', { autoAlpha: 0, scale: 0.7 }, { autoAlpha: 1, scale: 1, duration: 1.6, ease: 'expo.out' }, '<0.2')
        .fromTo('.tc__seal', { autoAlpha: 0, scale: 2.6, rotation: -16 }, { autoAlpha: 1, scale: 1, rotation: -4, duration: 0.42, ease: 'power4.in' }, '<0.4')
        .add(() => { Sound.stamp(); gsap.fromTo('.tc__art', { x: -5 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, .3)' }); })
        .from('.tc__kicker', { autoAlpha: 0, y: 12, duration: 0.9 }, '+=0.1')
        .from('.tc__name .ch', { autoAlpha: 0, y: 46, filter: 'blur(12px)', stagger: 0.09, duration: 1.1, ease: 'expo.out' }, '<0.2')
        .to({}, { duration: 1.1 })
        .add(() => Sound.whoosh())
        .to('.tc__art', { scale: 1.12, filter: 'blur(6px)', duration: 1.2, ease: 'power2.in' })
        .to(tc, { autoAlpha: 0, duration: 1.1, ease: 'power2.inOut' }, '<')
        .to('#gate', { autoAlpha: 0, duration: 1.2, ease: 'power2.inOut' }, '<0.3')
        .set('#gate', { display: 'none' })
        .add(() => spin.kill());
    });
  }

  // nicknames cycle under the name
  const ALIASES = ['ไป๋ลั่ว', 'ลั่วซาน', 'ปัง', 'หรงหรง'];
  let aliasI = 0;
  function cycleAlias() {
    aliasI = (aliasI + 1) % ALIASES.length;
    scramble($('#alias'), ALIASES[aliasI], 0.7);
  }

  function isBirthday() { const n = new Date(); return n.getMonth() === 1 && n.getDate() === 17; }

  /* ---------- birthday countdown (17 February) ---------- */
  function nextBirthday() {
    const now = new Date();
    let b = new Date(now.getFullYear(), 1, 17);
    if (b < new Date(now.getFullYear(), now.getMonth(), now.getDate())) b = new Date(now.getFullYear() + 1, 1, 17);
    return b;
  }
  function tickCountdown() {
    const el = $('#countdown');
    if (isBirthday()) { el.textContent = 'วันนี้! สุขสันต์วันเกิด ♡'; return; }
    const ms = nextBirthday() - new Date();
    const dd = Math.floor(ms / 864e5), hh = Math.floor(ms / 36e5) % 24, mi = Math.floor(ms / 6e4) % 60, ss = Math.floor(ms / 1e3) % 60;
    el.textContent = `อีก ${dd} วัน ${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }
  tickCountdown();
  setInterval(tickCountdown, 1000);

  function startStory() {
    storyStarted = true;
    unlockScroll();
    gsap.to(['#hud', '.thread'], { autoAlpha: 1, duration: 1, delay: 0.6 });

    const tl = gsap.timeline();
    if (!reduce) {
      tl.fromTo('.scene', { scale: 1.18 }, { scale: 1, duration: 3.6, ease: 'power3.out' })
        .fromTo('.scene__dim', { opacity: 1 }, { opacity: 0, duration: 2.6, ease: 'power2.out' }, 0)
        .from('.moongate', { scale: 1.6, duration: 2.8, ease: 'expo.out' }, 0)
        .from('.plaque', { y: -60, autoAlpha: 0, duration: 1.2, ease: 'back.out(1.6)' }, 0.9)
        .from('.lantern', { y: -260, duration: 1.6, stagger: 0.2, ease: 'elastic.out(1, .5)' }, 0.6)
        .from('.branch', { autoAlpha: 0, x: 60, duration: 2, ease: 'power3.out' }, 0.5)
        .add(() => bars(7, 2.2), 0.4)
        .from('.hero__name .ch', { yPercent: 115, stagger: 0.08, duration: 1.3, ease: 'expo.out' }, 0.7)
        .fromTo('.sweep', { xPercent: -120, autoAlpha: 1 }, { xPercent: 360, duration: 1.6, ease: 'power2.inOut' }, 1.6)
        .set('.sweep', { autoAlpha: 0 })
        .from(['.hero__kicker', '.hero__thai', '.hero__line'], { autoAlpha: 0, y: 14, stagger: 0.16, duration: 0.9 }, 1.3)
        .from('.ticker', { yPercent: 100, duration: 0.8, ease: 'power3.out' }, 1.5)
        .from('.hero__scroll', { autoAlpha: 0, duration: 0.8 }, 2.1);
    }
    tl.add(() => Sound.muffle(false, 3), 0.3);
    tl.add(() => sysMsg('ยินดีต้อนรับสู่หอของ<b>เฟย์ล่า</b> ม้วนนี้จัดเป็นความลับระดับสวรรค์... ล้อเล่น เปิดอ่านได้ตามสบาย'), reduce ? 0 : 1.6);
    tl.add(() => addCoins(100, 'ผู้มาเยือนได้รับอีแปะติดตัว'), reduce ? 0.2 : 2.6);
    if (Sound.on) tl.add(announceMusic, reduce ? 0.5 : 3.8);
    if (isBirthday()) tl.add(() => { Petals.burst(innerWidth / 2, innerHeight / 3, 90); sysMsg('วันนี้วันเกิดของ<b>เฟย์ล่า</b>! สุขสันต์วันเกิดนะ ♡', 'gold'); }, '+=0.8');
    const hr = new Date().getHours();
    if (hr === 23 || hr === 0) {
      html.classList.add('zi-hour');
      drawLand();
      tl.add(() => sysMsg('ยามจื่อมาถึงแล้ว ดวงจันทร์เหนือหอเปลี่ยนสี'), '+=1.5');
    }
    setInterval(cycleAlias, 2800);
    startIdleWatch();
  }

  /* ============================================================
     SCROLL STORY
     ============================================================ */

  (function ticker() {
    const items = ['หอเหมยจันทร์เปิดแล้ว', 'ม้วนถัดไป: 卷一 นามของนาง', 'แมวสี่ตัวรออยู่ข้างใน', 'โปรดถอดรองเท้าก่อนเข้าหอ', 'ระวังจะติดใจ ♠', 'กระเทียมห้ามเข้าเด็ดขาด'];
    $('.ticker__track').innerHTML = [...items, ...items].map(t => `<span>${t}</span>`).join('');
  })();

  gsap.to('.thread', { '--prog': 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });

  const rewarded = new Set();
  // the label follows chapter starts only: a pinned section's own trigger can't see its pin length
  const chapters = $$('[data-chapter]');
  const setLabel = i => ($('#hudChapter').textContent = chapters[Math.max(0, i)].dataset.chapter);
  chapters.forEach((sec, i) => {
    ScrollTrigger.create({
      trigger: sec, start: 'top 55%',
      onLeaveBack: () => setLabel(i - 1),
      onEnter: () => {
        setLabel(i);
        const r = sec.dataset.reward;
        if (!storyStarted || !r || rewarded.has(r) || r === '7') return;
        rewarded.add(r);
        addCoins(150, `รางวัลการอ่าน ${sec.dataset.chapter.split(' ')[0]}`);
      },
    });
  });

  // the scene breathes a little while you look at it
  if (!reduce) {
    gsap.to('.land', { scale: 1.04, duration: 24, yoyo: true, repeat: -1, ease: 'sine.inOut', transformOrigin: '60% 45%' });
  }

  const mm = gsap.matchMedia();
  let novelWords = null;

  // Pins add scroll space, so every trigger has to be measured in page order.
  // The triggers are created per feature rather than top to bottom, so rank them here.
  function orderTriggers() {
    const all = ScrollTrigger.getAll();
    const els = [...new Set(all.map(s => s.trigger).filter(Boolean))];
    els.sort((a, b) => a === b ? 0 : (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    // on the same element, the pin goes first so the other triggers include its scroll space
    all.forEach(s => { s.refreshPriority = s.trigger ? -els.indexOf(s.trigger) * 2 + (s.pin ? 1 : 0) : 1; });
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  }

  // how far the gate must grow before its opening covers the whole screen
  const gateScale = () => {
    const g = gateGeometry();
    return Math.hypot(Math.max(g.x, g.W - g.x), Math.max(g.y, innerHeight - g.y)) / g.r * 1.12;
  };

  function setupScroll() {
  mm.add({ desktop: '(min-width: 900px)', mobile: '(max-width: 899px)', motion: '(prefers-reduced-motion: no-preference)' }, (ctx) => {
    const { desktop, motion } = ctx.conditions;
    if (!motion) {
      $$('[data-sys]').forEach(w => gsap.set(w, { autoAlpha: 1 }));
      $$('.stat').forEach(s => s.style.setProperty('--fill', s.querySelector('b').dataset.count));
      $$('.stat b').forEach(b => (b.textContent = b.dataset.count));
      $$('.dish__meter').forEach(m => { const p = getComputedStyle(m).getPropertyValue('--p'); m.style.setProperty('--fill', p); $('b', m).textContent = p.trim() + '%'; });
      $$('.attempts').forEach(b => (b.textContent = (+b.dataset.attempts).toLocaleString('th-TH')));
      orderTriggers();
      return;
    }

    /* hero: walk through the moon gate */
    let gusted = false;
    gsap.timeline({
      scrollTrigger: {
        trigger: '#hero', start: 'top top', end: '+=140%', pin: true, scrub: 0.6, invalidateOnRefresh: true,
        onUpdate: self => {
          if (self.progress > 0.3 && !gusted) { gusted = true; Sound.whoosh(); }
          else if (self.progress < 0.15) gusted = false;
        },
      },
    })
      .to('.hero__copy', { autoAlpha: 0, y: -50, duration: 0.3 }, 0)
      .to(['.ticker', '.hero__scroll'], { autoAlpha: 0, duration: 0.2 }, 0)
      .to(html, { '--bar': () => barH(13), duration: 0.45, ease: 'power2.in' }, 0)
      .to('.moongate', { scale: gateScale, duration: 0.72, ease: 'power2.in' }, 0.04)
      .to('.scene', { scale: 1.6, duration: 1, ease: 'power1.in' }, 0)
      .to(Petals.state, { wind: 1, duration: 0.45, ease: 'power2.in' }, 0.3)
      .to('.scene', { autoAlpha: 0, duration: 0.3 }, 0.7)
      .to(html, { '--bar': '0px', duration: 0.3, ease: 'power2.out' }, 0.7)
      .to(Petals.state, { wind: 0, duration: 0.3, ease: 'power2.out' }, 0.95);

    /* chapter title cards, scrubbed like an opening credit */
    $$('.card').forEach(card => {
      const chars = $$('.card__title .ch', card);
      gsap.timeline({
        scrollTrigger: { trigger: card, start: 'top top', end: '+=90%', pin: true, scrub: 0.6 },
      })
        .fromTo($('.card__glyph', card), { autoAlpha: 0, scale: 0.75, filter: 'blur(24px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 0.7, ease: 'power2.out' }, 0)
        .fromTo($('.card__num', card), { autoAlpha: 0, letterSpacing: '0.9em' }, { autoAlpha: 1, letterSpacing: '0.3em', duration: 0.5 }, 0)
        .fromTo($('.card__rule', card), { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'power2.inOut' }, 0.1)
        .fromTo(chars, { autoAlpha: 0, y: 30, filter: 'blur(14px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', stagger: { each: 0.035, from: 'center' }, duration: 0.45 }, 0.2)
        .fromTo($('.card__line', card), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.35 }, 0.55)
        .to({}, { duration: 0.35 })
        .to($('.card__inner', card), { autoAlpha: 0, scale: 1.08, filter: 'blur(10px)', duration: 0.4, ease: 'power2.in' });
      if (card.classList.contains('card--ink')) {
        ScrollTrigger.create({ trigger: card, start: 'top 40%', onEnter: () => Sound.glitch() });
      }
    });

    /* 卷一: words light up as you read, the clock turns, the name tablets drop in */
    novelWords ||= $$('#names .reveal').flatMap(splitWords);
    gsap.set(novelWords, { opacity: 0.12 });
    gsap.to(novelWords, {
      opacity: 1, stagger: 0.06, ease: 'none',
      scrollTrigger: { trigger: '.novel', start: 'top 75%', end: 'bottom 50%', scrub: 0.4 },
    });
    gsap.fromTo('.ck-outer', { rotation: 18 }, { rotation: -22, svgOrigin: '0 0', ease: 'none', scrollTrigger: { trigger: '#names', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from('.clock', { scale: 0.7, autoAlpha: 0, rotation: -20, duration: 2.4, ease: 'expo.out', scrollTrigger: { trigger: '#names', start: 'top 80%' } });
    gsap.from('.tablet', {
      y: -80, autoAlpha: 0, rotation: () => rand(-12, 12), stagger: 0.1, duration: 1.4, ease: 'elastic.out(1, .45)',
      scrollTrigger: { trigger: '.tablets', start: 'top 88%', once: true, onEnter: () => $$('.tablet span').forEach((s, i) => gsap.delayedCall(0.3 + i * 0.12, () => scramble(s, s.dataset.text || s.textContent, 0.6))) },
    });

    /* 卷二: the record window */
    ScrollTrigger.create({
      trigger: '.sys--record', start: 'top 75%', once: true,
      onEnter: () => {
        sysOpen($('.sys--record')).add(() => {
          $$('.stat').forEach((s, i) => {
            const v = +s.querySelector('b').dataset.count;
            const o = { v: 0 };
            gsap.to(o, {
              v, duration: 1.6, delay: i * 0.12, ease: 'power3.out',
              onUpdate: () => { s.style.setProperty('--fill', o.v); s.querySelector('b').textContent = Math.round(o.v); },
            });
          });
        }, '-=0.3')
          .add(() => sysMsg(isBirthday() ? 'วันนี้คือวันเกิดของเฟย์ล่า คัมภีร์ขออวยพรด้วยคน ♡' : 'บันทึกวันเกิดไว้แล้ว ถ้าลืม คัมภีร์จะเตือนเอง'), '+=0.6')
          .add(() => sysMsg('วิชา<b>ทำให้ติดใจโดยไม่รู้ตัว</b>ถูกคัมภีร์ซ่อนไว้'), '+=1.4');
      },
    });

    /* 卷三: dishes, horizontal on desktop */
    const dishes = $$('.dish');
    if (desktop) {
      const track = $('.fd__track');
      const dist = () => track.scrollWidth - innerWidth;
      const tween = gsap.to(track, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: { trigger: '#food', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.6, invalidateOnRefresh: true },
      });
      dishes.forEach(q => ScrollTrigger.create({ trigger: q, containerAnimation: tween, start: 'left 88%', once: true, onEnter: () => dishOpen(q) }));
    } else {
      dishes.forEach(q => ScrollTrigger.create({ trigger: q, start: 'top 80%', once: true, onEnter: () => dishOpen(q) }));
    }

    /* 卷四: cats step out onto their cushions */
    gsap.from('.cat-wrap', {
      autoAlpha: 0, y: 50, scale: 0.92, stagger: { each: 0.1, from: 'center' }, duration: 1.1, ease: 'expo.out',
      scrollTrigger: { trigger: '.cats', start: 'top 80%' },
    });

    /* 卷五: the sealed nature, read slowly */
    const strokes = $$('.strokes path');
    strokes.forEach(p => { const L = p.getTotalLength(); gsap.set(p, { strokeDasharray: L, strokeDashoffset: L }); });
    const lines = $$('.nl');
    gsap.set(lines, { autoAlpha: 0 });
    let rippled = false;
    const wtl = gsap.timeline({
      scrollTrigger: {
        trigger: '#nature', start: 'top top', end: '+=320%', pin: '.nature__pin', scrub: 0.5,
        onEnter: () => { bars(11); Sound.muffle(true); }, onEnterBack: () => { bars(11); Sound.muffle(true); },
        onLeave: () => { bars(0); Sound.muffle(false); }, onLeaveBack: () => { bars(0); Sound.muffle(false); },
        onUpdate: self => {
          if (self.progress > 0.6 && !rippled) {
            rippled = true;
            Sound.glitch();
            Sound.dropout();
            const pin = $('.nature__pin');
            pin.classList.add('is-ripple');
            gsap.fromTo('.inksplash', { opacity: 0.85, scale: 0.6 }, { opacity: 0, scale: 1.4, duration: 0.9, ease: 'power2.out' });
            setTimeout(() => pin.classList.remove('is-ripple'), 650);
          } else if (self.progress < 0.5) rippled = false;
        },
      },
    });
    lines.slice(0, 4).forEach((l, i) => {
      wtl.fromTo(l, { autoAlpha: 0, y: 20, filter: 'blur(10px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.5 }, i * 1.1)
        .to(l, { autoAlpha: 0, y: -20, filter: 'blur(10px)', duration: 0.4 }, i * 1.1 + 0.8);
    });
    wtl.fromTo('.nature__glyph', { scale: 1.2, rotation: -4 }, { scale: 1, rotation: 0, duration: 4.5, ease: 'none' }, 0)
      .to(strokes, { strokeDashoffset: 0, duration: 0.6, stagger: 0.06, ease: 'power3.out' }, 3.2)
      .to(strokes, { opacity: 0.35, duration: 0.6 }, 4.3)
      .fromTo(lines[4], { autoAlpha: 0, scale: 1.1, filter: 'blur(14px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 0.7 }, 4.4)
      .to({}, { duration: 0.6 });

    /* 卷六: the sealed palace door */
    gsap.from('.palace', { autoAlpha: 0, y: 60, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '#heart', start: 'top 70%' } });
    ScrollTrigger.create({
      trigger: '.sys--heart', start: 'top 78%', once: true,
      onEnter: () => sysOpen($('.sys--heart')).add(() => sayOnce('heart', 'ประตูนี้ผนึกด้วยสิทธิ์สูงสุด แม้แต่คัมภีร์สวรรค์ก็เปิดไม่ได้')),
    });

    /* epilogue: contact window, then the hanging scroll unrolls */
    ScrollTrigger.create({
      trigger: '.sys--contact', start: 'top 78%', once: true,
      onEnter: () => sysOpen($('.sys--contact')).add(() => sayOnce('ports', 'ช่องทางทั้งสามเปิดอยู่ เลือกทางที่สะดวกได้เลย')),
    });
    const half = () => $('.hscroll__paper').offsetHeight / 2;
    let cleared = false;
    gsap.timeline({
      scrollTrigger: {
        trigger: '.ending', start: 'top 85%', end: 'center 55%', scrub: 0.6, invalidateOnRefresh: true,
        onLeave: () => {
          if (cleared) return;
          cleared = true;
          Sound.thud();
          addCoins(300, 'ภารกิจหลัก #1 เปิดม้วนบันทึก <b>สำเร็จ</b>');
          gsap.delayedCall(1.4, () => sysMsg('เจ้าได้รับ<b>ความทรงจำหนึ่งดวง</b>'));
          gsap.delayedCall(3, () => sysMsg('ม้วนบันทึกปิดแล้ว แต่กลิ่นเหมยยังติดอยู่ที่ปลายนิ้วเจ้านะ'));
        },
      },
    })
      .fromTo('.hscroll__paper', { clipPath: 'inset(50% 0% 50% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.inOut' }, 0)
      .fromTo('.hscroll__rod--t', { y: half }, { y: 0, ease: 'power2.inOut' }, 0)
      .fromTo('.hscroll__rod--b', { y: () => -half() }, { y: 0, ease: 'power2.inOut' }, 0)
      .from('.hscroll__inner > *', { autoAlpha: 0, y: 16, stagger: 0.08, duration: 0.3 }, 0.55);

    orderTriggers();
  });
  }

  /* ---------- 卷三 dishes ---------- */
  const PORTS = {
    'กระเทียม': ['ประตูครัว', 'หน้าต่างห้องเครื่อง', 'ชามต้มจืด', 'จานผัด'],
    'ไส้เดือน': ['สวนหลังหอ', 'กระถางเหมย', 'ทางเดินหิน', 'ขอบบ่อบัว'],
  };
  function dishOpen(q) {
    sysOpen(q).from($('.dish__rank', q), { scale: 2.4, autoAlpha: 0, rotation: -12, duration: 0.6, ease: 'back.out(2.5)' }, '-=0.2');
    const meter = $('.dish__meter', q);
    if (meter) {
      const target = +getComputedStyle(meter).getPropertyValue('--p');
      const o = { v: 0 };
      gsap.to(o, { v: target, duration: 1.4, delay: 0.7, ease: 'power2.out', onUpdate: () => { meter.style.setProperty('--fill', o.v); $('b', meter).textContent = Math.round(o.v) + '%'; } });
    }
    const rank = $('.dish__rank', q).dataset.rank;
    if (rank === 'top') gsap.delayedCall(1.2, () => sysMsg('ต้มผักกาดดองถูกตั้งเป็นของประจำหอ ยกออกไม่ได้'));
    if (rank === 'ban') {
      const b = $('.attempts', q);
      const o = { v: 0 };
      gsap.to(o, { v: +b.dataset.attempts, duration: 2, delay: 0.6, ease: 'power3.out', onUpdate: () => (b.textContent = Math.round(o.v).toLocaleString('th-TH')) });
      const name = $('.dish__name', q).textContent;
      if (name === 'กระเทียม') gsap.delayedCall(1.6, () => sayOnce('garlic', 'ตรวจพบ<b>กระเทียม</b>พยายามบุกหออีกแล้ว ขับไล่เรียบร้อย', 'danger'));
      startLog(q, name, b);
    }
  }
  function startLog(q, name, counter) {
    const log = $('.dish__log', q);
    let lines = [];
    const add = () => {
      const t = new Date().toTimeString().slice(0, 8);
      lines.push(`[${t}] <span class="r">ปฏิเสธ</span> ${name} เข้าทาง${pick(PORTS[name])}`);
      lines = lines.slice(-2);
      log.innerHTML = lines.join('<br>');
      counter.dataset.attempts = +counter.dataset.attempts + 1;
      if (!gsap.isTweening(counter)) counter.textContent = (+counter.dataset.attempts).toLocaleString('th-TH');
    };
    gsap.delayedCall(2.8, add);
    let timer = null;
    ScrollTrigger.create({
      trigger: '#food', start: 'top bottom', end: 'bottom top',
      onToggle: s => { clearInterval(timer); if (s.isActive) timer = setInterval(add, 1700 + Math.random() * 500); },
    });
    if (ScrollTrigger.isInViewport('#food')) timer = setInterval(add, 1700 + Math.random() * 500);
  }

  /* ---------- 卷二 favourite colours ---------- */
  $$('.pigment').forEach(p => p.addEventListener('click', () => {
    const c = getComputedStyle(p).getPropertyValue('--c').trim();
    Petals.burstFrom($('i', p), 22, c === '#16131F' ? '#3A3446' : c);
    Sound.note();
    sysMsg(`สี<b>${p.dataset.name}</b> อยู่ในรายการสีที่เฟย์ล่าโปรดปราน`, '', false);
  }));

  /* ---------- 卷四 cats ---------- */
  const CATS = [
    { name: 'เทาเทา', kind: 'ขนขาว ตาฟ้า', fur: '#EEF4F7', line: '#1B1838', ear: '#FF8FC0', eye: '#4C6BFF', mood: 'เงยหน้ามองเจ้า แล้วยื่นคางมาให้เกา', hi: 'เทาเทาชอบให้เกาใต้คางที่สุด' },
    { name: 'ถ้วยฟู', kind: 'ขนสีหมึก ตาหยก', fur: '#1F1A42', line: '#A9B2E0', ear: '#9B5BFF', eye: '#5FE3D0', glow: '0 0 6px #5FE3D0', mood: 'ทำเป็นไม่สน แต่หูหันมาทางเจ้าแล้ว', hi: 'ถ้วยฟูทำเป็นไม่สน แต่หางกระดิกไม่หยุด' },
    // ลูลู่ and ลาล่า are grey mackerel tabbies (แมวสลิด): silver and darker grey
    { name: 'ลูลู่', kind: 'สลิดเงิน ขี้เซา', fur: '#ABA6AF', stripe: '#4A4652', light: '#E6E2E8', line: '#1E1C26', ear: '#FF8FC0', eye: '#F4B63F', sleepy: true, mood: 'หลับอยู่... อย่าเพิ่งปลุกนะ', hi: 'ลูลู่ตื่นแล้ว... แล้วก็หลับต่อ' },
    { name: 'ลาล่า', kind: 'สลิดเทาเข้ม', fur: '#86807F', stripe: '#2E2B30', light: '#DAD3CD', line: '#1E1C26', ear: '#FF8FC0', eye: '#F4B63F', mood: 'จ้องเจ้าไม่วางตา กำลังจดจำหน้าเจ้า', hi: 'ลาล่าจำเจ้าไว้ในความทรงจำแล้ว' },
  ];
  function catSVG(c) {
    const tabby = !!c.stripe;
    return `<svg viewBox="0 0 220 236" aria-hidden="true">
      <g class="c-tail"><path d="M130 176 C 178 178 196 140 172 108" stroke="var(--line)" stroke-width="17" fill="none" stroke-linecap="round"/><path d="M130 176 C 178 178 196 140 172 108" stroke="var(--fur)" stroke-width="11" fill="none" stroke-linecap="round"/>${tabby ? '<path d="M178 150 l9 4 M184 128 l9 0" class="c-stripe" stroke-width="4"/>' : ''}</g>
      <path class="c-cushion" d="M20 196 Q 110 178 200 196 Q 210 210 200 222 Q 110 238 20 222 Q 10 210 20 196 Z"/>
      <path d="M26 206 Q 110 192 194 206" stroke="var(--gold)" stroke-width="1" fill="none" opacity=".6"/>
      <circle class="c-tassel" cx="20" cy="198" r="4"/><circle class="c-tassel" cx="200" cy="198" r="4"/><path d="M20 202 v 18 M200 202 v 18" stroke="var(--gold)" stroke-width="3"/>
      <path class="c-fur" d="M58 202 C 48 152 68 118 110 118 C 152 118 172 152 162 202 Z"/>
      ${tabby ? '<ellipse class="c-light" cx="110" cy="166" rx="22" ry="28"/><path class="c-stripe" d="M66 156 q 12 -2 16 6 M62 176 q 12 -2 16 6 M154 156 q -12 -2 -16 6 M158 176 q -12 -2 -16 6"/>' : ''}
      <path class="c-line" d="M58 202 C 48 152 68 118 110 118 C 152 118 172 152 162 202"/>
      <ellipse class="c-fur" cx="90" cy="202" rx="14" ry="8"/><ellipse class="c-fur" cx="130" cy="202" rx="14" ry="8"/>
      <path class="c-line" d="M76 202 a14 8 0 0 1 28 0 M116 202 a14 8 0 0 1 28 0" stroke-width="2.5"/>
      <g class="c-head">
        <path class="c-fur" d="M56 74 L 64 26 L 98 58 Z"/><path class="c-line" d="M56 74 L 64 26 L 98 58"/><path class="c-ear" d="M66 62 L 69 40 L 86 56 Z"/>
        <path class="c-fur" d="M164 74 L 156 26 L 122 58 Z"/><path class="c-line" d="M164 74 L 156 26 L 122 58"/><path class="c-ear" d="M154 62 L 151 40 L 134 56 Z"/>
        <ellipse class="c-fur" cx="110" cy="86" rx="58" ry="47"/>
        ${tabby ? '<ellipse class="c-light" cx="110" cy="104" rx="22" ry="15"/><path class="c-stripe" d="M110 44 v 15 M97 47 q 4 8 2 14 M123 47 q -4 8 -2 14 M54 88 h 15 M56 99 h 12 M166 88 h -15 M164 99 h -12"/>' : ''}
        <ellipse class="c-line" cx="110" cy="86" rx="58" ry="47"/>
        <g class="c-open${c.glow ? ' c-glow' : ''}">
          <ellipse class="c-eye" cx="88" cy="84" rx="10.5" ry="12"/><ellipse class="c-eye" cx="132" cy="84" rx="10.5" ry="12"/>
          <ellipse class="c-pupil" cx="88" cy="85" rx="3.6" ry="8.5"/><ellipse class="c-pupil" cx="132" cy="85" rx="3.6" ry="8.5"/>
          <circle class="c-shine" cx="91.5" cy="79" r="2.6"/><circle class="c-shine" cx="135.5" cy="79" r="2.6"/>
        </g>
        <g class="c-shut"><path class="c-line" d="M77 87 q 11 8 22 0 M121 87 q 11 8 22 0"/></g>
        <ellipse class="c-blush" cx="73" cy="102" rx="9" ry="5"/><ellipse class="c-blush" cx="147" cy="102" rx="9" ry="5"/>
        <path class="c-nose" d="M104 99 h 12 l -6 6.5 z"/>
        <path class="c-line" d="M110 105 q -4 7 -11 3.5 M110 105 q 4 7 11 3.5" stroke-width="2.2"/>
        <path class="c-line" d="M58 100 l -28 -5 M58 107 l -28 4 M162 100 l 28 -5 M162 107 l 28 4" stroke-width="1.4" opacity=".7"/>
      </g>
      <text class="c-zz" x="168" y="40">z z</text>
    </svg>`;
  }
  const catsBox = $('#catsBox');
  CATS.forEach((c, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'cat-wrap';
    wrap.innerHTML = `
      <button class="cat${c.sleepy ? ' is-sleep' : ''}" type="button" aria-label="ลูบแมวชื่อ${c.name}"
        style="--fur:${c.fur};--line:${c.line};--ear:${c.ear};--eye:${c.eye};${c.glow ? `--glow:${c.glow};` : ''}${c.stripe ? `--stripe:${c.stripe};--light:${c.light};` : ''}--tail-delay:${-i * 0.6}s">${catSVG(c)}</button>
      <span class="cat-wrap__name">${c.name}</span>
      <span class="cat-wrap__kind">${c.kind}</span>`;
    const btn = $('.cat', wrap);
    btn._cat = c;
    catsBox.append(wrap);
  });

  // cats blink now and then (the sleepy one stays asleep)
  if (!reduce) (function blink() {
    gsap.delayedCall(rand(1.4, 3.6), () => {
      const btn = pick($$('.cat:not(.is-sleep)'));
      if (btn) { btn.classList.add('is-blink'); setTimeout(() => btn.classList.remove('is-blink'), 170); }
      blink();
    });
  })();

  const lastMood = new WeakMap();
  $$('.cat').forEach(btn => {
    const speak = () => {
      const now = Date.now();
      if (now - (lastMood.get(btn) || 0) < 4000) return;
      lastMood.set(btn, now);
      sysMsg(`แมวชื่อ<b>${btn._cat.name}</b> ${btn._cat.mood}`, '', false);
      Sound.note();
    };
    btn.addEventListener('mouseenter', speak);
    btn.addEventListener('focus', speak);
  });

  let pets = store.get('meiyue.pets', 0);
  const petLabel = () => ($('#petCount').textContent = pets ? `แมวในหอถูกลูบไปแล้ว ${pets.toLocaleString('th-TH')} ครั้ง` : 'ยังไม่มีใครลูบ');
  petLabel();
  const greeted = new Set();
  const PET_LINES = {
    1: 'แมวตัวนี้มอบสิทธิ์แขกคนโปรดให้เจ้าแล้ว',
    5: 'ระดับความนุ่มนิ่มในหอเพิ่มขึ้น 5%',
    10: 'แมวเริ่มติดเจ้าแล้ว ระวังนะ',
    25: 'เจ้าลูบแมวมากกว่าอ่านม้วนบันทึกเสียอีก',
    50: 'ตรวจพบผู้มาเยือนติดแมวขั้นรุนแรง',
  };
  catsBox.addEventListener('click', e => {
    const cat = e.target.closest('.cat');
    if (!cat) return;
    pets++;
    store.set('meiyue.pets', pets);
    petLabel();
    Sound.purr();
    cat.classList.remove('is-purr'); void cat.offsetWidth; cat.classList.add('is-purr');
    const info = cat._cat;
    if (info.sleepy) {
      // the sleepy one opens its eyes for a moment, then falls back asleep
      cat.classList.remove('is-sleep');
      clearTimeout(cat._nap);
      cat._nap = setTimeout(() => cat.classList.add('is-sleep'), 2200);
    }
    if (!greeted.has(info.name)) { greeted.add(info.name); sysMsg(info.hi, '', false); }
    const r = cat.getBoundingClientRect();
    for (let i = 0; i < 6; i++) {
      const hrt = document.createElement('i');
      hrt.className = 'heart-fx';
      hrt.textContent = pick(['♡', '❀', '♡']);
      document.body.append(hrt);
      gsap.set(hrt, { x: r.left + r.width / 2 + rand(-30, 30), y: r.top + r.height * 0.25 });
      gsap.to(hrt, { y: `-=${rand(60, 120)}`, x: `+=${rand(-40, 40)}`, rotation: rand(-30, 30), autoAlpha: 0, duration: rand(0.9, 1.4), ease: 'power2.out', onComplete: () => hrt.remove() });
    }
    const line = PET_LINES[pets] || (pets > 50 && pets % 50 === 0 ? `ลูบครบ ${pets} ครั้ง แมวทั้งหอเป็นของเจ้าแล้วในทางเทคนิค` : null);
    if (line && pets > 1) sysMsg(line);
  });

  $('#feedBtn').addEventListener('click', e => {
    if (coins < 100) {
      sysMsg('อีแปะไม่พอ อ่านต่ออีกสักม้วนแล้วค่อยกลับมา', 'danger');
      gsap.fromTo(e.currentTarget, { x: -6 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, .3)' });
      return;
    }
    coins -= 100; fed += 1;
    store.set('meiyue.coins', coins); store.set('meiyue.fed', fed);
    renderCoins();
    Sound.coin();
    coinBurst(e.currentTarget);
    sysMsg('เจ้าซื้อ<b>ปลาแห้ง 1 ชิ้น</b>ให้แมวในหอ', 'gold', false);
    const cat = pick($$('.cat'));
    gsap.delayedCall(1.3, () => {
      sysMsg(`แมวชื่อ<b>${cat._cat.name}</b> พอใจกับปลาแห้งของเจ้ามาก`);
      cat.classList.remove('is-purr'); void cat.offsetWidth; cat.classList.add('is-purr');
    });
  });

  function coinBurst(from) {
    const r = from.getBoundingClientRect();
    const target = $('#fedCount').getBoundingClientRect();
    for (let i = 0; i < 12; i++) {
      const c = document.createElement('i');
      c.className = 'coin coin-fx';
      document.body.append(c);
      const sx = r.left + r.width / 2, sy = r.top + r.height / 2;
      gsap.set(c, { x: sx, y: sy });
      gsap.timeline({ onComplete: () => c.remove() })
        .to(c, { x: sx + (Math.random() - 0.5) * 160, y: sy - 40 - Math.random() * 90, duration: 0.45, ease: 'power2.out' })
        .to(c, { x: target.left + target.width / 2, y: target.top + target.height / 2, scale: 0.4, duration: 0.55, ease: 'power3.in', delay: i * 0.03 });
    }
  }

  /* ---------- 卷六 the heart's petition ---------- */
  let denied = 0;
  const DENY_LINES = [
    'ฎีกาถูกตีกลับ ♡ เจ้าของหอปฏิเสธคำขอ',
    'ไม่ต้องเข้าหา ไม่ต้องการ ข้อความนี้ชัดเจนพอไหม',
    'คัมภีร์บันทึกความพยายามของเจ้าไว้แล้ว (น่าสงสาร)',
    'ยื่นกี่ฉบับก็ไม่ได้หรอก ผนึกนี้ไม่มีกุญแจ',
    'คัมภีร์คำนวณโอกาสสำเร็จแล้ว ได้ 0.00%',
    'ยื่นฎีกาซ้ำเกินกำหนด หอส่งกลีบเหมยกลับไปแทน',
  ];
  // Feyla's own words, shown on the petition in random order (never the same line twice in a row)
  const REPLIES = [
    'อย่ามายุ่ง ฉันไม่ได้สนใจ',
    'เธอดีไม่พอสำหรับฉันหรอก',
    'อย่ามาเสนอหน้าให้รำคาญ',
    'ฉันไม่ชอบของที่ไม่ได้เลือกเอง',
    'เลิกเพ้อเจ้อเถอะ ฉันไม่มีวันชอบเธอ',
    'ช่วยเอาความมั่นใจกลับไปด้วย ฉันไม่ได้ขอ',
    'อย่ามาใกล้ ฉันรังเกียจ',
    'ตื๊อไปก็เท่านั้น ฉันไม่เอา',
    'ฉันเมินขนาดนี้ ยังไม่รู้ตัวอีกเหรอ',
  ];
  let replyBag = [];
  let lastReply = '';
  function nextReply() {
    if (!replyBag.length) {
      replyBag = REPLIES.slice().sort(() => Math.random() - 0.5);
      if (replyBag[0] === lastReply) replyBag.push(replyBag.shift());
    }
    lastReply = replyBag.shift();
    return lastReply;
  }
  const stamp = $('#stamp');
  gsap.set(stamp, { rotation: -14 });
  $('#requestBtn').addEventListener('click', e => {
    denied++;
    Sound.dropout(350);
    Petals.burstFrom(e.currentTarget, 18);
    $('#denyCount').textContent = `ฎีกาที่ถูกตีกลับ: ${denied.toLocaleString('th-TH')} ฉบับ`;
    scramble($('#lockReply'), nextReply(), 0.5);
    gsap.timeline()
      .set(stamp, { opacity: 0 })
      .fromTo(stamp, { scale: 2.6, opacity: 0, rotation: rand(-30, -18) }, { scale: 1, opacity: 0.92, rotation: rand(-16, -8), duration: reduce ? 0 : 0.3, ease: 'power4.in', delay: 0.35 })
      .add(() => {
        Sound.stamp();
        gsap.fromTo('#petition', { y: 3 }, { y: 0, duration: 0.4, ease: 'elastic.out(1, .3)' });
        gsap.fromTo('.palace__doors', { x: -6 }, { x: 0, duration: 0.6, ease: 'elastic.out(1, .25)' });
      });
    // the heavenly book chimes in now and then, so the two voices don't talk over each other
    if (denied === 1 || denied % 3 === 0) sysMsg(DENY_LINES[Math.floor(denied / 3) % DENY_LINES.length], 'danger');
  });

  /* ---------- channels + ending ---------- */
  $$('.channel').forEach(p => {
    p.addEventListener('mouseenter', () => Sound.note());
    p.addEventListener('click', () => sysMsg(`กำลังเปิด <b>${$('.channel__k', p).textContent}</b> ในแท็บใหม่`, '', false));
  });
  $$('.tablet span').forEach(s => s.addEventListener('mouseenter', () => { scramble(s, s.dataset.text || s.textContent, 0.5); Sound.note(); }));

  $('#rereadBtn').addEventListener('click', () => {
    Petals.burst(innerWidth / 2, innerHeight - 80, 40);
    scrollToY(0);
  });

  /* ---------- easter eggs ---------- */
  let idleTimer, idleSaid = false;
  function startIdleWatch() {
    const reset = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (idleSaid) return;
        idleSaid = true;
        sysMsg('ยังอยู่ไหม? จากการคำนวณ เจ้าน่าจะติดใจแล้วล่ะ');
      }, 42000);
    };
    ['pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev => addEventListener(ev, () => { idleSaid = false; reset(); }, { passive: true }));
    reset();
  }

  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let kpos = 0;
  addEventListener('keydown', e => {
    kpos = e.key.toLowerCase() === KONAMI[kpos].toLowerCase() ? kpos + 1 : (e.key === 'ArrowUp' ? 1 : 0);
    if (kpos === KONAMI.length) {
      kpos = 0;
      html.classList.add('ink-flood');
      Sound.glitch();
      Sound.dropout(700);
      gsap.fromTo('.inksplash', { opacity: 1, scale: 0.4 }, { opacity: 0, scale: 1.6, duration: 1.2, ease: 'power2.out' });
      Petals.burst(innerWidth / 2, innerHeight / 2, 80);
      sysMsg('สิทธิ์ผู้ดูแลหอ? ไม่มีให้หรอก ♡', 'danger', false);
      setTimeout(() => html.classList.remove('ink-flood'), 1100);
    }
  });

  console.log('%c「 天书 」%c ผู้มาเยือนที่แอบเปิด console... เจ้านี่อยากรู้อยากเห็นจริง ๆ\nลอง ↑ ↑ ↓ ↓ ← → ← → B A ดูสิ',
    'color:#F0D79A;font-weight:bold;font-size:13px', 'color:#B48CFF;font-size:13px');

  /* ---------- go ---------- */
  setTheme(store.get('meiyue.theme', 'zi'), false);
  setupScroll();
  lockScroll();
  scrollTo(0, 0);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  document.fonts?.ready.then(() => { ScrollTrigger.refresh(); drawLand(); });
  runPrologue();
})();
