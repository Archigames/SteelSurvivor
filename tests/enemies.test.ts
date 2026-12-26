import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/game/CollisionWorld';
import { DifficultyDirector } from '../src/game/DifficultyDirector';
import { BOSS, ELITE, ENEMIES, EXPLODER, LIMITS, WAVES, type EnemyId } from '../src/game/GameConfig';
import { EnemyManager } from '../src/enemies/EnemyManager';
import { ENEMY_MODELS } from '../src/enemies/EnemyModels';
import { EnemyShots } from '../src/enemies/EnemyShots';
import { Hazards } from '../src/enemies/Hazards';
import { distanceToTank } from '../src/enemies/TankTarget';
import { Effects } from '../src/world/Effects';

const DT = 1 / 60;

function field() {
  const scene = new THREE.Scene();
  const effects = new Effects(scene);
  const hits: number[] = [];
  const killed: EnemyId[] = [];
  let rage = 0;
  const enemies = new EnemyManager(
    new CollisionWorld(), effects,
    { onDamaged: () => {}, onKilled: (e) => killed.push(e.def.id), onAttack: (n) => hits.push(n), onRage: () => rage++ },
    new EnemyShots(scene, effects), new Hazards(effects),
  );
  const tank = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      enemies.update(DT, tank);
      effects.update(DT);
      each?.();
    }
  };
  return { enemies, tank, hits, killed, run, rage: () => rage };
}

describe('enemy types', () => {
  it('have clearly different models', () => {
    const boxes = (Object.keys(ENEMIES) as EnemyId[]).map((id) => {
      const g = ENEMY_MODELS[id]();
      g.computeBoundingBox();
      const b = g.boundingBox!;
      // Feet on the ground, and the glow and swing data the renderer needs.
      expect(Math.abs(b.min.y), id).toBeLessThan(0.12);
      expect(g.attributes.aSwing && g.attributes.aGlow, id).toBeTruthy();
      return `${(b.max.x - b.min.x).toFixed(1)}x${(b.max.y - b.min.y).toFixed(1)}x${(b.max.z - b.min.z).toFixed(1)}`;
    });
    expect(new Set(boxes).size).toBe(boxes.length);
  });

  it('spitter keeps its distance and hits a tank that stands still', () => {
    const f = field();
    const e = f.enemies.spawn('spitter', 20, 0, 1, 1)!;
    let nearest = Infinity;
    f.run(14, () => (nearest = Math.min(nearest, Math.hypot(e.x, e.z))));
    expect(nearest).toBeGreaterThan(6);
    expect(f.hits.length).toBeGreaterThanOrEqual(2);
  });

  it('exploder warns first, and misses a tank that leaves in time', () => {
    const f = field();
    const e = f.enemies.spawn('exploder', 9, 0, 1, 1)!;
    f.run(6, () => {
      if (e.alive && e.action === 'fuse') f.tank.x -= 10 * DT;
    });
    expect(f.killed).toEqual(['exploder']);
    expect(f.hits).toEqual([]);

    const g = field();
    g.enemies.spawn('exploder', 9, 0, 1, 1);
    g.run(6);
    expect(g.hits).toEqual([EXPLODER.damage]);
  });

  it('exploders set each other off, and the chain ends', () => {
    const f = field();
    f.tank.x = 80;
    for (let i = 0; i < 40; i++) f.enemies.spawn('exploder', -60 + i * 1.5, 0, 1, 0);
    f.enemies.damage(f.enemies.list[0], 999);
    f.run(3);
    expect(f.killed.length).toBe(40);
  });

  it('warden speeds up its allies, and its charge can be dodged', () => {
    const f = field();
    const e = f.enemies.spawn('elite', 13, 0, 1, 1)!;
    const ally = f.enemies.spawn('grunt', 15, 3, 1, 1)!;
    f.run(0.5);
    expect(ally.haste).toBeGreaterThan(0);
    ally.alive = false;
    f.run(6, () => {
      if (e.action === 'windup') f.tank.z += 9 * DT;
      if (e.action === 'move' && e.cooldown > ELITE.chargeCooldown - 0.1) e.alive = false;
    });
    expect(f.hits).not.toContain(ELITE.chargeDamage);
  });
});

describe('boss', () => {
  it('uses all three attacks and gets angry once', () => {
    const f = field();
    const e = f.enemies.spawn('boss', 14, 0, 1, 1)!;
    const seen = new Set<string>();
    f.run(20, () => seen.add(e.action));
    expect([...seen].sort()).toEqual(['barrage', 'move', 'slam', 'volley']);
    expect(f.rage()).toBe(0);
    f.enemies.damage(e, e.maxHealth * (1 - BOSS.rage) + 1);
    f.run(3);
    expect(f.rage()).toBe(1);
  });

  it('is not pushed around, and pushes the tank instead', () => {
    const f = field();
    const e = f.enemies.spawn('boss', 0.5, 4, 1, 1)!;
    f.run(DT);
    expect(Math.hypot(f.enemies.shoveX, f.enemies.shoveZ)).toBeGreaterThan(0.1);
    expect(Math.hypot(e.x - 0.5, e.z - 4)).toBeLessThan(0.2);
  });

  it('always finds a slot, and the field clears when it falls', () => {
    const f = field();
    for (let i = 0; i < LIMITS.maxEnemies; i++) f.enemies.spawn('grunt', (i % 20) * 3 - 30, Math.floor(i / 20) * 3 + 20, 1, 1);
    expect(f.enemies.spawn('boss', 0, 30, 1, 1)).toBeNull();
    f.enemies.makeRoom(0, 0);
    expect(f.enemies.spawn('boss', 0, 30, 1, 1)).not.toBeNull();
    f.enemies.damage(f.enemies.boss!, Infinity);
    expect(f.enemies.boss).toBeNull();
    f.enemies.destroyAll();
    f.run(DT * 2);
    expect(f.enemies.count).toBe(0);
  });
});

describe('waves', () => {
  it('start with grunts only and bring in every type over time', () => {
    const d = new DifficultyDirector();
    const seen = (time: number) => {
      d.update(time);
      return new Set(Array.from({ length: 800 }, () => d.pickEnemy()));
    };
    expect([...seen(0)]).toEqual(['grunt']);
    expect(seen(120).has('brute')).toBe(false);
    expect([...seen(880)].sort()).toEqual(['brute', 'exploder', 'grunt', 'runner', 'spitter']);
    for (let i = 1; i < WAVES.length; i++) expect(WAVES[i].time).toBeGreaterThan(WAVES[i - 1].time);
  });
});

it('measures distance to the hull, not to its centre', () => {
  const t = { x: 0, z: 0, yaw: Math.PI / 2, vx: 0, vz: 0 };
  expect(distanceToTank(t, 2.8, 0)).toBe(0);
  expect(distanceToTank(t, 0, 5.15)).toBeCloseTo(3);
});
