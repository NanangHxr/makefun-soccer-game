// Keyboard and mouse, read fresh every frame. The player moves with WASD
// or the arrows, shoots with Space (held to charge), passes with X, sprints
// with Shift, and can click the pitch to run toward a spot. P pauses,
// Enter/Space confirms on the title and full-time screens, M mutes.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let clickTarget = null;
  let shootHeld = false;
  let shootReleased = false;

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }
  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'Enter') { actions |= ACTION_CONFIRM; shootHeld = true; }
    if (key === 'x' || key === 'X') actions |= ACTION_PASS;
    if (key === 'p' || key === 'P' || key === 'Escape') actions |= ACTION_PAUSE;
    if (key === 'm' || key === 'M') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    const key = keyName(event);
    keys.delete(key);
    if (key === ' ') { shootHeld = false; shootReleased = true; }
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clickTarget = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
    actions |= ACTION_CONFIRM;
  });
  return {
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) x += 1;
      if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) y += 1;
      if (x === 0 && y === 0) return { x: 0, y: 0, sprint: false };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len, sprint: keys.has('Shift') };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeShootRelease() {
      const released = shootReleased;
      shootReleased = false;
      return released;
    },
    isShootHeld() { return shootHeld; },
    takeClickTarget() {
      const target = clickTarget;
      clickTarget = null;
      return target;
    },
  };
}
