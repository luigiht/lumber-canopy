import type { Season } from './seasons';
import type { LumberjackLook, HatStyle } from '@/voxel/models/lumberjack';

/**
 * Guests: travellers who knock at the cabin in the late afternoon, once the cabin upgrade has added
 * the guest bedroom, and ask to stay the night. Welcomed in, they're seen in the guest bedroom
 * (reading, then asleep) and set off at dawn, leaving a thank-you gift and a note on the chest; on a
 * first stay, also a keepsake that stays in the cabin. The journal's Guest book has a page for each.
 * All times are in-game hours.
 */

export type GuestId = 'hiker' | 'painter' | 'birder' | 'botanist' | 'stargazer' | 'potter';

/** In this order on the journal's pages. */
export const GUEST_IDS: GuestId[] = ['hiker', 'painter', 'birder', 'botanist', 'stargazer', 'potter'];

/** What each guest carries (see voxel/models/guests.ts). */
export type GuestAccessory = 'backpack' | 'easel' | 'binoculars' | 'satchel' | 'telescope' | 'crate';

/** What each guest leaves in the cabin on their first stay (see `GUEST_KEEPSAKES` in config/interior.ts). */
export type KeepsakeId = 'trailMap' | 'painting' | 'carvedBird' | 'pressedFlowers' | 'starChart' | 'vase';

export const GUESTS = {
  /** A guest knocks between these hours (and waits at the porch until `waitUntil`). */
  arriveFrom: 15,
  arriveTo: 19,
  waitUntil: 21,
  /** Guests set off at this hour the morning after. */
  departHour: 7,
  /** …unless the player is in the guest bedroom then: they wait until the player leaves it, up to this hour. */
  departBy: 10,
  /** Bedtime: before it the guest sits up in bed reading, after it they're asleep. */
  bedtime: 22,
  /** The first guest comes about this long after the cabin upgrade is finished. */
  firstHours: 20,
  /** Until the next guest, after a stay or after one was turned away or left unanswered (random in the range). */
  afterStay: [36, 60] as const,
  afterDeclined: [20, 32] as const,
  /** Guests who haven't stayed yet are this much likelier to be the one who knocks. */
  newWeight: 3,
  /** The chance a gift is one of the rarer things on the guest's list. */
  rareChance: 0.15,
};

export interface GuestDef {
  /** Their name, which is also their journal page's title. */
  name: string;
  /** What they do, for the panels and the journal: "Hiker". */
  role: string;
  /** Pixel icon (ui/pixelIcons.ts). */
  icon: string;
  /** The seasons they travel in. */
  seasons: Season[];
  look: LumberjackLook;
  hat: HatStyle;
  accessory: GuestAccessory;
  /** Who they are, for the porch panel and the journal. */
  blurb: string;
  /** What they say at the door. */
  ask: string;
  /** The thank-you note left with the gift (signed with their name). */
  note: string;
  /** What they're doing when clicked in the guest bedroom. */
  chat: string;
  /** What they tend to leave, for the journal. */
  gifts: string;
  keepsake: KeepsakeId;
  /** Where their keepsake is, for the note and the journal. */
  keepsakeText: string;
}

export const GUEST_DEFS: Record<GuestId, GuestDef> = {
  hiker: {
    name: 'Wren',
    role: 'Hiker',
    icon: 'backpack',
    seasons: ['Spring', 'Summer', 'Autumn'],
    look: { red: 0x4f7a3a, redDark: 0x3a5a2a, black: 0x23301c, denim: 0x6b5a45, denimDark: 0x54463a, hair: 0x3a2416, hairDark: 0x2a180e, skin: 0xc98e64, cheek: 0xc97a5e, beanie: 0xc2553f, beanieDark: 0x9a3f2e },
    hat: 'cap',
    accessory: 'backpack',
    blurb: 'Wren walks the ridge trails from one valley to the next, with a bedroll strapped to an old canvas pack.',
    ask: 'Evening! The trail ran longer than I thought. Could I stay the night? I’ll be gone by first light.',
    note: 'Thank you for the warm bed and the quiet. I left you something from the ridge. Happy trails!',
    chat: 'Wren is studying a creased trail map by lamplight.',
    gifts: 'Leaves rope, or seeds gathered along the ridge.',
    keepsake: 'trailMap',
    keepsakeText: 'A framed trail map of the ridge now hangs in the guest bedroom.',
  },
  painter: {
    name: 'Ines',
    role: 'Painter',
    icon: 'palette',
    seasons: ['Spring', 'Summer', 'Autumn'],
    look: { red: 0xd9c9a8, redDark: 0xb8a582, black: 0x8a7a5e, denim: 0x5b4a6a, denimDark: 0x463a54, hair: 0x1f1612, hairDark: 0x140e0b, skin: 0xb8805a, cheek: 0xb86e52, beanie: 0x9c3b2e, beanieDark: 0x7c2a20 },
    hat: 'beret',
    accessory: 'easel',
    blurb: 'Ines paints the valley in every season, and carries a folding easel and a tin of brushes everywhere.',
    ask: 'The light was so good I lost track of time. Might I stay the night? I’d love to paint your valley at dawn.',
    note: 'I woke early and painted the mist on the river. Thank you for having me.',
    chat: 'Ines is sketching the view from the window.',
    gifts: 'Leaves rinsed glass jars from the brushes, or scrap wood from old canvas frames.',
    keepsake: 'painting',
    keepsakeText: 'Ines’s painting of the valley now hangs above the living room fireplace.',
  },
  birder: {
    name: 'Tomas',
    role: 'Birdwatcher',
    icon: 'binoculars',
    seasons: ['Spring', 'Summer', 'Autumn'],
    look: { red: 0x8a7a4a, redDark: 0x6a5c35, black: 0x3a3320, denim: 0x4a4f3a, denimDark: 0x393d2c, hair: 0xb8b2a6, hairDark: 0x948e82, skin: 0xe8b48a, beanie: 0x5b6f4a, beanieDark: 0x45563a },
    hat: 'brim',
    accessory: 'binoculars',
    blurb: 'Tomas keeps a notebook of every bird seen along the way, and never goes anywhere without binoculars.',
    ask: 'I’ve been following a pair of wrens all afternoon. Is there room for one more tonight? I’m very quiet.',
    note: 'Heard an owl at midnight and the robin at dawn. Thank you for the bed.',
    chat: 'Tomas is writing up the day’s birds in a little notebook.',
    gifts: 'Leaves a few of the seeds the birds were after.',
    keepsake: 'carvedBird',
    keepsakeText: 'A little wooden bird Tomas carved now sits on the living room’s coffee table.',
  },
  botanist: {
    name: 'Maya',
    role: 'Botanist',
    icon: 'leafLens',
    seasons: ['Spring', 'Summer'],
    look: { red: 0xe0b84a, redDark: 0xc49a3a, black: 0x8a6a2a, denim: 0x3d5a5a, denimDark: 0x2e4646, hair: 0x7a3a24, hairDark: 0x5e2a1a, skin: 0xf0c49c, cheek: 0xe8907a, beanie: 0xd9c9a8, beanieDark: 0xb8a582 },
    hat: 'brim',
    accessory: 'satchel',
    blurb: 'Maya studies the plants of the mountain valleys, and is delighted by a cabin full of them.',
    ask: 'What a house! Is that a pothos in the window? Could I stay the night? I’d love to see your plants in the morning.',
    note: 'Your plants are thriving. I left you something special for the collection.',
    chat: 'Maya is pressing a flower between the pages of a heavy book.',
    gifts: 'Leaves seeds or a cutting of one of the rarer kinds.',
    keepsake: 'pressedFlowers',
    keepsakeText: 'A frame of Maya’s pressed flowers now hangs in the guest bedroom.',
  },
  stargazer: {
    name: 'Elias',
    role: 'Stargazer',
    icon: 'telescope',
    seasons: ['Autumn', 'Winter'],
    look: { red: 0x2e3f6a, redDark: 0x24325a, black: 0x151c30, denim: 0x34363c, denimDark: 0x26272c, hair: 0x5e331a, hairDark: 0x45240f, skin: 0x8a5a3a, cheek: 0x8a4a32, beanie: 0x5b6f9e, beanieDark: 0x45567e, pompom: 0xe0b84a },
    hat: 'beanie',
    accessory: 'telescope',
    blurb: 'Elias climbs to the clearings on long nights to watch the stars, a telescope over one shoulder.',
    ask: 'The clouds are coming in, so no stars tonight. Might I have a bed instead of a cold hillside?',
    note: 'The sky cleared at three and I counted eleven shooting stars from the window. Thank you.',
    chat: 'Elias keeps glancing at the window, hoping the clouds will part.',
    gifts: 'Leaves copper wire or scraps of metal from old instruments.',
    keepsake: 'starChart',
    keepsakeText: 'Elias’s star chart now hangs above the chest in the guest bedroom.',
  },
  potter: {
    name: 'June',
    role: 'Potter',
    icon: 'vase',
    seasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    look: { red: 0xb5653a, redDark: 0x94502c, black: 0x5e3320, denim: 0x7a6a5a, denimDark: 0x5e5246, hair: 0xd9a35a, hairDark: 0xb8843f, skin: 0xe8b48a, beanie: 0x4d7a76, beanieDark: 0x365956, pompom: 0xeee3c8 },
    hat: 'none',
    accessory: 'crate',
    blurb: 'June makes pots by hand and walks from market to market with a crate of them on their back.',
    ask: 'This crate gets heavier every mile, and the light’s going. Could I trouble you for a bed tonight?',
    note: 'Thank you for the bed. A few pots for your plants, all made by hand.',
    chat: 'June is turning a little pot over in their hands, checking the glaze.',
    gifts: 'Leaves planter pots or a bag of good soil, and now and then a seed from the market.',
    keepsake: 'vase',
    keepsakeText: 'June’s glazed vase now stands on the dining table.',
  },
};

/** Who's travelling this season. */
export const guestsIn = (season: Season) => GUEST_IDS.filter((id) => GUEST_DEFS[id].seasons.includes(season));
