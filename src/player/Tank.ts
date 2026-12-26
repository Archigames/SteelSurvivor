import { PLAYER, VEHICLE_UPGRADE_IDS, type SteeringMode, type VehicleUpgradeId } from '../game/GameConfig';
import type { CollisionWorld } from '../game/CollisionWorld';
import { clamp, damp } from '../utils/MathUtils';
import { rand } from '../utils/Random';
import type { Effects } from '../world/Effects';
import { TankController, type DriveInput } from './TankController';
import { computeStats, noUpgrades, type PlayerStats, type UpgradeRanks } from './TankStats';
import { TankModel } from './TankModel';

const TRACK_X = 1.72;

/** The player: joins driving, health and the 3D model. */
export class Tank {
  readonly model = new TankModel();
  readonly control = new TankController();
  upgrades: UpgradeRanks = noUpgrades();
  stats: PlayerStats = computeStats(this.upgrades);
  health = PLAYER.maxHealth;
  invulnerable = 0;
  private lastHit = 0;
  /** Seconds of full protection, after a level-up and once the boss is dead. */
  shield = 0;
  /** Test bench switch. */
  godMode = false;
  private marks = 0;
  private lean = 0;
  private roll = 0;
  private smokeTimer = 0;

  constructor(private readonly collision: CollisionWorld, private readonly effects: Effects) {}

  set steering(mode: SteeringMode) {
    this.control.mode = mode;
  }

  reset(): void {
    this.control.reset();
    this.upgrades = noUpgrades();
    for (const id of VEHICLE_UPGRADE_IDS) this.model.setUpgrade(id, 0);
    this.applyUpgrades();
    this.health = this.stats.maxHealth;
    this.invulnerable = this.shield = this.lastHit = 0;
    this.lean = this.roll = this.marks = 0;
    this.syncModel();
  }

  /** Adds one rank. New armor arrives intact. */
  upgrade(id: VehicleUpgradeId): void {
    const before = this.stats.maxHealth;
    this.upgrades[id]++;
    this.applyUpgrades();
    this.health += this.stats.maxHealth - before;
    this.model.setUpgrade(id, this.upgrades[id]);
  }

  repair(amount: number): void {
    this.health = Math.min(this.stats.maxHealth, this.health + amount);
  }

  private applyUpgrades(): void {
    this.stats = computeStats(this.upgrades);
    this.control.stats = this.stats;
  }

  /** Returns true if damage was taken. */
  hit(amount: number): boolean {
    if (this.shield > 0 || this.godMode || this.health <= 0) return false;
    let taken = amount;
    if (this.invulnerable > 0) {
      // A scratch must not protect against a big hit: only the excess counts.
      taken = amount - this.lastHit;
      if (taken <= 0) return false;
    } else this.invulnerable = PLAYER.invulnerability;
    this.lastHit = amount;
    this.health = Math.max(0, this.health - taken * this.stats.damageTaken);
    return true;
  }

  update(input: DriveInput, dt: number): void {
    const c = this.control;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.shield = Math.max(0, this.shield - dt);
    const dashed = c.update(input, dt, this.collision);
    const fx = -Math.sin(c.yaw);
    const fz = -Math.cos(c.yaw);

    // Inner and outer track run at different speeds while turning.
    const spin = c.turnRate * TRACK_X;
    this.model.driveTracks((c.speed - spin) * dt, (c.speed + spin) * dt);

    const travel = (Math.abs(c.speed) + Math.abs(spin) * 0.6) * dt;
    this.marks += travel;
    if (this.marks > 0.42) {
      this.marks %= 0.42;
      const back = c.speed >= 0 ? 2.5 : -2.5;
      for (const s of [-TRACK_X, TRACK_X]) {
        const x = c.x - fx * back - fz * s;
        const z = c.z - fz * back + fx * s;
        this.effects.trackMark(x, z, c.yaw, 0.74);
        if (Math.abs(c.speed) > 4 && Math.random() < 0.4) this.effects.dust(x, z, -fx * c.speed * 0.15, -fz * c.speed * 0.15, 0.5, 0.22);
      }
    }
    if (dashed) this.effects.shake(0.18);
    if (c.dashTime > 0) {
      for (const s of [-1, 1]) {
        const x = c.x - fx * 3.2 - fz * s * 0.95;
        const z = c.z - fz * 3.2 + fx * s * 0.95;
        this.effects.spark(x, 1.2, z, 1.4, 0.2, [1, 0.8, 0.4], [0.8, 0.2, 0.05]);
        this.effects.dust(x - fz * s * 0.8, z + fx * s * 0.8, -fx * 6, -fz * 6, 0.9, 0.35);
      }
    }
    if (c.impact > 3) {
      this.effects.shake(Math.min(0.35, c.impact * 0.03));
      this.effects.sparks(c.x + fx * 2.6 * Math.sign(c.speed || 1), 0.9, c.z + fz * 2.6, 8, 5);
    }

    // Damage reads on the model: the engine smokes, then burns.
    const ratio = this.health / this.stats.maxHealth;
    this.smokeTimer -= dt;
    if (ratio < 0.5 && this.health > 0 && this.smokeTimer <= 0) {
      this.smokeTimer = 0.05 + ratio * 0.25;
      const x = c.x - fx * 1.8 + rand(-0.4, 0.4);
      const z = c.z - fz * 1.8 + rand(-0.4, 0.4);
      this.effects.puff(x, 1.7, z, 0.4, 0.4, true);
      if (ratio < 0.25) this.effects.spark(x, 1.6, z, 0.9, 0.25, [1, 0.6, 0.2], [0.8, 0.1, 0]);
    }

    this.lean = damp(this.lean, clamp(c.acceleration * 0.0016, -0.035, 0.035), 9, dt);
    this.roll = damp(this.roll, clamp(-c.turnRate * c.speed * 0.0014, -0.03, 0.03), 9, dt);
    this.syncModel();
  }

  private syncModel(): void {
    const { root, chassis } = this.model;
    root.position.set(this.control.x, 0, this.control.z);
    root.rotation.y = this.control.yaw;
    chassis.rotation.set(this.lean, 0, this.roll);
    root.updateMatrixWorld(true);
  }
}
