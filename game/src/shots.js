// Deterministic screenshot scenes behind ?shot=start|play|goal|end.
// Each one plays the real rules forward from kickoff with a simple
// autopilot driving the home striker (chase the ball, shoot when close),
// so the frame is what a short real match looks like and the same seed
// always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function autopilot(state) {
  const striker = state.players[4];
  const ball = state.ball;
  if (striker.hasBall) {
    // Do not shoot from the corner: a shot from the touchline toward the
    // goal mouth travels along the wall and never crosses the line.
    // First work the ball to a shooting spot in front of the goal.
    const spot = { x: 780, y: 350 };
    const dx = spot.x - ball.x;
    const dy = spot.y - ball.y;
    const d = Math.hypot(dx, dy);
    if (d > 45) return { x: dx / d, y: dy / d, shoot: false };
    return { x: 1, y: 0, shoot: true };
  }
  const dx = ball.x - striker.x;
  const dy = ball.y - striker.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d, shoot: false };
}

export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'goal') {
    // Play on until somebody scores, then freeze on the celebration:
    // the goal banner and the new score are what this shot is for.
    for (let i = 0; i < 120 / STEP; i += 1) {
      const control = autopilot(world.state);
      const stepEvents = world.step(STEP, {
        x: control.x, y: control.y, sprint: true,
        pass: false, charge: control.shoot, shootRelease: control.shoot, click: null,
      }, true);
      if (stepEvents & 3) break;
      if (stepEvents & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  const limit = name === 'end' ? 125 : 38;
  let events = 0;
  for (let i = 0; i < limit / STEP; i += 1) {
    const control = autopilot(world.state);
    const stepEvents = world.step(STEP, {
      x: control.x, y: control.y, sprint: true,
      pass: false, charge: control.shoot, shootRelease: control.shoot, click: null,
    }, true);
    events |= stepEvents;
    if (events & EVENT_OVER) break;
    // For the goal scene, keep playing until someone scores or time runs out.
    if (name === 'goal' && (world.state.scoreHome > 0 || world.state.scoreAway > 0)) break;
  }
  if (name === 'end') {
    // The match has already run to full time above; keep the score the
    // autopilot actually played, and show the full-time screen over it.
    world.state.clock = 0;
    world.state.phase = 'over';
    return { screen: SCREEN_OVER, best: Math.max(0, world.state.scoreHome - world.state.scoreAway) };
  }
  return { screen: SCREEN_PLAY, best: 0 };
}
