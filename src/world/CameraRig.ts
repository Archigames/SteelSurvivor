import * as THREE from 'three';
import { CAMERA } from '../game/GameConfig';
import { clamp, damp } from '../utils/MathUtils';

/** Fixed-angle follow camera. It never rotates with the hull. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 4, 260);
  private readonly focus = new THREE.Vector3();
  /** While set, the camera looks here instead of at the tank. */
  spotlight: { x: number; z: number } | null = null;
  private zoom = 1;
  private zoomTarget = 1;
  private time = 0;
  /** 0 is the gameplay view, 1 is the low menu orbit. */
  private menuBlend = 0;
  private orbit = 0.7;
  private readonly menuPos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();

  addZoom(steps: number): void {
    this.zoomTarget = clamp(this.zoomTarget + steps * 0.08, CAMERA.minZoom, CAMERA.maxZoom);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  snap(x: number, z: number): void {
    this.focus.set(x, 0, z);
  }

  update(dt: number, x: number, z: number, vx: number, vz: number, trauma: number, menu: boolean): void {
    this.time += dt;
    const s = this.spotlight;
    const rate = s ? 3.5 : CAMERA.followRate;
    this.focus.x = damp(this.focus.x, s ? s.x : x + vx * CAMERA.lookAhead, rate, dt);
    this.focus.z = damp(this.focus.z, s ? s.z : z + vz * CAMERA.lookAhead, rate, dt);
    this.zoom = damp(this.zoom, this.zoomTarget, 10, dt);
    const pitch = THREE.MathUtils.degToRad(CAMERA.pitchDegrees);
    const d = CAMERA.distance * this.zoom;
    const cam = this.camera;
    cam.position.set(this.focus.x, Math.sin(pitch) * d, this.focus.z + Math.cos(pitch) * d);
    this.look.copy(this.focus);

    this.menuBlend = menu ? 1 : damp(this.menuBlend, 0, 5, dt);
    if (this.menuBlend > 0.001) {
      if (menu) this.orbit += dt * 0.16;
      const e = this.menuBlend * this.menuBlend * (3 - 2 * this.menuBlend);
      // The tank sits right of centre, beside the title.
      const right = Math.min(1, cam.aspect / 1.6) * 3.6;
      this.menuPos.set(x + Math.sin(this.orbit) * 17, 8.5, z + Math.cos(this.orbit) * 17);
      cam.position.lerp(this.menuPos, e);
      this.look.x += (x - Math.cos(this.orbit) * right - this.look.x) * e;
      this.look.z += (z + Math.sin(this.orbit) * right - this.look.z) * e;
      this.look.y = 1.3 * e;
    }
    cam.lookAt(this.look);

    if (trauma > 0) {
      const k = trauma * trauma;
      const t = this.time * 38;
      cam.position.x += Math.sin(t * 1.3) * k * 0.9;
      cam.position.y += Math.sin(t * 1.7 + 2) * k * 0.6;
      cam.position.z += Math.cos(t * 1.1 + 5) * k * 0.9;
    }
    cam.updateMatrixWorld();
  }
}
