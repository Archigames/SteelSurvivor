import type { Enemy } from '../enemies/Enemy';
import type { EnemyManager } from '../enemies/EnemyManager';

const near: Enemy[] = [];
const around: Enemy[] = [];

/** How much closer a new enemy must be before a weapon drops its target. */
const SWITCH_RATIO = 0.7;

export function nearestTarget(enemies: EnemyManager, x: number, z: number, range: number, current: Enemy | null): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of enemies.query(x, z, range, near)) {
    let d = (e.x - x) ** 2 + (e.z - z) ** 2;
    if (e === current) d *= SWITCH_RATIO * SWITCH_RATIO;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/** The enemy with the most neighbours within `blast`, from a sample. */
export function clusterTarget(enemies: EnemyManager, x: number, z: number, range: number, minRange: number, blast: number, current: Enemy | null): Enemy | null {
  enemies.query(x, z, range, near);
  if (!near.length) return null;
  let best: Enemy | null = null;
  let bestScore = -1;
  const step = Math.max(1, Math.floor(near.length / 14));
  const start = Math.floor(Math.random() * step);
  for (let i = start; i < near.length; i += step) {
    const e = near[i];
    if ((e.x - x) ** 2 + (e.z - z) ** 2 < minRange * minRange) continue;
    const score = enemies.query(e.x, e.z, blast, around).length + (e === current ? 1.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

/** The enemy whose direction lines up the most bodies for a piercing shot. */
export function lineTarget(enemies: EnemyManager, x: number, z: number, range: number, halfWidth: number, current: Enemy | null): Enemy | null {
  enemies.query(x, z, range, near);
  let best: Enemy | null = null;
  let bestScore = -1;
  const step = Math.max(1, Math.floor(near.length / 14));
  for (let i = Math.floor(Math.random() * step); i < near.length; i += step) {
    const e = near[i];
    const d = Math.hypot(e.x - x, e.z - z) || 0.01;
    const dx = (e.x - x) / d;
    const dz = (e.z - z) / d;
    // On a tie the closer enemy is the bigger threat.
    let score = (e === current ? 1 : 0) + (1 - d / range) * 0.9;
    for (const o of near) {
      const ox = o.x - x;
      const oz = o.z - z;
      if (ox * dx + oz * dz > 0 && Math.abs(ox * dz - oz * dx) < o.def.radius + halfWidth) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}
