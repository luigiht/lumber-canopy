/**
 * Renders every potted plant's voxel model (the one the game draws) straight from the front, lit from
 * the top left like the pixel icons, one PNG per species. pixelize.py turns them into the pixel icons
 * in src/ui/pixelIcons.ts.
 *
 * Needs the dev server running (`pnpm dev`) and Playwright, which isn't one of the game's
 * dependencies: install `playwright-core` anywhere (and a Chromium with `npx playwright install
 * chromium`), then point at it:
 *   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core/index.mjs \
 *     node scripts/plant-icons/render.mjs [url] [outDir]
 * Set CHROMIUM to a Chromium executable to use that browser instead of Playwright's own.
 */
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] ?? 'http://localhost:3000/game';
const outDir = process.argv[3] ?? 'scripts/plant-icons/renders';
/** Each species' look (see plantVariant): the most recognisable one, closest to the reference atlas. */
const LOOK = { aloe: 2, begonia: 0, cactus: 1, calathea: 0, fern: 1, fiddle: 1, hoya: 1, lavender: 2, lily: 1, monstera: 1, orchid: 1, paradise: 0, pearls: 1, peperomia: 1, pothos: 1, snake: 2, spider: 0 };
/** Icon size (with its outline): pixelize.py must use the same. Rendered at 6 pixels per icon pixel. */
const ICON = Number(process.env.ICON_SIZE ?? 16);
const SIZE = (ICON - 2) * 6;

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__engine, null, { timeout: 120000 });
const pngs = await page.evaluate(
  ({ SIZE, LOOK }) => {
    // The game's own modules, from the dev bundle.
    let req;
    self.webpackChunk_N_E.push([[Symbol('plant-icons')], {}, (r) => (req = r)]);
    const mods = Object.values(req.c).map((m) => m.exports);
    const THREE = mods.find((m) => m && m.WebGLRenderer && m.OrthographicCamera);
    const { pottedPlant } = mods.find((m) => m && m.pottedPlant);
    const { meshModel } = mods.find((m) => m && m.meshModel && m.greedyMesh);
    const { toonMaterial } = mods.find((m) => m && m.toonMaterial && m.patchToonShadows);
    const { SPECIES_IDS } = mods.find((m) => m && m.SPECIES_IDS && m.potStage);

    const canvas = document.createElement('canvas');
    const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setSize(SIZE, SIZE, false);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.setClearColor(0x000000, 0);
    const out = {};
    for (const sp of SPECIES_IDS) {
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6a5a48, 1.6));
      const sun = new THREE.DirectionalLight(0xffffff, 2.4);
      sun.position.set(-1.0, 2.2, 1.6); // top left of the view
      scene.add(sun);
      const mesh = new THREE.Mesh(meshModel(pottedPlant(sp, 3, 'terracotta', LOOK[sp] ?? 0)), toonMaterial());
      scene.add(mesh);
      const box = new THREE.Box3().setFromObject(mesh);
      const c = box.getCenter(new THREE.Vector3());
      // Straight from the front: a simple, flat pixel-art view of the plant in its pot.
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
      cam.position.copy(c).addScaledVector(new THREE.Vector3(0, 0, 1), 20);
      cam.lookAt(c);
      cam.updateMatrixWorld();
      let ext = 0;
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z]) {
            const p = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse);
            ext = Math.max(ext, Math.abs(p.x), Math.abs(p.y));
          }
      const h = ext * 1.04;
      Object.assign(cam, { left: -h, right: h, top: h, bottom: -h });
      cam.updateProjectionMatrix();
      r.render(scene, cam);
      out[sp] = canvas.toDataURL('image/png');
    }
    return out;
  },
  { SIZE, LOOK },
);
fs.mkdirSync(outDir, { recursive: true });
for (const [sp, data] of Object.entries(pngs)) fs.writeFileSync(path.join(outDir, `${sp}.png`), Buffer.from(data.split(',')[1], 'base64'));
console.log(`Rendered ${Object.keys(pngs).length} plants to ${outDir}`);
await browser.close();
