# Architecture

A Next.js app with one main page: React renders the UI over a three.js canvas. The engine owns everything 3D; React owns state and UI; they talk through a small set of methods and events.

```
app/page.tsx ──► src/game/Game.tsx ──► Engine (three.js)  ◄── methods ──  actions / session
                        │                  │ events (onHour, onBuild, onArrive, payStage…)
                        ▼                  ▼
                   src/ui/Hud.tsx ◄── useGame (Zustand store) ◄── actions update state
```

## Layers

| Folder | Owns | Notes |
| --- | --- | --- |
| `src/config/` | Data: world layout, road, stations, cabin stages, interior, site text | Plain constants and pure helpers. No three.js, no React. |
| `src/voxel/` | Voxel grid, greedy mesher, palette, every model | Models are functions returning a `VoxelModel` (1 voxel = 1/16 tile). |
| `src/world/` | Scene pieces: terrain, far terrain, water, props, mist, nav grid, character, otter, cabin, interior, stations | Each is a class with a `group` to add to the scene and an `update()`. |
| `src/engine/` | `Engine`, isometric camera, day/night, seasons look and weather, post-processing (outlines, bloom, grade), toon material | `Engine` builds the scene and runs the frame loop. |
| `src/game/` | State (`store.ts`), rules (`actions.ts`), saving/accounts (`session.ts`), data tables (items, plants, tools, loot, otter) | Rules are plain functions over the store. |
| `src/services/` | `AccountService`: Supabase or browser-only | The game never calls Supabase directly. |
| `src/ui/` | HUD, panels, onboarding, settings, pixel icons | React components reading the store. |

## Key flows

**Startup**

1. `Game.tsx` creates the `Engine` and wires its events.
2. It loads display settings, then calls `initSession()`.
3. That shows the start screen, or the welcome-back summary for a signed-in player.
4. `startPlaying()` copies the save into the store, calls `engine.restore()` (or `playArrival()` for a new game), and starts autosave.

**Using a station**

1. A click on a marker or mesh calls `engine.goTo(id)`, which walks the player there.
2. On arrival, the engine fires `onArrive(id)` and `actions.interact()` runs the station's behaviour: open a panel, start a gather task, start fishing, change floor, sleep, and so on.

**Timed work** (gathering, building, fishing)

1. `engine.work(stationId, seconds, onDone)` or `engine.fish()` puts the character in a work pose.
2. Walking away cancels the task.
3. Building is driven by `Engine.updateBuild`, with one `BuildSite` each for the cabin, the greenhouse and the lake's spire house (all three are a `StagedBuild`, `src/world/staged.ts`). A site asks `payStage(i)` before starting each stage. The spire house's site is made with the lake (on the first trip there), so its saved state waits in the engine until then.

**Making the lake** (the first trip there)

1. When the canoe pushes off, the spire house's meshes start on a Web Worker (`src/world/spireHouse.worker.ts`, via `requestSpireHouseMeshes` in `spireHouseMeshes.ts`); they come back as transferred typed arrays.
2. Once the screen is dark, `LakeArea.build()` (a generator) makes the rest one step per frame (terrain, far terrain, ground meshes, water, scenery, paths, then the house once its meshes are in). The overlay shows a loading ripple meanwhile.
3. The lake is swapped in and drawn for a few frames behind the dark screen, so its meshes upload and its shaders compile before it fades in.

`LakeArea.create()` builds it all at once, for scripts run in Node and for any path that needs the lake straight away.

**Keeping the world in sync with state**

- `Game.tsx` subscribes to the store and pushes changes into the scene: stone piles, displayed plants (outdoors and inside), and pots on the table.
- The engine reports the clock every 0.25 s through `onHour`. That updates `elapsed`, which drives growth and refills (`tickWorld`).

**Saving**

- `requestSave()` debounces writes.
- `buildSave()` combines store progress with `engine.snapshot()` (clock, cabin, player position, weather and snow).
- With Supabase, a local backup copy is also written, and the newer copy wins on load.
- Old saves are filled in by `normalizeSave()`.

## Coordinates and scale

- 1 tile = 1 world unit. Ground level is y = 0; the map is centred on the origin.
- **Default camera:** looks from the +x/+z corner. The river runs north–south around x = 4–8, and the road is east of it around x = 13–17.
- **Detailed terrain:** 40×40 tiles at 1/8-tile voxels.
- **Far terrain:** a heightmap ring out to 96 tiles, with 1/8-tile columns, animated seasonal water and full-detail forest and bank scenery. It is drawn in 32-tile chunks, and the forest outside the play area in 24-tile cells, so the camera skips what it can't see; trees in the mist switch to a half-resolution copy while a prop voxel covers under about 1.5 screen pixels (`Props.setDetail`, called each frame by the engine). Navigation remains limited to the detailed terrain.
- **Props and characters:** 1/16-tile voxels.
- **Interior:** its own scene centred on the origin; outdoors is hidden while you're inside. The spire house has another (`HouseInterior`, `src/world/houseInterior.ts`) with three floors; while in it the store has `inside: true` and `area: 'lake'`, and its stations have `area: 'house'`.
- **Navigation:** `NavGrid` (4 cells per tile, A*) is built over a `NavSurface`.
  - Outdoors: `NavGrid.forWorld`.
  - Inside: one grid per floor, in the cabin and in the spire house.
  - Station footprints and the cabin are blocked with `blockRect`.

## How to…

**Add an item**

1. Add it to `MATERIALS` in `src/game/items.ts`, with a source story.
2. Add a pixel icon to `src/ui/pixelIcons.ts`.
3. Add it to loot tables, costs or the resource bar as needed.

**Add a station**

1. Add a `StationDef` in `src/config/stations.ts` with a new `kind`, a position, a standing `spot` and a `face` point.
2. Give it a model in `src/voxel/models/stations.ts` and create it in `src/world/stations.ts`. Add it to `footprints()` if it should be solid.
3. Handle the kind in `interact()` in `src/game/actions.ts`, and set its marker icon in `GameHud.tsx`.

**Tune seasons or weather:** everything is data in `src/config/seasons.ts`: season length, day lengths, colours, growth rates, and the weighted weather table per season. A new kind of weather needs an entry in `WEATHER` (its rain, snow, cloud, fog, wind and storm values), a label translation and, if it should show in the HUD, an icon in `WEATHER_ICON` (`src/ui/SeasonHud.tsx`).

**Add a journal page or chapter:** pages come from existing tables (`PAGES` in `src/game/journal.ts`): a new species, bird gift, otter find material or weather kind gets its page automatically. A new chapter needs an entry in `PAGES`, `CHAPTER_NAMES`, `CHAPTER_HINTS` and `CHAPTER_REWARDS`, a field in `JournalSave`, a `journalDiscover(...)` call where it's found (`src/game/actions.ts`), and in `src/ui/panels/JournalPanel.tsx` a tab colour (`TAB_COLOR`), a title-page icon (`CHAPTER_ICON`) and an `EntryText` case.

**Add a plant species:** add it to `SPECIES` in `src/game/plants.ts` and give it a shape in `pottedPlant()` in `src/voxel/models/stations.ts`. Seeds and cuttings for it then exist automatically. Then generate its icon: with `pnpm dev` running, run `scripts/plant-icons/render.mjs` and then `scripts/plant-icons/pixelize.py` (see the notes at the top of each), which rewrite the plant icons in `src/ui/pixelIcons.ts` from the voxel models.

**Add a guest:** add an id to `GuestId`/`GUEST_IDS` and an entry to `GUEST_DEFS` in `src/config/guests.ts` (look, hat, accessory, seasons and text), a gift table to `GUEST_GIFTS` in `src/game/loot.ts`, a keepsake id with a model in `keepsake()` (`src/voxel/models/guests.ts`) and a spot in `GUEST_KEEPSAKES` (`src/config/interior.ts`; give a wall-hung one its `wall` so it hides with it), a pixel icon, and translations. A new accessory needs a case in `accessory()`. The journal page follows from `GUEST_IDS`.

**Change the game's description:** edit `src/config/site.ts`. Metadata, structured data, the manifest and `llms.txt` all follow.

**Add a saved field**

1. Add it to `SaveState` and `newGameState()`, with a default in `normalizeSave()`.
2. Add it to `Progress` and `progressOf()` in the store.
3. Include it in `buildSave()`.

## Checking changes

- **Before every commit:** `pnpm typecheck` and `pnpm lint`.
- **Production build:** run `pnpm build` with `pnpm dev` stopped, because they share `.next`.
- **World logic** (reachability, clearance, rules) can be checked without a browser. Transpile `src/**/*.ts` with the TypeScript compiler API into a scratch folder and run small Node scripts. Most modules under `src/world`, `src/config` and `src/game` don't need WebGL.
- **Visual changes:** look at them in the running game. Hidden UI (H) helps for screenshots.
