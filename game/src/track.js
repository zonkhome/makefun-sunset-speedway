// track.js — Sunset Speedway itself: a closed Catmull-Rom spline through
// hand-placed control points (a fast bottom straight, a tightening
// right-hander, an infield hairpin, a sweeping top section and a downhill
// left back to the line), resampled into evenly spaced points that carry
// tangent, normal and curvature. Physics, AI, lap counting, the minimap
// and rendering all read this one sample table, so they can never
// disagree about where the road is.

export const TRACK_WIDTH = 196; // full tarmac width, world units

// Control points, clockwise from the start/finish straight (bottom).
const CONTROL = [
  [0, 830], [620, 830], [1080, 730], [1340, 420], [1220, 90],
  [860, -10], [740, -330], [960, -660], [640, -880], [90, -800],
  [-430, -920], [-920, -750], [-800, -410], [-1120, -140],
  [-1360, 210], [-1160, 580], [-720, 770], [-360, 830],
];

// Deterministic RNG (mulberry32) so scenery is identical every load —
// and therefore in every screenshot.
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  // Dense spline walk, then resample to even ~14-unit spacing.
  const dense = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < 60; s++) dense.push(catmull(p0, p1, p2, p3, s / 60));
  }
  const samples = [];
  let acc = 0, prev = dense[dense.length - 1];
  for (const p of dense) {
    acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
    if (acc >= 14 || samples.length === 0) { samples.push({ x: p[0], y: p[1] }); acc = 0; }
  }
  const m = samples.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 1) % m], c = samples[(i - 1 + m) % m];
    const dx = b.x - c.x, dy = b.y - c.y, len = Math.hypot(dx, dy) || 1;
    a.tx = dx / len; a.ty = dy / len;      // tangent (direction of travel)
    a.nx = -a.ty; a.ny = a.tx;             // left normal
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Curvature: heading change over the next few samples; AI braking and
  // the "racing line" both key off this.
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 7) % m];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    a.curve = Math.atan2(cross, dot);
  }

  const track = {
    samples, length, width: TRACK_WIDTH, half: TRACK_WIDTH / 2,
    itemRows: [], scenery: [], billboards: [], bounds: null,
  };
  placeItemRows(track);
  placeScenery(track);
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  track.bounds = { minX, minY, maxX, maxY };
  return track;
}

// Item boxes sit in rows of four across the road at five points a lap:
// after the start straight, before the hairpin, on the top sweep, at the
// downhill left and on the run to the line. Risk/reward: the outer boxes
// are off the racing line.
function placeItemRows(track) {
  const m = track.samples.length;
  for (const frac of [0.10, 0.30, 0.52, 0.72, 0.90]) {
    const idx = Math.floor(frac * m) % m;
    const row = [];
    for (const lane of [-66, -22, 22, 66]) {
      const p = pointAt(track, idx, lane);
      row.push({ x: p.x, y: p.y, sample: idx, lane, taken: 0, phase: lane * 0.05 });
    }
    track.itemRows.push(row);
  }
}

// Trees, pines, rocks and flower patches scattered with a seeded RNG,
// kept clear of the tarmac; plus grandstands by the start line and
// sponsor billboards on the outside of the big corners.
function placeScenery(track) {
  const rng = makeRng(20261222);
  const clearOfRoad = (x, y, pad) => {
    for (let i = 0; i < track.samples.length; i += 4) {
      const s = track.samples[i];
      const dx = s.x - x, dy = s.y - y;
      if (dx * dx + dy * dy < pad * pad) return false;
    }
    return true;
  };
  let guard = 0;
  while (track.scenery.length < 340 && guard++ < 6000) {
    const x = -1650 + rng() * 3300, y = -1180 + rng() * 2360;
    if (!clearOfRoad(x, y, track.half + 55)) continue;
    const r = rng();
    track.scenery.push({
      x, y, size: 0.7 + rng() * 0.9, rot: rng() * Math.PI * 2,
      kind: r < 0.52 ? 'pine' : r < 0.78 ? 'tree' : r < 0.9 ? 'rock' : 'flowers',
      hue: rng(),
    });
  }
  const m = track.samples.length;
  const boards = [
    [0.045, 1, 'SUNSET GP'], [0.24, 1, 'TURBO!'], [0.44, -1, 'DRIFT → BOOST'],
    [0.63, 1, 'LAP 3 = GLORY'], [0.83, -1, 'KART CO.'], [0.97, 1, 'FINISH →'],
  ];
  for (const [frac, side, text] of boards) {
    const idx = Math.floor(frac * m) % m;
    const p = pointAt(track, idx, side * (track.half + 95));
    const s = track.samples[idx];
    track.billboards.push({ x: p.x, y: p.y, angle: Math.atan2(s.ty, s.tx), text });
  }
}

// World position at a (possibly fractional) sample index and lane offset.
export function pointAt(track, sampleFloat, lane = 0) {
  const m = track.samples.length;
  const i = ((Math.floor(sampleFloat) % m) + m) % m;
  const j = (i + 1) % m, f = sampleFloat - Math.floor(sampleFloat);
  const a = track.samples[i], b = track.samples[j];
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f;
  const tx = a.tx + (b.tx - a.tx) * f, ty = a.ty + (b.ty - a.ty) * f;
  return { x: x + nx * lane, y: y + ny * lane, tx, ty, nx, ny };
}

// Nearest sample to (x, y), searching a window around a hint index so a
// kart can never "teleport" its progress to a parallel part of the track
// (the anti-shortcut rule lap counting relies on).
export function nearestSample(track, x, y, hint, window = 46) {
  const m = track.samples.length;
  let best = hint, bestD = Infinity;
  for (let o = -window; o <= window; o++) {
    const i = (((hint + o) % m) + m) % m;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  const s = track.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, dist: Math.sqrt(bestD) };
}
