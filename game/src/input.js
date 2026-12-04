// Keyboard (and click-to-start) input.
// Tracks held keys plus edge-triggered presses consumed once per frame.
export function createInput() {
  const held = new Set();
  const pressedQueue = new Set();
  const input = {
    mouseX: 0,
    mouseY: 0,
    clicked: false,

    down(code) { return held.has(code); },
    pressed(code) { return pressedQueue.has(code); },
    endFrame() { pressedQueue.clear(); this.clicked = false; },

    left() { return held.has('ArrowLeft') || held.has('KeyA'); },
    right() { return held.has('ArrowRight') || held.has('KeyD'); },
    thrust() { return held.has('ArrowUp') || held.has('KeyW'); },
    brake() { return held.has('ArrowDown') || held.has('KeyS'); },
    mine() { return held.has('Space'); },
  };

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) pressedQueue.add(e.code);
    held.add(e.code);
  }
  function onKeyUp(e) {
    held.delete(e.code);
  }
  function onMouseMove(e) {
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
  }
  function onMouseDown(e) {
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
    input.clicked = true;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  return input;
}
