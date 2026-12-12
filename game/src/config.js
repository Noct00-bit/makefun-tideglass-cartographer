// Tideglass Cartographer: every number the cover promises lives here.
// 12 charted depths, 3 enemy kinds, 5 power-ups, 3 modes.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TILE = 44;               // pixels per maze tile in the main view
export const VIEW_TILES_X = 20;       // camera window, in tiles
export const VIEW_TILES_Y = 13;
export const MAZE_X = 24;             // main view origin on the canvas
export const MAZE_Y = 92;
export const PANEL_X = 932;           // right-hand chart panel
export const PANEL_W = 324;

export const MODES = [
  { id: 'campaign',  name: 'CAMPAIGN',    blurb: 'Chart all 12 depths in order.' },
  { id: 'timetrial', name: 'TIME TRIAL',  blurb: '65% of the clock, double score.' },
  { id: 'endless',   name: 'ENDLESS',     blurb: 'Depths keep sinking. How far?' },
];

// name, maze size, seals to collect, seconds on the clock,
// stalkers / patrollers / wraiths, spike traps, braided loops
export const LEVELS = [
  { name: 'The Shallows',       w: 21, h: 15, seals: 2, time: 150, stalkers: 1, patrollers: 0, wraiths: 0, traps: 4,  loops: 6 },
  { name: 'Kelp Corridors',     w: 23, h: 15, seals: 2, time: 160, stalkers: 1, patrollers: 1, wraiths: 0, traps: 6,  loops: 7 },
  { name: 'The Sunken Market',  w: 25, h: 17, seals: 3, time: 180, stalkers: 1, patrollers: 1, wraiths: 0, traps: 8,  loops: 8 },
  { name: 'Brinegate',          w: 27, h: 17, seals: 3, time: 190, stalkers: 2, patrollers: 1, wraiths: 0, traps: 10, loops: 9 },
  { name: 'The Drowned Library',w: 29, h: 19, seals: 3, time: 210, stalkers: 2, patrollers: 1, wraiths: 1, traps: 12, loops: 10 },
  { name: 'Coral Catacombs',    w: 31, h: 19, seals: 3, time: 220, stalkers: 2, patrollers: 2, wraiths: 1, traps: 14, loops: 11 },
  { name: 'The Listening Deep', w: 33, h: 21, seals: 4, time: 240, stalkers: 3, patrollers: 2, wraiths: 1, traps: 16, loops: 12 },
  { name: 'Vault of Currents',  w: 35, h: 21, seals: 4, time: 250, stalkers: 3, patrollers: 2, wraiths: 2, traps: 18, loops: 13 },
  { name: 'The Glass Reef',     w: 37, h: 23, seals: 4, time: 270, stalkers: 3, patrollers: 3, wraiths: 2, traps: 20, loops: 14 },
  { name: 'Nightwater',         w: 39, h: 23, seals: 5, time: 290, stalkers: 4, patrollers: 3, wraiths: 2, traps: 24, loops: 16 },
  { name: 'The Cartographer\'s Grave', w: 41, h: 25, seals: 5, time: 310, stalkers: 4, patrollers: 3, wraiths: 3, traps: 28, loops: 18 },
  { name: 'The Tideglass Heart',w: 43, h: 27, seals: 6, time: 340, stalkers: 5, patrollers: 4, wraiths: 3, traps: 32, loops: 20 },
];

export const ENEMY_TYPES = {
  stalker:   { name: 'Stalker',   speed: 2.05, repath: 0.45, color: '#8b5cf6', blurb: 'A* pathfinds straight to you' },
  patroller: { name: 'Patroller', speed: 2.35, repath: 0.30, color: '#e08a3c', blurb: 'walks a fixed beat between seals' },
  wraith:    { name: 'Wraith',    speed: 3.10, repath: 0.35, color: '#cfe8ef', blurb: 'fast A* hunter, freezes to wail' },
};

export const POWERUPS = [
  { id: 'compass',   name: 'Compass',   color: '#ffd166', blurb: 'draws the true path to the exit, 8s' },
  { id: 'hourglass', name: 'Hourglass', color: '#7ee0c3', blurb: '+15s and freezes every hunter, 5s' },
  { id: 'boots',     name: 'Tide Boots',color: '#ff8fa3', blurb: 'run 45% faster for 12s' },
  { id: 'lantern',   name: 'Lantern Oil',color: '#ffb454', blurb: 'your light reaches 2 tiles farther' },
  { id: 'heart',     name: 'Heart',     color: '#ff5d73', blurb: 'one more heart, up to five' },
];

export const PALETTE = {
  ink: '#07131c', deep: '#0b2233', panel: '#0e2a3f', panelEdge: '#1d4a63',
  wall: '#12485e', wallTop: '#2aa198', wallDark: '#082c3c',
  floor: '#b3a06f', floorAlt: '#bdaa79', parchment: '#e8d9b0',
  gold: '#ffd166', coral: '#ff6b5e', cream: '#f4ead2', dim: '#9db8c4',
  exit: '#ffd166', seal: '#ffd166', key: '#f2b04e',
};

export function endlessLevel(depth) {
  const base = LEVELS[Math.min(depth - 1, LEVELS.length - 1)];
  const extra = Math.max(0, depth - LEVELS.length);
  return {
    ...base,
    name: depth <= LEVELS.length ? base.name : `Below the Heart ${extra}`,
    w: Math.min(51, base.w + extra * 2),
    h: Math.min(33, base.h + extra * 2),
    seals: base.seals + Math.floor(extra / 2),
    time: base.time + extra * 15,
    stalkers: base.stalkers + Math.floor(extra / 2),
    traps: base.traps + extra * 3,
  };
}
