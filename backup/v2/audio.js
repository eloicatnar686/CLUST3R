// =====================================================================
//  MISIL RETRO — Audio sintetizado con WebAudio (sin archivos externos)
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
    burst(0.6 + size * 1.2, 2200, 60, 0.9 * att * Math.min(1.4, size));
    burst(0.25, 5000, 400, 0.4 * att);
    if (size > 1.2 && ok()) beep(48, 1.2, 'sine', 0.6 * att, -20);
  }
  function hit() { burst(0.12, 4000, 600, 0.5, 'bandpass', 1.5); beep(160, 0.08, 'square', 0.12, -90); }
  function flare() { burst(0.45, 600, 3500, 0.35, 'bandpass', 2); }
  function launchFar(dist) { burst(1.4, 300, 1500, 0.35 / (1 + dist / 1500), 'bandpass', 1.2); }
  function splash() { burst(0.9, 3000, 200, 0.6, 'lowpass', 0.8); }
  function ui() { beep(880, 0.05, 'square', 0.08); }
  function lockTone() { beep(1320, 0.05, 'square', 0.06); }
  function warn() { beep(980, 0.07, 'square', 0.13); }

  function ignition() {
    burst(1.4, 250, 2600, 0.7, 'lowpass', 1.2);
    burst(0.35, 3000, 300, 0.5);
    if (ok()) beep(70, 0.6, 'sawtooth', 0.25, 40);
  }
  // Sonidos de habilidades especiales
  function ability(id) {
    if (!ok()) return;
    if (id === 'lanza') { burst(0.9, 400, 4500, 0.6, 'bandpass', 1.5); beep(220, 0.5, 'sawtooth', 0.15, 660); }
    else if (id === 'espectro') { beep(1400, 0.6, 'sine', 0.16, -1200); setTimeout(() => beep(900, 0.4, 'sine', 0.1, -700), 120); }
    else if (id === 'martillo') { beep(110, 0.35, 'square', 0.2, 60); beep(1800, 0.25, 'triangle', 0.1, -400); }
    else if (id === 'aguja') { beep(900, 0.8, 'sine', 0.2, -760); burst(0.8, 2000, 150, 0.3); }
  }
  function abilityEnd(id) {
    if (!ok()) return;
    if (id === 'aguja') beep(160, 0.5, 'sine', 0.16, 700);
    else beep(600, 0.12, 'square', 0.06, -300);
  }

  function toggleMute() {
    muted = !muted;
    if (ctx) { setGun(0); setStatic(0); setWind(0); setEngine(0, false); }
    return muted;
  }

  return { init, setEngine, setWind, setGun, setStatic, beep, explosion, hit, flare,
           launchFar, splash, ui, lockTone, warn, toggleMute, ignition, ability, abilityEnd, get muted() { return muted; } };
})();
