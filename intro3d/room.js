// Phase 1 (v2, realism pass) – the dark room only. No character, no timeline yet.
// Layout matches the approved v1 (room-v1.js). Units are metres.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

RectAreaLightUniformsLib.init();
const q = new URLSearchParams(location.search);
const LOW = q.get('quality') === 'low';
const HIGH = q.get('quality') === 'high';   // heavy extras (contact shadows, floor mirror) only on request
export const room = { onTick: null, camOverride: false, cordOverride: false };
// the Tripo desk scene + chair (model/web/*.glb) replace the coded desk, props and chair; ?set=code shows the old ones
const TRIPO = q.get('set') !== 'code';
room.tripo = TRIPO;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// pixel budget: keep the rendered frame around 2.3 MP, whatever the screen size
let PR = LOW ? 0.8 : Math.min(devicePixelRatio, 1.5, Math.sqrt(2.3e6 / (innerWidth * innerHeight)));
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
// if the browser drops the 3D context (phones with little graphics memory), tell the page so it shows the portfolio
renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  try { if (parent !== window) parent.postMessage({ type: 'intro3d-fail' }, location.origin); } catch (err) {}
});

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
// a very faint studio environment so glossy surfaces have something to reflect
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.06;

// ---------- fixed layout (shared by every later phase) ----------
export const L = TRIPO ? {
  // measured from model/web/room.glb, scaled ×3.33 so the desk top is 0.75 m
  wallZ: -2.9, rightX: 2.8,
  desk: { w: 3.33, d: 0.70, h: 0.75, z: -1.80 },
  monitor: { w: 1.12, h: 0.5, cy: 1.182, z: -1.928, x: -0.012 },
  chair: { x: 0, z: -1.22 },
  pendant: { x: 0.067, y: 1.84, z: -1.617 },
  keyboard: { x: 0.0, y: 0.768, z: -1.63 },
} : {
  wallZ: -2.9, rightX: 2.8,
  desk: { w: 2.4, d: 0.8, h: 0.75, z: -1.75 },
  monitor: { w: 0.9, h: 0.47, cy: 1.11, z: -1.98 },
  chair: { x: 0, z: -1.12 },
  pendant: { x: 0.05, y: 1.64, z: -1.55 },
  keyboard: { x: 0, y: 0.795, z: -1.47 },
};

// ---------- procedural surface textures ----------
function noiseTex({ size = 512, base = [20, 20, 20], amp = 0.2, oct = [6, 24, 96, 320], stretch = [1, 1], repeat = [1, 1], srgb = true }) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, size, size);
  g.imageSmoothingEnabled = true;
  oct.forEach((n, i) => {
    const w = Math.max(2, Math.round(n * stretch[0])), h = Math.max(2, Math.round(n * stretch[1]));
    const s = document.createElement('canvas'); s.width = w; s.height = h;
    const sg = s.getContext('2d'), id = sg.createImageData(w, h);
    for (let p = 0; p < w * h; p++) {
      const k = 1 + (Math.random() - 0.5) * 2 * amp;
      id.data[p * 4] = Math.min(255, base[0] * k);
      id.data[p * 4 + 1] = Math.min(255, base[1] * k);
      id.data[p * 4 + 2] = Math.min(255, base[2] * k);
      id.data[p * 4 + 3] = 255;
    }
    sg.putImageData(id, 0, 0);
    g.globalAlpha = 0.85 / (i + 1);
    g.drawImage(s, 0, 0, size, size);
  });
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

// ---------- materials ----------
const M = {
  wall: new THREE.MeshStandardMaterial({
    map: noiseTex({ size: 1024, base: [16, 23, 20], amp: 0.16 }),
    roughnessMap: noiseTex({ size: 512, base: [235, 235, 235], amp: 0.08, srgb: false }), roughness: 1 }),
  floor: new THREE.MeshStandardMaterial({
    map: noiseTex({ size: 1024, base: [13, 14, 13], amp: 0.3, oct: [8, 40, 160, 512] }),
    roughnessMap: noiseTex({ size: 512, base: [150, 150, 150], amp: 0.35, srgb: false }), roughness: 1,
    transparent: true, opacity: LOW ? 1 : 0.9 }),
  desk: new THREE.MeshStandardMaterial({
    map: noiseTex({ base: [26, 28, 26], amp: 0.12, oct: [4, 16, 64, 256], stretch: [0.15, 1] }),
    roughness: 0.55 }),
  deskPanel: new THREE.MeshStandardMaterial({ color: 0x1b1d1b, roughness: 0.6 }),
  gap: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }),
  plastic: new THREE.MeshStandardMaterial({ color: 0x1c1e1c, roughness: 0.42 }),
  satin: new THREE.MeshStandardMaterial({ color: 0x121312, roughness: 0.3, metalness: 0.1 }),
  fabric: new THREE.MeshStandardMaterial({ map: noiseTex({ size: 256, base: [26, 27, 26], amp: 0.35, oct: [32, 128, 256] }), roughness: 0.95 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.85 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x3a3b3b, roughness: 0.28, metalness: 0.9 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x5a4126, roughness: 0.3, metalness: 0.85 }),
  shade: new THREE.MeshStandardMaterial({ color: 0x0f0f0f, roughness: 0.42, metalness: 0.2, side: THREE.DoubleSide }),
  shadeIn: new THREE.MeshStandardMaterial({ color: 0x6a665d, roughness: 0.6, side: THREE.FrontSide, emissive: 0xffd6a0, emissiveIntensity: 0 }),
  key: new THREE.MeshStandardMaterial({ color: 0x121312, roughness: 0.5 }),
  led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 1.0, 0.42).multiplyScalar(1.25), toneMapped: false }),
  ledSoft: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 1.0, 0.45).multiplyScalar(1.15), toneMapped: false }),
  pencil: new THREE.MeshStandardMaterial({ color: 0xd9a21b, roughness: 0.55 }),
};

function box(w, h, d, mat, x, y, z, parent = scene, rounded = 0) {
  const g = rounded ? new RoundedBoxGeometry(w, h, d, 4, rounded) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function cyl(rt, rb, h, mat, x, y, z, parent = scene, seg = 32) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function rod(a, b, r, mat, parent = scene) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 12), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

// ---------- room shell ----------
if (HIGH) {
  const mirror = new Reflector(new THREE.PlaneGeometry(20, 14), {
    textureWidth: innerWidth * 0.6, textureHeight: innerHeight * 0.6, color: 0x3a3a3a });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, -0.001, 2);
  scene.add(mirror);
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 14), M.floor);
floor.rotation.x = -Math.PI / 2;
floor.position.z = 2;
floor.receiveShadow = true;
scene.add(floor);

const backWall = new THREE.Mesh(new THREE.PlaneGeometry(20, 6), M.wall);
backWall.position.set(0, 3, L.wallZ);
backWall.receiveShadow = true;
scene.add(backWall);

const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), M.wall);
rightWall.rotation.y = -Math.PI / 2;
rightWall.position.set(L.rightX, 3, L.wallZ + 6);
rightWall.receiveShadow = true;
scene.add(rightWall);

// green LED lines (in shallow aluminium channels)
function ledLine(w, h, d, x, y, z, mat = M.led) {
  box(w + 0.01, h + 0.012, d + 0.012, M.metal, x, y, z);
  const l = box(w, h, d, mat, x, y, z + 0.001);
  l.castShadow = false;
  return l;
}
ledLine(L.rightX + 8, 0.014, 0.016, (L.rightX - 8) / 2, 0.012, L.wallZ + 0.012);
box(0.016, 0.014, 8, M.led, L.rightX - 0.012, 0.012, L.wallZ + 4).castShadow = false;
box(0.018, 6, 0.018, M.led, L.rightX - 0.03, 3, L.wallZ + 0.03).castShadow = false;
box(2.05, 0.01, 0.01, M.ledSoft, 0, L.desk.h + 0.03, L.desk.z - L.desk.d / 2 + 0.03).castShadow = false;

const GREEN = 0x19ff7a;
{
  const l = new THREE.RectAreaLight(GREEN, 3, 2.1, 0.04);
  l.position.set(0, L.desk.h + 0.04, L.desk.z - L.desk.d / 2 + 0.03);
  l.lookAt(0, 3, L.wallZ - 0.6);
  scene.add(l);
}

// painted glow beside each LED line
function glowTex(dir) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 256, 0, 0);
  gr.addColorStop(0, 'rgba(40,255,140,0.55)');
  gr.addColorStop(0.18, 'rgba(25,200,110,0.22)');
  gr.addColorStop(0.55, 'rgba(15,120,70,0.06)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'destination-in';
  const ed = g.createLinearGradient(0, 0, 256, 0);
  ed.addColorStop(0, 'rgba(0,0,0,0)'); ed.addColorStop(0.15, '#000'); ed.addColorStop(0.85, '#000'); ed.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = ed; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (dir) { t.center.set(0.5, 0.5); t.rotation = dir; }
  return t;
}
function glow(w, h, pos, rot, strength = 1, dir = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: glowTex(dir), transparent: true, opacity: strength, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(...pos); m.rotation.set(...rot);
  scene.add(m);
  return m;
}
glow(L.rightX + 8, 1.4, [(L.rightX - 8) / 2, 0.7, L.wallZ + 0.004], [0, 0, 0], 0.5);
glow(2.4, 0.7, [0, L.desk.h + 0.35, L.desk.z - L.desk.d / 2 - 0.01], [0, 0, 0], 0.4);
glow(1.2, 6, [L.rightX - 0.6, 3, L.wallZ + 0.005], [0, 0, 0], 0.3, Math.PI / 2);
glow(8, 1.0, [L.rightX - 0.004, 0.5, L.wallZ + 4], [0, -Math.PI / 2, 0], 0.2);

scene.add(new THREE.HemisphereLight(0x1d4a3a, 0x050807, 0.7));
{ const f = new THREE.DirectionalLight(0xa9c9bd, 0.9); f.position.set(1.2, 2.6, 6); scene.add(f); }

const N_PROPS0 = scene.children.length;
// ---------- rug ----------
{
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#24211d'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) for (let x = 0; x < 512; x += 3) {
    const v = 28 + Math.random() * 26 + ((x + y) % 24 < 3 ? 10 : 0) | 0;
    g.fillStyle = `rgb(${v + 6},${v + 3},${v})`;
    g.fillRect(x, y, 2, 2);
  }
  g.strokeStyle = 'rgba(70,62,52,0.5)'; g.lineWidth = 6; g.strokeRect(10, 10, 492, 492);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const rug = new THREE.Mesh(new RoundedBoxGeometry(3.4, 0.012, 1.7, 2, 0.005),
    new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
  rug.position.set(0, 0.006, -1.25);
  rug.receiveShadow = true;
  scene.add(rug);
}

// ---------- desk ----------
const D = L.desk;
box(D.w, 0.045, D.d, M.desk, 0, D.h - 0.0225, D.z, scene, 0.012);
for (const sx of [-1, 1]) {
  const px = sx * (D.w / 2 - 0.27);
  box(0.52, D.h - 0.05, D.d - 0.04, M.desk, px, (D.h - 0.05) / 2, D.z, scene, 0.006);
  // drawer front: recessed panel with a fine shadow gap and a slim pull on top
  box(0.46, D.h - 0.16, 0.012, M.gap, px, (D.h - 0.05) / 2 + 0.01, D.z + D.d / 2 - 0.022);
  box(0.452, D.h - 0.168, 0.016, M.deskPanel, px, (D.h - 0.05) / 2 + 0.01, D.z + D.d / 2 - 0.018, scene, 0.003);
  box(0.16, 0.008, 0.01, M.metal, px, D.h - 0.115, D.z + D.d / 2 - 0.006, scene, 0.003);
}
box(D.w - 1.1, 0.45, 0.018, M.deskPanel, 0, D.h - 0.28, D.z - D.d / 2 + 0.06);

// ---------- monitor ----------
const MO = L.monitor;
const monitor = new THREE.Group();
scene.add(monitor);
box(MO.w, MO.h, 0.012, M.satin, 0, MO.cy, MO.z + 0.008, monitor, 0.004);
box(MO.w - 0.06, MO.h - 0.06, 0.04, M.plastic, 0, MO.cy, MO.z - 0.016, monitor, 0.012);
const screenMat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.55, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 0.3 });
const screen = new THREE.Mesh(new THREE.PlaneGeometry(MO.w - 0.014, MO.h - 0.03), screenMat);
screen.position.set(0, MO.cy + 0.007, MO.z + 0.0145);
monitor.add(screen);
{
  const neck = box(0.065, 0.3, 0.018, M.metal, 0, D.h + 0.14, MO.z - 0.07, monitor, 0.006);
  neck.rotation.x = -0.18;
  box(0.25, 0.01, 0.17, M.metal, 0, D.h + 0.005, MO.z - 0.04, monitor, 0.004);
  // small power LED under the chin
  const pl = box(0.006, 0.003, 0.002, new THREE.MeshBasicMaterial({ color: 0x223322 }), MO.w / 2 - 0.05, MO.cy - MO.h / 2 + 0.006, MO.z + 0.0145, monitor);
  monitor.userData.powerLed = pl;
}
function screenTexture() {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 672;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, c.height);
  bg.addColorStop(0, '#04110c'); bg.addColorStop(1, '#020806');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    for (let x = 0; x <= c.width; x += 8) {
      const y = 410 + Math.sin(x / 230 + k * 0.9) * (70 - k * 14) - k * 30 + Math.sin(x / 90 + k) * 8;
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.lineTo(c.width, c.height); g.lineTo(0, c.height); g.closePath();
    const f = g.createLinearGradient(0, 320, 0, c.height);
    f.addColorStop(0, `rgba(0,220,140,${0.35 - k * 0.09})`);
    f.addColorStop(1, 'rgba(0,40,25,0)');
    g.fillStyle = f; g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const screenOnTex = screenTexture();
const screenGlow = new THREE.RectAreaLight(0x2bffb0, 0, MO.w, MO.h);
screenGlow.position.set(0, MO.cy, MO.z + 0.03);
screenGlow.lookAt(0, MO.cy, 2);
scene.add(screenGlow);

// ---------- keyboard (individual keys) + mouse ----------
{
  const kx = -0.02, kz = D.z + 0.2;
  const base = box(0.44, 0.016, 0.145, M.satin, kx, D.h + 0.008, kz, scene, 0.005);
  base.rotation.x = 0.03;
  const keyG = new RoundedBoxGeometry(0.0225, 0.009, 0.0215, 2, 0.002);
  const layout = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 16; c++) layout.push([c, r, 1]);
  [[0, 4, 1], [1, 4, 1], [2, 4, 1], [3, 4, 7.5], [11.4, 4, 1], [12.4, 4, 1], [13.4, 4, 1], [14.4, 4, 1], [15.4, 4, 0.6]]
    .forEach(k => layout.push(k));
  const keys = new THREE.InstancedMesh(keyG, M.key, layout.length);
  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
  layout.forEach(([c, r, w], i) => {
    const pitch = 0.0255;
    pos.set(kx - 0.19 + c * pitch + (w - 1) * pitch / 2, D.h + 0.021 + r * 0.0008, kz - 0.055 + r * 0.0245);
    scl.set(w > 1 ? (w * pitch - 0.003) / 0.0225 : w, 1, 1);
    m4.compose(pos, quat, scl);
    keys.setMatrixAt(i, m4);
  });
  keys.castShadow = keys.receiveShadow = true;
  scene.add(keys);

  const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 16), M.satin);
  mouse.scale.set(1, 0.42, 1.65);
  mouse.position.set(0.34, D.h + 0.011, kz + 0.01);
  mouse.castShadow = true;
  scene.add(mouse);
  const pad = box(0.26, 0.003, 0.22, M.fabric, 0.36, D.h + 0.0015, kz + 0.01, scene, 0.001);
  pad.receiveShadow = true;
}

// ---------- desk lamp (left) ----------
{
  const bx = TRIPO ? -0.97 : -0.82, bz = TRIPO ? -1.62 : D.z - 0.05;
  cyl(0.095, 0.105, 0.022, M.bronze, bx, D.h + 0.011, bz);
  cyl(0.02, 0.025, 0.03, M.metal, bx, D.h + 0.035, bz);
  const elbow = [bx - 0.08, D.h + 0.36, bz - 0.02];
  const head = [bx + 0.16, D.h + (TRIPO ? 0.54 : 0.43), bz + 0.02];
  for (const o of [-0.012, 0.012]) {
    rod([bx, D.h + 0.05, bz + o], [elbow[0], elbow[1], elbow[2] + o], 0.0055, M.metal);
    rod([elbow[0], elbow[1], elbow[2] + o], [head[0], head[1], head[2] + o], 0.0055, M.metal);
  }
  rod([bx + 0.01, D.h + 0.1, bz], [elbow[0] + 0.02, elbow[1] - 0.1, elbow[2]], 0.004, M.bronze); // spring
  const j = cyl(0.016, 0.016, 0.04, M.metal, ...elbow); j.rotation.x = Math.PI / 2;
  const shadeG = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.08, 0.13, 32, 1, true), M.shade);
  shadeG.position.set(head[0] + 0.045, head[1] - 0.025, head[2]);
  shadeG.rotation.z = 0.95;
  shadeG.castShadow = true;
  scene.add(shadeG);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.079, 0.128, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xcfc6b5, side: THREE.BackSide, emissive: 0xffc07a, emissiveIntensity: 0.6 }));
  inner.position.copy(shadeG.position); inner.rotation.copy(shadeG.rotation);
  scene.add(inner);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.35).multiplyScalar(2.2), toneMapped: false }));
  bulb.position.set(head[0] + 0.07, head[1] - 0.045, head[2]);
  scene.add(bulb);
  const lamp = new THREE.SpotLight(0xffb46a, 2.2, 3, 0.75, 0.75, 2);
  lamp.position.copy(bulb.position);
  lamp.target.position.set(bx + 0.45, D.h, bz + 0.15);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0005;
  scene.add(lamp, lamp.target);
}

// pencil cup, speaker puck, headphone stand
{
  const cx = -0.56, cz = D.z - 0.12;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.1, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1a1b1a, roughness: 0.5, side: THREE.DoubleSide }));
  cup.position.set(cx, D.h + 0.05, cz); cup.castShadow = true; scene.add(cup);
  cyl(0.038, 0.038, 0.004, M.plastic, cx, D.h + 0.002, cz);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    rod([cx + Math.cos(a) * 0.012, D.h + 0.02, cz + Math.sin(a) * 0.012],
      [cx + Math.cos(a) * 0.03, D.h + 0.15 + (i % 2) * 0.012, cz + Math.sin(a) * 0.03], 0.0035, M.pencil);
  }
  cyl(0.05, 0.052, 0.05, M.fabric, 0.55, D.h + 0.025, D.z - 0.1);
  cyl(0.05, 0.05, 0.004, M.satin, 0.55, D.h + 0.052, D.z - 0.1);

  const hx = 0.78, hz = D.z - 0.12;
  cyl(0.065, 0.07, 0.014, M.satin, hx, D.h + 0.007, hz);
  cyl(0.008, 0.008, 0.25, M.bronze, hx, D.h + 0.13, hz);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.01, 12, 40, Math.PI), M.satin);
  band.position.set(hx, D.h + 0.2, hz); band.castShadow = true; scene.add(band);
  const pad = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 10, 30, Math.PI * 0.5), M.fabric);
  pad.position.copy(band.position); pad.rotation.z = Math.PI * 0.25; scene.add(pad);
  for (const s of [-1, 1]) {
    const cupH = cyl(0.046, 0.046, 0.03, M.satin, hx + s * 0.085, D.h + 0.15, hz, scene);
    cupH.rotation.z = Math.PI / 2;
    const cush = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.012, 10, 28), M.fabric);
    cush.position.set(hx + s * 0.068, D.h + 0.15, hz); cush.rotation.y = Math.PI / 2; scene.add(cush);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0035, 8, 40), M.led);
  ring.position.set(hx + 0.1015, D.h + 0.15, hz);
  ring.rotation.y = Math.PI / 2;
  scene.add(ring);
}

const N_PROPS1 = scene.children.length;
// ---------- office chair: curved see-through mesh back, waterfall seat ----------
const chair = new THREE.Group();
chair.position.set(L.chair.x, 0, L.chair.z);
scene.add(chair);
{
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3;
    const leg = box(0.29, 0.026, 0.045, M.satin, Math.cos(a) * 0.15, 0.078, Math.sin(a) * 0.15, chair, 0.01);
    leg.rotation.y = -a;
    const c = new THREE.Group();
    c.position.set(Math.cos(a) * 0.29, 0.03, Math.sin(a) * 0.29);
    c.rotation.y = -a + Math.PI / 2;
    chair.add(c);
    for (const o of [-0.012, 0.012]) {
      const w = cyl(0.026, 0.026, 0.012, M.rubber, o, 0, 0, c, 20);
      w.rotation.z = Math.PI / 2;
    }
    box(0.012, 0.03, 0.02, M.satin, 0, 0.03, 0, c);
  }
  cyl(0.04, 0.045, 0.06, M.satin, 0, 0.1, 0, chair);
  cyl(0.02, 0.02, 0.24, M.metal, 0, 0.24, 0, chair);
  cyl(0.032, 0.03, 0.12, M.satin, 0, 0.18, 0, chair);
  box(0.24, 0.04, 0.22, M.satin, 0, 0.38, 0, chair, 0.01); // mechanism
  box(0.5, 0.075, 0.47, M.fabric, 0, 0.435, 0, chair, 0.035);
  box(0.46, 0.02, 0.43, M.satin, 0, 0.395, 0, chair, 0.01);

  // backrest
  const back = new THREE.Group();
  back.position.set(0, 0.73, 0.235);
  back.rotation.x = 0.1;
  chair.add(back);
  const W = 0.44, H = 0.42, CURVE = 0.9;
  const bend = x => -CURVE * x * x;
  {
    const g = new THREE.PlaneGeometry(W, H, 32, 16);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, bend(p.getX(i)));
    g.computeVertexNormals();
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const cg = c.getContext('2d');
    cg.fillStyle = '#000'; cg.fillRect(0, 0, 128, 128);
    cg.strokeStyle = '#fff'; cg.lineWidth = 4.6;
    for (let i = 0; i <= 128; i += 8) {
      cg.beginPath(); cg.moveTo(i, 0); cg.lineTo(i, 128); cg.stroke();
      cg.beginPath(); cg.moveTo(0, i); cg.lineTo(128, i); cg.stroke();
    }
    const at = new THREE.CanvasTexture(c);
    at.wrapS = at.wrapT = THREE.RepeatWrapping; at.repeat.set(14, 13); at.anisotropy = 8;
    const meshMat = new THREE.MeshStandardMaterial({ color: 0x1a1b1a, roughness: 0.75, alphaMap: at, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const sheet = new THREE.Mesh(g, meshMat);
    sheet.castShadow = true;
    back.add(sheet);
    // darker inner layer so the mesh reads as layered fabric, not a sieve
    const under = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 1, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    under.position.z = -0.01;
    back.add(under);
  }
  {
    const r = 0.08, pts = [];
    const hw = W / 2, hh = H / 2;
    const corner = (cx, cy, a0) => { for (let k = 0; k <= 6; k++) { const a = a0 + k / 6 * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    corner(hw - r, hh - r, 0); corner(-hw + r, hh - r, Math.PI / 2);
    corner(-hw + r, -hh + r, Math.PI); corner(hw - r, -hh + r, Math.PI * 1.5);
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, bend(x))), true);
    const frame = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.013, 10, true), M.satin);
    frame.castShadow = true;
    back.add(frame);
  }
  box(0.22, 0.06, 0.03, M.satin, 0, -0.12, 0.015, back, 0.015); // lumbar
  const spine = box(0.06, 0.3, 0.03, M.satin, 0, 0.5, 0.25, chair, 0.012);
  spine.rotation.x = 0.1;

  for (const s of [-1, 1]) {
    const post = box(0.028, 0.17, 0.05, M.satin, s * 0.265, 0.55, 0.03, chair, 0.008);
    post.rotation.z = -s * 0.06;
    box(0.075, 0.028, 0.25, M.fabric, s * 0.272, 0.645, 0.01, chair, 0.012);
  }
}

// ---------- pendant lamp + pull cord ----------
const P = L.pendant;
const pendant = new THREE.Group();
pendant.position.set(P.x, P.y, P.z);
scene.add(pendant);
{
  const prof = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    prof.push(new THREE.Vector2(0.03 + 0.2 * Math.sin(t * Math.PI / 2), 0.17 * Math.cos(t * Math.PI / 2)));
  }
  prof.push(new THREE.Vector2(0.236, 0));
  const shade = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), M.shade);
  shade.castShadow = true;
  pendant.add(shade);
  const inner = new THREE.Mesh(new THREE.LatheGeometry(prof.map(v => new THREE.Vector2(Math.max(0.001, v.x - 0.006), v.y - 0.004)), 64), M.shadeIn);
  pendant.add(inner);
  cyl(0.032, 0.032, 0.06, M.shade, 0, 0.2, 0, pendant);
  cyl(0.012, 0.012, 0.03, M.bronze, 0, 0.245, 0, pendant);
  rod([0, 0.26, 0], [0, 4, 0], 0.0028, M.rubber, pendant);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.0035, 6, 96), M.bronze);
  rim.rotation.x = Math.PI / 2;
  pendant.add(rim);
}
const PEND_SHADE = pendant.children.length;
const bulbOff = new THREE.Color(0.09, 0.08, 0.06);
const bulbOn = new THREE.Color(1, 0.82, 0.55).multiplyScalar(4);
const bulbMat = new THREE.MeshBasicMaterial({ color: bulbOff.clone(), toneMapped: false });
const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 24, 16), bulbMat);
bulb.position.y = 0.04;
pendant.add(bulb);
const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.228, 64),
  new THREE.MeshBasicMaterial({ color: 0xffe2b5, transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide }));
glowDisc.rotation.x = Math.PI / 2;
glowDisc.position.y = 0.004;
pendant.add(glowDisc);

const cord = new THREE.Group();
cord.position.set(TRIPO ? 0.227 : 0.19, TRIPO ? -0.01 : 0, TRIPO ? 0.0 : 0.02);
pendant.add(cord);
const CORD = TRIPO ? 0.5 : 0.26;    // bead at face height: reachable from the chair with a bent elbow
const cordMat = M.bronze.clone(); cordMat.color.multiplyScalar(1.6);
const cordRod = rod([0, 0, 0], [0, -CORD, 0], TRIPO ? 0.0024 : 0.0016, cordMat, cord);
// pull bead glows faintly so it reads in the dark room before the light is on
const beadMat = M.bronze.clone(); beadMat.emissive = new THREE.Color(0xffb35a); beadMat.emissiveIntensity = TRIPO ? 0.55 : 0;
const bead = new THREE.Mesh(new THREE.SphereGeometry(TRIPO ? 0.012 : 0.008, 12, 8), beadMat);
bead.position.y = -CORD - 0.01; bead.scale.y = 1.5;
cord.add(bead);

const spot = new THREE.SpotLight(0xffc98a, 0, 6, 0.85, 0.8, 2);
spot.position.set(P.x, P.y + 0.03, P.z);
spot.target.position.set(P.x, 0, P.z + 0.35);
spot.castShadow = true;
spot.shadow.mapSize.set(1024, 1024);
spot.shadow.bias = -0.0004;
spot.shadow.normalBias = 0.01;
scene.add(spot, spot.target);
const wallWarm = new THREE.PointLight(0xffb060, 0, 3.2, 2);
wallWarm.position.set(P.x, P.y - 0.25, L.wallZ + 0.5);
scene.add(wallWarm);

const warmHalo = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 70, 6, 128, 120, 128);
  gr.addColorStop(0, 'rgba(255,190,110,0.9)'); gr.addColorStop(0.35, 'rgba(220,140,60,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({
    map: t, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(P.x, P.y - 0.55, L.desk.z - L.desk.d / 2 - 0.02);
  scene.add(m);
  return m;
})();

// soft visible beam under the shade + slow dust in it
const beamMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uOp: { value: 0 }, uCol: { value: new THREE.Color(1, 0.74, 0.45) } },
  vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
    void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uOp; uniform vec3 uCol; varying float vY; varying vec3 vN; varying vec3 vV;
    void main(){ float edge = pow(abs(dot(vN, vV)), 2.5); float fall = pow(vY, 2.2); gl_FragColor = vec4(uCol * edge * fall * uOp, 1.); }`,
});
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.85, 1.5, 64, 1, true), beamMat);
beam.position.set(P.x, P.y - 0.75, P.z + 0.1);
scene.add(beam);

const DUST = 260;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(DUST * 3), dustSeed = new Float32Array(DUST);
for (let i = 0; i < DUST; i++) {
  const y = Math.random(), r = (0.2 + 0.6 * (1 - y)) * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
  dustPos[i * 3] = P.x + Math.cos(a) * r;
  dustPos[i * 3 + 1] = P.y - 0.05 - (1 - y) * 1.4;
  dustPos[i * 3 + 2] = P.z + 0.1 + Math.sin(a) * r;
  dustSeed[i] = Math.random() * 100;
}
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustMat = new THREE.PointsMaterial({ color: 0xffd9a8, size: 0.0045, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const dust = new THREE.Points(dustGeo, dustMat);
scene.add(dust);

// ---------- cameras ----------
const camera = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 0.05, 50);
export const VIEWS = {
  wide: { pos: [0, 1.0, 2.75], look: [0, 1.0, -2], hfov: 56 },
  shoulder: { pos: [0.32, 1.32, 0.05], look: [0, 1.06, -1.98], hfov: 52 },
};
let view = q.get('view') === 'shoulder' ? 'shoulder' : 'wide';
function applyView() {
  const v = VIEWS[view];
  camera.position.set(...v.pos);
  camera.lookAt(...v.look);
  const a = innerWidth / innerHeight;
  const vf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(v.hfov) / 2) / a);
  camera.fov = Math.max(THREE.MathUtils.radToDeg(vf), 24);
  camera.aspect = a;
  camera.updateProjectionMatrix();
}

// ---------- post: contact shadows, bloom, film finish ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
let gtao = null;
if (HIGH) {
  gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 0.9;
  gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 16 });
  composer.addPass(gtao);
  // keep light effects (beam, glow planes, dust) out of the contact-shadow pass
  const fx = [];
  scene.traverse(o => { if (o.material && (o.material.blending === THREE.AdditiveBlending)) fx.push(o); });
  const gtaoRender = gtao.render.bind(gtao);
  gtao.render = (...a) => {
    const vis = fx.map(o => o.visible);
    fx.forEach(o => { o.visible = false; });
    gtaoRender(...a);
    fx.forEach((o, i) => { o.visible = vis[i]; });
  };
}
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.4, 1.0));
composer.addPass(new OutputPass());
const film = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5; d.x *= 1.4;
      c.rgb *= clamp(1.0 - dot(d, d) * 0.85, 0.0, 1.0);
      c.rgb += (h(gl_FragCoord.xy + fract(uTime) * 917.0) - 0.5) * 0.022;
      gl_FragColor = c;
    }`,
});
composer.addPass(film);

// ---------- Tripo models ----------
room.chairInfo = { seatY: 0.48, seatZ: 0.06, grip: [0.16, 0.98, 0.25] };
if (TRIPO) {
  const ld = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const prep = (o) => o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (m.material) m.material.envMapIntensity = 0.25; } });
  const [rg, cg] = await Promise.all([ld.loadAsync(`model/web/room${LOW ? '-m' : ''}.glb`), ld.loadAsync(`model/web/chair${LOW ? '-m' : ''}.glb`)]);
  // cut the cord baked into the Tripo shade (our own pull cord replaces it): drop triangles inside its box
  rg.scene.updateMatrixWorld(true);
  rg.scene.traverse(m => {
    if (!m.isMesh || !m.geometry.index) return;
    const P = m.geometry.attributes.position, I = m.geometry.index, v = new THREE.Vector3();
    let ymin = 9;
    const inBox = i => { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); ymin = Math.min(ymin, v.y);
      return v.x > 0.068 && v.x < 0.102 && v.z > -0.052 && v.z < -0.012 && v.y > 0.48 && v.y < 0.565; };
    let cut = 0;
    for (let t = 0; t < I.count; t += 3) {
      ymin = 9;
      const a = inBox(I.getX(t)), b = inBox(I.getX(t + 1)), c = inBox(I.getX(t + 2));
      if (a && b && c && ymin < 0.538) { I.setX(t + 1, I.getX(t)); I.setX(t + 2, I.getX(t)); cut++; }   // rim triangles sit at ≥0.541
    }
    if (cut) I.needsUpdate = true;
    room.bakedCordCut = (room.bakedCordCut || 0) + cut;
  });
  const set = rg.scene; set.scale.setScalar(3.33); set.position.set(0, 0, -1.517); prep(set); scene.add(set);
  // hide the coded desk, monitor body, lamp body, props and rug (lights stay)
  for (const o of scene.children.slice(N_PROPS0, N_PROPS1)) {
    if (o === monitor) o.children.forEach(c => { c.visible = c === screen; });
    else if (!o.isLight && !(o.parent && o.parent.isLight)) o.visible = false;
  }
  monitor.position.x = L.monitor.x;
  pendant.children.slice(0, PEND_SHADE).forEach(c => { c.visible = false; });
  chair.children.forEach(c => { c.visible = false; });
  const ch = cg.scene; ch.scale.setScalar(1.05); prep(ch); chair.add(ch);
  // seat top 0.46 → 0.483 m; seat centre at local z -0.085 (front faces -z); backrest top 0.99 at z 0.25
  room.chairInfo = { seatY: 0.483, seatZ: -0.085, grip: [0.318, 0.945, 0.085] };   // backrest's outer right edge at chest height (scaled)
  room.setModel = set; room.chairModel = ch;
}

// ---------- states ----------
const state = { bulb: false, monitor: false };
function setBulb(on) {
  state.bulb = on;
  bulbMat.color.copy(on ? bulbOn : bulbOff);
  glowDisc.material.opacity = on ? 0.92 : 0;
  M.shadeIn.emissiveIntensity = on ? 0.9 : 0;
  spot.intensity = on ? 13 : 0;
  wallWarm.intensity = on ? 2.4 : 0;
  warmHalo.material.opacity = on ? 0.5 : 0;
  beamMat.uniforms.uOp.value = on ? 0.12 : 0;
  beam.visible = dust.visible = on;
  dustMat.opacity = on ? 0.4 : 0;
}
function setMonitor(on) {
  state.monitor = on;
  screenMat.emissiveIntensity = on ? room.screenLevel : 0;   // texture stays bound: no shader rebuild
  screenGlow.intensity = on ? 2.2 : 0;
  monitor.userData.powerLed.material.color.set(on ? 0x2bff9a : 0x223322);
}
screenMat.emissiveMap = screenOnTex;
room.screenLevel = 1.15;
// warm up every shader once (light on, monitor on) so nothing stalls mid-scene
setBulb(true); setMonitor(true);
renderer.compile(scene, camera);
composer.render();
setBulb(q.get('bulb') === 'on');
setMonitor(q.get('monitor') === 'on');
applyView();

const btns = document.querySelectorAll('#dbg button');
function syncBtns() {
  btns.forEach(b => b.classList.toggle('on', b.dataset.k === 'view' ? view === 'shoulder' : state[b.dataset.k]));
}
btns.forEach(b => b.addEventListener('click', () => {
  if (b.dataset.k === 'bulb') setBulb(!state.bulb);
  if (b.dataset.k === 'monitor') setMonitor(!state.monitor);
  if (b.dataset.k === 'view') { view = view === 'wide' ? 'shoulder' : 'wide'; applyView(); }
  syncBtns();
}));
syncBtns();
if (q.get('ui') === '0') document.getElementById('dbg').style.display = 'none';

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  applyView();
});
// adaptive resolution: if frames get slow, render fewer pixels (never below 0.6x)
let ema = 16, lastF = 0, coolUntil = 1.5;
function adapt(t) {
  const now = performance.now();
  if (lastF) ema += (Math.min(100, now - lastF) - ema) * 0.08;
  lastF = now;
  if (t > coolUntil && ema > 25 && PR > 0.82) {
    PR = Math.max(0.8, PR * 0.88);
    renderer.setPixelRatio(PR); composer.setPixelRatio(PR);
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    coolUntil = t + 1.2; ema = 16;
  }
}
document.addEventListener('visibilitychange', () => { lastF = 0; ema = 16; });

const t0 = performance.now();
renderer.setAnimationLoop(() => {
  const t = (performance.now() - t0) / 1000;
  if (view === 'wide' && !room.camOverride) {
    const v = VIEWS.wide, k = Math.min(t / 12, 1);
    camera.position.set(v.pos[0], v.pos[1], v.pos[2] - 0.35 * (1 - Math.pow(1 - k, 2)));
    camera.lookAt(...v.look);
  }
  if (!room.cordOverride) cord.rotation.z = Math.sin(t * 1.3) * 0.015;
  if (state.bulb) {
    const p = dustGeo.attributes.position;
    for (let i = 0; i < DUST; i++) {
      const s = dustSeed[i];
      p.array[i * 3] += Math.sin(t * 0.3 + s) * 0.00012;
      p.array[i * 3 + 1] += Math.sin(t * 0.2 + s * 1.7) * 0.0001 - 0.00004;
      p.array[i * 3 + 2] += Math.cos(t * 0.25 + s) * 0.00012;
      if (p.array[i * 3 + 1] < P.y - 1.5) p.array[i * 3 + 1] = P.y - 0.08;
    }
    p.needsUpdate = true;
  }
  if (room.onTick) room.onTick(t);
  film.uniforms.uTime.value = t;
  composer.render();
  adapt(t);
});

function setCordPull(d) {
  cordRod.scale.y = (CORD + d) / CORD;
  cordRod.position.y = -(CORD + d) / 2;
  bead.position.y = -CORD - 0.01 - d;
}
Object.assign(room, { scene, camera, renderer, chair, cord, bead, pendant, monitor, screen, screenMat, screenGlow, setBulb, setMonitor, setCordPull, L, VIEWS, gtao, state, getPR: () => PR });
window.__room = room;
