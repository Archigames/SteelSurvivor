import type { EnemyDefinition } from '../game/GameConfig';
import { ENEMIES } from '../game/GameConfig';

export type EnemyAction = 'move' | 'windup' | 'charge' | 'fuse' | 'volley' | 'slam' | 'barrage';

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
  maxHealth = 1;
  /** Time left with an elite's speed boost. */
  haste = 0;
  /** Behavior state: what it is doing, for how much longer, and where. */
  action: EnemyAction = 'move';
  actionTime = 0;
  cooldown = 0;
  aimX = 0;
  aimZ = 0;
  counter = 0;
  bursts = 0;
  enraged = false;
  /** Warning glow while it prepares an attack, 0 to 1. */
  warn = 0;
}
