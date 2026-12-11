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
const settings = Object.assign({ invert: false, res: 1, mute: false, third: false, missile: 0, conv: 0, high: false, mode: 'camp', module: null }, store.get('settings', {}));
const saveSettings = () => store.set('settings', settings);

// ---------------------------------------------------------------------
//  Configuración del juego
// ---------------------------------------------------------------------
// Valores del misil activo (los fija applyMissileType según el tipo elegido)
let FUEL = 45, BASE_SPEED = 235, BOOST_SPEED = 345, MAX_YAW = 1.25, MAX_PITCH = 1.05;
const BULLET_SPEED = 1050, RADAR_ALT = 40, MOUSE_SENS = 0.0022, CIWS_MIN = 250;
const OVERDRIVE_SPEED = 520, HYPER_SPEED = 900;
const HIGH_ALT = 4200, CIWS_MAX_EL = 1.15;            // perfil de alta cota · ángulo muerto cenital de los CIWS
const NUKE_KILL = 900, NUKE_DMG = 1600;               // radios de la cabeza nuclear

// Tipos de misil: estadísticas, daño, habilidad especial (tecla E) y aspecto del modelo
const MISSILES = [
  { id: 'lanza', name: 'LANZA', role: 'Equilibrado', hp: 100, speed: 235, boost: 345, turn: 1.0, flares: 6, fuel: 45, dmg: 1, crit: 1,
    ab: { name: 'SOBREIMPULSO', desc: '3 s a 520 m/s sin gastar combustible: atraviesa el fuego CIWS en un suspiro.', dur: 3, charges: 2, cd: 4 },
    look: { body: 0xe6e6dc, nose: 0xc8321e, fin: 0x3c4650, r: 0.38, len: 5.5, seg: 8, fins: 1.0 } },
  { id: 'espectro', cost: 50, name: 'ESPECTRO', role: 'Sigilo', hp: 70, speed: 228, boost: 335, turn: 1.15, flares: 4, fuel: 45, dmg: 1, crit: 1,
    ab: { name: 'CAMUFLAJE', desc: '4 s invisible al radar: los SAM se desenganchan y los CIWS solo te ven a menos de 500 m.', dur: 4, charges: 2, cd: 5 },
    look: { body: 0x2c3138, nose: 0x1a1d22, fin: 0x3a414a, r: 0.48, len: 5.8, seg: 4, fins: 0.8 } },
  { id: 'martillo', cost: 70, name: 'MARTILLO', role: 'Pesado', hp: 150, speed: 215, boost: 315, turn: 0.82, flares: 6, fuel: 50, dmg: 2, crit: 1,
    ab: { name: 'ESCUDO', desc: '3 s de blindaje reactivo que absorbe todos los impactos. Su cabeza de guerra hace doble daño.', dur: 3, charges: 2, cd: 5 },
    look: { body: 0x5f6b3c, nose: 0x3b4226, fin: 0x2f3520, r: 0.56, len: 6.2, seg: 7, fins: 1.35 } },
  { id: 'aguja', cost: 60, name: 'AGUJA', role: 'Precisión', hp: 85, speed: 250, boost: 360, turn: 1.1, flares: 5, fuel: 42, dmg: 1, crit: 2,
    ab: { name: 'TIEMPO BALA', desc: '4 s de cámara lenta: el mundo va al 30 % y tú sigues girando a tope. Triple daño en el puente.', dur: 4, charges: 2, cd: 4 },
    look: { body: 0xc9ced3, nose: 0x2a6fd0, fin: 0x5a6068, r: 0.28, len: 6.6, seg: 8, fins: 0.75, canards: true } },
  { id: 'atomico', name: 'ATÓMICO', role: 'Nuclear', hp: 120, speed: 205, boost: 290, turn: 0.72, flares: 3, fuel: 55, dmg: 99, crit: 0, nuke: true,
    ab: { name: 'DETONAR', desc: `Cabeza nuclear táctica: detona al impactar o si mantienes E pulsada 5 s. Arrasa todo en ${NUKE_KILL} m. Unidades limitadas.`, dur: 0.1, charges: 1, cd: 0 },
    look: { body: 0xd8c23a, nose: 0x1e1e1e, fin: 0x2a2a2a, r: 0.62, len: 6.8, seg: 8, fins: 1.15, bands: true } },
  // Se compran en MEJORAS TÁCTICAS
  { id: 'hiper', cost: 140, name: 'HIPERSÓNICO', role: 'Velocidad', hp: 65, speed: 340, boost: 440, turn: 0.68, flares: 3, fuel: 34, dmg: 2, crit: 1, buy: 'hiper',
    ab: { name: 'SCRAMJET', desc: '2,5 s a 900 m/s con estampido sónico: nada en el mar puede seguirte. Pega doble.', dur: 2.5, charges: 2, cd: 6 },
    look: { body: 0x23262b, nose: 0xe8e8e8, fin: 0x15171a, r: 0.34, len: 7.4, seg: 4, fins: 0.55, wave: true } },
  { id: 'tele', cost: 100, name: 'TELEDIRIGIDO', role: 'Guiado TV', hp: 95, speed: 225, boost: 330, turn: 1.0, flares: 5, fuel: 50, dmg: 1, crit: 2, buy: 'tele',
    ab: { name: 'GUIADO TV', desc: '4 s de piloto automático: la cámara TV amplía la imagen y lleva el misil directo al puente de mando.', dur: 4, charges: 2, cd: 4 },
    look: { body: 0xb8c0b0, nose: 0x101820, fin: 0x4a5040, r: 0.4, len: 6.0, seg: 8, fins: 0.9, canards: true, tv: true } },
  { id: 'enjambre', cost: 120, name: 'ENJAMBRE', role: 'Portamisiles', hp: 110, speed: 220, boost: 320, turn: 0.85, flares: 5, fuel: 48, dmg: 1, crit: 1, buy: 'enjambre',
    ab: { name: 'SALVA', desc: 'Abre sus contenedores y dispara 4 minimisiles guiados contra los CIWS y el puente del blanco.', dur: 0.6, charges: 2, cd: 5 },
    look: { body: 0x6a7040, nose: 0x2a2e1e, fin: 0x30341e, r: 0.5, len: 6.0, seg: 8, fins: 0.9, pods: true } },
  { id: 'halcon', cost: 110, name: 'HALCÓN', role: 'Designador', hp: 90, speed: 240, boost: 350, turn: 1.05, flares: 6, fuel: 46, dmg: 1, crit: 1, buy: 'halcon',
    ab: { name: 'ATAQUE AÉREO', desc: 'Ilumina el blanco con su láser: dos cazas aliados llegan en 4 s y lo bombardean (no gasta tus apoyos).', dur: 1, charges: 1, cd: 0 },
    look: { body: 0xd0d4d8, nose: 0x8a1a12, fin: 0x3a4048, r: 0.36, len: 5.8, seg: 8, fins: 1.0, laser: true } },
  { id: 'torpedo', cost: 90, name: 'TORPEDO', role: 'Inmersión', hp: 120, speed: 215, boost: 310, turn: 0.9, flares: 4, fuel: 50, dmg: 1, crit: 1, buy: 'torpedo',
    ab: { name: 'INMERSIÓN', desc: '4 s bajo el agua: invisible para radares y CIWS. Si impactas sumergido, el golpe en la obra viva es crítico.', dur: 4, charges: 2, cd: 4 },
    look: { body: 0x2a3a48, nose: 0xd0a020, fin: 0x1a242c, r: 0.46, len: 6.2, seg: 8, fins: 0.8, prop: true } },
  { id: 'salto', cost: 100, name: 'SALTO', role: 'Teletransporte', hp: 80, speed: 230, boost: 340, turn: 1.0, flares: 4, fuel: 44, dmg: 1, crit: 1, buy: 'salto',
    ab: { name: 'SALTO CUÁNTICO', desc: 'Se desmaterializa y reaparece 450 m más adelante: atraviesa la cortina de fuego del CIWS en un instante.', dur: 0.4, charges: 3, cd: 3 },
    look: { body: 0x1c2030, nose: 0x7fe8ff, fin: 0x2a3050, r: 0.38, len: 6.0, seg: 6, fins: 0.9, rings: true } },
  { id: 'divisor', cost: 130, name: 'DIVISOR', role: 'Cabezas múltiples', hp: 100, speed: 225, boost: 330, turn: 0.95, flares: 5, fuel: 46, dmg: 1, crit: 1, buy: 'divisor',
    ab: { name: 'DIVISIÓN', desc: 'Suelta dos cabezas de guerra autoguiadas que buscan otros buques (o el mismo blanco). Tú sigues siendo la tercera.', dur: 0.5, charges: 1, cd: 0 },
    look: { body: 0x8a5a3a, nose: 0x2a1a12, fin: 0x3a2a20, r: 0.5, len: 6.4, seg: 8, fins: 0.95, mirv: true } },
];
const missileIdx = (id) => MISSILES.findIndex((m) => m.id === id);
const NUKE_IDX = 4;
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
  dawn: { top: 0x3a3f7a, hor: 0xf2b8a0, bot: 0x7a6a8a, fog: 0xd8aaa8, fogNear: 400, fogFar: 6200,
    sea: 0x34507a, seaSpec: 0xffc0a0, sun: 0xffd8b0, sunDir: [0.6, 0.12, -0.8], sunI: 1.0,
    hemiSky: 0xffd0c0, hemiGround: 0x2a3050, hemiI: 0.55, cloud: 0xf5c8c0, specks: 0xffe8e0, stars: false, halo: 0.3 },
  storm: { top: 0x3a4048, hor: 0x7d868e, bot: 0x4a535a, fog: 0x6f7880, fogNear: 200, fogFar: 4400,
    sea: 0x2a3a44, seaSpec: 0x8a9aa4, sun: 0xc8d0d8, sunDir: [0.3, 0.7, -0.4], sunI: 0.55,
    hemiSky: 0xaab4bc, hemiGround: 0x20282e, hemiI: 0.7, cloud: 0x5a6168, specks: 0xd0d8e0, stars: false, halo: 0.05, storm: true },
};

// Flota: t = tipo, c = nº de CIWS, sam, obj = objetivo de la misión, at = posición en la formación (x lateral, z hacia proa)
// arsenal = misiles por misión · sup = apoyos [precisión, alta cota, nuclear] · nukes = misiles ATÓMICO disponibles
const LEVELS = [
  { name: 'FRAGATA', desc: 'Patrulla aislada a mediodía. Un CIWS y defensa SAM ligera.',
    pal: 'day', arsenal: 2, sup: [1, 0, 0], nukes: 0, shipSpeed: 9, zig: 0, startDist: 5200,
    fleet: [{ t: 'frigate', c: 1, sam: true, obj: true, at: [0, 0] }],
    ciwsCfg: { range: 1400, spread: 0.011, slew: 1.3, rate: 36, lead: 0.0, dmg: 5 },
    samCfg: { interval: 8, max: 1, speed: 270, turn: 0.75, flareP: 0.85, dmg: 50, range: 4000 } },
  { name: 'DESTRUCTOR', desc: 'Destructor en zigzag al atardecer. Aguanta dos impactos (o uno en el puente).',
    pal: 'sunset', arsenal: 3, sup: [1, 0, 0], nukes: 0, shipSpeed: 13, zig: 0.45, startDist: 5600,
    fleet: [{ t: 'destroyer', c: 2, sam: true, obj: true, at: [0, 0] }],
    ciwsCfg: { range: 1600, spread: 0.0095, slew: 1.7, rate: 38, lead: 0.25, dmg: 4 },
    samCfg: { interval: 5.5, max: 2, speed: 290, turn: 0.9, flareP: 0.7, dmg: 55, range: 4300 } },
  { name: 'CRUCERO', desc: 'Crucero de mando nocturno escoltado por dos fragatas.',
    pal: 'night', arsenal: 3, sup: [1, 1, 0], nukes: 0, shipSpeed: 15, zig: 0.5, startDist: 6000,
    fleet: [{ t: 'cruiser', c: 3, sam: true, obj: true, at: [0, 0] },
      { t: 'frigate', c: 1, sam: false, at: [-280, -140] }, { t: 'frigate', c: 1, sam: false, at: [280, -140] }],
    ciwsCfg: { range: 1800, spread: 0.0092, slew: 2.1, rate: 35, lead: 0.4, dmg: 4 },
    samCfg: { interval: 4.2, max: 3, speed: 305, turn: 1.0, flareP: 0.6, dmg: 60, range: 4500 } },
  { name: 'CORBETAS', desc: 'Tres corbetas rápidas al alba con un caza de patrulla. Hunde las tres.',
    pal: 'dawn', arsenal: 4, sup: [1, 1, 0], nukes: 1, shipSpeed: 19, zig: 0.7, startDist: 5400, cap: 1,
    fleet: [{ t: 'corvette', c: 1, sam: true, obj: true, at: [0, 0] },
      { t: 'corvette', c: 1, sam: false, obj: true, at: [-230, -170] }, { t: 'corvette', c: 1, sam: false, obj: true, at: [230, -170] }],
    ciwsCfg: { range: 1500, spread: 0.0098, slew: 1.9, rate: 36, lead: 0.3, dmg: 4 },
    samCfg: { interval: 6, max: 2, speed: 285, turn: 0.9, flareP: 0.7, dmg: 50, range: 4200 },
    ftrCfg: { speed: 245, turn: 0.95, rate: 20, spread: 0.014, dmg: 3 } },
  { name: 'BASE COSTERA', desc: 'Dos baterías SAM en la costa protegen un destructor fondeado. Destruye las tres.',
    pal: 'storm', arsenal: 4, sup: [1, 1, 0], nukes: 1, shipSpeed: 1.5, zig: 0, startDist: 5600,
    fleet: [{ t: 'destroyer', c: 2, sam: true, obj: true, at: [0, 0] }],
    sites: [{ at: [-520, 380], obj: true }, { at: [560, -260], obj: true }],
    ciwsCfg: { range: 1650, spread: 0.0094, slew: 1.9, rate: 37, lead: 0.3, dmg: 4 },
    samCfg: { interval: 4.6, max: 3, speed: 295, turn: 0.95, flareP: 0.65, dmg: 55, range: 4600 } },
  { name: 'CONVOY', desc: 'Dos destructores escoltan un convoy de noche. Cazas enemigos en el aire.',
    pal: 'night', arsenal: 4, sup: [2, 1, 0], nukes: 1, shipSpeed: 14, zig: 0.35, startDist: 6000, cap: 2,
    fleet: [{ t: 'destroyer', c: 2, sam: true, obj: true, at: [-160, 0] }, { t: 'destroyer', c: 2, sam: true, obj: true, at: [160, -60] },
      { t: 'frigate', c: 1, sam: false, at: [-360, -260] }, { t: 'frigate', c: 1, sam: false, at: [360, -300] }],
    ciwsCfg: { range: 1700, spread: 0.0093, slew: 2.0, rate: 36, lead: 0.4, dmg: 4 },
    samCfg: { interval: 4.6, max: 3, speed: 300, turn: 1.0, flareP: 0.62, dmg: 58, range: 4500 },
    ftrCfg: { speed: 255, turn: 1.0, rate: 22, spread: 0.013, dmg: 3 } },
  { name: 'PORTAAVIONES', desc: 'Un portaaviones lanza cazas sin parar. Lo escoltan un crucero y una fragata.',
    pal: 'day', arsenal: 5, sup: [2, 1, 1], nukes: 1, shipSpeed: 12, zig: 0.3, startDist: 6200, launch: 3,
    fleet: [{ t: 'carrier', c: 4, sam: true, obj: true, at: [0, 0] },
      { t: 'cruiser', c: 3, sam: true, at: [-420, -120] }, { t: 'frigate', c: 1, sam: false, at: [400, 160] }],
    ciwsCfg: { range: 1750, spread: 0.0092, slew: 2.1, rate: 36, lead: 0.4, dmg: 4 },
    samCfg: { interval: 4.4, max: 3, speed: 305, turn: 1.0, flareP: 0.6, dmg: 60, range: 4600 },
    ftrCfg: { speed: 260, turn: 1.05, rate: 22, spread: 0.012, dmg: 3 } },
  { name: 'FLOTA', desc: 'La flota enemiga al completo bajo la tormenta. Portaaviones y crucero. Usa todo tu arsenal.',
    pal: 'storm', arsenal: 6, sup: [2, 2, 1], nukes: 1, shipSpeed: 13, zig: 0.4, startDist: 6400, cap: 2, launch: 2,
    fleet: [{ t: 'carrier', c: 4, sam: true, obj: true, at: [0, 0] }, { t: 'cruiser', c: 3, sam: true, obj: true, at: [-380, 120] },
      { t: 'destroyer', c: 2, sam: true, at: [380, 60] }, { t: 'destroyer', c: 2, sam: true, at: [0, -420] }, { t: 'corvette', c: 1, sam: false, at: [0, 420] }],
    ciwsCfg: { range: 1800, spread: 0.009, slew: 2.2, rate: 37, lead: 0.45, dmg: 4 },
    samCfg: { interval: 4.0, max: 3, speed: 310, turn: 1.05, flareP: 0.58, dmg: 60, range: 4700 },
    ftrCfg: { speed: 265, turn: 1.1, rate: 24, spread: 0.012, dmg: 3 } },
  // ---- Campaña ampliada: clima, límites de tiempo, submarinos y guerra electrónica ----
  { name: 'NIEBLA', desc: 'Niebla cerrada: verás los buques a menos de 1 km. Dos fragatas en patrulla.', wx: 'fog',
    pal: 'day', arsenal: 3, sup: [1, 1, 0], nukes: 0, shipSpeed: 12, zig: 0.4, startDist: 5600, picks: 3,
    fleet: [{ t: 'frigate', c: 1, sam: true, obj: true, at: [-160, 0] }, { t: 'frigate', c: 2, sam: true, obj: true, at: [180, -220] }],
    ciwsCfg: { range: 1750, spread: 0.0092, slew: 2.1, rate: 37, lead: 0.4, dmg: 4 },
    samCfg: { interval: 4.4, max: 3, speed: 300, turn: 1.0, flareP: 0.6, dmg: 58, range: 4500 } },
  { name: 'SUBMARINO', desc: 'Un submarino lanzamisiles se sumerge cada pocos segundos: bajo el agua es invulnerable. Ataca cuando emerja.',
    pal: 'sunset', arsenal: 4, sup: [1, 1, 0], nukes: 0, shipSpeed: 8, zig: 0.3, startDist: 5400, picks: 3,
    fleet: [{ t: 'sub', c: 0, sam: true, obj: true, at: [0, 0] }, { t: 'corvette', c: 1, sam: false, at: [-260, -180] }],
    ciwsCfg: { range: 1600, spread: 0.0095, slew: 1.9, rate: 36, lead: 0.3, dmg: 4 },
    samCfg: { interval: 5, max: 2, speed: 295, turn: 0.95, flareP: 0.65, dmg: 55, range: 4400 } },
  { name: 'GUERRA ELECTRÓNICA', desc: 'Un buque ECM ciega tu radar y debilita tus señuelos a menos de 2 km. Húndelo primero.',
    pal: 'night', arsenal: 4, sup: [1, 1, 0], nukes: 1, shipSpeed: 13, zig: 0.4, startDist: 5800, picks: 3,
    fleet: [{ t: 'ewar', c: 2, sam: true, obj: true, at: [0, 0] }, { t: 'destroyer', c: 2, sam: true, obj: true, at: [260, -200] }],
    ciwsCfg: { range: 1750, spread: 0.0092, slew: 2.1, rate: 37, lead: 0.4, dmg: 4 },
    samCfg: { interval: 4.4, max: 3, speed: 302, turn: 1.0, flareP: 0.62, dmg: 58, range: 4600 } },
  { name: 'CONTRA RELOJ', desc: 'Un crucero rápido huye hacia su puerto: cada misil tiene 45 s para impactar.', time: 45, wx: 'wind',
    pal: 'day', arsenal: 4, sup: [1, 1, 0], nukes: 0, shipSpeed: 24, zig: 0.2, startDist: 5000, picks: 4,
    fleet: [{ t: 'cruiser', c: 3, sam: true, obj: true, at: [0, 0] }],
    ciwsCfg: { range: 1800, spread: 0.0092, slew: 2.1, rate: 36, lead: 0.45, dmg: 4 },
    samCfg: { interval: 4.6, max: 3, speed: 305, turn: 1.0, flareP: 0.6, dmg: 60, range: 4600 } },
  { name: 'TEMPORAL', desc: 'Tormenta, oleaje y rachas de viento que te desvían. Destructor y corbetas.', wx: 'storm',
    pal: 'storm', arsenal: 4, sup: [2, 1, 0], nukes: 1, shipSpeed: 14, zig: 0.5, startDist: 5800, picks: 3, cap: 1,
    fleet: [{ t: 'destroyer', c: 2, sam: true, obj: true, at: [0, 0] }, { t: 'corvette', c: 1, sam: true, obj: true, at: [-240, -160] }, { t: 'corvette', c: 1, sam: false, obj: true, at: [240, -160] }],
    ciwsCfg: { range: 1750, spread: 0.009, slew: 2.2, rate: 37, lead: 0.45, dmg: 4 },
    samCfg: { interval: 4.2, max: 3, speed: 305, turn: 1.05, flareP: 0.6, dmg: 60, range: 4600 },
    ftrCfg: { speed: 260, turn: 1.05, rate: 22, spread: 0.012, dmg: 3 } },
  { name: 'MANADA DE LOBOS', desc: 'Tres submarinos se turnan para emerger y lanzar SAM. Cázalos en superficie.',
    pal: 'dawn', arsenal: 5, sup: [2, 1, 0], nukes: 1, shipSpeed: 9, zig: 0.4, startDist: 5600, picks: 4,
    fleet: [{ t: 'sub', c: 0, sam: true, obj: true, at: [0, 0] }, { t: 'sub', c: 0, sam: true, obj: true, at: [-320, -200] }, { t: 'sub', c: 0, sam: true, obj: true, at: [320, -240] }],
    ciwsCfg: { range: 1600, spread: 0.0095, slew: 1.9, rate: 36, lead: 0.3, dmg: 4 },
    samCfg: { interval: 4.6, max: 3, speed: 300, turn: 1.0, flareP: 0.6, dmg: 55, range: 4500 } },
  { name: 'FORTALEZA', desc: 'Tres baterías costeras, un buque ECM y un crucero fondeado. Niebla en la bahía.', wx: 'fog',
    pal: 'sunset', arsenal: 5, sup: [2, 1, 1], nukes: 1, shipSpeed: 2, zig: 0, startDist: 5800, picks: 3,
    fleet: [{ t: 'cruiser', c: 3, sam: true, obj: true, at: [0, 0] }, { t: 'ewar', c: 1, sam: false, at: [-260, 160] }],
    sites: [{ at: [-560, 420], obj: true }, { at: [600, -280], obj: true }, { at: [80, 640], obj: false }],
    ciwsCfg: { range: 1800, spread: 0.009, slew: 2.2, rate: 37, lead: 0.45, dmg: 4 },
    samCfg: { interval: 3.9, max: 3, speed: 308, turn: 1.05, flareP: 0.58, dmg: 60, range: 4700 } },
  { name: 'CORTINA DE HIERRO', desc: 'Dos destructores con CIWS mejorados y cazas en el aire. 60 s por misil.', time: 60,
    pal: 'night', arsenal: 5, sup: [2, 2, 0], nukes: 1, shipSpeed: 15, zig: 0.45, startDist: 6000, picks: 3, cap: 2,
    fleet: [{ t: 'destroyer', c: 3, sam: true, obj: true, at: [-150, 0] }, { t: 'destroyer', c: 3, sam: true, obj: true, at: [170, -120] }, { t: 'frigate', c: 2, sam: true, at: [0, -380] }],
    ciwsCfg: { range: 1900, spread: 0.0086, slew: 2.4, rate: 40, lead: 0.5, dmg: 5 },
    samCfg: { interval: 3.8, max: 3, speed: 312, turn: 1.08, flareP: 0.55, dmg: 62, range: 4800 },
    ftrCfg: { speed: 268, turn: 1.12, rate: 24, spread: 0.011, dmg: 3 } },
  { name: 'TORMENTA DE ACERO', desc: 'Portaaviones bajo la tormenta con su escolta ECM. Los cazas no dejan de despegar.', wx: 'storm',
    pal: 'storm', arsenal: 6, sup: [2, 2, 1], nukes: 1, shipSpeed: 12, zig: 0.35, startDist: 6200, picks: 4, launch: 3, cap: 1,
    fleet: [{ t: 'carrier', c: 4, sam: true, obj: true, at: [0, 0] }, { t: 'ewar', c: 2, sam: true, at: [-380, -100] }, { t: 'destroyer', c: 2, sam: true, at: [380, 80] }],
    ciwsCfg: { range: 1850, spread: 0.0088, slew: 2.3, rate: 38, lead: 0.5, dmg: 5 },
    samCfg: { interval: 3.8, max: 3, speed: 312, turn: 1.08, flareP: 0.55, dmg: 62, range: 4800 },
    ftrCfg: { speed: 268, turn: 1.12, rate: 24, spread: 0.011, dmg: 3 } },
  { name: 'ARMADA FANTASMA', desc: 'Niebla densa, dos submarinos y un crucero ECM. Cuidado con lo que no ves.', wx: 'fog',
    pal: 'dawn', arsenal: 6, sup: [2, 2, 1], nukes: 1, shipSpeed: 11, zig: 0.4, startDist: 6000, picks: 4,
    fleet: [{ t: 'ewar', c: 3, sam: true, obj: true, at: [0, 0] }, { t: 'sub', c: 0, sam: true, obj: true, at: [-300, -160] }, { t: 'sub', c: 0, sam: true, obj: true, at: [300, -200] }, { t: 'frigate', c: 2, sam: true, at: [0, 360] }],
    ciwsCfg: { range: 1850, spread: 0.0088, slew: 2.3, rate: 38, lead: 0.5, dmg: 5 },
    samCfg: { interval: 3.7, max: 3, speed: 314, turn: 1.1, flareP: 0.54, dmg: 62, range: 4800 } },
  { name: 'ÚLTIMA LÍNEA', desc: 'Cuatro objetivos, viento fuerte y 50 s por misil antes de que lleguen a la costa.', time: 50, wx: 'wind',
    pal: 'sunset', arsenal: 7, sup: [2, 2, 1], nukes: 1, shipSpeed: 18, zig: 0.4, startDist: 5600, picks: 4, cap: 2,
    fleet: [{ t: 'cruiser', c: 3, sam: true, obj: true, at: [0, 0] }, { t: 'destroyer', c: 2, sam: true, obj: true, at: [-300, -100] },
      { t: 'destroyer', c: 2, sam: true, obj: true, at: [300, -140] }, { t: 'frigate', c: 2, sam: true, obj: true, at: [0, -400] }],
    ciwsCfg: { range: 1900, spread: 0.0086, slew: 2.4, rate: 40, lead: 0.5, dmg: 5 },
    samCfg: { interval: 3.6, max: 3, speed: 315, turn: 1.1, flareP: 0.52, dmg: 64, range: 4900 },
    ftrCfg: { speed: 272, turn: 1.15, rate: 24, spread: 0.011, dmg: 3 } },
  { name: 'APOCALIPSIS', desc: 'Toda la flota enemiga: portaaviones, crucero ECM, submarinos, baterías y cazas. Tormenta. Buena suerte.', wx: 'storm',
    pal: 'storm', arsenal: 8, sup: [3, 2, 2], nukes: 2, shipSpeed: 12, zig: 0.4, startDist: 6600, picks: 5, launch: 3, cap: 3,
    fleet: [{ t: 'carrier', c: 4, sam: true, obj: true, at: [0, 0] }, { t: 'ewar', c: 3, sam: true, obj: true, at: [-400, 140] },
      { t: 'cruiser', c: 3, sam: true, obj: true, at: [400, 80] }, { t: 'sub', c: 0, sam: true, at: [0, -440] }, { t: 'destroyer', c: 3, sam: true, at: [0, 460] }],
    sites: [{ at: [-900, -500], obj: false }],
    ciwsCfg: { range: 1950, spread: 0.0084, slew: 2.5, rate: 41, lead: 0.55, dmg: 5 },
    samCfg: { interval: 3.4, max: 4, speed: 318, turn: 1.12, flareP: 0.5, dmg: 65, range: 5000 },
    ftrCfg: { speed: 275, turn: 1.18, rate: 26, spread: 0.0105, dmg: 3 } },
  // ---- Operaciones especiales: tras la campaña ----
  { name: 'ESTRECHO', desc: 'Un paso estrecho entre dos baterías costeras. Dos corbetas lo vigilan de noche. Vuela bajo y usa el tonel (X).',
    pal: 'night', arsenal: 4, sup: [1, 1, 0], nukes: 0, shipSpeed: 10, zig: 0.4, startDist: 5600, picks: 4,
    fleet: [{ t: 'corvette', c: 1, sam: true, obj: true, at: [-120, 0] }, { t: 'corvette', c: 1, sam: true, obj: true, at: [140, -220] }],
    sites: [{ at: [-700, -120], obj: false }, { at: [720, -160], obj: false }],
    ciwsCfg: { range: 1750, spread: 0.009, slew: 2.2, rate: 38, lead: 0.45, dmg: 4 },
    samCfg: { interval: 3.9, max: 3, speed: 308, turn: 1.05, flareP: 0.56, dmg: 60, range: 4700 } },
  { name: 'CAZA AL ECM', desc: 'Un buque ECM huye a toda máquina con 40 s por misil. Su escolta de destructores no perdona.', time: 40, wx: 'wind',
    pal: 'sunset', arsenal: 4, sup: [1, 1, 0], nukes: 0, shipSpeed: 22, zig: 0.3, startDist: 4800, picks: 3,
    fleet: [{ t: 'ewar', c: 2, sam: true, obj: true, at: [0, 0] }, { t: 'destroyer', c: 2, sam: true, at: [-300, 120] }, { t: 'destroyer', c: 2, sam: false, at: [300, 140] }],
    ciwsCfg: { range: 1850, spread: 0.0088, slew: 2.3, rate: 38, lead: 0.5, dmg: 5 },
    samCfg: { interval: 3.8, max: 3, speed: 312, turn: 1.08, flareP: 0.55, dmg: 62, range: 4800 } },
  { name: 'NOCHE DE LOBOS', desc: 'Tormenta nocturna: dos submarinos emergen por turnos entre corbetas. Solo se les puede herir en superficie.', wx: 'storm',
    pal: 'night', arsenal: 5, sup: [2, 1, 0], nukes: 1, shipSpeed: 10, zig: 0.4, startDist: 5600, picks: 4,
    fleet: [{ t: 'sub', c: 0, sam: true, obj: true, at: [-200, 0] }, { t: 'sub', c: 0, sam: true, obj: true, at: [220, -200] },
      { t: 'corvette', c: 1, sam: true, at: [0, -380] }, { t: 'corvette', c: 1, sam: false, at: [0, 300] }],
    ciwsCfg: { range: 1800, spread: 0.0088, slew: 2.3, rate: 38, lead: 0.5, dmg: 5 },
    samCfg: { interval: 3.8, max: 3, speed: 312, turn: 1.08, flareP: 0.55, dmg: 62, range: 4800 } },
  { name: 'RELÁMPAGO', desc: 'Cuatro corbetas a máxima velocidad zigzaguean con cazas encima. 55 s por misil.', time: 55,
    pal: 'dawn', arsenal: 6, sup: [2, 1, 0], nukes: 1, shipSpeed: 24, zig: 0.8, startDist: 5200, picks: 4, cap: 2,
    fleet: [{ t: 'corvette', c: 1, sam: true, obj: true, at: [0, 0] }, { t: 'corvette', c: 1, sam: true, obj: true, at: [-260, -160] },
      { t: 'corvette', c: 1, sam: false, obj: true, at: [260, -180] }, { t: 'corvette', c: 1, sam: false, obj: true, at: [0, -380] }],
    ciwsCfg: { range: 1650, spread: 0.0092, slew: 2.4, rate: 38, lead: 0.5, dmg: 4 },
    samCfg: { interval: 4.2, max: 3, speed: 305, turn: 1.05, flareP: 0.58, dmg: 58, range: 4500 },
    ftrCfg: { speed: 270, turn: 1.15, rate: 24, spread: 0.011, dmg: 3 } },
  { name: 'JUICIO FINAL', desc: 'Dos portaaviones, crucero ECM, baterías y niebla. La última batalla de la guerra.', wx: 'fog',
    pal: 'sunset', arsenal: 9, sup: [3, 2, 2], nukes: 2, shipSpeed: 11, zig: 0.35, startDist: 6800, picks: 6, launch: 3, cap: 3,
    fleet: [{ t: 'carrier', c: 4, sam: true, obj: true, at: [-260, 0] }, { t: 'carrier', c: 4, sam: true, obj: true, at: [300, -260] },
      { t: 'ewar', c: 3, sam: true, obj: true, at: [0, 300] }, { t: 'destroyer', c: 3, sam: true, at: [-560, -300] }, { t: 'sub', c: 0, sam: true, at: [560, 200] }],
    sites: [{ at: [-1000, 500], obj: false }, { at: [1000, -600], obj: false }],
    ciwsCfg: { range: 2000, spread: 0.0082, slew: 2.6, rate: 42, lead: 0.6, dmg: 5 },
    samCfg: { interval: 3.3, max: 4, speed: 320, turn: 1.14, flareP: 0.48, dmg: 66, range: 5100 },
    ftrCfg: { speed: 280, turn: 1.2, rate: 26, spread: 0.01, dmg: 3 } },
];
const DEF_FTR = { speed: 250, turn: 1.0, rate: 22, spread: 0.013, dmg: 3 };

// Modo infinito: cada oleada genera una flota más dura
function makeWave(n) {
  const d = Math.min(1, (n - 1) / 9);
  const pals = ['day', 'sunset', 'dawn', 'night', 'storm'];
  const pool = n < 3 ? ['frigate', 'corvette'] : n < 5 ? ['frigate', 'destroyer', 'corvette'] : n < 8 ? ['destroyer', 'cruiser', 'frigate'] : ['cruiser', 'destroyer', 'carrier'];
  const CI = { corvette: 1, frigate: 1, destroyer: 2, cruiser: 3, carrier: 4 };
  const slots = [[0, 0], [-300, -170], [300, -170], [0, -380], [-320, 200], [320, 200], [0, 360]];
  const nObj = Math.min(4, 1 + Math.floor(n / 3)), nEsc = Math.min(3, Math.floor((n - 1) / 2));
  const fleet = [];
  let carrier = false;
  for (let i = 0; i < nObj; i++) {
    let t = pool[Math.floor(Math.random() * pool.length)];
    if (t === 'carrier') { if (carrier) t = 'cruiser'; carrier = true; }
    fleet.push({ t, c: CI[t], sam: t !== 'corvette', obj: true, at: slots[i] });
  }
  for (let i = 0; i < nEsc; i++) {
    const t = Math.random() < 0.5 ? 'frigate' : 'corvette';
    fleet.push({ t, c: 1, sam: false, at: slots[nObj + i] });
  }
  return {
    name: `OLEADA ${n}`, desc: 'Modo infinito', pal: pals[(n - 1) % pals.length], endless: true,
    shipSpeed: 9 + d * 8, zig: d * 0.55, startDist: 5200 + d * 900, fleet,
    sites: n >= 4 && n % 3 === 1 ? [{ at: [rand(-700, -450), rand(-300, 300)], obj: false }] : [],
    cap: n >= 3 ? Math.min(3, Math.floor((n - 1) / 3)) : 0, launch: carrier ? 2 : 0,
    ciwsCfg: { range: 1400 + d * 400, spread: lerp(0.011, 0.0088, d), slew: lerp(1.3, 2.3, d), rate: lerp(34, 40, d), lead: lerp(0, 0.45, d), dmg: d > 0.6 ? 5 : 4 },
    samCfg: { interval: lerp(8, 3.8, d), max: Math.round(lerp(1, 3, d)), speed: lerp(270, 312, d), turn: lerp(0.75, 1.05, d), flareP: lerp(0.85, 0.55, d), dmg: lerp(50, 62, d), range: 4000 + d * 700 },
    ftrCfg: { speed: lerp(240, 270, d), turn: lerp(0.9, 1.15, d), rate: 22, spread: lerp(0.015, 0.011, d), dmg: 3 },
  };
}

const SHIP_TYPES = {
  corvette:  { fem: true, name: 'CORBETA', L: 80, B: 11, H: 5, draft: 3, hp: 1, score: 800, hull: 0x5d676e, deck: 0x707a80, sup: 0x8f989e },
  frigate:   { fem: true, name: 'FRAGATA', L: 110, B: 14, H: 6, draft: 4, hp: 1, score: 1200, hull: 0x59636b, deck: 0x6c757c, sup: 0x8b949a },
  destroyer: { name: 'DESTRUCTOR', L: 150, B: 18, H: 7, draft: 5, hp: 2, score: 1800, hull: 0x4f5961, deck: 0x646d74, sup: 0x8a9399 },
  cruiser:   { name: 'CRUCERO', L: 185, B: 21, H: 8, draft: 6, hp: 2, score: 2400, hull: 0x4a535b, deck: 0x5f686f, sup: 0x868f95 },
  carrier:   { name: 'PORTAAVIONES', L: 260, B: 30, H: 12, draft: 8, hp: 3, score: 4000, hull: 0x4b545c, deck: 0x3d4247, sup: 0x80898f },
  sub:       { name: 'SUBMARINO', L: 96, B: 10, H: 2.5, draft: 7, hp: 1, score: 2000, hull: 0x22282d, deck: 0x2e353b, sup: 0x262c31 },
  ewar:      { name: 'BUQUE ECM', L: 120, B: 15, H: 6, draft: 4, hp: 2, score: 2200, hull: 0x575f66, deck: 0x6a7379, sup: 0x8d959b },
  site:      { fem: true, name: 'BATERÍA SAM', L: 44, B: 44, H: 4, draft: 0, hp: 1, score: 1300, hull: 0x7a786e, deck: 0x8a877c, sup: 0x6d7266 },
};

// ---------------------------------------------------------------------
//  Render: baja resolución + post-proceso (tramado y cuantización)
// ---------------------------------------------------------------------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });   // sin z-fighting a gran distancia
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x000000, 500, 6000);
const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.5, 9500);
camera.rotation.order = 'YXZ';

const timeU = { value: 0 };
const snapU = { value: new THREE.Vector2(100, 60) };

const SNAP_GLSL = `#include <project_vertex>
  vRView = mvPosition.xyz;
  if (gl_Position.w > 0.0) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + 0.5) / uSnap * gl_Position.w;
  vRClip = gl_Position;`;
// Profundidad exacta pese al ajuste de vértices: el ajuste mueve los vértices en pantalla y la profundidad
// interpolada deja de coincidir con la superficie real (a ras de suelo, errores de más de 1 m → z-fighting
// entre pista y terreno, cubiertas, ventanas...). vRView (posición de vista SIN ajustar) siempre está en el
// plano real del triángulo, así que intersecamos el rayo del píxel con ese plano y escribimos esa profundidad.
const ZFIX_VERT = 'varying vec3 vRView;\nvarying vec4 vRClip;\n';
const ZFIX_FRAG = `#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
  {
    float zw = -vRView.z;
    vec3 pn = cross(dFdx(vRView), dFdy(vRView));
    vec2 ndc = vRClip.xy / vRClip.w;
    vec3 rd = vec3((ndc.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (ndc.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
    float den = dot(pn, rd);
    if (abs(den) > 1e-6 * length(pn) * length(rd) && dot(pn, pn) > 1e-20) {
      float tt = dot(pn, vRView) / den;
      if (tt > 0.0) zw = clamp(tt, zw * 0.6, zw * 1.6);
    }
    #ifdef DECAL_BIAS
      zw *= 1.0 - DECAL_BIAS;
    #endif
    gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2(1.0 + zw) * logDepthBufFC * 0.5;
  }
#endif`;
function zfixShader(sh) {
  sh.vertexShader = ZFIX_VERT + sh.vertexShader;
  sh.fragmentShader = 'uniform mat4 projectionMatrix;\n' + ZFIX_VERT + sh.fragmentShader.replace('#include <logdepthbuf_fragment>', ZFIX_FRAG);
}
function retro(mat) {                       // vértices "temblorosos" estilo consola de 32 bits
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = snapU;
    sh.vertexShader = 'uniform vec2 uSnap;\n' + sh.vertexShader.replace('#include <project_vertex>', SNAP_GLSL);
    zfixShader(sh);
  };
  return mat;
}
// Capas finas pegadas a otra superficie (ventanas, marcas, franjas, escarapelas): el ajuste de vértices retro
// las desplaza respecto a la superficie de debajo y "pelean" en profundidad. Las acercamos un poco a la cámara.
function decal(mat, b = 0.006) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    else {                                   // material sin ajuste retro: solo la profundidad exacta + sesgo
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vRView = mvPosition.xyz; vRClip = gl_Position;');
      zfixShader(sh);
    }
    sh.fragmentShader = '#define DECAL_BIAS ' + b.toFixed(4) + '\n' + sh.fragmentShader;      // acerca la capa un poco a la cámara
  };
  mat.customProgramCacheKey = () => 'decal' + b + (mat.type || '');
  return mat;
}
const lam = (color, extra = {}) => retro(new THREE.MeshLambertMaterial(Object.assign({ color, flatShading: true }, extra)));
const basic = (color, extra = {}) => retro(new THREE.MeshBasicMaterial(Object.assign({ color }, extra)));

const rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const postMat = new THREE.ShaderMaterial({
  uniforms: {
    tDiffuse: { value: rt.texture }, uRes: { value: new THREE.Vector2(4, 4) }, uTime: timeU,
    uNoise: { value: 0 }, uFlash: { value: 0 }, uLevels: { value: 22 },
    uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintAmt: { value: 0 }, uDesat: { value: 0 }, uWhite: { value: 0 },
    uGlitch: { value: 0 }, uBlur: { value: 0 }, uImp: { value: 0 }, uAnalog: { value: 0 }, uHue: { value: 0 }, uSat: { value: 1 }, uImpC: { value: new THREE.Vector2(0.5, 0.5) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime, uNoise, uFlash, uLevels, uTintAmt, uDesat, uWhite, uGlitch, uBlur, uImp, uAnalog, uHue, uSat; uniform vec3 uTint; uniform vec2 uImpC;
    varying vec2 vUv;
    float h12(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float bayer2(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
    float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
    // Giro de tono en el espacio YIQ (deriva de color de la señal analógica)
    vec3 hueRot(vec3 c, float a){
      vec3 y = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312) * c;
      float cs = cos(a), sn = sin(a); y.yz = mat2(cs, sn, -sn, cs) * y.yz;
      return mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703) * y;
    }
    void main(){
      vec2 uv = vUv;
      vec2 px = floor(uv * uRes);
      float line = floor(uv.y * uRes.y);
      uv.x += (h12(vec2(line, floor(uTime * 24.0))) - 0.5) * uNoise * uNoise * 0.09;
      // Interferencias del enlace de vídeo (1ª persona): desgarros por bloques, temblor de línea y salto vertical
      float gt = floor(uTime * 30.0);
      if (uGlitch > 0.0) {
        float band = floor(uv.y * 22.0 + h12(vec2(gt, 7.0)) * 3.0);
        float tear = step(1.0 - uGlitch * uGlitch * 0.5, h12(vec2(band, gt)));
        uv.x += tear * (h12(vec2(band + 3.1, gt)) - 0.5) * 0.16 * uGlitch;
        uv.x += (h12(vec2(line, gt)) - 0.5) * 0.005 * uGlitch;
        uv.y += step(0.93, h12(vec2(gt, 1.7))) * (h12(vec2(gt, 2.9)) - 0.5) * 0.08 * uGlitch * uGlitch;
      }
      // Señal analógica (1ª persona): temblor de cinta por línea y ruido de cambio de cabeza abajo
      float hs = 0.0;
      if (uAnalog > 0.0) {
        uv.x += sin(uv.y * 170.0 + uTime * 11.0) * 0.0011 * uAnalog + (h12(vec2(line, floor(uTime * 60.0))) - 0.5) * 0.0016 * uAnalog;
        hs = smoothstep(0.05, 0.0, vUv.y) * uAnalog;
        uv.x += hs * (h12(vec2(line, gt)) - 0.25) * 0.06;
        float tb = fract(uTime * 0.11 + 0.37);                                     // banda de tracking que sube
        uv.x += smoothstep(0.03, 0.0, abs(vUv.y - tb)) * (h12(vec2(line, gt + 3.0)) - 0.5) * 0.03 * uAnalog;
      }
      // Aberración cromática (y sangrado del croma en la señal analógica)
      float ca = uGlitch * 0.007 + uBlur * 0.003 + uAnalog * (0.0022 + 0.0016 * sin(uTime * 1.7));
      vec3 c = vec3(texture2D(tDiffuse, uv + vec2(ca, 0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(ca * 1.4, 0.0)).b);
      if (uAnalog > 0.0) {
        vec3 sm = (texture2D(tDiffuse, uv - vec2(0.006, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(0.012, 0.0)).rgb) * 0.5;   // croma corrido a la derecha
        float yl = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(c, yl + (sm - dot(sm, vec3(0.299, 0.587, 0.114))), 0.45 * uAnalog);
      }
      // Desenfoque radial de velocidad (solo en los bordes)
      if (uBlur > 0.0) {
        vec2 rd = uv - 0.5; float w = smoothstep(0.12, 0.62, length(rd)) * uBlur;
        vec3 acc = c;
        for (int i = 1; i < 6; i++) acc += texture2D(tDiffuse, uv - rd * float(i) * 0.022 * w).rgb;
        c = acc / 6.0;
      }
      float n = h12(px + fract(uTime * 7.31) * 97.0);
      c = mix(c, vec3(n * 0.9 + 0.05), clamp(uNoise, 0.0, 1.0) * 0.85);
      c += vec3(1.0, 0.25, 0.1) * uFlash * 0.45;
      if (uGlitch > 0.0) {
        float roll = fract(vUv.y * 0.8 - uTime * 0.45);
        c += uGlitch * 0.12 * smoothstep(0.0, 0.05, roll) * smoothstep(0.12, 0.05, roll);
        c += (n - 0.5) * 0.22 * uGlitch;
        c *= 1.0 - uGlitch * 0.22 * mod(line, 2.0);
        c = mix(c, c.ggg * vec3(0.8, 1.1, 0.9), step(0.97, h12(vec2(gt, 4.4))) * uGlitch);
      }
      if (uAnalog > 0.0) {
        c = hueRot(c, uHue + (sin(uTime * 0.37) * 0.6 + sin(uTime * 1.13 + 1.0) * 0.4) * 0.16 * uAnalog);
        c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uSat);                 // saturación que respira
        float tb = fract(uTime * 0.11 + 0.37);
        c = mix(c, vec3(n), smoothstep(0.022, 0.0, abs(vUv.y - tb)) * 0.45 * uAnalog);
        c = mix(c, vec3(n * 0.8 + 0.1), hs * 0.55);
        c += step(0.9988, h12(floor(px * vec2(0.25, 1.0)) + gt)) * 0.7 * uAnalog;          // dropouts
        c *= 1.0 + 0.05 * uAnalog * sin(vUv.y * 3.0 - uTime * 2.3);                       // parpadeo de brillo
      }
      c = mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114))), uDesat);
      c = mix(c, c * uTint, uTintAmt);
      c = mix(c, vec3(1.0, 0.98, 0.92), clamp(uWhite, 0.0, 1.0));
      // Impact frames: imagen a dos tintas con rayos radiales desde el punto de impacto
      if (uImp > 0.5) {
        vec2 dd = vUv - uImpC; dd.x *= uRes.x / uRes.y;
        float ang = atan(dd.y, dd.x), rr = length(dd);
        float rays = step(0.82, h12(vec2(floor(ang * 34.0), floor(uImp * 7.0)))) * smoothstep(0.1, 0.5, rr);
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        float bw = clamp(step(0.5, l) + rays, 0.0, 1.0);
        if (uImp < 1.5) c = vec3(1.0 - bw);
        else if (uImp < 2.5) c = vec3(bw);
        else if (uImp < 3.5) c = mix(vec3(0.06, 0.0, 0.0), vec3(1.0, 0.16, 0.08), bw);
        else c = vec3(1.0);
      }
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

const waveAmpU = { value: 1 };
const WAVE_GLSL = `
uniform float uWaveAmp;
float waveH(vec2 p, float t){
  return uWaveAmp * (sin(p.x * 0.021 + t * 1.1) * 1.7 + sin(p.y * 0.026 - t * 0.9) * 1.4
       + sin((p.x + p.y) * 0.043 + t * 1.7) * 0.7 + sin((p.x * 0.7 - p.y) * 0.061 - t * 2.1) * 0.4);
}`;
function waveH(x, z, t) {
  return waveAmpU.value * (Math.sin(x * 0.021 + t * 1.1) * 1.7 + Math.sin(z * 0.026 - t * 0.9) * 1.4
       + Math.sin((x + z) * 0.043 + t * 1.7) * 0.7 + Math.sin((x * 0.7 - z) * 0.061 - t * 2.1) * 0.4);
}
const SEA_SIZE = 15000, SEA_CELL = 100;
const seaGeo = new THREE.PlaneGeometry(SEA_SIZE, SEA_SIZE, SEA_SIZE / SEA_CELL, SEA_SIZE / SEA_CELL);
seaGeo.rotateX(-Math.PI / 2);
const seaMat = new THREE.MeshPhongMaterial({ color: 0x1f5a85, specular: 0x557799, shininess: 28, flatShading: true });
seaMat.onBeforeCompile = (sh) => {
  sh.uniforms.uSnap = snapU; sh.uniforms.uTime = timeU; sh.uniforms.uWaveAmp = waveAmpU;
  sh.vertexShader = 'uniform vec2 uSnap; uniform float uTime;\n' + WAVE_GLSL + '\n' + sh.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 wxz = (modelMatrix * vec4(position, 1.0)).xz;
      transformed.y += waveH(wxz, uTime);`)
    .replace('#include <project_vertex>', SNAP_GLSL);
  zfixShader(sh);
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
//  Clima: niebla, tormenta (lluvia, oleaje, rayos) y viento con rachas
// ---------------------------------------------------------------------
const WX_KINDS = ['auto', 'clear', 'fog', 'storm', 'wind'];
const WX_NAME = { auto: 'AUTO', clear: 'DESPEJADO', fog: 'NIEBLA', storm: 'TORMENTA', wind: 'VENDAVAL' };
const WX = { kind: 'clear', fogMul: 1, rain: 0, wind: 4, dir: 0, gust: 0, gustT: 2, waves: 1, windV: new V3() };
function levelWeather(cfg) {
  if (settings.weather && settings.weather !== 'auto') return settings.weather;
  return cfg.wx || (cfg.pal === 'storm' ? 'storm' : 'clear');
}
function setupWeather(cfg) {
  const k = levelWeather(cfg);
  WX.kind = k; WX.gust = 0; WX.gustT = rand(2, 5);
  WX.fogMul = k === 'fog' ? 0.3 : k === 'storm' ? 0.75 : 1;
  WX.rain = k === 'storm' ? 1 : 0;
  WX.wind = k === 'storm' ? rand(14, 20) : k === 'wind' ? rand(20, 28) : k === 'fog' ? rand(1, 3) : rand(3, 7);
  WX.waves = k === 'storm' ? 2.1 : k === 'wind' ? 1.6 : k === 'fog' ? 0.6 : 1;
  WX.dir = rand(0, Math.PI * 2);
  WX.windV.set(Math.sin(WX.dir), 0, Math.cos(WX.dir)).multiplyScalar(WX.wind);
  waveAmpU.value = WX.waves;
  if (k === 'fog') { scene.fog.color.lerp(_wxc.set(0xc4ccd2), currentPal === PALETTES.night ? 0.15 : 0.55); renderer.setClearColor(scene.fog.color); }
  if (k === 'storm' && !currentPal.storm) { scene.fog.color.lerp(_wxc.set(0x5a636a), 0.5); renderer.setClearColor(scene.fog.color); sunLight.intensity *= 0.55; }
  rain.visible = WX.rain > 0;
}
const _wxc = new THREE.Color();
const wxAngleDeg = () => ((WX.dir * 180 / Math.PI) + 360) % 360;
// Lluvia: segmentos que caen alrededor de la cámara, inclinados por el viento
const RAIN_N = 900, RAIN_R = 70;
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIN_N * 6), 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xb8c4d0, transparent: true, opacity: 0.5, fog: false, depthWrite: false }));
rain.frustumCulled = false; rain.visible = false; scene.add(rain);
const rainPts = Array.from({ length: RAIN_N }, () => new V3(rand(-RAIN_R, RAIN_R), rand(-40, 40), rand(-RAIN_R, RAIN_R)));
function updateWeather(dt) {
  // Rachas de viento
  WX.gustT -= dt;
  if (WX.gustT <= 0) { WX.gustT = rand(2, 6) * (WX.kind === 'wind' ? 0.6 : 1); WX.gust = WX.kind === 'wind' || WX.kind === 'storm' ? rand(0.6, 1) : rand(0, 0.3); }
  WX.gust = Math.max(0, WX.gust - dt * 0.7);
  if (!rain.visible) return;
  const cp = camera.position, pa = rainGeo.attributes.position.array;
  const fall = 70, wx = WX.windV.x * 1.4, wz = WX.windV.z * 1.4;
  for (let i = 0; i < RAIN_N; i++) {
    const p = rainPts[i];
    p.x += wx * dt; p.y -= fall * dt; p.z += wz * dt;
    if (p.y < -40) p.y += 80; if (p.x > RAIN_R) p.x -= 2 * RAIN_R; if (p.x < -RAIN_R) p.x += 2 * RAIN_R; if (p.z > RAIN_R) p.z -= 2 * RAIN_R; if (p.z < -RAIN_R) p.z += 2 * RAIN_R;
    const x = cp.x + p.x, y = cp.y + p.y, z = cp.z + p.z, s = 0.035;
    pa[i * 6] = x; pa[i * 6 + 1] = y; pa[i * 6 + 2] = z;
    pa[i * 6 + 3] = x - wx * s; pa[i * 6 + 4] = y + fall * s; pa[i * 6 + 5] = z - wz * s;
  }
  rainGeo.attributes.position.needsUpdate = true;
  rain.visible = cp.y > 0;
}

// ---------------------------------------------------------------------
//  Partículas (pool de mallas low-poly opacas)
// ---------------------------------------------------------------------
const puffGeo = new THREE.IcosahedronGeometry(1, 0);
const chunkGeo = new THREE.BoxGeometry(1, 0.6, 1.4);
class Pool {
  constructor(geo, n, lit, glow = 0) {
    this.items = []; this.cur = 0; this.glow = glow;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, lit ? lam(0xffffff, glow ? { transparent: true, depthWrite: false } : {}) : basic(0xffffff));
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
      if (this.glow) {                 // humo: nunca negro a contraluz (no parece roca) y se desvanece
        p.m.material.emissive.copy(p.m.material.color).multiplyScalar(this.glow);
        p.m.material.opacity = k < 0.6 ? 0.92 : 0.92 * (1 - (k - 0.6) / 0.4);
      }
      p.m.visible = p.m.position.distanceToSquared(camera.position) > p.near;   // no tapar la cámara
      if (p.grav > 0 && p.m.position.y < -1) { p.alive = false; p.m.visible = false; }
    }
  }
  clear() { for (const p of this.items) { p.alive = false; p.m.visible = false; } }
}
const fire = new Pool(puffGeo, 380, false);
const smoke = new Pool(puffGeo, 900, true, 0.5);
const debris = new Pool(chunkGeo, 160, true);

// ---- Partículas blandas: billboards en un solo Points (fuego aditivo, humo con mezcla normal) ----
// Mucho más suaves que las mallas low-poly: para la llama y el humo del cohete y para las explosiones grandes.
function softTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  if (kind === 'glow') {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.85)'); g.addColorStop(0.5, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  } else {                                    // humo: manchas superpuestas recortadas a un círculo blando
    for (let i = 0; i < 16; i++) {
      const px = 32 + rand(-11, 11), py = 32 + rand(-11, 11), r = rand(8, 19), g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(255,255,255,0.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    }
    x.globalCompositeOperation = 'destination-in';
    const g = x.createRadialGradient(32, 32, 8, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}
const puffU = { uScale: { value: 300 }, fogColor: { value: scene.fog.color }, fogNear: { value: 500 }, fogFar: { value: 6000 }, uLight: { value: 1 } };
class Puffs {
  constructor(n, kind, additive) {
    this.n = n; this.cur = 0; this.p = [];
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n); this.rot = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aRot', new THREE.BufferAttribute(this.rot, 1));
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ map: { value: softTex(kind) } }, puffU),
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 aCol; attribute float aSize; attribute float aRot;
        uniform float uScale; varying vec4 vCol; varying float vRot; varying float vDepth;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uScale / max(0.3, -mv.z);
          vCol = aCol; vRot = aRot; vDepth = -mv.z;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D map; uniform vec3 fogColor; uniform float fogNear, fogFar, uLight;
        varying vec4 vCol; varying float vRot; varying float vDepth;
        void main(){
          #include <logdepthbuf_fragment>
          vec2 q = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot);
          vec4 t = texture2D(map, mat2(c, -s, s, c) * q + 0.5);
          float a = t.a * vCol.a; if (a < 0.004) discard;
          float f = smoothstep(fogNear, fogFar, vDepth);
          ${additive ? 'gl_FragColor = vec4(vCol.rgb * (1.0 - f), a);' : 'gl_FragColor = vec4(mix(vCol.rgb * uLight, fogColor, f), a);'}
        }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
    for (let i = 0; i < n; i++) this.p.push({ alive: false, life: 0, max: 1, pos: new V3(), vel: new V3(), s0: 1, s1: 1, c0: new THREE.Color(), c1: new THREE.Color(),
      a0: 1, a1: 0, drag: 0, grav: 0, spin: 0, rot: 0, near: 0, ck: 1 });
  }
  // grav < 0 sube (humo caliente), grav > 0 cae. delay: segundos antes de aparecer
  spawn(pos, vel, life, s0, s1, c0, c1, a0 = 1, a1 = 0, drag = 0, grav = 0, delay = 0) {
    const p = this.p[this.cur]; this.cur = (this.cur + 1) % this.n;
    p.alive = true; p.life = -delay; p.max = life; p.pos.copy(pos); p.vel.copy(vel);
    p.s0 = s0; p.s1 = s1; p.c0.set(c0); p.c1.set(c1); p.a0 = a0; p.a1 = a1; p.drag = drag; p.grav = grav;
    p.spin = rand(-0.6, 0.6); p.rot = rand(0, 6.28); p.near = 0; p.ck = 1;
    return p;
  }
  update(dt) {
    const cp = camera.position, col = this.col, _c = Puffs._c;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      if (!p.alive) { this.size[i] = 0; continue; }
      p.life += dt;
      if (p.life < 0) { this.size[i] = 0; continue; }
      const k = p.life / p.max;
      if (k >= 1) { p.alive = false; this.size[i] = 0; continue; }
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt)); p.vel.y -= p.grav * dt;
      p.pos.addScaledVector(p.vel, dt); p.rot += p.spin * dt;
      this.pos[i * 3] = p.pos.x; this.pos[i * 3 + 1] = p.pos.y; this.pos[i * 3 + 2] = p.pos.z;
      this.size[i] = lerp(p.s0, p.s1, 1 - (1 - k) * (1 - k));
      this.rot[i] = p.rot;
      _c.copy(p.c0).lerp(p.c1, Math.min(1, k * p.ck));
      let a = lerp(p.a0, p.a1, k) * Math.min(1, k / 0.05);
      if (p.near) { const d = p.pos.distanceTo(cp); a *= clamp((d - p.near * 0.4) / (p.near * 0.6), 0, 1); }
      col[i * 4] = _c.r; col[i * 4 + 1] = _c.g; col[i * 4 + 2] = _c.b; col[i * 4 + 3] = a;
    }
    for (const n of ['position', 'aCol', 'aSize', 'aRot']) this.geo.attributes[n].needsUpdate = true;
  }
  clear() { for (const p of this.p) p.alive = false; this.size.fill(0); this.geo.attributes.aSize.needsUpdate = true; }
}
Puffs._c = new THREE.Color();
const glowFx = new Puffs(900, 'glow', true);      // fuego, destellos, brasas
const softFx = new Puffs(2400, 'smoke', false);   // humo del cohete, humo de las explosiones, espuma
// Luz de las explosiones grandes (siempre en la escena con intensidad 0 para no recompilar materiales)
const blastLight = new THREE.PointLight(0xffa050, 0, 600, 1.2);
scene.add(blastLight);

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
  if (type === 'carrier') return buildCarrier(nCiws);
  if (type === 'site') return buildSite(nCiws);
  if (type === 'sub') return buildSub();
  if (type === 'ewar') return buildEwar(nCiws);
  const T = SHIP_TYPES[type], L = T.L, B = T.B, H = T.H, D = T.draft, s = L / 110, hb = B / 2;
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const boxes = [];
  const mats = { hull: lam(T.hull), deck: lam(T.deck), sup: lam(T.sup), dark: lam(0x262b30), white: lam(0xdfe3e3), win: decal(basic(0x0d1a22)), pad: decal(lam(0xdfe3e3)) };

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
  add(B * 0.6, 1.1 * s, 0.6, 0, H + 9.6 * s, bz + 3.6 * s, mats.win, false, false);
  add(B * 0.77, 1.0 * s, 0.6, 0, H + 5.4 * s, bz + 8.1 * s, mats.win, false, false);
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
  add(B * 0.5, 0.15, B * 0.5, 0, H + 0.1, -L * 0.42, mats.pad, false, false);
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

// Submarino lanzamisiles: casco torneado casi a ras de agua, vela (puente: crítica) y timones
function buildSub() {
  const T = SHIP_TYPES.sub, L = T.L, B = T.B, H = T.H, D = T.draft, hb = B / 2;
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const hull = lam(T.hull), sup = lam(T.sup), dark = lam(0x1c2024), deckM = decal(lam(T.deck), 0.003);
  const prof = [[0, -L / 2], [hb * 0.45, -L / 2 + 3], [hb * 0.85, -L * 0.36], [hb, -L * 0.2], [hb, L * 0.25], [hb * 0.8, L * 0.4], [hb * 0.35, L / 2 - 2], [0, L / 2]];
  const lg = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 10); lg.rotateX(Math.PI / 2); lg.scale(1, 0.75, 1);
  const body = new THREE.Mesh(lg, hull); body.position.y = H - hb * 0.75 + 0.6; g.add(body);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(B * 0.5, 0.3, L * 0.55), deckM); deck.position.set(0, H + 0.55, -L * 0.05); g.add(deck);
  const boxes = [{ min: new V3(-hb, -D, -L / 2), max: new V3(hb, H + 0.8, L / 2), crit: false }];
  const sail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 7, 12), sup); sail.position.set(0, H + 4, L * 0.16); g.add(sail);
  boxes.push({ min: new V3(-1.8, H, L * 0.16 - 6), max: new V3(1.8, H + 7.5, L * 0.16 + 6), crit: true });
  const planes = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 2.2), dark); planes.position.set(0, H + 5, L * 0.18); g.add(planes);
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 3), dark); r.position.set(s * 0.01, H, -L / 2 + 3); r.rotation.z = s * Math.PI / 2 * (s > 0 ? 0 : 1); g.add(r); }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 3), dark); tail.position.set(0, H + 0.5, -L / 2 + 3); g.add(tail);
  const radar = new THREE.Group(); radar.position.set(0, H + 9.5, L * 0.13); g.add(radar);
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3, 0.4), dark); mast.position.y = -1; radar.add(mast);
  const ant = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.3), lam(0xdfe3e3)); ant.position.y = 0.6; radar.add(ant);
  // Tapas de los silos de misiles a popa de la vela
  const vls = [];
  for (let i = 0; i < 4; i++) {
    const z = -L * 0.06 - i * 3.6;
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.25, 8), decal(lam(0x30363c), 0.004)); h.position.set(s * 1.4, H + 0.75, z); g.add(h); }
    vls.push(new V3((i % 2 ? 1 : -1) * 1.4, H + 1.5, z));
  }
  return { group: g, boxes, ciws: [], vls, radar, L, B, H, bridge: new V3(0, H + 4, L * 0.16) };
}
// Buque de guerra electrónica: casco de fragata con grandes radomos y antenas
function buildEwar(nCiws) {
  const b = buildShip('frigate', nCiws), T = SHIP_TYPES.ewar, s = T.L / 110, H = T.H;
  const white = lam(0xe8ecec), dark = lam(0x262b30);
  for (const [z, r] of [[-T.L * 0.18, 5.5], [T.L * 0.02, 4.2]]) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.6, 6, 8), dark); ped.position.set(0, H + 9, z * s); b.group.add(ped);
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), white); dome.position.set(0, H + 12 + r * 0.6, z * s); b.group.add(dome);
    b.boxes.push({ min: new V3(-r, H + 6, z * s - r), max: new V3(r, H + 12 + r * 1.6, z * s + r), crit: false });
  }
  const dipole = [];
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.25, 7, 0.25), dark); d.position.set((i % 2 ? 1 : -1) * T.B * 0.38, H + 4.5, T.L * (-0.35 + i * 0.1)); b.group.add(d); dipole.push(d);
  }
  const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 0), basic(0xb060ff, { fog: false })); glow.position.set(0, H + 26, -T.L * 0.18 * s); b.group.add(glow);
  b.ewGlow = glow;
  return b;
}
// Portaaviones: cubierta de vuelo, isla a estribor (crítica) y cazas aparcados
function buildCarrier(nCiws) {
  const T = SHIP_TYPES.carrier, L = T.L, B = T.B, H = T.H, D = T.draft, hb = B / 2, s = 1.6;
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const boxes = [];
  const mats = { hull: lam(T.hull), deck: lam(T.deck), sup: lam(T.sup), dark: lam(0x262b30), white: lam(0xdfe3e3), win: decal(basic(0x0d1a22)),
    line: decal(basic(0xd8d8c8)), yel: decal(basic(0xd8b030)) };
  const sh = new THREE.Shape();
  sh.moveTo(-hb * 0.8, L / 2); sh.lineTo(hb * 0.8, L / 2); sh.lineTo(hb, L * 0.2); sh.lineTo(hb, -L * 0.25);
  sh.lineTo(hb * 0.5, -L * 0.44); sh.lineTo(0, -L / 2); sh.lineTo(-hb * 0.5, -L * 0.44); sh.lineTo(-hb, -L * 0.25); sh.lineTo(-hb, L * 0.2);
  sh.lineTo(-hb * 0.8, L / 2);
  const hg = new THREE.ExtrudeGeometry(sh, { depth: H + D, bevelEnabled: false });
  hg.rotateX(-Math.PI / 2); hg.translate(0, -D, 0);
  g.add(new THREE.Mesh(hg, [mats.hull, mats.hull]));
  boxes.push({ min: new V3(-hb, -D, -L / 2), max: new V3(hb, H, L / 2), crit: false });
  const add = (w, h, d, x, y, z, mat, crit = false, collide = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m);
    if (collide) boxes.push({ min: new V3(x - w / 2, y - h / 2, z - d / 2), max: new V3(x + w / 2, y + h / 2, z + d / 2), crit });
    return m;
  };
  const DW = B * 1.45, top = H + 1.2;
  add(DW, 1.2, L * 0.96, 0, H + 0.6, -L * 0.01, mats.deck);
  for (let i = 0; i < 9; i++) add(0.8, 0.1, 8, 0, top + 0.06, -L * 0.4 + i * L * 0.1, mats.line, false, false);
  const ang = add(0.8, 0.1, L * 0.55, -DW * 0.16, top + 0.06, -L * 0.14, mats.yel, false, false); ang.rotation.y = 0.16;
  // Isla (puente de mando: crítico)
  const ix = DW * 0.36, iz = L * 0.06;
  add(9, 14, 34, ix, top + 7, iz, mats.sup, true);
  add(7, 8, 20, ix, top + 18, iz - 2, mats.sup, true);
  add(7.6, 1.4, 0.6, ix, top + 20, iz + 8.2, mats.win, false, false);
  add(9.6, 1.2, 0.6, ix, top + 11, iz + 17.2, mats.win, false, false);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 14, 5), mats.dark); mast.position.set(ix, top + 29, iz - 4); g.add(mast);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(9, 2, 0.6), mats.white); radar.position.set(ix, top + 36, iz - 4); g.add(radar);
  // Cazas aparcados en cubierta
  for (let i = 0; i < 4; i++) {
    const j = buildPlane(0x6a737c, 0x14181c); j.scale.setScalar(0.75);
    j.position.set(-DW * 0.28 + (i % 2) * 12, top + 1.6, -L * 0.28 - i * 15); j.rotation.y = 0.6; g.add(j);
  }
  const spots = [[DW * 0.48, top, L * 0.42, 0], [-DW * 0.48, top, L * 0.38, 0], [-DW * 0.48, top, -L * 0.4, 0], [DW * 0.48, top, -L * 0.42, 0]];
  const ciws = [];
  for (let i = 0; i < Math.min(nCiws, spots.length); i++) {
    const [x, y, z, ped] = spots[i];
    const c = makeCiws(s, ped, mats); c.base.position.set(x, y, z); g.add(c.base); ciws.push(c);
  }
  const lr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), basic(0xffffff, { fog: false })); lr.position.set(ix, top + 37.5, iz - 4); g.add(lr);
  boxes.sort((a, b) => (b.crit ? 1 : 0) - (a.crit ? 1 : 0));
  return { group: g, boxes, ciws, vls: [new V3(-DW * 0.45, top + 2, L * 0.3), new V3(DW * 0.45, top + 2, -L * 0.3)], radar,
    L, B: DW, H: top, bridge: new V3(ix, top + 10, iz), deckY: top };
}

// Batería SAM costera: plataforma, búnker de mando (crítico), lanzadores y radar
function buildSite(nCiws) {
  const T = SHIP_TYPES.site;
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const boxes = [];
  const mats = { hull: lam(T.hull), deck: lam(T.deck), sup: lam(T.sup), dark: lam(0x262b30), white: lam(0xdfe3e3), win: decal(basic(0x0d1a22)) };
  const add = (w, h, d, x, y, z, mat, crit = false, collide = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m);
    if (collide) boxes.push({ min: new V3(x - w / 2, y - h / 2, z - d / 2), max: new V3(x + w / 2, y + h / 2, z + d / 2), crit });
    return m;
  };
  add(44, 2, 44, 0, 1, 0, mats.deck);
  add(14, 6, 10, -8, 5, 8, mats.sup, true);
  add(14.6, 1, 0.5, -8, 6, 13.2, mats.win, false, false);
  const vls = [];
  for (const z of [10, -6]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(6, 3.4, 9), mats.hull); l.position.set(11, 4.5, z); l.rotation.x = -0.55; g.add(l);
    for (const x of [9.5, 12.5]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.3, 6), mats.dark); c.position.set(x, 6.8, z - 3.2); c.rotation.x = -0.55 + Math.PI / 2; g.add(c); }
    boxes.push({ min: new V3(8, 2, z - 5), max: new V3(14, 8, z + 5), crit: false });
    vls.push(new V3(11, 8, z - 3));
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 10, 5), mats.dark); mast.position.set(-12, 7, -12); g.add(mast);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(7, 2.2, 0.5), mats.white); radar.position.set(-12, 12.5, -12); g.add(radar);
  const ciws = [];
  for (let i = 0; i < nCiws; i++) { const c = makeCiws(1, 0, mats); c.base.position.set(i ? 6 : -2, 2, -16); g.add(c.base); ciws.push(c); }
  boxes.sort((a, b) => (b.crit ? 1 : 0) - (a.crit ? 1 : 0));
  return { group: g, boxes, ciws, vls, radar, L: 44, B: 44, H: 8, bridge: new V3(-8, 5, 8) };
}

let ships = [], target = null, targetHold = 0, lastKilled = null;
function makeShipEntity(type, nCiws, sam, pos, heading, speed, zig, phase, obj, extra = {}) {
  const b = buildShip(type, nCiws);
  b.group.position.copy(pos); b.group.rotation.y = heading;
  scene.add(b.group);
  const T = SHIP_TYPES[type];
  return Object.assign(b, {
    type, name: T.name, fem: !!T.fem, obj, isTarget: obj, sam, heading, baseHeading: heading, speed, zig, phase, t: 0, vel: new V3(),
    hp: T.hp, maxHp: T.hp, fires: [], fireT2: 0, static: false, baseY: 0, launch: 0, launchCool: rand(3, 6),
    dead: false, deadT: 0, sink: 0, boomT: 0, fireT: 0, fireLocal: new V3(), tiltX: 0, tiltZ: 0,
    samCool: rand(2, 4), wakeT: 0, detected: false, dist: 1e9,
  }, extra);
}
const shipWord = (s, m, f) => (s.fem ? f : m);
function aimPointOf(s, out = new V3()) { return s.group.localToWorld(out.copy(s.bridge)); }

function updateShips(dt) {
  for (const s of ships) {
    s.t += dt;
    if (!s.static) {
      if (!s.dead) s.heading = s.baseHeading + s.zig * Math.sin(s.t * 0.11 + s.phase);
      s.vel.set(Math.sin(s.heading), 0, Math.cos(s.heading)).multiplyScalar(s.speed);
      s.group.position.addScaledVector(s.vel, dt);
    }
    if (s.dead) updateShipDeath(s, dt);
    let dive = 0;
    if (s.type === 'sub' && !s.dead) {                 // 9 s en superficie, 2 s inmersión, 5 s sumergido, 2 s emersión
      const c = (s.t + s.phase * 3 + ships.indexOf(s) * 6) % 18;
      dive = c < 9 ? 0 : c < 11 ? smooth((c - 9) / 2) : c < 16 ? 1 : 1 - smooth((c - 16) / 2);
      const was = s.under;
      s.under = dive > 0.55;
      if (s.under !== was && s.dist < 6000) msg(s.under ? `${s.name} SE SUMERGE · INVULNERABLE` : `¡${s.name} EMERGE!`, s.under ? CYAN_HUD : COL.A, 2);
      if (dive > 0.05 && dive < 0.95 && Math.random() < dt * 30) smoke.spawn(s.group.localToWorld(_e1.set(rand(-4, 4), 0, rand(-s.L / 3, s.L / 3))).setY(0.6), _e2.set(0, rand(2, 6), 0), 1.2, 2, 6, 0xffffff, 0xd8e6ee, 1, 0);
    }
    if (s.static) s.group.position.y = s.baseY;
    else {
      s.group.position.y = Math.sin(s.t * 0.7) * 0.4 - s.sink - dive * (s.H + 14);
      s.group.rotation.set(Math.sin(s.t * 0.6) * 0.012 + s.tiltX, s.heading, Math.sin(s.t * 0.45) * 0.02 + s.tiltZ);
    }
    if (!s.dead) s.radar.rotation.y += dt * 2.5;
    if (s.ewGlow) s.ewGlow.visible = !s.dead && Math.floor(s.t * 4) % 2 === 0;
    s.group.visible = s.sink < s.H + 40;
    s.group.updateMatrixWorld(true);
    // Incendios de los impactos que no lo hundieron
    if (!s.dead && s.fires.length && !(impCine && impCine.s === s && !impCine.boomed)) {
      s.fireT2 -= dt;
      if (s.fireT2 <= 0) {
        s.fireT2 = 0.09;
        for (const lp of s.fires) {
          const fp = s.group.localToWorld(_e1.copy(lp));
          if (Math.random() < 0.6) fire.spawn(fp, _e2.set(rand(-2, 2), rand(4, 9), rand(-2, 2)), rand(0.4, 0.7), 2, 4, 0xffd070, 0xff3a10, 0.5, -3);
          smoke.spawn(fp, _e2.set(rand(-2, 2), rand(10, 16), rand(-2, 2)), rand(3, 5), 3, 11, 0x3a3532, 0x161616, 0.15, -1);
        }
      }
    }
    // Estela
    if (!s.dead && !s.static && s.speed > 2) {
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
  if (impCine && impCine.s === s && !impCine.boomed) return;      // espera a la explosión de la cinemática
  s.deadT += dt;
  s.speed = Math.max(0, s.speed - 2 * dt);
  s.boomT -= dt;
  if (s.boomT <= 0 && s.deadT < 6.5) {
    s.boomT = rand(0.25, 0.7);
    const p = s.group.localToWorld(new V3(rand(-s.B * 0.4, s.B * 0.4), rand(s.H, s.H + 8), rand(-s.L * 0.45, s.L * 0.45)));
    explode(p, rand(0.9, 1.8));
    Sfx.explosion(1, p.distanceTo(camera.position), panOf(p));
  }
  s.fireT -= dt;
  if (s.fireT <= 0 && s.sink < s.H + 6 && s.deadT < (s.static ? 40 : 1e9)) {
    s.fireT = 0.06;
    const fp = s.group.localToWorld(_e1.copy(s.fireLocal));
    fire.spawn(fp, _e2.set(rand(-3, 3), rand(6, 14), rand(-3, 3)), rand(0.5, 0.9), 3, 6, 0xffd070, 0xff3a10, 0.5, -4);
    smoke.spawn(fp, _e2.set(rand(-2, 2), rand(14, 22), rand(-2, 2)), rand(4, 6), 4, 14, 0x3a3532, 0x141414, 0.15, -1);
  }
  if (s.static) return;
  if (s.deadT > 1.5) s.sink += dt * (0.8 + (s.deadT - 1.5) * 0.35);
  s.tiltX = Math.min(0.12, s.deadT * 0.015);
  s.tiltZ = Math.min(0.35, s.deadT * 0.04);
}

function killCiws(c) {
  if (c.dead) return;
  c.dead = true; c.firing = false; c.flash.visible = false; c.head.visible = false;
  explode(c.base.getWorldPosition(new V3()), 0.8);
}
// Daña un buque: devuelve 2 si lo hunde, 1 si solo lo daña, 0 si ya estaba hundido
function damageShip(s, n, point) {
  if (s.dead) return 0;
  s.hp = Math.max(0, s.hp - n);
  const lp = point ? s.group.worldToLocal(point.clone()) : new V3(rand(-s.B * 0.3, s.B * 0.3), s.H, rand(-s.L * 0.3, s.L * 0.3));
  lp.y = Math.max(lp.y, s.H * 0.8);
  let bc = null, bd = 60;                   // el impacto inutiliza el CIWS más cercano
  for (const c of s.ciws) { if (c.dead) continue; const d = c.base.position.distanceTo(lp); if (d < bd) { bd = d; bc = c; } }
  if (bc) killCiws(bc);
  if (s.hp <= 0) {
    s.dead = true; s.deadT = 0; s.boomT = 0.4; s.fireLocal.copy(lp); lastKilled = s;
    for (const c of s.ciws) c.flash.visible = false;
    const T = SHIP_TYPES[s.type], pts = s.obj ? T.score : Math.round(T.score * 0.5);
    M.pk += pts;
    if (s.obj) M.kills++; else M.escKills++;
    msg(`${s.name} ${s.static ? shipWord(s, 'DESTRUIDO', 'DESTRUIDA') : shipWord(s, 'HUNDIDO', 'HUNDIDA')} · +${pts}`, COL.A, 3.2);
    addCredits((CR_SHIP[s.type] || 100) * (s.obj ? 1 : 0.5), s.name);
    return 2;
  }
  if (s.fires.length < 4) s.fires.push(lp);
  msg(`${s.name} ${shipWord(s, 'DAÑADO', 'DAÑADA')} · ${s.hp}/${s.maxHp}`, COL.A, 2.8);
  return 1;
}

// ---------------------------------------------------------------------
//  Escenario: islas y nubes
// ---------------------------------------------------------------------
let scenery = [], islands = [];
function hash3(x, y, z) { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return h - Math.floor(h); }
function makeIsland(x, z, R, Hh, pal, mesa = false) {
  const geo = mesa ? new THREE.CylinderGeometry(R * 0.55, R, Hh, 9, 3) : new THREE.ConeGeometry(R, Hh, 9, 4);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(pal === 'night' ? 0x4a4636 : 0xc9b27a), green = new THREE.Color(pal === 'night' ? 0x1d2c1c : 0x4f7a3a),
        rock = new THREE.Color(pal === 'night' ? 0x2c2c30 : 0x7d7770), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const k = (py + Hh / 2) / Hh;
    if (k > 0.01 && k < (mesa ? 0.9 : 0.99)) {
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
  islands.push({ x, z, R, H: Hh, baseY, top: mesa ? 0.55 : 0 });
  return baseY + Hh;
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
for (let i = 0; i < MAX_B; i++) bullets.push({ pos: new V3(), vel: new V3(), life: 0, alive: false, dmg: 4, cause: '' });
let bCursor = 0;
const _dummy = new THREE.Object3D();
function fireBullet(pos, vel, dmg = LV.ciwsCfg.dmg, cause = 'Destruido por el fuego del CIWS.') {
  const b = bullets[bCursor]; bCursor = (bCursor + 1) % MAX_B;
  b.alive = true; b.pos.copy(pos); b.vel.copy(vel); b.life = 2.4; b.dmg = dmg; b.cause = cause;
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
  rollT: 0, rollCd: 0, rollDir: 1, spin: 0, brake: false, hardLock: false,
};
// Maniobras: tonel evasivo (X) y freno aerodinámico (Z, mantener)
const ROLL_T = 0.85, ROLL_CD = 6;
let skimT = 0;
function barrelRoll() {
  if (state !== 'play' || !P.alive || P.submerged || TACX.cine) return;
  if (P.rollCd > 0) { Sfx.beep(170, 0.12, 'square', 0.06); return; }
  P.rollT = ROLL_T; P.rollCd = ROLL_CD;
  P.rollDir = P.kx > 0.1 ? 1 : P.kx < -0.1 ? -1 : P.pendYaw < 0 ? 1 : P.pendYaw > 0 ? -1 : (Math.random() < 0.5 ? -1 : 1);
  Sfx.whoosh(); Sfx.servo(); P.shake = Math.max(P.shake, 0.4); fovPunch = Math.max(fovPunch, 6);
  // Los interceptores cercanos pueden perder el blanco
  let n = 0;
  for (const m of interceptors) if (m.alive && m.target === 'P' && m.pos.distanceTo(P.pos) < 1400 && Math.random() < 0.6) { m.target = null; n++; }
  msg(n ? `TONEL · ${n} INTERCEPTOR${n > 1 ? 'ES' : ''} SIN BLANCO` : 'TONEL EVASIVO', COL.G, 1.6);
  if (n) addCredits(15 * n, 'ESQUIVA');
}
const AB = { charges: 0, active: 0, cd: 0 };   // habilidad especial
let timeScale = 1;
const keys = {};
const key = (c) => !!keys[c];
let mouseBoost = false;

// ---------------------------------------------------------------------
//  Estado de la partida
// ---------------------------------------------------------------------
let state = 'menu';        // menu | intro | play | paused | impact | lost | rearm | result
let levelIdx = 0, LV = LEVELS[0], missionT = 0, endT = 0, endWin = false, endReason = '', endShip = null;
let camMode = 'orbit', orbitShip = null, orbitAng0 = 0, orbitT = 0;
let menuSel = Math.min(store.get('unlocked', 0), LEVELS.length - 1);
let pausedAt = 0, startedAt = 0, impactInfo = null;
const msgs = [];
const COL = { G: '#7cff6b', R: '#ff5040', A: '#ffc640' };
// Estado de la misión: varios misiles por misión (en modo infinito, por oleada)
const M = { mode: 'camp', wave: 1, arsenal: 0, total: 0, sortie: 0, sup: { prec: 0, alto: 0, nuke: 0 }, nukes: 0, runScore: 0,
  pk: 0, pc: 0, pi: 0, pf: 0, kills: 0, escKills: 0, crits: 0, hits: 0, ftrKills: 0, nukesUsed: 0, time: 0, cr: 0, spent: 0, launchPt: new V3() };
const endless = () => M.mode === 'endless';
const missionName = () => (endless() ? `OLEADA ${M.wave}` : `MISIÓN ${levelIdx + 1} · ${LV.name}`);

function msg(text, color = COL.G, life = 2.2) {
  const ex = msgs.find((m) => m.text === text);
  if (ex) { ex.life = life; return; }
  msgs.push({ text, color, life });
  if (msgs.length > 5) msgs.shift();
}

function clearLevel() {
  clearPickups();
  clearTac(); airbase = null; camTrans = null; introRwy = false;
  for (const s of ships) scene.remove(s.group);
  for (const o of scenery) scene.remove(o);
  for (const m of interceptors) scene.remove(m.mesh);
  for (const f of flares) scene.remove(f.mesh);
  for (const f of fighters) scene.remove(f.mesh);
  for (const st of strikes) st.done = true;
  updateStrikes(0);
  for (const fx of fxObjs) for (const o of fx.objs) scene.remove(o);
  ships = []; scenery = []; islands = []; interceptors = []; flares = []; fighters = []; strikes = []; fxObjs = [];
  target = null; lastKilled = null; lastNuke = null; nukeFlash = 0;
  for (const b of bullets) b.alive = false;
  bulletMesh.count = 0;
  fire.clear(); smoke.clear(); debris.clear(); glowFx.clear(); softFx.clear(); impCine = null; blastLight.intensity = 0;
  msgs.length = 0;
  if (plane) { scene.remove(plane); plane = null; }
}

let curCfg = null;
function buildWorld(cfg) {
  curCfg = cfg;
  clearLevel();
  LV = cfg;
  const pal = PALETTES[cfg.pal];
  applyPalette(pal);
  setupWeather(cfg);
  const cx = rand(-700, 700), cz = -cfg.startDist;
  const heading = (Math.random() < 0.5 ? -1 : 1) * Math.PI / 2 + rand(-0.6, 0.6);
  const phase = rand(0, 6.28);
  const center = new V3(cx, 0, cz);
  for (const e of cfg.fleet) {
    const off = new V3(e.at[0], 0, e.at[1]).applyAxisAngle(UPV, heading);
    const s = makeShipEntity(e.t, e.c, e.sam, center.clone().add(off), heading, cfg.shipSpeed, cfg.zig, phase, !!e.obj);
    if (e.t === 'carrier') s.launch = cfg.launch || 0;
    ships.push(s);
  }
  for (const st of cfg.sites || []) {
    const x = cx + st.at[0], z = cz + st.at[1];
    const top = makeIsland(x, z, 170, 34, cfg.pal, true);
    ships.push(makeShipEntity('site', 1, true, new V3(x, top, z), rand(0, 6.28), 0, 0, 0, !!st.obj, { static: true, baseY: top }));
  }
  for (const s of ships) s.group.updateMatrixWorld(true);
  // Islas fuera de la ruta directa
  let placed = 0, tries = 0;
  while (placed < 6 && tries < 300) {
    tries++;
    const x = rand(-5200, 5200), z = rand(-cfg.startDist - 3500, 1800), R = rand(160, 420);
    if (distToSegment2D(x, z, 0, 2000, cx, cz) < 700) continue;
    if (Math.hypot(x - cx, z - cz) < 1600) continue;
    if (islands.some((is) => Math.hypot(is.x - x, is.z - z) < is.R + R + 150)) continue;
    makeIsland(x, z, R, rand(60, 190), cfg.pal); placed++;
  }
  makeClouds(pal, cx / 2, cz / 2, 6000, cfg.startDist / 2 + 4000);
  // Patrulla aérea de combate
  const fc = ftrCfg();
  for (let i = 0; i < (cfg.cap || 0); i++) {
    const a = rand(0, 6.28);
    spawnFighter(new V3(cx + Math.sin(a) * 1600, 520, cz + Math.cos(a) * 1600), new V3(Math.cos(a), 0, -Math.sin(a)), fc.speed * 0.75, 'patrol').orbitA = a;
  }
  const sp = speckGeo.attributes.position;
  for (let k = 0; k < SPECK_N; k++) sp.setXYZ(k, rand(-SPECK_R, SPECK_R), 320 + rand(-SPECK_R, SPECK_R), rand(-SPECK_R, SPECK_R));
  sp.needsUpdate = true;
  target = ships.find((s) => s.obj) || ships[0];
  M.launchPt.set(0, 0, 0);
}

function previewLevel(i) {
  buildWorld(i === 'endless' ? makeWave(1) : LEVELS[i]);
  state = 'menu';
  camMode = 'orbit'; orbitShip = ships.find((s) => s.obj && !s.static) || ships[0]; orbitAng0 = rand(0, 6); orbitT = 0;
  specks.visible = false;
  setupMenuBase();
}
// Fondo del menú: la base aérea con el caza en la cabecera de pista y la bahía abierta con el misil cargado
function setupMenuBase() {
  const c = fleetCenter(new V3()), dir = new V3(-c.x, 0, -c.z);
  if (dir.lengthSq() < 1) dir.set(0, 0, 1);
  dir.normalize();
  const lp = new V3(c.x + dir.x * LV.startDist, 340, c.z + dir.z * LV.startDist);
  airbase = buildAirbase(lp, dir); introYaw = Math.atan2(dir.x, dir.z);
  if (plane) scene.remove(plane);
  plane = buildBomber(); scene.add(plane);
  Object.assign(plane.userData, { parked: true, rw: { s: 0, v: 0, alt: 0, pitch: 0 } });
  rwT = 0;
  menuLoadMissile();
  camMode = 'base'; orbitT = 0;
}
function menuLoadMissile() {
  if (!plane || !plane.userData.parked) return;
  applyMissileType(MISSILES[settings.missile] && MISSILES[settings.missile].nuke ? settings.conv || 0 : settings.missile);
  if (canister) scene.remove(canister);
  canister = buildCanister(MT); scene.add(canister);
  placeOnRunway(); setBomberDoors(0.95);
}

function resetWaveStats() {
  Object.assign(M, { sortie: 0, pk: 0, pc: 0, pi: 0, pf: 0, kills: 0, escKills: 0, crits: 0, hits: 0, ftrKills: 0, nukesUsed: 0, time: 0, cr: 0, spent: 0 });
}
// Empieza una misión de la campaña (i = índice) o una partida infinita (i = 'endless')
function startMission(i, quick = false) {
  Sfx.init();
  if (settings.mute !== Sfx.muted) Sfx.toggleMute();
  if (i === 'endless') {
    M.mode = 'endless'; M.wave = 1; M.arsenal = 3; M.nukes = 0; M.runScore = 0;
    M.sup = { prec: 1, alto: 0, nuke: 0 };
    buildWorld(makeWave(1));
  } else {
    M.mode = 'camp'; levelIdx = i;
    const L = LEVELS[i];
    M.arsenal = L.arsenal; M.nukes = L.nukes;
    M.sup = { prec: L.sup[0], alto: L.sup[1], nuke: L.sup[2] };
    buildWorld(L);
  }
  if (own('extra')) M.arsenal++;
  if (own('apoyo')) M.sup.prec++;
  resetWaveStats(); M.total = M.arsenal;
  launchSortie(quick);
}
const restartMission = () => fadeThrough(() => startMission(endless() ? 'endless' : levelIdx, true), 0.3, 0.5);
function nextWave() {
  M.wave++;
  resetWaveStats();
  buildWorld(makeWave(M.wave));
  M.total = M.arsenal;
  launchSortie(false);
}

// Lanza el siguiente misil del arsenal
let introYaw = 0;
function launchSortie(quick = false) {
  let mi = settings.missile;
  if (MISSILES[mi].nuke && M.nukes <= 0) mi = settings.conv || 0;   // sin cabezas nucleares: el último convencional
  if (!missileOwned(MISSILES[mi])) mi = 0;
  // Cada misil cuesta créditos; si no llegas, sale el LANZA (gratis)
  let paid = 0, broke = false;
  const cost = missileCost(MISSILES[mi]);
  if (cost > credits) { broke = MISSILES[mi].name; mi = 0; }
  else if (cost) { credits -= cost; paid = cost; M.spent += cost; store.set('credits', credits); }
  applyMissileType(mi);
  if (MT.nuke) M.nukes--;
  M.arsenal--; M.sortie++;
  Object.assign(P, { yaw: 0, pitch: 0, roll: 0, speed: 200, fuel: FUEL, hp: 100, flares: mtFlares(), alive: true, boost: false,
    pendYaw: 0, pendPitch: 0, kx: 0, ky: 0, flareCool: 0, shake: 0, dmgFlash: 0, locked: false, critical: false, detected: true,
    underFire: 0, overdrive: false, cloaked: false, shielded: false, shieldHit: 0, overhead: false, submerged: false, surfaceT: 0, tv: false,
    rollT: 0, rollCd: 0, rollDir: 1, spin: 0, brake: false, hardLock: false });
  skimT = 0;
  P.acc.set(0, 0, 0);
  missionT = 0; endT = 0; endShip = null; timeScale = 1; impactInfo = null; targetHold = 0; endReason = '';
  for (const b of bullets) b.alive = false;
  for (const m of interceptors) scene.remove(m.mesh);
  interceptors = [];
  showScreen(null);
  // Punto de lanzamiento: a la distancia de la misión desde el centro de la flota, por el mismo lado que la vez anterior
  const c = fleetCenter(new V3());
  const dir = new V3(M.launchPt.x - c.x, 0, M.launchPt.z - c.z);
  if (dir.lengthSq() < 1) dir.set(0, 0, 1);
  dir.normalize();
  const alt = settings.high ? HIGH_ALT : 340;
  const lp = new V3(c.x + dir.x * LV.startDist, alt, c.z + dir.z * LV.startDist);
  M.launchPt.copy(lp);
  introYaw = Math.atan2(dir.x, dir.z);
  P.yaw = introYaw;
  // Avión lanzador con el misil colgado del ala
  if (plane) scene.remove(plane);
  plane = buildBomber();
  plane.userData.cockpit = buildCockpit(); plane.add(plane.userData.cockpit);
  plane.rotation.y = introYaw;
  plane.position.copy(lp).addScaledVector(dir, 1100);
  plane.userData.t = 0; plane.userData.yaw0 = introYaw;
  scene.add(plane);
  if (canister) scene.remove(canister);
  canister = buildCanister(MT); scene.add(canister);
  pylon.set(0, -1.38 * PLANE_SCALE, 0.3 * PLANE_SCALE);          // centro de la bahía de armas ventral
  resetTacSortie(); camTrans = null;
  introLP.copy(lp); introDir.copy(dir);
  introT = 0; ignited = false; introVy = 0; released = false; igniteT = 9; launchPressed = false; holdT = 0; introCockpit = true;
  // Relanzamientos: sin la cabina, directamente desde la suelta
  if (M.sortie > 1 && !quick) { introCockpit = false; introT = IT.RELEASE - 0.02; plane.userData.t = introT; plane.position.addScaledVector(dir, -200 * introT); }
  P.pos.copy(plane.position).add(_e3.copy(pylon).applyAxisAngle(UPV, introYaw)); P.prevPos.copy(P.pos);
  forwardOf(P.yaw, P.pitch, P.fwd); P.vel.copy(P.fwd).multiplyScalar(P.speed);
  state = 'intro'; camMode = 'intro'; specks.visible = false;
  // Primer misil de cada misión: despegue desde la base aérea con el misil en la bahía
  // (al reintentar tras fallar, quick = true: se salta toda la cinemática)
  if (M.sortie === 1 && !quick) {
    if (!airbase) airbase = buildAirbase(lp, dir);
    startRunway();
  } else introRwy = false;
  lockPointer();
  if (broke) setTimeout(() => msg(`CRÉDITOS INSUFICIENTES PARA ${broke}: SE LANZA UN LANZA`, COL.R, 4), 50);
  else if (paid) crPops.push({ n: -paid, label: MT.name, born: performance.now() / 1000 });
  if (quick) { scene.remove(plane); plane = null; P.pos.copy(lp); finishIntro(); }
  else Sfx.beep(440, 0.12, 'square', 0.1, 400);
}

function forwardOf(yaw, pitch, out) { return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
// Paneo estéreo de un sonido según su posición respecto a la cámara (-1 izquierda, 1 derecha)
const _panR = new V3(), _panD = new V3();
function panOf(p) {
  _panR.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _panD.copy(p).sub(camera.position);
  const l = _panD.length();
  return l < 1 ? 0 : clamp(_panD.dot(_panR) / l, -1, 1) * 0.85;
}
function targetAimPoint(out = new V3()) { return target ? aimPointOf(target, out) : out.set(0, 0, -5000); }

// ---------------------------------------------------------------------
//  Tipos de misil: modelo 3D y habilidades especiales
// ---------------------------------------------------------------------
let MT = MISSILES[0], missileModel = null;
function buildMissileModel(mt) {
  // Modelo detallado: fuselaje torneado con radomo ojival y cola troncocónica, ventana del buscador,
  // juntas de paneles, bandas de cabeza de guerra y motor, conducto de cables, orejetas de suelta,
  // toma de aire ventral, alas medias y timones de cola en delta recortada, y tobera con garganta.
  // Proa hacia -Z: punta en z = -0.8·L, cola en z = +0.5·L (mismas medidas que antes para cámaras y efectos).
  const k = mt.look, g = new THREE.Group(), L = k.len, r = k.r;
  const mats = [];
  const M = (c, extra) => { const m = lam(c, Object.assign({ transparent: true }, extra)); mats.push(m); return m; };
  const D = (c, b = 0.004) => { const m = decal(lam(c, { transparent: true }), b); mats.push(m); return m; };
  const mBody = M(k.body), mNose = M(k.nose), mFin = M(k.fin), mDark = M(0x1c1f23), mMetal = M(0x6b7076);
  const seg = k.seg < 6 ? k.seg : Math.max(10, k.seg);
  const band = (z, w, mat, rr = 1.012) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r * rr, r * rr, w, seg, 1, true), mat); b.rotation.x = Math.PI / 2; b.rotation.y = rotZ; b.position.z = z; g.add(b); return b; };
  const rotZ = k.seg === 4 ? Math.PI / 4 : 0;
  const lathe = (pts, mat) => {
    const geo = new THREE.LatheGeometry(pts.map(([rr, z]) => new THREE.Vector2(Math.max(0.001, rr), z)), seg);
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat); m.rotation.z = rotZ; g.add(m); return m;
  };
  // Radomo ojival (tangente) y fuselaje
  const og = (x) => [r * (0.06 + 0.94 * Math.sqrt(x * (2 - x))), -0.8 * L + x * 0.3 * L];
  lathe([0, 0.1, 0.2, 0.32, 0.45, 0.58].map(og), mNose);                 // radomo (punta coloreada)
  lathe([0.58, 0.72, 0.86, 1].map(og), mBody);                           // resto de la ojiva, color del fuselaje
  band(-0.8 * L + 0.58 * 0.3 * L, 0.012 * L, D(0x14181c), 0.86);        // junta del radomo
  lathe([[r, -0.5 * L], [r, 0.36 * L], [r * 0.93, 0.44 * L], [r * 0.8, 0.5 * L]], mBody);
  // Anillos: ventana del buscador, juntas de paneles, banda amarilla (cabeza de guerra) y marrón (motor)
  band(-0.49 * L, 0.025 * L, D(0x14181c));
  for (const z of [-0.3, -0.06, 0.16]) band(z * L, 0.008 * L, D(0x2a2e33));
  if (!k.bands) { band(-0.4 * L, 0.03 * L, D(0xd8b030)); band(0.27 * L, 0.025 * L, D(0x8a5a2a)); }
  // Conducto de cables por el lomo y orejetas de suelta
  if (k.seg !== 4) {
    const rw = new THREE.Mesh(new THREE.BoxGeometry(r * 0.22, r * 0.12, 0.72 * L), mFin); rw.position.set(0, r * 1.02, -0.06 * L); g.add(rw);
    for (const z of [-0.18, 0.14]) { const lug = new THREE.Mesh(new THREE.BoxGeometry(r * 0.18, r * 0.22, r * 0.3), mMetal); lug.position.set(0, r * 1.12, z * L); g.add(lug); }
  }
  // Toma de aire ventral del turborreactor de crucero
  if (!k.wave && !k.prop && !k.rings && !k.bands) {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(r * 0.9, r * 0.42, 0.22 * L), mFin); sc.position.set(0, -r * 1.02, 0.06 * L); g.add(sc);
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.7, r * 0.28), basic(0x050607)); mouth.position.set(0, -r * 1.02, -0.05 * L - 0.01); mouth.rotation.y = Math.PI; g.add(mouth);
  }
  // Superficies en delta recortada (perfil real extruido): raíz → punta, borde de ataque en flecha
  const finGeo = (root, tip, span, th) => {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(root, 0); s.lineTo(root, span); s.lineTo(root - tip, span); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); geo.translate(0, 0, -th / 2); geo.rotateY(-Math.PI / 2);
    return geo;
  };
  const cross = k.seg === 4 ? 0 : Math.PI / 4;
  const ring4 = (geo, z, mat) => {
    for (let i = 0; i < 4; i++) {
      const piv = new THREE.Group(); piv.rotation.z = i * Math.PI / 2 + cross;
      const f = new THREE.Mesh(geo, mat); f.position.set(0, r * 0.94, z); piv.add(f); g.add(piv);
    }
  };
  const th = Math.max(0.05, r * 0.1);
  ring4(finGeo(0.2 * L, 0.07 * L, r * 1.55 * k.fins, th), 0.29 * L, mFin);                    // timones de cola
  if (!k.wave && !k.prop) ring4(finGeo(0.24 * L, 0.06 * L, r * 1.15 * k.fins, th * 0.8), -0.08 * L, mFin);   // alas medias
  if (k.canards) ring4(finGeo(0.08 * L, 0.03 * L, r * 0.75, th * 0.7), -0.38 * L, mFin);
  // Tobera: cono divergente abierto, garganta oscura
  const nz = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.56, 0.06 * L, seg, 1, true), M(0x2c2f33, { side: THREE.DoubleSide }));
  nz.rotation.x = Math.PI / 2; nz.position.z = 0.5 * L + 0.02 * L; g.add(nz);
  const throat = new THREE.Mesh(new THREE.CircleGeometry(r * 0.55, seg), mDark); throat.position.z = 0.5 * L - 0.005 * L; g.add(throat);
  if (k.bands) for (const z of [-L * 0.22, L * 0.12]) {          // franjas de advertencia del ATÓMICO
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, L * 0.07, seg), mFin); b.rotation.x = Math.PI / 2; b.position.z = z; g.add(b);
  }
  if (k.wave) {                                                   // HIPERSÓNICO: planeador de cuña con quillas afiladas
    const ch = new THREE.Mesh(new THREE.BoxGeometry(r * 4.2, 0.06, L * 0.75), mFin); ch.position.set(0, -r * 0.35, L * 0.08); g.add(ch);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(r * 1.6, r * 0.6, L * 0.45), mFin); intake.position.set(0, -r * 0.9, L * 0.1); g.add(intake);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.5, L * 0.14, 4), mNose); tip.rotation.x = -Math.PI / 2; tip.position.z = -(L / 2 + L * 0.34); g.add(tip);
  }
  if (k.tv) {                                                     // TELEDIRIGIDO: cúpula de la cámara TV y antena de enlace
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.75, 1), basic(0x6fc8ff, { transparent: true, opacity: 0.85 }));
    dome.position.z = -(L / 2 + L * 0.27); g.add(dome);
    const ant = new THREE.Mesh(new THREE.BoxGeometry(0.05, r * 1.6, 0.3), mFin); ant.position.set(0, r * 1.5, L * 0.18); ant.rotation.x = -0.4; g.add(ant);
  }
  if (k.pods) for (const s of [-1, 1]) {                         // ENJAMBRE: contenedores laterales con 2 minimisiles cada uno
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.42, L * 0.5, 6), mFin); pod.rotation.x = Math.PI / 2; pod.position.set(s * r * 1.25, 0, -L * 0.05); g.add(pod);
    for (const z of [-0.08, 0.08]) { const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, L * 0.1, 5), mNose); tip.rotation.x = -Math.PI / 2; tip.position.set(s * r * 1.25 + z * r * 2, 0, -L * 0.32); g.add(tip); }
  }
  if (k.laser) {                                                 // HALCÓN: torreta del designador láser
    const tur = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.55, 0), mFin); tur.position.set(0, -r * 0.9, -L * 0.25); g.add(tur);
    const lens = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.22, 0), basic(0xff2a10, { fog: false })); lens.position.set(0, -r * 1.15, -L * 0.3); g.add(lens);
  }
  if (k.prop) {                                                  // TORPEDO: hélice carenada
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, r * 0.12, 4, 10), mFin); ring.position.z = L * 0.42; g.add(ring);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, r * 1.8, r * 0.3), mNose); b.rotation.z = i * 2.09; b.position.z = L * 0.42; g.add(b); }
  }
  if (k.rings) for (const z of [-0.2, 0, 0.2]) {                 // SALTO: anillos del motor de fase
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.25, r * 0.07, 4, 12), basic(0x7fe8ff, { fog: false })); ring.position.z = L * z; g.add(ring);
  }
  if (k.mirv) for (const s of [-1, 1]) {                         // DIVISOR: dos cabezas extra junto a la ojiva
    const w = new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, L * 0.22, 6), mNose); w.name = 'mirv'; w.rotation.x = -Math.PI / 2; w.position.set(s * r * 0.95, 0, -L * 0.42); g.add(w);
  }
  const flame = new THREE.Group(); flame.rotation.x = Math.PI / 2; flame.position.z = L / 2 + 0.05 * L; g.add(flame);
  const fcone = (rad, len, col, op) => {
    const geo = new THREE.ConeGeometry(rad, len, 8, 1, true); geo.rotateX(Math.PI); geo.translate(0, len / 2, 0);
    const m = new THREE.Mesh(geo, basic(col, { fog: false, transparent: op < 1, opacity: op, depthWrite: false, side: THREE.DoubleSide })); flame.add(m); return m;
  };
  fcone(r * 0.72, L * 0.62, 0xff6a20, 0.4);                              // envoltura
  fcone(r * 0.55, L * 0.42, 0xffa838, 0.85);                             // llama
  fcone(r * 0.36, L * 0.2, 0xfff4d8, 1);                                 // núcleo al rojo blanco
  for (let i = 0; i < 3; i++) {                                          // diamantes de choque
    const d = new THREE.Mesh(new THREE.OctahedronGeometry(r * (0.26 - i * 0.05), 0), basic(0xfff0b0, { fog: false, transparent: true, opacity: 0.75 - i * 0.18, depthWrite: false }));
    d.scale.set(1, 1.6, 1); d.position.y = L * (0.12 + i * 0.11); flame.add(d);
  }
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.75, 0), basic(0xfff4c0, { fog: false }));
  core.position.z = L / 2 + 0.1; g.add(core);
  // Resplandor de la tobera (billboard aditivo) que ilumina el aire alrededor del chorro
  const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex('glow'), color: 0xffb060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  glowS.position.z = L / 2 + r * 0.8; glowS.scale.setScalar(r * 7); g.add(glowS);
  const cones = flame.children.slice(0, 3);
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(L * 0.7, 1),
    new THREE.MeshBasicMaterial({ color: 0x66ccff, wireframe: true, transparent: true, opacity: 0.75, fog: false }));
  shield.scale.set(0.62, 0.62, 1); shield.visible = false; g.add(shield);
  g.userData = { flame, core, shield, mats, glowS, cones, diamonds: flame.children.slice(3), r };
  return g;
}

// Llama viva: cada capa tiembla por separado, los diamantes de choque laten y el resplandor parpadea
function rocketFlicker(ud, surge = 1, hot = false) {
  if (!ud.cones) return;
  const t = performance.now() / 1000;
  ud.cones.forEach((c, i) => {
    const w = 1 + (Math.random() - 0.5) * (0.25 - i * 0.05) + Math.sin(t * (37 + i * 11)) * 0.06;
    c.scale.set(w, 0.8 + Math.random() * 0.45 + Math.sin(t * (23 + i * 7)) * 0.08, w);
  });
  ud.diamonds.forEach((d, i) => { d.visible = Math.random() < 0.85; d.material.opacity = (0.75 - i * 0.18) * (0.6 + Math.random() * 0.4); });
  const g = (hot ? 1.35 : 1) * Math.min(2.4, surge) * (0.85 + Math.random() * 0.3);
  ud.glowS.scale.setScalar(ud.r * 7 * g); ud.glowS.material.opacity = 0.55 + Math.random() * 0.25;
  ud.glowS.visible = ud.flame.visible;
}
const abMax = () => MT.ab.charges + (own('recarga') && !MT.nuke ? 1 : 0);
const mtFlares = () => MT.flares + (own('senuelos') ? 3 : 0);
function applyMissileType(mi = settings.missile) {
  MT = MISSILES[mi] || MISSILES[0];
  if (!missileOwned(MT)) MT = MISSILES[0];
  // Mejoras de sistemas compradas en la tienda
  const sp = own('turbina') ? 1.08 : 1, tn = own('aletas') ? 1.12 : 1;
  FUEL = MT.fuel * (own('deposito') ? 1.25 : 1); BASE_SPEED = MT.speed * sp; BOOST_SPEED = MT.boost * sp;
  MAX_YAW = 1.25 * MT.turn * tn; MAX_PITCH = 1.05 * MT.turn * tn;
  AB.charges = abMax(); AB.active = 0; AB.cd = 0;
  if (missileModel) scene.remove(missileModel);
  missileModel = buildMissileModel(MT);
  missileModel.visible = false;
  scene.add(missileModel);
}

// Detonación nuclear manual: hay que mantener E (o el botón central) NUKE_HOLD segundos seguidos
const NUKE_HOLD = 5;
let nukeHold = 0, midDown = false;
function updateNukeHold(rdt) {
  const holding = MT.nuke && state === 'play' && P.alive && (keys.KeyE || midDown);
  if (holding) {
    if (nukeHold === 0) { Sfx.nukeCharge(NUKE_HOLD); msg('MANTÉN [E] PARA DETONAR', COL.R, 1.5); }
    nukeHold += rdt;
    P.shake = Math.max(P.shake, 0.08 + 0.5 * (nukeHold / NUKE_HOLD) ** 2);
    if (nukeHold >= NUKE_HOLD) { nukeHold = 0; Sfx.nukeChargeStop(0.01); detonateMissile(P.pos); }
  } else if (nukeHold > 0) {
    const was = nukeHold; nukeHold = 0; Sfx.nukeChargeStop(0.12);
    if (state === 'play' && P.alive && was > 0.25) { msg('DETONACIÓN CANCELADA', COL.G, 1.5); Sfx.beep(220, 0.18, 'square', 0.07); }
  }
}
function useAbility() {
  if (state !== 'play' || !P.alive) return;
  if (MT.nuke) return;                       // la ojiva se arma manteniendo E (updateNukeHold)
  if (AB.active > 0 || AB.cd > 0 || AB.charges <= 0) { Sfx.beep(170, 0.14, 'square', 0.08); return; }
  AB.charges--; AB.active = MT.ab.dur;
  Sfx.ability(MT.id);
  msg(`${MT.ab.name} ACTIVADO`, COL.A, 2);
  if (MT.id === 'espectro') {
    let n = 0;
    for (const m of interceptors) if (m.target === 'P') { m.target = null; n++; }
    if (n) msg(n > 1 ? `${n} INTERCEPTORES SIN BLANCO` : 'INTERCEPTOR SIN BLANCO', COL.G, 2);
  }
  if (MT.id === 'lanza') { P.shake = Math.min(1.2, P.shake + 0.7); fovPunch = 14; }
  if (MT.id === 'hiper') { P.shake = Math.min(1.6, P.shake + 1.1); fovPunch = 24; whiteFlash = Math.max(whiteFlash, 0.25); sonicBoom(); }
  if (MT.id === 'enjambre') launchSalvo();
  if (MT.id === 'halcon') {
    const ok = target && !target.dead;
    if (ok) callSupport('prec', true); else msg('SIN BLANCO PARA EL DESIGNADOR', COL.R, 2);
  }
  if (MT.id === 'torpedo') { P.submerge = 0; msg('INMERSIÓN · INVISIBLE AL RADAR Y A LOS CIWS', CYAN_HUD, 2); splash(P.pos.clone().setY(0.5), 1.2); }
  if (MT.id === 'salto') quantumJump();
  if (MT.id === 'divisor') launchMirv();
  if (MT.id === 'tele') msg(target && !target.dead ? `CÁMARA TV FIJADA EN ${target.name}` : 'SIN BLANCO PARA LA CÁMARA TV', COL.G, 2);
}

function updateAbility(rdt) {
  updateNukeHold(rdt);
  if (AB.active > 0) {
    AB.active -= rdt;
    if (AB.active <= 0) {
      AB.active = 0; AB.cd = MT.ab.cd;
      if (state === 'play') { msg(`${MT.ab.name} AGOTADO`, COL.G, 1.5); Sfx.abilityEnd(MT.id); }
    }
  } else if (AB.cd > 0) AB.cd = Math.max(0, AB.cd - rdt);
  const on = AB.active > 0 && state === 'play' && P.alive;
  P.overdrive = (on && (MT.id === 'lanza' || MT.id === 'hiper')) || PU.turbo > 0;
  P.tv = on && MT.id === 'tele';
  const sub = on && MT.id === 'torpedo';
  if (P.submerged && !sub && state === 'play') { P.surfaceT = 1.3; splash(P.pos.clone().setY(0.5), 1.4); Sfx.splash(); }
  P.submerged = sub;
  P.cloaked = on && MT.id === 'espectro';
  P.shielded = (on && MT.id === 'martillo') || PU.shield > 0;
  timeScale = state === 'intro' ? introTimeScale() : TACX.cine ? tacTimeScale() : on && MT.id === 'aguja' ? 0.3 : 1;
  P.shieldHit = Math.max(0, P.shieldHit - rdt * 3);
}

function updateMissileModel(dt) {
  if (!missileModel) return;
  igniteT += dt;
  if (impCine && impCine.t < IC.HIT) {                 // cinemática de impacto: el misil llega al casco a cámara lenta
    missileModel.visible = true; missileModel.position.copy(_icM); missileModel.rotation.set(P.pitch, P.yaw, P.roll, 'YXZ');
    const ud = missileModel.userData;
    ud.flame.visible = ud.core.visible = true; ud.shield.visible = false; ud.flame.scale.set(1.1, 1.3 + Math.random() * 0.4, 1.1);
    ud.core.scale.setScalar(1); ud.core.material.color.setHex(0xfff4c0);
    for (const m of ud.mats) m.opacity = 1;
    rocketFlicker(ud, 1.3, true);
    return;
  }
  const show = P.alive && ((state === 'intro' && introT >= IT.SPLIT && (settings.third || introT < INTRO_END - 0.35)) ||
    ((state === 'play' || state === 'paused') && (settings.third || TACX.cine || (camTrans && (camTrans.mode === 'switch' ? camTrans.e > 0.06 : camTrans.toThird ? camTrans.k > 0.1 : camTrans.k < 0.85)))));
  missileModel.visible = show;
  if (!show) return;
  missileModel.position.copy(P.pos);
  missileModel.rotation.set(P.pitch, P.yaw, P.roll + P.spin, 'YXZ');
  const ud = missileModel.userData;
  const lit = state !== 'intro' || ignited;
  ud.flame.visible = lit && !P.cloaked; ud.core.visible = lit && !P.cloaked;
  if (!lit && spoolK > 0) {                // precalentamiento: el núcleo pasa del rojo al blanco y la llama tose
    ud.core.visible = true; ud.core.scale.setScalar(0.25 + spoolK * 1.1 + Math.random() * 0.15 * spoolK);
    ud.core.material.color.setHex(spoolK < 0.4 ? 0xff5020 : spoolK < 0.8 ? 0xffb040 : 0xfff4c0);
    ud.flame.visible = spoolK > 0.45 && Math.random() < 0.3 + spoolK * 0.6;
    ud.flame.scale.set(0.6, spoolK * 0.7 * (0.5 + Math.random()), 1);
    return;
  }
  ud.core.scale.setScalar(1); ud.core.material.color.setHex(0xfff4c0);
  const surge = igniteT < 1.4 ? 1 + 2.6 * (1 - igniteT / 1.4) ** 2 : 1;      // llamarada de la ignición
  ud.flame.scale.set(surge > 1 ? 1 + (surge - 1) * 0.5 : 1, (P.overdrive ? 2.2 : P.boost ? 1.5 : 1) * surge * (0.75 + Math.random() * 0.5), 1);
  rocketFlicker(ud, surge, P.boost || P.overdrive);
  ud.shield.visible = P.shielded;
  if (P.shielded) { ud.shield.rotation.z += dt * 3; ud.shield.material.opacity = 0.5 + P.shieldHit * 0.5; }
  const op = P.cloaked ? 0.15 + Math.random() * 0.12 : 1;
  for (const m of ud.mats) m.opacity = op;
}

// Estelas de velocidad: segmentos fijos en el mundo que pasan junto a la cámara, más largos cuanto más rápido vas
const STREAK_N = 80;
const streakGeo = new THREE.BufferGeometry();
streakGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STREAK_N * 6), 3));
const streakMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, fog: false, depthWrite: false });
const streaks = new THREE.LineSegments(streakGeo, streakMat);
streaks.frustumCulled = false; streaks.visible = false; scene.add(streaks);
const streakPts = Array.from({ length: STREAK_N }, () => new V3(1e9, 0, 0));
const _sf = new V3(), _sr = new V3(), _su = new V3();
function placeStreak(p, cp, fwd, near) {
  _sr.crossVectors(fwd, UPV); if (_sr.lengthSq() < 1e-4) _sr.set(1, 0, 0); _sr.normalize();
  _su.crossVectors(_sr, fwd).normalize();
  // Deja libre un cono central para no cruzar la retícula
  const d = near ? rand(4, 150) : rand(110, 160), a = Math.random() * Math.PI * 2, r = rand(Math.max(7, d * 0.2), Math.max(46, d * 0.5));
  p.copy(cp).addScaledVector(fwd, d).addScaledVector(_sr, Math.cos(a) * r).addScaledVector(_su, Math.sin(a) * r);
}
function updateStreaks() {
  const fast = (state === 'play' && P.alive && !P.cloaked) || (state === 'intro' && ignited);
  const k = fast ? clamp((P.speed - 140) / 260, 0, 1) + (P.overdrive ? 0.4 : 0) : 0;
  streaks.visible = k > 0.03;
  if (!streaks.visible) return;
  const cp = camera.position, v = P.vel, sl = v.length() || 1;
  _sf.copy(v).divideScalar(sl);
  const len = 0.05 + k * 0.06;              // segundos de recorrido que abarca cada estela
  const arr = streakGeo.attributes.position.array;
  for (let i = 0; i < STREAK_N; i++) {
    const p = streakPts[i];
    const rel = _e1.subVectors(p, cp), along = rel.dot(_sf);
    if (along < -8 || along > 170 || rel.lengthSq() > 180 * 180) placeStreak(p, cp, _sf, p.x > 1e8);
    arr[i * 6] = p.x; arr[i * 6 + 1] = p.y; arr[i * 6 + 2] = p.z;
    arr[i * 6 + 3] = p.x - v.x * len; arr[i * 6 + 4] = Math.max(0.3, p.y - v.y * len); arr[i * 6 + 5] = p.z - v.z * len;
  }
  streakGeo.attributes.position.needsUpdate = true;
  streakMat.color.set(currentPal.specks);
  streakMat.opacity = Math.min(0.85, 0.12 + 0.5 * k) * (state === 'play' && !settings.third ? 0.6 : 1);
}

let trailT = 0;
function updateTrail(dt) {
  const flying = (state === 'play' && P.alive) || (state === 'intro' && ignited);
  if (!flying || P.cloaked || dt <= 0) { if (!impCine) trailOn = false; return; }
  rocketPlume(P.pos, P.fwd, P.vel, dt);
  trailT -= dt;
  if (trailT > 0) return;
  trailT = 0.03;
  // Vuelo rasante: el chorro levanta espuma del mar
  if (P.pos.y < 22) {
    const k = 1 - P.pos.y / 22;
    smoke.spawn(_e1.set(P.pos.x, 0.6, P.pos.z).addScaledVector(P.fwd, -6), _e2.set(rand(-6, 6), rand(4, 10) * k, rand(-6, 6)), rand(0.8, 1.4), 1.5, 5 + 6 * k, 0xffffff, 0xcfdde4, 1.5, 4).near = 12 * 12;
  }
}
// Penacho del cohete: fuego pegado a la tobera que se apaga en un humo denso, continuo y persistente.
// Se siembra a lo largo del tramo recorrido desde el último fotograma para que no queden huecos.
const trailLast = new V3(); let trailOn = false;
function rocketPlume(pos, fwd, vel, dt, k = 1) {
  const r = MT.look.r, back = MT.look.len / 2 + r * 0.6;
  const tail = _e1.copy(pos).addScaledVector(fwd, -back);
  if (!trailOn) { trailLast.copy(tail); trailOn = true; }
  const seg = _e3.copy(tail).sub(trailLast), L = seg.length(), step = Math.max(1.2, r * 3);
  const n = Math.min(14, Math.floor(L / step));
  for (let i = 1; i <= n; i++) {
    const at = _e2.copy(trailLast).addScaledVector(seg, (i * step) / L);
    const age = (n - i) / Math.max(1, n) * dt;            // los primeros del tramo ya han vivido un poco
    const sp = softFx.spawn(at, _cp4.set(rand(-1.6, 1.6), rand(-0.8, 2), rand(-1.6, 1.6)).addScaledVector(vel, 0.03), rand(3.2, 5) * k,
      r * 3.6, r * rand(14, 22), 0xfff1de, 0xa7a5a1, 0.62, 0, 0.5, -0.9);
    sp.life = age; sp.near = 9; sp.ck = 2.2;
  }
  if (n) trailLast.addScaledVector(seg, (n * step) / L);
  // Fuego del chorro: llamaradas cortas detrás de la tobera que se enfrían de blanco a rojo
  for (let i = 0; i < 2; i++) {
    const f = glowFx.spawn(_e2.copy(tail).addScaledVector(fwd, -rand(0, r * 4)), _cp4.copy(vel).multiplyScalar(0.55).addScaledVector(fwd, -rand(8, 22)),
      rand(0.06, 0.13), r * rand(3, 4.5), r * 1.4, 0xfff0c8, 0xff4a10, 0.85, 0, 0, 0);
    f.near = 3; f.ck = 1.4;
  }
}
const _cp4 = new V3();

// ---------------------------------------------------------------------
//  Animación de entrada: avión lanzador → suelta → ignición → control
// ---------------------------------------------------------------------
let plane = null, introT = 0, ignited = false, introVy = 0, released = false;
const introCam0 = new V3(), introCamV = new V3();
let spoolK = 0, spoolT = 0;
let canister = null, igniteT = 9, fovPunch = 0, whiteFlash = 0, introCockpit = true, launchPressed = false, holdT = 0, armBeepT = 0;
const pylon = new V3();
// Guion de la intro (segundos reales): cabina → botón → suelta → carcasa en cámara lenta → ignición → persecución
const IT = { COVER: 1.05, PRESS: 1.7, RELEASE: 2.15, DROP: 2.4, SPLIT: 3.3, IGN: 5.5, CHASE: 6.15, END: 7.3 };
const INTRO_END = IT.END;
const EYE = new V3(0, 1.38, -6.55);

function buildPlane(col = 0x8a96a3, emi = 0x1a1e24, tail = null) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const m = lam(col, { side: THREE.DoubleSide, emissive: emi }), dk = lam(0x4a535c, { side: THREE.DoubleSide });
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.8, 17, 6), m); fus.rotation.x = Math.PI / 2; g.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.2, 5, 6), m); nose.rotation.x = -Math.PI / 2; nose.position.z = -11; g.add(nose);
  const can = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), basic(0x16222c)); can.scale.set(0.8, 0.55, 2.2); can.position.set(0, 1.0, -7); g.add(can);
  const ws = new THREE.Shape(); ws.moveTo(0, -3); ws.lineTo(11, 3.5); ws.lineTo(11, 5.5); ws.lineTo(0, 4.5); ws.closePath();
  const wg = new THREE.ExtrudeGeometry(ws, { depth: 0.35, bevelEnabled: false }); wg.rotateX(Math.PI / 2);
  const wr = new THREE.Mesh(wg, m); wr.position.set(0.8, -0.2, 0); g.add(wr);
  const wl = new THREE.Mesh(wg, m); wl.scale.x = -1; wl.position.set(-0.8, -0.2, 0); g.add(wl);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(4.5, 0); fs.lineTo(5.5, 4.5); fs.lineTo(3.5, 4.5); fs.closePath();
  const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.3, bevelEnabled: false }); fg.rotateY(-Math.PI / 2);
  const fin = new THREE.Mesh(fg, tail ? lam(tail, { side: THREE.DoubleSide }) : dk); fin.position.set(0.15, 0.8, 3.5); g.add(fin);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 2.5), dk); stab.position.set(0, 0, 7.4); g.add(stab);
  for (const sx of [-0.5, 0.5]) {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 6), basic(0xffa040, { fog: false }));
    e.rotation.x = Math.PI / 2; e.position.set(sx, 0, 8.6); g.add(e);
  }
  const py = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 2.2), dk); py.position.set(4, -0.85, 1.6); g.add(py);
  const lr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), basic(0xff2a2a, { fog: false })); lr.position.set(-11.8, -0.3, 4.6); g.add(lr);
  const lg = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), basic(0x2aff5a, { fog: false })); lg.position.set(11.8, -0.3, 4.6); g.add(lg);
  g.userData.canopy = can;
  return g;
}

// ---- Cabina del avión lanzador: panel, pantallas, botón con tapa de seguridad y la mano del piloto ----
function buildCockpit() {
  const g = new THREE.Group(); g.position.copy(EYE);
  const dk = lam(0x262b30, { emissive: 0x0d1013 }), gr = lam(0x3c434a, { emissive: 0x111418 }), glove = lam(0x4a4f38, { emissive: 0x101208 });
  const mid = lam(0x50585f, { emissive: 0x15181b });
  const add = (geo, mat, x, y, z, rx = 0, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; parent.add(m); return m; };
  const panel = add(new THREE.BoxGeometry(1.12, 0.44, 0.08), gr, 0, -0.37, -0.8, -0.3);
  add(new THREE.BoxGeometry(1.18, 0.05, 0.34), dk, 0, -0.13, -0.76);                           // visera
  add(new THREE.BoxGeometry(0.34, 0.12, 0.62), dk, 0.5, -0.62, -0.36);                         // consolas laterales
  add(new THREE.BoxGeometry(0.34, 0.12, 0.62), dk, -0.5, -0.62, -0.36);
  add(new THREE.CylinderGeometry(0.018, 0.025, 0.32, 5), dk, 0, -0.66, -0.42, 0.25);           // palanca
  add(new THREE.BoxGeometry(0.05, 0.03, 0.05), basic(0xb02018), 0, -0.5, -0.47, 0.25);          // gatillo de la palanca
  const thr = add(new THREE.BoxGeometry(0.06, 0.1, 0.08), mid, -0.44, -0.51, -0.36);           // mando de gases
  thr.rotation.x = -0.3;
  // Arco de la cubierta
  for (const s of [-1, 1]) {
    const p = add(new THREE.BoxGeometry(0.035, 0.62, 0.035), dk, s * 0.43, 0.06, -0.86); p.rotation.z = s * 0.38;
    add(new THREE.BoxGeometry(0.04, 0.05, 1.5), dk, s * 0.56, -0.2, -0.3);
  }
  add(new THREE.BoxGeometry(0.62, 0.035, 0.035), dk, 0, 0.34, -0.8);
  // Bañera de la cabina: suelo, laterales y frontal bajo el panel (sustituyen al fuselaje, que se oculta en este plano)
  const tub = lam(0x1c2024, { emissive: 0x08090b, side: THREE.DoubleSide });
  add(new THREE.BoxGeometry(1.3, 0.04, 1.3), tub, 0, -0.78, -0.4);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.62, 1.3), tub, s * 0.66, -0.48, -0.4);
  add(new THREE.BoxGeometry(1.3, 0.5, 0.04), tub, 0, -0.56, -0.98);
  add(new THREE.BoxGeometry(0.03, 0.03, 1.2), dk, 0, 0.42, -0.2);
  // Pantallas multifunción (texturas dibujadas cada frame)
  const canvasTex = (w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tx = new THREE.CanvasTexture(c); tx.magFilter = THREE.NearestFilter; tx.minFilter = THREE.NearestFilter;
    return { c, ctx: c.getContext('2d'), tx };
  };
  const mfd = [-0.34, 0, 0.34].map((x) => {
    const o = canvasTex(96, 80);
    add(new THREE.PlaneGeometry(0.22, 0.18), new THREE.MeshBasicMaterial({ map: o.tx, fog: false }), x, 0.06, 0.042, 0, panel);
    // Botones del bisel de cada pantalla
    for (let k = 0; k < 4; k++) {
      add(new THREE.BoxGeometry(0.022, 0.014, 0.01), dk, x - 0.075 + k * 0.05, -0.04, 0.043, 0, panel);
      add(new THREE.BoxGeometry(0.022, 0.014, 0.01), dk, x - 0.075 + k * 0.05, 0.165, 0.043, 0, panel);
    }
    return o;
  });
  // Reloj de misión (dígitos rojos)
  const clock = canvasTex(64, 16);
  add(new THREE.PlaneGeometry(0.15, 0.038), new THREE.MeshBasicMaterial({ map: clock.tx, fog: false }), -0.17, -0.175, 0.042, 0, panel);
  // Visor de la cabeza (HUD): cristal verde semitransparente sobre la visera
  const hud = canvasTex(128, 96);
  add(new THREE.PlaneGeometry(0.26, 0.195), new THREE.MeshBasicMaterial({ map: hud.tx, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 0.005, -0.73, -0.12);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.012, 0.1, 0.012), dk, s * 0.13, -0.07, -0.74);

  // ---- Luces: cada una con su color y su forma de parpadear ----
  // modos: on · blink · flicker · arm (se enciende al armar) · fire (destella tras pulsar) · chase (barrido) · caution · warning
  const blinkers = [];
  const lamp = (geo, x, y, z, on, mode, rate = 2, parent = panel, rx = 0) => {
    const m = add(geo, basic(on, { fog: false }), x, y, z, rx, parent);
    blinkers.push({ m, on: new THREE.Color(on), off: new THREE.Color(on).multiplyScalar(0.16), mode, rate, ph: Math.random() * 10, i: blinkers.length });
    return m;
  };
  const LG = new THREE.BoxGeometry(0.034, 0.024, 0.008), SG = new THREE.BoxGeometry(0.016, 0.016, 0.008);
  const PAL = [0x30ff60, 0x30ff60, 0xffb020, 0x30ff60, 0xff3020, 0x60c0ff];
  // Paneles de avisos entre las pantallas
  for (const sx of [-1, 1]) for (let col = 0; col < 2; col++) for (let row = 0; row < 5; row++) {
    const c = PAL[(row * 2 + col + (sx > 0 ? 3 : 0)) % PAL.length];
    const mode = c === 0xff3020 ? 'fire' : c === 0xffb020 ? 'arm' : row === 4 ? 'chase' : Math.random() < 0.3 ? 'flicker' : Math.random() < 0.4 ? 'blink' : 'on';
    lamp(LG, sx * (0.145 + col * 0.05), 0.14 - row * 0.04, 0.044, c, mode, rand(1, 4));
  }
  // Luces de la parte alta del panel
  [-0.48, -0.42, 0.42, 0.48].forEach((x, i) => lamp(new THREE.BoxGeometry(0.035, 0.025, 0.01), x, 0.17, 0.042, i % 2 ? 0xffb020 : 0x30ff60, i % 2 ? 'arm' : 'blink', 1.5));
  // Fila de interruptores con su LED
  for (let k = 0; k < 7; k++) {
    const x = -0.5 + k * 0.06;
    add(new THREE.BoxGeometry(0.03, 0.03, 0.012), dk, x, -0.125, 0.045, 0, panel);
    const lev = add(new THREE.CylinderGeometry(0.005, 0.006, 0.035, 4), lam(0xc8c8c8), x, -0.115, 0.06, 0, panel);
    lev.rotation.x = k % 3 === 0 ? -0.6 : 0.6;
    lamp(SG, x, -0.085, 0.044, k < 5 ? 0x30ff60 : 0xffb020, k < 5 ? (k % 2 ? 'on' : 'chase') : 'arm', 3);
  }
  // Avisos maestros sobre la visera: PRECAUCIÓN (ámbar) y ALERTA (rojo)
  const MCG = new THREE.BoxGeometry(0.075, 0.022, 0.045);
  lamp(MCG, -0.4, -0.098, -0.64, 0xffb020, 'caution', 3, g);
  lamp(MCG, 0.4, -0.098, -0.64, 0xff2010, 'warning', 5, g);
  // Consolas laterales: LEDs y mandos giratorios
  for (const sx of [-1, 1]) {
    for (let r = 0; r < 3; r++) for (let k = 0; k < (sx < 0 ? 4 : 3); k++) {
      lamp(SG, sx * (0.42 + k * 0.045), -0.555, -0.58 + r * 0.06, [0x30ff60, 0xffb020, 0x60c0ff][(r + k) % 3], (r + k) % 3 === 1 ? 'arm' : (r * k) % 2 ? 'blink' : 'flicker', rand(1.5, 5), g, -Math.PI / 2);
    }
    for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(0.018, 0.02, 0.02, 7), mid, sx * (0.44 + k * 0.05), -0.55, -0.36);
  }
  // Luz estroboscópica roja en el arco de la cubierta
  lamp(new THREE.IcosahedronGeometry(0.014, 0), 0, 0.31, -0.79, 0xff2010, 'warning', 4, g);

  // Botón de lanzamiento con tapa de seguridad amarilla
  add(new THREE.BoxGeometry(0.17, 0.12, 0.03), dk, 0.3, -0.13, 0.05, 0, panel);
  const button = add(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 8), basic(0xe02818), 0.3, -0.13, 0.075, Math.PI / 2, panel);
  const ring = add(new THREE.TorusGeometry(0.034, 0.006, 4, 10), basic(0xd8b030), 0.3, -0.13, 0.066, 0, panel);
  const cover = new THREE.Group(); cover.position.set(0.3, -0.085, 0.1); panel.add(cover);
  add(new THREE.BoxGeometry(0.075, 0.08, 0.012), basic(0xe0b828), 0, -0.04, 0, 0, cover);
  add(new THREE.BoxGeometry(0.077, 0.012, 0.014), basic(0x151515), 0, -0.03, 0, 0, cover);
  add(new THREE.BoxGeometry(0.077, 0.012, 0.014), basic(0x151515), 0, -0.055, 0, 0, cover);
  panel.updateMatrix();
  const bpos = new V3(0.3, -0.13, 0.1).applyMatrix4(panel.matrix);
  const cpos = new V3(0.3, -0.17, 0.11).applyMatrix4(panel.matrix);
  // Mano enguantada (el origen es la punta del dedo)
  const hand = new THREE.Group(); g.add(hand);
  add(new THREE.BoxGeometry(0.022, 0.022, 0.075), glove, 0, 0, 0.037, 0, hand);
  add(new THREE.BoxGeometry(0.095, 0.04, 0.1), glove, 0.012, -0.012, 0.115, 0, hand);
  add(new THREE.BoxGeometry(0.03, 0.03, 0.06), glove, -0.045, -0.02, 0.1, 0, hand);
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.38, 6), glove, 0.03, -0.035, 0.34, Math.PI / 2, hand);
  hand.rotation.x = -0.45;
  const rest = new V3(0.45, -0.66, -0.2);
  const keys = [
    [0, rest], [0.7, rest], [IT.COVER, cpos.clone().add(new V3(0, -0.015, 0.03))],
    [IT.COVER + 0.25, cpos.clone().add(new V3(0, 0.09, 0.08))], [IT.PRESS - 0.2, bpos.clone().add(new V3(0, 0.005, 0.07))],
    [IT.PRESS, bpos.clone().add(new V3(0, 0, 0.012))], [IT.PRESS + 0.3, bpos.clone().add(new V3(0, 0, 0.012))],
    [IT.DROP, bpos.clone().add(new V3(0.08, -0.1, 0.14))],
  ];
  g.userData = { mfd, clock, hud, blinkers, button, ring, cover, hand, keys, bpos };
  return g;
}

function updateCockpit(t) {
  const ck = plane && plane.userData.cockpit;
  if (!ck) return;
  const inside = introCockpit && t < IT.RELEASE;
  ck.visible = inside; plane.userData.canopy.visible = !inside;
  if (plane.userData.hull) plane.userData.hull.visible = !inside;
  if (!inside) return;
  const u = ck.userData, now = performance.now() / 1000;
  // Mano: interpolación entre fotogramas clave
  let i = 0; while (i < u.keys.length - 2 && t > u.keys[i + 1][0]) i++;
  const [t0, p0] = u.keys[i], [t1, p1] = u.keys[i + 1];
  u.hand.position.lerpVectors(p0, p1, smooth(clamp((t - t0) / Math.max(1e-3, t1 - t0), 0, 1)));
  u.cover.rotation.x = -1.9 * smooth(clamp((t - IT.COVER) / 0.25, 0, 1));
  u.button.position.z = t >= IT.PRESS && t < IT.PRESS + 0.35 ? 0.062 : 0.075;
  const armed = t >= IT.COVER + 0.25, fired = t >= IT.PRESS;
  const bl = Math.floor(now * 6) % 2 === 0;
  // Encendido escalonado al empezar y parpadeos
  for (const b of u.blinkers) {
    let on;
    if (t < 0.08 + (b.i % 9) * 0.035) on = false;
    else switch (b.mode) {
      case 'on': on = true; break;
      case 'blink': on = Math.sin(now * b.rate * 3 + b.ph) > -0.2; break;
      case 'flicker': on = Math.random() > 0.08; break;
      case 'arm': on = armed && (fired ? bl : Math.sin(now * 5 + b.ph) > -0.6); break;
      case 'fire': on = fired ? Math.floor(now * 9 + b.ph) % 2 === 0 : Math.random() < 0.02; break;
      case 'chase': on = Math.floor(now * (fired ? 22 : 7) - b.i * 0.7) % 4 === 0; break;
      case 'caution': on = armed && !fired ? Math.floor(now * 3) % 2 === 0 : fired && t < IT.PRESS + 0.6; break;
      case 'warning': on = fired && Math.floor(now * 5) % 2 === 0; break;
    }
    b.m.material.color.copy(on ? b.on : b.off);
  }
  u.ring.material.color.setHex(armed && bl ? 0xff3020 : 0xd8b030);
  // Pantallas (con algún parpadeo de imagen)
  const [L, C, R] = u.mfd;
  const scr = (o, f) => {
    const x = o.ctx; x.fillStyle = '#031a08'; x.fillRect(0, 0, 96, 80); x.font = '9px monospace'; x.textBaseline = 'top'; f(x);
    if (Math.random() < (fired ? 0.25 : 0.04)) { x.fillStyle = 'rgba(160,255,150,0.35)'; x.fillRect(0, Math.random() * 80, 96, 2 + Math.random() * 6); }
    o.tx.needsUpdate = true;
  };
  scr(C, (x) => {
    x.fillStyle = '#7cff6b'; x.fillText('ARMA', 4, 3); x.fillText(MT.name, 4, 14);
    x.strokeStyle = '#7cff6b'; x.strokeRect(14, 30, 58, 10); x.beginPath(); x.moveTo(72, 30); x.lineTo(84, 35); x.lineTo(72, 40); x.stroke();
    x.fillRect(16, 32, fired ? 0 : 54, 6);
    const st = fired ? 'LANZAMIENTO' : armed ? 'LISTO' : 'SEGURO';
    if (fired) { x.fillStyle = bl ? '#ff3020' : '#031a08'; x.fillRect(2, 54, 92, 16); x.fillStyle = bl ? '#031a08' : '#ff3020'; }
    else x.fillStyle = armed ? (bl ? '#ffc640' : '#031a08') : '#7cff6b';
    x.fillText(st, 6, 58);
  });
  scr(L, (x) => {
    x.strokeStyle = '#3fa83a'; x.beginPath(); x.arc(48, 44, 32, 0, 7); x.stroke(); x.beginPath(); x.arc(48, 44, 16, 0, 7); x.stroke();
    const a = now * 3; x.strokeStyle = '#7cff6b'; x.beginPath(); x.moveTo(48, 44); x.lineTo(48 + Math.cos(a) * 32, 44 + Math.sin(a) * 32); x.stroke();
    x.fillStyle = '#ffc640'; x.fillRect(46, 14, 4, 4);
    x.fillStyle = Math.sin(now * 4) > 0 ? '#ff5040' : '#401010'; x.fillRect(62, 30, 3, 3); x.fillRect(30, 56, 3, 3);
    x.fillStyle = '#7cff6b'; x.fillText('RDR', 3, 3);
  });
  scr(R, (x) => {
    x.fillStyle = '#7cff6b'; x.fillText(`MISIL ${M.sortie}/${M.total}`, 4, 3); x.fillText(`OBJ ${fmtDist(LV.startDist)}`, 4, 15);
    x.fillText(settings.high ? 'ALTA COTA' : 'RASANTE', 4, 27); x.fillText('CARCASA OK', 4, 39);
    x.fillStyle = armed ? '#ffc640' : '#3fa83a'; x.fillText(armed ? 'MASTER ARM' : 'SAFE', 4, 56);
    for (let k = 0; k < 6; k++) { x.fillStyle = '#2f7a2a'; x.fillRect(70 + k * 4, 76 - (4 + ((now * 9 + k * 3) % 10)), 3, 4 + ((now * 9 + k * 3) % 10)); }
  });
  // Reloj de misión
  { const x = u.clock.ctx; x.fillStyle = '#100202'; x.fillRect(0, 0, 64, 16); x.fillStyle = '#ff3a20'; x.font = 'bold 12px monospace'; x.textBaseline = 'top';
    const s = fired ? (bl ? 'LNCH' : '----') : `00:${String(Math.floor(t * 10) % 100).padStart(2, '0')}.${Math.floor(now * 10) % 10}`;
    x.fillText(s, 4, 2); u.clock.tx.needsUpdate = true; }
  // Visor HUD
  { const x = u.hud.ctx; x.clearRect(0, 0, 128, 96); x.strokeStyle = x.fillStyle = '#5cff6a'; x.lineWidth = 1; x.font = '8px monospace'; x.textBaseline = 'middle';
    x.beginPath(); x.arc(64, 48, 6, 0, 7); x.stroke();
    for (const dy of [-24, 24]) { x.beginPath(); x.moveTo(30, 48 + dy); x.lineTo(54, 48 + dy); x.moveTo(74, 48 + dy); x.lineTo(98, 48 + dy); x.stroke(); }
    x.beginPath(); x.moveTo(14, 48); x.lineTo(50, 48); x.moveTo(78, 48); x.lineTo(114, 48); x.stroke();
    x.fillText('200', 6, 20); x.fillText(String(Math.round(plane.position.y)), 100, 20);
    x.textAlign = 'center';
    if (fired) { if (bl) x.fillText('LANZAMIENTO', 64, 82); } else if (armed) x.fillText(bl ? 'ARM' : '', 64, 82); else x.fillText('SAFE', 64, 82);
    x.textAlign = 'left'; u.hud.tx.needsUpdate = true; }
}

// ---- Carcasa con silueta de misil de crucero: dos mitades que se abren para liberar el misil ----
function buildCanister(mt) {
  const r = mt.look.r, rc = r * 1.25 + 0.3, len = mt.look.len * 1.3 + 1.5, nl = rc * 2.4;
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const opt = { side: THREE.DoubleSide };
  const body = lam(0x9aa1a6, Object.assign({ emissive: 0x181b1e }, opt)), dk = lam(0x2c3136, opt), nose = lam(0x5d646b, opt);
  const yel = decal(lam(0xd8b030, opt), 0.004), brown = decal(lam(0x7a4a24, opt), 0.004), seam = decal(lam(0x3d4348, opt), 0.004);
  // Perfil (radio, posición a lo largo): cola estrechada, cuerpo y ojiva
  const prof = [[rc * 0.55, -len / 2], [rc * 0.9, -len / 2 + rc * 0.5], [rc, -len / 2 + rc * 1.1], [rc, len / 2]];
  const noseProf = [];
  for (let i = 0; i <= 7; i++) { const f = i / 7; noseProf.push([Math.max(0.001, rc * (1 - f * f) ** 0.55), len / 2 + nl * f]); }
  // Lathe gira en torno a Y; lo tumbamos para que +Y apunte hacia delante (-Z)
  const lathe = (pts, phi, segs = 7) => {
    const geo = new THREE.LatheGeometry(pts.map(([rr, y]) => new THREE.Vector2(rr, y)), segs, phi, Math.PI);
    geo.rotateX(-Math.PI / 2); return geo;
  };
  const ringAt = (z, w, rr, phi) => { const c = new THREE.CylinderGeometry(rr, rr, w, 14, 1, true, phi, Math.PI); c.rotateX(Math.PI / 2); c.translate(0, 0, z); return c; };
  // Rótulo pintado en el costado
  const label = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 32;
    const x = c.getContext('2d'); x.fillStyle = '#1d2125'; x.font = 'bold 11px monospace'; x.textBaseline = 'top';
    x.fillText('MC-7 CRUCERO', 4, 3); x.font = '9px monospace'; x.fillText(`${mt.name} · CARGA VIVA`, 4, 18);
    const tx = new THREE.CanvasTexture(c); tx.magFilter = THREE.NearestFilter;
    return decal(new THREE.MeshLambertMaterial({ map: tx, transparent: true, side: THREE.DoubleSide, depthWrite: false }), 0.006);
  })();
  const halves = [];
  for (const s of [1, -1]) {
    // Cada mitad gira sobre una bisagra en la cola, como una concha que se abre
    const hinge = new THREE.Group(); hinge.position.z = len / 2; hinge.userData.side = s; g.add(hinge);
    const h = new THREE.Group(); h.position.z = -len / 2; hinge.add(h);
    const phi = s > 0 ? 0 : Math.PI;
    h.add(new THREE.Mesh(lathe(prof, phi), body));
    const tip = noseProf.slice(4);                                      // punta de la ojiva más oscura (radomo)
    h.add(new THREE.Mesh(lathe(noseProf.slice(0, 5), phi), body));
    h.add(new THREE.Mesh(lathe(tip, phi), nose));
    // Bandas: amarilla (cabeza de guerra), marrón (motor) y juntas entre secciones
    h.add(new THREE.Mesh(ringAt(-len * 0.3, 0.2, rc * 1.012, phi), yel));
    h.add(new THREE.Mesh(ringAt(len * 0.3, 0.16, rc * 1.012, phi), brown));
    for (const z of [-len * 0.05, len * 0.15, len * 0.42]) h.add(new THREE.Mesh(ringAt(z, 0.035, rc * 1.015, phi), seam));
    // Tobera de cola
    const noz = new THREE.CylinderGeometry(rc * 0.45, rc * 0.5, 0.25, 10, 1, true, phi, Math.PI); noz.rotateX(Math.PI / 2); noz.translate(0, 0, len / 2 + 0.1);
    h.add(new THREE.Mesh(noz, dk));
    // Ranura de las alas plegadas y toma de aire ventral
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, len * 0.34), dk); slot.position.set(s * rc * 0.98, -rc * 0.12, -len * 0.02); h.add(slot);
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(rc * 0.45, rc * 0.3, len * 0.2), body); scoop.position.set(s * rc * 0.23, -rc * 1.02, len * 0.2); h.add(scoop);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(rc * 0.4, rc * 0.22, 0.04), dk); mouth.position.set(s * rc * 0.23, -rc * 1.03, len * 0.1 - 0.02); h.add(mouth);
    // Aletas de cola en X (dos por mitad)
    const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(rc * 1.0, rc * 0.7); fs.lineTo(rc * 1.0, rc * 1.3); fs.lineTo(0, rc * 1.5); fs.closePath();
    const fgeo = new THREE.ExtrudeGeometry(fs, { depth: 0.04, bevelEnabled: false }); fgeo.rotateX(Math.PI / 2); fgeo.translate(rc * 0.85, 0, len / 2 - rc * 1.5);
    for (const a of s > 0 ? [Math.PI / 4, -Math.PI / 4] : [Math.PI * 0.75, -Math.PI * 0.75]) { const f = new THREE.Mesh(fgeo, dk); f.rotation.z = a; h.add(f); }
    // Rótulo
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(rc * 2.2, rc * 0.55), label);
    lab.position.set(s * rc * 1.02, rc * 0.3, -len * 0.15); lab.rotation.y = s * Math.PI / 2; h.add(lab);
    // Orejetas de enganche al soporte (en la mitad derecha)
    if (s > 0) for (const z of [-len * 0.12, len * 0.12]) { const lug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.2), dk); lug.position.set(0.04, rc + 0.05, z); h.add(lug); }
    halves.push(hinge);
  }
  g.userData = { halves, rc, len };
  return g;
}

function splitCanister() {
  const c = canister;
  if (!c) return;
  canister = null;
  c.updateMatrixWorld(true);
  const L = c.userData.len, rc = c.userData.rc;
  const q0 = c.quaternion.clone(), _q = new THREE.Quaternion(), _p = new V3();
  for (const h of c.userData.halves) {
    c.remove(h); scene.add(h);
    const s = h.userData.side;
    let vel = null, spin = null, back = 0;
    // Fase 1 (0,3 s): se abre sobre la bisagra de cola, pegada al misil · Fase 2: se suelta y cae dando vueltas
    fxObjs.push({ objs: [h], t: 0, update(dt) {
      const t = (this.t += dt);
      if (t < 0.3) {
        back += dt * (4 + t * 30);
        const a = -s * 1.05 * smooth(t / 0.3);
        _q.setFromAxisAngle(UPV, a);
        h.quaternion.copy(q0).multiply(_q);
        h.position.copy(P.pos).addScaledVector(P.fwd, -(L / 2 + back)).addScaledVector(UPV, t * 1.2);
        return true;
      }
      if (!vel) {
        const right = _p.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
        vel = P.vel.clone().multiplyScalar(0.93).addScaledVector(right, s * 11).add(new V3(0, 4, 0));
        spin = new V3(rand(-0.8, 0.8), s * rand(1.2, 2), -s * rand(2, 3.2));
      }
      vel.y -= 9.8 * dt; vel.multiplyScalar(1 - 0.35 * dt);
      h.position.addScaledVector(vel, dt);
      h.rotateX(spin.x * dt); h.rotateY(spin.y * dt); h.rotateZ(spin.z * dt);
      return t < 14 && h.position.y > -6;
    } });
  }
  scene.remove(c);
  // ---- Pernos explosivos a lo largo de las dos juntas (arriba y abajo) ----
  const base = _p.copy(P.vel);
  const right = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  for (let i = 0; i < 16; i++) {
    const along = lerp(-L / 2 - rc * 1.5, L / 2, i / 15);
    for (const sy of [-1, 1]) {
      const p = _e1.copy(P.pos).addScaledVector(P.fwd, along).addScaledVector(UPV, sy * rc);
      // Chispas
      for (let k = 0; k < 3; k++) {
        const v = _e2.copy(base).addScaledVector(UPV, sy * rand(3, 12)).addScaledVector(right, rand(-6, 6)).addScaledVector(P.fwd, rand(-3, 3));
        fire.spawn(p, v, rand(0.25, 0.7), rand(0.1, 0.22), 0.04, 0xffffff, 0xffb040, 0.5, 6).near = 0;
      }
      // Fogonazo de cada perno
      if (i % 2 === 0) fire.spawn(p, _e2.copy(base).addScaledVector(UPV, sy * 2), rand(0.18, 0.3), 0.3, rand(0.9, 1.5), 0xffffe0, 0xff6010, 2, 0).near = 0;
      // Humo de la junta
      if (i % 2 === 1) smoke.spawn(p, _e2.copy(base).multiplyScalar(0.96).addScaledVector(UPV, sy * rand(0.5, 2)), rand(1.2, 2.2), 0.25, rand(1, 1.8), 0xeeeeee, 0x8f8f8f, 1, -0.5).near = 0;
    }
  }
  // Fragmentos de las juntas y de los pernos
  for (let k = 0; k < 24; k++) {
    const sy = k % 2 ? 1 : -1;
    const p = _e1.copy(P.pos).addScaledVector(P.fwd, rand(-L / 2, L / 2)).addScaledVector(UPV, sy * rc);
    const v = _e2.copy(base).addScaledVector(UPV, sy * rand(4, 14)).addScaledVector(right, rand(-8, 8)).addScaledVector(P.fwd, rand(-4, 4));
    const col = Math.random() < 0.6 ? 0x3a4046 : 0x9aa1a6;
    debris.spawn(p, v, rand(1.5, 3), rand(0.06, 0.2), rand(0.06, 0.2), col, col, 0.3, 9.8, 8).near = 0;
  }
  // Destello central
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
  flash.position.copy(P.pos); scene.add(flash);
  flash.scale.set(rc * 1.4, rc * 1.4, L * 0.6);
  flash.quaternion.copy(q0);
  fxObjs.push({ objs: [flash], t: 0, update(dt) {
    const t = (this.t += dt);
    flash.position.addScaledVector(P.vel, dt);
    const k = 1 + t * 14; flash.scale.set(rc * 1.4 * k, rc * 1.4 * k, L * 0.6 * (1 + t * 3));
    flash.material.opacity = Math.max(0, 0.9 - t * 9);
    return t < 0.12;
  } });
  P.shake = Math.max(P.shake, 0.5); whiteFlash = Math.max(whiteFlash, 0.12);
  Sfx.split();
}

function updatePlane(dt) {
  if (!plane) return;
  const ud = plane.userData;
  updateBomberFx(dt);
  if (ud.parked) return;
  ud.t = state === 'intro' ? introT : ud.t + dt;
  if (ud.doors) {                       // bahía: se abre al pulsar el botón y se cierra tras la suelta
    const t = ud.t;
    setBomberDoors(t < IT.DROP + 0.9 ? smooth(clamp((t - IT.PRESS - 0.05) / 0.35, 0, 1)) : 1 - smooth(clamp((t - IT.DROP - 0.9) / 0.6, 0, 1)));
    ud.throttle = 0.45;
  }
  const k = Math.max(0, ud.t - (IT.DROP + 0.4));
  plane.rotation.y = ud.yaw0 - Math.min(0.5, k * 0.12);
  plane.rotation.x = Math.min(0.18, k * 0.06);
  plane.rotation.z = -Math.min(0.7, k * 0.35);
  _a.set(0, 0, -200).applyEuler(plane.rotation);
  plane.position.addScaledVector(_a, dt);
  if (ud.t > 25) { scene.remove(plane); plane = null; }
}

// Ignición: destello, onda de choque, chorro de fuego y un empujón brutal
function ignitionFx() {
  const tail = _b.copy(P.pos).addScaledVector(P.fwd, -(MT.look.len / 2 + 1));
  for (let i = 0; i < 46; i++) {
    const v = _e2.copy(P.fwd).multiplyScalar(-rand(25, 110)).add(randDir().multiplyScalar(rand(4, 22))).addScaledVector(P.vel, 0.6);
    fire.spawn(tail, v, rand(0.3, 0.8), 1.5, rand(4, 10), 0xffffff, 0xff5010, 2.5, 0).near = 7 * 7;
  }
  for (let i = 0; i < 30; i++) {
    const v = randDir().multiplyScalar(rand(4, 14)).addScaledVector(P.fwd, -rand(5, 25)).addScaledVector(P.vel, 0.85);
    smoke.spawn(tail, v, rand(2, 3.5), 2, rand(5, 10), 0xf2f2f2, 0x8a8a8a, 1.2, -1).near = 12 * 12;
  }
  const at = tail.clone(), dir = P.fwd.clone();
  const mk = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, fog: false, side: THREE.DoubleSide, depthWrite: false })); m.position.copy(at); scene.add(m); return m; };
  const ring = mk(new THREE.RingGeometry(0.82, 1, 28), 0xffffff, 0.9);
  ring.lookAt(_e1.copy(at).add(dir));
  const ball = mk(new THREE.IcosahedronGeometry(1, 1), 0xfff2c0, 1);
  fxObjs.push({ objs: [ring, ball], t: 0, update(dt) {
    const t = (this.t += dt);
    ring.scale.setScalar(1 + t * 70); ring.material.opacity = Math.max(0, 0.9 - t * 2.4);
    ball.scale.setScalar(2 + t * 30); ball.material.opacity = Math.max(0, 1 - t * 5);
    return t < 0.6;
  } });
  introCam0.copy(camera.position); introCamV.copy(P.vel);
  Sfx.ignition();
  P.shake = 1.7; fovPunch = 18; whiteFlash = 0.5; igniteT = 0;
}

function updateIntro(dt) {
  if (introRwy) { updateRunway(dt); P.shake = Math.max(0, P.shake - dt * 1.2); return; }
  const t0 = introT;
  introT += dt;
  // El misil no sale hasta que pulsas el botón de lanzamiento (o pasan 4 s)
  const HOLD = IT.PRESS - 0.2;
  if (introCockpit && !launchPressed && introT > HOLD) { introT = HOLD; holdT += dt; if (holdT > 4) pressLaunch(); }
  const t = introT, pdt = dt * timeScale;
  const cross = (x) => t0 < x && t >= x;
  P.prevPos.copy(P.pos);
  updateCockpit(t);
  if (cross(IT.COVER)) Sfx.toggle();
  if (cross(IT.PRESS)) P.shake = 0.35;
  // Pitidos de cabina
  if (introCockpit) {
    if (cross(0.05)) Sfx.boot();
    if (cross(0.4)) Sfx.sysCheck(5);
    if (cross(0.85)) Sfx.iff();
    if (cross(IT.COVER - 0.1)) Sfx.masterCaution();
    // Cuenta atrás de la suelta tras pulsar: tres pitidos y uno largo
    for (let k = 0; k < 3; k++) if (cross(IT.PRESS + 0.08 + k * 0.1)) Sfx.countPip();
    if (cross(IT.RELEASE - 0.06)) Sfx.countPip(true);
    if (cross(0.25) || cross(0.7) || cross(1.1)) Sfx.data(5);
    if (cross(0.5) || cross(0.9)) Sfx.mfd();
    if (cross(IT.COVER + 0.25)) Sfx.armed();
    if (introWaiting() && introT >= IT.PRESS - 0.21) { armBeepT -= dt; if (armBeepT <= 0) { Sfx.armTone(); armBeepT = 0.55; } }
    if (cross(IT.PRESS + 0.3)) Sfx.caution();
    if (cross(IT.PRESS + 0.05)) Sfx.servo();               // compuertas de la bahía de armas
    if (Math.random() < dt * 1.5) Sfx.data(2, 0.014);
  }
  // Ficha del misil: descifrado del nombre, una nota por barra y la habilidad
  if (cross(IT.SPLIT + 0.1)) Sfx.data(9, 0.03);
  for (let k = 0; k < 6; k++) if (cross(IT.SPLIT + 0.35 + k * 0.12)) Sfx.statTick(k);
  if (cross(IT.SPLIT + 1.25)) Sfx.armed();
  // Arranque del motor: pitidos cada vez más agudos y rápidos hasta la ignición
  const SP0 = IT.SPLIT + 0.15;
  spoolK = t >= SP0 && !ignited ? clamp((t - SP0) / (IT.IGN - SP0), 0, 1) : ignited ? 0 : 0;
  if (cross(SP0)) Sfx.spoolWhine(IT.IGN - SP0);
  if (spoolK > 0) {
    spoolT -= dt;
    if (spoolT <= 0) { Sfx.spool(spoolK); spoolT = lerp(0.34, 0.03, Math.pow(spoolK, 1.2)); P.shake = Math.max(P.shake, spoolK * 0.25); }
    // Chispas y calor en la tobera
    if (Math.random() < dt * (10 + spoolK * 90)) {
      const tail = _e1.copy(P.pos).addScaledVector(P.fwd, -(MT.look.len / 2 + 0.2));
      fire.spawn(tail, _e2.copy(P.fwd).multiplyScalar(-rand(4, 20) * spoolK).add(randDir().multiplyScalar(rand(1, 5))).addScaledVector(P.vel, 0.9),
        rand(0.1, 0.3), 0.15 + spoolK * 0.25, 0.05, spoolK > 0.7 ? 0xffffff : 0xffd080, 0xff5010, 1.5, 0).near = 9;
    }
  }
  if (cross(IT.RELEASE + 0.05)) Sfx.release();
  if (cross(IT.DROP + 0.3) || cross(IT.DROP + 0.55)) Sfx.iff();
  if (t < IT.RELEASE && plane) {
    P.pos.copy(plane.position).add(_e3.copy(pylon).applyAxisAngle(UPV, introYaw)); P.speed = 200; P.pitch = 0;
  } else {
    if (!released) { released = true; introVy = -3; Sfx.clunk(); P.shake = Math.max(P.shake, 0.7); }
    if (cross(IT.SPLIT)) splitCanister();
    if (!ignited && t >= IT.IGN) { ignited = true; ignitionFx(); }
    if (!ignited) {
      introVy -= 11 * pdt;
      P.pitch = approach(P.pitch, -0.12, pdt * 0.25);
      P.speed = approach(P.speed, 185, 15 * pdt);
    } else {
      const k = t - IT.IGN;
      P.speed = approach(P.speed, k < 0.9 ? BASE_SPEED + 150 : BASE_SPEED, (k < 0.9 ? 340 : 110) * pdt);
      introVy = approach(introVy, 0, 70 * pdt);
      P.pitch = approach(P.pitch, -0.02, pdt * 0.4);
    }
    forwardOf(P.yaw, P.pitch, P.fwd);
    P.vel.copy(P.fwd).multiplyScalar(P.speed); P.vel.y += introVy;
    P.pos.addScaledVector(P.vel, pdt);
  }
  if (canister) { canister.position.copy(P.pos); canister.rotation.set(P.pitch, P.yaw, 0, 'YXZ'); }
  P.shake = Math.max(0, P.shake - dt * 1.5);
  if (t >= INTRO_END) finishIntro();
}
// Cámara lenta mientras se abre la carcasa
function introTimeScale() {
  const t = introT;
  if (t < IT.SPLIT - 0.15 || t >= IT.IGN) return 1;
  return t < IT.SPLIT ? lerp(1, 0.18, (t - (IT.SPLIT - 0.15)) / 0.15) : 0.18;
}

function finishIntro() {
  if (state !== 'intro') return;
  Sfx.riserStop();
  if (canister) { scene.remove(canister); canister = null; }
  if (plane) { if (plane.userData.cockpit) plane.userData.cockpit.visible = false; plane.userData.canopy.visible = true; if (plane.userData.hull) plane.userData.hull.visible = true; }
  if (!ignited) { ignited = true; ignitionFx(); }
  spawnPickups(curCfg || {});
  M.timeLeft = LV.time || 0;
  P.speed = Math.max(P.speed, BASE_SPEED * 0.9);
  P.pitch = clamp(P.pitch, -0.08, 0.05);
  if (P.pos.y < 120) P.pos.y = 120;
  forwardOf(P.yaw, P.pitch, P.fwd);
  P.vel.copy(P.fwd).multiplyScalar(P.speed); P.prevPos.copy(P.pos);
  state = 'play'; camMode = 'player'; specks.visible = true; tpReset = true;
  setNear(0.5);
  msgs.length = 0;
  msg('BUSCADOR ACTIVO · CONTROL TRANSFERIDO', COL.A, 2.5);
  Sfx.handoff();
  msg(`OBJETIVOS: ${objectivesLeft()} · ${MT.nuke ? "MANTÉN [E] 5 s: " : "[E] "}${MT.ab.name} · [1-3] APOYO`, COL.G, 3.5);
  if (settings.high) msg('PERFIL ALTA COTA: PICA SOBRE EL BLANCO (LOS CIWS NO APUNTAN A LA VERTICAL)', COL.A, 4);
}
function introWaiting() { return state === 'intro' && introCockpit && !launchPressed && introT < IT.PRESS; }
function pressLaunch() { if (!launchPressed) Sfx.press(); launchPressed = true; if (introT < IT.PRESS - 0.2) introT = IT.PRESS - 0.2; }
function setNear(n) { if (camera.near !== n) { camera.near = n; camera.updateProjectionMatrix(); } }

// ---------------------------------------------------------------------
//  Créditos y mejoras (20): módulos tácticos, misiles nuevos y sistemas
// ---------------------------------------------------------------------
const UPG = [
  // Módulos tácticos: se equipa uno, se activa con Q en vuelo (una vez por misil) y lanza una cinemática
  { id: 'racimo', cat: 'tac', ico: '✷', name: 'RACIMO', price: 700, desc: 'Se abren compuertas laterales y el misil suelta 10 submuniciones guiadas que barren 250 m alrededor del blanco: revientan CIWS y dañan buques.' },
  { id: 'incendiaria', cat: 'tac', ico: '♨', name: 'INCENDIARIA', price: 800, desc: 'Cuatro botes de termita incendian el mar y la cubierta del blanco durante 12 s: los CIWS dentro del fuego quedan inútiles y los buques se queman.' },
  { id: 'drones', cat: 'tac', ico: '⌖', name: 'ENJAMBRE DE DRONES', price: 1100, desc: 'Cuatro drones kamikaze despliegan sus rotores y cazan CIWS. Ves su cámara en directo (POV) en una ventana del HUD.' },
  { id: 'mortero', cat: 'tac', ico: '☄', name: 'MORTERO GUIADO', price: 900, desc: 'Lanza una baliza láser al blanco: una batería aliada dispara 14 granadas de mortero guiadas que llueven sobre la flota.' },
  { id: 'pem', cat: 'tac', ico: 'ϟ', name: 'PULSO PEM', price: 1000, desc: 'Descarga electromagnética de 2,5 km: CIWS, lanzadores SAM, misiles en vuelo y cazas quedan ciegos 7 s.' },
  { id: 'ecm', cat: 'tac', ico: '≋', name: 'INTERFERIDOR ECM', price: 650, desc: 'Despliega antenas de interferencia: durante 8 s todos los SAM pierden el blanco y ningún buque puede lanzar.' },
  { id: 'holo', cat: 'tac', ico: '◎', name: 'SEÑUELO ACTIVO', price: 600, desc: 'Eyecta un dron que clona tu firma de radar: los CIWS y los SAM lo persiguen a él durante 5,5 s.' },
  { id: 'antirradar', cat: 'tac', ico: '⟟', name: 'ANTIRRADAR', price: 950, desc: 'Dispara dos misiles antirradiación contra los radares de los buques con SAM: dejan de lanzar para el resto de la misión.' },
  // Misiles nuevos
  { id: 'hiper', cat: 'mis', ico: '⇶', name: 'HIPERSÓNICO', price: 2000, desc: 'Nuevo misil: 340 m/s de crucero y [E] SCRAMJET a 900 m/s con estampido sónico. Poco ágil y frágil, pero pega doble.' },
  { id: 'enjambre', cat: 'mis', ico: '⁂', name: 'ENJAMBRE', price: 1600, desc: 'Nuevo misil portamisiles: [E] SALVA dispara 4 minimisiles guiados contra los CIWS y el puente. 2 cargas.' },
  { id: 'halcon', cat: 'mis', ico: '✈', name: 'HALCÓN', price: 1500, desc: 'Nuevo misil designador: [E] ilumina el blanco con láser y dos cazas aliados lo bombardean en 4 s.' },
  { id: 'torpedo', cat: 'mis', ico: '≈', name: 'TORPEDO', price: 1400, desc: 'Nuevo misil: [E] INMERSIÓN 4 s bajo el agua, invisible para radares y CIWS. Impacto sumergido = crítico.' },
  { id: 'salto', cat: 'mis', ico: '⟿', name: 'SALTO', price: 1700, desc: 'Nuevo misil experimental: [E] SALTO CUÁNTICO, se teletransporta 450 m hacia delante. 3 cargas.' },
  { id: 'divisor', cat: 'mis', ico: '⫚', name: 'DIVISOR', price: 1900, desc: 'Nuevo misil MIRV: [E] DIVISIÓN suelta dos cabezas autoguiadas contra otros buques.' },
  { id: 'tele', cat: 'mis', ico: '⌬', name: 'TELEDIRIGIDO', price: 1800, desc: 'Nuevo misil con cámara TV: [E] GUIADO TV toma el control 4 s y lo lleva al puente de mando con imagen ampliada.' },
  // Sistemas (pasivas)
  { id: 'blindaje', cat: 'pas', ico: '⬡', name: 'BLINDAJE REFORZADO', price: 500, desc: '+30 % de integridad en todos los misiles.' },
  { id: 'deposito', cat: 'pas', ico: '⛽', name: 'DEPÓSITO AMPLIADO', price: 400, desc: '+25 % de combustible.' },
  { id: 'turbina', cat: 'pas', ico: '⇡', name: 'TURBINA MEJORADA', price: 600, desc: '+8 % de velocidad de crucero y de postcombustión.' },
  { id: 'aletas', cat: 'pas', ico: '⤾', name: 'ALETAS DE CONTROL', price: 550, desc: '+12 % de agilidad en los giros.' },
  { id: 'perforante', cat: 'pas', ico: '⧫', name: 'CABEZA PERFORANTE', price: 900, desc: '+1 de daño en los impactos en el puente de mando.' },
  { id: 'senuelos', cat: 'pas', ico: '✦', name: 'LANZASEÑUELOS DOBLE', price: 350, desc: '+3 señuelos en cada misil.' },
  { id: 'extra', cat: 'pas', ico: '➕', name: 'MISIL EXTRA', price: 1200, desc: '+1 misil en cada misión de la campaña y al empezar el modo infinito.' },
  { id: 'recarga', cat: 'pas', ico: '↻', name: 'CONDENSADOR', price: 700, desc: '+1 carga de la habilidad especial [E].' },
  { id: 'apoyo', cat: 'pas', ico: '✈', name: 'ENLACE DE APOYO', price: 800, desc: '+1 ataque aéreo de precisión en cada misión.' },
  { id: 'furtivo', cat: 'pas', ico: '◐', name: 'RECUBRIMIENTO FURTIVO', price: 750, desc: 'El radar enemigo te detecta más tarde y los CIWS fallan un 25 % más.' },
];
const UPG_BY = Object.fromEntries(UPG.map((u) => [u.id, u]));
const TAC_IDS = UPG.filter((u) => u.cat === 'tac').map((u) => u.id);
let credits = store.get('credits', 400), owned = store.get('owned', []);
const own = (id) => owned.includes(id);
const CR_SHIP = { corvette: 40, frigate: 60, destroyer: 90, cruiser: 120, carrier: 200, site: 100, sub: 110, ewar: 90 };
// Coste de lanzar cada tipo de misil (el LANZA es gratis: siempre puedes jugar)
const missileCost = (m) => m.cost || 0;
const crPops = [];
function addCredits(n, label = '') {
  n = Math.round(n);
  if (n <= 0) return;
  credits += n; M.cr += n; store.set('credits', credits);
  crPops.push({ n, label, born: performance.now() / 1000 });
  if (crPops.length > 4) crPops.shift();
  if (state === 'play' || state === 'impact') Sfx.coin();
}
function buyUpgrade(id) {
  const u = UPG_BY[id];
  if (!u || own(id) || credits < u.price) return false;
  credits -= u.price; owned.push(id);
  store.set('credits', credits); store.set('owned', owned);
  if (u.cat === 'tac' && !equippedTac()) { settings.module = id; saveSettings(); }
  return true;
}
const missileOwned = (m) => !m.buy || own(m.buy);

// ---------------------------------------------------------------------
//  Módulos tácticos: compuertas, cinemática y cargas
// ---------------------------------------------------------------------
const TAC_INFO = {
  racimo: { lines: ['COMPUERTAS LATERALES ABIERTAS', 'SUBMUNICIONES: 10 · ÁREA 250 m'], col: '#ffc640' },
  incendiaria: { lines: ['CARGA DE TERMITA ARMADA', 'INCENDIO: 12 s · RADIO 170 m'], col: '#ff8a30' },
  drones: { lines: ['ENJAMBRE: 4 DRONES KAMIKAZE', 'ENLACE DE VÍDEO CON EL DRON 1'], col: '#7fe8ff' },
  mortero: { lines: ['BALIZA LÁSER DESPLEGADA', 'BATERÍA DE MORTEROS: 14 DISPAROS'], col: '#ffc640' },
  pem: { lines: ['CONDENSADORES AL 100 %', 'PULSO: RADIO 2,5 km · 7 s'], col: '#7fe8ff' },
  ecm: { lines: ['ANTENAS DE INTERFERENCIA FUERA', 'SAM SIN BLANCO DURANTE 8 s'], col: '#7fe8ff' },
  holo: { lines: ['SEÑUELO ACTIVO EYECTADO', 'FIRMA DE RADAR CLONADA · 5,5 s'], col: '#7cff6b' },
  antirradar: { lines: ['2 MISILES ANTIRRADIACIÓN', 'BLANCO: RADARES SAM'], col: '#ff5040' },
};
// Guion de la cinemática (segundos reales): compuerta → bahía → plano exterior
const CINE = { OPEN0: 0.3, OPEN1: 0.9, SHOT2: 1.05, REL: 1.35, SHOT3: 2.0, END: 3.1 };
const TACX = { used: false, cine: null, ecmT: 0, ecmRing: 0, decoy: null, fields: [], timers: [], muns: [], feed: null, bay: null, glitch: 0, zones: [] };
function equippedTac() { return settings.module && own(settings.module) ? settings.module : null; }
function cycleModule(dir = 1) {
  const list = [null, ...TAC_IDS.filter(own)];
  if (list.length < 2) { Sfx.error(); return; }
  const i = list.indexOf(equippedTac());
  settings.module = list[(i + dir + list.length) % list.length]; saveSettings();
  Sfx.init(); Sfx.select();
  refreshModuleUI(true);
}
function resetTacSortie() {
  TACX.used = false; TACX.cine = null; TACX.ecmT = 0; TACX.bay = null; TACX.glitch = 0;
  if (TACX.decoy) { scene.remove(TACX.decoy.mesh); TACX.decoy = null; }
}
function clearTac() {
  resetTacSortie();
  for (const m of TACX.muns) scene.remove(m.mesh);
  for (const f of TACX.fields) if (f.beacon) f.beacon.parent && f.beacon.parent.remove(f.beacon);
  TACX.muns = []; TACX.fields = []; TACX.timers = []; TACX.feed = null; TACX.zones = [];
}
// ---- Zona de impacto: anillos y disco rojos que laten sobre el blanco mientras caen las submuniciones ----
const ZONE_R = { racimo: 250, mortero: 170, incendiaria: 170 };
function showImpactZone(ship, R, T, label) {
  if (!ship) return;
  const g = new THREE.Group();
  const mat = (op) => decal(new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: op, fog: false, depthWrite: false, side: THREE.DoubleSide }), 0.01);
  const ring = new THREE.Mesh(new THREE.RingGeometry(R - 7, R, 48), mat(0.85)); ring.rotation.x = -Math.PI / 2; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(R * 0.5 - 3, R * 0.5, 40), mat(0.5)); ring2.rotation.x = -Math.PI / 2; g.add(ring2);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 48), mat(0.12)); disc.rotation.x = -Math.PI / 2; g.add(disc);
  const sweep = new THREE.Mesh(new THREE.RingGeometry(10, R, 24, 1, 0, 0.5), mat(0.3)); sweep.rotation.x = -Math.PI / 2; g.add(sweep);
  const ticks = [];
  for (let i = 0; i < 12; i++) {                                     // marcas radiales en el borde
    const tk = new THREE.Mesh(new THREE.PlaneGeometry(4, 26), mat(0.9)); tk.rotation.x = -Math.PI / 2; tk.rotation.z = i * Math.PI / 6;
    tk.position.set(Math.sin(i * Math.PI / 6) * (R + 16), 0, Math.cos(i * Math.PI / 6) * (R + 16)); g.add(tk); ticks.push(tk);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 400, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.25, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.y = 200; g.add(beam);
  scene.add(g);
  const z = { g, ship, R, T, t: 0, label, center: ship.group.position.clone() };
  TACX.zones.push(z);
  fxObjs.push({ objs: [g], t: 0, update() {
    const rt = performance.now() / 1000;
    z.t = this.t = this.t + (1 / 60);                               // tiempo real aproximado (no se frena con la cámara lenta)
    if (!z.ship.dead || z.ship.sink < 15) z.center.copy(z.ship.group.position);
    g.position.set(z.center.x, 1.2 + waveH(z.center.x, z.center.z, timeU.value) * 0.3, z.center.z);
    const inK = smooth(clamp(this.t / 0.6, 0, 1)), out = clamp((z.T - this.t) / 0.8, 0, 1), a = inK * out;
    const pulse = 0.5 + 0.5 * Math.sin(rt * 9);
    ring.scale.setScalar(lerp(1.6, 1, inK)); ring.material.opacity = (0.55 + pulse * 0.4) * a;
    ring2.material.opacity = 0.45 * a * (1 - pulse * 0.5);
    disc.material.opacity = (0.06 + pulse * 0.1) * a;
    sweep.rotation.z = rt * 2.4; sweep.material.opacity = 0.28 * a;
    for (const tk of ticks) tk.material.opacity = 0.9 * a;
    beam.material.opacity = 0.25 * a * (0.6 + pulse * 0.4);
    if (this.t >= z.T) { TACX.zones = TACX.zones.filter((q) => q !== z); return false; }
    return true;
  } });
}


// ---- Mallas de la munición (proa hacia +Z) ----
const munMat = {
  olive: lam(0x56603c), dark: lam(0x2a2e33), yel: lam(0xd8b030), org: lam(0xd8641c), silver: lam(0xc8ccd0), grey: lam(0x6a7076),
  red: basic(0xff2a10, { fog: false }), cyan: basic(0x7fe8ff, { fog: false }), white: basic(0xffffff, { fog: false }),
};
function mkMun(kind) {
  const g = new THREE.Group();
  const cyl = (r, l, m, z = 0) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 6), m); c.rotation.x = Math.PI / 2; c.position.z = z; g.add(c); return c; };
  const cone = (r, l, m, z) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, l, 6), m); c.rotation.x = Math.PI / 2; c.position.z = z; g.add(c); return c; };
  const fins = (r, l, m, z) => { for (const a of [0, Math.PI / 2]) { const f = new THREE.Mesh(new THREE.BoxGeometry(r * 4, 0.03, l), m); f.rotation.z = a; f.position.z = z; g.add(f); } };
  const light = (m, z, s = 0.09) => { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), m); l.position.z = z; g.add(l); g.userData.light = l; return l; };
  if (kind === 'sub') { cyl(0.13, 0.7, munMat.olive); cyl(0.137, 0.1, munMat.yel, 0.15); cone(0.13, 0.25, munMat.dark, 0.47); fins(0.08, 0.2, munMat.dark, -0.32); }
  else if (kind === 'inc') { cyl(0.24, 1.2, munMat.org); cyl(0.25, 0.12, munMat.dark, 0.3); cone(0.24, 0.35, munMat.dark, 0.77); fins(0.14, 0.3, munMat.dark, -0.55); }
  else if (kind === 'arm') { cyl(0.11, 1.3, munMat.silver); cone(0.11, 0.35, munMat.dark, 0.82); fins(0.08, 0.25, munMat.dark, -0.5); light(munMat.red, -0.66, 0.07); }
  else if (kind === 'beacon') { cyl(0.12, 0.5, munMat.dark); cone(0.12, 0.2, munMat.grey, 0.35); light(munMat.red, -0.3); }
  else if (kind === 'shell') { cyl(0.2, 0.9, munMat.dark); cone(0.2, 0.35, munMat.grey, 0.62); fins(0.12, 0.3, munMat.dark, -0.5); }
  else if (kind === 'decoy') { cyl(0.2, 1.4, munMat.silver); cone(0.2, 0.4, munMat.grey, 0.9); fins(0.14, 0.35, munMat.dark, -0.6); light(munMat.white, -0.75, 0.12); }
  else if (kind === 'drone') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.6), munMat.dark); g.add(b);
    const rotors = [];
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const arm = new THREE.Group(); arm.position.set(x * 0.12, 0.02, z * 0.2); g.add(arm);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.05), munMat.grey); bar.position.x = x * 0.21; arm.add(bar);
      const rot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 8), munMat.olive); rot.position.set(x * 0.42, 0.05, 0); arm.add(rot);
      arm.rotation.y = x * z * 1.2;                   // brazos plegados hasta el despliegue
      rotors.push({ arm, rot, fold: x * z * 1.2 });
    }
    light(munMat.red, 0.32, 0.05);
    g.userData.rotors = rotors;
  }
  else if (kind === 'coil') {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 5, 10), munMat.cyan); t.rotation.y = Math.PI / 2; g.add(t);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), munMat.white); g.add(core);
    g.userData.light = core;
  }
  else if (kind === 'ant') {
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.8), munMat.grey); rod.position.z = 0.4; g.add(rod);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.22 - i * 0.04, 0.02, 0.02), munMat.silver); f.position.z = 0.15 + i * 0.18; g.add(f); }
  }
  return g;
}
// Qué lleva cada módulo en la bahía: tipo, cantidad por lado, orientación (hacia fuera o hacia proa) y si se suelta
const RACK = {
  racimo: { kind: 'sub', n: 5, out: true }, incendiaria: { kind: 'inc', n: 2 }, drones: { kind: 'drone', n: 2, out: true },
  mortero: { kind: 'beacon', n: 1 }, holo: { kind: 'decoy', n: 1, only: 1 }, antirradar: { kind: 'arm', n: 1 },
  pem: { kind: 'coil', n: 1, out: true, stay: true }, ecm: { kind: 'ant', n: 3, out: true, stay: true },
};
// Compuertas laterales con bisagra arriba y la carga dentro, en coordenadas del modelo del misil (proa hacia -Z)
function buildBay(id) {
  const k = MT.look, L = k.len, r = k.r, zc = L * 0.05, dL = L * 0.36;
  const g = new THREE.Group();
  const hole = new THREE.MeshBasicMaterial({ color: 0x050607 }), dm = lam(k.body), red = basic(0xff2010, { fog: false });
  const sides = [], rk = RACK[id], sc = clamp(r / 0.42, 0.65, 1.3);
  for (const s of [1, -1]) {
    const h = new THREE.Mesh(new THREE.PlaneGeometry(dL, r * 1.25), hole);
    h.rotation.y = s * Math.PI / 2; h.position.set(s * r * 1.012, 0, zc); h.visible = false; g.add(h);
    const piv = new THREE.Group(); piv.position.set(s * r * 1.03, r * 0.62, zc); g.add(piv);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, r * 1.25, dL), dm); door.position.y = -r * 0.62; piv.add(door);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), red); lamp.position.set(s * r * 1.06, r * 0.78, zc - dL * 0.58); g.add(lamp);
    const items = [];
    const n = rk.only && s < 0 ? 0 : rk.n;
    for (let i = 0; i < n; i++) {
      const it = mkMun(rk.kind); it.scale.setScalar(sc);
      const z = zc + (n > 1 ? (i / (n - 1) - 0.5) * dL * 0.75 : 0);
      if (rk.out) { it.rotation.y = s * Math.PI / 2; it.position.set(s * r * (rk.kind === 'ant' ? 0.2 : 0.55), 0, z); }
      else { it.rotation.y = Math.PI; it.position.set(s * r * 0.55, 0, z); }
      if (rk.kind === 'ant') it.position.y = (i - 1) * r * 0.35;
      g.add(it); items.push(it);
    }
    for (const it of items) it.userData.base = it.position.clone();
    sides.push({ s, piv, lamp, items, hole: h });
  }
  g.userData = { sides };
  return { group: g, sides, k: 0, id };
}
function setBay(b, k) {
  const r = MT.look.r;
  for (const sd of b.sides) {
    const dk = smooth(clamp(k / 0.65, 0, 1)), ext = smooth(clamp((k - 0.55) / 0.45, 0, 1));
    sd.piv.rotation.z = sd.s * dk * 1.95;                       // compuerta en ala de gaviota (~110°)
    sd.hole.visible = dk > 0.03;
    for (const it of sd.items) if (it.userData.base) { it.position.copy(it.userData.base); it.position.x += sd.s * r * 0.75 * ext; }   // el raíl saca la carga
    if (b.id === 'ecm') for (const it of sd.items) it.rotation.y = sd.s * Math.PI / 2 * (1 - 0.6 * k) ;
  }
}

function activateTac() {
  if (state !== 'play' || !P.alive || TACX.cine) return;
  const id = equippedTac();
  if (!id) { Sfx.error(); msg(owned.some((o) => TAC_IDS.includes(o)) ? 'NINGÚN MÓDULO EQUIPADO (TECLA T EN EL MENÚ)' : 'SIN MÓDULOS TÁCTICOS: CÓMPRALOS EN MEJORAS', COL.R, 2.2); return; }
  if (TACX.used) { Sfx.error(); msg('MÓDULO TÁCTICO YA USADO EN ESTE MISIL', COL.R, 1.6); return; }
  const ship = target && !target.dead ? target : nearestObjective();
  TACX.used = true;
  TACX.cine = { id, t: 0, ship };
  if (TACX.bay) missileModel.remove(TACX.bay.group);
  TACX.bay = buildBay(id);
  missileModel.add(TACX.bay.group);
  if (ZONE_R[id] && ship) showImpactZone(ship, ZONE_R[id], id === 'incendiaria' ? 16 : id === 'mortero' ? 14 : 11, id === 'racimo' ? 'ZONA DE DISPERSIÓN' : 'ZONA DE IMPACTO');
  camTrans = null;
  Sfx.tacStart();
}
const tacTimeScale = () => {
  const t = TACX.cine.t;
  return t < CINE.SHOT3 ? 0.1 : lerp(0.1, 1, smooth(clamp((t - CINE.SHOT3) / (CINE.END - CINE.SHOT3), 0, 1)));
};
// Cinemática (tiempo real)
function updateTacCine(rdt) {
  TACX.glitch = Math.max(0, TACX.glitch - rdt * (camGlitch > 0 ? 1.4 : 2.2));
  camGlitch = Math.max(0, camGlitch - rdt);
  const c = TACX.cine;
  if (c && state !== 'play') TACX.cine = null;
  if (!TACX.cine) {
    if (TACX.bay && TACX.bay.k > 0) { TACX.bay.k = Math.max(0, TACX.bay.k - rdt * 1.2); setBay(TACX.bay, TACX.bay.k); }
    return;
  }
  const t0 = c.t; c.t += rdt;
  const t = c.t, cross = (x) => t0 < x && t >= x;
  if (cross(CINE.OPEN0)) Sfx.servo();
  if (cross(CINE.OPEN1)) { Sfx.clunk(); P.shake = Math.max(P.shake, 0.45); }
  if (cross(CINE.SHOT2)) { whiteFlash = Math.max(whiteFlash, 0.35); TACX.glitch = 0.9; Sfx.whoosh(); }
  if (cross(CINE.REL)) releaseTac(c);
  if (cross(CINE.SHOT3)) { whiteFlash = Math.max(whiteFlash, 0.25); TACX.glitch = 0.7; Sfx.timeResume(); }
  const b = TACX.bay;
  b.k = smooth(clamp((t - CINE.OPEN0) / (CINE.OPEN1 - CINE.OPEN0), 0, 1));
  setBay(b, b.k);
  const on = Math.floor(t * 8) % 2 === 0;
  for (const sd of b.sides) sd.lamp.visible = on;
  if (c.id === 'pem') for (const sd of b.sides) for (const it of sd.items) { const s = 1 + Math.min(1, t / CINE.REL) * 0.6 + Math.random() * 0.2; it.scale.setScalar(s * 0.8); }
  if (t >= CINE.END) {
    TACX.cine = null;
    for (const sd of b.sides) sd.lamp.visible = false;
    startCamTrans(0.45, false);
  }
}

// ---- Suelta de la carga ----
const _mq = new THREE.Quaternion();
function ciwsAims(center, radius) {
  const out = [];
  for (const s of ships) {
    if (s.dead || s.group.position.distanceTo(center) > radius + s.L * 0.5) continue;
    for (const c of s.ciws) if (!c.dead) out.push({ s, c, d: c.base.getWorldPosition(new V3()).distanceTo(center) });
  }
  return out.sort((a, b) => a.d - b.d);
}
const aimCiws = (c) => (o) => (c.dead ? null : c.base.getWorldPosition(o));
const aimNear = (s, spread, y = 3) => { const off = new V3(rand(-spread, spread), y, rand(-spread, spread)); return (o) => (s.dead && s.sink > 20 ? null : o.copy(s.group.position).add(off)); };
const aimBridge = (s) => (o) => (s.dead ? null : aimPointOf(s, o));
function releaseTac(c) {
  const id = c.id, ship = c.ship && !c.ship.dead ? c.ship : nearestObjective();
  const center = ship ? ship.group.position.clone() : P.pos.clone().addScaledVector(P.fwd, 2500);
  missileModel.updateMatrixWorld(true);
  _mq.copy(missileModel.quaternion);
  Sfx.tacRelease(id);
  P.shake = Math.max(P.shake, 0.6);
  const rk = RACK[id];
  const items = [];
  for (const sd of TACX.bay.sides) for (const it of sd.items) items.push({ it, s: sd.s });
  if (!rk.stay) for (const { it } of items) scene.attach(it);
  const outV = (s) => new V3(s, 0, 0).applyQuaternion(_mq);
  const launch = (it, s, o) => spawnMun(Object.assign({ mesh: it, pos: it.position.clone(), vel: P.vel.clone().addScaledVector(outV(s), rand(22, 40)).add(randDir().multiplyScalar(4)) }, o));
  if (id === 'racimo') {
    const dmg = new Set(), list = ciwsAims(center, 300);
    items.forEach(({ it, s }, i) => {
      const a = list[i % Math.max(1, list.length)];
      const aim = a && i < list.length + 2 ? aimCiws(a.c) : ship ? aimNear(ship, ship.L * 0.45, 4) : null;
      launch(it, s, { kind: 'sub', maxSpeed: 430, acc: 260, turn: 2.2, aim, trail: 'smoke', onHit: (p, hs) => munBlast(p, hs, 1.3, a && a.c, dmg) });
    });
    msg(`RACIMO: 10 SUBMUNICIONES EN VUELO`, COL.A, 2.5);
  } else if (id === 'incendiaria') {
    const field = { ship, t: -1, T: 12, r: 170, center: center.clone(), ticks: [4, 9], hitTick: {} };
    items.forEach(({ it, s }, i) => launch(it, s, { kind: 'inc', maxSpeed: 440, acc: 260, turn: 1.9, aim: ship ? aimNear(ship, 60, 2) : null, trail: 'fire',
      onHit: (p, hs) => { explode(p, 1.2); fireBurst(p, 26); Sfx.explosion(1, p.distanceTo(camera.position), panOf(p)); if (field.t < 0) { field.t = 0; TACX.fields.push(field); msg('¡INCENDIO DE TERMITA SOBRE EL BLANCO!', '#ff8a30', 2.5); } } }));
  } else if (id === 'drones') {
    const list = ciwsAims(center, 500), dmg = new Set(), ds = [];
    items.forEach(({ it, s }, i) => {
      const a = list[i];
      const m = launch(it, s, { kind: 'drone', maxSpeed: 360, acc: 160, turn: 2.6, armT: 0.6, aim: a ? aimCiws(a.c) : ship ? aimBridge(ship) : null, trail: null, idx: i + 1,
        onHit: (p, hs) => munBlast(p, hs, 1.4, a && a.c, a ? null : dmg) });
      ds.push(m);
    });
    TACX.feed = { list: ds, cur: null, lost: 0, end: 0 };
    msg('ENJAMBRE LANZADO · VÍDEO DEL DRON EN DIRECTO', CYAN_HUD, 2.5);
  } else if (id === 'mortero') {
    const { it, s } = items[0];
    for (const o of items.slice(1)) scene.remove(o.it);
    launch(it, s, { kind: 'beacon', maxSpeed: 460, acc: 300, turn: 2.6, aim: ship ? aimBridge(ship) : null, trail: 'smoke',
      onHit: (p, hs) => {
        const s2 = hs || ship;
        Sfx.beep(1600, 0.12, 'square', 0.06);
        if (!s2) return;
        const bc = mkMun('beacon'); s2.group.add(bc); bc.position.copy(s2.group.worldToLocal(p.clone())); bc.position.y = Math.max(bc.position.y, s2.H);
        TACX.fields.push({ beacon: bc, ship: s2, t: 0, T: 9, blink: true });
        msg(`BALIZA FIJADA EN ${s2.name} · FUEGO DE MORTERO`, COL.A, 2.5);
        const dmg = new Set(), list = ciwsAims(s2.group.position, 350);
        for (let i = 0; i < 14; i++) TACX.timers.push({ t: 1.6 + i * 0.38, fn: () => spawnShell(s2, list[i % Math.max(1, list.length)], dmg) });
      } });
  } else if (id === 'holo') {
    const { it, s } = items[0];
    TACX.decoy = { mesh: it, pos: it.position.clone(), vel: P.vel.clone().multiplyScalar(0.98).addScaledVector(outV(s), 30), alive: true, t: 0, T: 5.5 };
    let n = 0;
    for (const m of interceptors) if (m.alive && m.target === 'P') { m.target = TACX.decoy; n++; }
    msg(`SEÑUELO ACTIVO · ${n ? n + ' SAM DESVIADOS · ' : ''}LOS CIWS LO PERSIGUEN`, COL.G, 2.5);
  } else if (id === 'antirradar') {
    const sams = ships.filter((s) => !s.dead && s.sam).sort((a, b) => a.group.position.distanceTo(P.pos) - b.group.position.distanceTo(P.pos));
    items.forEach(({ it, s }, i) => {
      const t = sams[i % Math.max(1, sams.length)];
      const aim = t ? (o) => (t.dead ? null : t.radar.getWorldPosition(o)) : ship ? aimBridge(ship) : null;
      launch(it, s, { kind: 'arm', maxSpeed: 620, acc: 500, turn: 3.2, aim, trail: 'fire', onHit: (p, hs) => {
        explode(p, 1.5); Sfx.explosion(1.2, p.distanceTo(camera.position), panOf(p));
        const v = t && !t.dead ? t : hs;
        if (v && v.sam) { v.sam = false; v.radar.visible = false; msg(`RADAR SAM DEL ${v.name} DESTRUIDO`, COL.A, 2.6); addCredits(35, 'RADAR'); }
      } });
    });
    if (!sams.length) msg('NO QUEDAN RADARES SAM: LOS ANTIRRADAR VAN AL PUENTE', COL.A, 2.5);
  } else if (id === 'pem') {
    empPulse(P.pos.clone());
  } else if (id === 'ecm') {
    TACX.ecmT = 8;
    let n = 0;
    for (const m of interceptors) if (m.alive && m.target === 'P') { m.target = null; n++; }
    msg(`INTERFERENCIA ECM ACTIVA${n ? ' · ' + n + ' SAM SIN BLANCO' : ''}`, CYAN_HUD, 2.5);
  }
  if (!rk.stay) for (const sd of TACX.bay.sides) sd.items.length = 0;
}
const CYAN_HUD = '#7fe8ff';

// ---- Munición en vuelo ----
function spawnMun(o) {
  const m = Object.assign({ speed: 0, acc: 200, maxSpeed: 400, turn: 2, armT: 0.25, life: 30, t: 0, alive: true, trailT: 0, grav: 9.8 }, o);
  m.speed = m.vel.length(); m.dir = m.vel.clone().normalize();
  if (m.mesh.parent !== scene) scene.add(m.mesh);
  TACX.muns.push(m);
  return m;
}
const _mt = new V3(), _mqq = new THREE.Quaternion();
function updateMuns(dt) {
  if (dt <= 0) return;
  for (const m of TACX.muns) {
    if (!m.alive) continue;
    m.t += dt;
    const aim = m.aim && m.t > m.armT ? m.aim(_mt) : null;
    if (aim) {
      _des.copy(aim).sub(m.pos);
      const d = _des.length();
      rotateToward(m.dir, _des.normalize(), m.turn * dt);
      if (d < m.speed * dt * 1.3 + 2.5) { munImpact(m, aim.clone()); continue; }
    } else { m.dir.y -= (m.grav / Math.max(60, m.speed)) * dt; m.dir.normalize(); }
    m.speed = Math.min(m.maxSpeed, m.speed + m.acc * dt);
    m.pos.addScaledVector(m.dir, m.speed * dt);
    if (m.pos.y < 0.4 || m.t > m.life) { munImpact(m, m.pos.clone()); continue; }
    m.mesh.position.copy(m.pos);
    _mqq.setFromUnitVectors(ZF, m.dir);
    m.mesh.quaternion.slerp(_mqq, 1 - Math.exp(-dt * 10));
    const ud = m.mesh.userData;
    if (ud.rotors) for (const r of ud.rotors) { r.arm.rotation.y = r.fold * Math.max(0, 1 - m.t / 0.5); r.rot.rotation.y += dt * 60; }
    if (ud.light) ud.light.visible = Math.floor(m.t * 6) % 2 === 0;
    m.trailT -= dt;
    if (m.trail && m.trailT <= 0) {
      m.trailT = 0.03;
      _e1.copy(m.pos).addScaledVector(m.dir, -0.8);
      if (m.trail === 'fire') fire.spawn(_e1, _e2.set(0, 0, 0), 0.25, 0.4, 0.15, 0xffe0a0, 0xff6010, 0, 0);
      smoke.spawn(_e1, _e2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0.6, 0.2, 0.8, 0xf4f4f4, 0xc8c8c8, 0.5, 0).near = 25;
    }
  }
  TACX.muns = TACX.muns.filter((m) => { if (!m.alive) scene.remove(m.mesh); return m.alive; });
}
function munImpact(m, p) {
  m.alive = false;
  const hs = shipAt(p, 10);
  if (!hs && p.y < 3) { splash(p, 0.9); p.y = 0.5; }
  if (m.onHit) m.onHit(p, hs);
}
// Explosión de submunición / dron / granada: destruye el CIWS apuntado (o el más cercano) y daña una vez cada buque
function munBlast(p, hs, size, ciws, dmgSet) {
  explode(p, size);
  Sfx.explosion(size * 0.7, p.distanceTo(camera.position), panOf(p));
  let killed = false;
  if (ciws && !ciws.dead && ciws.base.getWorldPosition(_e2).distanceTo(p) < 30) { killCiws(ciws); killed = true; }
  if (hs) {
    if (!killed) for (const c of hs.ciws) if (!c.dead && c.base.getWorldPosition(_e2).distanceTo(p) < 22) { killCiws(c); break; }
    if (dmgSet && !dmgSet.has(hs)) { dmgSet.add(hs); damageShip(hs, 1, p); }
  }
}
function fireBurst(p, n) {
  for (let i = 0; i < n; i++) fire.spawn(p, randDir().multiplyScalar(rand(6, 22)).add(_e2.set(0, 8, 0)), rand(0.5, 1.1), 1.5, 4, 0xfff0a0, 0xff4a10, 1, 4);
}
function spawnShell(ship, a, dmg) {
  if (ship.dead) return;
  const aim = a && !a.c.dead ? aimCiws(a.c) : aimNear(ship, ship.L * 0.4, 3);
  const pt = aim(new V3()) || ship.group.position.clone();
  const back = _e1.copy(P.pos).sub(pt).setY(0).normalize();
  const pos = pt.clone().addScaledVector(back, rand(500, 800)).add(_e2.set(rand(-200, 200), rand(1300, 1600), rand(-200, 200)));
  const vel = pt.clone().sub(pos).normalize().multiplyScalar(300);
  spawnMun({ kind: 'shell', mesh: mkMun('shell'), pos, vel, maxSpeed: 340, acc: 30, turn: 1.4, armT: 0, aim, trail: 'smoke', onHit: (p, hs) => munBlast(p, hs, 1.6, a && a.c, dmg) });
  Sfx.whistle(pos.distanceTo(camera.position));
}
function empPulse(c) {
  const R = 2500;
  let n = 0;
  for (const s of ships) {
    if (s.dead || s.group.position.distanceTo(c) > R) continue;
    for (const ci of s.ciws) ci.jam = 7;
    s.samJam = 7; n++;
  }
  for (const f of fighters) if (f.alive && f.pos.distanceTo(c) < R) { f.jam = 7; f.burst = 0; }
  for (const m of interceptors) if (m.alive && m.pos.distanceTo(c) < R) m.target = null;
  const sph = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0x7fe8ff, wireframe: true, transparent: true, opacity: 0.8, fog: false, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xc8f8ff, transparent: true, opacity: 0.9, fog: false, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  sph.position.copy(c); ring.position.copy(c); scene.add(sph, ring);
  fxObjs.push({ objs: [sph, ring], t: 0, update(dt) {
    const t = (this.t += dt), k = 1 - Math.pow(1 - Math.min(1, t / 1.4), 3);
    sph.scale.setScalar(20 + k * R); ring.scale.setScalar(20 + k * R * 1.05);
    sph.material.opacity = 0.8 * (1 - k); ring.material.opacity = 0.9 * (1 - k);
    return t < 1.4;
  } });
  whiteFlash = Math.max(whiteFlash, 0.45); TACX.glitch = 1;
  msg(`PULSO PEM · ${n} BUQUE${n === 1 ? '' : 'S'} SIN DEFENSAS DURANTE 7 s`, CYAN_HUD, 3);
}

// Por frame (tiempo del mundo): temporizadores, munición, incendios, señuelo, ECM y vídeo del dron
function updateTac(dt) {
  for (const tm of TACX.timers) { tm.t -= dt; if (tm.t <= 0 && !tm.done) { tm.done = true; tm.fn(); } }
  TACX.timers = TACX.timers.filter((tm) => !tm.done);
  updateMuns(dt);
  for (const f of TACX.fields) {
    f.t += dt;
    if (f.beacon) { f.beacon.userData.light.visible = Math.floor(f.t * 5) % 2 === 0; if (f.t > f.T) { f.beacon.parent && f.beacon.parent.remove(f.beacon); f.done = true; } continue; }
    const c = f.ship && !(f.ship.dead && f.ship.sink > 15) ? f.center.copy(f.ship.group.position) : f.center;
    // Llamas sobre el agua y la cubierta
    const n = Math.min(6, Math.ceil(dt * 70));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * f.r;
      _e1.set(c.x + Math.cos(a) * r, 0.6, c.z + Math.sin(a) * r);
      const s = shipAt(_e1.setY(6), 4); if (s) _e1.y = s.H + rand(0, 4); else _e1.y = 0.6;
      fire.spawn(_e1, _e2.set(rand(-2, 2), rand(7, 16), rand(-2, 2)), rand(0.6, 1.1), 2.5, rand(5, 9), 0xffe090, 0xff3010, 0.5, -3);
      if (Math.random() < 0.25) smoke.spawn(_e1, _e2.set(rand(-2, 2), rand(12, 20), rand(-2, 2)), rand(3, 5), 4, 14, 0x2e2a28, 0x111111, 0.15, -1);
    }
    for (const s of ships) {
      if (s.dead || s.group.position.distanceTo(c) > f.r + s.L * 0.4) continue;
      for (const ci of s.ciws) ci.jam = Math.max(ci.jam || 0, 0.4);
      for (const tk of f.ticks) {
        const key = s.name + tk + ships.indexOf(s);
        if (f.t >= tk && !f.hitTick[key]) { f.hitTick[key] = true; damageShip(s, 1, aimPointOf(s, new V3())); }
      }
    }
    if (f.t > f.T) f.done = true;
  }
  TACX.fields = TACX.fields.filter((f) => !f.done);
  // Señuelo activo
  const d = TACX.decoy;
  if (d && d.alive) {
    d.t += dt;
    d.vel.x += Math.sin(d.t * 3.1) * 14 * dt; d.vel.y += Math.cos(d.t * 2.3) * 6 * dt;
    d.pos.addScaledVector(d.vel, dt);
    if (d.pos.y < 20) d.vel.y = Math.abs(d.vel.y) + 5;
    d.mesh.position.copy(d.pos); d.mesh.quaternion.setFromUnitVectors(ZF, _e1.copy(d.vel).normalize());
    if (d.mesh.userData.light) d.mesh.userData.light.visible = Math.random() < 0.6;
    if (Math.random() < dt * 30) fire.spawn(d.pos, _e2.set(rand(-3, 3), rand(-3, 3), rand(-3, 3)), 0.25, 0.8, 0.2, 0xffffff, 0x7fe8ff, 0, 0).near = 0;
    if (d.t > d.T) { d.alive = false; explode(d.pos, 0.8); scene.remove(d.mesh); TACX.decoy = null; }
  }
  // ECM: anillos de interferencia alrededor del misil
  if (TACX.ecmT > 0) {
    TACX.ecmT -= dt; TACX.ecmRing -= dt;
    for (const m of interceptors) if (m.target === 'P') m.target = null;
    if (TACX.ecmRing <= 0 && P.alive) {
      TACX.ecmRing = 0.45;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 4, 24), new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.7, fog: false, depthWrite: false }));
      ring.position.copy(P.pos); ring.quaternion.setFromUnitVectors(ZF, P.fwd); scene.add(ring);
      fxObjs.push({ objs: [ring], t: 0, update(dt2) { const t = (this.t += dt2); ring.position.addScaledVector(P.vel, dt2); ring.scale.setScalar(2 + t * 40); ring.material.opacity = 0.7 * (1 - t / 0.8); return t < 0.8; } });
    }
  }
  // Vídeo del dron: sigue al primero que quede vivo
  const fd = TACX.feed;
  if (fd) {
    if (!fd.cur || !fd.cur.alive) {
      if (fd.cur) fd.lost = 0.55;
      fd.cur = fd.list.find((m) => m.alive) || null;
    }
    fd.lost = Math.max(0, fd.lost - dt);
    if (!fd.cur) { fd.end += dt; if (fd.end > 1.2) TACX.feed = null; }
    else {
      const m = fd.cur;
      feedCam.position.copy(m.pos).addScaledVector(m.dir, -1.6).add(_e1.set(0, 0.5, 0));
      feedCam.lookAt(_e2.copy(m.pos).addScaledVector(m.dir, 40));
    }
  }
}
const droneLead = () => (TACX.feed && TACX.feed.cur && TACX.feed.cur.alive ? TACX.feed.cur : null);

// ---- Ventana de vídeo del dron (se pinta en una esquina, con su propio filtro) ----
const feedRT = new THREE.WebGLRenderTarget(176, 99, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const feedCam = new THREE.PerspectiveCamera(66, 16 / 9, 0.4, 7000);
const feedMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: feedRT.texture }, uTime: timeU, uLost: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uLost; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv; float ln = floor(uv.y * 99.0);
      uv.x += (h(vec2(ln, floor(uTime * 20.0))) - 0.5) * 0.008;
      vec3 c = texture2D(tDiffuse, uv).rgb;
      float l = pow(dot(c, vec3(0.3, 0.59, 0.11)), 0.8);
      vec3 col = vec3(0.6, 1.0, 0.62) * l * 1.15;
      float n = h(floor(vUv * vec2(176.0, 99.0)) + fract(uTime * 3.7) * 91.0);
      col += (n - 0.5) * 0.14; col *= 0.82 + 0.18 * mod(ln, 2.0);
      col = mix(col, vec3(n * 0.9), clamp(uLost, 0.0, 1.0));
      vec2 q = vUv - 0.5; col *= 1.0 - dot(q, q) * 1.3;
      gl_FragColor = vec4(col, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const feedScene = new THREE.Scene();
feedScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), feedMat));
function feedRect() { const u = HH / 720; return { x: 26 * u, y: HH * 0.36, w: 272 * u, h: 153 * u }; }
function renderFeed() {
  if (!TACX.feed || state !== 'play' || TACX.cine) return;
  const fd = TACX.feed;
  feedMat.uniforms.uLost.value = fd.cur ? fd.lost * 1.8 : 1;
  if (fd.cur) { renderer.setRenderTarget(feedRT); renderer.render(scene, feedCam); }
  renderer.setRenderTarget(null);
  const cw = canvas.width, ch = canvas.height, s = ch / HH, r = feedRect();
  const x = Math.round(r.x * s), y = Math.round(ch - (r.y + r.h) * s), w = Math.round(r.w * s), h = Math.round(r.h * s);
  renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.setScissorTest(true);
  renderer.render(feedScene, postCam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, cw, ch);
}

// ---- Cámara de la cinemática ----
function tacCamPose(outPos, outQ) {
  const c = TACX.cine, t = c.t, L = MT.look.len, r = MT.look.r, zc = L * 0.05, dL = L * 0.36;
  _eul.set(P.pitch, P.yaw, P.roll); _qa.setFromEuler(_eul);
  const W = (x, y, z, out) => out.set(x, y, z).applyQuaternion(_qa).add(P.pos);
  if (t < CINE.SHOT2) {                                  // POV de la compuerta: pegada al casco, mirando hacia atrás
    const k = t / CINE.SHOT2;
    W(r + 0.55 - k * 0.12, r * 1.15, zc - dL * 0.95 + k * 0.25, _cp1);
    W(r * 0.95, -r * 0.25, zc + dL * 0.8, _cp2);
    lookPose(_cp1, _cp2, outPos, outQ);
    setFov(lerp(70, 60, k), 0);
  } else if (t < CINE.SHOT3) {                           // desde dentro de la bahía, mirando por la compuerta abierta
    const k = (t - CINE.SHOT2) / (CINE.SHOT3 - CINE.SHOT2);
    W(r * 0.2, r * 0.05, zc + dL * 0.12, _cp1);
    W(r + 30, -12 - k * 6, zc + 14 + k * 8, _cp2);
    lookPose(_cp1, _cp2, outPos, outQ);
    setFov(84 - k * 6, 0);
  } else if (c.id === 'drones' && droneLead()) {         // POV del dron que encabeza el enjambre
    const m = droneLead();
    _cp1.copy(m.pos).addScaledVector(m.dir, -2.2).add(_e3.set(0, 0.7, 0));
    lookPose(_cp1, _cp2.copy(m.pos).addScaledVector(m.dir, 40), outPos, outQ);
    setFov(74, 0);
  } else {                                               // plano exterior que gira hasta la cámara de persecución
    const k = smooth(clamp((t - CINE.SHOT3) / (CINE.END - CINE.SHOT3), 0, 1));
    const a = lerp(1.7, 0, k), R = lerp(L * 1.2 + 5, L * 1.6 + 6, k);
    W(Math.sin(a) * R, lerp(r * 3, L * 0.42 + 1.4, k), Math.cos(a) * R, _cp1);
    lookPose(_cp1, _cp2.copy(P.fwd).multiplyScalar(lerp(0, 70, k)).add(P.pos), outPos, outQ);
    setFov(lerp(56, 72, k), 0);
  }
}
// Transición de cámara (cambio 1ª/3ª persona y vuelta tras la cinemática): arco alrededor del misil
let camTrans = null, camGlitch = 0;          // camGlitch: corte con interferencia al entrar en la cabeza buscadora
function startCamTrans(T, arc) {
  camTrans = { t: 0, T, k: 0, arc, rel: camera.position.clone().sub(P.pos), q: camera.quaternion.clone(), toThird: settings.third };
}

// ---------------------------------------------------------------------
//  Base aérea, avión lanzador con bahía de armas y despegue
// ---------------------------------------------------------------------
let airbase = null;
function buildAirbase(lp, dir) {
  const yaw = Math.atan2(dir.x, dir.z);
  const center = lp.clone().addScaledVector(dir, 3400); center.y = 0;
  const g = new THREE.Group(); g.position.copy(center); g.rotation.y = yaw; scene.add(g); scenery.push(g);
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const night = currentPal === PALETTES.night;
  const land = lam(0x5d7444), sand = lam(0xc9bb8c), asph = decal(lam(0x2a2d31), 0.002), apron = decal(lam(0x666b6f), 0.002), taxi = decal(lam(0x5a5f63), 0.004), white = decal(basic(0xdedbd0), 0.006);
  const hang = lam(0x7a828a), dark = lam(0x30353a), conc = lam(0x8a8d8a);
  add(new THREE.BoxGeometry(900, 5, 2300), sand, 0, -0.9, 0);
  add(new THREE.BoxGeometry(820, 8, 2200), land, 0, 0, 0);
  const RX = -120;
  add(new THREE.BoxGeometry(60, 0.4, 1760), asph, RX, 4.1, 0);
  add(new THREE.BoxGeometry(240, 0.3, 900), apron, 130, 4.05, -100);
  add(new THREE.BoxGeometry(150, 0.3, 26), taxi, 20, 4.14, 300);
  add(new THREE.BoxGeometry(150, 0.3, 26), taxi, 20, 4.14, -500);
  for (let z = -840; z <= 840; z += 60) add(new THREE.BoxGeometry(1.4, 0.1, 22), white, RX, 4.38, z);
  for (const ez of [-865, 865]) for (let i = -5; i <= 5; i++) if (i) add(new THREE.BoxGeometry(2.4, 0.1, 30), white, RX + i * 4.6, 4.38, ez - Math.sign(ez) * 22);
  // Luces de pista, cabeceras y luces de aproximación secuenciales
  const lights = [], rabbit = [];
  const lamp = (x, y, z, col, s = 1) => { const m = add(new THREE.BoxGeometry(1.2 * s, 0.8 * s, 1.2 * s), basic(col, { fog: false }), x, y, z); return m; };
  for (let z = -840; z <= 840; z += 70) for (const sx of [-1, 1]) lights.push(lamp(RX + sx * 32, 4.6, z, 0xfff0c0, night ? 1.4 : 1));
  for (let i = -6; i <= 6; i++) { lamp(RX + i * 4.6, 4.6, 880, 0x40ff60); lamp(RX + i * 4.6, 4.6, -880, 0xff3020); }
  for (let i = 0; i < 10; i++) {
    add(new THREE.BoxGeometry(0.4, 4 + i * 0.4, 0.4), dark, RX, 2 + i * 0.2, 900 + i * 32);
    rabbit.push(lamp(RX, 4.2 + i * 0.4, 900 + i * 32, 0xffffff, 1.6));
  }
  // Hangares, torre de control, radar, depósitos y aviones aparcados
  for (let i = 0; i < 3; i++) {
    const hg = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 52, 8, 1, false, -Math.PI / 2, Math.PI), hang);
    hg.rotation.z = Math.PI / 2; hg.rotation.y = Math.PI / 2; hg.position.set(250, 4, -380 + i * 70); g.add(hg);
    add(new THREE.BoxGeometry(2, 18, 40), dark, 224, 12, -380 + i * 70);
  }
  add(new THREE.CylinderGeometry(5, 6, 30, 8), conc, 170, 19, 420);
  add(new THREE.BoxGeometry(16, 7, 16), lam(0x3d4a52), 170, 37, 420);
  add(new THREE.BoxGeometry(17, 3.5, 17), basic(night ? 0x8fe0ff : 0x5a8aa0), 170, 37.5, 420);
  const beacon = add(new THREE.BoxGeometry(1.6, 1.6, 1.6), basic(0x40ff60, { fog: false }), 170, 42, 420);
  add(new THREE.BoxGeometry(1, 16, 1), dark, 300, 12, 620);
  const radar = new THREE.Group(); radar.position.set(300, 21, 620); g.add(radar);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 1), conc); dish.rotation.x = -0.3; radar.add(dish);
  for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(9, 9, 10, 10), conc, 320, 9, 100 + i * 24);
  for (let i = 0; i < 2; i++) { const j = buildPlane(0x6c7680, 0x14181c); j.position.set(120, 7, -220 - i * 45); j.rotation.y = Math.PI / 2 + 0.3; g.add(j); }
  // Manga de viento
  add(new THREE.BoxGeometry(0.4, 9, 0.4), dark, RX - 60, 8.5, 700);
  const sock = add(new THREE.ConeGeometry(1.2, 6, 6), basic(0xff7020), RX - 60, 12.5, 703); sock.rotation.x = Math.PI / 2 + 0.3;
  // Camión cisterna y personal de tierra junto al avión
  add(new THREE.BoxGeometry(4, 4, 9), lam(0xc8b048), RX + 22, 6, 770);
  add(new THREE.BoxGeometry(4.2, 3.6, 3.5), lam(0x3a4a2a), RX + 22, 5.8, 763);
  for (const [x, z] of [[RX + 12, 740], [RX - 14, 748], [RX + 9, 790]]) add(new THREE.BoxGeometry(0.8, 1.9, 0.5), lam(0xff8a20), x, 5.2, z);
  g.updateMatrixWorld(true);
  return { group: g, yaw, dir: dir.clone(), center, start: g.localToWorld(new V3(RX, 4.2, 760)), lights, rabbit, beacon, radar, t: 0 };
}
function updateAirbase(dt) {
  const b = airbase;
  if (!b) return;
  b.t += dt;
  const k = Math.floor(b.t * 12) % 14;
  b.rabbit.forEach((m, i) => { m.visible = (9 - i) === k; });
  b.radar.rotation.y += dt * 1.6;
  b.beacon.material.color.setHex(Math.floor(b.t * 1.5) % 2 ? 0x40ff60 : 0xffffff);
}

// Avión lanzador detallado (proa hacia -Z): fuselaje torneado, tomas de aire, ala en flecha, doble deriva,
// bahía de armas ventral con compuertas, tren de aterrizaje, postcombustión con diamantes de choque y luces.
// Ninguna pieza usa escalas negativas (las alas izquierdas se construyen con su propia forma) para no invertir normales.
const PLANE_SCALE = 1.7;
function buildBomber() {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const camo1 = lam(0x76818b), camo2 = lam(0x5d6771), dark = lam(0x2a2f35), metal = lam(0x8d9399), black = basic(0x07090b);
  const add = (geo, mat, x = 0, y = 0, z = 0, p = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; };
  const dcl = (c, b = 0.004) => decal(basic(c), b);
  // Fuselaje: perfil torneado (radio, z) y achatado
  const prof = [[0, -15.2], [0.35, -14.2], [0.7, -12.6], [0.98, -10.6], [1.16, -8.2], [1.28, -5.5], [1.32, -2], [1.3, 3], [1.18, 6.2], [0.95, 8.6], [0.82, 9.2]];
  const lg = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 10);
  lg.rotateX(Math.PI / 2); lg.scale(1.12, 0.86, 1);
  const hull = add(lg, camo1);
  const rad = add(new THREE.ConeGeometry(0.72, 2.8, 10), dark, 0, 0, -13.6); rad.rotation.x = -Math.PI / 2; rad.scale.y = 1;
  // Lomo y espina dorsal
  add(new THREE.BoxGeometry(0.9, 0.5, 10), camo2, 0, 1.0, 2.2);
  // Cabina: cristal, marco, piloto
  const canopy = new THREE.Group(); g.add(canopy);
  const glass = add(new THREE.IcosahedronGeometry(1, 2), lam(0x1a3448, { emissive: 0x0a1822 }), 0, 1.02, -6.4, canopy); glass.scale.set(0.72, 0.62, 2.5);
  for (const z of [-7.6, -5.4]) add(new THREE.BoxGeometry(1.25, 0.08, 0.1), dark, 0, 1.25, z, canopy);
  add(new THREE.BoxGeometry(0.08, 0.1, 4.6), dark, 0, 1.62, -6.4, canopy);
  add(new THREE.IcosahedronGeometry(0.28, 1), lam(0xd8d2c0), 0, 1.36, -6.1, canopy);    // casco del piloto
  // Tomas de aire laterales
  for (const s of [-1, 1]) {
    const it = add(new THREE.BoxGeometry(0.75, 1.15, 5), camo2, s * 1.42, -0.18, -2.2);
    add(new THREE.PlaneGeometry(0.62, 1.0), black, s * 1.42, -0.18, -4.71).rotation.y = Math.PI;
    it.rotation.y = s * 0.04;
  }
  // Alas en flecha (cada lado con su forma, sin espejos)
  const wingShape = (s) => {
    const w = new THREE.Shape();
    w.moveTo(0, -3.4); w.lineTo(s * 10.8, 3.6); w.lineTo(s * 10.8, 5.4); w.lineTo(0, 5.6); w.closePath();
    return w;
  };
  for (const s of [-1, 1]) {
    const geo = new THREE.ExtrudeGeometry(wingShape(s), { depth: 0.28, bevelEnabled: false }); geo.rotateX(Math.PI / 2);
    add(geo, camo1, s * 1.1, 0.05, 0);
    const rail = add(new THREE.BoxGeometry(0.18, 0.18, 3.4), dark, s * 11.95, -0.05, 4.4);
    const aam = add(new THREE.CylinderGeometry(0.11, 0.11, 2.8, 6), lam(0xe0e0d8), s * 11.95, -0.25, 4.2); aam.rotation.x = Math.PI / 2;
    // Escarapela (calcomanía con polygonOffset para que no parpadee)
    const ro = add(new THREE.CircleGeometry(0.9, 12), dcl(0x1f3e7a), s * 6.6, 0.08, 3.4); ro.rotation.x = -Math.PI / 2;
    const ri = add(new THREE.CircleGeometry(0.45, 12), dcl(0xc8321e, 0.007), s * 6.6, 0.1, 3.4); ri.rotation.x = -Math.PI / 2;
    // Flaps
    add(new THREE.BoxGeometry(5.5, 0.12, 0.6), camo2, s * 4.5, -0.02, 5.25);
  }
  // Doble deriva inclinada y estabilizadores
  for (const s of [-1, 1]) {
    const fsh = new THREE.Shape(); fsh.moveTo(0, 0); fsh.lineTo(3.6, 0); fsh.lineTo(4.4, 4.3); fsh.lineTo(2.9, 4.3); fsh.closePath();
    const fg = new THREE.ExtrudeGeometry(fsh, { depth: 0.22, bevelEnabled: false }); fg.rotateY(-Math.PI / 2); fg.translate(0.11, 0, 0);
    const fin = add(fg, camo2, s * 1.25, 0.75, 5.0); fin.rotation.z = -s * 0.36;
    const ssh = new THREE.Shape(); ssh.moveTo(0, 6.4); ssh.lineTo(s * 4.6, 8.4); ssh.lineTo(s * 4.6, 9.4); ssh.lineTo(0, 9.6); ssh.closePath();
    const sg = new THREE.ExtrudeGeometry(ssh, { depth: 0.2, bevelEnabled: false }); sg.rotateX(Math.PI / 2);
    add(sg, camo1, s * 0.9, 0, 0);
  }
  const tailLight = add(new THREE.BoxGeometry(0.18, 0.18, 0.18), basic(0xffffff, { fog: false }), 1.25 + 1.5, 5.2, 8.4);
  // Toberas con anillos de pétalos
  const flames = [], diamonds = [];
  for (const sx of [-0.62, 0.62]) {
    const nz = add(new THREE.CylinderGeometry(0.62, 0.52, 1.4, 10, 1, true), lam(0x3a3e44, { side: THREE.DoubleSide }), sx, 0, 9.6); nz.rotation.x = Math.PI / 2;
    const glow = add(new THREE.CircleGeometry(0.5, 10), basic(0xff8a30, { fog: false }), sx, 0, 9.0); glow.rotation.y = Math.PI;
    const geo = new THREE.ConeGeometry(0.5, 5, 8, 1, true); geo.translate(0, 2.5, 0); geo.rotateX(Math.PI / 2);
    const f = add(geo, basic(0xff7a28, { fog: false, transparent: true, opacity: 0.85, depthWrite: false }), sx, 0, 10.2);
    const core = add(geo, basic(0xffe6b0, { fog: false, depthWrite: false }), sx, 0, 10.2); core.scale.set(0.5, 0.5, 0.65);
    flames.push(f, core);
    for (let i = 0; i < 4; i++) {                       // diamantes de choque
      const d = add(new THREE.TorusGeometry(0.28 - i * 0.04, 0.07, 4, 8), basic(0xfff2c8, { fog: false, transparent: true, opacity: 0.9, depthWrite: false }), sx, 0, 10.9 + i * 0.9);
      diamonds.push(d);
    }
  }
  // Bahía de armas ventral (carenado con compuertas)
  const bay = new THREE.Group(); bay.position.set(0, -1.35, 0.3); g.add(bay);
  add(new THREE.BoxGeometry(1.64, 1.2, 8.6), camo2, 0, 0.18, 0, bay).geometry.translate(0, 0, 0);
  const inner = add(new THREE.BoxGeometry(1.5, 1.32, 8.3), black, 0, 0.02, 0, bay);
  inner.material = new THREE.MeshBasicMaterial({ color: 0x08090b, side: THREE.BackSide });
  const doors = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(s * 0.8, -0.72, 0); bay.add(piv);
    add(new THREE.BoxGeometry(0.8, 0.06, 8.3), camo2, -s * 0.4, 0, 0, piv);
    add(new THREE.BoxGeometry(0.7, 0.02, 8.0), lam(0xb83a22), -s * 0.4, 0.045, 0, piv);     // interior rojo de la compuerta
    doors.push({ piv, s });
  }
  const bayLamp = add(new THREE.BoxGeometry(0.16, 0.1, 0.16), basic(0xff2010, { fog: false }), 0, -2.15, -4.5);
  // Tren de aterrizaje con compuertas y ruedas que giran
  const gear = new THREE.Group(); g.add(gear);
  const wheels = [];
  const leg = (x, z, r, n) => {
    add(new THREE.BoxGeometry(0.16, 2.1, 0.16), metal, x, -2.0, z, gear);
    add(new THREE.BoxGeometry(0.06, 1.3, 1.3), camo2, x + (x ? Math.sign(x) * 0.25 : 0.25), -1.5, z, gear);
    for (let i = 0; i < n; i++) {
      const wh = add(new THREE.CylinderGeometry(r, r, 0.26, 10), lam(0x15171a), x + (n > 1 ? (i - 0.5) * 0.32 : 0), -3.2 + r, z, gear);
      wh.rotation.z = Math.PI / 2; wheels.push(wh);
    }
  };
  leg(0, -9.2, 0.32, 2); leg(-1.6, 1.4, 0.45, 1); leg(1.6, 1.4, 0.45, 1);
  // Luces de navegación, baliza anticolisión y luz de aterrizaje
  add(new THREE.IcosahedronGeometry(0.2, 0), basic(0xff2a2a, { fog: false }), -11.95, 0.1, 3.0);
  add(new THREE.IcosahedronGeometry(0.2, 0), basic(0x2aff5a, { fog: false }), 11.95, 0.1, 3.0);
  const beacon = add(new THREE.IcosahedronGeometry(0.22, 0), basic(0xff2010, { fog: false }), 0, 1.3, 1.0);
  const landing = add(new THREE.ConeGeometry(2.2, 14, 8, 1, true), basic(0xfff6d0, { fog: false, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), 0, -2.4, -16);
  landing.rotation.x = -Math.PI / 2 - 0.05; landing.geometry.translate(0, 0, 0);
  // Resplandor de la postcombustión sobre el suelo
  const pool = add(new THREE.PlaneGeometry(6, 14), basic(0xff7a28, { fog: false, transparent: true, opacity: 0, depthWrite: false }), 0, -3.15, 15);
  pool.rotation.x = -Math.PI / 2;
  g.userData = { canopy, hull, doors, gear, wheels, flames, diamonds, lampB: bayLamp, beacon, tailLight, landing, pool, throttle: 0.15, bayK: 0 };
  g.scale.setScalar(PLANE_SCALE);
  return g;
}
function setBomberDoors(k) {
  const ud = plane && plane.userData;
  if (!ud || !ud.doors) return;
  ud.bayK = k;
  for (const d of ud.doors) d.piv.rotation.z = d.s * k * 1.55;
}
function updateBomberFx(dt) {
  const ud = plane && plane.userData;
  if (!ud || !ud.flames) return;
  const th = ud.throttle, ab = th > 0.9, tn = performance.now() / 1000;
  ud.flames.forEach((f, i) => { const s = th * (0.8 + Math.random() * 0.35); f.scale.z = (i % 2 ? 0.65 : 1) * Math.max(0.05, s); f.visible = th > 0.05; });
  ud.diamonds.forEach((d, i) => { d.visible = ab && Math.random() < 0.92; d.scale.setScalar(0.9 + Math.random() * 0.25); d.position.z = 10.9 + (i % 4) * 0.9 * Math.min(1.2, th); });
  ud.lampB.visible = ud.bayK > 0.05 && Math.floor(tn * 3) % 2 === 0;
  ud.beacon.visible = Math.floor(tn * 1.4) % 2 === 0 && (tn * 1.4) % 1 < 0.25;
  ud.tailLight.visible = (tn * 0.9) % 1 < 0.08;
  ud.landing.visible = !!ud.parked && currentPal === PALETTES.night;        // de día el cono translúcido parecía un fallo
  ud.pool.material.opacity = ud.parked && ab ? 0.35 + Math.random() * 0.15 : 0;
  if (ud.parked && ud.rw) for (const w of ud.wheels) w.rotation.x += ud.rw.v * dt / 0.4;
}
// Despegue desde la base (solo el primer misil de la misión)
const RW = { ROLL: 2.2, ROT: 5.5, LIFT: 5.8, GEAR: 6.6, FADE: 8.7, END: 9.3 };
let introRwy = false, rwT = 0, rwFade = 0;     // el despegue se ve al empezar cada misión (no al reintentar)
const introLP = new V3(), introDir = new V3();
function startRunway() {
  introRwy = true; rwT = 0;
  const ud = plane.userData;
  ud.parked = true; ud.rw = { s: 0, v: 0, alt: 0, pitch: 0 }; ud.throttle = 0.15;
  plane.rotation.set(0, introYaw, 0);
  placeOnRunway();
}
function placeOnRunway() {
  const rw = plane.userData.rw;
  forwardOf(introYaw, 0, _e1);
  plane.position.copy(airbase.start).addScaledVector(_e1, rw.s);
  plane.position.y = airbase.start.y + 3.2 * PLANE_SCALE + rw.alt;
  plane.rotation.set(rw.pitch, introYaw, rwT > RW.GEAR + 0.5 ? Math.sin((rwT - RW.GEAR - 0.5) * 0.9) * 0.14 : 0, 'YXZ');
  plane.updateMatrixWorld(true);
  plane.localToWorld(P.pos.set(0, -1.38, 0.3)); P.prevPos.copy(P.pos);
  if (canister) { canister.position.copy(P.pos); canister.quaternion.copy(plane.quaternion); }
}
function updateRunway(dt) {
  const t0 = rwT; rwT += dt;
  const t = rwT, cross = (x) => t0 < x && t >= x;
  const ud = plane.userData, rw = ud.rw;
  if (cross(0.3)) { Sfx.radio(); msg(`TORRE: CLUST3R UNO, VIENTO ${String(Math.round(wxAngleDeg())).padStart(3, '0')}° ${Math.round(WX.wind)} m/s, AUTORIZADO A DESPEGAR PISTA 09`, COL.G, 3.5); }
  if (cross(0.8)) Sfx.jetSpool();
  if (cross(0.5)) Sfx.boot();
  if (cross(1.1)) Sfx.sysCheck(7);
  if (cross(2.0)) Sfx.masterCaution();
  if (cross(2.45) || cross(2.9) || cross(3.35)) Sfx.data(4);
  if (cross(2.7) || cross(3.6)) Sfx.mfd();
  if (cross(RW.ROT)) Sfx.vCall();
  if (cross(RW.GEAR + 0.6)) Sfx.gearChime();
  if (cross(7.6) || cross(8.2)) Sfx.iff();
  if (cross(1.6)) { Sfx.radio(); msg('CLUST3R UNO: FRENOS SUELTOS, POSTCOMBUSTIÓN', COL.A, 2.5); }
  if (cross(RW.ROLL)) { Sfx.afterburner(); P.shake = 0.6; }
  if (cross(RW.ROT - 0.3)) { Sfx.data(4); msg('V1 · ROTACIÓN', COL.A, 2); }
  if (cross(4.9)) Sfx.jet(25);
  if (cross(RW.GEAR)) { Sfx.clunk(); msg('TREN ARRIBA · ASCENSO POSITIVO', COL.G, 2); }
  if (cross(RW.FADE)) Sfx.whoosh();
  ud.throttle = t < 0.8 ? 0.15 : t < RW.ROLL ? lerp(0.15, 0.75, (t - 0.8) / (RW.ROLL - 0.8)) : 1.1 + Math.random() * 0.15;
  if (ud.canopy) ud.canopy.visible = !(t >= 2.4 && t < 3.9);          // plano desde la cabina
  if (ud.hull) ud.hull.visible = ud.canopy.visible;
  if (t > RW.ROLL) rw.v += (t < RW.LIFT ? 44 : 30) * dt;
  rw.s += rw.v * dt;
  if (t > RW.ROT) rw.pitch = approach(rw.pitch, t < RW.LIFT + 0.6 ? 0.16 : 0.24, dt * 0.35);
  if (t > RW.LIFT) rw.alt += rw.v * Math.sin(rw.pitch) * dt;
  ud.gear.scale.y = 1 - smooth(clamp((t - RW.GEAR) / 0.5, 0, 1));
  ud.gear.visible = ud.gear.scale.y > 0.02;
  placeOnRunway();
  // Calor y polvo detrás de las toberas
  if (t > 0.8 && Math.random() < dt * (t > RW.ROLL ? 16 : 6)) {          // calima del escape: bocanadas pequeñas y claras
    plane.localToWorld(_e1.set(rand(-0.6, 0.6), -0.3, 11.5));
    smoke.spawn(_e1, _e2.set(rand(-1.5, 1.5), rand(0.5, 2), 0).addScaledVector(forwardOf(introYaw, 0, _e3), -18), 0.7, 0.6, 2.4, 0xe4e0d8, 0xc8c4bc, 1.5, -0.5).near = 625;
  }
  if (t > RW.ROT - 0.2 && t < RW.LIFT + 0.2 && Math.random() < dt * 20) {
    plane.localToWorld(_e1.set(rand(-1.4, 1.4), -3.2, 1.2)); smoke.spawn(_e1, _e2.set(0, 2, 0), 1, 1, 4, 0xdedede, 0x9a9a9a, 1, 0);
  }
  // Estelas de condensación en las puntas de ala al tirar hacia arriba
  if (t > RW.LIFT + 0.3) for (const s of [-1, 1]) if (Math.random() < dt * 40) {
    plane.localToWorld(_e1.set(s * 11.9, 0.1, 4.5));
    smoke.spawn(_e1, _e2.set(0, 0, 0), rand(0.6, 1.1), 0.25, 0.9, 0xffffff, 0xe8eef2, 2, 0).near = 9;
  }
  // Ruedas: humo al tocar el asfalto en la carrera
  if (t > RW.ROLL && t < RW.LIFT && Math.random() < dt * 8) { plane.localToWorld(_e1.set(rand(-1.6, 1.6), -3.2, 1.4)); smoke.spawn(_e1, _e2.set(0, 1, 0), 0.6, 0.6, 2, 0xd0d0d0, 0xa0a0a0, 1, 0); }
  if (t >= RW.END) endRunway();
}
function endRunway() {
  if (!introRwy) return;
  introRwy = false; rwFade = 0.5;
  const ud = plane.userData;
  ud.parked = false; ud.gear.visible = false; ud.throttle = 0.45;
  if (ud.canopy) ud.canopy.visible = true;
  if (ud.hull) ud.hull.visible = true;
  plane.rotation.set(0, introYaw, 0);
  plane.position.copy(introLP).addScaledVector(introDir, 1100);
  plane.userData.t = 0;
  introT = 0;
  P.pos.copy(plane.position).add(_e3.copy(pylon).applyAxisAngle(UPV, introYaw)); P.prevPos.copy(P.pos);
  msgs.length = 0;
}
function runwayCam() {
  const t = rwT, rot = (x, y, z) => _e3.set(x, y, z).applyAxisAngle(UPV, introYaw);
  const fwd = forwardOf(introYaw, 0, _cp3);
  setNear(0.5);
  if (t < 2.4) {                                          // a ras de suelo, por detrás: las toberas se encienden
    const k = t / 2.4;
    _e1.copy(plane.position).add(rot(14 - k * 5, -2.4 + k * 1.2, 52 - k * 10));
    _e1.y = Math.max(_e1.y, airbase.start.y + 1.2);
    lookPose(_e1, _e2.copy(plane.position).add(rot(-1, 0.5, -4)), camera.position, camera.quaternion);
    setFov(44 - k * 4, 0);
  } else if (t < 3.9) {                                   // desde la cabina: la pista se viene encima
    const ck = plane.userData.cockpit;
    if (ck) {
      setNear(0.05);
      ck.updateMatrixWorld(true);
      const head = ck.localToWorld(_e1.set(Math.sin(t * 9) * 0.004, 0.02 + Math.sin(t * 13) * 0.004, 0));
      lookPose(head, ck.localToWorld(_e2.set(0, -0.35, -20)), camera.position, camera.quaternion);
      camera.position.add(_e3.set(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(0.006 * plane.userData.rw.v / 40));
      setFov(70, 0);
      updateCockpit(1.4);
    }
  } else if (t < 6.3) {                                   // cámara fija junto a la pista: el avión pasa rugiendo y rota
    _e1.copy(airbase.start).addScaledVector(fwd, 330).add(rot(-40, 0, 0)); _e1.y = airbase.start.y + 4.5;
    lookPose(_e1, _e2.copy(plane.position).add(_e3.set(0, 2, 0)), camera.position, camera.quaternion);
    setFov(lerp(40, 62, smooth(clamp((t - 4.4) / 1.8, 0, 1))), 0);
  } else {                                                // persecución durante el ascenso
    const k = (t - 6.3) / (RW.END - 6.3);
    _e1.copy(plane.position).add(rot(-14 + k * 6, 4 + k * 5, 48 + k * 34));
    _e1.y = Math.max(_e1.y, airbase.start.y + 3);
    lookPose(_e1, _e2.copy(plane.position).add(rot(0, 0, -22)), camera.position, camera.quaternion);
    setFov(52, 0);
  }
}

// ---------------------------------------------------------------------
//  Potenciadores en vuelo: contenedores flotantes sobre la ruta al blanco
// ---------------------------------------------------------------------
const PICKS = {
  fuel:   { name: 'COMBUSTIBLE +12 s', col: 0xffb020, ico: '⛽' },
  repair: { name: 'REPARACIÓN +35', col: 0x40ff60, ico: '✚' },
  flares: { name: 'SEÑUELOS +2', col: 0xffffff, ico: '✦' },
  shield: { name: 'ESCUDO 5 s', col: 0x60c8ff, ico: '◈' },
  turbo:  { name: 'TURBO 4 s', col: 0xff5020, ico: '»' },
  charge: { name: 'CARGA DE HABILIDAD +1', col: 0xd060ff, ico: '⚡' },
  credits:{ name: '+25 CRÉDITOS', col: 0xffd040, ico: '₵' },
};
let pickups = [];
const PU = { shield: 0, turbo: 0 };
function makePickup(kind, pos) {
  const k = PICKS[kind], g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(3.2, 0), basic(k.col, { fog: false }));
  const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(5.5, 0), new THREE.MeshBasicMaterial({ color: k.col, wireframe: true, transparent: true, opacity: 0.6, fog: false }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(8, 0.5, 4, 16), basic(k.col, { fog: false }));
  g.add(core, cage, ring); g.position.copy(pos); scene.add(g);
  return { kind, g, core, cage, ring, pos: pos.clone(), t: Math.random() * 6, taken: false };
}
function clearPickups() { for (const p of pickups) scene.remove(p.g); pickups = []; PU.shield = 0; PU.turbo = 0; }
function spawnPickups(cfg) {
  clearPickups();
  const n = cfg.picks != null ? cfg.picks : 3;
  const tgt = ships.find((s) => s.obj && !s.dead) || ships[0];
  if (!tgt || !n) return;
  const a = P.pos.clone(), b = tgt.group.position.clone(), d = b.clone().sub(a); d.y = 0;
  const L = d.length(); d.normalize();
  const side = new V3(-d.z, 0, d.x);
  const pool = ['fuel', 'repair', 'flares', 'shield', 'turbo', 'charge', 'credits'];
  for (let i = 0; i < n; i++) {
    const k = lerp(0.22, 0.72, n > 1 ? i / (n - 1) : 0.5) + rand(-0.04, 0.04);
    const p = a.clone().addScaledVector(d, L * k).addScaledVector(side, rand(-140, 140));
    p.y = rand(22, 70);
    pickups.push(makePickup(pool[Math.floor(Math.random() * pool.length)], p));
  }
}
function takePickup(p) {
  p.taken = true;
  const k = PICKS[p.kind];
  if (p.kind === 'fuel') P.fuel = Math.min(P.fuel + 12, MT.fuel * 1.5);
  if (p.kind === 'repair') P.hp = Math.min(100, P.hp + 35);
  if (p.kind === 'flares') P.flares += 2;
  if (p.kind === 'shield') PU.shield = 5;
  if (p.kind === 'turbo') PU.turbo = 4;
  if (p.kind === 'charge') AB.charges = Math.min(abMax() + 1, AB.charges + 1);
  if (p.kind === 'credits') addCredits(25, 'POTENCIADOR');
  for (let i = 0; i < 24; i++) fire.spawn(p.pos, randDir().multiplyScalar(rand(10, 40)), rand(0.2, 0.5), 1.4, 0.2, 0xffffff, k.col, 1.5, 0).near = 16;
  Sfx.coin(); Sfx.armed();
  msg(`${k.ico} ${k.name}`, '#' + k.col.toString(16).padStart(6, '0'), 2);
  fovPunch = Math.max(fovPunch, 6);
}
function updatePickups(dt) {
  PU.shield = Math.max(0, PU.shield - dt); PU.turbo = Math.max(0, PU.turbo - dt);
  for (const p of pickups) {
    if (p.taken) { p.g.scale.multiplyScalar(Math.max(0, 1 - dt * 8)); if (p.g.scale.x < 0.05) { scene.remove(p.g); p.dead = true; } continue; }
    p.t += dt;
    p.core.rotation.y += dt * 2.5; p.cage.rotation.x += dt * 0.9; p.cage.rotation.y -= dt * 1.3;
    p.ring.rotation.x = Math.PI / 2 + Math.sin(p.t * 1.5) * 0.4; p.ring.scale.setScalar(1 + 0.12 * Math.sin(p.t * 6));
    p.g.position.y = p.pos.y + Math.sin(p.t * 1.7) * 2;
    if (state === 'play' && P.alive && p.g.position.distanceTo(P.pos) < 18) takePickup(p);
  }
  pickups = pickups.filter((p) => !p.dead);
}

// ---------------------------------------------------------------------
//  Actualización del jugador
// ---------------------------------------------------------------------
const _a = new V3(), _b = new V3(), _c = new V3(), _pv = new V3(), _tp = new V3();
// ---- Habilidades de los misiles nuevos ----
function launchSalvo() {                       // ENJAMBRE: 4 minimisiles contra los CIWS y el puente
  const ship = target && !target.dead ? target : nearestObjective();
  if (!ship) return;
  const list = ciwsAims(ship.group.position, 600), dmg = new Set();
  const right = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? 1 : -1, a = list[i];
    const pos = P.pos.clone().addScaledVector(right, s * MT.look.r * 1.5).addScaledVector(P.fwd, -i * 0.6);
    spawnMun({ kind: 'arm', mesh: mkMun('arm'), pos, vel: P.vel.clone().addScaledVector(right, s * rand(14, 30)).add(_e2.set(0, rand(2, 9), 0)),
      maxSpeed: 560, acc: 420, turn: 2.9, armT: 0.3 + i * 0.08, aim: a ? aimCiws(a.c) : aimBridge(ship), trail: 'fire', onHit: (p, hs) => munBlast(p, hs, 1.2, a && a.c, dmg) });
  }
  for (let i = 0; i < 10; i++) smoke.spawn(P.pos, randDir().multiplyScalar(rand(4, 12)).addScaledVector(P.vel, 0.9), rand(0.6, 1.2), 0.8, 3, 0xf0f0f0, 0xaaaaaa, 1.5, 0).near = 36;
  Sfx.tacRelease('enjambre'); P.shake = Math.max(P.shake, 0.4);
  msg(`SALVA: 4 MINIMISILES → ${ship.name}`, COL.A, 2.2);
}
function launchMirv() {                        // DIVISOR: dos cabezas autoguiadas a otros buques (o al mismo)
  const others = ships.filter((s) => !s.dead && s !== target).sort((a, b) => (b.obj - a.obj) || a.group.position.distanceTo(P.pos) - b.group.position.distanceTo(P.pos));
  const main = target && !target.dead ? target : nearestObjective();
  const right = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, ship = others[i] || main;
    if (!ship) continue;
    const mesh = mkMun('arm'); mesh.scale.setScalar(2.2);
    let done = false;
    spawnMun({ kind: 'arm', mesh, pos: P.pos.clone().addScaledVector(right, s * 1.2), vel: P.vel.clone().addScaledVector(right, s * 22).add(_e2.set(0, 6, 0)),
      maxSpeed: 470, acc: 300, turn: 1.9, armT: 0.4, aim: ship.ciws.some((c) => !c.dead) && Math.random() < 0.3 ? aimNear(ship, ship.L * 0.3, 4) : aimBridge(ship), trail: 'fire',
      onHit: (p, hs) => { explode(p, 2.2); Sfx.explosion(1.8, p.distanceTo(camera.position), panOf(p)); const v = hs || (ship.group.position.distanceTo(p) < ship.L * 0.7 ? ship : null); if (v && !done) { done = true; damageShip(v, 1, p); } } });
  }
  if (missileModel) for (const c of missileModel.children) if (c.name === 'mirv') c.visible = false;
  Sfx.tacRelease('divisor'); P.shake = Math.max(P.shake, 0.5);
  msg(others.length ? `DIVISIÓN: CABEZAS HACIA ${others.slice(0, 2).map((s) => s.name).join(' Y ')}` : 'DIVISIÓN: 3 CABEZAS SOBRE EL MISMO BLANCO', COL.A, 2.5);
}
function warpFx(at) {
  const mk = (geo, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: op, fog: false, depthWrite: false, side: THREE.DoubleSide })); m.position.copy(at); scene.add(m); return m; };
  const ball = mk(new THREE.IcosahedronGeometry(1, 1), 0.85), ring = mk(new THREE.TorusGeometry(1, 0.08, 4, 24), 0.9);
  ring.quaternion.setFromUnitVectors(ZF, P.fwd);
  fxObjs.push({ objs: [ball, ring], t: 0, update(dt) {
    const t = (this.t += dt);
    ball.scale.setScalar(t < 0.12 ? 2 + t * 60 : Math.max(0.01, 9 - (t - 0.12) * 30)); ball.material.opacity = Math.max(0, 0.85 - t * 1.6);
    ring.scale.setScalar(2 + t * 70); ring.material.opacity = Math.max(0, 0.9 - t * 1.8);
    return t < 0.55;
  } });
  for (let i = 0; i < 26; i++) fire.spawn(at, randDir().multiplyScalar(rand(10, 40)), rand(0.2, 0.5), 0.8, 0.1, 0xffffff, 0x3a8aff, 1, 0).near = 16;
}
function quantumJump() {                       // SALTO: reaparece 450 m más adelante
  const d0 = target && !target.dead ? aimPointOf(target, _e1).distanceTo(P.pos) : 1e9;
  const dist = Math.min(450, d0 - 110);
  if (dist < 40) { AB.charges++; AB.active = 0; Sfx.error(); msg('DEMASIADO CERCA PARA SALTAR', COL.R, 1.5); return; }
  const from = P.pos.clone();
  P.pos.addScaledVector(P.fwd, dist);
  if (P.pos.y < 8) P.pos.y = 8;
  for (const is of islands) if (Math.hypot(P.pos.x - is.x, P.pos.z - is.z) < is.R && P.pos.y < is.baseY + is.H) P.pos.y = is.baseY + is.H + 20;
  P.prevPos.copy(P.pos);
  warpFx(from); warpFx(P.pos);
  let n = 0;
  for (const m of interceptors) if (m.alive && m.target === 'P' && Math.random() < 0.6) { m.target = null; n++; }
  whiteFlash = Math.max(whiteFlash, 0.4); TACX.glitch = 1; fovPunch = 22; tpReset = true;
  Sfx.warp();
  msg(`SALTO CUÁNTICO · ${Math.round(dist)} m${n ? ' · ' + n + ' SAM PIERDEN EL BLANCO' : ''}`, CYAN_HUD, 2);
}
// Estampido sónico del SCRAMJET: cono de vapor y anillo de choque
function sonicBoom() {
  const at = P.pos.clone().addScaledVector(P.fwd, -2);
  const mk = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, fog: false, side: THREE.DoubleSide, depthWrite: false })); m.position.copy(at); m.quaternion.setFromUnitVectors(UPV, P.fwd); scene.add(m); return m; };
  const cone = mk(new THREE.ConeGeometry(1, 1.6, 16, 1, true), 0xf4f8ff, 0.55);
  const ring = mk(new THREE.TorusGeometry(1, 0.12, 4, 24), 0xffffff, 0.8); ring.quaternion.setFromUnitVectors(ZF, P.fwd);
  fxObjs.push({ objs: [cone, ring], t: 0, update(dt) {
    const t = (this.t += dt);
    cone.position.copy(P.pos).addScaledVector(P.fwd, -1); cone.scale.set(2 + t * 6, 3 + t * 8, 2 + t * 6); cone.material.opacity = Math.max(0, 0.55 - t * 0.8);
    ring.scale.setScalar(3 + t * 120); ring.material.opacity = Math.max(0, 0.8 - t * 1.6);
    return t < 0.7;
  } });
  for (let i = 0; i < 40; i++) smoke.spawn(at, randDir().multiplyScalar(rand(10, 30)).addScaledVector(P.vel, 0.2), rand(0.5, 1), 1.5, 6, 0xffffff, 0xdde6ee, 1.5, 0).near = 64;
}
// dt = tiempo del mundo (afectado por la cámara lenta); rdt = tiempo real (giros y controles)
function updatePlayer(dt, rdt = dt) {
  P.prevPos.copy(P.pos); _pv.copy(P.vel);
  const kx = (key('KeyD') || key('ArrowRight') ? 1 : 0) - (key('KeyA') || key('ArrowLeft') ? 1 : 0);
  let ky = (key('KeyW') || key('ArrowUp') ? 1 : 0) - (key('KeyS') || key('ArrowDown') ? 1 : 0);
  if (settings.invert) ky = -ky;
  P.kx = approach(P.kx, kx, rdt * 4.5); P.ky = approach(P.ky, ky, rdt * 4.5);
  const glide = P.fuel <= 0;
  P.brake = key('KeyZ') && !glide && !P.overdrive && !P.submerged && !P.tv;
  const tm = (glide ? 0.6 : 1) * (P.overdrive ? 0.8 : 1) * (P.brake ? 1.45 : 1);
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
  P.locked = !!target && !target.dead && off < 0.2 && dist < 3500;
  // Fijado terminal: muy cerca y apuntando al blanco
  const hard = P.locked && dist < HARD_LOCK && state === 'play';
  if (hard && !P.hardLock) { Sfx.lockOn(); lockT = 0.25; }
  P.hardLock = hard;
  if (P.locked && !wasLocked) { Sfx.lockTone(); setTimeout(() => Sfx.lockTone(), 90); }
  const idle = Math.abs(P.kx) < 0.1 && Math.abs(P.ky) < 0.1 && Math.abs(P.pendYaw) < 0.003 && Math.abs(P.pendPitch) < 0.003;
  if (P.locked && idle) {
    const ty = Math.atan2(-_a.x, -_a.z), tpch = Math.atan2(_a.y, Math.hypot(_a.x, _a.z));
    const as = (dist < 800 ? 0.75 : 0.32) * rdt;
    dYaw += clamp(angDiff(ty, P.yaw), -as, as);
    dPitch += clamp(tpch - P.pitch, -as, as);
  }
  if (P.submerged) { dPitch = clamp(-P.pitch, -rdt * 2, rdt * 2); }
  else if (P.surfaceT > 0) { P.surfaceT -= dt; dPitch = Math.max(dPitch, clamp(0.2 - P.pitch, 0, rdt * 2)); }
  if (P.tv && target && !target.dead) {           // GUIADO TV: el piloto automático manda
    const ty = Math.atan2(-_a.x, -_a.z), tpch = Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), as = 1.5 * rdt;
    dYaw = clamp(angDiff(ty, P.yaw), -as, as); dPitch = clamp(tpch - P.pitch, -as, as);
  }
  if (glide) dPitch -= 0.18 * dt;
  if (P.pos.y > (settings.high ? HIGH_ALT + 600 : 2400)) dPitch -= 0.4 * dt;
  P.yaw += dYaw;
  P.pitch = clamp(P.pitch + dPitch, -1.45, 1.45);
  const rollT = clamp((dYaw / Math.max(rdt, 1e-4)) / MAX_YAW, -1, 1) * 0.5;
  P.roll = lerp(P.roll, rollT, 1 - Math.exp(-rdt * 4));

  // Velocidad y combustible
  P.boost = !glide && !P.overdrive && !P.brake && (key('ShiftLeft') || key('ShiftRight') || mouseBoost);
  const dive = Math.max(0, -Math.sin(P.pitch)) * 170;     // en picado la gravedad te acelera
  const tgt = P.submerged ? 165 : P.overdrive ? (MT.id === 'hiper' ? HYPER_SPEED : OVERDRIVE_SPEED) : (glide ? 130 : P.boost ? BOOST_SPEED : P.brake ? BASE_SPEED * 0.62 : BASE_SPEED) + dive;
  P.speed = approach(P.speed, tgt, (P.overdrive ? (MT.id === 'hiper' ? 1100 : 420) : glide ? 9 : 70) * dt);
  if (!glide && !P.overdrive) {
    P.fuel = Math.max(0, P.fuel - dt * (P.boost ? 2.6 : 1));
    if (P.fuel === 0) msg('SIN COMBUSTIBLE · PLANEO', COL.A, 3);
  }
  P.flareCool -= rdt;

  forwardOf(P.yaw, P.pitch, P.fwd);
  P.vel.copy(P.fwd).multiplyScalar(P.speed);
  P.pos.addScaledVector(P.vel, dt);
  // Tonel: desplazamiento lateral en arco y giro completo sobre el eje (solo visual)
  P.rollCd = Math.max(0, P.rollCd - rdt);
  if (P.rollT > 0) {
    P.rollT = Math.max(0, P.rollT - rdt);
    const k = 1 - P.rollT / ROLL_T;
    _b.crossVectors(P.fwd, UPV); if (_b.lengthSq() > 1e-6) P.pos.addScaledVector(_b.normalize(), P.rollDir * Math.sin(k * Math.PI) * 42 * dt);
    P.spin = P.rollT > 0 ? -P.rollDir * Math.PI * 2 * smooth(k) : 0;
  } else P.spin = 0;
  // Vuelo rasante: créditos por cada 4 s seguidos a menos de 15 m
  if (state === 'play' && !P.submerged && P.pos.y < 15) { skimT += dt; if (skimT >= 4) { skimT = 0; addCredits(5, 'RASANTE'); } } else skimT = 0;
  // Viento: deriva lateral y rachas que zarandean el misil
  if (!P.submerged) {
    P.pos.addScaledVector(WX.windV, dt * (0.35 + WX.gust * 0.5));
    if (WX.gust > 0.3) { P.shake = Math.max(P.shake, WX.gust * 0.35); P.roll += (Math.random() - 0.5) * WX.gust * 0.05; }
  }
  if (P.submerged) {                       // bajo el agua: profundidad fija y estela de burbujas
    P.pos.y = approach(P.pos.y, -3.2, 60 * dt);
    if (Math.random() < dt * 40) smoke.spawn(_e1.copy(P.pos).addScaledVector(P.fwd, -3).setY(0.3), _e2.set(rand(-2, 2), rand(2, 5), rand(-2, 2)), rand(0.8, 1.4), 1, 3.5, 0xffffff, 0xcfe8f0, 1, -1);
  } else if (P.surfaceT > 0 && P.pos.y < 3) P.pos.y = approach(P.pos.y, 3, 30 * dt);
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
  if (!P.submerged && !(P.surfaceT > 0) && P.pos.y < waveH(P.pos.x, P.pos.z, timeU.value) + 0.8) return lose('El misil se ha estrellado contra el mar.', 'sea');
  for (const is of islands) {
    const dy = P.pos.y - is.baseY;
    if (dy > 0 && dy < is.H) {
      const r = is.R * (1 - (dy / is.H) * (1 - is.top)) * 0.92;
      if (Math.hypot(P.pos.x - is.x, P.pos.z - is.z) < r) return lose('Colisión contra una isla.', 'ground');
    }
  }
  for (const s of ships) {
    if (s.dead || s.under || s.group.position.distanceTo(P.pos) > s.L * 0.6 + 40) continue;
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
    Sfx.shield();
    return;
  }
  P.hp -= amount * 100 / (MT.hp * (own('blindaje') ? 1.3 : 1));   // la integridad es un %: los misiles con más blindaje pierden menos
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
    if (m.dir.angleTo(_a) < 1.2 && Math.random() < LV.samCfg.flareP * (1 - ewJam * 0.5)) { m.target = f; fooled++; }
  }
  msg(`SEÑUELOS LANZADOS · QUEDAN ${P.flares}`, COL.A, 1.6);
  if (fooled) setTimeout(() => { if (state === 'play') msg(fooled > 1 ? `${fooled} INTERCEPTORES ENGAÑADOS` : 'INTERCEPTOR ENGAÑADO', COL.G, 2); }, 400);
}

// ---------------------------------------------------------------------
//  Defensas: CIWS y lanzamientos SAM
// ---------------------------------------------------------------------
const _pred = new V3(), _des = new V3(), _dir = new V3(), _l = new V3(), _qi = new THREE.Quaternion();
let wasDetected = true;
let ewJam = 0;
function updateDefenses(dt) {
  let gun = 0;
  let jam = 0;
  for (const s of ships) if (s.type === 'ewar' && !s.dead) jam = Math.max(jam, clamp((2600 - s.group.position.distanceTo(P.pos)) / 800, 0, 1));
  if (jam > 0.2 && ewJam <= 0.2 && state === 'play') { msg('¡INTERFERENCIA ELECTRÓNICA! RADAR CEGADO · SEÑUELOS DEBILITADOS', '#c080ff', 2.5); Sfx.error(); }
  ewJam = approach(ewJam, jam, dt * 2);
  const active = state === 'play' && P.alive;
  let anyDet = false, over = false;
  for (const s of ships) {
    if (s.dead) { for (const c of s.ciws) c.flash.visible = false; continue; }
    s.dist = s.group.position.distanceTo(P.pos);
    const stealth = own('furtivo');
    s.detected = active && !P.cloaked && !P.submerged && ((P.pos.y > RADAR_ALT && (!stealth || s.dist < 6500)) || s.dist < (stealth ? 900 : 1300));
    if (s.samJam > 0) s.samJam -= dt;
    if (s.detected && s.dist < 8000) anyDet = true;
    const cfg = LV.ciwsCfg;
    _qi.copy(s.group.quaternion).invert();
    const dec = TACX.decoy && TACX.decoy.alive ? TACX.decoy : null;
    for (const c of s.ciws) {
      if (c.dead) continue;
      c.flash.getWorldPosition(c.wpos);
      // PEM / incendio: el montaje queda ciego y echa chispas
      if (c.jam > 0) {
        c.jam -= dt; c.firing = false; c.flash.visible = false;
        if (Math.random() < dt * 6) fire.spawn(c.wpos, _e2.set(rand(-6, 6), rand(4, 10), rand(-6, 6)), 0.25, 0.6, 0.1, 0xc8f8ff, 0x3a8aff, 1, 6);
        rotateToward(c.aim, c.idle, 0.2 * dt);
        _l.copy(c.aim).applyQuaternion(_qi); c.base.rotation.y = Math.atan2(_l.x, _l.z); c.head.rotation.x = -Math.asin(clamp(_l.y, -1, 1));
        continue;
      }
      // Señuelo activo: los CIWS a su alcance lo persiguen a él
      const dd = dec ? c.wpos.distanceTo(dec.pos) : 1e9, onDec = active && dd < cfg.range && dd > 60;
      const tP = onDec ? dec.pos : P.pos, tV = onDec ? dec.vel : P.vel;
      const d = c.wpos.distanceTo(P.pos);
      // Ángulo muerto cenital: el montaje no puede apuntar casi a la vertical
      const el = Math.asin(clamp((P.pos.y - c.wpos.y) / Math.max(d, 1), -1, 1));
      if (el >= CIWS_MAX_EL && d < cfg.range && active) over = true;
      // Con CAMUFLAJE el radar no ve nada: solo el director óptico a menos de 500 m
      const engaged = onDec || (active && !P.submerged && el < CIWS_MAX_EL && d < cfg.range && d > CIWS_MIN && (P.cloaked ? d < 500 : (s.detected || d < (own('furtivo') ? 700 : 900))));
      if (engaged) {
        let t = (onDec ? dd : d) / BULLET_SPEED;
        for (let k = 0; k < 2; k++) {
          _pred.copy(tP).addScaledVector(tV, t);
          if (!onDec) _pred.addScaledVector(P.acc, 0.5 * t * t * cfg.lead);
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
        const spread = cfg.spread * (P.pos.y < RADAR_ALT ? 1.6 : 1) * (P.cloaked ? 2 : 1) * (own('furtivo') ? 1.25 : 1) * (P.rollT > 0 ? 2.4 : 1);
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
    if (s.sam && !s.under && active && s.detected && s.dist < LV.samCfg.range && s.dist > 600 && !(s.samJam > 0) && TACX.ecmT <= 0) {
      s.samCool -= dt;
      const n = interceptors.filter((m) => m.alive && m.target === 'P').length;
      if (s.samCool <= 0 && n < LV.samCfg.max) { launchSam(s); s.samCool = LV.samCfg.interval * rand(0.85, 1.2); }
    }
  }
  if (active) {
    if (anyDet !== wasDetected) { msg(anyDet ? 'RADAR ENEMIGO: DETECTADO' : 'FUERA DEL RADAR ENEMIGO', anyDet ? COL.R : COL.G, 2); if (state === 'play') Sfx.detected(anyDet); }
    wasDetected = anyDet;
    P.detected = anyDet;
    P.overhead = over;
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
  Sfx.launchFar(s.dist, panOf(pos)); Sfx.samLaunch();
  msg('¡LANZAMIENTO SAM DETECTADO!', COL.R, 2.2);
}

function updateInterceptors(dt) {
  const playing = state === 'play' && P.alive;
  for (const m of interceptors) {
    if (!m.alive) continue;
    m.age += dt;
    let tPos = null, tVel = null;
    if (m.target === 'P') { if (playing && !P.cloaked && !P.submerged) { tPos = P.pos; tVel = P.vel; } else m.target = null; }
    else if (m.target) { if (m.target.alive) { tPos = m.target.pos; tVel = m.target.vel; } else m.target = null; }
    if (m.age > 0.8 && tPos) {
      _a.copy(tPos).sub(m.pos);
      const d = _a.length();
      const off = m.dir.angleTo(_a);
      if (m.age > 2.6 && off > 1.35) {
        if (m.target === 'P' && state === 'play') { msg('INTERCEPTOR EVADIDO', COL.G, 2); addCredits(20, 'ESQUIVA'); }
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
    if (m.target && m.target !== 'P' && m.pos.distanceTo(m.target.pos) < 10) { m.alive = false; explode(m.pos, 0.8); Sfx.explosion(0.8, m.pos.distanceTo(camera.position), panOf(m.pos)); continue; }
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
        damage(b.dmg, b.cause);
        if (state === 'play') msg(b.cause.includes('caza') ? '¡IMPACTOS DE CAÑÓN!' : '¡IMPACTOS DE CIWS!', COL.R, 1.2);
        continue;
      }
      if (dmin < 40) { P.underFire = 0.6; if (snapT <= 0 && state === 'play') { Sfx.bulletSnap(panOf(b.pos)); snapT = rand(0.05, 0.14); } }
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
//  Cazas enemigos (patrulla aérea y despegues desde el portaaviones)
// ---------------------------------------------------------------------
let fighters = [];
const ftrCfg = () => LV.ftrCfg || DEF_FTR;
function fleetCenter(out = new V3()) {
  let n = 0; out.set(0, 0, 0);
  for (const s of ships) if (!s.dead && !s.static) { out.add(s.group.position); n++; }
  if (!n) for (const s of ships) { out.add(s.group.position); n++; }
  if (!n) return out.set(0, 0, -5000);
  out.divideScalar(n); out.y = 0; return out;
}
function spawnFighter(pos, dir, speed, mode) {
  const mesh = buildPlane(0x59616b, 0x101418, 0xb8402c);
  mesh.scale.setScalar(0.9); scene.add(mesh);
  const f = { mesh, pos: pos.clone(), prev: pos.clone(), dir: dir.clone().normalize(), vel: new V3(), speed, mode, t: 0, acc: 0, burst: 0,
    cool: rand(1, 2), roll: 0, alive: true, orbitA: rand(0, 6.28), ext: 0, whoosh: 0 };
  fighters.push(f);
  return f;
}
function killFighter(f, quiet) {
  if (!f.alive) return;
  f.alive = false;
  explode(f.pos, 1.3);
  if (!quiet) Sfx.explosion(1.1, f.pos.distanceTo(camera.position), panOf(f.pos));
  M.ftrKills++; M.pf += 400;
  addCredits(20, 'CAZA');
  msg('CAZA ENEMIGO DERRIBADO · +400', COL.A, 2);
}
const _fd = new V3(), _fv = new V3();
function updateFighters(dt) {
  const playing = state === 'play' && P.alive;
  const cfg = ftrCfg();
  // Despegues desde el portaaviones mientras te tenga en el radar
  for (const s of ships) {
    if (!s.launch || s.dead || !playing) continue;
    s.launchCool -= dt;
    const alive = fighters.reduce((a, f) => a + (f.alive ? 1 : 0), 0);
    if (s.launchCool <= 0 && P.detected && s.dist < 7500 && alive < s.launch + (LV.cap || 0)) {
      s.launchCool = rand(7, 10);
      const fwd = new V3(Math.sin(s.heading), 0.28, Math.cos(s.heading));
      spawnFighter(s.group.localToWorld(new V3(-s.B * 0.15, s.deckY + 3, s.L * 0.2)), fwd, 110, 'climb');
      msg('¡CAZA DESPEGANDO DEL PORTAAVIONES!', COL.R, 2.2); Sfx.fighterAlert();
    }
  }
  for (const f of fighters) {
    if (!f.alive) continue;
    f.t += dt; f.prev.copy(f.pos);
    if (f.jam > 0) { f.jam -= dt; f.burst = 0; if (f.mode !== 'climb') f.mode = 'patrol'; }
    const toP = _fv.copy(P.pos).sub(f.pos), d = toP.length();
    let tgtSpeed = cfg.speed;
    const des = _fd.copy(f.dir);
    if (f.mode === 'climb') { des.y = 0.35; des.normalize(); if (f.t > 3) f.mode = 'patrol'; }
    else {
      const canSee = playing && !P.cloaked && !P.submerged && !(f.jam > 0) && (P.detected || d < 2500);
      if (f.mode === 'patrol' && canSee && d < 7000) { f.mode = 'attack'; if (d < 4000) { msg('¡CAZA ENEMIGO ATACANDO!', COL.R, 2); Sfx.fighterAlert(); } }
      if (f.mode !== 'patrol' && !canSee) f.mode = 'patrol';
      if (f.mode === 'patrol') {
        f.orbitA += dt * 0.12;
        const c = fleetCenter(_e3);
        des.set(c.x + Math.sin(f.orbitA) * 1600, 520, c.z + Math.cos(f.orbitA) * 1600).sub(f.pos).normalize();
        tgtSpeed = cfg.speed * 0.75;
      } else if (f.mode === 'attack') {
        des.copy(P.pos).addScaledVector(P.vel, d / (BULLET_SPEED + 150)).sub(f.pos).normalize();
        const off = f.dir.angleTo(toP);
        f.cool -= dt;
        if (d < 1150 && d > 90 && off < 0.14 && f.cool <= 0) { f.burst = rand(0.5, 0.9); f.cool = rand(1.6, 2.4); if (playing) Sfx.gunsAlert(); }
        if (d < 140 || (off > 1.6 && d < 600)) { f.mode = 'extend'; f.ext = rand(2.5, 3.5); f.burst = 0; }
      } else if (f.mode === 'extend') {
        des.y = Math.max(des.y, 0.05); des.normalize();
        tgtSpeed = cfg.speed * 1.1;
        f.ext -= dt; if (f.ext <= 0) f.mode = 'attack';
      }
    }
    if (f.burst > 0) {
      f.burst -= dt; f.acc += dt * cfg.rate;
      while (f.acc >= 1) {
        f.acc -= 1;
        const fs = cfg.spread * (P.rollT > 0 ? 2.4 : 1);
        _dir.copy(f.dir); _dir.x += gauss() * fs; _dir.y += gauss() * fs; _dir.z += gauss() * fs; _dir.normalize();
        fireBullet(_b.copy(f.pos).addScaledVector(f.dir, 10), _dir.multiplyScalar(BULLET_SPEED).add(f.vel), cfg.dmg, 'Derribado por el cañón de un caza.');
      }
    }
    if (f.pos.y < 90) { des.y = Math.max(des.y, 0.45); des.normalize(); }
    const h0 = Math.atan2(f.dir.x, f.dir.z);
    rotateToward(f.dir, des, cfg.turn * dt);
    const yawRate = angDiff(Math.atan2(f.dir.x, f.dir.z), h0) / Math.max(dt, 1e-4);
    f.roll = lerp(f.roll, clamp(-yawRate * 1.4, -1.3, 1.3), 1 - Math.exp(-dt * 3));
    f.speed = approach(f.speed, tgtSpeed, 60 * dt);
    f.vel.copy(f.dir).multiplyScalar(f.speed);
    f.pos.addScaledVector(f.vel, dt);
    // Colisión con el misil (aproximación mínima dentro del frame)
    if (playing) {
      _a.copy(f.prev).sub(P.prevPos); _b.copy(f.vel).sub(P.vel);
      const vv = _b.lengthSq(), tt = vv > 0 ? clamp(-_a.dot(_b) / vv, 0, dt) : 0;
      if (_a.addScaledVector(_b, tt).length() < 8) { killFighter(f); lose('Colisión con un caza enemigo (derribado).', 'boom'); continue; }
      f.whoosh -= dt;
      if (d < 260 && f.whoosh <= 0) { Sfx.jet(d, panOf(f.pos)); f.whoosh = 2.5; }
    }
    f.mesh.position.copy(f.pos);
    f.mesh.lookAt(_e1.copy(f.pos).sub(f.dir));
    f.mesh.rotateZ(f.roll);
  }
  fighters = fighters.filter((f) => { if (!f.alive) scene.remove(f.mesh); return f.alive; });
}

// ---------------------------------------------------------------------
//  Apoyo aéreo: ataque de precisión, bombardeo de alta cota y nuclear
// ---------------------------------------------------------------------
const SUP = {
  prec: { key: '1', name: 'PRECISIÓN', long: 'ATAQUE AÉREO DE PRECISIÓN' },
  alto: { key: '2', name: 'ALTA COTA', long: 'BOMBARDEO DE ALTA COTA' },
  nuke: { key: '3', name: 'NUCLEAR', long: 'ATAQUE NUCLEAR' },
};
const SUP_KEYS = ['prec', 'alto', 'nuke'];
let strikes = [];
const bombProto = (() => {
  const g = new THREE.Group(), dk = lam(0x2e3338), ol = lam(0x5a6244);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 3.2, 6), ol); b.rotation.x = Math.PI / 2; g.add(b);
  const n = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 6), dk); n.rotation.x = Math.PI / 2; n.position.z = 2.2; g.add(n);
  for (const r of [0, Math.PI / 2]) { const f = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 0.7), dk); f.position.z = -1.5; f.rotation.z = r; g.add(f); }
  g.scale.setScalar(1.6);
  return g;
})();
function nearestObjective(from = P.pos) {
  let best = null, bd = Infinity;
  for (const s of ships) { if (s.dead || !s.obj) continue; const d = s.group.position.distanceTo(from); if (d < bd) { bd = d; best = s; } }
  if (!best) for (const s of ships) { if (s.dead) continue; const d = s.group.position.distanceTo(from); if (d < bd) { bd = d; best = s; } }
  return best;
}
function callSupport(kind, free = false) {
  if (state !== 'play' || !P.alive) return;
  if (!free && M.sup[kind] <= 0) { Sfx.error(); msg(`${SUP[kind].long}: NO DISPONIBLE`, COL.R, 1.6); return; }
  if (!free && strikes.some((s) => s.kind === kind)) { Sfx.error(); msg('ESE APOYO YA ESTÁ EN CURSO', COL.R, 1.4); return; }
  const tgt = target && !target.dead ? target : nearestObjective();
  if (!tgt) return;
  if (!free) M.sup[kind]--;
  Sfx.radio();
  const c = tgt.group.position;
  const toT = new V3(c.x - P.pos.x, 0, c.z - P.pos.z).normalize();
  const side = new V3(-toT.z, 0, toT.x);
  if (kind === 'prec') {
    const jets = [];
    for (let i = 0; i < 2; i++) {
      const m = buildPlane(0x8a96a3, 0x1a1e24); scene.add(m);
      const pos = c.clone().addScaledVector(toT, (free ? -1900 : -3300) - i * 80).addScaledVector(side, (i ? 1 : -1) * 90); pos.y = 620 + i * 40;
      jets.push({ mesh: m, pos, dir: toT.clone(), speed: 420, dropped: false, after: 0 });
    }
    strikes.push({ kind, t: 0, ship: tgt, jets, bombs: [] });
    msg(`${free ? 'HALCÓN: BLANCO ILUMINADO · CAZAS EN CAMINO' : SUP.prec.long} → ${tgt.name} · ≈${free ? 5 : 8} s`, COL.A, 3);
  } else if (kind === 'alto') {
    const m = buildPlane(0x3d434a, 0x101418); m.scale.setScalar(2.4); scene.add(m);
    const pos = c.clone().addScaledVector(toT, -2600); pos.y = 2600;
    strikes.push({ kind, t: 0, ship: tgt, mesh: m, pos, dir: toT.clone(), speed: 300, drops: 0, dropT: 0, bombs: [], hit: new Set(), trailT: 0 });
    msg(`${SUP.alto.long} · BOMBARDERO A 2600 m`, COL.A, 3);
  } else {
    strikes.push({ kind, t: 0, T: 9, ship: tgt, warhead: null, from: null, at: null, bombs: [] });
    msg('ATAQUE NUCLEAR AUTORIZADO · DETONACIÓN EN 9 s', COL.R, 3.5);
    msg(`ALÉJATE MÁS DE ${fmtDist(NUKE_DMG * 0.9)} DEL PUNTO CERO`, COL.R, 4);
    Sfx.siren();
  }
}
function bombImpact(p, ship, size = 1.6) {
  explode(p, size);
  Sfx.explosion(size * 0.8, p.distanceTo(camera.position), panOf(p));
  if (p.y < 3) splash(p, 1.2);
}
// ¿Cae el punto p dentro (o muy cerca) de algún buque vivo?
function shipAt(p, margin) {
  for (const s of ships) {
    if (s.dead || s.group.position.distanceTo(p) > s.L * 0.6 + margin + 20) continue;
    _l.copy(p); s.group.worldToLocal(_l);
    for (const bx of s.boxes) if (inBox(_l, bx, margin)) return s;
  }
  return null;
}
function updateStrikes(dt) {
  for (const st of strikes) {
    st.t += dt;
    if (st.kind === 'prec') updatePrecision(st, dt);
    else if (st.kind === 'alto') updateHighBomb(st, dt);
    else {
      const left = Math.ceil((st.T || 9) - st.t);
      if (left !== st.lastN && left > 0 && left <= 9 && state === 'play') { st.lastN = left; Sfx.nukeCount(left); }
      updateNukeStrike(st, dt);
    }
  }
  strikes = strikes.filter((st) => {
    if (!st.done) return true;
    if (st.jets) for (const j of st.jets) scene.remove(j.mesh);
    if (st.mesh) scene.remove(st.mesh);
    for (const b of st.bombs) if (b.mesh) scene.remove(b.mesh);
    if (st.warhead) scene.remove(st.warhead);
    return false;
  });
}
function updatePrecision(st, dt) {
  const ship = st.ship;
  for (const j of st.jets) {
    if (!j.dropped) {
      const aim = _a.copy(ship.group.position).addScaledVector(ship.vel, 1.2);
      _des.set(aim.x - j.pos.x, 0, aim.z - j.pos.z);
      const hd = _des.length();
      _des.normalize(); rotateToward(j.dir, _des, 0.8 * dt);
      if (hd < 700 || ship.dead) {
        j.dropped = true;
        if (!ship.dead) {
          const alive = ship.ciws.filter((c) => !c.dead);
          const c = alive[st.bombs.length % Math.max(1, alive.length)] || null;
          const m = bombProto.clone(); scene.add(m);
          st.bombs.push({ mesh: m, pos: j.pos.clone().add(_e1.set(0, -3, 0)), dir: j.dir.clone().add(_e1.set(0, -0.3, 0)).normalize(), speed: 300, ciws: c, last: st.bombs.length === 1, alive: true });
          Sfx.beep(700, 0.25, 'sine', 0.05, -400);
        }
      }
    } else {
      j.after += dt;
      j.dir.y = approach(j.dir.y, 0.45, dt * 0.4); j.dir.normalize();
    }
    j.pos.addScaledVector(j.dir, j.speed * dt);
    j.mesh.position.copy(j.pos); j.mesh.lookAt(_e1.copy(j.pos).sub(j.dir));
    if (j.dropped) j.mesh.rotateZ(Math.min(0.6, j.after * 0.4));
  }
  for (const b of st.bombs) {
    if (!b.alive) continue;
    const aim = b.ciws && !b.ciws.dead ? b.ciws.base.getWorldPosition(_a) : aimPointOf(ship, _a);
    _des.copy(aim).sub(b.pos);
    const d = _des.length();
    rotateToward(b.dir, _des.normalize(), 2.6 * dt);
    b.speed = Math.min(460, b.speed + 120 * dt);
    b.pos.addScaledVector(b.dir, b.speed * dt);
    b.mesh.position.copy(b.pos); b.mesh.quaternion.setFromUnitVectors(ZF, b.dir);
    if (Math.random() < 0.5) smoke.spawn(b.pos, _e2.set(0, 0, 0), 0.8, 0.5, 1.6, 0xdedede, 0x9a9a9a, 0, 0);
    if (d < 6 || b.pos.y < 0.5) {
      b.alive = false; scene.remove(b.mesh); b.mesh = null;
      bombImpact(aim.clone(), ship, 1.8);
      if (!ship.dead) {
        if (b.ciws) killCiws(b.ciws);
        if (b.last) damageShip(ship, 1, aim.clone());
        else msg(`CIWS DEL ${ship.name} DESTRUIDO`, COL.A, 2);
      }
    }
  }
  if (st.jets.every((j) => j.dropped && j.after > 9) && st.bombs.every((b) => !b.alive)) st.done = true;
}
function updateHighBomb(st, dt) {
  st.pos.addScaledVector(st.dir, st.speed * dt);
  st.mesh.position.copy(st.pos); st.mesh.lookAt(_e1.copy(st.pos).sub(st.dir));
  st.trailT -= dt;
  if (st.trailT <= 0) {           // estelas de condensación
    st.trailT = 0.06;
    const side = _e3.set(-st.dir.z, 0, st.dir.x);
    for (const k of [-1, 1]) smoke.spawn(_e1.copy(st.pos).addScaledVector(side, k * 14).addScaledVector(st.dir, -20), _e2.set(0, 0, 0), 7, 4, 14, 0xffffff, 0xd8dde2, 0, 0).near = 0;
  }
  const c = st.ship.dead ? st.ship.group.position : st.ship.group.position;
  const along = (st.pos.x - c.x) * st.dir.x + (st.pos.z - c.z) * st.dir.z;
  if (st.drops < 12 && along > -1500) {
    st.dropT -= dt;
    if (st.dropT <= 0) {
      st.dropT = 0.13; st.drops++;
      const T = 4.4 + rand(0, 0.5);
      const near = ships.filter((s) => !s.dead && s.group.position.distanceTo(c) < 900);
      let end;
      if (near.length && Math.random() < 0.55) {
        const s = near[st.drops % near.length];
        end = s.group.localToWorld(new V3(gauss() * s.B * 0.6, 0, rand(-0.55, 0.55) * s.L)).addScaledVector(s.vel, T);
      } else end = c.clone().add(_e1.set(gauss() * 160, 0, gauss() * 160)).addScaledVector(st.ship.vel, T);
      end.y = 2;
      const m = bombProto.clone(); m.scale.setScalar(2.2); scene.add(m);
      st.bombs.push({ mesh: m, from: st.pos.clone(), end, t: 0, T, alive: true, pos: st.pos.clone() });
      if (st.drops === 1) msg('BOMBAS FUERA', COL.A, 2);
    }
  }
  for (const b of st.bombs) {
    if (!b.alive) continue;
    b.t += dt;
    const k = Math.min(1, b.t / b.T);
    _e1.lerpVectors(b.from, b.end, k); _e1.y = lerp(b.from.y, b.end.y, k * k);
    _e2.copy(_e1).sub(b.pos);
    b.pos.copy(_e1);
    b.mesh.position.copy(b.pos);
    if (_e2.lengthSq() > 1e-6) b.mesh.quaternion.setFromUnitVectors(ZF, _e2.normalize());
    if (k >= 1) {
      b.alive = false; scene.remove(b.mesh); b.mesh = null;
      const s = shipAt(_e3.copy(b.end).setY(6), 8);
      if (s) {
        const p = aimPointOf(s, new V3()); p.lerp(b.end, 0.6); p.y = s.H + 2;
        bombImpact(p, s, 2);
        if (!st.hit.has(s)) { st.hit.add(s); damageShip(s, 1, p); }
      } else { splash(b.end, 1.5); fire.spawn(b.end, _e2.set(0, 30, 0), 0.5, 4, 8, 0xfff2a0, 0xff4010, 1, 0); if (Math.random() < 0.4) Sfx.explosion(0.6, b.end.distanceTo(camera.position), panOf(b.end)); }
    }
  }
  if (st.drops >= 12 && st.bombs.every((b) => !b.alive) && st.t > 20) st.done = true;
  if (st.t > 40) st.done = true;
}
function updateNukeStrike(st, dt) {
  const left = st.T - st.t;
  if (left < 2.2 && !st.warhead) {
    st.at = fleetCenter(new V3());
    st.at.y = 60;                                 // detonación aérea
    st.from = st.at.clone().add(_e1.set(0, 2600, 0));
    st.warhead = bombProto.clone(); st.warhead.scale.setScalar(2.6); scene.add(st.warhead);
    Sfx.beep(1200, 2.0, 'sine', 0.07, -1000);
    // La defensa SAM puede interceptar la ojiva: más probable cuantos más buques con SAM sigan a flote
    const sams = ships.filter((s) => s.sam && !s.dead);
    st.wt = { pos: st.from.clone(), vel: new V3(0, -1200, 0), alive: true };
    st.intercept = Math.random() < Math.min(0.8, 0.2 * sams.length);
    if (sams.length) { launchSam(sams[0]); interceptors[interceptors.length - 1].target = st.wt; }
    msg(`OJIVA EN CAÍDA · RIESGO DE INTERCEPCIÓN ${Math.round(Math.min(0.8, 0.2 * sams.length) * 100)} %`, COL.A, 2.5);
  }
  if (st.warhead) {
    const k = clamp(1 - left / 2.2, 0, 1);
    st.warhead.position.lerpVectors(st.from, st.at, k * k);
    st.warhead.quaternion.setFromUnitVectors(ZF, _e1.set(0, -1, 0));
    st.wt.pos.copy(st.warhead.position);
    if (st.intercept && left <= 1.0) {
      st.done = true; st.wt.alive = false;
      explode(st.warhead.position, 3);
      Sfx.explosion(2, st.warhead.position.distanceTo(camera.position), panOf(st.warhead.position));
      msg('¡OJIVA NUCLEAR INTERCEPTADA POR LA DEFENSA SAM!', COL.R, 3.5);
      return;
    }
  }
  if (left <= 0) {
    st.done = true;
    nukeBlast(st.at || fleetCenter(new V3()), NUKE_KILL * 1.2, NUKE_DMG * 1.1);
    if (state === 'play' && P.alive && P.pos.distanceTo(st.at) < NUKE_DMG * 0.9) lose('Alcanzado por la detonación nuclear aliada.', 'nuke');
  }
}

// ---------------------------------------------------------------------
//  Detonación nuclear: destello, bola de fuego, onda de choque y hongo
// ---------------------------------------------------------------------
let fxObjs = [], nukeFlash = 0, lastNuke = null;
const nukeCam = { pos: new V3(), at: new V3() };
function nukeBlast(pos, killR, dmgR) {
  pos = pos.clone(); pos.y = Math.max(pos.y, 2);
  nukeFlash = 1.5; M.nukesUsed++;
  lastNuke = { pos: pos.clone(), t: 0 };
  for (const s of ships) {
    if (s.dead) continue;
    const d = Math.hypot(s.group.position.x - pos.x, s.group.position.z - pos.z);
    if (d < killR) damageShip(s, 99, s.group.localToWorld(new V3(0, s.H, 0)));
    else if (d < dmgR) damageShip(s, 1, null);
  }
  for (const f of fighters) if (f.alive && f.pos.distanceTo(pos) < dmgR) killFighter(f, true);
  for (const m of interceptors) if (m.alive && m.pos.distanceTo(pos) < dmgR) { m.alive = false; explode(m.pos, 0.8); }
  for (const b of bullets) if (b.alive && b.pos.distanceTo(pos) < dmgR) b.alive = false;
  const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.position.copy(pos); scene.add(m); return m; };
  const fb = mk(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfff6d0, fog: false, transparent: true }));
  const ring = mk(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 4;
  const dome = mk(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.45, depthWrite: false }));
  const capMat = lam(0x8a6650, { fog: false, emissive: new THREE.Color(0xff7a20) });
  const stemMat = lam(0x6a5444, { fog: false, emissive: new THREE.Color(0xff5010) });
  const stem = mk(new THREE.CylinderGeometry(0.55, 1, 1, 9, 3), stemMat);
  const cap = mk(new THREE.IcosahedronGeometry(1, 1), capMat);
  const skirt = mk(new THREE.TorusGeometry(1, 0.35, 5, 12), capMat);
  skirt.rotation.x = Math.PI / 2;
  stem.scale.set(1, 1, 1); cap.scale.setScalar(1); skirt.scale.setScalar(1);
  let shocked = false;
  fxObjs.push({ objs: [fb, ring, dome, stem, cap, skirt], t: 0, update(dt) {
    const t = (this.t += dt);
    // Bola de fuego
    const fr = Math.min(1, t / 1.4);
    fb.scale.setScalar(20 + 320 * Math.sqrt(fr));
    fb.position.y = pos.y + t * 60;
    fb.material.color.setRGB(1, lerp(0.96, 0.45, Math.min(1, t / 3)), lerp(0.82, 0.1, Math.min(1, t / 2.5)));
    fb.material.opacity = t < 3 ? 1 : Math.max(0, 1 - (t - 3) / 3);
    fb.visible = fb.material.opacity > 0.01;
    // Onda de choque sobre el agua
    const R = Math.min(5000, 60 + t * 1100);
    ring.scale.setScalar(R); ring.material.opacity = Math.max(0, 0.9 - t / 5);
    const camD = Math.hypot(camera.position.x - pos.x, camera.position.z - pos.z);
    if (!shocked && R >= camD) { shocked = true; P.shake = Math.min(1.6, P.shake + 1.4 * clamp(2500 / Math.max(camD, 1), 0.4, 1)); Sfx.rumble(camD); }
    // Cúpula de condensación
    dome.scale.setScalar(40 + Math.min(1, t / 2.2) * 950); dome.material.opacity = Math.max(0, 0.45 - t / 4.5);
    // Hongo
    const h = Math.min(1, t / 11);
    const top = pos.y + 80 + 1150 * Math.sqrt(h);
    stem.scale.set(70 + 40 * h, top - pos.y, 70 + 40 * h); stem.position.y = (top + pos.y) / 2;
    cap.scale.set(260 + 300 * h, 150 + 120 * h, 260 + 300 * h); cap.position.y = top;
    skirt.scale.set(240 + 260 * h, 240 + 260 * h, 120 + 80 * h); skirt.position.y = top - 90 - 60 * h;
    const glow = Math.max(0, 1 - t / 9);
    capMat.emissive.setRGB(glow, glow * 0.45, glow * 0.12); stemMat.emissive.setRGB(glow * 0.9, glow * 0.3, glow * 0.05);
    stem.visible = cap.visible = skirt.visible = t > 0.6;
    if (t < 6 && Math.random() < 0.6) {
      const a = rand(0, 6.28), r = rand(80, 500) * Math.min(1, t / 2 + 0.2);
      smoke.spawn(_e1.set(pos.x + Math.cos(a) * r, 8, pos.z + Math.sin(a) * r), _e2.set(Math.cos(a) * 60, rand(10, 40), Math.sin(a) * 60), rand(4, 7), 30, 90, 0x8a7a6a, 0x4a4440, 0.2, -2).near = 0;
    }
    return t < 60;
  } });
  Sfx.nuke(pos.distanceTo(camera.position));
}
function updateFx(dt) {
  nukeFlash = Math.max(0, nukeFlash - dt * 0.7);
  if (lastNuke) lastNuke.t += dt;
  fxObjs = fxObjs.filter((f) => { if (f.update(dt)) return true; for (const o of f.objs) scene.remove(o); return false; });
}
// Misil ATÓMICO: detona donde esté (al impactar o con E)
function detonateMissile(point) {
  const pos = point.clone();
  P.alive = false; state = 'impact'; endT = 0; endShip = null;
  impactInfo = { text: 'DETONACIÓN NUCLEAR', color: COL.R };
  const back = _e1.set(-P.fwd.x, 0, -P.fwd.z);
  if (back.lengthSq() < 1e-4) back.set(0, 0, 1);
  back.normalize();
  nukeCam.pos.copy(pos).addScaledVector(back, 3600).setY(260);
  nukeCam.at.copy(pos).setY(500);
  camMode = 'nuke';
  nukeBlast(pos, NUKE_KILL, NUKE_DMG);
  for (const m of interceptors) if (m.target === 'P') m.target = null;
  unlockPointer();
}

// ---------------------------------------------------------------------
//  Fin de misión
// ---------------------------------------------------------------------
function objectivesLeft() { return ships.reduce((a, s) => a + (s.obj && !s.dead ? 1 : 0), 0); }
function shipHit(s, crit, point) {
  if (MT.nuke) return detonateMissile(point);
  P.alive = false;
  state = 'impact'; endT = 0; endShip = s; P.critical = crit;
  if (P.submerged) { crit = true; P.critical = true; msg('¡IMPACTO BAJO LA LÍNEA DE FLOTACIÓN!', COL.A, 3); }
  const r = damageShip(s, MT.dmg + (crit ? MT.crit + (own('perforante') ? 1 : 0) : 0), point);
  M.hits++;
  if (crit) { M.crits++; M.pc += 500; addCredits(15, 'CRÍTICO'); }
  M.pi += Math.round(P.hp) * 5;
  const res = r === 2 ? (s.static ? shipWord(s, 'DESTRUIDO', 'DESTRUIDA') : shipWord(s, 'HUNDIDO', 'HUNDIDA')) : `DAÑADO ${s.maxHp - s.hp}/${s.maxHp}`;
  impactInfo = { text: `${crit ? 'IMPACTO CRÍTICO' : 'IMPACTO'} · ${s.name}${s.obj ? '' : ' (ESCOLTA)'} ${res}`, color: s.obj ? COL.A : COL.G };
  orbitShip = s;
  startImpactCine(s, point, crit, r === 2);
  endT = -(IC.HIT + IC.FREEZE + IC.SLOW + IC.BLEND);        // la evaluación de daños empieza al acabar la cinemática
  for (const m of interceptors) if (m.target === 'P') m.target = null;
  unlockPointer();
}

// ---------------------------------------------------------------------
//  Cinemática de impacto contra un buque:
//  cámara lenta del misil llegando al casco → impact frames con la imagen congelada → explosión a cámara
//  lenta que recupera la velocidad mientras la cámara retrocede → fundido a la cámara de evaluación
// ---------------------------------------------------------------------
const IC = { HIT: 0.95, FREEZE: 0.32, SLOW: 2.4, BLEND: 1.1 };   // segundos reales de cada fase
let impCine = null;
const _icM = new V3(), _icP = new V3(), _icQ = new THREE.Quaternion();
function startImpactCine(s, point, crit, sunk) {
  const fwd = P.fwd.clone(), fh = new V3(fwd.x, 0, fwd.z);
  if (fh.lengthSq() < 1e-4) fh.set(0, 0, -1);
  fh.normalize();
  const side = new V3(-fh.z, 0, fh.x);
  if (side.dot(_e1.copy(s.group.position).sub(point)) > 0) side.negate();     // cámara por fuera del casco
  const D = Math.max(220, P.speed) * IC.HIT * 0.07;
  impCine = { t: 0, s, point: point.clone(), fwd, fh, side, crit, sunk, D, boomed: false };
  _icM.copy(point).addScaledVector(fwd, -D);
  const base = impBase(impCine, _e1);
  orbitT = 0; orbitAng0 = Math.atan2(base.x - s.group.position.x, base.z - s.group.position.z);
  camMode = 'impcine';
  Sfx.impactApproach(IC.HIT);
}
function impBase(c, out) {
  out.copy(c.point).addScaledVector(c.fh, -15).addScaledVector(c.side, 24);
  out.y = Math.max(c.point.y + 4, 5);
  return out;
}
function updateImpactCine(dt) {
  const c = impCine; c.t += dt;
  if (c.t < IC.HIT) {
    timeScale = 0.07;
    _icM.copy(c.point).addScaledVector(c.fwd, -c.D * (1 - c.t / IC.HIT));
    rocketPlume(_icM, c.fwd, _e2.copy(c.fwd).multiplyScalar(P.speed * 0.07), dt, 1.6);
    return;
  }
  if (!c.boomed) { c.boomed = true; trailOn = false; impactCore(c); }
  const e = c.t - IC.HIT;
  if (!c.blasted && e >= IC.FREEZE) { c.blasted = true; shipBlast(c); }
  timeScale = e < IC.FREEZE ? 0 : lerp(0.12, 1, smooth(clamp((e - IC.FREEZE) / IC.SLOW, 0, 1)));
  if (e > IC.FREEZE + IC.SLOW + IC.BLEND) { impCine = null; timeScale = 1; camMode = 'orbit'; }
}
function impactCam(dt) {
  const c = impCine, e = c.t - IC.HIT;
  setNear(0.3);
  const base = impBase(c, _cp1);
  if (c.t < IC.HIT) {
    const k = c.t / IC.HIT;
    base.addScaledVector(c.fh, k * 3);                                     // dolly lento acompañando al misil
    lookPose(base, _cp2.lerpVectors(_icM, c.point, 0.3 + 0.55 * smooth(k)), camera.position, camera.quaternion);
    setFov(lerp(42, 30, k), 0);
  } else {
    // La cámara retrocede y sube siguiendo la bola de fuego
    const k = smooth(clamp((e - IC.FREEZE * 0.5) / (IC.SLOW + 0.6), 0, 1));
    const away = _e1.copy(base).sub(c.point).normalize();
    const pos = _cp3.copy(c.point).addScaledVector(away, lerp(38, 125, k)); pos.y += lerp(2, 40, k);
    lookPose(pos, _cp2.copy(c.point).setY(c.point.y + lerp(3, 18, k)), _icP, _icQ);
    const be = smooth(clamp((e - IC.FREEZE - IC.SLOW) / IC.BLEND, 0, 1));   // fundido hacia la órbita
    if (be > 0) { orbitT += dt; orbitPose(_e2, _cq1); _icP.lerp(_e2, be); _icQ.slerp(_cq1, be); }
    camera.position.copy(_icP); camera.quaternion.copy(_icQ);
    setFov(lerp(e < IC.FREEZE ? lerp(34, 38, e / IC.FREEZE) : lerp(38, 50, k), 60, be), 0);
    // Temblor: seco durante el congelado, fuerte al reanudar y se amortigua
    const amp = e < IC.FREEZE ? 0.35 : 2.2 * Math.exp(-(e - IC.FREEZE) * 1.5);
    camera.position.add(_e1.set(rand(-amp, amp), rand(-amp, amp), rand(-amp, amp)));
  }
}
function orbitPose(outPos, outQ) {
  const c = orbitShip.group.position, ang = orbitAng0 + orbitT * 0.18, r = orbitShip.L * 1.7 + 70;
  outPos.set(c.x + Math.sin(ang) * r, 30 + orbitShip.L * 0.22, c.z + Math.cos(ang) * r);
  lookPose(outPos, _e3.set(c.x, 8 - orbitShip.sink * 0.3, c.z), outPos, outQ);
}
// Explosión del buque: destello, bola de fuego que sube y se enfría, humo negro, onda en el agua,
// espuma, brasas, cascotes y explosiones secundarias. Todo en tiempo del mundo (va a cámara lenta).
// Instante del impacto (imagen congelada): solo un núcleo al rojo blanco y la luz, para que en los impact
// frames se lean las siluetas del buque y del fogonazo
function impactCore(c) {
  Sfx.shipBoom(c.sunk, c.crit);
  glowFx.spawn(c.point, _e2.set(0, 0, 0), 0.5, 3, 9, 0xffffff, 0xffd080, 1, 0.3);
  glowFx.spawn(c.point, _e2.set(0, 0, 0), 0.6, 6, 16, 0xfff0c0, 0xff7020, 0.7, 0);
  blastLight.position.copy(c.point).addScaledVector(c.side, 6).y += 5; blastLight.intensity = 300;
}
function shipBlast(c) {
  const p = c.point, s = c.s, big = c.sunk ? 1.35 : 1, up = _e3.set(0, 1, 0);
  // Luz de la explosión sobre el casco y el mar
  blastLight.position.copy(p).addScaledVector(c.side, 6).y += 5;
  fxObjs.push({ objs: [], t: 0, update(dt) {
    this.t += dt; blastLight.intensity = 260 * big * Math.exp(-this.t * 1.2) * (0.75 + Math.random() * 0.5);
    if (this.t > 4.5) { blastLight.intensity = 0; return false; }
    return true;
  } });
  // Destello central y núcleo
  glowFx.spawn(p, _e2.set(0, 0, 0), 0.35, 14 * big, 70 * big, 0xffffff, 0xffc070, 1, 0);
  glowFx.spawn(p, _e2.set(0, 4, 0), 0.9, 10 * big, 38 * big, 0xfff4d0, 0xff6a10, 1, 0, 1, -3);
  // Bola de fuego: lóbulos que salen, frenan, suben y se enfrían
  for (let i = 0; i < 80 * big; i++) {
    const d = randDir(); d.y = Math.abs(d.y) * 0.9 + 0.08; d.addScaledVector(c.side, 0.35).normalize();
    const f = glowFx.spawn(_e1.copy(p).addScaledVector(d, rand(0, 4)), _e2.copy(d).multiplyScalar(rand(8, 38) * big),
      rand(1, 2.4), rand(5, 9) * big, rand(15, 30) * big, 0xfff4dc, 0xff3008, rand(0.5, 0.8), 0, 1.7, -5, rand(0, 0.12));
    f.ck = 1.4; f.near = 20;
  }
  // Humo negro espeso que sale de la bola de fuego y sube en columna
  for (let i = 0; i < 70 * big; i++) {
    const d = randDir(); d.y = Math.abs(d.y); d.addScaledVector(c.side, -0.2);
    const sp = softFx.spawn(_e1.copy(p).addScaledVector(d, rand(0, 7)), _e2.copy(d).multiplyScalar(rand(5, 18)).addScaledVector(up, rand(4, 12)),
      rand(5, 9), rand(8, 14) * big, rand(30, 52) * big, 0x6e4a32, 0x232120, 0.92, 0, 0.9, -2.2, rand(0.12, 0.7));
    sp.ck = 1.6; sp.near = 30;
  }
  // Onda de choque: esfera en el aire y anillo sobre el agua
  const mk = (geo, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide })); scene.add(m); return m; };
  const shell = mk(new THREE.IcosahedronGeometry(1, 2), 0.3); shell.position.copy(p);
  const ring = mk(new THREE.RingGeometry(0.86, 1, 48), 0.8); ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.5, p.z);
  fxObjs.push({ objs: [shell, ring], t: 0, update(dt) {
    const t = (this.t += dt);
    shell.scale.setScalar(4 + t * 220 * big); shell.material.opacity = Math.max(0, 0.3 - t * 1.1);
    ring.scale.setScalar(6 + t * 140 * big); ring.material.opacity = Math.max(0, 0.8 - t * 0.6);
    return t < 1.4;
  } });
  // Espuma y agua levantada junto al casco
  const wp = _cp4.set(p.x, 0.8, p.z).addScaledVector(c.side, Math.min(12, s.B * 0.6));
  for (let i = 0; i < 46 * big; i++) {
    const a = rand(0, 6.28), v = rand(8, 40);
    softFx.spawn(_e1.copy(wp).add(_e2.set(rand(-4, 4), 0, rand(-4, 4))), _e2.set(Math.cos(a) * v, rand(10, 42), Math.sin(a) * v).addScaledVector(c.side, 12),
      rand(1.8, 3.2), rand(3, 6), rand(14, 26), 0xffffff, 0xc4d2dc, 0.85, 0, 0.5, 16, rand(0, 0.15));
  }
  // Brasas y metralla incandescente
  for (let i = 0; i < 110 * big; i++) {
    const d = randDir(); d.y = Math.abs(d.y) + 0.15;
    glowFx.spawn(p, _e2.copy(d.normalize()).multiplyScalar(rand(30, 130)), rand(0.8, 2.6), rand(0.9, 1.8), 0.4, 0xfff0b0, 0xff3000, 1, 0.2, 0.6, 30).ck = 1.2;
  }
  for (let i = 0; i < 18 * big; i++)
    debris.spawn(p, randDir().multiplyScalar(rand(30, 90)).add(_e2.set(0, 35, 0)), 5, rand(1, 2.6), rand(1, 2.6), 0x2e2e2e, 0x121212, 0.15, 22, rand(4, 10));
  // Explosiones secundarias por el casco
  const sec = c.sunk ? [0.45, 0.8, 1.25, 1.9] : [0.6, 1.3];
  fxObjs.push({ objs: [], t: 0, k: 0, update(dt) {
    this.t += dt;
    while (this.k < sec.length && this.t >= sec[this.k]) {
      this.k++;
      const q = s.group.localToWorld(new V3(rand(-s.B * 0.35, s.B * 0.35), rand(s.H * 0.8, s.H + 6), rand(-s.L * 0.35, s.L * 0.35)));
      explode(q, rand(0.7, 1));
      for (let j = 0; j < 14; j++) { const d = randDir(); d.y = Math.abs(d.y); glowFx.spawn(q, d.multiplyScalar(rand(6, 22)), rand(0.6, 1.3), rand(4, 7), rand(10, 18), 0xfff0c8, 0xff3a08, 0.7, 0, 1.5, -4).ck = 1.4; }
      for (let j = 0; j < 10; j++) { const d = randDir(); d.y = Math.abs(d.y); softFx.spawn(q, d.multiplyScalar(rand(3, 10)).add(_e2.set(0, 8, 0)), rand(4, 7), 8, rand(22, 36), 0x5a4232, 0x222120, 0.85, 0, 0.8, -2, 0.1).ck = 1.6; }
      Sfx.explosion(1.5, q.distanceTo(camera.position), panOf(q), true);
    }
    return this.k < sec.length;
  } });
}

function lose(reason, kind) {
  if (state !== 'play') return;
  P.alive = false; state = 'lost'; endT = 0; endReason = reason;
  if (kind === 'sea') { splash(P.pos, 2.2); Sfx.splash(); }
  else if (kind !== 'nuke') { explode(P.pos, kind === 'ground' ? 2 : 1.4); Sfx.explosion(1.6, 0); }
  camMode = 'static';
  for (const m of interceptors) if (m.target === 'P') m.target = null;
  unlockPointer();
}

// Todos los objetivos destruidos con el misil aún en vuelo (por un apoyo aéreo)
function clearedInFlight() {
  P.alive = false; state = 'impact'; endT = 0;
  impactInfo = { text: 'TODOS LOS OBJETIVOS DESTRUIDOS', color: COL.A };
  if (camMode !== 'nuke') { camMode = 'orbit'; orbitShip = lastKilled || ships[0]; orbitT = 0; orbitAng0 = rand(0, 6); }
  for (const m of interceptors) if (m.target === 'P') m.target = null;
  unlockPointer();
}

// Fin de un lanzamiento: siguiente misil, victoria o derrota
function afterSortie() {
  if (state !== 'impact' && state !== 'lost') return;
  if (impCine) { if (!impCine.boomed) impactCore(impCine); if (!impCine.blasted) shipBlast(impCine); impCine = null; timeScale = 1; }
  M.time += missionT;
  if (objectivesLeft() === 0) return missionWon();
  if (M.arsenal <= 0) return missionLost();
  state = 'rearm'; specks.visible = false;
  camMode = 'orbit'; orbitShip = nearestObjective(M.launchPt) || ships[0]; orbitT = 0; orbitAng0 = rand(0, 6);
  buildRearm();
  showScreen('rearm');
  Sfx.open();
}

function missionScoreRows(extra) {
  const rows = [];
  if (M.pk) rows.push([`Buques destruidos ×${M.kills + M.escKills}`, M.pk]);
  if (M.pc) rows.push([`Impactos críticos ×${M.crits}`, M.pc]);
  if (M.pi) rows.push(['Integridad de los misiles', M.pi]);
  if (M.pf) rows.push([`Cazas derribados ×${M.ftrKills}`, M.pf]);
  return rows.concat(extra || []);
}
function resultRows(rows, totalLabel, total) {
  const box = $('resRows'); box.innerHTML = '';
  rows.forEach(([k, v], i) => box.insertAdjacentHTML('beforeend', `<div style="--i:${i}"><span>${k}</span><span>${v}</span></div>`));
  if (totalLabel) box.insertAdjacentHTML('beforeend', `<div class="amber" style="--i:${rows.length}"><span>${totalLabel}</span><span class="roll" data-v="${total}">${total}</span></div>`);
}
function openResult(title, sub, grade, red) {
  state = 'result'; endT = 0;
  if (camMode !== 'nuke') { camMode = 'orbit'; orbitShip = lastKilled || endShip || ships[0]; orbitT = 0; }
  specks.visible = false;
  $('resTitle').textContent = title; $('resTitle').classList.toggle('red', !!red);
  $('resSub').textContent = sub; $('resGrade').textContent = grade;
  showScreen('result');
  rollNumbers($('result'));
  if (red) Sfx.error(); else Sfx.confirm();
}
function missionWon() {
  endWin = true;
  const next = $('btnNext');
  if (endless()) {
    const n = M.wave, bonus = 500 * n;
    const waveScore = missionScoreRows().reduce((a, r) => a + r[1], 0) + bonus;
    M.runScore += waveScore;
    // Recompensas de la oleada
    const rw = [['Misiles', 2]];
    M.arsenal += 2; M.sup.prec++;
    if (n % 2 === 0) { M.sup.alto++; rw.push(['Bombardeo de alta cota', 1]); }
    if (n % 3 === 0) { M.nukes++; rw.push(['Misil ATÓMICO', 1]); }
    if (n % 5 === 0) { M.sup.nuke++; rw.push(['Ataque nuclear', 1]); }
    rw.splice(1, 0, ['Ataque de precisión', 1]);
    resultRows(missionScoreRows([[`Bonificación de oleada ${n}`, bonus]]).concat(
      [['— RECOMPENSAS —', ''], ...rw.map(([k, v]) => [k, '+' + v]), ['Arsenal para la siguiente', `${M.arsenal} misiles`]]), 'PUNTUACIÓN TOTAL', M.runScore);
    const wb = 50 + 10 * n; addCredits(wb, 'OLEADA');
    creditRows([[`Oleada ${n} superada`, wb]]);
    next.style.display = ''; next.textContent = 'SIGUIENTE OLEADA ▶';
    openResult(`OLEADA ${n} SUPERADA`, `MODO INFINITO · ${M.sortie} MISIL${M.sortie > 1 ? 'ES' : ''} USADO${M.sortie > 1 ? 'S' : ''}`, '∞');
    return;
  }
  const leftSup = M.sup.prec + M.sup.alto + M.sup.nuke;
  const extra = [];
  if (M.arsenal) extra.push([`Misiles sobrantes ×${M.arsenal}`, M.arsenal * 700]);
  if (leftSup) extra.push([`Apoyos sin usar ×${leftSup}`, leftSup * 300]);
  if (M.nukesUsed) extra.push([`Armas nucleares ×${M.nukesUsed}`, -2500 * M.nukesUsed]);
  const rows = missionScoreRows(extra);
  const total = Math.max(0, rows.reduce((a, r) => a + r[1], 0));
  const par = LV.fleet.reduce((a, e) => a + (e.obj ? SHIP_TYPES[e.t].score : 0), 0) + (LV.sites || []).reduce((a, e) => a + (e.obj ? SHIP_TYPES.site.score : 0), 0) + 1500;
  const ratio = total / par;
  let grade = ratio >= 1.3 ? 'S' : ratio >= 1.05 ? 'A' : ratio >= 0.8 ? 'B' : 'C';
  if (M.nukesUsed && (grade === 'S' || grade === 'A')) grade = 'B';          // con armas nucleares, nota máxima B
  const best = store.get('best_' + levelIdx, 0), isBest = total > best;
  if (isBest) store.set('best_' + levelIdx, total);
  store.set('unlocked', Math.max(store.get('unlocked', 0), Math.min(levelIdx + 1, LEVELS.length - 1)));
  rows.push(['Tiempo de vuelo total', `${M.time.toFixed(1)} s`]);
  resultRows(rows, 'TOTAL', total);
  $('resRows').insertAdjacentHTML('beforeend', `<div><span>Récord</span><span>${isBest ? total + ' ★ NUEVO' : best}</span></div>`);
  const gb = { S: 120, A: 80, B: 40, C: 0 }[grade];
  addCredits(100, 'MISIÓN'); if (gb) addCredits(gb, 'NOTA ' + grade);
  creditRows([['Misión cumplida', 100], [`Nota ${grade}`, gb]]);
  const last = levelIdx === LEVELS.length - 1;
  next.style.display = last ? 'none' : ''; next.textContent = 'SIGUIENTE MISIÓN ▶';
  openResult(last ? 'CAMPAÑA COMPLETADA' : 'MISIÓN CUMPLIDA', `${missionName()} · ${M.sortie} DE ${M.total} MISILES USADOS`, grade);
}
// Créditos de la misión en la pantalla de resultados
function creditRows(bonus = []) {
  const won = M.cr - bonus.reduce((a, b) => a + b[1], 0);
  const rows = [['Créditos de combate', won], ...bonus.filter((b) => b[1])];
  $('resRows').insertAdjacentHTML('beforeend', `<div class="crsep"><span>— CRÉDITOS —</span><span></span></div>` +
    rows.map(([k, v]) => `<div class="cr"><span>${k}</span><span>+${v} ₵</span></div>`).join('') +
    (M.spent ? `<div class="cr spent"><span>Misiles lanzados</span><span>−${M.spent} ₵</span></div>` : '') +
    `<div class="cr tot"><span>SALDO</span><span>${credits} ₵</span></div>`);
}
function missionLost() {
  endWin = false;
  $('btnNext').style.display = 'none';
  const left = ships.filter((s) => s.obj && !s.dead).map((s) => `${s.name} ${s.maxHp - s.hp}/${s.maxHp}`).join(', ');
  if (endless()) {
    const score = M.runScore + missionScoreRows().reduce((a, r) => a + r[1], 0);
    const bw = store.get('endless_wave', 0), bs = store.get('endless_score', 0);
    if (M.wave > bw) store.set('endless_wave', M.wave);
    if (score > bs) store.set('endless_score', score);
    resultRows([['Oleada alcanzada', M.wave], ['Objetivos a flote', left || '—'], ['Mejor oleada', Math.max(bw, M.wave) + (M.wave > bw ? ' ★ NUEVA' : '')],
      ['Mejor puntuación', Math.max(bs, score) + (score > bs ? ' ★ NUEVA' : '')]], 'PUNTUACIÓN FINAL', score);
    creditRows();
    openResult('FIN DE LA PARTIDA', `MODO INFINITO · ARSENAL AGOTADO EN LA OLEADA ${M.wave}`, '—', true);
    return;
  }
  resultRows([['Causa', endReason && state === 'lost' ? endReason : 'Arsenal agotado'], ['Objetivos a flote', left || '—'],
    ...missionScoreRows(), ['Tiempo de vuelo total', `${M.time.toFixed(1)} s`]]);
  creditRows();
  openResult('MISIÓN FALLIDA', `${missionName()} · ARSENAL AGOTADO`, '—', true);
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
// Cámara de la cabeza buscadora (1ª persona): se adelanta hacia donde giras, exagera un poco el alabeo
// con algo de inercia, deriva suavemente como un cardán y vibra con el empuje del motor
const fpCam = { yaw: 0, pitch: 0, yr: 0, pr: 0, roll: 0, ok: false };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function fpPose(dt, outPos, outQ) {
  const c = fpCam;
  if (!c.ok || tpReset || Math.abs(wrapA(P.yaw - c.yaw)) > 0.6) { c.yr = c.pr = 0; c.roll = P.roll; c.ok = true; }
  else if (dt > 0) {
    const k = 1 - Math.exp(-dt * 5);
    c.yr = lerp(c.yr, clamp(wrapA(P.yaw - c.yaw) / dt, -2.5, 2.5), k);
    c.pr = lerp(c.pr, clamp((P.pitch - c.pitch) / dt, -2.5, 2.5), k);
    c.roll = lerp(c.roll, P.roll * 1.18, 1 - Math.exp(-dt * 8));
  }
  c.yaw = P.yaw; c.pitch = P.pitch;
  const t = performance.now() / 1000;
  const wob = 0.0022 * (Math.sin(t * 0.73) + 0.6 * Math.sin(t * 1.91 + 1.3));
  const thr = P.alive && P.fuel > 0 ? 0.35 + (P.boost ? 0.45 : 0) + (P.overdrive ? 0.8 : 0) : 0.1, bz = 0.0011 * thr;
  _eul.set(P.pitch + c.pr * 0.05 + wob * 0.6 + rand(-bz, bz), P.yaw + c.yr * 0.085 + wob + rand(-bz, bz), c.roll + P.spin);
  outQ.setFromEuler(_eul);
  outPos.copy(P.pos);
}
// Pose de la cámara de juego: 1ª persona (en la cabeza buscadora) o 3ª persona (persecución suavizada)
function playerCamPose(dt, outPos, outQ) {
  if (!settings.third) { fpPose(dt, outPos, outQ); return; }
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
  fovPunch *= Math.exp(-dt * 3.2); whiteFlash = Math.max(0, whiteFlash - dt * 2.2);
  if (camMode === 'player') {
    if (TACX.cine) {
      setNear(0.08);
      tacCamPose(camera.position, camera.quaternion);
      const sh = P.shake * P.shake * 0.25;
      camera.position.add(_e1.set(rand(-sh, sh), rand(-sh, sh), rand(-sh, sh)));
    } else {
      playerCamPose(dt, _cp3, _cq2);
      let dip = 0;
      if (camTrans && camTrans.mode === 'switch') {
        // Cambio 1ª ↔ 3ª persona: travelling a lo largo del eje del misil, siempre pegado a él.
        // e = 0 → cámara en la cabeza buscadora; e = 1 → cámara de persecución. Sin saltos en los extremos.
        camTrans.t += dt;
        const k = clamp(camTrans.t / camTrans.T, 0, 1), ek = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const CUT = 0.62, toFirst = camTrans.to === 0;
        if (toFirst && k >= CUT && !camTrans.cut) {             // ¡corte! la imagen salta a la cámara del buscador
          camTrans.cut = true; camGlitch = 0.6; TACX.glitch = 1; fovPunch = Math.max(fovPunch, 10); Sfx.feedCut();
        }
        const e = toFirst ? (camTrans.cut ? 0 : lerp(camTrans.from, camTrans.from * 0.28, smooth(clamp(k / CUT, 0, 1))))
          : lerp(camTrans.from, camTrans.to, ek), L = MT.look.len;
        camTrans.k = k; camTrans.e = e;
        _eul.set(P.pitch, P.yaw, P.roll * (1 - 0.4 * e)); _qa.setFromEuler(_eul);
        tpQ.copy(_qa); tpReset = false;
        const up = (L * 0.42 + 1.4) * e + Math.sin(Math.PI * e) * (L * 0.22 + 1), back = (L * 1.6 + 6) * e;
        camera.position.set(0, up, back).applyQuaternion(_qa).add(P.pos);
        // Orientación: de la del misil a la de persecución (mirando 70 m por delante)
        _camTmp.up.set(0, 1, 0).applyQuaternion(_qa); _camTmp.position.copy(camera.position);
        _camTmp.lookAt(_e2.copy(P.fwd).multiplyScalar(70).add(P.pos));
        _eul.set(P.pitch, P.yaw, P.roll); _cq1.setFromEuler(_eul);
        camera.quaternion.slerpQuaternions(_cq1, _camTmp.quaternion, smooth(clamp(e * 1.15, 0, 1)));
        dip = toFirst ? (camTrans.cut ? 0 : -smooth(clamp(k / CUT, 0, 1)) * 14) : -Math.sin(Math.PI * k) * 12;   // el FOV se abre durante el travelling
        setNear(e < 0.08 ? 0.5 : 0.1);
        if (k >= 1) { camTrans = null; tpReset = true; setNear(0.5); }
      } else if (camTrans) {
        // Vuelta al control tras una cinemática: fundido de posición y orientación
        camTrans.t += dt;
        const k = smooth(clamp(camTrans.t / camTrans.T, 0, 1));
        camTrans.k = k;
        _cp1.copy(camTrans.rel).add(P.pos);
        camera.position.lerpVectors(_cp1, _cp3, k);
        camera.quaternion.slerpQuaternions(camTrans.q, _cq2, k);
        dip = Math.sin(Math.PI * k) * 6;
        setNear(k > 0.9 && !settings.third ? 0.5 : 0.15);
        if (camTrans.t >= camTrans.T) { camTrans = null; setNear(0.5); }
      } else { camera.position.copy(_cp3); camera.quaternion.copy(_cq2); setNear(0.5); }
      // Vibración: daños, postcombustión y velocidad
      const sh = P.shake * P.shake * 0.6 + (P.boost ? 0.05 : 0) + (P.overdrive ? 0.14 : 0) + clamp((P.speed - 240) / 280, 0, 1) * 0.05;
      camera.position.add(_e1.set(rand(-sh, sh), rand(-sh, sh), rand(-sh, sh)));
      if (!settings.third) camera.rotateX(rand(-sh, sh) * 0.02);
      const tvZoom = P.tv && !settings.third ? -34 : 0;
      const gSq = settings.third ? 0 : Math.min(6, (Math.abs(fpCam.yr) + Math.abs(fpCam.pr)) * 3);   // tirón de G: el FOV se cierra un poco
      setFov(72 - gSq + (P.boost ? 8 : 0) + (P.overdrive ? (MT.id === 'hiper' ? 26 : 16) : 0) + (P.speed - BASE_SPEED) * 0.03 + fovPunch + tvZoom - dip, camTrans ? 0 : dt);
    }
  } else if (camMode === 'intro' && introRwy) {
    runwayCam();
  } else if (camMode === 'intro') {
    // Planos: cabina del avión → suelta bajo el ala → carcasa en cámara lenta → ignición y persecución → cámara de juego
    const t = introT, len = MT.look.len;
    const rot = (x, y, z) => _e3.set(x, y, z).applyAxisAngle(UPV, introYaw);
    const ck = plane && plane.userData.cockpit;
    if (introCockpit && t < IT.RELEASE && ck) {
      setNear(0.05);
      const u = ck.userData;
      // Mirada: al frente → al pulsador → al frente; con un leve balanceo de cabeza
      const A = _cp1.set(0, -0.6, -20), B = _cp3.copy(u.bpos).add(_e2.set(-0.05, 0.12, 0));
      const k = t < 0.55 ? 0 : t < IT.COVER - 0.1 ? smooth((t - 0.55) / (IT.COVER - 0.65)) : t < IT.PRESS + 0.2 ? 1 : 1 - smooth(clamp((t - IT.PRESS - 0.2) / 0.25, 0, 1));
      const look = _e2.lerpVectors(A, B, k);
      const head = _e1.set(Math.sin(t * 1.3) * 0.012, Math.sin(t * 2.1) * 0.008 - k * 0.04, -k * 0.06);
      ck.updateMatrixWorld(true);
      ck.localToWorld(head); ck.localToWorld(look);
      lookPose(head, look, camera.position, camera.quaternion);
      setFov(lerp(68, 58, k), 0);
    } else if (t < IT.SPLIT) {
      // Suelta: la cámara sigue al avión y la carcasa se descuelga del soporte
      setNear(0.5);
      const k = t - IT.RELEASE;
      // Desde abajo: la bahía de armas abierta y la carcasa cayendo de ella
      _e1.copy(P.pos).add(rot(7 - k * 2, -6.5 - k * 2.5, -11 + k * 13));
      lookPose(_e1, _e2.copy(P.pos).add(rot(0, 1.4 - k * 1.2, 0.5)), camera.position, camera.quaternion);
      setFov(62, 0);
    } else if (t < IT.IGN) {
      // Cámara lenta orbitando la carcasa mientras se abre
      setNear(0.3);
      // Desde arriba y por delante: las dos mitades se abren en V y el misil sale de entre ellas
      const k = (t - IT.SPLIT) / (IT.IGN - IT.SPLIT), r = len * 1.6 + 7;
      const a = lerp(0.55, 1.15, smooth(k));
      _e1.copy(P.pos).add(rot(Math.sin(a) * r * 0.8, r * lerp(0.75, 0.45, k), -Math.cos(a) * r * 0.8));
      lookPose(_e1, _e2.copy(P.pos).addScaledVector(P.fwd, -len * 0.3), camera.position, camera.quaternion);
      camera.rotateY(0.2);                 // el misil a la derecha del encuadre; a la izquierda, las estadísticas
      setFov(lerp(50, 42, k), 0);
    } else {
      // Ignición: la cámara sigue a la velocidad que llevaba la carcasa; el misil le pasa por delante y se aleja.
      // Después vuela a toda prisa hasta su puesto de persecución.
      setNear(0.5);
      const kt = t - IT.IGN, k = smooth(clamp((t - IT.CHASE) / (INTRO_END - IT.CHASE), 0, 1));
      lookPose(_e1.copy(introCam0).addScaledVector(introCamV, kt), _e2.copy(P.pos).addScaledVector(P.fwd, 6), _cp1, _cq1);
      tpReset = true; playerCamPose(dt, _cp3, _cq2);
      camera.position.lerpVectors(_cp1, _cp3, k);
      camera.quaternion.slerpQuaternions(_cq1, _cq2, k);
      setFov(lerp(lerp(42, 58, smooth(clamp(kt / 0.4, 0, 1))), 72, k) + fovPunch, 0);
    }
    const sh = P.shake * P.shake * (introCockpit && t < IT.RELEASE ? 0.03 : 0.8);
    camera.position.add(_e1.set(rand(-sh, sh), rand(-sh, sh), rand(-sh, sh)));
  } else if (camMode === 'base' && plane) {
    // Menú: vuelta lenta alrededor del caza aparcado en la cabecera
    orbitT += dt;
    const a = introYaw + 0.75 + orbitT * 0.045, r = 60 + Math.sin(orbitT * 0.11) * 8;
    const p = plane.position;
    camera.position.set(p.x + Math.sin(a) * r, p.y + 2 + Math.sin(orbitT * 0.13) * 3, p.z + Math.cos(a) * r);
    camera.lookAt(p.x, p.y - 1.5, p.z);
    setNear(0.5); setFov(46, 0);
  } else if (camMode === 'impcine' && impCine) {
    impactCam(dt);
  } else if (camMode === 'orbit' && orbitShip) {
    orbitT += dt;
    const c = orbitShip.group.position;
    const ang = orbitAng0 + orbitT * (state === 'menu' || state === 'rearm' ? 0.07 : 0.18);
    const r = orbitShip.L * 1.7 + 70;
    camera.position.set(c.x + Math.sin(ang) * r, 30 + orbitShip.L * 0.22, c.z + Math.cos(ang) * r);
    camera.lookAt(c.x, 8 - orbitShip.sink * 0.3, c.z);
    if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
  }
  else if (camMode === 'nuke') {        // plano lejano de la detonación nuclear
    const up = lastNuke ? Math.min(700, lastNuke.t * 70) : 0;
    P.shake = Math.max(0, P.shake - dt * 0.8);
    const sh = P.shake * P.shake * 6;
    camera.position.copy(nukeCam.pos).add(_e1.set(rand(-sh, sh), rand(-sh, sh), rand(-sh, sh)));
    camera.lookAt(nukeCam.at.x, nukeCam.at.y + up, nukeCam.at.z);
    setFov(58, 0);
  }
  // 'static': la cámara se queda donde murió el misil
}

function updateEnv() {
  const cp = camera.position;
  // A gran altitud la niebla se aleja para poder ver el mar desde arriba
  const fk = 1 + Math.max(0, cp.y - 500) / 1400;
  const far = Math.min(16000, currentPal.fogFar * fk);
  scene.fog.near = currentPal.fogNear * fk * WX.fogMul; scene.fog.far = Math.max(900, far * WX.fogMul);
  puffU.fogNear.value = scene.fog.near; puffU.fogFar.value = scene.fog.far;
  puffU.uScale.value = rt.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  puffU.uLight.value = clamp((hemi.intensity * 0.55 + sunLight.intensity * 0.45) / (LIGHT || 1), 0.22, 1.05);
  const cf = Math.max(9500, Math.ceil((far + 600) / 500) * 500);
  if (camera.far !== cf) { camera.far = cf; camera.updateProjectionMatrix(); }
  const ss = fk > 1.6 ? 2.4 : 1, cell = SEA_CELL * ss;          // mar más extenso visto desde arriba
  sea.scale.set(ss, 1, ss);
  sea.position.set(Math.round(cp.x / cell) * cell, 0, Math.round(cp.z / cell) * cell);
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

const HARD_LOCK = 1500;
let lockT = 0;
let droneK = -1, waveT = 0, ftrT = 0, flakT = 0, snapT = 0;
let warnT = 0, boltT = 6, bolt = 0, seekT = 0, altT = 0, fuelT = 0, hpT = 0, chatT = 2, wasBoost = false, pingT = 1.5, lastTgt = null;
// Interferencias del enlace de vídeo del misil (solo en 1ª persona)
let glitchT = 3, glitchBurst = 0, glitchAmp = 0, glitchLvl = 0;
function updateGlitch(dt, flying) {
  if (!(flying && !settings.third)) { glitchBurst = 0; return (glitchLvl = 0); }
  let g = 0.1;                                                         // ruido de fondo
  g += clamp((P.speed - 250) / 300, 0, 1) * 0.12;                      // vibración a alta velocidad
  g += (1 - P.hp / 100) * 0.4;                                         // daños en el buscador
  if (P.pos.y < 30) g += 0.07;                                         // ecos del mar en vuelo rasante
  if (P.locked || P.underFire > 0) g += 0.1;                           // guerra electrónica del buque
  let dmin = Infinity;
  for (const m of interceptors) if (m.alive && m.target === 'P') dmin = Math.min(dmin, m.pos.distanceTo(P.pos));
  if (dmin < 1500) g += (1 - dmin / 1500) * 0.3;
  if (P.overdrive) g += 0.12;
  if (P.cloaked) g += 0.2;
  // Ráfagas de interferencia: más frecuentes cuanto peor va la cosa
  glitchT -= dt;
  if (glitchT <= 0) { glitchT = rand(2, 7) * (0.4 + P.hp / 170); glitchBurst = rand(0.12, 0.45); glitchAmp = rand(0.35, 0.75); Sfx.glitchChirp(); }
  if (glitchBurst > 0) { glitchBurst -= dt; g += glitchAmp * (Math.random() < 0.75 ? 1 : 0.3); }
  return (glitchLvl = Math.min(1, g));
}
function updateAudio(dt) {
  const flying = state === 'play' && P.alive;
  const engineOn = flying || (state === 'intro' && ignited);
  Sfx.setEngine(engineOn ? (timeScale < 1 ? 0.6 : 1) : 0, flying && (P.boost || P.overdrive));
  Sfx.setWind(flying ? clamp((P.speed - 100) / 260, 0, 1) : 0, P.pos.y);
  // Pasadas: crestas de ola a ras del agua y buques que quedan atrás
  if (flying && P.speed > 160) {
    const v = clamp((P.speed - 160) / 300, 0, 1);
    if (P.pos.y < 30) { waveT -= dt; if (waveT <= 0) { Sfx.passBy(rand(-0.8, 0.8), (1 - P.pos.y / 30) * (0.5 + 0.5 * v)); waveT = lerp(0.8, 0.22, v) * rand(0.6, 1.4); } }
    for (const sh of ships) {
      if (sh.dead) continue;
      const d = sh.group.position.distanceTo(P.pos);
      if (sh.pbT > 0) sh.pbT -= dt;
      else if (d < Math.max(90, sh.L * 0.9) + 40) { sh.pbT = 2.5; Sfx.passBy(panOf(sh.group.position), 1, true); }
    }
  }
  // Dron de aproximación: más agudo y más potente cuanto más cerca del blanco
  // Dron: cercanía al objetivo vivo más próximo (no al blanco marcado), suavizada para que nunca salte
  {
    let dn = Infinity;
    for (const sh of ships) if (sh.obj && !sh.dead) dn = Math.min(dn, sh.group.position.distanceTo(P.pos) - sh.L * 0.4);
    if (dn === Infinity) for (const sh of ships) if (!sh.dead) dn = Math.min(dn, sh.group.position.distanceTo(P.pos) - sh.L * 0.4);
    const on = state === 'play' && P.alive && dn < Infinity;
    if (on) droneK = droneK < 0 ? clamp(1 - dn / 6000, 0, 1) : lerp(droneK, clamp(1 - dn / 6000, 0, 1), 1 - Math.exp(-dt * 2.5));
    else droneK = -1;
    Sfx.setDrone(droneK);
  }
  let noise = 0;
  if (state === 'lost') noise = endT < 0.12 ? 0.3 : Math.min(1, 0.4 + endT * 0.8);
  const gl = updateGlitch(dt, flying);
  Sfx.setStatic(state === 'lost' ? noise : glitchBurst > 0 ? 0.06 + gl * 0.08 : 0);
  // Pitidos de aviónica en vuelo
  if (flying) {
    if (!settings.third && target) {                      // buscador: pitido cada vez más rápido al acercarte
      const d = P.pos.distanceTo(targetAimPoint(_e1));
      if (d < 5000 && !P.hardLock) { seekT -= dt; if (seekT <= 0) { const r = 1 - d / 5000; Sfx.seeker(r); seekT = lerp(0.9, 0.07, r * r); } }
    }
    if (P.pos.y < 12) { altT -= dt; if (altT <= 0) { Sfx.altWarn(); altT = 1.2; } } else altT = 0;
    if (P.fuel > 0 && P.fuel < 8) { fuelT -= dt; if (fuelT <= 0) { Sfx.fuelWarn(); fuelT = 1.6; } }
    if (P.hp < 35) { hpT -= dt; if (hpT <= 0) { Sfx.hpWarn(); hpT = 1.1; } }
    if (!settings.third) { chatT -= dt; if (chatT <= 0) { Sfx.data(3 + ((Math.random() * 4) | 0)); chatT = rand(1.5, 4.5); } }
    if (P.boost && !wasBoost && !settings.third) Sfx.boostOn();
    if (!settings.third) { pingT -= dt; if (pingT <= 0) { Sfx.radarPing(); pingT = 2.4; } }     // barrido del radar
    if (target !== lastTgt) { if (lastTgt && target) Sfx.iff(); lastTgt = target; }         // cambio de blanco
  }
  wasBoost = flying && P.boost;
  snapT -= dt;
  if (flying && P.hardLock) { lockT -= dt; if (lockT <= 0) { Sfx.lockTone(); lockT = 0.11; } }
  // Caza cerca (barrido de su radar de tiro) y fuego antiaéreo
  if (flying) {
    let fd = Infinity;
    for (const f of fighters) if (f.alive && f.mode === 'attack') fd = Math.min(fd, f.pos.distanceTo(P.pos));
    if (fd < 2000) { ftrT -= dt; if (ftrT <= 0) { const r = 1 - fd / 2000; Sfx.ftrWarn(r); ftrT = lerp(1.1, 0.3, r); } } else ftrT = 0;
    if (P.underFire > 0) { flakT -= dt; if (flakT <= 0) { Sfx.flakWarn(); flakT = 1.4; } } else flakT = 0;
  }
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
    if (ewJam > 0) pn = Math.max(pn, ewJam * (0.08 + Math.random() * 0.1));
  }
  // Filtros de habilidad
  const U = postMat.uniforms, k = 1 - Math.exp(-dt * 6);
  let tint = [1, 1, 1], amt = 0, des = 0;
  if (state === 'play') {
    if (TACX.cine) { tint = [1.2, 1.02, 0.8]; amt = 0.35; des = 0.25; }
    else if (P.tv) { tint = [0.75, 1.2, 0.8]; amt = 0.7; des = 0.9; pn = Math.max(pn, 0.07); }
    else if (P.submerged) { tint = [0.45, 0.85, 1.25]; amt = 0.75; des = 0.35; pn = Math.max(pn, 0.04); }
    else if (timeScale < 1) { tint = [1.25, 1.05, 0.72]; amt = 0.65; des = 0.6; }
    else if (P.cloaked) { tint = [0.6, 1.1, 1.3]; amt = 0.6; des = 0.35; pn = Math.max(pn, 0.05); }
    else if (P.shielded) { tint = [0.8, 0.95, 1.35]; amt = 0.25 + P.shieldHit * 0.5; }
    else if (P.overdrive) { tint = [1.25, 1.0, 0.85]; amt = 0.25; }
  }
  U.uTint.value.lerp(_e3.set(tint[0], tint[1], tint[2]), k);
  U.uTintAmt.value = lerp(U.uTintAmt.value, amt, k);
  U.uDesat.value = lerp(U.uDesat.value, des, k);
  U.uNoise.value = Math.max(pn, camGlitch * 0.5);
  // Relámpagos en la tormenta y destello nuclear
  if ((currentPal.storm || WX.kind === 'storm') && state !== 'paused') {
    boltT -= dt;
    if (boltT <= 0) { boltT = rand(5, 13); bolt = rand(0.35, 0.7); Sfx.thunder(rand(0.2, 1.4)); }
  }
  bolt = Math.max(0, bolt - dt * 2.5);
  U.uWhite.value = Math.min(1, nukeFlash + whiteFlash + bolt * (Math.random() < 0.7 ? 1 : 0.2));
  U.uGlitch.value = Math.min(1, gl + TACX.glitch + (camTrans ? (camTrans.mode === 'switch' ? (camTrans.to === 0 ? 0 : (1 - smooth(clamp(camTrans.k * 5, 0, 1))) * 0.5) : Math.sin(Math.PI * camTrans.k) * 0.3) : 0));
  // Desenfoque de velocidad
  let blur = 0;
  if ((state === 'play' && P.alive) || (state === 'intro' && ignited)) blur = clamp((P.speed - 220) / 320, 0, 1) * 0.6 + (P.overdrive ? 0.35 : 0) + fovPunch / 18 * 0.8;
  U.uBlur.value = Math.min(1.2, blur * (settings.third ? 0.6 : 1));
  postMat.uniforms.uFlash.value = state === 'play' ? P.dmgFlash : 0;
  // Impact frames: blanco → tinta negra → rojo → tinta negra → blanco sobre negro (con la imagen congelada)
  let im = 0;
  if (impCine && impCine.boomed) {
    const e = impCine.t - IC.HIT;
    for (const [te, m] of [[0.05, 4], [0.11, 1], [0.17, 3], [0.23, 1], [0.29, 2]]) if (e < te) { im = m; break; }
    if (im) { _e1.copy(impCine.point).project(camera); U.uImpC.value.set((_e1.x + 1) / 2, (_e1.y + 1) / 2); }
    if (!im && e < 0.9) U.uWhite.value = Math.max(U.uWhite.value, 0.55 * Math.exp(-(e - 0.29) * 5));
  }
  U.uImp.value = im;
  // Señal analógica en 1ª persona: base constante + sucesos aleatorios (saltos de color, desgarros, pérdida de color)
  const fp = (state === 'play' || state === 'paused') && !settings.third && !TACX.cine && P.alive;
  U.uAnalog.value = lerp(U.uAnalog.value, fp ? 0.55 + 0.45 * clamp(nukeHold / NUKE_HOLD, 0, 1) : 0, k);
  if (fp && state === 'play') {
    ana.t -= dt;
    if (ana.t <= 0) {
      ana.t = rand(1.2, 3.8);
      const r = Math.random();
      if (r < 0.35) { ana.hue = rand(0.5, 1.4) * (Math.random() < 0.5 ? -1 : 1); }                 // salto de tono
      else if (r < 0.6) { ana.gl = rand(0.25, 0.55); if (Math.random() < 0.5) Sfx.glitchChirp(); } // desgarro
      else if (r < 0.8) { ana.sat = rand(0.15, 0.5); }                                             // pérdida de color
      else { ana.hue = rand(-0.6, 0.6); ana.sat = 1.6; }                                           // color saturado y corrido
    }
  }
  const nh = clamp(nukeHold / NUKE_HOLD, 0, 1);
  ana.hue *= Math.exp(-dt * 5); ana.gl *= Math.exp(-dt * 9); ana.sat = lerp(ana.sat, 1, 1 - Math.exp(-dt * 3));
  U.uHue.value = fp ? ana.hue : 0; U.uSat.value = fp ? ana.sat * (1 - 0.3 * nh) : 1;
  if (fp) U.uGlitch.value = Math.min(1, U.uGlitch.value + ana.gl + nh * nh * 0.45 * (Math.random() < 0.4 ? 1 : 0.3));
  if (nukeHold > 0) { U.uTint.value.set(1.35, 0.75, 0.65); U.uTintAmt.value = Math.max(U.uTintAmt.value, 0.25 + 0.45 * nh * (0.6 + 0.4 * Math.sin(nukeHold * (6 + nh * 20)))); }
}
const ana = { t: 2, hue: 0, gl: 0, sat: 1 };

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

const _hudQ = new THREE.Quaternion();
function drawHUD() {
  const W = HW, H = HH;
  hc.clearRect(0, 0, W, H);
  if (state === 'menu' || state === 'result' || state === 'rearm') return;
  const u = H / 720, cx = W / 2, cy = H / 2;
  const { G, R, A } = COL;
  // Pila central bajo la retícula: cuenta atrás nuclear → habilidad activa → mensajes (sin solaparse)
  let stackY = cy + (settings.third ? 178 : 118) * u;
  const CY = '#7fe8ff';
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
  const nukeStrike = strikes.find((s) => s.kind === 'nuke');

  // Despegue desde la base aérea
  if (state === 'intro' && introRwy) {
    const bh = H * 0.11, t = rwT, rw = plane ? plane.userData.rw : null;
    hc.shadowBlur = 0; hc.fillStyle = '#000'; hc.fillRect(0, 0, W, bh); hc.fillRect(0, H - bh, W, bh); hc.shadowBlur = 5 * u;
    T(missionName(), 24 * u, bh / 2, 'left', G, 14);
    T('ENTER · SALTAR DESPEGUE', W - 24 * u, bh / 2, 'right', G, 11);
    const ph = t < RW.ROLL ? 'BASE AÉREA · CABECERA DE PISTA 09' : t < RW.ROT ? 'CARRERA DE DESPEGUE · POSTCOMBUSTIÓN' : t < RW.GEAR + 0.3 ? 'V1 · ROTACIÓN' : 'TREN ARRIBA · ASCENSO';
    T(ph, cx, H - bh / 2, 'center', t > RW.ROLL && t < RW.GEAR ? A : G, 22);
    if (rw) {
      const lines = [`VELOCIDAD ${String(Math.round(rw.v * 1.94)).padStart(3, '0')} KT`, `ALTITUD ${String(Math.round(rw.alt * 3.28)).padStart(4, '0')} FT`,
        `CARGA: ${MT.name} EN BAHÍA INTERNA`, `MÓDULO: ${equippedTac() ? UPG_BY[equippedTac()].name : 'NINGUNO'}`];
      lines.forEach((s, i) => T(s, 34 * u, bh + 36 * u + i * 22 * u, 'left', i === 2 ? A : G, 13));
    }
    const f = clamp((t - RW.FADE) / (RW.END - RW.FADE), 0, 1);
    if (f > 0) { hc.shadowBlur = 0; hc.fillStyle = `rgba(0,0,0,${f})`; hc.fillRect(0, 0, W, H); }
    hc.restore(); return;
  }
  // Cinemática de activación de un módulo táctico
  if (state === 'play' && TACX.cine) {
    const c = TACX.cine, t = c.t, up = UPG_BY[c.id], inf = TAC_INFO[c.id];
    const open = smooth(clamp(t / 0.25, 0, 1)) * (t > CINE.END - 0.35 ? clamp((CINE.END - t) / 0.35, 0, 1) : 1);
    const bh = H * 0.13 * open;
    hc.shadowBlur = 0; hc.fillStyle = '#000'; hc.fillRect(0, 0, W, bh); hc.fillRect(0, H - bh, W, bh); hc.shadowBlur = 5 * u;
    if (open > 0.8) {
      const cam = t < CINE.SHOT2 ? 'CÁM 1 · COMPUERTA DE BABOR' : t < CINE.SHOT3 ? 'CÁM 2 · INTERIOR DE LA BAHÍA' : c.id === 'drones' && droneLead() ? 'CÁM 3 · DRON 1' : 'CÁM 3 · EXTERIOR';
      T(cam, 24 * u, bh / 2, 'left', G, 13);
      if (blink(1.2)) { setC(R); hc.beginPath(); hc.arc(W - 150 * u, bh / 2, 6 * u, 0, 7); hc.fill(); }
      T(`CÁMARA LENTA ×${timeScale.toFixed(2)}`, W - 136 * u, bh / 2, 'left', R, 11);
      const ph = t < CINE.OPEN0 ? 'ARMANDO MÓDULO' : t < CINE.OPEN1 ? 'APERTURA DE COMPUERTAS' : t < CINE.REL ? 'CARGA EN POSICIÓN' : t < CINE.SHOT3 ? '¡SUELTA!' : 'CONTROL DEVUELTO';
      T(ph, cx, H - bh / 2, 'center', t >= CINE.REL && t < CINE.SHOT3 ? A : G, 22);
    }
    // Título con descifrado
    const nm = up.name, n = Math.floor((t - 0.1) * 26);
    let s = '';
    for (let i = 0; i < nm.length; i++) s += nm[i] === ' ' || i < n - 3 ? nm[i] : i < n ? '#$%&@*'[(Math.random() * 6) | 0] : '';
    const ty = bh + 70 * u;
    if (t > 0.1) {
      T('MÓDULO TÁCTICO ACTIVADO', cx, ty, 'center', blink(3) ? A : G, 14);
      T(`${up.ico}  ${s}  ${up.ico}`, cx, ty + 40 * u, 'center', inf.col, 42);
      const w = Math.min(1, (t - 0.1) / 0.4) * 280 * u;
      setC(inf.col); line(cx - w, ty + 70 * u, cx + w, ty + 70 * u);
    }
    inf.lines.forEach((ln, i) => {
      const t0 = 0.55 + i * 0.3;
      if (t < t0) return;
      const k = Math.min(ln.length, Math.floor((t - t0) * 60));
      T(ln.slice(0, k) + (k < ln.length && blink(8) ? '█' : ''), cx, ty + 92 * u + i * 22 * u, 'center', G, 14);
    });
    const bk = 1 - smooth(clamp(t / 0.35, 0, 1));
    setC(inf.col); brackets(cx, cy, W * 0.42 + bk * 60 * u, H * 0.3 + bk * 40 * u, 30 * u);
    hc.restore(); return;
  }
  if (state === 'intro') {
    const t = introT, bh = H * 0.11;
    const ck = introCockpit && t < IT.RELEASE;
    hc.shadowBlur = 0; hc.fillStyle = '#000';
    const slide = Math.min(1, t * 2 + (introCockpit ? 0 : 1)) * (t > INTRO_END - 0.6 ? Math.max(0, (INTRO_END - t) / 0.6) : 1);
    hc.fillRect(0, 0, W, bh * slide); hc.fillRect(0, H - bh * slide, W, bh * slide);
    if (rwFade > 0) { hc.fillStyle = `rgba(0,0,0,${clamp(rwFade / 0.5, 0, 1)})`; hc.fillRect(0, 0, W, H); }
    hc.shadowBlur = 5 * u;
    const slow = t >= IT.SPLIT && t < IT.IGN;
    if (slide > 0.9) {
      T(missionName(), 24 * u, bh / 2, 'left', G, 14);
      T(introWaiting() ? 'ENTER · SALTAR INTRO' : 'ENTER · SALTAR', W - 24 * u, bh / 2, 'right', G, 11);
      const waiting = introWaiting();
      const phase = t < IT.COVER ? 'COMPROBACIÓN DE ARMAS' : waiting ? '[ESPACIO] O CLIC · PULSA EL BOTÓN DE LANZAMIENTO' : t < IT.RELEASE ? 'LANZAMIENTO' :
        t < IT.SPLIT ? 'SUELTA · CAÍDA LIBRE' : t < IT.IGN ? 'SEPARACIÓN DE CARCASA' : t < IT.CHASE + 0.4 ? 'IGNICIÓN DEL MOTOR COHETE' : 'BUSCADOR ACTIVO';
      const hot = waiting || (t >= IT.PRESS && t < IT.RELEASE) || (t >= IT.IGN && t < IT.CHASE + 0.4);
      if (!waiting || blink(2.5)) T(phase, cx, H - bh / 2, 'center', hot ? A : G, waiting ? 18 : 22);
      if (slow) {
        if (blink(1.2)) { setC(R); hc.beginPath(); hc.arc(W - 200 * u, bh / 2, 6 * u, 0, 7); hc.fill(); }
        T('CÁMARA LENTA ×0.18', W - 186 * u, bh / 2 + 18 * u, 'left', R, 11);
      }
    }
    if (ck) {
      // Cabina: datos del enlace a la izquierda
      const lines = [
        [0.25, `ENLACE CON AVIÓN LANZADOR ........ OK${settings.high ? ' · ALTA COTA' : ''}`],
        [0.7, `MISIL ${M.sortie} DE ${M.total} · ${MT.name} · ${MT.role.toUpperCase()}`],
        [1.1, `OBJETIVOS: ${objectivesLeft()} · ${fmtDist(LV.startDist)}`],
        [IT.COVER, 'TAPA DE SEGURIDAD ABIERTA · ARMA ARMADA'],
      ];
      lines.forEach(([ts, s], i) => {
        if (t < ts) return;
        const n = Math.min(s.length, Math.floor((t - ts) * 50));
        T(s.slice(0, n) + (n < s.length && blink(8) ? '█' : ''), 34 * u, bh + 40 * u + i * 24 * u, 'left', i === 3 ? A : G, 14);
      });
    }
    // Ficha del misil mientras se abre la carcasa (cámara lenta)
    if (t >= IT.SPLIT - 0.05 && t < IT.CHASE) {
      const k = t - IT.SPLIT;
      const out = t > IT.IGN - 0.25 ? smooth(clamp((t - (IT.IGN - 0.25)) / 0.35, 0, 1)) : 0;
      const x0 = 46 * u - out * 520 * u, y0 = bh + 34 * u, pw = 400 * u;
      const inK = smooth(clamp(k / 0.3, 0, 1));
      hc.save(); hc.globalAlpha = inK * (1 - out);
      hc.shadowBlur = 0; hc.fillStyle = 'rgba(0, 12, 4, 0.72)';
      const ph = 350 * u;
      hc.fillRect(x0 - 14 * u, y0 - 12 * u, pw * inK, ph + 20 * u);
      hc.shadowBlur = 5 * u; setC(MT.nuke ? R : A);
      hc.strokeRect(x0 - 14 * u, y0 - 12 * u, pw * inK, ph + 20 * u);
      // Nombre con efecto de descifrado
      const nm = MT.name, sc = Math.floor(clamp((k - 0.1) / 0.5, 0, 1) * nm.length);
      const glyph = '█▓▒░#%&@$';
      T(nm.slice(0, sc) + Array.from(nm.slice(sc), () => glyph[(Math.random() * glyph.length) | 0]).join(''), x0, y0 + 16 * u, 'left', MT.nuke ? R : A, 38);
      T(`${MT.role.toUpperCase()} · MISIL ${M.sortie}/${M.total}`, x0, y0 + 48 * u, 'left', G, 13);
      STAT(MT).forEach(([lab, v, lo, hi, txt], i) => {
        const yy = y0 + 76 * u + i * 26 * u, d = 0.35 + i * 0.12;
        if (k < d) return;
        const f = smooth(clamp((k - d) / 0.35, 0, 1)) * clamp((v - lo) / (hi - lo), 0.06, 1);
        T(lab, x0, yy, 'left', G, 12);
        const bx = x0 + 118 * u, bw = 150 * u;
        setC(G); hc.globalAlpha *= 0.35; hc.fillRect(bx, yy - 5 * u, bw, 10 * u); hc.globalAlpha = inK * (1 - out);
        for (let s = 0; s < 12; s++) if (s / 12 < f) { setC(i === 5 && MT.nuke ? R : G); hc.fillRect(bx + s * bw / 12 + 1 * u, yy - 5 * u, bw / 12 - 2 * u, 10 * u); }
        T(txt, bx + bw + 10 * u, yy, 'left', G, 11);
      });
      if (k > 1.25) {
        const yy = y0 + 76 * u + 6 * 26 * u + 6 * u;
        T(`[E] ${MT.ab.name}${MT.nuke ? '' : ' ×' + abMax()}`, x0, yy, 'left', MT.nuke ? R : A, 14);
        const words = MT.ab.desc.split(' '), rows = [''];
        for (const w of words) { if ((rows[rows.length - 1] + ' ' + w).length > 52) rows.push(w); else rows[rows.length - 1] += (rows[rows.length - 1] ? ' ' : '') + w; }
        const vis = Math.floor((k - 1.25) * 90);
        let used = 0;
        rows.slice(0, 2).forEach((r, j) => { const s = r.slice(0, Math.max(0, vis - used)); used += r.length; T(s, x0, yy + 20 * u + j * 16 * u, 'left', G, 11); });
      }
      // Barra de arranque del motor bajo el panel: se llena y parpadea cada vez más rápido
      if (spoolK > 0 && out < 1) {
        const yy = y0 + ph - 30 * u, bw = pw - 28 * u, hz = 2 + spoolK * 14;
        const c = spoolK > 0.85 ? (blink(hz) ? '#ffffff' : R) : spoolK > 0.5 ? A : G;
        hc.globalAlpha = 1 - out;
        T(spoolK > 0.85 ? '¡IGNICIÓN!' : `ARRANQUE DEL MOTOR ${Math.round(spoolK * 100)} %`, x0, yy + 4 * u, 'left', c, 15);
        setC(c); hc.strokeRect(x0, yy + 16 * u, bw, 12 * u);
        hc.fillRect(x0 + 2, yy + 18 * u, (bw - 4) * spoolK, 8 * u);
        T(`T−${Math.max(0, IT.IGN - introT).toFixed(2)} s`, x0 + bw, yy + 4 * u, 'right', c, 12);
        hc.globalAlpha = inK * (1 - out);
      }
      // Línea guía hasta el misil con corchetes de fijación
      const sp = toScr(P.pos);
      if (sp.on && k > 0.3) {
        const lk = smooth(clamp((k - 0.3) / 0.4, 0, 1));
        setC(MT.nuke ? R : A);
        const lx = x0 - 14 * u + pw, ly = y0 + 20 * u;
        line(lx, ly, lerp(lx, sp.x - 40 * u, lk), lerp(ly, sp.y, lk));
        if (lk >= 1) { const bs = (60 - 16 * smooth(clamp((k - 0.7) / 0.3, 0, 1))) * u; brackets(sp.x, sp.y, bs * 1.6, bs, 12 * u); }
      }
      hc.restore();
    }
    hc.restore(); return;
  }
  if (state === 'play' && nukeHold > 0) {           // cuenta atrás de la detonación nuclear
    // Anillo alrededor de la mira que se completa: 5 sectores (uno por segundo) que se rellenan en sentido horario
    const f = clamp(nukeHold / NUKE_HOLD, 0, 1), rr = 58 * u, a0 = -Math.PI / 2, gap = 0.07;
    hc.save();
    hc.lineCap = 'butt';
    for (let i = 0; i < NUKE_HOLD; i++) {
      const s0 = a0 + (i / NUKE_HOLD) * Math.PI * 2 + gap, s1 = a0 + ((i + 1) / NUKE_HOLD) * Math.PI * 2 - gap;
      setC(R); hc.globalAlpha = 0.25; hc.lineWidth = 7 * u; hc.beginPath(); hc.arc(cx, cy, rr, s0, s1); hc.stroke();
      const fi = clamp(f * NUKE_HOLD - i, 0, 1);
      if (fi > 0) { hc.globalAlpha = 1; hc.beginPath(); hc.arc(cx, cy, rr, s0, s0 + (s1 - s0) * fi); hc.stroke(); }
    }
    hc.globalAlpha = 0.6 + 0.4 * (blink(2 + f * 12) ? 1 : 0); hc.lineWidth = 1.5 * u;
    hc.beginPath(); hc.arc(cx, cy, rr + 9 * u, 0, Math.PI * 2); hc.stroke();
    const ha = a0 + f * Math.PI * 2;                                   // aguja del barrido
    hc.beginPath(); hc.moveTo(cx + Math.cos(ha) * (rr - 8 * u), cy + Math.sin(ha) * (rr - 8 * u)); hc.lineTo(cx + Math.cos(ha) * (rr + 14 * u), cy + Math.sin(ha) * (rr + 14 * u)); hc.stroke();
    hc.restore();
    T('☢', cx, cy - rr - 22 * u, 'center', R, 18);
    if (blink(2 + f * 10) || f > 0.9) T('DETONACIÓN NUCLEAR · SUELTA [E] PARA ABORTAR', cx, stackY, 'center', R, 13);
    stackY += 26 * u;
    hc.globalAlpha = 0.12 + 0.25 * f * (blink(6 + f * 12) ? 1 : 0.3); setC(R); hc.lineWidth = 10 * u; hc.strokeRect(0, 0, W, H);
    hc.globalAlpha = 1; hc.lineWidth = Math.max(1, 1.5 * u);
  }
  if (state === 'impact') {
    hc.shadowBlur = 0; hc.fillStyle = '#000';
    const bh = H * 0.1; hc.fillRect(0, 0, W, bh); hc.fillRect(0, H - bh, W, bh);
    if (impCine && impCine.t < IC.HIT + IC.FREEZE + 0.7) { hc.restore(); return; }
    hc.shadowBlur = 5 * u;
    if (impactInfo) T(impactInfo.text, cx, H - bh / 2, 'center', impactInfo.color, 20);
    T('CÁM. EVALUACIÓN DE DAÑOS', 24 * u, bh / 2, 'left', G, 13);
    T('ENTER · CONTINUAR', cx, bh / 2, 'center', G, 11);
    const left = objectivesLeft();
    T(left ? `OBJETIVOS: ${left} · MISILES: ${M.arsenal}` : 'OBJETIVOS DESTRUIDOS', cx, bh + 22 * u, 'center', left ? G : A, 13);
    if (blink(1.5)) { setC(R); hc.beginPath(); hc.arc(W - 90 * u, bh / 2, 6 * u, 0, 7); hc.fill(); T('REC', W - 76 * u, bh / 2, 'left', R, 13); }
    hc.restore(); return;
  }
  if (state === 'lost') {
    if (blink(2)) T('SEÑAL PERDIDA', cx, cy - 20 * u, 'center', R, 46);
    T(endReason, cx, cy + 34 * u, 'center', G, 16);
    T(M.arsenal > 0 && objectivesLeft() ? `QUEDAN ${M.arsenal} MISILES` : '', cx, cy + 62 * u, 'center', A, 14);
    hc.restore(); return;
  }

  // ---- vuelo (play / paused) ----
  // Disposición: arriba rumbo + estado de radar · centro retícula con anillo de amenazas, velocidad y altitud ·
  // abajo izquierda estado del misil · abajo centro barra de acciones · abajo derecha franja de aproximación.
  if (P.hp < 35 && Math.random() < 0.25) hc.translate(rand(-3, 3) * u, rand(-2, 2) * u);
  if (glitchBurst > 0 && Math.random() < 0.5) hc.translate(rand(-8, 8) * u * glitchAmp, 0);   // el HUD también tiembla con la interferencia
  if (camGlitch > 0) {                                   // corte a la cámara del buscador
    if (Math.random() < 0.7) hc.translate(rand(-14, 14) * u * camGlitch, rand(-4, 4) * u * camGlitch);
    if (Math.random() < camGlitch * 0.9) { hc.save(); hc.shadowBlur = 0; for (let i = 0; i < 4; i++) { hc.fillStyle = ['rgba(255,40,60,0.18)', 'rgba(60,255,120,0.15)', 'rgba(80,160,255,0.18)', 'rgba(255,255,255,0.1)'][i]; hc.fillRect(0, rand(0, H), W, rand(3, 26) * u); } hc.restore(); }
    if (Math.random() < 0.75) {
      const s = '◉ ENLACE BUSCADOR · SINCRONIZANDO', n = Math.floor((1 - camGlitch / 0.6) * s.length * 1.4);
      T(s.slice(0, n) + (n < s.length ? '▌' : ''), cx, cy - 70 * u, 'center', '#7fe8ff', 15);
    }
  }
  const fovR = THREE.MathUtils.degToRad(camera.fov);
  const DIM = 'rgba(124,255,107,0.32)', FAINT = 'rgba(124,255,107,0.55)';
  const panel = (x, y, w, h) => { hc.save(); hc.shadowBlur = 0; hc.fillStyle = 'rgba(0,14,6,0.5)'; hc.fillRect(x, y, w, h); hc.restore(); };

  // Horizonte y escalera de cabeceo (simplificada: sin cifras)
  const right = _c.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  for (let a = -60; a <= 60; a += 10) {
    const rad = a * Math.PI / 180;
    if (Math.abs(rad - P.pitch) > fovR * 0.5) continue;
    const p0 = camera.position.clone().addScaledVector(forwardOf(P.yaw, rad, new V3()), 1000);
    const s0 = toScr(p0); if (!s0.front) continue;
    const s1 = toScr(p0.clone().addScaledVector(right, 60));
    const ang = Math.atan2(s1.y - s0.y, s1.x - s0.x);
    hc.save(); hc.translate(s0.x, s0.y); hc.rotate(ang);
    const gap = 90 * u;
    if (a === 0) { setC(FAINT); line(-W, 0, -gap, 0); line(gap, 0, W, 0); }
    else {
      setC(DIM); const half = 135 * u, tick = (a > 0 ? 6 : -6) * u;
      if (a < 0) hc.setLineDash([6 * u, 6 * u]);
      line(-half, 0, -gap - 20 * u, 0); line(gap + 20 * u, 0, half, 0);
      hc.setLineDash([]);
      line(-half, 0, -half, tick); line(half, 0, half, tick);
    }
    hc.restore();
  }

  // Retícula: hacia donde apunta el morro (en 3ª persona no coincide con el centro)
  const aimS = toScr(_e1.copy(P.pos).addScaledVector(P.fwd, 1000));
  const ax = aimS.on ? aimS.x : cx, ay = aimS.on ? aimS.y : cy;
  setC(G);
  for (let q = 0; q < 4; q++) { hc.beginPath(); hc.arc(ax, ay, 24 * u, q * Math.PI / 2 + 0.3, (q + 1) * Math.PI / 2 - 0.3); hc.stroke(); }
  line(ax - 36 * u, ay, ax - 28 * u, ay); line(ax + 28 * u, ay, ax + 36 * u, ay);
  hc.fillRect(ax - 1.5 * u, ay - 1.5 * u, 3 * u, 3 * u);

  // Anillo de amenazas: cada misil o caza que viene a por ti aparece en el borde, en su dirección
  const threats = [];
  let threat = false, ftrThreat = false;
  _hudQ.copy(camera.quaternion).invert();
  const bearing = (p) => { _e2.copy(p).sub(camera.position).applyQuaternion(_hudQ); return Math.atan2(-_e2.y, _e2.x); };
  for (const m of interceptors) if (m.alive && m.target === 'P') { threat = true; threats.push({ a: bearing(m.pos), d: m.pos.distanceTo(P.pos), c: R, kind: 'm' }); }
  for (const f of fighters) if (f.alive && f.mode === 'attack') {
    const d = f.pos.distanceTo(P.pos);
    if (d < 2500) { if (d < 2000) ftrThreat = true; threats.push({ a: bearing(f.pos), d, c: '#ff9a40', kind: 'f' }); }
  }
  if (P.underFire > 0 && target && !target.dead) threats.push({ a: bearing(target.group.position), d: 0, c: A, kind: 'g' });
  const closestM = threats.filter((q) => q.kind === 'm').sort((p, q) => p.d - q.d)[0];
  if (threats.length) {
    const RR = 66 * u;
    setC(threat ? 'rgba(255,80,64,0.45)' : 'rgba(255,198,64,0.4)');
    hc.setLineDash([3 * u, 5 * u]); hc.beginPath(); hc.arc(ax, ay, RR, 0, 7); hc.stroke(); hc.setLineDash([]);
    for (const t of threats) {
      setC(t.c);
      if (t.kind === 'g') { hc.lineWidth = 4 * u; hc.beginPath(); hc.arc(ax, ay, RR, t.a - 0.35, t.a + 0.35); hc.stroke(); hc.lineWidth = Math.max(1, 1.5 * u); continue; }
      const near = clamp(1 - t.d / 2500, 0, 1), s = (7 + near * 9) * u;
      hc.save(); hc.translate(ax + Math.cos(t.a) * RR, ay + Math.sin(t.a) * RR); hc.rotate(t.a + Math.PI);
      hc.beginPath(); hc.moveTo(-s * 0.2, 0); hc.lineTo(s, -s * 0.7); hc.lineTo(s, s * 0.7); hc.closePath();
      (t.kind === 'm' && (near < 0.6 || blink(6))) ? hc.fill() : hc.stroke();
      hc.restore();
      if (t === closestM) T(fmtDist(t.d), ax + Math.cos(t.a) * (RR + 26 * u), ay + Math.sin(t.a) * (RR + 18 * u), 'center', t.c, 10);
    }
  }

  // Rumbo (cinta superior) y estado frente al radar enemigo
  const hdg = ((-P.yaw * 180 / Math.PI) % 360 + 360) % 360;
  const tapeY = 40 * u, ppd = 7 * u;
  setC(FAINT);
  for (let d = Math.ceil((hdg - 25) / 5) * 5; d <= hdg + 25; d += 5) {
    const x = cx + (d - hdg) * ppd, dd = ((d % 360) + 360) % 360;
    line(x, tapeY, x, tapeY + (dd % 10 === 0 ? 9 : 4) * u);
    if (dd % 30 === 0) T({ 0: 'N', 90: 'E', 180: 'S', 270: 'O' }[dd] || String(dd / 10).padStart(2, '0'), x, tapeY - 9 * u, 'center', FAINT, 11);
  }
  setC(G); line(cx, tapeY + 12 * u, cx - 5 * u, tapeY + 19 * u); line(cx, tapeY + 12 * u, cx + 5 * u, tapeY + 19 * u);
  T(String(Math.round(hdg)).padStart(3, '0'), cx, tapeY + 29 * u, 'center', G, 12);
  {
    const low = P.pos.y < RADAR_ALT;
    const [txt, c, hot] = P.submerged ? ['≈ SUMERGIDO · INVISIBLE', CY, false]
      : P.cloaked ? ['◇ CAMUFLADO · INVISIBLE', CY, false]
      : P.detected ? ['◉ DETECTADO POR RADAR', R, true]
      : low ? ['▼ BAJO EL RADAR', G, false] : ['○ NO DETECTADO', G, false];
    const ty = tapeY + 52 * u;
    hc.font = `${Math.round(12 * u)}px "Lucida Console","Courier New",monospace`;
    const tw = hc.measureText(txt).width + 26 * u;
    panel(cx - tw / 2, ty - 11 * u, tw, 22 * u);
    setC(c); if (!hot || blink(1.6)) hc.strokeRect(cx - tw / 2, ty - 11 * u, tw, 22 * u);
    T(txt, cx, ty, 'center', c, 12);
    if (P.overhead) T('ÁNGULO MUERTO DE LOS CIWS', cx, ty + 22 * u, 'center', A, 11);
  }

  // Misión (arriba a la izquierda, dos líneas)
  T(missionName(), 30 * u, 30 * u, 'left', G, 13);
  T(`MISIL ${M.sortie}/${M.total} · OBJETIVOS ${objectivesLeft()} · T+${missionT.toFixed(0)} s`, 30 * u, 49 * u, 'left', FAINT, 11);

  // Velocidad (izquierda) y altitud con suelo de radar (derecha)
  const lx = cx - 235 * u, rx = cx + 235 * u;
  {
    const c = P.overdrive || P.boost ? A : G;
    setC(c); hc.strokeRect(lx - 46 * u, cy - 15 * u, 92 * u, 30 * u);
    T(String(Math.round(P.speed)), lx - 6 * u, cy, 'center', c, 19); T('m/s', lx + 40 * u, cy + 7 * u, 'right', FAINT, 9);
    const st = P.overdrive ? 'SOBREIMPULSO' : P.boost ? 'POSTCOMBUSTIÓN' : P.brake ? 'FRENO' : P.fuel <= 0 ? 'PLANEO' : P.pitch < -0.35 ? 'PICADO' : '';
    if (st) T(st, lx, cy + 27 * u, 'center', A, 11);
  }
  {
    const alt = P.pos.y, low = alt < RADAR_ALT, c = alt < 25 ? R : low ? G : A;
    setC(c); hc.strokeRect(rx - 46 * u, cy - 15 * u, 92 * u, 30 * u);
    T(String(Math.round(alt)), rx - 6 * u, cy, 'center', c, 19); T('m', rx + 40 * u, cy + 7 * u, 'right', FAINT, 9);
    if (alt < 300) {                     // escala 0–120 m: por debajo de la marca RADAR no te ven
      const sx = rx + 60 * u, y0 = cy + 48 * u, sh = 96 * u, Y = (h) => y0 - clamp(h / 120, 0, 1) * sh;
      setC(DIM); line(sx, y0, sx, y0 - sh);
      setC(low ? G : A); hc.fillRect(sx - 2 * u, Y(alt), 4 * u, y0 - Y(alt));
      setC(A); line(sx - 7 * u, Y(RADAR_ALT), sx + 7 * u, Y(RADAR_ALT)); T('RADAR', sx + 10 * u, Y(RADAR_ALT), 'left', A, 9);
      setC(R); line(sx - 5 * u, Y(25), sx + 5 * u, Y(25));
      if (alt > 120) T('▲', sx, y0 - sh - 8 * u, 'center', A, 10);
    }
  }

  // Arriba a la derecha: radar, enlace de vídeo y ayuda de controles al principio
  drawRadar(W - 112 * u, 150 * u, 78 * u, u, now, T, setC, line, blink);
  if (!settings.third && state === 'play') {
    const q = clamp(1 - glitchLvl, 0, 1), bars = Math.max(1, Math.round(q * 5)), bad = glitchBurst > 0 || bars <= 2;
    T(bad && blink(6) ? 'INTERFERENCIA' : 'VÍDEO', W - 92 * u, 30 * u, 'right', bad ? R : FAINT, 10);
    for (let i = 0; i < 5; i++) { setC(i < bars ? (bad ? R : G) : '#1d3a1d'); hc.fillRect(W - 84 * u + i * 11 * u, 34 * u - (4 + i * 2.5) * u, 7 * u, (4 + i * 2.5) * u); }
  }
  if (missionT < 7) T('[C] CÁMARA · [TAB] CAMBIAR BLANCO', W - 30 * u, 266 * u, 'right', FAINT, 10);
  if (Sfx.muted) T('SONIDO OFF', W - 30 * u, missionT < 7 ? 282 * u : 266 * u, 'right', FAINT, 10);

  // Vídeo del dron líder
  if (TACX.feed && !TACX.cine) {
    const r = feedRect(), fd = TACX.feed;
    setC(CY); hc.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    brackets(r.x + r.w / 2, r.y + r.h / 2, r.w / 2 + 8 * u, r.h / 2 + 8 * u, 12 * u);
    T(fd.cur ? `DRON ${fd.cur.idx} · VÍDEO EN DIRECTO` : 'ENJAMBRE: SIN SEÑAL', r.x, r.y - 14 * u, 'left', CY, 11);
    if (blink(1.5)) { setC(R); hc.beginPath(); hc.arc(r.x + r.w - 30 * u, r.y - 14 * u, 4 * u, 0, 7); hc.fill(); T('REC', r.x + r.w, r.y - 14 * u, 'right', R, 10); }
    if (fd.cur) {
      const d = fd.cur.aim ? fd.cur.aim(_e1) : null;
      T(d ? `BLANCO ${fmtDist(d.distanceTo(fd.cur.pos))}` : 'SIN BLANCO', r.x + 6 * u, r.y + r.h + 14 * u, 'left', CY, 10);
      line(r.x + r.w / 2 - 10 * u, r.y + r.h / 2, r.x + r.w / 2 + 10 * u, r.y + r.h / 2);
      line(r.x + r.w / 2, r.y + r.h / 2 - 10 * u, r.x + r.w / 2, r.y + r.h / 2 + 10 * u);
    }
    if (fd.lost > 0 || !fd.cur) T(fd.cur ? 'IMPACTO · CAMBIANDO DE DRON' : 'SEÑAL PERDIDA', r.x + r.w / 2, r.y + r.h / 2 + 22 * u, 'center', R, 12);
  }

  // Abajo a la izquierda: estado del misil (integridad, combustible) y créditos
  {
    const x = 30 * u, w = 190 * u, y = H - 78 * u;
    panel(x - 10 * u, y - 46 * u, w + 20 * u, 92 * u);
    const bar = (yy, f, c, label, val) => {
      T(label, x, yy - 9 * u, 'left', c, 10); T(val, x + w, yy - 9 * u, 'right', c, 11);
      setC(c); hc.strokeRect(x, yy, w, 9 * u); hc.fillRect(x + 2, yy + 2, Math.max(0, (w - 4) * clamp(f, 0, 1)), 9 * u - 4);
    };
    bar(y - 22 * u, P.hp / 100, P.hp < 35 ? (blink(3) ? R : A) : P.hp < 65 ? A : G, 'INTEGRIDAD', Math.round(P.hp) + ' %');
    bar(y + 14 * u, P.fuel / FUEL, P.fuel < 8 ? (blink(3) ? R : A) : G, 'COMBUSTIBLE', P.fuel > 0 ? P.fuel.toFixed(0) + ' s' : 'PLANEO');
    T(`₵ ${credits}`, x, y - 62 * u, 'left', A, 13);
    const tn = performance.now() / 1000;
    let k = 0;
    for (const p of crPops) {
      const a = tn - p.born;
      if (a > 2.4) continue;
      hc.globalAlpha = clamp(a < 0.15 ? a / 0.15 : a > 1.8 ? (2.4 - a) / 0.6 : 1, 0, 1);
      T(`${p.n > 0 ? '+' : '−'}${Math.abs(p.n)} ₵${p.label ? ' · ' + p.label : ''}`, x + (a < 0.15 ? (1 - a / 0.15) * 30 * u : 0), y - 82 * u - k * 18 * u - a * 10 * u, 'left', '#ffe28a', 12);
      hc.globalAlpha = 1; k++;
    }
  }

  // Abajo en el centro: barra de acciones (tecla · icono · cargas · recarga)
  {
    const slots = [], ab = MT.ab;
    slots.push({ key: 'F', ico: '✦', name: 'SEÑUELOS', n: P.flares, st: P.flares > 0 ? (threat ? 'hot' : 'ready') : 'empty' });
    if (MT.nuke) slots.push({ key: 'E', ico: '☢', name: 'ARMADA', n: '', st: 'nuke' });
    else {
      const st = AB.active > 0 ? 'active' : AB.charges <= 0 ? 'empty' : AB.cd > 0 ? 'cd' : 'ready';
      const f = AB.active > 0 ? AB.active / ab.dur : AB.cd > 0 ? 1 - AB.cd / ab.cd : 0;
      slots.push({ key: 'E', ico: ICON[MT.id] || '◆', name: ab.name, n: AB.charges, st, f, big: true });
    }
    slots.push({ key: 'X', ico: '↻', name: 'TONEL', n: '', st: P.rollT > 0 ? 'active' : P.rollCd > 0 ? 'cd' : 'ready', f: P.rollCd > 0 ? 1 - P.rollCd / ROLL_CD : 0, lab: P.rollCd > 0 && P.rollT <= 0 ? `${P.rollCd.toFixed(1)} s` : '' });
    const tid = equippedTac();
    if (tid) slots.push({ key: 'Q', ico: UPG_BY[tid].ico, name: UPG_BY[tid].name, n: '', st: TACX.used ? 'empty' : 'ready' });
    const SICO = { prec: '✈', alto: '⇊', nuke: '☢' };
    for (const k of SUP_KEYS) {
      const n = M.sup[k], busy = strikes.some((s) => s.kind === k);
      if (n <= 0 && !busy) continue;                        // solo lo que puedes usar
      slots.push({ key: SUP[k].key, ico: SICO[k], name: SUP[k].name, n, st: busy ? 'active' : k === 'nuke' ? 'nuke' : 'ready' });
    }
    const sp = 84 * u, s = 54 * u, y = H - 66 * u, x0 = cx - (slots.length - 1) * sp / 2;
    slots.forEach((sl, i) => {
      const x = x0 + i * sp;
      const c = sl.st === 'active' ? A : sl.st === 'hot' ? (blink(4) ? A : G) : sl.st === 'nuke' ? R : sl.st === 'empty' ? DIM : sl.st === 'cd' ? FAINT : G;
      panel(x - s / 2, y - s / 2, s, s);
      if (sl.f > 0 && sl.f < 1) { setC(c); hc.globalAlpha = 0.28; hc.fillRect(x - s / 2, y + s / 2 - s * sl.f, s, s * sl.f); hc.globalAlpha = 1; }
      setC(c); hc.strokeRect(x - s / 2, y - s / 2, s, s);
      if ((sl.st === 'active' || sl.st === 'hot') && blink(4)) hc.strokeRect(x - s / 2 - 3 * u, y - s / 2 - 3 * u, s + 6 * u, s + 6 * u);
      T(sl.key, x - s / 2 + 5 * u, y - s / 2 + 8 * u, 'left', c, 10);
      T(sl.ico, x, y + 1 * u, 'center', c, 22);
      if (sl.n !== '') T(String(sl.n), x + s / 2 - 5 * u, y + s / 2 - 8 * u, 'right', c, 11);
      const nm = sl.name.length > 11 ? sl.name.slice(0, 10) + '.' : sl.name;
      T(sl.lab ? sl.lab : sl.st === 'cd' ? `${AB.cd.toFixed(1)} s` : sl.st === 'active' && sl.key === 'E' ? `${AB.active.toFixed(1)} s` : nm, x, y + s / 2 + 11 * u, 'center', c, 9);
    });
    // Efectos activos, encima de la barra
    const st = [];
    if (TACX.ecmT > 0) st.push(`ECM ${TACX.ecmT.toFixed(0)} s`);
    if (TACX.decoy) st.push(`SEÑUELO HOLO ${(TACX.decoy.T - TACX.decoy.t).toFixed(0)} s`);
    if (TACX.fields.some((f) => !f.beacon)) st.push('INCENDIO EN EL BLANCO');
    if (TACX.timers.length) st.push(`MORTEROS ×${TACX.timers.length}`);
    if (PU.shield > 0) st.push(`ESCUDO ${PU.shield.toFixed(0)} s`);
    if (PU.turbo > 0) st.push(`TURBO ${PU.turbo.toFixed(0)} s`);
    if (ships.some((s) => !s.dead && s.samJam > 0)) st.push('DEFENSAS CEGADAS');
    if (st.length) T(st.join('  ·  '), cx, y - s / 2 - 16 * u, 'center', CY, 11);
    if (AB.active > 0 && blink(2.5)) {
      const big = { lanza: '» SOBREIMPULSO «', espectro: '◇ CAMUFLAJE ◇', martillo: '⬡ ESCUDO ⬡', aguja: '◷ TIEMPO BALA ◷', hiper: '»» SCRAMJET ««', tele: '▣ GUIADO TV ▣', torpedo: '≈ INMERSIÓN ≈' }[MT.id];
      if (big) { T(big, cx, stackY, 'center', MT.id === 'espectro' ? CY : MT.id === 'martillo' ? '#8fd0ff' : A, 16); }
    }
    if (AB.active > 0) stackY += 28 * u;
    if (P.shielded) {
      setC(`rgba(120,200,255,${0.35 + P.shieldHit * 0.6})`);
      hc.lineWidth = Math.max(2, 3 * u); hc.strokeRect(14 * u, 14 * u, W - 28 * u, H - 28 * u); hc.lineWidth = Math.max(1, 1.5 * u);
    }
  }

  // Etiquetas en el mundo: zona de impacto y potenciadores cercanos
  for (const z of TACX.zones) {
    const sp = toScr(_e1.copy(z.center).setY(z.ship.H ? z.ship.H + 40 : 40));
    if (sp.on && blink(3)) T(`▼ ${z.label} ▼`, sp.x, sp.y, 'center', R, 12);
  }
  for (const p of pickups) if (!p.taken) {
    const d = p.pos.distanceTo(P.pos);
    if (d > 1500) continue;
    const sp = toScr(_e1.copy(p.g.position).setY(p.g.position.y + 12));
    const inStack = Math.abs(sp.x - cx) < 240 * u && sp.y > cy + 96 * u && sp.y < stackY + Math.min(msgs.length, 5) * 23 * u + 10 * u;   // no pisar la pila central
    if (sp.on && !inStack) T(`${PICKS[p.kind].ico} ${PICKS[p.kind].name}`, sp.x, sp.y, 'center', '#' + PICKS[p.kind].col.toString(16).padStart(6, '0'), 11);
  }

  // Blanco: corchetes en pantalla + franja de aproximación (abajo a la derecha)
  if (target && !target.dead) {
    const tp = targetAimPoint(new V3()), dist = tp.distanceTo(P.pos);
    const ts = toScr(tp), c = P.hardLock ? R : P.locked ? A : G;
    const pips = '■'.repeat(target.hp) + '□'.repeat(target.maxHp - target.hp);
    if (ts.on) {
      const f = (H / 2) / Math.tan(fovR / 2);
      const half = clamp(target.L / dist * f * 0.5, 16 * u, 260 * u), hh = Math.max(12 * u, half * 0.45);
      setC(c); brackets(ts.x, ts.y, half, hh, 10 * u);
      T(half > 40 * u ? `${target.name} ${pips}` : pips, ts.x, ts.y - hh - 10 * u, 'center', c, half > 40 * u ? 12 : 10);   // el nombre completo está en la franja
      if (P.hardLock) {
        // Mirilla de fijado: círculo con marcas, cruz con hueco, corchetes que giran y "FIJADO"
        const r0 = clamp(half * 0.55, 26 * u, 90 * u), sp = now * 1.6;
        setC(R); hc.lineWidth = Math.max(1.5, 2 * u);
        hc.beginPath(); hc.arc(ts.x, ts.y, r0, 0, Math.PI * 2); hc.stroke();
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          line(ts.x + Math.cos(a) * r0 * 0.35, ts.y + Math.sin(a) * r0 * 0.35, ts.x + Math.cos(a) * (r0 + 12 * u), ts.y + Math.sin(a) * (r0 + 12 * u));
          const b = a + Math.PI / 4 + sp;
          hc.beginPath(); hc.arc(ts.x, ts.y, r0 + 7 * u, b - 0.22, b + 0.22); hc.stroke();
        }
        hc.beginPath(); hc.arc(ts.x, ts.y, 2.5 * u, 0, Math.PI * 2); hc.fill();
        hc.lineWidth = Math.max(1, 1.5 * u);
        if (blink(4)) T('◆ FIJADO ◆', ts.x, ts.y + r0 + 24 * u, 'center', R, 14);
      } else if (P.locked) {
        setC(A); const k = 7 * u;
        hc.beginPath(); hc.moveTo(ts.x, ts.y - k); hc.lineTo(ts.x + k, ts.y); hc.lineTo(ts.x, ts.y + k); hc.lineTo(ts.x - k, ts.y); hc.closePath(); hc.stroke();
      }
    } else edgeArrow(ts, G, target.obj ? 'OBJ' : 'ESC');
    // Franja: tu misil avanza hacia el blanco (derecha) cruzando las zonas SAM y CIWS
    const samOn = ships.some((s) => !s.dead && s.sam), ciwsOn = target.ciws && target.ciws.some((q) => !q.dead);
    const samR = samOn ? LV.samCfg.range : 0, ciR = LV.ciwsCfg.range;
    const maxR = Math.max(samR, ciR * 1.6, 2500);
    const w = 270 * u, x1 = W - 34 * u, x0 = x1 - w, y = H - 62 * u, X = (d) => x1 - clamp(d / maxR, 0, 1) * w;
    panel(x0 - 12 * u, y - 44 * u, w + 24 * u, 82 * u);
    T(`${target.name}${target.obj ? '' : ' (ESCOLTA)'} ${pips}`, x0, y - 30 * u, 'left', c, 11);
    T(P.hardLock ? '◆ FIJADO · TERMINAL' : P.locked ? '◆ BLANCO' : 'BUSCANDO', x1, y - 30 * u, 'right', c, 11);
    hc.save(); hc.shadowBlur = 0;
    hc.fillStyle = 'rgba(124,255,107,0.12)'; hc.fillRect(x0, y - 6 * u, w, 12 * u);
    if (samR) { hc.fillStyle = 'rgba(255,80,64,0.2)'; hc.fillRect(X(samR), y - 6 * u, X(600) - X(samR), 12 * u); }
    hc.fillStyle = ciwsOn ? 'rgba(255,80,64,0.55)' : 'rgba(255,80,64,0.15)'; hc.fillRect(X(ciR), y - 6 * u, X(CIWS_MIN) - X(ciR), 12 * u);
    hc.fillStyle = 'rgba(255,198,64,0.5)'; hc.fillRect(X(CIWS_MIN), y - 6 * u, x1 - X(CIWS_MIN), 12 * u);
    hc.restore();
    setC(FAINT); hc.strokeRect(x0, y - 6 * u, w, 12 * u);
    if (samR) T('SAM', (X(samR) + X(600)) / 2, y + 1 * u, 'center', 'rgba(255,170,160,0.9)', 8);
    T('CIWS', (X(ciR) + X(CIWS_MIN)) / 2, y + 1 * u, 'center', '#ffd0c8', 8);
    T('◆', x1 + 9 * u, y, 'center', c, 11);
    const mx = X(dist);
    setC(G); hc.beginPath(); hc.moveTo(mx, y + 8 * u); hc.lineTo(mx - 6 * u, y + 17 * u); hc.lineTo(mx + 6 * u, y + 17 * u); hc.closePath(); hc.fill();
    line(mx, y - 9 * u, mx, y + 8 * u);
    const zone = dist < CIWS_MIN ? ['TERMINAL · ¡IMPACTO!', A] : dist < ciR && ciwsOn ? ['ZONA CIWS · ZIGZAGUEA', R] : samR && dist < samR ? ['ZONA SAM · VUELA BAJO', '#ff9a8a'] : ['FUERA DE ALCANCE', G];
    T(`${fmtDist(dist)} · ${(dist / Math.max(1, P.speed)).toFixed(1)} s`, x0, y + 27 * u, 'left', G, 11);
    T(zone[0], x1, y + 27 * u, 'right', zone[1], 11);
  } else T('SIN BLANCOS', W - 34 * u, H - 62 * u, 'right', G, 13);

  // Resto de buques (marcas discretas)
  for (const s of ships) {
    if (s === target || s.dead) continue;
    const sc = toScr(aimPointOf(s, _e2));
    if (!sc.on) continue;
    const c = s.obj ? 'rgba(255,198,64,0.75)' : 'rgba(124,255,107,0.5)';
    setC(c); hc.strokeRect(sc.x - 6 * u, sc.y - 4 * u, 12 * u, 8 * u);
    if (s.obj || s.static) T(s.static ? 'SAM' : 'OBJ', sc.x, sc.y - 12 * u, 'center', c, 9);
  }
  // Cazas e interceptores visibles en pantalla (las amenazas fuera de pantalla ya están en el anillo)
  for (const f of fighters) {
    if (!f.alive) continue;
    const sc = toScr(f.pos); if (!sc.on) continue;
    const atk = f.mode === 'attack', c = atk ? R : 'rgba(255,80,64,0.55)', k = 7 * u;
    setC(c); hc.beginPath(); hc.moveTo(sc.x - k, sc.y); hc.lineTo(sc.x, sc.y - k); hc.lineTo(sc.x + k, sc.y); hc.lineTo(sc.x, sc.y + k); hc.closePath(); hc.stroke();
    if (atk) T('CAZA', sc.x, sc.y + 14 * u, 'center', c, 9);
  }
  for (const m of interceptors) {
    if (!m.alive) continue;
    const mine = m.target === 'P', sc = toScr(m.pos);
    if (!sc.on) continue;
    const c = mine ? R : 'rgba(255,198,64,0.5)', k = 8 * u;
    setC(c); hc.beginPath(); hc.moveTo(sc.x, sc.y - k); hc.lineTo(sc.x + k, sc.y + k * 0.7); hc.lineTo(sc.x - k, sc.y + k * 0.7); hc.closePath(); hc.stroke();
  }
  for (const st of strikes) {
    const pts = st.jets ? st.jets.map((j) => j.pos) : st.mesh ? [st.pos] : [];
    for (const p of pts) { const sc = toScr(p); if (!sc.on) continue; setC(CY); hc.beginPath(); hc.arc(sc.x, sc.y, 6 * u, 0, 7); hc.stroke(); }
  }

  // Un solo aviso a la vez, por prioridad
  if (nukeStrike) {
    const left = Math.max(0, nukeStrike.T - nukeStrike.t);
    const gz = nukeStrike.at || fleetCenter(_e3);
    const dz = Math.hypot(P.pos.x - gz.x, P.pos.z - gz.z), safe = dz > NUKE_DMG * 0.9;
    if (blink(2)) T(`☢ DETONACIÓN NUCLEAR EN ${Math.ceil(left)} ☢`, cx, cy - 210 * u, 'center', R, 20);
    T(`PUNTO CERO A ${fmtDist(dz)} · ${safe ? 'DISTANCIA SEGURA' : '¡ALÉJATE!'}`, cx, cy - 186 * u, 'center', safe ? G : R, 12);
  }
  const warn = threat ? [P.flares > 0 ? '▲ MISIL ENTRANTE · [F] SEÑUELOS ▲' : '▲ MISIL ENTRANTE · ¡ESQUIVA! ▲', R, 22]
    : ftrThreat ? ['▲ CAZA ENEMIGO ▲', R, 20]
    : P.underFire > 0 ? ['FUEGO ANTIAÉREO · ZIGZAGUEA', A, 16]
    : P.pos.y < 25 ? ['¡ALTITUD!', R, 16]
    : P.fuel > 0 && P.fuel < 8 ? ['COMBUSTIBLE BAJO', R, 15] : null;
  if (warn && blink(3)) {
    hc.font = `${Math.round(warn[2] * u)}px "Lucida Console","Courier New",monospace`;
    const tw = hc.measureText(warn[0]).width + 30 * u, wy = cy - 140 * u;
    panel(cx - tw / 2, wy - 16 * u, tw, 32 * u);
    setC(warn[1]); hc.strokeRect(cx - tw / 2, wy - 16 * u, tw, 32 * u);
    T(warn[0], cx, wy, 'center', warn[1], warn[2]);
  }
  // Mensajes: cada uno en su franja con fondo, los más nuevos abajo; se desvanecen al acabar
  {
    const vis = msgs.slice(-(settings.third ? 5 : 4));
    hc.font = `${Math.max(9, Math.round(13 * u))}px "Lucida Console","Courier New",monospace`;
    for (const m of vis) {
      const a = clamp(m.life / 0.35, 0, 1), tw = hc.measureText(m.text).width + 22 * u;
      hc.globalAlpha = a * 0.55; hc.shadowBlur = 0; hc.fillStyle = '#020806'; hc.fillRect(cx - tw / 2, stackY - 10 * u, tw, 20 * u);
      hc.globalAlpha = a; hc.shadowBlur = 5 * u;
      T(m.text, cx, stackY, 'center', m.color, 13); stackY += 23 * u;
    }
    hc.globalAlpha = 1;
  }
  if (state === 'paused') { hc.restore(); return; }
  if (missionT < 4 && !document.pointerLockElement) T('HAZ CLIC PARA CAPTURAR EL RATÓN', cx, cy - 190 * u, 'center', A, 12);
  hc.restore();
}

// Radar táctico (arriba a la derecha): rumbo arriba, tú en el centro
function drawRadar(x0, y0, R, u, now, T, setC, line, blink) {
  const { G, A } = COL, RD = COL.R, CY = '#7fe8ff';
  const tgtD = target ? target.group.position.distanceTo(P.pos) : 0;
  const range = tgtD > 5600 ? 12000 : 6000, k = R / range;
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const map = (p) => { const dx = p.x - P.pos.x, dz = p.z - P.pos.z; return [x0 + (dx * rx + dz * rz) * k, y0 - (dx * fx + dz * fz) * k]; };
  hc.save();
  hc.shadowBlur = 0;
  hc.beginPath(); hc.arc(x0, y0, R, 0, 7); hc.fillStyle = 'rgba(0,16,6,0.62)'; hc.fill();
  hc.clip();
  setC('rgba(124,255,107,0.22)'); hc.shadowBlur = 0;
  hc.beginPath(); hc.arc(x0, y0, R / 3, 0, 7); hc.stroke();
  hc.beginPath(); hc.arc(x0, y0, R * 2 / 3, 0, 7); hc.stroke();
  line(x0 - R, y0, x0 + R, y0); line(x0, y0 - R, x0, y0 + R);
  // Barrido
  const sw = (now * 1.6) % (Math.PI * 2);
  for (let i = 0; i < 12; i++) {
    hc.strokeStyle = `rgba(124,255,107,${0.4 - i * 0.032})`;
    line(x0, y0, x0 + Math.cos(sw - i * 0.05) * R, y0 + Math.sin(sw - i * 0.05) * R);
  }
  // Islas
  hc.fillStyle = 'rgba(124,255,107,0.14)';
  for (const is of islands) { const [x, y] = map(is); hc.beginPath(); hc.arc(x, y, Math.max(1.5, is.R * k), 0, 7); hc.fill(); }
  // Punto cero nuclear
  const ns = strikes.find((s) => s.kind === 'nuke');
  if (ns && blink(2)) {
    const [x, y] = map(ns.at || fleetCenter(_e3));
    setC(RD); hc.setLineDash([3 * u, 3 * u]); hc.beginPath(); hc.arc(x, y, NUKE_DMG * 0.9 * k, 0, 7); hc.stroke(); hc.setLineDash([]);
  }
  if (lastNuke && lastNuke.t < 6) { const [x, y] = map(lastNuke.pos); setC('rgba(255,240,200,0.8)'); hc.beginPath(); hc.arc(x, y, Math.min(5000, lastNuke.t * 1100) * k, 0, 7); hc.stroke(); }
  // Buques
  for (const s of ships) {
    if (s.dead) continue;
    const [x, y] = map(s.group.position);
    const sz = Math.max(2.5 * u, Math.min(7 * u, s.L * k * 1.4));
    const c = s.obj ? A : G;
    if (s === target && !blink(4)) continue;
    setC(c);
    if (s.static) { hc.beginPath(); hc.moveTo(x, y - sz); hc.lineTo(x + sz, y); hc.lineTo(x, y + sz); hc.lineTo(x - sz, y); hc.closePath(); hc.fill(); }
    else hc.fillRect(x - sz / 2, y - sz / 2, sz, sz);
  }
  // Interceptores y cazas
  for (const m of interceptors) {
    if (!m.alive) continue;
    const [x, y] = map(m.pos);
    hc.fillStyle = m.target === 'P' ? RD : 'rgba(255,198,64,0.6)'; hc.fillRect(x - 1.5 * u, y - 1.5 * u, 3 * u, 3 * u);
  }
  const tri = (x, y, dir, c) => {
    const a = Math.atan2(dir.x * rx + dir.z * rz, dir.x * fx + dir.z * fz);
    hc.save(); hc.translate(x, y); hc.rotate(a); setC(c);
    hc.beginPath(); hc.moveTo(0, -5 * u); hc.lineTo(3.5 * u, 4 * u); hc.lineTo(-3.5 * u, 4 * u); hc.closePath(); hc.fill(); hc.restore();
  };
  for (const f of fighters) if (f.alive) { const [x, y] = map(f.pos); tri(x, y, f.dir, RD); }
  for (const p of pickups) if (!p.taken) {                     // potenciadores: rombos de su color
    const [x, y] = map(p.pos), s = 3.5 * u;
    hc.fillStyle = '#' + PICKS[p.kind].col.toString(16).padStart(6, '0');
    hc.beginPath(); hc.moveTo(x, y - s); hc.lineTo(x + s, y); hc.lineTo(x, y + s); hc.lineTo(x - s, y); hc.closePath(); hc.fill();
  }
  for (const st of strikes) {
    if (st.jets) for (const j of st.jets) { const [x, y] = map(j.pos); tri(x, y, j.dir, CY); }
    if (st.mesh) { const [x, y] = map(st.pos); tri(x, y, st.dir, CY); }
  }
  hc.restore();
  // Marco, jugador y norte
  hc.save();
  setC(G); hc.beginPath(); hc.arc(x0, y0, R, 0, 7); hc.stroke();
  hc.beginPath(); hc.moveTo(x0, y0 - 6 * u); hc.lineTo(x0 + 4 * u, y0 + 5 * u); hc.lineTo(x0 - 4 * u, y0 + 5 * u); hc.closePath(); hc.fill();
  const [nx, ny] = map(_e3.set(P.pos.x, 0, P.pos.z - range));
  const na = Math.atan2(ny - y0, nx - x0);
  T('N', x0 + Math.cos(na) * (R + 9 * u), y0 + Math.sin(na) * (R + 9 * u), 'center', G, 10);
  T(`RADAR ${range / 1000} km`, x0, y0 + R + 14 * u, 'center', G, 10);
  hc.restore();
}

// ---------------------------------------------------------------------
//  Interfaz: menús, teclado, ratón, pausa
// ---------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
// Fundido a negro: oscurece, ejecuta el cambio de pantalla y vuelve a aclarar
let fading = false;
function fadeThrough(fn, out = 0.45, inn = 0.7) {
  if (fading) return;
  fading = true;
  const f = $('fade');
  f.style.transitionDuration = out + 's'; f.classList.add('on');
  setTimeout(() => {
    try { fn(); } finally {
      requestAnimationFrame(() => { f.style.transitionDuration = inn + 's'; f.classList.remove('on'); setTimeout(() => { fading = false; }, inn * 1000); });
    }
  }, out * 1000);
}
function showScreen(id) {
  for (const s of ['boot', 'menu', 'pause', 'result', 'rearm']) $(s).classList.toggle('on', s === id);
  if (id !== 'menu') { shopOpen = false; $('shop').classList.remove('on'); }
}

function refreshSettingsLabels() {
  $('invState').textContent = settings.invert ? 'SÍ' : 'NO';
  $('resState').textContent = RES[settings.res] + 'p';
  $('muteState').textContent = settings.mute ? 'NO' : 'SÍ';
  $('camState').textContent = settings.third ? '3ª' : '1ª';
  $('profLow').classList.toggle('on', !settings.high); $('profHigh').classList.toggle('on', settings.high);
  $('profDesc').textContent = settings.high
    ? `El avión te suelta a ${HIGH_ALT} m. Te detectan antes, pero en picado ganas velocidad y los CIWS no pueden apuntar a la vertical.`
    : 'El avión te suelta a 340 m. Baja de 40 m para volar bajo el radar enemigo hasta el último momento.';
  $('tabCamp').classList.toggle('on', settings.mode !== 'endless'); $('tabEnd').classList.toggle('on', settings.mode === 'endless');
  if ($('rmProf')) $('rmProf').textContent = settings.high ? 'ALTA COTA' : 'RASANTE';
}

// ---- Efectos de interfaz: cartas que se inclinan, letras que se barajan, números que ruedan ----
function tilt(el, k = 1) {
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', (-y * 18 * k).toFixed(1) + 'deg'); el.style.setProperty('--ry', (x * 22 * k).toFixed(1) + 'deg');
    el.style.setProperty('--mx', ((x + 0.5) * 100).toFixed(0) + '%');
  });
  el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
}
const GLYPHS = '█▓▒░#@%&$01ΔΣΞ¥§';
function scramble(el, text, ms = 420) {
  const t0 = performance.now();
  clearInterval(el._scr);
  el._scr = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms), n = Math.floor(text.length * k);
    el.textContent = text.slice(0, n) + Array.from(text.slice(n), (c) => (c === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join('');
    if (k >= 1) clearInterval(el._scr);
  }, 30);
}
function rollNumbers(root) {
  root.querySelectorAll('.roll').forEach((el, i) => {
    const v = Number(el.dataset.v) || 0, t0 = performance.now() + 250 + i * 120, dur = 900;
    const step = () => {
      const k = (performance.now() - t0) / dur;
      if (k < 0) { el.textContent = '0'; requestAnimationFrame(step); return; }
      if (k >= 1) { el.textContent = String(v); el.classList.add('done'); Sfx.tick(1.4); return; }
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(v * e + (Math.random() - 0.5) * v * 0.08 * (1 - k)));
      if (Math.random() < 0.35) Sfx.tick(0.8 + k);
      requestAnimationFrame(step);
    };
    el.classList.remove('done'); step();
  });
}
function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

// ---- Visor 3D del misil (hangar del menú) ----
const viewer = (() => {
  const cv = $('viewer');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: true });
  r.setPixelRatio(1); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setClearColor(0x000000, 0);
  const sc = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 2, 0.1, 300);
  cam.position.set(0, 3.0, 16); cam.lookAt(0, 0.2, 0);
  sc.add(new THREE.HemisphereLight(0xcfe6ff, 0x203020, 0.75 * LIGHT));
  const dl = new THREE.DirectionalLight(0xfff0d0, 1.1 * LIGHT); dl.position.set(4, 6, 5); sc.add(dl);
  const rim = new THREE.DirectionalLight(0x7cff6b, 0.7 * LIGHT); rim.position.set(-5, 2, -6); sc.add(rim);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 0.5, 8), lam(0x16241a)); ped.position.y = -2.4; sc.add(ped);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x7cff6b, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.7, 3.95, 8), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = -2.14; sc.add(ring);
  const holder = new THREE.Group(); sc.add(holder);
  let model = null, t = 0, drop = 1, spin = 0.6, vel = 0.9, drag = null, flash = 0;
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag === null) return; const dx = e.clientX - drag; drag = e.clientX; spin += dx * 0.012; vel = dx * 0.6; });
  cv.addEventListener('pointerup', () => { drag = null; });
  function show(mt, anim) {
    if (model) holder.remove(model);
    model = buildMissileModel(mt);
    model.scale.setScalar(8.5 / (mt.look.len * 1.35));
    holder.add(model);
    ringMat.color.setHex(mt.nuke ? 0xff5040 : 0x7cff6b);
    if (anim) { drop = 0; vel = 7; flash = 1; Sfx.drop(); }
  }
  function update(dt) {
    if (!model) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const iw = Math.max(64, Math.round(w / 2.5)), ih = Math.max(36, Math.round(h / 2.5));
    if (cv.width !== iw || cv.height !== ih) { r.setSize(iw, ih, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    t += dt;
    if (drag === null) { vel = lerp(vel, 0.9, 1 - Math.exp(-dt * 1.5)); spin += vel * dt; }
    drop = Math.min(1, drop + dt / 0.9);
    const e = drop >= 1 ? 1 : 1 - Math.pow(2, -10 * drop) * Math.cos(drop * 18);   // caída con rebote elástico
    holder.position.y = (1 - e) * 7 + Math.sin(t * 1.6) * 0.15;
    holder.rotation.set(0.2 + Math.sin(t * 0.9) * 0.05, spin, Math.sin(t * 1.3) * 0.06 + (1 - e) * 1.2);
    const ud = model.userData;
    ud.flame.visible = ud.core.visible = true; ud.shield.visible = false;
    ud.flame.scale.set(1, 0.7 + Math.random() * 0.5, 1);
    flash = Math.max(0, flash - dt * 3);
    ped.scale.y = 1 + flash * 0.6;
    cv.style.filter = flash > 0.05 ? `brightness(${1 + flash * 1.5})` : '';
    r.render(sc, cam);
  }
  return { show, update };
})();

// ---- Selección de misil ----
const STAT = (m) => [
  ['VELOCIDAD', m.speed, 190, 255, m.speed + ' m/s'], ['AGILIDAD', m.turn, 0.65, 1.2, Math.round(m.turn * 100) + ' %'],
  ['BLINDAJE', m.hp, 50, 150, String(m.hp)], ['SEÑUELOS', m.flares, 2, 6, String(m.flares)],
  ['COMBUSTIBLE', m.fuel, 38, 56, m.fuel + ' s'], ['DAÑO', m.nuke ? 6 : m.dmg + m.crit * 0.5, 0.5, 6, m.nuke ? 'NUCLEAR' : `×${m.dmg} · PUENTE ×${m.dmg + m.crit}`],
];
const ICON = { lanza: '➶', espectro: '◇', martillo: '⬢', aguja: '➹', atomico: '☢', hiper: '⇶', tele: '⌬', enjambre: '⁂', halcon: '✈', torpedo: '≈', salto: '⟿', divisor: '⫚' };
function menuNukes() { return settings.mode === 'endless' ? 0 : LEVELS[menuSel].nukes; }
function missileCards(container, mini, nukes) {
  container.innerHTML = '';
  MISSILES.forEach((m, i) => {
    const b = document.createElement('button');
    const buy = !missileOwned(m), locked = (m.nuke && nukes <= 0) || buy;
    b.className = 'mcard' + (i === settings.missile ? ' sel' : '') + (locked ? ' locked' : '') + (m.nuke ? ' nuke' : '') + (buy ? ' shopit' : '');
    b.style.setProperty('--i', i);
    const cost = missileCost(m), poor = !buy && cost > credits;
    if (poor) b.className += ' poor';
    b.innerHTML = (cost && !buy ? `<span class="cost">${cost} ₵</span>` : !buy && !m.nuke ? '<span class="cost free">GRATIS</span>' : '') + `<span class="k">${i < 9 ? i + 1 : ''}</span><span class="ico">${ICON[m.id]}</span><span class="n">${m.name}</span><span class="r">${m.role}</span>` +
      (buy ? `<span class="cnt">🔒 ${UPG_BY[m.buy].price} ₵ · MEJORAS</span>` : m.nuke ? `<span class="cnt">${locked ? (settings.mode === 'endless' && !mini ? 'SE GANA EN OLEADAS' : 'SIN UNIDADES') : '×' + nukes + ' DISPONIBLE'}</span>` : `<span class="cnt">[E] ${m.ab.name}</span>`);
    b.onclick = () => selectMissile(i);
    b.onmouseenter = () => Sfx.tick();
    tilt(b);
    container.appendChild(b);
  });
}
function selectMissile(i) {
  if (i < 0 || i >= MISSILES.length) return;
  if (!missileOwned(MISSILES[i])) {
    Sfx.init(); Sfx.error();
    if (state === 'menu') openShop('mis', MISSILES[i].buy);
    else msg(`${MISSILES[i].name}: CÓMPRALO EN MEJORAS TÁCTICAS`, COL.R, 2);
    return;
  }
  const changed = settings.missile !== i;
  settings.missile = i;
  if (!MISSILES[i].nuke) settings.conv = i;
  saveSettings();
  Sfx.init(); Sfx.select();
  refreshMissileUI(true, changed);
}
function refreshMissileUI(anim, changed) {
  const m = MISSILES[settings.missile];
  for (const id of ['missileList', 'rearmList']) {
    [...$(id).children].forEach((c, j) => { c.classList.toggle('sel', j === settings.missile); if (anim && j === settings.missile) restartAnim(c, 'pop'); });
  }
  if (state === 'rearm') {
    const warn = m.nuke && M.nukes <= 0;
    $('rmWarn').textContent = warn ? `SIN MISILES ATÓMICOS: SE LANZARÁ ${MISSILES[settings.conv || 0].name}` : '';
    return;
  }
  scramble($('vName'), m.name);
  $('vRole').textContent = `${ICON[m.id]} ${m.role.toUpperCase()}`;
  $('vStats').innerHTML = STAT(m).map(([n, v, a, b, txt], k) =>
    `<div class="stat" style="--i:${k}"><span>${n}</span><b><i style="--w:${Math.round(clamp((v - a) / (b - a), 0.06, 1) * 100)}%"></i></b><em>${txt}</em></div>`).join('');
  restartAnim($('vStats'), 'grow');
  const nk = menuNukes();
  $('abDesc').innerHTML = `<b>[E] ${m.ab.name}</b> · ${m.ab.desc}` + (m.nuke && nk <= 0 ? `<br><span class="red">No disponible en ${settings.mode === 'endless' ? 'la oleada 1 (se gana cada 3 oleadas)' : 'esta misión (desde la misión 4)'}: se lanzará ${MISSILES[settings.conv || 0].name}.</span>` : '');
  if (changed || anim) viewer.show(m, anim);
  if (changed && state === 'menu') menuLoadMissile();
  refreshLoadout();
}
// ---- Créditos, selector de módulo y tienda de MEJORAS TÁCTICAS ----
let shopOpen = false, shopCat = 'tac', shownCr = null;
function refreshCredits(bump) {
  const from = shownCr === null ? credits : shownCr, to = credits;
  shownCr = credits;
  const els = ['crMenu', 'crShop'].map($);
  if (from === to) els.forEach((e) => (e.textContent = to));
  else {
    const t0 = performance.now(), T = 650;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / T), v = Math.round(lerp(from, to, 1 - (1 - k) ** 3));
      els.forEach((e) => (e.textContent = v));
      if (k < 1) requestAnimationFrame(step); else Sfx.tick(1.4);
    };
    step();
  }
  if (bump) for (const id of ['crBadgeMenu', 'crBadgeShop']) restartAnim($(id), 'bump');
  $('rmCr').textContent = `₵ ${credits}`;
  $('shopDot').classList.toggle('on', UPG.some((u) => !own(u.id) && credits >= u.price));
}
function refreshModuleUI(anim) {
  const eq = equippedTac();
  const build = (box, mini) => {
    box.innerHTML = '';
    const list = [null, ...TAC_IDS];
    list.forEach((id) => {
      const u = id && UPG_BY[id], has = !id || own(id);
      if (mini && !has) return;
      const b = document.createElement('button');
      b.className = 'mod' + (id === eq ? ' sel' : '') + (has ? '' : ' locked');
      b.textContent = id ? `${u.ico} ${u.name}${has ? '' : ' · ' + u.price + ' ₵'}` : '— NINGUNO';
      b.onclick = () => {
        Sfx.init();
        if (!has) { Sfx.error(); restartAnim(b, 'shake'); if (!mini) openShop('tac', id); return; }
        settings.module = id; saveSettings(); Sfx.select(); refreshModuleUI(true);
      };
      b.onmouseenter = () => Sfx.tick();
      if (anim && id === eq) restartAnim(b, 'pop');
      box.appendChild(b);
    });
  };
  build($('modList'), false); build($('rmMods'), true);
  $('modDesc').innerHTML = eq ? `<b class="amber">[Q] ${UPG_BY[eq].name}</b> · ${UPG_BY[eq].desc}` :
    TAC_IDS.some(own) ? 'Sin módulo: elige uno de los que tienes (tecla T).' : 'Aún no tienes módulos tácticos: cómpralos en <b class="amber">MEJORAS TÁCTICAS</b> con los créditos que ganas destruyendo objetivos.';
  refreshLoadout();
}
function refreshLoadout() {
  const m = MISSILES[settings.missile], eq = equippedTac();
  const sys = UPG.filter((u) => u.cat === 'pas' && own(u.id)).length;
  $('loadout').innerHTML = `BAHÍA: <b>${m ? m.name : '—'}</b><br>MÓDULO: <b>${eq ? UPG_BY[eq].ico + ' ' + UPG_BY[eq].name : 'NINGUNO'}</b><br>SISTEMAS: <b>${sys}/10</b>`;
}
function openShop(cat, focus) {
  if (state !== 'menu' || launching) return;
  Sfx.init(); Sfx.open();
  shopOpen = true; if (cat) shopCat = cat;
  $('shop').classList.add('on');
  buildShop(true, focus);
}
function closeShop() {
  if (!shopOpen) return;
  shopOpen = false; Sfx.ui();
  $('shop').classList.remove('on');
  buildMenu(false); refreshMissileUI(false, true);
}
const CAT_NAME = { tac: 'MÓDULO TÁCTICO · TECLA Q', mis: 'NUEVO MISIL', pas: 'SISTEMA · PASIVA' };
function buildShop(deal, focus) {
  for (const b of $('shopTabs').children) b.classList.toggle('on', b.dataset.cat === shopCat);
  const g = $('shopGrid'); g.innerHTML = '';
  const items = UPG.filter((u) => u.cat === shopCat);
  items.forEach((u, i) => {
    const has = own(u.id), poor = !has && credits < u.price;
    const c = document.createElement('div');
    c.className = `ucard ${u.cat}${has ? ' owned' : ''}${poor ? ' poor' : ''}`;
    c.style.setProperty('--i', deal ? i : 0);
    if (!deal) c.style.animation = 'none';
    const eq = u.cat === 'tac' && has ? `<button class="eq${equippedTac() === u.id ? ' on' : ''}">${equippedTac() === u.id ? '✓ EQUIPADO' : 'EQUIPAR'}</button>` : '';
    c.innerHTML = `<span class="ico">${u.ico}</span><span class="n">${u.name}</span><span class="cat">${CAT_NAME[u.cat]}</span><span class="d">${u.desc}</span>` +
      (has ? `<span class="stamp">ADQUIRIDO</span>${eq}` : `<button class="buy">${u.price} ₵</button>`);
    const buyB = c.querySelector('.buy'), eqB = c.querySelector('.eq');
    if (buyB) buyB.onclick = (e) => tryBuy(u.id, c, e);
    if (eqB) eqB.onclick = () => { settings.module = equippedTac() === u.id ? null : u.id; saveSettings(); Sfx.select(); buildShop(false); refreshModuleUI(true); };
    c.onmouseenter = () => { Sfx.tick(); $('shopHint').innerHTML = `<b class="amber">${u.ico} ${u.name}</b> · ${has ? 'ya es tuya' : poor ? `te faltan ${u.price - credits} ₵` : 'puedes comprarla'}`; };
    tilt(c, 0.6);
    g.appendChild(c);
    if (focus === u.id) setTimeout(() => restartAnim(c, 'nope'), 350);
  });
  $('shopHint').innerHTML = shopCat === 'tac' ? 'Los módulos se equipan de uno en uno y se activan con <b class="amber">Q</b> en vuelo, una vez por misil, con su cinemática.'
    : shopCat === 'mis' ? 'Los misiles nuevos aparecen en el hangar. Cada lanzamiento cuesta créditos (el LANZA es gratis).' : 'Los sistemas se aplican solos a todos tus misiles.';
  refreshCredits(false);
}
function tryBuy(id, card, ev) {
  const u = UPG_BY[id];
  Sfx.init();
  if (credits < u.price) { Sfx.error(); restartAnim(card, 'nope'); restartAnim($('crBadgeShop'), 'poor'); $('shopHint').innerHTML = `<span class="red">Te faltan ${u.price - credits} ₵ para ${u.name}.</span>`; return; }
  const from = (ev && ev.target.getBoundingClientRect()) || card.getBoundingClientRect(), to = $('crBadgeShop').getBoundingClientRect();
  buyUpgrade(id);
  Sfx.buy(); setTimeout(() => Sfx.stamp(), 160);
  // Monedas que vuelan del botón al contador
  for (let i = 0; i < 12; i++) {
    const s = document.createElement('span'); s.className = 'coin'; s.textContent = '₵';
    const x = from.left + from.width / 2, y = from.top + from.height / 2;
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.setProperty('--dx', to.left + to.width / 2 - x); s.style.setProperty('--dy', to.top + to.height / 2 - y);
    s.style.setProperty('--sx', (Math.random() - 0.5) * 120); s.style.setProperty('--d', i * 35 + 'ms');
    document.body.appendChild(s); setTimeout(() => s.remove(), 1300);
  }
  buildShop(false);
  const nc = [...$('shopGrid').children][UPG.filter((x) => x.cat === shopCat).findIndex((x) => x.id === id)];
  if (nc) restartAnim(nc, 'bought');
  refreshCredits(true);
  $('shopHint').innerHTML = `<b class="amber">${u.ico} ${u.name}</b> adquirida.` + (u.cat === 'tac' ? ' Actívala con Q en vuelo.' : u.cat === 'mis' ? ' Ya está en el hangar.' : ' Ya está instalada.');
}


// ---- Menú principal ----
const PAL_NAME = { day: 'DÍA', sunset: 'ATARDECER', night: 'NOCHE', dawn: 'ALBA', storm: 'TORMENTA' };
function buildLevelList() {
  const list = $('levelList'); list.innerHTML = '';
  if (settings.mode === 'endless') {
    const bw = store.get('endless_wave', 0), bs = store.get('endless_score', 0);
    list.innerHTML = `<div class="endcard"><span class="n">∞ MODO INFINITO</span>` +
      'Oleadas de flotas cada vez más grandes, con cazas y baterías costeras. Empiezas con 3 misiles; cada oleada superada te da +2 misiles y apoyo aéreo. Cada 3 oleadas, un misil ATÓMICO; cada 5, un ataque nuclear.' +
      `<span class="best">MEJOR OLEADA: ${bw || '—'} · RÉCORD: ${bs || '—'}</span></div>`;
    return;
  }
  const unlocked = store.get('unlocked', 0);
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    const locked = i > unlocked;
    b.className = 'lvl' + (locked ? ' locked' : '') + (i === menuSel ? ' sel' : '');
    b.style.setProperty('--i', i);
    const best = store.get('best_' + i, 0);
    const sup = lv.sup.map((n, k) => (n ? `${['PRE', 'ALT', '☢'][k]}×${n}` : '')).filter(Boolean).join(' ');
    b.innerHTML = `<span class="num">${i + 1}</span><span class="n">${lv.name}</span><span class="d">${lv.desc}</span>` +
      `<span class="meta">${PAL_NAME[lv.pal]} · MISILES ${lv.arsenal} · ${sup}${lv.nukes ? ' · ATÓMICO' : ''}</span>` +
      `<span class="best">${locked ? '' : 'RÉCORD: ' + (best || '—')}</span>` + (locked ? '<span class="stamp">BLOQUEADA</span>' : '');
    b.onclick = () => {
      if (locked) { Sfx.error(); restartAnim(b, 'shake'); return; }
      if (menuSel !== i) { menuSel = i; previewLevel(i); buildLevelList(); missileCards($('missileList'), false, menuNukes()); refreshMissileUI(false, false); Sfx.select(); }
    };
    b.ondblclick = () => { if (!locked) launchFromMenu(); };
    b.onmouseenter = () => Sfx.tick();
    list.appendChild(b);
  });
}
function setMode(mode) {
  if (settings.mode === mode) return;
  settings.mode = mode; saveSettings();
  Sfx.init(); Sfx.toggle();
  previewLevel(mode === 'endless' ? 'endless' : menuSel);
  buildMenu(true);
}
function setProfile(high) {
  settings.high = high; saveSettings();
  Sfx.init(); Sfx.toggle();
  refreshSettingsLabels();
}
function buildMenu(deal) {
  buildLevelList();
  missileCards($('missileList'), false, menuNukes());
  if (deal) { restartAnim($('missileList'), 'deal'); restartAnim($('levelList'), 'deal'); }
  refreshMissileUI(false, true);
  refreshSettingsLabels();
  refreshCredits(false); refreshModuleUI(false);
  $('baseInfo').textContent = `${settings.mode === 'endless' ? 'MODO INFINITO' : 'MISIÓN ' + (menuSel + 1) + ' · ' + LEVELS[menuSel].name} · ${PAL_NAME[LV.pal] || ''}`;
}
let launching = false;
function launchFromMenu() {
  if (launching || state !== 'menu') return;
  launching = true;
  goFullscreen();
  Sfx.init(); Sfx.confirm(); Sfx.jetSpool();
  if (plane && plane.userData.flames) plane.userData.throttle = 1;
  setBomberDoors(0);
  $('menu').classList.add('launching');
  setTimeout(() => fadeThrough(() => {
    launching = false; $('menu').classList.remove('launching');
    startMission(settings.mode === 'endless' ? 'endless' : menuSel);
  }, 0.35, 0.8), 200);
}
function goMenu() { unlockPointer(); fadeThrough(goMenuNow); }
function goMenuNow() {
  menuSel = Math.min(menuSel, store.get('unlocked', 0));
  previewLevel(settings.mode === 'endless' ? 'endless' : menuSel);
  showScreen('menu');
  buildMenu(true);
  restartAnim($('menu'), 'enter');
}

// ---- Rearme entre misiles ----
function buildRearm() {
  $('rmTitle').textContent = `MISIL ${M.sortie + 1} DE ${M.total} LISTO`;
  const objs = ships.filter((s) => s.obj).map((s) => `<span class="${s.dead ? 'ok' : ''}">${s.name} ${s.dead ? '✓' : '■'.repeat(s.hp) + '□'.repeat(s.maxHp - s.hp)}</span>`).join('');
  $('rmSub').innerHTML = `${missionName()} · QUEDAN ${M.arsenal} MISILES<div class="objs">${objs}</div>`;
  $('rmSup').textContent = `APOYO AÉREO: [1] PRECISIÓN ×${M.sup.prec} · [2] ALTA COTA ×${M.sup.alto} · [3] NUCLEAR ×${M.sup.nuke}`;
  missileCards($('rearmList'), true, M.nukes);
  refreshModuleUI(false); refreshCredits(false);
  restartAnim($('rearmList'), 'deal');
  refreshSettingsLabels();
  refreshMissileUI(false, false);
}
function relaunch() { if (state === 'rearm') { Sfx.confirm(); launchSortie(false); } }

// ---- Pausa y utilidades ----
function pause() {
  if (state !== 'play') return;
  state = 'paused'; pausedAt = performance.now();
  showScreen('pause');
  unlockPointer();
  Sfx.setEngine(0, false); Sfx.setGun(0); Sfx.setWind(0); Sfx.setDrone(-1); Sfx.nukeChargeStop(0.05); nukeHold = 0;
  for (const k in keys) keys[k] = false;
  mouseBoost = false;
}
function resume() {
  if (state !== 'paused' || performance.now() - pausedAt < 200) return;
  state = 'play'; showScreen(null); lockPointer();
}
// Pantalla completa: el navegador solo la permite tras una pulsación, así que se pide en la primera
// pulsación o clic y otra vez al despegar si el jugador había salido (Esc / F11)
function goFullscreen() {
  const d = document.documentElement;
  if (document.fullscreenElement || !d.requestFullscreen) return;
  try { const r = d.requestFullscreen({ navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } catch (e) {}
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, (e) => { if (e.code !== 'Escape' && e.code !== 'F11') goFullscreen(); }, { capture: true, once: true });
function lockPointer() { try { const r = canvas.requestPointerLock && canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
function unlockPointer() { if (document.pointerLockElement) document.exitPointerLock(); }
function nextOrRetry() { fadeThrough(nextOrRetryNow, 0.35, 0.6); }
function nextOrRetryNow() {
  if (endWin && endless()) nextWave();
  else if (endWin && levelIdx < LEVELS.length - 1) { menuSel = levelIdx + 1; startMission(levelIdx + 1); }
  else startMission(endless() ? 'endless' : levelIdx, true);
}
function selectTarget(dt) {
  targetHold = Math.max(0, targetHold - dt);
  if (target && !target.dead && targetHold > 0) return;
  let best = null, bs = Infinity;
  for (const s of ships) {
    if (s.dead) continue;
    aimPointOf(s, _e1).sub(P.pos);
    const sc = P.fwd.angleTo(_e1) - (s.obj ? 0.25 : 0) - (s === target ? 0.1 : 0);
    if (sc < bs) { bs = sc; best = s; }
  }
  target = best;
}
function cycleTarget() {
  const alive = ships.filter((s) => !s.dead);
  if (!alive.length) return;
  target = alive[(alive.indexOf(target) + 1) % alive.length]; targetHold = 6;
  Sfx.lockTone();
  msg(`BLANCO: ${target.name}${target.obj ? '' : ' (ESCOLTA)'}`, COL.A, 1.5);
}
function toggleSetting(code) {
  if (code === 'KeyI') { settings.invert = !settings.invert; msg('EJE VERTICAL ' + (settings.invert ? 'INVERTIDO' : 'NORMAL'), COL.A, 1.5); }
  else if (code === 'KeyV') { settings.res = (settings.res + 1) % RES.length; resize(); msg('RESOLUCIÓN ' + RES[settings.res] + 'p', COL.A, 1.5); }
  else if (code === 'KeyM') { Sfx.init(); settings.mute = Sfx.toggleMute(); }
  else if (code === 'KeyC') {
    camGlitch = 0;
    if (state === 'play' && TACX.cine) return true;
    const anim = state === 'play' && P.alive && camMode === 'player';
    const e0 = camTrans && camTrans.mode === 'switch' ? camTrans.e : settings.third ? 1 : 0;   // si ya estaba cambiando, da la vuelta desde donde esté
    settings.third = !settings.third; tpReset = true;
    if (anim) { camTrans = { mode: 'switch', t: 0, T: 0.7 * Math.abs((settings.third ? 1 : 0) - e0) + 0.12, from: e0, to: settings.third ? 1 : 0, k: 0, e: e0, toThird: settings.third }; Sfx.camSwitch(); }
    if (state === 'play') msg('CÁMARA EN ' + (settings.third ? '3ª' : '1ª') + ' PERSONA', COL.A, 1.5);
  }
  else return false;
  saveSettings(); refreshSettingsLabels();
  return true;
}

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (bootActive) { bootInput(); return; }
  if (state !== 'paused' && toggleSetting(e.code)) return;
  const dg = /^(Digit|Numpad)([1-9])$/.exec(e.code);
  switch (state) {
    case 'menu': {
      if (shopOpen) {
        if (e.code === 'Escape' || e.code === 'KeyU' || e.code === 'Backspace') closeShop();
        else if (e.code === 'Tab' || e.code === 'ArrowRight' || e.code === 'ArrowLeft') { const cs = ['tac', 'mis', 'pas']; shopCat = cs[(cs.indexOf(shopCat) + (e.code === 'ArrowLeft' ? 2 : 1)) % 3]; Sfx.toggle(); buildShop(true); }
        break;
      }
      const unlocked = store.get('unlocked', 0);
      if (dg) selectMissile(Number(dg[2]) - 1);
      else if (e.code === 'KeyH') setProfile(!settings.high);
      else if (e.code === 'KeyT') cycleModule(1);
      else if (e.code === 'KeyU') openShop();
      else if (e.code === 'Tab') setMode(settings.mode === 'endless' ? 'camp' : 'endless');
      else if (e.code === 'Enter' || e.code === 'Space') launchFromMenu();
      else if (settings.mode !== 'endless' && ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.code)) {
        const d = (e.code === 'ArrowRight' || e.code === 'ArrowDown') ? 1 : -1;
        const n = clamp(menuSel + d, 0, unlocked);
        if (n !== menuSel) { menuSel = n; previewLevel(n); buildMenu(false); Sfx.init(); Sfx.select(); }
      }
      break;
    }
    case 'rearm':
      if (dg) selectMissile(Number(dg[2]) - 1);
      else if (e.code === 'KeyH') setProfile(!settings.high);
      else if (e.code === 'KeyT') cycleModule(1);
      else if (e.code === 'Enter' || e.code === 'Space') relaunch();
      else if (e.code === 'Escape' || e.code === 'KeyQ') goMenu();
      else if (e.code === 'KeyR') restartMission();
      break;
    case 'intro':
      if (introRwy) { if (['Enter', 'Space', 'Escape'].includes(e.code)) endRunway(); }
      else if (e.code === 'Space' && introWaiting()) pressLaunch();
      else if (['Enter', 'Space', 'Escape'].includes(e.code)) finishIntro();
      break;
    case 'play':
      if (e.code === 'Escape' || e.code === 'KeyP') pause();
      else if (e.code === 'KeyR') restartMission();
      else if (e.code === 'Space' || e.code === 'KeyF') dropFlares();
      else if (e.code === 'KeyE') useAbility();
      else if (e.code === 'KeyQ') activateTac();
      else if (e.code === 'KeyX') barrelRoll();
      else if (e.code === 'Tab') cycleTarget();
      else if (dg && Number(dg[2]) <= 3) callSupport(SUP_KEYS[Number(dg[2]) - 1]);
      break;
    case 'paused':
      if (e.code === 'Escape' || e.code === 'KeyP') resume();
      else if (e.code === 'KeyR') restartMission();
      else if (e.code === 'KeyQ') goMenu();
      else if (e.code === 'KeyM') { toggleSetting('KeyM'); }
      break;
    case 'impact': case 'lost':
      if (e.code === 'Enter' || e.code === 'Space') afterSortie();
      else if (e.code === 'KeyR') restartMission();
      break;
    case 'result':
      if (e.code === 'KeyR') restartMission();
      else if (e.code === 'Enter' || e.code === 'KeyN') nextOrRetry();
      else if (e.code === 'Escape' || e.code === 'KeyQ') goMenu();
      break;
  }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseBoost = false; midDown = false; pause(); });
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
  if (state === 'intro') { lockPointer(); if (introRwy) endRunway(); else if (introWaiting()) pressLaunch(); else finishIntro(); return; }
  if (state !== 'play') return;
  if (document.pointerLockElement !== canvas) { lockPointer(); return; }
  if (e.button === 0) mouseBoost = true;
  else if (e.button === 2) dropFlares();
  else if (e.button === 1) { e.preventDefault(); midDown = true; useAbility(); }
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseBoost = false; if (e.button === 1) midDown = false; });
addEventListener('contextmenu', (e) => e.preventDefault());

$('btnResume').onclick = () => { pausedAt = 0; resume(); };
$('btnPauseMenu').onclick = goMenu;
$('btnNext').onclick = nextOrRetry;
$('btnRetry').onclick = restartMission;
$('btnMenu').onclick = goMenu;
$('btnLaunch').onclick = launchFromMenu;
$('btnRelaunch').onclick = relaunch;
$('btnRearmMenu').onclick = goMenu;
$('btnShop').onclick = () => openShop();
$('btnShopClose').onclick = closeShop;
for (const b of $('shopTabs').children) b.onclick = () => { shopCat = b.dataset.cat; Sfx.init(); Sfx.toggle(); buildShop(true); };
$('shop').addEventListener('click', (e) => { if (e.target === $('shop')) closeShop(); });
$('tabCamp').onclick = () => setMode('camp');
$('tabEnd').onclick = () => setMode('endless');
$('profLow').onclick = () => setProfile(false);
$('profHigh').onclick = () => setProfile(true);
$('pause').addEventListener('click', (e) => { if (e.target === $('pause')) { pausedAt = 0; resume(); } });
for (const id of ['btnLaunch', 'btnRelaunch', 'tabCamp', 'tabEnd', 'profLow', 'profHigh', 'btnShop']) { tilt($(id), 0.5); $(id).addEventListener('mouseenter', () => Sfx.tick()); }
$('title').innerHTML = 'CLUST<span class="three">3</span>R';

// ---------------------------------------------------------------------
//  Bucle principal
// ---------------------------------------------------------------------
function update(dt) {
  if (impCine) updateImpactCine(dt);
  updateTacCine(dt);
  updateAbility(dt);
  rwFade = Math.max(0, rwFade - dt);
  updateAirbase(dt);
  const wdt = dt * timeScale;          // tiempo del mundo (TIEMPO BALA lo ralentiza)
  timeU.value += wdt;
  updatePlane(wdt);
  if (state === 'intro') updateIntro(dt);
  if (state === 'play') { missionT += wdt; selectTarget(dt); updatePlayer(wdt, dt); }
  updateShips(wdt);
  if (state === 'play') checkCollisions();
  updateDefenses(wdt);
  updateInterceptors(wdt);
  updateFighters(wdt);
  updateStrikes(wdt);
  updateFlares(wdt);
  updateBullets(wdt);
  updateTrail(wdt);
  updateFx(wdt);
  updateTac(wdt);
  updatePickups(wdt);
  fire.update(wdt); smoke.update(wdt); debris.update(wdt); glowFx.update(wdt); softFx.update(wdt);
  if (state === 'play' && objectivesLeft() === 0) clearedInFlight();
  if (state === 'impact') { endT += dt; if (endT > (camMode === 'nuke' ? 9 : objectivesLeft() ? 4.5 : 6.5)) afterSortie(); }
  if (state === 'lost') { endT += dt; if (endT > 2.6) afterSortie(); }
  updateCamera(dt);
  updateMissileModel(dt);
  updateEnv();
  updateWeather(dt);
  updateStreaks();
  updateMessages(dt);
}
function render() {
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
  renderFeed();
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
  if (state === 'menu' && !bootActive) viewer.update(dt);
}

// ---------------------------------------------------------------------
//  Secuencia de arranque (pantalla de título)
// ---------------------------------------------------------------------
let bootActive = true, bootTimer = null, bootWaiting = false, bootStarted = false;
function runBoot() {
  // Sin chequeo de sistemas: la pantalla de título es directamente la intro del logo.
  // El navegador no deja sonar audio hasta la primera pulsación: si el audio no puede arrancar solo,
  // se espera a esa pulsación para que la intro se oiga entera.
  Sfx.init();
  bootTimer = setTimeout(() => {
    if (!bootActive) return;
    if (Sfx.running) startBootIntro();
    else { bootWaiting = true; $('bootGate').classList.add('on'); }
  }, 350);
}
function startBootIntro() {
  if (bootStarted || !bootActive) return;
  bootStarted = true; bootWaiting = false;
  $('bootGate').classList.remove('on');
  $('bootLogo').classList.add('show');
  Sfx.logoIn();
  bootStrike();
}
// Primera pulsación: arranca la intro (con sonido) si estaba esperando; después, la salta
function bootInput() {
  Sfx.init();
  if (bootWaiting || !bootStarted) { clearTimeout(bootTimer); startBootIntro(); return; }
  Sfx.ui(); endBoot();
}
// Intro del logo: la retícula fija el logo como blanco, entra un misil y lo impacta
let bootRaf = 0;
function bootStrike() {
  const cv = $('bootFx'), x = cv.getContext('2d'), boot = $('boot');
  const S = 2;                                             // media resolución: mismo pixelado que el juego
  const fit = () => { cv.width = Math.ceil(innerWidth / S); cv.height = Math.ceil(innerHeight / S); };
  fit();
  const W = () => cv.width, H = () => cv.height;
  const T0 = performance.now() / 1000, LOCK = 1.1, FLY = 1.9, HIT = LOCK + FLY;
  const trail = [], fireballs = [], smoke = [], debris = [], embers = [], burns = [];
  let hitAt = -1, last = T0, lockBeep = 0, prevLocked = false, flyStarted = false, shake = 0, imp = null;
  const tgt = () => {
    const r = $('bootLogo').querySelector('.lgMain').getBoundingClientRect();
    return { x: (r.left + r.width / 2) / S, y: (r.top + r.height / 2) / S, w: r.width / S, h: r.height / S };
  };
  // Trayectoria: entra desde abajo a la izquierda, sube y pica sobre el logo
  const path = (k, g) => {
    const p0 = { x: -W() * 0.12, y: H() * 0.95 }, p1 = { x: W() * 0.22, y: H() * 0.05 }, p2 = { x: g.x, y: g.y };
    const u = 1 - k;
    return { x: u * u * p0.x + 2 * u * k * p1.x + k * k * p2.x, y: u * u * p0.y + 2 * u * k * p1.y + k * k * p2.y,
      dx: 2 * u * (p1.x - p0.x) + 2 * k * (p2.x - p1.x), dy: 2 * u * (p1.y - p0.y) + 2 * k * (p2.y - p1.y) };
  };
  const ease = (k) => Math.pow(k, 1.7);
  const R = (a, b) => a + Math.random() * (b - a);
  const brackets = (g, s, col, a) => {
    const w = g.w / 2 * s + 14, h = g.h / 2 * s + 12, L = Math.min(w, h) * 0.45;
    x.strokeStyle = col; x.globalAlpha = a; x.lineWidth = 2;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      x.beginPath(); x.moveTo(g.x + sx * w, g.y + sy * (h - L)); x.lineTo(g.x + sx * w, g.y + sy * h); x.lineTo(g.x + sx * (w - L), g.y + sy * h); x.stroke();
    }
    x.globalAlpha = 1;
  };
  const glow = (px, py, r, c, a) => {                      // mancha radial (luz o humo)
    if (r <= 0 || a <= 0.003) return;
    const gr = x.createRadialGradient(px, py, 0, px, py, r);
    gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(0.45, `rgba(${c},${a * 0.6})`); gr.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = gr; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  };
  // Color del fuego según su temperatura (1 = blanco, 0 = rojo oscuro)
  const fireCol = (h) => h > 0.8 ? '255,250,232' : h > 0.6 ? '255,214,120' : h > 0.4 ? '255,150,50' : h > 0.2 ? '220,80,24' : '140,40,16';
  function explode(g) {
    imp = { x: g.x + R(-4, 4), y: g.y + R(-3, 3), w: g.w, h: g.h };
    // Bola de fuego: núcleos que se expanden, frenan, se enfrían y se convierten en humo que sube
    for (let i = 0; i < 70; i++) {
      const b = R(0, Math.PI * 2), v = R(20, 230) * (i < 12 ? 0.25 : 1);
      fireballs.push({ x: imp.x + R(-6, 6), y: imp.y + R(-4, 4), vx: Math.cos(b) * v * 1.5, vy: Math.sin(b) * v * 0.85 - R(0, 40),
        r0: R(4, 10), r1: R(18, 46) * (i < 12 ? 1.6 : 1), t: -R(0, 0.12), life: R(1.1, 2.2) });
    }
    // Escombros: trozos incandescentes que caen en parábola dejando humo
    for (let i = 0; i < 34; i++) {
      const b = R(-Math.PI * 0.95, -Math.PI * 0.05) + (Math.random() < 0.25 ? Math.PI : 0), v = R(90, 340);
      const n = 3 + ((Math.random() * 3) | 0), pts = [];
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + R(-0.4, 0.4); pts.push([Math.cos(a) * R(1, 3.6), Math.sin(a) * R(1, 3.6)]); }
      debris.push({ x: imp.x + R(-10, 10), y: imp.y + R(-6, 6), vx: Math.cos(b) * v, vy: Math.sin(b) * v, rot: R(0, 6), vr: R(-14, 14), pts, t: 0, life: R(1.4, 2.6) });
    }
    // Chispas y brasas en estela
    for (let i = 0; i < 220; i++) {
      const b = R(0, Math.PI * 2), v = R(60, 520) * (Math.random() < 0.3 ? 0.4 : 1);
      embers.push({ x: imp.x, y: imp.y, vx: Math.cos(b) * v, vy: Math.sin(b) * v * 0.7 - R(0, 60), t: 0, life: R(0.4, 1.8), w: Math.random() < 0.2 ? 2 : 1 });
    }
    // Hollín y brasas que se quedan sobre el logo
    for (let i = 0; i < 26; i++) burns.push({ x: imp.x + R(-0.42, 0.42) * imp.w, y: imp.y + R(-0.4, 0.4) * imp.h, r: R(1, 2.4), ph: R(0, 6), life: R(2, 5) });
    shake = 1;
  }
  const frame = () => {
    if (!bootActive) { x.clearRect(0, 0, W(), H()); boot.style.transform = ''; return; }
    const now = performance.now() / 1000, t = now - T0, dt = Math.min(0.05, now - last); last = now;
    if (cv.width !== Math.ceil(innerWidth / S)) fit();
    const g = tgt();
    x.clearRect(0, 0, W(), H());
    x.font = '7px monospace'; x.textBaseline = 'middle';
    // Retícula: se cierra sobre el logo y lo fija
    if (hitAt < 0) {
      const k = Math.min(1, t / LOCK), locked = k >= 1;
      const bl = Math.floor(now * (locked ? 8 : 4)) % 2 === 0;
      brackets(g, 1 + (1 - k) * (1 - k) * 1.2, locked ? '#d8321f' : '#c9a23a', locked ? (bl ? 1 : 0.55) : 0.85);
      x.fillStyle = locked ? '#d8321f' : '#c9a23a';
      x.textAlign = 'left';
      x.fillText(locked ? 'BLANCO FIJADO' : 'ADQUIRIENDO…', g.x - g.w / 2 - 14, g.y - g.h / 2 - 22);
      x.textAlign = 'right';
      const fk = clamp((t - LOCK) / FLY, 0, 1);
      x.fillText(`DIST ${(4.8 * (1 - ease(fk))).toFixed(2)} km`, g.x + g.w / 2 + 14, g.y - g.h / 2 - 22);
      x.fillText(`T−${Math.max(0, HIT - t).toFixed(2)} s`, g.x + g.w / 2 + 14, g.y + g.h / 2 + 22);
      if (!locked) { lockBeep -= dt; if (lockBeep <= 0) { Sfx.tick(1.6); lockBeep = 0.16; } }
      else if (!prevLocked) { Sfx.lockTone(); setTimeout(() => Sfx.lockTone(), 90); }
      prevLocked = locked;
    }
    // Misil, llama y estela
    if (t > LOCK && hitAt < 0) {
      if (!flyStarted) { flyStarted = true; Sfx.missileIn(FLY); }
      const k = ease(clamp((t - LOCK) / FLY, 0, 1)), p = path(k, g), a = Math.atan2(p.dy, p.dx);
      for (let i = 0; i < 3; i++) trail.push({ x: p.x - Math.cos(a) * 15 + R(-1, 1), y: p.y - Math.sin(a) * 15 + R(-1, 1), r: 1.5, life: 1 });
      x.setLineDash([2, 4]); x.strokeStyle = 'rgba(216,50,31,0.35)'; x.lineWidth = 1; x.beginPath();
      for (let j = 0; j <= 12; j++) { const q = path(k + (1 - k) * j / 12, g); j ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y); }
      x.stroke(); x.setLineDash([]);
      x.globalCompositeOperation = 'lighter';
      glow(p.x - Math.cos(a) * 16, p.y - Math.sin(a) * 16, 14 + Math.random() * 4, '255,170,70', 0.35);   // resplandor del motor
      x.globalCompositeOperation = 'source-over';
      x.save(); x.translate(p.x, p.y); x.rotate(a); x.scale(1.7, 1.7);
      const fl = 6 + Math.random() * 5;
      x.fillStyle = '#ffd27a'; x.beginPath(); x.moveTo(-8, -1.6); x.lineTo(-8 - fl, 0); x.lineTo(-8, 1.6); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-8, -0.8); x.lineTo(-8 - fl * 0.5, 0); x.lineTo(-8, 0.8); x.fill();
      x.fillStyle = '#b9beb3'; x.fillRect(-8, -1.5, 14, 3);
      x.fillStyle = '#e8ebe4'; x.beginPath(); x.moveTo(6, -1.5); x.lineTo(10, 0); x.lineTo(6, 1.5); x.fill();
      x.fillStyle = '#6d746a'; x.beginPath(); x.moveTo(-8, -1.5); x.lineTo(-10, -4); x.lineTo(-5, -1.5); x.fill();
      x.beginPath(); x.moveTo(-8, 1.5); x.lineTo(-10, 4); x.lineTo(-5, 1.5); x.fill();
      x.fillStyle = '#b8261c'; x.fillRect(1, -1.5, 1.5, 3);
      x.restore();
      if (t >= HIT) {
        hitAt = t; explode(g);
        const L = $('bootLogo'); L.classList.remove('show'); void L.offsetWidth; L.classList.add('hit');
        Sfx.logoBoom();
        setTimeout(() => $('bootHint').classList.add('ready'), 1400);
        setTimeout(() => $('bootBy').classList.add('ready'), 900);
        bootTimer = setTimeout(endBoot, 4200);
      }
    }
    // Estela de humo del misil (se dispersa despacio)
    for (const s of trail) {
      s.life -= dt * (hitAt < 0 ? 0.6 : 0.35); s.r += dt * 7; s.y -= dt * 3;
      if (s.life > 0) glow(s.x, s.y, s.r * 1.6, '150,154,148', s.life * 0.32);
    }
    for (let i = trail.length - 1; i >= 0; i--) if (trail[i].life <= 0) trail.splice(i, 1);
    if (hitAt >= 0) {
      const e = t - hitAt;
      // Hollín sobre el logo: manchas oscuras irregulares que queman las letras alrededor del impacto
      const sootA = Math.min(1, e * 3) * 0.62;
      for (const b of burns) glow(b.x, b.y, b.r * 9, '18,13,10', sootA * 0.55);
      glow(imp.x, imp.y, imp.w * 0.2, '14,10,8', sootA);
      // Columna de humo que sigue saliendo del impacto
      if (e < 2.6 && Math.random() < dt * 30) smoke.push({ x: imp.x + R(-12, 12), y: imp.y + R(-4, 4), r: R(5, 10), life: R(1.6, 2.6), c: '108,100,94', vy: R(14, 30), g: 9 });
      // Brasas pegadas al logo que se van apagando
      x.globalCompositeOperation = 'lighter';
      for (const b of burns) {
        const k = 1 - e / b.life;
        if (k > 0 && e > 0.3) glow(b.x, b.y, b.r * 3, '255,110,30', k * (0.35 + 0.25 * Math.sin(now * 9 + b.ph)));
      }
      x.globalCompositeOperation = 'source-over';
      // Humo: los núcleos ya fríos (capa de abajo, opaca y oscura)
      for (const f of fireballs) {
        f.t += dt; if (f.t < 0) continue;
        const d = Math.exp(-3.2 * f.t);
        f.x += f.vx * d * dt; f.y += (f.vy * d - 26 * f.t) * dt;     // frena y la flotabilidad la hace subir
        const r = f.r0 + (f.r1 - f.r0) * (1 - Math.exp(-3 * f.t)) + f.t * 8, a = f.t / f.life;
        f.r = r;
        if (a < 1.7) glow(f.x, f.y, r * 1.2, a < 0.5 ? '130,104,84' : '104,100,96', Math.min(1, a * 2.2) * Math.max(0, 1 - (a - 0.4) / 1.3) * 0.5);
      }
      // Fuego: misma bola, en aditivo, mientras sigue caliente
      x.globalCompositeOperation = 'lighter';
      for (const f of fireballs) {
        if (f.t < 0) continue;
        const h = 1 - f.t / (f.life * 0.55);
        if (h > 0) glow(f.x, f.y, f.r * (0.7 + h * 0.3), fireCol(h), Math.min(1, h * 1.4) * (0.75 + Math.random() * 0.25));
      }
      // Escombros con su estela
      x.globalCompositeOperation = 'source-over';
      for (const d of debris) {
        d.t += dt; if (d.t > d.life) continue;
        d.vy += 300 * dt; d.vx *= 0.995; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
        if (d.t < 1.2) for (let k = 0; k < 2; k++) smoke.push({ x: d.x - d.vx * dt * k * 0.5, y: d.y - d.vy * dt * k * 0.5, r: 3, life: 0.7, c: '120,116,110', vy: 4, g: 16 });
        const heat = Math.max(0, 1 - d.t / 0.8);
        x.save(); x.translate(d.x, d.y); x.rotate(d.rot);
        x.fillStyle = heat > 0 ? `rgb(${40 + heat * 215},${30 + heat * 120},${20 + heat * 30})` : '#2a2826';
        x.beginPath(); d.pts.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath(); x.fill();
        x.restore();
      }
      for (const s of smoke) {
        s.life -= dt; s.r += dt * s.g; s.y -= dt * s.vy;
        if (s.life > 0) glow(s.x, s.y, s.r * 1.5, s.c, Math.min(1, s.life) * 0.3);
      }
      for (let i = smoke.length - 1; i >= 0; i--) if (smoke[i].life <= 0) smoke.splice(i, 1);
      // Chispas: trazos que se enfrían de blanco a rojo
      x.globalCompositeOperation = 'lighter';
      for (const s of embers) {
        s.t += dt; if (s.t > s.life) continue;
        const dr = Math.exp(-2.2 * dt); s.vx *= dr; s.vy = s.vy * dr + 150 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
        const h = 1 - s.t / s.life;
        if (Math.random() < 0.12) continue;                // parpadeo
        x.strokeStyle = `rgba(${fireCol(h)},${0.5 + h * 0.5})`; x.lineWidth = s.w;
        x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(s.x - s.vx * 0.025, s.y - s.vy * 0.025); x.stroke();
      }
      // Ondas expansivas: frente brillante y anillo de polvo detrás
      for (const [sp, col, wid, dur] of [[2.6, '255,244,220', 3, 0.5], [1.1, '150,130,110', 9, 1.3]]) {
        const k = e / dur;
        if (k < 1) {
          x.globalCompositeOperation = col[0] === '2' ? 'lighter' : 'source-over';
          x.strokeStyle = `rgba(${col},${(1 - k) * 0.6})`; x.lineWidth = wid * (1 - k * 0.6);
          x.beginPath(); x.ellipse(imp.x, imp.y, k * W() * 0.55 * sp / 2.6 + 10, (k * W() * 0.55 * sp / 2.6 + 10) * 0.36, 0, 0, Math.PI * 2); x.stroke();
        }
      }
      // Luz de la explosión sobre toda la escena (parpadea al apagarse)
      x.globalCompositeOperation = 'lighter';
      const lit = Math.exp(-e * 1.8) * (0.85 + Math.random() * 0.3);
      glow(imp.x, imp.y, W() * 0.75, '255,120,40', lit * 0.32);
      x.globalCompositeOperation = 'source-over';
      // Destello: blanco total un instante y se va
      const fl = e < 0.05 ? 1 : Math.exp(-(e - 0.05) * 7);
      if (fl > 0.01) { x.fillStyle = `rgba(255,250,236,${fl})`; x.fillRect(0, 0, W(), H()); }
      // Temblor de cámara que se amortigua
      shake = Math.exp(-e * 3.2);
      const amp = 22 * shake;
      boot.style.transform = amp > 0.3 ? `translate(${R(-amp, amp).toFixed(1)}px, ${R(-amp, amp).toFixed(1)}px) rotate(${R(-amp, amp) * 0.02}deg)` : '';
    }
    x.globalCompositeOperation = 'source-over';
    bootRaf = requestAnimationFrame(frame);
  };
  bootRaf = requestAnimationFrame(frame);
}
function endBoot() {
  if (!bootActive) return;
  bootActive = false; clearTimeout(bootTimer); cancelAnimationFrame(bootRaf); $('boot').style.transform = '';
  Sfx.introStop();
  fadeThrough(() => {
    const bfx = $('bootFx'); bfx.getContext('2d').clearRect(0, 0, bfx.width, bfx.height);
    showScreen('menu');
    buildMenu(true);
    restartAnim($('menu'), 'enter');
    Sfx.glitch();
  }, 0.6, 0.9);
}
$('boot').addEventListener('click', bootInput);

resize();
previewLevel(settings.mode === 'endless' ? 'endless' : menuSel);
buildMenu(false);
showScreen('boot');
runBoot();
requestAnimationFrame(loop);

// Gancho de depuración para pruebas automáticas
window.__misil = {
  start: startMission, launch: launchSortie, after: afterSortie, press: pressLaunch, get introT() { return introT; }, get glitch() { return glitchLvl; }, get state() { return state; }, get reason() { return endReason; }, P, M,
  get ships() { return ships; }, get interceptors() { return interceptors; }, get fighters() { return fighters; }, get strikes() { return strikes; },
  get target() { return target; }, keys, step: (dt) => update(dt), drop: dropFlares, ability: useAbility, support: callSupport,
  get AB() { return AB; }, get timeScale() { return timeScale; }, skipBoot: endBoot, select: selectMissile, menu: goMenu,
  get camera() { return camera; }, get model() { return missileModel; }, freeze: (v) => { dbgFreeze = v; }, viewerStep: (dt) => viewer.update(dt),
  setMissile: (i) => { settings.missile = i; }, setThird: (v) => { settings.third = v; tpReset = true; }, setHigh: (v) => { settings.high = v; },
  setMode: (m) => { settings.mode = m; },
  get TACX() { return TACX; }, tac: activateTac, buy: buyUpgrade, own, get credits() { return credits; },
  setCredits: (n) => { credits = n; store.set('credits', n); }, setModule: (id) => { settings.module = id; },
  get introRwy() { return introRwy; }, get rwT() { return rwT; }, endRunway, openShop, closeShop, get camTrans() { return camTrans; },
  toggle: toggleSetting, reset: () => { owned = []; store.set('owned', owned); },
  scene, get plane() { return plane; }, get airbase() { return airbase; }, WX, get settings() { return settings; },
};
})();