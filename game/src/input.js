// EMBER APEX — input: keyboard + pointer.
// Keys are buffered one frame (dachshund #2: a steer pressed just before a
// corner still executes, input is never eaten). Pointer: hold to throttle,
// steer follows the pointer's horizontal offset from the car.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, cleared each frame by main
    this.pointerDown = false;
    this.pointerX = 0;
    this.pointerY = 0;
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!this.keys.has(e.key)) this.pressed.add(e.key);
      this.keys.add(e.key);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointerDown = false;
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.pointerDown = true;
      this._setPointer(e);
      this.pressed.add('Pointer');
    });
    canvas.addEventListener('pointermove', (e) => this._setPointer(e));
    window.addEventListener('pointerup', () => { this.pointerDown = false; });
  }

  _setPointer(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointerX = (e.clientX - r.left) / r.width;
    this.pointerY = (e.clientY - r.top) / r.height;
  }

  get up() {
    return this.keys.has('ArrowUp') || this.keys.has('w') || this.keys.has('W');
  }

  get down() {
    return this.keys.has('ArrowDown') || this.keys.has('s') || this.keys.has('S');
  }

  get left() {
    return this.keys.has('ArrowLeft') || this.keys.has('a') || this.keys.has('A');
  }

  get right() {
    return this.keys.has('ArrowRight') || this.keys.has('d') || this.keys.has('D');
  }

  get handbrake() {
    return this.keys.has(' ') || this.keys.has('Shift');
  }

  wasPressed(key) {
    return this.pressed.has(key);
  }

  endFrame() {
    this.pressed.clear();
  }
}
