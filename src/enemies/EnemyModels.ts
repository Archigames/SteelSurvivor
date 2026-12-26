import * as THREE from 'three';
import type { EnemyId } from '../game/GameConfig';
import { ModelBuilder, tubeY, tubeZ } from '../render/ModelBuilder';

const PLATE = 0xa83a26;
const PLATE_DARK = 0x6f2418;
const FRAME = 0x3a3432;
const BONE = 0xc9b48c;
const EYE = 0xffc23a;
const DARK_STEEL = 0x2b2b2d;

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

/** Runner: thin, leaning far forward, long springy legs and swept-back blades. */
function buildRunner(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  const AMBER = 0xe0a02e;
  const AMBER_DARK = 0x8f5c16;
  for (const s of [-1, 1]) {
    const phase = s < 0 ? 0 : Math.PI;
    b.setSwing(0.8, 0.12, 0.95, phase);
    b.box(AMBER_DARK, 0.13, 0.44, 0.17, s * 0.15, 0.64, 0.02, 0.45);
    b.box(FRAME, 0.09, 0.44, 0.1, s * 0.15, 0.33, 0.06, -0.5);
    b.box(FRAME, 0.12, 0.07, 0.34, s * 0.15, 0.05, -0.1);
    b.setSwing(1.05, -0.2, 0.55, phase + Math.PI);
    b.box(AMBER, 0.13, 0.16, 0.3, s * 0.3, 1.04, -0.12, -0.3);
    b.box(BONE, 0.04, 0.1, 0.78, s * 0.36, 0.98, 0.3, -0.25, s * 0.18, 0);
  }
  b.setSwing(0.8, 0.1, 0.1, 0.5);
  b.box(AMBER, 0.32, 0.26, 0.8, 0, 0.98, -0.12, -0.35);
  b.box(AMBER_DARK, 0.22, 0.12, 0.6, 0, 1.12, -0.05, -0.35);
  b.box(BONE, 0.05, 0.26, 0.4, 0, 1.2, 0.18, -0.6);
  b.box(AMBER, 0.24, 0.2, 0.46, 0, 1.12, -0.66, 0.15);
  b.box(FRAME, 0.16, 0.08, 0.3, 0, 1.0, -0.74, 0.15);
  b.glow(new THREE.BoxGeometry(0.2, 0.05, 0.05), 0xff4a1f, 0, 1.17, -0.89);
  return b.toSwarmGeometry();
}

/** Brute: a slab of blue-grey armour with fists like wrecking balls. */
function buildBrute(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  const SLATE = 0x5d6884;
  const SLATE_DARK = 0x3a4258;
  for (const s of [-1, 1]) {
    const phase = s < 0 ? 0 : Math.PI;
    b.setSwing(0.95, 0.05, 0.42, phase);
    b.box(SLATE_DARK, 0.5, 0.7, 0.55, s * 0.45, 0.6, 0.05);
    b.box(FRAME, 0.58, 0.24, 0.82, s * 0.45, 0.13, -0.06);
    b.setSwing(1.75, -0.1, 0.34, phase + Math.PI);
    b.box(SLATE, 0.78, 0.66, 0.95, s * 1.12, 1.85, 0, 0, 0, s * -0.25);
    b.box(BONE, 0.16, 0.34, 0.16, s * 1.2, 2.25, -0.22, 0, 0, s * -0.25).box(BONE, 0.16, 0.3, 0.16, s * 1.3, 2.18, 0.2, 0, 0, s * -0.25);
    b.box(FRAME, 0.36, 0.7, 0.4, s * 1.2, 1.2, -0.16, 0.25);
    b.box(SLATE_DARK, 0.66, 0.6, 0.7, s * 1.22, 0.75, -0.36);
    for (const k of [-1, 0, 1]) b.box(BONE, 0.13, 0.16, 0.14, s * 1.22 + k * 0.19, 0.76, -0.76);
  }
  b.setSwing(1, 0, 0.05, 0.6);
  b.box(SLATE_DARK, 1.0, 0.5, 0.8, 0, 1.12, 0.06);
  b.box(SLATE, 1.5, 0.95, 1.15, 0, 1.75, 0.06, 0.12);
  b.box(SLATE_DARK, 1.1, 0.3, 0.9, 0, 2.28, 0.2, 0.12);
  for (const s of [-1, 1]) b.add(tubeY(0.13, 0.15, 0.55, 8), FRAME, s * 0.35, 2.5, 0.5, 0.2);
  b.box(0xb5402c, 0.5, 0.42, 0.08, 0, 1.75, -0.56, 0.12);
  b.setSwing(1.8, -0.4, 0.06, 1.2);
  b.box(SLATE, 0.5, 0.4, 0.44, 0, 1.95, -0.7);
  b.box(FRAME, 0.56, 0.16, 0.36, 0, 1.74, -0.76);
  for (const s of [-1, 1]) b.glow(tubeZ(0.06, 0.06, 0.05, 8), 0xff5a2a, s * 0.13, 1.98, -0.93);
  return b.toSwarmGeometry();
}

/** Spitter: violet, four short legs, a glowing acid tank and a long snout. */
function buildSpitter(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  const VIOLET = 0x7a4f9a;
  const VIOLET_DARK = 0x4a2f63;
  const ACID = 0xb4ff3a;
  for (const s of [-1, 1])
    for (const f of [-1, 1]) {
      b.setSwing(0.6, f * 0.3, 0.5, s * f > 0 ? 0 : Math.PI);
      b.box(VIOLET_DARK, 0.36, 0.12, 0.16, s * 0.46, 0.62, f * 0.34, 0, 0, s * 0.4);
      b.box(FRAME, 0.11, 0.56, 0.13, s * 0.64, 0.3, f * 0.4, f * 0.2, 0, s * 0.12);
    }
  b.setSwing(0.6, 0, 0.05, 0.4);
  b.box(VIOLET, 0.66, 0.36, 0.95, 0, 0.74, 0);
  b.box(VIOLET_DARK, 0.5, 0.12, 0.8, 0, 0.95, 0.02);
  // The acid sac is the brightest thing on it, held between two ribs.
  b.glow(new THREE.IcosahedronGeometry(0.36, 1), ACID, 0, 1.22, 0.24);
  for (const s of [-1, 1]) b.box(VIOLET_DARK, 0.07, 0.62, 0.12, s * 0.36, 1.15, 0.24, 0, 0, s * -0.2);
  b.box(VIOLET_DARK, 0.78, 0.07, 0.12, 0, 1.56, 0.24);
  b.setSwing(0.95, -0.3, 0.1, 1.2);
  b.box(VIOLET, 0.42, 0.34, 0.4, 0, 1.0, -0.5);
  b.add(tubeZ(0.13, 0.17, 0.5, 10), FRAME, 0, 1.02, -0.86, 0.12);
  b.glow(tubeZ(0.1, 0.1, 0.03, 10), ACID, 0, 1.05, -1.12, 0.12);
  for (const s of [-1, 1]) b.glow(tubeZ(0.045, 0.045, 0.04, 6), 0xffe26a, s * 0.15, 1.15, -0.71);
  return b.toSwarmGeometry();
}

/** Exploder: a waddling bomb. Dark shell, hot core showing through the seams. */
function buildExploder(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  const SHELL = 0x44424a;
  const HOT = 0xff6a1a;
  for (const s of [-1, 1]) {
    b.setSwing(0.5, 0, 0.7, s < 0 ? 0 : Math.PI);
    b.box(FRAME, 0.18, 0.42, 0.2, s * 0.26, 0.3, 0);
    b.box(FRAME, 0.28, 0.12, 0.44, s * 0.27, 0.07, -0.06);
  }
  b.setSwing(0.5, 0, 0.12, 0.5);
  b.glow(new THREE.IcosahedronGeometry(0.62, 2), HOT, 0, 1.0, 0);
  // Shell plates with gaps between them.
  for (let ring = 0; ring < 3; ring++) {
    const tilt = [-0.72, 0, 0.72][ring];
    const n = ring === 1 ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.3;
      const r = Math.cos(tilt) * 0.62;
      b.box(i % 3 === 0 ? 0xc9962e : SHELL, 0.37, 0.4, 0.14, Math.sin(a) * r, 1.0 + Math.sin(tilt) * 0.62, Math.cos(a) * r, -tilt, a, 0);
    }
  }
  b.add(tubeY(0.16, 0.2, 0.16, 10), FRAME, 0, 1.68, 0);
  b.add(tubeY(0.035, 0.035, 0.3, 6), BONE, 0.05, 1.86, 0, 0, 0, -0.35);
  b.glow(new THREE.IcosahedronGeometry(0.09, 0), 0xffe08a, 0.11, 2.02, 0);
  for (const s of [-1, 1]) b.glow(tubeZ(0.08, 0.08, 0.05, 8), 0xffe08a, s * 0.2, 1.12, -0.69);
  return b.toSwarmGeometry();
}

/** Warden: ivory plate over a dark frame, gold crest, ram shield in front. */
function buildElite(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  const IVORY = 0xd9cfae;
  const GOLD = 0xe2a92c;
  const DARK = 0x2c2a33;
  for (const s of [-1, 1]) {
    const phase = s < 0 ? 0 : Math.PI;
    b.setSwing(1.25, 0.1, 0.5, phase);
    b.box(DARK, 0.42, 0.85, 0.5, s * 0.5, 0.85, 0.1, 0.12);
    b.box(IVORY, 0.5, 0.6, 0.28, s * 0.5, 0.75, -0.22, 0.12);
    b.box(DARK, 0.56, 0.24, 0.95, s * 0.5, 0.13, -0.08);
    b.setSwing(2.2, 0, 0.16, phase + Math.PI);
    b.box(IVORY, 0.72, 0.62, 0.95, s * 1.12, 2.3, 0.05, 0, 0, s * -0.32);
    b.box(GOLD, 0.76, 0.1, 1.0, s * 1.05, 2.05, 0.05, 0, 0, s * -0.32);
    b.box(DARK, 0.32, 0.8, 0.36, s * 1.2, 1.6, -0.3, 0.6);
    // Ram shield halves, held in front.
    b.box(IVORY, 0.8, 1.3, 0.18, s * 0.5, 1.35, -1.18, 0.1, s * -0.35, 0);
    b.box(GOLD, 0.12, 1.36, 0.22, s * 0.14, 1.35, -1.3, 0.1, s * -0.35, 0);
    b.box(BONE, 0.14, 0.14, 0.5, s * 0.62, 1.7, -1.4, 0.1, s * -0.2, 0).box(BONE, 0.14, 0.14, 0.5, s * 0.62, 1.05, -1.45, 0.1, s * -0.2, 0);
  }
  b.setSwing(1.2, 0, 0.05, 0.5);
  b.box(DARK, 0.95, 0.5, 0.75, 0, 1.45, 0.1);
  b.box(IVORY, 1.4, 0.95, 1.05, 0, 2.05, 0.12, 0.1);
  b.glow(tubeZ(0.2, 0.2, 0.06, 12), 0xffc23a, 0, 2.05, -0.46, 0.1);
  // Aura generator on its back.
  b.box(DARK, 0.7, 0.8, 0.4, 0, 2.2, 0.8);
  b.add(new THREE.TorusGeometry(0.62, 0.08, 8, 20), GOLD, 0, 2.75, 0.85);
  b.glow(new THREE.TorusGeometry(0.62, 0.035, 6, 20), 0xffd75a, 0, 2.75, 0.76);
  b.box(IVORY, 0.52, 0.5, 0.52, 0, 2.75, -0.2);
  b.box(GOLD, 0.12, 0.5, 0.75, 0, 3.08, -0.12);
  b.glow(new THREE.BoxGeometry(0.36, 0.08, 0.05), 0xff4a2a, 0, 2.78, -0.47);
  return b.toSwarmGeometry();
}

/** Scrap Titan: a walking foundry on six legs with two guns and a furnace. */
function buildBoss(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  const RED = 0x8c2a1e;
  const RED_DARK = 0x541810;
  const IRON = 0x4a4744;
  const HOT = 0xff5a22;
  // Six legs. Neighbours are half a cycle apart, so three are always planted.
  for (const s of [-1, 1])
    for (const f of [-1, 0, 1]) {
      const z = f * 1.65;
      const out = f === 0 ? 0.35 : 0;
      b.setSwing(2.3, z * 0.8, 0.26, (f + (s > 0 ? 1 : 0)) % 2 === 0 ? 0 : Math.PI);
      b.box(IRON, 1.5, 0.42, 0.55, s * (1.9 + out), 2.55, z, 0, -s * f * 0.4, s * 0.35);
      b.box(RED, 0.9, 0.5, 0.75, s * (2.55 + out), 2.85, z * 1.12, 0, -s * f * 0.4, s * 0.2);
      b.box(IRON, 0.42, 2.4, 0.5, s * (2.95 + out), 1.45, z * 1.2, 0, 0, s * 0.16);
      b.box(RED_DARK, 0.5, 1.1, 0.62, s * (3.0 + out), 1.3, z * 1.2, 0, 0, s * 0.16);
      b.box(DARK_STEEL, 0.95, 0.3, 1.1, s * (3.15 + out), 0.15, z * 1.2);
      for (const k of [-0.3, 0.3]) b.box(BONE, 0.2, 0.2, 0.4, s * (3.15 + out) + k, 0.13, z * 1.2 - 0.66);
    }
  b.setSwing(2.3, 0, 0.025, 0.5);
  // Hull: layered plates around a furnace.
  b.box(IRON, 2.7, 0.8, 4.0, 0, 2.3, 0);
  b.box(RED, 3.3, 1.2, 4.3, 0, 3.05, 0.1);
  b.box(RED_DARK, 2.6, 0.6, 3.4, 0, 3.85, 0.3);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) b.box(i % 2 ? IRON : RED_DARK, 0.2, 0.95, 0.8, s * 1.72, 3.05, -1.35 + i * 0.98);
    for (let i = 0; i < 3; i++) b.box(BONE, 0.2, 0.62, 0.24, s * 1.25, 4.3, -0.7 + i * 0.95, 0, 0, s * -0.4);
  }
  // Open furnace on top, easy to spot from above.
  b.add(tubeY(0.95, 1.1, 0.5, 16), IRON, 0, 4.25, 0.45);
  b.glow(tubeY(0.78, 0.78, 0.06, 16), HOT, 0, 4.5, 0.45);
  for (let i = 0; i < 4; i++) b.box(IRON, 1.7, 0.1, 0.12, 0, 4.56, -0.08 + i * 0.35);
  for (const s of [-1, 1]) {
    b.add(tubeY(0.26, 0.34, 1.6, 10), IRON, s * 0.85, 4.7, 1.75, 0.18);
    b.add(tubeY(0.32, 0.32, 0.18, 10), RED_DARK, s * 0.85, 5.4, 1.88, 0.18);
    b.glow(tubeY(0.2, 0.2, 0.05, 10), HOT, s * 0.85, 5.5, 1.9, 0.18);
  }
  // Head with a row of eyes and a crusher jaw.
  b.setSwing(3, -1.8, 0.05, 1.3);
  b.box(RED, 1.7, 1.0, 1.3, 0, 3.0, -2.6, 0.1);
  b.box(IRON, 1.9, 0.35, 1.1, 0, 3.55, -2.5, 0.1);
  for (let i = 0; i < 5; i++) b.glow(new THREE.IcosahedronGeometry(i === 2 ? 0.2 : 0.12, 1), 0xffd23a, (i - 2) * 0.33, 3.12, -3.25);
  b.box(IRON, 1.5, 0.35, 1.1, 0, 2.35, -2.7, -0.12);
  for (let i = 0; i < 5; i++) b.box(BONE, 0.17, 0.36, 0.17, (i - 2) * 0.3, 2.6, -3.18);
  // Shoulder guns: they glow when a volley is coming.
  for (const s of [-1, 1]) {
    b.setSwing(3.4, -0.8, 0.03, s);
    b.box(IRON, 0.95, 0.95, 1.5, s * 2.05, 3.75, -0.9);
    b.box(RED, 1.05, 0.35, 1.3, s * 2.05, 4.25, -0.85);
    for (const k of [-0.22, 0.22]) {
      b.add(tubeZ(0.2, 0.22, 1.7, 10), DARK_STEEL, s * 2.05 + k, 3.75, -2.2);
      b.glow(tubeZ(0.14, 0.14, 0.05, 10), HOT, s * 2.05 + k, 3.75, -3.06);
    }
  }
  return b.toSwarmGeometry();
}

export const ENEMY_MODELS: Record<EnemyId, () => THREE.BufferGeometry> = {
  grunt: buildGrunt,
  runner: buildRunner,
  brute: buildBrute,
  spitter: buildSpitter,
  exploder: buildExploder,
  elite: buildElite,
  boss: buildBoss,
};
