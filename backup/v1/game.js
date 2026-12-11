// =====================================================================
//  MISIL RETRO — Ataque antibuque en primera persona
//  Three.js r159 (build clásico) · render low-poly a baja resolución
// =====================================================================
'use strict';
(() => {
THREE.ColorManagement.enabled = false;

// ---------------------------------------------------------------------
//  Utilidades
// ---------------------------------------------------------------------
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const randDir = () => new V3(gauss(), gauss(), gauss()).normalize();
const ZF = new V3(0, 0, 1);
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
function rotateToward(v, target, maxAng) {          // v y target unitarios; modifica v; devuelve el ángulo previo
  const ang = v.angleTo(target);
  if (ang <= maxAng || ang < 1e-6) { v.copy(target); return ang; }
  _q1.setFromUnitVectors(v, target);
  _q2.identity().slerp(_q1, maxAng / ang);
  v.applyQuaternion(_q2).normalize();
  return ang;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem('misil_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('misil_' + k, JSON.stringify(v)); } catch (e) {} },
};
const settings = Object.assign({ invert: false, res: 1, mute: false }, store.get('settings', {}));
const saveSettings = () => store.set('settings', settings);

// ---------------------------------------------------------------------
//  Configuración del juego
// ---------------------------------------------------------------------
const FUEL = 45, BASE_SPEED = 235, BOOST_SPEED = 345, BULLET_SPEED = 1050;
const MAX_YAW = 1.25, MAX_PITCH = 1.05, RADAR_ALT = 40, MOUSE_SENS = 0.0022, CIWS_MIN = 250;
const RES = [180, 240, 360];
const LIGHT = Math.PI;   // r155+ usa luces físicas: compensamos para colores "clásicos"

const PALETTES = {
  day: { top: 0x2a6fc0, hor: 0xbcd6e8, bot: 0x8fb0c4, fog: 0xa9c6dc, fogNear: 500, fogFar: 6800,
    sea: 0x1f5a85, seaSpec: 0x557799, sun: 0xfff4d0, sunDir: [0.45, 0.55, -0.6], sunI: 1.0,
    hemiSky: 0xcfe6ff, hemiGround: 0x2a4a5a, hemiI: 0.6, cloud: 0xf2f4f6, specks: 0xffffff, stars: false, halo: 0.25 },
  sunset: { top: 0x23285a, hor: 0xf08a4b, bot: 0x6b4a5a, fog: 0xd98a62, fogNear: 300, fogFar: 5800,
    sea: 0x2a3f66, seaSpec: 0xffa060, sun: 0xffc070, sunDir: [-0.15, 0.1, -1], sunI: 1.1,
    hemiSky: 0xffc59a, hemiGround: 0x2b2b44, hemiI: 0.55, cloud: 0xf3a98a, specks: 0xffe0c0, stars: false, halo: 0.35 },
  night: { top: 0x02040c, hor: 0x16233f, bot: 0x0a1020, fog: 0x111c33, fogNear: 200, fogFar: 4200,
    sea: 0x0e2840, seaSpec: 0x6688cc, sun: 0xdde6ff, sunDir: [0.5, 0.45, -0.7], sunI: 0.5,
    hemiSky: 0x5a6a9a, hemiGround: 0x0a0a14, hemiI: 0.5, cloud: 0x3a4258, specks: 0x8899bb, stars: true, halo: 0.12 },
};

const LEVELS = [
  { name: 'FRAGATA', desc: 'Patrulla aislada a mediodía. Un CIWS y defensa SAM ligera.',
    pal: 'day', target: 'frigate', ciws: 1, sam: true, escorts: 0, shipSpeed: 9, zig: 0, startDist: 5200,
    ciwsCfg: { range: 1400, spread: 0.011, slew: 1.3, rate: 36, lead: 0.0, dmg: 5 },
    samCfg: { interval: 8, max: 1, speed: 270, turn: 0.75, flareP: 0.85, dmg: 50, range: 4000 } },
  { name: 'DESTRUCTOR', desc: 'Destructor en zigzag al atardecer. Dos CIWS y salvas SAM.',
    pal: 'sunset', target: 'destroyer', ciws: 2, sam: true, escorts: 0, shipSpeed: 13, zig: 0.45, startDist: 5600,
    ciwsCfg: { range: 1600, spread: 0.0095, slew: 1.7, rate: 38, lead: 0.25, dmg: 4 },
    samCfg: { interval: 5.5, max: 2, speed: 290, turn: 0.9, flareP: 0.7, dmg: 55, range: 4300 } },
  { name: 'CRUCERO', desc: 'Crucero de mando nocturno escoltado por dos fragatas.',
    pal: 'night', target: 'cruiser', ciws: 3, sam: true, escorts: 2, shipSpeed: 15, zig: 0.5, startDist: 6000,
    ciwsCfg: { range: 1800, spread: 0.0092, slew: 2.1, rate: 35, lead: 0.4, dmg: 4 },
    samCfg: { interval: 4.2, max: 3, speed: 305, turn: 1.0, flareP: 0.6, dmg: 60, range: 4500 } },
];

const SHIP_TYPES = {
  frigate:   { L: 110, B: 14, H: 6, draft: 4, hull: 0x59636b, deck: 0x6c757c, sup: 0x8b949a },
  destroyer: { L: 150, B: 18, H: 7, draft: 5, hull: 0x4f5961, deck: 0x646d74, sup: 0x8a9399 },
  cruiser:   { L: 185, B: 21, H: 8, draft: 6, hull: 0x4a535b, deck: 0x5f686f, sup: 0x868f95 },
};

// ---------------------------------------------------------------------
//  Render: baja resolución + post-proceso (tramado y cuantización)
// ---------------------------------------------------------------------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x000000, 500, 6000);
const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.5, 9500);
camera.rotation.order = 'YXZ';

const timeU = { value: 0 };
const snapU = { value: new THREE.Vector2(100, 60) };

const SNAP_GLSL = `#include <project_vertex>
  if (gl_Position.w > 0.0) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + 0.5) / uSnap * gl_Position.w;`;

function retro(mat) {                       // vértices "temblorosos" estilo consola de 32 bits
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = snapU;
    sh.vertexShader = 'uniform vec2 uSnap;\n' + sh.vertexShader.replace('#include <project_vertex>', SNAP_GLSL);
  };
  return mat;
}
const lam = (color, extra = {}) => retro(new THREE.MeshLambertMaterial(Object.assign({ color, flatShading: true }, extra)));
const basic = (color, extra = {}) => retro(new THREE.MeshBasicMaterial(Object.assign({ color }, extra)));

const rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const postMat = new THREE.ShaderMaterial({
  uniforms: {
    tDiffuse: { value: rt.texture }, uRes: { value: new THREE.Vector2(4, 4) }, uTime: timeU,
    uNoise: { value: 0 }, uFlash: { value: 0 }, uLevels: { value: 22 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime, uNoise, uFlash, uLevels;
    varying vec2 vUv;
    float h12(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float bayer2(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
    float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
    void main(){
      vec2 uv = vUv;
      vec2 px = floor(uv * uRes);
      float line = floor(uv.y * uRes.y);
      uv.x += (h12(vec2(line, floor(uTime * 24.0))) - 0.5) * uNoise * uNoise * 0.09;
      vec3 c = texture2D(tDiffuse, uv).rgb;
      float n = h12(px + fract(uTime * 7.31) * 97.0);
      c = mix(c, vec3(n * 0.9 + 0.05), clamp(uNoise, 0.0, 1.0) * 0.85);
      c += vec3(1.0, 0.25, 0.1) * uFlash * 0.45;
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.85;
      float d = bayer4(px) - 0.5;
      c = floor(c * uLevels + d + 0.5) / uLevels;
      gl_FragColor = vec4(c, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
postQuad.frustumCulled = false;
postScene.add(postQuad);

// HUD
const hud = document.getElementById('hud');
const hc = hud.getContext('2d');
let HW = 800, HH = 450;

function resize() {
  const h = RES[settings.res];
  const w = Math.max(160, Math.round(h * innerWidth / innerHeight));
  renderer.setSize(w, h, false);
  rt.setSize(w, h);
  postMat.uniforms.uRes.value.set(w, h);
  snapU.value.set(w / 3, h / 3);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  HW = innerWidth; HH = innerHeight;
  hud.width = Math.round(HW * dpr); hud.height = Math.round(HH * dpr);
  hc.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);

// ---------------------------------------------------------------------
//  Entorno: cielo, sol, estrellas, mar, luces, partículas de velocidad
// ---------------------------------------------------------------------
const hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 1);
const sunLight = new THREE.DirectionalLight(0xffffff, 1);
scene.add(hemi, sunLight);
const sunDir = new V3(0, 1, 0);

const SKY_R = 8200;
const skyGeo = new THREE.SphereGeometry(SKY_R, 24, 14);
skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(skyGeo.attributes.position.count * 3), 3));
const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
sky.renderOrder = -10;
scene.add(sky);

const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(280, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, depthWrite: false }));
const sunHalo = new THREE.Mesh(new THREE.CircleGeometry(640, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, depthWrite: false, transparent: true, opacity: 0.25 }));
sunDisc.renderOrder = -8; sunHalo.renderOrder = -9;
scene.add(sunHalo, sunDisc);

const stars = (() => {
  const n = 500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = new V3(gauss(), Math.abs(gauss()) + 0.05, gauss()).normalize().multiplyScalar(7800);
    p.set([d.x, d.y, d.z], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2, sizeAttenuation: false, fog: false, depthWrite: false }));
  pts.renderOrder = -9;
  scene.add(pts); return pts;
})();

const WAVE_GLSL = `
float waveH(vec2 p, float t){
  return sin(p.x * 0.021 + t * 1.1) * 1.7 + sin(p.y * 0.026 - t * 0.9) * 1.4
       + sin((p.x + p.y) * 0.043 + t * 1.7) * 0.7 + sin((p.x * 0.7 - p.y) * 0.061 - t * 2.1) * 0.4;
}`;
function waveH(x, z, t) {
  return Math.sin(x * 0.021 + t * 1.1) * 1.7 + Math.sin(z * 0.026 - t * 0.9) * 1.4
       + Math.sin((x + z) * 0.043 + t * 1.7) * 0.7 + Math.sin((x * 0.7 - z) * 0.061 - t * 2.1) * 0.4;
}
const SEA_SIZE = 15000, SEA_CELL = 100;
const seaGeo = new THREE.PlaneGeometry(SEA_SIZE, SEA_SIZE, SEA_SIZE / SEA_CELL, SEA_SIZE / SEA_CELL);
seaGeo.rotateX(-Math.PI / 2);
const seaMat = new THREE.MeshPhongMaterial({ color: 0x1f5a85, specular: 0x557799, shininess: 28, flatShading: true });
seaMat.onBeforeCompile = (sh) => {
  sh.uniforms.uSnap = snapU; sh.uniforms.uTime = timeU;
  sh.vertexShader = 'uniform vec2 uSnap; uniform float uTime;\n' + WAVE_GLSL + '\n' + sh.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 wxz = (modelMatrix * vec4(position, 1.0)).xz;
      transformed.y += waveH(wxz, uTime);`)
    .replace('#include <project_vertex>', SNAP_GLSL);
};
const sea = new THREE.Mesh(seaGeo, seaMat);
scene.add(sea);

const SPECK_N = 140, SPECK_R = 220;
const speckGeo = new THREE.BufferGeometry();
speckGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPECK_N * 3), 3));
const speckMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1, sizeAttenuation: false, transparent: true, opacity: 0.7 });
const specks = new THREE.Points(speckGeo, speckMat);
specks.frustumCulled = false;
scene.add(specks);

let currentPal = PALETTES.day;
function applyPalette(pal) {
  currentPal = pal;
  const pos = skyGeo.attributes.position, col = skyGeo.attributes.color;
  const top = new THREE.Color(pal.top), hor = new THREE.Color(pal.hor), bot = new THREE.Color(pal.bot), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / SKY_R;
    if (y >= 0) c.copy(hor).lerp(top, Math.pow(y, 0.55)); else c.copy(hor).lerp(bot, Math.min(1, -y * 5));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  scene.fog.color.set(pal.fog); scene.fog.near = pal.fogNear; scene.fog.far = pal.fogFar;
  renderer.setClearColor(pal.fog);
  seaMat.color.set(pal.sea); seaMat.specular.set(pal.seaSpec);
  sunDir.set(...pal.sunDir).normalize();
  sunLight.color.set(pal.sun); sunLight.intensity = pal.sunI * LIGHT;
  sunLight.position.copy(sunDir).multiplyScalar(1000);
  hemi.color.set(pal.hemiSky); hemi.groundColor.set(pal.hemiGround); hemi.intensity = pal.hemiI * LIGHT;
  sunDisc.material.color.set(pal.sun); sunHalo.material.color.set(pal.sun); sunHalo.material.opacity = pal.halo;
  stars.visible = pal.stars;
  speckMat.color.set(pal.specks);
}

// ---------------------------------------------------------------------
//  Partículas (pool de mallas low-poly opacas)
// ---------------------------------------------------------------------
const puffGeo = new THREE.IcosahedronGeometry(1, 0);
const chunkGeo = new THREE.BoxGeometry(1, 0.6, 1.4);
class Pool {
  constructor(geo, n, lit) {
    this.items = []; this.cur = 0;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, lit ? lam(0xffffff) : basic(0xffffff));
      m.visible = false; scene.add(m);
      this.items.push({ m, vel: new V3(), life: 0, max: 1, s0: 1, s1: 1, c0: new THREE.Color(), c1: new THREE.Color(), drag: 0, grav: 0, spin: 0, alive: false });
    }
  }
  spawn(pos, vel, life, s0, s1, c0, c1, drag = 0, grav = 0, spin = 0) {
    const p = this.items[this.cur]; this.cur = (this.cur + 1) % this.items.length;
    p.alive = true; p.life = 0; p.max = life; p.m.position.copy(pos); p.vel.copy(vel);
    p.s0 = s0; p.s1 = s1; p.c0.set(c0); p.c1.set(c1); p.drag = drag; p.grav = grav; p.spin = spin;
    p.m.visible = true; p.m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    p.m.scale.setScalar(s0); p.m.material.color.copy(p.c0);
    return p;
  }
  update(dt) {
    for (const p of this.items) {
      if (!p.alive) continue;
      p.life += dt;
      const k = p.life / p.max;
      if (k >= 1) { p.alive = false; p.m.visible = false; continue; }
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.vel.y -= p.grav * dt;
      p.m.position.addScaledVector(p.vel, dt);
      if (p.spin) { p.m.rotation.x += p.spin * dt; p.m.rotation.y += p.spin * 0.7 * dt; }
      let s = lerp(p.s0, p.s1, Math.sqrt(k));
      if (k > 0.75) s *= (1 - k) / 0.25;
      p.m.scale.setScalar(Math.max(0.01, s));
      p.m.material.color.copy(p.c0).lerp(p.c1, Math.min(1, k * 1.6));
      if (p.grav > 0 && p.m.position.y < -1) { p.alive = false; p.m.visible = false; }
    }
  }
  clear() { for (const p of this.items) { p.alive = false; p.m.visible = false; } }
}
const fire = new Pool(puffGeo, 380, false);
const smoke = new Pool(puffGeo, 900, true);
const debris = new Pool(chunkGeo, 160, true);

function explode(pos, size = 1) {
  const r = Math.sqrt(size);
  for (let i = 0; i < Math.round(10 * size); i++)
    fire.spawn(_e1.copy(pos).addScaledVector(randDir(), rand(0, 3) * size), randDir().multiplyScalar(rand(5, 26) * size),
      rand(0.45, 1.1) * r, 2 * size, rand(5, 9) * size, 0xfff2a0, 0xff4010, 2.5, -2);
  for (let i = 0; i < Math.round(8 * size); i++)
    smoke.spawn(_e1.copy(pos).addScaledVector(randDir(), rand(0, 4) * size), randDir().multiplyScalar(rand(3, 12) * size).add(_e2.set(0, 6, 0)),
      rand(2, 4) * r, 2 * size, rand(6, 11) * size, 0x5a5550, 0x202020, 1.2, -3);
  for (let i = 0; i < Math.round(6 * size); i++)
    debris.spawn(pos, randDir().multiplyScalar(rand(20, 60) * r).add(_e2.set(0, 20, 0)), 4, rand(0.6, 1.6) * r, rand(0.6, 1.6) * r,
      0x3a3a3a, 0x151515, 0.2, 20, rand(4, 10));
}
function splash(pos, size = 1) {
  for (let i = 0; i < Math.round(16 * size); i++)
    smoke.spawn(_e1.set(pos.x + rand(-4, 4) * size, Math.max(0, pos.y), pos.z + rand(-4, 4) * size),
      _e2.set(rand(-9, 9) * size, rand(18, 46) * size, rand(-9, 9) * size), rand(1.2, 2.2), 2 * size, 5 * size, 0xffffff, 0xaac4d6, 0.4, 30);
}
const _e1 = new V3(), _e2 = new V3();

// ---------------------------------------------------------------------
//  Buques
// ---------------------------------------------------------------------
function makeCiws(s, ped, mats) {
  const base = new THREE.Group();
  if (ped > 0) { const p = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * s, 1.8 * s, ped, 6), mats.sup); p.position.y = -ped / 2; base.add(p); }
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.3 * s, 1.5 * s, 1.2 * s, 6), mats.sup); plinth.position.y = 0.6 * s; base.add(plinth);
  const head = new THREE.Group(); head.position.y = 2.0 * s; base.add(head);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(1.15 * s, 1.15 * s, 2.0 * s, 6), mats.white); head.add(dome);
  const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 * s, 0), mats.white); cap.position.y = 1.0 * s; cap.scale.y = 0.8; head.add(cap);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 4.2 * s, 5), mats.dark);
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, -0.3 * s, 2.6 * s); head.add(barrel);
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 * s, 0), basic(0xffe9a0, { fog: false }));
  flash.position.set(0, -0.3 * s, 5.4 * s); flash.visible = false; head.add(flash);
  return { base, head, flash, aim: new V3(0, 0.6, 0.8).normalize(), idle: new V3(0, 0.6, 0.8).normalize(),
           wpos: new V3(), firing: false, burst: rand(0, 1), acc: 0 };
}

function buildShip(type, nCiws) {
  const T = SHIP_TYPES[type], L = T.L, B = T.B, H = T.H, D = T.draft, s = L / 110, hb = B / 2;
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const boxes = [];
  const mats = { hull: lam(T.hull), deck: lam(T.deck), sup: lam(T.sup), dark: lam(0x262b30), white: lam(0xdfe3e3), win: basic(0x0d1a22) };

  // Casco: silueta extruida con proa afilada (proa hacia +z)
  const sh = new THREE.Shape();
  sh.moveTo(-hb * 0.82, L / 2); sh.lineTo(hb * 0.82, L / 2); sh.lineTo(hb, L * 0.12); sh.lineTo(hb * 0.88, -L * 0.18);
  sh.lineTo(hb * 0.45, -L * 0.4); sh.lineTo(0, -L / 2); sh.lineTo(-hb * 0.45, -L * 0.4); sh.lineTo(-hb * 0.88, -L * 0.18);
  sh.lineTo(-hb, L * 0.12); sh.lineTo(-hb * 0.82, L / 2);
  const hg = new THREE.ExtrudeGeometry(sh, { depth: H + D, bevelEnabled: false });
  hg.rotateX(-Math.PI / 2); hg.translate(0, -D, 0);
  g.add(new THREE.Mesh(hg, [mats.deck, mats.hull]));
  boxes.push({ min: new V3(-hb, -D, -L / 2), max: new V3(hb, H, L / 2), crit: false });

  const add = (w, h, d, x, y, z, mat, crit = false, collide = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m);
    if (collide) boxes.push({ min: new V3(x - w / 2, y - h / 2, z - d / 2), max: new V3(x + w / 2, y + h / 2, z + d / 2), crit });
    return m;
  };
  const bz = L * 0.1, fz = -L * 0.06, hz = -L * 0.24, vz = L * 0.25;
  // Cañón de proa
  add(4 * s, 2 * s, 5 * s, 0, H + 1 * s, L * 0.36, mats.sup, false, false);
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * s, 0.3 * s, 7 * s, 5), mats.dark);
  gun.rotation.x = Math.PI / 2; gun.position.set(0, H + 1.3 * s, L * 0.36 + 5 * s); g.add(gun);
  // Celdas de lanzamiento vertical (VLS)
  add(B * 0.45, 0.4, 9 * s, 0, H + 0.2, vz, mats.dark, false, false);
  const vls = [];
  for (let i = 0; i < 4; i++) vls.push(new V3((i % 2 ? 1 : -1) * B * 0.11, H + 1, vz + (i < 2 ? -2 : 2) * s));
  // Puente de mando (crítico)
  add(B * 0.72, 7 * s, 16 * s, 0, H + 3.5 * s, bz, mats.sup, true);
  add(B * 0.56, 4 * s, 9 * s, 0, H + 9 * s, bz - 1 * s, mats.sup, true);
  add(B * 0.57, 1.1 * s, 0.6, 0, H + 9.6 * s, bz + 3.6 * s, mats.win, false, false);
  add(B * 0.73, 1.0 * s, 0.6, 0, H + 5.4 * s, bz + 8.1 * s, mats.win, false, false);
  // Mástil y radar
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.6 * s, 13 * s, 5), mats.dark);
  mast.position.set(0, H + 17.5 * s, bz - 3 * s); g.add(mast);
  add(8 * s, 0.4 * s, 0.4 * s, 0, H + 20 * s, bz - 3 * s, mats.dark, false, false);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(6 * s, 1.4 * s, 0.5 * s), mats.white);
  radar.position.set(0, H + 24.6 * s, bz - 3 * s); g.add(radar);
  // Chimenea
  add(B * 0.34, 8 * s, 9 * s, 0, H + 4 * s, fz, mats.sup);
  add(B * 0.36, 1.2 * s, 9.4 * s, 0, H + 8.4 * s, fz, mats.dark, false, false);
  // Hangar y helipuerto
  add(B * 0.8, 6 * s, 22 * s, 0, H + 3 * s, hz, mats.sup);
  add(B * 0.5, 0.15, B * 0.5, 0, H + 0.08, -L * 0.42, mats.white, false, false);
  if (type === 'cruiser') {
    // Paneles de radar de fase en el puente y segundo mástil
    for (const sx of [-1, 1]) {
      const p = add(0.5, 4 * s, 4 * s, sx * B * 0.37, H + 4 * s, bz + 4 * s, mats.dark, false, false);
      p.rotation.y = sx * 0.5;
    }
    const m2 = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.5 * s, 9 * s, 5), mats.dark);
    m2.position.set(0, H + 10.5 * s, hz + 6 * s); g.add(m2);
  }
  // Luces de navegación (visibles de noche)
  const lightMat = (c) => basic(c, { fog: false });
  const nav = [[-hb * 0.75, 0xff2a2a], [hb * 0.75, 0x2aff5a]];
  for (const [x, c] of nav) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 * s, 0), lightMat(c)); m.position.set(x, H + 7.4 * s, bz); g.add(m); }
  const top = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 * s, 0), lightMat(0xffffff)); top.position.set(0, H + 26 * s, bz - 3 * s); g.add(top);

  // CIWS
  const spots = [
    [0, H + 7 * s, bz + 5.8 * s, 0],
    [0, H + 6 * s, hz - 7 * s, 0],
    [-B * 0.32, H + 3 * s, fz, 3 * s],
    [B * 0.32, H + 3 * s, fz, 3 * s],
  ];
  const ciws = [];
  for (let i = 0; i < Math.min(nCiws, spots.length); i++) {
    const [x, y, z, ped] = spots[i];
    const c = makeCiws(s, ped, mats);
    c.base.position.set(x, y, z); g.add(c.base); ciws.push(c);
  }
  boxes.sort((a, b) => (b.crit ? 1 : 0) - (a.crit ? 1 : 0));   // comprobar primero el puente
  return { group: g, boxes, ciws, vls, radar, L, B, H, bridge: new V3(0, H + 5 * s, bz) };
}

let ships = [], target = null;
function makeShipEntity(type, nCiws, sam, pos, heading, speed, zig, phase, isTarget) {
  const b = buildShip(type, nCiws);
  b.group.position.copy(pos); b.group.rotation.y = heading;
  scene.add(b.group);
  return Object.assign(b, {
    type, isTarget, sam, heading, baseHeading: heading, speed, zig, phase, t: 0, vel: new V3(),
    dead: false, deadT: 0, sink: 0, boomT: 0, fireT: 0, fireLocal: new V3(), tiltX: 0, tiltZ: 0,
    samCool: rand(2, 4), wakeT: 0, detected: false, dist: 1e9,
  });
}

function updateShips(dt) {
  for (const s of ships) {
    s.t += dt;
    if (!s.dead) s.heading = s.baseHeading + s.zig * Math.sin(s.t * 0.11 + s.phase);
    s.vel.set(Math.sin(s.heading), 0, Math.cos(s.heading)).multiplyScalar(s.speed);
    s.group.position.addScaledVector(s.vel, dt);
    if (s.dead) updateShipDeath(s, dt);
    s.group.position.y = Math.sin(s.t * 0.7) * 0.4 - s.sink;
    s.group.rotation.set(Math.sin(s.t * 0.6) * 0.012 + s.tiltX, s.heading, Math.sin(s.t * 0.45) * 0.02 + s.tiltZ);
    s.radar.rotation.y += dt * 2.5;
    s.group.visible = s.sink < s.H + 40;
    s.group.updateMatrixWorld(true);
    // Estela
    if (!s.dead) {
      s.wakeT -= dt;
      if (s.wakeT <= 0) {
        s.wakeT = 0.12;
        const st = s.group.localToWorld(_e1.set(rand(-s.B / 3, s.B / 3), 0, -s.L / 2));
        st.y = 0.5;
        smoke.spawn(st, _e2.set(0, 0.6, 0), 5, 2.5, 8, 0xeef4f8, 0xc4d4de, 0, 0);
        if (Math.random() < 0.5) {
          const bw = s.group.localToWorld(_e1.set(rand(-2, 2), 0, s.L / 2 - 4)); bw.y = 0.6;
          smoke.spawn(bw, _e2.set(rand(-4, 4), 2, 0), 1.6, 1.5, 4, 0xffffff, 0xd8e6ee, 0.5, 0);
        }
      }
    }
  }
}

function updateShipDeath(s, dt) {
  s.deadT += dt;
  s.speed = Math.max(0, s.speed - 2 * dt);
  s.boomT -= dt;
  if (s.boomT <= 0 && s.deadT < 6.5) {
    s.boomT = rand(0.25, 0.7);
    const p = s.group.localToWorld(new V3(rand(-s.B * 0.4, s.B * 0.4), rand(s.H, s.H + 8), rand(-s.L * 0.45, s.L * 0.45)));
    explode(p, rand(0.9, 1.8));
    Sfx.explosion(1, p.distanceTo(camera.position));
  }
  s.fireT -= dt;
  if (s.fireT <= 0 && s.sink < s.H + 6) {
    s.fireT = 0.06;
    const fp = s.group.localToWorld(_e1.copy(s.fireLocal));
    fire.spawn(fp, _e2.set(rand(-3, 3), rand(6, 14), rand(-3, 3)), rand(0.5, 0.9), 3, 6, 0xffd070, 0xff3a10, 0.5, -4);
    smoke.spawn(fp, _e2.set(rand(-2, 2), rand(14, 22), rand(-2, 2)), rand(4, 6), 4, 14, 0x3a3532, 0x141414, 0.15, -1);
  }
  if (s.deadT > 1.5) s.sink += dt * (0.8 + (s.deadT - 1.5) * 0.35);
  s.tiltX = Math.min(0.12, s.deadT * 0.015);
  s.tiltZ = Math.min(0.35, s.deadT * 0.04);
}

// ---------------------------------------------------------------------
//  Escenario: islas y nubes
// ---------------------------------------------------------------------
let scenery = [], islands = [];
function hash3(x, y, z) { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return h - Math.floor(h); }
function makeIsland(x, z, R, Hh, pal) {
  const geo = new THREE.ConeGeometry(R, Hh, 9, 4);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(pal === 'night' ? 0x4a4636 : 0xc9b27a), green = new THREE.Color(pal === 'night' ? 0x1d2c1c : 0x4f7a3a),
        rock = new THREE.Color(pal === 'night' ? 0x2c2c30 : 0x7d7770), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const k = (py + Hh / 2) / Hh;
    if (k > 0.01 && k < 0.99) {
      const j = hash3(Math.round(px * 10), Math.round(py * 10), Math.round(pz * 10));
      pos.setX(i, px * (0.8 + j * 0.45)); pos.setZ(i, pz * (0.8 + hash3(Math.round(pz * 10), 3, Math.round(px * 10)) * 0.45));
      pos.setY(i, py + (j - 0.5) * Hh * 0.18);
    }
    if (k < 0.18) c.copy(sand); else if (k < 0.7) c.copy(green); else c.copy(rock);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, lam(0xffffff, { vertexColors: true }));
  const baseY = -8;
  m.position.set(x, baseY + Hh / 2, z);
  scene.add(m); scenery.push(m);
  islands.push({ x, z, R, H: Hh, baseY });
}
function makeClouds(pal, cx, cz, spreadX, spreadZ) {
  const mat = lam(pal.cloud, { emissive: new THREE.Color(pal.cloud).multiplyScalar(0.45) });
  for (let i = 0; i < 28; i++) {
    const grp = new THREE.Group();
    const n = 3 + Math.floor(Math.random() * 4);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(puffGeo, mat);
      m.position.set(rand(-90, 90), rand(-15, 20), rand(-50, 50));
      m.scale.set(rand(50, 110), rand(25, 45), rand(45, 80));
      m.rotation.y = rand(0, 6);
      grp.add(m);
    }
    grp.position.set(cx + rand(-spreadX, spreadX), rand(650, 1500), cz + rand(-spreadZ, spreadZ));
    scene.add(grp); scenery.push(grp);
  }
}
function distToSegment2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const t = clamp((wx * vx + wz * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

// ---------------------------------------------------------------------
//  Proyectiles: trazadoras CIWS, interceptores SAM, señuelos
// ---------------------------------------------------------------------
const MAX_B = 700;
const bulletMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 1), basic(0xffd27a, { fog: false }), MAX_B);
bulletMesh.frustumCulled = false; bulletMesh.count = 0;
scene.add(bulletMesh);
const bullets = [];
for (let i = 0; i < MAX_B; i++) bullets.push({ pos: new V3(), vel: new V3(), life: 0, alive: false });
let bCursor = 0;
const _dummy = new THREE.Object3D();
function fireBullet(pos, vel) {
  const b = bullets[bCursor]; bCursor = (bCursor + 1) % MAX_B;
  b.alive = true; b.pos.copy(pos); b.vel.copy(vel); b.life = 2.4;
}

const interceptorProto = (() => {
  const g = new THREE.Group();
  const w = lam(0xe8ecec), dk = lam(0x30353a);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 4.5, 6), w); body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.4, 6), dk); nose.rotation.x = Math.PI / 2; nose.position.z = 2.95; g.add(nose);
  const f1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.8), dk); f1.position.z = -1.9; g.add(f1);
  const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.8), dk); f2.position.z = -1.9; g.add(f2);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.2, 6), basic(0xffa030, { fog: false }));
  flame.rotation.x = -Math.PI / 2; flame.position.z = -3.8; g.add(flame);
  g.scale.setScalar(1.7);
  return g;
})();
let interceptors = [];
let flares = [];
const flareGeo = new THREE.IcosahedronGeometry(1.8, 0);
const flareMat = basic(0xfff6c0, { fog: false });

// ---------------------------------------------------------------------
//  Jugador (el misil)
// ---------------------------------------------------------------------
const P = {
  pos: new V3(), prevPos: new V3(), vel: new V3(), acc: new V3(), fwd: new V3(0, 0, -1),
  yaw: 0, pitch: 0, roll: 0, speed: BASE_SPEED, fuel: FUEL, hp: 100, flares: 6,
  alive: true, boost: false, pendYaw: 0, pendPitch: 0, kx: 0, ky: 0, flareCool: 0,
  shake: 0, dmgFlash: 0, locked: false, critical: false, detected: false, underFire: 0,
};
const keys = {};
const key = (c) => !!keys[c];
let mouseBoost = false;

// ---------------------------------------------------------------------
//  Estado de la partida
// ---------------------------------------------------------------------
let state = 'menu';        // menu | play | paused | impact | lost | result
let levelIdx = 0, LV = LEVELS[0], missionT = 0, endT = 0, endWin = false, endReason = '', endShip = null;
let camMode = 'orbit', orbitShip = null, orbitAng0 = 0, orbitT = 0;
let menuSel = Math.min(store.get('unlocked', 0), LEVELS.length - 1);
let lastScore = null, pausedAt = 0, startedAt = 0;
const msgs = [];
const COL = { G: '#7cff6b', R: '#ff5040', A: '#ffc640' };

function msg(text, color = COL.G, life = 2.2) {
  const ex = msgs.find((m) => m.text === text);
  if (ex) { ex.life = life; return; }
  msgs.push({ text, color, life });
  if (msgs.length > 4) msgs.shift();
}

function clearLevel() {
  for (const s of ships) scene.remove(s.group);
  for (const o of scenery) scene.remove(o);
  for (const m of interceptors) scene.remove(m.mesh);
  for (const f of flares) scene.remove(f.mesh);
  ships = []; scenery = []; islands = []; interceptors = []; flares = []; target = null;
  for (const b of bullets) b.alive = false;
  bulletMesh.count = 0;
  fire.clear(); smoke.clear(); debris.clear();
  msgs.length = 0;
}

function buildLevelWorld(i) {
  clearLevel();
  levelIdx = i; LV = LEVELS[i];
  const pal = PALETTES[LV.pal];
  applyPalette(pal);
  const tx = rand(-700, 700), tz = -LV.startDist;
  const heading = (Math.random() < 0.5 ? -1 : 1) * Math.PI / 2 + rand(-0.6, 0.6);
  const phase = rand(0, 6.28);
  target = makeShipEntity(LV.target, LV.ciws, LV.sam, new V3(tx, 0, tz), heading, LV.shipSpeed, LV.zig, phase, true);
  ships.push(target);
  const escortSlots = [[-280, -140], [280, -140]];
  for (let e = 0; e < LV.escorts; e++) {
    const [ox, oz] = escortSlots[e];
    const off = new V3(ox, 0, oz).applyAxisAngle(new V3(0, 1, 0), heading);
    ships.push(makeShipEntity('frigate', 1, false, new V3(tx, 0, tz).add(off), heading, LV.shipSpeed, LV.zig, phase, false));
  }
  for (const s of ships) s.group.updateMatrixWorld(true);
  // Islas fuera de la ruta directa
  let placed = 0, tries = 0;
  while (placed < 6 && tries < 200) {
    tries++;
    const x = rand(-5200, 5200), z = rand(-LV.startDist - 3500, 1800);
    if (distToSegment2D(x, z, 0, 400, tx, tz) < 700) continue;
    if (Math.hypot(x - tx, z - tz) < 1600) continue;
    makeIsland(x, z, rand(160, 420), rand(60, 190), LV.pal); placed++;
  }
  makeClouds(pal, tx / 2, tz / 2, 6000, LV.startDist / 2 + 4000);
  // Partículas de velocidad
  const sp = speckGeo.attributes.position;
  for (let k = 0; k < SPECK_N; k++) sp.setXYZ(k, rand(-SPECK_R, SPECK_R), 320 + rand(-SPECK_R, SPECK_R), rand(-SPECK_R, SPECK_R));
  sp.needsUpdate = true;
}

function previewLevel(i) {
  buildLevelWorld(i);
  state = 'menu';
  camMode = 'orbit'; orbitShip = target; orbitAng0 = rand(0, 6); orbitT = 0;
  specks.visible = false;
}

function startLevel(i) {
  Sfx.init();
  if (settings.mute !== Sfx.muted) Sfx.toggleMute();
  buildLevelWorld(i);
  Object.assign(P, { yaw: 0, pitch: -0.04, roll: 0, speed: BASE_SPEED, fuel: FUEL, hp: 100, flares: 6, alive: true, boost: false,
    pendYaw: 0, pendPitch: 0, kx: 0, ky: 0, flareCool: 0, shake: 0.4, dmgFlash: 0, locked: false, critical: false, detected: true, underFire: 0 });
  P.pos.set(0, 320, 0); P.prevPos.copy(P.pos); P.vel.set(0, 0, -BASE_SPEED); P.acc.set(0, 0, 0);
  missionT = 0; endT = 0; lastScore = null; endShip = null;
  state = 'play'; camMode = 'player'; specks.visible = true;
  startedAt = performance.now();
  showScreen(null);
  msg('LANZAMIENTO · BUSCADOR ACTIVO', COL.A, 2.5);
  msg(`OBJETIVO: ${LV.name}`, COL.G, 3);
  lockPointer();
  Sfx.beep(440, 0.12, 'square', 0.1, 400);
}

function forwardOf(yaw, pitch, out) { return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
function targetAimPoint(out = new V3()) { return target.group.localToWorld(out.copy(target.bridge)); }

// ---------------------------------------------------------------------
//  Actualización del jugador
// ---------------------------------------------------------------------
const _a = new V3(), _b = new V3(), _c = new V3(), _pv = new V3(), _tp = new V3();
function updatePlayer(dt) {
  P.prevPos.copy(P.pos); _pv.copy(P.vel);
  const kx = (key('KeyD') || key('ArrowRight') ? 1 : 0) - (key('KeyA') || key('ArrowLeft') ? 1 : 0);
  let ky = (key('KeyW') || key('ArrowUp') ? 1 : 0) - (key('KeyS') || key('ArrowDown') ? 1 : 0);
  if (settings.invert) ky = -ky;
  P.kx = approach(P.kx, kx, dt * 4.5); P.ky = approach(P.ky, ky, dt * 4.5);
  const glide = P.fuel <= 0;
  const tm = glide ? 0.6 : 1;
  const my = MAX_YAW * tm * dt, mp = MAX_PITCH * tm * dt;
  const mYaw = clamp(P.pendYaw, -my, my); P.pendYaw -= mYaw;
  const mPit = clamp(P.pendPitch, -mp, mp); P.pendPitch -= mPit;
  const decay = Math.exp(-dt * 3); P.pendYaw *= decay; P.pendPitch *= decay;
  let dYaw = clamp(-P.kx * my + mYaw, -my, my);
  let dPitch = clamp(P.ky * mp + mPit, -mp, mp);

  // Fijación del blanco y ayuda de guiado terminal (solo si no tocas los controles)
  targetAimPoint(_tp);
  _a.copy(_tp).sub(P.pos);
  const dist = _a.length();
  const off = P.fwd.angleTo(_a);
  const wasLocked = P.locked;
  P.locked = !target.dead && off < 0.2 && dist < 3500;
  if (P.locked && !wasLocked) { Sfx.lockTone(); setTimeout(() => Sfx.lockTone(), 90); }
  const idle = Math.abs(P.kx) < 0.1 && Math.abs(P.ky) < 0.1 && Math.abs(P.pendYaw) < 0.003 && Math.abs(P.pendPitch) < 0.003;
  if (P.locked && idle) {
    const ty = Math.atan2(-_a.x, -_a.z), tpch = Math.atan2(_a.y, Math.hypot(_a.x, _a.z));
    const as = (dist < 800 ? 0.75 : 0.32) * dt;
    dYaw += clamp(angDiff(ty, P.yaw), -as, as);
    dPitch += clamp(tpch - P.pitch, -as, as);
  }
  if (glide) dPitch -= 0.18 * dt;
  if (P.pos.y > 2400) dPitch -= 0.4 * dt;
  P.yaw += dYaw;
  P.pitch = clamp(P.pitch + dPitch, -1.45, 1.45);
  const rollT = clamp((dYaw / Math.max(dt, 1e-4)) / MAX_YAW, -1, 1) * 0.5;
  P.roll = lerp(P.roll, rollT, 1 - Math.exp(-dt * 4));

  // Velocidad y combustible
  P.boost = !glide && (key('ShiftLeft') || key('ShiftRight') || mouseBoost);
  const tgt = glide ? 130 : P.boost ? BOOST_SPEED : BASE_SPEED;
  P.speed = approach(P.speed, tgt, (glide ? 9 : 70) * dt);
  if (!glide) {
    P.fuel = Math.max(0, P.fuel - dt * (P.boost ? 2.6 : 1));
    if (P.fuel === 0) msg('SIN COMBUSTIBLE · PLANEO', COL.A, 3);
  }
  P.flareCool -= dt;

  forwardOf(P.yaw, P.pitch, P.fwd);
  P.vel.copy(P.fwd).multiplyScalar(P.speed);
  P.pos.addScaledVector(P.vel, dt);
  _b.copy(P.vel).sub(_pv).divideScalar(Math.max(dt, 1e-3));
  P.acc.lerp(_b, 0.25);
  P.shake = Math.max(0, P.shake - dt * 1.5);
  P.dmgFlash = Math.max(0, P.dmgFlash - dt * 3);
  P.underFire = Math.max(0, P.underFire - dt);
}

function inBox(p, b, m) {
  return p.x > b.min.x - m && p.x < b.max.x + m && p.y > b.min.y - m && p.y < b.max.y + m && p.z > b.min.z - m && p.z < b.max.z + m;
}

function checkCollisions() {
  if (P.pos.y < waveH(P.pos.x, P.pos.z, timeU.value) + 0.8) return lose('El misil se ha estrellado contra el mar.', 'sea');
  for (const is of islands) {
    const dy = P.pos.y - is.baseY;
    if (dy > 0 && dy < is.H) {
      const r = is.R * (1 - dy / is.H) * 0.92;
      if (Math.hypot(P.pos.x - is.x, P.pos.z - is.z) < r) return lose('Colisión contra una isla.', 'ground');
    }
  }
  for (const s of ships) {
    if (s.dead || s.group.position.distanceTo(P.pos) > s.L * 0.6 + 40) continue;
    const steps = Math.max(1, Math.ceil(P.prevPos.distanceTo(P.pos) / 1.5));
    for (let i = 1; i <= steps; i++) {
      _a.lerpVectors(P.prevPos, P.pos, i / steps);
      _b.copy(_a); s.group.worldToLocal(_b);
      for (const bx of s.boxes) if (inBox(_b, bx, 1.2)) return shipHit(s, bx.crit, _a.clone());
    }
  }
}

function damage(amount, cause) {
  P.hp -= amount;
  P.dmgFlash = Math.min(1, P.dmgFlash + 0.6);
  P.shake = Math.min(1.2, P.shake + 0.35);
  Sfx.hit();
  if (P.hp <= 0) { P.hp = 0; lose(cause, 'boom'); }
}

function dropFlares() {
  if (state !== 'play' || P.flares <= 0 || P.flareCool > 0) return;
  P.flares--; P.flareCool = 0.5;
  Sfx.flare();
  const right = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  const made = [];
  for (const sd of [-1, 1]) {
    const f = { pos: P.pos.clone().addScaledVector(P.fwd, -5), vel: P.vel.clone().multiplyScalar(0.35).addScaledVector(right, sd * 45).add(new V3(0, 18, 0)),
      life: 3.6, alive: true, mesh: new THREE.Mesh(flareGeo, flareMat) };
    f.mesh.position.copy(f.pos); scene.add(f.mesh); flares.push(f); made.push(f);
  }
  let fooled = 0;
  for (const m of interceptors) {
    if (!m.alive || m.target !== 'P' || m.age < 0.8) continue;
    const f = made[Math.random() < 0.5 ? 0 : 1];
    _a.copy(f.pos).sub(m.pos);
    if (m.dir.angleTo(_a) < 1.2 && Math.random() < LV.samCfg.flareP) { m.target = f; fooled++; }
  }
  msg(`SEÑUELOS LANZADOS · QUEDAN ${P.flares}`, COL.A, 1.6);
  if (fooled) setTimeout(() => { if (state === 'play') msg(fooled > 1 ? `${fooled} INTERCEPTORES ENGAÑADOS` : 'INTERCEPTOR ENGAÑADO', COL.G, 2); }, 400);
}

// ---------------------------------------------------------------------
//  Defensas: CIWS y lanzamientos SAM
// ---------------------------------------------------------------------
const _pred = new V3(), _des = new V3(), _dir = new V3(), _l = new V3(), _qi = new THREE.Quaternion();
let wasDetected = true;
function updateDefenses(dt) {
  let gun = 0;
  const active = state === 'play' && P.alive;
  let anyDet = false;
  for (const s of ships) {
    if (s.dead) { for (const c of s.ciws) c.flash.visible = false; continue; }
    s.dist = s.group.position.distanceTo(P.pos);
    s.detected = active && (P.pos.y > RADAR_ALT || s.dist < 1300);
    if (s.detected && s.dist < 8000) anyDet = true;
    const cfg = LV.ciwsCfg;
    _qi.copy(s.group.quaternion).invert();
    for (const c of s.ciws) {
      c.flash.getWorldPosition(c.wpos);
      const d = c.wpos.distanceTo(P.pos);
      const engaged = active && d < cfg.range && d > CIWS_MIN && (s.detected || d < 900);
      if (engaged) {
        let t = d / BULLET_SPEED;
        for (let k = 0; k < 2; k++) {
          _pred.copy(P.pos).addScaledVector(P.vel, t).addScaledVector(P.acc, 0.5 * t * t * cfg.lead);
          t = _pred.distanceTo(c.wpos) / BULLET_SPEED;
        }
        _des.copy(_pred).sub(c.wpos).normalize();
        const err = rotateToward(c.aim, _des, cfg.slew * dt);
        c.burst -= dt;
        if (c.firing) { if (c.burst <= 0) { c.firing = false; c.burst = rand(0.35, 0.8); } }
        else if (c.burst <= 0 && err < 0.25) { c.firing = true; c.burst = rand(1.0, 1.9); }
      } else {
        c.firing = false;
        rotateToward(c.aim, c.idle, 0.5 * dt);
      }
      if (c.firing) {
        // Vuelo rasante: el reflejo del mar (multitrayecto) degrada la puntería del radar de tiro
        const spread = cfg.spread * (P.pos.y < RADAR_ALT ? 1.6 : 1);
        c.acc += dt * cfg.rate;
        while (c.acc >= 1) {
          c.acc -= 1;
          _dir.copy(c.aim);
          _dir.x += gauss() * spread; _dir.y += gauss() * spread; _dir.z += gauss() * spread;
          _dir.normalize();
          _b.copy(c.wpos).addScaledVector(_dir, BULLET_SPEED * rand(0, dt));
          fireBullet(_b, _dir.multiplyScalar(BULLET_SPEED).add(s.vel));
        }
        c.flash.visible = Math.random() < 0.6;
        gun += 1 / (1 + d / 600);
      } else c.flash.visible = false;
      _l.copy(c.aim).applyQuaternion(_qi);
      c.base.rotation.y = Math.atan2(_l.x, _l.z);
      c.head.rotation.x = -Math.asin(clamp(_l.y, -1, 1));
    }
    // SAM
    if (s.sam && active && s.detected && s.dist < LV.samCfg.range && s.dist > 600) {
      s.samCool -= dt;
      const n = interceptors.filter((m) => m.alive && m.target === 'P').length;
      if (s.samCool <= 0 && n < LV.samCfg.max) { launchSam(s); s.samCool = LV.samCfg.interval * rand(0.85, 1.2); }
    }
  }
  if (active) {
    if (anyDet !== wasDetected) msg(anyDet ? 'RADAR ENEMIGO: DETECTADO' : 'FUERA DEL RADAR ENEMIGO', anyDet ? COL.R : COL.G, 2);
    wasDetected = anyDet;
    P.detected = anyDet;
  }
  Sfx.setGun(state === 'paused' ? 0 : gun);
}

function launchSam(s) {
  const v = s.vls[Math.floor(Math.random() * s.vls.length)];
  const pos = s.group.localToWorld(v.clone());
  _a.copy(P.pos).sub(pos); _a.y = 0; _a.normalize().multiplyScalar(0.25);
  const dir = new V3(0, 1, 0).add(_a).normalize();
  const mesh = interceptorProto.clone();
  mesh.position.copy(pos); scene.add(mesh);
  interceptors.push({ mesh, pos, prev: pos.clone(), dir, vel: new V3(), speed: 40, age: 0, target: 'P', alive: true, smokeT: 0,
    maxSpeed: LV.samCfg.speed, turn: LV.samCfg.turn });
  for (let i = 0; i < 12; i++) smoke.spawn(pos, randDir().multiplyScalar(rand(4, 14)).add(_e2.set(0, 4, 0)), rand(2, 3.5), 3, 9, 0xe0e0e0, 0x8a8a8a, 1, -1);
  Sfx.launchFar(s.dist);
  msg('¡LANZAMIENTO SAM DETECTADO!', COL.R, 2.2);
}

function updateInterceptors(dt) {
  const playing = state === 'play' && P.alive;
  for (const m of interceptors) {
    if (!m.alive) continue;
    m.age += dt;
    let tPos = null, tVel = null;
    if (m.target === 'P') { if (playing) { tPos = P.pos; tVel = P.vel; } else m.target = null; }
    else if (m.target) { if (m.target.alive) { tPos = m.target.pos; tVel = m.target.vel; } else m.target = null; }
    if (m.age > 0.8 && tPos) {
      _a.copy(tPos).sub(m.pos);
      const d = _a.length();
      const off = m.dir.angleTo(_a);
      if (m.age > 2.6 && off > 1.35) {
        if (m.target === 'P') msg('INTERCEPTOR EVADIDO', COL.G, 2);
        m.target = null;
      } else {
        const tgo = d / Math.max(150, m.speed);
        _des.copy(tPos).addScaledVector(tVel, tgo * 0.9).sub(m.pos).normalize();
        rotateToward(m.dir, _des, m.turn * (m.age < 2.6 ? 1.9 : 1) * dt);
      }
    }
    m.speed = Math.min(m.maxSpeed, m.speed + 260 * dt);
    m.prev.copy(m.pos);
    m.vel.copy(m.dir).multiplyScalar(m.speed);
    m.pos.addScaledVector(m.vel, dt);
    // Espoleta de proximidad contra el jugador (movimiento relativo dentro del frame)
    if (playing && m.target !== null) {
      _a.copy(m.prev).sub(P.prevPos);
      _b.copy(m.vel).sub(P.vel);
      const vv = _b.lengthSq();
      const tt = vv > 0 ? clamp(-_a.dot(_b) / vv, 0, dt) : 0;
      const dmin = _a.addScaledVector(_b, tt).length();
      if (dmin < 9) {
        m.alive = false; explode(m.pos, 0.9); Sfx.explosion(1, 0);
        damage(LV.samCfg.dmg, 'Derribado por un misil interceptor.');
        if (state === 'play') msg('¡IMPACTO DE INTERCEPTOR!', COL.R, 2);
        continue;
      }
    }
    if (m.target && m.target !== 'P' && m.pos.distanceTo(m.target.pos) < 10) { m.alive = false; explode(m.pos, 0.8); Sfx.explosion(0.8, m.pos.distanceTo(camera.position)); continue; }
    if (m.age > 14) { m.alive = false; explode(m.pos, 0.6); continue; }
    if (m.pos.y < 0 && m.age > 1) { m.alive = false; splash(m.pos, 0.8); continue; }
    m.mesh.position.copy(m.pos);
    m.mesh.quaternion.setFromUnitVectors(ZF, m.dir);
    m.smokeT -= dt;
    if (m.smokeT <= 0) {
      m.smokeT = 0.035;
      _a.copy(m.pos).addScaledVector(m.dir, -5);
      smoke.spawn(_a, _e2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 2.2, 1.3, 4.5, 0xdedede, 0x9a9a9a, 1, 0);
      fire.spawn(_a, _e2.copy(m.dir).multiplyScalar(-20), 0.12, 1.4, 0.4, 0xffe080, 0xff6020);
    }
  }
  const before = interceptors.length;
  interceptors = interceptors.filter((m) => { if (!m.alive) scene.remove(m.mesh); return m.alive; });
  return before;
}

function updateFlares(dt) {
  for (const f of flares) {
    if (!f.alive) continue;
    f.vel.multiplyScalar(1 - 0.9 * dt); f.vel.y -= 9.8 * dt;
    f.pos.addScaledVector(f.vel, dt);
    f.life -= dt;
    f.mesh.position.copy(f.pos);
    f.mesh.scale.setScalar(0.7 + Math.random() * 0.8);
    fire.spawn(f.pos, _e2.set(rand(-2, 2), rand(-2, 2), rand(-2, 2)), 0.45, 1.6, 0.3, 0xffffff, 0xff7a20);
    if (f.life <= 0 || f.pos.y < 0) { f.alive = false; scene.remove(f.mesh); }
  }
  flares = flares.filter((f) => f.alive);
}

function updateBullets(dt) {
  let n = 0;
  const playing = state === 'play' && P.alive;
  for (const b of bullets) {
    if (!b.alive) continue;
    if (playing) {
      _a.copy(b.pos).sub(P.prevPos);
      _b.copy(b.vel).sub(P.vel);
      const vv = _b.lengthSq();
      const tt = clamp(-_a.dot(_b) / vv, 0, dt);
      const dmin = _a.addScaledVector(_b, tt).length();
      if (dmin < 2.6) {
        b.alive = false;
        damage(LV.ciwsCfg.dmg, 'Destruido por el fuego del CIWS.');
        if (state === 'play') msg('¡IMPACTOS DE CIWS!', COL.R, 1.2);
        continue;
      }
      if (dmin < 40) P.underFire = 0.6;
    }
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;
    if (b.life <= 0 || b.pos.y < 0) {
      b.alive = false;
      if (b.pos.y < 0 && Math.random() < 0.15 && b.pos.distanceTo(camera.position) < 900) splash(b.pos, 0.18);
      continue;
    }
    if (n < MAX_B && b.pos.distanceToSquared(camera.position) > 400) {
      _dummy.position.copy(b.pos);
      _dummy.quaternion.setFromUnitVectors(ZF, _c.copy(b.vel).normalize());
      _dummy.scale.set(1, 1, 11);
      _dummy.updateMatrix();
      bulletMesh.setMatrixAt(n++, _dummy.matrix);
    }
  }
  bulletMesh.count = n;
  bulletMesh.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------------
//  Fin de misión
// ---------------------------------------------------------------------
function shipHit(s, crit, point) {
  P.alive = false;
  state = 'impact'; endT = 0; endShip = s; endWin = s.isTarget; P.critical = crit && s.isTarget;
  s.dead = true; s.deadT = 0; s.boomT = 0.4;
  s.fireLocal.copy(s.group.worldToLocal(point.clone()));
  s.fireLocal.y = Math.max(s.fireLocal.y, s.H);
  explode(point, 3.2);
  Sfx.explosion(2.4, 0);
  camMode = 'orbit'; orbitShip = s; orbitT = 0;
  orbitAng0 = Math.atan2(P.pos.x - s.group.position.x, P.pos.z - s.group.position.z) + 0.6;
  for (const m of interceptors) if (m.target === 'P') m.target = null;
  if (endWin) {
    lastScore = computeScore();
  } else {
    endReason = 'Impacto en un buque de escolta. El objetivo sigue a flote.';
  }
  unlockPointer();
}

function lose(reason, kind) {
  if (state !== 'play') return;
  P.alive = false; state = 'lost'; endT = 0; endWin = false; endReason = reason;
  if (kind === 'sea') { splash(P.pos, 2.2); Sfx.splash(); }
  else { explode(P.pos, kind === 'ground' ? 2 : 1.4); Sfx.explosion(1.6, 0); }
  camMode = 'static';
  for (const m of interceptors) if (m.target === 'P') m.target = null;
  unlockPointer();
}

function computeScore() {
  const par = LV.startDist / BASE_SPEED + 14;
  const rows = [
    ['Impacto en el objetivo', 2000],
    ['Impacto crítico (puente)', P.critical ? 1000 : 0],
    [`Integridad ${Math.round(P.hp)} %`, Math.round(P.hp) * 10],
    [`Combustible ${P.fuel.toFixed(1)} s`, Math.round(P.fuel * 20)],
    [`Señuelos sin usar ×${P.flares}`, P.flares * 100],
    [`Tiempo ${missionT.toFixed(1)} s`, Math.max(0, Math.round((par - missionT) * 30))],
  ];
  const total = rows.reduce((a, r) => a + r[1], 0);
  const grade = total >= 4600 ? 'S' : total >= 3800 ? 'A' : total >= 3000 ? 'B' : 'C';
  return { rows, total, grade };
}

function showResult() {
  const prev = state;
  state = 'result';
  camMode = 'orbit'; orbitShip = (prev === 'impact' && endShip) ? endShip : target; orbitT = 0;
  if (prev !== 'impact') orbitAng0 = rand(0, 6);
  specks.visible = false;
  const $ = (id) => document.getElementById(id);
  const title = $('resTitle'), sub = $('resSub'), rows = $('resRows'), next = $('btnNext');
  title.classList.toggle('red', !endWin);
  rows.innerHTML = '';
  if (endWin) {
    const last = levelIdx === LEVELS.length - 1;
    title.textContent = last ? 'CAMPAÑA COMPLETADA' : 'OBJETIVO DESTRUIDO';
    sub.textContent = `MISIÓN ${levelIdx + 1} · ${LV.name}` + (P.critical ? ' · IMPACTO CRÍTICO' : '');
    const best = store.get('best_' + levelIdx, 0);
    const isBest = lastScore.total > best;
    if (isBest) store.set('best_' + levelIdx, lastScore.total);
    store.set('unlocked', Math.max(store.get('unlocked', 0), Math.min(levelIdx + 1, LEVELS.length - 1)));
    $('resGrade').textContent = lastScore.grade;
    for (const [k, v] of lastScore.rows) rows.insertAdjacentHTML('beforeend', `<div><span>${k}</span><span>${v}</span></div>`);
    rows.insertAdjacentHTML('beforeend', `<div class="amber"><span>TOTAL</span><span>${lastScore.total}</span></div>`);
    rows.insertAdjacentHTML('beforeend', `<div><span>Récord</span><span>${isBest ? lastScore.total + ' ★ NUEVO' : best}</span></div>`);
    next.style.display = last ? 'none' : '';
  } else {
    title.textContent = 'MISIÓN FALLIDA';
    sub.textContent = `MISIÓN ${levelIdx + 1} · ${LV.name}`;
    $('resGrade').textContent = '—';
    const dist = target ? targetAimPoint(new V3()).distanceTo(P.pos) : 0;
    rows.insertAdjacentHTML('beforeend', `<div><span>Causa</span><span>${endReason}</span></div>`);
    rows.insertAdjacentHTML('beforeend', `<div><span>Distancia al objetivo</span><span>${Math.round(dist)} m</span></div>`);
    rows.insertAdjacentHTML('beforeend', `<div><span>Tiempo de vuelo</span><span>${missionT.toFixed(1)} s</span></div>`);
    next.style.display = 'none';
  }
  showScreen('result');
}

// ---------------------------------------------------------------------
//  Cámara, entorno y audio por frame
// ---------------------------------------------------------------------
function updateCamera(dt) {
  if (camMode === 'player') {
    const sh = P.shake * P.shake * 0.6 + (P.boost ? 0.04 : 0);
    camera.position.copy(P.pos).add(_e1.set(rand(-sh, sh), rand(-sh, sh), rand(-sh, sh)));
    camera.rotation.set(P.pitch + rand(-sh, sh) * 0.02, P.yaw, P.roll, 'YXZ');
    const fov = 72 + (P.boost ? 8 : 0) + (P.speed - BASE_SPEED) * 0.02;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, 1 - Math.exp(-dt * 4)); camera.updateProjectionMatrix(); }
  } else if (camMode === 'orbit' && orbitShip) {
    orbitT += dt;
    const c = orbitShip.group.position;
    const ang = orbitAng0 + orbitT * (state === 'menu' ? 0.07 : 0.18);
    const r = orbitShip.L * 1.7 + 70;
    camera.position.set(c.x + Math.sin(ang) * r, 30 + orbitShip.L * 0.22, c.z + Math.cos(ang) * r);
    camera.lookAt(c.x, 8 - orbitShip.sink * 0.3, c.z);
    if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
  }
  // 'static': la cámara se queda donde murió el misil
}

function updateEnv() {
  const cp = camera.position;
  sea.position.set(Math.round(cp.x / SEA_CELL) * SEA_CELL, 0, Math.round(cp.z / SEA_CELL) * SEA_CELL);
  sky.position.copy(cp); stars.position.copy(cp);
  sunDisc.position.copy(cp).addScaledVector(sunDir, 7500); sunDisc.lookAt(cp);
  sunHalo.position.copy(cp).addScaledVector(sunDir, 7600); sunHalo.lookAt(cp);
  if (specks.visible) {
    const sp = speckGeo.attributes.position;
    for (let i = 0; i < SPECK_N; i++) {
      let x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
      if (x - cp.x > SPECK_R) x -= 2 * SPECK_R; else if (x - cp.x < -SPECK_R) x += 2 * SPECK_R;
      if (y - cp.y > SPECK_R) y -= 2 * SPECK_R; else if (y - cp.y < -SPECK_R) y += 2 * SPECK_R;
      if (z - cp.z > SPECK_R) z -= 2 * SPECK_R; else if (z - cp.z < -SPECK_R) z += 2 * SPECK_R;
      sp.setXYZ(i, x, y, z);
    }
    sp.needsUpdate = true;
  }
}

let warnT = 0;
function updateAudio(dt) {
  const flying = state === 'play' && P.alive;
  Sfx.setEngine(flying ? 1 : 0, flying && P.boost);
  Sfx.setWind(flying ? clamp((P.speed - 100) / 260, 0, 1) : 0);
  let noise = 0;
  if (state === 'lost') noise = endT < 0.12 ? 0.3 : Math.min(1, 0.4 + endT * 0.8);
  Sfx.setStatic(state === 'lost' ? noise : 0);
  // Alarma de misil entrante
  let dmin = Infinity;
  if (flying) for (const m of interceptors) if (m.alive && m.target === 'P') dmin = Math.min(dmin, m.pos.distanceTo(P.pos));
  if (dmin < Infinity) {
    warnT -= dt;
    if (warnT <= 0) { Sfx.warn(); warnT = clamp(dmin / 2600, 0.09, 0.7); }
  }
  // Post-proceso: ruido y destellos
  let pn = noise;
  if (state === 'play') {
    if (P.hp < 40) pn = Math.max(pn, ((40 - P.hp) / 40) * 0.18 * (Math.random() < 0.3 ? 1 : 0.3));
    pn = Math.max(pn, P.dmgFlash * 0.3);
  }
  postMat.uniforms.uNoise.value = pn;
  postMat.uniforms.uFlash.value = state === 'play' ? P.dmgFlash : 0;
}

function updateMessages(dt) {
  for (const m of msgs) m.life -= dt;
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].life <= 0) msgs.splice(i, 1);
}

// ---------------------------------------------------------------------
//  HUD vectorial
// ---------------------------------------------------------------------
const _s1 = new V3(), _s2 = new V3();
function toScr(v) {
  _s1.copy(v).applyMatrix4(camera.matrixWorldInverse);
  _s2.copy(v).project(camera);
  const x = (_s2.x * 0.5 + 0.5) * HW, y = (-_s2.y * 0.5 + 0.5) * HH;
  const front = _s1.z < -1;
  return { x, y, front, on: front && x > -10 && x < HW + 10 && y > -10 && y < HH + 10, cx: _s1.x, cy: _s1.y };
}
const fmtDist = (d) => (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m');

function drawHUD() {
  const W = HW, H = HH;
  hc.clearRect(0, 0, W, H);
  if (state === 'menu' || state === 'result') return;
  const u = H / 720, cx = W / 2, cy = H / 2;
  const { G, R, A } = COL;
  const now = performance.now() / 1000;
  const blink = (hz = 2) => (now * hz) % 1 < 0.55;
  hc.save();
  hc.lineWidth = Math.max(1, 1.5 * u); hc.lineCap = 'square'; hc.shadowBlur = 5 * u;
  const setC = (c) => { hc.strokeStyle = c; hc.fillStyle = c; hc.shadowColor = c; };
  const T = (s, x, y, al = 'left', c = G, px = 14) => {
    setC(c); hc.font = `${Math.max(9, Math.round(px * u))}px "Lucida Console","Courier New",monospace`;
    hc.textAlign = al; hc.textBaseline = 'middle'; hc.fillText(s, x, y);
  };
  const line = (x1, y1, x2, y2) => { hc.beginPath(); hc.moveTo(x1, y1); hc.lineTo(x2, y2); hc.stroke(); };
  const brackets = (x, y, w, h, k) => {
    hc.beginPath();
    hc.moveTo(x - w, y - h + k); hc.lineTo(x - w, y - h); hc.lineTo(x - w + k, y - h);
    hc.moveTo(x + w - k, y - h); hc.lineTo(x + w, y - h); hc.lineTo(x + w, y - h + k);
    hc.moveTo(x + w, y + h - k); hc.lineTo(x + w, y + h); hc.lineTo(x + w - k, y + h);
    hc.moveTo(x - w + k, y + h); hc.lineTo(x - w, y + h); hc.lineTo(x - w, y + h - k);
    hc.stroke();
  };
  const edgeArrow = (sc, c, label) => {
    const ang = Math.atan2(-sc.cy, sc.cx);
    const x = cx + Math.cos(ang) * W * 0.43, y = cy + Math.sin(ang) * H * 0.39;
    setC(c);
    hc.save(); hc.translate(x, y); hc.rotate(ang);
    hc.beginPath(); hc.moveTo(14 * u, 0); hc.lineTo(-8 * u, -9 * u); hc.lineTo(-8 * u, 9 * u); hc.closePath(); hc.fill();
    hc.restore();
    if (label) T(label, x - Math.cos(ang) * 30 * u, y - Math.sin(ang) * 22 * u, 'center', c, 11);
  };

  if (state === 'impact') {
    hc.shadowBlur = 0; hc.fillStyle = '#000';
    const bh = H * 0.1; hc.fillRect(0, 0, W, bh); hc.fillRect(0, H - bh, W, bh);
    hc.shadowBlur = 5 * u;
    if (endWin) T(P.critical ? 'IMPACTO CRÍTICO · PUENTE DE MANDO' : 'IMPACTO CONFIRMADO', cx, H - bh / 2, 'center', A, 22);
    else T('IMPACTO EN BUQUE DE ESCOLTA', cx, H - bh / 2, 'center', R, 22);
    T('CÁM. EVALUACIÓN DE DAÑOS', 24 * u, bh / 2, 'left', G, 13);
    T('ENTER · CONTINUAR', cx, bh / 2, 'center', G, 11);
    if (blink(1.5)) { setC(R); hc.beginPath(); hc.arc(W - 90 * u, bh / 2, 6 * u, 0, 7); hc.fill(); T('REC', W - 76 * u, bh / 2, 'left', R, 13); }
    hc.restore(); return;
  }
  if (state === 'lost') {
    if (blink(2)) T('SEÑAL PERDIDA', cx, cy - 20 * u, 'center', R, 46);
    T(endReason, cx, cy + 34 * u, 'center', G, 16);
    hc.restore(); return;
  }

  // ---- vuelo (play / paused) ----
  if (P.hp < 35 && Math.random() < 0.25) hc.translate(rand(-3, 3) * u, rand(-2, 2) * u);
  const fovR = THREE.MathUtils.degToRad(camera.fov);

  // Escalera de cabeceo
  const right = _c.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  for (let a = -80; a <= 80; a += 10) {
    const rad = a * Math.PI / 180;
    if (Math.abs(rad - P.pitch) > fovR * 0.5) continue;
    const p0 = camera.position.clone().addScaledVector(forwardOf(P.yaw, rad, new V3()), 1000);
    const s0 = toScr(p0); if (!s0.front) continue;
    const s1 = toScr(p0.clone().addScaledVector(right, 60));
    const ang = Math.atan2(s1.y - s0.y, s1.x - s0.x);
    hc.save(); hc.translate(s0.x, s0.y); hc.rotate(ang);
    setC(a === 0 ? G : 'rgba(124,255,107,0.75)');
    const gap = 70 * u;
    if (a === 0) { line(-W, 0, -gap, 0); line(gap, 0, W, 0); }
    else {
      const half = 120 * u, tick = (a > 0 ? 8 : -8) * u;
      if (a < 0) hc.setLineDash([8 * u, 6 * u]);
      line(-half, 0, -gap, 0); line(gap, 0, half, 0);
      hc.setLineDash([]);
      line(-half, 0, -half, tick); line(half, 0, half, tick);
      T(String(Math.abs(a)), -half - 18 * u, 0, 'center', 'rgba(124,255,107,0.75)', 11);
      T(String(Math.abs(a)), half + 18 * u, 0, 'center', 'rgba(124,255,107,0.75)', 11);
    }
    hc.restore();
  }

  // Retícula central
  setC(G);
  hc.beginPath(); hc.arc(cx, cy, 26 * u, 0.25, Math.PI / 2 - 0.25); hc.stroke();
  hc.beginPath(); hc.arc(cx, cy, 26 * u, Math.PI / 2 + 0.25, Math.PI - 0.25); hc.stroke();
  hc.beginPath(); hc.arc(cx, cy, 26 * u, Math.PI + 0.25, 1.5 * Math.PI - 0.25); hc.stroke();
  hc.beginPath(); hc.arc(cx, cy, 26 * u, 1.5 * Math.PI + 0.25, 2 * Math.PI - 0.25); hc.stroke();
  line(cx - 40 * u, cy, cx - 30 * u, cy); line(cx + 30 * u, cy, cx + 40 * u, cy);
  line(cx, cy - 40 * u, cx, cy - 30 * u); line(cx, cy + 30 * u, cx, cy + 40 * u);
  hc.fillRect(cx - 1.5 * u, cy - 1.5 * u, 3 * u, 3 * u);

  // Rumbo (cinta superior)
  const hdg = ((-P.yaw * 180 / Math.PI) % 360 + 360) % 360;
  const tapeY = 46 * u, ppd = 7 * u;
  for (let d = Math.ceil((hdg - 32) / 5) * 5; d <= hdg + 32; d += 5) {
    const x = cx + (d - hdg) * ppd;
    const dd = ((d % 360) + 360) % 360;
    line(x, tapeY, x, tapeY + (dd % 10 === 0 ? 10 : 5) * u);
    if (dd % 30 === 0) {
      const lab = { 0: 'N', 90: 'E', 180: 'S', 270: 'O' }[dd] || String(dd / 10).padStart(2, '0');
      T(lab, x, tapeY - 10 * u, 'center', G, 12);
    }
  }
  line(cx, tapeY + 14 * u, cx - 6 * u, tapeY + 22 * u); line(cx, tapeY + 14 * u, cx + 6 * u, tapeY + 22 * u);
  T(String(Math.round(hdg)).padStart(3, '0'), cx, tapeY + 32 * u, 'center', G, 13);

  // Velocidad y altitud
  const lx = cx - 300 * u, rx = cx + 300 * u;
  setC(P.boost ? A : G);
  hc.strokeRect(lx - 52 * u, cy - 16 * u, 104 * u, 32 * u);
  T(String(Math.round(P.speed)), lx, cy, 'center', P.boost ? A : G, 20);
  T('VEL m/s', lx, cy - 28 * u, 'center', G, 11);
  if (P.boost) T('POSTCOMB.', lx, cy + 30 * u, 'center', A, 12);
  else if (P.fuel <= 0) T('PLANEO', lx, cy + 30 * u, 'center', A, 12);
  const low = P.pos.y < RADAR_ALT;
  setC(low ? A : G);
  hc.strokeRect(rx - 52 * u, cy - 16 * u, 104 * u, 32 * u);
  T(String(Math.round(P.pos.y)), rx, cy, 'center', low ? A : G, 20);
  T('ALT m', rx, cy - 28 * u, 'center', G, 11);
  if (low) T('RASANTE', rx, cy + 30 * u, 'center', A, 12);
  if (P.pos.y < 25 && blink(4)) T('¡ALTITUD!', rx, cy + 48 * u, 'center', R, 12);

  // Estado de radar y misión
  T(`MISIÓN ${levelIdx + 1} · ${LV.name}`, 30 * u, 30 * u, 'left', G, 13);
  T(`T+${missionT.toFixed(1)} s`, 30 * u, 50 * u, 'left', G, 12);
  if (P.detected) { if (blink(1.5)) T('RADAR ENEMIGO: DETECTADO', 30 * u, 70 * u, 'left', R, 12); }
  else T('RADAR ENEMIGO: OCULTO', 30 * u, 70 * u, 'left', G, 12);
  T(Sfx.muted ? 'SONIDO OFF' : '', W - 30 * u, 30 * u, 'right', G, 11);

  // Barras inferiores
  const bar = (x, y, w, h, f, c, label, val) => {
    setC(c); hc.strokeRect(x, y, w, h);
    hc.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(f, 0, 1)), h - 4);
    T(label, x, y - 10 * u, 'left', c, 11); T(val, x + w, y - 10 * u, 'right', c, 11);
  };
  const by = H - 70 * u, bw = 170 * u, bh = 12 * u;
  const fuelC = P.fuel < 8 ? (blink(3) ? R : A) : G;
  bar(30 * u, by, bw, bh, P.fuel / FUEL, fuelC, 'COMBUSTIBLE', P.fuel.toFixed(1) + ' s');
  const hpC = P.hp < 35 ? R : P.hp < 65 ? A : G;
  bar(30 * u, by + 40 * u, bw, bh, P.hp / 100, hpC, 'INTEGRIDAD', Math.round(P.hp) + ' %');
  T('SEÑUELOS', 230 * u, by - 10 * u, 'left', G, 11);
  for (let i = 0; i < 6; i++) {
    setC(i < P.flares ? A : 'rgba(124,255,107,0.3)');
    hc.beginPath(); hc.arc(238 * u + i * 16 * u, by + 6 * u, 5 * u, 0, 7);
    i < P.flares ? hc.fill() : hc.stroke();
  }

  // Objetivo
  const tp = targetAimPoint(new V3());
  const dist = tp.distanceTo(P.pos);
  T(`DIST ${fmtDist(dist)}`, W - 30 * u, by, 'right', G, 14);
  T(`T-IMP ${(dist / Math.max(1, P.speed)).toFixed(1)} s`, W - 30 * u, by + 22 * u, 'right', G, 12);
  T(P.locked ? 'BLANCO FIJADO' : 'BUSCANDO', W - 30 * u, by + 44 * u, 'right', P.locked ? A : G, 12);
  const ts = toScr(tp);
  if (ts.on) {
    const f = (H / 2) / Math.tan(fovR / 2);
    const half = clamp(target.L / dist * f * 0.5, 16 * u, 260 * u);
    const c = P.locked ? A : G;
    setC(c);
    brackets(ts.x, ts.y, half, Math.max(12 * u, half * 0.45), 10 * u);
    T(`OBJ ${fmtDist(dist)}`, ts.x, ts.y - Math.max(12 * u, half * 0.45) - 12 * u, 'center', c, 12);
    if (P.locked) {
      setC(A); const k = 7 * u;
      hc.beginPath(); hc.moveTo(ts.x, ts.y - k); hc.lineTo(ts.x + k, ts.y); hc.lineTo(ts.x, ts.y + k); hc.lineTo(ts.x - k, ts.y); hc.closePath(); hc.stroke();
      if (blink(3)) T('FIJADO', ts.x, ts.y + Math.max(12 * u, half * 0.45) + 14 * u, 'center', A, 12);
    }
  } else edgeArrow(ts, G, 'OBJ');

  // Escoltas
  for (const s of ships) {
    if (s.isTarget || s.dead) continue;
    const sc = toScr(s.group.position);
    if (!sc.on) continue;
    setC('rgba(124,255,107,0.6)');
    hc.strokeRect(sc.x - 7 * u, sc.y - 5 * u, 14 * u, 10 * u);
    T('ESC', sc.x, sc.y - 14 * u, 'center', 'rgba(124,255,107,0.6)', 10);
  }

  // Interceptores
  let threat = false;
  for (const m of interceptors) {
    if (!m.alive) continue;
    const mine = m.target === 'P';
    if (mine) threat = true;
    const sc = toScr(m.pos);
    const c = mine ? R : 'rgba(255,198,64,0.6)';
    if (sc.on) {
      setC(c); const k = 9 * u;
      hc.beginPath(); hc.moveTo(sc.x, sc.y - k); hc.lineTo(sc.x + k, sc.y + k * 0.7); hc.lineTo(sc.x - k, sc.y + k * 0.7); hc.closePath(); hc.stroke();
      T(mine ? fmtDist(m.pos.distanceTo(P.pos)) : 'SEÑUELO', sc.x, sc.y + 18 * u, 'center', c, 10);
    } else if (mine) edgeArrow(sc, R, fmtDist(m.pos.distanceTo(P.pos)));
  }

  // Avisos
  if (threat && blink(3)) T('▲ MISIL ENTRANTE ▲', cx, cy - 150 * u, 'center', R, 24);
  if (P.underFire > 0 && blink(4)) T('FUEGO ANTIAÉREO', cx, cy - 120 * u, 'center', A, 16);
  if (P.fuel > 0 && P.fuel < 8 && blink(2)) T('COMBUSTIBLE BAJO', cx, cy + 160 * u, 'center', R, 14);
  let my = cy + 95 * u;
  for (const m of msgs) { T(m.text, cx, my, 'center', m.color, 15); my += 22 * u; }
  if (state === 'paused') { hc.restore(); return; }
  if (missionT < 4 && !document.pointerLockElement) T('HAZ CLIC PARA CAPTURAR EL RATÓN', cx, cy + 200 * u, 'center', A, 12);
  hc.restore();
}

// ---------------------------------------------------------------------
//  Interfaz: menús, teclado, ratón, pausa
// ---------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
function showScreen(id) { for (const s of ['menu', 'pause', 'result']) $(s).classList.toggle('on', s === id); }

function refreshSettingsLabels() {
  $('invState').textContent = settings.invert ? 'SÍ' : 'NO';
  $('resState').textContent = RES[settings.res] + 'p';
  $('muteState').textContent = settings.mute ? 'NO' : 'SÍ';
}
function buildMenu() {
  const list = $('levelList'); list.innerHTML = '';
  const unlocked = store.get('unlocked', 0);
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    const locked = i > unlocked;
    b.className = 'lvl' + (locked ? ' locked' : '') + (i === menuSel ? ' sel' : '');
    const best = store.get('best_' + i, 0);
    b.innerHTML = `<span class="n">${i + 1}. ${lv.name}</span>${lv.desc}<br><span class="best">${locked ? 'BLOQUEADA' : 'RÉCORD: ' + (best || '—')}</span>`;
    b.onclick = () => { if (!locked) { Sfx.init(); startLevel(i); } };
    b.onmouseenter = () => { if (!locked && menuSel !== i) { menuSel = i; buildMenu(); previewLevel(i); } };
    list.appendChild(b);
  });
  refreshSettingsLabels();
}
function goMenu() {
  unlockPointer();
  menuSel = Math.min(menuSel, store.get('unlocked', 0));
  previewLevel(menuSel);
  buildMenu();
  showScreen('menu');
}
function pause() {
  if (state !== 'play') return;
  state = 'paused'; pausedAt = performance.now();
  showScreen('pause');
  unlockPointer();
  Sfx.setEngine(0, false); Sfx.setGun(0); Sfx.setWind(0);
  for (const k in keys) keys[k] = false;
  mouseBoost = false;
}
function resume() {
  if (state !== 'paused' || performance.now() - pausedAt < 200) return;
  state = 'play'; showScreen(null); lockPointer();
}
function lockPointer() { try { const r = canvas.requestPointerLock && canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
function unlockPointer() { if (document.pointerLockElement) document.exitPointerLock(); }
function nextOrRetry() {
  if (endWin && levelIdx < LEVELS.length - 1) { menuSel = levelIdx + 1; startLevel(levelIdx + 1); }
  else startLevel(levelIdx);
}
function toggleSetting(code) {
  if (code === 'KeyI') { settings.invert = !settings.invert; msg('EJE VERTICAL ' + (settings.invert ? 'INVERTIDO' : 'NORMAL'), COL.A, 1.5); }
  else if (code === 'KeyV') { settings.res = (settings.res + 1) % RES.length; resize(); msg('RESOLUCIÓN ' + RES[settings.res] + 'p', COL.A, 1.5); }
  else if (code === 'KeyM') { Sfx.init(); settings.mute = Sfx.toggleMute(); }
  else return false;
  saveSettings(); refreshSettingsLabels();
  return true;
}

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (state !== 'paused' && toggleSetting(e.code)) return;
  switch (state) {
    case 'menu': {
      const unlocked = store.get('unlocked', 0);
      if (e.code === 'Enter' || e.code === 'Space') startLevel(menuSel);
      else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.code)) {
        const d = (e.code === 'ArrowRight' || e.code === 'ArrowDown') ? 1 : -1;
        const n = clamp(menuSel + d, 0, unlocked);
        if (n !== menuSel) { menuSel = n; buildMenu(); previewLevel(n); Sfx.init(); Sfx.ui(); }
      }
      break;
    }
    case 'play':
      if (e.code === 'Escape' || e.code === 'KeyP') pause();
      else if (e.code === 'KeyR') startLevel(levelIdx);
      else if (e.code === 'Space' || e.code === 'KeyF') dropFlares();
      break;
    case 'paused':
      if (e.code === 'Escape' || e.code === 'KeyP') resume();
      else if (e.code === 'KeyR') startLevel(levelIdx);
      else if (e.code === 'KeyQ') goMenu();
      else if (e.code === 'KeyM') { toggleSetting('KeyM'); }
      break;
    case 'impact': case 'lost':
      if (e.code === 'Enter' || e.code === 'Space') showResult();
      else if (e.code === 'KeyR') startLevel(levelIdx);
      break;
    case 'result':
      if (e.code === 'KeyR') startLevel(levelIdx);
      else if (e.code === 'Enter' || e.code === 'KeyN') nextOrRetry();
      else if (e.code === 'Escape' || e.code === 'KeyQ') goMenu();
      break;
  }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseBoost = false; pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

let wasLocked = false;
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (wasLocked && !locked && state === 'play') pause();
  wasLocked = locked;
});
addEventListener('mousemove', (e) => {
  if (state !== 'play' || document.pointerLockElement !== canvas) return;
  P.pendYaw = clamp(P.pendYaw - e.movementX * MOUSE_SENS, -0.6, 0.6);
  P.pendPitch = clamp(P.pendPitch - e.movementY * MOUSE_SENS * (settings.invert ? -1 : 1), -0.6, 0.6);
});
canvas.addEventListener('mousedown', (e) => {
  if (state !== 'play') return;
  if (document.pointerLockElement !== canvas) { lockPointer(); return; }
  if (e.button === 0) mouseBoost = true;
  else if (e.button === 2) dropFlares();
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseBoost = false; });
addEventListener('contextmenu', (e) => e.preventDefault());

$('btnResume').onclick = () => { pausedAt = 0; resume(); };
$('btnPauseMenu').onclick = goMenu;
$('btnNext').onclick = nextOrRetry;
$('btnRetry').onclick = () => startLevel(levelIdx);
$('btnMenu').onclick = goMenu;
$('pause').addEventListener('click', (e) => { if (e.target === $('pause')) { pausedAt = 0; resume(); } });

// ---------------------------------------------------------------------
//  Bucle principal
// ---------------------------------------------------------------------
function update(dt) {
  timeU.value += dt;
  if (state === 'play') { missionT += dt; updatePlayer(dt); }
  updateShips(dt);
  if (state === 'play') checkCollisions();
  updateDefenses(dt);
  updateInterceptors(dt);
  updateFlares(dt);
  updateBullets(dt);
  fire.update(dt); smoke.update(dt); debris.update(dt);
  if (state === 'impact') { endT += dt; if (endT > 7.5) showResult(); }
  if (state === 'lost') { endT += dt; if (endT > 2.6) showResult(); }
  updateCamera(dt);
  updateEnv();
  updateMessages(dt);
}
function render() {
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
}
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (state !== 'paused') update(dt);
  updateAudio(dt);
  render();
  drawHUD();
}

resize();
previewLevel(menuSel);
buildMenu();
requestAnimationFrame(loop);

// Gancho de depuración para pruebas automáticas
window.__misil = {
  start: startLevel, get state() { return state; }, get reason() { return endReason; }, P, get ships() { return ships; },
  get interceptors() { return interceptors; }, keys, step: (dt) => update(dt), drop: dropFlares,
};
})();
