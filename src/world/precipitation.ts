import * as THREE from 'three';
import type { Terrain } from './terrain';

/**
 * Rain, snow, splashes and falling leaves. Each is one instanced mesh of voxel particles whose motion
 * is worked out entirely on the GPU from a per-instance random seed and the time, so nothing is
 * updated per particle on the CPU. Particles live in a box that follows the camera's view and wrap
 * around inside it; they fall to a height map of the ground (and the cabin roof, so nothing falls
 * inside the cabin) and stop there.
 */

/** Height-map resolution: cells per tile. */
const RES = 4;

const MAX = { rain: 3000, snow: 2500, splash: 400, leaves: 180 };
/**
 * Half-size of the particle box, in tiles. It's fixed (not taken from the zoom), so every drop keeps
 * its place in the world while the camera zooms or pans; only drops crossing the box's far edges,
 * well off-screen, wrap around to the other side.
 */
const HALF = 18;
/** "Reduce weather effects" keeps this share of the particles. */
const REDUCED = 0.35;

export interface PrecipParams {
  rain: number;
  snow: number;
  wind: number;
  /** Leaves falling from the broadleaf trees (autumn) or petals (spring), 0..1. */
  leafFall: number;
  /** Leaves blown along on windy autumn days, 0..1. */
  windLeaves: number;
  /** 0 = dark night, 1 = full day: particles darken with the light. */
  light: number;
}

const COMMON_PARS = /* glsl */ `
attribute vec4 aRand;
uniform sampler2D uHeight;
uniform vec3 uHMap;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform vec2 uWind;
uniform float uPTime;
float pHeight(vec2 xz) { return texture2D(uHeight, clamp((xz - uHMap.xy) / uHMap.z, 0.0, 1.0)).r; }
vec2 pJump(float cyc) { return fract(vec2(cyc * 0.6180339, cyc * 0.4142135) + aRand.xy * 7.13); }
vec2 pWrap(vec2 p) { vec2 lo = uCenter - uHalf; return lo + mod(p - lo, uHalf * 2.0); }
float pSnap(float v) { return floor(v * 16.0 + 0.5) / 16.0; }
`;

// Rain always falls along one fixed slant, and each streak leans the same way it moves, so every
// drop keeps a straight, steady path (it doesn't follow the changing wind).
const RAIN = /* glsl */ `
vec3 transformed = vec3(position);
{
  const vec2 SLANT = vec2(0.09, 0.055);
  float drop = 9.0;
  float c = uPTime * 11.0 * (0.85 + aRand.w * 0.3) / drop + aRand.z;
  float ft = fract(c);
  vec2 xz = pWrap(pJump(floor(c)) * 64.0);
  float y = pHeight(xz) + (1.0 - ft) * drop;
  vec2 drift = SLANT * (1.0 - ft) * drop;
  transformed.xz += position.y * SLANT;
  transformed += vec3(xz.x + drift.x, y + 0.14, xz.y + drift.y);
}
`;

const SNOW = /* glsl */ `
vec3 transformed = vec3(position);
{
  float drop = 8.0;
  float c = uPTime * 0.95 * (0.75 + aRand.w * 0.5) / drop + aRand.z;
  float ft = fract(c);
  vec2 xz = pWrap(pJump(floor(c)) * 64.0);
  float y = pHeight(xz) + (1.0 - ft) * drop;
  vec2 drift = uWind * (1.0 - ft) * drop * 0.6;
  drift += vec2(sin(uPTime * 1.3 + aRand.w * 6.28), cos(uPTime * 1.1 + aRand.z * 6.28)) * 0.12;
  // Snapped to the voxel grid, like the chimney smoke.
  transformed += vec3(pSnap(xz.x + drift.x), pSnap(y), pSnap(xz.y + drift.y));
}
`;

const SPLASH = /* glsl */ `
vec3 transformed = vec3(position);
{
  float c = uPTime / 0.45 + aRand.z;
  float ph = fract(c);
  vec2 xz = pWrap(pJump(floor(c)) * 64.0);
  // A tiny ring that spreads and sinks away in a fifth of a second.
  float s = ph < 0.35 ? 1.0 - ph / 0.35 : 0.0;
  transformed *= vec3((1.0 + ph * 1.6) * s, s, (1.0 + ph * 1.6) * s);
  transformed += vec3(pSnap(xz.x), pHeight(xz) + 0.03 + ph * 0.06, pSnap(xz.y));
}
`;

const LEAVES = /* glsl */ `
vec3 transformed = vec3(position);
{
  float ang = uPTime * (2.0 + aRand.w * 3.0) + aRand.x * 6.28;
  float ca = cos(ang), sa = sin(ang);
  transformed = vec3(transformed.x * ca - transformed.y * sa, transformed.x * sa + transformed.y * ca, transformed.z);
  transformed = vec3(transformed.x * ca + transformed.z * sa, transformed.y, -transformed.x * sa + transformed.z * ca);
  vec3 p;
  bool fromTree = aRand.w < 0.6 && uTreeCount > 0.5;
  if (fromTree) {
    vec4 tree = uTrees[int(mod(floor(aRand.x * 31.0), uTreeCount))];
    float c = uPTime / (7.0 * (0.8 + aRand.y * 0.4)) + aRand.z;
    float ph = fract(c);
    vec2 start = tree.xz + (pJump(floor(c)) - 0.5) * 2.0 * tree.w;
    float g = pHeight(start) + 0.03;
    vec2 sway = vec2(sin(uPTime * 1.7 + aRand.z * 6.28), cos(uPTime * 1.3 + aRand.x * 6.28)) * 0.2 * (1.0 - ph);
    float fall = min(1.0, ph * 1.15);
    vec2 xz = start + sway + uWind * fall * 2.5;
    p = vec3(xz.x, mix(tree.y, pHeight(xz) + 0.03, fall), xz.y);
    if (fall >= 1.0) transformed = vec3(transformed.x, 0.0, transformed.z);
    if (aRand.y > uLeafFall) p.y = -100.0;
  } else {
    vec2 xz = pWrap(aRand.xy * 64.0 + uWind * uPTime * (1.6 + aRand.z));
    p = vec3(xz.x, pHeight(xz) + 0.25 + 1.4 * abs(sin(uPTime * 0.8 + aRand.z * 6.28)), xz.y);
    if (aRand.y > uWindLeaves) p.y = -100.0;
  }
  vLeaf = aRand.x;
  transformed += p;
}
`;

function particleMaterial(
  vertex: string,
  uniforms: Record<string, THREE.IUniform>,
  params: THREE.MeshBasicMaterialParameters,
  extra: { pars?: string; frag?: string; fragPars?: string } = {},
  key = '',
) {
  const m = new THREE.MeshBasicMaterial({ depthWrite: false, transparent: true, ...params });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON_PARS}${extra.pars ?? ''}`)
      .replace('#include <begin_vertex>', vertex);
    if (extra.frag)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${extra.fragPars ?? ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${extra.frag}`);
  };
  m.customProgramCacheKey = () => `precip:${key}`;
  return m;
}

function instanced(geo: THREE.BufferGeometry, material: THREE.Material, count: number, name: string) {
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = Math.random();
  geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 4));
  const mesh = new THREE.InstancedMesh(geo, material, count);
  // Every instance matrix stays identity: the vertex shader places the particles.
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 3;
  mesh.count = 0;
  mesh.name = name;
  return mesh;
}

export class Precipitation {
  readonly group = new THREE.Group();
  private readonly heights: Float32Array;
  private readonly heightTex: THREE.DataTexture;
  private readonly n: number;
  private readonly uniforms = {
    uHeight: { value: null as THREE.DataTexture | null },
    uHMap: { value: new THREE.Vector3() },
    uCenter: { value: new THREE.Vector2() },
    uHalf: { value: new THREE.Vector2(HALF, HALF) },
    uWind: { value: new THREE.Vector2() },
    uPTime: { value: 0 },
    uTrees: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
    uTreeCount: { value: 0 },
    uLeafFall: { value: 0 },
    uWindLeaves: { value: 0 },
    uLeafCols: { value: [new THREE.Color(0xcf7a2c), new THREE.Color(0xb8432a), new THREE.Color(0xd6a93c)] },
  };
  private readonly rain: THREE.InstancedMesh;
  private readonly snow: THREE.InstancedMesh;
  private readonly splash: THREE.InstancedMesh;
  private readonly leaves: THREE.InstancedMesh;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly snowMat: THREE.MeshBasicMaterial;
  private readonly splashMat: THREE.MeshBasicMaterial;
  private readonly leafMat: THREE.MeshBasicMaterial;
  reduced = false;

  constructor(private readonly terrain: Terrain) {
    const size = terrain.cfg.size;
    this.n = size * RES;
    this.heights = new Float32Array(this.n * this.n);
    this.fillGround();
    this.heightTex = new THREE.DataTexture(this.heights, this.n, this.n, THREE.RedFormat, THREE.FloatType);
    this.heightTex.minFilter = this.heightTex.magFilter = THREE.NearestFilter;
    this.heightTex.needsUpdate = true;
    this.uniforms.uHeight.value = this.heightTex;
    this.uniforms.uHMap.value.set(-size / 2, -size / 2, size);

    const U = this.uniforms;
    this.rainMat = particleMaterial(RAIN, U, { color: 0xb9c9d8, opacity: 0.5 }, {}, 'rain');
    this.snowMat = particleMaterial(SNOW, U, { color: 0xf4f6fa, opacity: 0.95 }, {}, 'snow');
    this.splashMat = particleMaterial(SPLASH, U, { color: 0xc4d2dc, opacity: 0.35 }, {}, 'splash');
    this.leafMat = particleMaterial(
      LEAVES,
      U,
      { color: 0xffffff, opacity: 1, transparent: false },
      {
        pars: 'uniform vec4 uTrees[8];\nuniform float uTreeCount, uLeafFall, uWindLeaves;\nvarying float vLeaf;\n',
        fragPars: 'uniform vec3 uLeafCols[3];\nvarying float vLeaf;\n',
        frag: 'diffuseColor.rgb *= vLeaf < 0.34 ? uLeafCols[0] : (vLeaf < 0.67 ? uLeafCols[1] : uLeafCols[2]);',
      },
      'leaves',
    );
    this.rain = instanced(new THREE.BoxGeometry(1 / 48, 0.28, 1 / 48), this.rainMat, MAX.rain, 'rain');
    this.snow = instanced(new THREE.BoxGeometry(1 / 16, 1 / 16, 1 / 16), this.snowMat, MAX.snow, 'snow');
    this.splash = instanced(new THREE.BoxGeometry(1 / 24, 1 / 48, 1 / 24), this.splashMat, MAX.splash, 'rain-splash');
    this.leaves = instanced(new THREE.BoxGeometry(1 / 16, 1 / 16, 1 / 48), this.leafMat, MAX.leaves, 'leaves');
    this.group.add(this.rain, this.snow, this.splash, this.leaves);
  }

  /** Ground or water height per cell, so particles land on whatever is there. */
  private fillGround() {
    const t = this.terrain;
    const half = t.cfg.size / 2;
    for (let k = 0; k < this.n; k++)
      for (let i = 0; i < this.n; i++) {
        const x = (i + 0.5) / RES - half;
        const z = (k + 0.5) / RES - half;
        this.heights[i + k * this.n] = Math.max(t.heightAt(x, z), t.waterHeightAt(x, z));
      }
  }

  /** Rain and snow stop at the cabin's roofline: lifts the height map to the cabin's top surfaces. */
  setRoof(cabin: THREE.Object3D | null) {
    this.fillGround();
    if (cabin) {
      cabin.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(cabin);
      const ray = new THREE.Raycaster();
      const down = new THREE.Vector3(0, -1, 0);
      const meshes: THREE.Object3D[] = [];
      cabin.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.visible) meshes.push(o);
      });
      const half = this.terrain.cfg.size / 2;
      for (let k = 0; k < this.n; k++)
        for (let i = 0; i < this.n; i++) {
          const x = (i + 0.5) / RES - half;
          const z = (k + 0.5) / RES - half;
          if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
          ray.set(new THREE.Vector3(x, box.max.y + 1, z), down);
          const hit = ray.intersectObjects(meshes, false)[0];
          if (hit) this.heights[i + k * this.n] = Math.max(this.heights[i + k * this.n], hit.point.y);
        }
    }
    this.heightTex.needsUpdate = true;
  }

  /** Broadleaf canopies leaves fall from (up to 8). */
  setTrees(trees: { x: number; y: number; z: number; r: number }[]) {
    const list = trees.slice(0, 8);
    list.forEach((t, i) => this.uniforms.uTrees.value[i].set(t.x, t.y, t.z, t.r));
    this.uniforms.uTreeCount.value = list.length;
  }

  /** Leaf colours (autumn) or petal colours (spring). */
  setLeafColors(colors: [number, number, number]) {
    colors.forEach((c, i) => this.uniforms.uLeafCols.value[i].setHex(c));
  }

  /** `center`: where the camera looks; the particle box is centred there. */
  update(time: number, center: { x: number; z: number }, p: PrecipParams) {
    const U = this.uniforms;
    U.uPTime.value = time;
    U.uCenter.value.set(center.x, center.z);
    U.uHalf.value.set(HALF, HALF);
    // Wind blows down the valley at the weather's strength. No gusting: a wind that changed every
    // frame would slide every flake and leaf sideways at once.
    U.uWind.value.set(0.55 * p.wind, 0.35 * p.wind);
    U.uLeafFall.value = p.leafFall;
    U.uWindLeaves.value = p.windLeaves;
    const share = this.reduced ? REDUCED : 1;
    this.rain.count = Math.round(MAX.rain * p.rain * share);
    this.snow.count = Math.round(MAX.snow * p.snow * share);
    this.splash.count = Math.round(MAX.splash * Math.min(1, p.rain * 1.2) * share);
    this.leaves.count = p.leafFall > 0.01 || p.windLeaves > 0.01 ? Math.round(MAX.leaves * share) : 0;
    const light = 0.35 + 0.65 * p.light;
    this.rainMat.color.setHex(0xb9c9d8).multiplyScalar(light);
    this.snowMat.color.setHex(0xf4f6fa).multiplyScalar(0.45 + 0.55 * p.light);
    this.splashMat.color.setHex(0xc4d2dc).multiplyScalar(light);
    this.leafMat.color.setScalar(0.4 + 0.6 * p.light);
  }
}
