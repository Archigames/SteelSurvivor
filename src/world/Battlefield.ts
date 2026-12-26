import * as THREE from 'three';
import { ARENA } from '../game/GameConfig';
import type { CollisionWorld } from '../game/CollisionWorld';
import { ModelBuilder, chamferBox, solidMaterial, tubeY, tubeZ } from '../render/ModelBuilder';
import { seededRandom } from '../utils/Random';

type Rng = () => number;

const CONCRETE = 0x8d8a80;
const CONCRETE_DARK = 0x6c6a62;
const RUST = 0x7a4a30;
const RUST_DARK = 0x4c3226;
const CHAR = 0x2f2d2a;

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Tileable packed dirt: blotches, grit, pebbles and a few dry cracks. */
function dirtTexture(rng: Rng): THREE.Texture {
  return canvasTexture(1024, (g, s) => {
    g.fillStyle = '#8f8267';
    g.fillRect(0, 0, s, s);
    // Draw near the edges nine times so the tile wraps without a seam.
    const wrapped = (x: number, y: number, draw: () => void) => {
      for (const ox of [-s, 0, s])
        for (const oy of [-s, 0, s]) {
          if (x + ox < -160 || x + ox > s + 160 || y + oy < -160 || y + oy > s + 160) continue;
          g.save();
          g.translate(x + ox, y + oy);
          draw();
          g.restore();
        }
    };
    const blots = ['120,104,78', '158,144,116', '104,96,72', '134,122,86'];
    for (let i = 0; i < 150; i++) {
      const r = 30 + rng() * 120;
      const c = blots[Math.floor(rng() * blots.length)];
      wrapped(rng() * s, rng() * s, () => {
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, `rgba(${c},0.32)`);
        grad.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = grad;
        g.fillRect(-r, -r, r * 2, r * 2);
      });
    }
    for (let i = 0; i < 26000; i++) {
      const v = rng();
      g.fillStyle = v < 0.5 ? `rgba(60,50,36,${0.08 + rng() * 0.2})` : `rgba(205,192,160,${0.06 + rng() * 0.16})`;
      const d = 1 + rng() * 2;
      g.fillRect(rng() * s, rng() * s, d, d);
    }
    for (let i = 0; i < 240; i++) {
      const r = 2 + rng() * 5;
      const tone = 105 + rng() * 60;
      const a = rng() * 3;
      wrapped(rng() * s, rng() * s, () => {
        g.fillStyle = 'rgba(40,34,24,0.4)';
        g.beginPath();
        g.ellipse(1.5, 2, r, r * 0.7, a, 0, 7);
        g.fill();
        g.fillStyle = `rgb(${tone + 8},${tone},${tone - 18})`;
        g.beginPath();
        g.ellipse(0, 0, r, r * 0.7, a, 0, 7);
        g.fill();
      });
    }
    for (let i = 0; i < 16; i++) {
      const pts: [number, number][] = [[0, 0]];
      let a = rng() * 7;
      for (let k = 0; k < 9; k++) {
        a += (rng() - 0.5) * 1.3;
        const l = pts[pts.length - 1];
        pts.push([l[0] + Math.cos(a) * 14, l[1] + Math.sin(a) * 14]);
      }
      wrapped(rng() * s, rng() * s, () => {
        g.strokeStyle = 'rgba(56,46,32,0.42)';
        g.lineWidth = 1.6;
        g.beginPath();
        pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      });
    }
  });
}

function slabTexture(rng: Rng, base: string, markings: (g: CanvasRenderingContext2D, s: number) => void) {
  return canvasTexture(1024, (g, s) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      const r = 40 + rng() * 150;
      const x = rng() * s;
      const y = rng() * s;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const dark = rng() < 0.6;
      grad.addColorStop(0, dark ? 'rgba(40,38,34,0.16)' : 'rgba(200,195,180,0.1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 14000; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(20,20,18,0.16)' : 'rgba(225,220,205,0.1)';
      g.fillRect(rng() * s, rng() * s, 2, 2);
    }
    markings(g, s);
    g.lineCap = 'round';
    for (let i = 0; i < 20; i++) {
      let x = rng() * s;
      let y = rng() * s;
      let a = rng() * 7;
      g.strokeStyle = 'rgba(28,26,22,0.6)';
      g.lineWidth = 1 + rng() * 2.2;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 14; k++) {
        a += (rng() - 0.5) * 1.2;
        x += Math.cos(a) * 18;
        y += Math.sin(a) * 18;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // Worn paint: scratch dirt back over the markings.
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(112,102,82,${0.15 + rng() * 0.35})`;
      g.beginPath();
      g.ellipse(rng() * s, rng() * s, 2 + rng() * 9, 1 + rng() * 5, rng() * 3, 0, 7);
      g.fill();
    }
  });
}

/* ------------------------------ props ------------------------------ */

interface Prop {
  build: (b: ModelBuilder, rng: Rng) => void;
  /** Half extents of the blocking box, or null for scenery you can drive over. */
  solid: [number, number] | null;
  /** Clear space needed around it. */
  space: number;
  count: number;
}

const container = (color: number, dark: number): Prop['build'] => (b) => {
  b.box(color, 2.5, 2.4, 6.2, 0, 1.25, 0);
  for (let i = 0; i < 14; i++) {
    const z = -2.75 + i * 0.423;
    b.box(dark, 2.62, 2.0, 0.14, 0, 1.25, z);
    b.box(dark, 2.2, 0.06, 0.16, 0, 2.46, z);
  }
  for (const x of [-1.2, 1.2])
    for (const z of [-3.05, 3.05]) b.box(CHAR, 0.22, 2.5, 0.22, x, 1.25, z);
  b.box(CHAR, 0.07, 2.1, 0.08, 0.1, 1.25, 3.14).box(CHAR, 0.07, 2.1, 0.08, -0.1, 1.25, 3.14);
};

const PROPS: Prop[] = [
  { solid: [1.35, 3.2], space: 5, count: 7, build: container(0x5b6f72, 0x4b5d60) },
  { solid: [1.35, 3.2], space: 5, count: 7, build: container(0x8a5a37, 0x744a2d) },
  {
    // Burnt-out tank with its turret knocked loose.
    solid: [1.9, 2.8],
    space: 5,
    count: 7,
    build: (b, rng) => {
      b.box(RUST_DARK, 2.3, 0.7, 5, 0, 0.75, 0, 0.03, 0, 0.05);
      b.box(RUST, 3.5, 0.35, 4.6, 0, 1.15, 0.1, 0.03, 0, 0.05);
      for (const s of [-1, 1]) b.box(CHAR, 0.6, 0.75, 5.2, s * 1.45, 0.4, 0);
      const a = rng() * 6;
      b.add(tubeY(0.8, 1.1, 0.6, 8), RUST, 0.5, 1.55, 0.7, 0.2, a, 0.22);
      b.add(tubeZ(0.13, 0.15, 2.8, 8), CHAR, 0.5 - Math.sin(a) * 1.8, 1.4, 0.7 - Math.cos(a) * 1.8, 0.12, a, 0);
      b.box(CHAR, 0.9, 0.05, 0.9, -0.7, 1.36, -1.2, 0, 0.4, 0);
    },
  },
  {
    // Truck chassis.
    solid: [1.1, 2.6],
    space: 4,
    count: 7,
    build: (b) => {
      b.box(RUST_DARK, 1.9, 0.25, 5, 0, 0.7, 0);
      b.box(0x6d6a4c, 2.1, 1.3, 1.5, 0, 1.4, -1.6, 0, 0, 0.04);
      b.box(CHAR, 1.8, 0.55, 0.1, 0, 1.7, -2.34);
      b.box(RUST, 2.1, 0.5, 0.12, 0, 1.05, 2.4);
      for (const s of [-1, 1]) b.box(RUST, 0.1, 0.5, 2.9, s * 1.0, 1.05, 0.95);
      for (const [x, z] of [[-1, -1.6], [1, -1.6], [-1, 1.5]])
        b.add(tubeY(0.46, 0.46, 0.34, 12).rotateZ(Math.PI / 2), 0x23221f, x, 0.46, z);
    },
  },
  {
    // Ruined building corner.
    solid: null,
    space: 6,
    count: 9,
    build: (b, rng) => {
      for (let i = 0; i < 4; i++) {
        const h = 0.9 + rng() * 2.2;
        b.box(CONCRETE, 1.48, h, 0.42, -2.2 + i * 1.5, h / 2, -2.9);
        const h2 = 0.7 + rng() * 2;
        b.box(CONCRETE, 0.42, h2, 1.48, -2.9, h2 / 2, -2.0 + i * 1.5);
        b.box(RUST_DARK, 0.05, 0.6, 0.05, -2.4 + i * 1.5, h + 0.2, -2.9, 0.2, 0, 0.15);
      }
      for (let i = 0; i < 11; i++) {
        const k = 0.2 + rng() * 0.5;
        b.box(CONCRETE_DARK, k, k * 0.6, k, -2.2 + rng() * 4, k * 0.25, -2.2 + rng() * 4, rng(), rng() * 3, rng());
      }
    },
  },
  {
    solid: [1.35, 0.4],
    space: 2.4,
    count: 30,
    build: (b) => {
      b.box(CONCRETE, 2.6, 0.28, 0.72, 0, 0.14, 0);
      b.box(CONCRETE, 2.6, 0.75, 0.34, 0, 0.6, 0);
      b.box(0xb58a2c, 0.5, 0.2, 0.36, -0.6, 0.75, 0).box(0xb58a2c, 0.5, 0.2, 0.36, 0.6, 0.75, 0);
    },
  },
  {
    // Barrels.
    solid: [0.75, 0.75],
    space: 2,
    count: 18,
    build: (b, rng) => {
      const at: [number, number][] = [[-0.38, -0.3], [0.42, -0.2], [0.05, 0.45]];
      for (const [x, z] of at) {
        const c = rng() < 0.4 ? 0x9b3f2a : 0x54614c;
        b.add(tubeY(0.34, 0.34, 0.95, 12), c, x, 0.48, z);
        b.add(tubeY(0.36, 0.36, 0.05, 12), CHAR, x, 0.33, z).add(tubeY(0.36, 0.36, 0.05, 12), CHAR, x, 0.64, z);
        b.add(tubeY(0.28, 0.28, 0.02, 12), CHAR, x, 0.96, z);
      }
    },
  },
  {
    // Sandbag arc.
    solid: null,
    space: 3,
    count: 14,
    build: (b, rng) => {
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < 8 - row; i++) {
          const a = -1.1 + (i + row * 0.5) * 0.31;
          b.box(0x8d7c56, 0.72, 0.28, 0.4, Math.sin(a) * 2.2, 0.14 + row * 0.24, -Math.cos(a) * 2.2, 0, -a + (rng() - 0.5) * 0.15, 0);
        }
    },
  },
  {
    // Rocks and scrap, low enough to drive over.
    solid: null,
    space: 1.2,
    count: 90,
    build: (b, rng) => {
      for (let i = 0; i < 4; i++) {
        const r = 0.12 + rng() * 0.28;
        const scrap = rng() < 0.35;
        b.add(
          scrap ? chamferBox(r * 2.2, r * 0.3, r * 1.4, 0.02) : new THREE.IcosahedronGeometry(r, 0),
          scrap ? RUST : 0x7d745f,
          (rng() - 0.5) * 1.6, r * 0.25, (rng() - 0.5) * 1.6, rng() * 0.4, rng() * 6, rng() * 0.4,
        );
      }
    },
  },
];

/** Builds the static world once. Nothing here changes during a run. */
export function buildBattlefield(scene: THREE.Scene, collision: CollisionWorld): void {
  const rng = seededRandom(ARENA.seed);
  buildGround(scene, rng);
  buildProps(scene, collision, rng);
  buildWall(scene);
}

function buildGround(scene: THREE.Scene, rng: Rng): void {
  const size = ARENA.halfSize * 2 + 160;
  const geo = new THREE.PlaneGeometry(size, size, 90, 90).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const f = [0.045, 0.071, 0.113].map((k) => [k, rng() * 9, rng() * 9]);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let n = 0;
    for (const [k, a, b] of f) n += Math.sin(x * k + a + Math.sin(z * k * 0.8 + b)) * Math.cos(z * k + b);
    n = n / 3;
    // Drift between dusty brown and dull green so the tile never reads as a grid.
    colors[i * 3] = 0.8 + n * 0.16;
    colors[i * 3 + 1] = 0.8 + n * 0.08;
    colors[i * 3 + 2] = 0.72 + n * 0.1;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const map = dirtTexture(rng);
  map.repeat.set(size / 22, size / 22);
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  const slab = (tex: THREE.Texture, w: number, d: number, x: number, z: number, yaw: number, order: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order,
      }),
    );
    m.position.set(x, 0.004 * order, z);
    m.rotation.y = yaw;
    m.receiveShadow = true;
    scene.add(m);
  };

  const road = slabTexture(rng, '#5b5850', (g, s) => {
    g.fillStyle = 'rgba(206,190,130,0.62)';
    for (let i = 0; i < 4; i++) g.fillRect(s * 0.485, (i + 0.2) * (s / 4), s * 0.03, s / 8);
    g.fillStyle = 'rgba(206,200,180,0.4)';
    g.fillRect(s * 0.06, 0, s * 0.02, s);
    g.fillRect(s * 0.92, 0, s * 0.02, s);
  });
  const length = ARENA.halfSize * 2;
  road.repeat.set(1, length / 13);
  slab(road, 13, length, -24, 0, 0, 1);
  slab(road, 13, length, 0, 27, Math.PI / 2, 2);

  const pad = slabTexture(rng, '#85827a', (g, s) => {
    g.strokeStyle = 'rgba(40,38,34,0.55)';
    g.lineWidth = 5;
    for (let i = 0; i <= 4; i++) {
      g.strokeRect((i * s) / 4 - s, -5, s, s + 10);
      g.strokeRect(-5, (i * s) / 4 - s, s + 10, s);
    }
    // Hazard border.
    g.save();
    g.beginPath();
    g.rect(0, 0, s, s);
    g.rect(38, 38, s - 76, s - 76);
    g.clip('evenodd');
    for (let i = -s; i < s * 2; i += 64) {
      g.fillStyle = 'rgba(196,152,48,0.6)';
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 32, 0);
      g.lineTo(i + 32 - s, s);
      g.lineTo(i - s, s);
      g.fill();
    }
    g.restore();
    g.strokeStyle = 'rgba(220,214,196,0.5)';
    g.lineWidth = 16;
    g.beginPath();
    g.arc(s / 2, s / 2, s * 0.29, 0, 7);
    g.stroke();
  });
  const pads: [number, number, number, number][] = [
    [0, 0, 24, 0], [48, -42, 28, 0.2], [-62, 58, 26, -0.1], [55, 62, 24, 0.4], [-58, -52, 30, 0.1], [20, -72, 20, 0.6],
  ];
  for (const [x, z, w, yaw] of pads) slab(pad, w, w, x, z, yaw, 3);
}

function buildProps(scene: THREE.Scene, collision: CollisionWorld, rng: Rng): void {
  const placed: { x: number; z: number; r: number }[] = [];
  // Merge into 6x6 tiles: few draw calls, and tiles off screen are culled.
  const tiles = 6;
  const span = (ARENA.halfSize * 2) / tiles;
  const chunks = new Map<number, THREE.BufferGeometry[]>();
  const place = new THREE.Matrix4();
  const edge = ARENA.halfSize - 6;
  for (const prop of PROPS) {
    for (let n = 0; n < prop.count; n++) {
      for (let attempt = 0; attempt < 40; attempt++) {
        const x = (rng() * 2 - 1) * edge;
        const z = (rng() * 2 - 1) * edge;
        if (Math.hypot(x, z) < ARENA.clearRadius + prop.space) continue;
        // Leave gaps wide enough for the tank between blocking props.
        const gap = prop.solid ? 5 : 0.5;
        if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + prop.space + gap)) continue;
        placed.push({ x, z, r: prop.space });
        const yaw = rng() * Math.PI * 2;
        const b = new ModelBuilder();
        prop.build(b, rng);
        const g = b.toStaticGeometry();
        g.applyMatrix4(place.makeRotationY(yaw).setPosition(x, 0, z));
        const key = Math.floor((x + ARENA.halfSize) / span) * tiles + Math.floor((z + ARENA.halfSize) / span);
        const list = chunks.get(key);
        if (list) list.push(g);
        else chunks.set(key, [g]);
        if (prop.solid) collision.addBox(x, z, prop.solid[0], prop.solid[1], yaw);
        break;
      }
    }
  }
  for (const list of chunks.values()) {
    const mesh = new THREE.Mesh(mergeStatic(list), solidMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function mergeStatic(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const arrays = list.map((g) => g.attributes[name].array as Float32Array);
    const all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    let o = 0;
    for (const a of arrays) {
      all.set(a, o);
      o += a.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  list.forEach((g) => g.dispose());
  return out;
}

/** Blast wall around the arena, so its edge is something you can see. */
function buildWall(scene: THREE.Scene): void {
  const seg = 4;
  const per = Math.ceil((ARENA.halfSize * 2) / seg);
  const b = new ModelBuilder();
  b.box(CONCRETE, seg - 0.08, 0.5, 1.5, 0, 0.25, 0);
  b.box(CONCRETE, seg - 0.08, 3.2, 0.5, 0, 1.6, 0.1);
  for (let i = 0; i < 4; i++) b.box(i % 2 ? CHAR : 0xc59a35, seg / 4 - 0.02, 0.34, 0.54, -1.5 + i, 2.6, 0.1);
  const mesh = new THREE.InstancedMesh(b.toStaticGeometry(), solidMaterial, per * 4);
  const m = new THREE.Matrix4();
  let n = 0;
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    for (let i = 0; i < per; i++) {
      const t = -ARENA.halfSize + (i + 0.5) * seg;
      const d = ARENA.halfSize + 0.6;
      m.makeRotationY(a).setPosition(Math.cos(a) * t + Math.sin(a) * d, 0, -Math.sin(a) * t + Math.cos(a) * d);
      mesh.setMatrixAt(n++, m);
    }
  }
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}
