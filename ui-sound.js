/*
 * ui-sound.js — soft click sounds for the portfolio, made in code (Web Audio, no files).
 *
 *   tick   links, menu, filter chips, small buttons
 *   open   opening a project or the resume (two rising notes)
 *   close  closing a project or the resume (two falling notes)
 *   press  main green buttons (Get in touch, Explore my work)
 *
 * The visitor can turn sound off with the button in the top bar; the choice is remembered.
 * Change the feel below. To add a sound to any element, give it data-sound="tick|open|close|press".
 */
(function () {
  'use strict';
  var SETTINGS = {
    volume: 0.5,        // 0–1, overall loudness
    defaultOn: true,    // sound on for first-time visitors
    storageKey: 'sb-sound-v2'
  };

  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  var on = SETTINGS.defaultOn;
  try { var saved = localStorage.getItem(SETTINGS.storageKey); if (saved) on = saved === 'on'; } catch (e) {}

  var ac = null, out = null;
  function ctx() {
    if (!ac) {
      ac = new AC();
      out = ac.createGain(); out.gain.value = SETTINGS.volume;
      var comp = ac.createDynamicsCompressor();
      out.connect(comp); comp.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function note(type, f0, f1, t, attack, peak, decay) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + attack + decay + 0.03);
  }

  var SOUNDS = {
    tick: function (t) {                       // short glassy tap
      note('sine', 1500, 1100, t, 0.002, 0.16, 0.05);
      note('triangle', 3000, 0, t, 0.001, 0.03, 0.025);
    },
    press: function (t) {                      // fuller tap with a small lift
      note('sine', 700, 520, t, 0.003, 0.22, 0.09);
      note('sine', 1400, 0, t + 0.04, 0.005, 0.08, 0.18);
    },
    open: function (t) {                       // C6 → G6, airy
      note('sine', 1046.5, 0, t, 0.006, 0.12, 0.22);
      note('sine', 1568, 0, t + 0.07, 0.006, 0.1, 0.35);
    },
    close: function (t) {                      // G6 → C6
      note('sine', 1568, 0, t, 0.006, 0.09, 0.16);
      note('sine', 1046.5, 0, t + 0.06, 0.006, 0.09, 0.25);
    }
  };
  function play(name) {
    if (!on || !SOUNDS[name]) return;
    var c = ctx();
    SOUNDS[name](c.currentTime + 0.005);
  }

  // which sound belongs to what was clicked
  function soundFor(target) {
    if (target.closest('.intro-overlay, .sound-toggle')) return null;
    var tagged = target.closest('[data-sound]');
    if (tagged) return tagged.getAttribute('data-sound');
    if (target.id === 'modal' || target.id === 'resume-modal') return 'close';   // click on the dark backdrop
    var el = target.closest('a, button, [role="button"], .project, .filter, summary, label');
    if (!el) return null;
    if (el.matches('.close, #close, #resume-close, [aria-label^="Close"]')) return 'close';
    if (el.matches('.project, #resume-open')) return 'open';
    if (el.matches('.contact-btn, .hire, .round-link, .resume-dl')) return 'press';
    return 'tick';
  }
  document.addEventListener('click', function (e) {
    var s = soundFor(e.target);
    if (s) play(s);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.querySelector('.modal.open, .resume-modal.open')) play('close');
  }, true);

  // on/off button in the top bar
  var btn = document.querySelector('.sound-toggle');
  function paint() {
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Turn click sounds off' : 'Turn click sounds on');
  }
  if (btn) {
    paint();
    btn.addEventListener('click', function () {
      on = !on;
      try { localStorage.setItem(SETTINGS.storageKey, on ? 'on' : 'off'); } catch (e) {}
      paint();
      if (on) play('open');
    });
  }
  window.UISound = { play: play, sounds: SOUNDS, settings: SETTINGS, isOn: function () { return on; } };
})();
