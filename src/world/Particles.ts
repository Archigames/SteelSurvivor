import * as THREE from 'three';

export type RGB = readonly [number, number, number];

const VERT = /* glsl */ `
attribute vec4 aColor;
attribute float aSize;
uniform float uScale;
varying vec4 vColor;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
varying vec4 vColor;
uniform float uSoft;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = 1.0 - smoothstep(uSoft, 1.0, d);
  if (a <= 0.003) discard;
  gl_FragColor = vec4(vColor.rgb, vColor.a * a);
}`;

// Fields per particle in the simulation array.
const F = 19;

/** Fixed-size pool of round billboards, drawn in a single call. */
export class ParticleSystem {
  readonly points: THREE.Points;
  count = 0;
  private readonly data: Float32Array;
  private readonly pos: THREE.BufferAttribute;
  private readonly col: THREE.BufferAttribute;
  private readonly size: THREE.BufferAttribute;
  private readonly material: THREE.ShaderMaterial;

  constructor(private readonly capacity: number, additive: boolean) {
    this.data = new Float32Array(capacity * F);
    const g = new THREE.BufferGeometry();
    const attr = (n: number) =>
      new THREE.BufferAttribute(new Float32Array(capacity * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', (this.pos = attr(3)));
    g.setAttribute('aColor', (this.col = attr(4)));
    g.setAttribute('aSize', (this.size = attr(1)));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 1000 }, uSoft: { value: additive ? 0 : 0.15 } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 5;
  }

  /** Pixels covered by one world unit at distance 1. */
  setScale(v: number): void {
    this.material.uniforms.uScale.value = v;
  }

  clear(): void {
    this.count = 0;
    this.points.geometry.setDrawRange(0, 0);
  }

  emit(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number, size0: number, size1: number,
    from: RGB, to: RGB, alpha: number, drag = 0, gravity = 0,
  ): void {
    if (this.count >= this.capacity) return;
    const d = this.data;
    const i = this.count++ * F;
    d[i] = x; d[i + 1] = y; d[i + 2] = z;
    d[i + 3] = vx; d[i + 4] = vy; d[i + 5] = vz;
    d[i + 6] = 0; d[i + 7] = life; d[i + 8] = size0; d[i + 9] = size1;
    d[i + 10] = from[0]; d[i + 11] = from[1]; d[i + 12] = from[2];
    d[i + 13] = to[0]; d[i + 14] = to[1]; d[i + 15] = to[2];
    d[i + 16] = alpha; d[i + 17] = drag; d[i + 18] = gravity;
  }

  update(dt: number): void {
    const d = this.data;
    const p = this.pos.array as Float32Array;
    const c = this.col.array as Float32Array;
    const s = this.size.array as Float32Array;
    let n = 0;
    while (n < this.count) {
      const i = n * F;
      d[i + 6] += dt;
      if (d[i + 6] >= d[i + 7]) {
        const last = --this.count * F;
        if (last !== i) d.copyWithin(i, last, last + F);
        continue;
      }
      const k = Math.max(0, 1 - d[i + 17] * dt);
      d[i + 3] *= k;
      d[i + 4] = d[i + 4] * k - d[i + 18] * dt;
      d[i + 5] *= k;
      d[i] += d[i + 3] * dt;
      d[i + 1] = Math.max(0.05, d[i + 1] + d[i + 4] * dt);
      d[i + 2] += d[i + 5] * dt;
      const t = d[i + 6] / d[i + 7];
      p[n * 3] = d[i]; p[n * 3 + 1] = d[i + 1]; p[n * 3 + 2] = d[i + 2];
      s[n] = d[i + 8] + (d[i + 9] - d[i + 8]) * t;
      for (let a = 0; a < 3; a++) c[n * 4 + a] = d[i + 10 + a] + (d[i + 13 + a] - d[i + 10 + a]) * t;
      c[n * 4 + 3] = d[i + 16] * (1 - t);
      n++;
    }
    this.points.geometry.setDrawRange(0, n);
    for (const a of [this.pos, this.col, this.size]) {
      a.clearUpdateRanges();
      if (n) {
        a.addUpdateRange(0, n * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }
}
