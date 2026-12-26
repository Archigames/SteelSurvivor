import * as THREE from 'three';
import type { Enemy } from './Enemy';

const MAX = 24;

/** Small bars above elites. They face the fixed camera. */
export class HealthBars {
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly back = new THREE.Color(0x14140f);
  private readonly fill = new THREE.Color(0xf2b632);

  constructor(scene: THREE.Scene, private readonly camera: THREE.Camera) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, transparent: true }),
      MAX * 2,
    );
    this.mesh.setColorAt(0, this.fill);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  sync(enemies: Enemy[], count: number): void {
    let n = 0;
    const q = this.camera.quaternion;
    for (let i = 0; i < count && n < MAX * 2; i++) {
      const e = enemies[i];
      if (!e.alive || e.def.id !== 'elite') continue;
      const ratio = Math.max(0, e.health / e.maxHealth);
      const w = 2.6;
      this.mesh.setMatrixAt(n, this.m.compose(this.p.set(e.x, 4.1, e.z), q, this.s.set(w + 0.16, 0.4, 1)));
      this.mesh.setColorAt(n++, this.back);
      this.mesh.setMatrixAt(n, this.m.compose(this.p.set(e.x - (w * (1 - ratio)) / 2, 4.1, e.z), q, this.s.set(w * ratio, 0.24, 1)));
      this.mesh.setColorAt(n++, this.fill);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
