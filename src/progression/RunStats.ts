import type { WeaponId } from '../game/GameConfig';

export class RunStats {
  time = 0;
  kills = 0;
  xp = 0;
  readonly damage = new Map<WeaponId, number>();

  addDamage(source: WeaponId | null, amount: number): void {
    if (source) this.damage.set(source, (this.damage.get(source) ?? 0) + amount);
  }

  reset(): void {
    this.time = this.kills = this.xp = 0;
    this.damage.clear();
  }
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
