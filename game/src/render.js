// All drawing: the maze view, the chart that fills in as you walk,
// the HUD (timer, steps, score, hearts, seals) and every screen.

import {
  VIEW_W, VIEW_H, TILE, VIEW_TILES_X, VIEW_TILES_Y, MAZE_X, MAZE_Y,
  PANEL_X, PANEL_W, LEVELS, MODES, ENEMY_TYPES, POWERUPS, PALETTE,
} from './config.js';
import { keyOf } from './maze.js';
import { shakeOffset } from './effects.js';

const P = PALETTE;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, str, x, y, size, color, align = 'left', weight = '700', font = 'system-ui, sans-serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  return ((n * 1274126177) >>> 0) / 4294967296;
}
export const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

function drawBackground(ctx, t = 0) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#0d2a42');
  g.addColorStop(0.55, '#0a2033');
  g.addColorStop(1, '#050f18');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // god-rays slanting through the water, swaying slowly
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const sway = Math.sin(t * 0.35 + i * 1.7) * 46;
    const x = 90 + i * 215 + sway;
    const ray = ctx.createLinearGradient(x, 0, x + 190, VIEW_H);
    ray.addColorStop(0, 'rgba(126,224,195,0.10)');
    ray.addColorStop(1, 'rgba(126,224,195,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(x, -20); ctx.lineTo(x + 74, -20);
    ctx.lineTo(x + 265, VIEW_H + 20); ctx.lineTo(x + 130, VIEW_H + 20);
    ctx.closePath(); ctx.fill();
  }
  // drifting plankton motes
  for (let i = 0; i < 70; i++) {
    const mx = (hash2(i, 7) * VIEW_W + t * (4 + hash2(i, 3) * 9)) % VIEW_W;
    const my = (hash2(i, 11) * VIEW_H + Math.sin(t * 0.7 + i) * 9 + VIEW_H) % VIEW_H;
    ctx.fillStyle = `rgba(207,232,239,${0.10 + hash2(i, 5) * 0.22})`;
    ctx.beginPath(); ctx.arc(mx, my, 1 + hash2(i, 13) * 1.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,180,200,0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x < VIEW_W; x += 44) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VIEW_H); ctx.stroke(); }
  for (let y = 0; y < VIEW_H; y += 44) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke(); }
  // vignette
  const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(2,7,12,0.5)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function button(ctx, state, x, y, w, h, label, action, opts = {}) {
  const hot = state.hover && state.hover.x >= x && state.hover.x <= x + w &&
              state.hover.y >= y && state.hover.y <= y + h;
  ctx.fillStyle = opts.active ? '#1f8291' : hot ? '#1a4a63' : '#12344a';
  rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = opts.active ? P.gold : P.panelEdge;
  ctx.lineWidth = opts.active ? 2.5 : 1.5;
  rr(ctx, x, y, w, h, 10); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 19, opts.disabled ? '#5f7c8a' : P.cream, 'center');
  if (!opts.disabled) state.buttons.push({ x, y, w, h, action });
}

// ---------- icons ----------
export function drawSealIcon(ctx, cx, cy, r, t = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(t * 2) * 0.15);
  ctx.fillStyle = P.gold;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rad = i % 2 === 0 ? r : r * 0.42;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a5a12';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawKeyIcon(ctx, cx, cy, r) {
  ctx.strokeStyle = P.key;
  ctx.lineWidth = Math.max(3, r * 0.28);
  ctx.beginPath(); ctx.arc(cx - r * 0.45, cy, r * 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy); ctx.lineTo(cx + r * 1.1, cy);
  ctx.moveTo(cx + r * 0.75, cy); ctx.lineTo(cx + r * 0.75, cy + r * 0.55);
  ctx.moveTo(cx + r * 1.1, cy); ctx.lineTo(cx + r * 1.1, cy + r * 0.7);
  ctx.stroke();
}
function drawHeartIcon(ctx, cx, cy, r, filled = true) {
  ctx.fillStyle = filled ? '#ff5d73' : '#3a4a55';
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.85);
  ctx.bezierCurveTo(cx - r * 1.5, cy - r * 0.1, cx - r * 0.75, cy - r * 1.15, cx, cy - r * 0.35);
  ctx.bezierCurveTo(cx + r * 0.75, cy - r * 1.15, cx + r * 1.5, cy - r * 0.1, cx, cy + r * 0.85);
  ctx.fill();
}
function drawPowerupIcon(ctx, id, cx, cy, r, t = 0) {
  const def = POWERUPS.find(p => p.id === id);
  ctx.save();
  ctx.translate(cx, cy + Math.sin(t * 3 + cx) * 2);
  ctx.fillStyle = 'rgba(7,19,28,0.75)';
  ctx.beginPath(); ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = def.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = def.color;
  ctx.strokeStyle = def.color;
  if (id === 'compass') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.75); ctx.lineTo(r * 0.28, 0); ctx.lineTo(0, r * 0.75); ctx.lineTo(-r * 0.28, 0);
    ctx.closePath(); ctx.fill();
  } else if (id === 'hourglass') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.7); ctx.lineTo(r * 0.5, -r * 0.7); ctx.lineTo(0, 0);
    ctx.lineTo(r * 0.5, r * 0.7); ctx.lineTo(-r * 0.5, r * 0.7); ctx.lineTo(0, 0);
    ctx.closePath(); ctx.fill();
  } else if (id === 'boots') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.35, -r * 0.75); ctx.lineTo(r * 0.25, -r * 0.75); ctx.lineTo(r * 0.25, r * 0.25);
    ctx.lineTo(r * 0.8, r * 0.55); ctx.lineTo(r * 0.8, r * 0.8); ctx.lineTo(-r * 0.35, r * 0.8);
    ctx.closePath(); ctx.fill();
  } else if (id === 'lantern') {
    rr(ctx, -r * 0.45, -r * 0.7, r * 0.9, r * 1.4, 5); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'heart') {
    drawHeartIcon(ctx, 0, 0, r * 0.72, true);
  }
  ctx.restore();
}

function drawPlayer(ctx, px, py, state, t) {
  const bob = Math.sin(state.player.walkPhase) * 2.2;
  const blink = state.player.invuln > 0 && Math.floor(t * 10) % 2 === 0;
  ctx.save();
  ctx.translate(px, py + bob * 0.4);
  if (blink) ctx.globalAlpha = 0.35;
  // lantern glow
  const glow = ctx.createRadialGradient(14, 6, 2, 14, 6, 58);
  glow.addColorStop(0, 'rgba(255,209,102,0.5)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(14, 6, 58, 0, Math.PI * 2); ctx.fill();
  // cloak
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(13, 16); ctx.lineTo(-13, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c7431f';
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(13, 16); ctx.lineTo(0, 16); ctx.closePath(); ctx.fill();
  // head + chart-hat
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(0, -13, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath(); ctx.ellipse(0, -19, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#155e6b';
  rr(ctx, -8, -29, 16, 11, 4); ctx.fill();
  ctx.fillStyle = P.gold;
  ctx.fillRect(-8, -21, 16, 3);
  // eyes toward facing
  ctx.fillStyle = '#12222e';
  const fx = state.player.face.x * 3, fy = state.player.face.y * 2;
  ctx.beginPath(); ctx.arc(-3.5 + fx, -13 + fy, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.5 + fx, -13 + fy, 1.7, 0, Math.PI * 2); ctx.fill();
  // held lantern
  ctx.strokeStyle = '#8a5a12'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(15, 0); ctx.stroke();
  ctx.fillStyle = '#ffb454';
  rr(ctx, 11, -1, 9, 12, 3); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(15.5, 5, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawEnemy(ctx, e, px, py, t) {
  ctx.save();
  ctx.translate(px, py);
  const def = ENEMY_TYPES[e.type];
  if (e.type === 'stalker') {
    ctx.fillStyle = '#4c2a85';
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(15, 16); ctx.lineTo(7, 11); ctx.lineTo(0, 17);
    ctx.lineTo(-7, 11); ctx.lineTo(-15, 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(0, -8, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1b0f33';
    ctx.beginPath(); ctx.ellipse(0, -6, 7, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath(); ctx.arc(-3, -8, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -8, 2, 0, Math.PI * 2); ctx.fill();
  } else if (e.type === 'patroller') {
    const wiggle = Math.sin(t * 8 + e.phase) * 2;
    ctx.strokeStyle = '#a85f22'; ctx.lineWidth = 3.5;
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(s * 10, -2 + i * 6);
      ctx.lineTo(s * (19 + (i % 2) * 3), 2 + i * 6 + wiggle * s);
      ctx.stroke();
    }
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b96a28';
    ctx.beginPath(); ctx.ellipse(0, -3, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-5, -13, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -13, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#12222e';
    ctx.beginPath(); ctx.arc(-5, -13, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -13, 2, 0, Math.PI * 2); ctx.fill();
    // brass key-wind on its back: it walks a beat, like clockwork
    ctx.strokeStyle = P.gold; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, -19); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -22, 4.5, 0, Math.PI * 2); ctx.stroke();
  } else { // wraith
    const hover = Math.sin(t * 3 + e.phase) * 3;
    ctx.translate(0, hover);
    ctx.globalAlpha = e.wailing > 0 ? 0.95 : 0.82;
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(-13, 16); ctx.lineTo(-13, -6);
    ctx.arc(0, -6, 13, Math.PI, 0);
    ctx.lineTo(13, 16); ctx.lineTo(7, 10); ctx.lineTo(0, 17); ctx.lineTo(-7, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#274b5c';
    ctx.beginPath(); ctx.ellipse(-4.5, -8, 2.6, 4.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4.5, -8, 2.6, 4.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, e.wailing > 0 ? 3 : 1, 3.2, e.wailing > 0 ? 5 : 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------- maze view ----------
function drawMaze(ctx, state, t) {
  const d = state.depthData;
  const grid = d.grid;
  const camX = Math.max(0, Math.min(grid[0].length - VIEW_TILES_X, state.player.x - VIEW_TILES_X / 2));
  const camY = Math.max(0, Math.min(grid.length - VIEW_TILES_Y, state.player.y - VIEW_TILES_Y / 2));
  state.camera = { x: camX, y: camY };

  ctx.save();
  rr(ctx, MAZE_X - 4, MAZE_Y - 4, VIEW_TILES_X * TILE + 8, VIEW_TILES_Y * TILE + 8, 14);
  ctx.fillStyle = '#04101a'; ctx.fill();
  ctx.strokeStyle = P.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, MAZE_X, MAZE_Y, VIEW_TILES_X * TILE, VIEW_TILES_Y * TILE, 10);
  ctx.clip();

  const x0 = Math.floor(camX), y0 = Math.floor(camY);
  const toPx = (tx, ty) => [MAZE_X + (tx - camX) * TILE, MAZE_Y + (ty - camY) * TILE];
  const radius = state.effects.lanternRadius;

  for (let ty = y0; ty <= y0 + VIEW_TILES_Y; ty++) {
    for (let tx = x0; tx <= x0 + VIEW_TILES_X; tx++) {
      if (ty < 0 || tx < 0 || ty >= grid.length || tx >= grid[0].length) continue;
      const [px, py] = toPx(tx, ty);
      const cell = grid[ty][tx];
      if (cell === 1) {
        ctx.fillStyle = P.wallDark;
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        ctx.fillStyle = P.wall;
        ctx.fillRect(px, py, TILE + 1, TILE - 7);
        if (grid[ty + 1]?.[tx] === 0 || grid[ty + 1]?.[tx] === 2) {
          ctx.fillStyle = P.wallTop;
          ctx.fillRect(px, py + TILE - 12, TILE + 1, 5);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        const h1 = hash2(tx, ty);
        if (h1 > 0.55) ctx.fillRect(px + 6 + h1 * 24, py + 8 + h1 * 16, 5, 3);
        if (h1 < 0.3) { ctx.fillStyle = '#2e9e8f'; ctx.beginPath(); ctx.arc(px + 10 + h1 * 60, py + 30, 3.5, 0, Math.PI * 2); ctx.fill(); }
      } else {
        ctx.fillStyle = (tx + ty) % 2 === 0 ? P.floor : P.floorAlt;
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        if (hash2(tx * 3, ty * 7) > 0.8) {
          ctx.fillStyle = 'rgba(232,217,176,0.13)';
          ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  const explored = (tx, ty) => state.explored.has(keyOf(tx, ty));

  // compass path
  if (state.effects.compass > 0 && state.compassPath) {
    ctx.fillStyle = 'rgba(255,209,102,0.9)';
    for (const p of state.compassPath) {
      const [px, py] = toPx(p.x + 0.5, p.y + 0.5);
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (state.waypoint) {
    const [px, py] = toPx(state.waypoint.x + 0.5, state.waypoint.y + 0.5);
    ctx.strokeStyle = P.coral; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py, 11 + Math.sin(t * 5) * 2.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = P.coral;
    ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2); ctx.fill();
  }

  // traps, portals, gate, exit, pickups
  for (const trap of d.traps) {
    if (!explored(trap.x, trap.y)) continue;
    const [px, py] = toPx(trap.x, trap.y);
    ctx.fillStyle = '#0a2536';
    rr(ctx, px + 5, py + 5, TILE - 10, TILE - 10, 6); ctx.fill();
    ctx.fillStyle = trap.sprung > 0 ? '#ff5d73' : '#b8cdd6';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const sx = px + 11 + i * 11, sy = py + 30 - j * 2;
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy); ctx.lineTo(sx, sy - 13 - (trap.sprung > 0 ? 5 : 0)); ctx.lineTo(sx + 4, sy);
      ctx.closePath(); ctx.fill();
    }
  }
  for (const portal of d.portals) {
    if (!explored(portal.x, portal.y)) continue;
    const [px, py] = toPx(portal.x + 0.5, portal.y + 0.5);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = i % 2 ? '#7ee0c3' : '#4cc9f0';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(px, py, 15 - i * 4, 19 - i * 4.5, Math.sin(t * 2.4 + i) * 0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(126,224,195,0.25)';
    ctx.beginPath(); ctx.ellipse(px, py, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (d.gate && !state.gateOpen && explored(d.gate.x, d.gate.y)) {
    const [px, py] = toPx(d.gate.x, d.gate.y);
    ctx.fillStyle = '#3a2c14';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = P.key; ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + 7 + i * 10, py + 2); ctx.lineTo(px + 7 + i * 10, py + TILE - 2); ctx.stroke();
    }
    ctx.fillStyle = P.key;
    rr(ctx, px + TILE / 2 - 8, py + TILE / 2 - 8, 16, 16, 4); ctx.fill();
    ctx.fillStyle = '#3a2c14';
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2 - 2, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(px + TILE / 2 - 2, py + TILE / 2, 4, 6);
  }
  if (explored(d.exit.x, d.exit.y) || state.effects.compass > 0) {
    const [px, py] = toPx(d.exit.x, d.exit.y);
    const ready = state.player.sealsGot >= d.seals.length;
    const pulse = 0.55 + Math.sin(t * 3.2) * 0.2;
    const glow = ctx.createRadialGradient(px + 22, py + 22, 4, px + 22, py + 22, 52);
    glow.addColorStop(0, ready ? `rgba(255,209,102,${pulse})` : 'rgba(255,209,102,0.22)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 34, py - 34, TILE + 68, TILE + 68);
    ctx.fillStyle = ready ? '#8a5a12' : '#7a5a1e';
    rr(ctx, px + 4, py + 2, TILE - 8, TILE - 2, 16); ctx.fill();
    ctx.fillStyle = ready ? '#ffe9a8' : '#d9c48f';
    rr(ctx, px + 10, py + 9, TILE - 20, TILE - 9, 11); ctx.fill();
    text(ctx, 'EXIT', px + TILE / 2, py - 10, 17, P.gold, 'center');
    if (!ready) {
      drawSealIcon(ctx, px + TILE / 2, py + TILE / 2 + 2, 10, t);
    }
  }
  if (d.key && !state.player.hasKey && !state.gateOpen && explored(d.key.x, d.key.y)) {
    const [px, py] = toPx(d.key.x + 0.5, d.key.y + 0.5);
    const glow = ctx.createRadialGradient(px, py, 2, px, py, 30);
    glow.addColorStop(0, 'rgba(242,176,78,0.55)'); glow.addColorStop(1, 'rgba(242,176,78,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(px, py, 30, 0, Math.PI * 2); ctx.fill();
    drawKeyIcon(ctx, px - 6, py, 13);
  }
  for (const seal of d.seals) {
    if (seal.taken || !explored(seal.x, seal.y)) continue;
    const [px, py] = toPx(seal.x + 0.5, seal.y + 0.5);
    const glow = ctx.createRadialGradient(px, py, 2, px, py, 32);
    glow.addColorStop(0, 'rgba(255,209,102,0.5)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(px, py, 32, 0, Math.PI * 2); ctx.fill();
    drawSealIcon(ctx, px, py, 15, t);
  }
  for (const pu of d.powerups) {
    if (pu.taken || !explored(pu.x, pu.y)) continue;
    const [px, py] = toPx(pu.x + 0.5, pu.y + 0.5);
    drawPowerupIcon(ctx, pu.id, px, py, 14, t);
  }

  for (const e of state.enemies) {
    const etx = Math.floor(e.x), ety = Math.floor(e.y);
    if (!explored(etx, ety)) continue;
    const [px, py] = toPx(e.x, e.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(px, py + 16, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
    drawEnemy(ctx, e, px, py, t);
    if (state.effects.freeze > 0) {
      ctx.strokeStyle = 'rgba(126,224,195,0.9)'; ctx.lineWidth = 2.5;
      rr(ctx, px - 17, py - 24, 34, 44, 8); ctx.stroke();
    }
  }

  const [ppx, ppy] = toPx(state.player.x, state.player.y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(ppx, ppy + 16, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  drawPlayer(ctx, ppx, ppy, state, t);

  // fog: charted tiles stay dim, uncharted go near-black
  for (let ty = y0; ty <= y0 + VIEW_TILES_Y; ty++) {
    for (let tx = x0; tx <= x0 + VIEW_TILES_X; tx++) {
      if (ty < 0 || tx < 0 || ty >= grid.length || tx >= grid[0].length) continue;
      const distP = Math.hypot(tx + 0.5 - state.player.x, ty + 0.5 - state.player.y);
      let alpha = 0;
      if (!explored(tx, ty)) alpha = distP <= radius ? 0.45 : 0.88;
      else if (distP > radius) alpha = Math.min(0.34, (distP - radius) * 0.09);
      if (alpha > 0.02) {
        const [px, py] = toPx(tx, ty);
        ctx.fillStyle = `rgba(3,10,17,${alpha})`;
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
      }
    }
  }

  // particles + score popups ride above the fog
  if (state.fx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of state.fx.particles) {
      const [px, py] = toPx(p.x, p.y);
      const fade = 1 - p.life / p.maxLife;
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.color;
      if (p.shape === 'star') {
        drawSealIcon(ctx, px, py, p.size * 1.7, t + p.x);
      } else {
        ctx.beginPath(); ctx.arc(px, py, p.size * (0.5 + fade * 0.7), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    for (const p of state.fx.popups) {
      const [rawX, py] = toPx(p.x, p.y);
      const px = Math.max(MAZE_X + 150, Math.min(MAZE_X + VIEW_TILES_X * TILE - 150, rawX));
      const fade = Math.min(1, (1.35 - p.life) / 0.45);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 6;
      text(ctx, p.text, px, py, p.size, p.color, 'center', '900');
      ctx.restore();
    }
    if (state.fx.combo >= 2 && state.fx.comboT > 0) {
      const label = `COMBO x${Math.min(5, state.fx.combo)}`;
      ctx.fillStyle = 'rgba(7,19,28,0.82)';
      rr(ctx, MAZE_X + 12, MAZE_Y + 12, 168, 40, 10); ctx.fill();
      ctx.strokeStyle = '#7ee0c3'; ctx.lineWidth = 2;
      rr(ctx, MAZE_X + 12, MAZE_Y + 12, 168, 40, 10); ctx.stroke();
      text(ctx, label, MAZE_X + 96, MAZE_Y + 27, 20, '#7ee0c3', 'center', '900');
      ctx.fillStyle = 'rgba(126,224,195,0.35)';
      ctx.fillRect(MAZE_X + 22, MAZE_Y + 42, 148 * Math.min(1, state.fx.comboT / 6), 4);
    }
  }
  ctx.restore();
}

// ---------- HUD + chart panel ----------
function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(10,32,51,0.92)';
  rr(ctx, 24, 14, VIEW_W - 48, 64, 14); ctx.fill();
  ctx.strokeStyle = P.panelEdge; ctx.lineWidth = 1.5; rr(ctx, 24, 14, VIEW_W - 48, 64, 14); ctx.stroke();

  text(ctx, `DEPTH ${state.depth} · ${state.level.name.toUpperCase()}`, 44, 36, 21, P.cream);
  text(ctx, MODES.find(m => m.id === state.mode).name, 44, 60, 14, P.dim);

  const lowTime = state.timeLeft < 30;
  text(ctx, 'TIME', 470, 32, 13, P.dim, 'center');
  text(ctx, fmtTime(state.timeLeft), 470, 58, 30, lowTime ? '#ff5d73' : P.gold, 'center');
  text(ctx, 'STEPS', 590, 32, 13, P.dim, 'center');
  text(ctx, String(state.steps), 590, 58, 26, P.cream, 'center');
  text(ctx, 'SCORE', 716, 32, 13, P.dim, 'center');
  text(ctx, String(state.score), 716, 58, 26, P.cream, 'center');

  for (let i = 0; i < 5; i++)
    drawHeartIcon(ctx, 798 + i * 28, 44, 11, i < state.player.hearts);

  const total = state.depthData.seals.length;
  const sealX = 990 - Math.max(0, total - 3) * 18;
  for (let i = 0; i < total; i++) {
    ctx.globalAlpha = i < state.player.sealsGot ? 1 : 0.28;
    drawSealIcon(ctx, sealX + i * 34, 44, 13, 0);
    ctx.globalAlpha = 1;
  }
  text(ctx, `${state.player.sealsGot}/${total} SEALS`, sealX + total * 34 + 6, 44, 16, P.gold);
}

function drawPanel(ctx, state, t) {
  const d = state.depthData;
  const grid = d.grid;
  ctx.fillStyle = 'rgba(10,32,51,0.92)';
  rr(ctx, PANEL_X, MAZE_Y, PANEL_W, VIEW_TILES_Y * TILE, 14); ctx.fill();
  ctx.strokeStyle = P.panelEdge; ctx.lineWidth = 1.5;
  rr(ctx, PANEL_X, MAZE_Y, PANEL_W, VIEW_TILES_Y * TILE, 14); ctx.stroke();

  const pct = Math.min(100, Math.round(100 * state.explored.size / (grid.length * grid[0].length)));
  text(ctx, 'YOUR CHART', PANEL_X + 18, MAZE_Y + 24, 19, P.cream);
  text(ctx, `${pct}% charted`, PANEL_X + PANEL_W - 18, MAZE_Y + 24, 16, P.gold, 'right');

  // minimap: only what you have walked fills in
  const mapX = PANEL_X + 16, mapY = MAZE_Y + 44, mapW = PANEL_W - 32, mapH = 238;
  ctx.fillStyle = '#04101a';
  rr(ctx, mapX - 4, mapY - 4, mapW + 8, mapH + 8, 10); ctx.fill();
  const cell = Math.min(mapW / grid[0].length, mapH / grid.length);
  const ox = mapX + (mapW - cell * grid[0].length) / 2;
  const oy = mapY + (mapH - cell * grid.length) / 2;
  state.minimap = { ox, oy, cell };
  for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[0].length; x++) {
    if (!state.explored.has(keyOf(x, y))) continue;
    ctx.fillStyle = grid[y][x] === 1 ? '#1d4a63' : grid[y][x] === 2 && !state.gateOpen ? P.key : '#e8d9b0';
    ctx.fillRect(ox + x * cell, oy + y * cell, Math.ceil(cell), Math.ceil(cell));
  }
  const dot = (tx, ty, color, r = 4) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (tx + 0.5) * cell, oy + (ty + 0.5) * cell, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const s of d.seals) if (!s.taken && state.explored.has(keyOf(s.x, s.y))) dot(s.x, s.y, '#b8860b', 4.5);
  for (const p of d.portals) if (state.explored.has(keyOf(p.x, p.y))) dot(p.x, p.y, '#2e9e8f', 4);
  if (d.key && !state.player.hasKey && !state.gateOpen && state.explored.has(keyOf(d.key.x, d.key.y))) dot(d.key.x, d.key.y, '#e4572e', 4.5);
  if (state.explored.has(keyOf(d.exit.x, d.exit.y)) || state.effects.compass > 0) {
    dot(d.exit.x, d.exit.y, '#ff6b5e', 6 + Math.sin(t * 4) * 1.5);
    text(ctx, 'EXIT', ox + (d.exit.x + 0.5) * cell, oy + (d.exit.y + 0.5) * cell - 13, 12, '#ff6b5e', 'center');
  }
  dot(Math.floor(state.player.x), Math.floor(state.player.y), '#e4572e', 5.5);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(ox + state.player.x * cell, oy + state.player.y * cell, 7, 0, Math.PI * 2);
  ctx.stroke();

  // objectives
  let oy2 = mapY + mapH + 34;
  const objective = (done, label) => {
    ctx.fillStyle = done ? '#7ee0c3' : '#3a5a6e';
    rr(ctx, PANEL_X + 18, oy2 - 9, 18, 18, 5); ctx.fill();
    if (done) text(ctx, '✓', PANEL_X + 27, oy2 + 1, 15, '#06222b', 'center');
    text(ctx, label, PANEL_X + 46, oy2 + 1, 15.5, done ? P.dim : P.cream);
    oy2 += 30;
  };
  objective(state.player.sealsGot >= d.seals.length,
    `Collect ${d.seals.length} chart seals (${state.player.sealsGot}/${d.seals.length})`);
  if (d.gate) objective(state.gateOpen, state.player.hasKey ? 'Key in hand — open the brass gate' : 'Find the brass key, open it');
  objective(false, 'Reach the golden EXIT arch');

  // active effects
  oy2 += 4;
  const effect = (label, frac, color) => {
    text(ctx, label, PANEL_X + 18, oy2, 15, color);
    ctx.fillStyle = '#12344a';
    rr(ctx, PANEL_X + 150, oy2 - 6, PANEL_W - 168, 12, 6); ctx.fill();
    ctx.fillStyle = color;
    rr(ctx, PANEL_X + 150, oy2 - 6, Math.max(8, (PANEL_W - 168) * Math.min(1, frac)), 12, 6); ctx.fill();
    oy2 += 23;
  };
  if (state.effects.compass > 0) effect('COMPASS PATH', state.effects.compass / 8, P.gold);
  if (state.effects.freeze > 0) effect('FREEZE', state.effects.freeze / 5, '#7ee0c3');
  if (state.effects.boots > 0) effect('TIDE BOOTS', state.effects.boots / 12, '#ff8fa3');
  effect('SPRINT (SHIFT)', state.player.stamina, state.player.stamina > 0.25 ? '#4cc9f0' : '#ff5d73');

  // legend
  const ly = MAZE_Y + VIEW_TILES_Y * TILE - 52;
  text(ctx, 'HUNTERS', PANEL_X + 18, ly, 13, P.dim);
  const kinds = [...new Set(state.enemies.map(e => e.type))];
  kinds.forEach((kind, i) => {
    const ex = PANEL_X + 96 + i * 78;
    drawEnemy(ctx, { type: kind, phase: i * 2, wailing: 0 }, ex, ly + 2, t);
    text(ctx, ENEMY_TYPES[kind].name, ex, ly + 30, 12.5, P.cream, 'center');
  });
}

function drawFooter(ctx, state) {
  if (state.msg && state.msgT > 0) {
    ctx.fillStyle = 'rgba(255,209,102,0.14)';
    rr(ctx, 24, VIEW_H - 44, 880, 34, 9); ctx.fill();
    text(ctx, state.msg, 464, VIEW_H - 27, 18, P.gold, 'center');
  } else {
    text(ctx, 'WASD / arrows move · SHIFT sprint · click a tile or the chart to auto-walk · P pause · M mute · R restart',
      464, VIEW_H - 27, 15.5, P.dim, 'center');
  }
  text(ctx, state.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', PANEL_X + PANEL_W - 6, VIEW_H - 27, 14, P.dim, 'right');
}

// ---------- screens ----------
function drawMenu(ctx, state, t) {
  drawBackground(ctx, t);
  drawSealIcon(ctx, 640, 74, 30, t);
  text(ctx, 'TIDEGLASS CARTOGRAPHER', 640, 138, 54, P.cream, 'center', '800', 'Georgia, serif');
  text(ctx, '12 depths · 3 hunter kinds (A* stalkers!) · locked gates · portals · spike traps · 5 power-ups',
    640, 182, 20, P.gold, 'center');
  text(ctx, 'Chart the maze as you walk it, gather every seal, and reach the golden EXIT before the tide-clock runs out.',
    640, 212, 18, P.dim, 'center');

  MODES.forEach((mode, i) => {
    const x = 190 + i * 310;
    button(ctx, state, x, 244, 280, 58, mode.name, 'mode:' + mode.id,
      { active: state.mode === mode.id, size: 21 });
    text(ctx, mode.blurb, x + 140, 322, 15, P.dim, 'center');
  });

  text(ctx, 'THE TWELVE DEPTHS', 640, 362, 17, P.dim, 'center');
  LEVELS.forEach((level, i) => {
    const col = i % 6, row = Math.floor(i / 6);
    const x = 130 + col * 176, y = 388 + row * 86;
    const locked = state.mode !== 'endless' && i > state.unlocked;
    const done = state.completed.includes(i);
    button(ctx, state, x, y, 160, 70, '', 'level:' + i,
      { active: state.levelIndex === i, disabled: locked });
    text(ctx, locked ? '🔒' : String(i + 1), x + 80, y + 22, 24, locked ? '#5f7c8a' : P.gold, 'center', '800');
    text(ctx, level.name, x + 80, y + 50, level.name.length > 18 ? 10.5 : 12.5, locked ? '#5f7c8a' : P.cream, 'center');
    if (done) text(ctx, '✓ charted', x + 80, y + 64, 11, '#7ee0c3', 'center');
  });

  button(ctx, state, 490, 574, 300, 62, '▶  SET SAIL', 'start', { size: 25, active: true });
  text(ctx, 'WASD / arrows · SHIFT sprint · mouse click to auto-walk · P pause · M mute',
    640, 664, 16, P.dim, 'center');
  if (state.bestScore > 0)
    text(ctx, `Best score ${state.bestScore}`, 640, 692, 15, P.gold, 'center');

  // hunter legend, bottom corners
  const kinds = ['stalker', 'patroller', 'wraith'];
  kinds.forEach((kind, i) => {
    const ex = 120 + i * 46;
    drawEnemy(ctx, { type: kind, phase: i * 2, wailing: kind === 'wraith' ? 1 : 0 }, ex, 600, t);
  });
  text(ctx, 'they hunt by A*', 166, 640, 13, P.dim, 'center');
  POWERUPS.forEach((pu, i) => drawPowerupIcon(ctx, pu.id, 1030 + i * 46, 600, 15, t));
  text(ctx, '5 power-ups to find', 1122, 640, 13, P.dim, 'center');
}

function overlay(ctx, title, titleColor, lines, state, buttons) {
  ctx.fillStyle = 'rgba(3,10,17,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 620, h = 150 + lines.length * 36 + buttons.length * 66;
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = '#0b2233';
  rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = P.gold; ctx.lineWidth = 2.5; rr(ctx, x, y, w, h, 20); ctx.stroke();
  text(ctx, title, VIEW_W / 2, y + 56, 42, titleColor, 'center', '800', 'Georgia, serif');
  lines.forEach((line, i) =>
    text(ctx, line, VIEW_W / 2, y + 112 + i * 36, 20, P.cream, 'center'));
  buttons.forEach((b, i) =>
    button(ctx, state, VIEW_W / 2 - 160, y + 96 + lines.length * 36 + i * 66, 320, 54, b.label, b.action, { size: 21, active: i === 0 }));
}

export function drawGame(ctx, state, t) {
  state.buttons = [];
  if (state.screen === 'menu') { drawMenu(ctx, state, t); return; }
  drawBackground(ctx, t);
  const sh = state.fx ? shakeOffset(state.fx, t) : { x: 0, y: 0 };
  ctx.save();
  ctx.translate(sh.x, sh.y);
  drawHud(ctx, state);
  drawMaze(ctx, state, t);
  ctx.restore();
  drawPanel(ctx, state, t);
  drawFooter(ctx, state);

  if (state.bannerT > 0) {
    ctx.fillStyle = 'rgba(3,10,17,0.55)';
    rr(ctx, 264, 300, 400, 110, 16); ctx.fill();
    ctx.strokeStyle = P.gold; ctx.lineWidth = 2; rr(ctx, 264, 300, 400, 110, 16); ctx.stroke();
    text(ctx, `DEPTH ${state.depth}`, 464, 334, 20, P.gold, 'center');
    text(ctx, state.level.name, 464, 372, 32, P.cream, 'center', '800', 'Georgia, serif');
  }
  if (state.paused) {
    overlay(ctx, 'PAUSED', P.cream,
      [`Depth ${state.depth} · ${fmtTime(state.timeLeft)} left · ${state.steps} steps`], state,
      [{ label: 'RESUME (P)', action: 'resume' }, { label: 'RESTART DEPTH (R)', action: 'restart' },
       { label: 'BACK TO CHART', action: 'menu' }]);
  } else if (state.screen === 'clear') {
    overlay(ctx, 'DEPTH CHARTED!', '#7ee0c3', state.clearLines, state,
      [{ label: state.depth >= 12 && state.mode !== 'endless' ? 'FINISH THE CHART ▶' : 'NEXT DEPTH ▶', action: 'next' },
       { label: 'BACK TO CHART', action: 'menu' }]);
  } else if (state.screen === 'over') {
    overlay(ctx, 'THE TIDE TAKES YOU', '#ff5d73', state.overLines, state,
      [{ label: 'TRY THIS DEPTH AGAIN', action: 'restart' }, { label: 'BACK TO CHART', action: 'menu' }]);
  } else if (state.screen === 'victory') {
    overlay(ctx, 'THE CHART IS COMPLETE', P.gold, state.victoryLines, state,
      [{ label: 'SAIL AGAIN', action: 'menu' }]);
  }
}
