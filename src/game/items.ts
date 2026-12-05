import { SPECIES, SPECIES_IDS, type SpeciesId } from './plants';
import { t } from '@/i18n';

/** Plain materials. Plant items are `seed:<species>`, `cutting:<species>` and `plant:<species>`. */
export type MaterialId =
  | 'driftwood'
  | 'scrapWood'
  | 'metal'
  | 'nails'
  | 'glass'
  | 'rope'
  | 'copper'
  | 'stone'
  | 'soil'
  | 'pot';

/** Parts made at the workbench for a building project. They're in the bag, but not on the resource bar. */
export type ComponentId = 'plotStakes' | 'footingStones';

export type PlantItemKind = 'seed' | 'cutting' | 'plant';
export type ItemId = MaterialId | ComponentId | `${PlantItemKind}:${SpeciesId}`;

export interface ItemDef {
  name: string;
  /** A pixel icon name from ui/pixelIcons.ts, or an emoji. */
  icon: string;
  /** Where it comes from, phrased for the ecofriendly framing. */
  source: string;
  use: string;
}

export const MATERIALS: Record<MaterialId, ItemDef> = {
  driftwood: {
    name: 'Driftwood',
    /** Pixel-art plank (see ui/ItemIcon.tsx). */
    icon: 'plank',
    source: 'Fished from the river at the bridge. No trees were cut.',
    use: 'Cabin floor, frame and porch, and most of the cabin upgrade.',
  },
  scrapWood: {
    name: 'Scrap wood',
    /** Pixel-art broken sticks (see ui/ItemIcon.tsx). */
    icon: 'sticks',
    source: 'Broken sticks and snapped boards fished from the river.',
    use: 'Walls, roof and pots.',
  },
  metal: {
    name: 'Metal scraps',
    icon: 'metal',
    source: 'Recycled bits fished from the river, or traded for plants.',
    use: 'Roof flashing, tool upgrades and the cabin upgrade.',
  },
  nails: {
    name: 'Old nails',
    icon: 'nails',
    source: 'Straightened nails from river debris.',
    use: 'Timber frame, and the cabin upgrade.',
  },
  glass: {
    name: 'Glass shards',
    icon: 'glass',
    source: 'Recyclable glass fished from the river, kept out of the water.',
    use: 'Cabin windows and greenhouse panels.',
  },
  rope: {
    name: 'Rope',
    icon: 'rope',
    source: 'Tangled rope pulled out of the river.',
    use: 'Porch railing, and the cabin upgrade.',
  },
  copper: {
    name: 'Copper scrap',
    icon: 'copper',
    source: 'A rare find in the river, or a trade for prized plants.',
    use: 'Top-level tool upgrades, and the greenhouse frame.',
  },
  stone: {
    name: 'Stones',
    icon: 'stone',
    source: 'Loose stones carried by the river. The landscape is left untouched.',
    use: 'Footing and chimney.',
  },
  soil: {
    name: 'Soil',
    icon: 'soil',
    source: 'Scooped from the compost heap.',
    use: 'One per pot when planting.',
  },
  pot: {
    name: 'Planter pot',
    icon: 'pot',
    source: 'Made from scrap wood at the workbench.',
    use: 'One per plant at the potting table.',
  },
};

export const MATERIAL_IDS = Object.keys(MATERIALS) as MaterialId[];

export const COMPONENTS: Record<ComponentId, ItemDef> = {
  plotStakes: {
    name: 'Plot stakes',
    icon: 'stakes',
    source: 'Cut from driftwood at the workbench when you start the greenhouse.',
    use: 'Marking out the greenhouse plot.',
  },
  footingStones: {
    name: 'Footing stones',
    icon: 'footing',
    source: 'River stones dressed at the workbench when you start the greenhouse.',
    use: 'The greenhouse footing.',
  },
};

export function parsePlantItem(id: string): { kind: PlantItemKind; species: SpeciesId } | null {
  const [kind, species] = id.split(':');
  if ((kind === 'seed' || kind === 'cutting' || kind === 'plant') && SPECIES_IDS.includes(species as SpeciesId))
    return { kind, species: species as SpeciesId };
  return null;
}

/** An item's name, icon, source and use, in the player's language. */
/** A species' own pixel icon: its potted plant, drawn from its voxel model (see scripts/plant-icons). */
export const plantIcon = (species: SpeciesId) => `plant_${species}`;

export function itemDef(id: string): ItemDef {
  const plant = parsePlantItem(id);
  if (!plant) {
    const m = MATERIALS[id as MaterialId] ?? COMPONENTS[id as ComponentId];
    return m ? { ...m, name: t(m.name), source: t(m.source), use: t(m.use) } : { name: id, icon: 'unknown', source: '', use: '' };
  }
  const species = t(SPECIES[plant.species].name);
  switch (plant.kind) {
    case 'seed':
      return {
        name: t('{species} seeds', { species }),
        icon: 'seed',
        source: t('Caught in the branches of the broadleaf trees, or found sealed in bottles drifting down the river.'),
        use: t('Plant at the potting table (slower than cuttings), or in the garden field to grow more seeds. The delivery box buys them too.'),
      };
    case 'cutting':
      return {
        name: t('{species} cutting', { species }),
        icon: 'sprout',
        source: t('Taken from a mature plant, never from the wild.'),
        use: t('Plant at the potting table.'),
      };
    case 'plant':
      return {
        name: species,
        icon: plantIcon(plant.species),
        source: t('Grown by you at the potting table.'),
        use: t('Place it around your cabin, or sell it at the delivery box.'),
      };
  }
}

export type Cost = Partial<Record<ItemId | 'coins', number>>;

/** Human-readable list like "4 Stones, 2 Rope". */
export function formatCost(cost: Cost) {
  return Object.entries(cost)
    .filter(([, n]) => n)
    .map(([id, n]) => (id === 'coins' ? t('{n} coins', { n: n as number }) : `${n} ${itemDef(id).name}`))
    .join(', ');
}
