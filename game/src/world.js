// The match itself: formations, ball physics, team AI, stamina, goals and
// the clock. One side is the player's Crimson Comets, the other the Azure
// Anchors, each 5-a-side: a keeper, two defenders, a midfielder and a
// striker. The player drives the home striker; everyone else is driven by
// simple, readable rules: chase the ball when it is free, hold shape when
// it is not, and shoot when close to the other goal.
import { BALL_RADIUS, GOAL, MATCH_SECONDS, PITCH, PLAYER_RADIUS, STEP, TEAM_AWAY, TEAM_HOME } from './config.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_OVER = 4;
export const EVENT_KICK = 8;

const PLAYER_SPEED = 205;
const SPRINT_SPEED = 265;
const BALL_FRICTION = 0.55;
const SHOOT_POWER = 620;
const PASS_POWER = 380;

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function makePlayer(team, role, number, homeX, homeY) {
  return {
    team, role, number,
    x: homeX, y: homeY, homeX, homeY,
    vx: 0, vy: 0,
    // Facing (radians) and speed are renderer inputs: they drive the
    // sprite's direction and run-cycle, so they are kept up to date in step().
    facing: team === TEAM_HOME ? 0 : Math.PI,
    speed: 0,
    stamina: 100, hasBall: false,
    celebrate: 0,
  };
}

function formation(team, attackingRight) {
  const { x, y, width, height } = PITCH;
  const sign = attackingRight ? 1 : -1;
  const base = attackingRight ? x + 30 : x + width - 30;
  const mid = y + height / 2;
  return [
    makePlayer(team, 'GK', 1, base, mid),
    makePlayer(team, 'DF', 2, base + sign * 150, mid - 110),
    makePlayer(team, 'DF', 3, base + sign * 150, mid + 110),
    makePlayer(team, 'MF', 8, base + sign * 330, mid),
    makePlayer(team, 'FW', 10, base + sign * 470, mid - 40),
  ];
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, lastTouch: null },
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS,
    phase: 'title',
    goalFlash: 0,
    goalText: '',
    crowd: 0.25,
    crowdExcite: 0,
    shotCharge: 0,
    message: '',
    seed: 0,
    // Steps the ball has been travelling fast toward a goal. The keeper
    // only starts his dive after this passes a reaction delay (below).
    fastBallSteps: 0,
  };
  let goalPause = 0;

  function resetPositions(kickoffTeam) {
    state.players = [
      ...formation(TEAM_HOME, true),
      ...formation(TEAM_AWAY, false),
    ];
    // Kickoff: the home striker and the ball start on the centre spot.
    const centre = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
    state.ball.x = centre.x;
    state.ball.y = centre.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.lastTouch = kickoffTeam === 'away' ? state.players[9] : state.players[4];
    state.players[4].x = centre.x - 26;
    state.players[4].y = centre.y + 18;
    state.players[9].x = centre.x + 26;
    state.players[9].y = centre.y - 18;
    state.players.forEach((p) => { p.vx = 0; p.vy = 0; p.hasBall = false; p.celebrate = 0; });
    // Kickoff possession goes to the team that conceded (or home at start).
    const kicker = kickoffTeam === 'away' ? state.players[9] : state.players[4];
    kicker.hasBall = true;
    state.ball.x = kicker.x + (kickoffTeam === 'away' ? -16 : 16);
    state.ball.y = kicker.y;
    state.goalFlash = 0;
    goalPause = 0;
  }

  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.clock = MATCH_SECONDS;
    state.phase = 'play';
    state.crowd = 0.25;
    state.crowdExcite = 0;
    state.shotCharge = 0;
    state.message = '';
    resetPositions('home');
  }

  function goalFor(player) {
    return player.team === TEAM_HOME ? state.scoreHome : state.scoreAway;
  }

  function kickBall(player, tx, ty, power) {
    const angle = Math.atan2(ty - state.ball.y, tx - state.ball.x);
    state.ball.vx = Math.cos(angle) * power;
    state.ball.vy = Math.sin(angle) * power;
    state.ball.lastTouch = player;
    // The kicker may not re-trap his own kick: the holder check runs
    // in the same step, before the ball has moved, so without this a
    // pass at 380 speed is instantly re-grabbed and never leaves his
    // feet (a keeper could "pass" forever while standing still).
    state.ball.noGrab = player;
    state.ball.noGrabSteps = 6;
    player.hasBall = false;
    return EVENT_KICK;
  }

  function shoot(player) {
    const goalX = player.team === TEAM_HOME ? PITCH.x + PITCH.width : PITCH.x;
    const goalY = PITCH.y + PITCH.height / 2;
    const distToGoal = Math.abs(player.x - goalX);
    // Aim for the far corner from the keeper: a shot straight at a
    // keeper who is already set is a save. The keeper (below) cannot
    // cover the extreme corners on a fast ball, so a placed shot scores.
    const gk = state.players.find((p) => p.team !== player.team && p.role === 'GK');
    const corner = gk && gk.y > goalY ? -1 : 1;
    // The home striker's power comes from how long Space was held; AI
    // players strike with a solid 0.7 charge instead of a tap.
    const charge = player === state.players[4] ? state.shotCharge : 0.7;
    // Target the corner at the BACK of the net (goal line + goal depth):
    // aiming at the line itself lets the ball drift outside the mouth
    // by the time it reaches the back and bounce off the wall instead.
    const targetY = goalY + corner * 64 + (random() - 0.5) * 8;
    const backX = goalX + (player.team === TEAM_HOME ? GOAL.width : -GOAL.width);
    const frac = (goalX - state.ball.x) / (backX - state.ball.x);
    const aimY = state.ball.y + (targetY - state.ball.y) * frac;
    // A charged, close shot is far more accurate than a long hopeful one.
    const spread = (distToGoal / PITCH.width) * 40 * (1 - charge * 0.6);
    return kickBall(player, goalX, aimY + (random() - 0.5) * spread, SHOOT_POWER * (0.85 + charge * 0.5));
  }

  // Pass to the teammate who is most open AND most advanced, not just
  // the nearest: a forward pass that actually progresses the attack.
  function passBall(player) {
    const theirGoalX = player.team === TEAM_HOME ? PITCH.x + PITCH.width : PITCH.x;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      const forward = player.team === TEAM_HOME ? mate.x - player.x : player.x - mate.x;
      let nearestOpp = Infinity;
      for (const opp of state.players) {
        if (opp.team !== player.team) nearestOpp = Math.min(nearestOpp, dist(opp, mate));
      }
      const score = forward * 1.2 + Math.min(nearestOpp, 140) - dist(mate, player) * 0.25;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (!best) return 0;
    return kickBall(player, best.x, best.y, PASS_POWER);
  }

  // One AI player, one step. Keepers stay near their goal and dive at the
  // ball; outfield players chase a loose ball, drift back to shape, and
  // shoot when they are close enough to smell the goal.
  function aiStep(player, dt) {
    const ball = state.ball;
    // A keeper who smothered the ball clears it upfield at once.
    if (player.hasBall && player.role === 'GK') { passBall(player); return; }
    const myGoalX = player.team === TEAM_HOME ? PITCH.x : PITCH.x + PITCH.width;
    const theirGoalX = player.team === TEAM_HOME ? PITCH.x + PITCH.width : PITCH.x;
    const goalY = PITCH.y + PITCH.height / 2;
    let tx = player.homeX;
    let ty = player.homeY;
    let speed = PLAYER_SPEED * 0.82;
    if (player.role === 'GK') {
      // Hold the goal line: track the ball's height slowly, dive fast
      // along the line when a shot is coming. A keeper who charges off
      // his line at every fast ball abandons the goal behind him — the
      // next shot then goes into an open net. Only come off the line
      // for a slow loose ball right in front of him.
      tx = myGoalX + (player.team === TEAM_HOME ? 26 : -26);
      ty = clamp(ball.y, goalY - GOAL.height / 2, goalY + GOAL.height / 2);
      speed = PLAYER_SPEED * 0.72;
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const ballTowardGoal = player.team === TEAM_HOME ? ball.vx < -150 : ball.vx > 150;
      // Dive — but only after a reaction delay: a keeper who is already
      // moving the instant a shot is struck, at 277 px/s, converges on
      // every ball. With ~0.17 s to react, a placed shot to the far
      // post beats him; a tame one does not. The dive is also capped
      // (±28) so the extreme corners stay open.
      if (ballTowardGoal && ballSpeed > 250 && state.fastBallSteps > 3) {
        speed = PLAYER_SPEED * 1.35;
        ty = clamp(ball.y, goalY - 38, goalY + 38);
      }
      if (dist(player, ball) < 45 && ballSpeed < 250) {
        tx = ball.x; ty = ball.y; speed = PLAYER_SPEED * 1.1;
      }
    } else if (player.hasBall) {
      // Only shoot from a real chance: central-ish and within range.
      // Otherwise dribble toward a shooting spot, or pass if pressed.
      // The pass is a slow decision (~once a second of sustained
      // pressure), not a coin flip every step: at 50% a step the ball
      // ping-ponged between teammates and no attack ever developed.
      const distGoal = Math.abs(ball.x - theirGoalX);
      const angleOff = Math.abs(ball.y - goalY) / Math.max(1, distGoal);
      if (distGoal < 260 && angleOff < 0.55) {
        shoot(player);
        return;
      }
      const pressed = state.players.some((o) => o.team !== player.team && dist(o, player) < 30);
      if (pressed && random() < 0.06) { passBall(player); return; }
      tx = theirGoalX - (player.team === TEAM_HOME ? 190 : -190);
      ty = goalY + (random() - 0.5) * 40;
      speed = PLAYER_SPEED * 0.9;
    } else if (dist(player, ball) < 260 || state.players.every((p) => !p.hasBall)) {
      // Only the nearest teammate chases a loose ball; the rest hold shape
      // so the team does not collapse into one pile on top of it.
      const mates = state.players.filter((p) => p.team === player.team);
      const nearest = mates.reduce((a, b) => (dist(a, ball) < dist(b, ball) ? a : b));
      if (nearest === player || dist(player, ball) < 60) {
        tx = ball.x;
        ty = ball.y;
        speed = PLAYER_SPEED * 0.95;
      } else {
        tx = player.homeX + (ball.x - (PITCH.x + PITCH.width / 2)) * 0.18;
        ty = player.homeY + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.22;
      }
    } else {
      // Hold shape, leaning toward the ball's side of the pitch.
      tx = player.homeX + (ball.x - (PITCH.x + PITCH.width / 2)) * 0.18;
      ty = player.homeY + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.22;
    }
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      player.vx = (dx / d) * speed;
      player.vy = (dy / d) * speed;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
  }

  function stepBall(dt) {
    const ball = state.ball;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const drag = Math.max(0, 1 - BALL_FRICTION * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    if (Math.hypot(ball.vx, ball.vy) < 6) { ball.vx = 0; ball.vy = 0; }
    const top = PITCH.y + BALL_RADIUS;
    const bottom = PITCH.y + PITCH.height - BALL_RADIUS;
    const goalTop = PITCH.y + PITCH.height / 2 - GOAL.height / 2;
    const goalBottom = PITCH.y + PITCH.height / 2 + GOAL.height / 2;
    if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > bottom) { ball.y = bottom; ball.vy = -Math.abs(ball.vy) * 0.55; }
    const inMouth = ball.y > goalTop && ball.y < goalBottom;
    if (ball.x < PITCH.x + BALL_RADIUS && !inMouth) {
      ball.x = PITCH.x + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > PITCH.x + PITCH.width - BALL_RADIUS && !inMouth) {
      ball.x = PITCH.x + PITCH.width - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }

  function checkGoal() {
    const ball = state.ball;
    if (ball.x < PITCH.x - GOAL.width) {
      state.scoreAway += 1;
      state.goalText = 'GOAL! AZURE ANCHORS SCORE';
      state.goalFlash = 2.2;
      state.crowdExcite = 1;
      goalPause = 2.2;
      state.players.forEach((p) => { p.celebrate = p.team === TEAM_AWAY ? 2.2 : 0; });
      return EVENT_GOAL_AWAY;
    }
    if (ball.x > PITCH.x + PITCH.width + GOAL.width) {
      state.scoreHome += 1;
      state.goalText = 'GOAL! CRIMSON COMETS SCORE';
      state.goalFlash = 2.2;
      state.crowdExcite = 1;
      goalPause = 2.2;
      state.players.forEach((p) => { p.celebrate = p.team === TEAM_HOME ? 2.2 : 0; });
      return EVENT_GOAL_HOME;
    }
    return 0;
  }

  // Advance the world one fixed step. `control` drives the home striker:
  // {x, y} movement, sprint, pass, shootRelease, charge. Returns events.
  function step(dt, control, demo) {
    let events = 0;
    if (state.phase !== 'play') return events;
    if (goalPause > 0) {
      goalPause -= dt;
      state.goalFlash = Math.max(0, state.goalFlash - dt);
      state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.4);
      if (goalPause <= 0) resetPositions(state.scoreHome >= state.scoreAway ? 'away' : 'home');
      return events;
    }
    state.clock -= dt;
    state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.15);
    state.crowd = 0.25 + state.crowdExcite * 0.75 + Math.min(0.25, Math.hypot(state.ball.vx, state.ball.vy) / 2400);
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return EVENT_OVER;
    }
    const striker = state.players[4];
    // Move the striker: keyboard first, then a mouse click target.
    let mx = control.x;
    let my = control.y;
    if (mx === 0 && my === 0 && control.click) {
      const dx = control.click.x - striker.x;
      const dy = control.click.y - striker.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) { mx = dx / d; my = dy / d; }
    }
    const sprinting = control.sprint && striker.stamina > 1 && (mx !== 0 || my !== 0);
    const speed = sprinting ? SPRINT_SPEED : PLAYER_SPEED;
    striker.vx = mx * speed;
    striker.vy = my * speed;
    if (sprinting) striker.stamina = Math.max(0, striker.stamina - dt * 20);
    else striker.stamina = Math.min(100, striker.stamina + dt * 16);
    if (control.charge) state.shotCharge = Math.min(1, state.shotCharge + dt * 1.4);
    if (control.pass && striker.hasBall) events |= passBall(striker);
    if (control.shootRelease && striker.hasBall) {
      events |= shoot(striker);
      state.shotCharge = 0;
    } else if (!control.charge) {
      state.shotCharge = Math.max(0, state.shotCharge - dt * 3);
    }
    // Reaction clock: how long the ball has been travelling fast
    // toward a goal. The keeper reads this (below) — he does not
    // start diving the instant a shot is struck.
    const ballSpeedNow = Math.hypot(state.ball.vx, state.ball.vy);
    const towardEitherGoal = state.ball.vx > 250 || state.ball.vx < -250;
    state.fastBallSteps = (ballSpeedNow > 300 && towardEitherGoal) ? state.fastBallSteps + 1 : 0;
    // Everyone else thinks for themselves.
    for (let i = 0; i < state.players.length; i += 1) {
      if (i !== 4) aiStep(state.players[i], dt);
    }
    // Integrate players, kept inside the pitch, then push overlapping
    // players apart so the team never stacks into a single pile.
    for (const p of state.players) {
      p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
      p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
      // Keep facing + speed fresh for the renderer (sprite direction,
      // run-cycle). Facing only changes while actually moving.
      p.speed = Math.hypot(p.vx, p.vy);
      if (p.speed > 12) p.facing = Math.atan2(p.vy, p.vx);
      if (p.celebrate > 0) p.celebrate -= dt;
    }
    for (let i = 0; i < state.players.length; i += 1) {
      for (let j = i + 1; j < state.players.length; j += 1) {
        const a = state.players[i];
        const b = state.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 24) {
          const push = (24 - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x = clamp(a.x - nx * push, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
          a.y = clamp(a.y - ny * push, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
          b.x = clamp(b.x + nx * push, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
          b.y = clamp(b.y + ny * push, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
        }
      }
    }
    // The ball sticks to whoever touches it first; a moving player dribbles.
    // A fast ball can still be blocked — but only by a player in front of
    // its path, never by one standing behind it as it flies past, and
    // never by the player who just kicked it (he would otherwise block
    // his own shot in the same step, when the integration moves him onto
    // the ball he has just struck).
    const ball = state.ball;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (ballSpeed > 300) {
      for (const p of state.players) {
        if (p === ball.lastTouch) continue;
        const toPlayer = { x: p.x - ball.x, y: p.y - ball.y };
        const ahead = (ball.vx * toPlayer.x + ball.vy * toPlayer.y) > 0;
        if (!ahead) continue;
        const towardGoal = p.team === TEAM_HOME ? ball.vx < -150 : ball.vx > 150;
        if (p.role === 'GK' && towardGoal) {
          // A keeper in the neighbourhood of a fast ball either makes
          // the save or misjudges it — a coin flip, not geometry alone.
          // (Geometry alone made corner shots all-or-nothing: his dive
          // cap left the posts open, so every placed shot scored.)
          // Within 60px he is close enough to attempt the save.
          if (dist(p, ball) >= 60) continue;
          if (random() < 0.45) continue; // misjudged — the ball flies on
          if (random() < 0.45) {
            // A clean catch: smother the ball and clear it upfield.
            ball.vx = 0; ball.vy = 0;
            p.hasBall = true;
            ball.x = p.x; ball.y = p.y;
          } else {
            // A save: the ball spills WIDE, to the wings — never
            // straight back to the shooter's feet, or the same striker
            // shoots again on the rebound every two seconds.
            ball.vx = -ball.vx * 0.25;
            ball.vy = (random() < 0.5 ? -1 : 1) * (180 + random() * 120);
          }
          break;
        }
        // An outfielder's challenge: a fast ball can still be blocked,
        // and it too spills wide rather than back up the pitch.
        const blockDist = PLAYER_RADIUS + BALL_RADIUS + 4;
        if (dist(p, ball) >= blockDist) continue;
        ball.vx = -ball.vx * 0.2 + (random() - 0.5) * 80;
        ball.vy = (random() < 0.5 ? -1 : 1) * (150 + random() * 120);
        break;
      }
    }
    // Tackles: an opponent right on top of the ball carrier can knock it loose.
    // The tackled carrier may not instantly re-trap it either.
    const carrier = state.players.find((p) => p.hasBall);
    if (carrier) {
      for (const opp of state.players) {
        if (opp.team !== carrier.team && dist(opp, carrier) < 24 && random() < 0.008) {
          carrier.hasBall = false;
          ball.vx = (random() - 0.5) * 260;
          ball.vy = (random() - 0.5) * 260;
          ball.x = carrier.x + ball.vx * 0.05;
          ball.y = carrier.y + ball.vy * 0.05;
          ball.noGrab = carrier;
          ball.noGrabSteps = 6;
          break;
        }
      }
    }
    if (state.ball.noGrabSteps > 0) state.ball.noGrabSteps -= 1;
    let holder = null;
    for (const p of state.players) {
      if (p === state.ball.noGrab && state.ball.noGrabSteps > 0) continue;
      if (dist(p, ball) < PLAYER_RADIUS + BALL_RADIUS + 2) { holder = p; break; }
    }
    if (holder && Math.hypot(ball.vx, ball.vy) < 420) {
      holder.hasBall = true;
      ball.x = holder.x + holder.vx * dt * 0.9;
      ball.y = holder.y + holder.vy * dt * 0.9;
      ball.vx = holder.vx;
      ball.vy = holder.vy;
      if (holder !== striker && holder.team === TEAM_AWAY && Math.abs(ball.x - PITCH.x) < 200 && random() < 0.02) {
        events |= shoot(holder);
      }
    } else {
      for (const p of state.players) p.hasBall = false;
      stepBall(dt);
    }
    events |= checkGoal();
    return events;
  }

  resetPositions('home');
  state.phase = 'title';
  return { state, reset, step, shoot, passBall, goalFor };
}
