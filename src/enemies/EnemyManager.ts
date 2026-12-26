import { ELITE, ENEMIES, EXPLODER, LIMITS, MAX_ENEMY_RADIUS, PLAYER, type EnemyId, type WeaponId } from '../game/GameConfig';
import type { CollisionWorld } from '../game/CollisionWorld';
import type { Effects } from '../world/Effects';
import { TAU, turnToward, yawTo } from '../utils/MathUtils';
import { rand } from '../utils/Random';
import { act, type BehaviorContext, type Movement } from './behaviors';
import { Enemy } from './Enemy';
import type { EnemyShots } from './EnemyShots';
import type { Hazards } from './Hazards';
import type { TankTarget } from './TankTarget';

const CELL = 4;
const GRID = 54;
const HALF = (CELL * GRID) / 2;

export interface EnemyEvents {
  /** `amount` never counts more than the health that was left. */
  onDamaged(source: WeaponId | null, amount: number): void;
  onKilled(enemy: Enemy): void;
  /** Something hurt the tank from this position. */
  onAttack(amount: number, x: number, z: number): void;
  onRage(boss: Enemy): void;
}

/**
 * Owns every enemy: pooled storage, a spatial grid that all queries share,
 * steering, damage and death.
 */
export class EnemyManager {
  /** The first `count` entries are in play; an entry can die mid-frame. */
  readonly list: Enemy[] = Array.from({ length: LIMITS.maxEnemies }, () => new Enemy());
  count = 0;
  /** Weapon that gets credit for the next damage. Set by the attacker. */
  source: WeaponId | null = 'cannon';
  /** The boss, while one is alive. */
  boss: Enemy | null = null;
  /** How far immovable bodies pushed the tank this step. */
  shoveX = 0;
  shoveZ = 0;
  /** Explosions waiting for the end of the step, so blasts cannot nest. */
  private readonly blasts: { x: number; z: number }[] = [];
  private readonly movement: Movement = { x: 0, z: 0, face: null };
  private serial = 0;
  private readonly heads = new Int32Array(GRID * GRID).fill(-1);
  private readonly next = new Int32Array(LIMITS.maxEnemies);
  private readonly scratch: Enemy[] = [];

  constructor(
    private readonly collision: CollisionWorld,
    private readonly effects: Effects,
    private readonly events: EnemyEvents,
    readonly shots: EnemyShots,
    readonly hazards: Hazards,
  ) {}

  clear(): void {
    for (const e of this.list) {
      e.alive = false;
      e.generation = ++this.serial;
    }
    this.count = 0;
    this.boss = null;
    this.blasts.length = 0;
    this.shots.clear();
    this.hazards.clear();
    this.heads.fill(-1);
  }

  spawn(id: EnemyId, x: number, z: number, healthScale: number, speedScale: number): Enemy | null {
    if (this.count >= LIMITS.maxEnemies) return null;
    const e = this.list[this.count++];
    const def = ENEMIES[id];
    e.def = def;
    e.alive = true;
    e.generation = ++this.serial;
    e.x = x;
    e.z = z;
    e.vx = e.vz = e.kx = e.kz = 0;
    e.scale = def.mass > 8 ? 1 : rand(0.93, 1.12);
    e.health = e.maxHealth = def.health * healthScale;
    e.speed = def.speed * speedScale * rand(0.88, 1.12);
    e.phase = Math.random() * TAU;
    e.flash = 0;
    e.attackTimer = 0;
    e.burnTime = e.haste = e.warn = e.counter = 0;
    e.enraged = false;
    e.action = 'move';
    e.actionTime = 0;
    e.cooldown = rand(1, 2.5);
    if (id === 'boss') this.boss = e;
    return e;
  }

  /* ------------------------------ queries ------------------------------ */

  private cell(v: number): number {
    const c = Math.floor((v + HALF) / CELL);
    return c < 0 ? 0 : c >= GRID ? GRID - 1 : c;
  }

  private rebuildGrid(): void {
    this.heads.fill(-1);
    for (let i = 0; i < this.count; i++) {
      const e = this.list[i];
      const k = this.cell(e.x) * GRID + this.cell(e.z);
      this.next[i] = this.heads[k];
      this.heads[k] = i;
    }
  }

  /** Living enemies whose body touches the circle. Fills and returns `out`. */
  query(x: number, z: number, radius: number, out: Enemy[]): Enemy[] {
    out.length = 0;
    const reach = radius + MAX_ENEMY_RADIUS;
    const x1 = this.cell(x + reach);
    const z0 = this.cell(z - reach);
    const z1 = this.cell(z + reach);
    for (let cx = this.cell(x - reach); cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++)
        for (let i = this.heads[cx * GRID + cz]; i >= 0; i = this.next[i]) {
          const e = this.list[i];
          if (!e.alive) continue;
          const dx = e.x - x;
          const dz = e.z - z;
          const r = radius + e.def.radius;
          if (dx * dx + dz * dz <= r * r) out.push(e);
        }
    return out;
  }

  /* ------------------------------ damage ------------------------------- */

  damage(e: Enemy, amount: number, dirX = 0, dirZ = 0, knock = 0, flash = 1): void {
    if (!e.alive) return;
    this.events.onDamaged(this.source, Math.min(amount, e.health));
    e.health -= amount;
    e.flash = Math.max(e.flash, flash);
    e.kx += (dirX * knock) / e.def.mass;
    e.kz += (dirZ * knock) / e.def.mass;
    if (e.health <= 0) {
      e.alive = false;
      e.generation = ++this.serial;
      this.effects.breakApart(e.x, e.z, e.def.color, e.kx * 0.5, e.kz * 0.5, e.scale * e.def.size);
      if (e.def.behavior === 'bomber') this.blasts.push({ x: e.x, z: e.z });
      if (e === this.boss) this.boss = null;
      this.events.onKilled(e);
    }
  }

  /** Full damage in the inner half of the radius, falling to 50% at the edge. */
  damageArea(x: number, z: number, radius: number, amount: number, knock: number): void {
    for (const e of this.query(x, z, radius, this.scratch)) {
      const dx = e.x - x;
      const dz = e.z - z;
      const d = Math.hypot(dx, dz) || 0.001;
      const falloff = 1 - 0.5 * Math.max(0, Math.min(1, (d / radius - 0.5) * 2));
      this.damage(e, amount * falloff, dx / d, dz / d, knock);
    }
  }

  /** Frees a slot for something important by dropping the furthest small enemy. */
  makeRoom(x: number, z: number): void {
    if (this.count < LIMITS.maxEnemies) return;
    let index = -1;
    let far = -1;
    for (let i = 0; i < this.count; i++) {
      const e = this.list[i];
      const d = (e.x - x) ** 2 + (e.z - z) ** 2;
      if (d > far && e.def.mass < 8) {
        far = d;
        index = i;
      }
    }
    if (index < 0) return;
    this.list[index].alive = false;
    this.compact();
  }

  /** Destroys every small enemy, for the end of the boss fight. */
  destroyAll(): void {
    this.source = null;
    for (let i = 0; i < this.count; i++) this.damage(this.list[i], Infinity);
    this.blasts.length = 0;
    this.shots.clear();
    this.hazards.clear();
  }

  ignite(e: Enemy, dps: number, time: number): void {
    e.burnDps = Math.max(e.burnTime > 0 ? e.burnDps : 0, dps);
    e.burnTime = Math.max(e.burnTime, time);
  }

  /* ----------------------------- simulation ---------------------------- */

  /** Drops the dead. Invalidates the grid, so rebuild it afterwards. */
  private compact(): void {
    for (let i = 0; i < this.count; ) {
      if (this.list[i].alive) {
        i++;
        continue;
      }
      const last = --this.count;
      const dead = this.list[i];
      this.list[i] = this.list[last];
      this.list[last] = dead;
    }
    this.rebuildGrid();
  }

  update(dt: number, target: TankTarget): void {
    this.shoveX = this.shoveZ = 0;
    this.compact();
    const ctx: BehaviorContext = { dt, target, effects: this.effects, shots: this.shots, hazards: this.hazards, enemies: this, events: this.events };

    const fx = -Math.sin(target.yaw);
    const fz = -Math.cos(target.yaw);
    for (let i = 0; i < this.count; i++) this.updateEnemy(this.list[i], i, dt, target, fx, fz, ctx);
    this.resolveBlasts();
    // Positions moved, so weapons need fresh cells.
    this.rebuildGrid();
    this.shots.update(dt, target, this.events);
    this.hazards.update(dt, target, this.events);
  }

  private resolveBlasts(): void {
    // A blast can set off more exploders. Those wait for the next step, which
    // makes a chain reaction ripple instead of going off all at once.
    const n = this.blasts.length;
    for (let i = 0; i < n; i++) {
      const b = this.blasts[i];
      this.effects.explosion(b.x, b.z, EXPLODER.radius * 0.8);
      this.source = null;
      this.damageArea(b.x, b.z, EXPLODER.radius, EXPLODER.hordeDamage, 9);
    }
    this.blasts.splice(0, n);
  }

  /** Speeds up everything around an elite. */
  hasten(x: number, z: number, radius: number, time: number): void {
    for (const e of this.query(x, z, radius, this.scratch)) if (e.def.mass < 8) e.haste = time;
  }

  private updateEnemy(e: Enemy, index: number, dt: number, target: TankTarget, fx: number, fz: number, ctx: BehaviorContext): void {
    if (!e.alive) return;
    e.flash = Math.max(0, e.flash - dt * 7);
    e.attackTimer -= dt;
    if (e.burnTime > 0) {
      e.burnTime -= dt;
      this.source = 'flamethrower';
      if (Math.random() < dt * 14) this.effects.burning(e.x, e.z);
      this.damage(e, e.burnDps * dt, 0, 0, 0, 0);
      if (!e.alive) return;
    }

    const tx = target.x - e.x;
    const tz = target.z - e.z;
    const dist = Math.hypot(tx, tz) || 0.001;
    const move = this.movement;
    const speed = e.speed * (e.haste > 0 ? ELITE.auraSpeed : 1);
    e.haste -= dt;
    move.x = (tx / dist) * speed;
    move.z = (tz / dist) * speed;
    move.face = null;
    act(e, dist, move, ctx);
    if (!e.alive) return;
    let wantX = move.x;
    let wantZ = move.z;

    // Separation: each pair is handled from both sides, so halve the push.
    const cx = this.cell(e.x);
    const cz = this.cell(e.z);
    let sepX = 0;
    let sepZ = 0;
    for (let gx = Math.max(0, cx - 1); gx <= Math.min(GRID - 1, cx + 1); gx++)
      for (let gz = Math.max(0, cz - 1); gz <= Math.min(GRID - 1, cz + 1); gz++)
        for (let j = this.heads[gx * GRID + gz]; j >= 0; j = this.next[j]) {
          if (j === index) continue;
          const o = this.list[j];
          const dx = e.x - o.x;
          const dz = e.z - o.z;
          const r = (e.def.radius + o.def.radius) * 1.15;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r || !o.alive) continue;
          const d = Math.sqrt(d2) || 0.01;
          // Heavy bodies shoulder light ones aside, not the other way round.
          const push = ((r - d) / r) * Math.min(2, (2 * o.def.mass) / (e.def.mass + o.def.mass));
          sepX += (d2 < 1e-6 ? Math.sin(index) : dx / d) * push;
          sepZ += (d2 < 1e-6 ? Math.cos(index) : dz / d) * push;
        }
    wantX += sepX * 7;
    wantZ += sepZ * 7;

    const blend = 1 - Math.exp(-(e.action === 'charge' ? 30 : 8) * dt);
    e.vx += (wantX - e.vx) * blend;
    e.vz += (wantZ - e.vz) * blend;
    const calm = Math.exp(-6 * dt);
    e.kx *= calm;
    e.kz *= calm;
    let nx = e.x + (e.vx + e.kx) * dt;
    let nz = e.z + (e.vz + e.kz) * dt;

    // The tank is a box in its own frame. Enemies are pushed out of it.
    const rx = nx - target.x;
    const rz = nz - target.z;
    if (rx * rx + rz * rz < 60) {
      const right = rx * -fz + rz * fx;
      const front = rx * fx + rz * fz;
      const qx = Math.max(-PLAYER.halfWidth, Math.min(PLAYER.halfWidth, right));
      const qz = Math.max(-PLAYER.halfLength, Math.min(PLAYER.halfLength, front));
      let ox = right - qx;
      let oz = front - qz;
      let d = Math.hypot(ox, oz);
      const r = e.def.radius;
      if (d < r + 0.25 && e.attackTimer <= 0 && e.def.damage > 0) {
        e.attackTimer = e.def.attackInterval;
        this.events.onAttack(e.action === 'charge' ? ELITE.chargeDamage : e.def.damage, e.x, e.z);
      }
      if (d < r) {
        if (d < 1e-4) {
          // Inside the hull: leave through the nearest side.
          const sideGap = PLAYER.halfWidth - Math.abs(right);
          const endGap = PLAYER.halfLength - Math.abs(front);
          ox = sideGap < endGap ? Math.sign(right) || 1 : 0;
          oz = sideGap < endGap ? 0 : Math.sign(front) || 1;
          d = -Math.min(sideGap, endGap);
        } else {
          ox /= d;
          oz /= d;
        }
        const push = r - d;
        const px = (ox * -fz + oz * fx) * push;
        const pz = (ox * fx + oz * fz) * push;
        if (e.def.behavior === 'boss') {
          this.shoveX -= px;
          this.shoveZ -= pz;
        } else {
          nx += px;
          nz += pz;
        }
      }
    }

    if (e.def.behavior === 'boss') {
      // It walks straight through the scenery.
      this.collision.x = nx;
      this.collision.z = nz;
    } else if (this.collision.pushOut(nx, nz, e.def.radius)) {
      // Slide along whichever side of the obstacle leads to the tank.
      let sx = -(this.collision.z - nz);
      let sz = this.collision.x - nx;
      const l = Math.hypot(sx, sz);
      if (l > 1e-5) {
        const toward = (sx * tx + sz * tz) / (l * dist);
        const side = Math.abs(toward) > 0.12 ? Math.sign(toward) : index % 2 ? 1 : -1;
        sx *= side / l;
        sz *= side / l;
        this.collision.pushOut(this.collision.x + sx * e.speed * 0.8 * dt, this.collision.z + sz * e.speed * 0.8 * dt, e.def.radius);
      }
    }
    this.collision.clampToArena(e.def.radius);
    e.x = this.collision.x;
    e.z = this.collision.z;

    e.yaw = turnToward(e.yaw, move.face ?? yawTo(tx, tz), (e.def.mass > 8 ? 3.5 : 7) * dt);
    e.phase += Math.max(Math.hypot(e.vx, e.vz), e.def.mass > 8 ? 0.4 : 1.2) * e.def.stride * dt;
    if (e.phase > 1000) e.phase -= TAU * 100;
  }
}
