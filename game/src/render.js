// render.js — everything you see. A rotating chase camera keeps your
// kart pointing up-screen; the world is drawn in layers: sunset grass
// with mowing stripes, sand run-offs, the asphalt ribbon with red/white
// kerbs, start-line checker and grid slots, glowing item boxes, oil
// slicks, trees/rocks/grandstands/billboards, then the eight karts with
// shadows, boost flames, drift smoke and shield bubbles. HUD, minimap,
// title, countdown and results screens are drawn in screen space.

import { VIEW_W, VIEW_H, RACE } from './config.js';
import { drawKart, drawHud, drawTitle, drawCountdown, drawResults, drawPaused } from './render2.js';

export const BUTTONS = {
  start: { x: 70, y: 592, w: 470, h: 76, label: '▶  START RACE' },
  again: { x: 440, y: 648, w: 400, h: 68, label: '↻  RACE AGAIN' },
};

export function formatTime(sec) {
  if (!sec || sec <= 0) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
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

export function render(ctx, state) {
  const { track, karts, player } = state;
  drawGrass(ctx, state);
  ctx.save();
  // Camera: player near centre, heading up, zoom eases out with speed.
  ctx.translate(VIEW_W / 2, VIEW_H * 0.56);
  ctx.scale(state.cam.zoom, state.cam.zoom);
  ctx.rotate(-state.cam.angle - Math.PI / 2);
  ctx.translate(-state.cam.x, -state.cam.y);
  drawSand(ctx, track);
  drawTrack(ctx, track, state);
  drawItemBoxes(ctx, track, state);
  drawSlicks(ctx, state);
  drawScenery(ctx, track);
  drawBillboards(ctx, track);
  drawParticles(ctx, state, false);
  for (const kart of [...karts].sort((a, b) => a.y - b.y)) drawKart(ctx, kart, state);
  drawParticles(ctx, state, true);
  ctx.restore();
  drawHud(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'countdown') drawCountdown(ctx, state);
  if (state.phase === 'results') drawResults(ctx, state);
  if (state.paused && state.phase === 'race') drawPaused(ctx);
}

function drawGrass(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#3f9e4d'); g.addColorStop(1, '#2c7a3a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mowing stripes that scroll/rotate with the world.
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H * 0.56);
  ctx.rotate(-state.cam.angle - Math.PI / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  const off = ((state.cam.x % 220) + 220) % 220;
  for (let x = -VIEW_W; x < VIEW_W; x += 220) ctx.fillRect(x - off, -VIEW_H, 110, VIEW_H * 2);
  ctx.restore();
}

function ribbon(ctx, track, halfWidth, style) {
  const s = track.samples, m = s.length;
  ctx.fillStyle = style;
  ctx.beginPath();
  for (let i = 0; i <= m; i++) {
    const p = s[i % m];
    const x = p.x + p.nx * halfWidth, y = p.y + p.ny * halfWidth;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = m; i >= 0; i--) {
    const p = s[i % m];
    ctx.lineTo(p.x - p.nx * halfWidth, p.y - p.ny * halfWidth);
  }
  ctx.closePath(); ctx.fill();
}

function drawSand(ctx, track) {
  ribbon(ctx, track, track.half + 46, '#e3c98f');   // sand run-off apron
  ribbon(ctx, track, track.half + 14, '#cbb27a');
}

function drawTrack(ctx, track, state) {
  const s = track.samples, m = s.length, half = track.half;
  ribbon(ctx, track, half, '#3d4451');              // asphalt
  ribbon(ctx, track, half - 6, '#454e5e');
  // Red/white kerbs on both edges.
  for (let i = 0; i < m; i += 2) {
    const a = s[i], b = s[(i + 2) % m];
    ctx.fillStyle = (i / 2) % 2 ? '#e63b2e' : '#f8fafc';
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * half * side, a.y + a.ny * half * side);
      ctx.lineTo(b.x + b.nx * half * side, b.y + b.ny * half * side);
      ctx.lineTo(b.x + b.nx * (half - 11) * side, b.y + b.ny * (half - 11) * side);
      ctx.lineTo(a.x + a.nx * (half - 11) * side, a.y + a.ny * (half - 11) * side);
      ctx.closePath(); ctx.fill();
    }
  }
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 4;
  ctx.setLineDash([26, 30]); ctx.beginPath();
  for (let i = 0; i <= m; i++) {
    const p = s[i % m];
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke(); ctx.setLineDash([]);
  drawStartLine(ctx, track, state);
}

function drawStartLine(ctx, track, state) {
  const s0 = track.samples[0], half = track.half;
  // Chequered finish strip across the road.
  const cols = 10, rows = 2, cw = (half * 2) / cols, ch = 13;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lane = -half + cw * (c + 0.5);
      const along = (r - 0.5) * ch;
      ctx.save();
      ctx.translate(s0.x + s0.nx * lane + s0.tx * along, s0.y + s0.ny * lane + s0.ty * along);
      ctx.rotate(Math.atan2(s0.ty, s0.tx));
      ctx.fillStyle = (r + c) % 2 ? '#111827' : '#f8fafc';
      ctx.fillRect(-ch / 2, -cw / 2, ch, cw);
      ctx.restore();
    }
  }
  // Grid slot outlines behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
  for (let slot = 0; slot < RACE.racers; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const idx = (track.samples.length - 6 - row * 4) % track.samples.length;
    const smp = track.samples[idx], lane = col === 0 ? -42 : 42;
    ctx.save();
    ctx.translate(smp.x + smp.nx * lane, smp.y + smp.ny * lane);
    ctx.rotate(Math.atan2(smp.ty, smp.tx));
    ctx.strokeRect(-30, -24, 60, 48);
    ctx.restore();
  }
  // Finish gantry: two posts and a banner you cross under.
  const ang = Math.atan2(s0.ty, s0.tx);
  ctx.save();
  ctx.translate(s0.x, s0.y); ctx.rotate(ang);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-7, -half - 26, 14, 30);
  ctx.fillRect(-7, half - 4, 14, 30);
  const grad = ctx.createLinearGradient(0, -half, 0, half);
  grad.addColorStop(0, '#e63b2e'); grad.addColorStop(0.5, '#f59e0b'); grad.addColorStop(1, '#e63b2e');
  ctx.fillStyle = grad;
  rr(ctx, -26, -half - 8, 52, half * 2 + 16, 10); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  text(ctx, '★  F I N I S H  ★', 0, 0, 34, '#ffffff');
  ctx.restore();
  // Chequered flags on the posts, waving with time.
  for (const side of [-1, 1]) {
    const wave = Math.sin(state.time * 6 + side) * 4;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111827' : '#f8fafc';
      ctx.fillRect(-4 + c * 9, side * (half + 18) + r * 8 + (c === 3 ? wave : 0), 9, 8);
    }
  }
  ctx.restore();
}

function drawItemBoxes(ctx, track, state) {
  for (const row of track.itemRows) {
    for (const box of row) {
      if (box.taken > 0) continue;
      const bob = Math.sin(state.time * 3.2 + box.phase) * 4;
      const spin = state.time * 2.4 + box.phase;
      ctx.save();
      ctx.translate(box.x, box.y + bob * 0.3);
      // Glow + shadow.
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
      glow.addColorStop(0, 'rgba(125,211,252,0.55)');
      glow.addColorStop(1, 'rgba(125,211,252,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(0, 20 - bob * 0.3, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
      // Spinning glass cube (squashed by its spin for a 3D feel).
      ctx.scale(Math.max(0.35, Math.abs(Math.cos(spin))), 1);
      const g = ctx.createLinearGradient(-20, -20, 20, 20);
      g.addColorStop(0, 'rgba(186,230,253,0.95)');
      g.addColorStop(0.5, 'rgba(56,189,248,0.75)');
      g.addColorStop(1, 'rgba(167,139,250,0.9)');
      rr(ctx, -21, -21, 42, 42, 9);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 3; ctx.stroke();
      text(ctx, '?', 0, 2, 34, '#ffffff');
      ctx.restore();
    }
  }
}

function drawSlicks(ctx, state) {
  for (const slick of state.slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(17,24,39,0.88)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 22, slick.x * 0.01, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(163,230,53,0.35)';
    ctx.beginPath(); ctx.ellipse(-8, -6, 13, 7, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(125,211,252,0.4)';
    ctx.beginPath(); ctx.ellipse(10, 7, 9, 5, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawScenery(ctx, track) {
  for (const item of track.scenery) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rot);
    ctx.scale(item.size, item.size);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(7, 9, 24, 10, 0.4, 0, Math.PI * 2); ctx.fill();
    if (item.kind === 'pine') {
      for (const [ox, oy, r, c] of [[0, 6, 27, '#14532d'], [-6, -2, 21, '#166534'],
          [7, -6, 16, '#15803d'], [0, -12, 11, '#22c55e']]) {
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(-6, -14, 7, 0, Math.PI * 2); ctx.fill();
    } else if (item.kind === 'tree') {
      const greens = ['#16a34a', '#65a30d', '#059669', '#84cc16'];
      ctx.fillStyle = greens[Math.floor(item.hue * greens.length)];
      for (const [ox, oy, r] of [[-13, 4, 19], [13, 5, 18], [0, -12, 21], [0, 2, 17]]) {
        ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(-7, -10, 10, 0, Math.PI * 2); ctx.fill();
    } else if (item.kind === 'rock') {
      ctx.fillStyle = '#9ca3af';
      ctx.beginPath();
      ctx.moveTo(-20, 12); ctx.lineTo(-10, -14); ctx.lineTo(12, -17);
      ctx.lineTo(22, 8); ctx.lineTo(8, 15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d1d5db';
      ctx.beginPath();
      ctx.moveTo(-10, -14); ctx.lineTo(12, -17); ctx.lineTo(6, -2); ctx.lineTo(-4, 0);
      ctx.closePath(); ctx.fill();
    } else { // flower patch
      const cols = ['#f472b6', '#facc15', '#ffffff', '#fb923c'];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, d = 6 + (i % 3) * 8;
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  drawGrandstand(ctx, track);
}

function drawGrandstand(ctx, track) {
  // Crowd stand outside the start straight, plus a pit building.
  const s = track.samples[14];
  ctx.save();
  ctx.translate(s.x + s.nx * (track.half + 150), s.y + s.ny * (track.half + 150));
  ctx.rotate(Math.atan2(s.ty, s.tx));
  rr(ctx, -170, -52, 340, 104, 10);
  ctx.fillStyle = '#334155'; ctx.fill();
  const crowd = ['#f87171', '#fbbf24', '#60a5fa', '#a78bfa', '#34d399', '#f9a8d4'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = crowd[(i * 7 + row * 3) % crowd.length];
      ctx.beginPath();
      ctx.arc(-158 + i * 9.6, -34 + row * 17, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  rr(ctx, -182, -66, 364, 20, 8);
  ctx.fillStyle = '#e63b2e'; ctx.fill();
  text(ctx, 'SUNSET SPEEDWAY', 0, -56, 17, '#fff');
  ctx.restore();
}

function drawBillboards(ctx, track) {
  for (const board of track.billboards) {
    ctx.save();
    ctx.translate(board.x, board.y);
    ctx.rotate(Math.cos(board.angle) < 0 ? board.angle + Math.PI : board.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    rr(ctx, -86, -20, 178, 52, 8); ctx.fill();
    rr(ctx, -92, -28, 184, 54, 8);
    ctx.fillStyle = '#0f2a52'; ctx.fill();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; ctx.stroke();
    text(ctx, board.text, 0, 0, 27, '#fde68a');
    ctx.restore();
  }
}

function drawParticles(ctx, state, front) {
  for (const p of state.particles) {
    if (!!p.front !== front) continue;
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot || 0);
    ctx.fillStyle = p.color;
    if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    else { ctx.beginPath(); ctx.arc(0, 0, p.size * (p.grow ? 2 - a : 1), 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
