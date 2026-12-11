// =====================================================================
//  MISIL RETRO — Audio: muestras CC0 de Kenney (js/sounds.js) + síntesis WebAudio
// =====================================================================
const Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null;
  let engine = null, gun = null, stat = null, wind = null;
  let muted = false;

  function makeNoise() {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function noiseSrc() {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf; s.loop = true;
    s.loopStart = Math.random(); s.loopEnd = 1.9;
    return s;
  }

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    // Compresor suave para que las explosiones no saturen
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = makeNoise();
    loadSamples();

    // --- Motor del misil: ruido grave filtrado + zumbido ---
    {
      const n = noiseSrc();
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 2;
      const g = ctx.createGain(); g.gain.value = 0;
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 55;
      const og = ctx.createGain(); og.gain.value = 0.0;
      const olp = ctx.createBiquadFilter(); olp.type = 'lowpass'; olp.frequency.value = 300;
      n.connect(lp).connect(g).connect(master);
      osc.connect(olp).connect(og).connect(master);
      n.start(); osc.start();
      engine = { lp, g, osc, og };
    }
    // --- Viento (sensación de velocidad) ---
    {
      const n = noiseSrc();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.7;
      const g = ctx.createGain(); g.gain.value = 0;
      n.connect(bp).connect(g).connect(master); n.start();
      wind = { bp, g };
    }
    // --- CIWS: ráfaga continua (ruido modulado a ~45 Hz) ---
    {
      const n = noiseSrc();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.9;
      const am = ctx.createGain(); am.gain.value = 0;
      const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 45;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.5;
      const g = ctx.createGain(); g.gain.value = 0;
      lfo.connect(lfoG).connect(am.gain);
      n.connect(bp).connect(am).connect(g).connect(master);
      am.gain.value = 0.5;
      n.start(); lfo.start();
      gun = { g };
    }
    // --- Estática (señal perdida) ---
    {
      const n = noiseSrc();
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 800;
      const g = ctx.createGain(); g.gain.value = 0;
      n.connect(hp).connect(g).connect(master); n.start();
      stat = { g };
    }
  }

  // --- Muestras (Kenney, CC0). Van en base64 para que funcionen también desde file:// ---
  const buf = {};
  function loadSamples() {
    const data = window.SFX_DATA;
    if (!data) return;
    for (const [k, b64] of Object.entries(data)) {
      try {
        const bin = atob(b64), arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        ctx.decodeAudioData(arr.buffer).then((b) => { buf[k] = b; }, () => {});
      } catch (e) {}
    }
  }
  // Reproduce una muestra; devuelve false si no está cargada (se usa la síntesis de reserva)
  function play(name, vol = 1, rate = 1, delay = 0, lp = 0) {
    if (!ok() || !buf[name]) return false;
    const t = now() + delay;
    const s = ctx.createBufferSource(); s.buffer = buf[name]; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = vol;
    let node = s;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f; }
    node.connect(g).connect(master); s.start(t);
    return true;
  }
  const pick = (...names) => names[Math.floor(Math.random() * names.length)];

  const now = () => ctx.currentTime;
  const ok = () => ctx && !muted;

  function setEngine(level, boost) {
    if (!ctx) return;
    const t = now();
    const on = ok() ? 1 : 0;
    engine.g.gain.setTargetAtTime(on * level * (boost ? 0.55 : 0.38), t, 0.08);
    engine.lp.frequency.setTargetAtTime(boost ? 1100 : 600, t, 0.15);
    engine.og.gain.setTargetAtTime(on * level * 0.07, t, 0.1);
    engine.osc.frequency.setTargetAtTime(boost ? 82 : 58, t, 0.2);
  }
  function setWind(v) {
    if (!ctx) return;
    wind.g.gain.setTargetAtTime(ok() ? v * 0.12 : 0, now(), 0.1);
    wind.bp.frequency.setTargetAtTime(900 + v * 1200, now(), 0.1);
  }
  function setGun(v) {
    if (!ctx) return;
    gun.g.gain.setTargetAtTime(ok() ? Math.min(1, v) * 0.6 : 0, now(), 0.03);
  }
  function setStatic(v) {
    if (!ctx) return;
    stat.g.gain.setTargetAtTime(ok() ? v * 0.35 : 0, now(), 0.05);
  }

  function beep(freq, dur = 0.08, type = 'square', vol = 0.12, slide = 0) {
    if (!ok()) return;
    const t = now();
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }

  function burst(dur, f0, f1, vol, type = 'lowpass', q = 1) {
    if (!ok()) return;
    const t = now();
    const n = noiseSrc();
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(master);
    n.start(t); n.stop(t + dur + 0.05);
  }

  function explosion(size = 1, dist = 0) {
    const att = 1 / (1 + dist / 600);
    const lp = dist > 900 ? 1800 : 0;                     // de lejos, más sordo
    const s = size > 1.8 ? play('boom3', 1.1 * att, 0.75, 0, lp) : play(pick('boom1', 'boom2'), 0.95 * att * Math.min(1.3, size), 1.15 - size * 0.12 + Math.random() * 0.1, 0, lp);
    if (size > 1.2) play(pick('low1', 'low2'), 0.9 * att, 0.8);
    burst(0.6 + size * 1.2, 2200, 60, (s ? 0.45 : 0.9) * att * Math.min(1.4, size));
    if (!s) burst(0.25, 5000, 400, 0.4 * att);
    if (size > 1.2 && ok()) beep(48, 1.2, 'sine', 0.6 * att, -20);
  }
  function hit() { if (!play(pick('hit1', 'hit2', 'hit3'), 0.55, 0.9 + Math.random() * 0.3)) burst(0.12, 4000, 600, 0.5, 'bandpass', 1.5); beep(160, 0.08, 'square', 0.08, -90); }
  let lastShield = 0;
  function shield() { if (ctx && now() - lastShield < 0.12) return; if (ctx) lastShield = now(); if (!play(pick('shield1', 'shield2'), 0.5, 1.2 + Math.random() * 0.2)) beep(1500, 0.06, 'triangle', 0.09, -700); }
  function flare() { burst(0.45, 600, 3500, 0.35, 'bandpass', 2); }
  function launchFar(dist) { burst(1.4, 300, 1500, 0.35 / (1 + dist / 1500), 'bandpass', 1.2); }
  function splash() { burst(0.9, 3000, 200, 0.6, 'lowpass', 0.8); }
  function ui() { if (!play('click', 0.6)) beep(880, 0.05, 'square', 0.08); }
  function tick(r = 1) { if (!play('tick', 0.35, r)) beep(1800 * r, 0.02, 'square', 0.03); }
  function select() { if (!play('select', 0.6)) beep(1100, 0.06, 'square', 0.08, 300); }
  function confirm() { if (!play('confirm', 0.7)) { beep(660, 0.08, 'square', 0.1); setTimeout(() => beep(990, 0.12, 'square', 0.1), 80); } }
  function error() { if (!play('error', 0.6)) beep(170, 0.14, 'square', 0.08); }
  function open() { if (!play('open', 0.5)) beep(500, 0.1, 'triangle', 0.08, 400); }
  function toggle() { if (!play('toggle', 0.6)) beep(700, 0.04, 'square', 0.08); }
  function glitch() { if (!play('glitch', 0.6)) burst(0.2, 6000, 800, 0.2, 'bandpass', 3); }
  function drop() { if (!play('drop', 0.7, 0.8)) beep(300, 0.15, 'sine', 0.15, -200); burst(0.25, 1200, 100, 0.2); }
  // Radio del apoyo aéreo: estática + dos pitidos
  function radio() { burst(0.35, 3000, 1500, 0.18, 'bandpass', 4); setTimeout(() => { beep(1250, 0.06, 'square', 0.07); setTimeout(() => beep(1250, 0.06, 'square', 0.07), 110); }, 250); play('bong', 0.35, 1.3, 0.5); }
  function siren() { if (!ok()) return; for (let i = 0; i < 4; i++) setTimeout(() => { beep(520, 0.45, 'sawtooth', 0.07, 380); }, i * 520); }
  function jet(dist = 100) { const a = 1 / (1 + dist / 150); burst(1.1, 300, 2600, 0.5 * a, 'bandpass', 0.8); burst(1.3, 2600, 250, 0.35 * a, 'bandpass', 0.8); }
  function rumble(dist = 2000) { const a = 1 / (1 + dist / 3000); play('low1', 1.2 * a, 0.5); burst(3.5, 400, 40, 0.9 * a); }
  function thunder(delay = 0.5) { if (!ok()) return; setTimeout(() => { play('low2', 0.6, 0.45, 0, 900); burst(2.6, 900, 50, 0.45); }, delay * 1000); }
  // Detonación nuclear: muestras ralentizadas y un retumbo largo
  function nuke(dist = 0) {
    if (!ok()) return;
    const a = 1 / (1 + dist / 4000);
    play('boom3', 1.2 * a, 0.45); play('low1', 1.4 * a, 0.4, 0.05); play('low2', 1.2 * a, 0.35, 0.4);
    burst(7, 1800, 30, 1.0 * a); beep(36, 5, 'sine', 0.8 * a, -12);
    burst(0.4, 8000, 2000, 0.5 * a, 'highpass', 0.7);
  }
  function lockTone() { beep(1320, 0.05, 'square', 0.06); }
  function warn() { beep(980, 0.07, 'square', 0.13); }

  // Arranque del motor: RISER potente y luego el BOOM. Va por un bus propio («cine») con limitador, sin el
  // compresor suave del resto, y mientras suena se atenúa todo lo demás para que destaque.
  let riserN = null, cine = null;
  function cineBus() {
    if (cine) return cine;
    cine = ctx.createGain(); cine.gain.value = 1;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.2;
    cine.connect(lim).connect(ctx.destination);
    return cine;
  }
  function duck(level, at, rel) {            // baja el resto del juego y lo recupera después
    const g = master.gain, t = now();
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.55 * level, t + at);
    if (rel) g.setTargetAtTime(0.55, t + at + rel, 0.5);
  }
  function shaper(k) { const s = ctx.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) cv[i] = Math.tanh((i / 511.5 - 1) * k); s.curve = cv; return s; }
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
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(1.5, end - 0.14);
    out.gain.linearRampToValueAtTime(0.0001, end - 0.02);                    // vacío justo antes del golpe
    const am = ctx.createGain(); am.gain.value = 0.72;
    out.connect(am).connect(shaper(3)).connect(bus);
    const src = [];
    const lfo = ctx.createOscillator(); lfo.frequency.setValueAtTime(5, t); lfo.frequency.exponentialRampToValueAtTime(46, end);
    const lg = ctx.createGain(); lg.gain.value = 0.28; lfo.connect(lg).connect(am.gain); lfo.start(t); lfo.stop(end + 0.05); src.push(lfo);
    // dos barridos de ruido (grave y agudo) que suben
    for (const [f0, f1, q, v] of [[160, 6000, 2, 0.9], [900, 14000, 5, 0.5]]) {
      const n = noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, end);
      const ng = ctx.createGain(); ng.gain.value = v; n.connect(bp).connect(ng).connect(out); n.start(t); n.stop(end + 0.05); src.push(n);
    }
    // turbina: sierras desafinadas con filtro resonante que se abre, cuadrada y subgrave
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 9;
    lp.frequency.setValueAtTime(220, t); lp.frequency.exponentialRampToValueAtTime(8000, end); lp.connect(out);
    for (const [f0, f1, v, ty, dest] of [[48, 600, 0.3, 'sawtooth', lp], [48.7, 609, 0.3, 'sawtooth', lp], [96, 1220, 0.16, 'sawtooth', lp],
      [110, 2400, 0.1, 'square', lp], [30, 120, 0.9, 'sine', out], [60, 240, 0.35, 'triangle', out]]) {
      const o = ctx.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, end);
      const g = ctx.createGain(); g.gain.value = v; o.connect(g).connect(dest); o.start(t); o.stop(end + 0.05); src.push(o);
    }
    // aspiración final: ruido que se cierra de golpe (el «inhalar» antes del estallido)
    const sk = noiseSrc(), sf = ctx.createBiquadFilter(); sf.type = 'highpass';
    sf.frequency.setValueAtTime(800, end - 0.45); sf.frequency.exponentialRampToValueAtTime(9000, end - 0.03);
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.0001, t); sg.gain.setValueAtTime(0.0001, end - 0.45); sg.gain.exponentialRampToValueAtTime(0.9, end - 0.05); sg.gain.linearRampToValueAtTime(0, end - 0.02);
    sk.connect(sf).connect(sg).connect(bus); sk.start(t); sk.stop(end + 0.05); src.push(sk);
    riserN = { out, src };
  }
  // Ignición: BOOM. Subgrave distorsionado que cae, capas de explosión graves, chasquido, crepitar de cohete y cola larga
  function ignition() {
    if (riserN) { for (const n of riserN.src) try { n.stop(); } catch (e) {} riserN = null; }
    if (!ok()) return;
    const t = now(), bus = cineBus();
    duck(0.35, 0.01, 1.6);
    const layer = (name, vol, rate, delay = 0) => {
      if (!buf[name]) return;
      const s = ctx.createBufferSource(); s.buffer = buf[name]; s.playbackRate.value = rate;
      const g = ctx.createGain(); g.gain.value = vol; s.connect(g).connect(bus); s.start(t + delay);
    };
    layer('boom1', 1.4, 0.42); layer('low1', 1.4, 0.55); layer('boom3', 1.0, 0.7, 0.03); layer('boom2', 0.9, 0.5, 0.08); layer('boom1', 0.5, 0.33, 0.22);
    // golpe de subgrave (kick de 140 → 24 Hz) saturado
    for (const [f0, f1, v, d] of [[150, 24, 1.8, 1.8], [75, 20, 1.2, 2.4]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d * 0.7);
      const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(shaper(6)).connect(g).connect(bus); o.start(t); o.stop(t + d + 0.05);
    }
    const nb = (dur, type, f0, f1, v, q = 1, d = 0) => {
      const n = noiseSrc(), f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t + d); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(0.0001, t + d + dur);
      n.connect(f).connect(g).connect(bus); n.start(t + d); n.stop(t + d + dur + 0.05);
    };
    nb(0.18, 'highpass', 6000, 2000, 1.4, 0.7);            // chasquido inicial
    nb(0.9, 'bandpass', 5000, 400, 1.0, 0.8);              // desgarro
    nb(3.6, 'lowpass', 2600, 60, 1.3, 0.9);                // estruendo que se aleja
    nb(2.8, 'lowpass', 180, 3800, 0.9, 1.4, 0.1);          // rugido del motor que crece
    for (let i = 0; i < 14; i++) nb(0.05, 'highpass', 3000 + Math.random() * 4000, 1500, 0.35 + Math.random() * 0.4, 1, 0.15 + Math.random() * 1.3);   // crepitar
    beep(46, 1.8, 'sawtooth', 0.38, 30); beep(110, 0.9, 'square', 0.12, 220);
  }
  // Cabina: pulsador de lanzamiento, suelta del soporte y pernos explosivos de la carcasa
  // ---- Pitidos de cabina y de aviónica ----
  function seq(list, type = 'square', vol = 0.06) { if (!ok()) return; for (const [f, d, at, sl = 0] of list) setTimeout(() => beep(f, d, type, vol, sl), at * 1000); }
  function boot() { seq([[880, 0.05, 0], [1320, 0.05, 0.09], [1760, 0.08, 0.18], [2640, 0.04, 0.32]], 'square', 0.055); }
  function armed() { seq([[1000, 0.07, 0], [1500, 0.07, 0.1], [1000, 0.07, 0.2], [1500, 0.12, 0.3]], 'square', 0.07); }
  function armTone() { beep(1650, 0.045, 'square', 0.045); }
  // Al decidirte a pulsar: pitido rápido y agudo, clic y tono de lanzamiento ascendente
  function press() {
    play('click', 0.9, 0.7);
    seq([[2900, 0.03, 0], [2900, 0.03, 0.05], [3400, 0.06, 0.1]], 'square', 0.085);
    seq([[1200, 0.35, 0.2, 900]], 'sawtooth', 0.045);
    if (ok()) beep(140, 0.12, 'square', 0.12, -60);
  }
  function caution() { seq([[740, 0.14, 0], [587, 0.2, 0.16], [740, 0.14, 0.5], [587, 0.2, 0.66]], 'triangle', 0.11); }
  function mfd() { beep(3200, 0.015, 'square', 0.03); }
  function data(n = 5, vol = 0.025) { if (!ok()) return; for (let i = 0; i < n; i++) setTimeout(() => beep(1600 + Math.random() * 2200, 0.018, 'square', vol), i * 28 + Math.random() * 10); }
  function statTick(i) { seq([[900 + i * 180, 0.04, 0], [1800 + i * 180, 0.025, 0.04]], 'square', 0.05); }
  function seeker(r) { beep(1400 + r * 1100, 0.035, 'sine', 0.05 + r * 0.04); }
  function altWarn() { seq([[420, 0.09, 0], [420, 0.09, 0.13]], 'square', 0.07); }
  function fuelWarn() { seq([[660, 0.1, 0], [440, 0.14, 0.12]], 'triangle', 0.08); }
  function hpWarn() { beep(880, 0.16, 'sawtooth', 0.05, -200); }
  function glitchChirp() { burst(0.12, 5000, 1500, 0.08, 'bandpass', 5); data(4, 0.02); }
  function handoff() { seq([[1200, 0.05, 0], [1200, 0.05, 0.08], [1800, 0.12, 0.16]], 'square', 0.07); }
  function boostOn() { seq([[1500, 0.03, 0], [2200, 0.04, 0.04]], 'square', 0.045); }
  function clunk() { play(pick('hit1', 'hit2', 'hit3'), 0.85, 0.45); burst(0.3, 900, 80, 0.6); if (ok()) beep(90, 0.2, 'sine', 0.3, -40); }
  function split() {
    play('boom2', 0.7, 0.42, 0, 1400); play('glitch', 0.2, 0.4);
    burst(1.8, 2400, 120, 0.5, 'lowpass', 1);
    for (let i = 0; i < 4; i++) play(pick('hit1', 'hit2', 'hit3'), 0.35, 0.32 + Math.random() * 0.12, i * 0.06);
  }
  // Sonidos de habilidades especiales
  function ability(id) {
    if (!ok()) return;
    if (id === 'lanza') { burst(0.9, 400, 4500, 0.6, 'bandpass', 1.5); beep(220, 0.5, 'sawtooth', 0.15, 660); play('laser', 0.5, 0.6); }
    else if (id === 'espectro') { play('glitch', 0.6, 0.7); beep(1400, 0.6, 'sine', 0.16, -1200); setTimeout(() => beep(900, 0.4, 'sine', 0.1, -700), 120); }
    else if (id === 'martillo') { if (!play('shield2', 0.8, 0.8)) { beep(110, 0.35, 'square', 0.2, 60); beep(1800, 0.25, 'triangle', 0.1, -400); } }
    else if (id === 'aguja') { beep(900, 0.8, 'sine', 0.2, -760); burst(0.8, 2000, 150, 0.3); }
    else if (id === 'hiper') scramjet();
    else if (id === 'tele') tvLock();
  }
  function abilityEnd(id) {
    if (!ok()) return;
    if (id === 'aguja') beep(160, 0.5, 'sine', 0.16, 700);
    else beep(600, 0.12, 'square', 0.06, -300);
  }
  // ---- Créditos, tienda y módulos tácticos ----
  function coin() { seq([[1568, 0.05, 0], [2093, 0.09, 0.06]], 'square', 0.045); }
  function buy() {
    play('confirm', 0.8, 0.9);
    seq([[523, 0.07, 0], [659, 0.07, 0.07], [784, 0.07, 0.14], [1047, 0.18, 0.21]], 'square', 0.07);
    seq([[2093, 0.03, 0.3], [2637, 0.03, 0.36], [3136, 0.05, 0.42]], 'square', 0.04);
    burst(0.4, 6000, 2500, 0.12, 'bandpass', 3);
  }
  function stamp() { play(pick('hit1', 'hit2'), 0.9, 0.6); burst(0.18, 1400, 90, 0.5); }
  function servo() { if (!ok()) return; beep(180, 0.55, 'sawtooth', 0.06, 160); beep(360, 0.55, 'square', 0.025, 320); burst(0.6, 600, 2400, 0.12, 'bandpass', 3); }
  function tacStart() {
    if (!ok()) return;
    seq([[1760, 0.06, 0], [1760, 0.06, 0.09], [2349, 0.1, 0.18]], 'square', 0.08);
    beep(70, 1.6, 'sawtooth', 0.22, -30); burst(1.2, 200, 1800, 0.25, 'bandpass', 1);
    play('glitch', 0.4, 0.6);
    for (let i = 0; i < 4; i++) setTimeout(() => beep(980, 0.12, 'square', 0.07), 350 + i * 260);
  }
  function tacRelease(id) {
    if (!ok()) return;
    play(pick('hit1', 'hit2', 'hit3'), 0.9, 0.5); burst(0.35, 3000, 200, 0.5);
    if (id === 'pem') { beep(60, 1.4, 'sawtooth', 0.35, 900); burst(1.4, 8000, 300, 0.5, 'bandpass', 0.6); play('laser', 0.8, 0.4); }
    else if (id === 'ecm') { for (let i = 0; i < 6; i++) setTimeout(() => burst(0.15, 4000 + Math.random() * 3000, 1500, 0.15, 'bandpass', 6), i * 90); }
    else if (id === 'drones') { for (let i = 0; i < 4; i++) setTimeout(() => beep(400 + i * 60, 0.9, 'sawtooth', 0.04, 600), i * 120); }
    else { for (let i = 0; i < 5; i++) setTimeout(() => burst(0.5, 600, 3200, 0.25, 'bandpass', 1.2), i * 70); play('laser', 0.4, 0.5); }
  }
  function timeResume() { if (!ok()) return; beep(140, 0.5, 'sine', 0.2, 600); burst(0.5, 300, 5000, 0.3, 'bandpass', 1); }
  function whoosh() { burst(0.5, 300, 3500, 0.35, 'bandpass', 1.4); }
  // Corte a la cámara del buscador: estática digital, chasquido y pitidos de sincronización
  function feedCut() {
    if (!ok()) return;
    glitch(); burst(0.4, 9000, 1500, 0.32, 'highpass', 0.7); burst(0.12, 300, 2000, 0.35, 'bandpass', 4);
    beep(80, 0.12, 'square', 0.18, -40);
    seq([[2200, 0.03, 0.08], [1400, 0.03, 0.14], [2600, 0.05, 0.26], [3200, 0.06, 0.36]], 'square', 0.06);
  }
  function camSwitch() { burst(0.32, 500, 4200, 0.22, 'bandpass', 1.8); data(3, 0.025); }
  function whistle(dist = 500) { if (!ok()) return; beep(2400, 1.6, 'sine', 0.05 / (1 + dist / 1500), -1700); }
  function jetSpool() { if (!ok()) return; beep(300, 1.6, 'sawtooth', 0.05, 1500); beep(600, 1.6, 'triangle', 0.04, 2600); burst(1.6, 300, 2500, 0.25, 'bandpass', 2); }
  function afterburner() { play('boom1', 0.6, 0.4); play('low1', 0.9, 0.6); burst(2.8, 120, 1800, 0.7, 'lowpass', 1); burst(3, 2500, 300, 0.3, 'bandpass', 0.7); }
  function scramjet() { if (!ok()) return; play('boom3', 0.9, 1.4); burst(0.25, 9000, 1500, 0.7, 'highpass', 0.7); beep(110, 1.8, 'sawtooth', 0.2, 900); burst(2, 200, 4000, 0.4, 'bandpass', 1); }
  function warp() { if (!ok()) return; beep(2400, 0.35, 'sine', 0.18, -2200); beep(300, 0.4, 'sawtooth', 0.12, 2400); burst(0.4, 9000, 600, 0.45, 'bandpass', 1.5); play('laser', 0.7, 1.6); }
  // Arranque del motor en la suelta: pitidos cada vez más agudos y rápidos + zumbido creciente
  function spool(k) { beep(500 + k * k * 3400, 0.03 + (1 - k) * 0.03, 'square', 0.1 + k * 0.12); }
  function spoolWhine(dur) { riser(dur); }
  // ---- Intro del logo: golpe de entrada, misil que se acerca y explosión ----
  let introN = [];
  function cl(name, vol, rate, delay = 0, lp = 0, pan = 0) {           // muestra por el bus de cinemática
    if (!ok() || !buf[name]) return;
    const t = now() + delay, s = ctx.createBufferSource(); s.buffer = buf[name]; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = vol; let n = s;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n.connect(f); n = f; }
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
    n.connect(g).connect(cineBus()); s.start(t); introN.push(s);
  }
  function cn(dur, type, f0, f1, v, q = 1, d = 0, atk = 0) {           // ruido filtrado por el bus de cinemática
    if (!ok()) return;
    const t = now() + d, n = noiseSrc(), f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    if (atk) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + atk); } else g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(cineBus()); n.start(t); n.stop(t + dur + 0.05); introN.push(n);
  }
  function co(type, f0, f1, v, dur, d = 0, sat = 0) {                  // oscilador por el bus de cinemática
    if (!ok()) return;
    const t = now() + d, o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur * 0.8);
    const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    (sat ? o.connect(shaper(sat)) : o).connect(g).connect(cineBus()); o.start(t); o.stop(t + dur + 0.05); introN.push(o);
  }
  // Aparece el logo: golpe metálico grave con cola de sub y un zumbido de tensión
  function logoIn() {
    if (!ok()) return;
    cl('low1', 0.9, 0.5); cl('hit2', 0.55, 0.32); cl('hit1', 0.3, 0.6, 0.02);
    co('sine', 62, 38, 0.6, 2.6, 0, 2);
    co('triangle', 196, 190, 0.05, 2.2); co('triangle', 293, 288, 0.035, 2.2);
    cn(1.4, 'bandpass', 3000, 600, 0.12, 2);
  }
  // Misil que se acerca: rugido del motor que crece y sube de tono (Doppler) y silbido; corte justo antes del golpe
  function missileIn(dur) {
    if (!ok()) return;
    const t = now(), end = t + dur, bus = cineBus();
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(1.1, end - 0.06); out.gain.linearRampToValueAtTime(0.0001, end - 0.01);
    out.connect(bus);
    let pan = null;
    if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); pan.pan.setValueAtTime(-0.9, t); pan.pan.linearRampToValueAtTime(0, end); pan.connect(out); }
    const dst = pan || out;
    for (const [ty, f0, f1, q, v] of [['bandpass', 350, 2600, 0.8, 1.0], ['lowpass', 220, 1400, 1, 0.9], ['highpass', 3000, 7000, 0.7, 0.18]]) {
      const n = noiseSrc(), f = ctx.createBiquadFilter(); f.type = ty; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, end);
      const g = ctx.createGain(); g.gain.value = v; n.connect(f).connect(g).connect(dst); n.start(t); n.stop(end + 0.05); introN.push(n);
    }
    // Crepitar del motor cohete (ruido modulado)
    const cr = noiseSrc(), cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 900; cf.Q.value = 1.2;
    const am = ctx.createGain(); am.gain.value = 0.4; const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.setValueAtTime(18, t); lfo.frequency.exponentialRampToValueAtTime(70, end);
    const lg = ctx.createGain(); lg.gain.value = 0.35; lfo.connect(lg).connect(am.gain); cr.connect(cf).connect(am).connect(dst);
    cr.start(t); lfo.start(t); cr.stop(end + 0.05); lfo.stop(end + 0.05); introN.push(cr, lfo);
    for (const [ty, f0, f1, v] of [['sawtooth', 140, 420, 0.08], ['sine', 1800, 3400, 0.03]]) {
      const o = ctx.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, end);
      const g = ctx.createGain(); g.gain.value = v; o.connect(g).connect(dst); o.start(t); o.stop(end + 0.05); introN.push(o);
    }
    duck(0.4, dur);
  }
  // Impacto: chasquido, detonación por capas, golpe de sub, rugido, eco lejano, escombros cayendo y fuego crepitando
  function logoBoom() {
    if (!ok()) return;
    duck(0.25, 0.01, 3);
    cn(0.12, 'highpass', 9000, 3000, 1.5, 0.7);                         // chasquido
    cl('boom3', 1.5, 0.62); cl('boom1', 1.3, 0.48, 0.015); cl('boom2', 1.0, 0.7, 0.03); cl('low1', 1.5, 0.45); cl('low2', 1.2, 0.38, 0.08);
    co('sine', 110, 22, 2.0, 2.2, 0, 5); co('sine', 55, 18, 1.4, 3.2, 0.02, 3);     // golpe en el pecho
    cn(1.0, 'bandpass', 4200, 300, 1.2, 0.7);                           // desgarro
    cn(5.5, 'lowpass', 1800, 35, 1.4, 0.8);                             // estruendo que se aleja
    cn(3.5, 'bandpass', 500, 120, 0.6, 0.6, 0.15, 0.3);                 // bola de fuego rugiendo
    cl('boom1', 0.55, 0.36, 0.42, 700, -0.6); cl('boom2', 0.4, 0.33, 0.75, 500, 0.6);  // ecos lejanos
    for (let i = 0; i < 16; i++) cl(pick('hit1', 'hit2', 'hit3'), 0.12 + Math.random() * 0.22, 0.9 + Math.random() * 1.1, 0.35 + Math.random() * 2.2, 0, Math.random() * 1.6 - 0.8);   // escombros
    for (let i = 0; i < 40; i++) cn(0.03 + Math.random() * 0.05, 'highpass', 2500 + Math.random() * 4500, 1200, 0.15 + Math.random() * 0.35, 1, 0.2 + Math.random() * 3.4);  // crepitar del fuego
    co('sine', 3600, 3550, 0.012, 3.5, 0.3);                            // pitido en los oídos
  }
  function introStop() {
    if (!ctx) return;
    const t = now();
    for (const n of introN) try { n.stop(t + 0.05); } catch (e) {}
    introN = [];
    duck(1, 0.2);
  }
  // ---- Más pitidos de aviónica ----
  function countPip(last = false) { beep(last ? 1760 : 1320, last ? 0.22 : 0.06, 'square', last ? 0.08 : 0.06); }
  function masterCaution() { seq([[1046, 0.11, 0], [1318, 0.11, 0.12], [1046, 0.11, 0.24]], 'triangle', 0.08); }
  function sysCheck(n = 6) { if (!ok()) return; for (let i = 0; i < n; i++) setTimeout(() => beep(1200 + i * 160, 0.035, 'square', 0.04), i * 75); setTimeout(() => beep(2400, 0.09, 'square', 0.05), n * 75 + 40); }
  function release() { seq([[2600, 0.04, 0], [1300, 0.04, 0.05], [2600, 0.04, 0.1], [1300, 0.14, 0.15, -500]], 'square', 0.07); }
  function vCall() { seq([[1568, 0.08, 0], [1568, 0.08, 0.12]], 'sine', 0.09); }
  function gearChime() { seq([[880, 0.18, 0], [660, 0.3, 0.2]], 'sine', 0.08); }
  function radarPing() { beep(2100, 0.05, 'sine', 0.025); setTimeout(() => beep(2100, 0.3, 'sine', 0.008), 60); }
  function iff() { seq([[2800, 0.02, 0], [3300, 0.02, 0.03], [2800, 0.02, 0.06]], 'square', 0.03); }
  function tvLock() { seq([[2000, 0.04, 0], [2000, 0.04, 0.12], [2000, 0.04, 0.24], [2600, 0.2, 0.36]], 'square', 0.06); play('glitch', 0.4, 1.4); }

  function toggleMute() {
    muted = !muted;
    if (ctx) { setGun(0); setStatic(0); setWind(0); setEngine(0, false); }
    return muted;
  }

  return { init, setEngine, setWind, setGun, setStatic, beep, explosion, hit, shield, flare, launchFar, splash, ui, tick, select, confirm, error,
           open, toggle, glitch, drop, radio, siren, jet, rumble, thunder, nuke, lockTone, warn, toggleMute, ignition, press, clunk, split, boot, armed, armTone, caution, mfd, data, statTick, seeker, altWarn, fuelWarn, hpWarn, glitchChirp, handoff, boostOn, ability, abilityEnd,
           coin, buy, stamp, servo, tacStart, tacRelease, timeResume, whoosh, camSwitch, whistle, jetSpool, afterburner, scramjet, tvLock, warp, spool, spoolWhine, feedCut, riser, riserStop,
           logoIn, missileIn, logoBoom, introStop, get running() { return !!ctx && ctx.state === 'running'; },
           countPip, masterCaution, sysCheck, release, vCall, gearChime, radarPing, iff,
           get muted() { return muted; }, get live() { return !!ctx && ctx.state === 'running' && !muted; } };
})();
