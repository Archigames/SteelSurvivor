import * as THREE from 'three';
import { ARENA, LIMITS } from '../game/GameConfig';
import { COLORS, type Effects } from '../world/Effects';
import type { RGB } from '../world/Particles';
import { distanceToTank, type TankTarget } from './TankTarget';

export type ShotKind = 'acid' | 'plasma';

interface Shot {
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  life: number;
  damage: number;
  kind: ShotKind;
}

const HEIGHT = 1.1;
const RADIUS = 0.42;
const FLASH: Record<ShotKind, RGB> = { acid: COLORS.acid, plasma: COLORS.crimson };

/** Slow, bright shots that can be driven around. One draw call. */
export class EnemyShots {
  count = 0;
  private readonly items: Shot[] = Array.from({ length: LIMITS.enemyShots }, () => ({
    x: 0, z: 0, y: 0, vx: 0, vz: 0, life: 0, damage: 0, kind: 'acid',
  }));
  private readonly mesh: THREE.InstancedMesh;
  private readonly halo: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly tint: Record<ShotKind, THREE.Color> = { acid: new THREE.Color(0xa8ff2e), plasma: new THREE.Color(0xff3b52) };
  private readonly white = new THREE.Color(0xffffff);

  constructor(scene: THREE.Scene, private readonly effects: Effects) {
    const core = new THREE.IcosahedronGeometry(RADIUS * 0.62, 1);
    const shell = new THREE.IcosahedronGeometry(RADIUS, 2);
    this.mesh = new THREE.InstancedMesh(core, new THREE.MeshBasicMaterial({ toneMapped: false }), LIMITS.enemyShots);
    this.halo = new THREE.InstancedMesh(
      shell,
      new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.72, depthWrite: false }),
      LIMITS.enemyShots,
    );
    for (const mesh of [this.mesh, this.halo]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.setColorAt(0, this.white);
      mesh.renderOrder = mesh === this.halo ? 8 : 7;
      scene.add(mesh);
    }
  }

  clear(): void {
    this.count = this.mesh.count = this.halo.count = 0;
  }

  fire(kind: ShotKind, x: number, y: number, z: number, dx: number, dz: number, speed: number, damage: number): void {
    if (this.count >= LIMITS.enemyShots) return;
    const s = this.items[this.count++];
    s.kind = kind;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = dx * speed;
    s.vz = dz * speed;
    s.damage = damage;
    s.life = 36 / speed;
  }

  update(dt: number, target: TankTarget, events: { onAttack(amount: number, x: number, z: number): void }): void {
    let n = 0;
    while (n < this.count) {
      const s = this.items[n];
      s.life -= dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.y += (HEIGHT - s.y) * Math.min(1, dt * 4);
      const hit = distanceToTank(target, s.x, s.z) < RADIUS;
      if (hit || s.life <= 0 || Math.abs(s.x) > ARENA.halfSize || Math.abs(s.z) > ARENA.halfSize) {
        this.effects.sparks(s.x, s.y, s.z, hit ? 10 : 3, 5, FLASH[s.kind]);
        this.effects.spark(s.x, s.y, s.z, hit ? 2.4 : 1.2, 0.15, COLORS.white, FLASH[s.kind]);
        if (hit) events.onAttack(s.damage, s.x, s.z);
        const last = --this.count;
        this.items[n] = this.items[last];
        this.items[last] = s;
        continue;
      }
      const k = 1 + Math.sin(s.life * 18) * 0.1;
      this.m.makeScale(k, k, k).setPosition(s.x, s.y, s.z);
      this.mesh.setMatrixAt(n, this.m);
      this.halo.setMatrixAt(n, this.m);
      this.mesh.setColorAt(n, this.white);
      this.halo.setColorAt(n, this.tint[s.kind]);
      n++;
    }
    for (const mesh of [this.mesh, this.halo]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}
