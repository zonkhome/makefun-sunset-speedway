// main.js — Sunset Speedway's race director. Owns the game state and
// the phase machine (title → countdown → race → results), steps physics
// and AI at a fixed rate, counts laps from track progress, keeps the
// live standings, fires item/sound/particle events, and drives the
// chase camera. Rendering lives in render.js/render2.js; deterministic
// screenshot scenes live in shots.js (?shot=grid|race|items|finish).

import { VIEW_W, VIEW_H, RACE, ITEMS } from './config.js';
import { buildTrack } from './track.js';
import { makeKart, stepKart, collideKarts, aiInput, angleWrap } from './kart.js';
import { stepItems, useItem } from './items.js';
import { makeInput } from './input.js';
import { makeSound } from './sound.js';
import { render, BUTTONS } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const track = buildTrack();
const input = makeInput(canvas, { w: VIEW_W, h: VIEW_H });
const sound = makeSound();

// Grid slots per racer: the quickest rivals start at the front, you
// start 4th — close enough to win, far enough to have to race for it.
const GRID_SLOTS = [3, 0, 1, 2, 4, 5, 6, 7];

const state = {
  track, input, phase: 'title', paused: false, frozen: false,
  time: 0, raceTime: 0, countdown: 0, countdownBeep: 4,
  karts: [], player: null, standings: [], slicks: [], particles: [],
  cam: { x: 0, y: 0, angle: 0, zoom: 1 },
  message: '', messageUntil: 0, messageColor: '#ffd23f',
  wrongWay: false, finishDelay: 0, resultsShown: false,
};

function resetRace() {
  state.karts = GRID_SLOTS.map((slot, racer) => makeKart(track, racer, slot));
  state.player = state.karts[0];
  state.slicks = [];
  state.particles = [];
  for (const row of track.itemRows) for (const box of row) box.taken = 0;
  state.raceTime = 0;
  state.finishDelay = 0;
  state.resultsShown = false;
  state.message = '';
  recomputeStandings();
  snapCamera();
}

function recomputeStandings() {
  const m = track.samples.length;
  for (const kart of state.karts) {
    kart.lap = Math.max(1, Math.floor(kart.progress / m) + 1);
  }
  state.standings = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.standings.forEach((kart, i) => { kart.place = i + 1; });
}
state.recomputeStandings = recomputeStandings;

function announce(message, seconds = 2.2, color = '#ffd23f') {
  state.message = message;
  state.messageColor = color;
  state.messageUntil = state.time + seconds;
}

function startCountdown() {
  resetRace();
  state.phase = 'countdown';
  state.countdown = RACE.countdownSeconds + 0.6;
  state.countdownBeep = 4;
  sound.unlock();
}

function burst(x, y, colors, count, speed, shape = 'circle', front = true) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random());
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.7 + Math.random() * 0.8, maxLife: 1.5,
      size: 4 + Math.random() * 6, color: colors[i % colors.length],
      shape, front, rot: Math.random() * Math.PI, grow: shape === 'circle',
    });
  }
}

function handleEvents(events) {
  for (const ev of events) {
    const kart = ev.kart;
    if (ev.type === 'pickup') {
      burst(kart.x, kart.y, ['#7dd3fc', '#e0f2fe', '#a78bfa'], 14, 130);
      if (kart.isPlayer) {
        sound.pickup();
        announce(`${ITEMS[ev.item].icon} ${ITEMS[ev.item].label}!`, 1.4, ITEMS[ev.item].color);
      }
    } else if (ev.type === 'spin') {
      burst(kart.x, kart.y, ['#a3e635', '#111827'], 16, 150);
      if (kart.isPlayer) { sound.spin(); announce('💫 SLICKED!', 1.6, '#a3e635'); }
    } else if (ev.type === 'shieldPop') {
      burst(kart.x, kart.y, ['#7dd3fc', '#ffffff'], 18, 170);
      if (kart.isPlayer) { sound.shield(); announce('🛡 SHIELD SAVED YOU!', 1.6, '#7dd3fc'); }
    }
  }
}

function fireItem(kart) {
  const used = useItem(kart, state);
  if (!used) return;
  if (used === 'turbo' || used === 'star') {
    burst(kart.x, kart.y, ['#fb923c', '#ffd23f', '#ffffff'], 16, 180);
  }
  if (kart.isPlayer) sound[used === 'turbo' ? 'boost' : used]();
}

function stepRace(dt) {
  state.raceTime += dt;
  const world = {
    time: state.time, slicks: state.slicks,
    playerProgress: state.player.progress,
  };
  const prevPlayerLap = state.player.lap;
  for (const kart of state.karts) {
    let kartInput;
    if (kart.isPlayer && state.phase === 'race') {
      kartInput = input;
      if (input.itemPressed) fireItem(kart);
    } else if (kart.isPlayer) {
      kartInput = { steer: 0, throttle: 1, brake: false, drift: false }; // victory lap
    } else {
      kartInput = aiInput(track, kart, world, dt);
      if (kart.item && kart.itemTimer > 0) {
        kart.itemTimer -= dt;
        if (kart.itemTimer <= 0) fireItem(kart);
      }
    }
    stepKart(track, kart, kartInput, dt);
    // Drift smoke, boost sparks and grass dust.
    if (kart.drifting && Math.random() < 0.75) {
      state.particles.push({
        x: kart.x - Math.cos(kart.angle) * 18, y: kart.y - Math.sin(kart.angle) * 18,
        vx: -kart.vx * 0.12, vy: -kart.vy * 0.12, life: 0.55, maxLife: 0.55,
        size: 7 + Math.random() * 6, color: kart.driftCharge >= 1 ? '#fb923c' : '#e5e7eb',
        shape: 'circle', front: false, grow: true,
      });
    }
    if (kart.offroad && Math.abs(kart.speed) > 120 && Math.random() < 0.5) {
      state.particles.push({
        x: kart.x, y: kart.y, vx: -kart.vx * 0.2, vy: -kart.vy * 0.2,
        life: 0.5, maxLife: 0.5, size: 6, color: '#a16207',
        shape: 'circle', front: false, grow: true,
      });
    }
  }
  collideKarts(state.karts, (a, b, impact) => {
    if ((a.isPlayer || b.isPlayer) && impact > 90) sound.bump();
  });
  const events = [];
  stepItems(track, state.karts, state, dt, events);
  handleEvents(events);
  recomputeStandings();

  // Lap + finish bookkeeping.
  const m = track.samples.length;
  for (const kart of state.karts) {
    if (!kart.finished && kart.progress >= RACE.laps * m) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      if (kart.isPlayer) {
        const lapTime = state.raceTime - kart.lapStart;
        if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
        announce(kart.place === 1 ? '🏆 FINISH — 1st!' : '🏁 FINISH!', 3.5);
        sound.fanfare(kart.place === 1);
        burst(kart.x, kart.y, ['#ffd23f', '#e63b2e', '#38bdf8', '#4ade80', '#f472b6'], 90, 320, 'rect');
        state.finishDelay = 1.6;
      }
    }
  }
  if (state.player.lap > prevPlayerLap && !state.player.finished) {
    const lapTime = state.raceTime - state.player.lapStart;
    state.player.lapStart = state.raceTime;
    if (prevPlayerLap >= 1 && lapTime > 5 &&
        (!state.player.bestLap || lapTime < state.player.bestLap)) {
      state.player.bestLap = lapTime;
    }
    if (state.player.lap === RACE.laps) { announce('🔔 FINAL LAP!', 2.6, '#fb923c'); sound.lap(true); }
    else if (state.player.lap <= RACE.laps) { announce(`LAP ${state.player.lap}!`, 2.2); sound.lap(false); }
  }
  // Wrong-way detection against the track tangent.
  const p = state.player, s = track.samples[p.sample];
  state.wrongWay = (p.vx * s.tx + p.vy * s.ty) < -55 && state.phase === 'race';

  if (state.finishDelay > 0) {
    state.finishDelay -= dt;
    if (state.finishDelay <= 0 && state.phase === 'race') {
      state.phase = 'results';
      state.resultsShown = true;
      recomputeStandings();
    }
  }
}

function snapCamera() {
  const p = state.player;
  state.cam.x = p.x + Math.cos(p.angle) * 60;
  state.cam.y = p.y + Math.sin(p.angle) * 60;
  state.cam.angle = p.angle;
  state.cam.zoom = 1.0;
}

function updateCamera(dt) {
  const p = state.player;
  const lookAhead = 55 + Math.abs(p.speed) * 0.16;
  const tx = p.x + Math.cos(p.angle) * lookAhead;
  const ty = p.y + Math.sin(p.angle) * lookAhead;
  const k = 1 - Math.exp(-dt * 5.5);
  state.cam.x += (tx - state.cam.x) * k;
  state.cam.y += (ty - state.cam.y) * k;
  state.cam.angle += angleWrap(p.angle - state.cam.angle) * (1 - Math.exp(-dt * 4.2));
  const targetZoom = state.phase === 'title' ? 0.94 :
    Math.max(0.84, 1.02 - Math.abs(p.speed) / 2600);
  state.cam.zoom += (targetZoom - state.cam.zoom) * (1 - Math.exp(-dt * 2.5));
}

function clicked(button) {
  return input.pointer &&
    input.pointer.x >= button.x && input.pointer.x <= button.x + button.w &&
    input.pointer.y >= button.y && input.pointer.y <= button.y + button.h;
}

function update(dt) {
  state.time += dt;
  input.poll();
  if (input.mutePressed) sound.toggleMute();
  if (input.anyKey) sound.unlock();

  if (state.phase === 'title') {
    if (input.confirmPressed || input.itemPressed || clicked(BUTTONS.start)) startCountdown();
  } else if (state.phase === 'countdown') {
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown);
    if (beep < state.countdownBeep && beep >= 1) { state.countdownBeep = beep; sound.beep(false); }
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.player.lapStart = 0;
      sound.beep(true);
      announce('GO! 🏁', 1.2, '#4ade80');
      if (input.throttle > 0) { // rocket start for holding the gas
        state.player.boost = 0.75;
        announce('🚀 ROCKET START!', 1.6, '#fb923c');
      }
    }
  } else if (state.phase === 'race' || state.phase === 'results') {
    if (input.pausePressed && state.phase === 'race') state.paused = !state.paused;
    if (input.restartPressed) startCountdown();
    else if (state.phase === 'results' &&
             (input.confirmPressed || clicked(BUTTONS.again))) startCountdown();
    else if (!state.paused) {
      // Two physics substeps keep bumps and slicks stable at any fps.
      stepRace(dt / 2);
      stepRace(dt / 2);
    }
  }
  // Particles always drift, even on menus.
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 1 - dt * 1.6; p.vy *= 1 - dt * 1.6;
    p.rot = (p.rot || 0) + dt * 6;
  }
  updateCamera(dt);
  sound.engine(state.player.speed / 500, state.player.boost > 0,
    state.phase === 'race' && !state.paused);
  input.clearPresses();
}

function fitCanvas() {
  const scale = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
addEventListener('resize', fitCanvas);
fitCanvas();

resetRace();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) applyShot(state, shot);
window.__game = state; // handy for automated play-testing

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) update(dt);
  render(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
