import { DIFFICULTY, type DifficultyPoint } from './GameConfig';
import { lerp } from '../utils/MathUtils';

/** The single source for how hard the run is right now. */
export class DifficultyDirector {
  readonly current: DifficultyPoint = { ...DIFFICULTY[0] };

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
  }
}
