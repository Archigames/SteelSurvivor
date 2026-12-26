import { PLAYER } from '../game/GameConfig';

/** What enemies know about the tank. */
export interface TankTarget {
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
}

/** Distance from a point to the hull, treating the hull as a box. */
export function distanceToTank(t: TankTarget, x: number, z: number): number {
  const fx = -Math.sin(t.yaw);
  const fz = -Math.cos(t.yaw);
  const dx = x - t.x;
  const dz = z - t.z;
  const side = Math.max(0, Math.abs(dx * -fz + dz * fx) - PLAYER.halfWidth);
  const front = Math.max(0, Math.abs(dx * fx + dz * fz) - PLAYER.halfLength);
  return Math.hypot(side, front);
}
