// Deterministic screenshot scenes behind ?shot=start|play|goal|end.
// Each one plays the real rules forward from kickoff with a simple
// autopilot driving the home striker (chase the ball, work to a shooting
// spot in front of goal, shoot), so the frame is what a short real match
// looks like — and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

// Autopilot: chase a loose ball; with the ball, dribble to a shooting
// spot in front of goal first — a shot from the touchline travels along
// the wall and geometrically cannot cross the goal line.
// Sprint only when chasing from far away, so stamina stays healthy
// (a constantly sprinting autopilot would drain it to ~1% in screenshots).
// Judge the shooting spot from the striker, not the ball: the ball trails
// a few pixels behind a moving striker, so measuring from the ball makes
// him orbit the spot without ever shooting.
function autopilot(state) {
  const striker = state.players[4];
  const ball = state.ball;
  if (striker.hasBall) {
    const spot = { x: 780, y: 350 };
    const dx = spot.x - striker.x;
    const dy = spot.y - striker.y;
    const d = Math.hypot(dx, dy);
    if (d > 45) return { x: dx / d, y: dy / d, shoot: false, sprint: d > 80 };
    return { x: 0, y: 0, shoot: true, sprint: false };
  }
  const dx = ball.x - striker.x;
  const dy = ball.y - striker.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d, shoot: false, sprint: d > 80 };
}

// One controlled step. When the autopilot is on the spot it holds the
// shot for half a second to charge it — a tap shot is weak and the
// keeper saves it every time; a charged, placed shot beats him.
// It does not shoot every time it gets there: on two visits out of
// three it passes to a teammate instead, like a decent player rather
// than a perfect one — otherwise it would score every couple of
// seconds and the match would end 20–0.
function makeDriver() {
  let hold = 0;
  let atSpot = false;
  let visits = 0;
  let willShoot = true;
  return function drive(state) {
    const c = autopilot(state);
    if (c.shoot) {
      if (!atSpot) {
        atSpot = true;
        visits += 1;
        willShoot = visits % 5 === 0;
      }
      if (!willShoot) {
        return { x: 0, y: 0, sprint: false, pass: true, charge: false, shootRelease: false, click: null };
      }
      hold += 1;
      if (hold < 15) return { x: 0, y: 0, sprint: false, pass: false, charge: true, shootRelease: false, click: null };
      hold = 0;
      return { x: 1, y: 0, sprint: false, pass: false, charge: true, shootRelease: true, click: null };
    }
    atSpot = false;
    hold = 0;
    return { x: c.x, y: c.y, sprint: c.sprint, pass: false, charge: false, shootRelease: false, click: null };
  };
}

function playFor(world, seconds) {
  const drive = makeDriver();
  let events = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    const stepEvents = world.step(STEP, drive(world.state), true);
    events |= stepEvents;
    if (events & EVENT_OVER) break;
  }
  return events;
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'start') return { screen: SCREEN_TITLE, best: 0 };
  if (name === 'play') {
    // 38 s of real play: mid-match, scoreboard and clock live.
    playFor(world, 38);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    // Play until somebody scores, then freeze on the celebration:
    // the goal banner and the new score are what this shot is for.
    const drive = makeDriver();
    for (let i = 0; i < 120 / STEP; i += 1) {
      const stepEvents = world.step(STEP, drive(world.state), true);
      if (stepEvents & 3) break; // EVENT_GOAL_HOME | EVENT_GOAL_AWAY
      if (stepEvents & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // A full match, then the full-time screen over the real final score.
    playFor(world, 125);
    world.state.clock = 0;
    world.state.phase = 'over';
    return { screen: SCREEN_OVER, best: Math.max(0, world.state.scoreHome - world.state.scoreAway) };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
