import { ENEMIES, LIMITS, PLAYER, type EnemyId, type WeaponId } from '../game/GameConfig';
import type { CollisionWorld } from '../game/CollisionWorld';
import type { Effects } from '../world/Effects';
import { TAU, turnToward, yawTo } from '../utils/MathUtils';
import { rand } from '../utils/Random';
import { Enemy } from './Enemy';

const CELL = 3;
const GRID = 72;
const HALF = (CELL * GRID) / 2;

export interface EnemyTarget {
  x: number;
  z: number;
  yaw: number;
}

export interface EnemyEvents {
  /** `amount` never counts more than the health that was left. */
  onDamaged(source: WeaponId, amount: number): void;
  onKilled(enemy: Enemy): void;
  onContact(enemy: Enemy): void;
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
  source: WeaponId = 'cannon';
  private serial = 0;
  private readonly heads = new Int32Array(GRID * GRID).fill(-1);
  private readonly next = new Int32Array(LIMITS.maxEnemies);
  private readonly scratch: Enemy[] = [];

  constructor(
    private readonly collision: CollisionWorld,
    private readonly effects: Effects,
    private readonly events: EnemyEvents,
  ) {}

  clear(): void {
    for (const e of this.list) {
      e.alive = false;
      e.generation = ++this.serial;
    }
    this.count = 0;
    this.heads.fill(-1);
  }

  spawn(id: EnemyId, x: number, z: number, healthScale: number, speedScale: number): boolean {
    if (this.count >= LIMITS.maxEnemies) return false;
    const e = this.list[this.count++];
    const def = ENEMIES[id];
    e.def = def;
    e.alive = true;
    e.generation = ++this.serial;
    e.x = x;
    e.z = z;
    e.vx = e.vz = e.kx = e.kz = 0;
    e.scale = rand(0.93, 1.12);
    e.health = def.health * healthScale;
    e.speed = def.speed * speedScale * rand(0.88, 1.12);
    e.phase = Math.random() * TAU;
    e.flash = 0;
    e.attackTimer = 0;
    e.burnTime = 0;
    return true;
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
    const reach = radius + 1.5;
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
      this.effects.breakApart(e.x, e.z, e.def.color, e.kx * 0.5, e.kz * 0.5, e.scale);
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

  ignite(e: Enemy, dps: number, time: number): void {
    e.burnDps = Math.max(e.burnTime > 0 ? e.burnDps : 0, dps);
    e.burnTime = Math.max(e.burnTime, time);
  }

  /* ----------------------------- simulation ---------------------------- */

  update(dt: number, target: EnemyTarget): void {
    // Drop the dead before indices are written into the grid.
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

    const fx = -Math.sin(target.yaw);
    const fz = -Math.cos(target.yaw);
    for (let i = 0; i < this.count; i++) this.updateEnemy(this.list[i], i, dt, target, fx, fz);
    // Positions moved, so weapons need fresh cells.
    this.rebuildGrid();
  }

  private updateEnemy(e: Enemy, index: number, dt: number, target: EnemyTarget, fx: number, fz: number): void {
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
    let wantX = (tx / dist) * e.speed;
    let wantZ = (tz / dist) * e.speed;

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
          const push = (r - d) / r;
          sepX += (d2 < 1e-6 ? Math.sin(index) : dx / d) * push;
          sepZ += (d2 < 1e-6 ? Math.cos(index) : dz / d) * push;
        }
    wantX += sepX * 7;
    wantZ += sepZ * 7;

    const blend = 1 - Math.exp(-8 * dt);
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
    if (rx * rx + rz * rz < 30) {
      const right = rx * -fz + rz * fx;
      const front = rx * fx + rz * fz;
      const qx = Math.max(-PLAYER.halfWidth, Math.min(PLAYER.halfWidth, right));
      const qz = Math.max(-PLAYER.halfLength, Math.min(PLAYER.halfLength, front));
      let ox = right - qx;
      let oz = front - qz;
      let d = Math.hypot(ox, oz);
      const r = e.def.radius;
      if (d < r + 0.25 && e.attackTimer <= 0) {
        e.attackTimer = e.def.attackInterval;
        this.events.onContact(e);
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
        nx += (ox * -fz + oz * fx) * push;
        nz += (ox * fx + oz * fz) * push;
      }
    }

    if (this.collision.pushOut(nx, nz, e.def.radius)) {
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

    e.yaw = turnToward(e.yaw, yawTo(tx, tz), 7 * dt);
    e.phase += Math.max(Math.hypot(e.vx, e.vz), 1.2) * e.def.stride * dt;
    if (e.phase > 1000) e.phase -= TAU * 100;
  }
}
