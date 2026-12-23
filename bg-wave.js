/* Cursor-revealed golden wave field: background animation.
 *
 * A procedural field of flowing golden strands covers the whole page, but
 * only a soft lens around the cursor shows it. The field keeps moving with
 * time, so it flows on while the cursor rests, and it scrolls a little
 * slower than the page (parallax) so different regions appear as you move.
 *
 * - Fixed canvas, pointer-events: none, behind every section (z-index -1).
 * - Only the strands inside the lens are computed each frame, so the cost
 *   stays small at any screen size.
 * - Cursor speed bends the strands near the lens.
 * - Fades out when the cursor leaves the page; on touch it follows the
 *   finger and fades shortly after release.
 * - Respects prefers-reduced-motion (slower flow, no velocity bend).
 * window.GoldWave.destroy() removes it.
 */
(function () {
  'use strict';

  var GOLD = '214,166,75';           // #D6A64B
  var GOLD_DAY = '170,120,34';       // deeper gold for the day theme
  var R = 250;                      // lens radius in CSS px
  var STEP = 9;                     // spacing of points along a strand
  var PARALLAX = 0.35;              // field scrolls at 35% of page speed
  var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Wave families: each is a bundle of parallel strands at its own angle,
  // spacing and wave shape. A slow region field decides where each family
  // shows, so different parts of the page have different geometry.
  var FAM = [
    { ang: -0.38, sp: 24, a1: 42, f1: 0.0040, s1: 0.32, a2: 13, f2: 0.0110, s2: -0.55, fan: 0.40, rx: 0.0011, ry: 0.0007, ph: 0.0 },
    { ang: 0.62,  sp: 21, a1: 58, f1: 0.0029, s1: -0.24, a2: 10, f2: 0.0140, s2: 0.75, fan: 0.55, rx: -0.0008, ry: 0.0011, ph: 2.1 },
    { ang: 1.32,  sp: 29, a1: 30, f1: 0.0058, s1: 0.42, a2: 17, f2: 0.0090, s2: -0.38, fan: 0.30, rx: 0.0012, ry: -0.0005, ph: 4.0 },
    { ang: -1.05, sp: 23, a1: 48, f1: 0.0035, s1: 0.28, a2: 12, f2: 0.0160, s2: 0.50, fan: 0.45, rx: 0.0006, ry: 0.0013, ph: 1.2 }
  ];
  FAM.forEach(function (f) {
    f.dx = Math.cos(f.ang); f.dy = Math.sin(f.ang);
    f.nx = -f.dy; f.ny = f.dx;
    f.amp = f.a1 + f.a2 + 22;
  });

  var LINE_A = [0.10, 0.17, 0.24, 0.32];
  var DOT_A = [0.22, 0.34, 0.46, 0.60];

  var canvas = document.createElement('canvas');
  canvas.className = 'gold-wave';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1';
  document.body.appendChild(canvas);
  var ctx = canvas.getContext('2d');
  var off = document.createElement('canvas');
  var octx = off.getContext('2d');

  var dpr = 1, W = 0, H = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = off.width = Math.round(W * dpr);
    canvas.height = off.height = Math.round(H * dpr);
    lastBox = null;
  }

  // ---------- state ----------
  var mouse = { x: W / 2, y: H / 2 };
  var lens = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
  var inside = false, touchUntil = 0, I = 0;
  var raf = 0, lastT = 0, time = 0, lastBox = null;

  function hash(a, b) {
    var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return h - Math.floor(h);
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  // ---------- drawing ----------
  function drawField(t) {
    var scroll = (window.scrollY || 0) * PARALLAX;
    var cx = lens.x, cy = lens.y + scroll;          // lens centre in field space
    var lines = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    var dots = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    var glow = new Path2D();
    var vx = reduceMotion ? 0 : Math.max(-1600, Math.min(1600, lens.vx));
    var vy = reduceMotion ? 0 : Math.max(-1600, Math.min(1600, lens.vy));
    var bend = 0.05, sig2 = 2 * 130 * 130;

    for (var fi = 0; fi < FAM.length; fi++) {
      var f = FAM[fi];
      var cu = cx * f.dx + cy * f.dy, cv = cx * f.nx + cy * f.ny;
      var u0 = Math.floor((cu - R) / STEP), u1 = Math.ceil((cu + R) / STEP);
      var k0 = Math.floor((cv - R - f.amp) / f.sp), k1 = Math.ceil((cv + R + f.amp) / f.sp);
      var prev = null;
      for (var k = k0; k <= k1; k++) {
        var row = [];
        var phk = hash(k, fi) * 6.283;
        for (var ui = u0; ui <= u1; ui++) {
          var u = ui * STEP;
          // strands fan in and out along their length
          var v = k * f.sp * (1 + f.fan * Math.sin(u * 0.0021 + t * 0.09 + fi * 1.7));
          var d = f.a1 * Math.sin(u * f.f1 + t * f.s1 + k * 0.045)
                + f.a2 * Math.sin(u * f.f2 + t * f.s2 + phk)
                + 9 * Math.sin(u * 0.013 + t * 0.7 + k * 0.6) * Math.sin(v * 0.011 - t * 0.5);
          var px = u * f.dx + (v + d) * f.nx;
          var py = u * f.dy + (v + d) * f.ny;
          // region weight: where this family lives on the page
          var w = clamp01(0.35 + 0.8 * Math.sin(px * f.rx + py * f.ry + f.ph + t * 0.03));
          // convert to screen space, then bend with cursor velocity
          var sx = px, sy = py - scroll;
          var ddx = sx - lens.x, ddy = sy - lens.y, dd = ddx * ddx + ddy * ddy;
          if (dd > (R + 40) * (R + 40)) { row.push(null); continue; }
          var fall = Math.exp(-dd / sig2);
          sx += vx * bend * fall - vy * bend * 0.4 * fall;
          sy += vy * bend * fall + vx * bend * 0.4 * fall;
          row.push(w > 0.04 ? [sx, sy, w] : null);
        }
        // lines along the strand
        for (var i = 1; i < row.length; i++) {
          var a = row[i - 1], b = row[i];
          if (!a || !b) continue;
          var bi = Math.min(3, ((a[2] + b[2]) * 2) | 0);
          lines[bi].moveTo(a[0], a[1]); lines[bi].lineTo(b[0], b[1]);
        }
        // selected particles + a few links to the neighbouring strand
        for (var j = 0; j < row.length; j++) {
          var p = row[j];
          if (!p) continue;
          var h = hash(k * 31 + fi, u0 + j);
          if (h < 0.5) {
            var big = h < 0.06;
            var s = big ? 2 : 1.2;
            dots[Math.min(3, (p[2] * 4) | 0)].rect(p[0] - s / 2, p[1] - s / 2, s, s);
            if (big) { glow.moveTo(p[0] + 3.2, p[1]); glow.arc(p[0], p[1], 3.2, 0, 6.283); }
          }
          if (prev && h > 0.9 && prev[j]) {
            var q = prev[j], bq = Math.min(3, ((p[2] + q[2]) * 1.5) | 0);
            lines[bq].moveTo(p[0], p[1]); lines[bq].lineTo(q[0], q[1]);
          }
        }
        prev = row;
      }
    }

    var day = document.documentElement.dataset.theme === 'light';
    var col = day ? GOLD_DAY : GOLD, am = day ? 1.5 : 1;      // day: deeper gold, a bit stronger, so it reads on the light page
    octx.lineWidth = day ? 0.8 : 0.7;
    for (var b2 = 0; b2 < 4; b2++) {
      octx.strokeStyle = 'rgba(' + col + ',' + Math.min(1, LINE_A[b2] * am) + ')';
      octx.stroke(lines[b2]);
      octx.fillStyle = 'rgba(' + col + ',' + Math.min(1, DOT_A[b2] * am) + ')';
      octx.fill(dots[b2]);
    }
    octx.fillStyle = 'rgba(' + col + ',0.12)';
    octx.fill(glow);
  }

  function frame(now) {
    var dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0.016;
    lastT = now;
    time += dt * (reduceMotion ? 0.25 : 1);

    var active = inside || now < touchUntil;
    I += ((active ? 1 : 0) - I) * Math.min(1, dt * (active ? 2.6 : 1.6));

    // lens follows the cursor smoothly; velocity is smoothed too
    var k = Math.min(1, dt * 9);
    var nx = lens.x + (mouse.x - lens.x) * k, ny = lens.y + (mouse.y - lens.y) * k;
    var ivx = (nx - lens.x) / Math.max(dt, 0.001), ivy = (ny - lens.y) / Math.max(dt, 0.001);
    lens.vx += (ivx - lens.vx) * Math.min(1, dt * 6);
    lens.vy += (ivy - lens.vy) * Math.min(1, dt * 6);
    lens.x = nx; lens.y = ny;

    // clear only what was drawn last frame
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (lastBox) ctx.clearRect(lastBox[0], lastBox[1], lastBox[2], lastBox[3]);
    lastBox = null;

    if (I < 0.004) {
      if (!active) { raf = 0; lastT = 0; I = 0; return; }
    } else {
      var bx = Math.max(0, Math.floor((lens.x - R - 8) * dpr)), by = Math.max(0, Math.floor((lens.y - R - 8) * dpr));
      var bw = Math.min(canvas.width - bx, Math.ceil((2 * R + 16) * dpr)), bh = Math.min(canvas.height - by, Math.ceil((2 * R + 16) * dpr));
      if (bw > 0 && bh > 0) {
        octx.setTransform(1, 0, 0, 1, 0, 0);
        octx.globalCompositeOperation = 'source-over';
        octx.clearRect(bx, by, bw, bh);
        octx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawField(time);
        // soft radial lens: no hard edge
        octx.globalCompositeOperation = 'destination-in';
        var g = octx.createRadialGradient(lens.x, lens.y, 0, lens.x, lens.y, R);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.35, 'rgba(0,0,0,0.85)');
        g.addColorStop(0.7, 'rgba(0,0,0,0.3)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        octx.fillStyle = g;
        octx.fillRect(lens.x - R - 8, lens.y - R - 8, 2 * R + 16, 2 * R + 16);
        octx.globalCompositeOperation = 'source-over';

        ctx.globalAlpha = I;
        ctx.drawImage(off, bx, by, bw, bh, bx, by, bw, bh);
        // faint warm glow at the centre of the lens
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = document.documentElement.dataset.theme === 'light' ? 'source-over' : 'lighter';
        var cg = ctx.createRadialGradient(lens.x, lens.y, 0, lens.x, lens.y, R * 0.6);
        cg.addColorStop(0, 'rgba(' + GOLD + ',0.05)');
        cg.addColorStop(1, 'rgba(' + GOLD + ',0)');
        ctx.fillStyle = cg;
        ctx.fillRect(lens.x - R, lens.y - R, 2 * R, 2 * R);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        lastBox = [bx, by, bw, bh];
      }
    }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf) { lastT = 0; raf = requestAnimationFrame(frame); } }

  // ---------- input ----------
  function onMove(e) {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (e.pointerType === 'touch') { touchUntil = performance.now() + 60000; inside = false; }
    else inside = true;
    if (I < 0.01 && !raf) { lens.x = mouse.x; lens.y = mouse.y; lens.vx = lens.vy = 0; }
    start();
  }
  function onTouchEnd(e) { if (e.pointerType === 'touch') touchUntil = performance.now() + 900; }
  function onLeave(e) { if (!e.relatedTarget) inside = false; }
  function onBlur() { inside = false; }

  window.addEventListener('resize', resize);
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerdown', onMove, { passive: true });
  document.addEventListener('pointerup', onTouchEnd, { passive: true });
  document.addEventListener('pointercancel', onTouchEnd, { passive: true });
  document.documentElement.addEventListener('mouseleave', onLeave);
  document.addEventListener('mouseout', onLeave);
  window.addEventListener('blur', onBlur);
  resize();

  window.GoldWave = {
    destroy: function () {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener('resize', resize);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onMove);
      document.removeEventListener('pointerup', onTouchEnd);
      document.removeEventListener('pointercancel', onTouchEnd);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('mouseout', onLeave);
      window.removeEventListener('blur', onBlur);
      canvas.remove();
    }
  };
})();
