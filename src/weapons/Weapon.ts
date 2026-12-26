import * as THREE from 'three';
import { MAX_RANK, SYNERGIES, type WeaponDefinition, type WeaponRankDefinition } from '../game/GameConfig';
import { computeStats, noUpgrades, type PlayerStats, type UpgradeRanks } from '../player/TankStats';
import type { Enemy } from '../enemies/Enemy';
import type { EnemyManager } from '../enemies/EnemyManager';
import type { Effects } from '../world/Effects';
import type { Projectiles } from './Projectiles';
import type { WeaponModel } from './WeaponModel';
import { nearestTarget } from './Targeting';
import { turnToward, wrapAngle, yawTo } from '../utils/MathUtils';

export interface WeaponContext {
  enemies: EnemyManager;
  projectiles: Projectiles;
  effects: Effects;
  /** Hull heading. Weapons hold their aim in world space while it turns. */
  hullYaw: number;
  /** Hull speed as a share of the base top speed. */
  speedRatio: number;
}

/** Vehicle upgrades, as weapons see them. One object is shared by all. */
export interface WeaponModifiers {
  player: PlayerStats;
  ranks: UpgradeRanks;
}

export function noModifiers(): WeaponModifiers {
  const ranks = noUpgrades();
  return { ranks, player: computeStats(ranks) };
}

const ATTACH_TIME = 0.5;
const UPGRADE_TIME = 0.35;
/** A weapon fires only when its barrel is this close to its target line. */
const AIM_TOLERANCE = 0.09;

/**
 * Shared behaviour of the main cannon and all mounted weapons: model by rank,
 * attach animation, target choice and turning. Subclasses add the attack.
 */
export abstract class Weapon {
  rank = 1;
  model!: WeaponModel;
  /** World heading of the barrel. Shots always leave along this line. */
  aimYaw = 0;
  protected target: Enemy | null = null;
  private targetGeneration = 0;
  protected cooldown = 0;
  private searchTimer = 0;
  private animation = 0;
  private animationKind: 'attach' | 'upgrade' | null = null;
  private landed = true;
  protected readonly origin = new THREE.Vector3();
  protected readonly muzzle = new THREE.Vector3();

  constructor(readonly def: WeaponDefinition, protected readonly mount: THREE.Object3D) {
    this.stats = def.ranks[0];
  }

  protected abstract buildModel(rank: number): WeaponModel;
  protected abstract attack(ctx: WeaponContext, dt: number, aligned: boolean): void;

  /** Numbers for the current rank, with vehicle upgrades and synergies applied. */
  stats: WeaponRankDefinition;
  modifiers: WeaponModifiers = noModifiers();

  refreshStats(): void {
    const base = this.def.ranks[this.rank - 1];
    const { player, ranks } = this.modifiers;
    const s: WeaponRankDefinition = { ...base, cooldown: base.cooldown * player.reload, range: base.range * player.range };
    if (base.interval) s.interval = base.interval * player.reload;
    for (const y of SYNERGIES) {
      const rank = ranks[y.upgrade];
      if (y.weapon !== this.def.id || !rank) continue;
      const value = s[y.stat] ?? 0;
      s[y.stat] = y.mode === 'add' ? value + y.amount * rank : value * (1 + y.amount * rank);
    }
    this.stats = s;
  }

  /** Current target. Public so tests can compare it with the barrel. */
  get currentTarget(): Enemy | null {
    return this.target;
  }

  attach(rank: number, hullYaw: number, animate: boolean, delay = 0): void {
    this.rank = rank;
    this.aimYaw = hullYaw;
    this.cooldown = 0.25 + delay;
    this.rebuild();
    if (animate) {
      this.animationKind = 'attach';
      this.animation = 0;
      this.landed = false;
      this.model.root.position.y = 5;
    }
  }

  setRank(rank: number, animate: boolean): void {
    this.rank = Math.min(MAX_RANK, Math.max(1, rank));
    this.rebuild();
    if (animate) {
      this.animationKind = 'upgrade';
      this.animation = 0;
      this.landed = false;
    }
  }

  private rebuild(): void {
    this.refreshStats();
    const old = this.model as WeaponModel | undefined;
    this.model = this.buildModel(this.rank);
    this.model.yaw.rotation.y = old ? old.yaw.rotation.y : 0;
    this.mount.add(this.model.root);
    this.mount.updateWorldMatrix(true, true);
    old?.dispose();
    this.onRebuilt();
  }

  /** Lets subclasses drop burst state that refers to the old model. */
  protected onRebuilt(): void {}

  detach(): void {
    this.model.dispose();
  }

  update(ctx: WeaponContext, dt: number): void {
    this.mount.getWorldPosition(this.origin);
    ctx.enemies.source = this.def.id;
    this.animate(ctx, dt);
    this.model.update(dt);
    this.cooldown -= dt;

    if (this.target && (!this.target.alive || this.target.generation !== this.targetGeneration)) this.target = null;
    this.searchTimer -= dt;
    if (this.searchTimer <= 0 || !this.target) {
      if (this.searchTimer <= 0 || Math.random() < 0.3) {
        this.searchTimer = 0.16 + Math.random() * 0.05;
        this.target = this.findTarget(ctx);
        this.targetGeneration = this.target?.generation ?? 0;
      }
    }

    let aligned = false;
    if (this.target) {
      const lead = this.leadTime(this.target);
      const want = yawTo(
        this.target.x + this.target.vx * lead - this.origin.x,
        this.target.z + this.target.vz * lead - this.origin.z,
      );
      this.aimYaw = turnToward(this.aimYaw, want, this.turnSpeed() * dt);
      aligned = Math.abs(wrapAngle(want - this.aimYaw)) < AIM_TOLERANCE;
    } else {
      // Nothing to shoot: settle back to the direction of travel.
      this.aimYaw = turnToward(this.aimYaw, ctx.hullYaw, this.def.turnSpeed * 0.4 * dt);
    }
    this.model.yaw.rotation.y = wrapAngle(this.aimYaw - ctx.hullYaw);
    // Bolted down before it may fire.
    if (this.landed || this.animationKind === 'upgrade') this.attack(ctx, dt, aligned);
  }

  protected findTarget(ctx: WeaponContext): Enemy | null {
    return nearestTarget(ctx.enemies, this.origin.x, this.origin.z, this.stats.range, this.target);
  }

  protected turnSpeed(): number {
    return this.def.turnSpeed;
  }

  /** Seconds until a shot fired now would reach the target. */
  protected leadTime(e: Enemy): number {
    if (!this.def.projectileSpeed) return 0;
    return Math.hypot(e.x - this.origin.x, e.z - this.origin.z) / this.def.projectileSpeed;
  }

  protected targetDistance(): number {
    return this.target ? Math.hypot(this.target.x - this.origin.x, this.target.z - this.origin.z) : this.stats.range;
  }

  /** World position of a muzzle at this instant, into `this.muzzle`. */
  protected readMuzzle(index: number): THREE.Vector3 {
    const m = this.model.muzzles[index % this.model.muzzles.length];
    m.updateWorldMatrix(true, false);
    return this.muzzle.setFromMatrixPosition(m.matrixWorld);
  }

  private animate(ctx: WeaponContext, dt: number): void {
    if (!this.animationKind) return;
    const attach = this.animationKind === 'attach';
    this.animation += dt / (attach ? ATTACH_TIME : UPGRADE_TIME);
    const t = Math.min(1, this.animation);
    const root = this.model.root;
    const { x, y, z } = this.origin;
    if (attach) {
      // Falls for 70% of the time, then squashes and settles.
      const fall = Math.min(1, t / 0.7);
      root.position.y = 5 * (1 - fall * fall);
      const settle = t > 0.7 ? Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.16 : 0;
      root.scale.set(1 + settle, 1 - settle * 1.4, 1 + settle);
      if (fall >= 1 && !this.landed) this.lock(ctx, x, y, z);
    } else {
      const k = Math.sin(t * Math.PI) * 0.13;
      root.scale.setScalar(1 + k);
      if (!this.landed) this.lock(ctx, x, y, z);
    }
    if (t >= 1) {
      root.position.y = 0;
      root.scale.setScalar(1);
      this.animationKind = null;
    }
  }

  private lock(ctx: WeaponContext, x: number, y: number, z: number): void {
    this.landed = true;
    const c = new THREE.Color(this.def.accent);
    const accent = [Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b)] as const;
    ctx.effects.sparks(x, y + 0.2, z, 22, 7, accent);
    ctx.effects.spark(x, y + 0.4, z, 3.2, 0.18, [1, 1, 1], accent);
    ctx.effects.ring(x, z, 1, 6.5, 0.4, 0.9, accent);
    ctx.effects.shake(0.2);
  }
}
