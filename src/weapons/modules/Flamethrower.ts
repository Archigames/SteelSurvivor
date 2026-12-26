import * as THREE from 'three';
import type { Enemy } from '../../enemies/Enemy';
import { WEAPONS } from '../../game/GameConfig';
import { ModelBuilder, tubeY, tubeZ } from '../../render/ModelBuilder';
import { wrapAngle, yawTo } from '../../utils/MathUtils';
import { Weapon, type WeaponContext } from '../Weapon';
import { DARK, STEEL, STEEL_LIGHT, WeaponModel } from '../WeaponModel';

const TICK = 0.1;

export class Flamethrower extends Weapon {
  private burning = 0;
  private tick = 0;
  private spray = 0;
  private readonly hits: Enemy[] = [];

  constructor(mount: Weapon['mount']) {
    super(WEAPONS.flamethrower, mount);
  }

  protected buildModel(rank: number): WeaponModel {
    const accent = this.def.accent;
    const m = new WeaponModel('flamethrower').pedestal(accent);
    const b = new ModelBuilder();
    b.box(STEEL, 0.4, 0.2, 0.62, 0, 0.3, 0.02);
    // Upright fuel tanks behind the nozzle: one per rank.
    const tanks: [number, number][] = [[[0, 0.36]], [[-0.18, 0.34], [0.18, 0.34]], [[-0.27, 0.28], [0.27, 0.28], [0, 0.42]]][rank - 1] as [number, number][];
    for (const [x, z] of tanks) {
      b.add(tubeY(0.16, 0.16, 0.42, 14), 0xb8431f, x, 0.56, z);
      b.add(tubeY(0.07, 0.16, 0.08, 14), 0xb8431f, x, 0.81, z);
      b.add(tubeY(0.17, 0.17, 0.05, 14), 0xf0d080, x, 0.6, z);
      b.add(tubeY(0.04, 0.04, 0.06, 8), STEEL_LIGHT, x, 0.87, z);
    }
    m.turning(b);
    const xs = [[0], [-0.14, 0.14], [-0.2, 0, 0.2]][rank - 1];
    for (const x of xs) {
      const g = new ModelBuilder();
      g.add(tubeZ(0.065, 0.075, 0.42, 10), DARK, 0, 0, -0.18);
      g.add(tubeZ(0.115, 0.07, 0.15, 12), STEEL_LIGHT, 0, 0, -0.42);
      g.add(tubeZ(0.095, 0.095, 0.16, 10), accent, 0, 0, -0.12);
      // Hose back to the tank, and the pilot light.
      g.add(new THREE.TorusGeometry(0.17, 0.035, 6, 10, Math.PI).rotateY(Math.PI / 2), 0x1d1d1d, 0, 0.02, 0.16);
      g.glow(tubeZ(0.03, 0.02, 0.1, 6), 0x6fc3ff, 0, 0.13, -0.44);
      g.glow(tubeZ(0.07, 0.07, 0.02, 10), 0xff9a30, 0, 0, -0.5);
      m.barrel(g, x, rank === 3 && x === 0 ? 0.6 : 0.5, -0.2, [[0, 0, -0.52]]);
    }
    if (rank >= 2) {
      const shield = new ModelBuilder();
      for (const s of [-1, 1]) shield.box(accent, 0.05, 0.34, 0.34, s * 0.34, 0.48, -0.22, 0, s * 0.18, 0);
      m.turning(shield);
    }
    return m;
  }

  protected attack(ctx: WeaponContext, dt: number, aligned: boolean): void {
    const s = this.stats;
    if (this.burning <= 0) {
      if (this.cooldown > 0 || !aligned || !this.target) return;
      this.burning = s.duration!;
      this.tick = 0;
      this.spray = 0;
    }
    this.burning -= dt;
    if (this.burning <= 0 || !this.target) {
      this.burning = 0;
      this.cooldown = s.cooldown;
      return;
    }
    const dx = -Math.sin(this.aimYaw);
    const dz = -Math.cos(this.aimYaw);
    const n = this.model.muzzles.length;
    this.spray += dt * (85 + this.rank * 35);
    for (let i = 0; this.spray >= 1; i++, this.spray--) {
      const m = this.readMuzzle(i % n);
      ctx.effects.flame(m.x, m.y, m.z, dx, dz, s.range - 0.7, s.cone!);
    }
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick += TICK;
    const rush = ctx.speedRatio > 0.7 ? 1 + (s.rush ?? 0) : 1;
    for (const e of ctx.enemies.query(this.origin.x, this.origin.z, s.range, this.hits)) {
      const ex = e.x - this.origin.x;
      const ez = e.z - this.origin.z;
      const d = Math.hypot(ex, ez) || 0.01;
      // Widen the test by the body's own angular size.
      const slack = Math.atan(e.def.radius / d);
      if (Math.abs(wrapAngle(yawTo(ex, ez) - this.aimYaw)) > s.cone! + slack) continue;
      ctx.enemies.ignite(e, s.burnDps!, s.burnTime!);
      ctx.enemies.damage(e, s.damage * rush * TICK, dx, dz, 0.5, 0.25);
    }
  }
}
