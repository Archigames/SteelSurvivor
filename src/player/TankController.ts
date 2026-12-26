import { PLAYER, type SteeringMode } from '../game/GameConfig';
import type { CollisionWorld } from '../game/CollisionWorld';
import { clamp, damp, lerp, moveToward, TAU, wrapAngle, yawTo } from '../utils/MathUtils';
import { computeStats, noUpgrades, type PlayerStats } from './TankStats';

export interface DriveInput {
  forward: number;
  right: number;
  dash: boolean;
}

/** Movement only: no rendering, no health. Positions are world units. */
export class TankController {
  x = 0;
  z = 0;
  yaw = 0;
  /** Speed along the hull. Negative is reverse. */
  speed = 0;
  /** Sideways slide, to the hull's right. */
  slide = 0;
  turnRate = 0;
  vx = 0;
  vz = 0;
  acceleration = 0;
  dashTime = 0;
  dashCooldown = 0;
  mode: SteeringMode = 'tank';
  stats: PlayerStats = computeStats(noUpgrades());
  /** True on frames where the arena wall stopped the tank. */
  atWall = false;
  /** Speed lost to an obstacle this frame, for impact feedback. */
  impact = 0;

  reset(): void {
    this.x = this.z = this.yaw = this.speed = this.slide = this.turnRate = 0;
    this.vx = this.vz = this.acceleration = this.dashTime = this.dashCooldown = this.impact = 0;
    this.atWall = false;
  }

  /** Returns true if a dash started. */
  update(input: DriveInput, dt: number, collision: CollisionWorld): boolean {
    const P = PLAYER;
    const { engine, handling, dashCooldown, dashDuration } = this.stats;
    const maxForward = P.maxForwardSpeed * engine;
    const maxReverse = P.maxReverseSpeed * engine;
    const arcadeTurn = P.arcadeTurnRate * handling;
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    let throttle = input.forward;
    let wantTurn: number;

    if (this.mode === 'arcade') {
      const ix = input.right;
      const iz = -input.forward;
      if (ix || iz) {
        const off = wrapAngle(yawTo(ix, iz) - this.yaw);
        // Proportional near the goal, so the hull settles without wobbling.
        wantTurn = clamp(off * 9, -arcadeTurn, arcadeTurn);
        // Slow down for sharp turns, but always keep rolling.
        throttle = Math.max(0.3, Math.cos(off)) * Math.min(1, Math.hypot(ix, iz));
      } else {
        wantTurn = 0;
        throttle = 0;
      }
    } else {
      const fast = clamp(Math.abs(this.speed) / maxForward, 0, 1);
      wantTurn = -input.right * lerp(P.turnRateSlow, P.turnRateFast, fast) * handling;
    }

    this.turnRate = damp(this.turnRate, wantTurn, P.turnResponse, dt);
    const oldYaw = this.yaw;
    this.yaw = wrapAngle(this.yaw + this.turnRate * dt);

    let started = false;
    if (input.dash && this.dashCooldown <= 0) {
      this.dashCooldown = dashCooldown;
      this.dashTime = dashDuration;
      started = true;
    }

    const before = this.speed;
    if (this.dashTime > 0) {
      this.dashTime -= dt;
      const direction = throttle < 0 ? -1 : 1;
      this.speed = moveToward(this.speed, P.dashSpeed * direction, 170 * dt);
    } else {
      const want = throttle > 0 ? throttle * maxForward : throttle * maxReverse;
      const reversing = want !== 0 && Math.sign(want) !== Math.sign(this.speed) && Math.abs(this.speed) > 0.2;
      const over = Math.abs(this.speed) > maxForward + 0.01;
      const rate = over ? 48 : want === 0 ? P.coasting : reversing ? P.braking : P.acceleration * engine;
      this.speed = moveToward(this.speed, want, rate * dt);
    }
    this.acceleration = dt > 0 ? (this.speed - before) / dt : 0;

    // Turning leaves part of the old momentum pointing sideways: a short drift.
    const turned = wrapAngle(this.yaw - oldYaw);
    this.slide = (this.slide + Math.sin(turned) * this.speed) * Math.exp(-P.grip * handling * dt);

    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    this.vx = fx * this.speed - fz * this.slide;
    this.vz = fz * this.speed + fx * this.slide;
    const nx = this.x + this.vx * dt;
    const nz = this.z + this.vz * dt;
    const hitProp = collision.pushOut(nx, nz, P.bodyRadius);
    this.atWall = collision.clampToArena(P.bodyRadius);
    this.impact = 0;
    if ((hitProp || this.atWall) && dt > 0) {
      // Keep only the speed that survived the contact, so it slides along.
      const rx = (collision.x - this.x) / dt;
      const rz = (collision.z - this.z) / dt;
      const along = rx * fx + rz * fz;
      const kept = Math.abs(along) < Math.abs(this.speed) ? along : this.speed;
      this.impact = Math.abs(this.speed - kept);
      this.speed = Math.sign(kept) === Math.sign(this.speed) ? kept : 0;
      this.slide *= 0.5;
      this.vx = rx;
      this.vz = rz;
    }
    this.x = collision.x;
    this.z = collision.z;
    if (Math.abs(this.yaw) > TAU) this.yaw = wrapAngle(this.yaw);
    return started;
  }
}
