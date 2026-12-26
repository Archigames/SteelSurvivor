import * as THREE from 'three';
import type { EnemyId } from '../game/GameConfig';
import { ENEMIES, LIMITS } from '../game/GameConfig';
import type { Enemy } from './Enemy';
import { ENEMY_MODELS } from './EnemyModels';

const SWARM_VERTEX = /* glsl */ `
attribute vec4 aSwing;  // pivot y, pivot z, amplitude, phase offset
attribute float aGlow;
attribute vec4 iState;  // walk phase, hit flash, burning, attack warning
varying vec4 vState;
varying float vGlow;
vec3 swarmTurn(vec3 v) {
  float a = aSwing.z * sin(iState.x + aSwing.w);
  float s = sin(a), c = cos(a);
  return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
}
`;

const SWARM_POSITION = /* glsl */ `
vec3 swarmPivot = vec3(0.0, aSwing.xy);
vec3 transformed = swarmTurn(position - swarmPivot) + swarmPivot;
transformed.y += abs(sin(iState.x)) * 0.09;
vState = iState;
vGlow = aGlow;
`;

function patchVertex(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader =
    SWARM_VERTEX +
    shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = swarmTurn(normal);')
      .replace('#include <begin_vertex>', SWARM_POSITION);
}

interface Batch {
  mesh: THREE.InstancedMesh;
  state: THREE.InstancedBufferAttribute;
  count: number;
}

/**
 * Draws each enemy type in one call. Limbs are animated in the vertex shader,
 * so a horde costs one matrix and four floats per enemy on the CPU.
 */
export class EnemyRenderer {
  private readonly batches = {} as Record<EnemyId, Batch>;

  constructor(scene: THREE.Scene) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.2 });
    material.onBeforeCompile = (shader) => {
      patchVertex(shader);
      shader.fragmentShader =
        'varying vec4 vState;\nvarying float vGlow;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += vColor.rgb * vGlow * (3.0 + vState.w * 9.0) + vec3(1.0, 0.12, 0.03) * vState.w * 0.16 + vec3(1.0, 0.85, 0.65) * vState.y * 0.6 + vec3(1.0, 0.28, 0.03) * vState.z * 0.28;`,
        );
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = patchVertex;

    for (const id of Object.keys(ENEMIES) as EnemyId[]) {
      const geometry = ENEMY_MODELS[id]();
      const state = new THREE.InstancedBufferAttribute(new Float32Array(LIMITS.maxEnemies * 4), 4);
      state.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('iState', state);
      const mesh = new THREE.InstancedMesh(geometry, material, LIMITS.maxEnemies);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      this.batches[id] = { mesh, state, count: 0 };
    }
  }

  sync(enemies: Enemy[], count: number): void {
    for (const id in this.batches) this.batches[id as EnemyId].count = 0;
    for (let i = 0; i < count; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const b = this.batches[e.def.id];
      const n = b.count++;
      const m = b.mesh.instanceMatrix.array;
      const c = Math.cos(e.yaw) * e.scale;
      const s = Math.sin(e.yaw) * e.scale;
      const o = n * 16;
      m[o] = c; m[o + 1] = 0; m[o + 2] = -s; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = e.scale; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = s; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0;
      m[o + 12] = e.x; m[o + 13] = 0; m[o + 14] = e.z; m[o + 15] = 1;
      b.state.setXYZW(n, e.phase, e.flash * (e.def.id === 'boss' ? 0.25 : 1), // It is hit all the time.
        e.burnTime > 0 ? 1 : 0, e.warn);
    }
    for (const id in this.batches) {
      const b = this.batches[id as EnemyId];
      b.mesh.count = b.count;
      b.mesh.instanceMatrix.needsUpdate = true;
      b.state.needsUpdate = true;
    }
  }
}
