// items.js — the item game: glowing boxes on the road, a position-aware
// roulette, and the four things you can win from it.
//
//   TURBO  instant boost — the catch-up item.
//   SHIELD a bubble that eats one slick or star bump — the leader's friend.
//   SLICK  an oil patch dropped behind you; whoever touches it spins.
//   STAR   a few seconds fast and untouchable — rare, and only from behind.
//
// Boxes respawn after a few seconds so every lap has something to fight
// over. AI rivals run through the exact same code as the player.

import { RACE } from './config.js';

// Position-aware draw: `place` is 1..8. Leaders defend, trailers attack.
export function drawItem(place, rng = Math.random) {
  const r = rng();
  if (place === 1) return r < 0.55 ? 'slick' : r < 0.9 ? 'shield' : 'turbo';
  if (place <= 3) return r < 0.4 ? 'turbo' : r < 0.65 ? 'slick' : r < 0.92 ? 'shield' : 'star';
  if (place <= 6) return r < 0.55 ? 'turbo' : r < 0.75 ? 'shield' : r < 0.9 ? 'slick' : 'star';
  return r < 0.6 ? 'turbo' : r < 0.85 ? 'star' : 'shield';
}

// Fire the kart's held item. Returns a short event tag for sound/FX, or
// null if the kart's hands are empty.
export function useItem(kart, world) {
  if (!kart.item || kart.spin > 0) return null;
  const item = kart.item;
  kart.item = null;
  if (item === 'turbo') kart.boost = Math.max(kart.boost, 1.6);
  else if (item === 'shield') kart.shield = 9;
  else if (item === 'star') { kart.star = 4.2; kart.boost = Math.max(kart.boost, 4.2); }
  else if (item === 'slick') {
    world.slicks.push({
      x: kart.x - Math.cos(kart.angle) * 34,
      y: kart.y - Math.sin(kart.angle) * 34,
      owner: kart.id, age: 0, life: 26,
    });
  }
  return item;
}

// Per-step item world update: box pickups and respawns, slick ageing and
// spin-outs. `events` collects {type, kart} for the caller to sonify.
export function stepItems(track, karts, world, dt, events) {
  for (const row of track.itemRows) {
    for (const box of row) {
      if (box.taken > 0) { box.taken -= dt; continue; }
      for (const kart of karts) {
        if (kart.item || kart.finished) continue;
        const dx = kart.x - box.x, dy = kart.y - box.y;
        if (dx * dx + dy * dy < 34 * 34) {
          kart.item = drawItem(kart.place);
          box.taken = RACE.itemBoxRespawn;
          events.push({ type: 'pickup', kart, item: kart.item });
          break;
        }
      }
    }
  }
  for (let i = world.slicks.length - 1; i >= 0; i--) {
    const slick = world.slicks[i];
    slick.age += dt;
    if (slick.age > slick.life) { world.slicks.splice(i, 1); continue; }
    if (slick.age < 0.8) continue; // grace period for whoever dropped it
    for (const kart of karts) {
      if (kart.spin > 0 || kart.finished) continue;
      const dx = kart.x - slick.x, dy = kart.y - slick.y;
      if (dx * dx + dy * dy > 30 * 30) continue;
      world.slicks.splice(i, 1);
      if (kart.star > 0) {
        events.push({ type: 'slickShrug', kart });
      } else if (kart.shield > 0) {
        kart.shield = 0;
        events.push({ type: 'shieldPop', kart });
      } else {
        kart.spin = 1.15;
        kart.boost = 0;
        events.push({ type: 'spin', kart });
      }
      break;
    }
  }
}
