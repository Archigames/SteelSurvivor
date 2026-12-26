import * as THREE from 'three';
import { LIMITS, PLAYER } from '../game/GameConfig';
import { rand } from '../utils/Random';
import { COLORS, type Effects } from '../world/Effects';

interface Pickup {
  x: number;
  y: number;
  z: number;
  vy: number;
  value: number;
  pull: number;
  spin: number;
}

/** Experience shards. Drawn in one call and pulled in when the tank is near. */
export class Pickups {
  count = 0;
  /** Multiplies how far shards are collected and pulled from. */
  reach = 1;
  private readonly items: Pickup[] = Array.from({ length: LIMITS.pickups }, () => ({
    x: 0, y: 0, z: 0, vy: 0, value: 0, pull: 0, spin: 0,
  }));
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, private readonly effects: Effects, private readonly onCollect: (xp: number) => void) {
    const g = new THREE.OctahedronGeometry(0.3).scale(1, 1.35, 1);
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.MeshStandardMaterial({ color: 0x0fae6c, emissive: 0x00a35c, emissiveIntensity: 0.9, roughness: 0.25, flatShading: true }),
      LIMITS.pickups,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  clear(): void {
    this.count = 0;
    this.mesh.count = 0;
  }

  drop(x: number, z: number, value: number): void {
    if (this.count >= LIMITS.pickups) {
      // Full: fold the value into an existing shard, so no XP is ever lost.
      this.items[Math.floor(Math.random() * this.count)].value += value;
      return;
    }
    const i = this.items[this.count++];
    i.x = x;
    i.y = 0.8;
    i.z = z;
    i.vy = 5;
    i.value = value;
    i.pull = 0;
    i.spin = rand(0, 6);
  }

  update(dt: number, tx: number, tz: number): void {
    let n = 0;
    while (n < this.count) {
      const i = this.items[n];
      const dx = tx - i.x;
      const dz = tz - i.z;
      const d = Math.hypot(dx, dz) || 0.001;
      if (d < PLAYER.pickupRadius) {
        this.effects.spark(i.x, i.y, i.z, 1.1, 0.16, COLORS.white, COLORS.xp);
        this.onCollect(i.value);
        const last = --this.count;
        this.items[n] = this.items[last];
        this.items[last] = i;
        continue;
      }
      if (d < PLAYER.magnetRadius * this.reach || i.pull > 0) {
        // Once pulled it keeps coming, faster than the tank can drive.
        i.pull = Math.min(i.pull + dt * 34, 30);
        i.x += (dx / d) * i.pull * dt;
        i.z += (dz / d) * i.pull * dt;
      }
      i.vy -= 18 * dt;
      i.y += i.vy * dt;
      if (i.y < 0.5) {
        i.y = 0.5;
        i.vy = 0;
      }
      i.spin += dt * 3;
      const k = Math.min(1.7, 1 + (i.value - 1) * 0.08);
      this.q.setFromAxisAngle(this.up, i.spin);
      this.p.set(i.x, i.y + Math.sin(i.spin) * 0.08, i.z);
      this.mesh.setMatrixAt(n, this.m.compose(this.p, this.q, this.s.setScalar(k)));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
