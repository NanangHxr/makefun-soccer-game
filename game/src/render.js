// Everything the eye sees: a night stadium with floodlights and tiered
// stands, a textured striped pitch, goals with real nets, players drawn
// as proper little footballers (kit, number, hair, running legs, facing),
// a spinning patterned ball, a polished scoreboard, and designed title,
// goal, pause and full-time screens. All drawing is plain canvas 2D —
// no images, no network, no external assets.
import { BALL_RADIUS, GOAL, PITCH, PLAYER_RADIUS, TEAM_AWAY, TEAM_HOME } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_GOAL = 'goal';

const TAU = Math.PI * 2;

function fmtClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// Small deterministic RNG for purely cosmetic particles, so screenshots
// stay reproducible run to run (the match RNG is never touched here).
function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let v = s;
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');

  // --- Pre-generated cosmetic scatter (seeded, so every load matches). ---
  const crowd = [];
  const CROWD_SHIRTS = ['#ffd166', '#ef476f', '#06d6a0', '#f8f9fa', '#ff9f1c', '#a3e635', '#e5484d', '#3a86ff', '#f783ac', '#74c0fc'];
  for (let i = 0; i < 760; i += 1) {
    const top = random() < 0.5;
    crowd.push({
      x: 14 + random() * 932,
      y: top ? 16 + random() * 78 : 622 + random() * 78,
      shirt: CROWD_SHIRTS[Math.floor(random() * CROWD_SHIRTS.length)],
      skin: ['#f2c89b', '#8d6b4a', '#e8b98a', '#6b4a2f'][Math.floor(random() * 4)],
      phase: random() * TAU,
      amp: 1 + random() * 2.5,
      row: Math.floor(random() * 3),
    });
  }
  const speckles = [];
  for (let i = 0; i < 420; i += 1) {
    speckles.push({
      x: PITCH.x + random() * PITCH.width,
      y: PITCH.y + random() * PITCH.height,
      a: 0.03 + random() * 0.06,
      light: random() < 0.5,
    });
  }
  const blades = [];
  for (let i = 0; i < 160; i += 1) {
    blades.push({ x: PITCH.x + random() * PITCH.width, y: PITCH.y + random() * PITCH.height, h: 3 + random() * 4 });
  }

  // Ball trail + spin, and goal confetti — renderer-local state only.
  let trail = [];
  let ballSpin = 0;
  let lastBall = null;
  const confettiRnd = mulberry(20261208);
  let confetti = [];
  let prevGoalFlash = 0;
  let prevScreen = null;

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function spawnConfetti() {
    confetti = [];
    const colors = ['#ffd43b', '#e5484d', '#3a86ff', '#69db7c', '#f8f9fa', '#ff9f1c'];
    for (let i = 0; i < 130; i += 1) {
      // Spread through the upper two-thirds at once, so a screenshot
      // taken a frame or two after the goal already shows confetti
      // (in live play it keeps falling from there).
      confetti.push({
        x: 80 + confettiRnd() * 800, y: -10 + confettiRnd() * 420,
        vx: (confettiRnd() - 0.5) * 60, vy: 90 + confettiRnd() * 140,
        w: 8 + confettiRnd() * 8, h: 5 + confettiRnd() * 5,
        rot: confettiRnd() * TAU, vr: (confettiRnd() - 0.5) * 8,
        color: colors[i % colors.length],
      });
    }
  }

  // --- Stadium ---------------------------------------------------------
  function drawStadium(time, excite) {
    // Night-sky gradient behind the stands.
    const sky = ctx.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, '#0a1128');
    sky.addColorStop(0.14, '#16224d');
    sky.addColorStop(0.86, '#16224d');
    sky.addColorStop(1, '#0a1128');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Floodlight glow at the four corners.
    for (const [fx, fy] of [[70, 14], [890, 14], [70, 706], [890, 706]]) {
      const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, 130);
      glow.addColorStop(0, 'rgba(255,244,200,0.55)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(fx - 130, fy - 130, 260, 260);
      ctx.fillStyle = '#fff8d6';
      ctx.beginPath();
      ctx.arc(fx, fy, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#495057';
      ctx.fillRect(fx - 1.5, fy, 3, 12);
    }

    // Tiered stands: three stepped rows top and bottom, with a walkway.
    for (const top of [true, false]) {
      const baseY = top ? 0 : 610;
      for (let row = 0; row < 3; row += 1) {
        ctx.fillStyle = row % 2 ? '#22315e' : '#1d2b52';
        ctx.fillRect(0, baseY + row * 30, canvas.width, 30);
      }
      ctx.fillStyle = '#31427a';
      ctx.fillRect(0, top ? 96 : 606, canvas.width, 4);
    }
    // Thin gold rules between stands and pitch (no text here: the
    // scoreboard bars sit just above the pitch and text would collide).
    ctx.fillStyle = '#ffd43b';
    ctx.fillRect(0, 100, canvas.width, 2);
    ctx.fillRect(0, 600, canvas.width, 2);

    // The crowd: tiny people (head + shoulders), bobbing and waving.
    for (const fan of crowd) {
      const bounce = Math.sin(time * 3.2 + fan.phase) * fan.amp * (1 + excite * 4);
      const wave = excite > 0.4 && Math.sin(time * 9 + fan.phase) > 0.4;
      const y = fan.y + bounce - fan.row * 2;
      ctx.fillStyle = fan.shirt;
      ctx.beginPath();
      ctx.arc(fan.x, y + 3, 4.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = fan.skin;
      ctx.beginPath();
      ctx.arc(fan.x, y - 1.5, 2.8, 0, TAU);
      ctx.fill();
      if (wave) {
        ctx.strokeStyle = fan.skin;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fan.x + 3, y + 1);
        ctx.lineTo(fan.x + 7, y - 6);
        ctx.stroke();
      }
    }
  }

  // --- Pitch -----------------------------------------------------------
  function drawPitch() {
    const { x, y, width, height } = PITCH;
    // Mow stripes, alternating light/dark green.
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#37a647' : '#2f9440';
      ctx.fillRect(x + (width / 10) * i, y, width / 10, height);
    }
    // Seeded speckles + grass blades for texture.
    for (const s of speckles) {
      ctx.fillStyle = s.light ? `rgba(255,255,255,${s.a})` : `rgba(0,0,0,${s.a})`;
      ctx.fillRect(s.x, s.y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    for (const b of blades) {
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + 1, b.y - b.h);
      ctx.stroke();
    }
    // Soft vignette so the centre reads as the stage.
    const vig = ctx.createRadialGradient(480, 350, 180, 480, 350, 620);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = vig;
    ctx.fillRect(x, y, width, height);

    // Markings.
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, width, height);
    ctx.beginPath();
    ctx.moveTo(x + width / 2, y);
    ctx.lineTo(x + width / 2, y + height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 62, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 4, 0, TAU);
    ctx.fill();
    // Penalty boxes, six-yard boxes, penalty spots and the D arc.
    for (const side of [0, 1]) {
      const left = side === 0;
      const bx = left ? x : x + width - 150;
      ctx.strokeRect(bx, y + height / 2 - 120, 150, 240);
      const sx = left ? x : x + width - 62;
      ctx.strokeRect(sx, y + height / 2 - 62, 62, 124);
      ctx.beginPath();
      ctx.arc(left ? x + 108 : x + width - 108, y + height / 2, 3.5, 0, TAU);
      ctx.fill();
      // The D: arc outside the box, centred on the penalty spot.
      ctx.beginPath();
      ctx.arc(left ? x + 108 : x + width - 108, y + height / 2, 62,
        left ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2,
        left ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      ctx.stroke();
      for (const cy of [y, y + height]) {
        ctx.beginPath();
        ctx.arc(left ? x : x + width, cy, 16, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
        ctx.stroke();
      }
    }
  }

  // --- Goals -----------------------------------------------------------
  function drawGoals() {
    const { x, y, width, height } = PITCH;
    const gy = y + height / 2;
    for (const left of [true, false]) {
      const gx = left ? x - GOAL.width : x + width;
      // Net: pale box with a crosshatch mesh, set back from the line.
      ctx.fillStyle = 'rgba(248,249,250,0.16)';
      ctx.fillRect(gx, gy - GOAL.height / 2, GOAL.width, GOAL.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 7; i += 1) {
        const yy = gy - GOAL.height / 2 + (GOAL.height / 7) * i;
        ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gx + GOAL.width, yy); ctx.stroke();
      }
      for (let i = 1; i < 3; i += 1) {
        const xx = gx + (GOAL.width / 3) * i;
        ctx.beginPath(); ctx.moveTo(xx, gy - GOAL.height / 2); ctx.lineTo(xx, gy + GOAL.height / 2); ctx.stroke();
      }
      // Posts and crossbar: thick white, with a soft shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(gx - 2, gy - GOAL.height / 2 - 2, GOAL.width + 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 2, gy - GOAL.height / 2 - 4, GOAL.width + 4, 4);
      ctx.fillRect(gx - 2, gy + GOAL.height / 2, GOAL.width + 4, 4);
      ctx.beginPath(); ctx.arc(gx, gy - GOAL.height / 2, 4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(gx, gy + GOAL.height / 2, 4, 0, TAU); ctx.fill();
      if (!left) {
        ctx.beginPath(); ctx.arc(gx + GOAL.width, gy - GOAL.height / 2, 4, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(gx + GOAL.width, gy + GOAL.height / 2, 4, 0, TAU); ctx.fill();
      }
    }
  }

  // --- Players ---------------------------------------------------------
  // A proper little footballer, seen from a high 3/4 angle: shadow,
  // running legs, shorts, striped kit body with number, arms, head with
  // hair, and a facing tick so direction reads at a glance.
  function drawPlayer(player, time, isControlled) {
    const speed = Math.hypot(player.vx || 0, player.vy || 0);
    const moving = speed > 12;
    // Facing: from velocity, else keep the last facing (attacking way).
    let facing = player.facing ?? (player.team === TEAM_HOME ? 0 : Math.PI);
    if (moving) facing = Math.atan2(player.vy, player.vx);
    const runPhase = time * (6 + speed / 22) + player.number * 1.7;
    const swing = moving ? Math.sin(runPhase) * 5 : 0;
    const bob = player.celebrate > 0 ? Math.abs(Math.sin(time * 10)) * -6 : (moving ? Math.sin(runPhase * 2) * 1.2 : 0);
    const px = player.x;
    const py = player.y + bob;
    const isKeeper = player.role === 'GK';
    const shirt = isKeeper ? '#ffd43b' : player.team.shirt;
    const shorts = isKeeper ? '#343a40' : player.team.shorts;
    const hairColors = ['#212529', '#5c3a21', '#868e96', '#c92a2a'];
    const hair = hairColors[player.number % hairColors.length];

    // Shadow (shrinks and offsets when the player jumps in celebration).
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(px, player.y + PLAYER_RADIUS + 4, 14, 5, 0, 0, TAU);
    ctx.fill();

    // Legs: two socks pumping in opposite phase.
    ctx.strokeStyle = isKeeper ? '#ffd43b' : player.team.sock;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - 4, py + 5);
    ctx.lineTo(px - 6 + swing, py + 14);
    ctx.moveTo(px + 4, py + 5);
    ctx.lineTo(px + 6 - swing, py + 14);
    ctx.stroke();
    // Arms, swinging with the run.
    ctx.strokeStyle = player.team.skin;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px - 10, py - 2);
    ctx.lineTo(px - 14 - swing * 0.5, py + 4);
    ctx.moveTo(px + 10, py - 2);
    ctx.lineTo(px + 14 + swing * 0.5, py + 4);
    ctx.stroke();
    // Shorts.
    ctx.fillStyle = shorts;
    ctx.beginPath();
    ctx.roundRect(px - 9, py + 2, 18, 8, 3);
    ctx.fill();
    // Kit body: rounded shirt with a lighter chest stripe.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.roundRect(px - 11, py - 11, 22, 16, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(px - 11, py - 11, 22, 4);
    // Head + hair, offset slightly toward the facing direction.
    const hx = px + Math.cos(facing) * 2;
    const hy = py - 13 + Math.sin(facing) * 1.5;
    ctx.fillStyle = player.team.skin;
    ctx.beginPath();
    ctx.arc(hx, hy, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(hx, hy - 2.5, 7, Math.PI, TAU);
    ctx.fill();
    // Number, big and readable on the shirt.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), px, py - 2);
    // Keeper gloves: two white dots at the hands.
    if (isKeeper) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(px - 14 - swing * 0.5, py + 4, 2.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 14 + swing * 0.5, py + 4, 2.6, 0, TAU); ctx.fill();
    }
    // Ball carrier: gold ring + a small "has it" tick.
    if (player.hasBall) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, PLAYER_RADIUS + 5, 0, TAU);
      ctx.stroke();
    }
    // The player you control: dashed ring, arrow above, and a YOU tag.
    if (isControlled) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(px, py, PLAYER_RADIUS + 10, time * 2, time * 2 + TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.moveTo(px, py - PLAYER_RADIUS - 18);
      ctx.lineTo(px - 6, py - PLAYER_RADIUS - 28);
      ctx.lineTo(px + 6, py - PLAYER_RADIUS - 28);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillText('YOU', px, py - PLAYER_RADIUS - 34);
    }
  }

  // --- Ball ------------------------------------------------------------
  function drawBall(ball) {
    // Spin follows how far the ball rolled since the last frame.
    if (lastBall) ballSpin += Math.hypot(ball.x - lastBall.x, ball.y - lastBall.y) * 0.045;
    lastBall = { x: ball.x, y: ball.y };
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 9) trail.shift();
    for (let i = 0; i < trail.length; i += 1) {
      ctx.fillStyle = `rgba(255,255,255,${0.04 + (i / trail.length) * 0.14})`;
      ctx.beginPath();
      ctx.arc(trail[i].x, trail[i].y, BALL_RADIUS * (0.4 + (i / trail.length) * 0.6), 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + BALL_RADIUS + 3, 10, 4, 0, 0, TAU);
    ctx.fill();
    // Classic ball: white with a rotating black pentagon + patches.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#868e96';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, TAU);
    ctx.stroke();
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ballSpin);
    ctx.fillStyle = '#212529';
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU - Math.PI / 2;
      const px = Math.cos(a) * 3.4;
      const py = Math.sin(a) * 3.4;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-6, -5, 1.8, 0, TAU);
    ctx.arc(6, -4, 1.8, 0, TAU);
    ctx.arc(0, 7, 1.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // --- Scoreboard + stamina / shot bars --------------------------------
  function drawScoreboard(state, screen) {
    ctx.fillStyle = 'rgba(10,16,32,0.94)';
    roundRect(180, 8, 600, 66, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Team colour chips.
    ctx.fillStyle = TEAM_HOME.shirt;
    roundRect(196, 24, 26, 26, 6); ctx.fill();
    ctx.fillStyle = TEAM_AWAY.shirt;
    roundRect(738, 24, 26, 26, 6); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${TEAM_HOME.short}  ${state.scoreHome} — ${state.scoreAway}  ${TEAM_AWAY.short}`, 480, 30);
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = state.clock <= 15 && state.phase !== 'over' ? '#ff6b6b' : '#ffd43b';
    ctx.fillText(fmtClock(state.clock), 480, 57);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#ced4da';
    ctx.textAlign = 'left';
    ctx.fillText('EMBER COAST CUP', 230, 30);
    ctx.fillText(state.phase === 'over' ? 'FULL TIME' : screen === SCREEN_TITLE ? 'KICKOFF' : 'LIVE  •  2:00 MATCH', 230, 57);
    ctx.textAlign = 'right';
    ctx.fillText('LANTERN BAY', 730, 30);
    ctx.fillText(`Crowd ${Math.round(state.crowd * 100)}%`, 730, 57);

    // Stamina + shot-power bars, with labels and a % readout.
    const striker = state.players[4];
    if (!striker) return;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(10,16,32,0.88)';
    roundRect(180, 80, 280, 18, 9); ctx.fill();
    ctx.fillStyle = striker.stamina > 30 ? '#69db7c' : '#ff922b';
    roundRect(184, 83, 120 * (striker.stamina / 100), 12, 6); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`STAMINA #10  ${Math.round(striker.stamina)}%`, 310, 90);
    if (state.shotCharge > 0) {
      ctx.fillStyle = 'rgba(10,16,32,0.88)';
      roundRect(470, 80, 250, 18, 9); ctx.fill();
      ctx.fillStyle = state.shotCharge > 0.66 ? '#ff6b6b' : '#ffd43b';
      roundRect(474, 83, 120 * state.shotCharge, 12, 6); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText('SHOT POWER', 600, 90);
    }
    // (No hint line here: the controls are on the title screen, and a
    // hint row collides with the stamina bar and the pitch edge.)
  }

  // --- Overlays ----------------------------------------------------------
  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(8,14,30,0.82)';
    roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,212,59,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function overlay(title, lines, accent, sub) {
    ctx.fillStyle = 'rgba(6,10,24,0.66)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accent;
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, canvas.width / 2, 218);
    if (sub) {
      ctx.fillStyle = '#ffd43b';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(sub, canvas.width / 2, 258);
    }
    ctx.fillStyle = '#f8f9fa';
    ctx.font = '20px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, 306 + i * 32));
  }

  function drawTitle(best) {
    ctx.fillStyle = 'rgba(6,10,24,0.62)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Trophy: simple gold cup drawn above the title.
    ctx.save();
    ctx.translate(480, 108);
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.moveTo(-34, -22); ctx.lineTo(34, -22); ctx.lineTo(28, 6);
    ctx.quadraticCurveTo(24, 22, 0, 24); ctx.quadraticCurveTo(-24, 22, -28, 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(-36, -10, 12, Math.PI * 0.4, Math.PI * 1.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(36, -10, 12, Math.PI * 1.6, Math.PI * 0.6); ctx.stroke();
    ctx.fillRect(-4, 24, 8, 12);
    ctx.fillRect(-16, 36, 32, 6);
    ctx.restore();

    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBER COAST CUP', 480, 178);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('CRIMSON COMETS  vs  AZURE ANCHORS', 480, 222);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('A 2-minute 5-a-side match at Lantern Bay Arena, under the lights.', 480, 250);

    panel(220, 282, 520, 236);
    ctx.fillStyle = '#f8f9fa';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('YOU ARE #10 — THE CRIMSON STRIKER', 248, 314);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#dee2e6';
    const rows = [
      ['WASD / Arrows', 'Move your striker'],
      ['SPACE (hold)', 'Charge, release to shoot'],
      ['X', 'Pass to a teammate'],
      ['SHIFT', 'Sprint — drains stamina'],
      ['Click', 'Run toward that spot'],
      ['P / M', 'Pause  •  Mute'],
    ];
    rows.forEach(([key, desc], i) => {
      const y = 342 + i * 26;
      ctx.fillStyle = '#ffd43b';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(key, 248, y);
      ctx.fillStyle = '#dee2e6';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(desc, 420, y);
    });
    ctx.fillStyle = '#69db7c';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRESS SPACE OR CLICK TO KICK OFF', 480, 552);
    if (best > 0) {
      ctx.fillStyle = '#ffd43b';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(`Best result so far: won by ${best} goal${best > 1 ? 's' : ''}`, 480, 582);
    } else {
      ctx.fillStyle = '#adb5bd';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText('First match — make it count.', 480, 582);
    }
    ctx.fillStyle = '#868e96';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('No downloads, no sign-up — just football. Sound on for the crowd.', 480, 640);
  }

  function drawConfetti() {
    for (const c of confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }

  function drawGoalBanner(state, time) {
    // Confetti first (behind the banner) and again on top, so it reads
    // both on the pitch and over the banner.
    drawConfetti();
    ctx.fillStyle = 'rgba(10,16,32,0.88)';
    roundRect(150, 296, 660, 88, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pulse = 1 + Math.sin(time * 8) * 0.03;
    ctx.save();
    ctx.translate(480, 328);
    ctx.scale(pulse, pulse);
    ctx.fillText('GOAL!', 0, 0);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(state.goalText.replace('GOAL! ', ''), 480, 364);
    drawConfetti();
  }

  function drawOver(state, screen, best, time) {
    ctx.fillStyle = 'rgba(6,10,24,0.62)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    panel(230, 150, 500, 300);
    // Trophy.
    ctx.save();
    ctx.translate(480, 208);
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.moveTo(-30, -20); ctx.lineTo(30, -20); ctx.lineTo(25, 5);
    ctx.quadraticCurveTo(21, 20, 0, 22); ctx.quadraticCurveTo(-21, 20, -25, 5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(-32, -9, 10, Math.PI * 0.4, Math.PI * 1.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(32, -9, 10, Math.PI * 1.6, Math.PI * 0.6); ctx.stroke();
    ctx.fillRect(-3, 22, 6, 10);
    ctx.fillRect(-14, 32, 28, 5);
    ctx.restore();
    const winner = state.scoreHome === state.scoreAway
      ? 'DRAW AT LANTERN BAY'
      : state.scoreHome > state.scoreAway ? 'CRIMSON COMETS WIN!' : 'AZURE ANCHORS WIN!';
    ctx.fillStyle = '#69db7c';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FULL TIME', 480, 288);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(winner, 480, 330);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffd43b';
    ctx.fillText(`${TEAM_HOME.short} ${state.scoreHome} — ${state.scoreAway} ${TEAM_AWAY.short}`, 480, 374);
    ctx.fillStyle = '#dee2e6';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(best > 0 ? `Best winning margin: ${best} goal${best > 1 ? 's' : ''}` : 'A draw — run it back and take the cup.', 480, 410);
    ctx.fillStyle = '#69db7c';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE OR CLICK TO PLAY AGAIN', 480, 470);
    void time;
  }

  function draw(state, screen, best, time) {
    // Screen change into play clears old celebration confetti — this
    // must run BEFORE the goal-flash spawn below, or the first paint
    // of a goal scene would wipe the confetti it just spawned.
    if (screen !== prevScreen) { if (screen === SCREEN_PLAY) confetti = []; prevScreen = screen; }
    // Goal flash rising edge → fresh confetti (seeded, reproducible).
    if (state.goalFlash > 0 && prevGoalFlash <= 0) spawnConfetti();
    prevGoalFlash = state.goalFlash;
    // Confetti falls while a goal is being celebrated.
    if (confetti.length) {
      for (const c of confetti) {
        c.x += c.vx * 0.016; c.y += c.vy * 0.016; c.rot += c.vr * 0.016;
        if (c.y > 730) { c.y = -12; c.x = 80 + confettiRnd() * 800; }
      }
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStadium(time, state.crowdExcite);
    drawPitch();
    drawGoals();
    for (const player of state.players) {
      drawPlayer(player, time, player === state.players[4] && screen === SCREEN_PLAY);
    }
    drawBall(state.ball);
    drawScoreboard(state, screen);
    if (state.goalFlash > 0) drawGoalBanner(state, time);
    if (screen === SCREEN_TITLE) drawTitle(best);
    else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or SPACE to resume', 'M mutes the crowd'], '#e7f5ff', 'TAKE A BREATHER');
    } else if (screen === SCREEN_OVER) drawOver(state, screen, best, time);
  }

  return { draw };
}
