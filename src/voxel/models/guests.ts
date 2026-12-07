import { PALETTE as P } from '../palette';
import { VoxelModel } from '../VoxelModel';
import type { GuestAccessory, KeepsakeId } from '@/config/guests';

/*
 * Voxel models for the cabin's guests (1 voxel = 1/16 tile): what each carries on the way in, the
 * keepsakes they leave, the wrapped thank-you gift, the guest bed's quilt drawn up over a sleeper,
 * and the book a guest reads in bed.
 */

const C = {
  canvas: 0x8a7a4a,
  canvasDark: 0x6a5c35,
  strap: 0x4a2c18,
  buckle: 0xe0b84a,
  roll: 0x5b6f4a,
  rollDark: 0x45563a,
  wood: 0xb98552,
  woodDark: 0x936338,
  woodLight: 0xcf9a62,
  iron: 0x34363c,
  ironLight: 0x51545c,
  glass: 0x9cc9e0,
  leather: 0x7a4d2b,
  leatherDark: 0x5e3a20,
  brass: P.brass,
  cream: 0xeee3c8,
  creamDark: 0xd2c4a0,
  paper: 0xb89a6a,
  paperDark: 0x9a7e52,
  twine: 0xe0d2a8,
  blanket: 0x5b7aa6,
  blanketDark: 0x405d86,
  navy: 0x1f2a48,
  navyLight: 0x2e3f6a,
  star: 0xf3ead2,
  glaze: 0x4d7a76,
  glazeDark: 0x365956,
  glazeLight: 0x6a9a92,
  straw: 0xcfb46a,
  red: 0xc0392b,
};

// ---- What guests carry ------------------------------------------------------------------------

/**
 * Something a guest carries, and where it hangs on them: `at` is the attachment point on the body
 * (voxels, with the hips at y = 6 and the torso's back at z = -2), `tilt` a turn about z.
 */
export function accessory(kind: GuestAccessory): { model: VoxelModel; at: [number, number, number]; tilt?: number } {
  switch (kind) {
    case 'backpack': {
      // A canvas pack with a rolled bedroll strapped across the top. Its front is against the back.
      const m = new VoxelModel(9, 11, 4, { x: 4.5, y: 0, z: 4 });
      m.box(1, 0, 0, 7, 7, 3, (_x, y) => (y === 4 ? C.canvasDark : C.canvas));
      m.box(2, 1, 0, 6, 3, 0, C.canvasDark); // pocket
      m.set(4, 3, 0, C.buckle);
      for (const x of [2, 6]) m.box(x, 0, 3, x, 7, 3, C.strap);
      m.box(0, 8, 0, 8, 10, 3, (x, y, z) => (x === 0 || x === 8 ? C.rollDark : (y + z) % 3 === 0 ? C.rollDark : C.roll));
      m.box(2, 8, 0, 2, 10, 3, C.strap);
      m.box(6, 8, 0, 6, 10, 3, C.strap);
      return { model: m, at: [0, 5, -2] };
    }
    case 'easel': {
      // A folded easel: two long legs with a crossbar, a small canvas board strapped between them.
      const m = new VoxelModel(8, 19, 2, { x: 4, y: 0, z: 2 });
      for (const x of [0, 7]) m.box(x, 0, 0, x, 18, 0, (_x, y) => (y % 6 === 0 ? C.woodDark : C.wood));
      m.box(0, 3, 0, 7, 3, 0, C.woodDark);
      m.box(1, 9, 1, 6, 16, 1, (x, y) => (x === 1 || x === 6 || y === 9 || y === 16 ? C.woodLight : y > 12 ? 0x86c3cc : 0x6a843c));
      m.box(2, 12, 1, 3, 12, 1, 0xe0782e); // a dab of paint
      return { model: m, at: [0, 4, -2] };
    }
    case 'binoculars': {
      // Binoculars on a strap round the neck, hanging on the chest.
      const m = new VoxelModel(6, 7, 3, { x: 3, y: 0, z: 0 });
      m.box(0, 0, 0, 1, 2, 2, C.iron);
      m.box(4, 0, 0, 5, 2, 2, C.iron);
      m.box(2, 1, 0, 3, 1, 1, C.ironLight);
      m.set(0, 0, 2, C.glass);
      m.set(5, 0, 2, C.glass);
      for (const x of [1, 4]) m.box(x, 3, 0, x, 6, 0, C.strap);
      return { model: m, at: [0, 6, 2] };
    }
    case 'satchel': {
      // A leather satchel at the hip, its strap over the shoulder.
      const m = new VoxelModel(3, 13, 6, { x: 1.5, y: 0, z: 3 });
      m.box(0, 0, 0, 2, 4, 5, (_x, y) => (y === 4 ? C.leatherDark : C.leather));
      m.box(0, 2, 2, 0, 2, 3, C.buckle);
      m.box(1, 5, 2, 1, 12, 2, C.strap);
      return { model: m, at: [-5, 3, 0] };
    }
    case 'telescope': {
      // A brass-capped telescope in a leather case, slung across the back.
      const m = new VoxelModel(3, 16, 3, { x: 1.5, y: 0, z: 3 });
      m.box(0, 0, 0, 2, 15, 2, (_x, y) => (y < 2 || y > 13 ? C.brass : y % 5 === 0 ? C.leatherDark : C.leather));
      m.set(1, 15, 1, C.glass);
      return { model: m, at: [2, 3, -2], tilt: 0.55 };
    }
    case 'crate': {
      // A slatted crate of pots on the back, their rims showing over the top.
      const m = new VoxelModel(9, 9, 5, { x: 4.5, y: 0, z: 5 });
      m.box(0, 0, 0, 8, 6, 4, (_x, y) => (y % 3 === 2 ? C.woodDark : C.wood));
      m.box(1, 1, 1, 7, 6, 3, C.woodDark);
      for (const x of [1, 5]) m.box(x, 6, 1, x + 2, 8, 3, (_x, y) => (y === 8 ? P.terracottaLight : P.terracotta));
      m.box(2, 8, 2, 2, 8, 2, P.potSoil);
      m.box(6, 8, 2, 6, 8, 2, P.potSoil);
      for (const x of [2, 6]) m.box(x, 0, 4, x, 6, 4, C.strap);
      return { model: m, at: [0, 5, -2] };
    }
  }
}

/** An open book held up to read in bed. Pivot at the spine's middle. */
export function openBook(): VoxelModel {
  const m = new VoxelModel(10, 2, 6, { x: 5, y: 0, z: 3 });
  m.box(0, 0, 0, 9, 0, 5, 0x9c3b2e); // cover
  m.box(1, 1, 0, 4, 1, 5, (_x, _y, z) => (z % 2 ? C.cream : C.creamDark));
  m.box(5, 1, 0, 8, 1, 5, (_x, _y, z) => (z % 2 ? C.cream : C.creamDark));
  return m;
}

/**
 * The guest bed's quilt drawn up over whoever's in it, a little above the made bed's blanket. Same
 * size and pivot as the bed model (voxel/models/interior.ts), so it goes where the bed is.
 */
export function guestQuilt(): VoxelModel {
  const m = new VoxelModel(30, 14, 34);
  const check = (x: number, _y: number, z: number) => (((x >> 2) + (z >> 2)) % 2 ? C.blanket : C.blanketDark);
  m.box(1, 8, 12, 28, 12, 31, check);
  m.box(1, 4, 32, 28, 12, 33, C.blanketDark); // over the foot
  for (const x of [0, 29]) m.box(x, 4, 12, x, 12, 33, C.blanketDark); // down the sides
  m.box(1, 12, 12, 28, 12, 13, C.cream); // the sheet turned down
  return m;
}

// ---- The thank-you gift -----------------------------------------------------------------------

/** A box wrapped in brown paper and tied with twine, a folded note tucked under it. Pivot at the base's centre. */
export function giftParcel(): VoxelModel {
  const m = new VoxelModel(7, 5, 6);
  m.box(0, 0, 0, 6, 3, 5, (x, y, z) => ((x + y + z) % 4 === 0 ? C.paperDark : C.paper));
  m.box(3, 0, 0, 3, 3, 5, C.twine);
  m.box(0, 3, 3, 6, 3, 3, C.twine);
  m.box(0, 0, 3, 0, 3, 3, C.twine);
  m.box(2, 4, 2, 4, 4, 3, C.twine); // the bow
  m.set(5, 0, 5, C.cream); // the note
  m.set(6, 0, 5, C.cream);
  return m;
}

// ---- Keepsakes --------------------------------------------------------------------------------

/**
 * A guest's keepsake. Pictures hang flat against a wall, facing +z, pivoted at the middle of their
 * bottom edge on the wall; the bird and the vase stand on furniture, pivoted at the base's centre.
 */
export function keepsake(id: KeepsakeId): VoxelModel {
  switch (id) {
    case 'painting':
      return framed(16, 12, C.woodLight, C.woodDark, (x, y) => {
        // The valley at dawn: a pale sky, the ridge, dark pines and the river winding down.
        const ridge = 6 + Math.round(Math.sin(x * 0.7) * 1.2 + (x > 8 ? 1 : 0));
        if (y > ridge) return y > 8 ? 0xd8c8a8 : 0xa9b8c4;
        const river = Math.abs(x - 7 - Math.round(Math.sin(y) * 1.5)) < 1;
        if (river && y < 4) return 0x6a98a8;
        if (y > ridge - 2) return 0x5c6a72;
        return (x * 3 + y) % 5 === 0 ? 0x274328 : y < 2 ? 0x4d6630 : 0x37552f;
      });
    case 'trailMap':
      return framed(12, 10, C.woodDark, C.leatherDark, (x, y) => {
        // Parchment with contour lines, a blue stream and a dashed red trail over the ridge.
        if (Math.abs(x - 2 - (y >> 1)) < 1) return 0x6a98a8;
        const trail = Math.round(1 + y * 0.9 + Math.sin(y * 1.3) * 1.5);
        if (x === trail && y % 2 === 0) return C.red;
        if ((x + 2 * y) % 7 === 0) return C.paperDark;
        return C.cream;
      });
    case 'starChart':
      return framed(12, 12, C.brass, 0x9a7428, (x, y) => {
        // Night blue, scattered stars, and one constellation joined up.
        const stars = [[2, 8], [4, 9], [6, 7], [8, 8], [6, 4]];
        if (stars.some(([sx, sy]) => sx === x && sy === y)) return C.star;
        if ((x * 7 + y * 13) % 17 === 0) return 0xb8b2a6;
        if (y === 8 && x > 2 && x < 8 && x !== 4 && x !== 6) return 0x5b6f9e;
        return (x + y) % 5 === 0 ? C.navyLight : C.navy;
      });
    case 'pressedFlowers':
      return framed(10, 12, C.cream, C.creamDark, (x, y) => {
        // Three pressed flowers on a cream mat: stems and leaves, a bloom at the top of each.
        const stems = [[2, 0xd98aa0], [5, 0x9e92b0], [7, 0xbfae5c]] as const;
        for (const [sx, bloom] of stems) {
          const top = 6 + (sx % 3);
          if (x === sx && y < top) return y === 3 ? 0x6a843c : 0x4f6c30;
          if (Math.abs(x - sx) <= 1 && Math.abs(y - top) <= 1 && (x === sx || y === top)) return bloom;
          if (x === sx + 1 && y === 2) return 0x6a843c;
        }
        return C.cream;
      });
    case 'carvedBird': {
      // A little wooden bird on a round base, its head up and tail cocked.
      const m = new VoxelModel(6, 6, 4);
      m.box(1, 0, 0, 4, 0, 3, C.woodDark);
      m.box(1, 1, 1, 4, 3, 2, C.wood);
      m.box(4, 3, 1, 5, 4, 2, C.woodLight); // head
      m.set(5, 4, 1, C.iron); // eye
      m.box(0, 3, 1, 0, 4, 2, C.woodDark); // tail
      m.box(2, 3, 0, 3, 3, 0, C.woodDark); // wings
      m.box(2, 3, 3, 3, 3, 3, C.woodDark);
      return m;
    }
    case 'vase': {
      // A teal-glazed vase with a few dried grasses.
      const m = new VoxelModel(5, 11, 5);
      m.box(1, 0, 1, 3, 0, 3, C.glazeDark);
      m.box(0, 1, 0, 4, 4, 4, (x, y, z) => (y === 4 || x === 0 || z === 0 ? C.glazeLight : C.glaze));
      for (const [x, z] of [[0, 0], [4, 0], [0, 4], [4, 4]]) m.grid.clear(x, 1, z);
      m.box(1, 5, 1, 3, 5, 3, C.glazeDark);
      m.box(1, 6, 1, 3, 6, 3, C.glaze);
      m.grid.clear(2, 6, 2);
      m.box(2, 6, 2, 2, 9, 2, C.straw);
      m.box(1, 7, 2, 1, 10, 2, C.straw);
      m.box(3, 7, 1, 3, 9, 1, C.straw);
      m.set(1, 10, 1, 0xe0d2a8);
      return m;
    }
  }
}

/**
 * A picture `w` × `h` voxels inside a one-voxel frame, a voxel thick and facing +z. `paint` gets each
 * picture voxel's (x, y) from its bottom-left corner.
 */
function framed(w: number, h: number, frame: number, frameDark: number, paint: (x: number, y: number) => number): VoxelModel {
  const m = new VoxelModel(w + 2, h + 2, 2, { x: (w + 2) / 2, y: 0, z: 0 });
  m.box(0, 0, 0, w + 1, h + 1, 0, frameDark); // backing
  m.box(0, 0, 1, w + 1, h + 1, 1, (x, y) => (y === 0 || x === w + 1 ? frameDark : frame));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m.set(x + 1, y + 1, 1, paint(x, y));
  return m;
}
