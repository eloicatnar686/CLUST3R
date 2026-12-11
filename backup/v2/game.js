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
const settings = Object.assign({ invert: false, res: 1, mute: false, third: false, missile: 0 }, store.get('settings', {}));
const saveSettings = () => store.set('settings', settings);

// ---------------------------------------------------------------------
//  Configuración del juego
// ---------------------------------------------------------------------
// Valores del misil activo (los fija applyMissileType según el tipo elegido)
let FUEL = 45, BASE_SPEED = 235, BOOST_SPEED = 345, MAX_YAW = 1.25, MAX_PITCH = 1.05;
const BULLET_SPEED = 1050, RADAR_ALT = 40, MOUSE_SENS = 0.0022, CIWS_MIN = 250;
const OVERDRIVE_SPEED = 520, INTRO_END = 5.4;

// Tipos de misil: estadísticas, habilidad especial (tecla E) y aspecto del modelo
const MISSILES = [
  { id: 'lanza', name: 'LANZA', role: 'Equilibrado', hp: 100, speed: 235, boost: 345, turn: 1.0, flares: 6, fuel: 45,
    ab: { name: 'SOBREIMPULSO', desc: '3 s a 520 m/s sin gastar combustible: atraviesa el fuego CIWS en un suspiro.', dur: 3, charges: 2, cd: 4 },
    look: { body: 0xe6e6dc, nose: 0xc8321e, fin: 0x3c4650, r: 0.38, len: 5.5, seg: 8, fins: 1.0 } },
  { id: 'espectro', name: 'ESPECTRO', role: 'Sigilo', hp: 70, speed: 228, boost: 335, turn: 1.15, flares: 4, fuel: 45,
    ab: { name: 'CAMUFLAJE', desc: '4 s invisible al radar: los SAM se desenganchan y los CIWS solo te ven a menos de 500 m.', dur: 4, charges: 2, cd: 5 },
    look: { body: 0x2c3138, nose: 0x1a1d22, fin: 0x3a414a, r: 0.48, len: 5.8, seg: 4, fins: 0.8 } },
  { id: 'martillo', name: 'MARTILLO', role: 'Pesado', hp: 150, speed: 215, boost: 315, turn: 0.82, flares: 6, fuel: 50,
    ab: { name: 'ESCUDO', desc: '3 s de blindaje reactivo que absorbe todos los impactos.', dur: 3, charges: 2, cd: 5 },
    look: { body: 0x5f6b3c, nose: 0x3b4226, fin: 0x2f3520, r: 0.56, len: 6.2, seg: 7, fins: 1.35 } },
  { id: 'aguja', name: 'AGUJA', role: 'Precisión', hp: 85, speed: 250, boost: 360, turn: 1.1, flares: 5, fuel: 42,
    ab: { name: 'TIEMPO BALA', desc: '4 s de cámara lenta: el mundo va al 30 % y tú sigues girando a tope.', dur: 4, charges: 2, cd: 4 },
    look: { body: 0xc9ced3, nose: 0x2a6fd0, fin: 0x5a6068, r: 0.28, len: 6.6, seg: 8, fins: 0.75, canards: true } },
];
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
    uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintAmt: { value: 0 }, uDesat: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime, uNoise, uFlash, uLevels, uTintAmt, uDesat; uniform vec3 uTint;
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
      c = mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114))), uDesat);
      c = mix(c, c * uTint, uTintAmt);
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
      this.items.push({ m, vel: new V3(), life: 0, max: 1, s0: 1, s1: 1, c0: new THREE.Color(), c1: new THREE.Color(), drag: 0, grav: 0, spin: 0, alive: false, near: 100 });
    }
  }
  spawn(pos, vel, life, s0, s1, c0, c1, drag = 0, grav = 0, spin = 0) {
    const p = this.items[this.cur]; this.cur = (this.cur + 1) % this.items.length;
    p.alive = true; p.life = 0; p.max = life; p.m.position.copy(pos); p.vel.copy(vel);
    p.s0 = s0; p.s1 = s1; p.c0.set(c0); p.c1.set(c1); p.drag = drag; p.grav = grav; p.spin = spin; p.near = 100;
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
      p.m.visible = p.m.position.distanceToSquared(camera.position) > p.near;   // no tapar la cámara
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
  overdrive: false, cloaked: false, shielded: false, shieldHit: 0,
};
const AB = { charges: 0, active: 0, cd: 0 };   // habilidad especial
let timeScale = 1;
const keys = {};
const key = (c) => !!keys[c];
let mouseBoost = false;

// ---------------------------------------------------------------------
//  Estado de la partida
// ---------------------------------------------------------------------
let state = 'menu';        // menu | intro | play | paused | impact | lost | result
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
  if (plane) { scene.remove(plane); plane = null; }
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
    if (distToSegment2D(x, z, 0, 2000, tx, tz) < 700) continue;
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

// quick = true: sin animación de entrada (reintentos con R)
function startLevel(i, quick = false) {
  Sfx.init();
  if (settings.mute !== Sfx.muted) Sfx.toggleMute();
  buildLevelWorld(i);
  applyMissileType();
  Object.assign(P, { yaw: 0, pitch: 0, roll: 0, speed: 200, fuel: FUEL, hp: 100, flares: MT.flares, alive: true, boost: false,
    pendYaw: 0, pendPitch: 0, kx: 0, ky: 0, flareCool: 0, shake: 0, dmgFlash: 0, locked: false, critical: false, detected: true,
    underFire: 0, overdrive: false, cloaked: false, shielded: false, shieldHit: 0 });
  P.acc.set(0, 0, 0);
  missionT = 0; endT = 0; lastScore = null; endShip = null; timeScale = 1;
  startedAt = performance.now();
  showScreen(null);
  // Avión lanzador con el misil colgado del ala
  plane = buildPlane();
  plane.position.set(0, 340, 1100);
  plane.userData.t = 0;
  scene.add(plane);
  pylon.set(4, -1.45 - MT.look.r, 1.6);
  P.pos.copy(plane.position).add(pylon); P.prevPos.copy(P.pos);
  forwardOf(P.yaw, P.pitch, P.fwd); P.vel.copy(P.fwd).multiplyScalar(P.speed);
  introT = 0; ignited = false; introVy = 0;
  state = 'intro'; camMode = 'intro'; specks.visible = false;
  lockPointer();
  if (quick) { scene.remove(plane); plane = null; P.pos.set(0, 320, 0); finishIntro(); }
  else Sfx.beep(440, 0.12, 'square', 0.1, 400);
}

function forwardOf(yaw, pitch, out) { return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
function targetAimPoint(out = new V3()) { return target.group.localToWorld(out.copy(target.bridge)); }

// ---------------------------------------------------------------------
//  Tipos de misil: modelo 3D y habilidades especiales
// ---------------------------------------------------------------------
let MT = MISSILES[0], missileModel = null;
function buildMissileModel(mt) {
  const k = mt.look, g = new THREE.Group(), L = k.len, r = k.r;
  const mBody = lam(k.body, { transparent: true }), mNose = lam(k.nose, { transparent: true }), mFin = lam(k.fin, { transparent: true });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, L, k.seg), mBody);
  body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(r, L * 0.3, k.seg), mNose);
  nose.rotation.x = -Math.PI / 2; nose.position.z = -(L / 2 + L * 0.15); g.add(nose);
  for (let i = 0; i < 4; i++) {
    const piv = new THREE.Group(); piv.rotation.z = i * Math.PI / 2 + (k.seg === 4 ? 0 : Math.PI / 4);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, r * 2.4 * k.fins, L * 0.2), mFin);
    f.position.set(0, r + r * 1.2 * k.fins, L / 2 - L * 0.12); piv.add(f);
    if (k.canards) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.05, r * 1.8, L * 0.08), mFin); c.position.set(0, r * 1.9, -L * 0.24); piv.add(c); }
    g.add(piv);
  }
  const flameGeo = new THREE.ConeGeometry(r * 0.85, L * 0.55, 6); flameGeo.translate(0, L * 0.275, 0);
  const flame = new THREE.Mesh(flameGeo, basic(0xffa030, { fog: false }));
  flame.rotation.x = Math.PI / 2; flame.position.z = L / 2; g.add(flame);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.75, 0), basic(0xfff4c0, { fog: false }));
  core.position.z = L / 2 + 0.1; g.add(core);
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(L * 0.7, 1),
    new THREE.MeshBasicMaterial({ color: 0x66ccff, wireframe: true, transparent: true, opacity: 0.75, fog: false }));
  shield.scale.set(0.62, 0.62, 1); shield.visible = false; g.add(shield);
  g.userData = { flame, core, shield, mats: [mBody, mNose, mFin] };
  return g;
}

function applyMissileType() {
  MT = MISSILES[settings.missile] || MISSILES[0];
  FUEL = MT.fuel; BASE_SPEED = MT.speed; BOOST_SPEED = MT.boost;
  MAX_YAW = 1.25 * MT.turn; MAX_PITCH = 1.05 * MT.turn;
  AB.charges = MT.ab.charges; AB.active = 0; AB.cd = 0;
  if (missileModel) scene.remove(missileModel);
  missileModel = buildMissileModel(MT);
  missileModel.visible = false;
  scene.add(missileModel);
}

function useAbility() {
  if (state !== 'play' || !P.alive) return;
  if (AB.active > 0 || AB.cd > 0 || AB.charges <= 0) { Sfx.beep(170, 0.14, 'square', 0.08); return; }
  AB.charges--; AB.active = MT.ab.dur;
  Sfx.ability(MT.id);
  msg(`${MT.ab.name} ACTIVADO`, COL.A, 2);
  if (MT.id === 'espectro') {
    let n = 0;
    for (const m of interceptors) if (m.target === 'P') { m.target = null; n++; }
    if (n) msg(n > 1 ? `${n} INTERCEPTORES SIN BLANCO` : 'INTERCEPTOR SIN BLANCO', COL.G, 2);
  }
  if (MT.id === 'lanza') P.shake = Math.min(1.2, P.shake + 0.7);
}

function updateAbility(rdt) {
  if (AB.active > 0) {
    AB.active -= rdt;
    if (AB.active <= 0) {
      AB.active = 0; AB.cd = MT.ab.cd;
      if (state === 'play') { msg(`${MT.ab.name} AGOTADO`, COL.G, 1.5); Sfx.abilityEnd(MT.id); }
    }
  } else if (AB.cd > 0) AB.cd = Math.max(0, AB.cd - rdt);
  const on = AB.active > 0 && state === 'play' && P.alive;
  P.overdrive = on && MT.id === 'lanza';
  P.cloaked = on && MT.id === 'espectro';
  P.shielded = on && MT.id === 'martillo';
  timeScale = on && MT.id === 'aguja' ? 0.3 : 1;
  P.shieldHit = Math.max(0, P.shieldHit - rdt * 3);
}

function updateMissileModel(dt) {
  if (!missileModel) return;
  const show = P.alive && ((state === 'intro' && (settings.third || introT < INTRO_END - 0.35)) ||
    ((state === 'play' || state === 'paused') && settings.third));
  missileModel.visible = show;
  if (!show) return;
  missileModel.position.copy(P.pos);
  missileModel.rotation.set(P.pitch, P.yaw, P.roll, 'YXZ');
  const ud = missileModel.userData;
  const lit = state !== 'intro' || ignited;
  ud.flame.visible = lit && !P.cloaked; ud.core.visible = lit && !P.cloaked;
  ud.flame.scale.set(1, (P.overdrive ? 2.2 : P.boost ? 1.5 : 1) * (0.75 + Math.random() * 0.5), 1);
  ud.shield.visible = P.shielded;
  if (P.shielded) { ud.shield.rotation.z += dt * 3; ud.shield.material.opacity = 0.5 + P.shieldHit * 0.5; }
  const op = P.cloaked ? 0.15 + Math.random() * 0.12 : 1;
  for (const m of ud.mats) m.opacity = op;
}

let trailT = 0;
function updateTrail(dt) {
  const flying = (state === 'play' && P.alive) || (state === 'intro' && ignited);
  if (!flying || P.cloaked || dt <= 0) return;
  trailT -= dt;
  if (trailT > 0) return;
  trailT = 0.03;
  const tail = _e1.copy(P.pos).addScaledVector(P.fwd, -(MT.look.len / 2 + 1.5));
  smoke.spawn(tail, _e2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 1.4, MT.look.r * 1.6, MT.look.r * 5, 0xe6e6e6, 0xa0a0a0, 1, 0).near = 22 * 22;
}

// ---------------------------------------------------------------------
//  Animación de entrada: avión lanzador → suelta → ignición → control
// ---------------------------------------------------------------------
let plane = null, introT = 0, ignited = false, introVy = 0;
const pylon = new V3();
function buildPlane() {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const m = lam(0x8a96a3, { side: THREE.DoubleSide, emissive: 0x1a1e24 }), dk = lam(0x4a535c, { side: THREE.DoubleSide });
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.8, 17, 6), m); fus.rotation.x = Math.PI / 2; g.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.2, 5, 6), m); nose.rotation.x = -Math.PI / 2; nose.position.z = -11; g.add(nose);
  const can = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), basic(0x16222c)); can.scale.set(0.8, 0.55, 2.2); can.position.set(0, 1.0, -7); g.add(can);
  const ws = new THREE.Shape(); ws.moveTo(0, -3); ws.lineTo(11, 3.5); ws.lineTo(11, 5.5); ws.lineTo(0, 4.5); ws.closePath();
  const wg = new THREE.ExtrudeGeometry(ws, { depth: 0.35, bevelEnabled: false }); wg.rotateX(Math.PI / 2);
  const wr = new THREE.Mesh(wg, m); wr.position.set(0.8, -0.2, 0); g.add(wr);
  const wl = new THREE.Mesh(wg, m); wl.scale.x = -1; wl.position.set(-0.8, -0.2, 0); g.add(wl);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(4.5, 0); fs.lineTo(5.5, 4.5); fs.lineTo(3.5, 4.5); fs.closePath();
  const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.3, bevelEnabled: false }); fg.rotateY(-Math.PI / 2);
  const fin = new THREE.Mesh(fg, dk); fin.position.set(0.15, 0.8, 3.5); g.add(fin);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 2.5), dk); stab.position.set(0, 0, 7.4); g.add(stab);
  for (const sx of [-0.5, 0.5]) {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 6), basic(0xffa040, { fog: false }));
    e.rotation.x = Math.PI / 2; e.position.set(sx, 0, 8.6); g.add(e);
  }
  const py = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 2.2), dk); py.position.set(4, -0.85, 1.6); g.add(py);
  // Luces de posición
  const lr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), basic(0xff2a2a, { fog: false })); lr.position.set(-11.8, -0.3, 4.6); g.add(lr);
  const lg = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), basic(0x2aff5a, { fog: false })); lg.position.set(11.8, -0.3, 4.6); g.add(lg);
  return g;
}

function updatePlane(dt) {
  if (!plane) return;
  const ud = plane.userData;
  ud.t += dt;
  const k = Math.max(0, ud.t - 2.2);
  plane.rotation.y = -Math.min(0.5, k * 0.12);
  plane.rotation.x = Math.min(0.18, k * 0.06);
  plane.rotation.z = -Math.min(0.7, k * 0.35);
  _a.set(0, 0, -200).applyEuler(plane.rotation);
  plane.position.addScaledVector(_a, dt);
  if (ud.t > 25) { scene.remove(plane); plane = null; }
}

function ignitionFx() {
  const tail = _b.copy(P.pos).addScaledVector(P.fwd, -(MT.look.len / 2 + 1));
  for (let i = 0; i < 14; i++) fire.spawn(tail, randDir().multiplyScalar(rand(4, 16)), rand(0.3, 0.6), 1.5, 4, 0xfff2a0, 0xff5010, 2, 0);
  for (let i = 0; i < 10; i++) smoke.spawn(tail, randDir().multiplyScalar(rand(3, 10)), rand(1.5, 2.5), 2, 7, 0xdddddd, 0x888888, 1, 0);
  Sfx.ignition();
  P.shake = 0.9;
}

function updateIntro(dt) {
  introT += dt;
  const t = introT;
  P.prevPos.copy(P.pos);
  if (t < 2.2) {
    P.pos.copy(plane.position).add(pylon); P.speed = 200; P.pitch = 0;
  } else {
    if (!ignited && t >= 3.1) { ignited = true; ignitionFx(); }
    if (!ignited) {
      if (introVy === 0) { introVy = -0.1; Sfx.beep(120, 0.12, 'square', 0.12); msg('SEPARACIÓN', COL.A, 1); }
      introVy -= 14 * dt;
      P.pitch = approach(P.pitch, -0.12, dt * 0.25);
      P.speed = approach(P.speed, 185, 15 * dt);
    } else {
      P.speed = approach(P.speed, BASE_SPEED, 90 * dt);
      introVy = approach(introVy, 0, 30 * dt);
      P.pitch = approach(P.pitch, -0.03, dt * 0.2);
    }
    forwardOf(P.yaw, P.pitch, P.fwd);
    P.vel.copy(P.fwd).multiplyScalar(P.speed); P.vel.y += introVy;
    P.pos.addScaledVector(P.vel, dt);
  }
  P.shake = Math.max(0, P.shake - dt * 1.5);
  if (t >= INTRO_END) finishIntro();
}

function finishIntro() {
  if (state !== 'intro') return;
  if (!ignited) { ignited = true; ignitionFx(); }
  P.speed = Math.max(P.speed, BASE_SPEED * 0.9);
  P.pitch = clamp(P.pitch, -0.08, 0.05);
  if (P.pos.y < 120) P.pos.y = 120;
  forwardOf(P.yaw, P.pitch, P.fwd);
  P.vel.copy(P.fwd).multiplyScalar(P.speed); P.prevPos.copy(P.pos);
  state = 'play'; camMode = 'player'; specks.visible = true; tpReset = true;
  msgs.length = 0;
  msg('BUSCADOR ACTIVO · CONTROL TRANSFERIDO', COL.A, 2.5);
  msg(`OBJETIVO: ${LV.name} · [E] ${MT.ab.name}`, COL.G, 3.5);
}

// ---------------------------------------------------------------------
//  Actualización del jugador
// ---------------------------------------------------------------------
const _a = new V3(), _b = new V3(), _c = new V3(), _pv = new V3(), _tp = new V3();
// dt = tiempo del mundo (afectado por la cámara lenta); rdt = tiempo real (giros y controles)
function updatePlayer(dt, rdt = dt) {
  P.prevPos.copy(P.pos); _pv.copy(P.vel);
  const kx = (key('KeyD') || key('ArrowRight') ? 1 : 0) - (key('KeyA') || key('ArrowLeft') ? 1 : 0);
  let ky = (key('KeyW') || key('ArrowUp') ? 1 : 0) - (key('KeyS') || key('ArrowDown') ? 1 : 0);
  if (settings.invert) ky = -ky;
  P.kx = approach(P.kx, kx, rdt * 4.5); P.ky = approach(P.ky, ky, rdt * 4.5);
  const glide = P.fuel <= 0;
  const tm = (glide ? 0.6 : 1) * (P.overdrive ? 0.8 : 1);
  const my = MAX_YAW * tm * rdt, mp = MAX_PITCH * tm * rdt;
  const mYaw = clamp(P.pendYaw, -my, my); P.pendYaw -= mYaw;
  const mPit = clamp(P.pendPitch, -mp, mp); P.pendPitch -= mPit;
  const decay = Math.exp(-rdt * 3); P.pendYaw *= decay; P.pendPitch *= decay;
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
    const as = (dist < 800 ? 0.75 : 0.32) * rdt;
    dYaw += clamp(angDiff(ty, P.yaw), -as, as);
    dPitch += clamp(tpch - P.pitch, -as, as);
  }
  if (glide) dPitch -= 0.18 * dt;
  if (P.pos.y > 2400) dPitch -= 0.4 * dt;
  P.yaw += dYaw;
  P.pitch = clamp(P.pitch + dPitch, -1.45, 1.45);
  const rollT = clamp((dYaw / Math.max(rdt, 1e-4)) / MAX_YAW, -1, 1) * 0.5;
  P.roll = lerp(P.roll, rollT, 1 - Math.exp(-rdt * 4));

  // Velocidad y combustible
  P.boost = !glide && !P.overdrive && (key('ShiftLeft') || key('ShiftRight') || mouseBoost);
  const tgt = P.overdrive ? OVERDRIVE_SPEED : glide ? 130 : P.boost ? BOOST_SPEED : BASE_SPEED;
  P.speed = approach(P.speed, tgt, (P.overdrive ? 420 : glide ? 9 : 70) * dt);
  if (!glide && !P.overdrive) {
    P.fuel = Math.max(0, P.fuel - dt * (P.boost ? 2.6 : 1));
    if (P.fuel === 0) msg('SIN COMBUSTIBLE · PLANEO', COL.A, 3);
  }
  P.flareCool -= rdt;

  forwardOf(P.yaw, P.pitch, P.fwd);
  P.vel.copy(P.fwd).multiplyScalar(P.speed);
  P.pos.addScaledVector(P.vel, dt);
  _b.copy(P.vel).sub(_pv).divideScalar(Math.max(dt, 1e-3));
  P.acc.lerp(_b, 0.25);
  P.shake = Math.max(0, P.shake - rdt * 1.5);
  P.dmgFlash = Math.max(0, P.dmgFlash - rdt * 3);
  P.underFire = Math.max(0, P.underFire - rdt);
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
  if (P.shielded) {               // ESCUDO: absorbe el impacto
    P.shieldHit = 1;
    Sfx.beep(1500, 0.06, 'triangle', 0.09, -700);
    return;
  }
  P.hp -= amount * 100 / MT.hp;   // la integridad es un %: los misiles con más blindaje pierden menos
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
    s.detected = active && !P.cloaked && (P.pos.y > RADAR_ALT || s.dist < 1300);
    if (s.detected && s.dist < 8000) anyDet = true;
    const cfg = LV.ciwsCfg;
    _qi.copy(s.group.quaternion).invert();
    for (const c of s.ciws) {
      c.flash.getWorldPosition(c.wpos);
      const d = c.wpos.distanceTo(P.pos);
      // Con CAMUFLAJE el radar no ve nada: solo el director óptico a menos de 500 m
      const engaged = active && d < cfg.range && d > CIWS_MIN && (P.cloaked ? d < 500 : (s.detected || d < 900));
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
        const spread = cfg.spread * (P.pos.y < RADAR_ALT ? 1.6 : 1) * (P.cloaked ? 2 : 1);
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
    if (m.target === 'P') { if (playing && !P.cloaked) { tPos = P.pos; tVel = P.vel; } else m.target = null; }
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
    sub.textContent = `MISIÓN ${levelIdx + 1} · ${LV.name} · MISIL ${MT.name}` + (P.critical ? ' · IMPACTO CRÍTICO' : '');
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
    sub.textContent = `MISIÓN ${levelIdx + 1} · ${LV.name} · MISIL ${MT.name}`;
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
const tpQ = new THREE.Quaternion(), _eul = new THREE.Euler(0, 0, 0, 'YXZ'), _qa = new THREE.Quaternion();
const _camTmp = new THREE.PerspectiveCamera(), UPV = new V3(0, 1, 0), _e3 = new V3();
const _cp1 = new V3(), _cp2 = new V3(), _cp3 = new V3(), _cq1 = new THREE.Quaternion(), _cq2 = new THREE.Quaternion();
let tpReset = true;
function lookPose(pos, at, outPos, outQ) {
  _camTmp.up.copy(UPV); _camTmp.position.copy(pos); _camTmp.lookAt(at);
  outPos.copy(pos); outQ.copy(_camTmp.quaternion);
}
// Pose de la cámara de juego: 1ª persona (en la cabeza buscadora) o 3ª persona (persecución suavizada)
function playerCamPose(dt, outPos, outQ) {
  if (!settings.third) { outPos.copy(P.pos); _eul.set(P.pitch, P.yaw, P.roll); outQ.setFromEuler(_eul); return; }
  _eul.set(P.pitch, P.yaw, P.roll * 0.6); _qa.setFromEuler(_eul);
  if (tpReset) { tpQ.copy(_qa); tpReset = false; } else tpQ.slerp(_qa, 1 - Math.exp(-dt * 6));
  const L = MT.look.len;
  _cp2.set(0, L * 0.42 + 1.4, L * 1.6 + 6).applyQuaternion(tpQ).add(P.pos);
  _camTmp.up.set(0, 1, 0).applyQuaternion(tpQ);
  _camTmp.position.copy(_cp2);
  _camTmp.lookAt(_e2.copy(P.fwd).multiplyScalar(70).add(P.pos));
  outPos.copy(_cp2); outQ.copy(_camTmp.quaternion);
}
const smooth = (x) => x * x * (3 - 2 * x);
function setFov(f, dt) {
  if (Math.abs(camera.fov - f) > 0.05) { camera.fov = dt ? lerp(camera.fov, f, 1 - Math.exp(-dt * 4)) : f; camera.updateProjectionMatrix(); }
}

function updateCamera(dt) {
  if (camMode === 'player') {
    playerCamPose(dt, camera.position, camera.quaternion);
    const sh = P.shake * P.shake * 0.6 + (P.boost ? 0.04 : 0) + (P.overdrive ? 0.12 : 0);
    camera.position.add(_e1.set(rand(-sh, sh), rand(-sh, sh), rand(-sh, sh)));
    if (!settings.third) camera.rotateX(rand(-sh, sh) * 0.02);
    setFov(72 + (P.boost ? 8 : 0) + (P.overdrive ? 16 : 0) + (P.speed - BASE_SPEED) * 0.02, dt);
  } else if (camMode === 'intro') {
    // Plano 1: el avión con el misil · 2: separación · 3: ignición y persecución · 4: fundido a la cámara de juego
    const t = introT;
    if (t < 2.2 && plane) {
      const a = -2.5 + t * 0.6;
      _e1.set(Math.sin(a) * 30, -5 + t * 1.2, Math.cos(a) * 30).add(plane.position);
      lookPose(_e1, _e2.copy(plane.position).add(_e3.set(2, -1, 0)), camera.position, camera.quaternion);
      setFov(60, 0);
    } else if (t < 3.1) {
      lookPose(_e1.copy(P.pos).add(_e3.set(-16, 4, -8)), P.pos, camera.position, camera.quaternion);
    } else if (t < 4.4) {
      const k = smooth((t - 3.1) / 1.3);
      _e1.set(lerp(-16, 0, k) - Math.sin(k * Math.PI) * 8, lerp(4, 3, k), lerp(-8, 22, k)).add(P.pos);
      lookPose(_e1, _e2.copy(P.fwd).multiplyScalar(60 * k * k).add(P.pos), camera.position, camera.quaternion);
    } else {
      const k = smooth(clamp((t - 4.4) / (INTRO_END - 4.4), 0, 1));
      lookPose(_e1.set(0, 3, 22).add(P.pos), _e2.copy(P.fwd).multiplyScalar(60).add(P.pos), _cp1, _cq1);
      tpReset = true; playerCamPose(dt, _cp3, _cq2);
      camera.position.lerpVectors(_cp1, _cp3, k);
      camera.quaternion.slerpQuaternions(_cq1, _cq2, k);
      setFov(lerp(60, 72, k), 0);
    }
    const sh = P.shake * P.shake * 0.8;
    camera.position.add(_e1.set(rand(-sh, sh), rand(-sh, sh), rand(-sh, sh)));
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
  const engineOn = flying || (state === 'intro' && ignited);
  Sfx.setEngine(engineOn ? (timeScale < 1 ? 0.6 : 1) : 0, flying && (P.boost || P.overdrive));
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
  // Filtros de habilidad
  const U = postMat.uniforms, k = 1 - Math.exp(-dt * 6);
  let tint = [1, 1, 1], amt = 0, des = 0;
  if (state === 'play') {
    if (timeScale < 1) { tint = [1.25, 1.05, 0.72]; amt = 0.65; des = 0.6; }
    else if (P.cloaked) { tint = [0.6, 1.1, 1.3]; amt = 0.6; des = 0.35; pn = Math.max(pn, 0.05); }
    else if (P.shielded) { tint = [0.8, 0.95, 1.35]; amt = 0.25 + P.shieldHit * 0.5; }
    else if (P.overdrive) { tint = [1.25, 1.0, 0.85]; amt = 0.25; }
  }
  U.uTint.value.lerp(_e3.set(tint[0], tint[1], tint[2]), k);
  U.uTintAmt.value = lerp(U.uTintAmt.value, amt, k);
  U.uDesat.value = lerp(U.uDesat.value, des, k);
  U.uNoise.value = pn;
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

  if (state === 'intro') {
    const t = introT, bh = H * 0.11;
    hc.shadowBlur = 0; hc.fillStyle = '#000';
    const slide = Math.min(1, t * 2) * (t > INTRO_END - 0.6 ? Math.max(0, (INTRO_END - t) / 0.6) : 1);
    hc.fillRect(0, 0, W, bh * slide); hc.fillRect(0, H - bh * slide, W, bh * slide);
    hc.shadowBlur = 5 * u;
    if (slide > 0.9) {
      T(`MISIÓN ${levelIdx + 1} · ${LV.name}`, 24 * u, bh / 2, 'left', G, 14);
      T('ENTER · SALTAR', W - 24 * u, bh / 2, 'right', G, 11);
      const phase = t < 2.2 ? `SEPARACIÓN EN ${Math.ceil(2.2 - t)}` : t < 3.1 ? 'SEPARACIÓN · CAÍDA LIBRE' : t < 4.4 ? 'IGNICIÓN DEL MOTOR COHETE' : 'BUSCADOR ACTIVO';
      T(phase, cx, H - bh / 2, 'center', t >= 3.1 && t < 4.4 ? A : G, 22);
    }
    const lines = [
      [0.3, 'ENLACE CON AVIÓN LANZADOR ........ OK'],
      [0.8, `MISIL ${MT.name} · ${MT.role.toUpperCase()}`],
      [1.3, `HABILIDAD [E]: ${MT.ab.name} ×${MT.ab.charges}`],
      [1.8, `OBJETIVO: ${LV.name} · ${fmtDist(LV.startDist)}`],
    ];
    lines.forEach(([ts, s], i) => {
      if (t < ts) return;
      const n = Math.min(s.length, Math.floor((t - ts) * 45));
      T(s.slice(0, n) + (n < s.length && blink(8) ? '█' : ''), 34 * u, bh + 40 * u + i * 24 * u, 'left', i === 2 ? A : G, 14);
    });
    hc.restore(); return;
  }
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

  // Retícula: hacia donde apunta el morro (en 3ª persona no coincide con el centro)
  const aimS = toScr(_e1.copy(P.pos).addScaledVector(P.fwd, 1000));
  const ax = aimS.on ? aimS.x : cx, ay = aimS.on ? aimS.y : cy;
  setC(G);
  for (let q = 0; q < 4; q++) { hc.beginPath(); hc.arc(ax, ay, 26 * u, q * Math.PI / 2 + 0.25, (q + 1) * Math.PI / 2 - 0.25); hc.stroke(); }
  line(ax - 40 * u, ay, ax - 30 * u, ay); line(ax + 30 * u, ay, ax + 40 * u, ay);
  line(ax, ay - 40 * u, ax, ay - 30 * u); line(ax, ay + 30 * u, ax, ay + 40 * u);
  hc.fillRect(ax - 1.5 * u, ay - 1.5 * u, 3 * u, 3 * u);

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
  if (P.overdrive) T('SOBREIMPULSO', lx, cy + 30 * u, 'center', A, 12);
  else if (P.boost) T('POSTCOMB.', lx, cy + 30 * u, 'center', A, 12);
  else if (P.fuel <= 0) T('PLANEO', lx, cy + 30 * u, 'center', A, 12);
  const low = P.pos.y < RADAR_ALT;
  setC(low ? A : G);
  hc.strokeRect(rx - 52 * u, cy - 16 * u, 104 * u, 32 * u);
  T(String(Math.round(P.pos.y)), rx, cy, 'center', low ? A : G, 20);
  T('ALT m', rx, cy - 28 * u, 'center', G, 11);
  if (low) T('RASANTE', rx, cy + 30 * u, 'center', A, 12);
  if (P.pos.y < 25 && blink(4)) T('¡ALTITUD!', rx, cy + 48 * u, 'center', R, 12);

  // Estado de radar y misión
  T(`MISIÓN ${levelIdx + 1} · ${LV.name} · MISIL ${MT.name}`, 30 * u, 30 * u, 'left', G, 13);
  T(`T+${missionT.toFixed(1)} s`, 30 * u, 50 * u, 'left', G, 12);
  if (P.cloaked) T('RADAR ENEMIGO: OCULTO (CAMUFLAJE)', 30 * u, 70 * u, 'left', '#7fe8ff', 12);
  else if (P.detected) { if (blink(1.5)) T('RADAR ENEMIGO: DETECTADO', 30 * u, 70 * u, 'left', R, 12); }
  else T('RADAR ENEMIGO: OCULTO', 30 * u, 70 * u, 'left', G, 12);
  T(`[C] CÁMARA ${settings.third ? '3ª' : '1ª'} PERSONA`, W - 30 * u, 30 * u, 'right', G, 11);
  if (Sfx.muted) T('SONIDO OFF', W - 30 * u, 48 * u, 'right', G, 11);

  // Habilidad especial
  {
    const bx = cx, byA = H - 62 * u, ab = MT.ab;
    const ready = AB.active <= 0 && AB.cd <= 0 && AB.charges > 0;
    const c = AB.active > 0 ? A : ready ? G : 'rgba(124,255,107,0.45)';
    T(`[E] ${ab.name}`, bx, byA - 16 * u, 'center', c, 14);
    for (let i = 0; i < ab.charges; i++) {
      setC(i < AB.charges ? c : 'rgba(124,255,107,0.3)');
      const x = bx - (ab.charges - 1) * 9 * u + i * 18 * u;
      hc.beginPath(); hc.moveTo(x, byA - 5 * u); hc.lineTo(x + 5 * u, byA); hc.lineTo(x, byA + 5 * u); hc.lineTo(x - 5 * u, byA); hc.closePath();
      i < AB.charges ? hc.fill() : hc.stroke();
    }
    const w = 150 * u;
    setC(c); hc.strokeRect(bx - w / 2, byA + 12 * u, w, 8 * u);
    let f = 0, label = '';
    if (AB.active > 0) { f = AB.active / ab.dur; label = `ACTIVO ${AB.active.toFixed(1)} s`; }
    else if (AB.cd > 0) { f = 1 - AB.cd / ab.cd; label = `RECARGA ${AB.cd.toFixed(1)} s`; }
    else if (AB.charges <= 0) label = 'AGOTADA';
    else { f = 1; label = 'LISTA'; }
    hc.fillRect(bx - w / 2 + 2, byA + 14 * u, Math.max(0, (w - 4) * f), 4 * u);
    T(label, bx, byA + 32 * u, 'center', c, 11);
    if (AB.active > 0 && blink(2.5)) {
      const big = { lanza: '» SOBREIMPULSO «', espectro: '◇ CAMUFLAJE ACTIVO ◇', martillo: '⬡ ESCUDO ACTIVO ⬡', aguja: '◷ TIEMPO BALA ◷' }[MT.id];
      T(big, cx, cy - 185 * u, 'center', MT.id === 'espectro' ? '#7fe8ff' : MT.id === 'martillo' ? '#8fd0ff' : A, 18);
    }
    if (P.shielded) {
      setC(`rgba(120,200,255,${0.35 + P.shieldHit * 0.6})`);
      hc.lineWidth = Math.max(2, 3 * u);
      hc.strokeRect(14 * u, 14 * u, W - 28 * u, H - 28 * u);
      hc.lineWidth = Math.max(1, 1.5 * u);
    }
  }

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
  for (let i = 0; i < MT.flares; i++) {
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
  let my = cy + (settings.third ? 175 : 95) * u;
  for (const m of msgs) { T(m.text, cx, my, 'center', m.color, 15); my += 22 * u; }
  if (state === 'paused') { hc.restore(); return; }
  if (missionT < 4 && !document.pointerLockElement) T('HAZ CLIC PARA CAPTURAR EL RATÓN', cx, cy - 215 * u, 'center', A, 12);
  hc.restore();
}

// ---------------------------------------------------------------------
//  Interfaz: menús, teclado, ratón, pausa
// ---------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
function showScreen(id) { for (const s of ['boot', 'menu', 'pause', 'result']) $(s).classList.toggle('on', s === id); }

function refreshSettingsLabels() {
  $('invState').textContent = settings.invert ? 'SÍ' : 'NO';
  $('resState').textContent = RES[settings.res] + 'p';
  $('muteState').textContent = settings.mute ? 'NO' : 'SÍ';
  $('camState').textContent = settings.third ? '3ª' : '1ª';
}
function selectMissile(i) {
  if (i < 0 || i >= MISSILES.length) return;
  settings.missile = i; saveSettings();
  Sfx.init(); Sfx.ui();
  buildMissileMenu();
}
function buildMissileMenu() {
  const list = $('missileList'); list.innerHTML = '';
  const pct = (v, a, b) => Math.round(clamp((v - a) / (b - a), 0.08, 1) * 100);
  MISSILES.forEach((m, i) => {
    const b = document.createElement('button');
    b.className = 'mcard' + (i === settings.missile ? ' sel' : '');
    const stat = (n, p) => `<div class="stat"><span>${n}</span><b><i style="width:${p}%"></i></b></div>`;
    b.innerHTML = `<span class="n">${i + 1}. ${m.name}</span><span class="r">${m.role}</span>` +
      stat('VELOC.', pct(m.speed, 190, 255)) + stat('AGILID.', pct(m.turn, 0.7, 1.2)) +
      stat('BLINDAJE', pct(m.hp, 50, 150)) + stat('SEÑUELOS', pct(m.flares, 2, 6)) +
      `<div class="ab">[E] ${m.ab.name} ×${m.ab.charges}</div><div class="abd">${m.ab.desc}</div>`;
    b.onclick = () => selectMissile(i);
    list.appendChild(b);
  });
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
  buildMissileMenu();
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
  else if (code === 'KeyC') { settings.third = !settings.third; tpReset = true; if (state === 'play') msg('CÁMARA EN ' + (settings.third ? '3ª' : '1ª') + ' PERSONA', COL.A, 1.5); }
  else return false;
  saveSettings(); refreshSettingsLabels();
  return true;
}

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (bootActive) { Sfx.init(); Sfx.ui(); endBoot(); return; }
  if (state !== 'paused' && toggleSetting(e.code)) return;
  switch (state) {
    case 'menu': {
      const unlocked = store.get('unlocked', 0);
      const dg = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (dg) selectMissile(Number(dg[2]) - 1);
      else if (e.code === 'Enter' || e.code === 'Space') startLevel(menuSel);
      else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.code)) {
        const d = (e.code === 'ArrowRight' || e.code === 'ArrowDown') ? 1 : -1;
        const n = clamp(menuSel + d, 0, unlocked);
        if (n !== menuSel) { menuSel = n; buildMenu(); previewLevel(n); Sfx.init(); Sfx.ui(); }
      }
      break;
    }
    case 'intro':
      if (['Enter', 'Space', 'Escape'].includes(e.code)) finishIntro();
      break;
    case 'play':
      if (e.code === 'Escape' || e.code === 'KeyP') pause();
      else if (e.code === 'KeyR') startLevel(levelIdx, true);
      else if (e.code === 'Space' || e.code === 'KeyF') dropFlares();
      else if (e.code === 'KeyE') useAbility();
      break;
    case 'paused':
      if (e.code === 'Escape' || e.code === 'KeyP') resume();
      else if (e.code === 'KeyR') startLevel(levelIdx, true);
      else if (e.code === 'KeyQ') goMenu();
      else if (e.code === 'KeyM') { toggleSetting('KeyM'); }
      break;
    case 'impact': case 'lost':
      if (e.code === 'Enter' || e.code === 'Space') showResult();
      else if (e.code === 'KeyR') startLevel(levelIdx, true);
      break;
    case 'result':
      if (e.code === 'KeyR') startLevel(levelIdx, true);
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
  if (state === 'intro') { lockPointer(); finishIntro(); return; }
  if (state !== 'play') return;
  if (document.pointerLockElement !== canvas) { lockPointer(); return; }
  if (e.button === 0) mouseBoost = true;
  else if (e.button === 2) dropFlares();
  else if (e.button === 1) { e.preventDefault(); useAbility(); }
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseBoost = false; });
addEventListener('contextmenu', (e) => e.preventDefault());

$('btnResume').onclick = () => { pausedAt = 0; resume(); };
$('btnPauseMenu').onclick = goMenu;
$('btnNext').onclick = nextOrRetry;
$('btnRetry').onclick = () => startLevel(levelIdx, true);
$('btnMenu').onclick = goMenu;
$('pause').addEventListener('click', (e) => { if (e.target === $('pause')) { pausedAt = 0; resume(); } });

// ---------------------------------------------------------------------
//  Bucle principal
// ---------------------------------------------------------------------
function update(dt) {
  updateAbility(dt);
  const wdt = dt * timeScale;          // tiempo del mundo (TIEMPO BALA lo ralentiza)
  timeU.value += wdt;
  updatePlane(wdt);
  if (state === 'intro') updateIntro(dt);
  if (state === 'play') { missionT += wdt; updatePlayer(wdt, dt); }
  updateShips(wdt);
  if (state === 'play') checkCollisions();
  updateDefenses(wdt);
  updateInterceptors(wdt);
  updateFlares(wdt);
  updateBullets(wdt);
  updateTrail(wdt);
  fire.update(wdt); smoke.update(wdt); debris.update(wdt);
  if (state === 'impact') { endT += dt; if (endT > 7.5) showResult(); }
  if (state === 'lost') { endT += dt; if (endT > 2.6) showResult(); }
  updateCamera(dt);
  updateMissileModel(dt);
  updateEnv();
  updateMessages(dt);
}
function render() {
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
}
let last = performance.now(), dbgFreeze = false;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (state !== 'paused' && !dbgFreeze) update(dt);
  updateAudio(dt);
  render();
  drawHUD();
}

// ---------------------------------------------------------------------
//  Secuencia de arranque (pantalla de título)
// ---------------------------------------------------------------------
const BOOT_LINES = [
  'SISTEMA DE GUIADO TERMINAL  v3.2',
  'COMPROBANDO BUSCADOR IR/RF ............ OK',
  'GIROSCOPIOS Y ACELERÓMETROS ........... OK',
  'MOTOR COHETE .......................... ARMADO',
  'CABEZA DE GUERRA ...................... ARMADA',
  'ENLACE DE DATOS CON LANZADOR .......... ESTABLECIDO',
];
let bootActive = true, bootTimer = null;
function runBoot() {
  const pre = $('bootText');
  let li = 0, ci = 0;
  const tick = () => {
    if (!bootActive) return;
    if (li < BOOT_LINES.length) {
      ci += 3;
      const line = BOOT_LINES[li];
      pre.textContent = BOOT_LINES.slice(0, li).map((l) => '> ' + l).join('\n') + (li ? '\n' : '') + '> ' + line.slice(0, ci) + '█';
      if (ci >= line.length) { li++; ci = 0; bootTimer = setTimeout(tick, 140); }
      else bootTimer = setTimeout(tick, 18);
    } else {
      pre.textContent = BOOT_LINES.map((l) => '> ' + l).join('\n');
      $('bootLogo').classList.add('show');
      bootTimer = setTimeout(endBoot, 1600);
    }
  };
  tick();
}
function endBoot() {
  if (!bootActive) return;
  bootActive = false; clearTimeout(bootTimer);
  showScreen('menu');
  $('menu').classList.add('enter');
}
$('boot').addEventListener('click', () => { Sfx.init(); Sfx.ui(); endBoot(); });

resize();
previewLevel(menuSel);
buildMenu();
showScreen('boot');
runBoot();
requestAnimationFrame(loop);

// Gancho de depuración para pruebas automáticas
window.__misil = {
  start: startLevel, get state() { return state; }, get reason() { return endReason; }, P, get ships() { return ships; },
  get interceptors() { return interceptors; }, keys, step: (dt) => update(dt), drop: dropFlares, ability: useAbility,
  get AB() { return AB; }, get timeScale() { return timeScale; }, skipBoot: endBoot,
  get camera() { return camera; }, get model() { return missileModel; }, freeze: (v) => { dbgFreeze = v; },
  setMissile: (i) => { settings.missile = i; }, setThird: (v) => { settings.third = v; tpReset = true; },
};
})();
