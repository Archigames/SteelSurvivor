import * as THREE from 'three';
import { DECK_HEIGHT, VEHICLE_UPGRADES, type VehicleUpgradeId } from '../game/GameConfig';
import { ModelBuilder, chamferBox, tubeY, tubeZ } from '../render/ModelBuilder';

const OLIVE = 0x8b9a5a;
const STEEL = 0x5a6064;
const LIGHT = 0x9aa0a0;
const DARK = 0x26292b;
const D = DECK_HEIGHT;

/**
 * Parts that a vehicle upgrade adds to the hull, in hull coordinates. They
 * stay out of the weapon mounts and the turret (see tests/progression.test.ts).
 */
export function buildUpgradeModel(id: VehicleUpgradeId, rank: number): THREE.Group {
  const b = new ModelBuilder();
  const accent = VEHICLE_UPGRADES[id].accent;
  const slope = Math.atan2(D - 0.98, 0.62);
  switch (id) {
    case 'armor':
      // Blocks on the nose, then slabs along both sides.
      for (let i = -2; i <= 2; i++) b.box(i % 2 ? OLIVE : 0x75834a, 0.36, 0.13, 0.42, i * 0.4, 1.27, -2.8, slope);
      for (const s of [-1, 1]) {
        const plates = rank === 1 ? [] : rank === 2 ? [0, 1] : [0, 1, 2, 3];
        for (const i of plates) {
          const z = -1.83 + i * 1.22;
          b.box(OLIVE, 0.14, 0.5, 1.12, s * 2.26, 0.98, z);
          b.box(STEEL, 0.04, 0.1, 0.9, s * 2.345, 1.08, z);
          for (const k of [-0.42, 0.42]) b.box(LIGHT, 0.05, 0.08, 0.08, s * 2.34, 0.84, z + k);
        }
      }
      break;
    case 'engine':
      // Raised exhaust stacks beside the engine deck, one pair of rings per rank.
      for (const s of [-1, 1]) {
        b.add(tubeY(0.11, 0.13, 0.5 + rank * 0.1, 10), STEEL, s * 0.66, D + 0.25 + rank * 0.05, 2.6);
        b.add(tubeY(0.085, 0.085, 0.02, 10), 0x0c0c0c, s * 0.66, D + 0.51 + rank * 0.1, 2.6);
        for (let i = 0; i < rank; i++) b.add(tubeY(0.15, 0.15, 0.05, 12), accent, s * 0.66, D + 0.2 + i * 0.13, 2.6);
        b.box(DARK, 0.18, 0.2, 0.7 + rank * 0.1, s * 0.5, D + 0.1, 1.75);
      }
      for (let i = 0; i < rank; i++) b.glow(chamferBox(0.6, 0.03, 0.05, 0.005), 0xff8a2a, 0, D + 0.15, 1.35 + i * 0.28);
      break;
    case 'tracks': {
      // Guards at the track ends, then a painted rail with more teeth.
      const ends = rank === 1 ? [-1] : [-1, 1];
      for (const s of [-1, 1]) {
        for (const e of ends) {
          b.box(accent, 0.8, 0.09, 0.42, s * 1.75, 1.05, e * 3.0, -e * 0.35);
          b.box(DARK, 0.8, 0.22, 0.05, s * 1.75, 0.94, e * 3.2, -e * 0.2);
        }
        if (rank >= 3) for (let i = 0; i < 9; i++) b.box(i % 2 ? DARK : accent, 0.08, 0.1, 0.5, s * 2.2, 0.72, -2.1 + i * 0.52);
      }
      break;
    }
    case 'optics': {
      // Radar dish on the front deck. It grows, then gains side antennas.
      const r = 0.2 + rank * 0.06;
      b.add(tubeY(0.12, 0.17, 0.16, 10), STEEL, 0, D + 0.15, -1.7);
      b.add(tubeY(r, 0.06, 0.14, 16), LIGHT, 0, D + 0.36, -1.72, -0.7);
      b.add(new THREE.TorusGeometry(r, 0.025, 6, 20).rotateX(Math.PI / 2), accent, 0, D + 0.41, -1.77, -0.7);
      b.glow(new THREE.IcosahedronGeometry(0.055, 0), accent, 0, D + 0.55, -1.88);
      if (rank >= 2) for (const s of [-1, 1]) {
        b.add(tubeY(0.015, 0.025, 0.5, 5), DARK, s * 0.42, D + 0.25, -1.45);
        b.glow(new THREE.IcosahedronGeometry(0.045, 0), accent, s * 0.42, D + 0.52, -1.45);
      }
      if (rank >= 3) b.glow(new THREE.TorusGeometry(0.2, 0.02, 6, 20).rotateX(Math.PI / 2), accent, 0, D + 0.1, -1.7);
      break;
    }
    case 'loader':
      // Shell racks across the engine deck.
      for (let i = 0; i < rank; i++) {
        const z = 1.4 + i * 0.34;
        b.box(0x6b5a38, 0.74, 0.12, 0.26, 0, D + 0.2, z);
        for (let k = 0; k < 4; k++) b.add(tubeZ(0.05, 0.065, 0.24, 8), accent, -0.26 + k * 0.175, D + 0.31, z);
      }
      break;
    case 'targeting':
      // Lens clusters on the front corners of the deck.
      for (const s of rank === 1 ? [1] : [-1, 1]) {
        b.box(STEEL, 0.26, 0.2, 0.26, s * 0.5, D + 0.12, -2.3);
        b.add(tubeZ(0.09, 0.09, 0.08, 12), DARK, s * 0.5, D + 0.13, -2.45);
        b.glow(tubeZ(0.065, 0.065, 0.03, 12), accent, s * 0.5, D + 0.13, -2.5);
      }
      if (rank >= 3) {
        b.box(DARK, 0.7, 0.1, 0.14, 0, D + 0.1, -2.34);
        b.glow(chamferBox(0.6, 0.04, 0.02, 0.005), accent, 0, D + 0.11, -2.42);
      }
      break;
    case 'booster': {
      const xs = [[0], [-0.3, 0.3], [-0.48, 0, 0.48]][rank - 1];
      for (const x of xs) {
        b.add(tubeZ(0.13, 0.13, 0.3, 12), STEEL, x, 0.95, 2.95);
        b.add(tubeZ(0.13, 0.21, 0.24, 12), DARK, x, 0.95, 3.2);
        b.add(new THREE.TorusGeometry(0.2, 0.025, 6, 16), accent, x, 0.95, 3.32);
        b.glow(tubeZ(0.1, 0.1, 0.02, 12), 0xffb060, x, 0.95, 3.26);
      }
      break;
    }
  }
  return b.toGroup();
}

/** Toolbox for the repair card. */
export function buildRepairModel(): THREE.Group {
  const b = new ModelBuilder();
  b.box(0xb8431f, 1.1, 0.5, 0.55, 0, 0.27, 0);
  b.box(0x8e3116, 1.14, 0.1, 0.59, 0, 0.5, 0);
  b.box(DARK, 0.5, 0.06, 0.08, 0, 0.74, 0).box(DARK, 0.06, 0.2, 0.08, -0.24, 0.64, 0).box(DARK, 0.06, 0.2, 0.08, 0.24, 0.64, 0);
  b.box(0xf1ead8, 0.1, 0.32, 0.03, 0, 0.26, 0.285).box(0xf1ead8, 0.32, 0.1, 0.03, 0, 0.26, 0.285);
  b.box(LIGHT, 0.09, 0.06, 1.0, 0.72, 0.05, 0.1, 0, 0.5, 0);
  b.box(LIGHT, 0.24, 0.07, 0.2, 0.96, 0.05, 0.54, 0, 0.5, 0);
  return b.toGroup();
}
