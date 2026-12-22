// render2.js — karts, HUD, minimap and the menu/results screens.
// Split from render.js only to keep each file readable; render.js calls
// into here for the foreground layer.

import { VIEW_W, VIEW_H, RACE, ITEMS, KEYS_HELP } from './config.js';
import { BUTTONS, formatTime } from './render.js';

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function panel(ctx, x, y, w, h, fill = 'rgba(13,20,40,0.82)') {
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.stroke();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'center', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// One kart, top-down: shadow, wheels, bodywork, seat, helmet, spoiler,
// boost flames, shield bubble, star sparkles and a name tag for rivals.
export function drawKart(ctx, kart, state) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(4, 7, 27, 17, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);
  const boosting = kart.boost > 0 || kart.star > 0;
  if (boosting && kart.speed > 60) {
    const flick = 26 + Math.sin(state.time * 42 + kart.id * 3) * 9;
    for (const side of [-9, 9]) {
      const g = ctx.createLinearGradient(-24, side, -24 - flick - 22, side);
      g.addColorStop(0, '#fff7cc'); g.addColorStop(0.4, '#f59e0b'); g.addColorStop(1, 'rgba(230,59,46,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-23, side - 6); ctx.lineTo(-24 - flick - 22, side); ctx.lineTo(-23, side + 6);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels (front pair steers).
  ctx.fillStyle = '#111827';
  for (const [wx, wy, front] of [[15, -17, 1], [15, 17, 1], [-15, -18, 0], [-15, 18, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steer * 0.42);
    rr(ctx, -8, -5, 16, 10, 4); ctx.fill();
    ctx.fillStyle = '#6b7280';
    ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.restore();
  }
  // Body: nose cone, side pods, floor.
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(16, -13); ctx.lineTo(-18, -15);
  ctx.lineTo(-24, -8); ctx.lineTo(-24, 8); ctx.lineTo(-18, 15); ctx.lineTo(16, 13);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(12, -8); ctx.lineTo(12, 8); ctx.closePath(); ctx.fill();
  rr(ctx, -14, -17, 22, 7, 3); ctx.fillStyle = kart.color; ctx.fill();
  rr(ctx, -14, 10, 22, 7, 3); ctx.fill();
  // Seat + driver: suit, arms to the wheel, helmet with visor stripe.
  rr(ctx, -16, -10, 18, 20, 6); ctx.fillStyle = '#1f2937'; ctx.fill();
  ctx.strokeStyle = kart.color; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -8); ctx.lineTo(9, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 8); ctx.lineTo(9, 6); ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.beginPath(); ctx.arc(10, 0, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(10, 0, 6.5, 0, Math.PI * 2); ctx.stroke();
  const helmet = ctx.createRadialGradient(-6, -4, 2, -4, 0, 12);
  helmet.addColorStop(0, '#ffffff'); helmet.addColorStop(0.35, kart.accent); helmet.addColorStop(1, kart.color);
  ctx.fillStyle = helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(17,24,39,0.85)';
  ctx.beginPath(); ctx.ellipse(2, 0, 5, 8, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
  // Rear spoiler on struts.
  ctx.fillStyle = '#111827';
  ctx.fillRect(-27, -4, 6, 3); ctx.fillRect(-27, 1, 6, 3);
  rr(ctx, -31, -19, 9, 38, 3); ctx.fillStyle = kart.color; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  if (kart.star > 0) {
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 5; i++) {
      const a = state.time * 7 + i * (Math.PI * 2 / 5);
      const sx = Math.cos(a) * 30, sy = Math.sin(a) * 24;
      text(ctx, '★', sx, sy, 17, '#fde047');
    }
  }
  ctx.restore();
  if (kart.shield > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const pulse = 40 + Math.sin(state.time * 5) * 3;
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, pulse);
    g.addColorStop(0, 'rgba(125,211,252,0.05)');
    g.addColorStop(0.85, 'rgba(56,189,248,0.18)');
    g.addColorStop(1, 'rgba(125,211,252,0.65)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(186,230,253,0.9)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }
  // Name tag (rivals) / marker (you), kept upright against the camera.
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.rotate(state.cam.angle + Math.PI / 2);
  if (kart.isPlayer) {
    const bob = Math.sin(state.time * 5) * 3;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(0, -40 + bob); ctx.lineTo(-10, -56 + bob); ctx.lineTo(10, -56 + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2; ctx.stroke();
  } else {
    text(ctx, kart.name, 0, -36, 15, 'rgba(255,255,255,0.92)');
  }
  ctx.restore();
}

export function drawHud(ctx, state) {
  const { player } = state;
  if (state.phase === 'title') return;
  // Lap counter + race clock, top-left.
  panel(ctx, 22, 20, 252, 104);
  text(ctx, `LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 148, 56, 44, '#ffd23f');
  text(ctx, `⏱ ${formatTime(state.raceTime)}   BEST ${formatTime(player.bestLap)}`, 148, 98, 19, '#e5e7eb');
  // Position, top-right, with the live standings under it.
  panel(ctx, VIEW_W - 274, 20, 252, 104);
  text(ctx, ORDINAL[player.place - 1] || `${player.place}`, VIEW_W - 148, 58, 52,
    player.place === 1 ? '#ffd23f' : '#ffffff');
  text(ctx, `of ${RACE.racers} racers`, VIEW_W - 148, 100, 19, '#e5e7eb');
  drawMinimap(ctx, state);
  drawStandings(ctx, state);
  // Speedometer, bottom-left.
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  panel(ctx, 22, VIEW_H - 284, 196, 96);
  text(ctx, `${kmh}`, 96, VIEW_H - 248, 46, player.boost > 0 ? '#fb923c' : '#fff');
  text(ctx, 'km/h', 168, VIEW_H - 236, 20, '#cbd5e1', 'left');
  // Drift charge meter.
  if (player.driftCharge > 0 || player.drifting) {
    rr(ctx, 38, VIEW_H - 210, 164, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fill();
    rr(ctx, 38, VIEW_H - 210, 164 * Math.min(1, player.driftCharge), 12, 6);
    ctx.fillStyle = player.driftCharge >= 1 ? '#fb923c' : '#38bdf8'; ctx.fill();
    text(ctx, player.driftCharge >= 1 ? 'MINI-TURBO READY!' : 'DRIFT…', 120, VIEW_H - 224, 15, '#bae6fd');
  }
  drawItemSlot(ctx, state);
  if (state.phase === 'race' || state.phase === 'countdown') drawTouchButtons(ctx, state);
  // Centre announcements: LAP 2!, FINAL LAP!, WRONG WAY, item names…
  if (state.message && state.time < state.messageUntil) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 14;
    text(ctx, state.message, VIEW_W / 2, 168, 54, state.messageColor || '#ffd23f');
    ctx.restore();
  }
  if (state.wrongWay && state.phase === 'race') {
    text(ctx, '⚠ WRONG WAY ⚠', VIEW_W / 2, 228, 34, '#f87171');
  }
}

function drawItemSlot(ctx, state) {
  const { player } = state;
  const x = VIEW_W - 150, y = 324;
  panel(ctx, x, y, 128, 128, 'rgba(13,20,40,0.88)');
  if (player.item) {
    const item = ITEMS[player.item];
    const pulse = 1 + Math.sin(state.time * 6) * 0.06;
    ctx.save();
    ctx.translate(x + 64, y + 50); ctx.scale(pulse, pulse);
    text(ctx, item.icon, 0, 0, 52, item.color);
    ctx.restore();
    text(ctx, item.label, x + 64, y + 96, 22, '#fff');
    text(ctx, 'SPACE', x + 64, y + 118, 14, '#94a3b8');
  } else {
    text(ctx, '?', x + 64, y + 52, 44, 'rgba(255,255,255,0.35)');
    text(ctx, 'NO ITEM', x + 64, y + 98, 17, 'rgba(255,255,255,0.5)');
    text(ctx, 'grab a box!', x + 64, y + 118, 14, '#94a3b8');
  }
}

function drawStandings(ctx, state) {
  const x = 22, y = 140;
  panel(ctx, x, y, 196, 30 + state.karts.length * 27, 'rgba(13,20,40,0.62)');
  text(ctx, 'STANDINGS', x + 98, y + 20, 16, '#facc15');
  state.standings.forEach((kart, i) => {
    const ry = y + 48 + i * 27;
    ctx.fillStyle = kart.color;
    rr(ctx, x + 14, ry - 9, 18, 18, 5); ctx.fill();
    text(ctx, `${i + 1}. ${kart.name}`, x + 42, ry, 18,
      kart.isPlayer ? '#ffd23f' : '#e5e7eb', 'left', kart.isPlayer ? 900 : 700);
    if (kart.finished) text(ctx, '🏁', x + 172, ry, 16, '#fff');
  });
}

function drawMinimap(ctx, state) {
  const { track } = state;
  const w = 252, h = 168, x = VIEW_W - 274, y = 140;
  panel(ctx, x, y, w, h, 'rgba(13,20,40,0.62)');
  const b = track.bounds, pad = 130;
  const sx = (w - 28) / (b.maxX - b.minX + pad * 2);
  const sy = (h - 28) / (b.maxY - b.minY + pad * 2);
  const s = Math.min(sx, sy);
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * s;
  const oy = y + h / 2 - ((b.minY + b.maxY) / 2) * s;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const px = ox + p.x * s, py = oy + p.y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  // Start line tick.
  const s0 = track.samples[0];
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(ox + s0.x * s - 5, oy + s0.y * s - 5, 10, 10);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(ox + kart.x * s, oy + kart.y * s, kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
    if (kart.isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
  }
}

function drawTouchButtons(ctx, state) {
  for (const b of state.input.buttons) {
    const held = state.input.held && state.input.held.has(b.id);
    rr(ctx, b.x, b.y, b.w, b.h, 18);
    ctx.fillStyle = held ? 'rgba(255,210,63,0.4)' : 'rgba(13,20,40,0.34)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, b.label.length > 2 ? 20 : 34,
      'rgba(255,255,255,0.85)');
  }
}

export function drawTitle(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, 'rgba(16,24,46,0.25)');
  g.addColorStop(0.55, 'rgba(16,24,46,0.55)');
  g.addColorStop(1, 'rgba(16,24,46,0.88)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  text(ctx, '🏎  SUNSET SPEEDWAY', VIEW_W / 2, 118, 84, '#ffd23f');
  ctx.restore();
  text(ctx, '8 karts · 3 laps · item boxes · drift mini-turbos · one finish line', VIEW_W / 2, 182, 27, '#ffffff');
  panel(ctx, 56, 226, 560, 330, 'rgba(13,20,40,0.78)');
  const lines = [
    ['🏁  THE RACE', 'Beat 7 AI rivals over 3 laps. Cross the FINISH gantry first!'],
    ['🎁  ITEM BOXES', 'Grab a glowing ? box: TURBO, SHIELD, SLICK or a rare STAR.'],
    ['💨  DRIFT', 'Hold SHIFT through corners, release for a mini-turbo boost.'],
    ['🗺  WATCH THE MAP', 'Live standings + minimap keep the whole pack in view.'],
  ];
  lines.forEach(([head, body], i) => {
    text(ctx, head, 92, 272 + i * 72, 25, '#7dd3fc', 'left');
    text(ctx, body, 92, 302 + i * 72, 19, '#e5e7eb', 'left', 600);
  });
  drawButton(ctx, BUTTONS.start, state);
  text(ctx, KEYS_HELP, 70, 712, 17, '#cbd5e1', 'left', 600);
  text(ctx, 'Touch: on-screen GAS / BRAKE / steer / DRIFT / ITEM buttons', 70, 742, 17, '#94a3b8', 'left', 600);
}

function drawButton(ctx, b, state) {
  const pulse = 1 + Math.sin(state.time * 4) * 0.015;
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(pulse, pulse);
  const g = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
  g.addColorStop(0, '#f97316'); g.addColorStop(1, '#e63b2e');
  rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 20);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, b.label, 0, 2, 36, '#ffffff');
  ctx.restore();
}

export function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  const label = state.countdown > 0.15 ? String(Math.min(3, n)) : 'GO!';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 20;
  text(ctx, label, VIEW_W / 2, 330, label === 'GO!' ? 130 : 170,
    label === 'GO!' ? '#4ade80' : '#ffd23f');
  ctx.restore();
  text(ctx, 'Hold ↑ to launch — feather it for a rocket start!', VIEW_W / 2, 452, 24, '#ffffff');
  // Start lights.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = state.countdown <= 3 - i ? '#e63b2e' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 70 + i * 70, 210, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 4; ctx.stroke();
  }
}

export function drawResults(ctx, state) {
  ctx.fillStyle = 'rgba(10,16,34,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const place = state.player.place;
  const headline = place === 1 ? '🏆 YOU WIN!' :
    place <= 3 ? `🏁 ${ORDINAL[place - 1]} — PODIUM!` : `🏁 ${ORDINAL[place - 1]} PLACE`;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 16;
  text(ctx, headline, VIEW_W / 2, 92, 72, place === 1 ? '#ffd23f' : '#ffffff');
  ctx.restore();
  text(ctx, `Your time ${formatTime(state.player.finishTime)} · best lap ${formatTime(state.player.bestLap)}`,
    VIEW_W / 2, 146, 25, '#e5e7eb');
  panel(ctx, 340, 182, 600, 52 + state.standings.length * 46);
  state.standings.forEach((kart, i) => {
    const y = 222 + i * 46;
    if (kart.isPlayer) {
      rr(ctx, 362, y - 20, 556, 40, 10);
      ctx.fillStyle = 'rgba(255,210,63,0.22)'; ctx.fill();
    }
    text(ctx, i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`, 410, y, 27, '#fff');
    ctx.fillStyle = kart.color;
    rr(ctx, 452, y - 13, 30, 26, 7); ctx.fill();
    text(ctx, kart.name, 500, y, 26, kart.isPlayer ? '#ffd23f' : '#ffffff', 'left');
    text(ctx, kart.finished ? formatTime(kart.finishTime) : 'DNF', 892, y, 24, '#cbd5e1', 'right');
  });
  drawButton(ctx, BUTTONS.again, state);
  text(ctx, 'or press ENTER', VIEW_W / 2, 742, 19, '#94a3b8', 'center', 600);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,16,34,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '⏸ PAUSED', VIEW_W / 2, 360, 72, '#ffffff');
  text(ctx, 'P resume · R restart · M mute', VIEW_W / 2, 432, 26, '#cbd5e1');
}
