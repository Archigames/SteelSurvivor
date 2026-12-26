import * as THREE from 'three';
import { MAX_RANK, MOUNTED_WEAPONS, VEHICLE_UPGRADE_IDS, type MountedWeaponId, type WeaponId } from '../game/GameConfig';
import { TankModel } from '../player/TankModel';
import { buildRepairModel, buildUpgradeModel } from '../player/UpgradeModels';
import type { Choice } from '../progression/UpgradeManager';
import { disposeGeometries } from '../render/ModelBuilder';
import { MainCannon } from '../weapons/modules/MainCannon';
import { WEAPON_CLASSES } from '../weapons/WeaponRegistry';

const SIZE = 256;

const boundsOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true).getBoundingSphere(new THREE.Sphere());

const keyOf = (c: Choice) => (c.kind === 'repair' ? 'repair' : `${c.id}:${c.rank}`);

/**
 * Pictures of the real models for the upgrade cards. They are rendered once at
 * startup with the game's own renderer, before the first frame is shown.
 */
export class Thumbnails {
  private readonly images = new Map<string, HTMLCanvasElement>();

  constructor(private readonly renderer: THREE.WebGLRenderer, environment: THREE.Texture | null) {
    const scene = new THREE.Scene();
    scene.environment = environment;
    scene.environmentIntensity = 0.6;
    const key = new THREE.DirectionalLight(0xfff0d8, 3.2);
    key.position.set(-3, 5, -4);
    scene.add(key, new THREE.HemisphereLight(0xdfe8f5, 0x6b5a40, 1.6));
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);

    const oldSize = renderer.getSize(new THREE.Vector2());
    const oldRatio = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.setClearColor(0x3a3c32, 1);

    for (const id of [...MOUNTED_WEAPONS, 'cannon'] as WeaponId[])
      for (let rank = 1; rank <= MAX_RANK; rank++) {
        const weapon = id === 'cannon' ? new MainCannon(new THREE.Group()) : new WEAPON_CLASSES[id as MountedWeaponId](new THREE.Group());
        weapon.attach(rank, 0, false);
        this.shoot(`${id}:${rank}`, weapon.model.root, scene, camera);
        weapon.detach();
      }
    // Vehicle parts are shown on the hull, framed around the part itself.
    const tank = new TankModel();
    for (const id of VEHICLE_UPGRADE_IDS)
      for (let rank = 1; rank <= MAX_RANK; rank++) {
        const part = buildUpgradeModel(id, rank);
        const frame = boundsOf(part);
        frame.radius = Math.max(1.15, frame.radius * 0.95);
        disposeGeometries(part);
        tank.setUpgrade(id, rank);
        this.shoot(`${id}:${rank}`, tank.root, scene, camera, frame);
        tank.setUpgrade(id, 0);
      }
    disposeGeometries(tank.root);
    const toolbox = buildRepairModel();
    this.shoot('repair', toolbox, scene, camera);
    disposeGeometries(toolbox);

    renderer.setClearColor(0x000000, 1);
    renderer.setPixelRatio(oldRatio);
    renderer.setSize(oldSize.x, oldSize.y, false);
  }

  get(c: Choice): HTMLCanvasElement {
    return this.images.get(keyOf(c))!;
  }

  private shoot(key: string, model: THREE.Object3D, scene: THREE.Scene, camera: THREE.PerspectiveCamera, sphere = boundsOf(model)): void {
    scene.add(model);
    const d = (sphere.radius * 0.92) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
    // Rear parts are photographed from behind.
    const side = sphere.center.z > 1 ? 1 : -1;
    camera.position.copy(sphere.center).add(new THREE.Vector3(-0.62, 0.55, 0.75 * side).normalize().multiplyScalar(d));
    camera.lookAt(sphere.center);
    this.renderer.render(scene, camera);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    canvas.setAttribute('aria-hidden', 'true');
    // Copied in the same task, while the drawing buffer is still intact.
    canvas.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0);
    this.images.set(key, canvas);
    scene.remove(model);
  }
}
