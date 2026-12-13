// Juice: particle bursts, floating score popups, screen shake and a
// combo multiplier that rewards fast, brave pickups. Pure state +
// update; render.js draws whatever lives here.

export function makeEffects() {
  return {
    particles: [],   // {x,y,vx,vy,life,maxLife,color,size,shape}
    popups: [],      // {x,y,life,text,color,size}
    shake: 0,        // seconds of screen shake left
    combo: 0,        // chained pickups inside the combo window
    comboT: 0,       // seconds before the combo resets
    bestCombo: 0,
  };
}

const GOLD = ['#ffd166', '#fff3c4', '#f2b04e', '#ffffff'];
const TIDE = ['#7ee0c3', '#2aa198', '#cfe8ef', '#ffd166'];
const HURT = ['#ff5d73', '#ff6b5e', '#ffd166'];

export function burst(fx, x, y, kind = 'gold', count = 26, power = 1) {
  const colors = kind === 'hurt' ? HURT : kind === 'tide' ? TIDE : GOLD;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (0.6 + Math.random() * 2.6) * power;
    fx.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 1.1,
      life: 0, maxLife: 0.55 + Math.random() * 0.75,
      color: colors[i % colors.length],
      size: 2 + Math.random() * 4.5,
      shape: i % 5 === 0 ? 'star' : 'dot',
    });
  }
  if (fx.particles.length > 420) fx.particles.splice(0, fx.particles.length - 420);
}

export function ring(fx, x, y, color = '#ffd166', count = 30) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    fx.particles.push({
      x, y, vx: Math.cos(a) * 3.4, vy: Math.sin(a) * 3.4,
      life: 0, maxLife: 0.7, color, size: 3.2, shape: 'dot',
    });
  }
}

export function popup(fx, x, y, text, color = '#ffd166', size = 21) {
  fx.popups.push({ x, y, life: 0, text, color, size });
  if (fx.popups.length > 14) fx.popups.shift();
}

export function shake(fx, amount = 0.35) {
  fx.shake = Math.max(fx.shake, amount);
}

// Register a pickup: chains inside 6s raise the multiplier x2..x5.
// Returns the multiplier to apply to this pickup's score.
export function comboHit(fx) {
  fx.combo = fx.comboT > 0 ? fx.combo + 1 : 1;
  fx.comboT = 6;
  fx.bestCombo = Math.max(fx.bestCombo, fx.combo);
  return Math.min(5, fx.combo);
}

export function updateEffects(fx, dt) {
  for (const p of fx.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.4 * dt;          // gentle sink, like sparks in water
    p.vx *= 1 - 1.6 * dt;
  }
  fx.particles = fx.particles.filter(p => p.life < p.maxLife);
  for (const p of fx.popups) { p.life += dt; p.y -= 0.55 * dt; }
  fx.popups = fx.popups.filter(p => p.life < 1.35);
  fx.shake = Math.max(0, fx.shake - dt);
  if (fx.comboT > 0) {
    fx.comboT -= dt;
    if (fx.comboT <= 0) fx.combo = 0;
  }
}

export function shakeOffset(fx, t) {
  if (fx.shake <= 0) return { x: 0, y: 0 };
  const m = Math.min(1, fx.shake / 0.35) * 7;
  return { x: Math.sin(t * 91) * m, y: Math.cos(t * 113) * m };
}
