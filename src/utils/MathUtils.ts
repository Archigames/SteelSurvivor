export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Frame-rate independent smoothing. Higher lambda means faster. */
export const damp = (a: number, b: number, lambda: number, dt: number) =>
  b + (a - b) * Math.exp(-lambda * dt);

export function wrapAngle(a: number): number {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

export function turnToward(current: number, target: number, maxStep: number): number {
  return wrapAngle(current + clamp(wrapAngle(target - current), -maxStep, maxStep));
}

export function moveToward(current: number, target: number, maxStep: number): number {
  return current + clamp(target - current, -maxStep, maxStep);
}

/**
 * Heading convention for the whole game: yaw 0 looks along -Z, and
 * forward = (-sin yaw, -cos yaw), which matches Object3D.rotation.y.
 */
export const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
