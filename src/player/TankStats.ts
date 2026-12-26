import { PLAYER, VEHICLE_UPGRADES, VEHICLE_UPGRADE_IDS, type VehicleUpgradeId } from '../game/GameConfig';

export type UpgradeRanks = Record<VehicleUpgradeId, number>;

/** What the tank can do right now, after vehicle upgrades. */
export interface PlayerStats {
  maxHealth: number;
  /** Multiplies incoming damage. */
  damageTaken: number;
  /** Multiplies top speed and acceleration. */
  engine: number;
  /** Multiplies turning speed and grip. */
  handling: number;
  /** Multiplies pickup and magnet radius. */
  pickup: number;
  /** Multiplies weapon reload times. */
  reload: number;
  /** Multiplies weapon range. */
  range: number;
  dashCooldown: number;
  dashDuration: number;
}

export const noUpgrades = (): UpgradeRanks =>
  Object.fromEntries(VEHICLE_UPGRADE_IDS.map((id) => [id, 0])) as UpgradeRanks;

export function computeStats(ranks: UpgradeRanks): PlayerStats {
  const v = (id: VehicleUpgradeId) => VEHICLE_UPGRADES[id].amount * ranks[id];
  return {
    maxHealth: PLAYER.maxHealth + v('armor'),
    damageTaken: 1 - VEHICLE_UPGRADES.armor.secondary! * ranks.armor,
    engine: 1 + v('engine'),
    handling: 1 + v('tracks'),
    pickup: 1 + v('optics'),
    reload: 1 - v('loader'),
    range: 1 + v('targeting'),
    dashCooldown: PLAYER.dashCooldown - v('booster'),
    dashDuration: PLAYER.dashDuration + VEHICLE_UPGRADES.booster.secondary! * ranks.booster,
  };
}
