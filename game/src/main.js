// Tideglass Cartographer — game state, input, hunters and rules.
// Keyboard and mouse: WASD/arrows to walk, SHIFT to sprint, click any
// charted tile (or the chart itself) and the cartographer pathfinds there.

import { LEVELS, MODES, ENEMY_TYPES, TILE, MAZE_X, MAZE_Y, endlessLevel } from './config.js';
import { buildDepth, astar, keyOf, isOpen } from './maze.js';
import { drawGame, fmtTime } from './render.js';
import { SoundEngine } from './audio.js';
import { makeEffects, burst, ring, popup, shake, comboHit, updateEffects } from './effects.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundEngine();
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const FIXED_SEED = params.get('seed') ? Number(params.get('seed')) : null;

function loadProgress() {
  try {
    const raw = localStorage.getItem('tideglass-cartographer');
    if (raw) return JSON.parse(raw);
  } catch { /* hosted pages may refuse storage; progress is a nicety */ }
  return { unlocked: 0, completed: [], bestScore: 0 };
}
function saveProgress() {
  try {
    localStorage.setItem('tideglass-cartographer', JSON.stringify({
      unlocked: state.unlocked, completed: state.completed, bestScore: state.bestScore,
    }));
  } catch { /* see above */ }
}

const progress = loadProgress();
const state = {
  screen: 'menu', paused: false, frozen: false,
  mode: 'campaign', levelIndex: 0, depth: 1, level: LEVELS[0],
  depthData: null, explored: new Set(), floorCount: 1,
  player: null, enemies: [], gateOpen: false,
  timeLeft: 0, elapsed: 0, steps: 0, score: 0, runScore: 0, runTime: 0, runSteps: 0,
  effects: { compass: 0, freeze: 0, boots: 0, lanternRadius: 4.2 },
  compassPath: null, waypoint: null, autoPath: null,
  msg: '', msgT: 0, bannerT: 0, muted: false,
  buttons: [], hover: null, camera: { x: 0, y: 0 }, minimap: null,
  unlocked: progress.unlocked || 0,
  completed: progress.completed || [],
  bestScore: progress.bestScore || 0,
  clearLines: [], overLines: [], victoryLines: [],
  portalCooldown: 0, trapCooldown: 0, lastTile: '',
  fx: makeEffects(),
};

function say(msg, seconds = 3.2) { state.msg = msg; state.msgT = seconds; }

function spawnEnemies(level, spawns) {
  const kinds = [
    ...Array(level.stalkers).fill('stalker'),
    ...Array(level.patrollers).fill('patroller'),
    ...Array(level.wraiths).fill('wraith'),
  ];
  return kinds.map((type, i) => {
    const spot = spawns[i % Math.max(1, spawns.length)] || state.depthData.exit;
    return {
      type, x: spot.x + 0.5, y: spot.y + 0.5, path: null, repathT: Math.random() * 0.3,
      phase: i * 1.7, wailing: 0, wailCycle: 3 + i * 1.3, beatIndex: i,
    };
  });
}

function startDepth(depth, keepRun = true) {
  state.depth = depth;
  state.level = state.mode === 'endless' ? endlessLevel(depth) : LEVELS[depth - 1];
  const seed = FIXED_SEED ?? (depth * 7919 + Math.floor(Math.random() * 1e9));
  state.depthData = buildDepth(state.level, seed);
  const d = state.depthData;
  state.floorCount = d.grid.flat().filter(c => c !== 1).length;
  state.explored = new Set();
  state.gateOpen = false;
  state.enemies = spawnEnemies(state.level, d.spawns);
  state.player = {
    x: d.start.x + 0.5, y: d.start.y + 0.5, face: { x: 1, y: 0 }, walkPhase: 0,
    hearts: keepRun && state.player ? Math.min(5, state.player.hearts + 1) : 3,
    invuln: 0, hasKey: false, sealsGot: 0, stamina: 1,
  };
  const clock = state.mode === 'timetrial' ? state.level.time * 0.65 : state.level.time;
  state.timeLeft = clock;
  state.elapsed = 0;
  state.steps = 0;
  if (!keepRun) { state.runScore = 0; state.runTime = 0; state.runSteps = 0; }
  state.score = state.runScore;
  state.effects = { compass: 0, freeze: 0, boots: 0, lanternRadius: 4.2 };
  state.compassPath = null;
  state.waypoint = null;
  state.autoPath = null;
  state.portalCooldown = 0;
  state.trapCooldown = 0;
  state.lastTile = keyOf(d.start.x, d.start.y);
  state.screen = 'play';
  state.paused = false;
  state.bannerT = 2.2;
  revealAround();
  say(`Depth ${depth}: ${state.level.name} — find ${d.seals.length} seals, then the EXIT.`, 4);
}

function revealAround() {
  const d = state.depthData;
  const r = Math.ceil(state.effects.lanternRadius);
  const cx = Math.floor(state.player.x), cy = Math.floor(state.player.y);
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (y < 0 || x < 0 || y >= d.grid.length || x >= d.grid[0].length) continue;
    if (Math.hypot(x + 0.5 - state.player.x, y + 0.5 - state.player.y) <= state.effects.lanternRadius + 0.4)
      state.explored.add(keyOf(x, y));
  }
}

function addScore(points, at = null, label = '') {
  const mult = at ? comboHit(state.fx) : 1;
  const total = (state.mode === 'timetrial' ? points * 2 : points) * mult;
  state.score += total;
  state.runScore = state.score;
  if (at) {
    popup(state.fx, at.x, at.y - 0.7,
      `+${total}${mult > 1 ? `  COMBO x${mult}` : ''}${label ? ' ' + label : ''}`,
      mult > 1 ? '#7ee0c3' : '#ffd166', mult > 1 ? 24 : 20);
  }
  return total;
}

function collide(nx, ny) {
  const d = state.depthData;
  const r = 0.3;
  for (const [cx, cy] of [[nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r]]) {
    if (!isOpen(d.grid, Math.floor(cx), Math.floor(cy), state.gateOpen)) return true;
  }
  return false;
}

function hurtPlayer(cause) {
  const p = state.player;
  if (p.invuln > 0) return;
  p.hearts -= 1;
  p.invuln = 2.2;
  burst(state.fx, p.x, p.y, 'hurt', 34, 1.3);
  shake(state.fx, 0.4);
  state.fx.combo = 0; state.fx.comboT = 0;
  state.timeLeft = Math.max(0, state.timeLeft - 10);
  sound.hurt();
  if (p.hearts <= 0) { gameOver(cause); return; }
  say(`${cause} −1 heart, −10s. Back to the landing!`, 3.5);
  p.x = state.depthData.start.x + 0.5;
  p.y = state.depthData.start.y + 0.5;
  state.autoPath = null;
  state.waypoint = null;
  revealAround();
}

function gameOver(cause) {
  state.screen = 'over';
  state.overLines = [
    cause,
    `Depth ${state.depth} · ${state.level.name}`,
    `Seals ${state.player.sealsGot}/${state.depthData.seals.length} · ${state.steps} steps · ${fmtTime(state.elapsed)}`,
    `Score ${state.score}`,
  ];
  state.bestScore = Math.max(state.bestScore, state.score);
  saveProgress();
  sound.gameOver();
}

function clearDepth() {
  const timeBonus = Math.round(state.timeLeft) * 10;
  addScore(1000 + timeBonus);
  burst(state.fx, state.player.x, state.player.y, 'gold', 70, 1.7);
  ring(state.fx, state.player.x, state.player.y, '#7ee0c3', 40);
  state.runTime += state.elapsed;
  state.runSteps += state.steps;
  if (state.mode !== 'endless') {
    if (!state.completed.includes(state.depth - 1)) state.completed.push(state.depth - 1);
    state.unlocked = Math.max(state.unlocked, Math.min(LEVELS.length - 1, state.depth));
    saveProgress();
  }
  state.clearLines = [
    `Depth ${state.depth} · ${state.level.name} — charted ${Math.round(100 * state.explored.size / state.floorCount)}%`,
    `${fmtTime(state.elapsed)} · ${state.steps} steps · ${fmtTime(state.timeLeft)} to spare (+${timeBonus})`,
    `Score ${state.score}`,
  ];
  state.screen = 'clear';
  sound.clear();
}

function victory() {
  state.bestScore = Math.max(state.bestScore, state.score);
  saveProgress();
  state.victoryLines = [
    'All twelve depths charted, every seal recovered.',
    `Total time ${fmtTime(state.runTime)} · ${state.runSteps} steps walked`,
    `Final score ${state.score}${state.score >= state.bestScore ? ' — a new best!' : ''}`,
  ];
  state.screen = 'victory';
  sound.clear();
}

function checkPickups() {
  const d = state.depthData;
  const p = state.player;
  const tx = Math.floor(p.x), ty = Math.floor(p.y);

  for (const seal of d.seals) {
    if (!seal.taken && seal.x === tx && seal.y === ty) {
      seal.taken = true;
      p.sealsGot += 1;
      addScore(250, p, 'SEAL');
      burst(state.fx, p.x, p.y, 'gold', 40, 1.25);
      ring(state.fx, p.x, p.y);
      sound.seal();
      say(p.sealsGot >= d.seals.length
        ? 'Every seal recovered — the EXIT arch is lit! Go!'
        : `Chart seal ${p.sealsGot}/${d.seals.length} recovered (+250).`);
    }
  }
  if (d.key && !p.hasKey && !state.gateOpen && d.key.x === tx && d.key.y === ty) {
    p.hasKey = true;
    addScore(150, p, 'KEY');
    burst(state.fx, p.x, p.y, 'gold', 26, 1);
    sound.key();
    say('Brass key in hand. The locked gate will open for you.');
  }
  if (d.gate && !state.gateOpen && p.hasKey) {
    const near = Math.abs(d.gate.x + 0.5 - p.x) + Math.abs(d.gate.y + 0.5 - p.y) < 1.6;
    if (near) {
      state.gateOpen = true;
      d.grid[d.gate.y][d.gate.x] = 0;
      addScore(200, p, 'GATE OPEN');
      burst(state.fx, d.gate.x + 0.5, d.gate.y + 0.5, 'tide', 36, 1.2);
      shake(state.fx, 0.22);
      sound.gate();
      say('The brass gate grinds open (+200).');
    }
  }
  for (const pu of d.powerups) {
    if (pu.taken || pu.x !== tx || pu.y !== ty) continue;
    pu.taken = true;
    addScore(100, p);
    burst(state.fx, p.x, p.y, 'tide', 30, 1.1);
    sound.powerup();
    if (pu.id === 'compass') { state.effects.compass = 8; say('Compass! The true path to the EXIT glows gold.'); }
    if (pu.id === 'hourglass') { state.effects.freeze = 5; state.timeLeft += 15; say('Hourglass! +15s and every hunter freezes.'); }
    if (pu.id === 'boots') { state.effects.boots = 12; say('Tide Boots! You run 45% faster.'); }
    if (pu.id === 'lantern') { state.effects.lanternRadius += 2; say('Lantern Oil! Your light reaches farther.'); revealAround(); }
    if (pu.id === 'heart') { p.hearts = Math.min(5, p.hearts + 1); say('A spare heart, warm as a coal.'); }
  }
  if (state.portalCooldown <= 0 && d.portals.length === 2) {
    const idx = d.portals.findIndex(pt => pt.x === tx && pt.y === ty);
    if (idx >= 0) {
      const other = d.portals[1 - idx];
      p.x = other.x + 0.5;
      p.y = other.y + 0.5;
      burst(state.fx, tx + 0.5, ty + 0.5, 'tide', 30, 1.2);
      burst(state.fx, p.x, p.y, 'tide', 30, 1.2);
      ring(state.fx, p.x, p.y, '#7ee0c3');
      state.portalCooldown = 1.2;
      state.autoPath = null;
      state.waypoint = null;
      sound.portal();
      say('The current spits you out across the maze.');
      revealAround();
    }
  }
  if (state.trapCooldown <= 0) {
    const trap = d.traps.find(tr => tr.x === tx && tr.y === ty);
    if (trap) {
      trap.sprung = 0.8;
      state.trapCooldown = 1.4;
      state.timeLeft = Math.max(0, state.timeLeft - 8);
      burst(state.fx, p.x, p.y, 'hurt', 22, 1);
      shake(state.fx, 0.28);
      popup(state.fx, p.x, p.y - 0.7, '-8s SPIKES!', '#ff5d73', 20);
      sound.trap();
      say('Spike trap! −8s while you wrench free.');
    }
  }
  if (d.exit.x === tx && d.exit.y === ty) {
    if (p.sealsGot >= d.seals.length) clearDepth();
    else if (state.msgT <= 0) {
      sound.locked();
      say(`The EXIT arch is dark: ${d.seals.length - p.sealsGot} seal(s) still missing.`);
    }
  }
}

// ---------- hunters ----------
function enemyTarget(e) {
  const d = state.depthData;
  if (e.type === 'patroller') {
    const beats = [...d.seals.filter(s => !s.taken), d.exit, d.start];
    const beat = beats[e.beatIndex % beats.length];
    if (Math.floor(e.x) === beat.x && Math.floor(e.y) === beat.y) e.beatIndex += 1;
    return beats[e.beatIndex % beats.length];
  }
  return { x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
}

function updateEnemies(dt) {
  if (state.effects.freeze > 0) return;
  const d = state.depthData;
  for (const e of state.enemies) {
    if (e.type === 'wraith') {
      e.wailCycle -= dt;
      if (e.wailCycle <= 0) { e.wailing = 1.4; e.wailCycle = 5.5; sound.wail(); }
      if (e.wailing > 0) { e.wailing -= dt; continue; } // frozen mid-wail: your window
    }
    e.repathT -= dt;
    if (e.repathT <= 0 || !e.path || !e.path.length) {
      e.path = astar(d.grid, { x: Math.floor(e.x), y: Math.floor(e.y) }, enemyTarget(e), state.gateOpen);
      e.repathT = ENEMY_TYPES[e.type].repath;
    }
    if (!e.path || !e.path.length) continue;
    const next = e.path[0];
    const tx = next.x + 0.5, ty = next.y + 0.5;
    const dx = tx - e.x, dy = ty - e.y;
    const dist = Math.hypot(dx, dy);
    const speed = ENEMY_TYPES[e.type].speed * (1 + (state.depth - 1) * 0.03);
    if (dist < 0.06) { e.path.shift(); continue; }
    const step = Math.min(dist, speed * dt);
    e.x += (dx / dist) * step;
    e.y += (dy / dist) * step;
    if (Math.hypot(e.x - state.player.x, e.y - state.player.y) < 0.55) {
      hurtPlayer(e.type === 'stalker' ? 'The Stalker found you!'
        : e.type === 'wraith' ? 'The Wraith brushed through you!'
        : 'The Patroller ran you down!');
      if (state.screen !== 'play') return;
    }
  }
}

// ---------- input ----------
const keys = new Set();
addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  keys.add(k);
  sound.ensure();
  if (k === 'm') { state.muted = sound.toggleMute(); return; }
  if (state.screen === 'menu') {
    if (k === 'enter' || k === ' ') startDepth(state.mode === 'endless' ? 1 : state.levelIndex + 1, false);
    if (k === '1' || k === '2' || k === '3') state.mode = MODES[Number(k) - 1].id;
    return;
  }
  if (k === 'p' || k === 'escape') {
    if (state.screen === 'play') state.paused = !state.paused;
    return;
  }
  if (k === 'r' && (state.screen === 'play' || state.screen === 'over')) startDepth(state.depth, false);
  if (k === 'enter' && state.screen === 'clear') nextDepth();
});
addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));

function nextDepth() {
  if (state.mode !== 'endless' && state.depth >= LEVELS.length) victory();
  else startDepth(state.depth + 1, true);
}

function canvasPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (canvas.width / rect.width),
    y: (ev.clientY - rect.top) * (canvas.height / rect.height),
  };
}
canvas.addEventListener('mousemove', (ev) => { state.hover = canvasPoint(ev); });
canvas.addEventListener('click', (ev) => {
  sound.ensure();
  const pt = canvasPoint(ev);
  const hit = state.buttons.find(b => pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h);
  if (hit) { sound.click(); handleAction(hit.action); return; }
  if (state.screen !== 'play' || state.paused) return;
  // click the maze, or the chart, to auto-walk there
  let tile = null;
  if (pt.x >= MAZE_X && pt.y >= MAZE_Y && pt.x < MAZE_X + 20 * TILE && pt.y < MAZE_Y + 13 * TILE) {
    tile = {
      x: Math.floor(state.camera.x + (pt.x - MAZE_X) / TILE),
      y: Math.floor(state.camera.y + (pt.y - MAZE_Y) / TILE),
    };
  } else if (state.minimap) {
    const { ox, oy, cell } = state.minimap;
    tile = { x: Math.floor((pt.x - ox) / cell), y: Math.floor((pt.y - oy) / cell) };
  }
  if (!tile) return;
  const d = state.depthData;
  if (!isOpen(d.grid, tile.x, tile.y, state.gateOpen)) { say('That way is solid rock.'); return; }
  const path = astar(d.grid, { x: Math.floor(state.player.x), y: Math.floor(state.player.y) }, tile, state.gateOpen);
  if (path && path.length) {
    state.autoPath = path;
    state.waypoint = tile;
    say('Course plotted. Click again or press a direction to take the helm.');
  } else say('No route there yet — the gate may still be locked.');
});

function handleAction(action) {
  if (action.startsWith('mode:')) state.mode = action.slice(5);
  else if (action.startsWith('level:')) state.levelIndex = Number(action.slice(6));
  else if (action === 'start') startDepth(state.mode === 'endless' ? 1 : state.levelIndex + 1, false);
  else if (action === 'next') nextDepth();
  else if (action === 'restart') startDepth(state.depth, false);
  else if (action === 'resume') state.paused = false;
  else if (action === 'menu') { state.screen = 'menu'; state.paused = false; }
}

// ---------- update ----------
function update(dt) {
  if (!state.frozen) updateEffects(state.fx, dt);
  if (state.frozen || state.paused || state.screen !== 'play') return;
  const p = state.player;
  state.elapsed += dt;
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) { state.timeLeft = 0; gameOver('The tide-clock ran out.'); return; }
  state.msgT = Math.max(0, state.msgT - dt);
  state.bannerT = Math.max(0, state.bannerT - dt);
  state.portalCooldown = Math.max(0, state.portalCooldown - dt);
  state.trapCooldown = Math.max(0, state.trapCooldown - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  for (const trap of state.depthData.traps) trap.sprung = Math.max(0, trap.sprung - dt);
  state.effects.compass = Math.max(0, state.effects.compass - dt);
  state.effects.freeze = Math.max(0, state.effects.freeze - dt);
  state.effects.boots = Math.max(0, state.effects.boots - dt);
  if (state.effects.compass > 0) {
    state.compassPath = astar(state.depthData.grid,
      { x: Math.floor(p.x), y: Math.floor(p.y) }, state.depthData.exit, state.gateOpen);
  }

  let mx = 0, my = 0;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  if (keys.has('w') || keys.has('arrowup')) my -= 1;
  if (keys.has('s') || keys.has('arrowdown')) my += 1;

  if (mx || my) { state.autoPath = null; state.waypoint = null; }
  else if (state.autoPath && state.autoPath.length) {
    const next = state.autoPath[0];
    const dx = next.x + 0.5 - p.x, dy = next.y + 0.5 - p.y;
    if (Math.hypot(dx, dy) < 0.08) state.autoPath.shift();
    else { mx = dx; my = dy; }
    if (!state.autoPath.length) state.waypoint = null;
  }

  const sprinting = (keys.has('shift')) && p.stamina > 0.02 && (mx || my);
  p.stamina = Math.max(0, Math.min(1, p.stamina + (sprinting ? -dt * 0.42 : dt * 0.3)));
  if (mx || my) {
    const len = Math.hypot(mx, my);
    const speed = 4.3 * (state.effects.boots > 0 ? 1.45 : 1) * (sprinting ? 1.5 : 1);
    const vx = (mx / len) * speed * dt, vy = (my / len) * speed * dt;
    if (!collide(p.x + vx, p.y)) p.x += vx;
    if (!collide(p.x, p.y + vy)) p.y += vy;
    p.face = { x: Math.sign(mx), y: Math.sign(my) };
    p.walkPhase += dt * (sprinting ? 15 : 10);
    const tileKey = keyOf(Math.floor(p.x), Math.floor(p.y));
    if (tileKey !== state.lastTile) {
      state.lastTile = tileKey;
      state.steps += 1;
      if (state.steps % 2 === 0) sound.step();
      revealAround();
    }
  }

  checkPickups();
  if (state.screen === 'play') updateEnemies(dt);
}

// ---------- screenshot staging (?shot=cover|chart|deep|victory) ----------
// Real game states, arranged so each screenshot shows the systems at work.
function stageShot(name) {
  state.frozen = true;
  if (name === 'chart') {
    state.screen = 'menu';
    state.unlocked = 6;
    state.completed = [0, 1, 2, 3, 4, 5];
    state.levelIndex = 6;
    state.bestScore = 18450;
    return;
  }
  if (name === 'victory') {
    startDepth(12, false);
    const d = state.depthData;
    for (let y = 0; y < d.grid.length; y++)
      for (let x = 0; x < d.grid[0].length; x++) state.explored.add(keyOf(x, y));
    d.seals.forEach(seal => { seal.taken = true; });
    state.player.sealsGot = d.seals.length;
    state.player.x = d.exit.x + 0.5;
    state.player.y = d.exit.y + 0.5;
    state.gateOpen = true;
    if (d.gate) d.grid[d.gate.y][d.gate.x] = 0;
    state.timeLeft = 74;
    state.elapsed = 266;
    state.steps = 388;
    state.bannerT = 0;
    state.msg = '';
    state.msgT = 0;
    state.score = 24850;
    state.runTime = 1834;
    state.runSteps = 2917;
    state.bestScore = 24850;
    victory();
    return;
  }
  const depth = name === 'deep' ? 10 : 4;
  startDepth(depth, false);
  const d = state.depthData;
  const p = state.player;
  // chart most of the maze, as a run in progress would
  for (let y = 0; y < d.grid.length; y++) for (let x = 0; x < d.grid[0].length; x++) {
    const frac = name === 'deep' ? 0.72 : 0.94;
    if (((x * 31 + y * 17) % 100) / 100 < frac) state.explored.add(keyOf(x, y));
  }
  // stand a few tiles from the EXIT, seals nearly all gathered
  const route = astar(d.grid, d.start, d.exit, true) || [];
  const stand = route[Math.max(0, route.length - 13)] || d.exit;
  p.x = stand.x + 0.5;
  p.y = stand.y + 0.5;
  p.face = { x: 1, y: 0 };
  p.hearts = name === 'deep' ? 2 : 3;
  p.hasKey = true;
  state.gateOpen = true;
  if (d.gate) d.grid[d.gate.y][d.gate.x] = 0;
  d.seals.forEach((seal, i) => { seal.taken = i < d.seals.length - 1; });
  p.sealsGot = d.seals.length - 1;
  // keep the last seal in view of the camera
  const lastSeal = d.seals[d.seals.length - 1];
  const nearSpot = route[Math.max(0, route.length - 16)] || stand;
  lastSeal.x = nearSpot.x; lastSeal.y = nearSpot.y;
  state.explored.add(keyOf(lastSeal.x, lastSeal.y));
  state.explored.add(keyOf(d.exit.x, d.exit.y));
  // hunters closing in, one of each kind in frame
  const kinds = ['stalker', 'patroller', 'wraith'];
  state.enemies = kinds.map((type, i) => {
    const spot = route[Math.max(0, route.length - [22, 18, 9][i])] || stand;
    state.explored.add(keyOf(spot.x, spot.y));
    return {
      type, x: spot.x + 0.5, y: spot.y + 0.5, path: null, repathT: 9,
      phase: i * 1.7, wailing: type === 'wraith' ? 1 : 0, wailCycle: 9, beatIndex: 0,
    };
  });
  state.effects.compass = 6.5;
  state.effects.boots = 8;
  if (name === 'deep') state.effects.freeze = 3.4;
  state.compassPath = astar(d.grid, { x: stand.x, y: stand.y }, d.exit, true);
  state.timeLeft = name === 'deep' ? 96 : 107;
  state.elapsed = name === 'deep' ? 194 : 83;
  state.steps = name === 'deep' ? 412 : 213;
  state.score = name === 'deep' ? 9320 : 4850;
  // juice mid-flight, exactly as a pickup chain looks in play
  state.fx.combo = 3; state.fx.comboT = 4.2; state.fx.bestCombo = 3;
  burst(state.fx, p.x, p.y, 'gold', 30, 1.5);
  ring(state.fx, p.x, p.y);
  burst(state.fx, lastSeal.x + 0.5, lastSeal.y + 0.5, 'tide', 18, 1.1);
  popup(state.fx, p.x - 1.2, p.y - 1.6, '+750  COMBO x3 SEAL', '#7ee0c3', 25);
  popup(state.fx, p.x - 0.6, p.y - 2.7, '+300  COMBO x3', '#ffd166', 20);
  for (let i = 0; i < 8; i++) updateEffects(state.fx, 0.045);
  state.bannerT = 0;
  state.msg = name === 'deep'
    ? 'Hourglass! Hunters frozen — one seal left, then the EXIT.'
    : 'Compass path lit · 2/3 seals · the Stalker is A*-hunting you.';
  state.msgT = 99;
  revealAround();
}

if (SHOT) stageShot(SHOT);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawGame(ctx, state, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
