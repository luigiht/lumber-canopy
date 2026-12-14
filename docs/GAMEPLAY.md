# Gameplay

**Goal:** build a cabin, fill it with plants, and propagate them to earn improvements, without hurting the environment. Nothing is cut down and no wildlife is harmed: every resource comes from reuse, recycling and regrowth.

The numbers below are the current values. Where each one lives is noted so this file can be checked against the code.

## The loop

1. **Gather** reclaimed materials: fish debris from the bridge, gather loose stones, scoop soil from the compost.
2. **Build** the cabin stage by stage; each stage uses materials.
3. **Grow** plants from seeds and cuttings at the potting table, and grow more seeds in the garden field.
4. **Propagate** mature plants for more cuttings, then **place** them in and around the cabin, or **sell/trade** them.
5. **Upgrade** tools with coins and materials, which makes gathering faster and finds rarer.
6. **Befriend the otter** with seeds; it brings back finds from the river.

## First session

1. **Start screen:** New game or Sign in (see [Accounts](#accounts-and-saving)).
2. **Goal screen:** the goal and the eco rules, addressed to the player by name.
3. **Taxi arrival:** the taxi drives in along the road east of the river and drops the player at the head of the path to the bridge.
4. **Controls tutorial**, in order: walk (click the ground), use something (click any marker), open the inventory (I), switch tools (1/2/3). It can be skipped. Until it's finished or skipped, the bridge is closed: the player can't go west of x = 7 (`GATE_X` in `src/config/stations.ts`).

**Starter kit** (`newGameState` in `src/game/save.ts`): 2 pots, 2 soil, 2 pothos cuttings, 1 spider plant cutting, 2 spider plant seeds, 1 pothos seed, 5 coins, all tools at level 1.

## Time

- 1× speed: one in-game day every 10 real minutes. Settings also offers pause, 20× and 120×.
- Plants grow and piles refill on **elapsed in-game hours**, which only move forward (scrubbing the time-of-day slider doesn't count).
- **Sleeping** in the bed (bedroom loft) skips to the next 07:00 (`WAKE_HOUR` in `src/game/actions.ts`), with the skipped hours counted as elapsed.

## Seasons and weather

Settings live in `src/config/seasons.ts`.

- **Seasons:** spring → summer → autumn → winter, 7 in-game days each (`DAYS_PER_SEASON`), so a year is 28 days. The season comes from the day count, so it's part of every save. The very first day of a game is fully spring; after that each season's colours, light and day length blend in over its first in-game day.
- **HUD:** the season's icon and "Autumn · Day 45" under the clock. The day is the total number of in-game days since the game began: it never starts over with a new season or year, and matches the welcome-back summary, and an icon for the weather when it isn't clear. When a new season begins during play, a notification on the right says so, then disappears on its own.
- **Day length:**

| Season | Sunrise | Sunset |
| --- | --- | --- |
| Spring | 06:15 | 19:15 |
| Summer | 05:15 | 20:45 |
| Autumn | 07:00 | 17:45 |
| Winter | 07:45 | 16:30 |

  Birds only land between 7:00 and 18:00 and at least half an hour inside daylight.
- **Weather** is picked from a weighted table per season and lasts 2–8 in-game hours, fading into the next over an hour:

| Season | Weather (weight) |
| --- | --- |
| Spring | clear 5, morning mist 3, light rain 1.5, showers 1 |
| Summer | clear 9, thunderstorm 1 |
| Autumn | overcast 4, fog 3, windy 2, rain 1 |
| Winter | clear 3, light snow 4, heavy snow 2 |

  Morning mist burns off by late morning; showers come and go about every 1.6 hours. A new season's weather takes over as soon as it starts.
- **Snow** builds up while it snows (full cover after about 4–5 hours of heavy snow) and stays all winter, which also keeps a patchy base cover between snowfalls. It melts over the first hours of spring, faster in the rain.
- **Growth speed** (pots on the potting table, garden beds, seed trees refilling):

| Season | Pots | Beds | Seed trees |
| --- | --- | --- | --- |
| Spring | 120% | 125% | 150% |
| Summer | 115% | 110% | 100% |
| Autumn | 90% | 85% | 80% |
| Winter | 70% | 50% | paused |

  Rain counts as watering: beds grow 25 points faster while it rains. Nothing ever dies, and the Plants and Field panels say how the season is treating them.
- **No weather settings:** weather always plays in full. The game has no sound yet.
- **Development builds** add Settings → Debug: jump to any season (its second day, so the colours have blended in), force any weather, bring the season's wildlife visitor or bring a guest.

## Gathering

### Fishing (bridge)

Only floating debris: no fish are ever caught. A marker sweeps across a bar; stop it inside the green zone (Space, click or tap) to land a catch. Walking away from the spot (by any means) closes the minigame.

| Rod level | Catch zone | Rare chance | Extra per catch | Recast wait |
| --- | --- | --- | --- | --- |
| 1 | 16% of the bar | 8% | 0 | 2.5 s |
| 2 | 22% | 12% | 0 | 1.8 s |
| 3 | 28% | 18% | +1 | 1.2 s |

Finds (`src/game/loot.ts`): uncommon 24%, common otherwise.

- **Common:** driftwood or scrap wood, 1–2.
- **Uncommon:** metal, nails, glass or rope, 1.
- **Rare:** copper, or a bottle with a cutting or seeds of any species.

### Loose stones

Five piles along the riverbanks. Each holds 6 stones and refills 8 in-game hours after it's first touched (`ROCK_MAX`, `ROCK_REFILL_HOURS`). Gathering repeats automatically while the player stays put.

| Holding | Time per gather | Stones |
| --- | --- | --- |
| Hands (any other tool) | 2.4 s | 1 |
| Pickaxe L1 | 1.6 s | 1 |
| Pickaxe L2 | 1.1 s | 2 |
| Pickaxe L3 | 0.75 s | 2 (50% chance of 3) |

### Compost

Soil for pots and garden beds: each scoop takes 2 s, and the heap refills a while after its first use. It is upgraded at the workbench (`COMPOST_LEVELS` in `src/config/compost.ts`); an upgrade tops it up straight away, and the bin grows taller, gets a divider, then copper bands and a lid.

| Level | Holds | Refills after | Soil per scoop | Upgrade cost |
| --- | --- | --- | --- | --- |
| 1 | 4 | 6 h | 1 | (start) |
| 2 | 6 | 4.5 h | 1 | 4 stones, 3 scrap wood |
| 3 | 8 | 3 h | 2 | 6 stones, 4 scrap wood, 3 nails, 2 metal |

When the heap is empty, a one-time tip points to the upgrade.

### Seed trees

The four broadleaf trees (every `broadleaf` placement in `src/config/world.ts`) now and then have seeds the wind blew into their branches. Three stand on the cabin side and one east of the river, near the drop-off.

- **Picking** takes 1.8 s with empty hands and gives 1 seed, or 2 (35% chance) (`rollTreeSeed` in `src/game/loot.ts`).
- **Species odds:** spider plant 4, pothos 4, peperomia 3, Boston fern 2, lavender 2, aloe vera 2, ruby begonia 1.5, snake plant 1, peace lily 1, wax plant 1, painted calathea 0.6, desert cactus 0.6, string of pearls 0.6, monstera 0.5, fiddle-leaf fig 0.4, bird of paradise 0.3. Moth orchid seeds also come from birds and the market; jade, anthurium and calamondin start at the market.
- **Regrowth:** a picked tree has seeds again after 10–16 growth-hours (`TREE_REGROW_HOURS` in `src/game/save.ts`): faster in spring, and not at all in winter (see [Seasons and weather](#seasons-and-weather)). Its marker is dimmed until then.

## The cabin

Seven stages, each paid for when work on it begins (`CABIN.stages` in `src/config/cabin.ts`). The player builds by standing at the work spot in front of the porch.

| Stage | Cost |
| --- | --- |
| Stone footing | 4 stones |
| Floor platform | 4 driftwood, 2 scrap wood |
| Timber frame | 6 driftwood, 2 nails |
| Walls and windows | 6 scrap wood, 2 glass |
| Stone chimney | 8 stones |
| Roof shingles | 4 scrap wood, 3 metal |
| Porch and railing | 4 driftwood, 2 rope |

Hammer level speeds building up: 1×, 1.35×, 1.75×.

Once built, the windows glow at night, the porch light comes on, the chimney smokes, the porch plant spots open, and a **door** marker leads inside.

### Inside

A cutaway view (outdoors is hidden). Walls between the camera and the room hide as the view rotates.

- **Ground floor** (10 × 8 tiles, open plan): living room (sofa, rug, stone fireplace, armchair, bookshelf, side table, lamp) and kitchen (counter with sink and cooktop, wall shelf, table and chairs).
- **Bedroom loft:** bed with a bedside table and lamp on each side, a wardrobe in the corner, a sideboard under the back window, a reading chair, and a low bookshelf with a record player on top.
- **Getting around:** stair markers move between floors, and the front-door marker leads back out to the porch steps.
- **Saves:** a game saved indoors resumes just outside the door.

### Cabin upgrade: the wing

A one-time project for the late game (`CABIN_UPGRADE` in `src/config/cabinUpgrade.ts`) that adds a wing beyond the living room's left wall.

1. **Unlock it:** once the cabin is finished, the workbench has an **Upgrade cabin** tab (marked "New" the first time). It unlocks when all 25 base display spots (porch and original rooms) have a plant; until then it shows how many are filled. A notice and the goal banner say when it's ready.
2. **Pay for it:** 24 driftwood, 4 metal scraps, 4 rope and 6 old nails.
3. **Wait:** the work finishes on its own after 3 in-game days (sleeping passes the time). The tab shows a progress bar and the time left, and so does the goal banner.

Once finished, the old left wall comes down downstairs (it stays upstairs, between the bedrooms), and the cabin is rearranged around the wing (`INTERIOR.wing`, `WING_LIVING`, `GARDEN_ROOM` in `src/config/interior.ts`):

- **Living room** (the wing, downstairs): open to the garden room, with no wall between them. The stone fireplace stands against the wing's outer wall, facing the sofa across a coffee table and rug, with clear floor in front of the hearth; the sofa's back is to the garden room. A lounge chair and ottoman face the fire from the front and an armchair from under the loft. A short low bookcase stands under the front window beside the fireplace, a pot on top. Two more meet in the back corner, one on the outer wall and one under the back window (the one that stood by the old fireplace, with its two pots), and a small table with a pot stands at each end of the sofa: the one at its back end, between it and the armchair, is the small table from beside the old lounge chair.
- **Garden room** (the old living area): the sofa, fireplace and seats move out. A sage rug, a potting bench under the back window where the sofa stood, and the stepped plant stand under the front window. Everything stands against a wall, so the floor between the two rooms is clear.
- **Kitchen:** its tiles reach further in (to where the old living area's floor began), and the dining table is longer, seating four with two chairs a side. Where the tiles begin, a freestanding open shelving unit divides it from the garden room like a kitchen island: vases, a jug, books and a little trailing pot on its shelves, and two plant spots on top, one reached from each side (`KITCHEN_UPGRADED`).
- **Upstairs corridor:** a wall across the main loft closes the bedroom off from a corridor along the railing. The corridor runs from the top of the stairs past the bedroom's door (near the stairs) to the guest bedroom's door at its end, through the partition. The old wall's loft window is walled up, and the reading chair moves into the bedroom. The inside walls upstairs (the corridor wall, the wall between the bedrooms and the guest bedroom's wall over the living room) are cut down to a half-wall rather than hidden while they're between the camera and the room (or, for the wall between the bedrooms, while the player is in the wing), so the rooms stay in view and stay visibly apart.
  These walls and their cutaway half-walls sit on top of the loft floor. They remain solid for walking at every camera angle: reaching the bed to sleep goes through the bedroom doorway, not through the walls.
- **Guest bedroom** (the wing, loft): a bed with its head to the back wall, a bedside table, and a low chest by the partition with a lamp on it. Along the loft's edge it has a wall instead of a railing, for privacy from the living room below. Travellers stay the night here (see [Guests](#guests)).
- **Camera:** walking into the wing moves the camera over to it (and back).
- **Moved spots:** the old living room's spots are named for the garden room, and those on the furniture that moves (the plant stand, the low bookcase and the small table, which goes to the sofa's back end) move with it. The corridor moves two bedroom spots: the floor spot by the railing goes to the bed's foot, and the shelf on the left wall moves along it into the bedroom (`upgraded` in `INTERIOR_SLOTS`).
- **9 more display spots** (see below), which never count towards unlocking the upgrade.
- **Saves:** `cabinUpgrade` records when it was paid for and when it's ready; older saves load with it not started.

## The greenhouse

A second building, for the late game: it goes up where the log pile sits, beside the garden field (`src/config/greenhouse.ts`). Everything on its benches grows at the **summer pace all year**, and it holds **6 pots** (1.5× the most a cabin room holds) on top of the potting table's.

1. **Start at the workbench.** Once the cabin is finished, the workbench has a **Greenhouse** tab (marked "New" the first time). Starting the project costs 4 driftwood and 8 stones and makes the starter components: 4 plot stakes and 8 footing stones. The tab then shows the stage in hand and what it still needs, and its card is stamped "Built" once the greenhouse is done.
2. **Go to the plot.** A marker floats over the log pile until the player gets there.
3. **Build on site**, the same way as the cabin: stand at the work spot, each stage's materials are used when work on it begins, and the stage rises as the player works.

| Stage | Cost |
| --- | --- |
| Clear the log pile | 4 plot stakes (its logs go in the bag: 6 driftwood) |
| Stone footing | 8 footing stones |
| Timber base and floor | 8 driftwood, 4 scrap wood, 3 nails |
| Copper frame | 4 copper |
| Glass panels | 8 glass, 2 copper |
| Vents and door | 2 copper, 2 glass, 2 driftwood |
| Benches and shelving | 6 driftwood, 1 copper, 2 glass |

Once built, its marker leads in through the door to the aisle between the benches, where a panel like the potting table's plants seeds and cuttings (a pot and soil each), puts mature plants in the bag and takes cuttings. While the player is inside, the roof and the walls facing the camera are hidden.

- **Look:** the copper frame weathers from bright to green over 28 in-game days; the glass frosts over in winter and runs with rain; snow lies on the roof; a lamp inside glows through the glass at night.
- **A footpath** of the same dirt as the cabin clearing appears once the greenhouse is finished, running from the clearing to the doorway (`GREENHOUSE.path` in `src/config/greenhouse.ts`). Grass tufts and bushes never grow on its route, so it's clear when it appears.
- **Only the benches get the bonus:** the potting table, the garden field and the cabin keep their seasonal rates.
- **Older saves** load with the log pile where it was, and the workbench tab there if the cabin is finished.

## Plants

Twenty species (`src/game/plants.ts`). Seeds take 1.5× longer than cuttings.

| Species | Hours (cutting) | Sells for | Trades for | Cuttings when propagated |
| --- | --- | --- | --- | --- |
| Spider plant | 5 | 6 coins | 2 rope | 3 |
| Pothos | 6 | 8 coins | 2 metal | 2 |
| Boston fern | 8 | 10 coins | 2 glass, 2 nails | 2 |
| Snake plant | 10 | 14 coins | 3 metal, 1 copper | 2 |
| Monstera | 14 | 22 coins | 2 copper | 2 |
| Lavender | 7 | 9 coins | 1 rope, 1 glass | 3 |
| Ruby begonia | 8 | 11 coins | 1 metal, 2 rope | 3 |
| Peace lily | 9 | 12 coins | 2 glass, 1 rope | 2 |
| Painted calathea | 11 | 16 coins | 2 metal, 2 nails | 2 |
| Desert cactus | 12 | 12 coins | 3 nails | 2 |
| Bird of paradise | 16 | 26 coins | 2 copper, 1 glass | 1 |
| Peperomia | 6 | 9 coins | 1 glass, 1 nails | 3 |
| Aloe vera | 9 | 11 coins | 1 metal, 1 glass | 2 |
| Wax plant | 10 | 15 coins | 2 rope, 1 glass | 2 |
| String of pearls | 12 | 18 coins | 2 glass, 1 copper | 3 |
| Fiddle-leaf fig | 15 | 24 coins | 2 copper, 1 nails | 1 |
| Moth orchid | 18 | 32 coins | 3 copper | 1 |
| Jade plant | 11 | 16 coins | 1 metal, 4 stones | 3 |
| Anthurium | 12 | 20 coins | 2 glass, 1 rope | 2 |
| Calamondin orange | 16 | 28 coins | 2 copper, 1 glass | 1 |

**Every plant looks a little different.** Each species has four looks (`plantVariant` in `src/voxel/models/stations.ts`): its own leaf layout and size, and one of: the usual greens; deeper greens with pink blooms; brighter greens with warm blooms; or cream-variegated leaves with pastel blooms. Moth orchids also come in white, pink, lilac or yellow. A plant's look comes from its pot on the table, its display spot or its bed, so nothing extra is saved.

- **Planting** (at the potting table) uses 1 pot, 1 soil and 1 seed or cutting.
- **Pots** are made at the workbench from 2 scrap wood.
- **Growth stages:** newly planted (under 30%), growing, mature (100%).
- **A mature pot** can be:
  - **put in the bag** (the main action), which frees the table slot;
  - **propagated**, which gives cuttings and sends the plant back to 45% grown.
- **Placing** happens only at a display spot: walk to it and choose a plant from the bag.
- **Table capacity:** 3 pots, plus 1 for every 4 plants on display, up to 6.

- **The potting table** doesn't show the plants on display; the Plants panel (P) lists them, with Pick up.

### Garden field

A rope-fenced patch of bare ground in front of the cabin, with raised beds where seeds grow into more seeds. The player and the otter walk around it (`src/config/field.ts`). The field doesn't need the cabin to be built.

| Build | Cost | Beds |
| --- | --- | --- |
| Build the field | 4 stones, 2 driftwood | 3 |
| Add beds | 6 stones, 3 scrap wood, 1 rope | 6 |

- **Sowing** uses 1 seed and 1 soil, no pot.
- **Growing** takes as long as a seed at the table (1.5× the cutting time).
- **Harvest** gives seeds of the same species and empties the bed:

| Species | Seeds per harvest |
| --- | --- |
| Lavender | 4 |
| Spider plant, pothos, Boston fern, peace lily, desert cactus, ruby begonia, peperomia, aloe vera | 3 |
| Snake plant, monstera, painted calathea, bird of paradise, wax plant, string of pearls, fiddle-leaf fig, jade, anthurium, calamondin | 2 |
| Moth orchid | 1 |

The field marker reads "Seeds ready!" when a bed can be harvested.

### Display spots (25, then 34 with the cabin upgrade)

- **Porch:** 4 planter boxes hanging on the front railing, two either side of the steps, open once the cabin is built. There are no other outdoor spots, so plants never stand on the paths.
- **Inside:** 21 spots.
  - Living room: 10 (one on the small table beside the lounge chair, two on the stepped plant stand by the left wall, two on floating shelves either side of the back window, and two side by side on top of the low bookcase beside the fireplace).
  - Kitchen: 4 (one on the counter, one on the table, one on top of the open shelving rack by the right wall).
  - Bedroom: 7 (two on top of the low bookshelf, one on the sideboard, two on floating shelves on the back wall (one between the bed and the sideboard, one above the right-hand bedside table), one on a floating shelf on the left wall by the railing).
- **The cabin upgrade:** 9 more spots once it's finished (`expansion` in `INTERIOR_SLOTS`; `BASE_DECOR_COUNT` leaves them out).
  - Living room: 5 (one on each low bookcase on the outer wall, one on the small table by the sofa, one on the floor in the front corner, one on a floating shelf on the back wall).
  - Guest bedroom: 2 (one on the bedside table, one on a floating shelf on the left wall).
  - Kitchen divider: 2 (on top of the shelving unit between the garden room and the kitchen).
- **Floating shelves** are fixed to the back and left walls. They stay visible, with their plant, saucer and marker, even when the camera turns and that wall is cut away.
- **Saves keep plants by spot number**, so new spots are only ever added at the end of the list. The total must never be 23: that was the old layout with garden spots, which `normalizeSave` migrates.

Every spot, outside and in, has a marker; an empty one shows a terracotta saucer. Walking to a spot lets the player choose which plant from the bag goes there, or pick up the one that's there. Porch spots (marker and saucer) appear once the cabin is built.

## Selling and trading

The delivery box by the road takes grown plants (in the bag): sell for coins, or trade for the materials in the table above.

It also buys **seeds**, for coins only: an eighth of the grown plant's price, rounded, at least 1 coin each (`seedPrice` in `src/game/plants.ts`). That's 1 coin for most species, up to 4 for a moth orchid. Sell one at a time or the whole stack.

## Tools

Three tools, three levels each, upgraded at the workbench (`src/game/tools.ts`).

| Tool | To level 2 | To level 3 |
| --- | --- | --- |
| Hammer | 12 coins, 2 metal, 3 scrap wood | 35 coins, 4 metal, 1 copper |
| Fishing rod | 10 coins, 2 rope, 1 metal | 30 coins, 3 metal, 1 copper |
| Pickaxe | 10 coins, 2 metal, 2 driftwood | 30 coins, 3 metal, 1 copper |

## The spire house

The ruins of an old stone house stand on the lake's west shore, behind the west jetty and across the water from the market (`src/config/spireHouse.ts`). Rebuilt, it's a three-storey home for plants: a stone terrace and steps, a square tower with a timber gallery under a flared slate spire and four turrets, a stone wing with a half-timbered upper storey on each side, an arched porch, a balcony and two chimneys.

1. **Found on the first lake visit.** A notice points the player to the ruins, and a **Spire house ruins** label floats over them with the button to start.
2. **Build on site**, the same way as the cabin and the greenhouse: stand at the foot of the terrace steps, each stage's materials are used when work on it begins, and the stage rises over the old stone as the player works. Each stage is built on top of the walls still standing, so the finished house keeps their weathered base.

| Stage | Cost |
| --- | --- |
| Clear the rubble | 2 rope (the rubble goes in the bag: 10 stones, 4 driftwood) |
| Terrace and steps | 16 stones |
| Stone walls | 24 stones, 4 nails |
| Tower and gallery | 16 stones, 8 driftwood, 4 nails |
| Timber storeys | 16 driftwood, 10 scrap wood, 6 nails |
| Windows, doors and balcony | 10 glass, 6 scrap wood, 2 metal |
| Roofs, spire and turrets | 12 stones, 6 metal, 2 copper |
| Chimneys, lamps and weather vane | 2 copper, 2 rope, 2 glass |

Once built, its marker leads up the steps and in through the porch. Inside is a cutaway scene laid out like the outside (`src/config/houseInterior.ts`), with **34 plant spots** over three floors:

- **Ground floor (stone):** the vestibule behind the porch, the tower hall with the stair, the garden hall in the left wing (long plant benches and a stepped stand under arched windows), and the library in the right wing (a hearth, bookshelves and sofas).
- **Upper floor (timber):** the plant loft under the left wing's gable, the tower landing, the reading room in the right wing, and the balcony off it.
- **Tower gallery:** a small room with windows on four sides at the top of the stair.

The house is for plants only: no bed and no growing pots. Clicking a saucer opens the same panel as the cabin's spots. Lamps light up at night; the windows glow from outside, snow lies on the roofs and rain stops at them once it's finished.

- **Saved** as `spireHouse` (whether the ruins have been pointed out, whether the rubble's been handed over, the day it was finished, and the plant in each spot) and `spireHouseBuild` (how far it's built). Older saves load with the house in ruins.

## The canoe

Made once, at the workbench's **Make** tab (`src/config/canoe.ts`), from **12 driftwood and 4 rope**.

- **Building:** **Build canoe** pays and closes the panel, and the player hammers at the bench for 10 seconds (7.4 with a level 2 hammer, 5.7 at level 3).
- **Interrupted:** walking off leaves it half built and already paid for. The card then says so, and **Finish canoe** carries on with no further cost.
- **Finished:** its card is stamped "Ready", and the canoe takes **slot 4** of the toolbar (key **4**). Use it to reach the valley jetty and travel to the lake; at the lake, use it to board or land at a jetty. While in the canoe, slot 4 is selected and the other tools cannot be selected; the previous tool returns on landing.
- **At the lake:** paddle between the market and west shore jetties, or into the river mouth to return to the valley. The farmers market sells plants, seeds and supplies and buys some materials; jade, anthurium and calamondin start at its plant stall.
- **Saved** as `canoe` (`'none'`, `'paid'` or `'built'`). Older saves have no canoe.

## The otter

A shy otter sits on the east bank just downstream of the bridge, reachable during the tutorial (`src/game/otter.ts`, `src/world/otter.ts`).

- **Feeding:** it eats any plant **seeds**, one per feed.
- **Friendship at 3 feeds:** it follows the player outdoors and waits on the porch while they're inside.
- **Finds:** feeding a friend sends it to the nearest reachable bank. It dives for 4–6 s and brings back a find; it can't be fed again until it returns.
- **Levels:**

| Level | Feeds | Rare chance | Extra on common/uncommon finds |
| --- | --- | --- | --- |
| Friend | 3 | 15% | 0 |
| Good friend | 10 | 22% | 0 |
| Best friend | 25 | 30% | +1 |

The otter's rare finds favour seeds (weight 3 each vs 1 for cuttings), so it sometimes pays for its own food.

### Naming the otter

- **Name:** the otter is called Otis to begin with, and is always shown as "Otis, the otter" (`otterDisplayName` in `src/game/otter.ts`). Its name tag floats over its head, and the panel, tooltips, notifications and the welcome-back summary all use it.
- **Unlock:** at Best friend (25 seeds). The first time the otter is your best friend and next to you outdoors, hearts pop above it, it hops for joy, and it asks: "You and Otis are best friends! Would you like to give them a new name?" with **Rename** and **Maybe later**. This plays once per game; older saves already at Best friend get it the next time they play.
- **Any time after:** whether or not you renamed at the celebration, the otter's panel always has **Rename**, as often as you like, with **Reset to Otis**. Before Best friend the button is there but locked: "Become best friends to rename."
- **Rules:** 1–16 characters after trimming; letters, numbers, spaces, apostrophes and hyphens; at least one letter. The form checks as you type.
- **Saved** with the game (`otter.name`, `otter.celebrated`). Older saves load as Otis.

## Visiting birds

Now and then a robin-like bird lands near the cabin: on a garden-field fence post, or on the grass by the path or the porch (`src/config/birds.ts`, `src/world/bird.ts`).

- **When:** the first comes about 4 in-game hours into a new game. Birds only land in daylight (7:00–18:00), once the tutorial is done, while the player is outdoors.
- **Waiting:** a "Feed the bird" marker floats over it. It waits 3 in-game hours, then flies off; the next comes 12–20 hours later.
- **Feeding:** any seed. The bird flies off, comes back about 5 seconds later with a gift, then leaves. The next bird takes 20–32 in-game hours.
- **Gifts** (`rollBirdGift` in `src/game/loot.ts`):
  - 30% are rare, plus up to 30% more the pricier the seed fed. Rare gifts are one of: moth orchid seeds, bird of paradise, fiddle-leaf fig, string of pearls, wax plant or monstera seeds, or copper.
  - Otherwise: rope, nails or glass, or 2 peperomia or aloe vera seeds.

## Seasonal wildlife

Each season one kind of animal visits the valley (`src/config/wildlife.ts`, `src/world/wildlife.ts`):

| Season | Visitor | Where | Hours |
| --- | --- | --- | --- |
| Spring | A pair of mallard ducks | on the river below the bridge | 7:00–18:00 |
| Summer | A grey heron | in the shallows, by the falls' pool or downstream | 6:00–19:00 |
| Autumn | A red fox | at the forest edge on the left | 13:00–19:00 |
| Winter | A roe deer | at the meadow's edge, left or behind the workbench | 8:00–15:00 |

- **When:** one visitor at a time, separate from the birds. The first comes about 6 in-game hours into a new game (or into an older save). Visitors only come in daylight within their hours, once the tutorial is done, while the player is outdoors. The ducks and heron fly in; the fox and deer walk in from the trees.
- **Waiting:** a "Feed the ducks/heron/fox/deer" marker floats over it. It waits 4 in-game hours, then leaves; the next comes 14–24 hours later. A visit cut short by a reload carries on with the same animal, even if the season has turned.
- **Feeding:** any seed. It eats where it is, leaves a small gift, and goes. The next visitor takes 24–40 in-game hours. The first feed of each kind fills its page in the journal's **Wildlife** chapter.
- **Gifts** (`rollWildlifeGift` in `src/game/loot.ts`): 12% are rare, plus up to 25% more the pricier the seed fed. Otherwise 1–2 of a common find.

| Visitor | Common | Rare |
| --- | --- | --- |
| Ducks | driftwood or rope, nudged to the bank | a seed of a wild-growing kind |
| Heron | glass or metal scraps, stirred up from the shallows | copper |
| Fox | old nails or metal scraps, dug up from its cache | a seed of a wild-growing kind |
| Deer | scrap wood (twigs it browsed) | a cutting of a wild-growing kind |

- **Testing:** in development builds, Settings → Debug → Wildlife brings the season's visitor at once, whatever the hour.

## Guests

Once the cabin upgrade is finished, travellers now and then knock at the cabin and ask to stay the night in the guest bedroom (`src/config/guests.ts`, `src/world/guest.ts`).

| Guest | Travels in | Carries | Usual gift | Rarer gift | Keepsake (first stay) |
| --- | --- | --- | --- | --- | --- |
| Wren, hiker | spring–autumn | a pack with a bedroll | rope, or lavender, fern or spider plant seeds | bird of paradise seed, copper | a framed trail map, in the guest bedroom |
| Ines, painter | spring–autumn | a folding easel | glass or scrap wood | copper, a calathea seed | a painting of the valley, over the living room fireplace |
| Tomas, birdwatcher | spring–autumn | binoculars | peperomia, aloe, wax plant or lavender seeds | a moth orchid seed | a carved wooden bird, on the living room's coffee table |
| Maya, botanist | spring, summer | a satchel | calathea, string of pearls, wax plant or begonia seeds | a monstera, fiddle-leaf fig or bird of paradise seed, or an orchid cutting | a frame of pressed flowers, in the guest bedroom |
| Elias, stargazer | autumn, winter | a telescope | metal scraps or nails | copper | a star chart, over the guest bedroom's chest |
| June, potter | all year | a crate of pots | planter pots or soil | a jade or anthurium seed | a glazed vase, on the dining table |

- **When:** the first guest comes about 20 in-game hours after the upgrade is finished. Guests knock between 15:00 and 19:00, once the tutorial is done, while the player is in the valley (not on the lake) and awake. A notice says a traveller is walking up to the cabin (indoors: that someone is knocking). One guest at a time; the one who knocks is picked from those travelling that season, with guests who haven't stayed yet three times likelier.
- **At the porch:** the guest walks in from the road over the bridge and waits in front of the porch steps, turning to face the player when they come near. A "Talk to {name}" marker opens their request: who they are, what they ask, and **Welcome in** or **Not tonight**.
- **Not tonight, or no answer:** the guest leaves politely (unanswered, they go at 21:00). There's no penalty; the next guest comes 20–32 in-game hours later.
- **Welcome in:** the guest walks to the door and goes in. In the guest bedroom they sit up in bed reading until 22:00, then sleep; clicking them shows what they're up to.
- **Setting off:** at 07:00 the guest leaves (walking from the door to the road if the player is outdoors), unless the player is in the guest bedroom then: they wait until the player leaves it, at the latest 10:00. A notice says they've gone.
- **The gift:** a wrapped parcel and a note on the guest bedroom's chest, with a marker. Opening it shows their signed thank-you note and the gift, then **Take the gift** puts it in the bag. Usually 2–3 of a common thing; 15% of the time 1 of a rarer one (`rollGuestGift` in `src/game/loot.ts`). No one else knocks while a gift is waiting.
- **Keepsakes:** a guest's first stay also leaves a keepsake that stays in the cabin for good (`GUEST_KEEPSAKES` in `src/config/interior.ts`). Those hung on a wall hide with it when the wall is cut away.
- **Coming back:** guests come back any number of times; the journal counts their nights.
- **Next guest:** 36–60 in-game hours after a guest sets off.
- **Saves:** whether a guest is waiting or staying, the gift waiting on the chest, and how often each has stayed are saved; older saves load with no guests yet.
- **Testing:** in development builds, Settings → Debug → Guests → **Bring a guest** sends one to the porch at once, whatever the hour.

## Accounts and saving

- **New game:** name (1–24 characters), email, and password (at least 8 characters). The form states: "We'll only use your email to save your game."
- **Sign in:** a wrong email or password gets one generic error, so it doesn't reveal which accounts exist.
- **Forgotten password:** a reset link by email (online mode only).
- **Email confirmation (online):** when it's on, the player can play straight away. Progress is kept in the browser until they confirm and sign in, then moved to their account.
- **When it saves:** about 1.5 seconds after any change to progress, every 10 seconds (position and clock), and when the tab is hidden, closed or comes back online. Online, every save goes to the account, with a copy kept in the browser in case the connection drops.
- **Offline:** with no connection, saves go to the browser and Settings says so. As soon as the connection is back, the game checks the account for a newer save from another device, then syncs. Opening the game while the account can't be reached carries on from the browser's copy.
- **Updates:** when a new version is deployed, an overlay covers the game, saves it, and asks the player to reload (checked every two minutes and whenever the tab regains focus).
- **Other devices:** each save records which browser made it. When the tab regains focus, and every minute, the game checks the account; if another device saved more recently, saving pauses and the player picks **Load the newer game** or **Keep playing this one**.
- **Settings → Account** shows when the game was last saved and where (to the account, or in this browser only). Saving is automatic; there is no save button.
- **Returning players** see a summary first: everything collected in the bag (materials, seeds, cuttings, grown plants and coins), plants (planted, in your care, on display), time played as days in the valley, and the otter's friendship.
- **Settings → Account** (the last section) offers **Log out**, **Delete account** (permanent) and a link to the Privacy page. Both buttons also show for players still waiting to confirm their email; for them, Delete removes the progress kept in the browser.

## Naturalist's journal

A book of everything discovered in the valley (`src/game/journal.ts`), opened with the book button left of Plants, or **J**. 62 pages in six chapters, plus the otter's page:

| Chapter | Pages | A page unlocks when |
| --- | --- | --- |
| Plants | 20, one per species | a pot or garden bed of it first reaches full size |
| Bird gifts | 12, one per possible gift | a bird first brings it |
| Otter finds | 9: driftwood, scrap wood, metal, nails, glass, rope, copper, seeds, cuttings | the otter first brings it; the seeds and cuttings pages list each species it has found |
| Wildlife | 4: ducks, grey heron, red fox, roe deer | that animal is first fed (the page says when, where and in which season it visits, and what it leaves) |
| Weather | 11, one per kind | that weather first comes while playing |
| Guest book | 6, one per guest | that guest first stays the night (the page shows their signed note, how many nights they've stayed, what they tend to leave and where their keepsake is) |

- **Pages:** a discovered page shows its icon, the date it was first found ("Autumn · Day 45", counted the same way as the HUD), and a description; a locked one shows "?" and a hint. New pages are marked until opened, and each discovery shows a notification.
- **The otter's page:** its name (with Rename once you're best friends), hearts, seeds shared, finds brought back, and the dates you met and became friends, good friends and best friends, plus every rename.
- **Rewards**, once each (`CHAPTER_REWARDS`):

| Chapter complete | Reward |
| --- | --- |
| Plants | 30 coins, 1 moth orchid seed |
| Bird gifts | 20 coins, 2 bird of paradise seeds |
| Otter finds | 15 coins, 2 copper |
| Wildlife | 25 coins |
| Weather | 20 coins |
| Guest book | 30 coins, 1 bird of paradise seed |
| All 62 pages | a Naturalist stamp in the journal, and a curio cabinet (pressed leaves, a feather, river stones and a jar of seeds) in the bedroom loft |

- **Older saves** start the journal with what they already show: plants on display, in the bag or already grown, and the otter's friendship levels. Those pages carry no date.
- **Journals finished before the Wildlife chapter** keep their curio cabinet, but the Naturalist stamp waits until the four animals are fed too.
- **Journals finished before the Guest book** likewise keep their curio cabinet, and the stamp waits until all six guests have stayed.

## HUD and controls

- **Top left:** clock and calendar, then the resource bar in two rows of four (driftwood, scrap wood, stones, metal, soil, rope, seeds and cuttings, coins).
- **Top centre:** the tutorial step, then the current goal.
- **Bottom centre:** tools (1/2/3, and 4 for the canoe once it's built), inventory (I), the naturalist's journal (J) and plants (P). The journal button shows an amber dot while there are new pages to read.
- **Bottom right:** rotate and zoom buttons.
- **H** hides all UI for screenshots. On phones and touch screens an **eye** button left of the gear does the same: while the UI is hidden only the eye (now closed) and the gear stay, and tapping the eye brings everything back.
- **Photo mode:** the **camera** button left of the gear opens it. On touch screens it sits left of the eye and only appears once the eye has hidden the UI (`src/ui/PhotoMode.tsx`, `enterPhoto` in `src/engine/Engine.ts`). The rest of the HUD goes and a panel shows instead:
  - **Camera:** turn (any angle, no quarter-turn snapping), tilt (22–75°) and zoom (0.6–6×), with sliders or by dragging (up and down tilts) and scrolling or pinching. Q and E turn it 15° at a time.
  - **Time of day and season:** sliders that change only the picture. The game's clock stops while photo mode is open, the pretend time and season never reach the game (nothing grows, no visitor arrives, no weather page is added to the journal) and saves keep the real clock and weather. Another season shows its third day, with its likeliest weather; the real season shows the real weather.
  - **Save picture:** renders the view again at 4K on its longer side (3840 px, less if the graphics card can't) and saves it as a PNG named after the season and time. The HUD is never in it. On phones it opens the share sheet (to save to photos or send it on); on computers it downloads.
  - **Reset** puts the camera, time and season back. **H** or the eye hides the panel for a clear view; **Esc**, the ✕ or the camera button leaves, back to the real time and weather with the camera snapped to the nearest quarter turn. Clicks on the world don't walk the player meanwhile.
- **Language:** English, Spanish or Italian, chosen at the bottom of the start screens or in Settings → Language (remembered in the browser; the first time it follows the browser's language).
- **Phones and touch screens** (900px wide or less, or touch without a mouse): the toolbar drops its key letters, Settings → Controls lists touch controls instead of keys, and the tutorial says "tap" instead of naming keys.

The full controls table is in the [main README](../README.md#controls).
