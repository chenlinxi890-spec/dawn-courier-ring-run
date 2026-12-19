// Keyboard and mouse input. Keys steer like a stick: left/right bank,
// up/down pitch (pull back to climb). Holding the mouse and dragging
// from where you pressed does the same for mouse pilots.

export class Input {
  constructor(canvas, onKey) {
    this.keys = new Set();
    this.drag = null;
    this.onKey = onKey;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.onKey(k, e);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('pointerdown', (e) => {
      this.drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      this.onKey('pointerdown', e);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.drag) { this.drag.x = e.clientX; this.drag.y = e.clientY; }
    });
    const end = () => { this.drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  // Current stick position and throttle intent for the flight model.
  sample() {
    const k = this.keys;
    let pitch = 0, roll = 0;
    if (k.has('arrowup') || k.has('w')) pitch -= 1;    // push forward: dive
    if (k.has('arrowdown') || k.has('s')) pitch += 1;  // pull back: climb
    if (k.has('arrowleft') || k.has('a')) roll -= 1;
    if (k.has('arrowright') || k.has('d')) roll += 1;
    if (this.drag) {
      roll += Math.max(-1, Math.min(1, (this.drag.x - this.drag.x0) / 150));
      pitch += Math.max(-1, Math.min(1, (this.drag.y - this.drag.y0) / 150));
    }
    let throttleDelta = 0;
    if (k.has('shift')) throttleDelta += 0.55;
    if (k.has('control') || k.has('c')) throttleDelta -= 0.55;
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleDelta,
      boost: k.has(' '),
    };
  }
}
