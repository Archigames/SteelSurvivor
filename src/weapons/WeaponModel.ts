import * as THREE from 'three';
import { disposeGeometries, glowMaterial, ModelBuilder, tubeY } from '../render/ModelBuilder';

export const STEEL = 0x50565a;
export const STEEL_LIGHT = 0x868c8d;
export const DARK = 0x26292b;
export const OLIVE = 0x5c6a3c;

/**
 * The 3D side of a weapon:
 *
 *   root (sits on the hardpoint)
 *     base (does not turn)
 *     yaw (turns toward the target)
 *       parts that recoil, each with its own muzzles
 */
export class WeaponModel {
  readonly root = new THREE.Group();
  readonly yaw = new THREE.Group();
  readonly recoilParts: THREE.Group[] = [];
  readonly muzzles: THREE.Object3D[] = [];
  /** Own copy of the glow material, so one weapon can pulse alone. */
  readonly glow = glowMaterial.clone();
  private readonly kick: number[] = [];

  constructor(name: string) {
    this.root.name = `weapon:${name}`;
    this.yaw.name = 'yaw';
    this.root.add(this.yaw);
  }

  /** Standard bolted pedestal, so every weapon looks fixed to the deck. */
  pedestal(accent: number, top = 0.18): this {
    const b = new ModelBuilder()
      .add(tubeY(0.5, 0.56, 0.08, 12), STEEL, 0, 0.04, 0)
      .add(tubeY(0.34, 0.42, top - 0.08, 12), DARK, 0, 0.08 + (top - 0.08) / 2, 0)
      .add(tubeY(0.39, 0.39, 0.035, 16), accent, 0, top - 0.02, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.add(tubeY(0.04, 0.04, 0.05, 6), 0xb0b0a4, Math.cos(a) * 0.47, 0.09, Math.sin(a) * 0.47);
    }
    this.root.add(b.toGroup(this.glow));
    return this;
  }

  fixed(b: ModelBuilder): this {
    this.root.add(b.toGroup(this.glow));
    return this;
  }

  turning(b: ModelBuilder): this {
    this.yaw.add(b.toGroup(this.glow));
    return this;
  }

  /**
   * A part that kicks back along its own +Z when fired. Muzzles are given in
   * the part's space. `tilt` raises the barrel (radians).
   */
  barrel(b: ModelBuilder, x: number, y: number, z: number, muzzles: [number, number, number][], tilt = 0): this {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.x = tilt;
    const part = b.toGroup(this.glow);
    holder.add(part);
    this.yaw.add(holder);
    const index = this.recoilParts.push(part) - 1;
    this.kick.push(0);
    for (const m of muzzles) {
      const o = new THREE.Object3D();
      o.name = 'muzzle';
      o.position.set(...m);
      o.userData.part = index;
      part.add(o);
      this.muzzles.push(o);
    }
    return this;
  }

  recoil(muzzle: number, distance: number): void {
    this.kick[this.muzzles[muzzle].userData.part] = distance;
  }

  update(dt: number): void {
    for (let i = 0; i < this.kick.length; i++) {
      this.kick[i] *= Math.exp(-13 * dt);
      this.recoilParts[i].position.z = this.kick[i];
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    disposeGeometries(this.root);
    this.glow.dispose();
  }
}
