import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Shared by every hard-surface model. Colour comes from the vertices. */
export const solidMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.6,
  metalness: 0.28,
});

export const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

/** Box with bevelled edges, so hard-surface parts catch the light. */
export function chamferBox(w: number, h: number, d: number, bevel = 0.04): THREE.BufferGeometry {
  const c = Math.min(bevel, w * 0.45, h * 0.45, d * 0.45);
  const half = [w / 2, h / 2, d / 2];
  const out: number[] = [];
  // For each corner (sx,sy,sz) there are three points, one on each face.
  const point = (s: number[], face: number) =>
    [0, 1, 2].map((a) => s[a] * (half[a] - (a === face ? 0 : c)));
  const push = (poly: number[][]) => {
    const [a, b, p] = poly;
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(
      new THREE.Vector3(p[0] - a[0], p[1] - a[1], p[2] - a[2]),
    );
    const outward = n.x * a[0] + n.y * a[1] + n.z * a[2] > 0;
    const pts = outward ? poly : [...poly].reverse();
    for (let i = 1; i < pts.length - 1; i++) out.push(...pts[0], ...pts[i], ...pts[i + 1]);
  };
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    for (const s of [-1, 1]) {
      const corner = (su: number, sv: number) => {
        const k = [0, 0, 0];
        k[axis] = s;
        k[u] = su;
        k[v] = sv;
        return point(k, axis);
      };
      push([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]);
      // Edge between the +/-axis face and the +/-u face, running along v.
      for (const su of [-1, 1]) {
        const k = (sv: number) => {
          const q = [0, 0, 0];
          q[axis] = s;
          q[u] = su;
          q[v] = sv;
          return q;
        };
        push([point(k(-1), axis), point(k(1), axis), point(k(1), u), point(k(-1), u)]);
      }
    }
  }
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) push([point([x, y, z], 0), point([x, y, z], 1), point([x, y, z], 2)]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

/** Cylinder lying along Z. `front` is the radius at the -Z end. */
export function tubeZ(front: number, back: number, length: number, segments = 12): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(back, front, length, segments).rotateX(Math.PI / 2);
}

export function tubeY(top: number, bottom: number, height: number, segments = 14): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(top, bottom, height, segments);
}

/** Extrudes a side profile given as [z, y] points across the X axis. */
export function profileX(points: [number, number][], width: number, bevel = 0.05): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
  });
  return g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
}

interface Part {
  geometry: THREE.BufferGeometry;
  glow: boolean;
}

/**
 * Collects coloured parts and merges them, so a detailed component still costs
 * one draw call (two if it has glowing parts).
 */
export class ModelBuilder {
  private parts: Part[] = [];
  private swing: [number, number, number, number] = [0, 0, 0, 0];
  private readonly matrix = new THREE.Matrix4();
  private readonly euler = new THREE.Euler();
  private readonly quat = new THREE.Quaternion();

  /** For animated swarm models: following parts swing around (pivotY, pivotZ). */
  setSwing(pivotY = 0, pivotZ = 0, amplitude = 0, phase = 0): this {
    this.swing = [pivotY, pivotZ, amplitude, phase];
    return this;
  }

  add(
    source: THREE.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    glow = false,
  ): this {
    const g = source.index ? source.toNonIndexed() : source;
    g.deleteAttribute('uv');
    this.quat.setFromEuler(this.euler.set(rx, ry, rz));
    this.matrix.compose(new THREE.Vector3(x, y, z), this.quat, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(this.matrix);

    const count = g.attributes.position.count;
    g.computeBoundingBox();
    const box = g.boundingBox!;
    const height = Math.max(box.max.y - box.min.y, 1e-4);
    const c = new THREE.Color(color);
    const colors = new Float32Array(count * 3);
    const swings = new Float32Array(count * 4);
    const glows = new Float32Array(count).fill(glow ? 1 : 0);
    for (let i = 0; i < count; i++) {
      // Parts get darker toward the bottom, which reads as soft contact shading.
      const shade = glow ? 1 : 0.68 + 0.32 * ((g.attributes.position.getY(i) - box.min.y) / height);
      colors[i * 3] = c.r * shade;
      colors[i * 3 + 1] = c.g * shade;
      colors[i * 3 + 2] = c.b * shade;
      swings.set(this.swing, i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('aSwing', new THREE.BufferAttribute(swings, 4));
    g.setAttribute('aGlow', new THREE.BufferAttribute(glows, 1));
    this.parts.push({ geometry: g, glow });
    if (g !== source) source.dispose();
    return this;
  }

  box(color: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    return this.add(chamferBox(w, h, d, Math.min(w, h, d) * 0.16), color, x, y, z, rx, ry, rz);
  }

  glow(source: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    return this.add(source, color, x, y, z, rx, ry, rz, true);
  }

  /** Builds a Group with a solid mesh and, when needed, a glow mesh. */
  toGroup(glowMat: THREE.Material = glowMaterial, castShadow = true): THREE.Group {
    const group = new THREE.Group();
    for (const glow of [false, true]) {
      const list = this.parts.filter((p) => p.glow === glow).map((p) => p.geometry);
      if (!list.length) continue;
      list.forEach((g) => {
        g.deleteAttribute('aSwing');
        g.deleteAttribute('aGlow');
      });
      const mesh = new THREE.Mesh(mergeGeometries(list), glow ? glowMat : solidMaterial);
      mesh.castShadow = castShadow && !glow;
      mesh.receiveShadow = !glow;
      group.add(mesh);
      list.forEach((g) => g.dispose());
    }
    return group;
  }

  /** One geometry that keeps the swing and glow data, for instanced swarms. */
  toSwarmGeometry(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts.map((p) => p.geometry));
    this.parts.forEach((p) => p.geometry.dispose());
    return merged;
  }

  /** One solid geometry without animation data, for static scenery. */
  toStaticGeometry(): THREE.BufferGeometry {
    const merged = this.toSwarmGeometry();
    merged.deleteAttribute('aSwing');
    merged.deleteAttribute('aGlow');
    return merged;
  }
}

export function disposeGeometries(root: THREE.Object3D): void {
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
  });
}
