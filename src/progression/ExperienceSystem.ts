import { LEVELS } from '../game/GameConfig';

/** XP needed to go from `level` to the next one. */
export function xpForLevel(level: number): number {
  return Math.round(LEVELS.base + LEVELS.linear * level + LEVELS.quadratic * level * level);
}

/** Turns XP into levels. Levels wait in a queue until the player has chosen. */
export class ExperienceSystem {
  level = 1;
  /** XP gathered toward the next level. */
  progress = 0;
  /** Level-ups that still need a choice. */
  pending = 0;

  get needed(): number {
    return xpForLevel(this.level);
  }

  reset(): void {
    this.level = 1;
    this.progress = this.pending = 0;
  }

  add(xp: number): void {
    this.progress += xp;
    while (this.progress >= this.needed) {
      this.progress -= this.needed;
      this.level++;
      this.pending++;
    }
  }
}
