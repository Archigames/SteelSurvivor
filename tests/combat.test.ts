import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/game/CollisionWorld';
import { MAX_RANK, MOUNTED_WEAPONS, PLAYER, type WeaponId } from '../src/game/GameConfig';
import { EnemyShots } from '../src/enemies/EnemyShots';
import { Hazards } from '../src/enemies/Hazards';
import { EnemyManager } from '../src/enemies/EnemyManager';
import { TankController } from '../src/player/TankController';
import { TankModel } from '../src/player/TankModel';
import { wrapAngle } from '../src/utils/MathUtils';
import { Projectiles } from '../src/weapons/Projectiles';
import { WeaponManager } from '../src/weapons/WeaponManager';
import { Effects } from '../src/world/Effects';

const DT = 1 / 60;
const ALL: WeaponId[] = ['cannon', ...MOUNTED_WEAPONS];

function arena() {
  const scene = new THREE.Scene();
  const collision = new CollisionWorld();
  const effects = new Effects(scene);
  let kills = 0;
  let contacts = 0;
  const enemies = new EnemyManager(collision, effects, { onDamaged: () => {}, onKilled: () => kills++, onAttack: () => contacts++, onRage: () => {} }, new EnemyShots(scene, effects), new Hazards(effects));
  const projectiles = new Projectiles(scene, enemies, effects);
  const model = new TankModel();
  scene.add(model.root);
  const weapons = new WeaponManager(model);
  const tank = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  const step = (only?: WeaponId) => {
    model.root.position.set(tank.x, 0, tank.z);
    model.root.rotation.y = tank.yaw;
    model.root.updateMatrixWorld(true);
    enemies.update(DT, tank);
    const ctx = { enemies, projectiles, effects, hullYaw: tank.yaw, speedRatio: 0 };
    if (only) weapons.get(only)!.update(ctx, DT);
    else weapons.update(ctx, DT);
    projectiles.update(DT);
    effects.update(DT);
  };
  return { scene, enemies, projectiles, weapons, tank, step, model, kills: () => kills, contacts: () => contacts };
}

describe('weapons', () => {
  let a: ReturnType<typeof arena>;
  beforeEach(() => (a = arena()));

  for (const id of ALL)
    for (let rank = 1; rank <= MAX_RANK; rank++)
      it(`${id} rank ${rank} kills on its own while the hull turns`, () => {
        while (a.weapons.rankOf(id) < rank) a.weapons.acquire(id, 0, false);
        for (let i = 0; i < 60 * 25 && a.kills() < 3; i++) {
          while (a.enemies.count < 6) {
            const t = Math.random() * 6.28;
            a.enemies.spawn('grunt', Math.cos(t) * 13, Math.sin(t) * 13, 1, 0.8);
          }
          a.tank.yaw = wrapAngle(a.tank.yaw + DT);
          a.step(id);
        }
        expect(a.kills()).toBeGreaterThanOrEqual(3);
      });

  it('fires every shot from the muzzle, along the barrel', () => {
    for (const id of ALL) while (a.weapons.rankOf(id) < MAX_RANK) a.weapons.acquire(id, 0, false);
    const muzzles: THREE.Object3D[] = [];
    for (const w of [a.weapons.cannon, ...a.weapons.slots]) muzzles.push(...w!.model.muzzles);
    let shots = 0;
    const check = (from: THREE.Vector3, yaw: number, slack: number) => {
      shots++;
      let best = Infinity;
      let owner = muzzles[0];
      const p = new THREE.Vector3();
      for (const m of muzzles) {
        const d = m.getWorldPosition(p).distanceTo(from);
        if (d < best) {
          best = d;
          owner = m;
        }
      }
      expect(best).toBeLessThan(0.02);
      const dir = owner.getWorldDirection(new THREE.Vector3()).negate();
      expect(Math.abs(wrapAngle(Math.atan2(-dir.x, -dir.z) - yaw))).toBeLessThan(slack);
    };
    const straight = a.projectiles.fireStraight.bind(a.projectiles);
    a.projectiles.fireStraight = (kind, from, yaw, ...rest) => {
      check(from, yaw, 0.03);
      straight(kind, from, yaw, ...rest);
    };
    const rocket = a.projectiles.fireRocket.bind(a.projectiles);
    a.projectiles.fireRocket = (from, yaw, ...rest) => {
      check(from, yaw, 0.32); // Volleys fan out on purpose.
      rocket(from, yaw, ...rest);
    };
    for (let i = 0; i < 60 * 8; i++) {
      while (a.enemies.count < 30) {
        const t = Math.random() * 6.28;
        a.enemies.spawn('grunt', Math.cos(t) * 16, Math.sin(t) * 16, 5, 1);
      }
      a.tank.yaw = wrapAngle(a.tank.yaw + DT * 1.5);
      a.step();
    }
    expect(shots).toBeGreaterThan(50);
  });

  it('mounts each weapon once, then only raises its rank', () => {
    for (const id of MOUNTED_WEAPONS) expect(a.weapons.acquire(id, 0, false)).toBe(true);
    expect(a.weapons.slots.every((w, i) => w!.model.root.parent === a.model.hardpoints[i])).toBe(true);
    expect(a.weapons.acquire('tesla', 0)).toBe(true);
    expect(a.weapons.acquire('tesla', 0)).toBe(true);
    expect(a.weapons.acquire('tesla', 0)).toBe(false);
    expect(a.weapons.slots.filter((w) => w!.def.id === 'tesla')).toHaveLength(1);
    a.weapons.reset();
    expect(a.weapons.slots.every((w) => w === null)).toBe(true);
    expect(a.weapons.rankOf('cannon')).toBe(1);
  });
});

describe('enemies', () => {
  it('reach the tank, touch it and never end up inside the hull', () => {
    const a = arena();
    a.weapons.cannon.update = () => {};
    for (let i = 0; i < 60; i++) a.enemies.spawn('grunt', Math.cos(i) * 14, Math.sin(i) * 14, 1, 1);
    for (let i = 0; i < 60 * 8; i++) a.step();
    expect(a.contacts()).toBeGreaterThan(0);
    for (let i = 0; i < a.enemies.count; i++) {
      const e = a.enemies.list[i];
      const inside = Math.abs(e.x) < PLAYER.halfWidth && Math.abs(e.z) < PLAYER.halfLength;
      expect(inside).toBe(false);
    }
  });
});

describe('driving', () => {
  const drive = (mode: 'tank' | 'arcade', forward: number, right: number, seconds: number) => {
    const c = new TankController();
    c.mode = mode;
    const world = new CollisionWorld();
    for (let i = 0; i < seconds * 60; i++) c.update({ forward, right, dash: false }, DT, world);
    return c;
  };

  it('drives forward faster than in reverse', () => {
    expect(drive('tank', 1, 0, 2).speed).toBeCloseTo(PLAYER.maxForwardSpeed);
    expect(drive('tank', -1, 0, 2).speed).toBeCloseTo(-PLAYER.maxReverseSpeed);
  });

  it('turns the hull in tank mode and heads where pressed in arcade mode', () => {
    expect(drive('tank', 0, 1, 0.5).yaw).toBeLessThan(-0.5);
    const c = drive('arcade', -1, 0, 2);
    expect(Math.abs(wrapAngle(c.yaw - Math.PI))).toBeLessThan(0.02);
    expect(c.z).toBeGreaterThan(5);
  });

  it('behaves the same at 30 and 144 frames per second', () => {
    const run = (fps: number) => {
      const c = new TankController();
      const world = new CollisionWorld();
      for (let i = 0; i < 3 * fps; i++) c.update({ forward: 1, right: 0.5, dash: false }, 1 / fps, world);
      return c;
    };
    expect(Math.hypot(run(30).x - run(144).x, run(30).z - run(144).z)).toBeLessThan(1);
  });

  it('stops at the arena wall', () => {
    const c = drive('tank', 1, 0, 30);
    expect(c.atWall).toBe(true);
    expect(Math.abs(c.speed)).toBeLessThan(1);
  });
});
