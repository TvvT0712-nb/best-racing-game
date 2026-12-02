// Keyboard and mouse input, kept apart from the game so the state
// machine never touches the DOM directly.
export function makeInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    // Mouse position in canvas pixels, and a queued click (consumed once).
    mouseX: 0,
    mouseY: 0,
    clicked: null,
  };
}

const KEYMAP = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

export function attachInput(input, element) {
  const down = (e) => {
    const field = KEYMAP[e.code];
    if (field) {
      input[field] = true;
      e.preventDefault();
    }
  };
  const up = (e) => {
    const field = KEYMAP[e.code];
    if (field) input[field] = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  element.addEventListener('mousemove', (e) => {
    const rect = element.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) * (element.width / rect.width);
    input.mouseY = (e.clientY - rect.top) * (element.height / rect.height);
  });
  element.addEventListener('mousedown', (e) => {
    const rect = element.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) * (element.width / rect.width);
    input.mouseY = (e.clientY - rect.top) * (element.height / rect.height);
    input.clicked = { x: input.mouseX, y: input.mouseY };
  });
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

// Resolve the held keys into a car input for one frame.
export function carInputFrom(input) {
  return {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
  };
}
