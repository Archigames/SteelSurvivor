import { ARENA } from './GameConfig';

interface Collider {
  x: number;
  z: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
}

const CELL = 8;

/** Static rotated boxes in a coarse grid. Used by the tank and by enemies. */
export class CollisionWorld {
  private readonly cells = new Map<number, Collider[]>();
  /** Result of the last pushOut call. */
  x = 0;
  z = 0;

  private key(cx: number, cz: number): number {
    return (cx + 512) * 1024 + (cz + 512);
  }

  addBox(x: number, z: number, halfX: number, halfZ: number, yaw: number): void {
    const c: Collider = { x, z, hx: halfX, hz: halfZ, cos: Math.cos(yaw), sin: Math.sin(yaw) };
    // Pad by the largest body that queries, so each lookup needs only one cell.
    const reach = Math.hypot(halfX, halfZ) + 3;
    for (let cx = Math.floor((x - reach) / CELL); cx <= Math.floor((x + reach) / CELL); cx++)
      for (let cz = Math.floor((z - reach) / CELL); cz <= Math.floor((z + reach) / CELL); cz++) {
        const k = this.key(cx, cz);
        const list = this.cells.get(k);
        if (list) list.push(c);
        else this.cells.set(k, [c]);
      }
  }

  /** Moves a circle out of any box. Returns true if it touched one. */
  pushOut(x: number, z: number, radius: number): boolean {
    this.x = x;
    this.z = z;
    const list = this.cells.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return false;
    let hit = false;
    for (const c of list) {
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      // World to box space, for a box rotated by yaw around Y.
      const lx = dx * c.cos - dz * c.sin;
      const lz = dx * c.sin + dz * c.cos;
      const nx = Math.max(-c.hx, Math.min(c.hx, lx));
      const nz = Math.max(-c.hz, Math.min(c.hz, lz));
      let ox = lx - nx;
      let oz = lz - nz;
      const d2 = ox * ox + oz * oz;
      if (d2 >= radius * radius) continue;
      let push: number;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        ox /= d;
        oz /= d;
        push = radius - d;
      } else {
        // Centre is inside the box: leave through the nearest side.
        const px = c.hx - Math.abs(lx);
        const pz = c.hz - Math.abs(lz);
        ox = px < pz ? Math.sign(lx) || 1 : 0;
        oz = px < pz ? 0 : Math.sign(lz) || 1;
        push = Math.min(px, pz) + radius;
      }
      this.x += (ox * c.cos + oz * c.sin) * push;
      this.z += (-ox * c.sin + oz * c.cos) * push;
      hit = true;
    }
    return hit;
  }

  /** Keeps a circle inside the arena wall. Uses and updates this.x / this.z. */
  clampToArena(radius: number): boolean {
    const m = ARENA.halfSize - radius;
    const cx = Math.max(-m, Math.min(m, this.x));
    const cz = Math.max(-m, Math.min(m, this.z));
    const hit = cx !== this.x || cz !== this.z;
    this.x = cx;
    this.z = cz;
    return hit;
  }

  isFree(x: number, z: number, radius: number): boolean {
    return !this.pushOut(x, z, radius);
  }
}
