import * as THREE from 'three';
import { PALETTE as P } from '@/voxel/palette';
import { SEASONS, type SeasonLook, type SeasonMoment } from '@/config/seasons';

/**
 * Season colours on voxel materials. Rather than new models, a small shader patch recolours each
 * surface kind (the mesher's `aSurf` attribute, see voxel/surfaces.ts) by a per-season tint, sprinkles
 * spring flowers and autumn leaves on the grass, thins out broadleaf canopies, lays a snow layer on
 * every top face, and darkens surfaces in the rain. Every patched material shares these uniforms, so
 * one update a frame moves the whole valley.
 */
export const SEASON_UNIFORMS = {
  uTintGrass: { value: new THREE.Vector3(1, 1, 1) },
  uTintLeafA: { value: new THREE.Vector3(1, 1, 1) },
  uTintLeafB: { value: new THREE.Vector3(1, 1, 1) },
  uTintLeafC: { value: new THREE.Vector3(1, 1, 1) },
  uTintPine: { value: new THREE.Vector3(1, 1, 1) },
  uTintPineTip: { value: new THREE.Vector3(1, 1, 1) },
  uTintShrub: { value: new THREE.Vector3(1, 1, 1) },
  uTintFlower: { value: new THREE.Vector3(1, 1, 1) },
  uFlowers: { value: 0 },
  uFallen: { value: 0 },
  uBlossom: { value: 0 },
  /** Share of the broadleaf canopy still on the trees (1 = full, 0 = bare). */
  uLeafCover: { value: 1 },
  /** Snow lying on top faces, 0..1. */
  uSnow: { value: 0 },
  /** Rain-darkened surfaces, 0..1. */
  uWet: { value: 0 },
  /** Frost and raindrops on the cabin's window panes (seen from inside). */
  uFrost: { value: 0 },
  uGlassRain: { value: 0 },
  uSTime: { value: 0 },
  uSnowCol: { value: new THREE.Color(0xeef2f8) },
  uFlowerA: { value: new THREE.Color(P.flowerWhite) },
  uFlowerB: { value: new THREE.Color(P.flowerYellow) },
  uBlossomCol: { value: new THREE.Color(0xf0c4cf) },
  uFallenA: { value: new THREE.Color(0xc8702c) },
  uFallenB: { value: new THREE.Color(0xa8452c) },
};

export interface SeasonPatch {
  /** Broadleaf canopy: voxels drop out as leaves fall. */
  canopy?: boolean;
  /** GLSL float expression for the surface kind, instead of the `aSurf` attribute. */
  surfExpr?: string;
}

const PARS = /* glsl */ `
uniform vec3 uTintGrass, uTintLeafA, uTintLeafB, uTintLeafC, uTintPine, uTintPineTip, uTintShrub, uTintFlower;
uniform float uFlowers, uFallen, uBlossom, uLeafCover, uSnow, uWet, uFrost, uGlassRain, uSTime;
uniform vec3 uSnowCol, uFlowerA, uFlowerB, uBlossomCol, uFallenA, uFallenB;
varying vec3 vSPos;
varying vec3 vSNrm;
varying float vSurf;
float sHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float sNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = sHash(vec3(i, 1.0)), b = sHash(vec3(i + vec2(1.0, 0.0), 1.0));
  float c = sHash(vec3(i + vec2(0.0, 1.0), 1.0)), d = sHash(vec3(i + vec2(1.0, 1.0), 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
vec3 seasonColor(vec3 col, float surf, vec3 wp, vec3 wn) {
  int k = int(floor(surf + 0.5));
  // The voxel this fragment belongs to (1/16 tile), nudged inside the face so edges resolve cleanly.
  vec3 cell = floor((wp - wn * 0.02) * 16.0);
  float h = sHash(cell);
  bool top = wn.y > 0.5;
  if (k == 1) {
    col *= uTintGrass;
    if (top) {
      float f = sHash(cell + 17.0);
      if (f < uFlowers) col = f < uFlowers * 0.55 ? uFlowerA : uFlowerB;
      else if (f > 1.0 - uFallen) col = f > 1.0 - uFallen * 0.5 ? uFallenA : uFallenB;
    }
  } else if (k == 2) {
    col *= h < 0.34 ? uTintLeafA : (h < 0.67 ? uTintLeafB : uTintLeafC);
    if (sHash(cell + 5.0) < uBlossom) col = uBlossomCol;
  } else if (k == 3) {
    col *= uTintPine;
  } else if (k == 4) {
    col *= uTintPineTip;
  } else if (k == 5) {
    col *= uTintShrub;
  } else if (k == 6) {
    col *= uTintFlower;
  } else if (k == 7) {
    // Window panes: frost creeping in from below, and raindrops running down.
    float fr = sNoise(vec2(wp.x + wp.z, wp.y) * 7.0) * 0.7 + sHash(cell) * 0.3;
    col = mix(col, vec3(0.86, 0.9, 0.95), step(fr, uFrost * 0.7) * 0.85);
    float lane = floor((wp.x + wp.z) * 32.0);
    float drop = sHash(vec3(lane, floor((wp.y + uSTime * (0.25 + sHash(vec3(lane, 3.0, 1.0)) * 0.4)) * 20.0), 7.0));
    col = mix(col, col * 1.3 + 0.06, step(1.0 - 0.14 * uGlassRain, drop));
  }
  col = min(col, vec3(1.0));
  // Negative kinds (indoors, far water) and window panes stay dry and free of snow.
  if (k < 0 || k == 7) return col;
  col *= 1.0 - 0.18 * uWet;
  if (top && uSnow > 0.001) {
    float n = sNoise(wp.xz * 0.9) * 0.65 + sHash(floor(wp * 8.0) + 3.0) * 0.35;
    if (n < uSnow * 1.15 - 0.08) col = uSnowCol * (0.95 + 0.05 * h);
  }
  return col;
}
`;

const VERTEX = /* glsl */ `
{
  vec4 sP = vec4(transformed, 1.0);
  vec3 sN = objectNormal;
  #ifdef USE_INSTANCING
    sP = instanceMatrix * sP;
    sN = mat3(instanceMatrix) * sN;
  #endif
  sP = modelMatrix * sP;
  vSPos = sP.xyz;
  vSNrm = normalize(mat3(modelMatrix) * sN);
  vSurf = aSurf;
}
`;

/** Adds the season patch to a toon shader (call from onBeforeCompile). */
export function patchSeason(shader: THREE.WebGLProgramParametersWithUniforms, opts: SeasonPatch = {}) {
  Object.assign(shader.uniforms, SEASON_UNIFORMS);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aSurf;\nvarying vec3 vSPos;\nvarying vec3 vSNrm;\nvarying float vSurf;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
  const surf = opts.surfExpr ?? 'vSurf';
  const canopy = opts.canopy ? 'if (sHash(floor((vSPos - vSNrm * 0.02) * 16.0) + 3.0) > uLeafCover) discard;\n' : '';
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${PARS}`)
    .replace(
      '#include <emissivemap_fragment>',
      `${canopy}diffuseColor.rgb = seasonColor(diffuseColor.rgb, ${surf}, vSPos, normalize(vSNrm));\n#include <emissivemap_fragment>`,
    );
}

/** Shadow-map material for canopies, dropping the same voxels the colour pass does. */
export function canopyDepthMaterial() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLeafCover = SEASON_UNIFORMS.uLeafCover;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSPos;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
{
  vec4 sP = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    sP = instanceMatrix * sP;
  #endif
  vSPos = (modelMatrix * sP).xyz;
}`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uLeafCover;\nvarying vec3 vSPos;\nfloat sHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }',
      )
      .replace('void main() {', 'void main() {\n  if (sHash(floor(vSPos * 16.0 - 0.01) + 3.0) > uLeafCover) discard;');
  };
  m.customProgramCacheKey = () => 'canopy-depth';
  return m;
}

// ---- Per-frame update ----------------------------------------------------------------------------

const lin = (hex: number) => new THREE.Color(hex);
const REF = {
  grass: lin(P.grass),
  leaf: lin(P.leaf),
  pine: lin(P.pineMid),
  pineTip: lin(P.pineTip),
  shrub: lin(P.bush),
  flower: lin(P.flowerWhite),
};
const ca = new THREE.Color();
const cb = new THREE.Color();

/** Sets `out` to the colour multiplier taking `ref` to the blended season target. */
function tint(out: THREE.Vector3, ref: THREE.Color, from: number, to: number, t: number) {
  ca.setHex(from).lerp(cb.setHex(to), t);
  out.set(ca.r / ref.r, ca.g / ref.g, ca.b / ref.b);
}

const canopyAt = (look: SeasonLook, progress: number) => look.canopy[0] + (look.canopy[1] - look.canopy[0]) * progress;

export interface LookInput {
  moment: SeasonMoment;
  /** Snow lying on the ground and roofs, 0..1. */
  snow: number;
  wet: number;
  /** Rain falling right now (for drops on the window panes). */
  rain: number;
  time: number;
}

/** Moves the shared uniforms to the calendar's current look. */
export function updateSeasonLook({ moment, snow, wet, rain, time }: LookInput) {
  const a = SEASONS[moment.from].look;
  const b = SEASONS[moment.season].look;
  const t = moment.blend;
  const U = SEASON_UNIFORMS;
  tint(U.uTintGrass.value, REF.grass, a.grass, b.grass, t);
  tint(U.uTintLeafA.value, REF.leaf, a.leaves[0], b.leaves[0], t);
  tint(U.uTintLeafB.value, REF.leaf, a.leaves[1], b.leaves[1], t);
  tint(U.uTintLeafC.value, REF.leaf, a.leaves[2], b.leaves[2], t);
  tint(U.uTintPine.value, REF.pine, a.pine, b.pine, t);
  tint(U.uTintPineTip.value, REF.pineTip, a.pineTip, b.pineTip, t);
  tint(U.uTintShrub.value, REF.shrub, a.shrub, b.shrub, t);
  tint(U.uTintFlower.value, REF.flower, a.flowers, b.flowers, t);
  const mix = (x: number, y: number) => x + (y - x) * t;
  U.uFlowers.value = mix(a.grassFlowers, b.grassFlowers);
  // Autumn leaves pile up as the season goes on.
  const fallen = (look: SeasonLook, p: number) => look.fallenLeaves * (look.leafFall > 0 ? 0.3 + 0.7 * p : 1);
  U.uFallen.value = mix(fallen(a, 1), fallen(b, moment.progress));
  U.uBlossom.value = mix(a.blossom, b.blossom);
  U.uLeafCover.value = mix(canopyAt(a, 1), canopyAt(b, moment.progress));
  U.uSnow.value = snow;
  U.uWet.value = wet * (1 - snow * 0.5);
  U.uFrost.value = Math.max(snow * 0.8, mix(a === SEASONS.Winter.look ? 0.6 : 0, b === SEASONS.Winter.look ? 0.6 : 0));
  U.uGlassRain.value = rain;
  U.uSTime.value = time;
}

/** Blended value of a numeric look field. */
export function lookValue(moment: SeasonMoment, pick: (l: SeasonLook) => number) {
  const a = pick(SEASONS[moment.from].look);
  const b = pick(SEASONS[moment.season].look);
  return a + (b - a) * moment.blend;
}

/** Blended colour of a look field. */
export function lookColor(out: THREE.Color, moment: SeasonMoment, pick: (l: SeasonLook) => number) {
  return out.setHex(pick(SEASONS[moment.from].look)).lerp(cb.setHex(pick(SEASONS[moment.season].look)), moment.blend);
}
