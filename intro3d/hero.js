// The Tripo character (model/web/hero.glb): one skinned mesh, Mixamo skeleton, clips walk / sit / type / wave.
// The intro drives it with clip weights + clip times it sets itself, then bends the arms onto real targets
// (chair backrest, cord bead, keyboard) and turns the head, on top of the clip pose.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const HERO_SCALE = 1.78 / 0.981;          // the model is 0.981 units tall → 1.78 m

export async function loadHero() {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URLSearchParams(location.search).get('quality') === 'low' ? 'model/web/hero-m.glb' : 'model/web/hero.glb');
  const model = g.scene;
  model.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      if (o.material) o.material.envMapIntensity = 0.35;
    }
  });
  const root = new THREE.Group();
  model.scale.setScalar(HERO_SCALE);
  root.add(model);
  const bone = n => model.getObjectByName('mixamorig' + n);
  const B = {
    hips: bone('Hips'), spine: bone('Spine'), spine1: bone('Spine1'), spine2: bone('Spine2'),
    neck: bone('Neck'), head: bone('Head'),
    R: { arm: bone('RightArm'), fore: bone('RightForeArm'), hand: bone('RightHand') },
    L: { arm: bone('LeftArm'), fore: bone('LeftForeArm'), hand: bone('LeftHand') },
  };
  const fingers = side => ['Index', 'Middle', 'Ring', 'Pinky'].map(f => [1, 2, 3].map(i => bone(`${side}Hand${f}${i}`))).concat([[1, 2, 3].map(i => bone(`${side}HandThumb${i}`))]);
  B.R.fingers = fingers('Right'); B.L.fingers = fingers('Left');

  // clips: drop the walk's own forward travel (the intro moves the root), keep its bob
  const clips = {};
  for (const c of g.animations) {
    const k = c.name;
    for (const tr of c.tracks) {
      if (tr.name === 'mixamorigHips.position') {
        const v = tr.values, x0 = v[0], z0 = v[2];
        for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
        if (k === 'walk') for (let i = 0; i < v.length; i += 3) { v[i] = 0; v[i + 2] = 0; }
      }
    }
    clips[k] = c;
  }
  // cord: full-body seated clip; cordArm: just its right arm, as a layer
  if (clips.cord) {
    const arm = clips.cord.tracks.filter(tr => /^mixamorigRight(Shoulder|Arm|ForeArm|Hand)/.test(tr.name) && tr.name.endsWith('.quaternion'));
    clips.cordArm = new THREE.AnimationClip('cordArm', clips.cord.duration, arm);
    delete clips.cord;
  }
  const mixer = new THREE.AnimationMixer(model);
  const act = {};
  for (const k of Object.keys(clips)) {
    const a = mixer.clipAction(clips[k]);
    a.play(); a.setEffectiveWeight(0); a.paused = true;   // the intro sets time + weight itself
    act[k] = a;
  }
  // a clip's pose at time t, applied with weight w (weights are normalised by the mixer)
  // three's mixer only writes a bone when its clip value changes, so undo last frame's IK / look first
  const allBones = []; model.traverse(o => { if (o.isBone) allBones.push(o); });
  const snapQ = allBones.map(b => b.quaternion.clone()), snapP = allBones.map(b => b.position.clone());
  let snapped = false;
  function pose(weights, times) {
    if (snapped) allBones.forEach((b, i) => { b.quaternion.copy(snapQ[i]); b.position.copy(snapP[i]); });
    for (const k of Object.keys(act)) {
      const a = act[k], w = weights[k] || 0;
      a.setEffectiveWeight(w);
      a.enabled = w > 0.0001;
      if (times[k] !== undefined) a.time = ((times[k] % clips[k].duration) + clips[k].duration) % clips[k].duration;
    }
    mixer.update(0);
    allBones.forEach((b, i) => { snapQ[i].copy(b.quaternion); snapP[i].copy(b.position); });
    snapped = true;
    root.updateMatrixWorld(true);
  }
  // bend a bone about a world axis (e.g. lean the spine forward), on top of the clip
  function bend(bone, axisWorld, ang) {
    if (Math.abs(ang) < 1e-4) return;
    const pw = bone.parent.getWorldQuaternion(new Q());
    const qa = new Q().setFromAxisAngle(axisWorld.clone().normalize(), ang);
    bone.quaternion.copy(pw.clone().invert().multiply(qa).multiply(pw).multiply(bone.quaternion));
    bone.updateMatrixWorld(true);
  }

  // ---- two-bone arm IK on the clip pose (keeps the clip's twist), blended by w
  const _a = new V3(), _b = new V3(), _c = new V3(), _q = new Q(), _q2 = new Q();
  function swing(bone, childWorld, targetWorld) {
    // rotate bone so its child moves toward targetWorld (minimal rotation, in world space)
    const o = bone.getWorldPosition(_a);
    const from = _b.copy(childWorld).sub(o).normalize();
    const to = _c.copy(targetWorld).sub(o).normalize();
    const qw = _q.setFromUnitVectors(from, to);
    const pw = bone.parent.getWorldQuaternion(_q2);
    // local = parentInv * qw * parent * local
    const local = pw.clone().invert().multiply(qw).multiply(pw).multiply(bone.quaternion);
    bone.quaternion.copy(local);
    bone.updateMatrixWorld(true);
  }
  const NOIK = new URLSearchParams(location.search).has('noik');
  function reach(side, target, w, pole) {
    if (w <= 0.001 || NOIK) return;
    const s = B[side], q1 = s.arm.quaternion.clone(), q2 = s.fore.quaternion.clone(), q3 = s.hand.quaternion.clone();
    const S = s.arm.getWorldPosition(new V3()), E = s.fore.getWorldPosition(new V3()), W = s.hand.getWorldPosition(new V3());
    const a = S.distanceTo(E), b = E.distanceTo(W);
    const d = Math.min(Math.max(target.distanceTo(S), 0.05), (a + b) * 0.995);
    const u = target.clone().sub(S).normalize();
    const p = pole.clone().sub(S); p.sub(u.clone().multiplyScalar(p.dot(u))).normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const Ewant = S.clone().add(u.clone().multiplyScalar(a * cosA)).add(p.multiplyScalar(a * sinA));
    swing(s.arm, E, Ewant);
    swing(s.fore, s.hand.getWorldPosition(new V3()), S.clone().add(u.multiplyScalar(d)));
    if (w < 1) {
      s.arm.quaternion.slerpQuaternions(q1, s.arm.quaternion.clone(), w);
      s.fore.quaternion.slerpQuaternions(q2, s.fore.quaternion.clone(), w);
      s.arm.updateMatrixWorld(true);
    }
    s.hand.quaternion.copy(q3); s.hand.updateMatrixWorld(true);
  }
  // hand frame in world space: f = toward the fingers, ts = toward the thumb side, palm = palm normal
  function handFrame(side) {
    const S = B[side], hand = wp(S.hand), m1 = wp(S.fingers[1][0]);
    const f = m1.clone().sub(hand).normalize();
    const ts = wp(S.fingers[0][0]).sub(wp(S.fingers[3][0])); ts.sub(f.clone().multiplyScalar(ts.dot(f))).normalize();
    const palm = f.clone().cross(ts).multiplyScalar(side === 'R' ? -1 : 1).normalize();
    return { hand, m1, f, ts, palm, len: m1.distanceTo(hand) };
  }
  // fist / pinch: curl each finger about the hand's side axis, toward the palm (sign measured, not assumed)
  const curlSign = {};
  function grip(side, k) {
    if (k <= 0.001) return;
    const S = B[side], F = handFrame(side);
    if (curlSign[side] === undefined) {
      const b = S.fingers[1][0], q0 = b.quaternion.clone(), tip0 = wp(S.fingers[1][2]).dot(F.palm);
      bend(b, F.ts, 0.4); const tip1 = wp(S.fingers[1][2]).dot(F.palm);
      b.quaternion.copy(q0); b.updateMatrixWorld(true);
      curlSign[side] = tip1 > tip0 ? 1 : -1;
    }
    const sg = curlSign[side], ANG = [0.75, 0.95, 0.6];
    for (let fi = 0; fi < 4; fi++) S.fingers[fi].forEach((b, i) => { if (b) bend(b, F.ts, sg * k * ANG[i] * (1 - fi * 0.04)); });
    // thumb closes over the fingers: swing toward the palm about the finger axis, then curl
    const th = S.fingers[4];
    if (th[0]) {
      const q0 = th[0].quaternion.clone(), a0 = wp(th[2]).dot(F.palm);
      bend(th[0], F.f, 0.3); const a1 = wp(th[2]).dot(F.palm);
      th[0].quaternion.copy(q0); th[0].updateMatrixWorld(true);
      const s2 = a1 > a0 ? 1 : -1;
      bend(th[0], F.f, s2 * 0.45 * k);
      if (th[1]) bend(th[1], F.palm.clone().cross(F.f), 0.0);
      [th[1], th[2]].forEach(b => { if (b) bend(b, F.f, s2 * 0.35 * k); });
    }
  }
  // turn the hand (in world space) so its fingers point along fDir and the palm faces palmDir
  function orientHand(side, fDir, palmDir, w) {
    if (w <= 0.001) return;
    const S = B[side], F = handFrame(side);
    const f1 = fDir.clone().normalize(), p1 = palmDir.clone(); p1.sub(f1.clone().multiplyScalar(p1.dot(f1))).normalize();
    const M0 = new THREE.Matrix4().makeBasis(F.f, F.palm, F.f.clone().cross(F.palm));
    const M1 = new THREE.Matrix4().makeBasis(f1, p1, f1.clone().cross(p1));
    const dq = new Q().setFromRotationMatrix(M1.multiply(M0.transpose()));
    const full = new Q().slerp(dq, w);
    const pw = S.hand.parent.getWorldQuaternion(new Q());
    S.hand.quaternion.copy(pw.clone().invert().multiply(full).multiply(pw).multiply(S.hand.quaternion));
    S.hand.updateMatrixWorld(true);
  }
  // the head's own forward axis (rig bones are not all +z): measured once in the standing pose
  let headFwd = null;
  function calibrate() {
    root.updateMatrixWorld(true);
    const rf = new V3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new Q()));
    headFwd = rf.applyQuaternion(B.head.getWorldQuaternion(new Q()).invert()).normalize();
  }
  // turn neck + head toward a world point (blended with the clip, limited)
  function look(target, w) {
    if (!headFwd) return;
    if (w <= 0.001) return;
    for (const [b, share] of [[B.neck, 0.4], [B.head, 0.6]]) {
      const hp = B.head.getWorldPosition(new V3());
      const qh = B.head.getWorldQuaternion(new Q());
      const fwd = headFwd.clone().applyQuaternion(qh);
      const want = target.clone().sub(hp).normalize();
      const ang = Math.min(fwd.angleTo(want), 1.1);
      if (ang < 1e-3) continue;
      const qd = new Q().setFromUnitVectors(fwd, want);
      const qd2 = new Q().slerp(qd, Math.min(1, share * w * 1.1) * ang / fwd.angleTo(want));
      const pw = b.parent.getWorldQuaternion(new Q());
      b.quaternion.copy(pw.clone().invert().multiply(qd2).multiply(pw).multiply(b.quaternion));
      b.updateMatrixWorld(true);
    }
  }
  const wp = (o) => o.getWorldPosition(new V3());
  return { root, model, B, mixer, act, clips, pose, reach, grip, look, wp, calibrate, bend, handFrame, orientHand };
}
