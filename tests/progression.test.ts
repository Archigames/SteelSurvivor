import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  DECK_HEIGHT, HARDPOINTS, MAX_RANK, MOUNT_ENVELOPE, PLAYER, SYNERGIES, VEHICLE_UPGRADE_IDS, WEAPONS, type WeaponId,
} from '../src/game/GameConfig';
import { computeStats, noUpgrades } from '../src/player/TankStats';
import { TankModel } from '../src/player/TankModel';
import { buildUpgradeModel } from '../src/player/UpgradeModels';
import { ExperienceSystem, xpForLevel } from '../src/progression/ExperienceSystem';
import { describe as cardText, rollChoices, type BuildState } from '../src/progression/UpgradeManager';
import { WeaponManager } from '../src/weapons/WeaponManager';

function build(over: Partial<BuildState> & { ranks?: Partial<Record<WeaponId, number>> } = {}): BuildState {
  const ranks: Partial<Record<WeaponId, number>> = { cannon: 1, ...over.ranks };
  const mounted = Object.entries(ranks).filter(([id, r]) => id !== 'cannon' && r).length;
  return { weaponRank: (id) => ranks[id] ?? 0, freeMounts: 6 - mounted, upgrades: noUpgrades(), healthRatio: 1, level: 5, ...over };
}
const key = (c: object) => JSON.stringify(c);
const all = (n: number) => ({ cannon: n, autocannon: n, rockets: n, flamethrower: n, tesla: n, mortar: n, railgun: n });

describe('experience', () => {
  it('queues one choice per level and keeps the rest', () => {
    const x = new ExperienceSystem();
    x.add(xpForLevel(1) + xpForLevel(2) + 3);
    expect([x.level, x.pending, x.progress]).toEqual([3, 2, 3]);
  });

  it('asks for more XP with every level', () => {
    for (let i = 1; i < 40; i++) expect(xpForLevel(i + 1)).toBeGreaterThan(xpForLevel(i));
  });
});

describe('level-up choices', () => {
  it('offers three different choices that all do something', () => {
    for (let i = 0; i < 400; i++) {
      const r = () => Math.floor(Math.random() * 4);
      const ranks = { cannon: 1 + Math.floor(Math.random() * 3), autocannon: r(), rockets: r(), flamethrower: r(), tesla: r(), mortar: r(), railgun: r() };
      const upgrades = noUpgrades();
      for (const id of VEHICLE_UPGRADE_IDS) upgrades[id] = r();
      const s = build({ ranks, upgrades, healthRatio: Math.random() });
      const list = rollChoices(s);
      expect(new Set(list.map((c) => (c.kind === 'repair' ? c.kind : c.id))).size).toBe(list.length);
      for (const c of list) {
        if (c.kind === 'repair') continue;
        expect(c.rank).toBeLessThanOrEqual(MAX_RANK);
        expect(c.rank).toBe((c.kind === 'weapon' ? s.weaponRank(c.id) : upgrades[c.id]) + 1);
      }
    }
  });

  it('always offers a new weapon while a mount is free, and two at first', () => {
    const fresh = (s: BuildState) => rollChoices(s).filter((c) => c.kind === 'weapon' && c.rank === 1).length;
    for (let i = 0; i < 200; i++) {
      expect(fresh(build({ ranks: { ...all(2), railgun: 0 } }))).toBe(1);
      expect(fresh(build({ level: 2 }))).toBeGreaterThanOrEqual(2);
    }
  });

  it('never offers a weapon without a free mount, or repairs at full health', () => {
    for (let i = 0; i < 200; i++) {
      const list = rollChoices(build({ freeMounts: 0 }));
      expect(list.some((c) => c.kind === 'repair' || (c.kind === 'weapon' && c.rank === 1))).toBe(false);
    }
  });

  it('offers nothing once everything is maxed', () => {
    const upgrades = noUpgrades();
    for (const id of VEHICLE_UPGRADE_IDS) upgrades[id] = MAX_RANK;
    expect(rollChoices(build({ ranks: all(3), upgrades }))).toEqual([]);
  });

  it('names the mount a new weapon goes to, and the bonus it gives', () => {
    const s = build({ ranks: { rockets: 1 } });
    expect(cardText({ kind: 'weapon', id: 'tesla', rank: 1 }, s).effect).toContain('front right');
    expect(cardText({ kind: 'vehicle', id: 'targeting', rank: 1 }, s).bonus).toBe('Rocket Pods: +10% blast radius');
    expect(key(cardText({ kind: 'vehicle', id: 'loader', rank: 1 }, s))).not.toContain('Tesla');
  });
});

describe('vehicle upgrades', () => {
  it('change the stat they promise at every rank', () => {
    const base = computeStats(noUpgrades());
    expect(base.maxHealth).toBe(PLAYER.maxHealth);
    for (const id of VEHICLE_UPGRADE_IDS) {
      let last = key(base);
      for (let rank = 1; rank <= MAX_RANK; rank++) {
        const now = key(computeStats({ ...noUpgrades(), [id]: rank }));
        expect(now).not.toBe(last);
        last = now;
      }
    }
    const max = computeStats(Object.fromEntries(VEHICLE_UPGRADE_IDS.map((id) => [id, MAX_RANK])) as ReturnType<typeof noUpgrades>);
    expect(max.dashCooldown).toBeGreaterThan(max.dashDuration);
    expect(max.reload).toBeGreaterThan(0.5);
    expect(max.damageTaken).toBeGreaterThan(0.5);
  });

  it('reach the weapons, including the weapon bonuses', () => {
    for (const y of SYNERGIES) {
      const m = new WeaponManager(new TankModel());
      m.acquire(y.weapon, 0, false);
      const before = m.get(y.weapon)!.stats[y.stat] ?? 0;
      const ranks = { ...noUpgrades(), [y.upgrade]: 2 };
      m.setModifiers({ ranks, player: computeStats(ranks) });
      expect(m.get(y.weapon)!.stats[y.stat]).toBeGreaterThan(before);
      // A weapon mounted later gets them too.
      m.acquire('autocannon', 0, false);
      const s = m.get('autocannon')!.stats;
      const b = WEAPONS.autocannon.ranks[0];
      expect(s.cooldown < b.cooldown || s.range > b.range || y.upgrade === 'engine').toBe(true);
    }
  });

  for (const id of VEHICLE_UPGRADE_IDS)
    it(`${id} parts grow with rank and stay clear of weapons and turret`, () => {
      let last = 0;
      for (let rank = 1; rank <= MAX_RANK; rank++) {
        const g = buildUpgradeModel(id, rank);
        g.updateMatrixWorld(true);
        const v = new THREE.Vector3();
        let count = 0;
        g.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const p = o.geometry.attributes.position;
          count += p.count;
          for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i);
            if (v.y < DECK_HEIGHT + 0.01) continue;
            expect(v.y).toBeLessThan(DECK_HEIGHT + 0.95);
            expect(Math.hypot(v.x, v.z)).toBeGreaterThan(0.9);
            for (const h of HARDPOINTS) expect(Math.hypot(v.x - h.x, v.z - h.z), `${id} at ${h.name}`).toBeGreaterThan(MOUNT_ENVELOPE.radius);
          }
        });
        expect(count).toBeGreaterThan(last);
        last = count;
      }
    });
});
