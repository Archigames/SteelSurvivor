import * as THREE from 'three';
import { ARENA, LIMITS } from '../game/GameConfig';
import type { CollisionWorld } from '../game/CollisionWorld';
import type { DifficultyDirector } from '../game/DifficultyDirector';
import { TAU } from '../utils/MathUtils';
import { rand, randInt } from '../utils/Random';
import type { EnemyManager } from './EnemyManager';

const MIN_DISTANCE = 18;
const MAX_DISTANCE = 60;

/** Brings enemies in as small packs, always outside the camera's view. */
export class EnemySpawner {
  /** Test bench: hold the horde at the cap. */
  fillToCap = false;
  enabled = true;
  private budget = 0;
  private readonly probe = new THREE.Vector3();

  constructor(
    private readonly enemies: EnemyManager,
    private readonly director: DifficultyDirector,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly collision: CollisionWorld,
  ) {}

  reset(): void {
    // Start with a pack on the way, so the first seconds are not empty.
    this.budget = 5;
    this.fillToCap = false;
    this.enabled = true;
  }

  update(dt: number, tankX: number, tankZ: number): void {
    if (!this.enabled) return;
    const d = this.director.current;
    if (this.fillToCap) {
      const missing = LIMITS.maxEnemies - this.enemies.count;
      if (missing > 0) this.spawnPack(Math.min(8, missing), tankX, tankZ);
      return;
    }
    this.budget = Math.min(this.budget + d.spawnPerSecond * dt, 14);
    const pack = Math.min(randInt(3, 6), d.maxActive - this.enemies.count);
    if (pack > 0 && this.budget >= pack) {
      this.budget -= pack;
      this.spawnPack(pack, tankX, tankZ);
    }
  }

  spawnPack(size: number, tankX: number, tankZ: number): void {
    const { health, speed } = this.director.current;
    for (let attempt = 0; attempt < 24; attempt++) {
      const a = Math.random() * TAU;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let dist = MIN_DISTANCE;
      while (dist < MAX_DISTANCE && this.onScreen(tankX + dx * dist, tankZ + dz * dist)) dist += 2;
      dist += rand(1, 4);
      const x = tankX + dx * dist;
      const z = tankZ + dz * dist;
      const edge = ARENA.halfSize - 3;
      if (Math.abs(x) > edge || Math.abs(z) > edge) continue;
      for (let i = 0; i < size; i++) {
        // Spread sideways and outward, never back toward the screen.
        const side = rand(-3, 3);
        const out = rand(0, 3);
        const px = x + dx * out - dz * side;
        const pz = z + dz * out + dx * side;
        if (!this.onScreen(px, pz) && this.collision.isFree(px, pz, 0.8))
          this.enemies.spawn('grunt', px, pz, health, speed);
      }
      return;
    }
  }

  private onScreen(x: number, z: number): boolean {
    const p = this.probe.set(x, 0, z).project(this.camera);
    return Math.abs(p.x) < 1.08 && p.y < 1.08 && p.y > -1.25;
  }
}
