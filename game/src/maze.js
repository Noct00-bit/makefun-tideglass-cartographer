// Maze generation, A* pathfinding and fair item placement.
// Grid values: 1 = wall, 0 = floor, 2 = locked gate (wall until the key turns).

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const keyOf = (x, y) => x + ',' + y;
export const inBounds = (grid, x, y) => y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
export const isOpen = (grid, x, y, gateOpen) =>
  inBounds(grid, x, y) && (grid[y][x] === 0 || (gateOpen && grid[y][x] === 2));

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function generateMaze(w, h, loops, rng) {
  const grid = Array.from({ length: h }, () => Array(w).fill(1));
  const stack = [[1, 1]];
  grid[1][1] = 0;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS
      .map(([dx, dy]) => [x + dx * 2, y + dy * 2, x + dx, y + dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && grid[ny][nx] === 1);
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, mx, my] = options[Math.floor(rng() * options.length)];
    grid[my][mx] = 0;
    grid[ny][nx] = 0;
    stack.push([nx, ny]);
  }
  // Braid: knock through a few walls so a wrong turn is a detour, not a death sentence,
  // and so hunters and hunted can circle each other.
  let knocked = 0, guard = 0;
  while (knocked < loops && guard++ < loops * 60) {
    const x = 1 + Math.floor(rng() * (w - 2));
    const y = 1 + Math.floor(rng() * (h - 2));
    if (grid[y][x] !== 1) continue;
    const horiz = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
    const vert = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
    if (horiz !== vert) { grid[y][x] = 0; knocked++; }
  }
  return grid;
}

// A* over the tile grid with a Manhattan heuristic. Returns tiles after `from`,
// ending at `to`, or null when no route exists.
export function astar(grid, from, to, gateOpen) {
  if (!isOpen(grid, to.x, to.y, gateOpen) && !(to.x === from.x && to.y === from.y)) return null;
  const open = [{ x: from.x, y: from.y, g: 0, f: 0, parent: null }];
  const seen = new Map([[keyOf(from.x, from.y), open[0]]]);
  const heuristic = (x, y) => Math.abs(x - to.x) + Math.abs(y - to.y);
  open[0].f = heuristic(from.x, from.y);
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[best].f) best = i;
    const cur = open.splice(best, 1)[0];
    if (cur.x === to.x && cur.y === to.y) {
      const path = [];
      for (let n = cur; n.parent; n = n.parent) path.push({ x: n.x, y: n.y });
      return path.reverse();
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isOpen(grid, nx, ny, gateOpen)) continue;
      const g = cur.g + 1;
      const old = seen.get(keyOf(nx, ny));
      if (old && old.g <= g) continue;
      const node = { x: nx, y: ny, g, f: g + heuristic(nx, ny), parent: cur };
      seen.set(keyOf(nx, ny), node);
      open.push(node);
    }
  }
  return null;
}

export function bfsDistances(grid, from, gateOpen) {
  const dist = new Map([[keyOf(from.x, from.y), 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = dist.get(keyOf(cur.x, cur.y));
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isOpen(grid, nx, ny, gateOpen) || dist.has(keyOf(nx, ny))) continue;
      dist.set(keyOf(nx, ny), d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Builds one complete, always-solvable depth: exit at the far end of the maze,
// seals in distant dead ends, a locked gate on the true route with its key on
// the near side, a portal pair, spike traps and the five power-ups scattered
// where a detour is a real decision.
export function buildDepth(level, seed) {
  const rng = makeRng(seed);
  const grid = generateMaze(level.w, level.h, level.loops, rng);
  const start = { x: 1, y: 1 };
  const dist = bfsDistances(grid, start, true);
  const floors = [];
  for (let y = 0; y < level.h; y++)
    for (let x = 0; x < level.w; x++)
      if (grid[y][x] === 0) floors.push({ x, y, d: dist.get(keyOf(x, y)) ?? 0 });

  const far = [...floors].sort((a, b) => b.d - a.d);
  const exit = { x: far[0].x, y: far[0].y };
  const used = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y)]);
  const claim = (p) => { used.add(keyOf(p.x, p.y)); return { x: p.x, y: p.y }; };

  // Locked gate on the solution route, key reachable before it.
  const solution = astar(grid, start, exit, true) || [];
  let gate = null, key = null;
  if (solution.length > 18) {
    const gateTile = solution[Math.floor(solution.length * 0.62)];
    grid[gateTile.y][gateTile.x] = 2;
    gate = claim(gateTile);
    const nearDist = bfsDistances(grid, start, false);
    const keySpots = floors.filter(p =>
      !used.has(keyOf(p.x, p.y)) && nearDist.has(keyOf(p.x, p.y)) && nearDist.get(keyOf(p.x, p.y)) > 6);
    if (keySpots.length) key = claim(shuffled(keySpots, rng)[0]);
    else { grid[gate.y][gate.x] = 0; gate = null; }
  }

  // Seals: prefer dead ends far from the start and from each other.
  const deadEnds = floors.filter(p =>
    DIRS.filter(([dx, dy]) => grid[p.y + dy]?.[p.x + dx] === 0).length === 1);
  const sealPool = shuffled([...deadEnds, ...far.slice(0, 40)], rng)
    .sort((a, b) => b.d - a.d);
  const seals = [];
  for (const p of sealPool) {
    if (seals.length >= level.seals) break;
    if (used.has(keyOf(p.x, p.y)) || p.d < 8) continue;
    if (seals.some(s => Math.abs(s.x - p.x) + Math.abs(s.y - p.y) < 7)) continue;
    seals.push({ ...claim(p), taken: false });
  }
  for (const p of far) { // top up if dead ends ran dry
    if (seals.length >= level.seals) break;
    if (!used.has(keyOf(p.x, p.y))) seals.push({ ...claim(p), taken: false });
  }

  // Portal pair: two distant floors, a shortcut that cuts both ways.
  const portalSpots = shuffled(floors.filter(p => !used.has(keyOf(p.x, p.y)) && p.d > 10), rng);
  const portals = portalSpots.length >= 2
    ? [claim(portalSpots[0]), claim(portalSpots[portalSpots.length - 1])]
    : [];

  const free = () => shuffled(floors.filter(p => !used.has(keyOf(p.x, p.y)) && p.d > 5), rng);

  const traps = free().slice(0, level.traps).map(p => ({ ...claim(p), sprung: 0 }));
  const powerupIds = ['compass', 'hourglass', 'boots', 'lantern', 'heart'];
  const powerups = free().slice(0, powerupIds.length)
    .map((p, i) => ({ ...claim(p), id: powerupIds[i], taken: false }));

  const spawnPool = shuffled(floors.filter(p => p.d > 12), rng);
  const spawns = [];
  const want = level.stalkers + level.patrollers + level.wraiths;
  for (const p of spawnPool) {
    if (spawns.length >= want) break;
    if (spawns.some(s => Math.abs(s.x - p.x) + Math.abs(s.y - p.y) < 6)) continue;
    spawns.push({ x: p.x, y: p.y });
  }

  return { grid, start, exit, gate, key, seals, portals, traps, powerups, spawns, solutionLength: solution.length };
}
