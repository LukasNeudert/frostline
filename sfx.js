'use strict';
/* THE LAST STOKER — sound. Everything is synthesized with WebAudio (no audio files):
   short effects for actions, and a quiet soundtrack: train rumble, a slow pad and a sparse bell melody that picks up during battles. One mute toggle, remembered. */
window.Sfx = (function () {
  const KEY = 'frostline.sound';
  let ac = null, master = null, on = true, started = false;
  const hushes = new Set();   /* reasons to stay silent besides the player's own toggle: an ad playing, the game portal's mute setting */
  const vol = () => (on && !hushes.size ? 0.55 : 0);
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* storage unavailable */ }
  const last = {};

  function ctx() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ac = new AC(); master = ac.createGain(); master.gain.value = vol(); master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, dur, o) {
    const c = ctx(); if (!c) return;
    o = o || {};
    const t0 = c.currentTime + (o.at || 0), osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'triangle'; osc.frequency.setValueAtTime(f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.vol || 0.18, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master); osc.start(t0); osc.stop(t0 + dur + 0.03);
  }
  let noiseBuf = null;
  function noise(dur, o) {
    const c = ctx(); if (!c) return;
    o = o || {};
    if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t0 = c.currentTime + (o.at || 0), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noiseBuf; src.loop = true; f.type = o.filter || 'lowpass'; f.frequency.setValueAtTime(o.freq || 1200, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    g.gain.setValueAtTime(o.vol || 0.2, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur + 0.03);
  }
  const arp = (notes, step, o) => notes.forEach((n, i) => tone(n, (o && o.dur) || 0.16, Object.assign({ at: i * step }, o)));

  const S = {
    click: () => tone(520, 0.05, { type: 'square', vol: 0.05, to: 380 }),
    good: () => arp([660, 880], 0.07, { vol: 0.1 }),
    error: () => { tone(160, 0.16, { type: 'sawtooth', vol: 0.1, to: 110 }); tone(120, 0.18, { type: 'sawtooth', vol: 0.08, at: 0.09, to: 90 }); },
    coin: () => arp([988, 1319], 0.06, { type: 'square', vol: 0.06, dur: 0.1 }),
    upgrade: () => arp([523, 659, 784, 1047], 0.06, { vol: 0.13 }),
    levelup: () => arp([440, 554, 659, 880, 1109], 0.055, { vol: 0.12 }),
    build: () => { noise(0.25, { freq: 500, vol: 0.25 }); arp([196, 262, 392], 0.09, { type: 'square', vol: 0.08, dur: 0.2, at: 0.1 }); },
    chest: () => arp([784, 988, 1175, 1568], 0.07, { vol: 0.11, dur: 0.22 }),
    fix: () => { noise(0.12, { freq: 3000, filter: 'highpass', vol: 0.12 }); arp([330, 494], 0.08, { vol: 0.1, at: 0.05 }); },
    research: () => arp([392, 523, 659, 784, 1047], 0.08, { type: 'sine', vol: 0.14, dur: 0.3 }),
    forge: () => { noise(0.06, { freq: 4000, filter: 'highpass', vol: 0.2 }); tone(1400, 0.25, { type: 'sine', vol: 0.09, to: 1200 }); },
    fuse: () => { noise(0.5, { freq: 300, to: 5000, vol: 0.22 }); arp([330, 440, 660, 880, 1320], 0.07, { vol: 0.12, at: 0.15 }); },
    spin: () => { for (let i = 0; i < 14; i++) tone(600 + (i % 4) * 90, 0.04, { type: 'square', vol: 0.04, at: i * 0.11 }); },
    shot: () => noise(0.07, { freq: 2600, to: 500, vol: 0.09 }),
    hit: () => { noise(0.1, { freq: 700, vol: 0.12 }); tone(120, 0.1, { type: 'sine', vol: 0.1, to: 60 }); },
    ult: () => { tone(220, 0.5, { type: 'sawtooth', vol: 0.12, to: 1760 }); noise(0.6, { freq: 400, to: 6000, vol: 0.2, at: 0.25 }); tone(80, 0.5, { type: 'sine', vol: 0.2, at: 0.45, to: 40 }); },
    win: () => arp([523, 659, 784, 1047, 784, 1047, 1319], 0.11, { vol: 0.14, dur: 0.3 }),
    lose: () => arp([392, 330, 262, 196], 0.16, { type: 'sawtooth', vol: 0.09, dur: 0.35 }),
    whistle: () => { tone(880, 0.5, { type: 'sine', vol: 0.1, to: 830 }); tone(1100, 0.5, { type: 'sine', vol: 0.07, to: 1040 }); },
    radio: () => { noise(0.18, { freq: 3200, filter: 'highpass', vol: 0.05 }); tone(1250, 0.06, { type: 'sine', vol: 0.05, at: 0.16 }); },
    alarm: () => arp([740, 587, 740, 587], 0.14, { type: 'square', vol: 0.07, dur: 0.13 }),
  };
  function play(name) {
    if (!on || !started || !S[name]) return;
    const now = performance.now(); if (now - (last[name] || 0) < (name === 'shot' ? 70 : 45)) return;
    last[name] = now; try { S[name](); } catch (e) { /* audio is best-effort */ }
  }

  /* soundtrack: train rumble (filtered noise, chugging gain) + a slow open-fifth pad, and over them a sparse bell melody
     that picks its notes from the current chord. While a battle is being fought the tempo doubles and a low pulse joins in.
     One timer schedules everything slightly ahead; every note is a short-lived oscillator pair that disconnects itself when it ends. */
  const CHORDS = [   // pad voices, melody pool (chord tones plus one colour note)
    { pad: [110, 164.8, 220], mel: [329.63, 440, 493.88, 523.25, 659.25, 783.99] },     // Am add9
    { pad: [87.3, 130.8, 174.6], mel: [349.23, 392, 440, 523.25, 659.25, 698.46] },     // F maj7/9
    { pad: [130.8, 196, 261.6], mel: [329.63, 392, 523.25, 587.33, 659.25, 783.99] },   // C add9
    { pad: [98, 146.8, 196], mel: [293.66, 392, 440, 493.88, 587.33, 783.99] },         // G add9
  ];
  let amb = null;
  function voice(f, t, vol, len, bus, shimmer) {
    const c = ac, g = c.createGain(), o = c.createOscillator(), nodes = [o, g];
    o.type = 'triangle'; o.frequency.value = f; o.connect(g);
    if (shimmer) { const o2 = c.createOscillator(), g2 = c.createGain(); o2.type = 'sine'; o2.frequency.value = f * 2.005; g2.gain.value = shimmer; o2.connect(g2); g2.connect(g); o2.start(t); o2.stop(t + len + 0.05); nodes.push(o2, g2); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(bus); o.start(t); o.stop(t + len + 0.05);
    o.onended = () => nodes.forEach(n => n.disconnect());
  }
  function musicStep(t) {
    const A = amb, len = A.drive ? 16 : 12;
    if (A.ci < 0 || A.cs >= len) {   // next chord: the pad glides, the melody keeps its place in the pool
      A.ci = (A.ci + 1) % CHORDS.length; A.cs = 0; A.thin = Math.random() < 0.22;
      CHORDS[A.ci].pad.forEach((f, k) => A.oscs[k].frequency.setTargetAtTime(f, t, 0.9));
    }
    const s = A.cs++, ch = CHORDS[A.ci];
    if (!on) return;
    if (A.drive && s % 2 === 0) {   // battle pulse: root, with the fifth as a pickup into the next bar
      voice(ch.pad[0] * (s % 8 === 6 ? 1.5 : 1), t, 0.055, 0.3, A.drv, 0);
      if (s % 4 === 2) voice(ch.pad[0] * 2, t, 0.022, 0.22, A.drv, 0);
    }
    const strong = s % (A.drive ? 4 : 6) === 0, tail = !A.drive && s >= len - 2;   // leave a breath before the chord changes
    const p = tail ? 0 : A.drive ? (strong ? 0.9 : s % 2 === 0 ? 0.5 : 0.22) : (strong ? 0.88 : A.thin ? 0 : s % 2 === 0 ? 0.3 : 0.12);
    if (A.run >= 2 || Math.random() >= p) { A.run = 0; return; }
    A.run++;
    const pool = ch.mel, move = [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)];
    A.mi = Math.max(0, Math.min(pool.length - 1, A.mi + (A.mi >= 4 && move > 0 && Math.random() < 0.6 ? -move : move)));
    voice(pool[A.mi], t, (strong ? 0.05 : 0.036) * (0.8 + Math.random() * 0.2), A.drive ? 1.2 : 2.6, A.mel, 0.25);
  }
  function musicTick() {
    const c = ac, A = amb; if (!c || !A || c.state !== 'running') return;
    const t = c.currentTime, ui = window.FL && window.FL.ui, drive = !!(ui && ui.modal === 'raid' && ui.battle && !ui.battle.over);
    if (drive !== A.drive) { A.drive = drive; A.drv.gain.setTargetAtTime(drive ? 1 : 0, t, drive ? 0.2 : 0.8); }
    if (A.next < t) A.next = t + 0.05;   // after a pause (hidden tab, suspended audio) pick up from now instead of catching up
    while (A.next < t + 0.45) { musicStep(A.next); A.next += A.drive ? 0.36 : 0.72; }
  }
  function ambience() {
    const c = ctx(); if (!c || amb) return;
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / c.sampleRate * Math.PI * 8));
    const src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; src.loop = true; lp.type = 'lowpass'; lp.frequency.value = 220; g.gain.value = 0.11;
    src.connect(lp); lp.connect(g); g.connect(master); src.start();
    const pad = c.createGain(); pad.gain.value = 0.035; pad.connect(master);
    const oscs = [0, 1, 2].map(k => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = CHORDS[0].pad[k]; o.connect(pad); o.start(); return o; });
    /* melody bus: soft low-pass and one quiet echo for space; battle bus: fades in and out */
    const mel = c.createBiquadFilter(), echo = c.createDelay(1), fb = c.createGain(), wet = c.createGain(), drv = c.createGain();
    mel.type = 'lowpass'; mel.frequency.value = 1700; mel.connect(master);
    echo.delayTime.value = 0.54; fb.gain.value = 0.3; wet.gain.value = 0.32;
    mel.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(master);
    drv.gain.value = 0; drv.connect(master);
    amb = { oscs, mel, drv, next: 0, ci: -1, cs: 0, mi: 2, run: 0, thin: false, drive: false };
    musicTick(); setInterval(musicTick, 200);
  }
  function label() { const b = document.getElementById('mute-btn'); if (b) b.textContent = on ? '♪ On' : '♪ Off'; }
  function toggle() {
    on = !on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (master) master.gain.value = vol();
    label(); if (on) { started = true; ctx(); play('good'); }
  }
  function start() {
    if (started) return; started = true;
    if (ctx() && on) ambience(); else if (ac) ambience();
  }
  document.addEventListener('pointerdown', start, { once: true });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-action], .plus, .chat-form button')) play('click'); }, true);

  function wire() {
    label();
    const FL = window.FL; if (!FL) return;
    FL.ACTIONS.mute = toggle;
    const MAP = { upgrade: 'upgrade', heroLevel: 'levelup', ascend: 'levelup', build: 'build', raidWin: 'win', chest: 'chest', recruit: 'chest', fix: 'fix',
      research: 'research', forge: 'forge', fuse: 'fuse', spin: 'spin', gemsSpent: 'coin', feast: 'good', mapJob: 'chest', 'sfx:shot': 'shot', 'sfx:hit': 'hit',
      'sfx:ult': 'ult', 'sfx:claim': 'coin', 'sfx:radio': 'radio', 'sfx:unlock': 'research', 'sfx:lose': 'lose', 'sfx:depart': 'whistle', 'sfx:alarm': 'alarm' };
    FL.hooks.emit.push(type => { if (MAP[type]) play(MAP[type]); });
    const box = document.getElementById('toasts');
    if (box) new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('bad')) play('error'); }))).observe(box, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  function hush(reason, yes) { if (yes) hushes.add(reason); else hushes.delete(reason); if (master) master.gain.value = vol(); }
  return { play, toggle, hush };
})();
