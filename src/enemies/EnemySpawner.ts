import * as THREE from 'three';
import { ARENA, ENEMIES, LIMITS, type EnemyId } from '../game/GameConfig';
import type { CollisionWorld } from '../game/CollisionWorld';
import type { DifficultyDirector } from '../game/DifficultyDirector';
import { TAU } from '../utils/MathUtils';
import { rand, randInt } from '../utils/Random';
import type { Enemy } from './Enemy';
import type { EnemyManager } from './EnemyManager';

const MIN_DISTANCE = 18;
const MAX_DISTANCE = 60;

/** Brings enemies in as small packs, always outside the camera's view. */
export class EnemySpawner {
  /** Test bench: hold the horde at the cap. */
  fillToCap = false;
  enabled = true;
  private budget = 0;
  private next: EnemyId = 'grunt';
  private nextSize = 4;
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
    this.next = 'grunt';
    this.nextSize = 4;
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
    // Heavy enemies use more of the budget and more of the crowd limit.
    this.budget = Math.min(this.budget + d.spawnPerSecond * dt, 16);
    const def = ENEMIES[this.next];
    const room = d.maxActive - this.enemies.count;
    const size = Math.min(this.nextSize, room);
    if (size <= 0 || this.budget < size * def.cost) return;
    this.budget -= size * def.cost;
    this.spawnPack(size, tankX, tankZ, this.next);
    this.choose();
  }

  /** Decides the next pack now, so its price is known while the budget fills. */
  private choose(): void {
    this.next = this.director.pickEnemy();
    this.nextSize = randInt(Math.ceil(ENEMIES[this.next].pack / 2), ENEMIES[this.next].pack);
  }

  /** Spawns outside the camera's view. Returns the last enemy placed. */
  spawnPack(size: number, tankX: number, tankZ: number, id: EnemyId = this.director.pickEnemy()): Enemy | null {
    let placed: Enemy | null = null;
    const spread = size > 1 ? 3 : 0;
    const { health, speed } = this.director.current;
    for (let attempt = 0; attempt < 60; attempt++) {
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
        const side = rand(-spread, spread);
        const out = rand(0, spread);
        const px = x + dx * out - dz * side;
        const pz = z + dz * out + dx * side;
        if (!this.onScreen(px, pz) && this.collision.isFree(px, pz, ENEMIES[id].radius))
          placed = this.enemies.spawn(id, px, pz, id === 'boss' ? 1 : health, id === 'boss' ? 1 : speed) ?? placed;
      }
      if (placed) return placed;
    }
    return null;
  }

  /** Brings in one important enemy even when the field is full. */
  summon(id: 'elite' | 'boss', tankX: number, tankZ: number): Enemy | null {
    this.enemies.makeRoom(tankX, tankZ);
    return this.spawnPack(1, tankX, tankZ, id);
  }

  private onScreen(x: number, z: number): boolean {
    const p = this.probe.set(x, 0, z).project(this.camera);
    return Math.abs(p.x) < 1.08 && p.y < 1.08 && p.y > -1.25;
  }
}
