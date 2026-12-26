import type { EnemyDefinition } from '../game/GameConfig';
import { ENEMIES } from '../game/GameConfig';

/** Plain simulation data. Rendering reads it through EnemyRenderer. */
export class Enemy {
  def: EnemyDefinition = ENEMIES.grunt;
  alive = false;
  /** Unique per life across all enemies, so stale references can be detected. */
  generation = 0;
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  /** Knockback velocity, on top of walking. */
  kx = 0;
  kz = 0;
  yaw = 0;
  scale = 1;
  health = 1;
  speed = 1;
  phase = 0;
  flash = 0;
  attackTimer = 0;
  burnTime = 0;
  burnDps = 0;
}
