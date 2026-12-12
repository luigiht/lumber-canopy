import * as THREE from 'three';
import { PALETTE as P } from '@/voxel/palette';
import { patchToonShadows, toonMaterial } from '@/engine/toon';
import { patchSeason } from '@/engine/seasonLook';
import { hash3, valueNoise2 } from '@/voxel/rng';
import { roadOffset, type RoadConfig } from '@/config/world';
import { landHeight, type Terrain } from './terrain';

/** Surface kinds; the shader picks palette and texture per kind, like the detailed terrain does. */
const enum Kind {
  GrassTop = 0,
  RockTop = 1,
  Water = 2,
  BankTop = 3,
  GrassLip = 4,
  Soil = 5,
  RockSide = 6,
  RoadTop = 7,
}

const enum FarMat {
  Grass,
  Rock,
  Water,
  Bank,
  Road,
}

/** Side of the far terrain's chunks, in tiles. */
const FAR_CHUNK = 32;

const SHADE = { top: 1, px: 0.9, nx: 0.8, pz: 0.84, nz: 0.76 };
/** Texture cells per tile; matches the detailed terrain's 1/8-tile voxels. */
const TEX = 8;

// Palette order must match the shader below.
const PAL = [
  P.grassDark, P.grass, P.grassLight, // 0-2
  P.moss, P.mossDark, P.stone, P.stoneLight, P.stoneDark, // 3-7
  P.waterDeep, P.water, P.waterLight, // 8-10
  P.dirtDark, P.dirt, P.soil, P.soilDark, // 11-14
  P.gravel, P.asphalt, P.asphaltDark, P.roadLine, // 15-18
  P.stoneDeep, P.stonePale, // 19-20
];

/**
 * Heightmap ring around the detailed terrain. Heights are in 1/8-tile steps and flat runs are
 * merged; the shader paints a 1/8-tile voxel texture with the same
 * palette rules as the playable terrain, so the surroundings match it without the triangle cost.
 * The square covered by the detailed terrain is left empty.
 */
export class FarTerrain {
  readonly res: number;
  readonly n: number;
  readonly half: number;
  readonly inner: number;
  readonly bottom: number;
  readonly height: Float32Array;
  readonly mat: Uint8Array;
  readonly streamDist: Float32Array;

  constructor(private readonly terrain: Terrain) {
    const cfg = terrain.cfg;
    this.res = cfg.farRes;
    this.half = cfg.farSize / 2;
    this.inner = cfg.size / 2;
    this.n = cfg.farSize * this.res;
    this.bottom = -cfg.slabDepth;
    this.height = new Float32Array(this.n * this.n);
    this.mat = new Uint8Array(this.n * this.n);
    this.streamDist = new Float32Array(this.n * this.n);
    this.layout();
  }

  private colToWorld(i: number) {
    return -this.half + (i + 0.5) / this.res;
  }

  private isHole(i: number, k: number) {
    return Math.abs(this.colToWorld(i)) < this.inner && Math.abs(this.colToWorld(k)) < this.inner;
  }

  private layout() {
    const t = this.terrain;
    const { stream, ledge, seed } = t.cfg;
    const q = (v: number) => Math.round(v * TEX) / TEX;
    for (let k = 0; k < this.n; k++)
      for (let i = 0; i < this.n; i++) {
        const c = i + k * this.n;
        const x = this.colToWorld(i);
        const z = this.colToWorld(k);
        const wob = (valueNoise2(x * 1.3, z * 1.3, seed) - 0.5) * 0.35;
        const sd = t.distToStream(x, z) + wob;
        this.streamDist[c] = sd;
        const level = t.waterLevelAt(z);
        if (sd < stream.halfWidth) {
          this.mat[c] = FarMat.Water;
          this.height[c] = level;
          continue;
        }
        const land = q(landHeight(t.cfg, x, z, sd));
        const ledgeNoise = (valueNoise2(x * 0.7, z * 0.7, seed + 2) - 0.5) * ledge.noise;
        if (z < ledge.zBelow && sd < stream.halfWidth + ledge.reach + ledgeNoise) {
          // Use the detailed grid's coordinates and block profile across the seam.
          const di = i - (t.cfg.farSize - t.cfg.size) * this.res / 2;
          const dk = k - (t.cfg.farSize - t.cfg.size) * this.res / 2;
          const block = this.res / 2;
          const bi = Math.floor(di / block);
          const bk = Math.floor(dk / block);
          const base = Math.ceil((level + 1 / this.res) * 2) / 2;
          const extra = Math.floor(hash3(bi, seed, bk) * 2.2) / 2;
          const outer = sd > stream.halfWidth + ledge.reach * 0.75 ? -0.5 : 0;
          let h = Math.max(land, base + extra + outer);
          const lx = ((di % block) + block) % block;
          const lz = ((dk % block) + block) % block;
          if ((lx === 0 || lx === block - 1) && (lz === 0 || lz === block - 1) && h > land && hash3(di, 61, dk) < 0.7)
            h -= 1 / this.res;
          this.mat[c] = FarMat.Rock;
          this.height[c] = h;
          continue;
        }
        // Columns touching the road; the shader paints the exact road edge inside them.
        const di = i - (t.cfg.farSize - t.cfg.size) * this.res / 2;
        const dk = k - (t.cfg.farSize - t.cfg.size) * this.res / 2;
        const bankW = 0.28 + hash3(di, 3, dk) * 0.12;
        const road = roadOffset(x, z, t.cfg.road) < t.cfg.road.halfWidth + 0.2;
        this.mat[c] = sd < stream.halfWidth + bankW ? FarMat.Bank : road ? FarMat.Road : FarMat.Grass;
        this.height[c] = land;
      }
  }

  /** Ground height in world units (tiles) at (x,z), or 0 outside the ring. */
  heightAt(x: number, z: number) {
    const i = Math.floor((x + this.half) * this.res);
    const k = Math.floor((z + this.half) * this.res);
    if (i < 0 || k < 0 || i >= this.n || k >= this.n) return 0;
    return this.height[i + k * this.n];
  }

  isOpenGround(x: number, z: number) {
    const i = Math.floor((x + this.half) * this.res);
    const k = Math.floor((z + this.half) * this.res);
    if (i < 0 || k < 0 || i >= this.n || k >= this.n) return false;
    return this.mat[i + k * this.n] === FarMat.Grass;
  }

  isBankGround(x: number, z: number) {
    const i = Math.floor((x + this.half) * this.res);
    const k = Math.floor((z + this.half) * this.res);
    if (i < 0 || k < 0 || i >= this.n || k >= this.n) return false;
    const mat = this.mat[i + k * this.n];
    return mat === FarMat.Grass || mat === FarMat.Bank;
  }

  streamDistAt(x: number, z: number) {
    const i = Math.floor((x + this.half) * this.res);
    const k = Math.floor((z + this.half) * this.res);
    return i < 0 || k < 0 || i >= this.n || k >= this.n ? Infinity : this.streamDist[i + k * this.n];
  }

  /** Water surfaces outside the detailed grid, rendered with the same material as the river. */
  buildWaterGeometry(): THREE.BufferGeometry {
    const pos: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const s = 1 / this.res;
    const color = new THREE.Color();
    const hw = this.terrain.cfg.stream.halfWidth;
    for (let k = 0; k < this.n; k++)
      for (let i = 0; i < this.n; i++) {
        const c = i + k * this.n;
        if (this.isHole(i, k) || this.mat[c] !== FarMat.Water) continue;
        const x = this.colToWorld(i);
        const z = this.colToWorld(k);
        const hex = this.streamDist[c] > hw - 0.2
          ? P.waterLight
          : valueNoise2(x * 0.8, z * 0.8, 23) < 0.35 ? P.waterDeep : P.water;
        color.setHex(hex);
        const x0 = -this.half + i * s;
        const z0 = -this.half + k * s;
        const y = this.height[c];
        const base = pos.length / 3;
        pos.push(x0, y, z0, x0, y, z0 + s, x0 + s, y, z0 + s, x0 + s, y, z0);
        for (let v = 0; v < 4; v++) {
          normals.push(0, 1, 0);
          colors.push(color.r, color.g, color.b);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    return geo;
  }

  /**
   * The ring as a group of square chunks, so the camera skips the ones it can't see. Tops merge
   * into rectangles of equal height and kind, and walls into runs along their length; the shader
   * paints the texture from world position, so merged faces look the same as single columns.
   */
  buildMesh(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'far-terrain';
    const material = texturedMaterial(this.terrain.cfg.road);
    const size = FAR_CHUNK * this.res;
    for (let k0 = 0; k0 < this.n; k0 += size)
      for (let i0 = 0; i0 < this.n; i0 += size) {
        const geo = this.chunkGeometry(i0, k0, Math.min(i0 + size, this.n), Math.min(k0 + size, this.n));
        if (!geo) continue;
        const mesh = new THREE.Mesh(geo, material);
        mesh.receiveShadow = true;
        mesh.name = `far-terrain-${i0}-${k0}`;
        group.add(mesh);
      }
    return group;
  }

  /** Columns [i0, i1) × [k0, k1); null if they're all hole or water. */
  private chunkGeometry(i0: number, k0: number, i1: number, k1: number): THREE.BufferGeometry | null {
    const pos: number[] = [];
    const nrm: number[] = [];
    const shade: number[] = [];
    const kind: number[] = [];
    const idx: number[] = [];
    const s = 1 / this.res;
    const n = this.n;

    const quad = (corners: number[][], normal: number[], sh: number, kd: Kind) => {
      const base = pos.length / 3;
      for (const p of corners) {
        pos.push(p[0], p[1], p[2]);
        nrm.push(normal[0], normal[1], normal[2]);
        shade.push(sh, sh, sh);
        kind.push(kd);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const topKind = (m: FarMat) =>
      m === FarMat.Rock ? Kind.RockTop : m === FarMat.Water ? Kind.Water : m === FarMat.Bank ? Kind.BankTop : m === FarMat.Road ? Kind.RoadTop : Kind.GrassTop;
    // Height of a neighbour; holes and the outer edge drop to the bottom so walls get drawn.
    const nh = (i: number, k: number) => {
      if (i < 0 || k < 0 || i >= n || k >= n || this.isHole(i, k)) return this.bottom;
      return this.height[i + k * n];
    };
    const solid = (i: number, k: number) => !this.isHole(i, k) && this.mat[i + k * n] !== FarMat.Water;
    const x = (i: number) => -this.half + i * s;

    // Tops: grow a run along x, then extend it along z while the next row matches all the way.
    const w = i1 - i0;
    const used = new Uint8Array(w * (k1 - k0));
    const free = (i: number, k: number, h: number, m: number) =>
      !used[i - i0 + (k - k0) * w] && solid(i, k) && this.height[i + k * n] === h && this.mat[i + k * n] === m;
    for (let k = k0; k < k1; k++)
      for (let i = i0; i < i1; i++) {
        if (used[i - i0 + (k - k0) * w] || !solid(i, k)) continue;
        const h = this.height[i + k * n];
        const m = this.mat[i + k * n];
        let j = i + 1;
        while (j < i1 && free(j, k, h, m)) j++;
        let l = k + 1;
        rows: for (; l < k1; l++) for (let t = i; t < j; t++) if (!free(t, l, h, m)) break rows;
        for (let kk = k; kk < l; kk++) used.fill(1, i - i0 + (kk - k0) * w, j - i0 + (kk - k0) * w);
        quad([[x(i), h, x(k)], [x(i), h, x(l)], [x(j), h, x(l)], [x(j), h, x(k)]], [0, 1, 0], SHADE.top, topKind(m as FarMat));
      }

    // Walls wherever a neighbour is lower, merged along the wall while height, neighbour and kind match.
    const wall = (h: number, lo: number, mat: FarMat, a: number[], b: number[], nv: number[], sh: number) => {
      const face = (y0: number, y1: number, kd: Kind) => quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], nv, sh, kd);
      if (mat === FarMat.Rock) return face(lo, h, Kind.RockSide);
      // Grass on top, a darker lip, then soil — as on the detailed terrain's edges.
      const grassTo = Math.max(lo, h - 1 / TEX);
      const lipTo = Math.max(lo, h - 2 / TEX);
      face(grassTo, h, mat === FarMat.Bank ? Kind.BankTop : Kind.GrassTop);
      if (grassTo > lo) face(lipTo, grassTo, Kind.GrassLip);
      if (lipTo > lo) face(lo, lipTo, Kind.Soil);
    };
    /** The wall on column (i,k)'s side facing (di,dk): its height, neighbour and kind, or null. */
    const side = (i: number, k: number, di: number, dk: number) => {
      if (!solid(i, k)) return null;
      const h = this.height[i + k * n];
      const lo = nh(i + di, k + dk);
      return h > lo ? { h, lo, mat: this.mat[i + k * n] as FarMat } : null;
    };
    const same = (a: ReturnType<typeof side>, b: ReturnType<typeof side>) => !!a && !!b && a.h === b.h && a.lo === b.lo && a.mat === b.mat;
    // Walls facing ±x run along z; walls facing ±z run along x.
    for (const di of [1, -1])
      for (let i = i0; i < i1; i++)
        for (let k = k0; k < k1; ) {
          const f = side(i, k, di, 0);
          let l = k + 1;
          if (f) while (l < k1 && same(f, side(i, l, di, 0))) l++;
          if (f) {
            const xx = x(di > 0 ? i + 1 : i);
            if (di > 0) wall(f.h, f.lo, f.mat, [xx, x(l)], [xx, x(k)], [1, 0, 0], SHADE.px);
            else wall(f.h, f.lo, f.mat, [xx, x(k)], [xx, x(l)], [-1, 0, 0], SHADE.nx);
          }
          k = l;
        }
    for (const dk of [1, -1])
      for (let k = k0; k < k1; k++)
        for (let i = i0; i < i1; ) {
          const f = side(i, k, 0, dk);
          let j = i + 1;
          if (f) while (j < i1 && same(f, side(j, k, 0, dk))) j++;
          if (f) {
            const zz = x(dk > 0 ? k + 1 : k);
            if (dk > 0) wall(f.h, f.lo, f.mat, [x(i), zz], [x(j), zz], [0, 0, 1], SHADE.pz);
            else wall(f.h, f.lo, f.mat, [x(j), zz], [x(i), zz], [0, 0, -1], SHADE.nz);
          }
          i = j;
        }

    if (!idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
    geo.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    return geo;
  }
}

/** Lambert material that paints the detailed terrain's voxel texture procedurally. */
function texturedMaterial(road: RoadConfig) {
  const material = toonMaterial();
  const pal = PAL.map((hex) => new THREE.Color(hex));
  const [w1, w2] = road.waves;
  material.onBeforeCompile = (shader) => {
    patchToonShadows(shader);
    shader.uniforms.uPal = { value: pal };
    // Same centre line as roadCenterX() in config/world.ts (two sine waves).
    shader.uniforms.uRoad = { value: new THREE.Vector2(road.base, road.halfWidth) };
    shader.uniforms.uRoadW1 = { value: new THREE.Vector3(...w1) };
    shader.uniforms.uRoadW2 = { value: new THREE.Vector3(...w2) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKind;\nvarying float vKind;\nvarying vec3 vTexPos;\nvarying vec3 vTexNrm;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvKind = aKind;\nvTexPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTexNrm = normal;',
      );
    shader.fragmentShader = shader.fragmentShader
      // Radial mist measured per pixel: the merged faces are large, and distance from the centre
      // interpolated across one from its corners would come out too far (too misty) inside it.
      .replace(
        '#include <fog_fragment>',
        THREE.ShaderChunk.fog_fragment.replace(/vFogDepth/g, 'length(vTexPos.xz)').replace(/vFogHeight/g, 'vTexPos.y'),
      )
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uPal[${PAL.length}];
uniform vec2 uRoad;
uniform vec3 uRoadW1, uRoadW2;
varying float vKind;
varying vec3 vTexPos;
varying vec3 vTexNrm;
float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Stone from shadow to highlight (as ROCK_TONES on the detailed terrain).
vec3 stoneTone(int l) {
  l = clamp(l, 0, 4);
  return l == 0 ? uPal[19] : (l == 1 ? uPal[7] : (l == 2 ? uPal[5] : (l == 3 ? uPal[6] : uPal[20])));
}
// A half-tile block's base tone level.
int blockLevel(vec2 blk) {
  float t = tHash(blk);
  return t < 0.3 ? 3 : (t < 0.75 ? 2 : 1);
}
float tNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = tHash(i), b = tHash(i + vec2(1.0, 0.0)), c = tHash(i + vec2(0.0, 1.0)), d = tHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 an = abs(vTexNrm);
  bool top = an.y > 0.5;
  // Nudge into the surface so cells on face boundaries resolve consistently.
  vec3 p = vTexPos - vTexNrm * 0.01;
  vec2 uv = top ? p.xz : (an.x > 0.5 ? vec2(p.z, p.y) : vec2(p.x, p.y));
  vec2 cell = floor(uv * ${TEX}.0);
  float h = tHash(cell + vec2(floor(p.y * ${TEX}.0) * 7.0, 0.0));
  int k = int(vKind + 0.5);
  vec3 col;
  // Calm painted regions, matching the detailed terrain: low-frequency noise, tiny jitter.
  float j = (h - 0.5) * 0.06;
  vec2 wp = cell / ${TEX}.0;
  float roadOff = 1e3;
  if (k == 7) {
    vec2 rc = (cell + 0.5) / ${TEX}.0;
    float cx = uRoad.x + uRoadW1.x * sin(uRoadW1.y * rc.y + uRoadW1.z) + uRoadW2.x * sin(uRoadW2.y * rc.y + uRoadW2.z);
    float sl = uRoadW1.x * uRoadW1.y * cos(uRoadW1.y * rc.y + uRoadW1.z) + uRoadW2.x * uRoadW2.y * cos(uRoadW2.y * rc.y + uRoadW2.z);
    roadOff = abs(rc.x - cx) / sqrt(1.0 + sl * sl);
    // Outside the road edge the column is ordinary grass.
    if (roadOff >= uRoad.y) k = 0;
  }
  if (k == 7) {
    if (roadOff > uRoad.y - 0.14) col = h < 0.5 ? uPal[15] : uPal[7];
    else if (roadOff < 0.07 && mod(wp.y, 1.5) < 0.75) col = uPal[18];
    else col = tNoise(wp * 1.1) + j < 0.45 ? uPal[17] : uPal[16];
  } else if (k == 0) {
    float t = tNoise(wp * 0.45) + j;
    col = t < 0.36 ? uPal[0] : (t < 0.66 ? uPal[1] : uPal[2]);
  } else if (k == 1) {
    // Rock tops, styled like the forest boulders and the detailed ledge: half-tile blocks (4 cells)
    // with a pale rim on the sunny edges, darker joints, grain, and a patchy moss cap on most blocks.
    vec2 blk = floor(cell / 4.0);
    vec2 lc = cell - blk * 4.0;
    int lvl = blockLevel(blk) + 1;
    if (lc.x > 2.5 || lc.y > 2.5) lvl += 2;
    else if ((lc.x < 0.5 || lc.y < 0.5) && h < 0.6) lvl -= 1;
    if (h < 0.1) lvl -= 1; else if (h > 0.92) lvl += 1;
    float salt = floor(tHash(blk + 17.0) * 97.0);
    float moss = sin(cell.x * 0.9 + salt) + cos(cell.y * 0.8 + salt * 0.5) + j;
    col = tHash(blk + 31.0) > 0.2 && moss > -0.5 ? (moss > 0.6 ? uPal[3] : uPal[4]) : stoneTone(lvl);
  } else if (k == 2) {
    col = tNoise(wp * 0.8) < 0.35 ? uPal[8] : uPal[9];
  } else if (k == 3) {
    col = tNoise(wp * 1.2) + j < 0.5 ? uPal[11] : uPal[5];
  } else if (k == 4) {
    col = uPal[0];
  } else if (k == 5) {
    col = uPal[13];
  } else {
    // Rock faces: each half-tile block lit along its top course and sunny edge, shaded underneath and
    // in the joints, speckled, with a crack down some, and moss dripping from the caps above.
    vec2 blk = floor(cell / 4.0) + (an.x > 0.5 ? vec2(53.0, 0.0) : vec2(0.0));
    vec2 lc = cell - floor(cell / 4.0) * 4.0;
    int lvl = blockLevel(blk);
    if (lc.y > 2.5) lvl += 1; else if (lc.y < 0.5) lvl -= 1;
    if (lc.x > 2.5) lvl += 1; else if (lc.x < 0.5 && lc.y < 2.5 && h < 0.6) lvl -= 1;
    if (h < 0.1) lvl -= 1; else if (h > 0.92) lvl += 1;
    float salt = floor(tHash(blk + 17.0) * 97.0);
    float moss = sin(cell.x * 0.9 + salt) + cos(blk.y * 2.3 + salt * 0.5) + j;
    bool mossy = tHash(blk + 31.0) > 0.2;
    if (mod(salt, 3.0) < 0.5 && lc.y > 0.5 && lc.y < 2.5 && abs(lc.x - (1.0 + mod(salt, 2.0))) < 0.5) col = uPal[19];
    else if (mossy && lc.y > 2.5 && moss > 0.5) col = uPal[4];
    else if (mossy && lc.y > 1.5 && moss > 1.1 && h < 0.6) col = uPal[3];
    else col = stoneTone(lvl);
  }
  diffuseColor.rgb *= col;
}`,
      );
    // Grass kinds take the season's colours; every top face but water takes snow.
    patchSeason(shader, { surfExpr: '(int(vKind + 0.5) == 2 ? -1.0 : (int(vKind + 0.5) == 0 || int(vKind + 0.5) == 4 ? 1.0 : 0.0))' });
  };
  return material;
}
