// kart.js — kart physics and the AI rivals.
//
// Physics is a small arcade model: velocity is split into forward and
// lateral parts each step; grip bleeds the lateral part away, so the
// kart goes where it points — until you hold DRIFT through a corner,
// which drops the grip, lets the tail slide, and charges a mini-turbo
// that fires when you release. Grass caps your speed, boosts raise the
// cap, and a slick spins you out (unless a shield or star saves you).
//
// AI rivals steer for a point ahead on their lane, brake for curvature,
// wobble their lane to hunt item boxes and avoid slicks, use items on a
// timer, and rubber-band very gently so the pack stays a race.

import { KART, RACERS } from './config.js';
import { pointAt, nearestSample } from './track.js';

export function makeKart(track, racerIndex, gridSlot) {
  const def = RACERS[racerIndex];
  // Grid: two columns behind the start line, staggered like a real grid.
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const sample = track.samples.length - 6 - row * 4;
  const lane = col === 0 ? -42 : 42;
  const p = pointAt(track, sample, lane);
  return {
    id: racerIndex, name: def.name, color: def.color, accent: def.accent,
    skill: def.skill, homeLane: def.lane, isPlayer: racerIndex === 0,
    x: p.x, y: p.y, vx: 0, vy: 0, angle: Math.atan2(p.ty, p.tx),
    sample, lateral: lane, progress: -6 - row * 4, // samples past the line
    lap: 1, finished: false, finishTime: 0, place: gridSlot + 1,
    steer: 0, throttle: 0, braking: false, drifting: false, driftCharge: 0,
    boost: 0, shield: 0, star: 0, spin: 0, item: null, itemTimer: 0,
    aiLane: def.lane, aiThink: Math.random() * 0.4, offroad: false,
    speed: 0, bestLap: 0, lapStart: 0, wheelSpin: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// One physics step. `input` = {steer:-1..1, throttle:0..1, brake, drift}.
export function stepKart(track, kart, input, dt) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;

  kart.offroad = Math.abs(kart.lateral) > track.half;
  const boosting = kart.boost > 0 || kart.star > 0;
  let top = boosting ? KART.boostTopSpeed : KART.topSpeed;
  if (kart.offroad && !boosting) top = KART.offroadTopSpeed;
  if (!kart.isPlayer) top *= kart.skill;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 9 * Math.min(1, kart.spin);
    fwd *= Math.max(0, 1 - dt * 3.2);
    lat *= Math.max(0, 1 - dt * 3.2);
  } else {
    // Steering bites harder at speed, and drifting turns sharper.
    const speedFactor = clamp(Math.abs(fwd) / 150, 0, 1);
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fwd > 165;
    kart.drifting = wantDrift;
    kart.angle += input.steer * KART.steerRate * speedFactor * dt *
      (kart.drifting ? 1.45 : 1) * (fwd < 0 ? -1 : 1);
    if (kart.drifting) {
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt / KART.driftChargeTime);
    } else if (kart.driftCharge > 0) {
      if (kart.driftCharge >= 1) kart.boost = Math.max(kart.boost, 0.9); // mini-turbo!
      kart.driftCharge = 0;
    }
    if (input.throttle > 0) fwd += KART.accel * input.throttle * dt * (boosting ? 1.5 : 1);
    if (input.brake) {
      fwd -= (fwd > 12 ? KART.brake : KART.accel * 0.55) * dt;
      fwd = Math.max(fwd, -KART.reverseMax);
    }
  }

  // Drag toward the current top speed; grip kills lateral slide.
  if (fwd > top) fwd = Math.max(top, fwd - dt * 340);
  fwd -= fwd * dt * 0.32;
  const grip = kart.drifting ? KART.driftGrip : KART.grip;
  lat *= Math.max(0, 1 - grip * dt);

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = fwd;
  kart.wheelSpin += fwd * dt * 0.09;
  kart.steer = input.steer;
  kart.throttle = input.throttle;
  kart.braking = !!input.brake;
  if (kart.boost > 0) kart.boost -= dt;
  if (kart.shield > 0) kart.shield -= dt;
  if (kart.star > 0) kart.star -= dt;

  // Track progress: nearest sample in a window around the last one.
  const near = nearestSample(track, kart.x, kart.y, kart.sample);
  const m = track.samples.length;
  let delta = near.index - kart.sample;
  if (delta > m / 2) delta -= m;
  if (delta < -m / 2) delta += m;
  kart.progress += delta;
  kart.sample = near.index;
  kart.lateral = near.lateral;
}

// Soft kart-to-kart bumps: overlapping karts push apart and trade a
// little speed; a star kart barges through and spins whoever it touches.
export function collideKarts(karts, onBump) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = KART.radius * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.42;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
        if (onBump) onBump(a, b, -rel);
      }
      if (a.star > 0 && b.star <= 0 && b.shield <= 0) b.spin = Math.max(b.spin, 0.8);
      if (b.star > 0 && a.star <= 0 && a.shield <= 0) a.spin = Math.max(a.spin, 0.8);
    }
  }
}

// AI brain: returns the same input shape the player's keyboard produces.
// `world` gives it the item boxes, slicks and the player's progress for
// gentle rubber-banding.
export function aiInput(track, kart, world, dt) {
  kart.aiThink -= dt;
  if (kart.aiThink <= 0) {
    kart.aiThink = 0.35 + Math.random() * 0.3;
    // Hunt a nearby item box if empty-handed; otherwise hold a lane.
    let targetLane = kart.homeLane + Math.sin(world.time * 0.23 + kart.id * 2.1) * 16;
    if (!kart.item) {
      for (const row of track.itemRows) {
        for (const box of row) {
          if (box.taken > 0) continue;
          const ahead = (box.sample - kart.sample + track.samples.length) % track.samples.length;
          if (ahead > 4 && ahead < 42) targetLane = box.lane;
        }
      }
    }
    // Swerve away from a slick dead ahead.
    for (const slick of world.slicks) {
      const dx = slick.x - kart.x, dy = slick.y - kart.y;
      const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
      const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
      if (ahead > 30 && ahead < 150 && Math.abs(side) < 42) {
        targetLane = clamp(kart.lateral + (side > 0 ? -70 : 70), -72, 72);
      }
    }
    kart.aiLane = targetLane;
    // Use a held item after a short, human-feeling delay.
    if (kart.item && kart.itemTimer <= 0) kart.itemTimer = 0.7 + Math.random() * 1.6;
  }

  // Aim at a point ahead on the lane; look further at speed.
  const look = 9 + Math.abs(kart.speed) * 0.055;
  const target = pointAt(track, kart.sample + look, kart.aiLane);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleWrap(want - kart.angle);
  const steer = clamp(diff * 2.4, -1, 1);

  // Brake for curvature ahead; braver rivals brake later.
  let curve = 0;
  for (let o = 4; o < 26; o += 4) {
    curve = Math.max(curve, Math.abs(track.samples[(kart.sample + o) % track.samples.length].curve));
  }
  let pace = 1 - clamp(curve * 1.15, 0, 0.52) * (1.12 - kart.skill);
  // Gentle rubber-band around the player keeps the race honest but close.
  const gap = kart.progress - world.playerProgress;
  pace *= clamp(1 - gap * 0.00045, 0.93, 1.07);
  const targetSpeed = KART.topSpeed * kart.skill * pace;
  const throttle = kart.speed < targetSpeed ? 1 : 0;
  const brake = kart.speed > targetSpeed + 55 && Math.abs(diff) > 0.35;
  const drift = Math.abs(curve) > 0.42 && kart.speed > 240 && Math.random() < 0.7;
  return { steer, throttle, brake, drift };
}
