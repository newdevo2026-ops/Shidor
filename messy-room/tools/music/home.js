// "הבית" – calm looping tune for the home world, written as notes and played by small synthesised instruments.
// Runs in a browser page: render(sampleRate) returns {L, left, right} – the loop length in seconds and
// L+2 seconds of audio that repeat every L seconds (1 s spare on each side, so any loop points L apart are seamless).
// Rendered to assets/sound/home.mp3 by tools/music/render.js.
window.render = async function (sr) {
  const BPM = 72, E = 60 / BPM / 2, BAR = E * 8, BARS = 32, L = BARS * BAR;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // a fixed random sequence, so every repeat of the loop is identical
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 };

  // ---------- the score (D major pentatonic melody over soft seventh chords) ----------
  const CH = { // pad voicing, bass note
    Dmaj7: [[62, 66, 69, 73], 38], Bm7: [[59, 62, 66, 69], 47], Gmaj7: [[55, 59, 62, 66], 43],
    Asus: [[57, 62, 64, 69], 45], Fsm7: [[57, 61, 64, 66], 42], A6s: [[57, 62, 64, 66], 45],
    Em7: [[55, 59, 62, 64], 40], A: [[57, 61, 64, 69], 45], Dmaj9: [[62, 64, 66, 69, 73], 38]
  };
  const partA = ['Dmaj7', 'Bm7', 'Gmaj7', 'Asus', 'Dmaj7', 'Fsm7', 'Gmaj7', 'A6s'];
  const partB = ['Em7', 'A', 'Fsm7', 'Bm7', 'Gmaj7', 'A', 'Gmaj7', 'Dmaj9'];
  // melody per bar: [start in eighths, midi note, length in eighths]
  const melA = [
    [[0, 81, 3], [3, 78, 1], [4, 76, 2], [6, 74, 2]], [[0, 78, 2], [2, 81, 2], [4, 83, 4]],
    [[0, 86, 3], [3, 83, 1], [4, 81, 2], [6, 78, 2]], [[0, 76, 6], [6, 74, 1], [7, 76, 1]],
    [[0, 81, 3], [3, 78, 1], [4, 76, 2], [6, 74, 2]], [[0, 76, 2], [2, 78, 2], [4, 81, 3], [7, 83, 1]],
    [[0, 86, 2], [2, 88, 2], [4, 86, 2], [6, 83, 2]], [[0, 81, 8]]];
  const melB = [
    [[0, 83, 3], [3, 86, 1], [4, 83, 2], [6, 81, 2]], [[0, 76, 4], [4, 74, 2], [6, 76, 2]],
    [[0, 78, 3], [3, 81, 1], [4, 78, 2], [6, 76, 2]], [[0, 74, 4], [4, 71, 2], [6, 74, 2]],
    [[0, 78, 2], [2, 81, 2], [4, 83, 2], [6, 86, 2]], [[0, 88, 3], [3, 86, 1], [4, 83, 4]],
    [[0, 81, 2], [2, 78, 2], [4, 76, 2], [6, 78, 2]], [[0, 74, 8]]];
  const chords = [...partA, ...partB, ...partA, ...partB];
  const ev = []; // {t, kind, ...}
  const hum = () => (rnd() - .5) * .016, vel = () => .88 + rnd() * .2;
  chords.forEach((c, b) => {
    const t0 = b * BAR, [pad, bass] = CH[c], second = b >= 16;
    ev.push({ t: t0, k: 'pad', notes: pad, d: BAR });
    ev.push({ t: t0 + hum(), k: 'bass', m: bass, d: BAR * .95, v: vel() });
    if (b % 8 !== 7) ev.push({ t: t0 + 4 * E + hum(), k: 'bass', m: bass + 7 > 50 ? bass - 5 : bass + 7, d: BAR * .45, v: vel() * .6 });
    const mel = (b % 16 < 8 ? melA : melB)[b % 8];
    for (const [s, m, n] of mel) {
      if (!second) ev.push({ t: t0 + s * E + hum(), k: 'koto', m, v: vel() });
      else ev.push({ t: t0 + s * E + hum(), k: 'flute', m: m - 12, d: n * E, v: vel() });
    }
    // gentle kalimba: quarter notes in the first half, flowing eighths in the second
    const up = pad.map(x => x + 12), pat = second ? [0, 2, 1, 3, 2, 1, 3, 2] : [0, -1, 2, -1, 1, -1, 3, -1];
    pat.forEach((ix, s) => { if (ix >= 0 && !(s === 0 && b % 8 === 7)) ev.push({ t: t0 + s * E + hum(), k: second ? 'koto2' : 'kal', m: up[ix % up.length], v: vel() * (s % 2 ? .7 : 1) }) });
    if (b % 8 === 7) ev.push({ t: t0 + 2 * E, k: 'bell', m: b % 16 === 7 ? 93 : 98, v: .8 });
  });

  // ---------- instruments ----------
  const T = 2 * L + 1.6, ctx = new OfflineAudioContext(2, Math.ceil(T * sr), sr);
  const out = ctx.createGain(); out.gain.value = .9; out.connect(ctx.destination);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45; hp.connect(out);
  const dry = ctx.createGain(); dry.connect(hp);
  // small warm room: decaying stereo noise, darker as it fades
  const ir = ctx.createBuffer(2, Math.ceil(sr * 3.2), sr);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < d.length; i++) { const t = i / sr, a = .35 - .3 * Math.min(1, t / 2.5); lp += a * ((rnd() * 2 - 1) - lp); d[i] = lp * Math.exp(-t / .75) } }
  const verb = ctx.createConvolver(); verb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .55; verb.connect(wet); wet.connect(hp);
  const send = (node, w) => { node.connect(dry); const g = ctx.createGain(); g.gain.value = w; node.connect(g); g.connect(verb) };
  const pan = (node, p) => { const s = ctx.createStereoPanner(); s.pan.value = p; node.connect(s); return s };

  // plucked string (Karplus–Strong), one buffer per pitch, tuned exactly with playbackRate
  const KS = {};
  function ksBuf(m) {
    if (KS[m]) return KS[m];
    const f = hz(m), N = Math.floor(sr / f), f0 = sr / (N + .5), len = Math.ceil(sr * 3.2), y = new Float32Array(len);
    const t60 = 2.6 - (m - 60) * .045, g = Math.pow(.001, 1 / (f0 * t60));
    for (let i = 0; i < N; i++) y[i] = (rnd() * 2 - 1);
    for (let p = 0; p < 2; p++) for (let i = 1; i < N; i++) y[i] = .5 * (y[i] + y[i - 1]); // softer pluck
    y[N] = g * y[0];
    for (let i = N + 1; i < len; i++) y[i] = g * .5 * (y[i - N] + y[i - N - 1]);
    // DC blocker: the pluck's noise burst leaves a slow offset that would sound like a dull knock
    { let px = 0, py = 0; for (let i = 0; i < len; i++) { const v = y[i] - px + .995 * py; px = y[i]; py = y[i] = v } }
    let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(y[i]));
    const b = ctx.createBuffer(1, len, sr); const d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = y[i] / pk;
    return KS[m] = { b, rate: f / f0 };
  }
  const kotoBus = ctx.createGain(); kotoBus.gain.value = 1.7; const kotoTone = ctx.createBiquadFilter(); kotoTone.type = 'lowpass'; kotoTone.frequency.value = 3800;
  const kotoHp = ctx.createBiquadFilter(); kotoHp.type = 'highpass'; kotoHp.frequency.value = 150; kotoBus.connect(kotoHp); kotoHp.connect(kotoTone); send(pan(kotoTone, .12), .45);
  const koto2Bus = ctx.createGain(); koto2Bus.gain.value = .38; const k2t = ctx.createBiquadFilter(); k2t.type = 'lowpass'; k2t.frequency.value = 2600;
  const k2h = ctx.createBiquadFilter(); k2h.type = 'highpass'; k2h.frequency.value = 150; koto2Bus.connect(k2h); k2h.connect(k2t); send(pan(k2t, -.3), .6);
  function pluck(bus, t, m, v) { const { b, rate } = ksBuf(m), s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = v; s.connect(g); g.connect(bus); s.start(t) }

  const kalBus = ctx.createGain(); kalBus.gain.value = .19; send(pan(kalBus, -.22), .7);
  function kal(t, m, v) { const f = hz(m);
    for (const [r, a, d] of [[1, 1, 1.4], [5.4, .18, .1]]) { const o = ctx.createOscillator(); o.frequency.value = f * r; const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * v, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g); g.connect(kalBus); o.start(t); o.stop(t + d + .05) } }

  const padBus = ctx.createGain(); padBus.gain.value = .012; const padLp = ctx.createBiquadFilter(); padLp.type = 'lowpass'; padLp.frequency.value = 800; padLp.Q.value = .4;
  padBus.connect(padLp); send(padLp, .8);
  function pad(t, notes, d) { for (const m of notes) for (const det of [-7, 6]) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = det; const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .6); g.gain.setValueAtTime(1, t + d); g.gain.linearRampToValueAtTime(0, t + d + 2);
    o.connect(g); g.connect(padBus); o.start(t); o.stop(t + d + 2.1) } }

  const bassBus = ctx.createGain(); bassBus.gain.value = .095; send(bassBus, .15);
  function bass(t, m, d, v) { const o = ctx.createOscillator(); o.frequency.value = hz(m); const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .04); g.gain.exponentialRampToValueAtTime(v * .25, t + d); g.gain.linearRampToValueAtTime(0, t + d + .25);
    o.connect(g); g.connect(bassBus); o.start(t); o.stop(t + d + .3) }

  // breathy bamboo flute: sine with late vibrato and a little band-passed breath
  const fluteBus = ctx.createGain(); fluteBus.gain.value = .13; send(pan(fluteBus, .15), .7);
  const noise = ctx.createBuffer(1, sr * 4, sr); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1 }
  function flute(t, m, d, v) { const f = hz(m), end = t + Math.max(.25, d * .95);
    const o = ctx.createOscillator(); o.frequency.value = f; const lfo = ctx.createOscillator(); lfo.frequency.value = 4.8; const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(0, t + .3); lg.gain.linearRampToValueAtTime(f * .004, t + .7); lfo.connect(lg); lg.connect(o.frequency);
    const o2 = ctx.createOscillator(); o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = .12; o2.connect(g2);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .09); g.gain.setValueAtTime(v * .9, end); g.gain.linearRampToValueAtTime(0, end + .22);
    o.connect(g); g2.connect(g); g.connect(fluteBus);
    const n = ctx.createBufferSource(); n.buffer = noise; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 6;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(v * .5, t + .05); ng.gain.linearRampToValueAtTime(v * .12, t + .3); ng.gain.setValueAtTime(v * .12, end); ng.gain.linearRampToValueAtTime(0, end + .2);
    n.connect(bp); bp.connect(ng); ng.connect(fluteBus);
    for (const x of [o, lfo, o2, n]) { x.start(t); x.stop(end + .3) } }

  // soft bell at the end of each phrase
  const bellBus = ctx.createGain(); bellBus.gain.value = .15; send(pan(bellBus, .3), 1);
  function bell(t, m, v) { const f = hz(m), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 1.2, t); mg.gain.exponentialRampToValueAtTime(f * .02, t + 2.5);
    mod.connect(mg); mg.connect(car.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + 3);
    car.connect(g); g.connect(bellBus); for (const x of [car, mod]) { x.start(t); x.stop(t + 3.1) } }

  // three copies of the loop back to back; the middle one carries the tails of the one before
  for (let k = 0; k < 3; k++) for (const e of ev) { const t = Math.max(0, e.t + k * L); if (t > T - .05) continue;
    if (e.k === 'koto') pluck(kotoBus, t, e.m, e.v); else if (e.k === 'koto2') pluck(koto2Bus, t, e.m, e.v);
    else if (e.k === 'kal') kal(t, e.m, e.v); else if (e.k === 'pad') pad(t, e.notes, e.d);
    else if (e.k === 'bass') bass(t, e.m, e.d, e.v); else if (e.k === 'flute') flute(t, e.m, e.d, e.v); else if (e.k === 'bell') bell(t, e.m, e.v) }

  const buf = await ctx.startRendering(), a = Math.round((L - 1) * sr), n = Math.round((L + 2) * sr);
  return { L, left: buf.getChannelData(0).slice(a, a + n), right: buf.getChannelData(1).slice(a, a + n) };
};
