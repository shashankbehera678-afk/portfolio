/* 3D room intro loader (replaces the golden ball intro).
 * Plays intro3d/ full screen over the portfolio, then hands over to the page
 * through the portfolio's golden wave.
 * - One-time: after it has played (or been skipped) once in this browser it
 *   never plays again. ?intro=1 plays it again, ?intro=0 never plays it.
 * - Skip Intro button (Esc also skips). Sound button + volume slider.
 * - Sound follows the portfolio's click-sound setting (sb-sound-v2). Browsers only
 *   allow sound after the visitor taps, so a "Tap for sound" hint shows until then.
 * - Reduced motion or 3D failing to start: the page shows at once.
 * All intro sounds are made in code with Web Audio: no audio files.
 */
(function () {
  'use strict';
  var root = document.documentElement;
  var KEY = 'sb-intro3d-seen';
  function dropCover() { root.classList.remove('intro-on'); }
  var qs = location.search;
  var force = /[?&]intro=1/.test(qs), never = /[?&]intro=0/.test(qs);
  var seen = false;
  try { seen = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function unlockScroll() { root.classList.remove('i3d-lock'); }
  if (never || (!force && (seen || reduce))) { dropCover(); unlockScroll(); return; }
  function markSeen() { try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  var day = root.dataset.theme === 'light';

  // ============ sound ============
  var soundOn = true, vol = 0.8;
  try {
    var sv = localStorage.getItem('sb-sound-v2'); if (sv) soundOn = sv === 'on';
    var vv = parseFloat(localStorage.getItem('sb-intro-vol')); if (vv >= 0 && vv <= 1) vol = vv;
  } catch (e) {}
  var AC = window.AudioContext || window.webkitAudioContext;
  var ac = null, master = null, dry = null, wet = null, noiseBuf = null, brownBuf = null, amb = null, hum = null;
  function audio() {
    if (!AC) return null;
    if (ac) return ac;
    ac = new AC();
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    master = ac.createGain(); master.gain.value = soundOn ? vol : 0;
    master.connect(comp); comp.connect(ac.destination);
    dry = ac.createGain(); dry.connect(master);
    // small-room reverb from a generated impulse
    var len = (ac.sampleRate * 0.9) | 0, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = ir.getChannelData(ch);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    var conv = ac.createConvolver(); conv.buffer = ir;
    wet = ac.createGain(); wet.gain.value = 0.22;
    wet.connect(conv); conv.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    var nd = noiseBuf.getChannelData(0);
    for (var j = 0; j < nd.length; j++) nd[j] = Math.random() * 2 - 1;
    brownBuf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
    var bd = brownBuf.getChannelData(0), last = 0;
    for (var k = 0; k < bd.length; k++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[k] = last * 3.5; }
    return ac;
  }
  function live() { return ac && ac.state === 'running' && soundOn; }
  function out(node, reverb) { node.connect(dry); if (reverb) { var s = ac.createGain(); s.gain.value = reverb; node.connect(s); s.connect(wet); } }
  // filtered noise burst
  function noise(at, dur, o) {
    var src = ac.createBufferSource(); src.buffer = noiseBuf;
    src.playbackRate.value = o.rate || 1;
    var f = ac.createBiquadFilter(); f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, at); f.Q.value = o.q == null ? 1 : o.q;
    if (o.fEnd) f.frequency.exponentialRampToValueAtTime(o.fEnd, at + dur);
    var g = ac.createGain(), a = o.attack || 0.003;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), at + a);
    if (o.hold) g.gain.setValueAtTime(Math.max(0.0002, o.gain), at + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); out(g, o.verb);
    src.start(at, Math.random() * 1.5); src.stop(at + dur + 0.05);
    return g;
  }
  function tone(at, freq, dur, o) {
    var osc = ac.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (o.fEnd) osc.frequency.exponentialRampToValueAtTime(o.fEnd, at + dur);
    var g = ac.createGain(), a = o.attack || 0.004;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    var last = g;
    if (o.lp) { var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); last = f; }
    osc.connect(g); out(last, o.verb);
    osc.start(at); osc.stop(at + dur + 0.05);
  }
  var R = function (a, b) { return a + Math.random() * (b - a); };
  var SFX = {
    ambience: function (t) {
      if (amb) return;
      var src = ac.createBufferSource(); src.buffer = brownBuf; src.loop = true;
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
      var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 1.6);
      src.connect(f); f.connect(g); g.connect(dry); src.start(t);
      amb = { src: src, g: g };
    },
    step: function (t, p) {
      var g = (p && p.g) || 1;
      noise(t, 0.08, { type: 'lowpass', f: R(700, 1000), q: 0.7, gain: 0.5 * g, verb: 0.3 });
      tone(t, R(70, 85), 0.1, { fEnd: 48, gain: 0.32 * g });
      noise(t + R(0.05, 0.07), 0.045, { type: 'bandpass', f: R(1600, 2200), q: 1.2, gain: 0.1 * g, verb: 0.2 });
    },
    grab: function (t) {
      noise(t, 0.035, { type: 'bandpass', f: 2600, q: 4, gain: 0.22, verb: 0.2 });
      tone(t, 880, 0.03, { type: 'triangle', gain: 0.04 });
    },
    chairRoll: function (t, p) {
      var dur = (p && p.dur) || 0.8, g = (p && p.g) || 1;
      // casters: rattling mid noise + low rumble
      var n = noise(t, dur, { type: 'bandpass', f: 520, q: 0.9, gain: 0.28 * g, attack: 0.1, hold: dur * 0.55, verb: 0.25 });
      noise(t, dur, { type: 'lowpass', f: 160, q: 0.7, gain: 0.35 * g, attack: 0.12, hold: dur * 0.5 });
      var lfo = ac.createOscillator(); lfo.type = 'square'; lfo.frequency.value = R(24, 32);
      var lg = ac.createGain(); lg.gain.value = 0.35 * g * 0.28;
      lfo.connect(lg); lg.connect(n.gain); lfo.start(t); lfo.stop(t + dur);
      for (var i = 0; i < 4; i++) noise(t + R(0.05, dur * 0.9), 0.02, { type: 'bandpass', f: R(2200, 3600), q: 5, gain: 0.05 * g });
    },
    release: function (t) { noise(t, 0.025, { type: 'bandpass', f: 2000, q: 3, gain: 0.1 }); },
    sit: function (t) {
      noise(t, 0.38, { type: 'lowpass', f: 420, q: 0.6, gain: 0.55, attack: 0.02, verb: 0.3 });           // cushion
      tone(t, 95, 0.25, { fEnd: 60, gain: 0.25 });
      noise(t + 0.05, 0.55, { type: 'highpass', f: 5200, q: 0.5, gain: 0.05, attack: 0.06 });                // gas lift
      tone(t + 0.12, 170, 0.32, { type: 'sawtooth', fEnd: 120, gain: 0.025, lp: 900, attack: 0.05 });          // creak
    },
    cordClick: function (t) {
      noise(t, 0.014, { type: 'highpass', f: 3000, q: 0.7, gain: 0.55, verb: 0.35 });
      tone(t, 2300, 0.012, { type: 'square', gain: 0.06 });
      tone(t + 0.004, 3300, 0.18, { gain: 0.02, verb: 0.4 });
    },
    light: function (t) {
      tone(t, 110, 1.8, { gain: 0.05, attack: 0.25, verb: 0.5 });
      tone(t, 165, 1.6, { gain: 0.035, attack: 0.3, verb: 0.5 });
      tone(t + 0.02, 1760, 0.5, { gain: 0.015, verb: 0.6 });
      if (!hum) {
        var o = ac.createOscillator(); o.frequency.value = 120;
        var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.006, t + 0.6);
        o.connect(g); g.connect(dry); o.start(t); hum = { o: o, g: g };
      }
    },
    cordBack: function (t) {
      noise(t, 0.012, { type: 'highpass', f: 2800, q: 0.7, gain: 0.32, verb: 0.3 });
      for (var i = 0; i < 4; i++) noise(t + 0.06 + i * R(0.05, 0.08), 0.012, { type: 'bandpass', f: R(3000, 4200), q: 6, gain: 0.05 / (i + 1) });
    },
    key: function (t, p) {
      var space = p && p.space;
      noise(t, 0.02, { type: 'bandpass', f: space ? 1500 : R(3200, 4800), q: 2, gain: (space ? 0.14 : 0.12) * R(0.7, 1.15), verb: 0.12 });
      tone(t, space ? 150 : R(200, 270), 0.035, { type: 'triangle', gain: space ? 0.06 : 0.035 });
    },
    monitor: function (t) {
      [[784, 0], [1175, 0.07], [1568, 0.14]].forEach(function (n) { tone(t + n[1], n[0], 1.5, { gain: 0.045, attack: 0.02, verb: 0.6 }); });
      tone(t, 9000, 0.9, { gain: 0.003 });
    },
    whoosh: function (t, p) {
      var dur = (p && p.dur) || 1.6;
      noise(t, dur, { type: 'bandpass', f: 260, fEnd: 2600, q: 1.1, gain: 0.32, attack: dur * 0.75, verb: 0.5 });
      for (var i = 0; i < 12; i++) tone(t + R(dur * 0.2, dur), R(1400, 4200), R(0.3, 0.7), { gain: 0.012, verb: 0.7 });
    },
    shimmer: function (t) {
      noise(t, 0.9, { type: 'bandpass', f: 3200, fEnd: 6400, q: 2, gain: 0.05, attack: 0.25, verb: 0.6 });
      for (var i = 0; i < 9; i++) tone(t + R(0, 0.7), R(1500, 4600), R(0.25, 0.6), { gain: 0.012, verb: 0.7 });
      tone(t, 440, 1.2, { gain: 0.025, attack: 0.2, verb: 0.6 });
    },
    reveal: function (t) {
      [220, 330, 440, 660].forEach(function (f, i) { tone(t + i * 0.03, f, 2.2, { gain: 0.03, attack: 0.08, verb: 0.6 }); });
      for (var i = 0; i < 10; i++) tone(t + R(0, 0.9), R(1800, 5200), R(0.2, 0.5), { gain: 0.01, verb: 0.7 });
    }
  };
  function play(name, p) {
    if (!live() || !SFX[name]) return;
    try { SFX[name](ac.currentTime + 0.005, p); } catch (e) {}
  }
  function fadeOutAll(sec) {
    if (!ac) return;
    var t = ac.currentTime;
    [amb, hum].forEach(function (n) {
      if (!n) return;
      n.g.gain.cancelScheduledValues(t);
      n.g.gain.setValueAtTime(Math.max(0.0001, n.g.gain.value), t);
      n.g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
      (n.src || n.o).stop(t + sec + 0.1);
    });
    amb = hum = null;
  }

  // ============ overlay + controls ============
  var css = document.createElement('style');
  css.textContent =
    '.i3d{position:fixed;inset:0;z-index:100;background:#000;transition:opacity .8s ease}' +
    '.i3d iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;pointer-events:none}' +
    '.i3d.out{opacity:0;pointer-events:none}.i3d.out .i3d-ui,.i3d.out .i3d-hint{opacity:0}' +
    '.i3d-ui{position:absolute;right:22px;bottom:20px;z-index:2;display:flex;gap:8px;align-items:center;opacity:0;transition:opacity .6s ease}' +
    '.i3d-ui.show{opacity:1}' +
    '.i3d-ui button,.i3d-vol{font:600 12px/1 system-ui,sans-serif;letter-spacing:.14em;color:#d8efe4;background:rgba(10,18,14,.55);' +
    'border:1px solid rgba(120,255,190,.28);border-radius:999px;cursor:pointer;backdrop-filter:blur(8px);transition:background .2s}' +
    '.i3d-ui button{padding:11px 18px}.i3d-ui button:hover{background:rgba(25,255,122,.18)}' +
    '.i3d-ui .i3d-snd{width:38px;height:36px;padding:0;display:grid;place-items:center}' +
    '.i3d-snd svg{width:17px;height:17px}.i3d-snd .off{display:none}.i3d-snd.muted .on{display:none}.i3d-snd.muted .off{display:block}' +
    '.i3d-vol{display:flex;align-items:center;padding:0 12px;height:36px}' +
    '.i3d-vol input{width:78px;accent-color:#19ff7a;cursor:pointer}' +
    '.i3d-hint{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);z-index:2;font:500 12px/1 system-ui,sans-serif;letter-spacing:.16em;' +
    'color:#cfe9dc;background:rgba(10,18,14,.5);border:1px solid rgba(120,255,190,.22);border-radius:999px;padding:10px 16px;' +
    'backdrop-filter:blur(8px);opacity:0;transition:opacity .6s ease;pointer-events:none;animation:i3dPulse 2.4s ease-in-out infinite}' +
    '.i3d-hint.show{opacity:1}@keyframes i3dPulse{50%{border-color:rgba(120,255,190,.5)}}' +
    '.i3d-wave{position:fixed;inset:0;width:100%;height:100%;z-index:101;pointer-events:none}';
  // phones: just the sound icon and Skip, clear of the browser toolbar and the home bar
  css.textContent +=
    '@media (max-width:600px){.i3d-ui{right:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));gap:8px}' +
    '.i3d-vol{display:none!important}.i3d-ui button{padding:10px 14px;font-size:11px;letter-spacing:.12em}' +
    '.i3d-ui .i3d-snd{width:36px;height:34px}.i3d-hint{bottom:calc(68px + env(safe-area-inset-bottom,0px));white-space:nowrap}}';
  document.head.appendChild(css);

  var wrap = document.createElement('div');
  wrap.className = 'i3d';
  var frame = document.createElement('iframe');
  var small = Math.min(innerWidth, innerHeight) < 500;
  frame.src = 'intro3d/?v=20261225e&ui=0&theme=' + (day ? 'light' : 'dark') + (small ? '&quality=low' : '');
  frame.setAttribute('title', 'Intro animation');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  var ui = document.createElement('div'); ui.className = 'i3d-ui';
  ui.innerHTML =
    '<button type="button" class="i3d-snd" aria-label="Mute intro sound">' +
    '<svg class="on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>' +
    '<svg class="off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg></button>' +
    '<label class="i3d-vol" aria-label="Intro volume"><input type="range" min="0" max="1" step="0.05"></label>' +
    '<button type="button" class="i3d-skip">SKIP INTRO</button>';
  var hint = document.createElement('div'); hint.className = 'i3d-hint'; hint.textContent = 'TAP ANYWHERE FOR SOUND';
  wrap.appendChild(frame); wrap.appendChild(ui); wrap.appendChild(hint);
  document.body.appendChild(wrap);
  var sndBtn = ui.querySelector('.i3d-snd'), range = ui.querySelector('input'), skip = ui.querySelector('.i3d-skip');
  range.value = String(vol);

  function paint() {
    sndBtn.classList.toggle('muted', !soundOn);
    sndBtn.setAttribute('aria-label', soundOn ? 'Mute intro sound' : 'Turn intro sound on');
    hint.classList.toggle('show', soundOn && (!ac || ac.state !== 'running') && !finished);
  }
  function setMaster() {
    if (!master) return;
    var t = ac.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(soundOn ? vol : 0, t, 0.05);
  }
  function unlock() {
    if (!soundOn) return;
    audio();
    if (ac && ac.state !== 'running') ac.resume().then(function () { if (started) play('ambience'); paint(); });
  }
  sndBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    soundOn = !soundOn;
    try { localStorage.setItem('sb-sound-v2', soundOn ? 'on' : 'off'); } catch (err) {}
    if (soundOn) unlock();
    setMaster(); paint();
    if (soundOn && live() && started) play('ambience');
  });
  range.addEventListener('input', function () {
    vol = parseFloat(range.value);
    try { localStorage.setItem('sb-intro-vol', String(vol)); } catch (err) {}
    if (vol > 0 && !soundOn) { soundOn = true; try { localStorage.setItem('sb-sound-v2', 'on'); } catch (err) {} unlock(); }
    setMaster(); paint();
  });
  ui.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  wrap.addEventListener('pointerdown', unlock);
  // sound is on by default: try to start at once (works where the browser allows autoplay for this site),
  // otherwise it starts on the visitor's first tap, click or key press anywhere on the page
  ['pointerdown', 'touchend', 'mousedown', 'click'].forEach(function (ev) { addEventListener(ev, unlock, { capture: true, passive: true }); });
  if (soundOn) {
    audio();
    if (ac && ac.state !== 'running') ac.resume().then(function () { if (started) play('ambience'); paint(); }).catch(function () {});
    if (ac) ac.onstatechange = function () { if (ac.state === 'running' && started && soundOn) play('ambience'); paint(); };
  }

  // ============ finish: hand over through the golden wave ============
  var finished = false, started = false;
  function finish(skipped, waveT, timedOut) {
    if (finished) return;
    finished = true;
    if (!timedOut) markSeen();             // a load that timed out gets another try next visit
    dropCover(); unlockScroll(); paint();
    removeEventListener('keydown', onKey);
    fadeOutAll(skipped ? 0.4 : 1.6);
    if (!skipped && window.GoldField) {
      play('reveal');
      waveReveal(waveT || 0);                 // covers the screen at once, so the 3D can go
      wrap.style.transition = 'none'; wrap.classList.add('out');
    } else wrap.classList.add('out');
    setTimeout(function () { wrap.remove(); css.remove(); }, 2600);
  }
  // hand-over: the screen's wave now fills the view; draw the same wave on the page's
  // background colour, then open it from the centre outward to reveal the real page
  function waveReveal(t0) {
    var cv = document.createElement('canvas'); cv.className = 'i3d-wave';
    document.body.appendChild(cv);
    var g = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 1.5);
    var W = innerWidth, H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var light = root.dataset.theme === 'light', bg = light ? '#eef1ee' : '#070b09';
    var start = performance.now(), DUR = 1.9, diag = Math.hypot(W, H) / 2;
    function paint(e) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      GoldField.draw(g, { t: t0 + e, w: W, h: H, alpha: 1.7 * (1 - Math.max(0, (e - 1.2) / 0.7)), lw: 1.2, day: light });
      var k = Math.max(0, (e - 0.12) / 1.35), r = diag * 1.2 * k * k * (3 - 2 * k);
      if (r > 1) {
        g.save(); g.globalCompositeOperation = 'destination-out';
        var rg = g.createRadialGradient(W / 2, H / 2, r * 0.6, W / 2, H / 2, r);
        rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg; g.fillRect(0, 0, W, H);
        g.beginPath(); g.arc(W / 2, H / 2, r * 0.6, 0, 6.283); g.fillStyle = '#000'; g.fill();
        g.restore();
      }
    }
    paint(0);
    (function frameW(now) {
      var e = (now - start) / 1000;
      if (e > DUR) { cv.remove(); return; }
      paint(e);
      requestAnimationFrame(frameW);
    })(start);
  }
  function onKey(e) { if (e.key === 'Escape') finish(true); else unlock(); }
  addEventListener('keydown', onKey);
  skip.addEventListener('click', function (e) { e.stopPropagation(); finish(true); });

  // load the shared wave drawing used for the hand-over
  var gs = document.createElement('script'); gs.src = 'gold-field.js?v=20261224g'; document.head.appendChild(gs);

  // if the 3D scene has not started within 20 s (slow connection, no WebGL, CDN blocked...), show the page
  var startTimer = setTimeout(function () { finish(true, 0, true); }, 20000);
  addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || finished) return;
    var d = e.data;
    if (d.type === 'intro3d-ready') {
      clearTimeout(startTimer);
      started = true;
      dropCover();
      ui.classList.add('show'); paint();
      play('ambience');
      setTimeout(function () { finish(true); }, 45000);       // safety net only (the intro ends itself at ~16 s)
    } else if (d.type === 'intro3d-sfx') play(d.name, d.p);
    else if (d.type === 'intro3d-done') finish(false, d.waveT);
    else if (d.type === 'intro3d-fail') finish(true, 0, true);      // 3D dropped by the browser: show the page, retry next visit
  });
})();
