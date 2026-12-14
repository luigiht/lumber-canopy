# Decisions

Significant choices made while building the game, newest areas last. Each says what was decided, why, and what it means for future work. When you change one, update it here rather than deleting it, so the history stays clear.

## Theme and rules

### Nothing is harvested by force

**Decision:** every resource comes from non-destructive sources:

- driftwood and scrap fished from the river (never fish);
- loose stones the river leaves behind;
- soil from compost;
- plants propagated from cuttings and seeds.

The character carries a hammer, rod or pickaxe; the original axe was removed.

**Why:** the brief's core rule ("no cutting trees, no harming wildlife").

**Implication:** new resources need a reuse or regrowth story. Item descriptions say where things come from in those terms (`src/game/items.ts`).

### The cabin costs materials

**Decision:** each of the seven build stages uses reclaimed materials, paid when work on that stage begins.

**Why:** in the original diorama the cabin was free; tying it to gathering gives the loop its purpose. Paying per stage (not all at once) keeps progress visible.

**Implication:** the goal hint tells the player exactly what's missing for the current stage.

### Click to walk, not WASD

**Decision:** the brief described WASD to move and E to interact. The game keeps its existing controls: click/tap to walk, click a marker to use something; WASD pans the camera and E rotates it. The tutorial teaches these.

**Why:** the isometric diorama was built around click-to-walk with pathfinding, which also works on touch screens.

## Accounts and data

### Email and password accounts instead of a Game ID

**Decision:** an earlier draft gave each player a shareable Game ID. It was replaced by email and password accounts.

**Why:** the user asked for it. Accounts work across devices and support password reset, and a Game ID would have been the only key to a save, so anyone who saw it could open the game.

**Implication:** the game promises to use the email only for saving the game, and has a Privacy page. The Privacy page must stay accurate.

### Supabase, behind an interface, with a browser-only fallback

**Decision:** the game talks only to `AccountService` (`src/services/account/types.ts`).

- **Online:** Supabase Auth and a `progress` table, protected by row-level security.
- **Offline:** when the Supabase variables aren't set, accounts and saves live in `localStorage`, with passwords hashed using PBKDF2.

**Why:** Supabase was to be configured later, but the game had to be playable end to end straight away.

**Implication:**
- Switching to Supabase means setting environment variables and running `supabase/schema.sql`, with no code changes.
- Never put the secret or service-role key in a `NEXT_PUBLIC_` variable.
- The email is stored only in Supabase Auth, never copied into game tables.

### Saves resume outdoors

**Decision:** being inside the cabin isn't saved. A game saved indoors reloads just outside the front door, and a befriended otter reappears beside the player.

**Why:** fewer edge cases when restoring (floors, stairs, the otter's position) for very little loss.

## World and visuals

### Moody, misty look from the reference

**Decision:** the look is based on *Misty Mountain Cabin and Waterfall Valley*:

- muted olive and pine greens, greyer stone, teal water;
- a desaturating grade with a vignette, and night-only bloom from lamps and windows;
- an overcast sky;
- mist that never fully clears, at most 55% thinner at midday.

**Why:** the brief asked for gloomy but cosy, and the user asked for "less colourful, more misty".

**Details:** [ART-DIRECTION.md](ART-DIRECTION.md).

### Mist rests on treetops; boxy clouds float clear of everything

**Decision:**

- **Mist sheets** sit 3.7–4.6 tiles above the highest ground under their whole footprint, which is pine-crown height. They never form over the river and fade out if they drift over it.
- **Valley clouds** (stacked boxes) float 2.6–4 tiles above ground or water, along the river beyond the play area and over the back hills.

**Why:** the first version placed mist relative to a single point, so it cut into the rock ledge and pools; the user asked that mist only ever touch treetops.

**Implication:** mist heights come from a precomputed "mist floor" map in `src/world/mist.ts`. New terrain features are covered automatically, because the map is built from the terrain.

### The road continues past the walkable area

**Decision:** the road follows a two-sine curve, defined once in `roadCenterX` in `src/config/world.ts`. It's painted on both the detailed terrain and the coarse far terrain, and the taxi follows the same curve.

**Why:** the road used to stop where the detailed terrain ended. Fog starts at 18 tiles, so the road (which reaches about 17 tiles out) stays clear.

### The interior is a separate cutaway scene

**Decision:** going inside hides the outdoors and shows a purpose-built two-floor interior centred on the origin, with walls that hide when they face the camera. The interior isn't carved out of the exterior cabin model.

**Why:** the exterior model has no inside, and a loft over the living room needs two walkable floors, which one heightmap can't represent.

**Implication:**
- Each floor has its own nav grid; stair markers switch between them.
- Inside stations use interior coordinates (`area: 'inside'` in `src/config/stations.ts`).
- Nothing outdoors may treat them as world positions; the outdoor scatter skips them.

### Shadows skip faces turned away from the sun

**Decision:** in the toon material, faces turned away from the sun don't sample the shadow map (`patchToonShadows` in `src/engine/toon.ts`). Indoors, the shadow map covers only the cabin, for sharper shadows.

**Why:** toon shading lights back faces partly, so shadow acne showed up as small triangles along the meshes. Those faces are already in the darkest band, so nothing is lost.

### The greenhouse: what the brief left open

**Decisions:**

- **It unlocks when the cabin is finished.** That's the one condition every player meets in order; copper and glass are then what the build itself asks for.
- **The log pile is refunded, not moved:** clearing it puts 6 driftwood in the bag.
- **No cozy meter of its own.** Plants on its benches are growing, not on display, so they don't count towards the potting table's extra pots.
- **Potted plants only:** seeds and cuttings in pots. Garden-field beds stay outdoors.
- **A fixed six pots:** 1.5× the four a cabin room holds at most (`roomPots` × `potFactor` in `src/config/greenhouse.ts`), with one place on the benches for each.
- **It's part of the outdoor world, not a separate scene** like the cabin's interior: the player walks in through the door, and the roof and the walls facing the camera hide while they're inside.
- **Pots take fixed places on the benches**, as on the potting table. The brief mentions grid snapping and ghost previews for placement; the game places plants in fixed spots everywhere, so the greenhouse does too.
- **Its starter components are bag items but not on the resource bar**, which lists the ten gathered materials.

**How it's built:** the cabin and the greenhouse share one staged build (`src/world/staged.ts`) and one site controller (`src/engine/BuildSite.ts`).

### The spire house: ruins cut from the finished model

**Decision:**

- **One model, three uses.** `src/voxel/models/spireHouse.ts` rasterises the whole house once (a port of the reference scene's shapes, at half a tile per unit, 8 voxels per unit) and tags every voxel with its stage. The ruins are the stony voxels of the terrace, walls and tower below a jagged noise height, recoloured weathered and mossy; each stage's mesh is its own tag minus those voxels, so the stages rise over the old stone with nothing doubled up, and the finished house keeps its weathered base. The rubble, fallen beams and weeds are a separate model that sinks away as the rubble is cleared.
- **Built at the cabin's scale, from 1/16-tile voxels.** Half a tile per model unit puts its doors at the cabin's height and matches the interior's layout; a first version at a quarter tile per unit came out with doors shorter than the player. The lake's west shore was pulled in 2 tiles (the east shore and the market didn't move) so the house, 15 tiles across and 8.5 deep with a spire 21 tiles high, fits inside the detailed terrain.
- **Meshed from tags, not one grid per stage.** One master grid (256×344×156) and a tag array, meshed in 32-voxel chunks that skip what a part isn't in. Faces are hidden where a part touches the ruins or an earlier stage, since those always show with it, and speckled colours (moss, slate, weathering) come in 2-voxel blocks so faces still merge. The finished house is about 220k triangles and takes about 1.3 s to make on desktop, so it's made on a Web Worker during the canoe trip; the rest of the lake is made a step per frame while the screen is dark, with a loading ripple, rather than in one frame (which froze the game for 2.5 s on desktop and about 10 s at a phone's speed). The first trip's dark screen lasts longer on slow devices instead.
- **Front steps on whole voxels.** Three steps of two voxels each up to the terrace, so the lowest tread stands an eighth of a tile clear of the grass (a tread flush with the ground flickered against it), and the planters and cheek walls stop where the steps do, inside the plot's blocked rectangle.
- **Its own interior scene,** laid out from the exterior's footprint, rather than reusing the cabin's `Interior`: the floor plans, stairs and three floors differ too much to share.
- **Unlocked on the first lake visit, for plants only:** the user's choices when the feature was planned.
- **The plot is levelled, with an apron.** The west shore rises toward the hill, so a `flat` rectangle in the lake's world config levels the ground under the terrace and for 1.5 tiles round its back and ends before easing back into the hill; with less, the slope climbed over the terrace's stone sides within a tile. The house stands with its front door straight up the steps from the west shore jetty.

**Implication:** the stage costs only use items the player already gathers or buys at the market. New spots go only on the end of `HOUSE_SLOTS`, since the saved decor is read by index.

## Seasons and weather

### Season colours come from a shader, not new models

**Decision:** voxel colours stay as modelled. The mesher tags each face with a surface kind (`aSurf`: grass, leaf, pine, shrub, flower, window glass), and a shared shader patch (`src/engine/seasonLook.ts`) recolours each kind per season, adds flowers, fallen leaves and blossom by hashing the voxel cell, and puts snow on every top face. Broadleaf canopies are meshed apart from their wood, so leaves can drop out voxel by voxel; hidden twigs inside the canopy form the bare winter tree.

**Why:** the brief asked for palettes over new models, and one set of uniforms recolours the whole valley each frame with no re-meshing.

**Implication:** a new outdoor palette colour that should change with the seasons needs an entry in `src/voxel/surfaces.ts`. Characters, animals and the interior use the plain material and never take snow.

### Growth runs on season-paced clocks

**Decision:** pots, garden beds and seed trees measure time on their own clocks (`growth` in the save), which move with the in-game clock times the season's rate.

**Why:** growth was "elapsed hours since planting", so a rate that changes mid-growth needed a clock that keeps count rather than one timestamp. Older saves start their clocks at their elapsed hours, so nothing in progress jumps.

### What the brief asked for that the game doesn't have

**Decision:** the brief's Cozy meter, seasonal shop items, a journal, watering, window light for displayed plants and a fire you light were not built. The nearest real systems took their place: growth speed for the potting table and beds, rain as watering for the beds, seed trees for "tree regrowth", and frost and raindrops on the inside of the windows for weather seen from indoors (the outdoors isn't drawn while you're inside).

**Why:** each needs a system of its own first; agreed with the user before building.

### Weather has no settings

**Decision:** the brief's "Reduce weather effects" toggle (fewer particles, no lightning flashes) was built, then removed at the user's request: weather always plays the same way, with no setting. Settings has no Weather section, and the choice an older version saved in the browser is cleared on load (`src/game/display.ts`).

### No sound for now

**Decision:** synthesised weather sounds (rain, wind, thunder) were built with the seasons, then taken out at the user's request; sound will be designed later in more detail. Lightning still flashes, silently.

## Interface

### Pixel-art icons as text grids

**Decision:** every icon is a 16×16 (simple buttons 12×12) grid of characters with a palette, in `src/ui/pixelIcons.ts`, drawn as crisp SVG by `ItemIcon`. No emoji.

**Why:** emoji looked inconsistent with the pixel world and differ by platform. Grids are easy to edit and keep every icon on the same pixel scale.

**Implication:** a new item or button needs a grid icon. Icons were drafted with shape helpers and an automatic outline, then previewed before being added.

### Two fonts: Pixelta for headings, DM Sans for reading

**Decision:** Pixelta (pixel font) for headings, buttons, box titles and the clock; DM Sans for body text and form fields.

**Why:** Pixelta all over was hard to read. Pixelify Sans and DotGothic16 were tried for body text first; the user chose a non-pixel sans for readability.

**Implication:** use the `.heading` style for panel and card titles.

### UI text sizes scale with a setting

**Decision:** all UI font sizes are `calc(Npx * var(--text-scale))`. The text size and brightness options were later removed from Settings, so `--text-scale` stays at 1 and brightness at its default; the variable is kept so a size option could come back without touching every style.

**Why:** the brief's accessibility requirement (legible under gloomy lighting).

## Companion

### The otter eats plant seeds and follows you

**Decision:**

- **Food:** any plant seeds.
- **Friendship:** reached at 3 feeds, with better finds at 10 and 25.
- **Behaviour:** follows the player outdoors.
- **Finds:** fishing debris with higher rare odds, favouring seeds.
- **Supply:** the starter kit includes 3 seeds, exactly enough to befriend it.

**Why:** the user's choices when the feature was planned.

**Known trade-off:** seeds are scarce, so after befriending, feeding slows down. A common "seed mix" item is the planned fix if it feels too slow.

### Seasonal wildlife: fed with seeds, one visitor at a time

**Decision:**

- **Who:** one kind of animal per season: ducks (spring), a grey heron (summer), a red fox (autumn) and a roe deer (winter), at most one about at a time, alongside the birds.
- **Food:** any seed, as for the birds and the otter. No watching or photographing: feeding is the only interaction.
- **Gifts:** existing materials, each with a reason to be where that animal is (driftwood at the bank, glass from the shallows, a fox's cache, browsed twigs). No new items, and nothing is taken from the animals, in line with "Nothing is harvested by force".
- **Journal:** a counted **Wildlife** chapter with one page per animal, dated the first time it's fed.
- **Saved visit:** the visit stores which animal it is, so a reload or a change of season mid-visit keeps the same animal until it leaves.

**Why:** the user's choices when the feature was planned (any seed, a small gift, fed only, one entry per animal).

**Implication:**

- A journal finished before this chapter loses its Naturalist stamp until the four animals are fed. Its curio cabinet stays, because that follows the saved `'all'` reward, not the page count.
- Seeds now feed five kinds of visitor, which sharpens the otter's known trade-off: the "seed mix" item is still the planned fix.
- A new visitor needs an entry in `WILDLIFE_DEFS` (`src/config/wildlife.ts`), a gift table in `src/game/loot.ts`, a rig in `src/world/wildlife.ts`, a model, a pixel icon and translations.

### Guests: a roster of travellers who stay in the guest bedroom

**Decision:**

- **Who:** six named travellers (a hiker, a painter, a birdwatcher, a botanist, a stargazer and a potter), each travelling in certain seasons, who can come back any number of times. One at a time, in the late afternoon, only once the cabin upgrade has built the guest bedroom.
- **The stay is fully visible:** the guest walks in over the bridge, waits at the porch, goes in, reads and then sleeps in the guest bed, and leaves at dawn. Departure waits (until 10:00 at most) while the player is in the guest bedroom, so a guest never vanishes in front of them.
- **Gifts:** existing materials and seeds, each with a reason to come from that traveller, plus one keepsake per guest on their first stay, which stays in the cabin for good. Keepsakes are scenery, not items.
- **No penalty for saying no:** declining, or not answering, just means the next guest comes a little sooner than after a stay.
- **Journal:** a counted **Guest book** chapter, one page per guest, dated their first stay.
- **Guests in text:** referred to by name, or as they/them.

**Why:** the user's choices when the feature was planned (a roster of about six, materials plus one keepsake each, fully visible, a journal chapter), as a social touch in a single-player game that gives the guest bedroom a use.

**Implication:**

- A journal finished before this chapter loses its Naturalist stamp until all six guests have stayed. As with Wildlife, its curio cabinet stays.
- A new guest needs an entry in `GUEST_DEFS` (`src/config/guests.ts`), a gift table in `src/game/loot.ts`, an accessory and a keepsake model in `src/voxel/models/guests.ts`, a keepsake spot in `GUEST_KEEPSAKES` (`src/config/interior.ts`), a pixel icon and translations.

## Platform and repo

### SEO and GEO text in one place

**Decision:** the game's description, features, keywords and share-image alt text live in `src/config/site.ts`, which feeds:

- page metadata and share cards;
- structured data identifying the page as a video game;
- the web manifest;
- `llms.txt`;
- the hidden description on the home page.

**Why:** search engines and AI assistants should describe the game accurately, and the text should change in one place when the game does.

**Implication:** set `NEXT_PUBLIC_SITE_URL` in production, or links point to localhost.

### pnpm

**Decision:** the project uses pnpm (`pnpm-lock.yaml`).

The stale `package-lock.json` was removed so Vercel (and anyone else) installs with pnpm and the locked versions.

### Deployed on Vercel from GitHub

**Decision:** Vercel's GitHub integration deploys `main` to production on every push, and previews other branches. There's no `vercel.json`; the defaults fit a Next.js app.

**Implication:** the site address falls back to Vercel's production URL. A broken build blocks the deploy, so run the checks before pushing. Details are in [DEPLOYMENT.md](DEPLOYMENT.md).

## Open items

- **Privacy page placeholders:** data region, privacy contact email and an inactive-account policy. The wording needs a GDPR / UK GDPR review before launch.
- **No license** has been chosen; all rights are reserved for now.
- **Visual checks:** most visual changes were checked with scripts (reachability, clearance, proportions) rather than in a browser. Look at new visuals in the running game.
