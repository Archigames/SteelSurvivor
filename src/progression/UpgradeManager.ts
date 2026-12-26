import {
  MAX_RANK, MOUNTED_WEAPONS, OFFERS, REPAIR, SYNERGIES, VEHICLE_UPGRADE_IDS, VEHICLE_UPGRADES, WEAPONS,
  type Rarity, type VehicleUpgradeId, type WeaponId,
} from '../game/GameConfig';
import type { UpgradeRanks } from '../player/TankStats';

export type Choice =
  | { kind: 'weapon'; id: WeaponId; rank: number }
  | { kind: 'vehicle'; id: VehicleUpgradeId; rank: number }
  | { kind: 'repair' };

export interface BuildState {
  weaponRank(id: WeaponId): number;
  freeMounts: number;
  upgrades: UpgradeRanks;
  /** 0 to 1. */
  healthRatio: number;
  level: number;
}

interface Candidate {
  choice: Choice;
  weight: number;
}

const isNewWeapon = (c: Choice) => c.kind === 'weapon' && c.rank === 1;

/** Every choice that would do something for this build. */
export function candidates(s: BuildState): Candidate[] {
  const out: Candidate[] = [];
  for (const id of [...MOUNTED_WEAPONS, 'cannon'] as WeaponId[]) {
    const rank = s.weaponRank(id);
    if (rank >= MAX_RANK || (rank === 0 && s.freeMounts === 0)) continue;
    const base = rank === 0 ? OFFERS.newWeapon : OFFERS.weaponRank;
    out.push({ choice: { kind: 'weapon', id, rank: rank + 1 }, weight: base * OFFERS.rarity[WEAPONS[id].rarity] });
  }
  for (const id of VEHICLE_UPGRADE_IDS) {
    const rank = s.upgrades[id];
    if (rank < MAX_RANK) out.push({ choice: { kind: 'vehicle', id, rank: rank + 1 }, weight: OFFERS.vehicle });
  }
  // Repairs come up more often the worse the damage is, and never at full health.
  if (s.healthRatio < 0.95) out.push({ choice: { kind: 'repair' }, weight: OFFERS.repair * (1 - s.healthRatio) });
  return out;
}

/**
 * Three different choices when the build allows it. At least one new weapon is
 * offered while a mount is free (two on the first level-up), and at most two
 * of the three are vehicle upgrades while weapons can still improve.
 */
export function rollChoices(s: BuildState, random: () => number = Math.random): Choice[] {
  const pool = candidates(s);
  const picked: Choice[] = [];
  const take = (allowed: (c: Choice) => boolean): boolean => {
    const list = pool.filter((c) => allowed(c.choice));
    let roll = random() * list.reduce((n, c) => n + c.weight, 0);
    for (const c of list) {
      roll -= c.weight;
      if (roll > 0 && c !== list[list.length - 1]) continue;
      picked.push(c.choice);
      pool.splice(pool.indexOf(c), 1);
      return true;
    }
    return false;
  };
  take(isNewWeapon);
  if (s.level <= 2) take(isNewWeapon);
  if (!picked.length) take((c) => c.kind === 'weapon');
  while (picked.length < OFFERS.count && take(() => true));
  // Shuffle, so the guaranteed weapon is not always the first card.
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked;
}

/* ------------------------------ card text ------------------------------ */

export interface CardText {
  name: string;
  badge: string;
  rarity: Rarity;
  effect: string;
  /** Extra effect on a weapon the player already owns. */
  bonus: string;
  rank: number;
  accent: number;
}

export function describe(c: Choice, s: BuildState): CardText {
  if (c.kind === 'repair')
    return { name: REPAIR.name, badge: 'Repair', rarity: 'common', effect: REPAIR.effect, bonus: '', rank: 0, accent: REPAIR.accent };
  if (c.kind === 'vehicle') {
    const d = VEHICLE_UPGRADES[c.id];
    const bonus = SYNERGIES.filter((y) => y.upgrade === c.id && s.weaponRank(y.weapon) > 0)
      .map((y) => `${WEAPONS[y.weapon].name}: ${y.text}`)
      .join('. ');
    return {
      name: d.name, badge: c.rank === 1 ? 'Vehicle upgrade' : `Rank ${c.rank - 1} to ${c.rank}`,
      rarity: 'common', effect: d.effect, bonus, rank: c.rank, accent: d.accent,
    };
  }
  const d = WEAPONS[c.id];
  const fresh = c.rank === 1;
  const active = SYNERGIES.filter((y) => fresh && y.weapon === c.id && s.upgrades[y.upgrade] > 0);
  return {
    name: d.name,
    badge: fresh ? 'New weapon' : `Rank ${c.rank - 1} to ${c.rank}`,
    rarity: d.rarity,
    effect: fresh ? `${d.description} Bolts onto the ${nextMount(s)} mount.` : `${d.ranks[c.rank - 1].summary}.`,
    bonus: active.map((y) => `${VEHICLE_UPGRADES[y.upgrade].name}: ${y.text}`).join('. '),
    rank: c.rank,
    accent: d.accent,
  };
}

const MOUNT_NAMES = ['front left', 'front right', 'middle left', 'middle right', 'rear left', 'rear right'];
const nextMount = (s: BuildState) => MOUNT_NAMES[MOUNT_NAMES.length - s.freeMounts] ?? 'next';

