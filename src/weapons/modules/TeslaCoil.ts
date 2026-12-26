import * as THREE from 'three';
import type { Enemy } from '../../enemies/Enemy';
import { WEAPONS } from '../../game/GameConfig';
import { ModelBuilder, tubeY } from '../../render/ModelBuilder';
import { COLORS } from '../../world/Effects';
import { Weapon, type WeaponContext } from '../Weapon';
import { DARK, STEEL_LIGHT, WeaponModel } from '../WeaponModel';

const COPPER = 0xc8743a;

export class TeslaCoil extends Weapon {
  private readonly struck: Enemy[] = [];
  private readonly near: Enemy[] = [];
  private pulse = 0;

  constructor(mount: Weapon['mount']) {
    super(WEAPONS.tesla, mount);
  }

  protected buildModel(rank: number): WeaponModel {
    const accent = this.def.accent;
    const m = new WeaponModel('tesla').pedestal(accent);
    const b = new ModelBuilder();
    // Ceramic insulator stack, copper winding, then the ring on top.
    for (let i = 0; i < 3; i++) b.add(tubeY(0.24 - i * 0.03, 0.27 - i * 0.03, 0.045, 14), 0xe6dfd0, 0, 0.21 + i * 0.06, 0);
    b.add(tubeY(0.1, 0.13, 0.4, 12), DARK, 0, 0.52, 0);
    for (let i = 0; i < 6; i++) b.add(new THREE.TorusGeometry(0.135, 0.022, 6, 16).rotateX(Math.PI / 2), COPPER, 0, 0.38 + i * 0.05, 0);
    b.glow(new THREE.IcosahedronGeometry(0.11, 1), 0xbfe8ff, 0, 0.8, 0);
    const ring = (radius: number, y: number, tube: number) =>
      b.add(new THREE.TorusGeometry(radius, tube, 8, 24).rotateX(Math.PI / 2), STEEL_LIGHT, 0, y, 0);
    ring(0.24, 0.72, 0.045);
    if (rank >= 2) {
      ring(0.4, 0.62, 0.045);
      b.glow(new THREE.TorusGeometry(0.4, 0.018, 6, 24).rotateX(Math.PI / 2), accent, 0, 0.67, 0);
    }
    if (rank >= 3) {
      ring(0.56, 0.5, 0.05);
      b.glow(new THREE.TorusGeometry(0.56, 0.02, 6, 28).rotateX(Math.PI / 2), accent, 0, 0.555, 0);
    }
    const prongs = [3, 5, 8][rank - 1];
    const reach = [0.4, 0.52, 0.64][rank - 1];
    for (let i = 0; i < prongs; i++) {
      const a = (i / prongs) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      b.add(tubeY(0.022, 0.035, 0.5, 6), STEEL_LIGHT, c * reach, 0.42, s * reach, 0, 0, 0);
      b.box(DARK, reach * 0.7, 0.05, 0.05, c * reach * 0.62, 0.2, s * reach * 0.62, 0, -a, 0);
      b.glow(new THREE.IcosahedronGeometry(0.055, 0), accent, c * reach, 0.7, s * reach);
    }
    m.barrel(b, 0, 0, 0, [[0, 0.8, 0]]);
    return m;
  }

  /** Arcs leave the coil in any direction, so it is always lined up. */
  protected turnSpeed(): number {
    return 100;
  }

  protected attack(ctx: WeaponContext, dt: number): void {
    this.pulse = Math.max(0, this.pulse - dt * 5);
    // Idle glow brightens as the next discharge gets close.
    const ready = 1 - Math.min(1, Math.max(0, this.cooldown) / this.stats.cooldown);
    this.model.glow.color.setScalar(0.45 + ready * 0.5 + this.pulse * 1.6);
    if (this.cooldown > 0 || !this.target) return;
    const s = this.stats;
    this.cooldown = s.cooldown;
    this.pulse = 1;
    const m = this.readMuzzle(0);
    let ax = m.x;
    let ay = m.y;
    let az = m.z;
    ctx.effects.spark(ax, ay, az, 1.8, 0.14, COLORS.white, COLORS.blue);
    this.struck.length = 0;
    let e: Enemy | null = this.target;
    for (let jump = 0; e && jump <= s.chains!; jump++) {
      this.struck.push(e);
      ctx.effects.lightning(ax, ay, az, e.x, 0.9, e.z, 0.075);
      ctx.effects.sparks(e.x, 0.9, e.z, 3, 4, COLORS.blue);
      ctx.effects.spark(e.x, 0.9, e.z, 1.5, 0.14, COLORS.white, COLORS.blue);
      ax = e.x;
      ay = 0.9;
      az = e.z;
      ctx.enemies.damage(e, s.damage, 0, 0, 0);
      e = null;
      let best = Infinity;
      for (const o of ctx.enemies.query(ax, az, s.chainRange!, this.near)) {
        const d = (o.x - ax) ** 2 + (o.z - az) ** 2;
        if (d < best && !this.struck.includes(o)) {
          best = d;
          e = o;
        }
      }
    }
  }
}
