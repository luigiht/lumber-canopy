import * as THREE from 'three';
import { PALETTE as P } from '@/voxel/palette';
import { toonMaterial } from '@/engine/toon';
import type { Terrain } from './terrain';
import type { FarTerrain } from './farTerrain';

/**
 * Stream and waterfalls. The water is a greedy-meshed voxel volume; a small shader patch adds
 * drifting ripple bands and sparkles on top faces and falling streaks on vertical faces,
 * quantised to the voxel grid so it stays pixel-crisp.
 */
export class Water {
  readonly group = new THREE.Group();
  private readonly uniforms = {
    uTime: { value: 0 },
    uFoam: { value: new THREE.Color(P.foam) },
    uSky: { value: new THREE.Color(P.waterSky) },
    /** Where each fall lands (x, y, z) and its half width (w), for churning foam on the pool. */
    uFalls: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] },
    /** Flow time: advances faster in spring and slower in winter, so ripples and falls change pace smoothly. */
    uFlowT: { value: 0 },
    /** Season colour multiplier (1 = the palette's own blue). */
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    /** Winter ice: frozen edges (the centre keeps flowing) and iced columns on the falls, 0..1. */
    uIce: { value: 0 },
    /** Distance from the stream's centre line in half-widths, per terrain column; and where the map sits. */
    uStream: { value: null as THREE.DataTexture | null },
    uStreamMap: { value: new THREE.Vector3() },
  };
  private flow = 1;
  /** How fast this water drifts compared with the river (a lake barely moves). */
  flowScale = 1;
  private ice = 0;
  private readonly splash: Splash;
  private readonly mist: FallMist;

  constructor(terrain: Terrain, far: FarTerrain) {
    const { steps, halfWidth } = terrain.cfg.stream;
    // Each fall: where it lands, and the height it drops from.
    const falls: Fall[] = [];
    for (let s = 0; s < steps.length - 1; s++) {
      const z = steps[s].zBelow + 0.15;
      falls.push({ base: new THREE.Vector3(terrain.streamXAt(z), steps[s + 1].level, z), top: steps[s].level, halfWidth });
    }
    falls.slice(0, 2).forEach((f, i) => this.uniforms.uFalls.value[i].set(f.base.x, f.base.y, f.base.z, f.halfWidth));

    // How far each terrain column is from the centre line, for the ice creeping in from the banks.
    const n = terrain.cols;
    const dist = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) dist[i] = Math.min(4, terrain.streamDist[i] / halfWidth);
    const tex = new THREE.DataTexture(dist, n, n, THREE.RedFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    this.uniforms.uStream.value = tex;
    this.uniforms.uStreamMap.value.set(-terrain.cfg.size / 2, -terrain.cfg.size / 2, terrain.cfg.size);

    const makeMaterial = (stream: THREE.DataTexture, map: THREE.Vector3) => {
      const material = toonMaterial();
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, this.uniforms);
        shader.uniforms.uStream = { value: stream };
        shader.uniforms.uStreamMap = { value: map };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
          .replace(
            '#include <worldpos_vertex>',
            '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);',
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uTime;
uniform vec3 uFoam;
uniform vec3 uSky;
uniform vec4 uFalls[2];
uniform float uFlowT;
uniform vec3 uTint;
uniform float uIce;
uniform sampler2D uStream;
uniform vec3 uStreamMap;
varying vec3 vWPos;
varying vec3 vWNrm;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`,
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
{
  float top = step(0.5, vWNrm.y);
  vec3 col = diffuseColor.rgb;
  // Top: bands drifting downstream (+z) plus twinkling highlight voxels.
  vec2 cell = floor(vWPos.xz * 16.0);
  float band = sin((cell.y / 16.0 - uFlowT * 0.9) * 7.0 + sin(cell.x / 16.0 * 3.1) * 1.6);
  col *= mix(1.0, 1.0 + 0.18 * step(0.35, band), top);
  float tw = h21(cell + floor(uFlowT * 3.0) * 0.37);
  col = mix(col, uFoam, top * step(0.975, tw) * 0.85);
  // Churning foam on the pool below each fall: dense at the foot, bubbling and thinning downstream.
  for (int f = 0; f < 2; f++) {
    vec4 F = uFalls[f];
    if (F.w <= 0.0 || abs(vWPos.y - F.y) > 0.3) continue;
    vec2 d = vec2((vWPos.x - F.x) / (F.w + 0.4), (vWPos.z - F.z) / 1.4);
    float near = 1.0 - length(d);
    if (near <= 0.0) continue;
    float churn = h21(cell * 0.5 + floor(uFlowT * 6.0 + h21(cell) * 4.0) * 0.61);
    col = mix(col, uFoam, top * step(1.0 - near * 0.9, churn));
    col = mix(col, uSky, top * (1.0 - step(1.0 - near * 0.9, churn)) * near * 0.5);
  }
  // Sides: streaks falling at each column's own speed, bright dashes and darker gaps.
  float sx = floor((vWPos.x + vWPos.z) * 16.0);
  float speed = 1.4 + h21(vec2(sx, 3.0)) * 1.6;
  vec2 sc = vec2(sx, floor((vWPos.y + uFlowT * speed) * 12.0));
  float s = h21(sc);
  col = mix(col, uFoam, (1.0 - top) * step(0.74, s) * 0.8);
  col *= mix(1.0, 0.82, (1.0 - top) * step(s, 0.1));
  col *= uTint;
  // Ice: the banks freeze inwards while the centre keeps flowing, and some columns of the falls freeze.
  if (uIce > 0.01) {
    float sd = texture2D(uStream, (vWPos.xz - uStreamMap.xy) / uStreamMap.z).r;
    float iceTop = top * step(1.0 - uIce * 0.5, sd + (h21(cell * 0.25) - 0.5) * 0.12);
    float iceFall = (1.0 - top) * step(h21(vec2(sx, 9.0)), uIce * 0.6);
    vec3 iceCol = mix(vec3(0.74, 0.84, 0.9), vec3(0.9, 0.94, 0.97), step(0.72, h21(cell * 0.5 + 3.0)));
    col = mix(col, iceCol, max(iceTop, iceFall));
  }
  diffuseColor.rgb = col;
}`,
          );
      };
      return material;
    };

    const mesh = new THREE.Mesh(terrain.buildWaterGeometry(), makeMaterial(tex, this.uniforms.uStreamMap.value));
    mesh.receiveShadow = true;
    mesh.name = 'water';
    this.group.add(mesh);

    const farDist = Float32Array.from(far.streamDist, (d) => Math.min(4, d / halfWidth));
    const farTex = new THREE.DataTexture(farDist, far.n, far.n, THREE.RedFormat, THREE.FloatType);
    farTex.minFilter = farTex.magFilter = THREE.NearestFilter;
    farTex.needsUpdate = true;
    const farMesh = new THREE.Mesh(
      far.buildWaterGeometry(),
      makeMaterial(farTex, new THREE.Vector3(-far.half, -far.half, terrain.cfg.farSize)),
    );
    farMesh.receiveShadow = true;
    farMesh.name = 'far-water';
    this.group.add(farMesh);

    this.splash = new Splash(falls);
    this.mist = new FallMist(falls);
    // Water without falls (the lake) has no spray, which would otherwise sit unused at the origin.
    this.splash.mesh.visible = this.mist.mesh.visible = falls.length > 0;
    this.group.add(this.splash.mesh, this.mist.mesh);
  }

  /** `night` is 0 in full day, 1 at deep night: the spray and mist fade into the dark. */
  update(dt: number, time: number, night = 0) {
    this.uniforms.uTime.value = time;
    this.uniforms.uFlowT.value += dt * this.flow * this.flowScale;
    // Fewer droplets and less spray as the falls ice over.
    this.splash.update(dt * this.flow, night);
    this.splash.mesh.count = Math.round(this.splash.capacity * (1 - this.ice * 0.6));
    this.mist.update(dt, night);
  }

  /** Season look: colour multiplier, flow speed (1 = normal) and ice (0..1). */
  setSeason(tint: THREE.Color, flow: number, ice: number) {
    this.uniforms.uTint.value.set(tint.r, tint.g, tint.b);
    this.flow = flow;
    this.ice = ice;
    this.uniforms.uIce.value = ice;
  }
}

/** A waterfall: where it lands (its foot, on the lower pool), the level it falls from, and its half width. */
interface Fall {
  base: THREE.Vector3;
  top: number;
  halfWidth: number;
}

/**
 * Voxel spray: droplets hopping up from the foot of each fall in foam white and aqua, big and small,
 * and drips peeling off the falling sheet. Snapped to the voxel grid so they read as voxels.
 */
class Splash {
  readonly mesh: THREE.InstancedMesh;
  private readonly count = 240;
  get capacity() {
    return this.count;
  }
  private readonly material: THREE.MeshLambertMaterial;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly size: Float32Array;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly sc = new THREE.Vector3();
  private readonly p = new THREE.Vector3();

  constructor(private readonly falls: Fall[]) {
    const geo = new THREE.BoxGeometry(1 / 16, 1 / 16, 1 / 16);
    // No depth written: the ink-outline pass works from depth, so tiny droplets would each get a dark
    // border. Drawn after the scene instead, so nothing behind paints over them.
    this.material = new THREE.MeshLambertMaterial({ color: 0xffffff, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, this.material, this.count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.renderOrder = 3;
    this.mesh.name = 'splash';
    this.pos = new Float32Array(this.count * 3);
    this.vel = new Float32Array(this.count * 3);
    this.life = new Float32Array(this.count);
    this.size = new Float32Array(this.count);
    const foam = new THREE.Color(P.foam);
    const sky = new THREE.Color(P.waterSky);
    const light = new THREE.Color(P.waterLight);
    for (let i = 0; i < this.count; i++) {
      const r = Math.random();
      this.mesh.setColorAt(i, r < 0.6 ? foam : r < 0.88 ? sky : light);
      // Mostly single voxels, some chunkier droplets.
      this.size[i] = Math.random() < 0.22 ? 1.6 : 1;
      this.respawn(i, Math.random());
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  private respawn(i: number, age = 0) {
    if (!this.falls.length) return;
    const f = this.falls[i % this.falls.length];
    const across = (Math.random() - 0.5) * f.halfWidth * 2;
    // One in four is a drip peeling off the face of the fall; the rest burst up from its foot.
    if (i % 4 === 3) {
      this.pos[i * 3] = f.base.x + across;
      this.pos[i * 3 + 1] = f.base.y + Math.random() * (f.top - f.base.y);
      this.pos[i * 3 + 2] = f.base.z + 0.05;
      this.vel[i * 3] = (Math.random() - 0.5) * 0.3;
      this.vel[i * 3 + 1] = -0.5 - Math.random();
      this.vel[i * 3 + 2] = 0.3 + Math.random() * 0.5;
    } else {
      this.pos[i * 3] = f.base.x + across * 0.9;
      this.pos[i * 3 + 1] = f.base.y;
      this.pos[i * 3 + 2] = f.base.z + Math.random() * 0.35;
      this.vel[i * 3] = (Math.random() - 0.5) * 0.9;
      this.vel[i * 3 + 1] = 0.9 + Math.random() * 1.5;
      this.vel[i * 3 + 2] = 0.15 + Math.random() * 0.9;
    }
    this.life[i] = age;
  }

  update(dt: number, night: number) {
    if (!this.falls.length) return;
    // Dimmer in the dark, so the spray doesn't glow at night.
    this.material.color.setScalar(1 - 0.6 * night);
    const step = Math.min(dt, 0.05);
    const g = 16;
    for (let i = 0; i < this.count; i++) {
      this.life[i] += step * 1.2;
      this.vel[i * 3 + 1] -= 5.5 * step;
      this.pos[i * 3] += this.vel[i * 3] * step;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * step;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * step;
      const f = this.falls[i % this.falls.length];
      if (this.life[i] >= 1 || this.pos[i * 3 + 1] < f.base.y - 0.05) this.respawn(i);
      this.p.set(Math.round(this.pos[i * 3] * g) / g, Math.round(this.pos[i * 3 + 1] * g) / g, Math.round(this.pos[i * 3 + 2] * g) / g);
      const s = this.size[i] * (1 - this.life[i] * 0.55);
      this.sc.set(s, s, s);
      this.m.compose(this.p, this.q, this.sc);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** How see-through the mist at the falls is by day. */
const MIST_OPACITY = 0.16;

/** Soft, blocky mist billowing up from the foot of each fall: pale translucent cubes that rise, swell and fade. */
class FallMist {
  readonly mesh: THREE.InstancedMesh;
  private readonly count = 36;
  private readonly material: THREE.MeshLambertMaterial;
  private readonly pos: Float32Array;
  private readonly life: Float32Array;
  private readonly speed: Float32Array;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly sc = new THREE.Vector3();
  private readonly p = new THREE.Vector3();

  constructor(private readonly falls: Fall[]) {
    const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    // Lit like everything else (so it darkens at night) and fading further after dusk.
    this.material = new THREE.MeshLambertMaterial({ color: P.foam, transparent: true, opacity: MIST_OPACITY, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, this.material, this.count);
    this.mesh.castShadow = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = 'fall-mist';
    this.pos = new Float32Array(this.count * 3);
    this.life = new Float32Array(this.count);
    this.speed = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) this.respawn(i, Math.random());
  }

  private respawn(i: number, age = 0) {
    if (!this.falls.length) return;
    const f = this.falls[i % this.falls.length];
    this.pos[i * 3] = f.base.x + (Math.random() - 0.5) * f.halfWidth * 2.2;
    this.pos[i * 3 + 1] = f.base.y + 0.05;
    this.pos[i * 3 + 2] = f.base.z + Math.random() * 0.5;
    this.speed[i] = 0.25 + Math.random() * 0.3;
    this.life[i] = age;
  }

  update(dt: number, night: number) {
    if (!this.falls.length) return;
    this.material.opacity = MIST_OPACITY * (1 - 0.8 * night);
    const step = Math.min(dt, 0.05);
    for (let i = 0; i < this.count; i++) {
      this.life[i] += step * 0.35;
      this.pos[i * 3 + 1] += this.speed[i] * step;
      this.pos[i * 3 + 2] += 0.12 * step; // drifting downstream
      if (this.life[i] >= 1) this.respawn(i);
      const t = this.life[i];
      // Swells as it rises, then shrinks away as it fades.
      const s = Math.sin(Math.PI * t) * (0.8 + t);
      this.p.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      this.sc.set(s, s, s);
      this.m.compose(this.p, this.q, this.sc);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
