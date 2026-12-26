import type * as THREE from 'three';
import type { MountedWeaponId } from '../game/GameConfig';
import type { Weapon } from './Weapon';
import { Autocannon } from './modules/Autocannon';
import { Flamethrower } from './modules/Flamethrower';
import { Mortar } from './modules/Mortar';
import { Railgun } from './modules/Railgun';
import { RocketPods } from './modules/RocketPods';
import { TeslaCoil } from './modules/TeslaCoil';

export const WEAPON_CLASSES: Record<MountedWeaponId, new (mount: THREE.Object3D) => Weapon> = {
  autocannon: Autocannon,
  rockets: RocketPods,
  flamethrower: Flamethrower,
  tesla: TeslaCoil,
  mortar: Mortar,
  railgun: Railgun,
};
