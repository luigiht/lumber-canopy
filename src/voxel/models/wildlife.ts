import { VoxelModel, shades } from '../VoxelModel';

/**
 * The seasonal visitors (see config/wildlife.ts), each in separate parts so it can move: heads and
 * necks dip to eat, legs walk, wings flap in flight. All face +z; units are voxels (1/16 tile); each
 * part's pivot is the joint it turns about. Colours are kept local, as for the bird and the otter.
 */

const EYE = 0x15100c;

// ---- Ducks --------------------------------------------------------------------------------------

const DRAKE = { head: 0x2f6b3a, collar: 0xe8e4d8, breast: 0x6b3a2a, body: 0xa9a497, back: 0x7d776b, tail: 0x22201c, bill: 0xd8b84a };
const HEN = { light: 0xb08f62, mid: 0x8a6a45, dark: 0x5e4630, bill: 0xc98a3a };
const SPECULUM = 0x3a5fa0;

export interface DuckParts {
  body: VoxelModel;
  head: VoxelModel;
  wingL: VoxelModel;
  wingR: VoxelModel;
}

/** A mallard: the drake with a green head and grey flanks, or the mottled brown hen. Floats with its pivot at the waterline. */
export function duck(drake: boolean): DuckParts {
  const mottled = shades([HEN.light, HEN.mid, HEN.dark]);
  const body = new VoxelModel(7, 5, 12, { x: 3.5, y: 0, z: 6 });
  body.ellipsoid(3, 2, 6, 3.3, 2.4, 5.8, (x, y, z) => {
    if (y === 3 && (x === 0 || x === 6) && z >= 4 && z <= 6) return SPECULUM;
    if (!drake) return mottled(x, y, z);
    if (z <= 1) return DRAKE.tail;
    if (z >= 9 && y <= 3) return DRAKE.breast;
    return y >= 4 ? DRAKE.back : DRAKE.body;
  });
  // A little upturned tail.
  body.box(2, 3, 0, 4, 4, 0, drake ? DRAKE.tail : HEN.dark);

  // Neck and head, pivot at the base of the neck: tipping it forward dips the bill into the water.
  const head = new VoxelModel(4, 7, 7, { x: 2, y: 0, z: 2 });
  head.box(1, 0, 1, 2, 2, 2, (_x, y) => (drake ? (y === 1 ? DRAKE.collar : y === 0 ? DRAKE.breast : DRAKE.head) : HEN.mid));
  head.box(0, 3, 0, 3, 5, 3, drake ? DRAKE.head : mottled);
  head.box(1, 3, 4, 2, 3, 5, drake ? DRAKE.bill : HEN.bill);
  head.set(0, 5, 2, EYE);
  head.set(3, 5, 2, EYE);

  const wing = (left: boolean) => {
    const w = new VoxelModel(6, 1, 6, { x: left ? 6 : 0, y: 0.5, z: 3 });
    w.box(0, 0, 0, 5, 0, 5, (x, _y, z) => {
      const out = left ? 5 - x : x;
      if (z >= 2 && z <= 3 && out >= 1 && out <= 2) return SPECULUM;
      return out >= 4 ? (drake ? DRAKE.back : HEN.dark) : drake ? DRAKE.body : HEN.mid;
    });
    return w;
  };
  return { body, head, wingL: wing(true), wingR: wing(false) };
}

// ---- Heron --------------------------------------------------------------------------------------

const HERON = { grey: 0x9aa0a4, back: 0x7c8288, black: 0x24262a, white: 0xe6e8e6, bill: 0xd9b04a, leg: 0x8a7a50, eye: 0xe8c040 };

export interface HeronParts {
  body: VoxelModel;
  neck: VoxelModel;
  leg: VoxelModel;
  wingL: VoxelModel;
  wingR: VoxelModel;
}

/** A grey heron: long legs, a slim white neck with a black crest, and a dagger of a yellow bill. */
export function heron(): HeronParts {
  const body = new VoxelModel(6, 7, 12, { x: 3, y: 0, z: 6 });
  body.ellipsoid(2.5, 3, 6, 2.8, 3, 5.6, (_x, y, z) => {
    if (z <= 2 && y >= 2) return HERON.black;
    if (y <= 1) return HERON.white;
    return y >= 5 ? HERON.back : HERON.grey;
  });

  // Neck and head, pivot at the base of the neck: tipping it forward is the strike.
  const neck = new VoxelModel(2, 9, 9, { x: 1, y: 0, z: 2.5 });
  neck.box(0, 0, 2, 1, 5, 3, (_x, y, z) => (z === 3 && y >= 1 && y <= 4 ? HERON.back : HERON.white));
  // Head: white with a black stripe from the eye back into a trailing crest.
  neck.box(0, 6, 2, 1, 8, 4, (_x, y, z) => (y === 8 && z <= 3 ? HERON.black : HERON.white));
  neck.box(0, 8, 0, 1, 8, 1, HERON.black);
  neck.box(0, 7, 5, 1, 7, 8, HERON.bill);
  neck.set(0, 7, 4, HERON.eye);
  neck.set(1, 7, 4, HERON.eye);

  // A long leg with toes forward, pivot at the hip.
  const leg = new VoxelModel(1, 13, 3, { x: 0.5, y: 13, z: 1.5 });
  leg.box(0, 0, 1, 0, 12, 1, HERON.leg);
  leg.box(0, 0, 0, 0, 0, 2, HERON.leg);

  const wing = (left: boolean) => {
    const w = new VoxelModel(11, 1, 8, { x: left ? 11 : 0, y: 0.5, z: 4 });
    w.box(0, 0, 0, 10, 0, 7, (x) => {
      const out = left ? 10 - x : x;
      return out >= 7 ? HERON.black : out >= 4 ? HERON.back : HERON.grey;
    });
    return w;
  };
  return { body, neck, leg, wingL: wing(true), wingR: wing(false) };
}

// ---- Fox ----------------------------------------------------------------------------------------

const FOX = { fur: 0xc4622a, back: 0xa84f22, white: 0xe8e0d0, black: 0x221a14 };

export interface FoxParts {
  body: VoxelModel;
  head: VoxelModel;
  tail: VoxelModel;
  leg: VoxelModel;
}

/** A red fox: orange coat, white chest and tail tip, black socks and ear tips. */
export function fox(): FoxParts {
  const body = new VoxelModel(4, 4, 10, { x: 2, y: 0, z: 5 });
  body.box(0, 0, 0, 3, 3, 9, (_x, y, z) => (z >= 7 && y <= 1 ? FOX.white : y === 3 ? FOX.back : FOX.fur));

  // Head, pivot at the back of the skull, low: turns to look about and dips to eat.
  const head = new VoxelModel(4, 6, 6, { x: 2, y: 1, z: 1 });
  head.box(0, 0, 0, 3, 3, 3, (_x, y) => (y === 0 ? FOX.white : FOX.fur));
  head.box(1, 0, 4, 2, 1, 5, (_x, y, z) => (z === 5 && y === 1 ? FOX.black : y === 0 ? FOX.white : FOX.fur));
  head.box(0, 4, 1, 0, 5, 1, (_x, y) => (y === 5 ? FOX.black : FOX.fur));
  head.box(3, 4, 1, 3, 5, 1, (_x, y) => (y === 5 ? FOX.black : FOX.fur));
  head.set(0, 2, 3, EYE);
  head.set(3, 2, 3, EYE);

  // Big brush of a tail with a white tip, pivot at its base; it points back (-z).
  const tail = new VoxelModel(3, 3, 9, { x: 1.5, y: 1.5, z: 9 });
  tail.box(0, 0, 0, 2, 2, 8, (_x, _y, z) => (z <= 1 ? FOX.white : FOX.fur));
  for (const [x, y] of [[0, 0], [2, 0], [0, 2], [2, 2]]) {
    tail.grid.clear(x, y, 0);
    tail.grid.clear(x, y, 8);
  }

  // Slim leg with a black sock, pivot at the hip.
  const leg = new VoxelModel(1, 5, 1, { x: 0.5, y: 5, z: 0.5 });
  leg.box(0, 0, 0, 0, 4, 0, (_x, y) => (y <= 1 ? FOX.black : FOX.fur));

  return { body, head, tail, leg };
}

// ---- Roe deer -----------------------------------------------------------------------------------

const DEER = { coat: 0x7a6550, back: 0x645240, belly: 0xa08a70, rump: 0xe8e2d6, nose: 0x2a221c, antler: 0xcbb994, hoof: 0x2a221c };

export interface DeerParts {
  body: VoxelModel;
  neck: VoxelModel;
  leg: VoxelModel;
}

/** A roe deer in its grey-brown winter coat, with the white rump patch and short antlers. */
export function deer(): DeerParts {
  const body = new VoxelModel(5, 5, 12, { x: 2.5, y: 0, z: 6 });
  body.box(0, 0, 0, 4, 4, 11, (_x, y, z) => (z === 0 && y >= 1 ? DEER.rump : y === 4 ? DEER.back : y === 0 ? DEER.belly : DEER.coat));
  for (const [x, z] of [[0, 0], [4, 0], [0, 11], [4, 11]]) {
    body.grid.clear(x, 0, z);
    body.grid.clear(x, 4, z);
  }

  // Neck and head, pivot at the base of the neck: tipping it forward lowers the head to graze.
  const neck = new VoxelModel(3, 13, 7, { x: 1.5, y: 0, z: 1.5 });
  neck.box(0, 0, 0, 2, 6, 2, (_x, y, z) => (y === 5 && z === 2 ? DEER.rump : DEER.coat));
  neck.box(0, 7, 1, 2, 9, 4, (_x, y) => (y === 9 ? DEER.back : DEER.coat));
  neck.box(0, 7, 5, 2, 8, 6, (_x, y, z) => (z === 6 && y === 8 ? DEER.nose : DEER.coat));
  neck.set(0, 8, 3, EYE);
  neck.set(2, 8, 3, EYE);
  neck.box(0, 10, 1, 0, 11, 1, DEER.back); // ears
  neck.box(2, 10, 1, 2, 11, 1, DEER.back);
  neck.box(0, 10, 3, 0, 12, 3, DEER.antler); // short antlers
  neck.box(2, 10, 3, 2, 12, 3, DEER.antler);
  neck.set(0, 11, 4, DEER.antler);
  neck.set(2, 11, 4, DEER.antler);

  // Long slim leg with a dark hoof, pivot at the hip.
  const leg = new VoxelModel(2, 9, 2, { x: 1, y: 9, z: 1 });
  leg.box(0, 0, 0, 1, 8, 1, (_x, y) => (y === 0 ? DEER.hoof : DEER.coat));

  return { body, neck, leg };
}
