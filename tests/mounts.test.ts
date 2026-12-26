import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HARDPOINTS, MAX_RANK, MOUNT_ENVELOPE, MOUNTED_WEAPONS, WEAPONS } from '../src/game/GameConfig';
import { MainCannon } from '../src/weapons/modules/MainCannon';
import { WEAPON_CLASSES } from '../src/weapons/WeaponRegistry';

/** Every vertex as (distance from the turning axis, height above the deck). */
function profile(root: THREE.Object3D): { r: number; y: number }[] {
  root.updateMatrixWorld(true);
  const out: { r: number; y: number }[] = [];
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      out.push({ r: Math.hypot(v.x, v.z), y: v.y });
    }
  });
  return out;
}

const EPS = 1e-3;

describe('weapon mounts', () => {
  it('has a class and three ranks for all six weapons', () => {
    expect(HARDPOINTS).toHaveLength(6);
    expect(Object.keys(WEAPON_CLASSES).sort()).toEqual([...MOUNTED_WEAPONS].sort());
    for (const w of Object.values(WEAPONS)) expect(w.ranks).toHaveLength(MAX_RANK);
  });

  it('keeps neighbouring mounts apart', () => {
    for (let i = 0; i < 6; i++)
      for (let j = i + 1; j < 6; j++) {
        const a = HARDPOINTS[i];
        const b = HARDPOINTS[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.name} and ${b.name}`).toBeGreaterThanOrEqual(MOUNT_ENVELOPE.radius * 2);
      }
  });

  for (const id of MOUNTED_WEAPONS)
    for (let rank = 1; rank <= MAX_RANK; rank++)
      it(`${id} rank ${rank} stays inside its mount when turning`, () => {
        const w = new WEAPON_CLASSES[id](new THREE.Group());
        w.attach(rank, 0, false);
        const pts = profile(w.model.root);
        expect(Math.max(...pts.map((p) => p.r))).toBeLessThanOrEqual(MOUNT_ENVELOPE.radius + EPS);
        expect(Math.max(...pts.map((p) => p.y))).toBeLessThanOrEqual(MOUNT_ENVELOPE.height + EPS);
        expect(Math.min(...pts.map((p) => p.y))).toBeGreaterThanOrEqual(-EPS);
      });

  for (let rank = 1; rank <= MAX_RANK; rank++)
    it(`main cannon rank ${rank} turns above and between the mounts`, () => {
      const c = new MainCannon(new THREE.Group());
      c.attach(rank, 0, false);
      const free = Math.min(...HARDPOINTS.map((h) => Math.hypot(h.x, h.z))) - MOUNT_ENVELOPE.radius;
      const low = profile(c.model.root).filter((p) => p.y < MOUNT_ENVELOPE.height);
      expect(Math.max(...low.map((p) => p.r))).toBeLessThanOrEqual(free + EPS);
    });

  it('changes every model with every rank', () => {
    for (const make of [...Object.values(WEAPON_CLASSES), MainCannon]) {
      const sizes = [1, 2, 3].map((rank) => {
        const w = new make(new THREE.Group());
        w.attach(rank, 0, false);
        return profile(w.model.root).length;
      });
      expect(sizes[1]).toBeGreaterThan(sizes[0]);
      expect(sizes[2]).toBeGreaterThan(sizes[1]);
    }
  });
});
