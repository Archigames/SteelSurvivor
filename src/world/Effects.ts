import * as THREE from 'three';
import { LIMITS } from '../game/GameConfig';
import { chamferBox, solidMaterial } from '../render/ModelBuilder';
import { rand } from '../utils/Random';
import { TAU } from '../utils/MathUtils';
import { GroundFx } from './GroundFx';
import { ParticleSystem, type RGB } from './Particles';

export const COLORS = {
  white: [1, 1, 0.95],
  yellow: [1, 0.85, 0.42],
  orange: [1, 0.5, 0.12],
  red: [0.75, 0.13, 0.03],
  fire: [0.95, 0.24, 0.03],
  smoke: [0.24, 0.22, 0.2],
  smokeLight: [0.5, 0.47, 0.42],
  dust: [0.6, 0.53, 0.4],
  black: [0.06, 0.05, 0.045],
  tread: [0.2, 0.17, 0.12],
  blue: [0.35, 0.7, 1],
  violet: [0.66, 0.4, 1],
  xp: [0.25, 1, 0.7],
  acid: [0.66, 1, 0.18],
  crimson: [1, 0.2, 0.28],
  gold: [1, 0.78, 0.25],
  danger: [1, 0.16, 0.08],
} as const satisfies Record<string, RGB>;

const MAX_BEAMS = 260;
const MAX_DEBRIS = 220;
const B = 12;
const D = 14;

/** Every short-lived visual. All of it is pooled, with hard caps. */
export class Effects {
  /** 0..1, read by the camera. */
  trauma = 0;
  private readonly fire = new ParticleSystem(LIMITS.particles, true);
  private readonly smoke = new ParticleSystem(700, false);
  private readonly scorch = new GroundFx(160, 'scorch', 0.03, 1);
  private readonly tread = new GroundFx(700, 'tread', 0.025, 0);
  private readonly zones = new GroundFx(48, 'zone', 0.05, 3);
  private readonly lanes = new GroundFx(16, 'lane', 0.055, 3);
  private readonly rings = new GroundFx(80, 'ring', 0.12, 4);

  private readonly beams: THREE.InstancedMesh;
  private readonly beamData = new Float32Array(MAX_BEAMS * B);
  private beamCount = 0;

  private readonly debris: THREE.InstancedMesh;
  private readonly debrisData = new Float32Array(MAX_DEBRIS * D);
  private debrisCount = 0;

  private time = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  private readonly color = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.beams = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
      }),
      MAX_BEAMS,
    );
    this.beams.renderOrder = 7;
    this.debris = new THREE.InstancedMesh(
      chamferBox(1, 1, 1, 0.12),
      new THREE.MeshStandardMaterial({ roughness: solidMaterial.roughness, metalness: 0.2 }),
      MAX_DEBRIS,
    );
    for (const mesh of [this.beams, this.debris]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      // Create the colour buffer now, so the shader is compiled only once.
      mesh.setColorAt(0, this.color);
    }
    scene.add(
      this.tread.mesh, this.scorch.mesh, this.rings.mesh, this.zones.mesh, this.lanes.mesh,
      this.debris, this.smoke.points, this.fire.points, this.beams,
    );
  }

  get activeCount(): number {
    return this.fire.count + this.smoke.count + this.beamCount + this.debrisCount;
  }

  setPointScale(v: number): void {
    this.fire.setScale(v);
    this.smoke.setScale(v);
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  clear(): void {
    this.fire.clear();
    this.smoke.clear();
    this.scorch.clear();
    this.tread.clear();
    this.rings.clear();
    this.zones.clear();
    this.lanes.clear();
    this.beamCount = this.debrisCount = 0;
    this.beams.count = this.debris.count = 0;
    this.trauma = 0;
  }

  update(dt: number): void {
    this.time += dt;
    this.scorch.setTime(this.time);
    this.tread.setTime(this.time);
    this.rings.setTime(this.time);
    this.zones.setTime(this.time);
    this.lanes.setTime(this.time);
    this.fire.update(dt);
    this.smoke.update(dt);
    this.updateBeams(dt);
    this.updateDebris(dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
  }

  /* ------------------------------ emitters ------------------------------ */

  muzzleFlash(x: number, y: number, z: number, dx: number, dz: number, size: number, color: RGB = COLORS.yellow): void {
    this.fire.emit(x, y, z, 0, 0, 0, 0.07, size * 1.7, size * 0.8, COLORS.white, color, 1);
    this.fire.emit(x + dx * size * 0.5, y, z + dz * size * 0.5, dx * 4, 0, dz * 4, 0.1, size * 1.1, size * 0.3, color, COLORS.red, 0.9);
    this.fire.emit(x + dx * size, y, z + dz * size, dx * 7, 0, dz * 7, 0.09, size * 0.7, size * 0.1, color, COLORS.red, 0.8);
  }

  gunSmoke(x: number, y: number, z: number, dx: number, dz: number, amount: number): void {
    for (let i = 0; i < amount; i++) {
      const k = rand(1, 5);
      this.smoke.emit(x, y, z, dx * k + rand(-0.8, 0.8), rand(0.2, 1), dz * k + rand(-0.8, 0.8), rand(0.4, 0.9), 0.35, 1.3, COLORS.smokeLight, COLORS.smokeLight, 0.35, 2.5);
    }
  }

  sparks(x: number, y: number, z: number, count: number, speed: number, color: RGB = COLORS.yellow): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const k = rand(0.3, 1) * speed;
      this.fire.emit(x, y, z, Math.cos(a) * k, rand(0.2, 0.9) * speed, Math.sin(a) * k, rand(0.15, 0.4), 0.26, 0.05, color, COLORS.red, 1, 1.5, 16);
    }
  }

  explosion(x: number, z: number, radius: number, y = 0.7): void {
    this.fire.emit(x, y, z, 0, 0, 0, 0.13, radius * 1.5, radius * 2.4, COLORS.white, COLORS.orange, 0.9);
    const n = Math.round(5 + radius * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const k = rand(0.4, 1) * radius * 3.2;
      this.fire.emit(x, y, z, Math.cos(a) * k, rand(0.5, 3), Math.sin(a) * k, rand(0.2, 0.45), radius * 0.55, radius * 0.2, COLORS.yellow, COLORS.red, 0.75, 5);
    }
    for (let i = 0; i < Math.round(2 + radius * 1.4); i++) {
      const a = Math.random() * TAU;
      const k = rand(0.2, 1) * radius;
      this.smoke.emit(x + Math.cos(a) * k * 0.4, y, z + Math.sin(a) * k * 0.4, Math.cos(a) * k, rand(0.8, 2.2), Math.sin(a) * k, rand(0.5, 1), radius * 0.5, radius * 1.1, COLORS.smoke, COLORS.smokeLight, 0.42, 1.6);
    }
    this.sparks(x, y, z, Math.round(3 + radius * 2), 5 + radius * 1.6);
    this.ring(x, z, radius * 0.6, radius * 2.2, 0.32, 0.75, COLORS.orange);
    this.scorch.add(x, z, Math.random() * TAU, radius * 1.35, radius * 1.35, 7, 0.4, COLORS.black);
  }

  /** Expanding ground ring. Sizes are diameters. */
  ring(x: number, z: number, from: number, to: number, life: number, alpha: number, color: RGB): void {
    this.rings.add(x, z, 0, from, to, life, alpha, color);
  }

  /** Marks a circle that is about to explode. */
  warnCircle(x: number, z: number, radius: number, time: number): void {
    this.zones.add(x, z, 0, radius * 2, radius * 2, time, 0.9, COLORS.danger);
  }

  /** Marks a lane that starts at (x, z) and runs along `yaw`. */
  warnLane(x: number, z: number, yaw: number, width: number, length: number, time: number): void {
    this.lanes.add(x - (Math.sin(yaw) * length) / 2, z - (Math.cos(yaw) * length) / 2, yaw, width, length, time, 0.9, COLORS.danger);
  }

  trackMark(x: number, z: number, yaw: number, width: number): void {
    this.tread.add(x, z, yaw, width, 0.2, 14, 0.42, COLORS.tread);
  }

  dust(x: number, z: number, vx: number, vz: number, size: number, alpha = 0.3): void {
    this.smoke.emit(x, 0.2, z, vx + rand(-0.6, 0.6), rand(0.3, 1), vz + rand(-0.6, 0.6), rand(0.4, 0.8), size, size * 2.4, COLORS.dust, COLORS.dust, alpha, 2);
  }

  puff(x: number, y: number, z: number, size: number, alpha = 0.35, dark = false): void {
    const c = dark ? COLORS.smoke : COLORS.smokeLight;
    this.smoke.emit(x, y, z, rand(-0.3, 0.3), rand(0.4, 1.1), rand(-0.3, 0.3), rand(0.4, 0.8), size, size * 2.6, c, c, alpha, 1);
  }

  spark(x: number, y: number, z: number, size: number, life: number, from: RGB, to: RGB): void {
    this.fire.emit(x, y, z, 0, 0, 0, life, size, size * 0.3, from, to, 0.9);
  }

  flame(x: number, y: number, z: number, dx: number, dz: number, range: number, spread: number): void {
    const a = rand(-spread, spread);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const life = rand(0.32, 0.46);
    const k = (range / life) * rand(0.85, 1.05);
    this.fire.emit(x, y, z, (dx * c - dz * s) * k, -y * 1.1, (dx * s + dz * c) * k, life, 0.45, range * 0.27, COLORS.yellow, COLORS.fire, 0.85);
    if (Math.random() < 0.12) {
      this.smoke.emit(x + dx * range * 0.7, 1, z + dz * range * 0.7, dx * 2, rand(1, 2), dz * 2, rand(0.5, 0.9), 0.8, 2, COLORS.smoke, COLORS.smoke, 0.25, 1);
    }
  }

  burning(x: number, z: number): void {
    this.fire.emit(x + rand(-0.35, 0.35), rand(0.4, 1.2), z + rand(-0.35, 0.35), 0, rand(1.2, 2.4), 0, rand(0.2, 0.4), 0.55, 0.1, COLORS.orange, COLORS.red, 0.7);
  }

  /** Light drawn in toward a point, for charge-ups. */
  gather(x: number, y: number, z: number, radius: number, color: RGB): void {
    const a = Math.random() * TAU;
    const life = 0.22;
    this.fire.emit(x + Math.cos(a) * radius, y + rand(-0.2, 0.5), z + Math.sin(a) * radius, (-Math.cos(a) * radius) / life, 0, (-Math.sin(a) * radius) / life, life, 0.12, 0.3, color, COLORS.white, 0.9);
  }

  breakApart(x: number, z: number, color: number, vx: number, vz: number, scale: number): void {
    this.color.set(color);
    for (let i = 0; i < Math.min(26, 4 + scale * 3); i++) {
      if (this.debrisCount >= MAX_DEBRIS) break;
      const d = this.debrisData;
      const o = this.debrisCount++ * D;
      const a = Math.random() * TAU;
      const k = rand(1, 4.5);
      const tone = i % 3 === 0 ? 0.25 : rand(0.7, 1.1);
      d[o] = x + rand(-0.3, 0.3); d[o + 1] = rand(0.4, 1.2) * scale; d[o + 2] = z + rand(-0.3, 0.3);
      d[o + 3] = Math.cos(a) * k + vx; d[o + 4] = rand(3, 7); d[o + 5] = Math.sin(a) * k + vz;
      d[o + 6] = rand(0, 6); d[o + 7] = rand(-12, 12);
      d[o + 8] = 0; d[o + 9] = rand(0.7, 1.2);
      d[o + 10] = rand(0.16, 0.38) * Math.sqrt(scale);
      d[o + 11] = this.color.r * tone; d[o + 12] = this.color.g * tone; d[o + 13] = this.color.b * tone;
    }
    this.fire.emit(x, 0.8, z, 0, 0, 0, 0.12, 1.6 * scale, 0.6, COLORS.white, COLORS.orange, 0.8);
    this.smoke.emit(x, 0.6, z, vx * 0.3, 1, vz * 0.3, 0.55, 0.7, 1.9 * scale, COLORS.smoke, COLORS.smokeLight, 0.4, 1);
    this.sparks(x, 0.8, z, 4, 5, COLORS.orange);
    this.scorch.add(x, z, Math.random() * TAU, 1.3 * scale, 1.3 * scale, 5, 0.32, COLORS.black);
  }

  beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number, life: number, color: RGB): void {
    if (this.beamCount >= MAX_BEAMS) return;
    const o = this.beamCount++ * B;
    const d = this.beamData;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = az;
    d[o + 3] = bx; d[o + 4] = by; d[o + 5] = bz;
    d[o + 6] = width; d[o + 7] = 0; d[o + 8] = life;
    d[o + 9] = color[0]; d[o + 10] = color[1]; d[o + 11] = color[2];
  }

  /** Jagged electric arc made of short beams. */
  lightning(ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number): void {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(3, Math.min(8, Math.round(len / 1.1)));
    let px = ax;
    let py = ay;
    let pz = az;
    const jag = 0.16 + len * 0.045;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const j = i === n ? 0 : jag;
      const x = ax + (bx - ax) * t + rand(-j, j);
      const y = ay + (by - ay) * t + rand(-j, j) * 0.7;
      const z = az + (bz - az) * t + rand(-j, j);
      this.beam(px, py, pz, x, y, z, width * 2.6, 0.16, [0.1, 0.32, 0.8]);
      this.beam(px, py, pz, x, y, z, width, 0.2, [0.8, 0.95, 1]);
      px = x;
      py = y;
      pz = z;
    }
  }

  private updateBeams(dt: number): void {
    const d = this.beamData;
    let n = 0;
    while (n < this.beamCount) {
      const o = n * B;
      d[o + 7] += dt;
      if (d[o + 7] >= d[o + 8]) {
        const last = --this.beamCount * B;
        if (last !== o) d.copyWithin(o, last, last + B);
        continue;
      }
      const f = 1 - d[o + 7] / d[o + 8];
      this.dir.set(d[o + 3] - d[o], d[o + 4] - d[o + 1], d[o + 5] - d[o + 2]);
      const len = this.dir.length() || 0.001;
      this.q.setFromUnitVectors(this.zAxis, this.dir.divideScalar(len));
      this.v.set((d[o] + d[o + 3]) / 2, (d[o + 1] + d[o + 4]) / 2, (d[o + 2] + d[o + 5]) / 2);
      const w = d[o + 6] * (0.35 + 0.65 * f);
      this.beams.setMatrixAt(n, this.m.compose(this.v, this.q, this.s.set(w, w, len)));
      this.beams.setColorAt(n, this.color.setRGB(d[o + 9] * f, d[o + 10] * f, d[o + 11] * f));
      n++;
    }
    this.beams.count = n;
    this.beams.instanceMatrix.needsUpdate = true;
    this.beams.instanceColor!.needsUpdate = true;
  }

  private updateDebris(dt: number): void {
    const d = this.debrisData;
    let n = 0;
    while (n < this.debrisCount) {
      const o = n * D;
      d[o + 8] += dt;
      if (d[o + 8] >= d[o + 9]) {
        const last = --this.debrisCount * D;
        if (last !== o) d.copyWithin(o, last, last + D);
        continue;
      }
      d[o + 4] -= 20 * dt;
      d[o] += d[o + 3] * dt;
      d[o + 1] += d[o + 4] * dt;
      d[o + 2] += d[o + 5] * dt;
      if (d[o + 1] < 0.1) {
        d[o + 1] = 0.1;
        d[o + 4] *= -0.35;
        d[o + 3] *= 0.6;
        d[o + 5] *= 0.6;
        d[o + 7] *= 0.5;
      }
      d[o + 6] += d[o + 7] * dt;
      const size = d[o + 10] * Math.min(1, (d[o + 9] - d[o + 8]) * 4);
      this.q.setFromEuler(this.e.set(d[o + 6], d[o + 6] * 0.7, 0));
      this.debris.setMatrixAt(n, this.m.compose(this.v.set(d[o], d[o + 1], d[o + 2]), this.q, this.s.set(size, size * 0.6, size * 1.2)));
      this.debris.setColorAt(n, this.color.setRGB(d[o + 11], d[o + 12], d[o + 13]));
      n++;
    }
    this.debris.count = n;
    this.debris.instanceMatrix.needsUpdate = true;
    this.debris.instanceColor!.needsUpdate = true;
  }
}
