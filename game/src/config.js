// config.js — every tuning knob for Sunset Speedway in one place:
// canvas size, race format, kart handling, item balance and the eight
// racers who line up on the grid (you plus seven AI rivals).

export const VIEW_W = 1280;
export const VIEW_H = 800;

export const RACE = {
  laps: 3,               // a full Grand Prix here is three laps
  racers: 8,             // grid slots: 2 columns x 4 rows
  countdownSeconds: 3,   // 3 · 2 · 1 · GO!
  itemBoxRespawn: 6,     // seconds before a taken item box returns
};

export const KART = {
  radius: 17,            // collision circle, world units
  accel: 330,            // engine push, units/s^2
  brake: 460,
  reverseMax: 120,
  topSpeed: 392,         // on tarmac, no boost
  boostTopSpeed: 545,    // while a Turbo / drift mini-turbo burns
  offroadTopSpeed: 185,  // grass and sand bog you down
  steerRate: 2.85,       // radians/s at full lock
  grip: 9.5,             // lateral velocity killed per second
  driftGrip: 2.1,        // ...unless you are drifting
  driftChargeTime: 0.85, // seconds of drift to earn a mini-turbo
  spinTime: 1.15,        // seconds lost when you hit a slick
};

// The grid. `skill` scales an AI rival's pace and cornering bravery;
// `lane` is its preferred offset from the racing line. You are racer 0.
export const RACERS = [
  { name: 'YOU',   color: '#e63b2e', accent: '#ffd23f', skill: 1.00, lane: 0 },
  { name: 'PIP',   color: '#2e9be6', accent: '#ffffff', skill: 0.985, lane: -34 },
  { name: 'MANGO', color: '#f59e0b', accent: '#7c2d12', skill: 0.975, lane: 30 },
  { name: 'VERA',  color: '#8b5cf6', accent: '#f5d0fe', skill: 0.965, lane: -18 },
  { name: 'BOLT',  color: '#22c55e', accent: '#052e16', skill: 0.955, lane: 42 },
  { name: 'NOVA',  color: '#ec4899', accent: '#ffffff', skill: 0.945, lane: -44 },
  { name: 'RUSTY', color: '#a16207', accent: '#fef3c7', skill: 0.93, lane: 14 },
  { name: 'ECHO',  color: '#14b8a6', accent: '#042f2e', skill: 0.92, lane: -8 },
];

// Items you can pick up from the glowing boxes on track. The roulette
// favours racers who are behind: leaders mostly draw Slicks to defend,
// tail-enders draw Turbos to catch up (see items.js drawItem).
export const ITEMS = {
  turbo:  { label: 'TURBO',  icon: '»', color: '#f97316', blurb: 'Boost! Space / tap ITEM' },
  shield: { label: 'SHIELD', icon: '◉', color: '#38bdf8', blurb: 'Blocks one slick or bump' },
  slick:  { label: 'SLICK',  icon: '●', color: '#a3e635', blurb: 'Drops an oil slick behind you' },
  star:   { label: 'STAR',   icon: '★', color: '#facc15', blurb: 'Briefly fast and untouchable' },
};

export const KEYS_HELP =
  '↑/W accelerate · ↓/S brake · ←→/AD steer · SHIFT drift · SPACE item · P pause · R restart · M mute';
