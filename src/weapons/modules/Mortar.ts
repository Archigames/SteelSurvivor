import type { Enemy } from '../../enemies/Enemy';
import { WEAPONS } from '../../game/GameConfig';
import { ModelBuilder, tubeZ } from '../../render/ModelBuilder';
import { rand } from '../../utils/Random';
import { clusterTarget } from '../Targeting';
import { Weapon, type WeaponContext } from '../Weapon';
import { DARK, OLIVE, STEEL, STEEL_LIGHT, WeaponModel } from '../WeaponModel';

const TILT = 1.0;

export class Mortar extends Weapon {
  private left = 0;
  private timer = 0;
  private tube = 0;

  constructor(mount: Weapon['mount']) {
    super(WEAPONS.mortar, mount);
  }

  protected onRebuilt(): void {
    this.left = 0;
  }

  protected buildModel(rank: number): WeaponModel {
    const accent = this.def.accent;
    const m = new WeaponModel('mortar').pedestal(accent);
    const b = new ModelBuilder();
    const wide = [0.5, 0.74, 0.96][rank - 1];
    b.box(OLIVE, wide, 0.12, 0.62, 0, 0.25, 0.04);
    b.box(STEEL, wide * 0.92, 0.2, 0.14, 0, 0.38, -0.12);
    // Ammunition rack with spare shells; it grows with rank.
    b.box(0x6b5a38, wide * 0.86, 0.2, 0.24, 0, 0.4, 0.42);
    const shells = 1 + rank;
    for (let i = 0; i < shells; i++) {
      const x = (i - (shells - 1) / 2) * 0.19;
      b.add(tubeZ(0.065, 0.065, 0.16, 10).rotateX(Math.PI / 2), 0x4e5c34, x, 0.56, 0.42);
      b.add(tubeZ(0.015, 0.06, 0.1, 10).rotateX(Math.PI / 2), 0xe0b848, x, 0.68, 0.42);
    }
    m.turning(b);
    const r = rank === 3 ? 0.135 : 0.15;
    const xs = [[0], [-0.18, 0.18], [-0.3, 0, 0.3]][rank - 1];
    for (const x of xs) {
      const g = new ModelBuilder();
      g.add(tubeZ(r, r, 0.6, 14), OLIVE, 0, 0, -0.26);
      g.add(tubeZ(r * 1.18, r * 1.18, 0.1, 14), STEEL_LIGHT, 0, 0, -0.52);
      g.add(tubeZ(r * 0.78, r * 0.78, 0.03, 14), 0x0c0c0c, 0, 0, -0.565);
      g.add(tubeZ(r * 1.12, r * 1.12, 0.07, 14), accent, 0, 0, -0.32);
      g.add(tubeZ(r * 1.1, r * 0.8, 0.14, 14), DARK, 0, 0, 0.03);
      m.barrel(g, x, 0.36, 0.06, [[0, 0, -0.6]], TILT);
    }
    return m;
  }

  protected findTarget(ctx: WeaponContext): Enemy | null {
    const s = this.stats;
    return clusterTarget(ctx.enemies, this.origin.x, this.origin.z, s.range, this.def.minRange!, s.blast!, this.target);
  }

  protected leadTime(e: Enemy): number {
    return 0.75 + Math.hypot(e.x - this.origin.x, e.z - this.origin.z) / 34;
  }

  protected attack(ctx: WeaponContext, dt: number, aligned: boolean): void {
    const s = this.stats;
    if (this.left === 0 && this.cooldown <= 0 && aligned) {
      this.left = s.count!;
      this.timer = 0;
    }
    if (this.left === 0) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    const e = this.target;
    this.timer = s.interval!;
    this.left--;
    if (this.left === 0) this.cooldown = s.cooldown;
    if (!e) return;
    this.tube = (this.tube + 1) % this.model.muzzles.length;
    const m = this.readMuzzle(this.tube);
    const flight = this.leadTime(e);
    // Later shells of a salvo land beside the first one.
    const spread = this.left === s.count! - 1 ? 0 : s.blast! * 0.75;
    ctx.projectiles.fireMortar(m, e.x + e.vx * flight + rand(-spread, spread), e.z + e.vz * flight + rand(-spread, spread), flight, s.damage, s.blast!);
    ctx.effects.muzzleFlash(m.x, m.y, m.z, 0, 0, 0.8);
    for (let i = 0; i < 4; i++) ctx.effects.puff(m.x, m.y + 0.2, m.z, 0.35, 0.4);
    this.model.recoil(this.tube, 0.18);
  }
}
