// =====================================================================
//  Audio de CLUST3R
//  - Muestras CC0 de Kenney (js/sounds.js → window.SFX_DATA).
//  - Sonidos propios de la carpeta sonidos/ (js/sonidos-propios.js → window.SFX_USER),
//    empaquetados con empaquetar-sonidos.bat. Si existe un sonido propio para una ranura, se usa
//    en lugar de (o encima de) la síntesis.
//  - Síntesis WebAudio por capas, con la misma técnica que la intro: chasquido, cuerpo, golpe de sub
//    saturado, estruendo de ruido marrón, cola de reverb, distancia (volumen, filtro y retardo) y paneo.
// =====================================================================
const Sfx = (() => {
  let ctx = null, master = null, rev = null, noiseBuf = null, brownBuf = null, cine = null;
  let engine = null, gun = null, stat = null, wind = null, drone = null;
  // Jerarquía de la mezcla: 1) dron, 2) motor y velocidad, 3) efectos. Las alarmas van aparte para oírse siempre.
  let droneBus = null, engBus = null, fxBus = null, alertBus = null;
  const BUS = { drone: 2.0, eng: 0.85, fx: 0.5, alert: 2.4 };
  let spd = 0;                                  // última velocidad (0–1) para que el dron también la siga
  let tv = null;
  let dipD = null, dipE = null, lastDip = 0;
  // Las alarmas salen por su propio limitador (no pasan por el compresor que satura el dron)
  // y, al sonar, apartan un instante el dron y el motor para que se entiendan
  const AL = (o = {}) => { alertDip(); return Object.assign({ bus: alertBus }, o); };
  function alertDip() {
    if (!ctx || !dipD) return;
    const t = now(); if (t - lastDip < 0.05) return; lastDip = t;
    for (const [g, lv] of [[dipD, 0.45], [dipE, 0.6]]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(lv, t, 0.02); g.gain.setTargetAtTime(1, t + 0.35, 0.18); }
  }
  let muted = false;
  const buf = {}, user = {};
  const now = () => ctx.currentTime;
  const ok = () => ctx && !muted;
  const pick = (...a) => a[Math.floor(Math.random() * a.length)];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------------------------------------------------------------
  //  Arranque: buses, reverb y bucles continuos
  // ---------------------------------------------------------------
  function makeNoise() {
    const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function makeBrown() {                    // ruido marrón: grave y redondo, para estruendos y motores
    const len = ctx.sampleRate * 3, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let l = 0;
    for (let i = 0; i < len; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; }
    return b;
  }
  function makeImpulse(sec = 2.8, decay = 2.6) {   // reverb: cola estéreo de ruido que se apaga
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < 60 ? i / 60 : 1);
    }
    return b;
  }
  function noiseSrc(brown = false) {
    const s = ctx.createBufferSource();
    s.buffer = brown ? brownBuf : noiseBuf; s.loop = true;
    return s;
  }
  function shaper(k) {
    const s = ctx.createWaveShaper(), cv = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) cv[i] = Math.tanh((i / 511.5 - 1) * k);
    s.curve = cv; return s;
  }

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    noiseBuf = makeNoise(); brownBuf = makeBrown();
    // master → compresor de "pegamento" → limitador → salida
    master = ctx.createGain(); master.gain.value = 0.55;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -16; glue.ratio.value = 3; glue.attack.value = 0.006; glue.release.value = 0.25;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
    master.connect(glue).connect(lim).connect(ctx.destination);
    // Tele antigua (1ª persona): altavoz pequeño, saturado, con zumbido de red, siseo y crepitar.
    // El master va seco al compresor; la mezcla "tele" se cruza con setTV()
    {
      master.disconnect(); const dry = ctx.createGain(); dry.gain.value = 1; master.connect(dry).connect(glue);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320; hp.Q.value = 0.9;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800; lp.Q.value = 1.4;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1500; pk.Q.value = 1.2; pk.gain.value = 6;
      const wet = ctx.createGain(); wet.gain.value = 0;
      master.connect(hp).connect(pk).connect(lp).connect(shaper(2.2)).connect(wet).connect(glue);
      // Temblor de volumen (cinta/tubos)
      const wob = ctx.createOscillator(); wob.frequency.value = 5.5; const wobG = ctx.createGain(); wobG.gain.value = 0;
      wob.connect(wobG).connect(wet.gain); wob.start();
      // Zumbido de red y siseo del tubo
      const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 50;
      const humLp = ctx.createBiquadFilter(); humLp.type = 'lowpass'; humLp.frequency.value = 420;
      const humG = ctx.createGain(); humG.gain.value = 0; hum.connect(humLp).connect(humG).connect(glue); hum.start();
      const hiss = noiseSrc(), hissF = ctx.createBiquadFilter(); hissF.type = 'bandpass'; hissF.frequency.value = 3200; hissF.Q.value = 0.6;
      const hissG = ctx.createGain(); hissG.gain.value = 0; hiss.connect(hissF).connect(hissG).connect(glue); hiss.start();
      // Crepitar: ruido cortado por una onda cuadrada irregular
      const cr = noiseSrc(), crF = ctx.createBiquadFilter(); crF.type = 'highpass'; crF.frequency.value = 2500;
      const crAm = ctx.createGain(); crAm.gain.value = 0; const crL = ctx.createOscillator(); crL.type = 'square'; crL.frequency.value = 13;
      const crLg = ctx.createGain(); crLg.gain.value = 0; crL.connect(crLg).connect(crAm.gain); crL.start();
      cr.connect(crF).connect(crAm).connect(glue); cr.start();
      tv = { dry, wet, wobG, humG, hissG, crLg, crL, k: -1 };
    }
    const mk = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(master); return g; };
    fxBus = mk(BUS.fx);
    dipD = mk(1); dipE = mk(1);
    droneBus = ctx.createGain(); droneBus.gain.value = BUS.drone; droneBus.connect(dipD);
    engBus = ctx.createGain(); engBus.gain.value = BUS.eng; engBus.connect(dipE);
    alertBus = ctx.createGain(); alertBus.gain.value = BUS.alert;
    const aLim = ctx.createDynamicsCompressor(); aLim.threshold.value = -4; aLim.knee.value = 0; aLim.ratio.value = 20; aLim.attack.value = 0.001; aLim.release.value = 0.1;
    const aOut = ctx.createGain(); aOut.gain.value = 4; alertBus.connect(aOut).connect(aLim).connect(ctx.destination);
    // Envío de reverb compartido
    rev = ctx.createGain(); rev.gain.value = 1;
    const conv = ctx.createConvolver(); conv.buffer = makeImpulse();
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    const revHp = ctx.createBiquadFilter(); revHp.type = 'highpass'; revHp.frequency.value = 120;
    rev.connect(revHp).connect(conv).connect(wet).connect(master);
    loadSamples();

    // Motor del misil: rugido de cohete (marrón) saturado, siseo de tobera, crepitar, sub de empuje y silbido
    {
      const g = ctx.createGain(); g.gain.value = 0;
      const drive = shaper(1.8); drive.connect(g); g.connect(engBus);
      const rs = noiseSrc(true), rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 700; rl.Q.value = 0.8;
      const rg = ctx.createGain(); rg.gain.value = 1.4; rs.connect(rl).connect(rg).connect(drive);
      // Empuje: ruido marrón muy grave que se siente más que se oye
      const ts = noiseSrc(true), tl = ctx.createBiquadFilter(); tl.type = 'lowpass'; tl.frequency.value = 110; tl.Q.value = 1.4;
      const tg = ctx.createGain(); tg.gain.value = 2.2; ts.connect(tl).connect(tg).connect(drive);
      ts.start();
      const hs = noiseSrc(), hb = ctx.createBiquadFilter(); hb.type = 'bandpass'; hb.frequency.value = 2600; hb.Q.value = 0.6;
      const hg = ctx.createGain(); hg.gain.value = 0.2; hs.connect(hb).connect(hg).connect(drive);
      // Crepitar: el ruido de la tobera modulado por una onda cuadrada irregular
      const cs = noiseSrc(), cb = ctx.createBiquadFilter(); cb.type = 'bandpass'; cb.frequency.value = 1100; cb.Q.value = 1.1;
      const cam = ctx.createGain(); cam.gain.value = 0.22;
      const clfo = ctx.createOscillator(); clfo.type = 'square'; clfo.frequency.value = 31;
      const clg = ctx.createGain(); clg.gain.value = 0.12; clfo.connect(clg).connect(cam.gain);
      cs.connect(cb).connect(cam).connect(drive);
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 58;
      const osc2 = ctx.createOscillator(); osc2.type = 'sawtooth'; osc2.frequency.value = 58.7;
      const olp = ctx.createBiquadFilter(); olp.type = 'lowpass'; olp.frequency.value = 260;
      const og = ctx.createGain(); og.gain.value = 0;
      osc.connect(olp); osc2.connect(olp); olp.connect(shaper(2.5)).connect(og).connect(engBus);
      osc2.start();
      const wh = ctx.createOscillator(); wh.type = 'sine'; wh.frequency.value = 1150;
      const whg = ctx.createGain(); whg.gain.value = 0; wh.connect(whg).connect(engBus);
      for (const n of [rs, hs, cs, clfo, osc, wh]) n.start();
      engine = { g, rl, hb, osc, osc2, og, wh, whg, clfo, uSrc: null, uG: null };
    }
    // Viento sobre el fuselaje
    {
      const n = noiseSrc(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.7;
      const n2 = noiseSrc(true), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
      const g2 = ctx.createGain(); g2.gain.value = 1.4;
      const g = ctx.createGain(); g.gain.value = 0;
      n.connect(bp).connect(g); n2.connect(lp).connect(g2).connect(g); g.connect(engBus);
      n.start(); n2.start();
      // Sensación de velocidad: aire desgarrado agudo con golpeteo irregular, silbido aerodinámico y el mar rugiendo debajo
      const rn = noiseSrc(), rhp = ctx.createBiquadFilter(); rhp.type = 'highpass'; rhp.frequency.value = 1800;
      const rbp = ctx.createBiquadFilter(); rbp.type = 'peaking'; rbp.frequency.value = 4000; rbp.Q.value = 1.2; rbp.gain.value = 8;
      const ram = ctx.createGain(); ram.gain.value = 0.7;
      const rg = ctx.createGain(); rg.gain.value = 0;
      rn.connect(rhp).connect(rbp).connect(ram).connect(rg).connect(engBus);
      const l1 = ctx.createOscillator(); l1.type = 'triangle'; l1.frequency.value = 7;
      const l2 = ctx.createOscillator(); l2.type = 'sine'; l2.frequency.value = 11.3;
      const lg1 = ctx.createGain(); lg1.gain.value = 0.18; const lg2 = ctx.createGain(); lg2.gain.value = 0.12;
      l1.connect(lg1).connect(ram.gain); l2.connect(lg2).connect(ram.gain);
      const bn = noiseSrc(true), blp = ctx.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.value = 160; blp.Q.value = 1.5;
      const bam = ctx.createGain(); bam.gain.value = 0;
      bn.connect(blp).connect(bam).connect(engBus);                                    // golpeteo grave del fuselaje
      const bl = ctx.createOscillator(); bl.type = 'square'; bl.frequency.value = 9; const blg = ctx.createGain(); blg.gain.value = 0;
      bl.connect(blg).connect(bam.gain);
      const ws = ctx.createOscillator(); ws.type = 'sine'; ws.frequency.value = 1800;
      const wsg = ctx.createGain(); wsg.gain.value = 0; ws.connect(wsg).connect(engBus);
      const sn = noiseSrc(true), sbp = ctx.createBiquadFilter(); sbp.type = 'bandpass'; sbp.frequency.value = 380; sbp.Q.value = 0.9;
      const sg = ctx.createGain(); sg.gain.value = 0; sn.connect(sbp).connect(sg).connect(engBus);
      const sh = noiseSrc(), shp = ctx.createBiquadFilter(); shp.type = 'bandpass'; shp.frequency.value = 2400; shp.Q.value = 0.5;
      const shg = ctx.createGain(); shg.gain.value = 0; sh.connect(shp).connect(shg).connect(engBus);   // espuma siseando
      for (const x of [rn, l1, l2, bn, bl, ws, sn, sh]) x.start();
      wind = { bp, g, rbp, rg, l1, l2, bam, blg, bl, blp, ws, wsg, sbp, sg, shg, uSrc: null, uG: null };
    }
    // CIWS: ráfaga continua a 75 disparos/s (zumbido rasgado) con golpe grave
    {
      const n = noiseSrc(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.8;
      const am = ctx.createGain(); am.gain.value = 0.5;
      const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 75;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.5; lfo.connect(lfoG).connect(am.gain);
      const th = ctx.createOscillator(); th.type = 'square'; th.frequency.value = 75;
      const thl = ctx.createBiquadFilter(); thl.type = 'lowpass'; thl.frequency.value = 180;
      const thg = ctx.createGain(); thg.gain.value = 0.35;
      const g = ctx.createGain(); g.gain.value = 0;
      n.connect(bp).connect(am).connect(g); th.connect(thl).connect(thg).connect(g); g.connect(fxBus);
      const s = ctx.createGain(); s.gain.value = 0.25; g.connect(s).connect(rev);
      n.start(); lfo.start(); th.start();
      gun = { g, uSrc: null, uG: null };
    }
    // Dron de aproximación: base de sub grave y potente + silbido de turbina que sube de tono al acercarse al blanco
    {
      const g = ctx.createGain(); g.gain.value = 0;
      const sat = shaper(2.2); sat.connect(g); g.connect(droneBus);
      const s = ctx.createGain(); s.gain.value = 0.35; g.connect(s).connect(rev);
      // Base: dos sierras graves desafinadas, sub senoidal y rugido marrón
      const lowLp = ctx.createBiquadFilter(); lowLp.type = 'lowpass'; lowLp.frequency.value = 220; lowLp.Q.value = 1.2; lowLp.connect(sat);
      const b1 = ctx.createOscillator(); b1.type = 'sawtooth'; b1.frequency.value = 41;
      const b2 = ctx.createOscillator(); b2.type = 'sawtooth'; b2.frequency.value = 41.6;
      const bg = ctx.createGain(); bg.gain.value = 0.5; b1.connect(bg); b2.connect(bg); bg.connect(lowLp);
      const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 30;
      const sg = ctx.createGain(); sg.gain.value = 0.9; sub.connect(sg).connect(sat);
      const rb = noiseSrc(true), rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 300;
      const rg = ctx.createGain(); rg.gain.value = 1.2; rb.connect(rl).connect(rg).connect(sat);
      // Silbido: sierra + seno a la quinta, a través de un paso banda resonante que sigue al tono
      const wBp = ctx.createBiquadFilter(); wBp.type = 'bandpass'; wBp.Q.value = 6; wBp.frequency.value = 600;
      const wg = ctx.createGain(); wg.gain.value = 0; wBp.connect(wg).connect(sat);
      const w1 = ctx.createOscillator(); w1.type = 'sawtooth'; w1.frequency.value = 300;
      const w2 = ctx.createOscillator(); w2.type = 'sine'; w2.frequency.value = 450;
      const w2g = ctx.createGain(); w2g.gain.value = 0.6; w1.connect(wBp); w2.connect(w2g).connect(wBp);
      // Aire que ruge por encima del silbido
      const an = noiseSrc(), ab = ctx.createBiquadFilter(); ab.type = 'bandpass'; ab.Q.value = 1.5; ab.frequency.value = 900;
      const ag = ctx.createGain(); ag.gain.value = 0; an.connect(ab).connect(ag).connect(sat);
      // Pulsación lenta de turbina en la base
      const lfo = ctx.createOscillator(); lfo.frequency.value = 3; const lg = ctx.createGain(); lg.gain.value = 0.25; lfo.connect(lg).connect(bg.gain);
      for (const n of [b1, b2, sub, rb, w1, w2, an, lfo]) n.start();
      drone = { g, lowLp, b1, b2, sub, wBp, wg, w1, w2, ab, ag, lfo, uSrc: null, uG: null };
    }
    // Estática de la señal
    {
      const n = noiseSrc(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 800;
      const g = ctx.createGain(); g.gain.value = 0;
      n.connect(hp).connect(g).connect(fxBus); n.start();
      stat = { g };
    }
  }

  // ---------------------------------------------------------------
  //  Muestras: Kenney (SFX_DATA) y propias (SFX_USER, ranura → lista de variantes)
  // ---------------------------------------------------------------
  function decode(b64, done) {
    try {
      const bin = atob(b64), arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      ctx.decodeAudioData(arr.buffer).then(done, () => {});
    } catch (e) {}
  }
  function loadSamples() {
    for (const [k, b64] of Object.entries(window.SFX_DATA || {})) decode(b64, (b) => { buf[k] = b; });
    for (const [k, list] of Object.entries(window.SFX_USER || {})) for (const b64 of [].concat(list)) decode(b64, (b) => { (user[k] = user[k] || []).push(b); });
  }
  const has = (slot) => !!(user[slot] && user[slot].length);

  // Cadena de salida de una voz: filtros → saturación → volumen → paneo → bus, con envío de reverb
  function chain(o = {}) {
    let first = null, last = null;
    const link = (n) => { if (last) last.connect(n); else first = n; last = n; };
    if (o.hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = o.hp; link(f); }
    if (o.lp && o.lp < 19000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; link(f); }
    if (o.sat) link(shaper(o.sat));
    const g = ctx.createGain(); g.gain.value = o.vol == null ? 1 : o.vol; link(g);
    let out = g;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clampN(o.pan, -1, 1); g.connect(p); out = p; }
    out.connect(o.bus || fxBus);
    if (o.rv) { const s = ctx.createGain(); s.gain.value = o.rv; out.connect(s).connect(rev); }
    return first;
  }
  function playBuf(b, o = {}) {
    const t = now() + (o.delay || 0);
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1;
    s.connect(chain(o)); s.start(t);
    if (o.track) o.track.push(s);
    return s;
  }
  // Muestra de Kenney (una al azar de la lista)
  function smp(names, o = {}) {
    if (!ok()) return false;
    const l = [].concat(names).filter((n) => buf[n]);
    if (!l.length) return false;
    playBuf(buf[pick(...l)], o); return true;
  }
  // Sonido propio de una ranura (una variante al azar)
  function usr(slot, o = {}) {
    if (!ok() || !has(slot)) return false;
    playBuf(pick(...user[slot]), o); return true;
  }
  // Oscilador con envolvente
  function tone(type, f0, f1, vol, dur, o = {}) {
    if (!ok()) return;
    const t = now() + (o.delay || 0), a = o.atk || 0.004;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur * (o.glide || 1));
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(chain(o)); osc.start(t); osc.stop(t + dur + 0.05);
    if (o.track) o.track.push(osc);
  }
  // Ruido filtrado con envolvente (barrido de frecuencia f0 → f1)
  function noise(dur, type, f0, f1, vol, o = {}) {
    if (!ok()) return;
    const t = now() + (o.delay || 0);
    const n = noiseSrc(o.brown), f = ctx.createBiquadFilter(); f.type = type; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    if (o.atk) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + o.atk); }
    else g.gain.setValueAtTime(Math.max(0.0002, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(chain(o)); n.start(t, Math.random() * 1.5); n.stop(t + dur + 0.05);
    if (o.track) o.track.push(n);
  }
  function seq(list, type = 'square', vol = 0.06, o = {}) {
    if (!ok()) return;
    for (const [f, d, at, sl = 0] of list) tone(type, f, f + sl, vol, d, Object.assign({}, o, { delay: (o.delay || 0) + at, atk: 0.002 }));
  }
  // Distancia: atenuación, pérdida de agudos, un poco de retardo (el sonido llega tarde) y más reverb
  function far(dist = 0, pan = 0) {
    return { att: 1 / (1 + dist / 600), lp: clampN(20000 * Math.exp(-dist / 1100), 450, 20000),
      delay: Math.min(0.45, dist / 343 * 0.2), rv: 0.12 + Math.min(0.7, dist / 2500), pan };
  }

  // Bucle continuo con un sonido propio (motor, viento, CIWS): se crea la primera vez que hace falta
  function userLoop(obj, slot, bus) {
    if (obj.uSrc || !has(slot)) return obj.uSrc ? obj : null;
    const s = ctx.createBufferSource(); s.buffer = user[slot][0]; s.loop = true;
    const g = ctx.createGain(); g.gain.value = 0;
    s.connect(g).connect(bus || fxBus); s.start();
    obj.uSrc = s; obj.uG = g;
    return obj;
  }

  // ---------------------------------------------------------------
  //  Bucles continuos
  // ---------------------------------------------------------------
  function setEngine(level, boost) {
    if (!ctx) return;
    const t = now(), on = ok() ? level : 0, u = userLoop(engine, 'motor_misil', engBus);
    const syn = u ? 0.35 : 1;                           // con motor propio, la síntesis queda solo de cuerpo
    engine.g.gain.setTargetAtTime(on * syn * (boost ? 0.78 : 0.55), t, 0.08);
    engine.rl.frequency.setTargetAtTime(boost ? 1400 : 650, t, 0.15);
    engine.hb.frequency.setTargetAtTime(boost ? 3600 : 2400, t, 0.2);
    engine.clfo.frequency.setTargetAtTime(boost ? 47 : 31, t, 0.2);
    engine.og.gain.setTargetAtTime(on * (boost ? 0.2 : 0.14), t, 0.1);
    engine.osc.frequency.setTargetAtTime(boost ? 84 : 58, t, 0.25); engine.osc2.frequency.setTargetAtTime(boost ? 84.9 : 58.7, t, 0.25);
    engine.wh.frequency.setTargetAtTime(boost ? 1750 : 1150, t, 0.3);
    engine.whg.gain.setTargetAtTime(on * (boost ? 0.012 : 0.006), t, 0.2);
    if (u) { u.uG.gain.setTargetAtTime(on * (boost ? 0.95 : 0.75), t, 0.08); u.uSrc.playbackRate.setTargetAtTime(boost ? 1.18 : 1, t, 0.25); }
  }
  // v: velocidad (0–1), alt: altura sobre el mar (m)
  function setWind(v, alt = 999) {
    if (!ctx) return;
    const on = ok() ? v : 0, u = userLoop(wind, 'viento', engBus), t = now(), W = wind;
    spd = v;
    W.g.gain.setTargetAtTime(on * (u ? 0.06 : 0.16), t, 0.1);
    W.bp.frequency.setTargetAtTime(900 + v * 1500, t, 0.1);
    const e = on * on;
    W.rg.gain.setTargetAtTime(0.03 * on + 0.24 * e, t, 0.12);
    W.rbp.frequency.setTargetAtTime(2800 + 4200 * v, t, 0.15);
    W.l1.frequency.setTargetAtTime(5 + 15 * v, t, 0.3); W.l2.frequency.setTargetAtTime(8 + 19 * v, t, 0.3);
    W.bam.gain.setTargetAtTime(0.35 * e, t, 0.15); W.blg.gain.setTargetAtTime(0.3 * e, t, 0.15);
    W.bl.frequency.setTargetAtTime(6 + 18 * v + Math.random() * 3, t, 0.2); W.blp.frequency.setTargetAtTime(120 + 120 * v, t, 0.2);
    W.ws.frequency.setTargetAtTime(1500 + 2600 * v, t, 0.2); W.wsg.gain.setTargetAtTime(0.012 * e, t, 0.2);
    const low = clampN(1 - (alt - 4) / 50, 0, 1) * on;                                   // vuelo rasante: el mar ruge
    W.sg.gain.setTargetAtTime(2.6 * low * low, t, 0.15); W.sbp.frequency.setTargetAtTime(260 + 300 * v, t, 0.2);
    W.shg.gain.setTargetAtTime(0.3 * low * low, t, 0.15);
    if (u) { u.uG.gain.setTargetAtTime(on * 0.5, now(), 0.1); u.uSrc.playbackRate.setTargetAtTime(0.85 + v * 0.35, now(), 0.2); }
  }
  function setGun(v) {
    if (!ctx) return;
    const on = ok() ? Math.min(1, v) : 0, u = userLoop(gun, 'ciws');
    gun.g.gain.setTargetAtTime(on * (u ? 0.15 : 0.55), now(), 0.03);
    if (u) u.uG.gain.setTargetAtTime(on * 0.8, now(), 0.03);
  }
  // k: cercanía al blanco (0 = lejos, 1 = encima). Negativo = apagado
  function setDrone(k) {
    if (!ctx) return;
    const t = now(), on = ok() && k >= 0, c = clampN(k, 0, 1), u = userLoop(drone, 'dron', droneBus);
    const e = c * c, tc = 0.12;
    drone.g.gain.setTargetAtTime(on ? (u ? 0.35 : 1) * (0.32 + 0.5 * c + 0.45 * e) : 0, t, 0.15);
    const pr = on ? 0.35 + 0.65 * c : 0;                       // con el dron sonando, el resto se aparta; más cuanto más cerca
    fxBus.gain.setTargetAtTime(BUS.fx * (1 - 0.45 * pr), t, 0.25); engBus.gain.setTargetAtTime(BUS.eng * (1 - 0.15 * pr), t, 0.25);
    // La base gana fuerza y sube un poco; el silbido sube de 280 Hz a ~2,6 kHz
    const sv = 0.82 + 0.4 * spd;                               // más rápido = más agudo y más aire
    const base = (40 + 18 * e) * (0.9 + 0.2 * spd), wf = 700 * Math.pow(4.6, c) * sv;
    drone.b1.frequency.setTargetAtTime(base, t, tc); drone.b2.frequency.setTargetAtTime(base * 1.015, t, tc);
    drone.sub.frequency.setTargetAtTime(base * 0.75, t, tc);
    drone.lowLp.frequency.setTargetAtTime(180 + 260 * c, t, tc);
    drone.w1.frequency.setTargetAtTime(wf, t, tc); drone.w2.frequency.setTargetAtTime(wf * 1.5, t, tc);
    drone.wBp.frequency.setTargetAtTime(wf * 1.2, t, tc);
    drone.wg.gain.setTargetAtTime(0.09 + 0.18 * c + 0.1 * e, t, tc);
    drone.ab.frequency.setTargetAtTime(1200 + 3200 * c, t, tc); drone.ag.gain.setTargetAtTime(0.1 + 0.28 * e + 0.18 * spd, t, tc);
    drone.lfo.frequency.setTargetAtTime(3 + 14 * c, t, tc);
    if (u) { u.uG.gain.setTargetAtTime(on ? 0.3 + 1.1 * c : 0, t, 0.15); u.uSrc.playbackRate.setTargetAtTime(0.8 + 1.2 * c, t, 0.2); }
  }
  // k: 0 = sonido limpio, 1 = como por el altavoz de una tele antigua
  function setTV(k = 0) {
    if (!ctx || !tv || k === tv.k) return;
    tv.k = k; const t = now(), on = ok() ? k : 0;
    tv.dry.gain.setTargetAtTime(1 - 0.7 * on, t, 0.12); tv.wet.gain.setTargetAtTime(1.6 * on, t, 0.12);
    tv.wobG.gain.setTargetAtTime(0.12 * on, t, 0.12);
    tv.humG.gain.setTargetAtTime(0.012 * on, t, 0.2); tv.hissG.gain.setTargetAtTime(0.018 * on, t, 0.2);
    tv.crLg.gain.setTargetAtTime(0.02 * on, t, 0.2); tv.crL.frequency.setTargetAtTime(9 + Math.random() * 9, t, 0.5);
  }
  function setStatic(v) {
    if (!ctx) return;
    stat.g.gain.setTargetAtTime(ok() ? v * 0.35 : 0, now(), 0.05);
  }

  // ---------------------------------------------------------------
  //  Explosiones e impactos
  // ---------------------------------------------------------------
  function beep(freq, dur = 0.08, type = 'square', vol = 0.12, slide = 0) { tone(type, freq, freq + slide, vol, dur, { atk: 0.002 }); }
  function burst(dur, f0, f1, vol, type = 'lowpass', q = 1) { noise(dur, type, f0, f1, vol, { q }); }

  function explosion(size = 1, dist = 0, pan = 0, deep = false) {
    if (!ok()) return;
    const F = far(dist, pan), a = F.att, s = Math.min(1.6, size), big = size > 1.5, dr = deep ? 0.72 : 1;
    const o = (x = {}) => Object.assign({ pan: F.pan, rv: F.rv * (big ? 1.4 : 1), lp: F.lp, delay: F.delay }, x);
    const slot = size > 2.1 && has('explosion_grande') ? 'explosion_grande' : dist > 1500 && has('explosion_lejana') ? 'explosion_lejana' : 'explosion';
    const own = usr(slot, o({ vol: 1.1 * a * s, rate: rnd(0.92, 1.06) * (big ? 0.9 : 1) }));
    if (!own) {
      smp(big ? 'boom3' : ['boom1', 'boom2'], o({ vol: 0.95 * a * s, rate: (big ? 0.72 : 1.12 - size * 0.14) * rnd(0.94, 1.06) * dr }));
      if (size > 0.9) smp(['low1', 'low2'], o({ vol: 0.75 * a * s * (deep ? 1.4 : 1), rate: rnd(0.62, 0.8) * dr }));
    }
    // Capas: chasquido (solo de cerca), desgarro, golpe de sub, estruendo y crepitar de cascotes
    if (dist < 900) noise(0.09, 'highpass', 8500, 2500, 0.85 * a * s, o());
    noise(0.45 + s * 0.45, 'bandpass', 3800, 260, 0.65 * a * s, o({ q: 0.7 }));
    tone('sine', 96 * dr, 22 * dr, 0.95 * a * s * (deep ? 1.5 : 1), (0.55 + s * 0.6) / dr, o({ sat: 3, rv: 0 }));
    noise(1.1 + s * 1.8, 'lowpass', 1500, 38, 1.0 * a * s, o({ brown: true }));
    if (size > 1.1) for (let i = 0; i < 4 + s * 5; i++) noise(0.04, 'highpass', rnd(2500, 6500), 1500, rnd(0.06, 0.16) * a, o({ delay: F.delay + rnd(0.2, 1.7), pan: F.pan + rnd(-0.35, 0.35) }));
    if (big) smp(['boom1', 'boom2'], o({ vol: 0.35 * a, rate: 0.4, delay: F.delay + 0.35 + dist / 5000, lp: Math.min(F.lp, 700), rv: 0.8 }));   // eco
  }
  function hit() {
    if (!ok()) return;
    if (!usr('impacto', { vol: 0.9, rate: rnd(0.95, 1.08) })) {
      if (!smp(['hit1', 'hit2', 'hit3'], { vol: 0.6, rate: rnd(0.85, 1.15) })) noise(0.12, 'bandpass', 4000, 600, 0.5, { q: 1.5 });
    }
    tone('square', 170, 70, 0.1, 0.09, { lp: 1200 });                    // golpe en el fuselaje
    tone('sine', rnd(1900, 2600), 1500, 0.03, 0.18, { rv: 0.2 });         // chapa que vibra
    noise(0.06, 'highpass', 7000, 3000, 0.25);
  }
  let lastShield = 0;
  function shield() {
    if (!ctx || now() - lastShield < 0.12) return; lastShield = now();
    if (usr('escudo', { vol: 0.8, rate: rnd(0.95, 1.1) })) return;
    if (!smp(['shield1', 'shield2'], { vol: 0.5, rate: rnd(1.15, 1.4), rv: 0.3 })) tone('triangle', 1500, 800, 0.09, 0.08);
    tone('sine', 2400, 1800, 0.035, 0.25, { rv: 0.4 });
  }
  function flare() {
    if (!ok()) return;
    const p = rnd(-0.2, 0.2);
    if (usr('senuelos', { vol: 0.8, pan: p })) return;
    noise(0.05, 'highpass', 6000, 3000, 0.5, { pan: p });                 // disparo del cartucho
    tone('sine', 140, 60, 0.2, 0.1, { pan: p });
    noise(0.5, 'bandpass', 700, 3800, 0.32, { q: 2, pan: p, rv: 0.2 });   // fogonazo que se aleja
    noise(1.1, 'bandpass', 4200, 2500, 0.1, { q: 3, atk: 0.1, pan: p }); // bengala ardiendo
  }
  function launchFar(dist = 1500, pan = 0) {
    if (!ok()) return;
    const F = far(dist * 0.6, pan), a = 1 / (1 + dist / 1500);
    if (usr('lanzamiento_sam', { vol: 0.9 * a, lp: F.lp, pan, rv: F.rv })) return;
    noise(0.12, 'lowpass', 900, 200, 0.5 * a, { pan, delay: F.delay, brown: true });   // boom de la salida
    noise(1.6, 'bandpass', 280, 1600, 0.4 * a, { q: 1.2, atk: 0.12, pan, lp: F.lp, rv: F.rv, delay: F.delay });
    noise(2.2, 'lowpass', 600, 120, 0.35 * a, { atk: 0.25, pan, brown: true, rv: F.rv, delay: F.delay });
  }
  function splash() {
    if (!ok()) return;
    if (usr('agua', { vol: 0.9, rate: rnd(0.9, 1.05), rv: 0.25 })) return;
    tone('sine', 120, 40, 0.5, 0.35, { sat: 2 });                          // golpe contra el agua
    noise(1.1, 'lowpass', 3200, 220, 0.6, { q: 0.8, atk: 0.02, rv: 0.25 });
    noise(1.6, 'bandpass', 1800, 600, 0.22, { q: 0.6, atk: 0.15, delay: 0.1 });
    for (let i = 0; i < 10; i++) noise(0.03, 'highpass', rnd(3000, 7000), 2000, rnd(0.04, 0.1), { delay: rnd(0.3, 1.4), pan: rnd(-0.5, 0.5) });   // salpicaduras
  }
  function rumble(dist = 2000) {
    if (!ok()) return;
    const a = 1 / (1 + dist / 3000);
    smp('low1', { vol: 1.2 * a, rate: 0.5 }); smp('low2', { vol: 0.8 * a, rate: 0.42, delay: 0.3 });
    noise(4.2, 'lowpass', 380, 35, 1.1 * a, { brown: true, atk: 0.08 });
    tone('sine', 44, 20, 0.6 * a, 3.4, { sat: 2 });
  }
  function thunder(delay = 0.5) {
    if (!ok()) return;
    const p = rnd(-0.7, 0.7);
    if (usr('trueno', { vol: 0.7, delay, pan: p, rv: 0.6 })) return;
    noise(0.25, 'bandpass', 2400, 600, 0.25, { delay, pan: p, rv: 0.6 });   // restallido
    smp('low2', { vol: 0.55, rate: 0.42, delay: delay + 0.05, lp: 900, pan: p });
    for (let i = 0; i < 4; i++) noise(rnd(1, 2), 'lowpass', rnd(500, 900), 50, rnd(0.25, 0.45), { brown: true, atk: 0.1, delay: delay + 0.15 + i * rnd(0.3, 0.6), pan: p + rnd(-0.3, 0.3), rv: 0.5 });
  }
  function nuke(dist = 0) {
    if (!ok()) return;
    const a = 1 / (1 + dist / 4000), F = far(dist * 0.4);
    if (!usr('nuclear', { vol: 1.3 * a, rv: 0.9 })) {
      smp('boom3', { vol: 1.2 * a, rate: 0.45, rv: 0.8 }); smp('low1', { vol: 1.4 * a, rate: 0.4, delay: 0.05 }); smp('low2', { vol: 1.2 * a, rate: 0.35, delay: 0.4 });
    }
    noise(0.4, 'highpass', 9000, 2000, 0.6 * a, { delay: F.delay });
    tone('sine', 70, 16, 1.6 * a, 6, { sat: 4 });
    noise(8, 'lowpass', 1600, 25, 1.1 * a, { brown: true, rv: 0.9 });
    noise(4, 'bandpass', 600, 120, 0.5 * a, { atk: 0.5, q: 0.6, rv: 0.7 });   // bola de fuego que ruge
    for (let i = 0; i < 30; i++) noise(0.05, 'highpass', rnd(2000, 6000), 1200, rnd(0.08, 0.2) * a, { delay: rnd(0.5, 5), pan: rnd(-0.8, 0.8) });
    tone('sine', 3800, 3750, 0.012, 5, { delay: 0.3 });                    // pitido en los oídos
  }
  function clunk() {
    if (!ok()) return;
    if (usr('suelta', { vol: 0.9 })) return;
    smp(['hit1', 'hit2', 'hit3'], { vol: 0.85, rate: 0.45 });
    noise(0.3, 'lowpass', 900, 80, 0.55, { brown: true });
    tone('sine', 95, 40, 0.35, 0.25, { sat: 2 });
    tone('triangle', 420, 400, 0.04, 0.6, { delay: 0.02, rv: 0.3 });     // resonancia metálica de la bahía
  }
  function split() {
    if (!ok()) return;
    smp('boom2', { vol: 0.7, rate: 0.42, lp: 1400 }); smp('glitch', { vol: 0.2, rate: 0.4 });
    noise(1.8, 'lowpass', 2400, 120, 0.5);
    tone('sine', 80, 30, 0.4, 0.6, { sat: 2 });
    for (let i = 0; i < 4; i++) smp(['hit1', 'hit2', 'hit3'], { vol: 0.35, rate: rnd(0.32, 0.44), delay: i * 0.06, pan: rnd(-0.5, 0.5), rv: 0.3 });
  }

  // ---- Cinemática de impacto: el misil llega a cámara lenta (rugido grave y estirado, silbido que sube) ----
  function impactApproach(dur = 0.95) {
    if (!ok()) return;
    const bus = cineBus(), t = now(), end = t + dur;
    duck(0.2, 0.15);
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(1.2, end - 0.08); out.gain.linearRampToValueAtTime(0.0001, end - 0.015);
    out.connect(bus);
    const src = [];
    const n = noiseSrc(true), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(160, t); lp.frequency.exponentialRampToValueAtTime(900, end);
    const ng = ctx.createGain(); ng.gain.value = 2.2; n.connect(lp).connect(shaper(2)).connect(ng).connect(out); src.push(n);
    const w = noiseSrc(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(2400, end);
    const wg = ctx.createGain(); wg.gain.value = 0.5; w.connect(bp).connect(wg).connect(out); src.push(w);
    for (const [ty, f0, f1, v] of [['sawtooth', 38, 62, 0.22], ['sawtooth', 38.5, 63, 0.22], ['sine', 26, 40, 0.8], ['sine', 500, 1400, 0.025]]) {
      const o = ctx.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, end);
      const g = ctx.createGain(); g.gain.value = v; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = ty === 'sawtooth' ? 300 : 20000;
      o.connect(f).connect(g).connect(out); src.push(o);
    }
    for (const n2 of src) { n2.start(t); n2.stop(end + 0.05); }
  }
  // ---- Explosión del buque: muy grave y potente, con el casco desgarrándose y el agua ----
  function shipBoom(sunk = false, crit = false) {
    if (!ok()) return;
    const bus = cineBus(), o = (x) => Object.assign({ bus }, x), B = sunk ? 1.25 : 1;
    duck(0.2, 0.01, 4);
    noise(0.1, 'highpass', 9000, 2500, 1.6, o({ q: 0.7 }));                         // chasquido del impacto
    tone('square', 140, 50, 0.6, 0.12, o({ lp: 900 }));                               // golpe seco contra el acero
    if (!usr('explosion_grande', o({ vol: 1.5 * B, rate: 0.85 }))) {
      smp('boom3', o({ vol: 1.6 * B, rate: 0.46 })); smp('boom1', o({ vol: 1.4 * B, rate: 0.36, delay: 0.02 })); smp('boom2', o({ vol: 1.1, rate: 0.5, delay: 0.05 }));
      smp('low1', o({ vol: 1.7 * B, rate: 0.34 })); smp('low2', o({ vol: 1.4 * B, rate: 0.28, delay: 0.1 }));
    }
    // Golpe de sub en el pecho y cola grave larguísima
    tone('sine', 72, 15, 2.2 * B, 3.6, o({ sat: 6, glide: 0.75 })); tone('sine', 36, 13, 1.6 * B, 4.5, o({ sat: 4, delay: 0.03, glide: 0.8 }));
    noise(1.2, 'bandpass', 3600, 220, 1.2, o({ q: 0.7 }));                             // desgarro
    noise(7, 'lowpass', 1300, 28, 1.6 * B, o({ q: 0.8, brown: true }));                // estruendo
    noise(4.5, 'bandpass', 420, 90, 0.8 * B, o({ q: 0.6, delay: 0.2, atk: 0.4 }));     // bola de fuego rugiendo
    // Casco que se retuerce: gemido metálico grave y chapas
    tone('sawtooth', 95, 55, 0.12 * B, 3.2, o({ delay: 0.6, atk: 0.5, lp: 420 }));
    for (let i = 0; i < 5; i++) smp(['hit1', 'hit2', 'hit3'], o({ vol: rnd(0.35, 0.6), rate: rnd(0.18, 0.3), delay: rnd(0.3, 2.6), pan: rnd(-0.5, 0.5) }));
    // Agua que cae, cascotes y fuego
    noise(2.4, 'lowpass', 2600, 400, 0.45, o({ q: 0.7, delay: 0.9, atk: 0.4 }));
    for (let i = 0; i < 18; i++) smp(['hit1', 'hit2', 'hit3'], o({ vol: rnd(0.1, 0.28), rate: rnd(0.8, 1.6), delay: rnd(0.5, 3), pan: rnd(-0.8, 0.8) }));
    for (let i = 0; i < 50; i++) noise(rnd(0.03, 0.08), 'highpass', rnd(2500, 7000), 1200, rnd(0.12, 0.4), o({ delay: rnd(0.25, 4.5), pan: rnd(-0.7, 0.7) }));
    smp('boom1', o({ vol: 0.6, rate: 0.3, delay: 0.55, lp: 600, pan: -0.6 })); smp('boom2', o({ vol: 0.45, rate: 0.28, delay: 0.95, lp: 450, pan: 0.6 }));   // ecos
    if (crit) tone('sine', 3400, 3350, 0.014, 3.5, o({ delay: 0.3 }));                // pitido en los oídos
  }

  // ---------------------------------------------------------------
  //  Aviones: pasadas, despegue y postcombustión
  // ---------------------------------------------------------------
  // Pasada de un caza, sintetizada entera con la física de una pasada real:
  //  - Doppler calculado (el tono cae justo al cruzar) sobre el silbido de la turbina y el rugido.
  //  - El silbido de la turbina sale por delante (se oye al acercarse); el rugido del escape y el
  //    crepitar salen por detrás (estallan al pasar y se quedan mientras se aleja).
  //  - Reflexión en el suelo: un eco con retardo variable que produce el barrido metálico típico.
  function jet(dist = 100, pan = 0) {
    if (!ok()) return;
    const t0 = now(), T = 4.4, N = 256, v = 280, c = 343, d0 = Math.max(32, dist * 0.8), tPass = 1.5;
    const side = pan ? Math.sign(pan) : (Math.random() < 0.5 ? -1 : 1);
    const a = 1 / (1 + dist / 400);
    const curve = (f) => { const arr = new Float32Array(N); for (let i = 0; i < N; i++) { const tt = (i / (N - 1)) * T - tPass, x = v * tt, r = Math.hypot(x, d0); arr[i] = f(tt, x, r, i); } return arr; };
    const fadeIO = (i) => Math.min(1, i / 12, (N - 1 - i) / 20);
    const dop = curve((tt, x, r) => c / (c + v * x / r));                                    // factor Doppler
    const near = (x, r) => Math.pow(d0 / r, 0.9);                                           // cercanía
    const fwd = (x, r) => 0.25 + 0.75 * Math.max(0, -x / r);                                 // por delante del avión
    const aft = (x, r) => 0.3 + 1.1 * Math.max(0, (x / r + 0.2) / 1.2);                     // por detrás (escape)
    // Bus de la pasada: directo + reflexión en el suelo + paneo que cruza
    const mix = ctx.createGain(), out = ctx.createGain(); out.gain.value = a * 0.9;
    mix.connect(out);
    const dl = ctx.createDelay(0.05), dg = ctx.createGain(); dg.gain.value = 0.75;
    dl.delayTime.setValueCurveAtTime(curve((tt, x, r) => Math.min(0.04, Math.max(0.0003, (Math.hypot(r, 70) - r) / c))), t0, T);
    mix.connect(dl).connect(dg).connect(out);
    let node = out;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.setValueCurveAtTime(curve((tt, x, r) => clampN(side * 0.95 * (x / r), -1, 1)), t0, T); out.connect(p); node = p; }
    node.connect(master);
    const rs = ctx.createGain(); rs.gain.value = 0.35; node.connect(rs).connect(rev);
    const src = [];
    const gainC = (f) => { const g = ctx.createGain(); g.gain.setValueCurveAtTime(curve((tt, x, r, i) => Math.max(0, f(x, r) * fadeIO(i))), t0, T); g.connect(mix); return g; };
    // 1) Silbido de la turbina: tono de paso de álabes y armónicos inarmónicos, con Doppler
    const wg = gainC((x, r) => near(x, r) * fwd(x, r) * 0.085);
    const wbp = ctx.createBiquadFilter(); wbp.type = 'bandpass'; wbp.Q.value = 3; wbp.frequency.setValueCurveAtTime(dop.map((d) => 2600 * d), t0, T);
    wbp.connect(wg);
    for (const [f, ty, v2] of [[2350, 'sawtooth', 1], [3510, 'square', 0.4], [4720, 'sine', 0.6], [1180, 'sawtooth', 0.5]]) {
      const o = ctx.createOscillator(); o.type = ty; o.frequency.setValueCurveAtTime(dop.map((d) => f * d), t0, T);
      const og = ctx.createGain(); og.gain.value = v2; o.connect(og).connect(wbp); src.push(o);
    }
    // 2) Rugido del escape: ruido de banda ancha cuyo brillo sigue al Doppler
    const rg = gainC((x, r) => near(x, r) * aft(x, r) * 0.9);
    const rn = noiseSrc(), rlp = ctx.createBiquadFilter(); rlp.type = 'lowpass'; rlp.Q.value = 0.7;
    rlp.frequency.setValueCurveAtTime(dop.map((d) => 2200 * d * d), t0, T);
    rn.connect(rlp).connect(rg); src.push(rn);
    const rb = noiseSrc(true), rbl = ctx.createBiquadFilter(); rbl.type = 'lowpass'; rbl.frequency.value = 420;
    const rbg = ctx.createGain(); rbg.gain.value = 1.8; rb.connect(rbl).connect(rbg).connect(rg); src.push(rb);
    // 3) Cuerpo grave: el retumbar que se nota en el pecho
    const sg = gainC((x, r) => near(x, r) * aft(x, r) * 0.7);
    const sub = noiseSrc(true), sl = ctx.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = 90; sl.Q.value = 1.2;
    const sgg = ctx.createGain(); sgg.gain.value = 3; sub.connect(sl).connect(shaper(2)).connect(sgg).connect(sg); src.push(sub);
    // 4) Crepitar del escape (detrás del avión): chasquidos aleatorios con más densidad al pasar
    const cg = gainC((x, r) => near(x, r) * Math.max(0, x / r + 0.4) * 0.8);
    const cn = noiseSrc(), chp = ctx.createBiquadFilter(); chp.type = 'highpass'; chp.frequency.value = 1200;
    const cam = ctx.createGain(); cam.gain.value = 0;
    const steps = Math.floor(T * 60), crack = new Float32Array(steps);
    for (let i = 0; i < steps; i++) crack[i] = Math.random() < 0.28 ? rnd(0.5, 1) : 0;
    cam.gain.setValueCurveAtTime(crack, t0, T);
    cn.connect(chp).connect(cam).connect(cg); src.push(cn);
    for (const s of src) { s.start(t0); s.stop(t0 + T + 0.05); }
  }
  function jetSpool() {
    if (!ok()) return;
    if (usr('motor_avion', { vol: 0.8 })) return;
    tone('sawtooth', 300, 1800, 0.045, 1.8, { atk: 0.3, lp: 3000 });
    tone('sine', 700, 3400, 0.03, 1.8, { atk: 0.4 });
    noise(1.8, 'bandpass', 300, 2600, 0.25, { q: 2, atk: 0.4 });
    noise(2, 'lowpass', 200, 600, 0.4, { brown: true, atk: 0.6 });
  }
  function afterburner() {
    if (!ok()) return;
    if (usr('postcombustion', { vol: 1.0, rv: 0.3 })) return;
    smp('boom1', { vol: 0.6, rate: 0.4 }); smp('low1', { vol: 0.9, rate: 0.6 });
    noise(0.15, 'lowpass', 1200, 200, 0.6, { brown: true });              // encendido de la postcombustión
    noise(3, 'lowpass', 140, 1900, 0.75, { brown: true, atk: 0.2, rv: 0.25 });
    noise(3.2, 'bandpass', 2600, 300, 0.3, { q: 0.7, atk: 0.3 });
    tone('sine', 55, 40, 0.4, 2.6, { sat: 2, atk: 0.2 });
  }
  function whoosh() { noise(0.55, 'bandpass', 300, 3500, 0.35, { q: 1.4, atk: 0.12 }); }
  function whistle(dist = 500) { tone('sine', 2600, 800, 0.05 / (1 + dist / 1500), 1.7, { atk: 0.2, rv: 0.4 }); }

  // ---------------------------------------------------------------
  //  Alarmas y aviónica
  // ---------------------------------------------------------------
  // Alarmas al estilo del RWR y la cabina del F/A-18 y el F-14: ondas cuadradas por un altavoz pequeño
  // (paso banda 300 Hz–3,5 kHz), trinos de dos tonos para los misiles, pulsos secos para los radares.
  function sq(f, at, len, v, dip = true) {
    const o = { delay: at, atk: 0.002, lp: 3500, hp: 300 };
    tone('square', f, 0, v, len, dip ? AL(o) : Object.assign(o, { bus: alertBus }));
  }
  // Trino: alterna dos tonos cada "st" segundos durante "dur"
  function warble(f1, f2, st, dur, v, at = 0) { if (!ok()) return; for (let t = 0, i = 0; t < dur - 0.005; t += st, i++) sq(i % 2 ? f2 : f1, at + t, st * 0.98, v); }
  function pips(list, v = 0.06) { if (!ok()) return; for (const [f, at, len = 0.06] of list) sq(f, at, len, v); }
  // Misil en vuelo hacia ti (se repite más rápido cuanto más cerca): trino agudo "di-di-di-di"
  function warn() { if (!usr('alarma_misil', AL({ vol: 0.7 }))) warble(1000, 1500, 0.04, 0.16, 0.07); }
  // Blanco fijado por tu buscador: tono alto y continuo, como el de un Sidewinder (suave, sin apartar el dron)
  function lockTone() { if (!ok() || usr('alarma_fijado', { vol: 0.25, bus: alertBus })) return; tone('sine', 1800, 0, 0.035, 0.11, { atk: 0.004, bus: alertBus }); tone('sine', 1812, 0, 0.02, 0.11, { atk: 0.004, bus: alertBus }); }
  function siren() {                                                                       // zafarrancho de un buque, a lo lejos
    if (!ok() || usr('sirena', { vol: 0.6, rv: 0.6, lp: 3000 })) return;
    for (let i = 0; i < 6; i++) tone('square', 880, 0, 0.03, 0.12, { delay: i * 0.25, atk: 0.003, rv: 0.5, lp: 2000 });
  }
  // Avisos de cabina: altitud (dos pulsos graves), combustible (tono que baja), daños y precaución maestra ("dee-dle")
  function altWarn() { if (!usr('alarma_altitud', AL({ vol: 0.7 }))) pips([[800, 0, 0.1], [800, 0.15, 0.1]], 0.07); }
  function fuelWarn() { if (!usr('alarma_combustible', AL({ vol: 0.7 }))) pips([[1000, 0, 0.1], [700, 0.12, 0.14]], 0.06); }
  function hpWarn() { if (!usr('alarma_danos', AL({ vol: 0.7 }))) warble(800, 1000, 0.06, 0.24, 0.06); }
  function caution() { if (!usr('alarma_maestra', AL({ vol: 0.7 }))) { warble(800, 1000, 0.07, 0.28, 0.06); warble(800, 1000, 0.07, 0.28, 0.06, 0.5); } }
  function masterCaution() { if (!usr('alarma_maestra', AL({ vol: 0.6 }))) warble(800, 1000, 0.07, 0.28, 0.06); }
  // ---- RWR ----
  // Lanzamiento SAM: trino largo y rápido de dos tonos
  function samLaunch() { if (!usr('alarma_lanzamiento', AL({ vol: 0.75 }))) warble(1000, 1500, 0.04, 0.8, 0.07); }
  // Nueva amenaza aérea (caza): tres "deedle" cortos
  function fighterAlert() { if (!usr('alarma_caza', AL({ vol: 0.75 }))) for (let i = 0; i < 3; i++) warble(1200, 900, 0.035, 0.105, 0.065, i * 0.16); }
  // Radar de tiro de un caza siguiéndote: pulso seco, más seguido cuanto más cerca
  function ftrWarn(r = 0) { pips([[1250, 0, 0.08]], 0.07 + r * 0.02); }
  // Un caza abre fuego: ráfaga de pulsos muy rápidos
  function gunsAlert() { if (!ok()) return; for (let i = 0; i < 6; i++) sq(1250, i * 0.045, 0.03, 0.06); }
  // Antiaéreo: tres pulsos graves
  function flakWarn() { pips([[600, 0, 0.06], [600, 0.09, 0.06], [600, 0.18, 0.06]], 0.06); }
  // Radar de búsqueda que te pinta: "dit… dit" grave / tono corto al salir
  function detected(on = true) { if (on) pips([[900, 0, 0.07], [900, 0.35, 0.07]], 0.06); else pips([[1200, 0, 0.05]], 0.04); }
  // Proyectil supersónico que pasa cerca: chasquido seco con paneo
  function bulletSnap(pan = 0) { if (!ok()) return; noise(0.05, 'highpass', 6000, 2500, 0.35, { pan, rv: 0.05 }); tone('square', 2200, 600, 0.03, 0.04, { pan }); }
  // Pasada a gran velocidad junto a algo (cresta de ola, buque): soplido que barre de delante a atrás
  function passBy(pan = 0, k = 1, big = false) {
    if (!ok()) return;
    const o = { q: 1.3, atk: 0.04, pan, bus: engBus, rv: big ? 0.2 : 0.05 };
    noise(big ? 0.7 : 0.32, 'bandpass', big ? 3000 : 4200, big ? 250 : 900, (big ? 0.55 : 0.22) * k, o);
    if (big) { noise(0.9, 'lowpass', 600, 60, 0.6 * k, { brown: true, atk: 0.06, pan, bus: engBus }); tone('sine', 120, 45, 0.25 * k, 0.6, { pan, bus: engBus }); }
  }
  // Ataque nuclear de apoyo: un pulso por segundo; los 3 últimos, trino
  function nukeCount(n) { if (n <= 3) warble(1000, 1500, 0.04, 0.2, 0.07); else pips([[1000, 0, 0.08]], 0.06); }
  function klaxon(n = 3) { for (let i = 0; i < n; i++) warble(800, 1000, 0.07, 0.28, 0.06, i * 0.45); }
  function radio() {
    if (!ok()) return;
    if (usr('radio', { vol: 0.7 })) return;
    noise(0.08, 'bandpass', 2500, 2500, 0.25, { q: 3 });                  // apertura del silenciador
    noise(0.35, 'bandpass', 3000, 1500, 0.14, { q: 4, delay: 0.05 });
    seq([[1250, 0.06, 0.25], [1250, 0.06, 0.36]], 'square', 0.06, { lp: 3500, hp: 400 });
    smp('bong', { vol: 0.3, rate: 1.3, delay: 0.5, hp: 500 });
  }
  function seeker(r) { tone('sine', 1400 + r * 1100, 1400 + r * 1100, (0.05 + r * 0.04) * 0.3, 0.035, { atk: 0.002, bus: alertBus }); }
  // Fijado terminal: trino que sube y queda el tono de blanco fijado
  function lockOn() { if (!ok()) return; seq([[1400, 0.05, 0], [1900, 0.05, 0.06], [2500, 0.1, 0.12]], 'square', 0.08, AL({ lp: 6000 })); }
  function boot() { seq([[880, 0.05, 0], [1320, 0.05, 0.09], [1760, 0.08, 0.18], [2640, 0.04, 0.32]], 'square', 0.05, { lp: 6000 }); }
  function armed() { seq([[1000, 0.07, 0], [1500, 0.07, 0.1], [1000, 0.07, 0.2], [1500, 0.12, 0.3]], 'square', 0.065, { lp: 6000 }); }
  function armTone() { tone('square', 1650, 1650, 0.045, 0.045, { lp: 6000, atk: 0.002 }); }
  function press() {
    if (!ok()) return;
    smp('click', { vol: 0.9, rate: 0.7 });
    tone('square', 140, 80, 0.12, 0.12, { lp: 900 });                     // el botón hace tope
    seq([[2900, 0.03, 0], [2900, 0.03, 0.05], [3400, 0.06, 0.1]], 'square', 0.08, { lp: 7000 });
    tone('sawtooth', 1200, 2100, 0.045, 0.35, { delay: 0.2, lp: 4000 });
  }
  function mfd() { tone('square', 3200, 3200, 0.03, 0.015, { atk: 0.001 }); }
  function data(n = 5, vol = 0.025) { if (!ok()) return; for (let i = 0; i < n; i++) tone('square', rnd(1600, 3800), 0, vol, 0.018, { delay: i * 0.028 + Math.random() * 0.01, atk: 0.001, lp: 7000 }); }
  function statTick(i) { seq([[900 + i * 180, 0.04, 0], [1800 + i * 180, 0.025, 0.04]], 'square', 0.05); }
  function glitchChirp() { noise(0.12, 'bandpass', 5000, 1500, 0.08, { q: 5 }); data(4, 0.02); }
  function handoff() { seq([[1200, 0.05, 0], [1200, 0.05, 0.08], [1800, 0.12, 0.16]], 'square', 0.07, { lp: 6000 }); }
  function boostOn() { seq([[1500, 0.03, 0], [2200, 0.04, 0.04]], 'square', 0.045); noise(0.35, 'bandpass', 400, 3000, 0.15, { q: 1.2, atk: 0.05 }); }
  function countPip(last = false) { tone('square', last ? 1760 : 1320, 0, last ? 0.08 : 0.06, last ? 0.22 : 0.06, { lp: 6000, atk: 0.002 }); }
  function sysCheck(n = 6) { if (!ok()) return; for (let i = 0; i < n; i++) tone('square', 1200 + i * 160, 0, 0.04, 0.035, { delay: i * 0.075, lp: 6000 }); tone('square', 2400, 0, 0.05, 0.09, { delay: n * 0.075 + 0.04, lp: 6000 }); }
  function release() { seq([[2600, 0.04, 0], [1300, 0.04, 0.05], [2600, 0.04, 0.1], [1300, 0.14, 0.15, -500]], 'square', 0.07, { lp: 6000 }); }
  function vCall() { seq([[1568, 0.08, 0], [1568, 0.08, 0.12]], 'sine', 0.09); }
  function gearChime() { seq([[880, 0.18, 0], [660, 0.3, 0.2]], 'sine', 0.08, { rv: 0.15 }); }
  function radarPing() { tone('sine', 2100, 0, 0.025, 0.05, { atk: 0.002 }); tone('sine', 2100, 0, 0.008, 0.3, { delay: 0.06, rv: 0.3 }); }
  function iff() { seq([[2800, 0.02, 0], [3300, 0.02, 0.03], [2800, 0.02, 0.06]], 'square', 0.03); }
  function tvLock() { seq([[2000, 0.04, 0], [2000, 0.04, 0.12], [2000, 0.04, 0.24], [2600, 0.2, 0.36]], 'square', 0.06); smp('glitch', { vol: 0.4, rate: 1.4 }); }

  // ---------------------------------------------------------------
  //  Interfaz
  // ---------------------------------------------------------------
  function ui() { if (!usr('interfaz_click', { vol: 0.6 }) && !smp('click', { vol: 0.6 })) beep(880, 0.05, 'square', 0.08); }
  function tick(r = 1) { if (!smp('tick', { vol: 0.35, rate: r })) beep(1800 * r, 0.02, 'square', 0.03); }
  function select() { if (!usr('interfaz_click', { vol: 0.6, rate: 1.1 }) && !smp('select', { vol: 0.6 })) beep(1100, 0.06, 'square', 0.08, 300); }
  function confirm() { if (!usr('interfaz_ok', { vol: 0.7 }) && !smp('confirm', { vol: 0.7, rv: 0.1 })) { beep(660, 0.08, 'square', 0.1); beep(990, 0.12, 'square', 0.1); } }
  function error() { if (!usr('interfaz_error', { vol: 0.6 }) && !smp('error', { vol: 0.6 })) beep(170, 0.14, 'square', 0.08); }
  function open() { if (!smp('open', { vol: 0.5, rv: 0.1 })) beep(500, 0.1, 'triangle', 0.08, 400); }
  function toggle() { if (!smp('toggle', { vol: 0.6 })) beep(700, 0.04, 'square', 0.08); }
  function glitch() { if (!smp('glitch', { vol: 0.6 })) burst(0.2, 6000, 800, 0.2, 'bandpass', 3); }
  function drop() { if (!smp('drop', { vol: 0.7, rate: 0.8 })) beep(300, 0.15, 'sine', 0.15, -200); noise(0.25, 'lowpass', 1200, 100, 0.2, { brown: true }); tone('sine', 90, 45, 0.2, 0.2); }
  function coin() { seq([[1568, 0.05, 0], [2093, 0.09, 0.06]], 'square', 0.045, { rv: 0.1 }); }
  function buy() {
    smp('confirm', { vol: 0.8, rate: 0.9 });
    seq([[523, 0.07, 0], [659, 0.07, 0.07], [784, 0.07, 0.14], [1047, 0.18, 0.21]], 'square', 0.07, { rv: 0.15 });
    seq([[2093, 0.03, 0.3], [2637, 0.03, 0.36], [3136, 0.05, 0.42]], 'square', 0.04);
    noise(0.4, 'bandpass', 6000, 2500, 0.12, { q: 3 });
  }
  function stamp() { smp(['hit1', 'hit2'], { vol: 0.9, rate: 0.6 }); noise(0.18, 'lowpass', 1400, 90, 0.5, { brown: true }); tone('sine', 110, 50, 0.3, 0.15); }
  function servo() { if (!ok()) return; tone('sawtooth', 180, 340, 0.06, 0.55, { lp: 1500, atk: 0.04 }); tone('square', 360, 680, 0.025, 0.55, { lp: 2000, atk: 0.04 }); noise(0.6, 'bandpass', 600, 2400, 0.12, { q: 3 }); smp('door', { vol: 0.35, rate: 0.8 }); }
  function camSwitch() { noise(0.32, 'bandpass', 500, 4200, 0.22, { q: 1.8, atk: 0.04 }); data(3, 0.025); }
  function feedCut() {
    if (!ok()) return;
    glitch(); noise(0.4, 'highpass', 9000, 1500, 0.32, { q: 0.7 }); noise(0.12, 'bandpass', 300, 2000, 0.35, { q: 4 });
    beep(80, 0.12, 'square', 0.18, -40);
    seq([[2200, 0.03, 0.08], [1400, 0.03, 0.14], [2600, 0.05, 0.26], [3200, 0.06, 0.36]], 'square', 0.06);
  }

  // ---------------------------------------------------------------
  //  Habilidades y módulos tácticos
  // ---------------------------------------------------------------
  function scramjet() { if (!ok()) return; smp('boom3', { vol: 0.9, rate: 1.4 }); noise(0.25, 'highpass', 9000, 1500, 0.7, { q: 0.7 }); tone('sawtooth', 110, 1000, 0.2, 1.8, { lp: 3000 }); noise(2, 'bandpass', 200, 4000, 0.4); tone('sine', 60, 30, 0.5, 1.2, { sat: 3 }); }
  function warp() { if (!ok()) return; tone('sine', 2400, 200, 0.18, 0.35); tone('sawtooth', 300, 2700, 0.12, 0.4, { lp: 4000 }); noise(0.4, 'bandpass', 9000, 600, 0.45, { q: 1.5 }); smp('laser', { vol: 0.7, rate: 1.6 }); }
  function ability(id) {
    if (!ok()) return;
    if (id === 'lanza') { noise(0.9, 'bandpass', 400, 4500, 0.6, { q: 1.5, atk: 0.05 }); tone('sawtooth', 220, 880, 0.15, 0.5, { lp: 3000 }); smp('laser', { vol: 0.5, rate: 0.6 }); tone('sine', 70, 35, 0.4, 0.6, { sat: 2 }); }
    else if (id === 'espectro') { smp('glitch', { vol: 0.6, rate: 0.7 }); tone('sine', 1400, 200, 0.16, 0.6, { rv: 0.5 }); tone('sine', 900, 200, 0.1, 0.4, { delay: 0.12, rv: 0.5 }); }
    else if (id === 'martillo') { if (!smp('shield2', { vol: 0.8, rate: 0.8, rv: 0.3 })) { tone('square', 110, 170, 0.2, 0.35); tone('triangle', 1800, 1400, 0.1, 0.25); } tone('sine', 80, 40, 0.4, 0.5, { sat: 2 }); }
    else if (id === 'aguja') { tone('sine', 900, 140, 0.2, 0.8, { rv: 0.4 }); noise(0.8, 'lowpass', 2000, 150, 0.3, { brown: true }); }
    else if (id === 'hiper') scramjet();
    else if (id === 'tele') tvLock();
  }
  function abilityEnd(id) {
    if (!ok()) return;
    if (id === 'aguja') tone('sine', 160, 860, 0.16, 0.5, { rv: 0.3 });
    else tone('square', 600, 300, 0.06, 0.12, { lp: 3000 });
  }
  function tacStart() {
    if (!ok()) return;
    seq([[1760, 0.06, 0], [1760, 0.06, 0.09], [2349, 0.1, 0.18]], 'square', 0.08);
    tone('sawtooth', 70, 40, 0.22, 1.6, { lp: 600 }); noise(1.2, 'bandpass', 200, 1800, 0.25, { atk: 0.2 });
    smp('glitch', { vol: 0.4, rate: 0.6 });
    for (let i = 0; i < 4; i++) tone('square', 980, 0, 0.07, 0.12, { delay: 0.35 + i * 0.26, lp: 4000 });
  }
  function tacRelease(id) {
    if (!ok()) return;
    smp(['hit1', 'hit2', 'hit3'], { vol: 0.9, rate: 0.5 }); noise(0.35, 'lowpass', 3000, 200, 0.5, { brown: true }); tone('sine', 90, 40, 0.3, 0.3);
    if (id === 'pem') { tone('sawtooth', 60, 960, 0.35, 1.4, { lp: 5000 }); noise(1.4, 'bandpass', 8000, 300, 0.5, { q: 0.6, rv: 0.5 }); smp('laser', { vol: 0.8, rate: 0.4 }); }
    else if (id === 'ecm') { for (let i = 0; i < 6; i++) noise(0.15, 'bandpass', rnd(4000, 7000), 1500, 0.15, { q: 6, delay: i * 0.09 }); }
    else if (id === 'drones') { for (let i = 0; i < 4; i++) tone('sawtooth', 400 + i * 60, 1000 + i * 60, 0.04, 0.9, { delay: i * 0.12, lp: 3000, pan: rnd(-0.6, 0.6) }); }
    else { for (let i = 0; i < 5; i++) noise(0.5, 'bandpass', 600, 3200, 0.25, { q: 1.2, delay: i * 0.07, pan: rnd(-0.5, 0.5) }); smp('laser', { vol: 0.4, rate: 0.5 }); }
  }
  function timeResume() { if (!ok()) return; tone('sine', 140, 740, 0.2, 0.5); noise(0.5, 'bandpass', 300, 5000, 0.3, { atk: 0.1 }); }

  // ---------------------------------------------------------------
  //  Bus de cinemática (limitador propio) y mezcla
  // ---------------------------------------------------------------
  let riserN = null;
  function cineBus() {
    if (cine) return cine;
    cine = ctx.createGain(); cine.gain.value = 1;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.2;
    cine.connect(lim).connect(ctx.destination);
    const s = ctx.createGain(); s.gain.value = 0.5; cine.connect(s).connect(rev);
    return cine;
  }
  function duck(level, at, rel) {            // baja el resto del juego y lo recupera después
    const g = master.gain, t = now();
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.55 * level, t + at);
    if (rel) g.setTargetAtTime(0.55, t + at + rel, 0.5);
  }

  // ---- Carga del misil antes de la ignición: subida del motor (más aguda que antes) ----
  function riserStop(fade = 0.04) {
    if (!riserN || !ctx) return;
    const t = now();
    riserN.out.gain.cancelScheduledValues(t); riserN.out.gain.setValueAtTime(riserN.out.gain.value, t); riserN.out.gain.linearRampToValueAtTime(0, t + fade);
    for (const n of riserN.src) try { n.stop(t + fade + 0.02); } catch (e) {}
    riserN = null;
    duck(1, 0.3);
  }
  function riser(dur) {
    if (!ok()) return;
    riserStop(0.01);
    const t = now(), end = t + dur, bus = cineBus();
    duck(0.3, dur * 0.8);
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(1.4, end - 0.14);
    out.gain.linearRampToValueAtTime(0.0001, end - 0.02);                    // vacío justo antes del golpe
    const am = ctx.createGain(); am.gain.value = 0.72;
    out.connect(am).connect(shaper(3)).connect(bus);
    const src = [];
    if (has('carga_misil')) {                                                 // sonido propio, ajustado a la duración
      const b = pick(...user.carga_misil), s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = clampN(b.duration / dur, 0.6, 1.8);
      s.connect(out); s.start(t); s.stop(end + 0.05); src.push(s);
    }
    const lfo = ctx.createOscillator(); lfo.frequency.setValueAtTime(7, t); lfo.frequency.exponentialRampToValueAtTime(60, end);
    const lg = ctx.createGain(); lg.gain.value = 0.28; lfo.connect(lg).connect(am.gain); lfo.start(t); lfo.stop(end + 0.05); src.push(lfo);
    for (const [f0, f1, q, v] of [[320, 9000, 2, 0.8], [1600, 16000, 5, 0.5]]) {
      const n = noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, end);
      const ng = ctx.createGain(); ng.gain.value = v; n.connect(bp).connect(ng).connect(out); n.start(t); n.stop(end + 0.05); src.push(n);
    }
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 9;
    lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(12000, end); lp.connect(out);
    // Tonos de la carga: una octava y media por encima de la versión anterior, con un silbido agudo de turbina
    for (const [f0, f1, v, ty, dest] of [[130, 1500, 0.26, 'sawtooth', lp], [131.6, 1520, 0.26, 'sawtooth', lp], [260, 3000, 0.14, 'sawtooth', lp],
      [300, 6000, 0.08, 'square', lp], [1100, 7200, 0.05, 'sine', out], [45, 160, 0.8, 'sine', out], [90, 330, 0.3, 'triangle', out]]) {
      const o = ctx.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, end);
      const g = ctx.createGain(); g.gain.value = v; o.connect(g).connect(dest); o.start(t); o.stop(end + 0.05); src.push(o);
    }
    const sk = noiseSrc(), sf = ctx.createBiquadFilter(); sf.type = 'highpass';
    sf.frequency.setValueAtTime(1500, end - 0.45); sf.frequency.exponentialRampToValueAtTime(12000, end - 0.03);
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.0001, t); sg.gain.setValueAtTime(0.0001, end - 0.45); sg.gain.exponentialRampToValueAtTime(0.9, end - 0.05); sg.gain.linearRampToValueAtTime(0, end - 0.02);
    sk.connect(sf).connect(sg).connect(bus); sk.start(t); sk.stop(end + 0.05); src.push(sk);
    riserN = { out, src };
  }
  // ---- Armado de la ojiva nuclear (mantener E): riser grave y amenazador que se corta en seco al soltar ----
  let nukeN = null;
  function nukeChargeStop(fade = 0.1) {
    if (!nukeN || !ctx) return;
    const t = now(), g = nukeN.out.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + fade);
    for (const n of nukeN.src) try { n.stop(t + fade + 0.03); } catch (e) {}
    nukeN = null; duck(1, 0.25);
  }
  function nukeCharge(dur = 5) {
    if (!ok()) return;
    nukeChargeStop(0.01);
    const t = now(), end = t + dur, bus = cineBus(), src = [];
    duck(0.22, dur * 0.7);
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.5, t + 0.4);
    out.gain.exponentialRampToValueAtTime(1.5, end - 0.12); out.gain.linearRampToValueAtTime(0.0001, end - 0.01);   // vacío antes del destello
    const sat = shaper(2.5); out.connect(sat).connect(bus);
    const osc = (ty, f0, f1, v, dest, curve) => {
      const o = ctx.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t);
      if (curve) o.frequency.exponentialRampToValueAtTime(f1, end); else o.frequency.linearRampToValueAtTime(f1, end);
      const g = ctx.createGain(); g.gain.value = v; o.connect(g).connect(dest); o.start(t); o.stop(end + 0.05); src.push(o); return g;
    };
    // Cuerpo grave: sub que sube y sierras desafinadas tras un filtro que se abre
    osc('sine', 28, 70, 0.9, out, true); osc('sine', 56, 140, 0.25, out, true);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 7; lp.frequency.setValueAtTime(140, t); lp.frequency.exponentialRampToValueAtTime(5000, end); lp.connect(out);
    for (const d of [0, 0.7, -0.6]) osc('sawtooth', 55 + d, 330 + d * 4, 0.16, lp, true);
    // Trémolo que acelera (pulso de la carga)
    const am = ctx.createGain(); am.gain.value = 0.6; lp.disconnect(); lp.connect(am).connect(out);
    const lfo = ctx.createOscillator(); lfo.frequency.setValueAtTime(2, t); lfo.frequency.exponentialRampToValueAtTime(28, end);
    const lg = ctx.createGain(); lg.gain.value = 0.4; lfo.connect(lg).connect(am.gain); lfo.start(t); lfo.stop(end + 0.05); src.push(lfo);
    // Silbido de condensadores cargando y aire que sube
    osc('sine', 380, 6200, 0.05, out, true);
    const n = noiseSrc(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(250, t); bp.frequency.exponentialRampToValueAtTime(7000, end);
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.15, t); ng.gain.linearRampToValueAtTime(0.7, end); n.connect(bp).connect(ng).connect(out); n.start(t); n.stop(end + 0.05); src.push(n);
    // Alarma de dos tonos y contador Geiger que se aceleran
    for (let tt = 0, i = 0; tt < dur - 0.15; i++) {
      const k = tt / dur, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square';
      o.frequency.value = i % 2 ? 880 : 660; g.gain.setValueAtTime(0.0001, t + tt); g.gain.linearRampToValueAtTime(0.05 + 0.05 * k, t + tt + 0.01);
      const len = lerpN(0.32, 0.06, k); g.gain.setValueAtTime(0.05 + 0.05 * k, t + tt + len * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + tt + len);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 4000;
      o.connect(f).connect(g).connect(bus); o.start(t + tt); o.stop(t + tt + len + 0.02); src.push(o);
      tt += len * 1.05;
    }
    for (let tt = 0.05; tt < dur - 0.1;) {
      const k = tt / dur, b = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      b.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 3000; g.gain.value = rnd(0.15, 0.35);
      b.connect(f).connect(g).connect(bus); b.start(t + tt, rnd(0, 1), 0.004); src.push(b);
      tt += rnd(0.3, 1.2) * lerpN(0.25, 0.015, Math.sqrt(k));
    }
    // Más tensión: aviso maestro, sirena de alerta nuclear, cuenta atrás segundo a segundo y latido que se acelera
    const at = (ty, f0, f1, v, st, len, dest = bus, lpf = 3000) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = ty; f.type = 'lowpass'; f.frequency.value = lpf;
      o.frequency.setValueAtTime(f0, t + st); o.frequency.exponentialRampToValueAtTime(f1, t + st + len * 0.85);
      g.gain.setValueAtTime(0.0001, t + st); g.gain.exponentialRampToValueAtTime(v, t + st + Math.min(0.04, len * 0.2)); g.gain.setValueAtTime(v, t + st + len * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + st + len);
      o.connect(f).connect(g).connect(dest); o.start(t + st); o.stop(t + st + len + 0.03); src.push(o);
    };
    for (const st of [0, 0.12, 0.24]) at('sine', 1200, 1200, 0.1, st, 0.08, bus, 9000);
    for (let st = 0.5; st < dur - 0.25; st += lerpN(0.5, 0.11, st / dur)) at('sine', 2000, 2000, 0.05 + 0.05 * st / dur, st, 0.045, bus, 9000);   // pitidos cada vez más seguidos
    for (let i = 0; i < Math.floor(dur); i++) {                                         // 5, 4, 3, 2, 1…
      const st = i + 0.02, hi = i >= dur - 3;
      at('sine', hi ? 1760 : 1320, hi ? 1760 : 1320, 0.12, st, hi ? 0.12 : 0.08, bus, 9000);
      if (hi) at('sine', 1760, 1760, 0.12, st + 0.15, 0.08, bus, 9000);
    }
    for (let st = 0.2; st < dur - 0.2;) {                                                // latido: dos golpes graves
      const k = st / dur;
      at('sine', 70, 38, 0.45 + 0.3 * k, st, 0.16, out); at('sine', 64, 36, 0.32 + 0.25 * k, st + 0.2 - 0.08 * k, 0.14, out);
      st += lerpN(0.95, 0.36, k);
    }
    nukeN = { out, src };
  }
  const lerpN = (a, b, k) => a + (b - a) * k;
  function spool(k) { tone('square', 900 + k * k * 4600, 0, 0.09 + k * 0.11, 0.03 + (1 - k) * 0.03, { atk: 0.002, lp: 9000 }); }
  function spoolWhine(dur) { riser(dur); }

  // ---- Ignición del misil ----
  function ignition() {
    if (riserN) { for (const n of riserN.src) try { n.stop(); } catch (e) {} riserN = null; }
    if (!ok()) return;
    const bus = cineBus();
    duck(0.35, 0.01, 1.6);
    if (!usr('ignicion', { vol: 1.3, bus })) {
      smp('boom1', { vol: 1.4, rate: 0.42, bus }); smp('low1', { vol: 1.4, rate: 0.55, bus }); smp('boom3', { vol: 1.0, rate: 0.7, delay: 0.03, bus });
      smp('boom2', { vol: 0.9, rate: 0.5, delay: 0.08, bus }); smp('boom1', { vol: 0.5, rate: 0.33, delay: 0.22, bus });
    }
    tone('sine', 150, 24, 1.8, 1.8, { sat: 6, bus, glide: 0.7 }); tone('sine', 75, 20, 1.2, 2.4, { sat: 6, bus, glide: 0.7 });
    noise(0.18, 'highpass', 6000, 2000, 1.4, { q: 0.7, bus });             // chasquido inicial
    noise(0.9, 'bandpass', 5000, 400, 1.0, { q: 0.8, bus });               // desgarro
    noise(3.6, 'lowpass', 2600, 60, 1.3, { q: 0.9, bus, brown: true });    // estruendo que se aleja
    noise(2.8, 'lowpass', 180, 3800, 0.9, { q: 1.4, delay: 0.1, bus });    // rugido del motor que crece
    for (let i = 0; i < 14; i++) noise(0.05, 'highpass', rnd(3000, 7000), 1500, rnd(0.35, 0.75), { delay: rnd(0.15, 1.45), bus, pan: rnd(-0.5, 0.5) });   // crepitar
    tone('sawtooth', 46, 76, 0.38, 1.8, { bus, lp: 800 }); tone('square', 110, 330, 0.12, 0.9, { bus, lp: 2000 });
  }

  // ---------------------------------------------------------------
  //  Intro del logo
  // ---------------------------------------------------------------
  let introN = [];
  function logoIn() {
    if (!ok()) return;
    const o = (x) => Object.assign({ bus: cineBus(), track: introN }, x);
    smp('low1', o({ vol: 0.9, rate: 0.5 })); smp('hit2', o({ vol: 0.55, rate: 0.32 })); smp('hit1', o({ vol: 0.3, rate: 0.6, delay: 0.02 }));
    tone('sine', 62, 38, 0.6, 2.6, o({ sat: 2 }));
    tone('triangle', 196, 190, 0.05, 2.2, o()); tone('triangle', 293, 288, 0.035, 2.2, o());
    noise(1.4, 'bandpass', 3000, 600, 0.12, o({ q: 2 }));
  }
  function missileIn(dur) {
    if (!ok()) return;
    const t = now(), end = t + dur, bus = cineBus();
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(1.1, end - 0.06); out.gain.linearRampToValueAtTime(0.0001, end - 0.01);
    out.connect(bus);
    let pan = null;
    if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); pan.pan.setValueAtTime(-0.9, t); pan.pan.linearRampToValueAtTime(0, end); pan.connect(out); }
    const dst = pan || out;
    if (has('intro_misil')) {
      const b = pick(...user.intro_misil), s = ctx.createBufferSource(); s.buffer = b; s.connect(dst); s.start(t); s.stop(end); introN.push(s);
    } else {
      for (const [ty, f0, f1, q, v] of [['bandpass', 350, 2600, 0.8, 1.0], ['lowpass', 220, 1400, 1, 0.9], ['highpass', 3000, 7000, 0.7, 0.18]]) {
        const n = noiseSrc(), f = ctx.createBiquadFilter(); f.type = ty; f.Q.value = q;
        f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, end);
        const g = ctx.createGain(); g.gain.value = v; n.connect(f).connect(g).connect(dst); n.start(t); n.stop(end + 0.05); introN.push(n);
      }
      const cr = noiseSrc(), cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 900; cf.Q.value = 1.2;
      const am = ctx.createGain(); am.gain.value = 0.4; const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.setValueAtTime(18, t); lfo.frequency.exponentialRampToValueAtTime(70, end);
      const lg = ctx.createGain(); lg.gain.value = 0.35; lfo.connect(lg).connect(am.gain); cr.connect(cf).connect(am).connect(dst);
      cr.start(t); lfo.start(t); cr.stop(end + 0.05); lfo.stop(end + 0.05); introN.push(cr, lfo);
      for (const [ty, f0, f1, v] of [['sawtooth', 140, 420, 0.08], ['sine', 1800, 3400, 0.03]]) {
        const o = ctx.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, end);
        const g = ctx.createGain(); g.gain.value = v; o.connect(g).connect(dst); o.start(t); o.stop(end + 0.05); introN.push(o);
      }
    }
    duck(0.4, dur);
  }
  function logoBoom() {
    if (!ok()) return;
    duck(0.25, 0.01, 3);
    const o = (x) => Object.assign({ bus: cineBus(), track: introN }, x);
    noise(0.12, 'highpass', 9000, 3000, 1.5, o({ q: 0.7 }));
    if (!usr('intro_explosion', o({ vol: 1.4 })) && !usr('explosion_grande', o({ vol: 1.4 }))) {
      smp('boom3', o({ vol: 1.5, rate: 0.62 })); smp('boom1', o({ vol: 1.3, rate: 0.48, delay: 0.015 })); smp('boom2', o({ vol: 1.0, rate: 0.7, delay: 0.03 }));
      smp('low1', o({ vol: 1.5, rate: 0.45 })); smp('low2', o({ vol: 1.2, rate: 0.38, delay: 0.08 }));
    }
    tone('sine', 110, 22, 2.0, 2.2, o({ sat: 5, glide: 0.8 })); tone('sine', 55, 18, 1.4, 3.2, o({ sat: 3, delay: 0.02, glide: 0.8 }));
    noise(1.0, 'bandpass', 4200, 300, 1.2, o({ q: 0.7 }));
    noise(5.5, 'lowpass', 1800, 35, 1.4, o({ q: 0.8, brown: true }));
    noise(3.5, 'bandpass', 500, 120, 0.6, o({ q: 0.6, delay: 0.15, atk: 0.3 }));
    smp('boom1', o({ vol: 0.55, rate: 0.36, delay: 0.42, lp: 700, pan: -0.6 })); smp('boom2', o({ vol: 0.4, rate: 0.33, delay: 0.75, lp: 500, pan: 0.6 }));
    for (let i = 0; i < 16; i++) smp(['hit1', 'hit2', 'hit3'], o({ vol: rnd(0.12, 0.34), rate: rnd(0.9, 2), delay: rnd(0.35, 2.55), pan: rnd(-0.8, 0.8) }));
    for (let i = 0; i < 40; i++) noise(rnd(0.03, 0.08), 'highpass', rnd(2500, 7000), 1200, rnd(0.15, 0.5), o({ delay: rnd(0.2, 3.6) }));
    tone('sine', 3600, 3550, 0.012, 3.5, o({ delay: 0.3 }));
  }
  function introStop() {
    if (!ctx) return;
    const t = now();
    for (const n of introN) try { n.stop(t + 0.05); } catch (e) {}
    introN = [];
    duck(1, 0.2);
  }

  function toggleMute() {
    muted = !muted;
    if (ctx) { setGun(0); setStatic(0); setWind(0); setEngine(0, false); setDrone(-1); }
    return muted;
  }

  return { init, setEngine, setDrone, setTV, lockOn, samLaunch, fighterAlert, ftrWarn, gunsAlert, flakWarn, detected, bulletSnap, passBy, nukeCount, klaxon, impactApproach, shipBoom, nukeCharge, nukeChargeStop, setWind, setGun, setStatic, beep, explosion, hit, shield, flare, launchFar, splash, ui, tick, select, confirm, error,
    open, toggle, glitch, drop, radio, siren, jet, rumble, thunder, nuke, lockTone, warn, toggleMute, ignition, press, clunk, split, boot, armed, armTone,
    caution, mfd, data, statTick, seeker, altWarn, fuelWarn, hpWarn, glitchChirp, handoff, boostOn, ability, abilityEnd,
    coin, buy, stamp, servo, tacStart, tacRelease, timeResume, whoosh, camSwitch, whistle, jetSpool, afterburner, scramjet, tvLock, warp, spool, spoolWhine,
    feedCut, riser, riserStop, logoIn, missileIn, logoBoom, introStop, countPip, masterCaution, sysCheck, release, vCall, gearChime, radarPing, iff,
    get running() { return !!ctx && ctx.state === 'running'; },
    get muted() { return muted; }, get live() { return !!ctx && ctx.state === 'running' && !muted; },
    get userSlots() { return Object.fromEntries(Object.entries(user).map(([k, v]) => [k, v.length])); } };
})();
