import type { Effects } from '../world/Effects';
import { distanceToTank, type TankTarget } from './TankTarget';

interface Hazard {
  x: number;
  z: number;
  radius: number;
  time: number;
  damage: number;
}

/** Marked areas that explode after a delay. The mark fills up as time runs out. */
export class Hazards {
  private readonly list: Hazard[] = [];

  constructor(private readonly effects: Effects) {}

  clear(): void {
    this.list.length = 0;
  }

  add(x: number, z: number, radius: number, delay: number, damage: number): void {
    this.list.push({ x, z, radius, time: delay, damage });
    this.effects.warnCircle(x, z, radius, delay);
  }

  update(dt: number, target: TankTarget, events: { onAttack(amount: number, x: number, z: number): void }): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const h = this.list[i];
      h.time -= dt;
      if (h.time > 0) continue;
      this.list.splice(i, 1);
      this.effects.explosion(h.x, h.z, Math.min(5, h.radius));
      this.effects.shake(0.25);
      if (distanceToTank(target, h.x, h.z) < h.radius) events.onAttack(h.damage, h.x, h.z);
    }
  }
}
