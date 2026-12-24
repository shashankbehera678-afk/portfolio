/* Shared golden wave field: the same strands, colours and motion as bg-wave.js
 * (the portfolio's cursor wave), but able to fill any rectangle. Used by the 3D
 * intro on the monitor and by the intro loader for the hand-over to the page.
 *
 *   GoldField.draw(ctx, { t, w, h, cx, cy, R, step, lw, alpha, day })
 *     draws the field for page area 0..w × 0..h into ctx (ctx's transform maps
 *     page px to canvas px). Only strands inside the circle (cx, cy, R) are drawn.
 *   GoldField.mask(ctx, cx, cy, R, inner)   soft round lens like the portfolio's
 */
(function () {
  'use strict';
  var GOLD = '214,166,75', GOLD_DAY = '170,120,34';
  var FAM = [
    { ang: -0.38, sp: 24, a1: 42, f1: 0.0040, s1: 0.32, a2: 13, f2: 0.0110, s2: -0.55, fan: 0.40, rx: 0.0011, ry: 0.0007, ph: 0.0 },
    { ang: 0.62,  sp: 21, a1: 58, f1: 0.0029, s1: -0.24, a2: 10, f2: 0.0140, s2: 0.75, fan: 0.55, rx: -0.0008, ry: 0.0011, ph: 2.1 },
    { ang: 1.32,  sp: 29, a1: 30, f1: 0.0058, s1: 0.42, a2: 17, f2: 0.0090, s2: -0.38, fan: 0.30, rx: 0.0012, ry: -0.0005, ph: 4.0 },
    { ang: -1.05, sp: 23, a1: 48, f1: 0.0035, s1: 0.28, a2: 12, f2: 0.0160, s2: 0.50, fan: 0.45, rx: 0.0006, ry: 0.0013, ph: 1.2 }
  ];
  FAM.forEach(function (f) {
    f.dx = Math.cos(f.ang); f.dy = Math.sin(f.ang); f.nx = -f.dy; f.ny = f.dx;
    f.amp = f.a1 + f.a2 + 22;
  });
  var LINE_A = [0.10, 0.17, 0.24, 0.32], DOT_A = [0.22, 0.34, 0.46, 0.60];
  function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function draw(ctx, o) {
    var t = o.t, W = o.w, H = o.h, STEP = o.step || 9;
    var cx = o.cx == null ? W / 2 : o.cx, cy = o.cy == null ? H / 2 : o.cy;
    var R = o.R == null ? 1e9 : o.R, R2 = (R + 40) * (R + 40);
    // the part of the page that can show strands
    var bx0 = Math.max(0, cx - R - 40), by0 = Math.max(0, cy - R - 40);
    var bx1 = Math.min(W, cx + R + 40), by1 = Math.min(H, cy + R + 40);
    if (bx1 <= bx0 || by1 <= by0) return;
    var lines = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    var dots = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    var glow = new Path2D();
    var corners = [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]];

    for (var fi = 0; fi < FAM.length; fi++) {
      var f = FAM[fi];
      var umin = 1e9, umax = -1e9, vmin = 1e9, vmax = -1e9;
      for (var c = 0; c < 4; c++) {
        var uu = corners[c][0] * f.dx + corners[c][1] * f.dy, vv = corners[c][0] * f.nx + corners[c][1] * f.ny;
        if (uu < umin) umin = uu; if (uu > umax) umax = uu;
        if (vv < vmin) vmin = vv; if (vv > vmax) vmax = vv;
      }
      vmin -= f.amp; vmax += f.amp;
      var lo = f.sp * (1 - f.fan), hi = f.sp * (1 + f.fan);
      var k0 = Math.floor(Math.min(vmin / lo, vmin / hi)), k1 = Math.ceil(Math.max(vmax / lo, vmax / hi));
      var u0 = Math.floor(umin / STEP), u1 = Math.ceil(umax / STEP);
      var prev = null;
      for (var k = k0; k <= k1; k++) {
        var row = [], any = false;
        var phk = hash(k, fi) * 6.283;
        for (var ui = u0; ui <= u1; ui++) {
          var u = ui * STEP;
          var v = k * f.sp * (1 + f.fan * Math.sin(u * 0.0021 + t * 0.09 + fi * 1.7));
          // cheap reject before the full wave maths
          var qx = u * f.dx + v * f.nx, qy = u * f.dy + v * f.ny;
          if (qx < bx0 - f.amp || qx > bx1 + f.amp || qy < by0 - f.amp || qy > by1 + f.amp) { row.push(null); continue; }
          var d = f.a1 * Math.sin(u * f.f1 + t * f.s1 + k * 0.045)
                + f.a2 * Math.sin(u * f.f2 + t * f.s2 + phk)
                + 9 * Math.sin(u * 0.013 + t * 0.7 + k * 0.6) * Math.sin(v * 0.011 - t * 0.5);
          var px = qx + d * f.nx, py = qy + d * f.ny;
          var ddx = px - cx, ddy = py - cy;
          if (ddx * ddx + ddy * ddy > R2 || px < bx0 || px > bx1 || py < by0 || py > by1) { row.push(null); continue; }
          var w = clamp01(0.35 + 0.8 * Math.sin(px * f.rx + py * f.ry + f.ph + t * 0.03));
          if (w > 0.04) { row.push([px, py, w]); any = true; } else row.push(null);
        }
        if (!any) { prev = row; continue; }
        for (var i = 1; i < row.length; i++) {
          var a = row[i - 1], b = row[i];
          if (!a || !b) continue;
          var bi = Math.min(3, ((a[2] + b[2]) * 2) | 0);
          lines[bi].moveTo(a[0], a[1]); lines[bi].lineTo(b[0], b[1]);
        }
        for (var j = 0; j < row.length; j++) {
          var p = row[j];
          if (!p) continue;
          var hh = hash(k * 31 + fi, u0 + j);
          if (hh < 0.5) {
            var big = hh < 0.06, s = big ? 2 : 1.2;
            dots[Math.min(3, (p[2] * 4) | 0)].rect(p[0] - s / 2, p[1] - s / 2, s, s);
            if (big) { glow.moveTo(p[0] + 3.2, p[1]); glow.arc(p[0], p[1], 3.2, 0, 6.283); }
          }
          if (prev && hh > 0.9 && prev[j]) {
            var qq = prev[j], bq = Math.min(3, ((p[2] + qq[2]) * 1.5) | 0);
            lines[bq].moveTo(p[0], p[1]); lines[bq].lineTo(qq[0], qq[1]);
          }
        }
        prev = row;
      }
    }
    var col = o.day ? GOLD_DAY : GOLD, am = (o.day ? 1.5 : 1) * (o.alpha == null ? 1 : o.alpha);
    ctx.lineWidth = (o.day ? 0.8 : 0.7) * (o.lw || 1);
    for (var b2 = 0; b2 < 4; b2++) {
      ctx.strokeStyle = 'rgba(' + col + ',' + Math.min(1, LINE_A[b2] * am) + ')';
      ctx.stroke(lines[b2]);
      ctx.fillStyle = 'rgba(' + col + ',' + Math.min(1, DOT_A[b2] * am) + ')';
      ctx.fill(dots[b2]);
    }
    ctx.fillStyle = 'rgba(' + col + ',' + Math.min(1, 0.12 * am) + ')';
    ctx.fill(glow);
  }

  // keep only a soft round lens (inner = share of R that is fully visible)
  function mask(ctx, cx, cy, R, inner) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, R));
    var i = inner == null ? 0.35 : inner;
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(i, 'rgba(0,0,0,0.9)');
    g.addColorStop(Math.min(0.99, i + (1 - i) * 0.55), 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    ctx.restore();
  }

  window.GoldField = { draw: draw, mask: mask, GOLD: GOLD };
})();
