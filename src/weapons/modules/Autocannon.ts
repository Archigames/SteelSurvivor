import { WEAPONS } from '../../game/GameConfig';
import { ModelBuilder, tubeZ } from '../../render/ModelBuilder';
import { rand } from '../../utils/Random';
import { Weapon, type WeaponContext } from '../Weapon';
import { DARK, STEEL, STEEL_LIGHT, WeaponModel } from '../WeaponModel';

export class Autocannon extends Weapon {
  private shotsLeft = 0;
  private shotTimer = 0;
  private barrel = 0;

  constructor(mount: Weapon['mount']) {
    super(WEAPONS.autocannon, mount);
  }

  protected onRebuilt(): void {
    this.shotsLeft = 0;
  }

  protected buildModel(rank: number): WeaponModel {
    const accent = this.def.accent;
    const m = new WeaponModel('autocannon').pedestal(accent);
    const b = new ModelBuilder();
    // Fork, receiver and ammunition drum.
    for (const s of [-1, 1]) b.box(STEEL, 0.07, 0.42, 0.34, s * 0.25, 0.4, 0.02);
    b.box(STEEL_LIGHT, 0.42, 0.3, 0.56, 0, 0.52, 0.06);
    b.box(accent, 0.3, 0.05, 0.42, 0, 0.69, 0.08);
    b.add(tubeZ(0.17, 0.17, 0.26, 12).rotateY(Math.PI / 2), 0x6b6a3a, 0.4, 0.5, 0.18);
    b.box(0xc99c3c, 0.16, 0.05, 0.14, 0.27, 0.66, 0.1, 0, 0, -0.5);
    if (rank >= 2) {
      b.add(tubeZ(0.17, 0.17, 0.26, 12).rotateY(Math.PI / 2), 0x6b6a3a, -0.4, 0.5, 0.18);
      b.box(0xc99c3c, 0.16, 0.05, 0.14, -0.27, 0.66, 0.1, 0, 0, 0.5);
    }
    if (rank >= 3) {
      b.box(STEEL, 0.5, 0.26, 0.2, 0, 0.56, 0.42);
      b.box(accent, 0.52, 0.06, 0.22, 0, 0.62, 0.42);
      for (const s of [-1, 1]) b.box(accent, 0.05, 0.3, 0.3, s * 0.31, 0.6, -0.12);
    }
    m.turning(b);
    const layouts: [number, number][][] = [
      [[-0.1, 0.52], [0.1, 0.52]],
      [[-0.13, 0.47], [0.13, 0.47], [0, 0.62]],
      [[-0.12, 0.45], [0.12, 0.45], [-0.12, 0.63], [0.12, 0.63]],
    ];
    for (const [x, y] of layouts[rank - 1]) {
      const g = new ModelBuilder()
        .add(tubeZ(0.045, 0.055, 0.5, 8), DARK, 0, 0, -0.22)
        .add(tubeZ(0.07, 0.07, 0.1, 8), STEEL_LIGHT, 0, 0, -0.45);
      m.barrel(g, x, y, -0.22, [[0, 0, -0.5]]);
    }
    return m;
  }

  protected attack(ctx: WeaponContext, dt: number, aligned: boolean): void {
    const s = this.stats;
    if (this.shotsLeft === 0 && this.cooldown <= 0 && aligned) {
      this.shotsLeft = s.count!;
      this.shotTimer = 0;
    }
    if (this.shotsLeft === 0) return;
    this.shotTimer -= dt;
    while (this.shotTimer <= 0 && this.shotsLeft > 0) {
      this.shotTimer += s.interval!;
      this.barrel = (this.barrel + 1) % this.model.muzzles.length;
      const m = this.readMuzzle(this.barrel);
      const dx = -Math.sin(this.aimYaw);
      const dz = -Math.cos(this.aimYaw);
      ctx.projectiles.fireStraight('bullet', m, this.aimYaw + rand(-0.025, 0.025), this.def.projectileSpeed, s.range, this.targetDistance() - 0.7, s.damage, 0, s.pierce!);
      ctx.effects.muzzleFlash(m.x, m.y, m.z, dx, dz, 0.42);
      this.model.recoil(this.barrel, 0.1);
      if (--this.shotsLeft === 0) this.cooldown = s.cooldown;
    }
  }
}
