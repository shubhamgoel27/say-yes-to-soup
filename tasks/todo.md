# Wayfare — build log

A cozy top-down RPG where the content is ordinary life in villages around the world.
Full design lives in `~/.claude/plans/transient-wiggling-planet.md`.

## P0 — Scaffold ✅

- [x] Vite + TypeScript, zero runtime dependencies
- [x] Canvas at 240x160 logical, integer-scaled, pixel-perfect
- [x] Fixed-timestep loop (60Hz sim, decoupled render) so feel is framerate-independent
- [x] Locked altiplano palette in `src/engine/config.ts`

## P1 — Movement feel ✅

- [x] Grid walking, 140ms per tile, no pause between tiles
- [x] Turn-in-place on a tap, walk on a hold (60ms hold threshold)
- [x] Collision + a short recoil on bumping into something solid
- [x] Camera follows, clamps to map edges, snaps to whole pixels
- [x] Depth sorting: you walk behind walls, roofs and trees
- [x] 18 headless tests over movement, collision and camera

## P1.5 — Visual layer ✅ (added after "too basic" feedback)

- [x] Real 16x16 pixel-art tileset, generated into sprite canvases at boot
      (`src/art/tiles.ts`): puna, grass, worn paths, flagstone plaza, potato
      terraces, animated water, bridge, adobe brick with shuttered windows,
      coursed thatch, queñua trees, the well, wildflowers, ichu tufts, rocks
- [x] Autotiling: water grows sandy banks against land; paths melt into grass
      at their edges (doorway cells read as framed doors for free)
- [x] Character rig (`src/art/character.ts`): 16x24, 4 directions, 3-frame
      walk, parameterized Looks: chullu/montera hats, poncho or pollera+lliclla,
      braids, blush
- [x] Four wandering villager NPCs with home leashes, so the place is inhabited
- [x] Ambient life: cookfire smoke off each roof, drifting dust motes, swaying
      ichu, rippling water
- [x] Atmosphere pass: warm sunlight gradient + soft vignette
- [x] Village nameplate that fades in on arrival
- [x] Tile variants everywhere via per-cell hashing, so nothing looks stamped
- [ ] **Gate: walk around, judge feel AND look together.**

### Tuning knobs (`src/engine/config.ts`)

| Value | Now | Means |
|---|---|---|
| `STEP_DUR` | 140ms | time to cross one tile. Lower = snappier |
| `TURN_DELAY` | 60ms | how long a direction must be held before you commit to a step |
| `BUMP_DUR` | 180ms | recoil after walking into a wall |

### Dev affordances

- `npm run dev`, then `http://localhost:5173`
- Arrows or WASD to walk. `F3` toggles a debug readout.
- `?at=21,16&dir=up` drops you anywhere on the map without walking there.
- `npm test` runs the headless engine tests. `npm run check` typechecks.

## P2 — Interaction and dialogue ✅

- [x] Facing-tile interaction: villagers, plus examine-anything by tile kind
      (well, chicha flag, crops, water, bridge, trees, walls, flowers...)
- [x] Textbox: loop-driven typewriter, generated portraits, name chips,
      narrator styling, choice cursor, woven textile trim
- [x] NPCs settle onto their tile and turn to face you when spoken to
- [ ] Doors and interior maps (next)

## P3 — State, journal, and the engagement loop ✅

- [x] `GameState`: flags, conditions, the `effects` pipeline
      (`set:` / `journal:` / `errand:` / `errand.done`)
- [x] Four-tab journal UI, Nani's faded 1974 hand above yours, honest blank
      space where she stopped, "N pages still blank" per tab
- [x] Non-blocking toast whispers; errand chip in the corner
- [x] Autosave to localStorage on every change; `?fresh=1` resets
- [x] **The ayni loop (the RPG mechanism):** favors, not fetch-quests.
      Rosa feeds you → coins are gently refused (custom page fills) → you
      carry her bundle uphill → Justina keeps you talking (three more pages)
      → Rosa calls it even and the relationship deepens. Open loops + the
      17-page journal are the pull; no XP, no numbers, no fail state.
- [x] Content: 5 named villagers with disagreements, 17 journal pages,
      12 examine texts, all sourced from `docs/andes-content-bible.md`
- [x] 28 tests: engine, content-graph integrity (every page provably
      reachable by play, ayni loop opens and closes), map integrity
- [x] Dev sim channel (`data-wf-cmd`) for deterministic scripted playthroughs

## P4 — The complete chapter ✅

- [x] **Title screen**: WAYFARE card with woven divider, New/Continue menu,
      controls legend. Village idles dimly behind it as an attract screen.
- [x] **Nani's letter** as the framing intro (paper overlay, sets the tone and
      the instructions: "say yes to soup, thank corrections twice")
- [x] Tutorial through play: control toasts on first steps, journal hint on
      first page fill
- [x] **Doors and interiors** with fade transitions and per-room nameplates:
      La Chichería (chomba, lit q'oncha, rugs, guinea pigs, Don Teófilo) and
      Casa de Doña Carmen (backstrap loom, striped bed, chuño pot)
- [x] Locked doors on the other houses with lives audible behind them
- [x] **The full story arc**:
      Act 1 arrive and meet everyone →
      Act 2 the favor web (Rosa's bundle → the challar first-splash scene with
      Teófilo → Carmen's wichuna chain through Justina) →
      Act 3 Aurelio reveals he knew Nani in 1974, hands over her unsent
      letter → the east-gate finale, her page fills last, CHAPTER ONE COMPLETE
- [x] 6 villagers, 23 journal pages, 3 errands, 24 examine kinds, 2 interiors
- [x] Save-slot aware title (Continue appears only with a save); `?fresh=1`
      and `?skiptitle=1` for dev
- [x] 29 tests, all green; the reachability test now proves the entire story
      chain resolves to 23/23 pages

*(Research pass: `docs/andes-content-bible.md`, sourced, feeds all writing.)*

## P5 — Sound and play verbs ✅

- [x] **Procedural WebAudio, zero assets** (`src/engine/audio.ts`):
      terrain-aware footsteps (grass, path, stone, bridge planks, interior
      earth), breathing altiplano wind that softens indoors, typewriter blips,
      page-fill chime, menu ticks, door whoosh, dig thump, bark, llama hum,
      and a sparse pentatonic plucked phrase that visits every ~40-75s
      instead of looping. M mutes. No pan-flute anywhere, per the bible.
- [x] **The dog.** Greet it (Nani said to greet everyone, even the dogs) and
      it follows you for the rest of the game, through every door. Never
      blocks a path; occasionally interrupts QA.
- [x] **Potato dig** (play verb #1): after the watia scene, five glinting
      mounds appear in the terraces; each yields a real named variety
      (puma maki, yana wayru, wira pasña, puka ñawi pasña, llumchuy waqachi);
      finishing triggers Justina's payoff and a page.
- [x] **Weaving mini-game** (play verb #2, in the main story path): Carmen
      calls color sequences, you answer with the arrows; every color is a
      pentatonic note so each woven row is a small tune. Forgiving: a miss
      just replays the row. Completing it IS how pallay.done happens now.
- [x] **The East Road** (the world expands): once the gate opens it leads to
      a real map: wandering llamas, the apacheta cairn (add your stone, fill
      a page), Faustino the arriero's camp (tent, burning fire), and Paca,
      a llama occupying the pass Snorlax-style until Faustino whistles.
      The signboard at the far end is Chapter Two's doorstep.
- [x] 4 new journal pages (27 total), 4 new tile kinds, 3 animal sprite rigs
- [x] 30 tests green; dig spots now verified against the object layer too
      (a roof over a dig spot is the bug the old test missed)

## P6 — Fun density (research-driven) ✅

*Backed by a sourced design-research pass: `docs/rpg-design-patterns.md`.*

- [x] **Emote bubbles** (! on talk, ♥ on pets) and **dust puffs** on every step
- [x] **Pet the dog**: a befriended dog is petted, not talked to; five
      escalating responses (Lesser Dog pattern), heart emote, pet sound,
      and at 13 pets: "13/10. would pet again"
- [x] **Chicha carry** (walking puzzle): full caporal from Rosa to Teófilo,
      three bumps and the floor drinks it; Rosa's laugh is the fail state;
      success teaches tomakusunchis. (QA robots spilled it three times.)
- [x] **Carmen's pattern quiz**: three textile riddles from a person, not a
      system; wrong answers are the funnier scenes; llama option included;
      reward is a woven wristband "so the next village knows somebody
      already started on you"
- [x] **K'intu with Faustino**: the three-leaf coca farewell, both hands,
      blown toward the mountains; fills the customs page
- [x] **La Bajada** (new map): switchback descent, cacti and shrubs, and at
      the bottom the FIRST SIGHT OF THE SEA, Chapter Two's doorstep
- [x] **Chasca the photographer** (Earthbound homage): "¡digan papas!",
      real white camera-flash, "the picture will be beautiful. Wherever
      pictures go." (album payoff reserved for Chapter Two credits)
- [x] **Konami code** on the title screen → jingle + the golden poncho,
      persisted in the save
- [x] Easter eggs, all situational per the earned-reference rule: nothing
      under the bridge (and Mateo seeds the rumor), the resisted pot-smash,
      the soul-free campfire, Paca's theme song about being right, the
      round thing in the dig row that decides against society
- [x] **Look-is-never-wasted rule**: even bare puna, paths, plaza stones,
      and grass answer the examine button
- [x] Post-completion epilogue lines for five villagers
- [x] New sounds: pet, bump, slosh, shutter, secret-jingle; camera flash FX
- [x] 3 new pages (tomakusunchis, k'intu, Chasca) = 30 total; 30 tests green
- [x] Dev: `?map=` spawn override, `freeze` command for drivers

## P7 — Graphics revamp + the gate becomes a door ✅

- [x] **Sprite outlines**: 1px dark outline on every character and animal,
      applied per-cell at boot (`outlineSheet` in `src/art/pix.ts`). The
      single biggest readability win.
- [x] **Large-scale ground mottling**: two octaves of blocky noise warm and
      cool whole patches of puna/grass/dirt/crop/path; fields no longer read
      as one flat swatch
- [x] **Cast shadows everywhere**: wall-like objects shade the ground row
      below them; freestanding talls (well, cactus, chomba, stalls...) and
      small solids sit on soft ellipse shadows
- [x] **Per-map color grading** (`Renderer.setMood`): village = golden
      afternoon; east road = thin blue pass light; La Bajada = dusty
      west-facing glare; interiors = firelight center, sooty corners
- [x] **Roofline upgrade**: ridge-cap course on every roof, with toritos de
      Pucará (the ceramic guard bulls, from the research bible) on some
      tiles + an examine for them
- [x] **Market stalls** on the plaza: striped awnings, produce left out,
      "asleep between Sundays"
- [x] **Wind gusts** now travel across the map (tufts and flowers sway on
      one moving wave, not independently)
- [x] **The east gate opens for real**: after CHAPTER ONE · COMPLETE the
      leaves fold back (runtime tile override + dynamic door trigger), the
      cells become walkable, and stepping through warps to the East Road.
      No dialogue choice; a door, not a menu.
- [x] TileMap runtime `setObject`/`addTrigger`; 30 tests green

## P8 — The engine leap (triple research pass) ✅

Research docs: `docs/engine-decision.md`, `docs/art-direction-spec.md`,
`docs/caleta-content-bible.md` (Chapter Two, ready to build).

- [x] **PixiJS v8 adopted** as the GPU presentation layer (`src/render/stage.ts`),
      hybrid architecture: the whole Canvas2D world composer is untouched and
      uploads each frame as a texture; Pixi adds what canvas can't:
      - screen-space **light map** (opaque ambient + additive radial lights,
        multiplied over the world) + an additive glow echo
      - **AdvancedBloom** on emissives (fires genuinely glow)
      - **sharp-bilinear zoom chain** (nearest into a 3x prescale RT, linear
        present): fractional zoom with zero pixel shimmer
      - driven entirely by our own fixed-timestep loop (autoStart:false),
        so the dev sim channel still works in hidden tabs
- [x] Every fire is a flickering point light, found by map scan; interiors run
      dark ambient so the q'oncha carries the room; camp fire lights the
      travelers on the cool pass
- [x] **320x180 rebase** (16:9, 6x/8x/12x integer scales): the GBA letterbox
      read is gone
- [x] **Painterly shade()**: every generator now hue-shifts shadows cool
      (+ saturation) and highlights warm: the whole art regenerated art-directed
- [x] **Hero rig 2.0**: 16x28 (~2 tiles), six-frame walk (contact/down/pass
      alternating), idle breathing (head settles on the exhale), blinking;
      all villagers inherit it; animals re-anchored
- [x] Soft dialogue zoom (1.06 ease) whenever a panel is open
- [x] 31 tests green

## P9 — Graphics revamp round two: density, furniture, fullscreen ✅

- [x] **Fullscreen cover presentation**: the game fills the window edge to
      edge (fractional scale through the sharp-bilinear chain, no shimmer);
      the boxed-demo letterbox is gone. Dialogue box became a centered panel.
- [x] **Ground materials rewritten for density**: rooted grass clumps with
      shadows, two-tone base patches, embedded two-shade pebbles, wear-ruts
      in paths, irregular fitted plaza flagstones with bevels, cracks and
      grass in the joints, mounded crop furrows with real plant bodies
- [x] **Water v2**: four frames, layered drifting ripples, counter-ripples,
      single-frame sparkles, pooled depth
- [x] **Architecture v2**: plastered adobe with exposed-brick patches,
      eave-shade bands, deep-set shuttered windows with lintels, rain-splash
      staining; straw-stroke thatch courses; **roof-heavy 5-row houses**
      (ridge + two thatch courses over two wall rows): the cozy silhouette
- [x] **Trees v2**: 32x36 layered canopies (dark mass, mid clumps, sunlit
      crowns, sky holes, berries) on barked trunks with root flare; renderer
      now supports arbitrary-size tall sprites, centered
- [x] **Street furniture**: benches (with a folded manta), woodpiles,
      geranium planters, and **lamp posts that are real flickering lights**,
      each with bespoke examine text
- [x] **Sky life**: cloud shade drifting across the land with faint
      parallax; tumbling leaves that flip as they flutter
- [x] **Rig polish**: swinging arms (hands peek from the poncho, trading
      places with the stride), profile arm crosses the body
- [x] Dry-stone ridge walls with fitted boulders, moss, lichen
- [x] Door/exit repositioning for the new house anatomy, caught and verified
      by the placement tests (Rosa was body-blocking her own chichería)
- [x] 31 tests green

## P10 — Complete revamp round three: the flatness killer ✅

The diagnosis that unlocked it: GBA-era games assemble buildings from
top-down wall tiles; modern cozy RPGs draw buildings as whole illustrated
objects with 3/4 volume. So:

- [x] **Illustrated mega-sprite houses (88x64, 4 variants)**: tall plastered
      front walls with weathering, cracks and exposed-brick patches; deep-set
      windows with glass glints, mullions, lintels, sunlit sills and geranium
      flower boxes; recessed doors with thresholds and hanging chili ristras;
      base courses of river stones with splash staining; eave shadow bands;
      deep sloping thatch roofs that narrow toward the ridge, with combed
      courses, ragged eave straw, side-slope shading, chimneys, and toritos
      with their cross. The tile grid now only collides ('blocked' cells);
      the drawing is one loving composition per house.
- [x] Renderer support: invisible collision cells, edge-anchored mega
      sprites, arbitrary sprite sizes
- [x] **Character rig v4 (20x32)**: rounded heads with corner-cut curves,
      two-tone hair with shine lines, 2x2 eyes with catchlights, brows,
      blush, smiles; three-tone clothing with lit/shaded fold edges, V
      collars, golón hem bands on polleras, tupu pins; swinging arms with
      hands; nose pixels in profile; all under the existing 6-frame walk,
      breathe, and blink systems
- [x] Animals re-centered in the larger cell; every placement change
      validated by the test suite (31 green)

## P11 — Music, WebGPU, and the turning of the day ✅

- [x] **Generative background music** (`AudioBus` band): a quiet ensemble
      scheduled half a second ahead on the audio clock: bass roots breathing
      with an Am-F-C-G progression, charango-like broken-chord shimmer,
      a felt-more-than-heard bombo outdoors, and a soft sine melody that
      visits at the turn of some bars. Arrangement thins by scene (interiors
      lose the drum; the road keeps only bass and sky). All synthesized,
      zero files, ducks under M-mute with everything else.
- [x] **WebGPU**: Pixi now prefers Chrome's newest graphics API with
      automatic WebGL fallback: console confirms `renderer: webgpu`.
- [x] **Day/night cycle**: a five-minute world day on a keyframed ambient
      curve (dawn gold, noon clear, dusk ember, night blue) multiplied into
      the light map; night clamped for readability; `?tod=` dev pin.
- [x] **Windows wake at dusk**: every illustrated house gains two warm
      window lights after dark (auto-derived from house anchors): the cozy
      postcard shot, verified.
- [x] **Fireflies** after dark: pulsing wanderers whose bright cores the
      bloom pass catches; clouds stand down at night.
- [x] 31 tests green; WebGPU + night + windows verified by screenshot.

## P12 — THE PIVOT: smooth modern 2D (pixel art retired) ✅

The user verdict was right: no amount of craft inside 16px pixel art escapes
the retro read. Full art-direction pivot, everything else preserved:

- [x] **High-resolution smooth art**: every texture re-authored at 4x
      (64px tiles, 80x128 character cells) with antialiased vector shapes:
      gradients, organic blobs, rounded forms, no outlines, no visible
      pixels anywhere. Game logic still runs on 16px tiles; only drawing
      knows about `ART` scale.
- [x] **Complete tileset rewrite** (`src/art/tiles.ts`): seamless flat
      ground bases with renderer-painted large-scale tonal patches
      (world-anchored, no tile seams), sprig-brush grasslands, fitted
      plaza slabs, mounded crops with blob plants, soft ripple water with
      lapping bank waterlines, blob-canopy trees, and the illustrated
      house re-rendered smooth: gradient plaster, glass windows,
      flower boxes, chili ristras, painterly straw roof
- [x] **Chibi rig v5**: round glossy-eyed heads with radial-lit skin,
      blush, smiles, brows; capsule limbs with rotating arm swings;
      bell-skirt polleras with golón bands; knit-cap chullus with tassels
      and earflap ties; braids; all on the 6-frame walk/breathe/blink
      systems. Smooth painted portraits (160px) to match.
- [x] **Smooth animals**: round dog with tongue frames, wooly llamas with
      banana ears and halters
- [x] **Living flames**: layered teardrop fires with glow pools replacing
      pixel flicker; soft round smoke puffs; radial firefly glows; soft
      cloud shade; leaf ellipses that tumble
- [x] Stage: antialias on, native-resolution compositing, light map scaled
      over the hi-res world, WebGPU still confirmed
- [x] Iterated via screenshots: killed tile-seam checkerboarding (flat
      bases + world-anchored tint pass), plaza patchwork, sprig clipping,
      per-corner path rounding
- [x] 31 tests green throughout (game logic untouched)

## P13 — Never stuck: the Tasks tab ✅ (born from a real playtest)

The user got the chicha caporal and had no idea where it went; side-quests
lived in flags with no tracker, and La Bajada never said "this is the end of
the built world."

- [x] **Tasks tab**, first tab in the journal: every open thread derived
      from flags, in priority order, written as directions from a friend
      ("It goes INTO the chichería: Rosa's house under the red flag...").
      The journal now opens on it.
- [x] **Smarter HUD chip**: always shows the most pressing open thread
      (not just formal errands); updates on every state change via a new
      `changed` event.
- [x] **End-of-content honesty**: the signpost now says the world past it
      is still being woven; the post-completion task entry says the same.
- [x] **The stuck-detector test**: walks the entire story fixpoint and
      asserts that EVERY reachable flag state has at least one active task.
      It immediately caught two real gaps (mid-conversation saves after
      Rosa's soup; the lull before meeting Carmen): both covered. 34 tests.

## P14: Pilar, the comedian (done)

- [x] Pilar, age 9, self-appointed toll collector of the bridge; her toll is
      one interesting fact. Kid rig (`look.kid` squash in drawPose), village
      [8,18], range 2
- [x] 9 dialogue nodes: first (toll, two choices), rocks / tour / mayor
      escalating schemes (s1/s2/s3), promoted (bridge co-owner after
      people.nani), epilogue ("bring me something from the sea. A weird one."
      sets pilar.sea for Chapter Two), idle
- [x] `people.pilar` journal page; bridge examine now nods at her sign
- [x] Verified: 34 tests green (reachability + stuck detector), browser
      playthrough first→pay→rocks→tour, save persists met.pilar + page

## P15: Elsewhere rename + the recall system + Chapter Two: La Caleta (done)

- [x] Renamed the game to **Elsewhere** (title screen, package, save key with
      old-key migration); repo pushed to github.com/shubhamgoel27/elsewhere
- [x] Recall system, "the world rhymes":
      knowledge keys (per-choice `when` conds; pages already double as flags),
      rhyme stitching in the journal (derived, unmissable; Nani margin notes;
      thread count in header), mail from home (`letter:` effect reuses the
      letter overlay; Pilar and Aurelio letters react to real flags),
      keepsakes as flags (Carmen's band, Pilar's sea gift), recall manifests
      per chapter with ledger tests (consumed keys planted-or-backfilled,
      c2 locality, rhymes authored both sides, letters resolvable)
- [x] Chapter Two, La Caleta: 48x34 coastal map + picantería interior, 10 NPCs
      (Marisol, Don Simón, Nilda, Rafa, Maestro Félix, Doña Petro, Don Wili,
      Capitana Ríos, Chasca, plus pelicans), 27 journal pages, 15 tasks,
      three frictions (ceviche o'clock, la mar, buying the yapa), casero loop,
      lisa errand, tidepool gift for Pilar, harbor-office mail, caballito
      wave-ride and net-mending minigames, garúa/glare weather moods,
      coastal art kit (sand, pier, quincha casas, caballitos, boats, nets,
      reeds, pelicans, emoliente cart), finale: earning working passage
- [x] Verified: 40 tests green; scripted browser playthrough end to end
      (arrival to CHAPTER TWO COMPLETE and the Crossing teaser); letters and
      journal stitching verified in-browser with a Ch1-complete save
- [x] Chapter Three research bible done: docs/crossing-content-bible.md

## P16: The whole world (chapters 3-10, parallel-built) (done)

- [x] Chapter plugin architecture (ChapterDef contract, art set registry,
      registerable moods, generic minigame overlays, travel: effects,
      gated arrivals, lint-chapter tool, location-persistent saves)
- [x] Six sourced research bibles + docs/story-arc.md canon (Nani's answer:
      the guelaguetza ledger in Oaxaca; her hand stops mid-sentence in Sicily)
- [x] Eight chapters built by parallel agents to the shared contract:
      crossing (MV Yacana), shionoura, busan, kerala, zanzibar, sicily,
      oaxaca, return (reunion extensions + album credits + the last page)
- [x] Integrated in play order; ~200 journal pages, ~20 maps, 14 minigames,
      10 Pilar letters; 41 tests green (reachability fixpoint, stuck
      detector, recall ledger, letter variants, map integrity)
- [x] Browser-verified: boarding + travel between chapters, all new map
      renders (with grading fixes to Zanzibar tideout + Sicily basalt),
      minigame overlays, mail, the Return's homecoming and reunions
- [x] Australia honestly deferred as a post-game letter (consultation-grade
      research standard, per the roadmap rule)

## Next (polish backlog)

- [ ] **Chapter Three: The Crossing** (bible done: docs/crossing-content-bible.md):
      the cargo ship as a village, galley cooking verb, star deck (Mayu /
      Amanogawa rhyme with words.chaska), line-crossing ceremony, the mail
      bundle mid-Pacific (Pilar's reply names the actual creature sent)
- [ ] El Niño fish-list variation on Marisol's stall (bible mechanic, unbuilt)
- [ ] Circle-wipe transitions; camera lookahead; high-res dialogue portraits
- [ ] Deep true secret; sitting verb; ambient critters; accessibility pass

## P16: Chapter Three: The Crossing (built; awaiting integration)

Plan (per docs/chapter-authoring-guide.md; new files only, no shared edits):

- [x] src/content/crossing/map.ts: `ship` exterior 44x32 (tapered hull, four container bays, house, funnel)
      + `galley` interior 14x10; every walkable cell proven reachable from spawn
- [x] src/content/crossing/npcs.ts: Mang Ben, Joseph, Hana, Olena, the bosun, Capitana Rios, Chasca, the cat;
      NODES, EXAMINES (19 new kinds + map-tagged shared kinds), EVENTS, LETTERS (c3.pilar x4, c3.petro x2)
- [x] src/content/crossing/journal.ts: 20 pages (6 Nani texts, rhymes starriver~chaska, sinigang~sudado),
      13 tasks with catch-all + post-completion + errand mid-states
- [x] src/content/crossing/recall.ts: consumes pilar.gift.*, c2.casero, c2.complete, page.words.lamar;
      plants c3.arrived, joseph.letter, photo.c3.deck, c3.complete, c3.shellback, page.customs.starriver
- [x] src/content/crossing/index.ts: CHAPTER assembly, games wiring, openocean mood, arrival, completion
- [x] src/art/sets/crossing.ts: deck, railing, contA/B/C, lifeboat, winch, bollard, funnel, shiphouse, hammock,
      shipbell, jackstaff, shipcat, stove, karaoke, trayrack, wallSteel, floorSteel
- [x] src/ui/games/crossing.ts: GalleyPanel (adobo, no fail) + StarPanel (three skies, no fail)
- [x] Verify: tsc clean; lint-chapter OK, 0 warnings; npm test 40/40; headless playthrough sim completes
      the chapter and fills 20/20 pages both with and without earlier-chapter keys

### Review

Integration needs two lines: import CHAPTER into world.ts CHAPTERS after LA_CALETA, and a side-effect
registerArt import for src/art/sets/crossing.ts. Entry is the la-caleta piersign examine (gated on
c2.complete) which runs `travel:ship`; departure runs `travel:shionoura` from the jackstaff at the bow
once c3.complete (map exists at C4 integration; until then runtime logs "travel to unknown map").

## P17: Chapter Four: Shionoura (done)

Plan (per docs/chapter-authoring-guide.md; new files only, no shared edits):

- [x] src/content/shionoura/map.ts: `shionoura` exterior 46x32 (harbor, shotengai, Ebisu shrine, minshuku) + `minshuku` interior (genkan, tatami, irori, ofuro)
- [x] src/art/sets/shionoura.ts: machiya (352x256), noren, torii, ishidoro, bamboo, bambooWish, tairyobata, chochin, postbox, yatai, keitruck, ebisudo, tatami, floorWood, tataki, wallShoji, irori, ofuro
- [x] src/ui/games/shionoura.ts: KingyoPanel (goldfish scooping; paper poi + soak meter; no real fail)
- [x] src/content/shionoura/npcs.ts: Hana, Fumi, Daisuke, Sachiko, Genji, Taro, Captain Isao, Chasca; nodes, examines, events; omiyage chooser; tanzaku wish scene
- [x] src/content/shionoura/journal.ts: 23 pages (6 Nani texts; rhymes tanabata~starriver, otsukaresama~espera), tasks with catch-all + post-completion
- [x] src/content/shionoura/recall.ts + index.ts: letters (c4.pilar, c4.marisol), games, moods, arrival, completion, travel:busan departure
- [x] Verify: npx tsc --noEmit and npx tsx tests/lint-chapter.ts src/content/shionoura until both clean

## Notes

- Browser extension automation runs in an isolated JS world: it shares the DOM
  but cannot deliver synthetic key events to the page or read its variables.
  Movement is therefore verified headlessly in `tests/`, and the browser is used
  only for looking at things. `DevBridge` exists for DOM-mediated inspection.

## P? — A personable start (naming + look)

- [x] state.ts: `playerName` + `playerLook` persisted, backward-compatible load
- [x] textbox.ts: `{name}` token substitution (fallback "traveler")
- [x] title.ts: NamingCard (two steps: flyleaf name, traveler's look) + letter salutation
- [x] index.html: `#cc-card` element + cc- styles
- [x] main.ts: 'naming' mode between Begin and letter; player sheet from saved look
- [x] content: rosa.first + chasca.offer use `{name}`
- [x] verify: tsc clean, 42/42 tests, Playwright: name flow, skip flow, old-save Continue

Review: save shape gains optional `name` (string|null) and `look` ({skin,cloth,hair}|null);
old saves without either load as null and every surface falls back ("traveler" /
"For my grandchild"). Continue never asks; Begin again re-asks after reset.

# Goal: less text, more play; music with a birthplace

The owner's brief, 2026-08-12: information should arrive through interaction
and play rather than dialogue walls, across every chapter; and each village's
background music should be present and carry its instruments, not just exist.

## Phase 1: research (running)
- [x] Launch text-density audit across all 11 chapters (counts, worst walls, conversion candidates)
- [x] Launch music audit + library landscape (current audibility, Tone.js et al vs extending the engine)
- [x] Launch wordless-storytelling pattern catalog (engine levers x cozy-game patterns)

## Phase 2: design
- [x] All three reports landed. Verdicts: extend the audio engine (no library: Tone adds 83kB for the same oscillators, Strudel is AGPL, WebAudioFont is GPL); text problem is channel monoculture (~2,682 say-lines, a third routable to existing channels), not walls; 16 patterns catalogued, top 8 ranked
- [x] Textbox already completes-then-advances; CPS is a setting. No change needed now

## Phase 3: implement
- [x] Music agent launched: KS plucks, flutes, drone/pad, reverb send, motif tables, phrase clock, arrangement cycle, all 11 regions, recorded auditions (port 5490)
- [x] Wave 1 committed (606b5ce): delhi, oaxaca, kerala, crossing, village
- [x] Wave 2 committed (8ffcff6): shionoura, busan, zanzibar, sicily, caleta, return
- [x] Music committed (48c168b): voices, motifs, phrase clock, arrangement, all 11 regions + velacion + kerala-rain; 70s recordings in scratchpad/music-audition
- [x] Tests green throughout (50/50 at every commit)
- [ ] Engine-dependent patterns deferred (station scheduling for customs-practiced-on-schedule, seated dusk vignettes)

## Phase 4: verify
- [x] Numeric audition per region from the live engine: 1.5-3.0 phrases/min, region-correct instruments, drones where promised
- [x] Integration smoke across five converted chapters: zero console errors
- [ ] Blind before/after critics on both dimensions (talkiness, music presence) - next loop pass

## 2026-09-17: hard tellings + pocket edition

- [x] Shared contract (src/ui/games/run.ts: RUN.hard, coach/peek/takeCoach; GameDef.hardHow)
- [x] 10 parallel agents: hard v2 for every minigame, all with real fail states and specific coaching; story runs proven unchanged per chapter; ofrenda deliberately exempt
- [x] Mobile: pocket-edition CSS tier (desktop >=1100px byte-identical), rebuilt vpad, portrait camera crop fix, responsive.ts nudge; desktop parity by layout fingerprint, zero visible change
- [x] Card wiring: Begin / The hard telling / Not yet on replays; lost hard run returns the card with the coach line, cursor on rematch; clean win earns "done properly" + shelf star
- [x] Bug found by testing: declining a replay offer left replay.mode set, poisoning the next first-time completion's narration; fixed
- [x] Verified: 18/18 live e2e on the card loop, 24/24 iPhone-landscape play probe, tsc clean, 118/118 tests, prod build boots
- [x] Shipped: 516f168 (hard tellings), 15724e0 (pocket edition + wiring), pushed to main

### Review
Two-wave merge of 11 parallel agents; no agent work lost across three
infrastructure stalls (checkpoint files + transcript resumes). Fail/win split
solved without a win channel: a hard run that files no coach line is clean by
definition, so the coach ledger doubles as the outcome signal.

## 2026-09-17b: real-device mobile round (S26 Ultra feedback)

- [x] Stutter: dt smoother now steps display-cadence multiples as vsyncs (speed error 47.6% -> 2.9% at 6x throttle); ground bakes to chunks (~70% of draw bill); bloom lighter on touch; ?perf prod overlay
- [x] Taps: pointer.ts; arm at pointerdown, act at pointerup; hover ignores touch; backdrop-back gated during entrances; title shelf 8/8 dead taps -> 0/8; mouse parity byte-identical
- [x] Orientation: phones landscape-first; Android fullscreen+lock via journal card, iOS rotate page, decline-twice corner pin; tablets/desktop untouched
- [x] Gate: tsc clean, 118/118, prod build boots, hard-telling e2e ALL GREEN on merged tree
- [x] Shipped: d641773, fb755e3, 20fa5bd

## 2026-09-26: full-sweep fixes (8-agent audit, 4 fix agents)

Audit reports: scratchpad sweep/{build,play-early,play-mid,play-late,games,mobile,ui,code}.

- [x] A. Thread: "meet X" tasks for unmet required NPCs, no single-NPC fallbacks, cross-map targets lead forward, wrong coords (kerala mail, Sachiko bamboo, pier sign, vigil, road home, Oaxaca arrival); invariant sim test per chapter
- [x] B. Hard tellings: empty coach = clean, clear coach on success/restart, pause strip freezes panels, Scopa rule, pastry gold, shelf scroll, strip left/right, coach typos
- [x] C. Mobile landscape: pointer:coarse sizing, stick hint line-height, title + settings fit 412px, pin vs thread button, touch copy
- [x] D. Story gates (Carmen ending, gifts twice, petal path, Chela door), saves (slot pinning, ofrenda slot), toasts under quiet HUD, title fit/anim restart/esc paths, mute persist, continuity (plates, Kochi, grass leak, Kerala address), lint-chapter sync, dev cheats
- [ ] Merge, full gate (tsc, tests, lint, prod build e2e), ship

### Review
Four worktree agents, merged on branch sweep-fixes (only import-line conflicts,
from B vs C/D in main.ts, coast.ts, weave.ts). Gate: tsc clean, 210/210 tests
(was 124; new thread, hard, gates, toast, lint, touch suites), prod build boots
and plays with zero console errors on desktop 1280x800 and Galaxy landscape.
Taste call from B: any hard win within what the card forgives earns the star;
wobbles become tips for the next card. Left: remaining Andes fallback lines
(bench, mat, rug), Oaxaca "senorita/hija" address, bundle split + loading state.

## 2026-10-05: the 8.5 polish pass (6 worktree agents)

Brief: scratchpad/polish/BRIEF.md. Honest review put the game at 7.5/10; four gaps.

- [x] A1-A4 Less reading: cut ~1/3 of dialogue per chapter (Delhi ~40%), explanation -> action
- [x] A2/A3/A4 Endings: Busan no ceremony (the deom is the goodbye), Zanzibar quiet dawn
      departure, Sicily goodbye collapses into an argument cut off by the horn; no "holds your
      face"/"vouches for you" anywhere
- [x] B Story minigames reward attention, not mashing (masher vs attentive bots, all 23 games)
- [x] C Art: region-true NPC silhouettes (src/art/looks.ts), continuous ground, softer bloom
- [x] Merge, full gate, verification playthrough, ship

### Review
Six worktree agents, then three read-only verifiers, then two fix rounds. Shipped f14041b.
Dialogue 59,138 -> 40,502 words (-31.5%; Delhi -40%). New endings: Busan (the deom is the
goodbye), Zanzibar (quiet dawn, kanga on the bench), Sicily (send-off argument cut by the horn),
plus a place-specific gesture in every other chapter. Story minigames: mashing is slower than
careful play in every game (mashaudit), no-fail kept. Art: ~100 NPCs in region-true everyday
dress (garb.ts, looks.ts), continuous ground seams, soft bloom; perf at 6x throttle: chunk bake
max 1.1ms, frame gap p95 ~9ms. 226/226 tests. Known pre-existing, not fixed: square water
edges in Kerala, square shade box behind haystacks.

## 2026-10-06: pass 2 (8 worktree agents), from the four-critic re-review (~8/10)

Brief: ~/work/wayfare-review/pass2/BRIEF.md; critic reports r1-r4 alongside.
- [x] T thread engine: never point at someone with nothing new; end on the actionable tile; props stop eating walk clicks; strict test
- [x] K1/K2/K3 continuity + pacing per chapter group (Pilar gating, stale scene order, chapter-close cards after the best scene in Busan and Sicily, second-visit gates, "Sit." openings, Delhi goodbye, Delhi/Zanzibar -20%)
- [x] E stage the climax at the well at dusk, apacheta walk, Oaxaca goodbye, walked rituals, closing-book credits
- [x] M patang storm, mole pace, hotteok gold, one more beat per story run (~30-60s), early/late feedback on hard timing, touch-aware hints, long crew on the vallam
- [x] P phone HUD overlaps, iPhone how-to card fit, touch copy, legend contrast, README count
- [x] A ground smears and seams, doubled doors, ginger cat, haystack box, Kerala water edges
- [x] Merge, gate, fresh review, ship

### Review
Eight worktree agents, an integrator, three critics (all stalled partway; partial reviews 7.5 / 7.5 /
6.5 provisional), then two fix agents. Shipped 24f7e37. Thread known-fault lists empty and a
177-state engine walk honest; the well staged at golden dusk into lamplight; closing-book credits;
Busan and Sicily cards after their best scenes; Pilar gated everywhere; ~25 second-visit gates
merged; story minigames longer with early/late feedback and mashing ~2x slower than care; phone HUD
and card fixed; ground blending fixed at the root (centre weights), natural shorelines. 292 tests.
Perf A/B vs shipped main on an emulated phone at 6x throttle: identical (p95 10.1ms, p99 10.3ms).
Open: story runs still 8-20s for a bot (likely 15-40s for a reader); urojo/kingyo mash ~1.75x;
held-item visuals (bowl, harvest) need a renderer hook; trailer predates pass 2.

## 2026-10-07: pass 3 (bugs + the ending's last 10%), shipped 5eac06d

From the d1-d3 critic round (7.5 / 7.5 / 7.0). Three worktree agents (S systems, E ending, C content vs
art), merged with a hand-resolved main.ts conflict (Carmen keeps E's two-steps-back trail; every staged
walker keeps S's no-shared-tile rule). 299 tests; prod build boots clean on desktop and phone.
- [x] S: Begin again uses a blank slot, erase is a confirm card that ignores double taps, shelf dates;
      "Not yet" sticks; current task beats "meet someone"; thread routes around lamp heads and canopies;
      bodies never share a tile; approached NPCs stop wandering; click-to-walk falls back to nearest floor;
      UI list (letter fit, whisper, chip vs label, pin label, volume bars, hyphenated names)
- [x] E: verdict ring around a drawn jug; a real cairn framed on laying the stone, then a pan over the
      village lamps; Nani's underline on the last page; the night after the book stays warm
- [x] C: Carmen's loom, Rosa's steaming olla, a real galley, the picanteria table, the ferry clerk and
      Olena's jar, a proper gate, papel picado overhead, big Busan cranes, two cultural slips reworded
Open: four "first talk is an introduction, not the task's scene" cases listed in tests/thread.test.ts
KNOWN_WALK (bosun, Rios mail, Eugenia, Tacho); post offices that mention clerks but are signposts;
trailer predates pass 3 (well ring, cairn, underline).

## 2026-10-07: pass 4 (pristine sweep, about an hour, five parallel find-and-fix agents)
Brief: ../wayfare-review/pass4/BRIEF.md
- [x] A first hour (Ch'aska, east road, Caleta, the ship)
- [x] B middle (Shionoura, Busan, Kerala, Delhi)
- [x] C late + ending (Zanzibar, Sicily, Oaxaca, the Return, credits, night after)
- [x] D systems, phones, UI (saves, input, settings, all viewports)
- [x] E renderer and art craft (seams, z-order, light, actors, camera)
- [x] merge onto pass4, tsc + npm test + prod smoke desktop and phone
- [x] ship, verify live bundle

### Review (pass 4, shipped f88a4b7, live bundle verified: "nobody gets a bill", "nanis-journal")
- 55 commits from five find-and-fix agents (two to three rounds each) plus coordinator fixes.
- Engine/art: ground chunk seams gone; side walls run unbroken in every room; east-road stone ridge reads as stones;
  night sea deep slate not royal blue; daylight bloom no longer makes white aprons glow; Caleta casas get full roofs.
- Systems: Continue resumes Nani's letter; iPhone landscape card/letter fit; Fullscreen hidden where impossible;
  export file is nanis-journal; audio wakes after iOS backgrounding; plate never under the task chip; letters sit on
  their rules; task chip scoped to the current chapter (tests/chip.test.ts); title cursor remembered; toasts re-show
  at most once and never duplicate; thread prefers roads over bare ground.
- Content: every speaker shows their own portrait (tests/portrait.test.ts); NPCs out of crane legs, tree crowns,
  lamp heads (wander never enters a tall prop's art); Mang Ben says anak everywhere; ship/coast/Delhi/Sicily/Oaxaca
  lines match what is drawn; bosun and Rios KNOWN_WALK faults fixed; Chasca's photo counts; Chela's goodbye; Return
  chip clears at home; Allqu off the writer's cell; Bantu speaks from the langar row (NpcDef.visiting); closing book
  fits a sideways phone and its hint names the credits; east road's village end flares; cocina papel by the door.
- Gate: tsc clean, npm test 311/311, thread-e2e 175 states, prod smoke desktop + Galaxy NO ERRORS.
- e2e: attend-e2e failed on urojo because UrojoPanel kept lastAddT across runs (a replay froze every ladle until
  the new clock caught up; real player bug, fixed); kingyo was its cascade. warmth-e2e was stale (loom gained a
  fourth row). Both green now. Tablet portrait shows ~8 tiles (fixed 320x180 view; design).

## 2026-10-07: critic round e (after passes 3+4, build 945dd11). Reports: ../wayfare-review/e/
- Overall 7.8 (first hour) / 7.6 (back half + ending) / 7.6 (systems + devices); last round 7.5 / 7.5 / 7.0.
- Writing 8.8 / 9.0 / 8.5 is the strength. Polish 6.8 / 7.0 / 7.3 is the floor.
- All three: sprites still overlap in talks and crowds (player on Chasca, 4 NPCs on one Caleta tile, head over Sun-hee).
- Proposed pass 5: overlap for good; touch traps (ghost tap skips name card, journal close, stick zone eats taps,
  portrait zoom); stage the narrated climaxes (Tanabata dusk, Busan dawn, Sicily mole send-off); armed card
  swallows travel; casero/bedda; first errand findable; west/east and years facts; missing dish paintings
  (Rosa's soup, 7 Delhi dishes, to verify); audio on hidden tab; ending fade.

## 2026-10-07: pass 5 (fix everything from critic round e). Brief: ../wayfare-review/pass5/BRIEF.md
- [x] O bodies: no overlap anywhere, clipping, click-to-talk catches walkers, thread end vs objects
- [x] P phones/UI: ghost tap, journal close, stick zone, portrait view size, Continue line, hidden-tab audio, shelf, pause, armed card vs travel
- [x] S staging: Tanabata dusk, Busan dawn, Sicily mole send-off, poses, ending fade, narrated-scene audit
- [x] W words: neutral address (casero/bedda), west/east + years + names, first errand, watia step, stale hints, nits, minigame outcome text
- [x] A art: dish paintings, backstrap loom, La Bajada, distinct interiors, ship hull, Sicily mole
- [x] merge, gate (tsc, npm test, 3 e2e one at a time, prod smoke desk + phone), ship, verify live

### Review (pass 5, shipped b6c7cbd, live bundle index-CwBYynyT verified: "whichever you are", "Pass Road", "gioia")
- O: a body owns its cell and the one above; vertical talks become side by side (sidestep, else lean); wanderers
  and seats never stack; tall props fade over the player or a talk target; indoor back walls a tile higher;
  click on a figure's head catches walkers; 550ms hush after a talk; Space prefers the thread's target. tests/bodies.
- P: ghost-click guard; portrait journal close + tab fade; stick-corner taps pass through; portrait view 180x320
  (~9 tiles on phones, 11 on upright iPad) with GPU rebuild on rotate; title Continue fits; audio suspends hidden;
  shelf straight to play with full rows; pause Journal + saved; tips wait for the plate; glyph spacing; armed
  cards never swallow travel (src/engine/armed.ts).
- S: Tanabata at dusk with lanterns lit in turn and the village gathered; Busan dawn auction; Sicily send-off on
  the mole with a painted ship; Rashid and Carmen seated; ending fade + held quiet; narrated-scene audit. tests/staging.
- W: neutral address (casero or casera / regular / joven / gioia) + lint; east gate onto The Pass Road, west =
  the sea; years agree; Rosa asks the name; red flag on a tall pole, five-tile steam; watia dig spots spread;
  stale hints; nits; honest kite and goldfish outcomes.
- A: 8 missing dish paintings painted + test; outdoor backstrap loom; La Bajada terraces + Peruvian cacti;
  distinct interiors; ship hull; Sicily mole of stone with bollards.
- Coordinator: ship anchor moved one row south to lie against A's new mole face.
- Gate: tsc clean, npm test 364/364, thread-e2e 175 states, attend-e2e ALL GREEN, warmth-e2e all pass, prod smoke
  desktop + Galaxy NO ERRORS.
- Known small: in Galaxy landscape the task chip can sit over an NPC's head near the top edge.

## 2026-10-08: final critic round f (build 190120b). Reports: ../wayfare-review/f/
- Overall 8.0 (first hour) / 8.4 (back half + ending) / 8.0 (systems + devices); round e was 7.8 / 7.6 / 7.6.
- Writing 8.9 / 9.1 / 9.0. Polish 7.3 / 7.8 / 7.5 is still the floor.
- Credits now thank Angli for "the everyday habit of bringing different cultures to one table" (190120b).
- Gap to 9 (candidate pass 6):
  - bodies: sidestep can land in a prop/wall/person; tall props (lamps) drawn over heads; companions mirror
    the player's sidestep and block the thread path; extra taps on the textbox after the last line walk you off.
  - camera: talks at a map's bottom edge happen under the textbox; lift the view during talks.
  - clarity: dig mounds (click walks onto the mound; Space then reads flavour), portrait chip truncates the verb.
  - staging: ship Neptune court + karaoke, Kerala and Delhi goodbyes, Shionoura dusk-to-morning cut under a fade.
  - art: Sicily mole and water seams, east road dim, a stray saguaro, Gong behind his window.
  - small: "week three" time beat, adobo burn window, sideways offer only once, HUD scale above 1600px, journal as
    a book, Aurelio's stone, patang flock counter, traveler "Up from the coast?".

## 2026-10-08: pass 6 (the last pass, 8 to 9). Brief: ../wayfare-review/pass6/BRIEF.md
- [x] B bodies/camera/touch: clean sidesteps (test every NPC from every side), props over heads fade, companions yield, textbox tap leak, talk camera above the textbox, click on walkers, facing highlight
- [x] C clarity/UI: dig mounds, portrait chip, sideways offer once, wide-screen HUD scale, first-frame overlays, journal as a book, title painting, N before the band, Space at the well
- [x] S staging: Neptune court + karaoke, Kerala + Delhi goodbyes, Shionoura morning under a fade, vista hour, Gong at his window, week-three beat
- [x] A art: Sicily arrival mole + water seams, east road, saguaros, Busan ground, Delhi carts + grade, bottom band, card hair
- [x] W words/tuning: Aurelio's stone, traveler greeting, patang counter + tuning, adobo window, mash audit
- [x] merge, gate (tsc, npm test, 3 e2e alone, prod smoke desk + phone), ship, verify live (SHA-matched deploy, cache-busted bundle)

### Review (pass 6, shipped b67ca30, live bundle index-DCInzyKU verified)
- B: talks settle side by side on clean ground (src/engine/stand.ts; bodies test simulates every talk from both
  sides on every map); any prop over any face fades; companions and villagers yield; 2s textbox tap grace; talk
  camera lifts both speakers above the words, past map edges; task person holds still for clicks.
- C: dig mounds dig from beside/under/click; portrait chip two lines + tap cue; sideways offer once, pin in the
  button column; HUD zooms on wide screens (1.35x at 1920); chip dodges faces; journal grouped by place with big
  dish art; title painting clear of the stripe; N before the band answers; Space spam hush scales with cadence.
- S: same-map dark as the passing of time (settle, costumes, cues); Neptune court + karaoke staged; Kerala and
  Delhi goodbyes staged; Shionoura morning after a dark; vista keeps its hour; Gong reworded; two weeks of
  watches; Teofilo, Isao, lamplighter stops and five homes moved clear of posts.
- A: Sicily breakwater + water seams (subpixel snap, shore mask gutters); warm east road; no saguaros; Busan wet
  concrete; five different Delhi rickshaws + cleaner grade; boundary wall as stone courses; card shows hair.
- W: Aurelio at the well; c10.home for the traveler's greeting; patang pull rate, weather and flock counter;
  adobo 2.5s; ofrenda beat; letter and langar slips.
- Coordinator: B/C hush merge kept both; Fumi off the arrival cell (S's final layout); bodies known lists cut to
  the three vendors behind their stalls.
- Gate: tsc clean, npm test 400/400, thread-e2e 175 states, attend-e2e ALL GREEN, warmth all pass (each alone),
  prod smoke desktop + Galaxy NO ERRORS.

## 2026-10-08: critic round g (after pass 6, build 2978a55). Reports: ../wayfare-review/g/
- Overall 8.0 (first hour) / 8.3 (back half + ending) / 8.3 (systems + devices); round f was 8.0 / 8.4 / 8.0.
- Writing 9.0 / 9.2 / 8.8. No regressions from pass 6 found. Three critics stalled repeatedly (host latency);
  g1 lost its save once and skipped the ship scenes, so pass 6's ship staging went unverified.
- Real bug found and fixed (1c5255b): the langar station seated Bantu in the hall at Delhi's arrival hour, so the
  first errand led to an empty stand. Stations now take `when`; tests/firstmeet.test.ts.
- Remaining notes (not started): gate letter wayfinding (thread south, gate needs facing from the west), Marisol
  off her stall, a few overlap frames (Faustino, the well, Hana on the crane), text naming light/boats the frame
  lacks, Shionoura chapter card before its goodbye, adobo burn restarts the recipe, kombu pull rewards mashing,
  click on a wandering NPC sometimes only walks, journal Tasks tab sparse, Delhi haze, avatar swatch taps,
  shelf Continue swap.

## 2026-10-08: pass 7 (round g notes, toward "most loved"). Brief: ../wayfare-review/pass7/BRIEF.md
- [x] B bodies/camera/input: overlaps in staged paths (Faustino, well, Pilar, baraza, crane), first click on walkers, talk camera at top edges, corner slide, Space after talk, Esc, wfState card
- [x] C UI: avatar swatches, shelf blank-slot trap, Tasks page, chip dodges bodies + location title, stale chip, iPhone portrait, 44px panel controls
- [x] S staging: close card after goodbye, Aurelio/Teofilo seated + patrons, loom strap, Marisol at stall, Busan red awning + porters + Gong booth, Delhi kite release, Shionoura dinner/crowd/Fumi, kanga, boats placed, night-after well
- [x] A art: frames match text light (grade pipeline), boat props, plaza paving + seam + flagpole, ship rails/hull, warm interiors, loom glow, mound glint, card = in-game hat, rickshaw scale
- [x] W words/thread/tuning: gate letter thread truth (+ e2e), adobo restart, kombu early pull cost, lazy-line variety, mole clock, slips
- [x] merge, gate (tsc, npm test, 3 e2e alone, prod smoke desk + phone), ship, verify live

### Review (pass 7)
- B: staged/ceremony/arrival cells clean (bodies test covers every placement, evening seats, beside tall props);
  one click on a walker ends in the talk (engine/aim.ts); talk camera lifts at top edges too; held keys slip round
  lone rocks; Space after a talk and Esc respond; wfState.card names modal cards.
- C: swatch taps choose; shelf blank-slot trap closed; Tasks tab is a real page (ui/taskpage.ts); chip dodges every
  body and refreshes on flag changes; iPhone portrait playable; painted key caps are 44px touch targets.
- S: close card after the goodbye (closeOn); Aurelio/Teofilo/Carmen seated, chicheria regulars; Marisol keeps her
  stall; Sun-hee at the red awning, porters, post window moved; Delhi kite release; Shionoura dinner, crowd, Fumi
  facing; Zanzibar cat on its kanga; boats arrive and pull away; last page sat on the well's lip.
- A: hour holds scoped per map (the dusk leak behind most "text says warm, frame is grey" notes); four boats;
  Ch'aska stone, terrace edge, flag off Rosa's path; Yacana rails/hull; lit interiors; loom ball glow; mound
  glints; chullo chosen and worn; rickshaws to scale; dinner table, cat on kanga, Delhi domes.
- W: gate letter answers from any side, thread-e2e proves Space at every thread end; adobo resumes at the spoiled
  step; early kombu pull costs; varied miss lines + help; mole clock waits; armed games lead the thread; slips.
- Coordinator: wellseat stone (sitting read as standing); armed cards only on their own chapter's maps (a Caleta
  caballito opened on the Delhi roof after a reload); kite weather seeded per flight and Yusuf's guiding hand at
  half pull rate (care 14.5 s vs held Up 29.7 s, was a coin flip); thread-e2e click checks wait for walkers,
  freeze wanderers, wait out the textbox grace, and map clicks through the live zoom.
- Gate: tsc clean, npm test 491/491, thread-e2e 176 states (Delhi + pointer rerun after the last fix), attend-e2e
  ALL GREEN, warmth all pass. Lesson: a forgotten driver poisoned the first gates (tasks/lessons.md).

## 2026-12-24: fun pass (toward "more fun, catchy, pleasant"). Plan: ../soup-review/FUNPASS.md
Round 1: six critics (first hour, middle, back half, feel, catchy, phone), reports in ../soup-review/r1/.
Scores across critics: hook 6-8, pace 5.5-7, feel 5-7, delight 8-9, clarity 6-7.5, memorability 6-8.5, would-finish 5-8.
Diagnosis: the big moments are narrated instead of done, finishes don't celebrate, nothing collected is visible,
and the thread, errand box and phone input wear the player down.
- [x] sayyes: the bowl lands (say-yes gesture, first bowl per chapter), Rosa seated, word ceremony, sitting, Zoila seed
- [x] served: regional served sounds + foley, plate hero shot, crowds drawn, hint split, how-to cards out of the way
- [x] games: thicken thin games, watia choice + fire song, star deck, repeats pruned, fifth kite, karaoke
- [x] keepsakes: potato row, stamp passport, the little more page, postcards home, q'epi charms, journal feel
- [x] flow: Delhi/Zanzibar/shutter bugs, one-press thread, errand box, dog priority, vigil candle, marigold path, telegram, La Bajada, mail
- [x] phone: stick, onPoint minigames, landscape panels, rotate card, legends, haptics, flyleaf, cold load, notch
- [x] merge into fun-pass, gate (check, npm test, e2e), critic round 2, compare scores

### Review (fun pass, Dec 23 to 26)
- Round 2 averages, six critics: hook 7.0→7.7, pace 6.2→6.8, feel 6.2→7.2, delight 8.3→8.8, clarity 7.0→7.2,
  memorability 7.2→8.1, would-finish 6.8→7.5. Minigames 6.24→6.97. Every finish louder than its play (+2.8 to +8.9 dB).
- Then a polish round (yes, games, keep, story) on round 2's notes, and a final round (hub counts, slide round bodies,
  click digs, reload keeps the scene, portrait framing) on a fresh critic's notes (hook 8, delight 9, feel 6, pace 6).
- Gate: tsc clean, npm test 889/889, warmth 18/18, phone 17/17, thread 173/173, attend 33/34 (kingyo noise, 4 of 5 green).
- Still open: sail and mole decisions, Busan auction, carried items on the sprite, trailer re-cut around the bowl beat.
- Summary page: ../soup-preview/fun-pass-review/index.html; playable build: ../soup-preview/fun-pass/index.html.
