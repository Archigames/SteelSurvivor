import * as THREE from 'three';
import type { EnemyId } from '../game/GameConfig';
import { ModelBuilder, tubeY, tubeZ } from '../render/ModelBuilder';

const PLATE = 0xa83a26;
const PLATE_DARK = 0x6f2418;
const FRAME = 0x3a3432;
const BONE = 0xc9b48c;
const EYE = 0xffc23a;

/**
 * Grunt: a hunched scrap-metal scavenger. Big rounded back, low head, long
 * arms with claws. Faces -Z. Limbs swing around the pivots set by setSwing.
 */
function buildGrunt(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  const step = 0.75;
  for (const s of [-1, 1]) {
    // Opposite legs are half a cycle apart, and each arm opposes its leg.
    const legPhase = s < 0 ? 0 : Math.PI;
    b.setSwing(0.62, 0.08, step, legPhase);
    b.box(FRAME, 0.2, 0.42, 0.24, s * 0.23, 0.46, 0.08);
    b.box(PLATE_DARK, 0.24, 0.2, 0.28, s * 0.23, 0.42, 0.02);
    b.box(FRAME, 0.26, 0.14, 0.42, s * 0.23, 0.08, -0.04);
    b.setSwing(1.12, -0.12, step * 0.8, legPhase + Math.PI);
    b.box(PLATE, 0.3, 0.32, 0.36, s * 0.56, 1.1, -0.1);
    b.box(FRAME, 0.15, 0.52, 0.17, s * 0.6, 0.76, -0.2, 0.3);
    b.box(PLATE_DARK, 0.22, 0.24, 0.24, s * 0.6, 0.56, -0.28);
    for (const k of [-1, 0, 1]) b.box(BONE, 0.045, 0.07, 0.26, s * 0.6 + k * 0.075, 0.42, -0.42, -0.35);
  }
  // The torso rocks a little with each step.
  b.setSwing(0.6, 0, 0.07, 0.6);
  b.box(FRAME, 0.5, 0.26, 0.4, 0, 0.66, 0.05);
  b.box(PLATE, 0.8, 0.52, 0.72, 0, 1.0, 0.06, 0.35);
  b.box(PLATE_DARK, 0.62, 0.3, 0.56, 0, 1.3, 0.2, 0.5);
  for (let i = 0; i < 3; i++) b.box(BONE, 0.1, 0.24, 0.1, 0, 1.4 - i * 0.13, 0.22 + i * 0.17, 0.75 + i * 0.25);
  b.add(tubeY(0.07, 0.09, 0.26, 6), FRAME, -0.24, 1.42, 0.3, 0.4).add(tubeY(0.07, 0.09, 0.26, 6), FRAME, 0.24, 1.42, 0.3, 0.4);
  // Low, forward-set head.
  b.setSwing(1.1, -0.2, 0.12, 1.4);
  b.box(PLATE, 0.4, 0.3, 0.38, 0, 1.1, -0.48, 0.1);
  b.box(FRAME, 0.34, 0.12, 0.3, 0, 0.93, -0.52, 0.2);
  b.box(BONE, 0.3, 0.05, 0.05, 0, 0.99, -0.68);
  for (const s of [-1, 1]) b.glow(tubeZ(0.055, 0.055, 0.06, 8), EYE, s * 0.1, 1.13, -0.67);
  b.glow(tubeZ(0.05, 0.05, 0.04, 8), 0xff5a1f, 0, 1.12, 0.5, 0.6);
  return b.toSwarmGeometry();
}

export const ENEMY_MODELS: Record<EnemyId, () => THREE.BufferGeometry> = {
  grunt: buildGrunt,
};
