// Ember Coast Cup: every number that tunes the game lives here, so the
// physics, the teams and the match length can be read in one place.
export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;
export const PITCH = { x: 40, y: 110, width: 880, height: 480 };
export const GOAL = { width: 14, height: 140 };
export const BALL_RADIUS = 9;
export const PLAYER_RADIUS = 13;
export const TEAM_HOME = {
  name: 'CRIMSON COMETS',
  short: 'CRI',
  shirt: '#e5484d',
  shorts: '#7a1f22',
  skin: '#f2c89b',
  sock: '#e5484d',
};
export const TEAM_AWAY = {
  name: 'AZURE ANCHORS',
  short: 'AZU',
  shirt: '#3a86ff',
  shorts: '#163a6b',
  skin: '#8d6b4a',
  sock: '#3a86ff',
};
export const CONTROLS = [
  'WASD / Arrows — move your striker',
  'SPACE — shoot (hold to charge)',
  'X — pass to a teammate',
  'SHIFT — sprint (uses stamina)',
  'Click — run toward that spot',
  'P — pause',
];
export const BEST_KEY = 'ember-coast-cup-best';
