// Everything the eye sees: the stands and their crowd, the striped pitch
// with its markings, the two goals, the players in readable kits, the ball
// with a motion trail, the scoreboard, the clock, and the title, goal,
// pause and full-time screens. All drawing is plain canvas 2D.
import { BALL_RADIUS, CONTROLS, GOAL, PITCH, PLAYER_RADIUS, TEAM_AWAY, TEAM_HOME } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_GOAL = 'goal';

function fmtClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  const crowdDots = [];
  for (let i = 0; i < 520; i += 1) {
    crowdDots.push({
      x: 20 + random() * 920,
      y: random() < 0.5 ? 18 + random() * 62 : 618 + random() * 62,
      color: ['#ffd166', '#ef476f', '#06d6a0', '#f8f9fa', '#ff9f1c', '#a3e635'][Math.floor(random() * 6)],
      phase: random() * Math.PI * 2,
    });
  }
  let trail = [];

  function drawCrowd(time, excite) {
    for (const dot of crowdDots) {
      const bounce = Math.sin(time * 3 + dot.phase) * (1 + excite * 5);
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y + bounce, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const { x, y, width, height } = PITCH;
    // Mow stripes.
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8a3e';
      ctx.fillRect(x + (width / 10) * i, y, width / 10, height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, width, height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x + width / 2, y);
    ctx.lineTo(x + width / 2, y + height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and corner arcs, both ends.
    for (const side of [0, 1]) {
      const left = side === 0;
      const bx = left ? x : x + width - 150;
      ctx.strokeRect(bx, y + height / 2 - 120, 150, 240);
      const sx = left ? x : x + width - 62;
      ctx.strokeRect(sx, y + height / 2 - 62, 62, 124);
      ctx.beginPath();
      ctx.arc(left ? x + 108 : x + width - 108, y + height / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      for (const cy of [y, y + height]) {
        ctx.beginPath();
        ctx.arc(left ? x : x + width, cy, 16, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    const { x, y, width, height } = PITCH;
    const gy = y + height / 2;
    ctx.fillStyle = '#f8f9fa';
    ctx.fillRect(x - GOAL.width, gy - GOAL.height / 2, GOAL.width, GOAL.height);
    ctx.fillRect(x + width, gy - GOAL.height / 2, GOAL.width, GOAL.height);
    ctx.strokeStyle = '#adb5bd';
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i += 1) {
      const yy = gy - GOAL.height / 2 + (GOAL.height / 5) * i;
      ctx.strokeRect(x - GOAL.width, yy, GOAL.width, GOAL.height / 5);
      ctx.strokeRect(x + width, yy, GOAL.width, GOAL.height / 5);
    }
  }

  function drawPlayer(player, time, isControlled) {
    const bob = player.celebrate > 0 ? Math.sin(time * 14) * 5 : 0;
    const px = player.x;
    const py = player.y + bob;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(px, player.y + PLAYER_RADIUS + 3, 13, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs, body, head.
    ctx.strokeStyle = player.team.shorts;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    const run = Math.sin(time * 12 + player.number) * 4;
    ctx.beginPath();
    ctx.moveTo(px - 3, py + 4);
    ctx.lineTo(px - 5 + run, py + 13);
    ctx.moveTo(px + 3, py + 4);
    ctx.lineTo(px + 5 - run, py + 13);
    ctx.stroke();
    ctx.fillStyle = player.team.shirt;
    ctx.beginPath();
    ctx.arc(px, py, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = player.team.skin;
    ctx.beginPath();
    ctx.arc(px, py - 4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), px, py + 1);
    if (player.hasBall) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, PLAYER_RADIUS + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (isControlled) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(px, py, PLAYER_RADIUS + 9, time * 2, time * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.moveTo(px, py - PLAYER_RADIUS - 16);
      ctx.lineTo(px - 6, py - PLAYER_RADIUS - 26);
      ctx.lineTo(px + 6, py - PLAYER_RADIUS - 26);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawBall(ball, time) {
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 9) trail.shift();
    for (let i = 0; i < trail.length; i += 1) {
      ctx.fillStyle = `rgba(255,255,255,${0.05 + (i / trail.length) * 0.16})`;
      ctx.beginPath();
      ctx.arc(trail[i].x, trail[i].y, BALL_RADIUS * (0.4 + (i / trail.length) * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + BALL_RADIUS + 2, 9, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f9fa';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    // A thin gold ring so the ball still reads at speed and in a crowd.
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS + 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#212529';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 4, ball.y + 3, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state, screen, time) {
    ctx.fillStyle = 'rgba(15,23,42,0.92)';
    roundRect(190, 8, 580, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${TEAM_HOME.short}  ${state.scoreHome} — ${state.scoreAway}  ${TEAM_AWAY.short}`, 480, 30);
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = state.clock <= 15 && state.phase !== 'over' ? '#ff6b6b' : '#ffd43b';
    ctx.fillText(fmtClock(state.clock), 480, 56);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#ced4da';
    ctx.textAlign = 'left';
    ctx.fillText('EMBER COAST CUP', 206, 30);
    ctx.fillText(state.phase === 'over' ? 'FULL TIME' : screen === SCREEN_TITLE ? 'KICKOFF' : 'LIVE', 206, 56);
    ctx.textAlign = 'right';
    ctx.fillText('LANTERN BAY', 754, 30);
    ctx.fillText(`Crowd ${Math.round(state.crowd * 100)}%`, 754, 56);
    // Stamina bar for the controlled striker, label beside it.
    const striker = state.players[4];
    if (striker) {
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      roundRect(190, 78, 170, 16, 8);
      ctx.fill();
      ctx.fillStyle = striker.stamina > 30 ? '#69db7c' : '#ff922b';
      roundRect(193, 81, 164 * (striker.stamina / 100), 10, 5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('STAMINA #10', 368, 87);
      if (state.shotCharge > 0) {
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        roundRect(470, 78, 170, 16, 8);
        ctx.fill();
        ctx.fillStyle = '#ffd43b';
        roundRect(473, 81, 164 * state.shotCharge, 10, 5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText('SHOT POWER', 648, 87);
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(10,16,28,0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accent;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, canvas.width / 2, 240);
    ctx.fillStyle = '#f8f9fa';
    ctx.font = '20px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, 300 + i * 32));
  }

  function draw(state, screen, best, time) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Stands.
    ctx.fillStyle = '#1b2a4a';
    ctx.fillRect(0, 0, canvas.width, 100);
    ctx.fillRect(0, 610, canvas.width, 100);
    drawCrowd(time, state.crowdExcite);
    drawPitch();
    drawGoals();
    for (const player of state.players) {
      drawPlayer(player, time, player === state.players[4] && screen === SCREEN_PLAY);
    }
    drawBall(state.ball, time);
    drawScoreboard(state, screen, time);
    if (state.goalFlash > 0) {
      ctx.fillStyle = '#ffd43b';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.goalText, canvas.width / 2, 330);
    }
    if (screen === SCREEN_TITLE) {
      overlay('EMBER COAST CUP', [
        'Crimson Comets vs Azure Anchors — 2-minute match at Lantern Bay',
        'You are #10, the Crimson striker. Dribble, pass, charge your shot.',
        ...CONTROLS.slice(0, 3),
        'Press SPACE or click to kick off',
        best > 0 ? `Best result so far: ${best}` : 'First match — make it count',
      ], '#ffd43b');
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or SPACE to resume', 'M mutes the crowd'], '#e7f5ff');
    } else if (screen === SCREEN_OVER) {
      const winner = state.scoreHome === state.scoreAway
        ? 'DRAW AT LANTERN BAY'
        : state.scoreHome > state.scoreAway ? 'CRIMSON COMETS WIN!' : 'AZURE ANCHORS WIN!';
      overlay('FULL TIME', [
        winner,
        `${TEAM_HOME.short} ${state.scoreHome} — ${state.scoreAway} ${TEAM_AWAY.short}`,
        'Press SPACE or click to play again',
      ], '#69db7c');
    }
  }

  return { draw };
}
