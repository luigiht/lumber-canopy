import { VoxelModel } from '../VoxelModel';

/** Colours for the songbird, kept local so it reads as one character. */
const C = {
  back: 0x6b4a32,
  backDark: 0x4e3524,
  breast: 0xe0782e,
  breastLight: 0xf0a060,
  belly: 0xe8dcc0,
  beak: 0xd9b35a,
  eye: 0x15100c,
  leg: 0x3a2414,
};

export interface BirdParts {
  body: VoxelModel;
  wing: VoxelModel;
  tail: VoxelModel;
}

/**
 * A small robin-like songbird (brown back, orange breast) in separate parts so it can flap and flick
 * its tail. Faces +z. Units are voxels (1/16 tile); the body's pivot sits on the ground under its middle.
 */
export function bird(): BirdParts {
  const body = new VoxelModel(5, 7, 8, { x: 2.5, y: 0, z: 4 });
  for (const x of [1, 3]) body.box(x, 0, 3, x, 1, 3, C.leg);
  // Round body: brown back and sides, cream underneath, orange breast at the front.
  body.box(0, 2, 1, 4, 4, 5, (x, y) => (y === 4 ? C.back : y === 2 ? C.belly : x === 0 || x === 4 ? C.backDark : C.belly));
  for (const [x, z] of [[0, 1], [4, 1], [0, 5], [4, 5]]) {
    body.grid.clear(x, 2, z);
    body.grid.clear(x, 4, z);
  }
  body.box(1, 2, 5, 3, 4, 6, (_x, y) => (y === 4 ? C.breastLight : C.breast));
  // Head: brown cap, orange face, dark eyes and a small yellow beak.
  body.box(1, 5, 4, 3, 6, 6, (_x, y, z) => (z === 6 && y === 5 ? C.breast : C.back));
  body.set(1, 6, 6, C.eye);
  body.set(3, 6, 6, C.eye);
  body.set(2, 5, 7, C.beak);

  // A wing hangs from its shoulder (pivot at the top), so rotating it about z flaps it out.
  const wing = new VoxelModel(1, 3, 5, { x: 0.5, y: 3, z: 2.5 });
  wing.box(0, 0, 0, 0, 2, 4, (_x, y, z) => (z === 0 || y === 0 ? C.backDark : C.back));

  // Tail feathers pointing back (-z), pivot at the base.
  const tail = new VoxelModel(3, 1, 4, { x: 1.5, y: 0.5, z: 4 });
  tail.box(0, 0, 0, 2, 0, 3, (x, _y, z) => (z === 0 && x !== 1 ? C.back : C.backDark));

  return { body, wing, tail };
}
