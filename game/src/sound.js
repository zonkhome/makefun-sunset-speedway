// sound.js — all audio is synthesized with WebAudio: a puttering kart
// engine whose pitch follows your speed, countdown beeps, item jingles,
// boost whooshes, spin-out wobbles and a finish fanfare. No audio files,
// nothing loaded. Created lazily on the first user gesture (browser
// autoplay rules); M toggles mute.

export function makeSound() {
  let ctx = null, master = null, engine = null, engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch set per frame.
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 720;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter); sub.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    engine.start(); sub.start();
    engine._sub = sub;
    return true;
  }

  function tone(freq, dur, { type = 'sine', vol = 0.25, slide = 0, delay = 0 } = {}) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock: ensure,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    engine(speedRatio, boosting, racing) {
      if (!ctx || !engine) return;
      const f = 55 + Math.abs(speedRatio) * 165 + (boosting ? 45 : 0);
      engine.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
      engine._sub.frequency.setTargetAtTime(f * 0.5, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(racing ? 0.055 : 0, ctx.currentTime, 0.09);
    },
    beep(final) { tone(final ? 880 : 440, final ? 0.5 : 0.22, { type: 'square', vol: 0.18 }); },
    pickup() { tone(660, 0.09, { type: 'triangle', vol: 0.22 }); tone(990, 0.14, { type: 'triangle', vol: 0.22, delay: 0.08 }); },
    boost() { tone(220, 0.45, { type: 'sawtooth', vol: 0.14, slide: 660 }); },
    shield() { tone(520, 0.3, { type: 'sine', vol: 0.2, slide: 260 }); },
    slick() { tone(300, 0.25, { type: 'sine', vol: 0.18, slide: -180 }); },
    star() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.2, delay: i * 0.07 })); },
    spin() { tone(700, 0.55, { type: 'square', vol: 0.12, slide: -520 }); },
    bump() { tone(110, 0.12, { type: 'sine', vol: 0.3, slide: -50 }); },
    lap(final) {
      tone(784, 0.14, { type: 'triangle', vol: 0.22 });
      tone(final ? 1175 : 988, 0.22, { type: 'triangle', vol: 0.22, delay: 0.12 });
    },
    fanfare(win) {
      const notes = win ? [523, 659, 784, 1046, 784, 1046] : [392, 440, 523, 587];
      notes.forEach((f, i) => tone(f, 0.34, { type: 'triangle', vol: 0.24, delay: i * 0.16 }));
    },
  };
}
