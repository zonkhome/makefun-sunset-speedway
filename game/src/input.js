// input.js — keyboard, mouse and touch, unified into one input state.
//
// Keyboard: arrows/WASD drive, SHIFT drifts, SPACE fires the item,
// P pauses, R restarts, M mutes, ENTER confirms on menus.
// Mouse/touch: on-screen pedals and buttons (drawn by render.js) —
// hold the right side to accelerate, left/right pads steer, and the
// ITEM / DRIFT buttons sit under your thumbs. Clicking also presses
// the big menu buttons (START RACE, RACE AGAIN).

export function makeInput(canvas, view) {
  const keys = new Set();
  const touches = new Map(); // pointerId -> button id
  const input = {
    steer: 0, throttle: 0, brake: false, drift: false,
    itemPressed: false, confirmPressed: false,
    pausePressed: false, restartPressed: false, mutePressed: false,
    pointer: null, // last click {x, y} in view coords, consumed by main
    anyKey: false,
  };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ShiftLeft: 'drift', ShiftRight: 'drift', KeyX: 'drift',
  };
  addEventListener('keydown', (e) => {
    input.anyKey = true;
    if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); e.preventDefault(); }
    if (e.code === 'Space') { input.itemPressed = true; e.preventDefault(); }
    if (e.code === 'Enter') input.confirmPressed = true;
    if (e.code === 'KeyP' || e.code === 'Escape') input.pausePressed = true;
    if (e.code === 'KeyR') input.restartPressed = true;
    if (e.code === 'KeyM') input.mutePressed = true;
  });
  addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });

  // Touch buttons in view coordinates; render.js draws the same rects.
  input.buttons = [
    { id: 'left',  x: 36,   y: 640, w: 92, h: 92, label: '◀' },
    { id: 'right', x: 148,  y: 640, w: 92, h: 92, label: '▶' },
    { id: 'drift', x: 880,  y: 640, w: 92, h: 92, label: 'DRIFT' },
    { id: 'item',  x: 992,  y: 640, w: 92, h: 92, label: 'ITEM' },
    { id: 'gas',   x: 1104, y: 612, w: 120, h: 120, label: 'GAS' },
    { id: 'brake', x: 1104, y: 492, w: 120, h: 92, label: 'BRAKE' },
  ];
  const toView = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * view.w,
      y: (e.clientY - r.top) / r.height * view.h,
    };
  };
  canvas.addEventListener('pointerdown', (e) => {
    input.anyKey = true;
    const p = toView(e);
    input.pointer = p;
    for (const b of input.buttons) {
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        touches.set(e.pointerId, b.id);
        if (b.id === 'item') input.itemPressed = true;
      }
    }
    canvas.setPointerCapture?.(e.pointerId);
  });
  const release = (e) => touches.delete(e.pointerId);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // Fold keys + touches into the driving state; called once per frame.
  input.poll = () => {
    const held = new Set([...keys, ...touches.values()]);
    input.steer = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    input.throttle = held.has('up') || held.has('gas') ? 1 : 0;
    input.brake = held.has('down') || held.has('brake');
    input.drift = held.has('drift');
    input.held = held;
    return input;
  };
  // One-shot flags are cleared by main after it has acted on them.
  input.clearPresses = () => {
    input.itemPressed = input.confirmPressed = false;
    input.pausePressed = input.restartPressed = input.mutePressed = false;
    input.pointer = null;
  };
  return input;
}
