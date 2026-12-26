import { HARDPOINTS, MAX_RANK, type MountedWeaponId, type WeaponId } from '../game/GameConfig';
import type { TankModel } from '../player/TankModel';
import { MainCannon } from './modules/MainCannon';
import { noModifiers, type Weapon, type WeaponContext, type WeaponModifiers } from './Weapon';
import { WEAPON_CLASSES } from './WeaponRegistry';

/** Owns the main cannon and the six hardpoints. */
export class WeaponManager {
  readonly cannon: MainCannon;
  readonly slots: (Weapon | null)[] = HARDPOINTS.map(() => null);
  /** Increases on every loadout change, so the HUD knows when to redraw. */
  revision = 0;
  private modifiers = noModifiers();

  constructor(private readonly tank: TankModel) {
    this.cannon = new MainCannon(tank.turretMount);
    this.cannon.attach(1, 0, false);
  }

  get(id: WeaponId): Weapon | null {
    if (id === 'cannon') return this.cannon;
    return this.slots.find((w) => w?.def.id === id) ?? null;
  }

  rankOf(id: WeaponId): number {
    return this.get(id)?.rank ?? 0;
  }

  /**
   * Bolts a new weapon to the next free hardpoint, or raises the rank of one
   * already owned. Returns false if nothing could change.
   */
  acquire(id: WeaponId, hullYaw: number, animate = true): boolean {
    const owned = this.get(id);
    if (owned) {
      if (owned.rank >= MAX_RANK) return false;
      owned.setRank(owned.rank + 1, animate);
    } else {
      const slot = this.slots.indexOf(null);
      if (slot < 0) return false;
      const weapon = new WEAPON_CLASSES[id as MountedWeaponId](this.tank.hardpoints[slot]);
      weapon.modifiers = this.modifiers;
      // Stagger first shots so the weapons do not all fire on the same frame.
      weapon.attach(1, hullYaw, animate, slot * 0.13);
      this.slots[slot] = weapon;
      this.tank.setOccupied(slot, true);
    }
    this.revision++;
    return true;
  }

  get freeMounts(): number {
    return this.slots.filter((w) => !w).length;
  }

  setModifiers(m: WeaponModifiers): void {
    this.modifiers = m;
    for (const w of [this.cannon, ...this.slots]) {
      if (!w) continue;
      w.modifiers = m;
      w.refreshStats();
    }
  }

  reset(): void {
    this.slots.forEach((w, i) => {
      w?.detach();
      this.slots[i] = null;
      this.tank.setOccupied(i, false);
    });
    this.cannon.attach(1, 0, false);
    this.revision++;
  }

  update(ctx: WeaponContext, dt: number): void {
    this.cannon.update(ctx, dt);
    for (const w of this.slots) w?.update(ctx, dt);
  }
}
