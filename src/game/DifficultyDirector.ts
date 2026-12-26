import { BOSS, DIFFICULTY, ENEMIES, WAVES, type DifficultyPoint, type EnemyId } from './GameConfig';
import { lerp } from '../utils/MathUtils';

/** The single source for how hard the run is right now. */
export class DifficultyDirector {
  readonly current: DifficultyPoint = { ...DIFFICULTY[0] };
  /** During the boss fight only a small escort keeps coming. */
  bossFight = false;

  update(time: number): void {
    let i = 0;
    while (i < DIFFICULTY.length - 2 && time >= DIFFICULTY[i + 1].time) i++;
    const a = DIFFICULTY[i];
    const b = DIFFICULTY[i + 1];
    const t = Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time)));
    const c = this.current;
    c.time = time;
    c.spawnPerSecond = lerp(a.spawnPerSecond, b.spawnPerSecond, t);
    c.maxActive = Math.round(lerp(a.maxActive, b.maxActive, t));
    c.health = lerp(a.health, b.health, t);
    c.speed = lerp(a.speed, b.speed, t);
    if (this.bossFight) {
      c.spawnPerSecond = BOSS.escort.spawnPerSecond;
      c.maxActive = BOSS.escort.maxActive;
    }
  }

  /** Picks a pack type from the mix for the current time. */
  pickEnemy(random: () => number = Math.random): EnemyId {
    const time = this.current.time;
    let i = 0;
    while (i < WAVES.length - 2 && time >= WAVES[i + 1].time) i++;
    const a = WAVES[i];
    const b = WAVES[i + 1];
    const t = Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time)));
    const ids = Object.keys(ENEMIES) as EnemyId[];
    const weights = ids.map((id) => lerp(a.mix[id] ?? 0, b.mix[id] ?? 0, t));
    let roll = random() * weights.reduce((n, w) => n + w, 0);
    for (let k = 0; k < ids.length; k++) {
      roll -= weights[k];
      if (roll < 0) return ids[k];
    }
    return 'grunt';
  }
}
