/* Golden facial mesh: hover effect for the sidebar portrait.
 *
 * assets/profile-mesh.webp is a light-only layer: just the golden dots, lines
 * and warm seam lifted from the reference render, aligned pixel for pixel with
 * assets/profile-sidebar.png. The portrait itself is never altered. This
 * script only decides where, and how brightly, that light shows:
 *   - a scanning front reveals the mesh from left to right on hover,
 *   - a glowing band keeps travelling across it,
 *   - light pulses run along the cheek, jaw, neck and shirt lines,
 *   - dots twinkle softly and brighten near the cursor,
 *   - everything fades away when the pointer leaves.
 * All glow passes are masked by the mesh, so light only lands on its own
 * dots and lines.
 *
 * Desktop: hover the sidebar. Touch: tap the portrait to toggle.
 * ?meshdebug in the URL keeps it on. window.FaceMesh.destroy() cleans up.
 */
(function () {
  'use strict';

  var MESH_SRC = 'assets/profile-mesh.webp';
  var IMG_W = 504; // sidebar photo pixel width used for the paths below

  // Paths that pulses follow, in sidebar-photo pixels, along the mesh.
  var PATHS = [
    [[232, 86], [222, 120], [210, 160], [205, 205], [212, 250], [222, 290], [232, 330]], // warm seam down the cheek
    [[262, 82], [258, 125], [262, 175], [268, 225], [276, 270], [282, 305]],             // centre of the face
    [[206, 100], [236, 86], [272, 80], [306, 84], [332, 100]],                           // across the forehead
    [[196, 245], [214, 282], [246, 306], [284, 310], [318, 290], [336, 262]],           // along the jaw
    [[200, 318], [232, 334], [268, 338], [300, 326]],                                   // around the neck
    [[110, 392], [160, 372], [215, 362], [270, 366], [325, 372], [380, 392]],           // across the shirt
    [[150, 420], [200, 395], [250, 390], [300, 392], [355, 410]]                        // lower shirt
  ];

  var debug = /[?&]meshdebug/.test(location.search);
  var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  var sidebar = document.querySelector('.sidebar');
  var avatar = document.querySelector('.avatar');
  var img = avatar && avatar.querySelector('img');
  if (!sidebar || !avatar || !img) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'face-mesh';
  canvas.setAttribute('aria-hidden', 'true');
  avatar.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  function layer() { var c = document.createElement('canvas'); return { c: c, x: c.getContext('2d') }; }
  var reveal = layer(), band = layer(), spark = layer();

  // two soft random-dot fields, cross-faded for twinkle
  function noiseField(seed) {
    var c = document.createElement('canvas'); c.width = 168; c.height = 146;
    var x = c.getContext('2d'), s = seed;
    function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < 520; i++) {
      x.fillStyle = 'rgba(255,255,255,' + (0.25 + rnd() * 0.75).toFixed(2) + ')';
      x.beginPath(); x.arc(rnd() * 168, rnd() * 146, 0.6 + rnd() * 1.6, 0, 6.283); x.fill();
    }
    return c;
  }
  var noiseA = noiseField(7), noiseB = noiseField(91);

  var mesh = new Image();
  var meshReady = false;
  mesh.onload = function () { meshReady = true; if (debug) start(); };
  mesh.src = MESH_SRC;

  // ---------- state ----------
  var dpr = 1, W = 0, H = 0, k = 1;
  var active = debug, G = 0, P = debug ? 1.4 : 0, time = 0, raf = 0, last = 0;
  var mouse = { x: -1, y: -1, inside: false };
  var pulses = [];

  function resize() {
    var r = img.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    [canvas, reveal.c, band.c, spark.c].forEach(function (c) { c.width = W; c.height = H; });
    k = W / IMG_W;
    if (G > 0) draw();
  }
  function enabled() { return img.getBoundingClientRect().width >= 120; }

  function pathLen(p) {
    var L = 0; for (var i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    return L;
  }
  function pointAt(p, t) {
    var L = pathLen(p) * t;
    for (var i = 1; i < p.length; i++) {
      var s = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      if (L <= s || i === p.length - 1) {
        var f = Math.min(1, L / s);
        return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f];
      }
      L -= s;
    }
    return p[p.length - 1];
  }
  function spawnPulse(delay) {
    var path = PATHS[(Math.random() * PATHS.length) | 0];
    pulses.push({ path: path, t: -delay, speed: 70 / pathLen(path) * (0.7 + Math.random() * 0.6), dir: Math.random() < 0.5 });
  }

  // ---------- frame ----------
  function update(dt) {
    G += ((active ? 1 : 0) - G) * Math.min(1, dt * (active ? 3.5 : 2.4));
    if (active) P = Math.min(1.4, P + dt / 1.1);
    if (!reduceMotion) time += dt;
    if (!reduceMotion && P > 0.9) {
      while (pulses.length < 6) spawnPulse(Math.random() * 1.2);
      for (var i = pulses.length - 1; i >= 0; i--) {
        pulses[i].t += dt * pulses[i].speed;
        if (pulses[i].t > 1) pulses.splice(i, 1);
      }
    }
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    if (G < 0.004 || !meshReady) return;

    // 1. revealed mesh: the mesh layer cut by a soft scanning front
    var rx = reveal.x, front = (-0.25 + P * 1.25) * W, soft = 0.22 * W;
    rx.globalCompositeOperation = 'source-over';
    rx.clearRect(0, 0, W, H);
    rx.drawImage(mesh, 0, 0, W, H);
    rx.globalCompositeOperation = 'destination-in';
    var rg = rx.createLinearGradient(front - soft, 0, front, H * 0.12);
    rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    rx.fillStyle = rg; rx.fillRect(0, 0, W, H);

    ctx.globalAlpha = G * 0.92;
    ctx.drawImage(reveal.c, 0, 0);

    // 2. travelling glow band (rides the scanning front while revealing)
    if (!reduceMotion) {
      var bx = band.x;
      var bpos = P < 1.2 ? front - soft * 0.35 : (((time * 0.11) % 1.6) - 0.3) * W;
      var tilt = (mouse.inside ? (mouse.x / W - 0.5) : 0) * 0.25 * H;
      bx.globalCompositeOperation = 'source-over';
      bx.clearRect(0, 0, W, H);
      var bg = bx.createLinearGradient(bpos - 0.09 * W + tilt, 0, bpos + 0.09 * W - tilt, H * 0.15);
      bg.addColorStop(0, 'rgba(255,200,120,0)'); bg.addColorStop(0.5, 'rgba(255,200,120,1)'); bg.addColorStop(1, 'rgba(255,200,120,0)');
      bx.fillStyle = bg; bx.fillRect(0, 0, W, H);
      bx.globalCompositeOperation = 'destination-in';
      bx.drawImage(reveal.c, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = G * 0.85;
      ctx.drawImage(band.c, 0, 0);
    }

    // 3. sparkle: twinkle field + travelling pulses + cursor glow, masked by the mesh
    var sx = spark.x;
    sx.globalCompositeOperation = 'source-over';
    sx.globalAlpha = 1;
    sx.clearRect(0, 0, W, H);
    if (!reduceMotion) {
      var tw = 0.5 + 0.5 * Math.sin(time * 1.7);
      sx.globalAlpha = 0.35 * tw; sx.drawImage(noiseA, 0, 0, W, H);
      sx.globalAlpha = 0.35 * (1 - tw); sx.drawImage(noiseB, 0, 0, W, H);
      sx.globalAlpha = 1;
      for (var i = 0; i < pulses.length; i++) {
        var p = pulses[i];
        if (p.t < 0) continue;
        var tt = p.dir ? p.t : 1 - p.t, fade = Math.sin(Math.PI * p.t);
        for (var tr = 0; tr < 3; tr++) {
          var pt = pointAt(p.path, Math.max(0, Math.min(1, tt - (p.dir ? 1 : -1) * tr * 0.035)));
          var px = pt[0] * k, py = pt[1] * k, rad = (16 - tr * 4) * k;
          var gr = sx.createRadialGradient(px, py, 0, px, py, rad);
          gr.addColorStop(0, 'rgba(255,236,190,' + (fade * (1 - tr * 0.3)).toFixed(3) + ')');
          gr.addColorStop(1, 'rgba(255,236,190,0)');
          sx.fillStyle = gr; sx.beginPath(); sx.arc(px, py, rad, 0, 6.283); sx.fill();
        }
      }
    }
    if (mouse.inside) {
      var cg = sx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 34 * k);
      cg.addColorStop(0, 'rgba(255,225,170,.9)'); cg.addColorStop(1, 'rgba(255,225,170,0)');
      sx.fillStyle = cg; sx.fillRect(0, 0, W, H);
    }
    sx.globalCompositeOperation = 'destination-in';
    sx.drawImage(reveal.c, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = G;
    ctx.drawImage(spark.c, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(now) {
    var dt = last ? Math.min(0.5, (now - last) / 1000) : 0.016;
    last = now;
    update(dt);
    draw();
    if (!active && G < 0.004) { raf = 0; last = 0; P = 0; G = 0; pulses = []; draw(); return; }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }

  // ---------- interaction ----------
  function setMouse(e) {
    var r = img.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * dpr; mouse.y = (e.clientY - r.top) * dpr;
    mouse.inside = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= W && mouse.y <= H;
  }
  function onEnter(e) { if (e.pointerType === 'touch' || !enabled()) return; active = true; setMouse(e); start(); }
  function onMove(e) { if (e.pointerType === 'touch') return; setMouse(e); }
  function onLeave(e) { if (e.pointerType === 'touch' || debug) return; active = false; mouse.inside = false; }
  function onTap(e) {
    if (e.pointerType !== 'touch' || !enabled()) return;
    active = !active; mouse.inside = false; start();
  }
  function onOutsideTap(e) {
    if (e.pointerType === 'touch' && active && !avatar.contains(e.target)) active = false;
  }

  sidebar.addEventListener('pointerenter', onEnter);
  sidebar.addEventListener('pointermove', onMove);
  sidebar.addEventListener('pointerleave', onLeave);
  avatar.addEventListener('pointerdown', onTap);
  document.addEventListener('pointerdown', onOutsideTap);
  var ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(img); else window.addEventListener('resize', resize);
  if (img.complete) resize(); else img.addEventListener('load', resize, { once: true });

  window.FaceMesh = {
    destroy: function () {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; active = false;
      sidebar.removeEventListener('pointerenter', onEnter);
      sidebar.removeEventListener('pointermove', onMove);
      sidebar.removeEventListener('pointerleave', onLeave);
      avatar.removeEventListener('pointerdown', onTap);
      document.removeEventListener('pointerdown', onOutsideTap);
      if (ro) ro.disconnect(); else window.removeEventListener('resize', resize);
      mesh.onload = null;
      canvas.remove();
    }
  };
})();
