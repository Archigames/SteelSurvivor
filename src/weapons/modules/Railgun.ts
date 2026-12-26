import type { Enemy } from '../../enemies/Enemy';
import { WEAPONS } from '../../game/GameConfig';
import { chamferBox, ModelBuilder, tubeY } from '../../render/ModelBuilder';
import { COLORS } from '../../world/Effects';
import { lineTarget } from '../Targeting';
import { Weapon, type WeaponContext } from '../Weapon';
import { DARK, STEEL, STEEL_LIGHT, WeaponModel } from '../WeaponModel';

const BEAM_HALF_WIDTH = 0.35;

export class Railgun extends Weapon {
  /** Seconds left before discharge, or -1 when not charging. */
  private charge = -1;
  private readonly hits: Enemy[] = [];
  private readonly line: { e: Enemy; t: number }[] = [];

  constructor(mount: Weapon['mount']) {
    super(WEAPONS.railgun, mount);
  }

  protected onRebuilt(): void {
    this.charge = -1;
  }

  /** The barrel turns slowly while charging, so the shot can be read. */
  protected turnSpeed(): number {
    return this.charge >= 0 ? this.def.turnSpeed * 0.45 : this.def.turnSpeed;
  }

  protected buildModel(rank: number): WeaponModel {
    const accent = this.def.accent;
    const m = new WeaponModel('railgun').pedestal(accent, 0.24);
    const b = new ModelBuilder();
    for (const s of [-1, 1]) b.box(STEEL, 0.08, 0.4, 0.3, s * 0.2, 0.42, 0.05);
    // Capacitor bank: more cells with every rank.
    for (const s of [-1, 1])
      for (let i = 0; i < rank; i++) {
        const z = 0.42 - i * 0.2;
        b.add(tubeY(0.085, 0.085, 0.3, 10), DARK, s * 0.34, 0.5, z);
        b.glow(tubeY(0.09, 0.09, 0.09, 10), accent, s * 0.34, 0.52, z);
        b.add(tubeY(0.06, 0.085, 0.05, 10), STEEL_LIGHT, s * 0.34, 0.68, z);
      }
    m.turning(b);

    // The gun pivots near its middle, which leaves room for a long barrel.
    const front = [-0.56, -0.68, -0.735][rank - 1];
    const back = [0.42, 0.5, 0.58][rank - 1];
    const len = back - front;
    const mid = (front + back) / 2;
    const g = new ModelBuilder();
    for (const s of [-1, 1]) {
      g.box(STEEL_LIGHT, 0.075, 0.2, len, s * 0.1, 0, mid);
      g.box(DARK, 0.03, 0.08, len * 0.94, s * 0.145, 0, mid);
    }
    g.glow(chamferBox(0.07, 0.05, len * 0.92, 0.01), accent, 0, 0.02, mid);
    g.box(STEEL, 0.32, 0.28, 0.24, 0, 0, back - 0.1);
    const coils = 1 + rank;
    for (let i = 0; i < coils; i++) {
      const z = front + 0.12 + (i * (len - 0.42)) / Math.max(1, coils - 1);
      g.box(DARK, 0.3, 0.27, 0.075, 0, 0, z);
      g.glow(chamferBox(0.32, 0.03, 0.045, 0.005), accent, 0, 0.13, z);
    }
    if (rank >= 3) for (const s of [-1, 1]) g.box(0xd9d3ea, 0.05, 0.12, len * 0.6, s * 0.2, 0.05, mid - 0.08);
    m.barrel(g, 0, 0.72, 0, [[0, 0, front - 0.02]]);
    return m;
  }

  protected findTarget(ctx: WeaponContext): Enemy | null {
    // Stay on one line while charging, or the barrel would never settle.
    if (this.charge >= 0 && this.target) return this.target;
    return lineTarget(ctx.enemies, this.origin.x, this.origin.z, this.stats.range, BEAM_HALF_WIDTH, this.target);
  }

  protected attack(ctx: WeaponContext, dt: number, aligned: boolean): void {
    const s = this.stats;
    const level = this.charge >= 0 ? 1 - this.charge / s.duration! : 0;
    this.model.glow.color.setScalar(0.55 + level * 2.2);
    if (this.charge < 0) {
      if (this.cooldown <= 0 && aligned) this.charge = s.duration!;
      return;
    }
    if (!this.target) {
      this.charge = -1;
      this.cooldown = 0.2;
      return;
    }
    this.charge = Math.max(0, this.charge - dt);
    const m = this.readMuzzle(0);
    if (Math.random() < dt * 70) ctx.effects.gather(m.x, m.y, m.z, 1.3, COLORS.violet);
    ctx.effects.spark(m.x, m.y, m.z, 0.4 + level * 1.1, 0.05, COLORS.white, COLORS.violet);
    if (this.charge > 0 || !aligned) return;

    this.charge = -1;
    this.cooldown = s.cooldown;
    const dx = -Math.sin(this.aimYaw);
    const dz = -Math.cos(this.aimYaw);
    this.line.length = 0;
    for (const e of ctx.enemies.query(m.x + (dx * s.range) / 2, m.z + (dz * s.range) / 2, s.range / 2, this.hits)) {
      const ex = e.x - m.x;
      const ez = e.z - m.z;
      const t = ex * dx + ez * dz;
      if (t < 0 || Math.abs(ex * dz - ez * dx) > e.def.radius + BEAM_HALF_WIDTH) continue;
      this.line.push({ e, t });
    }
    this.line.sort((a, b) => a.t - b.t);
    // The beam stops at the last enemy it can go through.
    const max = s.pierce! + 1;
    const reach = this.line.length > max ? this.line[max - 1].t : s.range;
    for (let i = 0; i < Math.min(max, this.line.length); i++) {
      const { e } = this.line[i];
      ctx.effects.sparks(e.x, 1, e.z, 6, 8, COLORS.violet);
      ctx.effects.spark(e.x, 1, e.z, 2, 0.16, COLORS.white, COLORS.violet);
      ctx.enemies.damage(e, s.damage, dx, dz, 6);
    }
    // Drops from the barrel to chest height within the first few units.
    const kx = m.x + dx * Math.min(5, reach);
    const kz = m.z + dz * Math.min(5, reach);
    const ex = m.x + dx * reach;
    const ez = m.z + dz * reach;
    for (const [w, life, c] of [[0.95, 0.4, [0.42, 0.12, 1]], [0.24, 0.34, [0.95, 0.85, 1]]] as const) {
      ctx.effects.beam(m.x, m.y, m.z, kx, 1, kz, w, life, c);
      ctx.effects.beam(kx, 1, kz, ex, 1, ez, w, life, c);
    }
    ctx.effects.muzzleFlash(m.x, m.y, m.z, dx, dz, 1.1, COLORS.violet);
    ctx.effects.ring(m.x, m.z, 0.5, 4, 0.25, 0.7, COLORS.violet);
    ctx.effects.shake(0.16);
    this.model.recoil(0, 0.16);
  }
}
