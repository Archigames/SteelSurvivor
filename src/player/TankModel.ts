import * as THREE from 'three';
import { DECK_HEIGHT, HARDPOINTS, type VehicleUpgradeId } from '../game/GameConfig';
import { ModelBuilder, chamferBox, disposeGeometries, profileX, solidMaterial, tubeY, tubeZ } from '../render/ModelBuilder';
import { buildUpgradeModel } from './UpgradeModels';

const OLIVE = 0x66743f;
const OLIVE_LIGHT = 0x7d8b4e;
const OLIVE_DARK = 0x465030;
const STEEL = 0x4a4d4c;
const DARK = 0x2a2c2b;
const RUBBER = 0x33322f;

const TRACK = { x: 1.72, radius: 0.43, halfStraight: 2.42, centerY: 0.5, width: 0.72, links: 40 };
const TRACK_LENGTH = 4 * TRACK.halfStraight + 2 * Math.PI * TRACK.radius;

/**
 * Hull, tracks and named mounts. The turret is not built here: it belongs to
 * the main cannon, because its shape changes with the cannon's rank.
 *
 * root (position, heading)
 *   tracks (stay flat on the ground)
 *   chassis (leans slightly under acceleration)
 *     hull, turretMount, hardpoint:* x6
 */
export class TankModel {
  readonly root = new THREE.Group();
  readonly chassis = new THREE.Group();
  readonly turretMount = new THREE.Group();
  readonly hardpoints: THREE.Group[] = [];
  private readonly fittings = new Map<VehicleUpgradeId, THREE.Group>();
  private readonly covers: THREE.Object3D[] = [];

  private readonly links: THREE.InstancedMesh;
  private readonly wheels: THREE.InstancedMesh;
  private readonly travel = [0, 0];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly xAxis = new THREE.Vector3(1, 0, 0);
  private static readonly wheelZ = [-2.42, -1.6, -0.8, 0, 0.8, 1.6, 2.42];

  constructor() {
    this.root.name = 'tank';
    this.chassis.name = 'chassis';
    this.root.add(this.chassis);

    const hull = this.buildHull();
    hull.name = 'hull';
    this.chassis.add(hull);

    this.turretMount.name = 'turret-mount';
    this.turretMount.position.set(0, DECK_HEIGHT, 0);
    this.chassis.add(this.turretMount);

    for (const def of HARDPOINTS) {
      const mount = new THREE.Group();
      mount.name = `hardpoint:${def.name}`;
      mount.position.set(def.x, DECK_HEIGHT, def.z);
      const cover = this.buildCover();
      mount.add(cover);
      this.covers.push(cover);
      this.hardpoints.push(mount);
      this.chassis.add(mount);
    }

    const link = new ModelBuilder()
      .box(RUBBER, TRACK.width, 0.09, 0.27)
      .box(0x55534d, TRACK.width * 0.94, 0.07, 0.09, 0, 0.055, 0)
      .toStaticGeometry();
    this.links = new THREE.InstancedMesh(link, solidMaterial, TRACK.links * 2);
    this.links.name = 'tracks';

    const wheel = new ModelBuilder()
      .add(tubeY(0.34, 0.34, 0.5, 16).rotateZ(Math.PI / 2), 0x3a3c39)
      .add(tubeY(0.24, 0.24, 0.56, 12).rotateZ(Math.PI / 2), OLIVE_DARK);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      wheel.box(STEEL, 0.6, 0.07, 0.07, 0, Math.cos(a) * 0.15, Math.sin(a) * 0.15, -a);
    }
    this.wheels = new THREE.InstancedMesh(
      wheel.toStaticGeometry(),
      solidMaterial,
      TankModel.wheelZ.length * 2,
    );
    this.wheels.name = 'road-wheels';
    for (const mesh of [this.links, this.wheels]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    this.driveTracks(0, 0);
  }

  setOccupied(index: number, occupied: boolean): void {
    this.covers[index].visible = !occupied;
  }

  /** Swaps the visible parts of a vehicle upgrade. Rank 0 removes them. */
  setUpgrade(id: VehicleUpgradeId, rank: number): void {
    const old = this.fittings.get(id);
    if (old) {
      old.removeFromParent();
      disposeGeometries(old);
      this.fittings.delete(id);
    }
    if (rank <= 0) return;
    const parts = buildUpgradeModel(id, rank);
    parts.name = `upgrade:${id}`;
    this.fittings.set(id, parts);
    this.chassis.add(parts);
  }

  /** Advances each track by the distance it covered on the ground. */
  driveTracks(left: number, right: number): void {
    this.travel[0] += left;
    this.travel[1] += right;
    const { x, radius, halfStraight: hs, centerY, links } = TRACK;
    const arc = Math.PI * radius;
    for (let side = 0; side < 2; side++) {
      const sx = side === 0 ? -x : x;
      for (let i = 0; i < links; i++) {
        // Moving forward (-Z), the bottom run travels toward +Z.
        let s = ((i / links) * TRACK_LENGTH + this.travel[side]) % TRACK_LENGTH;
        if (s < 0) s += TRACK_LENGTH;
        let y: number;
        let z: number;
        let angle: number;
        if (s < 2 * hs) {
          y = centerY - radius;
          z = -hs + s;
          angle = Math.PI;
        } else if (s < 2 * hs + arc) {
          const a = (s - 2 * hs) / radius;
          y = centerY - Math.cos(a) * radius;
          z = hs + Math.sin(a) * radius;
          angle = Math.PI - a;
        } else if (s < 4 * hs + arc) {
          y = centerY + radius;
          z = hs - (s - 2 * hs - arc);
          angle = 0;
        } else {
          const a = (s - 4 * hs - arc) / radius;
          y = centerY + Math.cos(a) * radius;
          z = -hs - Math.sin(a) * radius;
          angle = -a;
        }
        this.q.setFromAxisAngle(this.xAxis, angle);
        this.links.setMatrixAt(side * links + i, this.m.compose(this.p.set(sx, y, z), this.q, this.one));
      }
      const n = TankModel.wheelZ.length;
      this.q.setFromAxisAngle(this.xAxis, -this.travel[side] / 0.36);
      for (let i = 0; i < n; i++) {
        this.p.set(sx, centerY - (i === 0 || i === n - 1 ? 0 : 0.06), TankModel.wheelZ[i]);
        this.wheels.setMatrixAt(side * n + i, this.m.compose(this.p, this.q, this.one));
      }
    }
    this.links.instanceMatrix.needsUpdate = true;
    this.wheels.instanceMatrix.needsUpdate = true;
  }

  private buildCover(): THREE.Group {
    const b = new ModelBuilder()
      .add(tubeY(0.44, 0.48, 0.05, 8), STEEL, 0, 0.025, 0)
      .add(tubeY(0.3, 0.3, 0.03, 8), DARK, 0, 0.06, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      b.add(tubeY(0.04, 0.04, 0.05, 6), 0x9a9a90, Math.cos(a) * 0.37, 0.06, Math.sin(a) * 0.37);
    }
    return b.toGroup();
  }

  private buildHull(): THREE.Group {
    const b = new ModelBuilder();
    // Lower tub between the tracks, then the wide upper hull with a sloped nose.
    b.add(profileX([[-2.75, 0.75], [-2.3, 0.32], [2.5, 0.32], [2.8, 0.75], [2.8, 1], [-2.75, 1]], 2.6), OLIVE_DARK);
    b.add(
      profileX([[-3.02, 0.98], [-2.4, DECK_HEIGHT], [2.72, DECK_HEIGHT], [2.95, 1.2], [2.86, 0.98]], 4.34, 0.07),
      OLIVE,
    );
    // Glacis plate, driver's hatch and tow hooks.
    const slope = Math.atan2(DECK_HEIGHT - 0.98, 0.62);
    b.box(OLIVE_LIGHT, 2.0, 0.07, 0.56, 0, 1.21, -2.75, slope);
    b.box(DARK, 0.62, 0.05, 0.12, 0, 1.31, -2.72, slope);
    for (const s of [-1, 1]) {
      b.box(STEEL, 0.16, 0.2, 0.22, s * 0.85, 0.78, -2.86);
      b.box(OLIVE_DARK, 0.3, 0.2, 0.18, s * 1.55, 1.2, -2.82);
      b.glow(tubeZ(0.09, 0.09, 0.05, 10), 0xfff0b8, s * 1.55, 1.2, -2.93);
      b.glow(chamferBox(0.22, 0.08, 0.04, 0.01), 0xff3a22, s * 1.7, 1.12, 2.95);
      // Side skirts: short plates that leave the running gear visible.
      for (let i = 0; i < 4; i++) {
        b.box(i % 2 ? OLIVE_DARK : OLIVE_LIGHT, 0.06, 0.3, 1.16, s * 2.17, 0.92, -1.83 + i * 1.22);
      }
      // Deck edge rails and panel seams.
      b.box(OLIVE_DARK, 0.08, 0.05, 4.7, s * 2.08, DECK_HEIGHT + 0.02, 0.1);
      b.box(OLIVE_DARK, 0.9, 0.02, 0.04, s * 1.5, DECK_HEIGHT + 0.005, -0.86);
      b.box(OLIVE_DARK, 0.9, 0.02, 0.04, s * 1.5, DECK_HEIGHT + 0.005, 0.86);
      // Exhausts at the back.
      b.add(tubeZ(0.12, 0.14, 0.5, 10), STEEL, s * 0.95, 1.18, 3.0);
      b.add(tubeZ(0.09, 0.09, 0.52, 10), 0x141414, s * 0.95, 1.18, 3.01);
    }
    // Front deck: hatch with handle.
    b.add(tubeY(0.3, 0.33, 0.08, 12), OLIVE_LIGHT, 0, DECK_HEIGHT + 0.03, -1.75);
    b.box(STEEL, 0.26, 0.05, 0.05, 0, DECK_HEIGHT + 0.09, -1.75);
    // Engine deck: vents and a stowage box.
    b.box(OLIVE_DARK, 1.2, 0.08, 1.3, 0, DECK_HEIGHT + 0.02, 1.75);
    for (let i = 0; i < 6; i++) b.box(DARK, 1.0, 0.05, 0.1, 0, DECK_HEIGHT + 0.07, 1.27 + i * 0.19, 0.35);
    b.box(0x6b5a3c, 0.9, 0.24, 0.28, 0, DECK_HEIGHT + 0.12, 2.52);
    b.box(0x3d3524, 0.06, 0.26, 0.3, -0.25, DECK_HEIGHT + 0.12, 2.52);
    b.box(0x3d3524, 0.06, 0.26, 0.3, 0.25, DECK_HEIGHT + 0.12, 2.52);
    // Turret ring.
    b.add(tubeY(0.88, 0.9, 0.06, 24), DARK, 0, DECK_HEIGHT + 0.03, 0);
    // Rear plate.
    b.box(OLIVE_DARK, 2.2, 0.36, 0.06, 0, 0.8, 2.83);
    b.box(STEEL, 0.4, 0.14, 0.2, 0, 0.62, 2.9);
    return b.toGroup();
  }
}
