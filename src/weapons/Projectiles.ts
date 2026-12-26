import * as THREE from 'three';
import { LIMITS, type WeaponId } from '../game/GameConfig';
import type { Enemy } from '../enemies/Enemy';
import type { EnemyManager } from '../enemies/EnemyManager';
import { ModelBuilder, tubeZ } from '../render/ModelBuilder';
import { clamp, turnToward, yawTo } from '../utils/MathUtils';
import { rand } from '../utils/Random';
import { COLORS, type Effects } from '../world/Effects';

export type ProjectileKind = 'shell' | 'bullet' | 'rocket' | 'mortar';
const KINDS: ProjectileKind[] = ['shell', 'bullet', 'rocket', 'mortar'];

/** Height that shots settle to, about chest height on a grunt. */
const TARGET_HEIGHT = 0.85;

class Projectile {
  kind: ProjectileKind = 'bullet';
  x = 0; y = 0; z = 0;
  yaw = 0;
  pitch = 0;
  speed = 0;
  topSpeed = 0;
  life = 0;
  age = 0;
  damage = 0;
  source: WeaponId | null = 'cannon';
  blast = 0;
  pierce = 0;
  hits: number[] = [];
  target: Enemy | null = null;
  targetGeneration = 0;
  sx = 0; sy = 0; sz = 0;
  tx = 0; tz = 0;
}

/**
 * Everything that travels. One pool, one instanced mesh per kind.
 * Shots pass over scenery on purpose, so a weapon with a target always hits.
 */
export class Projectiles {
  count = 0;
  private readonly items = Array.from({ length: LIMITS.projectiles }, () => new Projectile());
  private readonly meshes = {} as Record<ProjectileKind, THREE.InstancedMesh>;
  private readonly near: Enemy[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(
    scene: THREE.Scene,
    private readonly enemies: EnemyManager,
    private readonly effects: Effects,
  ) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    const bright = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const models: Record<ProjectileKind, [ModelBuilder, THREE.Material]> = {
      shell: [new ModelBuilder().glow(tubeZ(0.03, 0.13, 0.5, 8), 0xffffff, 0, 0, -0.2).glow(tubeZ(0.13, 0.02, 1.3, 8), 0xffa94a, 0, 0, 0.7), bright],
      bullet: [new ModelBuilder().glow(tubeZ(0.02, 0.07, 0.3, 6), 0xffffff, 0, 0, -0.15).glow(tubeZ(0.07, 0.01, 0.9, 6), 0xffc83d, 0, 0, 0.45), bright],
      rocket: [
        new ModelBuilder()
          .add(tubeZ(0.1, 0.1, 0.5, 8), 0xe8e4d4)
          .add(tubeZ(0.01, 0.1, 0.22, 8), 0xe2482f, 0, 0, -0.36)
          .box(0x8a2f22, 0.36, 0.03, 0.16, 0, 0, 0.2)
          .box(0x8a2f22, 0.03, 0.36, 0.16, 0, 0, 0.2),
        material,
      ],
      mortar: [
        new ModelBuilder()
          .add(tubeZ(0.17, 0.2, 0.36, 10), 0x5a6a3a)
          .add(tubeZ(0.03, 0.17, 0.2, 10), 0xd8b04a, 0, 0, -0.28)
          .box(0x3a3f30, 0.4, 0.04, 0.16, 0, 0, 0.26)
          .box(0x3a3f30, 0.04, 0.4, 0.16, 0, 0, 0.26),
        material,
      ],
    };
    for (const kind of KINDS) {
      const [builder, mat] = models[kind];
      const mesh = new THREE.InstancedMesh(builder.toStaticGeometry(), mat, LIMITS.projectiles);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.castShadow = kind === 'mortar';
      this.meshes[kind] = mesh;
      scene.add(mesh);
    }
  }

  clear(): void {
    this.count = 0;
    for (const k of KINDS) this.meshes[k].count = 0;
  }

  private take(kind: ProjectileKind, from: THREE.Vector3, yaw: number, damage: number, blast: number): Projectile | null {
    if (this.count >= LIMITS.projectiles) return null;
    const p = this.items[this.count++];
    p.kind = kind;
    p.source = this.enemies.source;
    p.x = p.sx = from.x;
    p.y = p.sy = from.y;
    p.z = p.sz = from.z;
    p.yaw = yaw;
    p.pitch = 0;
    p.damage = damage;
    p.blast = blast;
    p.pierce = 0;
    p.hits.length = 0;
    p.age = 0;
    p.target = null;
    return p;
  }

  /** Straight shot. `reach` is how far away it is aimed, and sets the drop. */
  fireStraight(kind: 'shell' | 'bullet', from: THREE.Vector3, yaw: number, speed: number, range: number, reach: number, damage: number, blast: number, pierce: number): void {
    const p = this.take(kind, from, yaw, damage, blast);
    if (!p) return;
    p.speed = p.topSpeed = speed;
    p.life = (range + 4) / speed;
    p.pierce = pierce;
    p.pitch = Math.atan2(TARGET_HEIGHT - from.y, Math.max(reach, 2));
  }

  fireRocket(from: THREE.Vector3, yaw: number, topSpeed: number, range: number, damage: number, blast: number, target: Enemy | null): void {
    const p = this.take('rocket', from, yaw, damage, blast);
    if (!p) return;
    p.speed = 9;
    p.topSpeed = topSpeed;
    p.life = (range * 1.5) / topSpeed + 0.4;
    p.target = target;
    p.targetGeneration = target ? target.generation : 0;
  }

  fireMortar(from: THREE.Vector3, tx: number, tz: number, flight: number, damage: number, blast: number): void {
    const p = this.take('mortar', from, yawTo(tx - from.x, tz - from.z), damage, blast);
    if (!p) return;
    p.tx = tx;
    p.tz = tz;
    p.life = flight;
    // Ring that closes on the landing point, so the shot can be read.
    this.effects.ring(tx, tz, blast * 1.9, blast * 0.5, flight, 0.4, COLORS.yellow);
  }

  update(dt: number): void {
    let n = 0;
    while (n < this.count) {
      const p = this.items[n];
      p.age += dt;
      this.enemies.source = p.source;
      const done = p.kind === 'mortar' ? this.moveMortar(p) : this.moveDirect(p, dt);
      if (done) {
        const last = --this.count;
        this.items[n] = this.items[last];
        this.items[last] = p;
      } else n++;
    }
    this.sync();
  }

  private explode(p: Projectile): void {
    this.effects.explosion(p.x, p.z, p.blast);
    this.effects.shake(p.kind === 'mortar' ? 0.22 : 0.07);
    this.enemies.damageArea(p.x, p.z, p.blast, p.damage, p.kind === 'mortar' ? 11 : 6);
  }

  private moveMortar(p: Projectile): boolean {
    const t = Math.min(1, p.age / p.life);
    const lx = p.x;
    const ly = p.y;
    const lz = p.z;
    const apex = 5 + Math.hypot(p.tx - p.sx, p.tz - p.sz) * 0.22;
    p.x = p.sx + (p.tx - p.sx) * t;
    p.z = p.sz + (p.tz - p.sz) * t;
    p.y = p.sy * (1 - t) + 4 * apex * t * (1 - t);
    p.pitch = Math.atan2(p.y - ly, Math.hypot(p.x - lx, p.z - lz) || 0.001);
    this.effects.puff(p.x, p.y, p.z, 0.22, 0.28);
    if (t < 1) return false;
    this.explode(p);
    return true;
  }

  private moveDirect(p: Projectile, dt: number): boolean {
    if (p.kind === 'rocket') {
      p.speed = Math.min(p.topSpeed, p.speed + 46 * dt);
      const t = p.target;
      if (t && t.alive && t.generation === p.targetGeneration)
        p.yaw = turnToward(p.yaw, yawTo(t.x - p.x, t.z - p.z), 4.5 * dt);
      p.pitch = clamp((TARGET_HEIGHT - p.y) * 0.5, -0.5, 0.3);
      const bx = Math.sin(p.yaw) * 0.35;
      const bz = Math.cos(p.yaw) * 0.35;
      this.effects.spark(p.x + bx, p.y, p.z + bz, 0.6, 0.12, COLORS.yellow, COLORS.red);
      this.effects.puff(p.x + bx * 1.6, p.y, p.z + bz * 1.6, 0.2, 0.3);
    }
    const step = p.speed * dt;
    const flat = step * Math.cos(p.pitch);
    const dx = -Math.sin(p.yaw);
    const dz = -Math.cos(p.yaw);
    const ox = p.x;
    const oz = p.z;
    p.x += dx * flat;
    p.z += dz * flat;
    p.y += Math.sin(p.pitch) * step;
    if (p.y < TARGET_HEIGHT && p.pitch < 0) {
      p.y = TARGET_HEIGHT;
      p.pitch = 0;
    }

    // Sweep the whole step, so fast shots cannot skip over a body.
    const pad = p.kind === 'bullet' ? 0.18 : 0.3;
    this.enemies.query(ox + (dx * flat) / 2, oz + (dz * flat) / 2, flat / 2 + pad, this.near);
    while (this.near.length) {
      let best: Enemy | null = null;
      let bestT = Infinity;
      for (const e of this.near) {
        if (!e.alive || p.hits.includes(e.generation)) continue;
        const t = clamp((e.x - ox) * dx + (e.z - oz) * dz, 0, flat);
        const qx = ox + dx * t - e.x;
        const qz = oz + dz * t - e.z;
        const r = e.def.radius + pad;
        if (qx * qx + qz * qz < r * r && t < bestT) {
          best = e;
          bestT = t;
        }
      }
      if (!best) break;
      const hx = ox + dx * bestT;
      const hz = oz + dz * bestT;
      if (p.blast > 0) {
        p.x = hx;
        p.z = hz;
        this.explode(p);
        return true;
      }
      p.hits.push(best.generation);
      this.effects.sparks(hx, p.y, hz, 3, 5);
      this.enemies.damage(best, p.damage, dx, dz, 1.6);
      if (p.pierce-- <= 0) return true;
    }

    if (p.age >= p.life) {
      if (p.blast > 0) this.explode(p);
      return true;
    }
    return false;
  }

  private sync(): void {
    for (const k of KINDS) this.meshes[k].count = 0;
    for (let i = 0; i < this.count; i++) {
      const p = this.items[i];
      const mesh = this.meshes[p.kind];
      this.q.setFromEuler(this.e.set(p.pitch, p.yaw, p.kind === 'rocket' ? p.age * 9 : rand(0, 0.01)));
      mesh.setMatrixAt(mesh.count++, this.m.compose(this.p.set(p.x, p.y, p.z), this.q, this.one));
    }
    for (const k of KINDS) this.meshes[k].instanceMatrix.needsUpdate = true;
  }
}
