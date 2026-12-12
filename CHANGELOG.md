# Changelog

All notable changes to Lumber & Canopy are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Guests:** once the cabin upgrade is finished, travellers now and then knock in the late afternoon and ask to stay the night: Wren the hiker, Ines the painter, Tomas the birdwatcher, Maya the botanist, Elias the stargazer and June the potter, each travelling in certain seasons and carrying something of their trade. They walk in over the bridge and wait at the porch; welcome them in and they read in the guest bed, then sleep, and set off at dawn, leaving a wrapped gift and a signed note on the guest bedroom's chest (materials or seeds, now and then a rarer one). A guest's first stay also leaves a keepsake in the cabin for good: a trail map, a painting over the fireplace, a carved bird, pressed flowers, a star chart or a glazed vase. Saying no costs nothing. A new **Guest book** chapter in the journal has a page for each guest, with their note and how many nights they've stayed, and 30 coins and a bird of paradise seed for all six. Older saves load with no guests yet; Settings → Debug → **Bring a guest** sends one at once in development builds. The landing page has a card for them, and its journal card counts the new chapter; the lake's farmers market now has a card of its own there too, beside Photo mode and **Welcome guests**.
- **A lake and farmers market:** build a canoe, then use slot 4 to reach the valley jetty and paddle downriver. Explore the lake, land at either shore jetty and visit the market for plants, seeds and supplies, or sell surplus materials. Jade, anthurium and calamondin are new market plants. Paddle back to the river mouth to return home.
- **Cabin upgrade, a wing with two new rooms:** once every plant spot in and around the cabin has a plant, the workbench's new **Upgrade cabin** tab (marked "New" the first time) takes 24 driftwood, 4 metal scraps, 4 rope and 6 old nails. The work finishes on its own 3 in-game days later. It adds a wing beyond the living room's left wall and rearranges the cabin around it. The **living room** moves into the wing, open to the rest of the ground floor, with the fireplace on the wing's outer wall facing the sofa across a clear hearth, and a low bookcase under the window beside it. The old living area becomes a **garden room** with a potting bench. The kitchen's tiles reach further in, its dining table grows to seat four, and an open shelving unit with plants on top and vases on its shelves stands between it and the garden room as a divider. The furniture that stood against the old wall moves to the walls, so nothing stands in the way between the two rooms. Upstairs, a **corridor** along the railing runs from the stairs to a door into the bedroom and a door into the new **guest bedroom** (bed, bedside table, chest and lamp, walled off from the living room below), so neither bedroom is reached through the other. The upgrade adds 9 more plant spots (7 in the wing, 2 on the kitchen's shelving unit), for 34 in all. The camera moves over as you walk into the wing. The walls upstairs drop to half height, rather than vanishing, when they'd block the view, so the two bedrooms always look separate. Older saves load with the upgrade not started.
- **Keep the free-plan Supabase project awake:** `supabase/keepalive.sql` adds a harmless `ping()` function the anon key may call plus a pg_cron job, and a GitHub Actions workflow calls `ping()` every three days so the project is never idle for the 7 days that trigger a pause.
- **Sell seeds at the delivery box:** seeds now sell for coins too (not trade), at about an eighth of the grown plant's price, at least 1 coin: one at a time or the whole stack.
- **A path to the greenhouse:** once the greenhouse is finished, a dirt footpath runs from the cabin clearing to its door, its edges frayed into the grass like the garden field's.
- **More furniture and plant spots in the cabin (25 spots in all):** a stepped plant stand by the living room's left wall, a low bookcase beside the fireplace with two pots on top, floating shelves on the back and left walls, an open shelving rack in the kitchen, and a mid-century lounge chair and ottoman facing the fire with a small table for a plant beside them. Saved plants stay where they were; the new spots start empty.

- **Greenhouse, a second building project:** once the cabin is finished, the workbench has a Greenhouse section (marked "New" the first time). Starting it makes plot stakes and footing stones; the rest is built at the plot where the log pile sits, beside the garden field, in seven stages like the cabin's, with copper and glass needed from the frame onward. Clearing the log pile puts its logs in the bag. The finished greenhouse holds six pots that grow at the summer pace all year. Its copper frame weathers to green, the glass frosts in winter and runs with rain, snow lies on the roof, and it glows from inside at night. Walk in through the door and the roof and near walls hide.
- **An icon for every plant species:** a simple front-view pixel icon of each plant in its pot, made from the game's own voxel models, shown in the bag, the journal, the Plants panel, when placing plants and at the delivery box.
- **Naturalist's journal** (J, or the book button left of Plants): 53 pages to discover, one for every plant species grown, every bird gift, every otter find, every seasonal animal fed and every kind of weather, each dated when first found, plus the otter's page with its name and your friendship history. Completing a chapter gives coins and seeds or copper; completing the whole journal adds a curio cabinet to the bedroom loft.
- **Name the otter:** the otter is Otis, the otter, until you become best friends. Then hearts pop above it, it hops for joy and offers to take a new name; choose **Maybe later** and you can rename it any time from its panel (as often as you like, or reset to Otis). Names are 1–16 characters with at least one letter, checked as you type. The name shows on a tag over its head and everywhere it's mentioned, and is saved with the game.
- **Seasons:** spring, summer, autumn and winter, 7 in-game days each (`src/config/seasons.ts`), shown in the HUD as an icon and "Autumn · Day 45" (total days played, never reset), with a notification when a new season begins. Colours blend in over each season's first day: fresh grass, flowers and blossom in spring; deep greens in summer; straw grass, turning and falling leaves in autumn; snow on the ground, roofs, rocks and pine boughs, bare broadleaf trees and an icy stream in winter. Days are longer in summer and shorter in winter, the light changes with the season, and the cabin's chimney smokes more and its windows glow warmer in the cold months.
- **Weather** from a weighted table per season: morning mist, showers and light rain in spring; thunderstorms in summer; overcast, rain, fog and windy days in autumn; light and heavy snow in winter. Spells last 2–8 in-game hours and fade into each other. Rain and snow fall around the camera and stop at the cabin's roofline; rain darkens surfaces and splashes, snow builds up and melts again in early spring. Weather and the snow on the ground are saved.
- **Seasonal growth:** pots and garden beds grow faster in spring and more slowly in winter (never stopping), rain waters the garden beds, and seed trees refill fastest in spring and rest in winter. Windows frost over and catch raindrops inside the cabin.

- **Landing page at the root (`/`), with the game moving to `/game`:** what the game is and how it plays, built in the game's wood-and-pixel style. It covers the plants (all 17, rendered from the game's own models), the cabin's build stages in a carousel, tool levels, the otter, birds and other features, a mouse-and-keyboard vs touch controls table, and an FAQ (also published as structured data). Every count and list comes from the game's config, and every Play button leads to the game at `/game`. The old `/landing` address redirects to `/`, and sign-up confirmation emails now return players to `/game` (add `<site>/game` to Supabase's redirect URLs).
- **Six new plants:** peperomia, aloe vera, wax plant, string of pearls, fiddle-leaf fig and moth orchid, each with its own voxel model. The orchid's seeds come only from visiting birds.
- **Every plant looks a little different:** four looks per species (leaf layout, size, greens and flower colours), so a cabin full of the same plant still feels varied.
- **Compost heap upgrades** at the workbench: level 2 holds 6 soil and refills in 4.5 h, and level 3 holds 8, refills in 3 h and gives 2 soil per scoop. The bin's look changes with each level.
- **Visiting birds:** now and then a bird lands near the cabin. Feed it a seed and it flies off and brings back a gift (rarer for pricier seeds), then leaves; the next one takes a day or more.
- **Photo mode:** a camera button beside the gear (on touch screens, beside the eye once it has hidden the UI). It stops the clock and frees the camera to turn to any angle, tilt and zoom further, with sliders for the time of day and the season that change only the picture. **Save picture** renders the view at 4K (3840 px on the longer side) without the HUD and downloads it, or opens the share sheet on phones.
- **A canoe to make at the workbench:** 12 driftwood and 4 rope, then a few seconds of hammering at the bench (walk off and it waits half built, already paid for). Once finished it takes slot 4 of the toolbar (key 4) and can carry you downriver to the lake.
- **Seasonal wildlife:** a different visitor each season: a pair of ducks on the river in spring, a grey heron in the shallows in summer, a red fox at the forest edge in autumn and a roe deer in winter. Each waits a while to be fed a seed, then leaves a small gift (driftwood from the bank, glass from the shallows, something from the fox's cache, twigs or a cutting from the deer) and goes. A new **Wildlife** chapter in the journal has a page for each animal, filled the first time it's fed, and 25 coins for all four.
- **Hide the UI on phones:** an eye button beside the gear hides the interface, leaving only the eye (closed) and the gear.
- **Seed trees:** the four broadleaf trees now and then have 1–2 seeds caught in their branches, mostly spider plant and pothos. A picked tree has seeds again after 10–16 in-game hours, and its marker dims until then.
- **Garden field:** a rope-fenced patch in front of the cabin, where you build raised beds (3, then 6) and sow seeds there with a little soil and no pot. Each bed gives back 2–3 seeds of its kind.
- **Email confirmation in Settings:** the Account section marks an unconfirmed email with "(Not confirmed)" next to the address (nothing is shown once it is confirmed), checks again with the server when Settings opens, and lets you resend the confirmation link (with a 60-second cooldown) or check again. Players still waiting to confirm can enter their password to check after confirming on another device; their game then moves to the account without leaving play.

### Changed

- **Smoother on phones:** about 4.1 million triangles a frame came down to about 1.8 million on a phone (3.4 million on desktop) without lowering resolution. The forest outside the play area and the far terrain are drawn in map chunks, so the camera skips what it can't see; the far terrain merges its flat tops and walls into larger faces; the trees out in the mist switch to a half-resolution copy of themselves while their voxels are smaller than about one and a half screen pixels (phones at the default zoom), and back when you zoom in; and the post-processing chain skips a full-screen pass and two multisample resolves per frame.
- **The workbench panel looks like a workbench:** a pegboard across the top with its name on a painted board, and a planked bench top in a dark frame with the cards set into it like trays. Its sections are index tabs hanging from the pegboard onto the bench, like the journal's but all in one colour (dark brown fading to oak, so the labels read clearly), with the open one running on into the bench: **Make**, **Upgrade tools**, **Upgrade garden** and, once the cabin is finished, **Greenhouse** and **Upgrade cabin** (each marked "New", on the same line as its name, the first time). They stay on one row, scrolling sideways on phones, and left and right arrows move between them. Finished work is stamped on its card, like a finished chapter in the journal: "Level 3" on a tool or the compost heap at its top level, "Built" on the greenhouse, "Upgraded" on the cabin.
- **A workbench icon for the workbench:** its marker shows a bench with a vise and a saw on a pegboard, instead of the hammer.
- **A proper claw hammer:** the hammer looked like an axe, both in the character's hand and as an icon. It now has a square striking face on a short neck and a split claw curling back toward the grip, and the character holds it face down, so each swing lands with the face.
- **The toolbar sits bottom left** on desktop too (it was centred), mirroring the rotate and zoom buttons bottom right.
- **Settings, Account section:** a **Save now** button saves the game straight away (it shows "Saving…" while it works). **Log out** and **Delete account** move to the right of the row, and the Privacy link is gone from Settings (the privacy policy is still linked from the footer of the start screens and the landing page).
- The living room is rearranged around the new furniture: the green armchair sits at the coffee table's corner, the lamp table moves toward the front corner, and the floor lamp is gone.
- Inside the cabin, you arrive just inside the front door, and the "Go outside" marker sits above it.

- The Plants panel (P) no longer has the "On the potting table" and "Plant something" sections; they're at the potting table itself.
- The workbench, potting table and garden field markers show just their names (the field's still says "Seeds ready!" when they are).
- **Naturalist's journal:** no page numbers; on phones it's sized like Settings, the Otter tab scrolls as one page, and its close button is the same size as the other dialogs'.
- **Welcome-back summary** now shows everything you've collected (materials, seeds, cuttings, grown plants and coins), plants (planted, in your care, on display), time played in days in the valley and how things stand with the otter, instead of cabin, propagation, tools and coins.
- The potting table no longer lists the plants on display ("In and around your cabin"); the Plants panel (P) still does.
- **Cabin exterior** redesigned after the cozy forest cabin sheets:
  - a straight, even slate roof with fine shingles, bargeboards, fascia and rafter tails;
  - a raised stone-block foundation;
  - board-and-batten walls with honey A-frame timbering and bigger windows;
  - a stone chimney with a firebox base;
  - a porch on stone piers, with balustered railings and four steps;
  - flower boxes, a bench, crate and barrel, a doormat, ivy and shrubs;
  - six small stake lanterns around the cabin (by the steps, the porch corners, the woodpile and the right side) that glow and cast small pools of warm light at night, in place of a lamp post;
  - a woodpile of round, staggered logs with bark rims, pale cut ends and uneven lengths, under a slate lean-to, with a chopping stump and axe beside it.
- **Cabin interior** is roomier (10 × 8 tiles, up from 8 × 6) and restyled:
  - log walls framed in honey timber, with a vaulted gable on the back wall;
  - a stone fireplace in place of the wood stove;
  - a green sofa and armchairs, and a green-and-gold rug;
  - a balustered loft railing and a reading chair in the loft;
  - a bedside table and lamp on each side of the bed, the wardrobe moved into the corner clear of the windows, and a sideboard under the back loft window holding the corner plant spot.
- **Footbridge** rebuilt in more detail: stone abutments set into both banks, a gently arched plank deck (with gaps, knots and nails) on two stringers, two braced trestle bents standing in the river, railings with posts, a handrail and a mid rail, mossy stone pillars at each end and a lantern on the cabin side. The dirt paths now run right over the bank onto the bridge at both ends, and the player follows the deck's arch.
- **Placing plants:** mature pots on the potting table offer **Put in bag** (main) and **Take cuttings**; there's no Place button there or in the bag list anymore. Plants are placed by walking to a spot.
- **Outdoor plant spots** are only the 4 on the porch (the 9 garden spots around the cabin and paths are gone), with markers and terracotta saucer placeholders like the spots inside; they appear once the cabin is built. Plants that stood in garden spots in older saves go back into your bag.
- **Potting table marker** shows a potted plant, so it no longer looks like the garden field's sprout.
- **Goal tips** (such as "A plant is ready!") have an × to close them; a tip comes back when the goal changes.
- **Phones:** the tools and rotate buttons share the bottom row on narrow screens too, instead of the rotate buttons floating above the tools.
- **Porch plants hang on the railing:** the four porch spots are small wooden planter boxes hooked over the front handrail, two either side of the steps; an empty spot shows an empty planter of soil.
- **Workbench:** the planter pot sits in the same darker card as the tool upgrades, with how many you have, its cost (and what's missing) and a highlighted Make pot button when you can afford it.
- **Phones and touch screens:** Settings → Controls lists touch controls (tap, tap a marker, the tool, bag and plant buttons, drag, pinch, two-finger pan) instead of keys; the tutorial talks about tapping instead of key presses; and the toolbar hides its 1/2/3, I and P key letters.
- **Spanish and Italian:** the whole game (screens, HUD, panels, messages, tutorial, item, plant, tool and place names, and the reset-password page) is available in English, Español and Italiano. The language follows the browser the first time, can be changed from the bottom of the start screens or in Settings → Language, and is remembered in the browser. Text is written in English in the code and wrapped in `t()`; `src/i18n/es.ts` and `it.ts` hold the translations, and anything missing shows in English. The Privacy page itself stays in English.
- **Bottom bar on the start screens:** the copyright, "Created by Luis Hermosilla", Privacy and the language picker sit in one line of small text along the bottom of the screen, outside the cards, separated by middle dots. Privacy links were removed from inside the cards, and the Back link from the sign-in screen.
- **Intro screens show the empty valley:** before play (loading, start, account and welcome-back screens) the live world shows only the land (terrain, trees, rocks, river, bridge and road), with no cabin plot, benches, field, lanterns or otter, as if waiting for you to arrive; everything appears when play starts. The loading screen no longer shows a static illustration: it's the logo and spinner on a dark backdrop while the world builds, then over the live, empty valley for a moment before fading into the start screen. The HUD (clock, rotate and zoom buttons) no longer shows behind these screens.
- **Intro background** updated to a new render of the valley: the redesigned cabin and porch, lanterns, the stone-and-timber bridge, the garden field and the detailed riverside rocks.
- **Organic houseplants:** every species is redrawn after the two houseplant sheets. Leaves vary in length, angle and height, rise and then droop at the tip, bend to one side and are slightly lopsided; each is shaded with a dark outline, a lit half, a lighter midrib and the odd fleck, and old leaves sit low and dark while new growth is bright. Plants grow as irregular, overlapping clumps (ferns as feathery fronds, the bird of paradise fanning from its base, lavender on thin wiry stems), and flowers have two-tone petals around a coloured centre. Fixed: species with names of the same length were laid out identically.
- **Six new houseplants**, drawn after the houseplant collection with detailed leaves and flowers: peace lily (glossy leaves, white hooded blooms), bird of paradise (tall paddle leaves, an orange and blue crane flower), painted calathea (striped leaves, pink midrib, plum undersides), desert cactus (ribbed, spined, arms and a pink flower), lavender (grey-green cushion and purple spikes) and ruby begonia (silver-speckled leaves, red undersides, red flower clusters). They come from fishing bottles, the otter and, for the easier ones, the seed trees.
- **Rocks by the river** have more detail, after the misty valley reference: stone blocks have a lit top course and shaded underside, darker joints, speckled grain and moss that runs down their faces; boulders are rounded, cracked, moss-capped and sometimes sprout grass.
- **Garden field:** the note under the title (seed and soil use) is gone.
- **Pickaxe** redrawn the right way round: an arched steel head, furthest from the hand in the middle, with both pointed tips curving back toward the grip, a socket where the handle goes in, and a darker wrapped grip.
- **Character tools** are held by the handle at right angles to the arm, pointing forward, instead of hanging down like an extension of the arm. The hammer and pickaxe flick down at each strike, and the fishing rod is held low and angled out over the water.
- **Workbench:** Upgrade and Make pot buttons sit on the right of their cost, and look faded when you can't afford them (disabled buttons look faded in every panel). The coin count at the top of the panel is gone.
- **Settings:** the Display section (brightness and text size) is removed; the game uses the default brightness and text size, and an older saved choice is cleared.
- **Lanterns around the world:** small lanterns sit on the bridge's four stone pillars, at the workbench and potting table, and at the garden field's far corners. They glow at night like the cabin's windows, and some cast a small pool of warm light. They replace the bridge's old unlit lantern.
- The page title now reads "Lumber & Canopy — A cozy eco-friendly …" with an em dash instead of a colon.
- **Update overlay:** after a new deploy, open tabs show an overlay that saves the game and asks for a reload, so nobody keeps playing an old version.
- **Offline play with an online account:** saves wait in the browser while there's no connection and sync to the account as soon as it's back (after checking for a newer save from another device).
- **Constant saving across devices:** the game saves about 1.5 seconds after any change, every 10 seconds, and whenever the tab is hidden, closed or reconnects. If another device saved the account's game more recently, saving pauses and you choose which game to keep, so devices never silently overwrite each other.
- **Settings → Account** shows when the game was last saved ("Saved 2 minutes ago") and whether it went to your account or only this browser. Saving is automatic, with no save button. Privacy now sits at the right of the Log out and Delete account row, as plain text.
- **Fishing** closes automatically when you walk away from the spot, however the walk starts.
- **Bridge collision:** the player and the otter stay on a lane between the railings and can only step onto the bridge from the paths at its ends, not through the railings, the pillars or from the bank beside it.
- **Player character** redesigned as gender-neutral: no beard, chin-length hair under the beanie with a side-swept fringe, rounder eyes and a small smile.
- **Houseplants** have more detail, and displayed plants come in a mix of pots: terracotta, cream, charcoal, woven basket, and a stand on floor spots.

### Fixed

- **"Undiscovered" fits on one line in the journal:** at some screen widths the locked page tiles were too narrow and broke the word in two. The tiles are a little wider now, and the label never wraps (in any language), shrinking slightly instead if a tile is ever too narrow.
- **"Cabin built!" no longer shows at every sign-in:** the empty valley reports an unbuilt cabin before the save is restored, so the restored cabin looked newly finished and was celebrated again. The same went for "Greenhouse built!". Restored buildings now count as loaded, not just built.
- **Saves no longer lose the cabin and greenhouse:** when the game remounted mid-play (Fast Refresh in `next dev`), a new, empty 3D engine took over while autosave kept running, so the next save kept the player's items but put the cabin and greenhouse back at the plot and the clock back to day 1. Now the old engine saves one last time before it goes, the game returns to the loading screen, and saves come only from the engine the game was restored into. [`supabase/repairs/restore-buildings.sql`](supabase/repairs/restore-buildings.sql) puts back an affected player's buildings and day.

## [0.1.0] - 2026-11-27

The first playable version: an eco-friendly cabin and garden game built on the misty valley diorama.

### Added

- **Onboarding:** start screen, account creation (name, email, password), sign-in, forgotten password, email confirmation, a goal screen explaining the game, and a four-step controls tutorial that can be skipped.
- **Accounts and saving:** Supabase email/password accounts with row-level security, automatic saving, a welcome-back progress summary, sign out and delete account. Without Supabase configured, an offline mode keeps accounts and saves in the browser.
- **Privacy page** (`/privacy`) and a **reset password** page (`/reset-password`).
- **Arrival by taxi** along a curving road that continues past the walkable area.
- **Fishing** for river debris (never fish) from the bridge, with a timing minigame and common, uncommon and rare finds.
- **Loose-stone piles** and a **compost heap** that empty as you gather and refill over time.
- **Cabin stages that cost reclaimed materials** (stone, driftwood, scrap, nails, glass, metal, rope).
- **Tools** (hammer, fishing rod, pickaxe) with three upgrade levels each at the workbench, plus making planter pots.
- **Houseplants:** five species grown from seeds or cuttings at the potting table, three growth stages, propagation, and placement in the garden, on the porch and inside the cabin.
- **Delivery box** to sell plants for coins or trade them for materials.
- **Cabin interior:** a cutaway two-floor view with a living room, kitchen and bedroom loft, ten plant spots, a bookshelf with a record player, stairs and walls that hide as the camera turns.
- **Sleeping:** go to bed and wake at 07:00 the next morning; plants grow and piles refill while you sleep.
- **Otter companion:** feed it seeds to befriend it; it follows you and dives for finds that improve with friendship.
- **HUD:** resource bar, toolbar, inventory, plants, workbench, delivery and otter panels, world markers, toasts, goal hints, brightness and text-size settings, and **H** to hide the UI for screenshots.
- **Pixel-art icons** (16×16) for every item, tool and button.
- **Loading screen** with the intro illustration, logo and a pixel spinner.
- **SEO and GEO:** page metadata, Open Graph and Twitter share images, favicon and app icons, a web app manifest, `robots.txt`, a sitemap, structured data describing the game, and `llms.txt`.

### Changed

- A moodier look: muted greens, greyer stone, teal water, a desaturating colour grade with a vignette, and soft bloom from lamps and windows at night.
- Mist now rests on the treetops and stays off the river, with boxy clouds floating over the river and hills.
- Body text uses DM Sans; the Pixelta pixel font is kept for headings and buttons.
- The lumberjack's axe is gone: the character carries whichever tool is selected.

### Fixed

- The cabin's left-wall windows were mirrored: the downstairs one now sits above the bookcase by the fireplace and the loft one above the bedroom's low bookshelf.
- Shadow acne (small triangles) on block faces turned away from the sun.
- A gap between the top of the stairs and the bedroom loft.
- Players walking through the potting table, workbench, compost heap and delivery box.
