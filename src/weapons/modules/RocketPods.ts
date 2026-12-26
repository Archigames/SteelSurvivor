import type { Enemy } from '../../enemies/Enemy';
import { WEAPONS } from '../../game/GameConfig';
import { ModelBuilder, tubeZ } from '../../render/ModelBuilder';
import { clusterTarget } from '../Targeting';
import { Weapon, type WeaponContext } from '../Weapon';
import { DARK, STEEL, STEEL_LIGHT, WeaponModel } from '../WeaponModel';

export class RocketPods extends Weapon {
  private left = 0;
  private timer = 0;
  private tube = 0;

  constructor(mount: Weapon['mount']) {
    super(WEAPONS.rockets, mount);
  }

  protected onRebuilt(): void {
    this.left = 0;
  }

  protected buildModel(rank: number): WeaponModel {
    const accent = this.def.accent;
    const m = new WeaponModel('rockets').pedestal(accent);
    const b = new ModelBuilder();
    b.box(STEEL, 0.24, 0.4, 0.3, 0, 0.38, 0.04);
    b.box(STEEL_LIGHT, 0.34, 0.1, 0.2, 0, 0.56, 0.04);
    if (rank >= 3) {
      b.box(DARK, 0.16, 0.14, 0.18, 0, 0.68, 0.02);
      b.glow(tubeZ(0.045, 0.045, 0.03, 8), 0xff5a3a, 0, 0.69, -0.08);
    }
    m.turning(b);
    // Each rank adds a row or column of tubes to both racks.
    const cols = rank === 1 ? 1 : 2;
    const rows = rank === 3 ? 3 : rank === 2 ? 2 : 2;
    const pitch = rank === 3 ? 0.17 : 0.185;
    const w = cols * pitch + 0.05;
    const h = rows * pitch + 0.05;
    const y = rank === 3 ? 0.52 : 0.52;
    for (const s of [-1, 1]) {
      const g = new ModelBuilder();
      g.box(0x5e6a44, w, h, 0.66, 0, 0, 0);
      g.box(accent, w + 0.02, 0.05, 0.12, 0, h / 2 - 0.01, 0.2);
      g.box(STEEL, w + 0.03, h + 0.03, 0.05, 0, 0, 0.3);
      const muzzles: [number, number, number][] = [];
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < rows; r++) {
          const tx = (c - (cols - 1) / 2) * pitch;
          const ty = (r - (rows - 1) / 2) * pitch;
          g.add(tubeZ(0.076, 0.076, 0.05, 10), DARK, tx, ty, -0.335);
          g.add(tubeZ(0.012, 0.06, 0.12, 8), 0xff5b3c, tx, ty, -0.37);
          muzzles.push([tx, ty, -0.42]);
        }
      m.barrel(g, s * (0.15 + w / 2), y, -0.02, muzzles, 0.12);
    }
    return m;
  }

  protected findTarget(ctx: WeaponContext): Enemy | null {
    const s = this.stats;
    return clusterTarget(ctx.enemies, this.origin.x, this.origin.z, s.range, 3, s.blast!, this.target);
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
    this.timer = s.interval!;
    // Muzzles are listed rack by rack, so stepping by half alternates sides.
    const n = this.model.muzzles.length;
    this.tube++;
    const index = ((this.tube % 2) * (n / 2) + (Math.floor(this.tube / 2) % (n / 2))) % n;
    const side = index < n / 2 ? 1 : -1;
    const m = this.readMuzzle(index);
    const dx = -Math.sin(this.aimYaw);
    const dz = -Math.cos(this.aimYaw);
    // Small fan so a volley spreads over the group before homing in.
    ctx.projectiles.fireRocket(m, this.aimYaw + side * 0.05 * this.left, this.def.projectileSpeed, s.range, s.damage, s.blast!, this.target);
    ctx.effects.muzzleFlash(m.x, m.y, m.z, dx, dz, 0.6);
    ctx.effects.gunSmoke(m.x, m.y, m.z, -dx, -dz, 3);
    this.model.recoil(index, 0.09);
    if (--this.left === 0) this.cooldown = s.cooldown;
  }
}
