import * as THREE from 'three';
import type { RGB } from './Particles';

const VERT = /* glsl */ `
attribute vec4 iA; // x, z, rotation, birth
attribute vec4 iB; // width, length, life, alpha
attribute vec3 iC;
uniform float uTime;
uniform float uGrow;
uniform float uHold;
uniform float uY;
varying vec2 vUv;
varying vec4 vColor;
varying float vAge;
varying vec2 vSize;
void main() {
  float t = (uTime - iA.w) / max(iB.z, 0.001);
  float alive = step(0.0, t) * step(t, 1.0) * step(0.0001, iB.z);
  float e = 1.0 - (1.0 - t) * (1.0 - t);
  // Growing shapes use width as start size and length as end size.
  vec2 size = mix(iB.xy, vec2(mix(iB.x, iB.y, e)), uGrow) * alive;
  vec2 p = position.xy * size;
  vAge = t;
  vSize = size;
  float s = sin(iA.z), c = cos(iA.z);
  vec3 w = vec3(iA.x + p.x * c + p.y * s, uY, iA.y - p.x * s + p.y * c);
  vUv = position.xy * 2.0;
  float fade = mix(1.0 - smoothstep(uHold, 1.0, t), 1.0 - t, uGrow);
  vColor = vec4(iC, iB.w * fade);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const SHAPES = {
  // Scorch mark with a ragged edge.
  scorch: /* glsl */ `
    float r = length(vUv);
    float ang = atan(vUv.y, vUv.x);
    float edge = 0.9 + 0.05 * sin(ang * 3.0) + 0.04 * sin(ang * 7.0 + 1.0);
    float a = 1.0 - smoothstep(edge * 0.2, edge, r);`,
  // One track cleat.
  tread: /* glsl */ `
    float a = (1.0 - smoothstep(0.8, 1.0, abs(vUv.x))) * (1.0 - smoothstep(0.3, 1.0, abs(vUv.y)));`,
  // Danger circle: a bright edge, and a disc that grows until impact.
  zone: /* glsl */ `
    float r = length(vUv);
    float w = 0.36 / vSize.x;
    float edge = smoothstep(1.0 - w * 2.0, 1.0 - w, r) * (1.0 - smoothstep(1.0 - w * 0.3, 1.0, r));
    float a = max(edge, (r < 1.0 ? 0.2 : 0.0) + (r < vAge ? 0.34 : 0.0));`,
  // Danger lane, filling from the attacker outward.
  lane: /* glsl */ `
    vec2 d = (1.0 - abs(vUv)) * vSize * 0.5;
    float edge = 1.0 - smoothstep(0.1, 0.22, min(d.x, d.y));
    float a = max(edge, 0.2 + (vUv.y * -0.5 + 0.5 < vAge ? 0.34 : 0.0));`,
  ring: /* glsl */ `
    float r = length(vUv);
    float a = smoothstep(0.62, 0.94, r) * (1.0 - smoothstep(0.94, 1.0, r));`,
};

/**
 * Marks that lie on the ground. Aging happens in the shader, so thousands of
 * marks cost nothing on the CPU. The oldest mark is reused when full.
 */
export class GroundFx {
  readonly mesh: THREE.Mesh;
  private next = 0;
  private readonly a: THREE.InstancedBufferAttribute;
  private readonly b: THREE.InstancedBufferAttribute;
  private readonly c: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;

  constructor(private readonly capacity: number, shape: keyof typeof SHAPES, y: number, order: number) {
    const ring = shape === 'ring';
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = capacity;
    const attr = (n: number) =>
      new THREE.InstancedBufferAttribute(new Float32Array(capacity * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', (this.a = attr(4)));
    g.setAttribute('iB', (this.b = attr(4)));
    g.setAttribute('iC', (this.c = attr(3)));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; varying vec4 vColor; varying float vAge; varying vec2 vSize; void main() { ${SHAPES[shape]} if (a * vColor.a < 0.004) discard; gl_FragColor = vec4(vColor.rgb, a * vColor.a); }`,
      uniforms: { uTime: { value: 0 }, uGrow: { value: ring ? 1 : 0 },
        // Warnings stay solid until the end.
        uHold: { value: shape === 'zone' || shape === 'lane' ? 0.98 : 0.6 }, uY: { value: y } },
      transparent: true,
      depthWrite: false,
      // Stronger than the offset of the painted ground, which would cover the marks.
      polygonOffset: true,
      polygonOffsetFactor: -12,
      polygonOffsetUnits: -12,
      side: THREE.DoubleSide,
      blending: ring ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  private now = 0;
  setTime(t: number): void {
    this.now = t;
    this.material.uniforms.uTime.value = t;
  }

  add(x: number, z: number, rot: number, w: number, l: number, life: number, alpha: number, color: RGB): void {
    const i = this.next;
    this.next = (i + 1) % this.capacity;
    this.a.setXYZW(i, x, z, rot, this.now);
    this.b.setXYZW(i, w, l, life, alpha);
    this.c.setXYZ(i, color[0], color[1], color[2]);
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }

  clear(): void {
    (this.b.array as Float32Array).fill(0);
    this.b.needsUpdate = true;
    this.next = 0;
  }
}
