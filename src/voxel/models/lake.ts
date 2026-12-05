import { VoxelModel, shades } from '../VoxelModel';
import { PALETTE as P } from '../palette';
import { hash3 as hash } from '../rng';

/**
 * The canoe and the lake area's buildings: jetties and market stalls. Units are voxels (1/16 tile).
 * Each model faces +z unless it says otherwise.
 */

const ROPE = 0xd9c48a;
const ROPE_DARK = 0xb89c5e;
const CREAM = 0xeee4cc;
const TERRACOTTA = 0xb5653a;
const TERRACOTTA_DARK = 0x8f4a2a;

/**
 * The driftwood canoe: a long, low hull, open on top, bow and stern raised a little, lashed with
 * rope in two places, with floorboards inside and a plank seat amidships. 36 long (z), 9 wide. Its
 * pivot is the middle of the hull's bottom, which sits at the water line, so the water never shows
 * inside it.
 */
export function canoe(): VoxelModel {
  const L = 36;
  const W = 9;
  const m = new VoxelModel(W, 7, L, { x: W / 2, y: 0, z: L / 2 });
  const wood = shades([P.honey, P.honeyLight, P.honey, 0xa36d3c]);
  for (let z = 0; z < L; z++) {
    // Half width tapering to the pointed ends.
    const t = (z - (L - 1) / 2) / ((L - 1) / 2);
    const half = Math.max(0.6, 4 * Math.sqrt(Math.max(0, 1 - t ** 4)));
    const end = Math.abs(t) > 0.82 ? 1 : 0;
    const x0 = Math.round(4 - half);
    const x1 = Math.round(4 + half);
    const top = 3 + end + (Math.abs(t) > 0.94 ? 1 : 0);
    for (let x = x0; x <= x1; x++)
      for (let y = 0; y <= top; y++) {
        const wall = x === x0 || x === x1 || y === 0 || Math.abs(t) > 0.86;
        // Floorboards over the bottom, so the hull is dry inside.
        if (!wall && y === 1) m.set(x, y, z, x % 2 ? P.walnut : P.honeyLight);
        if (!wall) continue;
        m.set(x, y, z, y === top ? P.walnut : wood);
      }
  }
  // Rope lashings round the hull, and the seat plank across the middle.
  for (const z of [9, 26]) for (let x = 0; x < W; x++) for (let y = 0; y <= 4; y++) if (m.grid.filled(x, y, z)) m.set(x, y, z, y % 2 ? ROPE : ROPE_DARK);
  m.box(1, 3, 17, 7, 3, 19, P.walnut);
  return m;
}

/** A paddle: a long shaft with a broad blade at the bottom. Held in the hand, pivot at the grip. */
export function paddle(): VoxelModel {
  const m = new VoxelModel(3, 22, 1, { x: 1.5, y: 16, z: 0.5 });
  m.box(1, 6, 0, 1, 21, 0, P.honeyLight);
  m.box(0, 0, 0, 2, 6, 0, (_x, y) => (y === 0 ? P.walnutDark : P.honey));
  m.box(0, 21, 0, 2, 21, 0, P.walnut);
  return m;
}

/**
 * A jetty: plank deck `length` tiles long along x, on posts that go down into the water. The pivot is
 * the middle of the deck's top, so it's placed at the deck's standing height.
 */
export function jetty(length: number): VoxelModel {
  const sx = Math.round(length * 16);
  const sz = 11;
  const m = new VoxelModel(sx, 14, sz, { x: sx / 2, y: 14, z: sz / 2 });
  // Crosswise planks, with the bridge's varied timber, seams, knots and nail heads.
  for (let x = 0; x < sx; x++) {
    const plank = Math.floor(x / 4);
    const seam = x % 4 === 3;
    const t = hash(plank, 3, 7);
    const tone = t < 0.3 ? P.honey : t < 0.6 ? P.honeyLight : t < 0.85 ? P.walnut : P.honey;
    m.box(x, 12, 0, x, 12, sz - 1, P.walnutDark);
    for (let z = 0; z < sz; z++) {
      let color: number = seam ? P.walnutDark : tone;
      if (!seam && hash(x, z, 5) < 0.04) color = P.walnutDark;
      if (x % 4 === 1 && (z === 1 || z === sz - 2)) color = P.charcoal;
      m.set(x, 13, z, color);
    }
  }
  // Stringers, cross beams and water-worn posts support the deck.
  m.box(0, 10, 1, sx - 1, 11, 1, P.walnutDark);
  m.box(0, 10, sz - 2, sx - 1, 11, sz - 2, P.walnutDark);
  const posts = new Set<number>([sx - 3]);
  for (let x = 1; x < sx; x += 14) posts.add(x);
  for (const x of posts) {
    m.box(x, 9, 0, x + 1, 9, sz - 1, P.walnutDark);
    for (const z of [0, sz - 1])
      m.box(x, 0, z, x + 1, 11, z, (_x, y) => (y >= 9 && y <= 10 ? P.mossDark : y < 3 ? P.barkDark : P.walnut));
  }
  return m;
}

/**
 * A market stall: a counter under a striped awning on four posts, a painted sign, and its goods
 * on the counter. Faces +z (the shopper stands in front). 34 wide.
 */
export function marketStall(awning: number, goods: 'plants' | 'goods'): VoxelModel {
  const sx = 34;
  const m = new VoxelModel(sx, 40, 24, { x: sx / 2, y: 0, z: 12 });
  const plank = shades([P.honey, P.honeyLight, 0xa36d3c]);
  // Counter: a box of boards with a darker top.
  m.box(0, 0, 12, sx - 1, 11, 19, (x, y) => (y % 4 === 3 ? P.walnut : plank(x, y, 12)));
  m.box(0, 12, 11, sx - 1, 12, 20, P.walnut);
  // Posts.
  for (const x of [0, sx - 2]) {
    m.box(x, 0, 2, x + 1, 36, 3, P.walnutDark);
    m.box(x, 0, 20, x + 1, 30, 21, P.walnutDark);
  }
  // Awning sloping from the back posts down to the front, in stripes, with a scalloped edge.
  for (let z = 0; z <= 23; z++) {
    const y = 37 - Math.round((z * 7) / 23);
    m.box(0, y, z, sx - 1, y, z, (x) => (x % 8 < 4 ? awning : CREAM));
  }
  for (let x = 0; x < sx; x++) if (x % 4 < 2) m.set(x, 29, 23, x % 8 < 4 ? awning : CREAM);
  // A sign board under the front of the awning.
  m.box(9, 25, 22, 24, 28, 22, P.honeyLight);
  m.box(11, 26, 23, 22, 27, 23, goods === 'plants' ? P.leafDark : P.walnutDark);

  if (goods === 'plants') {
    // Potted plants along the counter: green tufts, some with purple spikes or orange fruit.
    [2, 8, 14, 20, 26].forEach((x, i) => {
      m.box(x, 13, 13, x + 3, 15, 16, (_x, y) => (y === 15 ? TERRACOTTA_DARK : TERRACOTTA));
      m.box(x, 16, 13, x + 3, 18, 16, shades([P.leaf, P.leafLight, P.leafDark], i));
      if (i === 1 || i === 4) for (const dx of [0, 2]) m.box(x + dx + 1, 19, 14, x + dx + 1, 21, 14, 0x8a6bb8);
      if (i === 2) {
        m.set(x + 1, 18, 17, 0xe8872a);
        m.set(x + 3, 17, 15, 0xe8872a);
      }
    });
    // Seed packets in a tray at the front.
    m.box(4, 13, 18, 29, 13, 19, P.walnutDark);
    for (let x = 5; x < 29; x += 3) m.box(x, 14, 18, x + 1, 15, 18, [0xd9b35a, 0xc2553f, 0x9e92b0, 0x7a9a48][(x / 3) % 4 | 0]);
  } else {
    // Coils of rope, a crate of glass jars, a stack of metal and a box of nails.
    m.box(2, 13, 13, 7, 15, 17, (x, y, z) => ((x + y + z) % 2 ? ROPE : ROPE_DARK));
    m.box(10, 13, 12, 16, 17, 18, (x, y) => (y === 17 ? P.walnutDark : (x + y) % 3 ? P.honey : P.walnut));
    for (const x of [11, 13, 15]) m.box(x, 18, 14, x, 19, 16, 0x9fc6cc);
    m.box(19, 13, 13, 25, 14, 17, P.stoneLight);
    m.box(20, 15, 14, 24, 15, 16, P.stone);
    m.box(27, 13, 13, 31, 15, 17, P.walnut);
    m.box(28, 16, 14, 30, 16, 16, 0x9a9a9a);
  }
  // Crates stacked beside the counter.
  m.box(1, 0, 21, 6, 5, 23, (_x, y) => (y === 5 ? P.walnut : P.honey));
  return m;
}
