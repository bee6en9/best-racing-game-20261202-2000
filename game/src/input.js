// Keyboard + mouse/pointer input, with buffering: a steer or brake press
// that lands a few frames before a corner is still executed when the corner
// arrives, instead of being eaten. The game reads a plain object each step
// ({ throttle, brake, steer, drift }) so the physics never touches the DOM.
//
// Keys: arrows / WASD to drive, Space handbrake, P pause, R restart,
// Enter confirm, M mute. Clicking the canvas also confirms (title / finish).

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drift',
  Enter: 'confirm',
  KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

/** Buffered input: presses are held for a short window (0.12 s) so a key
// tapped just before it matters still lands. */
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Map();
  const actions = new Set();

  function onKeyDown(event) {
    const name = KEYMAP[event.code];
    if (!name) return;
    event.preventDefault();
    if (!held.has(name)) pressed.set(name, performance.now());
    held.add(name);
    if (name === 'confirm') actions.add(ACTION_CONFIRM);
    if (name === 'pause') actions.add(ACTION_PAUSE);
    if (name === 'restart') actions.add(ACTION_RESTART);
    if (name === 'mute') actions.add(ACTION_MUTE);
  }
  function onKeyUp(event) {
    const name = KEYMAP[event.code];
    if (!name) return;
    held.delete(name);
  }
  function onPointerDown(event) {
    event.preventDefault();
    actions.add(ACTION_CONFIRM);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** Driving state for this step, with buffered presses still counting. */
    read() {
      const now = performance.now();
      const buffered = (name) => held.has(name) || (pressed.has(name) && now - pressed.get(name) < 120);
      const steer = (buffered('right') ? 1 : 0) - (buffered('left') ? 1 : 0);
      return {
        throttle: buffered('up') ? 1 : 0,
        brake: buffered('down') ? 1 : 0,
        steer,
        drift: buffered('drift'),
      };
    },
    /** One-shot actions since the last poll (confirm / pause / ...). */
    takeActions() {
      const out = new Set(actions);
      actions.clear();
      return out;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
    },
  };
}
