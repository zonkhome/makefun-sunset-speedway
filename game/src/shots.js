// shots.js — deterministic screenshot scenes (?shot=grid|race|items|
// finish). Each one poses the real game state — same karts, track, HUD
// and renderer as live play — then freezes the simulation so the four
// hand-in screenshots are identical on every capture. They are chosen to
// show what the bounty asks for: karts on the grid, the track, item
// boxes you pick up, the lap counter, and a finish you cross first.

import { RACE } from './config.js';
import { pointAt } from './track.js';

// Park a kart at a track sample + lane, facing along the road, with a
// given race progress (in samples) so laps/standings read correctly.
function pose(state, kart, sample, lane, progress, speed = 0) {
  const m = state.track.samples.length;
  const idx = ((Math.round(sample) % m) + m) % m;
  const p = pointAt(state.track, idx, lane);
  kart.x = p.x; kart.y = p.y;
  kart.angle = Math.atan2(p.ty, p.tx);
  kart.vx = p.tx * speed; kart.vy = p.ty * speed;
  kart.speed = speed;
  kart.sample = idx;
  kart.lateral = lane;
  kart.progress = progress;
  kart.steer = 0; kart.throttle = speed > 0 ? 1 : 0;
}

// Offsets in samples behind the player (negative = ahead of you).
function posePack(state, centreSample, centreProgress, offsets) {
  const lanes = [0, -46, 44, -24, 26, -58, 58, 8];
  state.karts.forEach((kart, i) => {
    pose(state, kart, centreSample - offsets[i], lanes[i],
      centreProgress - offsets[i], 330 - i * 7);
  });
}

function confetti(state, x, y, count) {
  const colors = ['#ffd23f', '#e63b2e', '#38bdf8', '#4ade80', '#f472b6'];
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996, d = 30 + (i % 9) * 26; // golden-angle scatter
    state.particles.push({
      x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7,
      vx: 0, vy: 0, life: 1.4, maxLife: 1.5, size: 7 + (i % 4) * 2,
      color: colors[i % colors.length], shape: 'rect', front: true, rot: a,
    });
  }
}

export function applyShot(state, name) {
  const m = state.track.samples.length;
  state.frozen = true;
  state.time = 12.0; // fixed animation phase for every capture

  if (name === 'grid') {
    // Title over the starting grid: 8 karts, FINISH gantry ahead.
    state.phase = 'title';
    state.raceTime = 0;
  } else if (name === 'race') {
    // Lap 2, mid-pack battle through the infield, drifting with a
    // charged mini-turbo and a TURBO in hand; item boxes ahead.
    state.phase = 'race';
    const centre = Math.floor(m * 0.335);
    posePack(state, centre, m + centre, [0, -7, 8, 16, 24, 32, 40, 48]);
    const p = state.player;
    p.angle += 0.38;                       // mid-drift slide
    p.drifting = true; p.driftCharge = 1.2; p.steer = 1;
    p.item = 'turbo'; p.boost = 0.9;
    state.raceTime = 26.4;
    p.bestLap = 21.4;
    state.message = 'LAP 2!';
    state.messageUntil = state.time + 5;
    for (let i = 0; i < 26; i++) {         // drift smoke trail
      state.particles.push({
        x: p.x - Math.cos(p.angle) * (16 + i * 7) + Math.sin(i * 2.7) * 9,
        y: p.y - Math.sin(p.angle) * (16 + i * 7) + Math.cos(i * 2.1) * 9,
        vx: 0, vy: 0, life: 0.55 - i * 0.012, maxLife: 0.55,
        size: 8 + i * 0.55, color: i % 3 ? '#e5e7eb' : '#fb923c',
        shape: 'circle', front: false, grow: true,
      });
    }
  } else if (name === 'items') {
    // Lap 2 on the top sweep: shield up, STAR in hand, a row of glowing
    // item boxes dead ahead and rivals either side.
    state.phase = 'race';
    const rowSample = state.track.itemRows[2][0].sample;
    posePack(state, rowSample - 17, m + rowSample - 17, [0, -6, 7, 14, 21, 28, 35, 42]);
    const p = state.player;
    p.shield = 6; p.item = 'star'; p.boost = 1.1;
    state.karts[2].item = 'slick';
    state.slicks.push({
      x: state.karts[5].x - 60, y: state.karts[5].y + 30,
      owner: 5, age: 2, life: 26,
    });
    state.raceTime = 33.9;
    p.bestLap = 21.1;
    state.message = '★ STAR!';
    state.messageColor = '#facc15';
    state.messageUntil = state.time + 5;
  } else if (name === 'finish') {
    // The moment that matters: you cross the FINISH gantry first on
    // lap 3, confetti in the air, the pack strung out behind.
    state.phase = 'race';
    posePack(state, 7, RACE.laps * m + 7, [0, 9, 17, 25, 34, 43, 52, 61]);
    const p = state.player;
    p.boost = 1.2; p.item = null;
    p.finished = true;
    p.finishTime = 63.8;
    p.bestLap = 20.7;
    state.raceTime = 63.8;
    state.message = '🏆 FINISH — 1st!';
    state.messageUntil = state.time + 5;
    confetti(state, p.x, p.y, 110);
  } else {
    state.frozen = false;
    return;
  }
  state.recomputeStandings();
  if (name === 'finish') state.player.place = 1;
  // Camera exactly as live play would frame it.
  const p = state.player;
  state.cam.x = p.x + Math.cos(p.angle) * 80;
  state.cam.y = p.y + Math.sin(p.angle) * 80;
  if (name === 'grid') { // shift the grid right, clear of the title panel
    const s = state.track.samples[p.sample];
    state.cam.x -= s.nx * 330;
    state.cam.y -= s.ny * 330;
  }
  state.cam.angle = p.angle;
  state.cam.zoom = name === 'grid' ? 0.84 : 0.96;
}
