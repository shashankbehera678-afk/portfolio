// Phase 2–3: character + master timeline (walk in → pull chair → sit → roll in → pull cord → type).
// ?t=9.7 freezes the timeline at that second (for checking a frame). ?room=only shows just the room.
import * as THREE from 'three';
import { room } from './room.js?v=20261225e';
import { loadHero, HERO_SCALE } from './hero.js?v=20261225e';

const q = new URLSearchParams(location.search);
const V3 = THREE.Vector3;
const clamp01 = x => Math.min(1, Math.max(0, x));
const sm = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const seg = (t, a, b) => sm((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const vlerp = (a, b, k) => a.clone().lerp(b, k);

if (q.get('room') !== 'only') start();

async function start() {
  const { scene, camera, chair } = room;
  room.camOverride = true;
  room.cordOverride = true;
  document.getElementById('dbg').style.display = 'none';

  const H = await loadHero();
  scene.add(H.root);
  const THEME = q.get('theme') === 'light' ? 'light' : 'dark';

  // ---------- monitor: the real homepage + the portfolio's golden wave ----------
  const SW = room.tripo ? 2070 : 1760, SH = 880;   // matches the screen's aspect
  const scr = document.createElement('canvas'); scr.width = SW; scr.height = SH;
  const sg = scr.getContext('2d');
  const scrTex = new THREE.CanvasTexture(scr);
  scrTex.colorSpace = THREE.SRGBColorSpace;
  scrTex.anisotropy = 8;
  room.screenMat.emissiveMap = scrTex;
  room.screenLevel = 0.82;

  // screen story: browser opens → he types the link (autocomplete) → Enter → loading
  // → the portfolio's golden grid wave fills the screen → the portfolio appears through it
  const URL_TYPED = 'shashankbe', URL_FULL = 'shashankbehera678-afk.github.io/portfolio';
  const charT = [];                    // time each typed letter appears (filled once T exists)
  const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  function rrect(g, x, y, w, h, r, fill) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fillStyle = fill; g.fill();
  }
  function paintScreen(t) {
    const dark = THEME !== 'light';
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalAlpha = 1;
    sg.fillStyle = dark ? '#070b09' : '#eef1ee'; sg.fillRect(0, 0, SW, SH);
    const BAR = 150;
    const barY = -BAR * seg(t, T.enter + 0.15, T.enter + 0.75);       // browser bar slides away: page goes full screen
    // the golden grid wave (the real portfolio page is revealed out of it after the camera push), growing from the centre after Enter
    if (t >= T.wave0 && window.GoldField) {
      const k = clamp01((t - T.wave0) / 0.85);
      const R = 90 + 1650 * Math.pow(k, 1.4);
      wg.setTransform(1, 0, 0, 1, 0, 0); wg.clearRect(0, 0, SW, SH);
      GoldField.draw(wg, { t: t - T.wave0, w: SW, h: SH, cx: SW / 2, cy: SH / 2, R, step: 12, lw: 2.1,
        alpha: 1.7 * seg(t, T.wave0, T.wave0 + 0.2), day: !dark });
      GoldField.mask(wg, SW / 2, SH / 2, R, 0.55);
      sg.drawImage(wl, 0, 0);
    }
    // 3) browser chrome with the address bar
    if (barY > -BAR) {
      sg.save(); sg.translate(0, barY);
      sg.fillStyle = dark ? '#121715' : '#dde3df'; sg.fillRect(0, 0, SW, BAR);
      ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { sg.globalAlpha = 0.85; sg.fillStyle = c; sg.beginPath(); sg.arc(36 + i * 32, 34, 10, 0, 6.283); sg.fill(); });
      sg.globalAlpha = 1;
      rrect(sg, 140, 10, 420, 52, 14, dark ? '#1d2421' : '#f5f7f5');
      sg.textBaseline = 'middle';
      sg.font = '500 24px ' + FONT; sg.fillStyle = dark ? '#cfe0d8' : '#25302b';
      sg.fillText(t >= T.enter + 0.3 ? 'Shashanka Behera — Product…' : 'New Tab', 172, 37);
      rrect(sg, 120, 76, SW - 240, 60, 30, dark ? '#1f2724' : '#ffffff');
      const n = charT.filter(c => t >= c).length;
      const typed = URL_TYPED.slice(0, n), y = 107;
      sg.font = '400 32px ' + FONT;
      let x = 168;
      if (t >= T.enter) {
        sg.fillStyle = dark ? '#e8f2ed' : '#1b2420'; sg.fillText(URL_FULL, x, y);
        const p = seg(t, T.enter, T.enter + 0.55);                        // loading bar
        sg.fillStyle = '#19ff7a'; sg.fillRect(0, BAR - 5, SW * p, 5);
      } else if (n === 0) {
        sg.fillStyle = dark ? '#6d7c75' : '#8a948f'; sg.fillText('Search or type a URL', x, y);
      } else {
        sg.fillStyle = dark ? '#e8f2ed' : '#1b2420'; sg.fillText(typed, x, y);
        x += sg.measureText(typed).width;
        if (n >= 5) {                                                     // autocomplete suggestion, selected
          const rest = URL_FULL.slice(n), w = sg.measureText(rest).width;
          sg.fillStyle = 'rgba(25,255,122,0.28)'; sg.fillRect(x, y - 20, w, 40);
          sg.fillStyle = dark ? '#e8f2ed' : '#1b2420'; sg.fillText(rest, x, y);
        }
      }
      if (t < T.enter && Math.floor(t * 2.4) % 2 === 0) { sg.fillStyle = '#19ff7a'; sg.fillRect(x + 2, y - 19, 3, 38); }   // caret
      sg.restore();
    }
    scrTex.needsUpdate = true;
  }
  const wl = document.createElement('canvas'); wl.width = SW; wl.height = SH;
  const wg = wl.getContext('2d');

  // compile every shader now (light + monitor on, character in) so nothing stalls later
  room.setBulb(true); room.setMonitor(true);
  room.renderer.compile(scene, camera);
  room.renderer.render(scene, camera);          // first real draw links the shaders + shadow maps now, not mid-story

  // ---------- timeline (seconds) ----------
  const T = {
    walk0: 1.6, walk1: 4.1,
    reach0: 4.05, reach1: 4.5, pull0: 4.5, pull1: 5.35, rel0: 5.35, rel1: 5.65,
    step0: 5.65, step1: 6.75,
    sit0: 6.75, sit1: 7.75,
    roll0: 7.75, roll1: 8.7,
    cord0: 8.75, cord1: 9.4, tug0: 9.45, tug1: 9.62, light: 9.58, back0: 9.63, back1: 10.4,
    key0: 10.3, key1: 11.0,
    mon: 11.6, url0: 12.05, enter: 13.45,
    cam0: 10.8, cam1: 12.3,
    wave0: 13.6, page0: 14.35, page1: 15.05, push0: 14.6, end: 16.6,
  };
  { let c = T.url0; for (let i = 0; i < URL_TYPED.length; i++) { c += 0.085 + ((i * 7919) % 13) / 13 * 0.07; charT.push(c); } }

  // ---------- places (metres) ----------
  const LC = room.L.chair, KB = room.L.keyboard, CI = room.chairInfo;
  const A = new V3(2.45, 0, -0.72), B = new V3(0.49, 0, -0.87), B2 = new V3(0.56, 0, -0.62);   // close enough to reach the backrest
  const CH0 = new V3(LC.x, 0, LC.z), CH1 = new V3(LC.x, 0, LC.z + 0.3);
  const CP = new V3(0.0, 0, CH1.z + CI.seatZ - 0.26);           // stand in front of the pulled-out seat
  const STEP_CTRL = new V3(0.62, 0, CP.z - 0.04);                // walk round the chair, not through it
  const headingTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  const H_WALK = headingTo(A, B), H_REACH = -1.75, H_SIT = -Math.PI;
  const fwdOf = h => new V3(Math.sin(h), 0, Math.cos(h));
  const leftOf = h => new V3(Math.cos(h), 0, -Math.sin(h));
  const lerpA = (a, b, k) => { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * k; };
  const qbez = (a, c, b, k) => a.clone().multiplyScalar((1 - k) * (1 - k)).add(c.clone().multiplyScalar(2 * k * (1 - k))).add(b.clone().multiplyScalar(k * k));

  // walk clip: its stride (one full cycle) at this scale, and its foot-strike times
  const WALK = H.clips.walk.duration, STRIDE = 1.18 * HERO_SCALE, STAND_T = 0.58;
  const strikes = [0.29, 0.87, 1.46, 2.04];
  const walkTime = s => STAND_T + (s / STRIDE) * WALK;

  // hips height above the seat when sitting, and where the type clip puts the hands
  const HIP_ABOVE_SEAT = 0.07;
  H.root.position.set(0, 0, 0); H.root.rotation.set(0, H_SIT, 0);
  const sample = (clip, n, fn) => { const out = []; for (let i = 0; i < n; i++) { H.pose({ [clip]: 1 }, { [clip]: H.clips[clip].duration * i / n }); out.push(fn()); } return out; };
  const hipsY = c => sample(c, 6, () => H.wp(H.B.hips).y).reduce((a, b) => a + b) / 6;
  const HY = { sit: hipsY('sit'), type: hipsY('type'), walk: H.wp(H.B.hips).y };
  H.pose({ walk: 1 }, { walk: STAND_T }); HY.walk = H.wp(H.B.hips).y; H.calibrate();
  const handRest = side => { const v = sample('type', 10, () => H.root.worldToLocal(H.wp(H.B[side].hand))); return v.reduce((a, b) => a.add(b), new V3()).multiplyScalar(1 / v.length); };
  const REST = { L: handRest('L'), R: handRest('R') };
  // roll the chair in until the hands sit over the keys (but keep the armrests clear of the desk edge)
  const handZ = (REST.L.z + REST.R.z) / 2;                     // local +z is forward, he faces -z → world dz = -handZ
  const CH2 = new V3(LC.x, 0, Math.min(Math.max(KB.z + handZ - CI.seatZ, room.L.desk.z + room.L.desk.d / 2 + 0.16), CH1.z - 0.1));

  // ---------- state flags ----------
  let clock = 0, lastNow = 0;
  let tStart = null, sentReady = false, sentDone = false, frameN = 0, screenPainted = false;
  const tell = (type, extra) => { try { if (parent !== window) parent.postMessage(Object.assign({ type }, extra), location.origin); } catch (e) {} };
  let prevT = -1, prevWalkT = null, nextKey = 0;
  const freeze = q.has('t') ? parseFloat(q.get('t')) : null;
  const sfx = (name, p) => { if (freeze === null) tell('intro3d-sfx', { name, p }); };
  const cues = [];
  const cue = (at, name, p) => cues.push({ at, name, p });
  function reset() {
    room.setBulb(false); room.setMonitor(false); room.setCordPull(0);
    room.cord.rotation.set(0, 0, 0);
    chair.position.copy(CH0); chair.rotation.set(0, 0, 0);
  }
  const replay = document.createElement('button');
  replay.textContent = 'Replay';
  replay.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:3;background:#111a16;color:#cfe;border:1px solid #234;border-radius:16px;padding:6px 14px;cursor:pointer;font:13px system-ui';
  replay.onclick = () => { tStart = null; sentDone = false; prevT = -1; reset(); };
  if (q.get('ui') !== '0') document.body.appendChild(replay);
  reset();

  // compile the character's shaders too
  room.setBulb(true); room.setMonitor(true);
  room.renderer.compile(scene, camera); room.renderer.render(scene, camera);
  reset();

  // ---------- camera ----------
  const SCR = room.screen.getWorldPosition(new V3());
  const SCW = room.L.monitor.w - 0.014, SCH = room.L.monitor.h - 0.03, END_VFOV = 50;
  // tall phone screens: crop the sides instead of shrinking the room into a strip in the middle
  const MAX_VFOV = 64;
  const CAM = {
    wide: { pos: new V3(0, 1.05, 2.9), look: new V3(0, 1.0, -2), hfov: 58 },
    wideIn: { pos: new V3(0, 1.05, 2.55), look: new V3(0, 1.0, -2), hfov: 58 },
    shoulder: { pos: new V3(-0.62, 1.46, CH2.z + 1.2), look: new V3(0.06, 1.12, SCR.z), hfov: 48 },
  };
  function screenEnd() {
    const asp = innerWidth / innerHeight, tv = Math.tan(THREE.MathUtils.degToRad(END_VFOV / 2));
    const d = Math.min((SCH / 2) / tv, (SCW / 2) / (tv * asp)) * 0.97;   // screen covers the view
    return SCR.clone().add(new V3(0, 0, d));
  }
  const bez = (a, b, c, d, k) => {
    const u = 1 - k;
    return a.clone().multiplyScalar(u * u * u).add(b.clone().multiplyScalar(3 * u * u * k)).add(c.clone().multiplyScalar(3 * u * k * k)).add(d.clone().multiplyScalar(k * k * k));
  };
  function pushCam(k) {
    const P0 = CAM.shoulder.pos, P3 = screenEnd();
    const P1 = new V3(P0.x + 0.05, P0.y - 0.06, lerp(P0.z, P3.z, 0.45)), P2 = new V3(-0.32, P3.y + 0.04, P3.z + 0.12);
    camera.position.copy(bez(P0, P1, P2, P3, k));
    camera.lookAt(vlerp(CAM.shoulder.look, SCR, sm(k * 1.15)));
    const asp = innerWidth / innerHeight;
    const v0 = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(CAM.shoulder.hfov / 2)) / asp));
    camera.fov = lerp(Math.min(Math.max(v0, 24), MAX_VFOV), END_VFOV, sm(k));
    camera.aspect = asp;
    camera.updateProjectionMatrix();
  }
  function setCam(a, b, k) {
    camera.position.copy(vlerp(a.pos, b.pos, k));
    camera.lookAt(vlerp(a.look, b.look, k));
    const hf = THREE.MathUtils.degToRad(lerp(a.hfov, b.hfov, k)), asp = innerWidth / innerHeight;
    camera.fov = Math.min(Math.max(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / asp)), 24), MAX_VFOV);
    camera.aspect = asp;
    camera.updateProjectionMatrix();
  }

  // ---------- per-frame ----------
  room.onTick = (now) => {
    if (tStart === null) { tStart = now; clock = 0; }
    else clock += Math.min(now - lastNow, 0.1);
    lastNow = now;
    // walk-in plays 25% faster (story 1.6–4.1 s in 2.0 s real); everything after runs 0.5 s sooner
    const WALK_FAST = 1.25, wEnd = 1.6 + (T.walk1 - 1.6) / WALK_FAST;
    const story = clock < 1.6 ? clock : clock < wEnd ? 1.6 + (clock - 1.6) * WALK_FAST : clock + (T.walk1 - wEnd);
    const t = freeze ?? story;

    const kIn = sm(t / 6);
    const camK = seg(t, T.cam0, T.cam1);
    const wideNow = { pos: vlerp(CAM.wide.pos, CAM.wideIn.pos, kIn), look: CAM.wide.look, hfov: CAM.wide.hfov };
    const pk = clamp01((t - T.push0) / (T.end - T.push0));
    if (pk <= 0) setCam(wideNow, CAM.shoulder, camK);
    else pushCam(pk < 0.5 ? 2 * pk * pk : 1 - Math.pow(-2 * pk + 2, 2) / 2);
    if (q.has('cam')) debugCam();
    // the lens passes his head on the way into the screen: fade him out as it gets close
    {
      const hc = H.wp(H.B.head).add(new V3(0, 0.07, -0.02));
      const fade = pk > 0 ? clamp01((camera.position.distanceTo(hc) - 0.2) / 0.2) : 1;
      if (fade !== H.fade) {
        H.fade = fade;
        H.model.traverse(o => { if (o.isMesh) { o.material.transparent = fade < 1; o.material.opacity = fade; o.material.depthWrite = fade > 0.5; } });
        H.model.visible = fade > 0.01;
      }
    }
    if (!sentReady) { sentReady = true; tell('intro3d-ready'); }
    if (!sentDone && t >= T.end && freeze === null) { sentDone = true; tell('intro3d-done', { waveT: t - T.wave0 }); }
    if (prevT >= 0 && t > prevT) for (const c of cues) if (prevT < c.at && t >= c.at) sfx(c.name, c.p);
    if (t < prevT) { prevT = -1; prevWalkT = null; }

    // monitor
    if (t >= T.mon) {
      const wake = seg(t, T.mon, T.mon + 0.6);
      const flick = t < T.mon + 0.25 ? 0.6 + 0.4 * Math.sin(t * 90) : 1;
      room.screenMat.emissiveIntensity = room.screenLevel * wake * flick;
      if ((frameN++ & 1) === 0 || !screenPainted) { paintScreen(t); screenPainted = true; }
    } else screenPainted = false;

    // chair
    if (t < T.pull0) chair.position.copy(CH0);
    else if (t < T.roll0) chair.position.copy(vlerp(CH0, CH1, seg(t, T.pull0, T.pull1)));
    else chair.position.copy(vlerp(CH1, CH2, seg(t, T.roll0, T.roll1)));
    chair.updateMatrixWorld(true);
    const seatW = chair.localToWorld(new V3(0, 0, CI.seatZ));

    // ---- root, heading, clip mix
    let pos, h, wWalk = 0, wSit = 0, wType = 0, walkT = STAND_T, kSeat = 0;
    if (t < T.walk1) {
      const u = clamp01((t - T.walk0) / (T.walk1 - T.walk0));
      const dist = A.distanceTo(B), s = dist * (1.5 * u - 0.5 * u * u);
      pos = vlerp(A, B, s / dist); h = H_WALK;
      wWalk = 1; walkT = walkTime(s);
      // settle into a standing pose over the last steps
      if (u > 0.82) walkT = lerp(walkT, Math.round((walkT - STAND_T) / WALK) * WALK + STAND_T, sm((u - 0.82) / 0.18));
    } else if (t < T.step0) {
      const kp = seg(t, T.pull0, T.pull1);
      pos = vlerp(B, B2, kp);
      h = lerp(H_WALK, H_REACH, seg(t, T.walk1 - 0.2, T.reach1));
      wWalk = 1; walkT = STAND_T + kp * 0.25 * WALK;               // a half step back while pulling
    } else if (t < T.sit0) {
      const u = seg(t, T.step0, T.step1);
      pos = qbez(B2, STEP_CTRL, CP, u);
      const ahead = qbez(B2, STEP_CTRL, CP, Math.min(1, u + 0.08));
      const hPath = headingTo(pos, ahead);
      h = u < 0.7 ? lerpA(H_REACH, hPath, sm(u / 0.25)) : lerpA(hPath, H_SIT, sm((u - 0.7) / 0.3));
      const pathLen = B2.distanceTo(STEP_CTRL) + STEP_CTRL.distanceTo(CP);
      wWalk = 1; walkT = STAND_T + WALK * 0.25 + (u * pathLen / STRIDE) * WALK;
      if (u > 0.85) walkT = lerp(walkT, Math.round((walkT - STAND_T) / WALK) * WALK + STAND_T, sm((u - 0.85) / 0.15));
    } else {
      h = H_SIT;
      const k = seg(t, T.sit0, T.sit1);
      kSeat = k;
      pos = vlerp(CP, seatW, sm(clamp01((t - T.sit0) / (T.sit1 - T.sit0) * 1.2)));
      const kt = seg(t, T.key0, T.key1);
      wWalk = 1 - k; wSit = k * (1 - kt); wType = k * kt;
    }
    // the sit clip hunches over the desk from 2 s on: stay in its upright first part (ping-pong 0.2–1.9 s)
    const tSitRaw = Math.max(0, t - T.sit0) % 3.4, tSit = 0.2 + (tSitRaw < 1.7 ? tSitRaw : 3.4 - tSitRaw);
    const tType = Math.max(0, t - T.key0) % H.clips.type.duration;
    H.root.position.set(pos.x, 0, pos.z);
    H.root.rotation.set(0, h, 0);
    // right arm from the cord clip: reach up (0–1.15 s), hold (–1.6), tug (–1.85), drop after letting go (–3.0)
    const cordT = t < 9.35 ? (t - 8.55) * 1.44 : t < 9.45 ? 1.15 + (t - 9.35) * 4.5 : t < 9.62 ? 1.6 + (t - 9.45) * 1.47 : 1.85 + (t - 9.62) * 1.47;
    const wArm = H.clips.cordArm ? seg(t, 8.45, 8.7) * (1 - seg(t, T.back0 + 0.02, T.back0 + 0.42)) : 0;   // after letting go the arm eases back down
    H.pose({ walk: wWalk, sit: wSit, type: wType, cordArm: wArm }, { walk: walkT, sit: tSit, type: tType, cordArm: Math.min(Math.max(cordT, 0), 3.0) });
    // seated: lift / lower the whole body so the hips rest on the seat
    if (kSeat > 0) {
      const hyClip = (wSit * HY.sit + wType * HY.type + wWalk * HY.walk) / Math.max(1e-4, wSit + wType + wWalk);
      H.root.position.y = (CI.seatY + HIP_ABOVE_SEAT - hyClip) * sm(kSeat);
      H.root.updateMatrixWorld(true);
    }

    // footsteps from the walk clip's own strikes
    if (wWalk > 0.5 && freeze === null && prevWalkT !== null && walkT > prevWalkT) {
      for (let n = Math.floor(prevWalkT / WALK) - 1; n <= Math.floor(walkT / WALK) + 1; n++)
        for (const st of strikes) { const at = n * WALK + st; if (prevWalkT < at && walkT >= at) sfx('step', { g: t < T.walk1 ? 1 : 0.6 }); }
    }
    prevWalkT = walkT;

    // ---- arms on real targets
    const fwd = fwdOf(h), lft = leftOf(h), up = new V3(0, 1, 0);
    // the seated clips recline; sit up and lean in toward the desk (more for typing and the cord)
    {
      const lean = 0.2 * seg(t, T.reach0 - 0.15, T.reach1) * (1 - seg(t, T.rel0, T.rel1 + 0.2)) + sm(kSeat) * (0.32 + 0.16 * wType) + 0.1 * seg(t, T.cord0, T.cord1) * (1 - seg(t, T.back0, T.back1));
      H.bend(H.B.spine, lft, lean * 0.4); H.bend(H.B.spine1, lft, lean * 0.35); H.bend(H.B.spine2, lft, lean * 0.25);
    }
    const shoulder = s => H.wp(H.B[s].arm);
    const pole = (s, out, dn, back) => shoulder(s).add(lft.clone().multiplyScalar((s === 'L' ? 1 : -1) * out)).add(new V3(0, -dn, 0)).add(fwd.clone().multiplyScalar(-back));
    // right hand grabs the backrest and pulls the chair out
    {
      // hand hooks round the right edge: palm flat on the seat side of the shell, so the backrest hides it from the camera
      const w = seg(t, T.reach0, T.reach1) * (1 - seg(t, T.rel0, T.rel1));
      if (w > 0) {
        const G = chair.localToWorld(new V3(0.235, 0.91, 0.126));                       // middle knuckles, just inside the shell
        const fDir = new V3(-0.97, -0.04, 0.22).normalize().transformDirection(chair.matrixWorld);  // fingers level, following the shell's curve
        const pDir = new V3(0.22, 0, 0.97).transformDirection(chair.matrixWorld);       // palm presses back toward him
        const len = H.handFrame('R').len;
        const W = G.clone().sub(fDir.clone().multiplyScalar(len * 0.8));
        H.reach('R', W, w, pole('R', 0.45, 0.35, 0.1));
        H.orientHand('R', fDir, pDir, sm(w));
        H.grip('R', -w * 0.2);                                                           // flat hand, fingers stay behind the shell
      }
    }
    // right hand: the clip swings the arm up; we pin the fist on the cord for the grab + tug, then let go
    {
      const pin = H.clips.cordArm
        ? seg(t, 8.95, 9.33) * (1 - seg(t, T.back0, T.back0 + 0.3))
        : seg(t, T.cord0, T.cord1) * (1 - seg(t, T.back0, T.back1));
      if (pin > 0) {
        // thumb on top, fingers wrapping the vertical cord, bead hanging just under the little finger
        const G = room.bead.getWorldPosition(new V3()).add(new V3(0, 0.072, 0));   // follows the bead as it is tugged
        const pDir = lft.clone();                                                     // right palm faces inward
        const len = H.handFrame('R').len;
        const elbowPole = pole('R', 0.5, 0.35, 0.05);                                 // elbow out to the side and down, not up by the ear
        // pass 1 places the arm; pass 2 lines the fist up with the forearm so the wrist stays straight
        let fDir = fwd.clone().add(new V3(0, 0.9, 0)).normalize();
        for (let pass = 0; pass < 2; pass++) {
          const pf = fDir.clone().sub(pDir.clone().multiplyScalar(fDir.dot(pDir))).normalize();
          const W = G.clone().sub(pf.clone().multiplyScalar(len * 0.92)).sub(pDir.clone().multiplyScalar(0.02));
          H.reach('R', W, sm(pin), elbowPole);
          const fore = H.wp(H.B.R.hand).sub(H.wp(H.B.R.fore)).normalize();
          fDir = fore.add(fwd.clone().multiplyScalar(0.05)).normalize();
        }
        H.orientHand('R', fDir.clone().sub(pDir.clone().multiplyScalar(fDir.dot(pDir))).normalize(), pDir, sm(pin));
        const k = 0.15 + 0.85 * seg(t, 9.2, 9.36) * (1 - seg(t, T.back0, T.back0 + 0.1));
        H.grip('R', k * pin);
      }
    }
    // before the grab and after letting go, keep the right wrist in line with the forearm (the clip folds it back)
    if (H.clips.cordArm) {
      const pinNow = seg(t, 8.95, 9.33) * (1 - seg(t, T.back0, T.back0 + 0.3));
      const wStraight = seg(t, 8.5, 8.8) * (1 - seg(t, T.back0 + 0.35, T.back0 + 0.6)) * (1 - sm(pinNow));
      if (wStraight > 0.001) {
        const fore = H.wp(H.B.R.hand).sub(H.wp(H.B.R.fore)).normalize();
        const palm = H.handFrame('R').palm; palm.sub(fore.clone().multiplyScalar(palm.dot(fore))).normalize();
        H.orientHand('R', fore, palm, wStraight);
      }
    }
    // both hands onto the keys: keep the clip's typing motion, move it onto the keyboard
    if (wType > 0.01) {
      for (const s of ['L', 'R']) {
        const want = new V3(KB.x + (s === 'L' ? -0.13 : 0.13), KB.y + 0.045, KB.z + 0.02);
        const rest = H.root.localToWorld(REST[s].clone());
        const cur = H.wp(H.B[s].hand);
        const target = cur.add(want.sub(rest));
        H.reach(s, target, wType, pole(s, 0.45, 0.45, 0.25));
      }
    }

    // typing clicks (the URL letters have their own cues)
    if (freeze === null && wType > 0.8 && t < T.end && (t < T.url0 - 0.1 || t > T.enter + 0.15)) {
      if (t >= nextKey) { sfx('key', { space: Math.random() < 0.15 }); nextKey = t + 0.07 + Math.random() * 0.15 + (Math.random() < 0.08 ? 0.35 : 0); }
    }

    // ---- head
    const beadW = room.bead.getWorldPosition(new V3());
    let lookAt, lw = 0.8;
    if (t < T.walk1 - 0.3) { lookAt = pos.clone().add(fwd.clone().multiplyScalar(3)).setY(1.5); lw = 0.3; }
    else if (t < T.rel1) lookAt = chair.localToWorld(new V3(0.1, 0.7, 0.1));
    else if (t < T.sit1) { lookAt = new V3(0, 0.95, -1.9); lw = 0.4; }
    else if (t < T.cord0 - 0.3) lookAt = SCR.clone();
    else if (t < T.back0) lookAt = beadW;
    else lookAt = SCR.clone().add(new V3(0, -0.05, 0));
    H.look(lookAt, lw);

    // ---- cord pull, light, monitor
    let pull = 0;
    if (t >= T.tug0 && t < T.back0) pull = 0.045 * seg(t, T.tug0, T.tug1);
    else if (t >= T.back0) pull = 0.045 * (1 - seg(t, T.back0, T.back0 + 0.12));
    room.setCordPull(pull);
    const ts = t - (T.back0 + 0.05);
    room.cord.rotation.x = ts > 0 ? 0.14 * Math.exp(-ts * 2.2) * Math.sin(ts * 7.5) : 0;
    room.cord.rotation.z = ts > 0 ? 0.05 * Math.exp(-ts * 2.5) * Math.sin(ts * 6.3 + 1) : 0;

    const lightOn = q.has('lit') || (t >= T.light && !(t > T.light + 0.05 && t < T.light + 0.1));
    if (lightOn !== room.state.bulb) room.setBulb(lightOn);
    const monOn = t >= T.mon;
    if (monOn !== room.state.monitor) { room.setMonitor(monOn); if (monOn) room.screenMat.emissiveIntensity = 0; }
    prevT = t;
  };

  // sound cue sheet
  cue(T.reach1 - 0.05, 'grab');
  cue(T.pull0 + 0.02, 'chairRoll', { dur: 0.85, g: 0.9 });
  cue(T.rel0, 'release');
  cue(T.sit0 + 0.78, 'sit');
  cue(T.roll0 + 0.05, 'chairRoll', { dur: 0.9, g: 0.55 });
  cue(T.tug1 - 0.03, 'cordClick');
  cue(T.light, 'light');
  cue(T.back0 + 0.09, 'cordBack');
  cue(T.mon, 'monitor');
  charT.forEach(c => cue(c, 'key'));
  cue(T.enter, 'key', { space: true });
  cue(T.wave0, 'shimmer');
  cue(T.push0, 'whoosh', { dur: T.end - T.push0 });

  // ?cam=face / ?cam=body: look at the character (for checking the model)
  function debugCam() {
    if (q.has('lit') && !room.state.bulb) room.setBulb(true);
    if (q.get('cam').includes(',')) {          // ?cam=x,y,z&at=x,y,z&fov=35
      camera.position.set(...q.get('cam').split(',').map(Number));
      camera.lookAt(...(q.get('at') || '0,0.8,-1.3').split(',').map(Number));
      camera.fov = +(q.get('fov') || 35); camera.updateProjectionMatrix(); return;
    }
    const side = parseFloat(q.get('side') || '0');
    const hw = H.wp(H.B.head).add(new V3(0, 0.08, 0));
    const f = fwdOf(H.root.rotation.y), l = leftOf(H.root.rotation.y);
    const far = q.get('cam') === 'face' ? 0.5 : 2.2;
    camera.position.copy(hw).add(f.clone().multiplyScalar(far * Math.cos(side))).add(l.clone().multiplyScalar(far * Math.sin(side))).add(new V3(0, q.get('cam') === 'face' ? 0 : -0.45, 0));
    camera.lookAt(q.get('cam') === 'face' ? hw : hw.clone().add(new V3(0, -0.7, 0)));
    camera.fov = 35; camera.updateProjectionMatrix();
  }

  window.__intro = { H, T, CH2, REST, chair, room };
}
