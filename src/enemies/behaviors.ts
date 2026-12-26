import { ARENA, BOSS, ELITE, EXPLODER, SPITTER } from '../game/GameConfig';
import { clamp, yawTo } from '../utils/MathUtils';
import { rand } from '../utils/Random';
import { COLORS, type Effects } from '../world/Effects';
import type { Enemy, EnemyAction } from './Enemy';
import type { EnemyEvents } from './EnemyManager';
import type { EnemyShots } from './EnemyShots';
import type { Hazards } from './Hazards';
import { distanceToTank, type TankTarget } from './TankTarget';

export interface BehaviorContext {
  dt: number;
  target: TankTarget;
  effects: Effects;
  shots: EnemyShots;
  hazards: Hazards;
  enemies: {
    hasten(x: number, z: number, radius: number, time: number): void;
    damage(e: Enemy, amount: number): void;
    source: unknown;
  };
  events: EnemyEvents;
}

/** Wanted velocity, preset to "straight at the tank". */
export interface Movement {
  x: number;
  z: number;
  /** Heading to face, or null to face the tank. */
  face: number | null;
}

function begin(e: Enemy, action: EnemyAction, time: number): void {
  e.action = action;
  e.actionTime = time;
}

function stop(m: Movement): void {
  m.x = m.z = 0;
}

/** Runs one enemy's behavior: may change its movement and start attacks. */
export function act(e: Enemy, dist: number, m: Movement, ctx: BehaviorContext): void {
  if (e.def.behavior === 'chase') return;
  e.cooldown -= ctx.dt;
  e.actionTime -= ctx.dt;
  if (e.def.behavior === 'ranged') spit(e, dist, m, ctx);
  else if (e.def.behavior === 'bomber') bomb(e, m, ctx);
  else if (e.def.behavior === 'charger') charge(e, dist, m, ctx);
  else boss(e, dist, m, ctx);
}

/** Keeps its distance, plants its feet, glows, then spits. */
function spit(e: Enemy, dist: number, m: Movement, { target: t, shots, effects }: BehaviorContext): void {
  if (e.action === 'windup') {
    stop(m);
    e.warn = 1 - Math.max(0, e.actionTime) / SPITTER.windup;
    if (e.actionTime > 0) return;
    const lead = (dist / SPITTER.shotSpeed) * 0.2; // Mostly aims where the tank is, so driving dodges it.
    const dx = t.x + t.vx * lead - e.x;
    const dz = t.z + t.vz * lead - e.z;
    const d = Math.hypot(dx, dz) || 1;
    shots.fire('acid', e.x + (dx / d) * 0.8, 1.3, e.z + (dz / d) * 0.8, dx / d, dz / d, SPITTER.shotSpeed, SPITTER.shotDamage);
    effects.spark(e.x + dx / d, 1.3, e.z + dz / d, 1.6, 0.15, COLORS.white, COLORS.acid);
    e.warn = 0;
    e.cooldown = SPITTER.cooldown * rand(0.85, 1.2);
    begin(e, 'move', 0);
    return;
  }
  if (dist < SPITTER.near) {
    m.x = -m.x;
    m.z = -m.z;
  } else if (dist < SPITTER.far) {
    // Circle the tank, half of them each way.
    const side = e.generation % 2 ? 0.6 : -0.6;
    const x = m.x;
    m.x = -m.z * side;
    m.z = x * side;
  }
  if (e.cooldown <= 0 && dist < SPITTER.range) begin(e, 'windup', SPITTER.windup);
}

/** Runs in, stops, flashes faster and faster, and blows up. */
function bomb(e: Enemy, m: Movement, ctx: BehaviorContext): void {
  const { target, effects, events, enemies } = ctx;
  if (e.action !== 'fuse') {
    // A slow pulse marks it as dangerous from far away.
    e.warn = 0.16 + 0.16 * Math.sin(e.phase * 0.9);
    if (distanceToTank(target, e.x, e.z) - e.def.radius > EXPLODER.trigger) return;
    begin(e, 'fuse', EXPLODER.fuse);
    effects.warnCircle(e.x, e.z, EXPLODER.radius, EXPLODER.fuse);
  }
  stop(m);
  const t = 1 - Math.max(0, e.actionTime) / EXPLODER.fuse;
  e.warn = 0.5 + 0.5 * Math.sin(t * t * 40);
  if (e.actionTime > 0) return;
  if (distanceToTank(target, e.x, e.z) < EXPLODER.radius) events.onAttack(EXPLODER.damage, e.x, e.z);
  // Dying sets off the same blast that shooting it does.
  enemies.source = null;
  enemies.damage(e, Infinity);
}

/** Speeds up its allies, and charges down a marked lane. */
function charge(e: Enemy, dist: number, m: Movement, { target: t, effects, enemies, dt }: BehaviorContext): void {
  e.counter -= dt;
  if (e.counter <= 0) {
    e.counter = ELITE.auraInterval;
    enemies.hasten(e.x, e.z, ELITE.auraRadius, ELITE.auraInterval + 0.2);
    effects.ring(e.x, e.z, 2, ELITE.auraRadius * 2, 0.9, 0.55, COLORS.gold);
  }
  if (e.action === 'windup') {
    stop(m);
    m.face = yawTo(e.aimX, e.aimZ);
    e.warn = 1 - Math.max(0, e.actionTime) / ELITE.chargeWindup;
    if (e.actionTime <= 0) {
      e.warn = 0;
      begin(e, 'charge', ELITE.chargeTime);
    }
  } else if (e.action === 'charge') {
    m.x = e.aimX * ELITE.chargeSpeed;
    m.z = e.aimZ * ELITE.chargeSpeed;
    m.face = yawTo(e.aimX, e.aimZ);
    effects.dust(e.x, e.z, 0, 0, 1.1, 0.35);
    if (e.actionTime <= 0) {
      e.cooldown = ELITE.chargeCooldown;
      begin(e, 'move', 0);
    }
  } else if (e.cooldown <= 0 && dist < ELITE.chargeRange) {
    const dx = t.x + t.vx * 0.15 - e.x;
    const dz = t.z + t.vz * 0.15 - e.z;
    const d = Math.hypot(dx, dz) || 1;
    e.aimX = dx / d;
    e.aimZ = dz / d;
    begin(e, 'windup', ELITE.chargeWindup);
    effects.warnLane(e.x, e.z, yawTo(dx, dz), ELITE.laneWidth, ELITE.chargeSpeed * ELITE.chargeTime + e.def.radius, ELITE.chargeWindup);
  }
}

const ATTACKS: EnemyAction[] = ['volley', 'slam', 'barrage'];

/** Three marked attacks in turn. Faster and harder once half its health is gone. */
function boss(e: Enemy, dist: number, m: Movement, ctx: BehaviorContext): void {
  const { target: t, effects, shots, hazards, events } = ctx;
  const rage = e.health < e.maxHealth * BOSS.rage ? 1 : 0;
  if (rage && !e.enraged) {
    e.enraged = true;
    effects.ring(e.x, e.z, 4, 26, 0.8, 1, COLORS.crimson);
    effects.shake(0.6);
    events.onRage(e);
  }
  const toX = (t.x - e.x) / dist;
  const toZ = (t.z - e.z) / dist;

  if (e.action === 'move') {
    e.warn = Math.max(0, e.warn - ctx.dt * 3);
    if (dist < 7) stop(m);
    if (rage) {
      m.x *= 1.3;
      m.z *= 1.3;
    }
    if (e.cooldown > 0 || dist > 26) return;
    // Cycles through the attacks, but only slams when the tank is near.
    let next = ATTACKS[e.counter++ % ATTACKS.length];
    if (next === 'slam' && dist > BOSS.slam.radius + 5) next = 'volley';
    if (next === 'volley') begin(e, next, BOSS.volley.windup);
    else if (next === 'slam') {
      begin(e, next, BOSS.slam.windup);
      hazards.add(e.x, e.z, BOSS.slam.radius, BOSS.slam.windup, BOSS.slam.damage);
    } else {
      const b = BOSS.barrage;
      const count = b.count[rage];
      begin(e, next, 0.9);
      for (let i = 0; i < count; i++) {
        // The first lands where the tank is heading, the rest around it.
        const spread = i === 0 ? 0 : 6.5;
        const x = t.x + t.vx * 0.9 + rand(-spread, spread);
        const z = t.z + t.vz * 0.9 + rand(-spread, spread);
        const edge = ARENA.halfSize - 1;
        hazards.add(clamp(x, -edge, edge), clamp(z, -edge, edge), b.radius, b.delay + i * b.stagger, b.damage);
        effects.puff(e.x + rand(-1, 1), 5, e.z + rand(-1, 1), 0.8, 0.5);
      }
      effects.shake(0.2);
    }
    e.bursts = 0;
    return;
  }

  stop(m);
  if (e.action === 'volley') {
    const v = BOSS.volley;
    e.warn = clamp(1 - e.actionTime / v.windup, 0, 1);
    if (e.actionTime > 0) return;
    const n = v.shots[rage];
    const aim = Math.atan2(toZ, toX);
    // Every second burst is shifted half a gap, so standing still never works.
    const shift = e.bursts % 2 ? v.spread / (n - 1) / 2 : 0;
    for (let i = 0; i < n; i++) {
      const a = aim + shift + (i / (n - 1) - 0.5) * v.spread;
      shots.fire('plasma', e.x + Math.cos(a) * 2.8, 2.4, e.z + Math.sin(a) * 2.8, Math.cos(a), Math.sin(a), v.speed, v.damage);
    }
    effects.spark(e.x + toX * 3, 2.4, e.z + toZ * 3, 4.5, 0.18, COLORS.white, COLORS.crimson);
    effects.shake(0.12);
    if (++e.bursts < v.bursts[rage]) {
      e.actionTime = v.gap;
      return;
    }
  } else if (e.action === 'slam') {
    e.warn = clamp(1 - e.actionTime / BOSS.slam.windup, 0, 1);
    if (e.actionTime > 0) return;
    effects.ring(e.x, e.z, 4, BOSS.slam.radius * 2, 0.4, 1, COLORS.orange);
    effects.shake(0.6);
    if (rage)
      for (let i = 0; i < BOSS.slam.shots; i++) {
        const a = (i / BOSS.slam.shots) * Math.PI * 2;
        shots.fire('plasma', e.x + Math.cos(a) * 3, 1.2, e.z + Math.sin(a) * 3, Math.cos(a), Math.sin(a), BOSS.slam.speed, BOSS.volley.damage);
      }
  } else {
    e.warn = 0.6;
    if (e.actionTime > 0) return;
  }
  e.cooldown = BOSS.pause[rage];
  begin(e, 'move', 0);
}
