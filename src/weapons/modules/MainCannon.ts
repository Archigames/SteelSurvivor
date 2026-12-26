import { WEAPONS } from '../../game/GameConfig';
import { chamferBox, ModelBuilder, profileX, tubeY, tubeZ } from '../../render/ModelBuilder';
import { Weapon, type WeaponContext } from '../Weapon';
import { DARK, STEEL, STEEL_LIGHT, WeaponModel } from '../WeaponModel';

const OLIVE = 0x74824a;
const OLIVE_LIGHT = 0x8b9a5a;
const OLIVE_DARK = 0x4e5934;
/** Barrel height above the deck: clear of every mounted weapon. */
const BARREL_Y = 1.24;

/** The turret. It rides on a narrow neck so the barrel swings over the mounts. */
export class MainCannon extends Weapon {
  private barrel = 0;

  constructor(mount: Weapon['mount']) {
    super(WEAPONS.cannon, mount);
  }

  protected buildModel(rank: number): WeaponModel {
    const model = new WeaponModel('cannon');
    const b = new ModelBuilder();
    b.add(tubeY(0.72, 0.84, 0.3, 20), OLIVE_DARK, 0, 0.2, 0);
    b.add(tubeY(0.6, 0.66, 0.5, 16), DARK, 0, 0.55, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      b.box(STEEL, 0.07, 0.4, 0.07, Math.cos(a) * 0.65, 0.56, Math.sin(a) * 0.65, 0, -a, 0);
    }
    // Head: wedge-shaped front, bustle at the back.
    b.add(profileX([[-0.95, 0.98], [-0.62, 1.5], [0.72, 1.54], [0.95, 1.36], [0.9, 0.98]], 1.42, 0.08), OLIVE);
    for (const s of [-1, 1]) {
      b.box(OLIVE_LIGHT, 0.09, 0.36, 1.0, s * 0.74, 1.24, 0.05, 0, 0, s * 0.12);
      b.box(OLIVE_DARK, 0.3, 0.26, 0.24, s * 0.42, 1.24, 0.98);
      for (let i = 0; i < 3; i++) b.add(tubeZ(0.045, 0.045, 0.2, 6), STEEL, s * 0.82, 1.32 - i * 0.03, -0.52 + i * 0.11, 0.4, -s * 0.5, 0);
    }
    b.add(tubeY(0.25, 0.28, 0.1, 12), OLIVE_LIGHT, 0.3, 1.56, 0.22);
    b.box(STEEL, 0.22, 0.05, 0.06, 0.3, 1.63, 0.22);
    b.box(DARK, 0.24, 0.16, 0.26, -0.36, 1.6, -0.12);
    b.glow(chamferBox(0.16, 0.08, 0.02, 0.005), 0x7fe0ff, -0.36, 1.61, -0.26);
    b.add(tubeY(0.012, 0.02, 1.2, 5), DARK, -0.55, 2.1, 0.7, 0.12);
    b.glow(tubeY(0.035, 0.035, 0.05, 6), 0xff4030, -0.55, 2.7, 0.77);
    if (rank >= 2) {
      // Extra armour on the cheeks and an ammunition bustle.
      for (const s of [-1, 1]) b.box(OLIVE_LIGHT, 0.12, 0.4, 0.62, s * 0.86, 1.26, -0.34, 0, -s * 0.2, 0);
      b.box(OLIVE_DARK, 1.1, 0.34, 0.34, 0, 1.28, 1.14);
      b.box(0xb99a3e, 1.12, 0.06, 0.36, 0, 1.36, 1.14);
    }
    if (rank >= 3) {
      for (const s of [-1, 1]) {
        b.box(STEEL, 0.2, 0.2, 0.7, s * 0.52, 1.6, 0.36);
        for (let i = 0; i < 4; i++) b.glow(chamferBox(0.14, 0.03, 0.07, 0.005), 0xff8a2a, s * 0.52, 1.71, 0.12 + i * 0.16);
      }
    }
    model.turning(b);

    const length = rank === 1 ? 2.35 : 2.95;
    const r = rank === 1 ? 0.115 : 0.135;
    const xs = rank === 3 ? [-0.24, 0.24] : [0];
    for (const x of xs) {
      const g = new ModelBuilder();
      g.box(OLIVE_DARK, rank === 3 ? 0.38 : 0.56, 0.36, 0.42, 0, 0, -0.1);
      g.add(tubeZ(r, r * 1.25, length, 14), STEEL, 0, 0, -length / 2);
      g.add(tubeZ(r * 1.45, r * 1.45, 0.42, 14), OLIVE_DARK, 0, 0, -length * 0.55);
      g.add(tubeZ(r * 1.5, r * 1.5, 0.3, 12), DARK, 0, 0, -length);
      if (rank >= 2) {
        // Slotted muzzle brake and gold bands.
        g.box(DARK, 0.42, 0.24, 0.32, 0, 0, -length - 0.02);
        g.box(STEEL_LIGHT, 0.46, 0.1, 0.07, 0, 0, -length - 0.06).box(STEEL_LIGHT, 0.46, 0.1, 0.07, 0, 0, -length + 0.07);
        for (let i = 0; i < 3; i++) g.add(tubeZ(r * 1.32, r * 1.32, 0.06, 14), 0xc9a640, 0, 0, -length * 0.72 - i * 0.12);
      }
      model.barrel(g, x, BARREL_Y, -0.86, [[0, 0, -length - 0.2]]);
    }
    return model;
  }

  protected attack(ctx: WeaponContext, _dt: number, aligned: boolean): void {
    if (this.cooldown > 0 || !aligned) return;
    const s = this.stats;
    this.cooldown = s.cooldown;
    this.barrel = (this.barrel + 1) % this.model.muzzles.length;
    const m = this.readMuzzle(this.barrel);
    const dx = -Math.sin(this.aimYaw);
    const dz = -Math.cos(this.aimYaw);
    const reach = this.targetDistance() - Math.hypot(m.x - this.origin.x, m.z - this.origin.z);
    ctx.projectiles.fireStraight('shell', m, this.aimYaw, this.def.projectileSpeed, s.range, reach, s.damage, s.blast!, 0);
    ctx.effects.muzzleFlash(m.x, m.y, m.z, dx, dz, 0.9 + this.rank * 0.12);
    ctx.effects.gunSmoke(m.x, m.y, m.z, dx, dz, 4);
    ctx.effects.shake(0.08);
    this.model.recoil(this.barrel, 0.42);
  }
}
