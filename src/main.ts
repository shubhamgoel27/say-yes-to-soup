// First, before any module that draws: canvas calls older browsers lack.
import './engine/polyfills';
import { Actor } from './engine/actor';
import { AudioBus } from './engine/audio';
import { Camera, wordsLiftTarget } from './engine/camera';
import { STEP_DUR, TILE, TURN_DELAY, VIEW_H, VIEW_W } from './engine/config';
import { ArmedCards, type Spot } from './engine/armed';
import { DevBridge } from './engine/devbridge';
import { TileMap, stepFrom, type TileDef, type TriggerDef } from './engine/grid';
import { DIR_VEC, Input, type Dir } from './engine/input';
import { startLoop } from './engine/loop';
import { Renderer, WALL_KIND, threadRunTime, type Sprite } from './engine/renderer';
import { GameState, activeSlot, firstBlankSlot, peekSlot, setActiveSlot, type TalkKind } from './engine/state';
import { PLAYER_LOOK, makeYesSheet, makeSheet, type Look } from './art/character';
import { lookFor } from './art/looks';
import { cellHash } from './art/pix';
import { GLOW_KINDS, WINDOW_OFFSETS } from './art/sets';
import { makeMoundSheet } from './art/animals';
import { Wardrobe } from './art/wardrobe';
import { Textbox } from './ui/textbox';
import { wireYes } from './ui/yes';
import { SitThoughts } from './ui/thoughts';
import { CallOut } from './ui/call';
import { JournalUI } from './ui/journal';
import { Toasts } from './ui/toast';
import { PrintPop } from './ui/print';
import { revealTelegram } from './ui/telegram';
import { NamingCard, TitleScreen } from './ui/title';
import { askToKeepStorage, savesAreFragile } from './ui/embed';
import { PauseMenu, REPLAY_GAMES } from './ui/pause';
import { AlbumUI, PHOTOS } from './ui/album';
import { RUN, everyStar, freshRun, owed, readyBeat, takeCoach, tickPanels, verdictFor } from './ui/games/run';
import { type KeyGlyph, capUnder, finishChrome } from './ui/games/scene';
import { type Pointable, routePoint } from './ui/games/point';
import { attachHaptics } from './ui/haptic';
import { homeBarLift, safeBottom, safeInsets } from './ui/insets';
import { makeStick } from './ui/stick';
import { ChapterCloseUI, closeSeenMark, closingChapter, owedClose } from './ui/chapterclose';
import { keepNow, loadPrints, setKeepDesk } from './ui/keepcopy';
import { chipHolds, foldedAsk } from './ui/taskpage';
import { ChipFold, initRotateNudge, isCoarseTouch, keysOrTaps, lastDevice, noteDevice, padWords, trackUiScale, watchScrollCue } from './ui/responsive';
import { onTouchTap, touchActive } from './ui/pointer';
import { PixiStage, type LightSpec } from './render/stage';
import {
  ARRIVALS,
  CHAPTERS,
  COMPLETIONS,
  chapterPlate,
  DIG_SPOTS,
  DRESSINGS,
  EXAMINES,
  GAMES,
  JOURNAL,
  JOURNAL_BY_ID,
  LETTERS,
  MAP_META,
  MOODS,
  NODES,
  NPCS,
  REGION_MAPS,
  sitKindsOn,
  GAME_MAPS,
  SIT_LINES,
  TASKS,
} from './content/world';
import { pickLetter } from './content/letters';
import { WHISPERS } from './content/threadwhispers';
import { atFor, doorsFrom, nextMapToward, npcMap, threadWho } from './content/guide';
import { asideFlag } from './content/guide';
import { YARN_OFFROAD, YARN_OFFROAD_COST, aroundBodies, cheapestPath, straighten } from './engine/path';
import { planBesideProp, planSettle } from './engine/stand';
import { aimedAt, thingAimed } from './engine/aim';
import { PETAL_LANE } from './content/oaxaca/map';
import { BAJADA_NANI, BAJADA_SEAT, BAJADA_VIEW, bajadaDescent } from './content/dev/labajada';
import { slideAround } from './engine/slide';
import { claimPerches } from './engine/perch';
import { seatOnto } from './engine/seat';
import { ROUTE } from './content/route';
import type { Cond, NpcDef } from './content/schema';
import type { WorldTask } from './content/world';
import { DELHI_STATIONS } from './content/delhi/stations';
import { SHIONOURA_STATIONS } from './content/shionoura/stations';
import { ESCORTS, JUG, LAMP, MEETING } from './content/return/staging';
import { BLOCKING, CUES, LAMPS_LIT, RELEASES, SEATS, VESSELS, holdOn, type TalkSeat, type Vessel } from './content/staging';
import { CAIRN_AT, setCairnStone, setJugPoured } from './art/ending';
import { PapaPop, papasOwed, shelfCell, shelfFlag } from './ui/papapop';
import { fileJourneyStamp, journeyStripHtml, passport, stampName } from './ui/passport';
import { littleMoreWord } from './ui/littlemore';
import { charmsWorn, withCharms, type CharmKind } from './art/charms';

// ---------------------------------------------------------------- boot

const $ = (id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el;
};

// The Canvas2D composer now paints into an offscreen buffer; PixiJS presents
// it with lighting, bloom, and shimmer-free zoom on top.
const worldCanvas = $('game') as HTMLCanvasElement;
// The loader's thread spools to real milestones, never ahead of them.
const bootStep = (f: number) => (window as BootWindow).__soupStep?.(f);
bootStep(0.55); // every module has arrived and run
console.info('[soup] boot: world composer');
const renderer = new Renderer(worldCanvas, REGION_MAPS);
console.info('[soup] boot: gpu stage');
const stage = PixiStage.create(worldCanvas, $('frame'));
// The frame turns with the screen (an upright phone gets an upright frame).
stage.onViewChange(() => renderer.resizeView());
console.info('[soup] boot: stage ready');
bootStep(0.8);
const debugEl = $('debug') as HTMLPreElement;
const input = new Input();
input.attach();
const dev = new DevBridge();
const audio = new AudioBus();
attachHaptics(audio); // a dig, a page, a finished game: felt as well as heard

// Browsers require a user gesture before audio. Every gesture, not only the
// first: iOS parks the context ("interrupted") when the tab goes to the
// background, and only a later gesture may wake it. Cheap when running.
window.addEventListener('keydown', () => audio.ensure());
window.addEventListener('pointerdown', () => audio.ensure());
// A touch's pointerdown carries no user activation, and iOS starts or wakes
// Web Audio only from touchend or click: a player who only ever taps was
// silent all session. Capture phase, so nothing that swallows the first
// tap's click can swallow this too.
for (const ev of ['pointerup', 'touchend', 'click']) {
  window.addEventListener(ev, () => audio.ensure(), { capture: true, passive: true });
}
input.onOddPad = () => {
  toasts.show('this controller is one the browser cannot read; an Xbox or PlayStation style pad, touch, or the keyboard will do');
};
// A pad press is not a user gesture to the browser either: try, and if the
// band is still silent a moment later, say once how to let it in. A Steam
// Deck player otherwise heard nothing and was never told why.
let padSoundHinted = false;
input.onPadPress = () => {
  noteDevice('pad'); // hints and help speak in the pad's buttons from here
  audio.ensure();
  if (padSoundHinted) return;
  window.setTimeout(() => {
    if (padSoundHinted || audio.running || audio.muted) return;
    padSoundHinted = true;
    toasts.show('the band is waiting: browsers let sound in after one keystroke or click');
  }, 1200);
};

const state = new GameState();
state.load();

// No prototype: a saved place names its map by string, and an unpacked
// journal is someone else's file. On a plain object 'constructor' or
// '__proto__' read as a map, and boot threw on every load from then on.
const maps: Record<string, TileMap> = Object.assign(
  Object.create(null) as Record<string, TileMap>,
  Object.fromEntries(Object.entries(REGION_MAPS).map(([id, data]) => [id, new TileMap(data)])),
);
const startMapMaybe = maps['village'];
if (!startMapMaybe) throw new Error('village map missing');
/** Where every new journey begins, and where Begin again must return to. */
const startMap: TileMap = startMapMaybe;

let map: TileMap = startMap;
const camera = new Camera();
const player = new Actor(map.spawn[0], map.spawn[1], map.spawnFacing);

const override = dev.spawnOverride();
if (override) {
  if (override.map && maps[override.map]) {
    map = maps[override.map] as TileMap;
    player.placeAt(map.spawn[0], map.spawn[1], map.spawnFacing);
  }
  if (override.at) player.placeAt(override.at[0], override.at[1], override.dir);
  else if (override.dir) player.face(override.dir);
} else if (state.place && maps[state.place.map]) {
  // The title screen idles over wherever the journey paused, not always home.
  map = maps[state.place.map] as TileMap;
  const [sx, sy] = safeStand(map, state.place.x, state.place.y);
  player.placeAt(sx, sy, state.place.dir as import('./engine/input').Dir);
}

/**
 * A saved position is a claim, not a fact: a bad write once booted a player
 * to tile 9999,9999, standing in the void with every direction refused, and
 * the next save made it permanent. Off the map or inside something solid,
 * the journey resumes at the map's own spawn instead.
 */
function safeStand(m: TileMap, x: number, y: number): [number, number] {
  const ok =
    Number.isFinite(x) && Number.isFinite(y) && m.inBounds(x, y) &&
    m.ground(x, y).solid !== true && m.object(x, y)?.solid !== true;
  return ok ? [x, y] : (m.spawn as [number, number]);
}

function sceneFor(id: string): 'outdoor' | 'interior' | 'road' {
  return MAP_META[id]?.scene ?? 'interior';
}

function moodFor(id: string): string {
  // The coast has two weathers: the garúa lid, and the noon the lid lifts.
  if (id === 'la-caleta') return dayT > 0.25 && dayT < 0.5 ? 'glare' : 'garua';
  // Kerala's monsoon arrives mid-chapter and then it simply rains.
  if (id === 'kerala' && state.has('c6.rain')) return 'monsoon';
  const meta = MAP_META[id];
  if (!meta) return 'interior';
  // Evening maps that declared a dusk light get to use it, rain or not. The
  // rain is drawn on top of whatever is lit, so pigeon hour still happens in
  // a storm: the kite tournament flies in exactly that weather.
  if (meta.moodDusk && nightLevel(dayT) > 0.3) return meta.moodDusk;
  // First light, before the day curve has gone neutral.
  if (meta.moodDawn && (dayT < 0.05 || dayT > 0.985)) return meta.moodDawn;
  // Delhi waits out the heat until sawan breaks, then the whole city exhales.
  if ((id === 'delhi' || id === 'delhi-rooftop') && state.has('c11.rain')) return 'sawanrain';
  return meta.mood;
}

/** Whether the sky over a given map is actually open, independent of light. */
function rainingOn(id: string): boolean {
  if (id === 'kerala' && state.has('c6.rain')) return true;
  if ((id === 'delhi' || id === 'delhi-rooftop') && state.has('c11.rain')) return true;
  return false;
}

/** Which musical/linguistic coast each map belongs to. */
const REGION_BY_MAP: Record<string, string> = {
  village: 'andes', chicheria: 'andes', 'casa-carmen': 'andes', 'east-road': 'andes', 'la-bajada': 'andes',
  'la-caleta': 'coast', picanteria: 'coast',
  ship: 'ocean', galley: 'ocean',
  shionoura: 'shionoura', minshuku: 'shionoura',
  busan: 'busan', teahouse: 'busan',
  kerala: 'kerala', 'mariamma-veedu': 'kerala',
  zanzibar: 'zanzibar', kangashop: 'zanzibar',
  sicily: 'sicily', circolo: 'sicily',
  oaxaca: 'oaxaca', cocina: 'oaxaca', camposanto: 'velacion',
};
function regionFor(id: string): string {
  return MAP_META[id]?.region ?? REGION_BY_MAP[id] ?? 'andes';
}

/** Ambient light per mood; interiors run dark so the fires carry the room. */
const AMBIENT: Record<string, number> = {
  warm: 0xfdf6ea,
  cool: 0xe4ecf6,
  dusty: 0xffeed6,
  interior: 0xb0a089,
  garua: 0xdfe3e6,
  glare: 0xffffff,
  ...Object.fromEntries(Object.entries(MOODS).map(([k, v]) => [k, v.ambient])),
};
renderer.registerMoods(MOODS);
renderer.setMet((id) => state.has('met.' + id)); // greeting nods for villagers already met

// ---------------------------------------------------------------- day/night

/**
 * The world clock: one full day in five minutes, starting mid-morning.
 * The ambient curve grades the whole scene; windows wake up at dusk.
 * `?tod=0.7` pins the clock for development.
 */
// A full day. This was five minutes, which meant a new player reached night
// twice before finishing the opening errand, and the evening thinning kept
// taking away the person the task chip was pointing at. A day should be about
// as long as a sitting, so dusk is an event you notice rather than weather
// that keeps happening to you.
const DAY_LEN = 1500;
const todOverride = dev.enabled
  ? Number.parseFloat(new URLSearchParams(location.search).get('tod') ?? 'NaN')
  : Number.NaN;
let dayT = Number.isFinite(todOverride) ? todOverride : 0.18;

/** Keyframed RGB multipliers over the day: dawn gold, noon clear, dusk ember, night blue. */
const DAY_KEYS: [number, [number, number, number]][] = [
  [0.0, [1.04, 0.88, 0.74]],
  [0.1, [1.0, 1.0, 1.0]],
  [0.45, [1.01, 0.98, 0.93]],
  // Golden hour used to crush blue almost to nothing: at 0.57 three whole
  // chapters held no pixel where blue exceeded red, so every evening in the
  // game was the same orange. Ember still, but with a sky left in it.
  [0.55, [1.04, 0.84, 0.78]],
  [0.63, [0.6, 0.63, 0.86]],
  [0.9, [0.48, 0.53, 0.78]],
  [0.97, [0.75, 0.68, 0.72]],
  [1.0, [1.04, 0.88, 0.74]],
];

function dayCurve(t: number): [number, number, number] {
  for (let i = 0; i < DAY_KEYS.length - 1; i++) {
    const a = DAY_KEYS[i];
    const b = DAY_KEYS[i + 1];
    if (!a || !b || t > b[0]) continue;
    const k = (t - a[0]) / (b[0] - a[0] || 1);
    return [0, 1, 2].map((c) => (a[1][c] ?? 1) + ((b[1][c] ?? 1) - (a[1][c] ?? 1)) * k) as [number, number, number];
  }
  return [1, 1, 1];
}

/** How deep into night we are, 0..1, from the curve's darkness. */
function nightLevel(t: number): number {
  const [r, g, b] = dayCurve(t);
  const lum = (r + g + b) / 3;
  return Math.max(0, Math.min(1, (0.95 - lum) / 0.45));
}

/** Blend a mood ambient with the time-of-day curve into a light-map color. */
function ambientNow(): number {
  const mood = moodFor(map.id);
  const base = AMBIENT[mood] ?? 0xfdf6ea;
  if (mood === 'interior') return base;
  const [r, g, b] = dayCurve(dayT);
  const mix = (ch: number, m: number) => {
    const v = Math.round(((base >> ch) & 0xff) * m);
    return Math.max(0x38, Math.min(0xff, v));
  };
  return (mix(16, r) << 16) | (mix(8, g) << 8) | mix(0, b);
}

/** Windows per map: warm lights per building kind once dusk arrives. */
const houseWindows: Record<string, [number, number][]> = {};
for (const [id, tm] of Object.entries(maps)) {
  const wins: [number, number][] = [];
  for (let y = 0; y < tm.h; y++) {
    for (let x = 0; x < tm.w; x++) {
      const offs = WINDOW_OFFSETS[tm.object(x, y)?.t ?? ''];
      for (const [dx, dy] of offs ?? []) wins.push([x * TILE + dx, y * TILE + dy]);
    }
  }
  houseWindows[id] = wins;
}

/** Everything that glows, per map, found once at boot; each is a light. */
const GLOW_STYLE: Record<string, { r: number; color: number; flicker: number; lift: number }> = {
  qoncha: { r: 36, color: 0xffb066, flicker: 0.5, lift: 3 },
  campfire: { r: 34, color: 0xffa858, flicker: 0.55, lift: 3 },
  farol: { r: 26, color: 0xffd28a, flicker: 0.18, lift: 12 },

  // Open fire someone is cooking on: low to the ground, wide, and restless.
  chulha: { r: 30, color: 0xff9a4d, flicker: 0.55, lift: 2 },
  aduppu: { r: 28, color: 0xff9a4d, flicker: 0.55, lift: 2 },
  irori: { r: 30, color: 0xffa860, flicker: 0.5, lift: 1 },
  comal: { r: 26, color: 0xff9c50, flicker: 0.5, lift: 2 },
  paranthagriddle: { r: 26, color: 0xffa860, flicker: 0.4, lift: 2 },
  jalebikadhai: { r: 24, color: 0xffb870, flicker: 0.35, lift: 2 },
  stove: { r: 22, color: 0xffb070, flicker: 0.3, lift: 4 },
  hotteokcart: { r: 24, color: 0xffb066, flicker: 0.35, lift: 5 },
  eomukcart: { r: 24, color: 0xffc07a, flicker: 0.3, lift: 5 },
  thattukada: { r: 26, color: 0xffc27a, flicker: 0.28, lift: 8 },
  chaikhana: { r: 26, color: 0xffc98a, flicker: 0.22, lift: 8 },

  // A named flame kept for somebody: small, warm, and easily troubled.
  diyaledge: { r: 14, color: 0xffc06a, flicker: 0.6, lift: 2 },
  veladora: { r: 13, color: 0xffcf82, flicker: 0.65, lift: 3 },
  deckshrine: { r: 13, color: 0xffc98a, flicker: 0.55, lift: 4 },
  nilavilakku: { r: 15, color: 0xffcf82, flicker: 0.5, lift: 6 },
  nicho: { r: 15, color: 0xffd08a, flicker: 0.5, lift: 10 },
  lampniche: { r: 16, color: 0xffd08a, flicker: 0.45, lift: 10 },
  edicola: { r: 16, color: 0xffd9a0, flicker: 0.12, lift: 10 }, // electric candles

  // Hung light: steady, higher up, and softer at the edge.
  chochin: { r: 22, color: 0xffd9a8, flicker: 0.15, lift: 12 },
  hanjilamp: { r: 22, color: 0xffdcb0, flicker: 0.12, lift: 12 },
  lotusline: { r: 20, color: 0xffc0a0, flicker: 0.14, lift: 14 },
  ishidoro: { r: 18, color: 0xffd8a0, flicker: 0.2, lift: 10 },
  marketlamp: { r: 26, color: 0xffd28a, flicker: 0.12, lift: 12 },
  barlamp: { r: 24, color: 0xffe0b8, flicker: 0.08, lift: 12 },

  // The one cold light in the world, humming to itself on a dark corner.
  jihanki: { r: 24, color: 0xcfe4ff, flicker: 0.04, lift: 8 },
};
const fireCells: Record<string, [number, number, string][]> = {};
/**
 * Find every light on a map. Dressings light candles that were not there at
 * boot (the ofrenda's veladoras, a festival's lamps), so this has to be
 * rerunnable, not a snapshot: those candles used to stay dark grey forever.
 */
function scanFires(id: string) {
  const tm = maps[id];
  if (!tm) return;
  const cells: [number, number, string][] = [];
  for (let y = 0; y < tm.h; y++) {
    for (let x = 0; x < tm.w; x++) {
      const o = tm.object(x, y);
      if (o && GLOW_KINDS.has(o.t)) cells.push([x, y, o.t]);
    }
  }
  fireCells[id] = cells;
}
for (const id of Object.keys(maps)) scanFires(id);

/**
 * Once the chapter is done, the east gate is simply open: leaves folded back,
 * tiles walkable, and stepping through carries you onto the road. A door,
 * not a menu.
 */
function applyGateState() {
  if (!state.has('story.complete')) return;
  const village = maps['village'];
  if (!village) return;
  for (const [gx, gy] of [[41, 16], [42, 16]] as const) {
    // Tall: the open gateway keeps its pillars and lintel, and you walk under it.
    village.setObject(gx, gy, { t: 'gateOpen', tall: true });
    village.addTrigger({ at: [gx, gy], type: 'door', to: 'east-road', spawn: [1, 6], facing: 'right' });
  }
}
applyGateState();

/**
 * Festival dressing: chapters redecorate their maps as the story moves
 * (bamboo fills with wishes, candles line the marigold path). Idempotent;
 * runs at boot and whenever flags change.
 */
function applyDressings() {
  const touched = new Set<string>();
  for (const d of DRESSINGS) {
    if (!state.check(d.when)) continue;
    const tm = maps[d.map];
    if (!tm) continue;
    if (d.swap) {
      for (let y = 0; y < tm.h; y++) {
        for (let x = 0; x < tm.w; x++) {
          if (tm.object(x, y)?.t === d.swap.from) tm.setObject(x, y, d.swap.to);
        }
      }
    }
    for (const [x, y, def] of d.cells ?? []) tm.setObject(x, y, def);
    // A dressing can add or remove light, so this map's lights are restated.
    scanFires(d.map);
    touched.add(d.map);
  }
  // If the map underfoot just gained candles, they should be lit now.
  if (touched.has(map.id)) {
    renderer.setFires((fireCells[map.id] ?? []).map(([fx, fy]) => [fx, fy]));
  }
}
applyDressings();
renderer.setFires((fireCells[map.id] ?? []).map(([fx, fy]) => [fx, fy]));

// ---------------------------------------------------------------- ui

const toasts = new Toasts($('toasts'));
const errandEl = $('errand');
trackUiScale();
// A rewritten errand turns its paper as the quill writes it in.
const chipFold = new ChipFold(errandEl, () => audio.paper());
// The folded chip opens again under a tap or a click (a hover opens it on a
// desk, in CSS), and the press stays on the chip instead of walking you.
errandEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  chipFold.open();
});
const fadeEl = $('fade');
/** The dialogue box itself, for the one dip (the vista) that must not dim it. */
const textboxEl = $('textbox');
/** Seconds into the held dark after the closing book, or null (see startCurtain). */
let curtainT: number | null = null;
const plateEl = $('plate');
const textbox = new Textbox(
  {
    root: $('textbox'),
    portrait: $('tb-portrait'),
    name: $('tb-name'),
    text: $('tb-text'),
    arrow: $('tb-arrow'),
    choices: $('tb-choices'),
    live: $('sr-line'),
  },
  state,
  (who) => audio.speak(who),
  // Whoever is named on the line, by name: this map's villager first, since
  // a name like Hana or Chasca walks through several chapters.
  (who) => {
    const named = villagers.filter((v) => v.def.name === who);
    if (!named.length) return undefined;
    return (named.find((v) => v.def.map === map.id) ?? named[0]!).portrait;
  },
);
/** The ceremonies of saying yes: bowls that land, words that lift out (ui/yes.ts). */
const yes = wireYes({
  state,
  textbox,
  nodes: NODES,
  page: (id) => JOURNAL_BY_ID.get(id),
  opener: () => talkingTo?.def.name,
  layer: $('hud'),
  textboxEl,
  audio,
  pose: (p) => renderer.yesPose(player, p),
  answer: (g) => {
    if (!talkingTo) return;
    if (g === 'wave') renderer.wave(talkingTo.actor);
    else if (g === 'hop') renderer.bounce(talkingTo.actor);
    else renderer.nod(talkingTo.actor);
  },
  facing: () => player.dir,
  seated: () => player.pose === 'sit',
  sparkle: () => {
    const [px, py] = player.renderPos();
    renderer.burst(px + TILE / 2, py + 2, 'sparkle', ['#f2e6d0', '#d9a441']);
  },
  reduceMotion: () => calmFlash(),
  feet: () => {
    const [px, py] = player.renderPos();
    const [sx, sy] = worldToScreen(px + TILE / 2, py + TILE);
    const hud = $('hud').getBoundingClientRect();
    return [sx - hud.left, sy - hud.top];
  },
  head: () => {
    const [px, py] = player.renderPos();
    const [sx, sy] = worldToScreen(px + TILE / 2, py - FIGURE_HAT);
    const hud = $('hud').getBoundingClientRect();
    return [sx - hud.left, sy - hud.top];
  },
  quill: () => {
    const b = document.querySelector<HTMLElement>('.vp-b[data-act="journal"]');
    return b && b.offsetParent !== null ? b.getBoundingClientRect() : null;
  },
  yesPrompt: () => keysOrTaps('Space: say yes', 'Tap: say yes'),
});

/**
 * A second reading arrives already knowing the words, and a task whose only
 * key is a words page would vault the chip whole chapters ahead: Shaji's
 * pour offer, gated on page.words.chaya alone, surfaced in Ch'aska Pampa on
 * minute one. Any such task also waits for its own chapter's arrival. On a
 * first journey this changes nothing, because a word is always learned after
 * its chapter is reached.
 */
const TASKS_GUARDED: WorldTask[] = TASKS.map((t) => {
  if (!(t.when.has ?? []).some((f) => f.startsWith('page.words.'))) return t;
  const owner = CHAPTERS.find((c) => c.tasks.some((x) => x.text === t.text));
  const gate = owner?.arrival?.flag;
  if (!gate || (t.when.has ?? []).includes(gate)) return t;
  return { ...t, when: { ...t.when, has: [...(t.when.has ?? []), gate] } };
});

// Chapters and route stops run in the same order, one stop per chapter.
const PAGE_PLACE = new Map<string, string>();
CHAPTERS.forEach((c, i) => {
  const place = ROUTE.find((r) => r.id === c.id)?.name ?? ROUTE[i]?.name;
  if (place) for (const e of c.journal) PAGE_PLACE.set(e.id, place);
});
const journalUI = new JournalUI($('journal'), JOURNAL, TASKS_GUARDED, ROUTE, state, (id) => PAGE_PLACE.get(id));
const title = new TitleScreen(
  $('title'),
  $('letter'),
  () => reloadJourney(),
  (row) => beginSecondReading(row),
  () => {
    // Asked and answered on the confirm card: the journal on the table goes.
    audio.confirm();
    title.hideTitle();
    openFlyleaf(freshSlate);
  },
  () => continueJourney(),
  (row) => {
    // A blank journal off the shelf: the same path as Begin again, so the
    // switch happens only when the traveler sets out from the flyleaf.
    openFlyleaf(() => {
      setActiveSlot(row);
      freshSlate();
    });
  },
);
const naming = new NamingCard($('cc-card'));
const albumUI = new AlbumUI($('album'), state, audio);
const chapterClose = new ChapterCloseUI($('chapterclose'), state);
journalUI.onSaved = (what) => {
  audio.shutter();
  toasts.show(what);
};
// A postcard not sent at the chapter's close, written later from the q'epi:
// the journal steps aside for the card and opens again where it was.
journalUI.onWrite = (id) => {
  const chapter = CHAPTERS.find((c) => c.id === id);
  if (!chapter) return;
  journalUI.close();
  audio.pageFlip();
  chapterClose.openPostcard(chapter, (forgotten) => {
    if (forgotten) return;
    journalUI.open();
    audio.pageFlip();
  });
};
chapterClose.fx = {
  select: () => audio.select(),
  turn: () => audio.pageTurn(),
  stamp: () => audio.stamp(),
  shutter: () => audio.shutter(),
};
chapterClose.onSaved = (what) => toasts.show(what);
// "K keeps a copy": a finish's painting, kept as a print in the q'epi.
setKeepDesk({
  state,
  chapter: () => CHAPTERS.find((c) => c.maps.some((m) => m.id === map.id))?.id ?? null,
  place: (id) => stampName(ROUTE.findIndex((s) => s.id === id)),
  kept: () => {
    audio.shutter();
    audio.stamp();
  },
  told: (what) => toasts.show(what),
  calm: () => calmFlash(),
});
void loadPrints(state.flagSet());
const pauseMenu = new PauseMenu($('pause'), audio, {
  onTextSpeed: (cps) => textbox.setSpeed(cps),
  onToTitle: () => {
    mode = 'title';
    standUp();
    title.showTitle(state.hasSave());
  },
  onClosed: () => {
    // Closed over the title: bring the cover back with a fresh cursor, so
    // the next press does exactly what it looks like it will do.
    if (mode === 'title') title.showTitle(state.hasSave());
  },
  onReplay: (flag) => {
    // The games shelf chose one. Same road a villager's replay offer takes:
    // replay.mode plus the start flag, then the how-to card. The panels are
    // overlays with no idea what map is under them, so the loom opens as
    // readily in Delhi as it does at Carmen's door.
    const g = games.find((x) => x.def.flag === flag);
    if (!g) return;
    state.set('replay.mode');
    state.set(flag);
    showHowto(g);
  },
  onJournal: () => {
    journalUI.open();
    audio.pageFlip();
  },
  saveNow: () => {
    if (mode !== 'play') return null;
    state.save();
    return state.superseded ? 'elsewhere' : state.persistenceLost ? 'lost' : 'ok';
  },
});

/** The panel whose finish screen has had its chrome settled; see finishChrome(). */
let finishedChrome: unknown = null;

/** Which panel's phase was last seen, and since when; see panelResting(). */
let panelSeen: unknown = null;
let panelPhase: unknown = null;
let panelPhaseAt = 0;
const DONE_GRACE_MS = 450;

/** Is this panel showing its payoff (phase 'done': the next action closes
 * it with the win)? See the GamePanel contract in content/schema.ts. */
function panelDone(panel: unknown): boolean {
  return (panel as { phase?: unknown }).phase === 'done';
}

/**
 * A rhythm won on Space would close its own payoff on the next beat of the
 * same rhythm, and a quick second tap or click did the same: for a moment
 * after a panel reaches 'done', the action rests, from every hand. (The
 * andes and the ofrenda keep graces of their own.) Called every frame from
 * update() so the moment is stamped when it arrives, and again by the
 * pointer path before it acts.
 */
function panelResting(panel: unknown): boolean {
  const phase = (panel as { phase?: unknown }).phase;
  const now = performance.now();
  if (panel !== panelSeen || phase !== panelPhase) {
    panelSeen = panel;
    panelPhase = phase;
    panelPhaseAt = now;
  }
  return phase === 'done' && now - panelPhaseAt < DONE_GRACE_MS;
}

/** Chapter mini-games: the engine owns one overlay root per panel. */
function makeOverlayRoot(id: string): HTMLElement {
  const el = document.createElement('div');
  el.id = `mg-${id}`;
  el.className = 'mg-overlay';
  el.hidden = true;
  $('frame').appendChild(el);
  return el;
}
const games = GAMES.map((g) => {
  const root = makeOverlayRoot(g.flag.replace(/\W+/g, '-'));
  return { def: g, root, panel: g.make(root, audio, () => state.flagSet()) };
});
const panelList = games.map((g) => g.panel);
const anyGameOpen = () => games.some((g) => g.panel.isOpen);
type GameEntry = (typeof games)[number];

// ------------------------------------------ the how-to card & the pause strip
//
// Two small journal-paper surfaces around every mini-game. The HOW-TO CARD
// stands between "a dialogue set the start flag" and "the panel opens": title,
// a few warm lines about the hands, begin or not yet. Declining keeps the
// flag, so the offer waits patiently; the action key in open air re-offers it.
// The PAUSE STRIP answers Esc inside a panel: start over, keep at it, or step
// away (the panel simply hides, unfinished, and the card re-offers later).
// Completing a panel while `replay.mode` is set skips the story narration:
// the flags clear, a sparkle, a toast. Some things are done just for the joy.

const howtoEl = document.createElement('div');
howtoEl.className = 'ht-veil';
howtoEl.hidden = true;
$('frame').appendChild(howtoEl);
const stripEl = document.createElement('div');
stripEl.className = 'ht-strip';
stripEl.hidden = true;
$('frame').appendChild(stripEl);

let howtoFor: GameEntry | null = null;
let howtoSel = 0;
/** The card's rows; grows a middle row when a hard telling is on offer. */
let howtoOpts: string[] = ['Begin', 'Not yet'];
/** The card was asked for with ? over a running panel: read it, then back to it. */
let howtoRef = false;
/** Coach's advice, drawn once per card: takeCoach consumes, render repeats. */
let howtoCoach: string | null = null;
/**
 * The card that comes back holding advice ignores "begin" for a short beat
 * (performance.now() ms): the Space that closed the panel is often pressed
 * twice, and the second press must not skip the one line worth reading.
 */
let howtoGraceUntil = 0;
const HOWTO_GRACE_MS = 650;
const howtoInGrace = () => performance.now() < howtoGraceUntil;
const HARD_OPT = 'The hard telling';
let stripFor: GameEntry | null = null;
let stripSel = 1;
const STRIP_OPTS = ['Start over', 'Keep at it', 'Step away'];

const uiCardOpen = () => !howtoEl.hidden || !stripEl.hidden;

/**
 * Which modal card owns the screen, if any, by name. Published in the dev
 * state so a walker can see what a player sees: the chapter-close spread
 * holds every key until it is put down, and a walker reading only the
 * dialogue and the panels took a held card for a frozen game.
 */
function modalCard(): string | null {
  if (chapterClose.isOpen) return 'chapterclose';
  if (title.letterOpen) return 'letter';
  if (!howtoEl.hidden) return 'howto';
  if (!stripEl.hidden) return 'strip';
  if (pauseMenu.isOpen) return 'pause';
  if (albumUI.isOpen) return 'album';
  if (journalUI.isOpen) return 'journal';
  if (anyGameOpen()) return 'game';
  if (curtainT !== null) return 'curtain';
  return null;
}

/**
 * Armed cards (src/engine/armed.ts): "Not yet" and "Step away" set a card
 * aside where it was declined, and a journey taken in conversation always
 * runs, leaving any armed card behind. Session-scoped: a reload offers each
 * waiting card once more, which is fair.
 */
const armed = new ArmedCards(games.map((g) => g.def.flag));
/** Who spoke last before a card opened: the one who offered it. */
let howtoOfferedBy: string | null = null;
const gameByFlag = (flag: string | null) => (flag ? games.find((g) => g.def.flag === flag) ?? null : null);
const panelOpen = (flag: string) => gameByFlag(flag)?.panel.isOpen ?? false;
const hereSpot = (npc: string | null): Spot => ({ map: map.id, at: [player.x, player.y], npc });

/** A game whose start flag is raised but whose panel is not yet on screen,
 * and which the player has not set aside. */
function pendingGame(): GameEntry | null {
  // While a replay is on, only a game already won can be what is waiting: a
  // story game armed but never played once opened in replay dress and
  // skipped its own first-time narration.
  const replaying = state.has('replay.mode');
  return gameByFlag(
    armed.pending(
      (f) =>
        state.has(f) &&
        (GAME_MAPS[f]?.has(map.id) ?? true) &&
        (!replaying || !DONE_FLAG.has(f) || state.has(DONE_FLAG.get(f)!)),
      panelOpen,
    ),
  );
}

/** Each replayable game's start flag, and the flag its first win sets. */
const DONE_FLAG = new Map(REPLAY_GAMES.map((g) => [g.flag, g.doneFlag]));

/**
 * A replay closed by a reload: load() drops replay.mode, but the start flag
 * it raised stayed, and came back as a phantom story run (the chip saying
 * the game was waiting, the first-time card, the first-time narration, and
 * at the loom Carmen's wichuna errand all over again). A start flag whose
 * game is already won is put down here, after every load.
 */
function dropOrphanedReplays() {
  for (const [start, done] of DONE_FLAG) {
    // Quietly: this runs at boot over the title, where a save would claim
    // the journal from a window that is only looking at the cover (another
    // window playing it then stopped saving) before any warning is wired.
    // The next real save carries it.
    if (state.has(start) && state.has(done) && !panelOpen(start)) state.unmarkQuietly([start]);
  }
  // A story game armed when the journal was closed was set aside by the
  // closing: it waits with its host, and comes back with its card.
  for (const g of GAMES) {
    if (state.has(g.flag) && !panelOpen(g.flag) && !state.has('replay.mode')) state.markQuietly([asideFlag(g.flag)]);
  }
}
dropOrphanedReplays();

/**
 * A journal that set an omiyage on the ofrenda before the altar remembered
 * whose it took has only the shared flag. Which one went is not written
 * anywhere, so every omiyage still held is read as the one the altar took,
 * as the Return used to read it; otherwise it offered to hand over a gift
 * the altar already had.
 */
function settleOldOmiyage() {
  const whose = ['petro', 'pilar', 'aurelio'];
  if (!state.has('c9.of.omiyage') || whose.some((w) => state.has(`c9.of.omiyage.${w}`))) return;
  state.markQuietly(whose.filter((w) => state.has(`omiyage.${w}`)).map((w) => `c9.of.omiyage.${w}`));
}
settleOldOmiyage();

/** Open air near where a card was set aside: that card, forgiven. */
function declinedNearHere(): GameEntry | null {
  return gameByFlag(armed.nearHere(map.id, player.x, player.y, (f) => state.has(f)));
}

/** Talking to whoever offered a declined card lets it come back after. */
function forgiveDeclinesBy(npc: string) {
  armed.forgiveBy(npc);
}

/** Open a panel and route its completion: story narration, or replay joy. */
function openPanel(g: GameEntry) {
  player.frozen = true;
  // Every open is a fresh run, "Start over" included: advice filed by a run
  // the player already put behind them must not cost this one its star.
  freshRun(g.def.flag);
  RUN.who = state.playerName;
  if (state.has(asideFlag(g.def.flag))) state.clearFlag(asideFlag(g.def.flag));
  readyBeat();
  finishedChrome = null;
  holdGameMoment(g);
  g.panel.open(() => {
    player.frozen = false;
    dropGameMoment();
    const wasHard = RUN.hard;
    RUN.hard = false;
    const verdict = verdictFor(g.def.flag, state.has('replay.mode'), wasHard);
    if (verdict === 'story') {
      startNarration(g.def.doneNode);
      return;
    }
    // A return visit: no narration to repeat, just the doing of the thing.
    state.clearFlag('replay.mode');
    state.clearFlag(g.def.flag);
    if (verdict === 'short') {
      // The hard telling filed advice, so the run was not clean: the panel
      // already told that story in its own voice. Out here, the card comes
      // straight back holding the coach's line, cursor on the rematch.
      state.set('replay.mode');
      state.set(g.def.flag);
      showHowto(g);
      howtoSel = howtoOpts.indexOf(HARD_OPT);
      if (howtoSel < 0) howtoSel = 0;
      howtoGraceUntil = performance.now() + HOWTO_GRACE_MS;
      renderHowto();
      return;
    }
    if (verdict === 'star') {
      // Nothing for the coach to say: the hard telling, done properly.
      // The shelf remembers with a small star.
      state.set(`hard.${g.def.flag}`);
      toasts.show('The hard telling, done properly. ✶');
      // The last star of the whole journey earns one more line; the
      // toasts queue, so it follows the first at its own pace.
      if (everyStar(games.map((x) => x.def), (f) => state.has(f)) && !state.has('hard.all')) {
        state.set('hard.all');
        toasts.show('Every telling, done properly. Nani closes the journal and pretends she never worried.');
      }
    } else {
      toasts.show('Just for the joy of it.');
    }
    audio.chime();
    const [px, py] = player.renderPos();
    renderer.burst(px + TILE / 2, py + 2, 'sparkle', ['#f2e6d0', '#d9a441']);
  });
}

/** A raised game's way in: its how-to card, or straight in when it has none to show. */
function offerGame(g: GameEntry) {
  if (g.def.cardless) {
    RUN.hard = false;
    openPanel(g);
  }
  else showHowto(g);
}

function renderHowto() {
  const g = howtoFor;
  if (!g) return;
  // The card's lines were worded when their chapter loaded, before anyone
  // had touched a pad: a pad in hand rewords them as the card is drawn.
  const padHand = lastDevice() === 'pad';
  const lines = (g.def.howTo ?? [])
    .map((l) => (padHand ? padWords(l) : l))
    .map((l) => `<div class="ht-line">${l}</div>`)
    .join('');
  const replaying = state.has('replay.mode');
  const hardOffered = howtoOpts.includes(HARD_OPT);
  const hardDone = state.has(`hard.${g.def.flag}`);
  // The body scrolls when the glass is short; the foot never does, so the
  // hint and the "more below" pill sit under the text, never over it. A
  // cursor move re-renders, and must leave the body where the player had
  // scrolled it: it once snapped to the top, hiding the row just chosen.
  const scrolled = howtoEl.querySelector<HTMLElement>('.ht-body')?.scrollTop ?? 0;
  howtoEl.innerHTML = `
    <div class="ht-card">
      <div class="ht-body">
      <div class="ht-main">
      <div class="ht-kicker">hands, not homework</div>
      <div class="ht-title">${g.def.title ?? 'Something to try'}</div>
      ${replaying ? '<div class="ht-replay">Again, for the joy of it.</div>' : ''}
      ${howtoCoach ? `<div class="ht-coach">${howtoCoach}</div>` : ''}
      ${lines ? `<div class="ht-lines">${lines}</div>` : ''}
      </div>
      <div class="ht-side">
      ${hardOffered && g.def.hardHow ? `<div class="ht-hard">${padHand ? padWords(g.def.hardHow) : g.def.hardHow}</div>` : ''}
      <div class="ht-opts">
        ${howtoOpts
          .map((t, i) => `<div class="ht-opt${i === howtoSel ? ' sel' : ''}" data-ht="${i}">${i === howtoSel ? '&#9656;&nbsp;' : ''}${t}${t === HARD_OPT && hardDone ? '&nbsp;&#10038;' : ''}</div>`)
          .join('')}
      </div>
      </div>
      </div>
      <div class="ht-foot">
        <div class="ht-more" aria-hidden="true">more below &#9662;</div>
        <div class="ht-keys">${howtoRef ? keysOrTaps('Space or Esc, back to it', 'tap to go back to it') : keysOrTaps('Space to begin &middot; Esc, not yet', 'tap a line to choose')}</div>
      </div>
    </div>`;
  const body = howtoEl.querySelector<HTMLElement>('.ht-body');
  if (body) body.scrollTop = scrolled;
  watchScrollCue(body, howtoEl.querySelector<HTMLElement>('.ht-more'));
}

function showHowto(g: GameEntry, ref = false) {
  howtoFor = g;
  howtoSel = 0;
  howtoRef = ref;
  // Drawn once here, not in renderHowto: takeCoach consumes on read, and
  // the render re-runs on every cursor move.
  howtoCoach = ref ? null : takeCoach(g.def.flag);
  // The hard telling is a return visit's offer only: the first, story-side
  // meeting with any game stays gentle.
  howtoOpts = ref
    ? ['Back to it']
    : state.has('replay.mode') && g.def.hardHow
      ? ['Begin', HARD_OPT, 'Not yet']
      : ['Begin', 'Not yet'];
  player.frozen = true;
  howtoEl.hidden = false;
  howtoEl.innerHTML = ''; // a new card starts at its top
  renderHowto();
  audio.pageFlip();
  if (!ref) holdGameMoment(g);
}

/**
 * A story game's card or panel is the moment on the table, written into the
 * journal the way a talk is (state.talk), so a journal put down mid-adobo
 * opens on Continue with its card offered again, where the hands left it,
 * instead of the chip and a walk back to ask (r3 fresh: the loom, the adobo
 * and the tawa). A replay is only ever for the joy of it: none is kept.
 */
function holdGameMoment(g: GameEntry) {
  if (state.has('replay.mode')) return;
  state.talk = { node: g.def.flag, who: howtoOfferedBy, kind: 'game' };
  state.save();
}

/** The game moment is over: played, stepped away from, or put off. */
function dropGameMoment() {
  if (state.talk?.kind !== 'game') return;
  state.talk = null;
  state.save();
}

/** A story game offered for the first time, with no advice waiting for it. */
function firstMeeting(g: GameEntry): boolean {
  return !state.has('replay.mode') && !state.has(asideFlag(g.def.flag)) && !owed(g.def.flag);
}

/** Close the card: into the panel, or back to the world with the flag kept. */
function closeHowto(pick: string | null) {
  const g = howtoFor;
  howtoEl.hidden = true;
  howtoFor = null;
  howtoCoach = null;
  if (!g) return;
  if (howtoRef) {
    // Read over the running panel; the panel was only waiting.
    howtoRef = false;
    return;
  }
  if (pick === 'Begin' || pick === HARD_OPT) {
    RUN.hard = pick === HARD_OPT;
    openPanel(g);
  } else if (state.has('replay.mode')) {
    // Declining a replay offer ends it, the same way stepping away does: a
    // lingering replay.mode would make the next first-time completion skip
    // its own narration. The shelf and the villagers will offer again.
    state.clearFlag('replay.mode');
    state.clearFlag(g.def.flag);
    player.frozen = false;
  } else {
    player.frozen = false; // the story's start flag stays; the offer keeps
    // ...but it waits where it was made, instead of following the player.
    armed.setAside(g.def.flag, hereSpot(howtoOfferedBy));
    dropGameMoment();
    state.set(asideFlag(g.def.flag));
  }
}

function renderStrip() {
  stripEl.innerHTML = `
    <div class="ht-strip-card">
      ${STRIP_OPTS.map(
        (t, i) => `<div class="ht-row${i === stripSel ? ' sel' : ''}" data-ht="${i}">${i === stripSel ? '&#9656;&nbsp;' : ''}${t}</div>`,
      ).join('')}
    </div>`;
}

function showStrip(g: GameEntry) {
  stripFor = g;
  stripSel = 1; // "Keep at it" is the default: Esc twice changes nothing
  stripEl.hidden = false;
  RUN.held = true; // this frame, not the next tick: the loom reads it on a tap
  renderStrip();
}

function closeStrip() {
  stripEl.hidden = true;
  stripFor = null;
  RUN.held = false;
}

function stripActivate() {
  const g = stripFor;
  const pick = STRIP_OPTS[stripSel];
  closeStrip();
  if (!g) return;
  if (pick === 'Start over') {
    // Every panel's open() resets its state; same completion, fresh hands.
    openPanel(g);
  } else if (pick === 'Step away') {
    g.root.hidden = true;
    player.frozen = false;
    dropGameMoment();
    // A walked-away hard run must not haunt the next open. ("Start over"
    // keeps it: the panel's open() reads RUN.hard again, same telling.)
    RUN.hard = false;
    if (state.has('replay.mode')) {
      // A replay stepped away from is simply over: nothing in the story
      // needs the offer kept, and a lingering replay.mode would make the
      // next first-time completion skip its own narration.
      state.clearFlag('replay.mode');
      state.clearFlag(g.def.flag);
    } else {
      // Unfinished is allowed. The start flag stays set, and the card waits
      // here, exactly as "Not yet" does: back at this spot, or after its own
      // villager speaks again. (It used to pop after the next conversation
      // with anyone, and a journey taken in that conversation was lost.)
      armed.setAside(g.def.flag, hereSpot(howtoOfferedBy));
      state.set(asideFlag(g.def.flag));
    }
  }
  // "Keep at it": the panel is still there, exactly as it was.
}

/** A refresh was held back while a card or panel was up; run it once they go. */
let chipStale = false;

/** The HUD chip always shows the most pressing open thread, shortened. */
function refreshTaskChip() {
  // Nothing new is asked of anyone while the dark after the book is held.
  if (curtainT !== null) {
    errandEl.hidden = true;
    return;
  }
  // The chip holds still while an activity's card or panel is on screen: the
  // start flag retires the task that asked for it, and the chip used to jump
  // to the next errand while the watia's how-to card was still open. It used
  // to hold for as long as ANY start flag stayed up, and an armed card the
  // player had stepped away from (or one left behind in an earlier village)
  // froze the chip for chapters: Kerala's errand in Delhi, the red awning at
  // Busan's goodbye, the chicheria while Carmen's loom waited after Continue.
  if (chipHolds({ talk: textbox.isOpen, card: uiCardOpen(), panel: anyGameOpen(), showing: !!errandEl.textContent && !errandEl.hidden })) {
    chipStale = true;
    return;
  }
  chipStale = false;
  const top = journalUI.activeTasks()[0];
  // The chip shows whole thoughts; CSS clamps politely at two lines. It kept
  // hiding outright once story.end was set, which orphaned the epilogue task
  // (the traveler's mail): post-end the chip stays as long as any task does,
  // and only an empty task list retires it.
  if (top) {
    // Folded, it leads with the ask when the ask would fall past the fold.
    errandEl.textContent = '';
    const whole = document.createElement('span');
    whole.className = 'errand-whole';
    whole.textContent = top;
    errandEl.appendChild(whole);
    const ask = foldedAsk(top);
    if (ask) {
      const fold = document.createElement('span');
      fold.className = 'errand-fold';
      fold.textContent = ask;
      errandEl.appendChild(fold);
    }
    errandEl.classList.toggle('asks', !!ask);
    chipFold.note(top);
    // Until the first time the player ever asks the band themselves, the
    // chip carries one quiet reminder that Carmen's lesson is a key. The
    // first manual N sets thread.used and retires this line for good.
    const nudged = state.has('keepsake.band') && !state.has('thread.used');
    errandEl.classList.toggle('nudged', nudged);
    if (nudged) {
      const nudge = document.createElement('span');
      nudge.className = 'errand-nudge';
      nudge.textContent = keysOrTaps('press N when the way is lost', 'tap \u2933 when the way is lost');
      errandEl.appendChild(nudge);
    }
    errandEl.hidden = false;
  } else {
    errandEl.hidden = true;
  }
}

/**
 * The HUD steps aside for a face. The chip, the nameplate and the whispers
 * sit at the top of the frame, and the person just north of the player
 * stands exactly there: on a phone lying down the chip covered Don
 * Aurelio's face on the very first frame. Whoever is near enough to talk
 * to has their head measured against the plate and the whispers, which go
 * faint (`over-face`). The chip holds its one place, always: it used to
 * jump to the foot of the frame and back, and a box that moves reads as a
 * new message. It goes faint instead (`aside`) over anyone's body, and over
 * the very landmark its own errand names, so the red flag it sends you to
 * is never hidden behind it; a hover or a tap brings it back to full.
 * Measured a few times a second.
 */
const FACE_HUD_MS = 120;
let faceHudAt = 0;
function faceClearHud(quiet: boolean) {
  const now = performance.now();
  if (now - faceHudAt < FACE_HUD_MS) return;
  faceHudAt = now;
  const toastsEl = $('toasts');
  if (quiet || mode !== 'play') {
    for (const el of [plateEl, toastsEl]) el.classList.remove('over-face');
    errandEl.classList.remove('aside');
    return;
  }
  const s = viewScale();
  const [px, py] = player.occupies();
  type Box = [number, number, number, number];
  const heads: Box[] = [];
  // The chip is a standing card, not a passing whisper: it makes way for
  // anyone it would cover, head to feet, near the player or not (Carmen at
  // her loom sat under it, eleven tiles off), and for the player too when a
  // map edge pins them into the corner.
  const bodies: Box[] = [];
  const body = (rx: number, ry: number) => {
    const [l, t] = worldToScreen(rx + 1, ry - 15);
    bodies.push([l, t, l + (TILE - 2) * s, t + (TILE + 15) * s]);
  };
  {
    const [rx, ry] = player.renderPos();
    body(rx, ry);
  }
  for (const v of villagersHere()) {
    const [rx, ry] = v.actor.renderPos();
    body(rx, ry);
    const [ox, oy] = v.actor.occupies();
    if (Math.abs(ox - px) + Math.abs(oy - py) > 6) continue;
    // The head and hat: the top of a two-tile figure, crown to chin.
    const [l, t] = worldToScreen(rx + 2, ry - 14);
    heads.push([l, t, l + (TILE - 4) * s, t + 16 * s]);
  }
  // Where the errand points, and the ground around it its sentence would
  // name (the house with the red flag beside Rosa): a few tiles each side,
  // and up the height of a roof.
  const marks: Box[] = [];
  const top = journalUI.activeTaskDefs()[0];
  if (top) {
    const at = atFor(top, state);
    let cell: [number, number] | null = at && at[0] === map.id ? [at[1], at[2]] : null;
    if (!cell) {
      const lead = taskLead();
      const v = lead ? villagersHere().find((n) => n.def.id === lead) : undefined;
      if (v) cell = v.actor.occupies();
    }
    if (cell) {
      const [l, t] = worldToScreen((cell[0] - 2) * TILE, (cell[1] - 4) * TILE);
      marks.push([l, t, l + 5 * TILE * s, t + 6 * TILE * s]);
    }
  }
  const over = (boxes: Box[], r: DOMRect) =>
    r.width > 0 && boxes.some(([l, t, rr, b]) => r.left < rr && r.right > l && r.top < b && r.bottom > t);
  // A body counts when a real piece of it is under the chip, not a pair of
  // feet peeking in at the frame's top edge.
  const BITE = 12;
  const hits = (r: DOMRect) =>
    r.width > 0 &&
    bodies.some(
      ([l, t, rr, b]) => Math.min(r.right, rr) - Math.max(r.left, l) >= BITE && Math.min(r.bottom, b) - Math.max(r.top, t) >= BITE,
    );
  for (const el of [plateEl, toastsEl]) el.classList.toggle('over-face', over(heads, el.getBoundingClientRect()));
  const chip = errandEl.getBoundingClientRect();
  errandEl.classList.toggle('aside', hits(chip) || over(marks, chip));
  // The stick's first lesson is ink on the ground: it fades off anyone under it.
  const hint = vpad.querySelector('.vp-hint');
  if (hint) hint.classList.toggle('over-face', hits(hint.getBoundingClientRect()));
}

/** Journal announcements: the pen and the margin-note spark. */
const PAGE_TOAST = /^[✎✦]/;
/** Once the last page is being written, the journal is the moment, not a toast. */
function journalClosing(): boolean {
  return state.has('c10.lamp') || state.has('story.end');
}

state.on('journal', (id) => {
  const entry = JOURNAL_BY_ID.get(id);
  // A word's page is titled with the word, and a short one ("Pe") read as a
  // toast cut off mid-name; the word goes in quotes and says it is a word.
  const title = entry?.title ?? id;
  const named = entry?.tab === 'words' ? `the word \u201c${title}\u201d` : title;
  // Learned mid-talk, a word or a dish lifts out of the words instead
  // (ui/yes.ts), and brings its own chime and spark.
  // A papa held up overhead is already the dish's moment: its page does not
  // also lift out of the words (the first dig stacked papa, plate and box).
  if (journalClosing() || !textbox.isOpen || papaPop.holding || !yes.takesPage(id)) {
    if (!journalClosing()) toasts.show(`✎ a page fills: ${named}`);
    audio.chime();
    const [px, py] = player.renderPos();
    renderer.burst(px + TILE / 2, py + 2, 'sparkle', ['#f2e6d0', '#d9a441']);
  }
  if (!state.has('hint.journal')) {
    state.set('hint.journal');
    toasts.show(keysOrTaps('press J to open the journal', 'tap \u270E to open the journal'));
  }
  // Did this page complete a rhyme? Then Nani noticed it first, in 1974.
  const rhymed = JOURNAL.some(
    (e) =>
      e.rhyme &&
      state.hasPage(e.id) &&
      state.hasPage(e.rhyme.with) &&
      (e.id === id || e.rhyme.with === id),
  );
  if (rhymed && !journalClosing()) toasts.show('✦ a margin note of Nani’s has become legible');
  const more = littleMoreWord(id);
  if (more && !journalClosing()) toasts.show(`a name for the little more: ${more}`);
});

/** Mail raised by a `letter:` effect opens once the conversation ends. The
 * read flag waits for the player to close the page: set any earlier, a
 * reload in between lost the letter forever with no re-read path. */
let pendingLetter: string | null = null;
let openLetterId: string | null = null;
state.on('letter', (id) => {
  pendingLetter = id;
});
// When saving stops working (full storage, private browsing), the player
// hears about it once instead of losing every session from there on.
// A warning a toast cannot carry: the toast queue holds through dialogue and
// then shows for 2.4s, and a player who missed it played on for hours in a
// window that saved nothing. This one stays, over everything, until the
// journal under it changes or saving works again.
const saveWarnEl = document.createElement('div');
saveWarnEl.setAttribute('role', 'alert');
saveWarnEl.hidden = true;
Object.assign(saveWarnEl.style, {
  position: 'absolute',
  top: 'max(8px, env(safe-area-inset-top))',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: '90',
  maxWidth: 'min(92%, 560px)',
  padding: '8px 14px',
  background: 'var(--paper, #f4ead6)',
  color: 'var(--ink, #2b2118)',
  border: '1px solid #a0522d',
  borderRadius: '6px',
  boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
  font: '15px/1.4 Literata, Georgia, serif',
  textAlign: 'center',
  pointerEvents: 'none',
});
$('frame').appendChild(saveWarnEl);
function showSaveWarning(text: string) {
  saveWarnEl.textContent = text;
  saveWarnEl.hidden = false;
}
function clearSaveWarning() {
  saveWarnEl.hidden = true;
}
state.onPersistenceLost = () => {
  showSaveWarning('⚠ this browser is not keeping the journal: what happens from here will not be remembered');
};
state.onSuperseded = () => {
  showSaveWarning('⚠ this journal is open in another window, which keeps it now; this one has stopped saving. Reload to pick up from there');
};
state.on('changed', () => {
  if (!saveWarnEl.hidden && !state.persistenceLost && !state.superseded) clearSaveWarning();
});
// Bound mid-walk loss: the save also fires when the tab hides or closes,
// and every 30 seconds of play, not only on story beats.
// Only while playing: a fresh visitor idling at the title has no journey
// yet, and saving there wrote an empty journal whose Continue skipped the
// flyleaf and Nani's letter for every player who closed the tab early.
window.addEventListener('pagehide', () => {
  if (mode === 'play') state.save();
});
document.addEventListener('visibilitychange', () => {
  const hidden = document.visibilityState === 'hidden';
  audio.setHidden(hidden);
  if (hidden && mode === 'play') state.save();
});
setInterval(() => {
  if (mode === 'play') state.save();
}, 30000);

state.on('changed', () => {
  // The journal is full: anything still waiting to announce a page (held
  // behind the last page's hush) would arrive after the book has closed.
  if (journalClosing() && toasts.pending) toasts.drop((t) => PAGE_TOAST.test(t));
  applyDressings();
  // The east gate is a pure function of story.complete, so it opens on the
  // flag itself, not only on the ceremony that usually sets it. Idempotent
  // (keyed trigger map, object override), so re-applying costs nothing.
  applyGateState();
  // Tasks are flag gated, so any change to the world can retire the top one.
  // Refreshing only on errands left the chip advising work already finished.
  refreshTaskChip();
});
state.on('errand', (id) => {
  refreshTaskChip();
  toasts.show(id ? '✉ you are carrying something for someone' : '✉ delivered');
});
refreshTaskChip();

let plateTimers: number[] = [];
/**
 * The plate shares the toasts' hush: while a story surface quiets the HUD,
 * a plate waits (or, caught mid-show, goes back to wait) and plays whole
 * once the HUD returns. "CHAPTER SEVEN · COMPLETE" once faded in and out
 * entirely behind the ceremony that followed it.
 */
let plateHeld = false;
let plateWaiting: { text: string; holdMs: number } | null = null;
let plateLive: { text: string; holdMs: number } | null = null;
// The plate no longer steps around the chip: the chip waits out the
// plate's showing in CSS (#plate.show ~ #errand), so the name always reads
// at its own home, first and clear.

function showPlate(text: string, holdMs = 4200) {
  for (const t of plateTimers) clearTimeout(t);
  plateTimers = [];
  plateEl.classList.remove('show');
  if (plateHeld) {
    plateWaiting = { text, holdMs };
    plateLive = null;
    return;
  }
  plateEl.textContent = text;
  plateLive = { text, holdMs };
  plateTimers = [
    window.setTimeout(() => plateEl.classList.add('show'), 350),
    window.setTimeout(() => {
      plateEl.classList.remove('show');
      plateLive = null;
    }, holdMs),
  ];
}
function holdPlate(held: boolean) {
  if (held === plateHeld) return;
  plateHeld = held;
  if (held) {
    if (plateLive) showPlate(plateLive.text, plateLive.holdMs);
  } else if (plateWaiting) {
    const w = plateWaiting;
    plateWaiting = null;
    showPlate(w.text, w.holdMs);
  }
}
/** A journal switch drops a waiting plate with the rest of the old news. */
function dropPlate() {
  for (const t of plateTimers) clearTimeout(t);
  plateTimers = [];
  plateWaiting = null;
  plateLive = null;
  plateEl.classList.remove('show');
}

// ---------------------------------------------------------------- villagers

type Villager = Omit<Sprite, 'sheet'> & {
  /** Drawn from the wardrobe at the current fade; never assigned. */
  readonly sheet: HTMLCanvasElement;
  def: NpcDef;
  readonly portrait: HTMLCanvasElement | null;
  think: number;
  want: Dir | null;
  // -- village rhythm (all derived at boot; see the section below) --
  /** Claimed resting spot beside a bench-like object, and which way to face. */
  seat: { at: [number, number]; dir: Dir } | null;
  /** Nearest lamp/fire cell near home; night owls drift into its light. */
  glow: [number, number] | null;
  /** Keepers never fade at night: story-gated folk, companions, two anchors per map. */
  keeper: boolean;
  seated: boolean;
  /** A posted villager who stepped aside to talk walks back here after. */
  postBack: { at: [number, number]; dir: Dir } | null;
  /** 1 fully present, 0 gone for the night. Eased at FADE_SPEED per second. */
  fade: number;
  /** Per-villager timing jitter so nobody moves in lockstep. Timing only. */
  jitter: number;
  /** Sheet, face and night fade, each baked on first need (art/wardrobe.ts). */
  wardrobe: Wardrobe;
  /** The scene's costume this villager is wearing (see `dress`), if any. */
  costume?: string;
};

const villagers: Villager[] = NPCS.map((def) => {
  // Nobody's art is baked here: a sheet when they are first drawn, a face
  // when they first speak. All 122 at boot held 175 MB of canvas.
  const wardrobe = new Wardrobe(() => lookFor(def.id, def.look), def.sprite);
  const v: Villager = {
    def,
    actor: new Actor(def.pos[0], def.pos[1], def.sits ?? 'down'),
    get sheet() {
      return wardrobe.at(v.fade);
    },
    rig: (def.sprite ? 'animal' : 'human') as 'animal' | 'human',
    species: def.sprite, greetId: def.id, // renderer idle life: tail wags, chews, greeting nods
    get portrait() {
      return wardrobe.portrait;
    },
    think: Math.random() * 2,
    want: null,
    seat: def.sits ? { at: [def.pos[0], def.pos[1]] as [number, number], dir: def.sits } : null,
    glow: null,
    keeper: true,
    seated: !!def.sits,
    postBack: null,
    fade: 1,
    jitter: Math.random(),
    wardrobe,
  };
  return v;
});

// Diners and other permanent sitters start, and stay, seated.
for (const v of villagers) if (v.def.sits) v.actor.pose = 'sit';

const dog = villagers.find((v) => v.def.id === 'allqu');
/**
 * People talked to since the player came onto this map. The dog answers a
 * press only when nobody else is there to, or when that somebody has
 * already had their say this visit: in Delhi three presses at Bantu went
 * "You pet the dog. The tail concurs." Only the first one was funny.
 */
const talkedHere = new Set<string>();

const paca = villagers.find((v) => v.def.id === 'paca');

// ---------------------------------------------------------------- village rhythm
//
// The day has hours now, and villages keep them. At golden hour, villagers
// whose patch of the world holds a bench drift over and settle; deep night
// sends the non-essential home (a soft fade where they stand); whoever stays
// up gravitates toward the nearest lamp. Everything here is derived from the
// maps and the NPC roster at boot; no chapter data knows about any of it.

/** nightLevel where sitters head for their seat (golden hour). */
const SIT_NK = 0.25;
/** nightLevel where non-essential villagers turn in for the night. */
const FADE_NK = 0.75;
/** Fade rate in alpha per second: a two-second goodnight. */
const FADE_SPEED = 0.5;

/** Deterministic 0..1 per npc id: decides WHO does what, never when. */
function idHash(id: string, salt: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return cellHash(h & 0xffff, (h >>> 16) & 0xffff, salt);
}

/** Per-villager phase edges, jittered a touch so nobody moves in lockstep. */
const sitAt = (v: Villager) => SIT_NK + v.jitter * 0.08;
const fadeAt = (v: Villager) => FADE_NK - v.jitter * 0.04;

// Seats, lamps, and keepers, found once at boot.
{
  // Bodies that stand in one place for good, as "map:x,y".
  const posted = new Set<string>(
    villagers.filter((v) => v.def.range === 0 && v !== dog).map((v) => `${v.def.map}:${v.def.pos[0]},${v.def.pos[1]}`),
  );
  for (const v of villagers) {
    const tm = maps[v.def.map];
    if (!tm || sceneFor(v.def.map) === 'interior') continue;
    const [hx, hy] = v.def.pos;
    // Nearest lamp or fire within reach of home; the light they gather to.
    let bestGlow: [number, number] | null = null;
    let bestD = 10;
    for (const [gx, gy] of fireCells[v.def.map] ?? []) {
      const d = Math.max(Math.abs(gx - hx), Math.abs(gy - hy));
      if (d < bestD) {
        bestD = d;
        bestGlow = [gx, gy];
      }
    }
    v.glow = bestGlow;
  }
  // Every bench-like object recruits its evening sitter (engine/perch.ts),
  // onto a cell with no prop drawn over the figure.
  const perches = claimPerches(
    maps,
    villagers.map((v) => ({ id: v.def.id, map: v.def.map, pos: v.def.pos, range: v.def.range, sprite: v.def.sprite })),
    {
      sitKinds: sitKindsOn,
      skip: (mid) => sceneFor(mid) === 'interior',
      posted,
      clean: (mid, x, y) => {
        const tm = maps[mid];
        return !!tm && !renderer.coversBody(tm, x, y);
      },
    },
  );
  for (const v of villagers) {
    const p = perches.get(v.def.id);
    if (p) v.seat = p;
  }
  // Keepers: anyone story-gated (`when`), the companions, and at least two
  // always-present anchors per map (lowest hash wins) so no square ever dies.
  const byMap = new Map<string, Villager[]>();
  for (const v of villagers) {
    const list = byMap.get(v.def.map) ?? [];
    list.push(v);
    byMap.set(v.def.map, list);
  }
  for (const here of byMap.values()) {
    const kept = new Set(here.filter((v) => v.def.when !== undefined || v === dog || v === paca));
    // Two always-present PEOPLE stay per map; companions don't count for this.
    let anchors = here.filter((v) => kept.has(v) && v.def.when === undefined && !v.def.sprite).length;
    const rest = here
      .filter((v) => !kept.has(v) && v.def.when === undefined && !v.def.sprite)
      .sort((a, b) => idHash(a.def.id, 3) - idHash(b.def.id, 3));
    for (const v of rest) {
      if (anchors >= 2) break;
      kept.add(v);
      anchors++;
    }
    for (const v of here) v.keeper = kept.has(v);
  }
}

/**
 * Villagers an active errand or carried thing currently points at: anyone
 * whose dialogue would react to a held errand/carry flag stays up however
 * late it gets, so the night never strands an open thread.
 */
let erranded = new Set<Villager>();
/**
 * Someone still has something particular to say when the first entry arm that
 * passes is not their unconditional fallback: an unmet greeting, a reunion, a
 * held errand. Those people are an open thread and the night may not take
 * them, however late it gets, because the journal is probably naming them.
 */
function openThread(v: Villager): boolean {
  const arms = v.def.entry;
  const last = arms[arms.length - 1];
  const hit = arms.find((e) => state.check(e.when));
  return !!hit && hit !== last;
}
function refreshErranded() {
  erranded = new Set(
    villagers.filter(
      (v) =>
        openThread(v) ||
        v.def.entry.some((e) =>
          e.when?.has?.some((f) => (f.startsWith('errand.') || f.startsWith('carry.')) && state.has(f)),
        ),
    ),
  );
}
refreshErranded();
state.on('changed', refreshErranded);

/**
 * The faded sheet is painted when the villager is drawn, so only people on
 * screen fade one; once the fade comes to rest at full or at nothing, its
 * 1.4 MB copy is handed back.
 */
function applyFade(v: Villager) {
  if (v.fade <= 0 || v.fade >= 1) v.wardrobe.settle();
}

/** One greedy step toward a cell, preferring the longer axis; null when stuck. */
function stepToward(
  a: Actor,
  tx: number,
  ty: number,
  blocked: (x: number, y: number) => boolean,
): Dir | null {
  const [ax, ay] = a.occupies();
  const dx = tx - ax;
  const dy = ty - ay;
  if (dx === 0 && dy === 0) return null;
  const h: Dir | null = dx > 0 ? 'right' : dx < 0 ? 'left' : null;
  const vd: Dir | null = dy > 0 ? 'down' : dy < 0 ? 'up' : null;
  const order = Math.abs(dx) >= Math.abs(dy) ? [h, vd] : [vd, h];
  for (const d of order) {
    if (!d) continue;
    const [nx, ny] = stepFrom(ax, ay, d);
    if (!blocked(nx, ny)) return d;
  }
  return null;
}

/**
 * The world-clock side of the rhythm, run for EVERY villager every frame:
 * fades ease toward their target, and villagers on other maps simply snap to
 * where the hour would have them, so arriving at night finds a night village.
 * Nobody the player is engaged with (dialogue, click-to-walk) ever fades.
 */
function updateRhythm(dt: number) {
  const nk = nightLevel(dayT);
  for (const v of villagers) {
    if (sceneFor(v.def.map) === 'interior') continue;
    // A scheduled custom owns some villagers at some hours; while it does,
    // neither the fade nor the bench-snap may reach across the map at them.
    if (stationControls(v)) continue;
    const engaged = v === talkingTo || autoGoal?.npc === v;
    // Nobody a scene has placed goes home for the night in the middle of it.
    const gone = !v.keeper && !engaged && !erranded.has(v) && !stagedControls(v) && nk > fadeAt(v);
    const target = gone ? 0 : 1;
    if (v.fade !== target) {
      v.fade = target > v.fade ? Math.min(target, v.fade + dt * FADE_SPEED) : Math.max(target, v.fade - dt * FADE_SPEED);
      applyFade(v);
    }
    const duskish = nk >= sitAt(v) && nk < fadeAt(v);
    // A scene that has placed someone keeps them there, bench or no bench.
    if (v.def.map !== map.id && !v.actor.frozen && !stagedControls(v)) {
      // Unobserved villagers teleport through their evening.
      if (v.seat && duskish && !v.seated) {
        v.actor.placeAt(v.seat.at[0], v.seat.at[1], v.seat.dir);
        v.actor.pose = 'sit';
        v.seated = true;
      } else if (v.seated && !duskish && !v.def.sits) {
        v.actor.pose = 'none';
        v.seated = false;
      }
    }
  }
}

// ---------------------------------------------------------------- customs on schedule
//
// Some customs are not conversations: they are things a village visibly DOES
// at an hour, together. A chapter declares STATIONS (cells on a map, a band
// of the evening, who takes part) and the engine derives the rest at boot,
// in the same idiom as the golden-hour benches above. A 'gather' files in
// through the real door and sits out the window (the langar's pangat rows);
// a 'round' walks its cells in order, tending each in turn (the lamplighter
// and her chochin). Sitting through one is how its page is learned; nobody
// says a word, because the custom is the sentence.

/** One stop: where a body stands or sits, facing `dir`; `lamp` names the
 * glow cell this stop tends (rounds only). */
export type StationCell = { at: [number, number]; dir: Dir; lamp?: [number, number] };

export type StationDef = {
  id: string;
  /** The map the custom happens on. */
  map: string;
  /** 'gather': every actor claims one cell and sits through the window.
   *  'round': one actor visits the cells in order, tending each. */
  mode: 'gather' | 'round';
  /** nightLevel band [begin, end) that the custom keeps. */
  window: [number, number];
  /** Story gate: the custom keeps its hours only once this holds. */
  when?: Cond;
  cells: StationCell[];
  /** Roster ids, wherever they live; the doors between their maps and the
   * station's are found from the map data at boot. */
  actors: string[];
  /** Event node applied, wordlessly, when the player sits through the
   * custom's heart on its map. `flag` keeps it exactly-once. */
  grant?: { node: string; flag: string; /** gather: bodies seated first */ min?: number };
};

type Berth = {
  v: Villager;
  cell: StationCell;
  home: { map: string; pos: [number, number] };
  /** Small personal delay at each turn of the hour; nobody moves in lockstep. */
  wait: number;
  /** Live BFS path being walked, replanned when someone steps into it. */
  path: [number, number][];
};

type StationRt = {
  def: StationDef;
  berths: Berth[];
  /** Doorway on each home map that leads to the station map. */
  doorOut: Map<string, [number, number]>;
  /** Doorway on the station map that leads back to each home map. */
  doorIn: Map<string, [number, number]>;
  wasOn: boolean;
  round: { idx: number; pauseT: number; done: boolean };
};

const stationsRt: StationRt[] = [...DELHI_STATIONS, ...SHIONOURA_STATIONS].map((def) => {
  const berths: Berth[] = [];
  def.actors.forEach((id, i) => {
    const v = villagers.find((x) => x.def.id === id);
    const cell = def.cells[Math.min(i, def.cells.length - 1)];
    if (v && cell) {
      berths.push({ v, cell, home: { map: v.def.map, pos: [v.def.pos[0], v.def.pos[1]] }, wait: 0, path: [] });
    }
  });
  const doorOut = new Map<string, [number, number]>();
  const doorIn = new Map<string, [number, number]>();
  for (const b of berths) {
    const out = (REGION_MAPS[b.home.map]?.triggers ?? []).find((t) => t.type === 'door' && t.to === def.map);
    if (out) doorOut.set(b.home.map, [out.at[0], out.at[1]]);
    const back = (REGION_MAPS[def.map]?.triggers ?? []).find((t) => t.type === 'door' && t.to === b.home.map);
    if (back) doorIn.set(b.home.map, [back.at[0], back.at[1]]);
  }
  return { def, berths, doorOut, doorIn, wasOn: false, round: { idx: 0, pauseT: 0, done: false } };
});

const gatherOn = (st: StationRt, nk: number) =>
  state.check(st.def.when) && nk >= st.def.window[0] && nk < st.def.window[1];
/**
 * A round STARTS only inside its window, but once the keeper is out on the
 * map with her taper it runs to the last lamp however fast dusk deepens
 * (sitting speeds the clock fivefold; her feet keep their own time).
 */
const roundRuns = (st: StationRt, nk: number) =>
  !st.round.done &&
  state.check(st.def.when) &&
  nk >= st.def.window[0] &&
  (st.round.idx > 0 || st.berths[0]?.v.def.map === st.def.map || nk < st.def.window[1]);

/**
 * Lamp wake per tended glow cell, `map:x,y` -> eased 0..1. The light pass
 * consults this so a round's lamps hold their daytime ember until the
 * lamplighter reaches them, instead of all waking with the dusk at once.
 */
const stationLampEase = new Map<string, { k: number; lit: boolean }>();
for (const st of stationsRt) {
  if (st.def.mode !== 'round') continue;
  for (const c of st.def.cells) {
    if (c.lamp) stationLampEase.set(`${st.def.map}:${c.lamp[0]},${c.lamp[1]}`, { k: 0, lit: false });
  }
}

/** Wake factor for a tended lamp cell, or null when nothing tends it. */
function stationLampWake(mapId: string, x: number, y: number): number | null {
  return stationLampEase.get(`${mapId}:${x},${y}`)?.k ?? null;
}

/** Where a station's actor lives when off duty, or null for anyone else. */
function stationHomeOf(v: Villager): { map: string; pos: [number, number] } | null {
  for (const st of stationsRt) for (const b of st.berths) if (b.v === v) return b.home;
  return null;
}

/** Whether a station currently owns this villager's whereabouts. */
function stationControls(v: Villager): boolean {
  const nk = nightLevel(dayT);
  for (const st of stationsRt) {
    for (const b of st.berths) {
      if (b.v !== v) continue;
      if (v.def.map === st.def.map) return true; // out at (or leaving) the station
      if (st.def.mode === 'round' ? roundRuns(st, nk) : gatherOn(st, nk)) return true;
    }
  }
  return false;
}

/** How a station-seated villager faces when a conversation lets go of them. */
function stationSeatDir(v: Villager): Dir | null {
  for (const st of stationsRt) {
    for (const b of st.berths) {
      if (b.v === v && v.def.map === st.def.map) return b.cell.dir;
    }
  }
  return null;
}

/** Step through the doorway onto the station map (visibly, if watched). */
function stationCross(st: StationRt, b: Berth, target: [number, number]) {
  const into = st.doorIn.get(b.home.map);
  b.v.def.map = st.def.map;
  const [ex, ey] = map.id === st.def.map && into ? into : target;
  b.v.actor.placeAt(ex, ey, 'down');
  b.path = [];
}

/** Back to ordinary hours: home map, home cell, standing. */
function stationHome(b: Berth) {
  b.v.def.map = b.home.map;
  b.v.actor.placeAt(b.home.pos[0], b.home.pos[1], 'down');
  b.v.actor.pose = 'none';
  b.v.seated = false;
  b.path = [];
}

/**
 * Walk a berth's villager along a live BFS path toward a cell on the current
 * map; true once arrived and settled. When someone stands in the plan, it
 * replans; when no plan exists this frame, a greedy nudge keeps life moving.
 */
function stepStation(b: Berth, tx: number, ty: number, dt: number): boolean {
  const a = b.v.actor;
  const blocked = blockedFor(a);
  const [ax, ay] = a.occupies();
  if (ax === tx && ay === ty) {
    if (a.isMoving) {
      a.update(dt, { intent: null, blocked });
      return false;
    }
    return true;
  }
  while (b.path.length) {
    const head = b.path[0];
    if (head && head[0] === ax && head[1] === ay) b.path.shift();
    else break;
  }
  let next = b.path[0];
  const tail = b.path[b.path.length - 1];
  const stale =
    !next || Math.abs(next[0] - ax) + Math.abs(next[1] - ay) !== 1 || !tail || tail[0] !== tx || tail[1] !== ty;
  if (stale) {
    // Plan around bodies first; if bodies seal every route, plan through the
    // bare map and wait politely wherever someone happens to be standing.
    b.path = pathBetween([ax, ay], tx, ty, blocked) ?? pathBetween([ax, ay], tx, ty, (x, y) => map.solid(x, y)) ?? [];
    next = b.path[0];
  }
  if (!next) {
    a.update(dt, { intent: stepToward(a, tx, ty, blocked), blocked });
    return false;
  }
  if (blocked(next[0], next[1])) {
    if (map.solid(next[0], next[1])) {
      b.path = [];
      a.update(dt, { intent: stepToward(a, tx, ty, blocked), blocked });
    } else {
      // A neighbor, not a wall: stand and let them pass (or finish sitting).
      a.update(dt, { intent: null, blocked });
    }
    return false;
  }
  const dx = next[0] - ax;
  const dy = next[1] - ay;
  a.update(dt, { intent: dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up', blocked });
  return false;
}

/** Light (or dark) one tended lamp; a watched lighting gets its little flare. */
function setStationLamp(st: StationRt, c: StationCell, lit: boolean, instant = false) {
  if (!c.lamp) return;
  const e = stationLampEase.get(`${st.def.map}:${c.lamp[0]},${c.lamp[1]}`);
  if (!e) return;
  e.lit = lit;
  if (!lit) e.k = 0;
  else if (instant) e.k = 1;
  else if (map.id === st.def.map) {
    renderer.burst(c.lamp[0] * TILE + TILE / 2, c.lamp[1] * TILE + TILE / 2 - 6, 'sparkle', ['#ffd9a8', '#f2e6d0']);
  }
}

function updateGatherStation(st: StationRt, nk: number, dt: number) {
  const on = gatherOn(st, nk);
  if (on !== st.wasOn) {
    st.wasOn = on;
    for (const b of st.berths) b.wait = 0.4 + b.v.jitter * 4;
  }
  for (const b of st.berths) {
    const v = b.v;
    if (v.actor.frozen || v === talkingTo) continue; // mid-word is sacred
    if (!state.check(v.def.when)) {
      // Left town while stationed: quietly restore them before they strand.
      if (v.def.map !== b.home.map) stationHome(b);
      continue;
    }
    if (on) {
      if (v.def.map !== st.def.map) {
        if (b.wait > 0) {
          b.wait -= dt;
          continue;
        }
        const door = st.doorOut.get(b.home.map);
        if (v.def.map === map.id && door) {
          // Watched: walk to the doorway, then step through it.
          if (stepStation(b, door[0], door[1], dt)) stationCross(st, b, b.cell.at);
        } else if (v.def.map !== map.id) {
          stationCross(st, b, b.cell.at);
        }
      } else if (map.id === st.def.map) {
        if (v.seated) continue;
        if (b.wait > 0) {
          b.wait -= dt;
          continue;
        }
        if (stepStation(b, b.cell.at[0], b.cell.at[1], dt)) {
          v.actor.face(b.cell.dir);
          v.actor.pose = 'sit';
          v.seated = true;
        }
      } else if (!v.seated) {
        // Unobserved rooms simply hold the hour's shape.
        v.actor.placeAt(b.cell.at[0], b.cell.at[1], b.cell.dir);
        v.actor.pose = 'sit';
        v.seated = true;
      }
    } else if (v.def.map === st.def.map) {
      if (v.seated) {
        v.actor.pose = 'none';
        v.seated = false;
        b.wait = 0.4 + v.jitter * 3;
      }
      const out = st.doorIn.get(b.home.map);
      if (map.id === st.def.map && out) {
        if (b.wait > 0) {
          b.wait -= dt;
          continue;
        }
        if (stepStation(b, out[0], out[1], dt)) stationHome(b);
      } else {
        stationHome(b);
      }
    }
  }
  // Sitting into the full rows during the meal fills the page, wordlessly.
  const g = st.def.grant;
  if (g && on && sitting && sitTotal > 2 && map.id === st.def.map && !state.has(g.flag)) {
    const seated = st.berths.filter((b) => b.v.def.map === st.def.map && b.v.seated).length;
    if (seated >= (g.min ?? 1)) state.apply(NODES[g.node]?.effects);
  }
}

function updateRoundStation(st: StationRt, nk: number, dt: number) {
  const b = st.berths[0];
  const cells = st.def.cells;
  const [w0, w1] = st.def.window;
  const rt = st.round;
  // Dawn resets the round; the lamps go back to waiting for their evening.
  if (nk < w0 && (rt.idx > 0 || rt.done)) {
    rt.idx = 0;
    rt.pauseT = 0;
    rt.done = false;
    for (const c of cells) setStationLamp(st, c, false);
    if (b && b.v.def.map === st.def.map && map.id !== st.def.map) stationHome(b);
  }
  const free = b && !b.v.actor.frozen && b.v !== talkingTo && state.check(b.v.def.when) && !stagedControls(b.v);
  if (map.id !== st.def.map) {
    // Unwatched, the round keeps village time: progress follows the dusk.
    if (nk >= w0) {
      const frac = Math.max(0, Math.min(1, (nk - w0) / (w1 - w0)));
      const derived = Math.min(cells.length, Math.floor(frac * (cells.length + 1)));
      while (rt.idx < derived) {
        const c = cells[rt.idx];
        if (c) setStationLamp(st, c, true, true);
        rt.idx++;
      }
      if (rt.idx >= cells.length) rt.done = true;
      if (b && free) {
        if (!rt.done) {
          const c = cells[Math.min(rt.idx, cells.length - 1)];
          if (b.v.def.map === map.id) {
            // The player is where she lives: she leaves through the door.
            const door = st.doorOut.get(b.home.map);
            if (!door || stepStation(b, door[0], door[1], dt)) {
              if (c) stationCross(st, b, c.at);
            }
          } else if (c) {
            b.v.def.map = st.def.map;
            b.v.actor.placeAt(c.at[0], c.at[1], c.dir);
            b.path = [];
          }
        } else if (b.v.def.map === st.def.map) {
          stationHome(b);
        }
      }
    }
    return;
  }
  // Watched: she actually walks it, lamp to lamp, in order.
  if (!b || !free) return;
  const v = b.v;
  if (!roundRuns(st, nk)) {
    // Off duty on the lane: see herself home through the door she came by.
    if (v.def.map === st.def.map) {
      const out = st.doorIn.get(b.home.map);
      if (!out || stepStation(b, out[0], out[1], dt)) stationHome(b);
    }
    return;
  }
  if (v.def.map !== st.def.map) {
    const c = cells[0];
    if (c) stationCross(st, b, c.at);
    return;
  }
  if (rt.pauseT > 0) {
    rt.pauseT -= dt;
    if (rt.pauseT <= 0) {
      const c = cells[rt.idx];
      if (c) setStationLamp(st, c, true);
      rt.idx++;
      if (rt.idx >= cells.length) {
        rt.done = true;
        // Seated through the whole small ceremony: the page fills, silently,
        // at the last lamp. No dialogue; the lane coming on is the sentence.
        const g = st.def.grant;
        if (g && sitting && !state.has(g.flag)) state.apply(NODES[g.node]?.effects);
      }
    }
    return;
  }
  const c = cells[rt.idx];
  if (!c) {
    rt.done = true;
    return;
  }
  if (stepStation(b, c.at[0], c.at[1], dt)) {
    v.actor.face(c.dir);
    rt.pauseT = 0.8;
  }
}

/** Seconds until a scene that says the lamps are lit lights its next one. */
let lampsLitWait = 0;
function updateStations(dt: number) {
  const nk = nightLevel(dayT);
  for (const st of stationsRt) {
    if (st.def.mode === 'gather') updateGatherStation(st, nk, dt);
    else updateRoundStation(st, nk, dt);
  }
  // A scene whose words light the lamps (the matsuri's "the chochin come
  // on"): whatever the round has reached, the rest take now, one after
  // another, each with its wick-flare where it is watched.
  lampsLitWait = Math.max(0, lampsLitWait - dt);
  for (const hold of LAMPS_LIT) {
    if (!state.check(hold.when)) continue;
    for (const st of stationsRt) {
      if (st.def.mode !== 'round' || st.def.map !== hold.map) continue;
      const dark = st.def.cells.find((c) => c.lamp && !stationLampEase.get(`${st.def.map}:${c.lamp[0]},${c.lamp[1]}`)?.lit);
      if (dark) {
        if (lampsLitWait > 0) continue;
        const watched = map.id === st.def.map;
        setStationLamp(st, dark, true, !watched);
        lampsLitWait = watched ? 0.35 : 0;
      } else {
        st.round.idx = st.def.cells.length;
        st.round.done = true;
      }
    }
  }
  // Tended lamps ease up to their evening glow: a wick taking, not a switch.
  for (const e of stationLampEase.values()) {
    if (e.lit && e.k < 1) e.k = Math.min(1, e.k + dt * 1.5);
  }
}

// ---------------------------------------------------------------- the ending's staging
//
// The last two evenings are staged, not reported (data in
// content/return/staging.ts): the hour each stretch was written in, the
// village walking to the well for its verdict, Carmen walking the stone up
// beside you, and the lamplit hush of the last page (only the hum, the
// camera leaning in). Everything is derived from flags, so a reload simply
// stages it again.

type Staged = {
  v: Villager;
  home: { map: string; pos: [number, number]; range: number };
  path: [number, number][];
  /** A companion lets go at once; a crowd waits for the talk to end. */
  escort: boolean;
  /** In their place (a crowd member) or on the trail (a companion). */
  arrived: boolean;
  /** Seconds spent waiting on a body in the way; see stageStep. */
  wait?: number;
};
const staged = new Map<Villager, Staged>();
const byNpc = (id: string) => villagers.find((x) => x.def.id === id);
/** The lean of the last page: 0 off, else eased 0..1 toward LAMP.zoom. */
let lampT = 0;
let lampOver = false;

/**
 * The player's last few cells on this map, newest last. A companion walks
 * this path two steps back, so there is always a clear tile between you:
 * she never steps into the tile you are on, or the one you are leaving.
 */
const trail: [number, number][] = [];
let trailMap = '';
function noteTrail() {
  if (trailMap !== map.id) {
    trail.length = 0;
    trailMap = map.id;
  }
  const [x, y] = player.occupies();
  const last = trail[trail.length - 1];
  if (last && last[0] === x && last[1] === y) return;
  trail.push([x, y]);
  if (trail.length > 6) trail.shift();
}
const manhattan = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/** Where a companion arriving through a door stands: two steps off, behind if the ground allows. */
function trailSpot(self: Actor): [number, number] | null {
  const p = player.occupies();
  const [bx, by] = stepFrom(...stepFrom(p[0], p[1], OPPOSITE[player.dir]), OPPOSITE[player.dir]);
  const open = (x: number, y: number) => map.inBounds(x, y) && !map.solid(x, y) && !onDoorstep(x, y);
  // Where she lands, nobody already stands, nor directly above or below.
  const free = (x: number, y: number) => open(x, y) && !heldByOther(x, y, self) && !crowdsSomeone(x, y, self);
  const cells: [number, number][] = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const c: [number, number] = [p[0] + dx, p[1] + dy];
      if (manhattan(c, p) !== 2 || !free(c[0], c[1])) continue;
      // A tile between must be open too, or she is on the far side of a wall.
      const mids: [number, number][] = [[p[0] + Math.sign(dx), p[1]], [p[0], p[1] + Math.sign(dy)]];
      if (!mids.some(([mx, my]) => (mx !== p[0] || my !== p[1]) && open(mx, my))) continue;
      cells.push(c);
    }
  }
  cells.sort((a, b) => manhattan(a, [bx, by]) - manhattan(b, [bx, by]));
  return cells[0] ?? null;
}

/**
 * Walk a staged villager toward a cell. It plans around other bodies when it
 * can and never steps into a cell another body holds (Carmen once walked into
 * the player's column after the apacheta, and the three drew as one pile).
 * A crowd converging on one well could deadlock that way, each waiting for a
 * neighbour who waits for them, so after a few patient seconds a walker may
 * plan through the crowd; it still waits for each cell to clear. Only the
 * player's own cells are absolute. True once arrived and settled.
 */
const STAGE_PATIENCE = 2.5;
function stageStep(s: Staged, tx: number, ty: number, dt: number): boolean {
  const a = s.v.actor;
  const [px, py] = player.occupies();
  const held = (x: number, y: number) => heldByOther(x, y, a);
  const blocked = (x: number, y: number) =>
    map.solid(x, y) || held(x, y) || (x === px && y === py) || (x === player.x && y === player.y);
  const [ax, ay] = a.occupies();
  if (ax === tx && ay === ty) {
    if (a.isMoving) {
      a.update(dt, { intent: null, blocked });
      return false;
    }
    return true;
  }
  while (s.path.length && s.path[0]![0] === ax && s.path[0]![1] === ay) s.path.shift();
  let next = s.path[0];
  const tail = s.path[s.path.length - 1];
  if (!next || Math.abs(next[0] - ax) + Math.abs(next[1] - ay) !== 1 || !tail || tail[0] !== tx || tail[1] !== ty) {
    const patient = (s.wait ?? 0) > STAGE_PATIENCE;
    s.path =
      pathBetween([ax, ay], tx, ty, blocked) ??
      (patient ? pathBetween([ax, ay], tx, ty, (x, y) => map.solid(x, y) || playerHolds(x, y)) : null) ??
      [];
    next = s.path[0];
  }
  // The last step onto a mark a row above or below where the player stands
  // waits for the player to move on: Pilar walked into her place in the
  // ring under the player, her head over their poncho, while the player
  // waited by the well for the evening to begin (g2 rv-ring-0).
  const intoPile = !!next && next[0] === tx && next[1] === ty && tx === px && Math.abs(ty - py) === 1;
  if (!next || blocked(next[0], next[1]) || intoPile) {
    // Someone is in the way: stand, and look again in a moment.
    s.path = [];
    s.wait = (s.wait ?? 0) + dt;
    a.update(dt, { intent: null, blocked });
    return false;
  }
  s.wait = 0;
  const dx = next[0] - ax;
  const dy = next[1] - ay;
  a.update(dt, { intent: dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up', blocked });
  return false;
}

type Want = {
  at?: [number, number];
  map?: string;
  dir?: Dir;
  escort?: boolean;
  sit?: boolean;
  busy?: boolean;
  look?: Partial<Look>;
};

/** Who the story has a place for right now: an escort beats a blocking. */
function stageWants(): Map<Villager, Want> {
  const want = new Map<Villager, Want>();
  for (const e of ESCORTS) {
    const v = byNpc(e.id);
    if (v && state.check(e.when)) want.set(v, { escort: true });
  }
  for (const b of BLOCKING) {
    const v = byNpc(b.id);
    if (v && !want.has(v) && state.check(b.when)) {
      want.set(v, { at: b.at, map: b.map, dir: b.dir, sit: b.sit, busy: b.busy ?? b.sit, look: b.look });
    }
  }
  return want;
}

/** A villager's staging record, begun the first time a scene wants them. */
function stagedOf(v: Villager): Staged {
  let s = staged.get(v);
  if (!s) {
    // A lamplighter caught mid-round is staged from where she lives, not
    // from the lamp she was standing under.
    const home = stationHomeOf(v) ?? { map: v.def.map, pos: [v.def.pos[0], v.def.pos[1]] as [number, number] };
    s = {
      v,
      home: { map: home.map, pos: [home.pos[0], home.pos[1]], range: v.def.range },
      path: [],
      escort: false,
      arrived: false,
    };
    staged.set(v, s);
    v.seated = false;
    v.actor.pose = 'none';
  }
  return s;
}

const costumeKey = (look?: Partial<Look>) => (look ? JSON.stringify(look) : '');

/** Could the player see this villager change right now? */
function watched(v: Villager): boolean {
  if (v.def.map !== map.id || warp?.phase === 'out') return v.def.map === map.id;
  const [x, y] = v.actor.renderPos();
  const m = 2 * TILE;
  return x > camera.x - m && x < camera.x + VIEW_W + m && y > camera.y - m && y < camera.y + VIEW_H + m;
}

/** Dress a villager for a scene (a mop wig, a little umbrella), or back in their own clothes. */
function dress(v: Villager, look: Partial<Look> | undefined) {
  if (v.def.sprite) return;
  v.wardrobe.dress(look);
  v.costume = costumeKey(look) || undefined;
}

/**
 * A door's dark is a cut: nobody watched the scene get ready, so it is ready.
 * Everyone a scene wants on the map just entered is put on their mark,
 * dressed for it, and anyone a finished scene let go is simply home. Time
 * passing in place (a night, two weeks of watches) is a door onto the same
 * map, so the next scene is already standing there when the light comes up.
 */
function settleInDark() {
  const want = stageWants();
  for (const [v, w] of want) {
    if (w.escort || w.map !== map.id || !w.at) continue;
    const s = stagedOf(v);
    const [tx, ty] = w.at;
    v.def.map = w.map;
    v.def.pos = [tx, ty];
    v.actor.placeAt(tx, ty, w.dir!);
    v.actor.pose = w.sit ? 'sit' : 'none';
    v.seated = !!w.sit;
    s.path = [];
    s.arrived = true;
    if (costumeKey(w.look) !== (v.costume ?? '')) dress(v, w.look);
  }
  for (const [v, s] of [...staged]) {
    if (want.has(v) || s.escort) continue;
    if (v.def.map !== map.id && s.home.map !== map.id) continue;
    v.actor.pose = v.def.sits ? 'sit' : 'none';
    v.seated = !!v.def.sits;
    v.def.map = s.home.map;
    v.def.pos = s.home.pos;
    v.def.range = s.home.range;
    v.actor.placeAt(s.home.pos[0], s.home.pos[1], v.def.sits ?? 'down');
    if (v.costume) dress(v, undefined);
    staged.delete(v);
  }
}

function updateStaging(dt: number) {
  // The hour the words were written in: eased forward into its window
  // (a quick time-lapse, ease-out), then held under its end.
  // After the book, the night at the well keeps its hour for as long as you stay.
  if (afterglow && map.id !== 'village') afterglow = false;
  const hold = Number.isFinite(todOverride)
    ? undefined
    : afterglow
      ? AFTERGLOW_HOUR
      : holdOn((c) => state.check(c), map.id);
  if (hold && (dayT < hold.min || dayT > hold.max)) {
    const past = (dayT - hold.max + 1) % 1;
    if (past < 0.02) dayT = hold.max;
    else if (hold.snap) {
      // Only where nobody watches the light jump: not under words still on
      // screen, not while a door closes; in its dark, or at a reload.
      if (!textbox.isOpen && !pendingTravel && warp?.phase !== 'out') dayT = hold.min;
    }
    else {
      const dist = (hold.min - dayT + 1) % 1;
      const step = Math.max(0.025, dist * 0.7) * dt;
      dayT = step >= dist ? hold.min : (dayT + step) % 1;
    }
  }

  const want = stageWants();
  for (const [v, w] of want) {
    const s = stagedOf(v);
    s.escort = !!w.escort;
    // Dressed for the scene (or out of it) only where nobody sees the change.
    if (costumeKey(w.look) !== (v.costume ?? '') && !watched(v)) dress(v, w.look);
    // Someone busy at their work answers without looking up from it: the
    // talk may turn everyone else, never them.
    if (w.busy && s.arrived && v.def.map === map.id && !v.actor.isMoving) v.actor.face(w.dir!);
    if (v.actor.frozen || v === talkingTo) continue; // mid-word is sacred
    if (w.escort) {
      if (v.def.map !== map.id) {
        // Through the door a moment behind you, as companions are.
        const spot = trailSpot(v.actor);
        if (!spot || warp) continue;
        v.def.map = map.id;
        v.actor.placeAt(spot[0], spot[1], player.dir);
        s.path = [];
        continue;
      }
      // Two steps back along your own path; standing, she turns to you.
      const a = v.actor.occupies();
      const p = player.occupies();
      // Ahead of you on your way (you turned back down the road): she steps
      // off it, across your heading, and lets you pass; standing beside the
      // lane she holds still. Following the trail from up there walked her
      // back into the lane after every sidestep, a mirror across the road.
      if (yielding.has(v.actor)) {
        if (v.actor.isMoving) {
          v.actor.update(dt, { intent: null, blocked: () => true });
          continue;
        }
        yielding.delete(v.actor);
      }
      const ahead = aheadOfPlayer(a);
      if (ahead) {
        if (!v.actor.isMoving) {
          const d = ahead === 'lane' ? yieldStep(v.actor, () => false) : null;
          if (d) {
            v.actor.stepTo(d, towardPlayer(stepFrom(a[0], a[1], d)));
            yielding.add(v.actor);
          } else v.actor.face(towardPlayer(a));
        } else stageStep(s, a[0], a[1], dt);
        continue;
      }
      const tgt = trail.length >= 3 ? trail[trail.length - 3]! : null;
      const onYou = tgt && (manhattan(tgt, p) === 0 || (tgt[0] === player.x && tgt[1] === player.y));
      const near = manhattan(a, p) <= 2 && !player.isMoving;
      if (!tgt || onYou || (near && manhattan(a, tgt) > 0 && manhattan(a, p) <= manhattan(tgt, p))) {
        if (!v.actor.isMoving) {
          const [ax, ay] = a;
          const dx = p[0] - ax;
          const dy = p[1] - ay;
          v.actor.face(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        } else stageStep(s, a[0], a[1], dt);
        continue;
      }
      s.arrived = stageStep(s, tgt[0], tgt[1], dt);
      continue;
    }
    const [tx, ty] = w.at!;
    const [ox, oy] = v.def.pos;
    v.def.pos = [tx, ty];
    // A new place (the next scene's blocking) gets up from the old one.
    if ((ox !== tx || oy !== ty) && v.actor.pose === 'sit') {
      v.actor.pose = 'none';
      v.seated = false;
    }
    const settle = () => {
      if (!w.sit) return;
      v.actor.pose = 'sit';
      v.seated = true;
    };
    if (v.def.map !== w.map) {
      if (map.id === v.def.map) continue; // never vanish in front of the player
      v.def.map = w.map!;
      v.actor.placeAt(tx, ty, w.dir!);
      settle();
      s.path = [];
    } else if (map.id === w.map) {
      // Arrived, they keep their place; while a conversation is on, every
      // face around the jug turns to the one person who was there. A
      // narrator's line turns nobody (Hana keeps looking at her town), and
      // someone busy at their work keeps facing it.
      s.arrived = stageStep(s, tx, ty, dt);
      if (s.arrived) {
        const [px, py] = player.occupies();
        const dx = px - tx;
        const dy = py - ty;
        const toward: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        v.actor.face(textbox.isOpen && talkingTo && !w.busy ? toward : w.dir!);
        settle();
      }
    } else {
      v.actor.placeAt(tx, ty, w.dir!);
      settle();
    }
  }
  // The evening let go of them: home on their own feet when watched. The
  // crowd never leaves mid-talk; Carmen leaves as the pen comes out.
  for (const [v, s] of staged) {
    if (want.has(v) || (textbox.isOpen && !s.escort) || v === talkingTo) continue;
    if (v.costume && !watched(v)) dress(v, undefined);
    if (v.actor.pose === 'sit' && !v.def.sits) {
      v.actor.pose = 'none';
      v.seated = false;
    }
    const release = () => {
      v.def.map = s.home.map;
      v.def.pos = s.home.pos;
      v.def.range = s.home.range;
      // A permanent sitter is put back on their stool, sat.
      v.actor.placeAt(s.home.pos[0], s.home.pos[1], v.def.sits ?? 'down');
      if (v.def.sits) {
        v.actor.pose = 'sit';
        v.seated = true;
      }
      staged.delete(v);
    };
    if (v.def.map === map.id) {
      if (s.home.map !== map.id) continue; // stays at the well until unwatched
      if (stageStep(s, s.home.pos[0], s.home.pos[1], dt)) {
        v.def.pos = s.home.pos;
        v.def.range = s.home.range;
        staged.delete(v);
      }
    } else release();
  }

  // The last page's hush: from its first word until the book is put down.
  // The book put down in front of you (not a reload after it) leaves the
  // night it was written in: the afterglow, held while you stay.
  // Not while the closing book is still owed (a reload before it was read):
  // it reopens a moment after Continue, and should play under the hush.
  if (!lampOver && state.has('story.end') && state.has('end.book.read') && !textbox.isOpen && !albumUI.isOpen) {
    lampOver = true;
    if (lampT > 0 && map.id === 'village') afterglow = true;
  }
  const lampOn = state.has(LAMP.flag) && !lampOver;
  // The hush outlasts the book by the curtain's held dark.
  audio.setHearth(lampOn || curtainT !== null);
  lampT = lampOn ? Math.min(1, lampT + dt / LAMP.seconds) : 0;

  updateReleases();
  updateVessels();
  updateTalkSeats();
  noteTrail();
  updateProps();
  updateMeeting(dt);
  updateCurtain(dt);
}

/**
 * The curtain after the closing book. The book goes dark over itself (see
 * album.ts), and then the dark is held: a few seconds of black with only the
 * hum under it, nothing to read and no key that does anything, before the
 * well comes back up, slowly, lamplit, with you still standing at it. Only then
 * does the chip say there is someone at the gate. (`curtainT`, declared
 * with the fade it drives, is the seconds since the book went, or null.)
 */
const CURTAIN_HOLD = 2.6;
const CURTAIN_IN = 3.2;
function startCurtain() {
  curtainT = 0;
  player.frozen = true;
  fadeEl.style.opacity = '1';
  errandEl.hidden = true;
}
function updateCurtain(dt: number) {
  if (curtainT === null) return;
  curtainT += dt;
  const k = (curtainT - CURTAIN_HOLD) / CURTAIN_IN;
  if (k < 1) {
    const t = Math.max(0, k);
    fadeEl.style.opacity = String(1 - t * t * (3 - 2 * t));
    return;
  }
  fadeEl.style.opacity = '0';
  curtainT = null;
  player.frozen = false;
  refreshTaskChip();
}

/** The night after the book: lamps, windows and the well's pool held, and the hour with them. */
let afterglow = false;
const AFTERGLOW_HOUR: { min: number; max: number; snap?: boolean } = { min: 0.66, max: 0.7 };

/**
 * The evening's props follow the story: the jug is at the well from the call
 * on, and the river stone is on the cairn from the moment it is laid (in the
 * scene, from the line that lays it; the flag itself is raised as the scene
 * opens).
 */
const STONE_LINE = Math.max(0, NODES['c10.apacheta.lay']?.lines.findIndex((l) => /river stone/i.test(l.text)) ?? 2);
function updateProps() {
  const jm = maps[JUG.map];
  if (jm) {
    const want = state.check(JUG.when);
    const [jx, jy] = JUG.at;
    const has = jm.object(jx, jy)?.t === 'jug';
    if (want !== has) jm.setObject(jx, jy, want ? { t: 'jug', solid: true } : null);
  }
  // Don Teófilo's splash for the earth is the meeting's first act.
  setJugPoured(state.has('c10.carmen.her') || /^c10\.(verdict|her\.)/.test(textbox.currentNode));
  const laying = textbox.currentNode === 'c10.apacheta.lay' && textbox.currentLine < STONE_LINE;
  const stone = state.has('c10.apacheta.done') && !laying;
  // Watched, the stone going on catches the light for a moment.
  if (stone && cairnStone === false && map.id === 'east-road' && textbox.currentNode === 'c10.apacheta.lay') {
    renderer.burst(CAIRN_AT[0] * TILE + TILE / 2, (CAIRN_AT[1] + 1) * TILE - 37, 'sparkle', ['#f2e6d0', '#cfe0dc', '#d9a441']);
  }
  cairnStone = stone;
  setCairnStone(stone);
}
let cairnStone: boolean | null = null;

/**
 * Something let go of while its words are read (Delhi's kite): it leaves
 * the hand on the first line, is as far along as the line on screen says,
 * and finishes its flight after the words close. Another map ends it.
 */
/**
 * The vessels the words name, moored while their scene holds and cast off
 * (watched) or simply gone (unwatched) when it ends. A vessel's cell keeps
 * what it held before, to give back.
 */
const moored = new Map<Vessel, TileDef | null>();
function updateVessels() {
  for (const v of VESSELS) {
    const tm = maps[v.map];
    if (!tm) continue;
    const want =
      (v.when !== undefined && state.check(v.when)) || (!!v.node && textbox.isOpen && textbox.currentNode === v.node);
    const [x, y] = v.at;
    // A boat the map moors that has already left (a reload after its scene).
    if (!want && !moored.has(v) && v.leaves && tm.object(x, y)?.t === v.kind) {
      tm.setObject(x, y, null);
      renderer.forgetProps(v.map);
      continue;
    }
    if (want && !moored.has(v)) {
      moored.set(v, v.leaves ? null : (tm.object(x, y) ?? null));
      tm.setObject(x, y, { t: v.kind, solid: true, tall: true });
      renderer.forgetProps(v.map);
    } else if (!want && moored.has(v)) {
      tm.setObject(x, y, moored.get(v) ?? null);
      moored.delete(v);
      renderer.forgetProps(v.map);
      if (map.id === v.map && !warp) renderer.castOff(v.kind, x, y, v.away);
    }
  }
}

/**
 * A talk you sit down for: the player walks the few steps to the seat as
 * the words begin (the talk's own settle machinery walks them), sits, and
 * stands again when the words close. Unreachable, the talk stays standing.
 */
let talkSeat: TalkSeat | null = null;
let talkSeatTried: TalkSeat | null = null;
function updateTalkSeats() {
  const s = textbox.isOpen ? SEATS.find((x) => x.map === map.id && x.nodes.includes(textbox.currentNode)) : undefined;
  textboxEl.classList.toggle('up', !!s?.wordsUp);
  if (s) {
    if (talkSeat === s || player.isMoving || settleSteps.has(player)) return;
    const [px, py] = player.occupies();
    const [sx, sy] = s.at;
    if (px === sx && py === sy) {
      player.face(s.dir);
      player.pose = 'sit';
      talkSeat = s;
      // Whoever said sit turns to see you sat.
      if (talkingTo) {
        const [tx, ty] = talkingTo.actor.occupies();
        talkingTo.actor.face(sx > tx ? 'right' : sx < tx ? 'left' : sy > ty ? 'down' : 'up');
      }
      if (CREAKY_SEATS.has(map.object(sx, sy)?.t ?? '')) audio.creak();
      return;
    }
    if (talkSeatTried === s) return;
    talkSeatTried = s;
    const path = pathBetween([px, py], sx, sy, (x, y) => map.solid(x, y) || heldByOther(x, y, player));
    if (!path?.length) return;
    const steps: Dir[] = [];
    let [cx, cy] = [px, py];
    for (const [nx, ny] of path) {
      steps.push(nx > cx ? 'right' : nx < cx ? 'left' : ny > cy ? 'down' : 'up');
      [cx, cy] = [nx, ny];
    }
    settleSteps.set(player, { steps, face: s.dir });
    return;
  }
  if (!textbox.isOpen && (talkSeat || talkSeatTried)) {
    if (talkSeat && player.pose === 'sit' && !sitting) player.pose = 'none';
    talkSeat = null;
    talkSeatTried = null;
  }
}

let releaseMap: string | null = null;
function updateReleases() {
  const r = RELEASES.find((x) => x.node === textbox.currentNode);
  if (r && textbox.isOpen) {
    if (renderer.kiteFlight === null) {
      const [px, py] = player.renderPos();
      renderer.loseKite(px + TILE / 2, py + 2);
      releaseMap = map.id;
    }
    renderer.kiteGoal(r.goals[textbox.currentLine] ?? 1);
    return;
  }
  const k = renderer.kiteFlight;
  if (k === null) return;
  if (releaseMap !== map.id || k >= 0.999) renderer.endKite();
  else renderer.kiteGoal(1);
}

/**
 * Taking your place: once the ring has formed, stepping into its open side
 * starts the meeting, so nobody has to find Carmen's elbow through a crowd.
 * If someone is still on their way, the ring waits a few seconds for them
 * and then begins anyway.
 */
let meetingWait = 0;
function updateMeeting(dt: number) {
  if (map.id !== MEETING.map || !state.check(MEETING.when) || mode !== 'play') return;
  if (textbox.isOpen || warp || anyGameOpen() || journalUI.isOpen || albumUI.isOpen) return;
  // The step into the place counts, not the stop: a held key would carry
  // you on into the well itself before a standing check ever saw you.
  const [sx, sy] = MEETING.spot;
  const [ox, oy] = player.occupies();
  const inRing = ox === sx && oy === sy;
  const speaker = byNpc(MEETING.speaker);
  if (!inRing || !speaker || speaker.def.map !== map.id) {
    meetingWait = 0;
    return;
  }
  const ring = [...staged.values()].filter((s) => !s.escort && s.v.def.map === map.id);
  meetingWait += dt;
  if (!staged.get(speaker)?.arrived || (ring.some((s) => !s.arrived) && meetingWait < 5)) return;
  meetingWait = 0;
  player.face('up');
  startNpcDialogue(speaker);
}

/** Whether the ending is walking this villager; the leash and seats stand aside. */
function stagedControls(v: Villager): boolean {
  return staged.has(v);
}

// ---------------------------------------------------------------- the ending's light
//
// The clock alone cannot paint the last evening: at the hours the ending
// holds, the day curve is already the blue of a night on the way, and the
// verdict and the last page read as an overcast afternoon. So the two
// evenings carry their own light on top of the clock. `gold` is the verdict
// and the walk up: a low sun raking in from the west, long warm shadows.
// `lamp` is the walk down and the last page: the sun on the ridge, the
// stone going amber, the lamps and the kitchen windows taking over. Both
// ease, so nothing snaps; both let go slowly after the book is put down.

const END_LIT_MAPS = new Set(['village', 'east-road']);
/** The well's middle, in village pixels: the ending's centre of everything. */
const WELL_PX: [number, number] = [21 * TILE + TILE / 2, 15 * TILE + TILE / 2];
const endLight = { gold: 0, lamp: 0 };
/** Low sun: warm, a little dimmed, blue held down but not crushed. */
const GOLD_AMBIENT: [number, number, number] = [255, 206, 150];
/** Lamplit dusk: the sky's violet on the stone, deep enough for every lamp to carry. */
const LAMP_AMBIENT: [number, number, number] = [128, 110, 142];

function updateEndLight(dt: number) {
  const here = END_LIT_MAPS.has(map.id);
  // The stone is laid in the last of the gold; the lamps are the walk down
  // (and the village below, seen from the pass).
  const onPass = map.id === 'east-road' && textbox.currentNode === 'c10.apacheta.lay';
  // Once the lamps line has been read the sun is down on the pass too.
  const lit = onPass && textbox.currentLine > VISTA_LINE;
  const gold =
    here && !vistaOn && !lit && state.has('c10.well.called') && (!state.has('c10.apacheta.done') || onPass);
  const lamp =
    here &&
    state.has('c10.apacheta.done') &&
    (!onPass || vistaOn || lit) &&
    (afterglow || !(state.has('story.end') && lampOver));
  // In over a few seconds (the clock is easing down at the same time); out
  // slowly, so the night after the book comes on like a night.
  const ease = (v: number, on: boolean) => v + ((on ? 1 : 0) - v) * (1 - Math.exp(-dt * (on ? 0.6 : 0.12)));
  endLight.gold = ease(endLight.gold, gold);
  endLight.lamp = ease(endLight.lamp, lamp);
  if (endLight.gold < 0.002) endLight.gold = 0;
  if (endLight.lamp < 0.002) endLight.lamp = 0;
  updateKitchens(dt);
}

/** How much of the frame the ending's light owns, 0..1. */
function endK(): number {
  return Math.min(1, endLight.gold + endLight.lamp);
}

/** The night level the world is lit by: the clock's, unless the ending holds it. */
function nightNow(): number {
  const nk = nightLevel(dayT);
  const k = endK();
  if (k <= 0) return nk;
  const want = (0.1 * endLight.gold + 0.6 * endLight.lamp) / k;
  return nk + (want - nk) * k;
}

/** The sun's hour for shadows: a low western sun through both evenings. */
function sunNow(): number {
  const k = endK();
  if (k <= 0) return dayT;
  const want = (0.575 * endLight.gold + 0.596 * endLight.lamp) / k;
  return dayT + (want - dayT) * k;
}

/** Blend an ambient color toward the ending's evening light. */
function endAmbient(c: number): number {
  const k = endK();
  if (k <= 0) return c;
  const g = endLight.gold / k;
  const ch = (i: number, sh: number) => {
    const want = GOLD_AMBIENT[i]! * g + LAMP_AMBIENT[i]! * (1 - g);
    return Math.round(((c >> sh) & 0xff) + (want - ((c >> sh) & 0xff)) * k);
  };
  return (ch(0, 16) << 16) | (ch(1, 8) << 8) | ch(2, 0);
}

/**
 * "Four kitchen windows go gold, one after another." The four windows
 * nearest the well stay dark through the walk down, and on that line of the
 * last page they wake in turn. Past the last page (or reloaded after it)
 * they are simply lit.
 */
let kitchenCells: [number, number][] | null = null;
let kitchenT = -1;
/** The last page's line that lights them; found by its words, not its index. */
const KITCHEN_LINE = Math.max(0, NODES['c10.lastpage']?.lines.findIndex((l) => /window/i.test(l.text)) ?? 2);
const KITCHEN_STEP = 0.75;

function kitchens(): [number, number][] {
  if (!kitchenCells) {
    const [wx, wy] = WELL_PX;
    kitchenCells = [...(houseWindows['village'] ?? [])]
      .sort((a, b) => Math.hypot(a[0] - wx, a[1] - wy) - Math.hypot(b[0] - wx, b[1] - wy))
      .slice(0, 4)
      // One after another, west to east, the way the eye reads them.
      .sort((a, b) => a[0] - b[0]);
  }
  return kitchenCells;
}

function updateKitchens(dt: number) {
  const node = textbox.currentNode;
  const past = state.has('story.end') || /^c10\.(lastline|end)\./.test(node);
  if (past) kitchenT = 99;
  else if (node === 'c10.lastpage' && textbox.currentLine >= KITCHEN_LINE) kitchenT = Math.max(0, kitchenT) + dt;
  else if (!state.has('c10.lamp')) kitchenT = -1;
}

/** 0..1: how lit a window on `mapId` is tonight; 1 for every window off the ending. */
function windowWake(mapId: string, wx: number, wy: number): number {
  if (mapId !== 'village' || !state.has('c10.apacheta.done') || kitchenT >= 99) return 1;
  const i = kitchens().findIndex(([x, y]) => x === wx && y === wy);
  if (i < 0) return vistaWake(wx, wy);
  if (kitchenT < 0) return 0;
  const t = Math.max(0, Math.min(1, (kitchenT - i * KITCHEN_STEP) / 0.5));
  return t * t * (3 - 2 * t);
}

/**
 * The last page's shot. It opens wide enough to hold the well, the people
 * around it and the two houses above (the windows have to be seen going
 * gold), and only once the line is written does it lean in, slowly, on its
 * own clock, toward the stone and the people by it.
 */
let leanT = 0;
let frameK = 0;
const LAMP_WIDE = 1.1;
/** Where the shot looks: the well, a little above it for the windows when wide. */
const LAMP_FOCUS_WIDE: [number, number] = [21 * TILE, 13.2 * TILE];
const LAMP_FOCUS_NEAR: [number, number] = [21 * TILE, 14.2 * TILE];

function updateLampShot(dt: number) {
  const on = lampT > 0 && map.id === 'village';
  frameK += ((on ? 1 : 0) - frameK) * (1 - Math.exp(-dt * (on ? 1.2 : 3)));
  if (frameK < 0.002) frameK = 0;
  // The lean waits for the windows, and a breath after them.
  leanT = on && kitchenT >= 99 ? Math.min(1, leanT + dt / LAMP.seconds) : on ? leanT : 0;
}

function leanEase(): number {
  return 1 - (1 - leanT) * (1 - leanT) * (1 - leanT);
}

/** The lean of the last page, or 0 when the camera is its own. */
function lampZoom(): number {
  if (lampT <= 0) return 0;
  if (map.id !== 'village') return 1.06 + (LAMP.zoom - 1.06) * (1 - (1 - lampT) ** 3);
  // Lean, but never so far that the people at the well leave the frame.
  return LAMP_WIDE + (Math.min(LAMP.zoom, 1.3) - LAMP_WIDE) * leanEase();
}

/** The camera's target for the last page, blended in from the player's own. */
function lampFocus(px: number, py: number): [number, number] {
  if (frameK <= 0) return [px, py];
  const k = leanEase();
  const fx = LAMP_FOCUS_WIDE[0] + (LAMP_FOCUS_NEAR[0] - LAMP_FOCUS_WIDE[0]) * k;
  const fy = LAMP_FOCUS_WIDE[1] + (LAMP_FOCUS_NEAR[1] - LAMP_FOCUS_WIDE[1]) * k;
  return [px + (fx - px) * frameK, py + (fy - py) * frameK];
}

// ---------------------------------------------------------------- the ending's other shots
//
// Three more composed frames: the ring at the well while the verdict is
// said; the cairn, the moment the stone is laid on it; and, as the line says
// the village lights its first lamps, the camera leaving the pass westward
// down the road, through a dip, into the village itself, still travelling
// west, while its lamps and windows come on one at a time ahead of it. Back
// on the pass for Carmen's last word, and the camera is the player's again.

let ringK = 0;
/** The ring's middle, held a little low so the box under it never hides a face. */
const RING_FOCUS: [number, number] = [21 * TILE, 16.1 * TILE];
let passK = 0;
/** The cairn's face, in road pixels (the camera centres a tile on its target). */
const CAIRN_FOCUS: [number, number] = [CAIRN_AT[0] * TILE, CAIRN_AT[1] * TILE - 12];
const VISTA_LINE = NODES['c10.apacheta.lay']?.lines.findIndex((l) => /first lamps/i.test(l.text)) ?? -1;
/**
 * The village from the pass: its own camera, drifting from the lower houses
 * (whose windows are the first to wake) up toward the well, where the four
 * kitchens nearest it are still dark, waiting for the page.
 */
const vcam = new Camera();
const VISTA_FROM: [number, number] = [30 * TILE, 23.4 * TILE];
const VISTA_TO: [number, number] = [21.5 * TILE, 14.4 * TILE];
const VISTA_DRIFT = 7;
/** Seconds into the pan west, when the dip starts to come down. */
const VISTA_DIP = 1.1;
let vistaT = -1; // seconds since the line began; -1 when not running
let vistaClock = 0; // seconds the village has been on screen
let vistaOn = false;
let vistaFade = 0;
let vistaFadeShown = false;

const smooth01 = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

function setVista(on: boolean) {
  vistaOn = on;
  vistaClock = 0;
  // A cut, under the dip: the light belongs to the place on screen at once.
  // Back on the pass the sun has gone the way the line said it went, so the
  // pass keeps the village's lamplit dusk rather than its gold.
  const after = !on && pastVista();
  endLight.gold = on || after ? 0 : 1;
  endLight.lamp = on || after ? 1 : 0;
  renderer.setFires((fireCells[on ? 'village' : map.id] ?? []).map(([fx, fy]) => [fx, fy]));
}

/** The lamps line has been read: from here the evening on the pass is lamplit. */
function pastVista(): boolean {
  return textbox.currentNode !== 'c10.apacheta.lay' || textbox.currentLine > VISTA_LINE;
}

/** The map and camera the frame is drawn from: the village during the vista. */
function shownMap(): TileMap {
  return vistaOn ? (maps['village'] ?? map) : map;
}
function shownCam(): Camera {
  return vistaOn ? vcam : camera;
}

/** 0..1: in the vista, lamps and windows come on one at a time, nearest the camera's start first. */
function vistaWake(x: number, y: number): number {
  if (!vistaOn) return 1;
  const far = Math.hypot(x - VISTA_FROM[0], y - VISTA_FROM[1]) / (18 * TILE);
  return smooth01((vistaClock - 0.6 - Math.min(1, far) * 3.6) / 0.5);
}

function updateShots(dt: number) {
  const node = textbox.currentNode;
  const line = textbox.currentLine;
  const toward = (v: number, on: boolean, rateIn: number, rateOut: number) => {
    const n = v + ((on ? 1 : 0) - v) * (1 - Math.exp(-dt * (on ? rateIn : rateOut)));
    return n < 0.002 ? 0 : n > 0.998 && on ? 1 : n;
  };
  ringK = toward(ringK, map.id === 'village' && textbox.isOpen && /^c10\.(verdict|her\.)/.test(node), 1.4, 1.2);
  const laying = map.id === 'east-road' && node === 'c10.apacheta.lay';
  passK = toward(passK, laying && line >= STONE_LINE, 1.1, 1.0);
  tickBajada(toward);

  // The vista runs while its line is up, and lets go the moment it is not.
  const onLine = laying && line === VISTA_LINE;
  if (onLine && vistaT < 0) vistaT = 0;
  if (!onLine) vistaT = -1;
  let fadeWant = 0;
  if (vistaT >= 0) {
    vistaT += dt;
    if (!vistaOn) {
      fadeWant = vistaT > VISTA_DIP ? 1 : 0;
      if (vistaFade > 0.985) setVista(true);
    }
  } else if (vistaOn) {
    fadeWant = 1;
    if (vistaFade > 0.985) setVista(false);
  }
  if (vistaOn) {
    vistaClock += dt;
    // Slow at both ends: it lingers on the first windows, and arrives at the well.
    const k = smooth01(vistaClock / VISTA_DRIFT);
    const vm = shownMap();
    vcam.follow(
      VISTA_FROM[0] + (VISTA_TO[0] - VISTA_FROM[0]) * k,
      VISTA_FROM[1] + (VISTA_TO[1] - VISTA_FROM[1]) * k,
      vm.w,
      vm.h,
    );
  }
  vistaFade += (fadeWant - vistaFade) * (1 - Math.exp(-dt * 6.5));
  if (fadeWant === 1 && vistaFade > 0.99) vistaFade = 1;
  if (vistaFade > 0.002) {
    fadeEl.style.opacity = String(vistaFade);
    // The dip is the camera's, not the words': the line stays readable over it.
    textboxEl.style.zIndex = '1';
    vistaFadeShown = true;
  } else if (vistaFadeShown) {
    vistaFade = 0;
    fadeEl.style.opacity = '0';
    textboxEl.style.zIndex = '';
    vistaFadeShown = false;
  }
}

/**
 * La Bajada, the descent between the Andes and the Pacific: the light and
 * the band change on the way down (the coast's garúa laid over the puna's
 * dust by how far down you are, the tune handed to the coast's region at
 * the halfway seat), and sitting on the stone seat there the camera looks
 * down to the first strip of sea while Nani says, once, what she did here.
 */
let seatK = 0;
const SEAT_VIEW_PX: [number, number] = [BAJADA_VIEW[0] * TILE, BAJADA_VIEW[1] * TILE];
function tickBajada(toward: (v: number, on: boolean, rateIn: number, rateOut: number) => number) {
  const here = map.id === 'la-bajada';
  const k = here ? bajadaDescent(player.renderPos()[1] / TILE) : 0;
  renderer.setMoodBlend(here ? moodFor('la-caleta') : null, k * 0.85);
  if (here) audio.setRegion(regionFor(k >= 0.5 ? 'la-caleta' : 'la-bajada'));
  const [px, py] = player.occupies();
  const onSeat =
    here && sitting && Math.abs(px - BAJADA_SEAT[0]) + Math.abs(py - BAJADA_SEAT[1]) === 1;
  seatK = toward(seatK, onSeat && sitTotal > 0.6, 0.9, 1.6);
  if (onSeat && sitTotal > 2.4 && !state.has('bajada.nani')) {
    state.set('bajada.nani');
    // Her line rises the way a seat's thoughts do, but in her own words.
    sitThoughts.show(BAJADA_NANI);
  }
}

/** Where the ending points the camera, blended in from the player's own frame. */
function endFocus(px: number, py: number): [number, number] {
  let [x, y] = lampFocus(px, py);
  if (seatK > 0) {
    x += (SEAT_VIEW_PX[0] - x) * seatK;
    y += (SEAT_VIEW_PX[1] - y) * seatK;
  }
  if (ringK > 0) {
    x += (RING_FOCUS[0] - x) * ringK;
    y += (RING_FOCUS[1] - y) * ringK;
  }
  if (passK > 0) {
    // On the line about the lamps the camera sets off down the road toward them.
    const pan = vistaT >= 0 && !vistaOn ? -5 * TILE * Math.min(1, vistaT / 1.3) ** 2 : 0;
    x += (CAIRN_FOCUS[0] + pan - x) * passK;
    y += (CAIRN_FOCUS[1] - y) * passK;
  }
  return [x, y];
}

/** How much of the frame the ending composes (the walk lookahead stands down by as much). */
function endFrameK(): number {
  return Math.max(frameK, ringK, passK, seatK);
}

/** The ending's zoom, or 0 when the camera is its own. */
function endZoom(): number {
  if (vistaOn) return 1.12;
  const lz = lampZoom();
  if (lz) return lz;
  if (passK > 0) return 1.06 + 0.4 * passK;
  if (ringK > 0) return 1.06 + 0.1 * ringK;
  return 0;
}

/**
 * The marigold path is walked: with Melitón's costal on your shoulder,
 * every new cell of the lane lets a handful go, and enough of the lane
 * sown finishes the job. Space on the lane does the same by hand.
 */
const PETAL_SOWN = new Set<string>();
/** The lane is fifteen cells, arch to street; a walk down it touches twelve.
 * The last bend (row 11 and below) finishes it once half is sown, so a walk
 * up from the street works as well as a walk down from the arch. */
const PETAL_ENOUGH = 12;
const PETAL_BEND_Y = 11;
function petalStep(x: number, y: number) {
  if (map.id !== 'oaxaca' || !state.has('c9.path.task') || state.has('c9.path.laid')) return;
  if (map.ground(x, y).t !== 'petalpath') return;
  const k = `${x},${y}`;
  if (!PETAL_SOWN.has(k)) {
    PETAL_SOWN.add(k);
    renderer.burst(x * TILE + TILE / 2, y * TILE + TILE / 2, 'petal', PETALS['oaxaca'] ?? ['#e8862f']);
    // They stay where they fall, heaped at the bends, with a dry rustle.
    const cell = PETAL_LANE.find((c) => c.at[0] === x && c.at[1] === y);
    if (cell && !map.object(x, y) && !map.triggerAt(x, y)) map.setObject(x, y, { t: cell.bend ? 'petalbend' : 'petalheap' });
    audio.rustle(PETAL_SOWN.size / PETAL_ENOUGH);
  }
  const done = PETAL_SOWN.size >= PETAL_ENOUGH || (PETAL_SOWN.size >= PETAL_ENOUGH / 2 && y >= PETAL_BEND_Y);
  if (done && !textbox.isOpen) startNarration('c9.path.lay');
}

/**
 * The traveler's look: Nani's sketch, overlaid with whatever was chosen at
 * the flyleaf (persisted in the save), gilded if the older code is known.
 */
function currentPlayerLook() {
  // The chullo chosen at the flyleaf, or none: what the card showed is what
  // walks out of it. (It used to show the traveler bareheaded and then put
  // a gold chullo on them the moment the game began.)
  const { hat: chosenHat, ...strokes } = state.playerLook ?? {};
  const hat = chosenHat === 'none' ? { hatStyle: 'none' as const } : chosenHat ? { hat: chosenHat } : {};
  const base = { ...PLAYER_LOOK, ...strokes, ...hat };
  /** The golden traveler, for those who remember an older code. */
  return state.has('konami')
    ? { ...base, cloth: '#c8a55b', stripe: '#f2e6d0', hat: '#e8c97a' }
    : base;
}

const playerSprite: Sprite = {
  actor: player,
  sheet: makeSheet(currentPlayerLook()),
  yesSheet: makeYesSheet(currentPlayerLook()),
  rig: 'human',
};

function refreshPlayerSheet() {
  // The charms the road gave ride on the q'epi on the traveler's back.
  charmKey = charmsWorn(state.flagSet()).join(',');
  playerSprite.sheet = withCharms(makeSheet(currentPlayerLook()), charmKey ? (charmKey.split(',') as CharmKind[]) : []);
  playerSprite.yesSheet = makeYesSheet(currentPlayerLook());
}
let charmKey = '';
state.on('changed', () => {
  if (charmsWorn(state.flagSet()).join(',') !== charmKey) refreshPlayerSheet();
});

/** ↑↑↓↓←→←→ on the title screen. Some traditions cross all borders. */
const KONAMI: Dir[] = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right'];
let konamiAt = 0;
/**
 * Entered this session: the journey about to begin wears the gold too. On a
 * fresh title screen with no journal yet, setting the flag saved one: an
 * empty 'unsigned' journal took a shelf slot, Begin then started in another
 * slot where the gold was wiped, and a later Continue skipped the flyleaf.
 */
let konamiThisSession = false;
function feedKonami(d: Dir) {
  if (state.has('konami')) return;
  konamiAt = d === KONAMI[konamiAt] ? konamiAt + 1 : d === 'up' ? 1 : 0;
  if (konamiAt >= KONAMI.length) {
    konamiThisSession = true;
    if (state.hasSave()) state.set('konami');
    else state.markQuietly(['konami']); // kept, unsaved, until a journey begins
    refreshPlayerSheet();
    audio.jingle();
    toasts.show('✦ 30 lives. (You will not need them here.)');
    toasts.show('your poncho remembers an older gold');
  }
}

// Promising mounds for the dig, drawn as sprites so they can appear and go.
const moundSheet = makeMoundSheet();
const mounds = DIG_SPOTS.map((spot) => ({
  spot,
  sprite: { actor: new Actor(spot.at[0], spot.at[1], 'down'), sheet: moundSheet, rig: 'animal' } as Sprite,
}));

/** The papa a dig turns up: held overhead for its line, then up onto the
 * pirca, where its stone (a dressing on papa.N) keeps it for good. */
const papaPop = new PapaPop(() => calmFlash(), (i) => {
  state.set(shelfFlag(i));
  if (map.id !== 'village') return;
  audio.plop();
  const [x, y] = shelfCell(i);
  renderer.puffAt(x, y);
});
let papaClock = 0;
/** Just over the traveler's head, world px: where a dug papa is held up,
 * with a little air between it and the chullo so the two golds part. */
function papaHands(): [number, number] {
  const [px, py] = player.renderPos();
  return [px + TILE / 2, py - 20];
}
/** An undug mound under the traveler's own feet, which the body hides. */
function moundUnderfoot(): [number, number] | null {
  const [px, py] = player.occupies();
  return moundAt(px, py) ? [px, py] : null;
}
renderer.setOverlay((ctx, toScreen, scale) =>
  papaPop.draw(ctx, toScreen, scale, papaHands(), mode === 'play' && !warp ? moundUnderfoot() : null, papaClock, currentPlayerLook().skin),
);
function updatePapas(dt: number) {
  papaClock += dt;
  papaPop.update(dt, state.talk?.node ?? null, papaHands());
  // Held up to the camera, the item-get pose: turned to face out.
  if (papaPop.holding && !player.isMoving && player.dir !== 'down') player.face('down');
  // Dug before the row was drawn, or a tab closed mid-hop: straight up.
  for (const i of papasOwed((f) => state.has(f), DIG_SPOTS.map((s) => s.flag), papaPop.inFlight)) {
    state.set(shelfFlag(i));
  }
}

function moundsHere(): Sprite[] {
  if (map.id !== 'village' || !state.has('dig.invite') || state.has('dig.done')) return [];
  return mounds.filter((m) => !state.has(m.spot.flag)).map((m) => m.sprite);
}

function moundCells(): [number, number][] {
  return moundsHere().map((m) => [m.actor.x, m.actor.y]);
}

function villagersHere(): Villager[] {
  // A villager with a `when` is only in town while it holds (travelers,
  // homecomings). Everyone else simply lives here. The fully night-faded are
  // gone in every sense: undrawn, unclickable, and no longer in the way.
  return villagers.filter((v) => v.def.map === map.id && v.fade > 0.02 && state.check(v.def.when));
}
function spritesHere(): Sprite[] {
  return [playerSprite, ...villagersHere()];
}

function occupied(x: number, y: number, self: Actor): boolean {
  for (const s of spritesHere()) {
    if (s.actor === self) continue;
    // The dog never blocks anyone; it is small and agreeable.
    if (s === dog) continue;
    const [ox, oy] = s.actor.occupies();
    if (ox === x && oy === y) return true;
  }
  return false;
}

function blockedFor(self: Actor): (x: number, y: number) => boolean {
  return (x, y) => map.solid(x, y) || occupied(x, y, self);
}

/** The cells an actor's body is in: where it stands, or both ends of a step. */
function bodyCells(a: Actor): [number, number][] {
  const to = a.occupies();
  return a.isMoving && (a.x !== to[0] || a.y !== to[1]) ? [[a.x, a.y], to] : [to];
}

/**
 * The separation rule: is this cell held by any body but `self`, counting
 * both ends of anyone mid-step? Stepping into a cell its owner is still
 * stepping out of is how two figures came to draw on top of each other.
 * The dog is small and agreeable and never counts.
 */
function heldByOther(x: number, y: number, self: Actor): boolean {
  for (const s of spritesHere()) {
    if (s.actor === self || s === dog) continue;
    for (const [cx, cy] of bodyCells(s.actor)) if (cx === x && cy === y) return true;
  }
  return false;
}

/** The player's own cells, the one thing no walker may ever enter. */
function playerHolds(x: number, y: number): boolean {
  return bodyCells(player).some(([cx, cy]) => cx === x && cy === y);
}

/**
 * Where arrivals land on each map: its own spawn and the spawn of every door
 * that leads in. A wandering villager never loiters on one; Abuela Chela
 * used to amble onto the cocina doorstep and stand on the player coming out.
 */
const doorsteps: Record<string, Set<string>> = (() => {
  const out: Record<string, Set<string>> = {};
  const add = (id: string, x: number, y: number) => (out[id] ??= new Set()).add(`${x},${y}`);
  for (const [id, m] of Object.entries(REGION_MAPS)) {
    add(id, m.spawn[0], m.spawn[1]);
    for (const t of m.triggers ?? []) if (t.type === 'door') add(t.to, t.spawn[0], t.spawn[1]);
  }
  return out;
})();
const onDoorstep = (x: number, y: number) => doorsteps[map.id]?.has(`${x},${y}`) ?? false;

/**
 * Nobody shares a tile. A villager who finds itself standing on the player
 * or on another villager (a traveler who appeared on a spot someone had
 * wandered into, a reload that stood the player on Sun-hee) steps to the
 * nearest free cell. Rare, and a one-tile hop beats two bodies in one place.
 */
function unstack() {
  // The player claims first, then anyone frozen in a conversation or
  // mid-step: whoever is standing idle on a taken cell is the one who hops.
  // (Walking the list in draw order once let a villager claim the cell and
  // the player, coming later, be skipped, so nobody moved at all.)
  const rank = (s: Sprite) => (s === playerSprite ? 0 : s.actor.frozen || s.actor.isMoving ? 1 : 2);
  const here = [...spritesHere()].sort((a, b) => rank(a) - rank(b));
  const taken = new Set<string>();
  for (const s of here) {
    if (s === dog) continue;
    const [x, y] = s.actor.occupies();
    const key = `${x},${y}`;
    if (!taken.has(key) || s === playerSprite || s.actor.frozen || s.actor.isMoving) {
      taken.add(key);
      continue;
    }
    const free = nearestFree(x, y, (cx, cy) => taken.has(`${cx},${cy}`) || onDoorstep(cx, cy));
    if (free) {
      s.actor.placeAt(free[0], free[1], s.actor.dir);
      taken.add(`${free[0]},${free[1]}`);
    }
  }
}

/** Breadth-first from (x, y) for the nearest standable cell within 4 steps. */
function nearestFree(x: number, y: number, avoid: (x: number, y: number) => boolean): [number, number] | null {
  const seen = new Set<string>([`${x},${y}`]);
  let ring: [number, number][] = [[x, y]];
  for (let d = 0; d < 4; d++) {
    const next: [number, number][] = [];
    for (const [cx, cy] of ring) {
      for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]] as const) {
        const nx = cx + dx;
        const ny = cy + dy;
        const k = `${nx},${ny}`;
        if (seen.has(k) || !map.inBounds(nx, ny) || map.solid(nx, ny)) continue;
        seen.add(k);
        if (!avoid(nx, ny)) return [nx, ny];
        next.push([nx, ny]);
      }
    }
    ring = next;
  }
  return null;
}

// ---------------------------------------------------------------- personal space
//
// A body is two tiles tall: it stands on its cell and its head fills the cell
// above. Two people one directly above the other therefore draw as one pile,
// the lower one's head over the upper one's chest, even on separate cells
// (Aurelio at the well, Sun-hee at her stall, the fishers at the Caleta
// stalls). So the rule is wider than "one body per cell": a body's footprint
// is its cell and the cell above, and footprints may not meet. Wanderers keep
// it on their own feet (they never step in directly above or below anybody);
// a conversation keeps it by settling the two speakers side by side
// (settleForTalk). The dog is knee-high and exempt, as everywhere.

/** Would a body standing on (x, y) stand directly above or below another? */
function crowdsSomeone(x: number, y: number, self: Actor): boolean {
  return heldByOther(x, y - 1, self) || heldByOther(x, y + 1, self);
}

/** Can a body settle on (x, y) at all: open floor, not a doorway or an
 * arrival cell, and nothing painted over the figure (see stand.ts). */
function cleanStand(x: number, y: number): boolean {
  if (!map.inBounds(x, y) || map.solid(x, y) || map.triggerAt(x, y) || onDoorstep(x, y)) return false;
  return !renderer.coversBody(map, x, y);
}

/**
 * Scripted steps still to take, per actor, for a talk's settling: walked one
 * at a time as each lands (see landHeldSteps), then a turn to face.
 */
const settleSteps = new Map<Actor, { steps: Dir[]; face: Dir }>();

/** Is a settle still walking someone into place? The player waits for it. */
function settling(): boolean {
  return settleSteps.size > 0;
}

/**
 * Two people about to talk one above the other draw as one pile, so they
 * settle side by side on one row first, orthogonally adjacent and facing
 * (stand.ts planSettle has the options and their order). Every cell anyone
 * is walked onto is clean. The villager moves only when free to; a seated,
 * stationed or staged one holds their place and the player goes round. A
 * villager posted to one spot (range 0: a stall, a doorway) steps back to it
 * after the talk. With nowhere clean to go they lean apart a little instead.
 */
function settleForTalk(v: Villager) {
  if (v === dog) return;
  const npcMay =
    !v.actor.isMoving && !v.seated && v.actor.pose !== 'sit' && !stagedControls(v) && !stationControls(v);
  const plan = planSettle(
    {
      passable: (x, y) => map.inBounds(x, y) && !map.solid(x, y) && !map.triggerAt(x, y),
      clean: cleanStand,
      held: (x, y) =>
        spritesHere().some(
          (o) => o !== dog && o.actor !== player && o.actor !== v.actor && bodyCells(o.actor).some(([cx, cy]) => cx === x && cy === y),
        ),
    },
    player.occupies(),
    v.actor.occupies(),
    npcMay && !player.isMoving,
  );
  if (plan.kind === 'none') return;
  if (plan.kind === 'lean') {
    const [, py] = player.occupies();
    const [, ny] = v.actor.occupies();
    const lower = py > ny ? player : v.actor;
    const upper = lower === player ? v.actor : player;
    lower.nudge = [-TALK_LEAN, 2];
    upper.nudge = [TALK_LEAN, 0];
    return;
  }
  for (const m of plan.moves) {
    const a = m.who === 'player' ? player : v.actor;
    settleSteps.set(a, { steps: [...m.steps], face: m.who === 'player' ? plan.playerFace : plan.npcFace });
    if (m.who === 'npc' && v.def.range === 0) {
      const [hx, hy] = v.actor.occupies();
      v.postBack = { at: [hx, hy], dir: v.def.sits ?? 'down' };
    }
  }
  // Whoever is not walked anywhere turns to face as the other arrives.
  if (!settleSteps.has(player)) player.face(plan.playerFace);
  if (!settleSteps.has(v.actor)) v.actor.face(plan.npcFace);
  landHeldSteps(0);
}
/** How far, in logical pixels, each of two cornered speakers leans apart. */
const TALK_LEAN = 6;

/**
 * Finish any step still in the air while the world is held for a
 * conversation (anyone caught mid-stride when the talk began used to hang
 * between two cells for the whole of it), and walk a talk's settling steps,
 * one as each lands. Nothing else starts.
 */
function landHeldSteps(dt: number) {
  for (const s of spritesHere()) {
    if (s.actor.isMoving) s.actor.update(dt, { intent: null, blocked: () => true });
  }
  for (const [a, plan] of settleSteps) {
    if (a.isMoving) continue;
    const next = plan.steps.shift();
    if (!next) {
      a.face(plan.face);
      settleSteps.delete(a);
      continue;
    }
    // The cell was clean when the plan was made; if a walker has since
    // stepped into it, stop here rather than walk into them.
    const [tx, ty] = stepFrom(...a.occupies(), next);
    if (heldByOther(tx, ty, a) || map.solid(tx, ty)) {
      // Into the place the other speaker is leaving: wait for them to land.
      const partner = [...settleSteps.keys()].find((o) => o !== a);
      if (partner && bodyCells(partner).some(([cx, cy]) => cx === tx && cy === ty)) {
        plan.steps.unshift(next);
        continue;
      }
      a.face(plan.face);
      settleSteps.delete(a);
      continue;
    }
    a.stepTo(next, plan.steps.length === 0 ? plan.face : undefined);
  }
}

// ---------------------------------------------------------------- giving way
//
// People step off the player's path rather than stand in it: a companion
// who has ended up ahead of you on a road, a villager parked on the red
// thread, anyone you keep walking into. They step sideways to where you are
// going, never along it, so nobody mirrors your sidestep across the road.

/** Which way the player's feet are going this frame, or null at rest. */
let walkHeading: Dir | null = null;
/** The cell the player has been pushing into, and how many knocks running. */
let pushCell: [number, number] | null = null;
let pushKnocks = 0;
/** When the last knock landed, on feetClock. */
let pushAt = 0;
/**
 * Game seconds, for timings that must keep pace with the feet. Knocks come
 * every BUMP_DUR of game time, so a wall-clock window between them never
 * held on a device drawing six frames a second: the knocks never added up,
 * and a villager parked on the plaza road never made way (r3 fresh).
 */
let feetClock = 0;
/** Bodies mid-way through a step out of the player's way. */
const yielding = new Set<Actor>();

/**
 * Does (x, y) lie on the player's way for `v`: the next cells of a click
 * walk that is not to them, the red thread laid past them (not to them),
 * or the cell the player keeps walking into with the keys?
 */
function inPlayersWay(v: Villager, x: number, y: number): boolean {
  if (autoGoal && autoGoal.npc !== v && autoPath.slice(0, 4).some(([ax, ay]) => ax === x && ay === y)) return true;
  if (renderer.threadOut && threadLast && threadAim !== v && map.id === threadAimMap) {
    const tiles = threadLast.tiles;
    const [px, py] = player.occupies();
    let from = tiles.findIndex(([tx, ty]) => tx === px && ty === py);
    if (from < 0) from = 0;
    for (let i = from + 1; i < Math.min(tiles.length - 1, from + 9); i++) {
      if (tiles[i]![0] === x && tiles[i]![1] === y) return true;
    }
  }
  return !!pushCell && pushCell[0] === x && pushCell[1] === y && pushKnocks >= 3 && feetClock - pushAt < 0.5;
}

/** Seconds the player stands still in someone's column before they make room. */
const STACK_PATIENCE = 1.1;
/** Who is leaning apart from the idle player for want of room, if anyone. */
let idleLean: Villager | null = null;
/** The idle lean lets go as soon as the two are no longer one above the other. */
function releaseIdleLean() {
  const v = idleLean;
  if (!v || talkingTo === v) return;
  const [cx, cy] = v.actor.occupies();
  const [px, py] = player.occupies();
  if (!player.isMoving && v.def.map === map.id && cx === px && Math.abs(cy - py) === 1) return;
  v.actor.nudge = [0, 0];
  player.nudge = [0, 0];
  idleLean = null;
}

/**
 * The player stopped a row above or below somebody and stayed: two figures
 * drawn as one pile, the lower head over the upper chest (g1: on Faustino at
 * his fire after his talk, still facing him, so he "waited to be talked to"
 * forever). Whoever is free to move takes one step sideways after a moment,
 * turns to the player, and a posted one comes back to their post once the
 * player has gone. The seated, the staged and the stationed hold their place.
 */
function makeRoomForIdlePlayer(v: Villager): boolean {
  if (v === dog || v.seated || v.actor.pose === 'sit' || v.actor.isMoving || v === talkingTo) return false;
  if (v.def.sprite) return false;
  if (player.isMoving || player.frozen || player.idleT < STACK_PATIENCE) return false;
  const [cx, cy] = v.actor.occupies();
  const [px, py] = player.occupies();
  if (cx !== px || Math.abs(cy - py) !== 1) return false;
  const d = yieldStep(v.actor, () => false);
  if (!d) {
    // Hemmed in (a wall, a fire, a tent): the two lean apart instead, as a
    // cornered talk does, until the player moves on.
    if (idleLean !== v) {
      const lower = py > cy ? player : v.actor;
      const upper = lower === player ? v.actor : player;
      lower.nudge = [-TALK_LEAN, 2];
      upper.nudge = [TALK_LEAN, 0];
      idleLean = v;
    }
    return false;
  }
  if (v.def.range === 0 && !v.postBack) v.postBack = { at: [cx, cy], dir: v.def.sits ?? v.actor.dir };
  v.actor.stepTo(d, towardPlayer(stepFrom(cx, cy, d)));
  yielding.add(v.actor);
  return true;
}

/**
 * The person who just made room from the cell the player faces: Space still
 * finds them, a step to the side, rather than the ground they left.
 */
function steppedAsideFrom(fx: number, fy: number): Villager | null {
  const now = performance.now();
  const [px, py] = player.occupies();
  for (const v of villagersHere()) {
    const l = v.actor.left[v.actor.left.length - 1];
    if (!l || l.x !== fx || l.y !== fy || now - l.at > 6000 || v.actor.isMoving) continue;
    const [x, y] = v.actor.occupies();
    if (Math.abs(x - px) <= 1 && Math.abs(y - py) <= 1) return v;
  }
  return null;
}

/** How long the knock lasts before held feet step round a lone thing, in game seconds. */
const SLIDE_AFTER = 0.15;
/** The way the player's last step went, for the slide's choice of side. */
let lastStepDir: Dir | null = null;
function stepDirBetween(a: [number, number], b: [number, number]): Dir | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (Math.abs(dx) + Math.abs(dy) !== 1) return null;
  return dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
}

/**
 * A held key into a lone rock, cactus or tree, or a small clump of loose
 * things (a tree and its brick stack, a villager by a pot): one knock (the
 * lean says "something is here", and Space still reads it), then, still
 * held, the feet step round it and carry on (engine/slide.ts). Walls and
 * anything wider stay solid, and a seat is never slid past. A person gets
 * a second knock first, since the first is usually the hello, and the one
 * the chip or the thread is about is never walked round at all. True when
 * it stepped.
 */
function slideIfSnagged(held: Dir): boolean {
  if (player.isMoving || player.frozen) return false;
  const [px, py] = player.occupies();
  const [ox, oy] = stepFrom(px, py, held);
  // Only once a knock against this very thing has landed, still pushing.
  const since = feetClock - pushAt;
  if (!pushCell || pushCell[0] !== ox || pushCell[1] !== oy || since < SLIDE_AFTER || since > 0.45) return false;
  const body = (x: number, y: number) => heldByOther(x, y, player);
  if (body(ox, oy) && pushKnocks < 2) return false;
  const lead = taskLead();
  const meantPerson = (x: number, y: number) =>
    villagersHere().some((v) => {
      if (v !== threadAim && v.def.id !== lead) return false;
      return bodyCells(v.actor).some(([cx, cy]) => cx === x && cy === y);
    });
  const side = slideAround(
    {
      solid: (x, y) => !map.inBounds(x, y) || map.solid(x, y) || body(x, y),
      free: (x, y) =>
        map.inBounds(x, y) && !map.solid(x, y) && !map.triggerAt(x, y) && !heldByOther(x, y, player),
      loose: (x, y) => {
        if (body(x, y)) return true;
        if (!map.inBounds(x, y) || map.ground(x, y).solid) return false;
        const o = map.object(x, y);
        return !!o?.solid && o.t !== 'blocked' && !renderer.isBuildingKind(o.t) && !WALL_KIND.test(o.t);
      },
      meant: (x, y) => sitKindsOn(map.id).has(map.object(x, y)?.t ?? '') || meantPerson(x, y),
    },
    [px, py],
    held,
    lastStepDir,
  );
  if (!side) return false;
  player.stepTo(side, held);
  pushCell = null;
  pushKnocks = 0;
  return true;
}

/** One sideways step out of the player's way, if they are in it and there is room. */
function giveWay(v: Villager): boolean {
  if (v === dog || v.seated || v.actor.pose === 'sit' || v.actor.isMoving || v === talkingTo) return false;
  const [cx, cy] = v.actor.occupies();
  if (!inPlayersWay(v, cx, cy)) return false;
  const d = yieldStep(v.actor, (x, y) => inPlayersWay(v, x, y));
  if (!d) return false;
  // A posted villager comes back to their post once the way is clear.
  if (v.def.range === 0 && !v.postBack) v.postBack = { at: [cx, cy], dir: v.def.sits ?? v.actor.dir };
  v.actor.stepTo(d, towardPlayer(stepFrom(cx, cy, d)));
  yielding.add(v.actor);
  pushKnocks = 0;
  return true;
}

/**
 * The step that takes a body out of the player's way: off the way itself
 * and out of the lane ahead, across the player's heading first and the
 * side away from them first, onto open floor nobody holds or stands a row
 * off from, not a doorway and not under a prop's paint.
 */
function yieldStep(a: Actor, onWay: (x: number, y: number) => boolean): Dir | null {
  const [cx, cy] = a.occupies();
  const [px, py] = player.occupies();
  const heading = walkHeading ?? player.dir;
  const across = (d: Dir) => ((heading === 'up' || heading === 'down') === (d === 'left' || d === 'right') ? 0 : 1);
  const away = (d: Dir) => {
    const [x, y] = stepFrom(cx, cy, d);
    return Math.abs(x - px) + Math.abs(y - py);
  };
  const dirs: Dir[] = ['left', 'right', 'up', 'down'];
  dirs.sort((p, q) => across(p) - across(q) || away(q) - away(p));
  for (const d of dirs) {
    const [x, y] = stepFrom(cx, cy, d);
    if (onWay(x, y) || aheadOfPlayer([x, y]) === 'lane') continue;
    if (heldByOther(x, y, a) || crowdsSomeone(x, y, a) || playerHolds(x, y)) continue;
    if (!cleanStand(x, y)) continue;
    return d;
  }
  return null;
}

/**
 * Where a cell lies against the way the player is walking: 'lane' when it
 * is straight ahead within three steps, 'beside' when it is a row off that
 * lane, null when behind, far, or the player is standing still.
 */
function aheadOfPlayer([x, y]: [number, number]): 'lane' | 'beside' | null {
  if (!walkHeading) return null;
  const [px, py] = player.occupies();
  const [hx, hy] = DIR_VEC[walkHeading];
  const along = (x - px) * hx + (y - py) * hy;
  const perp = Math.abs((x - px) * hy - (y - py) * hx);
  if (along < 1 || along > 3) return null;
  return perp === 0 ? 'lane' : perp === 1 ? 'beside' : null;
}

/** Which way someone on (x, y) turns to look at the player. */
function towardPlayer([x, y]: [number, number]): Dir {
  const [px, py] = player.occupies();
  const dx = px - x;
  const dy = py - y;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
}

/**
 * Is the player walking up to this villager with the keys? Within three
 * steps, facing them, and on their row or column give or take one: the way
 * a person heading for you looks. They wait for you then, as the click-to-walk
 * path already made them do; Petro took five tries and Mang Ben drifted off
 * mid-approach while they ambled on regardless.
 */
function approachedByKeys(v: Villager): boolean {
  const [ax, ay] = v.actor.occupies();
  const [px, py] = player.occupies();
  const dx = ax - px;
  const dy = ay - py;
  const d = Math.abs(dx) + Math.abs(dy);
  if (d === 0 || d > 3) return false;
  const [fx, fy] = DIR_VEC[player.dir];
  const ahead = fx * dx + fy * dy;
  const aside = Math.abs(fx !== 0 ? dy : dx);
  return ahead > 0 && aside <= 1;
}

function updateVillager(v: Villager, dt: number) {
  if (v.actor.frozen) return;

  // The dog, once befriended, has one job: be nearby.
  if (v === dog && state.has('allqu.friend')) {
    const dx = player.x - v.actor.x;
    const dy = player.y - v.actor.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    let intent: Dir | null = null;
    // Stopped beside someone, the player is about to talk: the dog steps
    // off their feet and out of the cell the player faces, and waits a
    // tile or two off instead of pressing back in.
    const company = player.isMoving ? null : personBesidePlayer();
    if (company) {
      const [cx, cy] = company.actor.occupies();
      const [fx, fy] = player.facingCell();
      const inTheWay = (x: number, y: number) => Math.abs(x - cx) + Math.abs(y - cy) <= 1 || (x === fx && y === fy);
      const [ax, ay] = v.actor.occupies();
      if (!v.actor.isMoving && inTheWay(ax, ay)) {
        const blocked = blockedFor(v.actor);
        const steps: [Dir, number, number][] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]];
        const out = steps.find(([, sx, sy]) => {
          const nx = ax + sx;
          const ny = ay + sy;
          return !blocked(nx, ny) && !inTheWay(nx, ny) && (nx !== player.x || ny !== player.y) &&
            Math.abs(nx - player.x) + Math.abs(ny - player.y) <= 3;
        });
        intent = out?.[0] ?? null;
      } else if (dist > 3) {
        intent = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      }
      const [px, py] = player.occupies();
      v.actor.update(dt, { intent, blocked: (x, y) => map.solid(x, y) || (x === px && y === py) || inTheWay(x, y) });
      return;
    }
    if (dist > 1) {
      intent =
        Math.abs(dx) >= Math.abs(dy)
          ? dx > 0
            ? 'right'
            : 'left'
          : dy > 0
            ? 'down'
            : 'up';
    }
    const [px, py] = player.occupies();
    v.actor.update(dt, {
      intent,
      blocked: (x, y) => map.solid(x, y) || (x === px && y === py),
    });
    return;
  }

  // A stationed villager is walked by the custom's own code, not the leash.
  if (stagedControls(v) || stationControls(v)) return;

  // Stepped aside (to talk, or out of the player's way) from a post: back
  // to it once the cell is clear, on their own feet.
  if (v.postBack) {
    const [hx, hy] = v.postBack.at;
    const [ax, ay] = v.actor.occupies();
    if (v.actor.isMoving) {
      v.actor.update(dt, { intent: null, blocked: () => true });
      return;
    }
    if (ax === hx && ay === hy) {
      v.actor.face(v.postBack.dir);
      v.postBack = null;
      return;
    }
    if (Math.abs(ax - hx) + Math.abs(ay - hy) > 4) {
      v.postBack = null; // moved on by something else (a door, the staging)
      return;
    }
    // Not while that would stand them over (or under) somebody (the player
    // is usually still right there, a row off, and stepping back would only
    // rebuild the pile the settle took apart), nor back into the way.
    if (heldByOther(hx, hy, v.actor) || crowdsSomeone(hx, hy, v.actor) || inPlayersWay(v, hx, hy)) return;
    const path = pathBetween([ax, ay], hx, hy, blockedFor(v.actor));
    const next = path?.[0];
    if (next && !heldByOther(next[0], next[1], v.actor)) {
      const d: Dir = next[0] > ax ? 'right' : next[0] < ax ? 'left' : next[1] > ay ? 'down' : 'up';
      v.actor.stepTo(d, path!.length === 1 ? v.postBack.dir : undefined);
    }
    return;
  }

  // In the player's way: step off it, sideways to where they are going.
  if (yielding.has(v.actor)) {
    if (v.actor.isMoving) {
      v.actor.update(dt, { intent: null, blocked: () => true });
      return;
    }
    yielding.delete(v.actor);
  }
  if (giveWay(v)) return;
  if (makeRoomForIdlePlayer(v)) return;

  if (v.def.range === 0 || dev.freezeWander) return;
  const nk = sceneFor(map.id) === 'interior' ? 0 : nightLevel(dayT);
  const blocked = blockedFor(v.actor);

  // Golden hour: those with a claimed seat amble over, settle, and stay
  // until night deepens or morning. They talk seated; dialogue freezes them.
  if (v.seat && nk >= sitAt(v) && nk < fadeAt(v)) {
    const [tx, ty] = v.seat.at;
    const [cx, cy] = v.actor.occupies();
    if (v.seated) return;
    if (cx === tx && cy === ty) {
      if (v.actor.isMoving) {
        v.actor.update(dt, { intent: null, blocked });
        return;
      }
      v.actor.face(v.seat.dir);
      v.actor.pose = 'sit';
      v.seated = true;
      return;
    }
    v.actor.update(dt, { intent: stepToward(v.actor, tx, ty, blocked), blocked });
    return;
  }
  if (v.seated) {
    v.actor.pose = 'none';
    v.seated = false;
  }

  // Deep night, for those about to fade: stand still and say goodnight.
  if (!v.keeper && nk > fadeAt(v)) return;

  // Night owls re-center their leash on the nearest lamp, so whoever stays
  // up stands in the light; by day the leash is home, as it always was.
  const gathering = nk > sitAt(v) && v.glow !== null;
  const [hx, hy] = gathering && v.glow ? v.glow : v.def.pos;
  const r = gathering ? Math.max(v.def.range, 2) : v.def.range;
  const [ax, ay] = v.actor.occupies();
  const outside = ax < hx - r || ax > hx + r || ay < hy - r || ay > hy + r;
  // An amble never ends behind a tall prop's head (a lamp, a crane, a
  // canopy), nor anywhere a prop is painted over the figure (cleanStand),
  // nor a row above or below somebody.
  // Their own home cell is always theirs: a vendor's place behind the stall
  // is behind the stall on purpose (Rosa at her pot, Marisol, Sun-hee).
  const home = (x: number, y: number) => x === v.def.pos[0] && y === v.def.pos[1];
  const leash = (x: number, y: number) =>
    x < hx - r || x > hx + r || y < hy - r || y > hy + r || (!cleanStand(x, y) && !home(x, y)) ||
    crowdsSomeone(x, y, v.actor);
  // Standing in somebody's column, a row off (the player stopped just above
  // or below, or two ambles met): the free one makes room, sideways first.
  // So does anyone who has ended up under a tall prop's paint: the walk to
  // a lamp at dusk is outside the leash and blind to overhangs, and Hana
  // stopped beside the Busan lamp under the crane's crossbeam, drawn sitting
  // on it for the whole of Mr. Gong's scene (g2 bu-gong-01). Before the
  // evening's stillness and before any hold: a pile or a prop through a
  // face is never the place to wait.
  // (A row off the player is left to the holds below: someone the player
  // is walking up to waits for them, and makeRoomForIdlePlayer handles the
  // player who then just stands there.)
  const [cx, cy] = v.actor.occupies();
  const pileWithOther = [cy - 1, cy + 1].some((y) => heldByOther(cx, y, v.actor) && !playerHolds(cx, y));
  if (!outside && !v.actor.isMoving && (pileWithOther || (!cleanStand(cx, cy) && !home(cx, cy)))) {
    const room = (['left', 'right', 'up', 'down'] as Dir[]).find((d) => {
      const [sx, sy] = stepFrom(cx, cy, d);
      return !blocked(sx, sy) && !leash(sx, sy);
    });
    if (room) {
      v.actor.stepTo(room);
      yielding.add(v.actor);
      return;
    }
  }
  // Deep evening: the wandering stops. People stand where the hour has led
  // them (lamplight, mostly), finishing conversations as the village settles.
  if (nk > 0.6 && !outside) return;
  // Someone the player has clicked on and is walking toward finishes the
  // step they are on and waits there, the way a person does when hailed.
  // So does the person the red thread was just laid to, so its end still
  // finds them beside it (Mr. Gong drifted to the diagonal, by a crate).
  const threadHeld = v === threadAim && (renderer.threadOut || performance.now() - threadShownAt < THREAD_HOLD_MS);
  // And so does the person the open task is about, while the player is in
  // sight of them: Rosa is ladling soup, not touring the square, and a click
  // aimed at her used to land on the grass she had just left.
  const [lx, ly] = player.occupies();
  const taskHeld = v.def.id === taskLead() && Math.abs(ax - lx) <= 10 && Math.abs(ay - ly) <= 7;
  if ((autoGoal?.npc === v || approachedByKeys(v) || threadHeld || taskHeld) && !outside) {
    v.actor.update(dt, { intent: null, blocked });
    return;
  }
  // Walking home from outside the leash never steps in a row above or below
  // the player: Faustino made room, then walked straight back under them.
  const homeBlocked = (x: number, y: number) => blocked(x, y) || playerHolds(x, y - 1) || playerHolds(x, y + 1);
  v.think -= dt;
  if (v.think <= 0) {
    // Outside the leash (walking to the lamp, or home at dawn): head for the
    // center. Inside: mostly stand around, occasionally amble. Village time.
    v.want = outside
      ? stepToward(v.actor, hx, hy, homeBlocked)
      : Math.random() < 0.4
        ? ((['up', 'down', 'left', 'right'] as Dir[])[Math.floor(Math.random() * 4)] ?? null)
        : null;
    v.think = 1.0 + Math.random() * 2.8;
  }
  // A row off the player and not held for them: make room, sideways first.
  if (!outside && !v.actor.isMoving && crowdsSomeone(cx, cy, v.actor)) {
    const room = (['left', 'right', 'up', 'down'] as Dir[]).find((d) => {
      const [sx, sy] = stepFrom(cx, cy, d);
      return !blocked(sx, sy) && !leash(sx, sy);
    });
    if (room) {
      v.want = room;
      v.think = 0.35; // one step, then village time again
    }
  }
  v.actor.update(dt, { intent: v.want, blocked: outside ? homeBlocked : (x, y) => blocked(x, y) || leash(x, y) });
}

// ---------------------------------------------------------------- doors
//
// Two transitions. Doors within a region iris: the classic circle wipe,
// closing on where you were and opening on where you are. Crossing INTO a
// new region is a journey: fade out, hold on a quiet card with the place's
// name and how you got there (in Nani's route words), then arrive. The road
// between chapters should feel like distance, not like a cut.

const IRIS_DUR = 0.3;
const JOURNEY_OUT = 0.5;
const JOURNEY_HOLD = 2.6;
/** When, into the hold, the card's stamp is filed into its passport frame. */
const JOURNEY_FILE = 1.5;
const JOURNEY_IN = 0.7;

/** The Route stop that describes arriving at a given map, for journey cards. */
const STOP_BY_MAP: Record<string, string> = {
  'la-caleta': 'la-caleta', ship: 'crossing', shionoura: 'shionoura', busan: 'busan',
  kerala: 'kerala', delhi: 'delhi', zanzibar: 'zanzibar', sicily: 'sicily', oaxaca: 'oaxaca',
};

type Warp = {
  t: number;
  phase: 'out' | 'hold' | 'in';
  to: TriggerDef & { type: 'door' };
  style: 'iris' | 'journey';
  /** The card's stamp has gone into its passport frame. */
  filed?: boolean;
};
let warp: Warp | null = null;

const irisEl = $('iris');
const journeyEl = $('journeycard');

/** Radius (vmax units) that fully clears the screen for the iris hole. */
const IRIS_MAX = 75;

function setIris(k: number) {
  // k = 1 fully open (invisible), k = 0 fully closed (black).
  if (k >= 1) {
    irisEl.style.display = 'none';
    return;
  }
  irisEl.style.display = 'block';
  irisEl.style.boxShadow = `0 0 0 200vmax #17120e`;
  irisEl.style.width = `${IRIS_MAX * 2 * k}vmax`;
  irisEl.style.height = `${IRIS_MAX * 2 * k}vmax`;
}

function startWarp(trig: TriggerDef & { type: 'door' }) {
  if (warp) return;
  const style = regionFor(map.id) !== regionFor(trig.to) ? 'journey' : 'iris';
  warp = { t: 0, phase: 'out', to: trig, style };
  player.frozen = true;
  audio.door();
  if (style === 'journey') {
    const stop = ROUTE.find((s) => s.id === STOP_BY_MAP[trig.to]);
    const dest = REGION_MAPS[trig.to];
    journeyEl.innerHTML = `
      <div>
        <div class="jc-stamp"><div class="jc-name">${dest?.name ?? stop?.name ?? ''}</div></div>
        <div class="jc-hop">${stop?.hop ?? 'onward'}</div>
        ${journeyStripHtml(stop ? ROUTE.indexOf(stop) : -1, passport(state.flagSet()))}
      </div>`;
  }
}

/** The last door led back onto the map it left: a dark that was time passing. */
let timePassed = false;

/** The map swap at the dark middle of any transition. */
function arriveAt(trig: TriggerDef & { type: 'door' }) {
  const dest = maps[trig.to];
  if (!dest) return;
  // A door onto the map you are already on is time passing, not a new place.
  const samePlace = dest === map;
  timePassed = samePlace;
  papaPop.settle();
  map = dest;
  settleSteps.clear();
  player.placeAt(trig.spawn[0], trig.spawn[1], trig.facing ?? 'down');
  // Home is reached once your feet reach it, whoever you did or did not talk
  // to there: the traveler at the gate asks the coming-up question only
  // before this, and the going-down one after.
  if (dest.id === 'village' && state.has('c10.arrived')) state.set('c10.home');
  // The vigil is a night. Its page says "tonight the camposanto is lit", and
  // walking through the marigold arch at noon once opened it in full sun:
  // the arch is where the evening comes down, whatever hour you left at.
  if (
    dest.id === 'camposanto' &&
    state.has('c9.ofrenda.done') &&
    !state.has('c9.vigil.done') &&
    nightLevel(dayT) < 0.5 &&
    !Number.isFinite(todOverride)
  ) {
    dayT = 0.7;
  }
  // Zanzibar's goodbye is written at first light: "Every door on the lane is
  // shut." The night in the room above Ali's counter ends at dawn, whatever
  // hour you went up.
  if (
    dest.id === 'zanzibar' &&
    state.has('c7.dawn') &&
    !state.has('c7.complete') &&
    !Number.isFinite(todOverride)
  ) {
    dayT = 0.03;
  }
  // A befriended dog refuses to be door-blocked; it simply arrives too.
  if (dog && state.has('allqu.friend')) {
    dog.def.map = map.id;
    const spots: [number, number][] = [
      [player.x, player.y + 1],
      [player.x - 1, player.y],
      [player.x + 1, player.y],
      [player.x, player.y - 1],
    ];
    const free = spots.find(([x, y]) => !map.solid(x, y));
    if (free) dog.actor.placeAt(free[0], free[1], player.dir);
  }
  // Whoever a scene wants here is already on their mark.
  settleInDark();
  camera.resetLead();
  // The thread stays on the floor it was laid on; a door winds it back in.
  renderer.clearThread();
  if (!samePlace) talkedHere.clear();
  const [px, py] = player.renderPos();
  camera.follow(px, py, map.w, map.h);
  state.place = { map: map.id, x: player.x, y: player.y, dir: player.dir };
  // The scene this dark was let fall for (endWarp plays it as the light comes
  // up) is already the moment on the table, as far as a journal put down in
  // the dark knows. It wrote down nothing at all, and Continue stood the
  // traveler at Neptune's court with the court never sat (r3 fresh).
  if (!textbox.isOpen) {
    const due = timePassed ? CUES.find((c) => c.map === map.id && state.check(c.when)) : undefined;
    state.talk = due ? { node: due.node, who: null, kind: 'narration' } : null;
  }
  state.save();
  // New ground can retire a whole chapter's threads (openTasks scopes by
  // map), and nothing else would tell the chip until the next flag.
  refreshTaskChip();
  if (!samePlace) showPlate(map.name, 3600);
  audio.setScene(sceneFor(map.id));
  audio.setRegion(regionFor(map.id));
  renderer.setMood(moodFor(map.id));
  renderer.setRaining(rainingOn(map.id));
  renderer.setFires((fireCells[map.id] ?? []).map(([fx, fy]) => [fx, fy]));
  stage.setAmbient(AMBIENT[moodFor(map.id)] ?? 0xfdf6ea);
}

/**
 * The hour each arrival narration was written in, as dayT. Chapters arrive at
 * whatever time the clock happens to hold, but their first words are staged:
 * Shionoura's cicadas are a noon sound, Busan wakes to gulls at dawn. Applied
 * exactly once, when the arrival narration fires, so the first minute on a
 * new coast matches the text; the clock runs normally from there. Hours read
 * off each arrive node's own imagery:
 *   la-caleta  the garúa "sits on the village like a lid": grey morning
 *              (also the Return's docking, out of the same garúa)
 *   ship       garlic frying below decks, full working daylight
 *   shionoura  "the heat is a wet towel", a wall of cicadas: noon
 *   busan      "dawn the color of oyster shell", last night's lights still on
 *   kerala     green daylight with the monsoon stacking dark clouds
 *   delhi      a chowk in full swing under a golden dome: afternoon
 *   zanzibar   the tide out, the sea floor "drying in the sun": midday
 *   sicily     "a bell counts eleven" and the heat is already on
 *   oaxaca     cohetes, copal, woodsmoke over the valley: golden hour
 */
const ARRIVAL_HOUR: Record<string, number> = {
  'la-caleta': 0.2,
  ship: 0.3,
  shionoura: 0.35,
  busan: 0.05,
  kerala: 0.4,
  delhi: 0.45,
  zanzibar: 0.38,
  sicily: 0.3,
  oaxaca: 0.55,
};

/** A chapter's arrival narration, if this map owes one; true if it started. */
function playArrival(): boolean {
  const arr = ARRIVALS.find((a) => a.map === map.id && !state.has(a.flag) && state.check(a.when));
  if (!arr || textbox.isOpen) return false;
  const hour = ARRIVAL_HOUR[map.id];
  if (hour !== undefined && !Number.isFinite(todOverride)) dayT = hour;
  startNarration(arr.node);
  return true;
}

function endWarp() {
  warp = null;
  player.frozen = false;
  fadeEl.style.opacity = '0';
  journeyEl.classList.remove('show');
  setIris(1);
  // First footfall in a new chapter gets its narration, at its written hour.
  if (playArrival()) return;
  // Or the scene a dark was let fall for: it plays as the light comes up.
  // Only after time passing in place; a door from somewhere else could land
  // you across the map from where the scene is standing.
  const cue = timePassed ? CUES.find((c) => c.map === map.id && state.check(c.when)) : undefined;
  if (cue && !textbox.isOpen) startNarration(cue.node);
}

function updateWarp(dt: number) {
  if (!warp) return;
  warp.t += dt;

  if (warp.style === 'iris') {
    if (warp.phase === 'out') {
      setIris(Math.max(0, 1 - warp.t / IRIS_DUR));
      if (warp.t >= IRIS_DUR) {
        arriveAt(warp.to);
        warp = { ...warp, t: 0, phase: 'in' };
      }
    } else {
      setIris(Math.min(1, warp.t / IRIS_DUR));
      if (warp.t >= IRIS_DUR) endWarp();
    }
    return;
  }

  // The journey: out, a held breath with the card, in.
  if (warp.phase === 'out') {
    fadeEl.style.opacity = String(Math.min(1, warp.t / JOURNEY_OUT));
    if (warp.t >= JOURNEY_OUT) {
      arriveAt(warp.to);
      journeyEl.classList.add('show');
      warp = { ...warp, t: 0, phase: 'hold' };
    }
  } else if (warp.phase === 'hold') {
    fadeEl.style.opacity = '1';
    // Read, then kept: the stamp shrinks into its frame on the passport strip.
    if (!warp.filed && warp.t >= JOURNEY_FILE) {
      warp.filed = true;
      fileJourneyStamp(journeyEl, calmFlash(), () => audio.stamp());
    }
    if (warp.t >= JOURNEY_HOLD) {
      journeyEl.classList.remove('show');
      warp = { ...warp, t: 0, phase: 'in' };
    }
  } else {
    fadeEl.style.opacity = String(Math.max(0, 1 - warp.t / JOURNEY_IN));
    if (warp.t >= JOURNEY_IN) endWarp();
  }
}

// ---------------------------------------------------------------- interaction

const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

let talkingTo: Villager | null = null;
let celebrated = false;
/** Chapter one's closing spread, which COMPLETIONS does not cover: unfolded,
 * or scheduled this session. */
let storyClosed = false;
const celebratedFlags = new Set<string>();
/**
 * The chapter-close spreads already unfolded (or never to unfold), keyed by
 * completion flag. Separate from the plates above: a chapter whose story
 * peaks before its goodbye (closeOn) gets the plate at the peak and the
 * spread after the farewell.
 */
const closeFlag = (c: { flag: string; closeOn?: string }) => c.closeOn ?? c.flag;
const closedChapters = new Set<string>();

/**
 * The guards above keep a loaded journal from re-firing plates and the
 * chapter-close spread. They are read from whichever journal was on the
 * table at boot, so whenever the journal under us changes (another slot
 * chosen on the shelf, or Begin again wiping the flags), they resync here;
 * stale guards re-celebrated finished chapters one way and swallowed fresh
 * ones the other.
 */
function resyncCelebrations(trustFlags = false) {
  window.clearTimeout(ceremonyTimer);
  // Zero too: whisperMustWait() reads a live timer as a ceremony on its way.
  ceremonyTimer = 0;
  chapterClose.close(true);
  seedCelebrations(trustFlags);
}

/**
 * Seed the guards from what the journal has actually shown. They used to be
 * read off the completion flags themselves, which are saved the moment the
 * completing line opens: a tab closed during that conversation came back
 * with the plate and the chapter's closing spread counted as seen, and they
 * never came. Plates and spreads now leave their own seen-marks when they
 * appear. A journal from before the marks existed is taken at its word once:
 * whatever it had completed counts as celebrated, so nothing re-fires.
 */
function seedCelebrations(trustFlags = false) {
  // trustFlags: the dev desk jumped over chapters, and everything completed
  // counts as celebrated, exactly as an old journal is taken at its word.
  if (trustFlags || !state.has('ceremonies.kept')) {
    const marks = ['ceremonies.kept'];
    if (state.has('story.complete')) marks.push('seen.plate.story.complete', 'seen.close.story.complete');
    // A journal finished before the closing book kept its own mark: taken as read.
    if (state.has('story.end')) marks.push('end.book.read');
    for (const c of COMPLETIONS) {
      if (state.has(c.flag)) marks.push(`seen.plate.${c.flag}`);
      if (state.has(closeFlag(c))) marks.push(`seen.close.${c.flag}`);
    }
    state.markQuietly(marks);
  }
  celebrated = state.has('seen.plate.story.complete');
  storyClosed = state.has('seen.close.story.complete');
  celebratedFlags.clear();
  for (const c of COMPLETIONS) if (state.has(`seen.plate.${c.flag}`)) celebratedFlags.add(c.flag);
  closedChapters.clear();
  for (const c of COMPLETIONS) if (state.has(`seen.close.${c.flag}`)) closedChapters.add(c.flag);
}
seedCelebrations();

/** A journey taken from inside a conversation; the warp runs when it ends. */
let pendingTravel: { map: string; x: number; y: number; dir: string } | null = null;
state.on('travel', (d) => {
  pendingTravel = d;
});
function takeTravel(): boolean {
  if (!pendingTravel) return false;
  const d = pendingTravel;
  pendingTravel = null;
  const dest = maps[d.map];
  if (!dest) {
    console.warn(`travel to unknown map: ${d.map}`);
    return false;
  }
  // Every card still armed stays behind where it was armed: none follows the
  // player into the next village. A replay offer simply ends.
  for (const f of armed.leaveBehind((x) => state.has(x), panelOpen, hereSpot(null))) {
    if (state.has('replay.mode')) {
      state.clearFlag('replay.mode');
      state.clearFlag(f);
    }
  }
  const spawn: [number, number] = d.x >= 0 && d.y >= 0 ? [d.x, d.y] : dest.spawn;
  const facing = (d.dir || dest.spawnFacing) as Dir;
  startWarp({ at: [player.x, player.y], type: 'door', to: d.map, spawn, facing });
  return true;
}
/**
 * The person the dog is standing in front of: whoever is on the next cell
 * past it, along the way the player faces, or else beside the player (the
 * thread's person, the errand's lead, then anyone). Null when the dog is
 * the only one there, or the person has already been talked to this visit.
 */
/** Someone (not the dog, not a llama) standing still right beside the player. */
function personBesidePlayer(): Villager | null {
  const [px, py] = player.occupies();
  return (
    villagersHere().find((n) => {
      if (n === dog || n.def.sprite || n.fade <= 0.02 || n.actor.isMoving) return false;
      const [ox, oy] = n.actor.occupies();
      return Math.abs(ox - px) + Math.abs(oy - py) === 1;
    }) ?? null
  );
}

function personPastDog(): Villager | null {
  const [px, py] = player.occupies();
  const [fx, fy] = player.facingCell();
  const beyond: [number, number] = [fx + (fx - px), fy + (fy - py)];
  const people = villagersHere().filter((n) => n !== dog && !n.def.sprite && n.fade > 0.02 && !talkedHere.has(n.def.id));
  const at = (c: [number, number]) =>
    people.find((n) => {
      const [ox, oy] = n.actor.occupies();
      return ox === c[0] && oy === c[1];
    });
  const past = at(beyond);
  if (past) return past;
  const beside = people.filter((n) => {
    const [ox, oy] = n.actor.occupies();
    return Math.abs(ox - px) + Math.abs(oy - py) === 1;
  });
  return beside.find((n) => n === threadAim) ?? beside.find((n) => n.def.id === taskLead()) ?? beside[0] ?? null;
}

/** Session pet counter for the dog. Resets on reload; affection does not. */
let pets = 0;
/** Sloshes taken while carrying Teófilo's caporal. */
let sloshes = 0;
/** White camera-flash timer, in seconds remaining. */
let flashT = 0;
/** Chasca's fresh print, shown once per photograph, after the flash. */
const printPop = new PrintPop($('hud'));
/** Prints already earned at boot are old news; only a new frame pops. */
const printsShown = new Set(PHOTOS.filter((p) => state.has(p.flag)).map((p) => p.flag));
/** Either reduced-motion signal: the in-game calm toggle or the OS setting. */
const calmFlash = () =>
  document.body.classList.contains('reduce-motion') ||
  (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * The hush after a conversation closes. Players hammer Space (or tap) through
 * the last lines, and the press after the last one used to land in the open
 * world: re-reading the well you were facing, over and over, or on a phone
 * walking you off toward wherever the extra tap fell. For a moment after the
 * words close, presses and world taps are swallowed, and each swallowed one
 * renews the moment, so a burst never leaks through; a deliberate press after
 * a breath still acts.
 */
const TALK_HUSH_MS = 550;
let talkHushUntil = 0;
function afterTalkHush(): boolean {
  const now = performance.now();
  if (now >= talkHushUntil) return false;
  talkHushUntil = now + TALK_HUSH_MS;
  return true;
}

/**
 * The hush grows with the hand. A fixed 550ms was shorter than a steady
 * key-hammer (one press every ~600ms), so each press past the last line
 * landed in the world and re-read the well, which closed, and the next press
 * read it again, forever. While Space was coming at a cadence, the hush after
 * the words close is half again that cadence (capped), and every swallowed
 * press renews it; a press after a real breath still acts, and so does one
 * aimed somewhere new: a step or a turn since the words closed is intent.
 */
let lastActAt = -Infinity;
let actGap = Infinity;
let spamHushUntil = 0;
let spamHushAim = '';
function noteAct(now: number) {
  actGap = now - lastActAt < 1500 ? now - lastActAt : Infinity;
  lastActAt = now;
}
/**
 * It covers one beat of the hand, once. It used to renew on every press it
 * swallowed, at up to 1.4s a time, so a player pressing Space about once a
 * second to open the gate they had just read about was swallowed again and
 * again: a dead key for as long as they kept trying (g1, at the gate). Now
 * the press that comes on the hammer's next beat is the only one taken, and
 * never later than the normal short hush allows for; the press after it acts.
 */
const SPAM_HUSH_MAX_MS = 900;
const spamHushMs = () => Math.min(SPAM_HUSH_MAX_MS, actGap * 1.3);
function spamHush(): boolean {
  const now = performance.now();
  if (now >= spamHushUntil) return false;
  spamHushUntil = 0;
  return player.facingCell().join(',') === spamHushAim;
}

/**
 * Bare ground answers Space quietly (the path, the grass): undiscovered on
 * purpose. Read in the second after a conversation closed, it is never what
 * the press was for; it is a press that leaked past the hush, and its words
 * then caught the Esc meant for the pause menu (g3: the path's line opened
 * after Rosa's talk and the first Esc only closed it). People, props and
 * seats still answer as soon as the short hush is over.
 */
const GROUND_HUSH_MS = 1500;
let talkEndedAt = -Infinity;
function bareGroundAhead(): boolean {
  const [fx, fy] = player.facingCell();
  if (!map.inBounds(fx, fy)) return false;
  if (villagersHere().some((v) => v.actor.occupies()[0] === fx && v.actor.occupies()[1] === fy)) return false;
  if (nearMound() || threadPersonBeside() || isTaskTarget(fx, fy)) return false;
  const o = map.object(fx, fy);
  if (o && o.t !== 'blocked') return false;
  // Ground that is a seat, or an errand's own spot (the petal path), is not bare.
  const g = map.ground(fx, fy).t;
  if (sitKindsOn(map.id).has(g)) return false;
  return !EXAMINES[g]?.some((a) => a.cue && (!a.map || a.map === map.id) && state.check(a.when));
}
function groundHush(): boolean {
  return performance.now() - talkEndedAt < GROUND_HUSH_MS && bareGroundAhead();
}

/**
 * Where the textbox stood when the last talk closed, and until when a tap
 * there still counts as tapping the words rather than the world. Each tap
 * swallowed there renews it, so a tapping rhythm never leaks into a walk;
 * a deliberate tap after a quiet moment walks as always.
 */
const TEXTBOX_TAP_GRACE_MS = 2000;
let textboxWas: DOMRect | null = null;
let textboxWasUntil = 0;
function onTextboxThatWas(x: number, y: number): boolean {
  const r = textboxWas;
  const now = performance.now();
  if (!r || now >= textboxWasUntil) return false;
  const pad = 16;
  if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) return false;
  textboxWasUntil = now + TEXTBOX_TAP_GRACE_MS;
  return true;
}

function endDialogue() {
  player.frozen = false;
  talkHushUntil = performance.now() + TALK_HUSH_MS;
  talkEndedAt = performance.now();
  if (Number.isFinite(actGap)) {
    spamHushUntil = performance.now() + spamHushMs();
    spamHushAim = player.facingCell().join(',');
  }
  // Where the words were: taps keep landing there for a while after.
  const tbr = document.getElementById('textbox')?.getBoundingClientRect();
  if (tbr && tbr.height > 0) textboxWas = tbr;
  textboxWasUntil = performance.now() + TEXTBOX_TAP_GRACE_MS;
  // Whoever just finished speaking, for the ask-a-villager thread below.
  const speaker = talkingTo;
  howtoOfferedBy = speaker?.def.id ?? null;
  // The intro has let go; now the village may introduce itself.
  if (pendingWelcome && !welcomeTimer) welcomeTimer = window.setTimeout(playWelcome, 420);
  player.nudge = [0, 0];
  if (talkingTo) {
    talkingTo.actor.nudge = [0, 0];
    if (idleLean === talkingTo) idleLean = null;
    talkingTo.actor.frozen = false;
    // A seated villager turned to face the player; they settle back afterward
    // (a stationed sitter faces their row, a bench sitter faces their bench).
    if (talkingTo.seated) {
      const dir = stationSeatDir(talkingTo) ?? talkingTo.seat?.dir;
      if (dir) talkingTo.actor.face(dir);
    }
  }
  talkingTo = null;

  // A villager offered to show the way: the same red thread, from their
  // feet, once their words have closed. Mirrors how pendingLetter works.
  if (pendingThread) {
    pendingThread = false;
    if (speaker) threadFromNpc(speaker);
    else summonThread();
  }

  // Mail handed over during the conversation unfolds now.
  if (openPendingLetter()) return;

  // Chasca's album unfolds once the conversation has stepped back from it.
  if (openRaisedAlbum()) return;
  if (
    state.has('dig.invite') &&
    !state.has('dig.done') &&
    DIG_SPOTS.every((s) => state.has(s.flag))
  ) {
    startNarration('dig.finish');
    return;
  }
  // A goodbye that casts off (the morning boat rounding the lighthouse):
  // the journal closes the chapter here, on its own ground, and the boat
  // leaves when the spread is put down. Later, on the next coast, the
  // moment would be let go.
  if (pendingTravel) {
    const due = COMPLETIONS.find(
      (c) => !closedChapters.has(c.flag) && state.has(closeFlag(c)) && closingChapter(c.flag, map.id),
    );
    if (due) {
      closedChapters.add(due.flag);
      window.clearTimeout(ceremonyTimer);
      ceremonyTimer = 0;
      openCeremony(due.flag, () => takeTravel());
      return;
    }
  }
  // A journey taken in conversation runs first, always: an armed card can
  // wait, but "the faraglioni slide past" cannot be taken back.
  if (takeTravel()) return;
  {
    // A conversation raised a game's start flag: the how-to card goes first,
    // so the hands know what they are about to do (and may decline, kindly).
    // A declined card returns only after its own villager, or after an
    // examine back at the spot where it was set aside (a station).
    const fresh = pendingGame();
    const g = fresh ?? (speaker ? null : declinedNearHere());
    if (g && fresh && firstMeeting(g)) {
      // A first meeting goes straight into the scene: the person's last line
      // was the instruction, and the keys sit under the painting. The card
      // is for coming back to it (and for ?).
      openPanel(g);
      audio.pageFlip();
      return;
    }
    if (g) {
      offerGame(g);
      return;
    }
  }
  if (state.has('photo.flash')) {
    state.clearFlag('photo.flash');
    flashT = calmFlash() ? 0.25 : 0.5;
    audio.shutter();
    // The frame she just caught, as a print that tucks into the journal.
    const fresh = PHOTOS.find((p) => state.has(p.flag) && !printsShown.has(p.flag));
    if (fresh) {
      printsShown.add(fresh.flag);
      printPop.show(fresh, calmFlash());
    }
  }
  if (state.has('carry.chicha') && sloshes === 0 && !state.has('chicha.hinted')) {
    state.set('chicha.hinted');
    toasts.show('carry it steady: three bumps and the floor drinks it');
  }
  if (state.has('story.complete') && !celebrated) {
    celebrated = true;
    state.markQuietly(['seen.plate.story.complete']);
    applyGateState();

// The identical top-level applyDressings serves here too; a nested copy of
// it once lived in this scope as a paste leftover and shadowed nothing.
applyDressings();
    showPlate(chapterPlate(0), 5200);
    toasts.show('✦ the journal remembers her now');
    toasts.show('the east gate stands open');
    storyClosed = true;
    scheduleCeremony('story.complete');
  } else if (state.has('story.complete') && !storyClosed) {
    // The plate was seen but the spread was not (the tab closed while it
    // waited): it unfolds after this talk instead.
    storyClosed = true;
    scheduleCeremony('story.complete');
  }
  for (const c of COMPLETIONS) {
    if (state.has(c.flag) && !celebratedFlags.has(c.flag)) {
      celebratedFlags.add(c.flag);
      state.markQuietly([`seen.plate.${c.flag}`]);
      showPlate(c.plate, 5200);
      for (const t of c.toasts) toasts.show(t);
      celebrate();
    }
    // The spread waits for the goodbye, which is usually the same moment.
    if (state.has(closeFlag(c)) && !closedChapters.has(c.flag)) {
      closedChapters.add(c.flag);
      scheduleCeremony(c.flag);
    }
  }
}

/** Open the album (or, after the last page, the closing book) if a
 * conversation raised it; true if it opened. */
function openRaisedAlbum(): boolean {
  if (!state.has('album.open')) return false;
  state.clearFlag('album.open');
  player.frozen = true;
  audio.pageFlip();
  albumUI.open((curtain) => {
    // The closing book went dark over the end of the journey: hold it.
    if (curtain) {
      // Read to its end: only now is it done. end.book is spent the moment
      // the book opens, so a tab closed on its first spreads used to lose
      // the closing leaves and the curtain for good.
      state.markQuietly(['end.book.read']);
      state.save();
      startCurtain();
      return;
    }
    player.frozen = false;
    // The first viewing earns her closing words; reopenings close quietly.
    if (!state.has('c10.album.seen')) startNarration('c10.album.close');
  });
  return true;
}

/** Unfold the letter waiting to be read, if there is one. */
function openPendingLetter(): boolean {
  if (!pendingLetter) return false;
  const def = pickLetter(LETTERS, pendingLetter, (w) => state.check(w));
  openLetterId = pendingLetter;
  letterReply = def?.reply ?? null;
  pendingLetter = null;
  if (def) {
    player.frozen = true;
    audio.pageFlip();
    title.showLetter({ from: def.from, body: def.body, typed: def.typed, telegram: def.telegram });
    if (def.telegram) {
      // No band under this one; the strips arrive a word at a time.
      audio.setCut(true);
      telegramShow = revealTelegram(
        $('letter'),
        () => audio.typebar(),
        calmFlash(),
        keysOrTaps('press Space', 'tap to put it down'),
      );
    }
    return true;
  }
  openLetterId = null;
  return false;
}

// The text box keeps the journal told which conversation is open, so a tab
// closed mid-talk reopens it on Continue (see resumeInterrupted).
/** How the talk being opened was opened; recorded with it for resuming. */
let openingKind: TalkKind = 'narration';
textbox.onEnter = (id) => {
  state.talk = { node: id, who: talkingTo?.def.id ?? null, kind: openingKind };
  // A line that raises a game's start flag again is the offer made again
  // (the karaoke machine after a reload): the card set aside may come back.
  for (const e of NODES[id]?.effects ?? []) if (e.startsWith('set:') && gameByFlag(e.slice(4))) armed.forgive(e.slice(4));
  // A talk the player opened themselves while a resume waited supersedes it:
  // resuming afterwards showed it twice and re-applied what it had set
  // (a finished loom's start flag, and the whole loom again).
  if (resumeTimer) {
    window.clearTimeout(resumeTimer);
    resumeTimer = 0;
  }
};
textbox.onLeave = () => {
  // A talk that ends in a journey is still the moment on the table until
  // the journey lands (arriveAt writes down what comes next). Put down in
  // the dark between, Continue tells it again and takes the journey; it
  // used to forget it, and left the traveler where they stood with the
  // journey's flags already raised.
  if (!pendingTravel) state.talk = null;
  state.save();
};

/**
 * Continue after a journey was put down mid-moment: the conversation that
 * was open reopens at the node it stood on (its effects are idempotent, so
 * entering again only shows the words again), a letter handed over but
 * never unfolded unfolds, and a chapter's arrival that the warp never
 * reached plays. Waits, like the intro, for nothing else to hold the screen.
 */
let resumeTimer = 0;
function resumeInterrupted() {
  window.clearTimeout(resumeTimer);
  const tryResume = () => {
    resumeTimer = 0;
    if (ceremonyMustWait() || chapterClose.isOpen) {
      resumeTimer = window.setTimeout(tryResume, 400);
      return;
    }
    // A chapter's spread that was open when the tab closed unfolds again,
    // after whatever is resumed below has had its say.
    const owed = owedClose((f) => state.has(f), map.id);
    if (owed) {
      if (owed === 'story.complete') storyClosed = true;
      else closedChapters.add(owed);
      scheduleCeremony(owed);
    }
    // Read now, not when Continue was pressed: whatever happened while this
    // waited (a talk, a letter read) is what the journal says now.
    const talk = state.talk;
    const due = [...state.flagSet()]
      .filter((f) => f.startsWith('letter.due.'))
      .map((f) => f.slice('letter.due.'.length))
      .filter((id) => !state.has(`letter.read.${id}`));
    // A game's card or panel was on the table: the card comes back, ready
    // to begin again (dropOrphanedReplays has already set it aside, so a
    // "Not yet" here leaves it waiting with its host as ever).
    if (talk?.kind === 'game') {
      state.talk = null;
      const g = gameByFlag(talk.node);
      if (g && state.has(g.def.flag) && (GAME_MAPS[g.def.flag]?.has(map.id) ?? true)) {
        howtoOfferedBy = talk.who;
        offerGame(g);
        return;
      }
    }
    const node = talk ? NODES[talk.node] : undefined;
    // Only a talk that carries the story: examines and pets are not worth
    // standing the player back in front of, and a villager not here, or not
    // within a few steps, is met again in their own time (their entry arms
    // catch a reload up).
    const v = talk?.who ? villagers.find((x) => x.def.id === talk.who && x.def.map === map.id) : undefined;
    const near = !!v && Math.abs(v.actor.x - player.x) + Math.abs(v.actor.y - player.y) <= 4;
    // A talk that ends in a journey is told again wherever its speaker now
    // stands: the flags it raised may already have walked them to the far
    // end of it (the bosun, to Neptune's hatch), and the journey is owed.
    const journey = !!node?.effects?.some((e) => e.startsWith('travel:'));
    const resumable =
      !!talk &&
      !!node &&
      talk.kind !== 'examine' &&
      talk.kind !== 'pet' &&
      (talk.who === null || near || journey) &&
      !!(node.effects?.length || node.choices?.length || node.next);
    if (talk && node && resumable) {
      // A letter owed from before unfolds when this talk closes.
      if (due[0]) pendingLetter = due[0];
      if (v && near) {
        v.actor.face(OPPOSITE[player.dir]);
        v.actor.frozen = true;
        player.frozen = true;
        talkingTo = v;
        settleForTalk(v);
        openingKind = 'talk';
        textbox.open(NODES, talk.node, v.portrait, endDialogue);
      } else {
        // The wake lines, cut off: the welcome that follows them is still owed.
        if (talk.node.startsWith('intro.')) pendingWelcome = true;
        startNarration(talk.node);
      }
      return;
    }
    state.talk = null;
    const letter = due[0];
    if (letter) {
      pendingLetter = letter;
      if (openPendingLetter()) return;
    }
    // The last page was written, but the closing book was never read to its
    // end: it opens again.
    if (state.has('story.end') && !state.has('end.book.read')) {
      state.markQuietly(['end.book', 'album.open']);
      if (openRaisedAlbum()) return;
    }
    if (playArrival()) return;
    // A goodbye cut off before its journey was taken (Shionoura's pier, put
    // down while the chapter card was up): the boat is still owed, so the
    // goodbye plays again, and this time it leaves.
    const leaving = CUES.find(
      (c) => c.map === map.id && state.check(c.when) && (NODES[c.node]?.effects ?? []).some((e) => e.startsWith('travel:')),
    );
    if (leaving) startNarration(leaving.node);
  };
  resumeTimer = window.setTimeout(tryResume, 700);
}

const PET_NODES = ['allqu.pet1', 'allqu.pet2', 'allqu.pet3', 'allqu.pet4', 'allqu.pet5'];

function startNpcDialogue(v: Villager) {
  // A befriended dog is no longer talked to. It is petted. Repeatedly.
  if (v === dog && state.has('allqu.friend')) {
    pets++;
    renderer.emote(v.actor, '♥');
    audio.pet();
    renderer.bounce(v.actor);
    if (pets === 13) toasts.show('✦ 13/10. would pet again');
    const node = PET_NODES[Math.min(PET_NODES.length - 1, Math.floor((pets - 1) / 2))] ?? 'allqu.pet1';
    player.frozen = true;
    const [ox, oy] = v.actor.occupies();
    v.actor.placeAt(ox, oy, OPPOSITE[player.dir]);
    v.actor.frozen = true;
    talkingTo = v;
    openingKind = 'pet';
    textbox.open(NODES, node, null, endDialogue);
    return;
  }

  if (v !== dog) talkedHere.add(v.def.id);
  // Asked past the dog, the person turns to you wherever you stand beside them.
  {
    const [ox, oy] = v.actor.occupies();
    const [px, py] = player.occupies();
    if (Math.abs(ox - px) + Math.abs(oy - py) === 1) player.face(ox > px ? 'right' : ox < px ? 'left' : oy > py ? 'down' : 'up');
  }
  const away = v.def.visiting?.[v.def.map];
  const entry =
    typeof away === 'string'
      ? { node: away }
      : (away ?? v.def.entry).find((e) => state.check(e.when));
  if (!entry) return;
  // Back to whoever offered a declined card: it may come back after this.
  forgiveDeclinesBy(v.def.id);
  // Caught mid-stride, they finish the step (landHeldSteps) and turn on
  // landing; snapping them onto the far cell was a one-tile pop.
  v.actor.face(OPPOSITE[player.dir]);
  v.actor.frozen = true;
  player.frozen = true;
  talkingTo = v;
  settleForTalk(v);
  renderer.emote(v.actor, '!');
  if (!v.def.sprite) renderer.wave(v.actor);
  if (v.def.sprite === 'dog') audio.bark();
  else if (v.def.sprite) audio.hum();
  openingKind = 'talk';
  textbox.open(NODES, entry.node, v.portrait, endDialogue);
}

function startNarration(nodeId: string, kind: TalkKind = 'narration') {
  player.frozen = true;
  openingKind = kind;
  textbox.open(NODES, nodeId, null, endDialogue);
}

/** What falls from the sky when a chapter completes, by region. */
const PETALS: Record<string, string[]> = {
  andes: ['#c1512f', '#d9a441', '#8fcbe8'],
  coast: ['#8fcbe8', '#f2e6d0', '#d9a441'],
  ocean: ['#cfe3ee', '#f2e6d0'],
  shionoura: ['#f0b6c8', '#f2e6d0', '#e88ca8'],
  busan: ['#e88c6a', '#f2e6d0', '#d9a441'],
  kerala: ['#7db35a', '#d9a441', '#f2e6d0'],
  zanzibar: ['#d9694a', '#e8d44d', '#f2e6d0'],
  delhi: ['#e8556a', '#f2a03c', '#8fcbe8'],
  sicily: ['#e8d44d', '#f2e6d0', '#8fcbe8'],
  oaxaca: ['#e8862f', '#d9a441', '#c1512f'],
  velacion: ['#e8862f', '#f2e6d0'],
};

/** The savor pause: input rests while a big moment lands. */
let celebrateT = 0;

function celebrate() {
  celebrateT = 1.6;
  audio.setDucked(true);
  audio.stinger();
  renderer.celebrateHop(player); // the traveler's own joyful two-hop
  const hues = PETALS[regionFor(map.id)] ?? PETALS['andes'] ?? ['#f2e6d0'];
  const [px, py] = player.renderPos();
  for (let i = 0; i < 3; i++) {
    setTimeout(() => {
      renderer.burst(px + TILE / 2 + (i - 1) * 20, py - 10 - i * 8, 'petal', hues);
    }, i * 180);
  }
}

// ------------------------------------------------------- the chapter close

/** The pending unfold, if a chapter just finished; one moment at a time. */
let ceremonyTimer = 0;

/** True while another page, card, or transition owns the screen. */
function ceremonyMustWait(): boolean {
  return (
    mode !== 'play' || !!warp || sitting || textbox.isOpen || title.letterOpen ||
    journalUI.isOpen || pauseMenu.isOpen || albumUI.isOpen || anyGameOpen() || uiCardOpen()
  );
}

/**
 * The journal closes a chapter: once the completion dialogue has ended and
 * the petals have had their moment, the spread unfolds like a letter. If
 * something else holds the screen when the moment comes, it waits politely
 * and tries again; and if the road has already moved on to another chapter's
 * ground, the moment is let go rather than forced.
 */
function scheduleCeremony(flag: string) {
  if (!closingChapter(flag, map.id)) return;
  // Patience is not a count. A player who reads the journal for a minute
  // after the final scene has not left; the moment is let go only when the
  // road moves on (closingChapter returns null off the chapter's ground).
  // A counted retry once starved the spread forever for a 20-second read.
  const tryOpen = () => {
    const chapter = closingChapter(flag, map.id);
    if (!chapter) {
      ceremonyTimer = 0;
      return;
    }
    if (ceremonyMustWait()) {
      ceremonyTimer = window.setTimeout(tryOpen, 900);
      return;
    }
    ceremonyTimer = 0;
    openCeremony(flag);
  };
  window.clearTimeout(ceremonyTimer);
  ceremonyTimer = window.setTimeout(tryOpen, 1800);
}

/** Unfold the spread now; `then` runs when it is put down (a boat to catch). */
function openCeremony(flag: string, then?: () => void) {
  const chapter = closingChapter(flag, map.id);
  if (!chapter) {
    then?.();
    return;
  }
  const hues = PETALS[regionFor(map.id)] ?? PETALS['andes'] ?? ['#f2e6d0'];
  player.frozen = true;
  audio.pageFlip();
  chapterClose.open(chapter, hues, (forgotten) => {
    player.frozen = false;
    // Another journal was put on the table under it: nothing to note here.
    if (forgotten) return;
    // Seen once it is put down; a reload while it is open owes it again.
    state.markQuietly([closeSeenMark(flag)]);
    state.save();
    // Where this browser may forget an embedded game's storage, the close of
    // a chapter is the moment to suggest keeping a copy.
    if (savesAreFragile()) toasts.show('a good moment to pack this journal on the shelf: this browser may not keep it');
    then?.();
  });
}

// ---------------------------------------------------------------- sitting
//
// The game's thesis as a verb: press the button at a bench and simply stay.
// The camera leans back, the band steps aside for the air, villagers keep
// living, time moves a little faster, and thoughts drift past. Any key rises.

let sitting = false;
let sitT = 0;
/** Whole time spent in the current sit; customs want a settled witness. */
let sitTotal = 0;
let sitLineIdx = 0;

const DEFAULT_SIT_LINES = [
  'You sit. Nobody needs you to be anywhere. It takes a minute to believe it.',
  'The village goes on doing what villages do, at the speed they do it.',
  'Somewhere behind you, someone laughs at something you will never know.',
  'Nani used to say the best seat is the one you stop looking past.',
];

/** Seats that take a sitter's weight out loud. */
const CREAKY_SEATS = new Set(['bench', 'charpai', 'stool']);
/** Thoughts rise from the sitter's head, in Nani's hand (ui/thoughts.ts). */
const sitThoughts = new SitThoughts($('hud'), () => calmFlash());

/** `kind`: the seat sat on, at `at`. `breath` (after the telegram): no seat,
 * sat down on the floor where you stand, and nothing rises for a long while. */
function startSitting(kind = '', breath = false, at?: [number, number]) {
  sitting = true;
  sitBreath = breath;
  if (CREAKY_SEATS.has(kind)) audio.creak();
  sitT = breath ? -24 : 0;
  sitTotal = 0;
  sitLineIdx = 0;
  player.frozen = true;
  player.pose = 'sit';
  renderer.sitOnFloor(player, breath);
  if (at) {
    // Drawn on the seat, not beside it (engine/seat.ts).
    const seat = seatOnto(player.occupies(), at, !map.solid(at[0], at[1]));
    player.nudge = seat.nudge;
    player.face(seat.face);
  }
  audio.setSitting(true);
  // The breath hushes the HUD (see the quiet below), so its one line comes through the hush.
  if (breath) toasts.showNow(keysOrTaps('you sit down where you are. (any key to rise)', 'you sit down where you are. (tap to rise)'));
  else toasts.show(keysOrTaps('you sit. (any key to rise)', 'you sit. (tap anywhere to rise)'));
}

/**
 * Sat down after the telegram: the quietest moment in the game. The HUD
 * stays hushed until you rise, so the errand's quill and the ledger's page
 * toast wait for you instead of writing themselves over it.
 */
let sitBreath = false;

function standUp() {
  sitting = false;
  sitBreath = false;
  sitThoughts.clear();
  player.frozen = false;
  player.pose = 'none';
  player.nudge = [0, 0];
  renderer.sitOnFloor(player, false);
  audio.setSitting(false);
}

function updateSitting(dt: number) {
  if (!sitting) return;
  sitT += dt;
  sitTotal += dt;
  // Sitting is how you watch the light change: the day breathes faster.
  if (!Number.isFinite(todOverride)) dayT = (dayT + (dt * 5) / DAY_LEN) % 1;
  if (sitT > 5.5) {
    sitT = 0;
    const lines = SIT_LINES[map.id] ?? DEFAULT_SIT_LINES;
    const line = lines[sitLineIdx % lines.length];
    sitLineIdx++;
    if (line) sitThoughts.show(line);
  }
}

/**
 * The first minute: Rosa calls out from her pot, so the soup is a voice
 * before it is a place, and the steam column the chip names has someone
 * at the bottom of it. Up to three calls while she is still a stranger and
 * the player is free to walk, the first a few seconds after the village
 * opens; the bubble sits at the frame's edge nearest her until she is in view.
 */
const ROSA_CALLS = ['¡Oye! ¡Sopa!', '¡Sopa! It will not wait all day.', '¡Oye! Follow the steam, wawa!'];
const ROSA_CALL_AT = [2.5, 26, 50];
// Her call keeps to the glass: clear of the notch, the home bar and, upright, the pad.
const rosaCall = new CallOut($('hud'), () => calmFlash(), () => {
  const hud = $('hud').getBoundingClientRect();
  const i = safeInsets();
  const foot = padStrip > 0 ? padStrip : window.innerHeight - i.bottom;
  return { left: i.left + 8 - hud.left, top: i.top + 8 - hud.top, right: window.innerWidth - i.right - 8 - hud.left, bottom: foot - 8 - hud.top };
});
let rosaCallT = 0;
let rosaCalls = 0;
function updateRosaCall(dt: number) {
  const rosa = map.id === 'village' ? villagers.find((v) => v.def.id === 'rosa') : undefined;
  const free =
    mode === 'play' && !!rosa && state.has('intro.done') && !state.has('met.rosa') && !textbox.isOpen &&
    !sitting && !warp && !anyGameOpen() && !journalUI.isOpen && !uiCardOpen() && !pauseMenu.isOpen;
  if (!free || !rosa) {
    if (rosaCall.showing && (textbox.isOpen || state.has('met.rosa') || map.id !== 'village')) rosaCall.hide();
    if (!rosaCall.showing) return;
  } else {
    rosaCallT += dt;
    const due = ROSA_CALL_AT[rosaCalls];
    if (due !== undefined && rosaCallT >= due) {
      rosaCall.show('Rosa', ROSA_CALLS[rosaCalls] ?? '¡Sopa!');
      audio.sayWord('oye sopa', 'Rosa');
      rosaCalls++;
    }
  }
  if (!rosa || !rosaCall.showing) return;
  const [rx, ry] = rosa.actor.renderPos();
  const [sx, sy] = worldToScreen(rx + TILE / 2, ry - FIGURE_HAT);
  const hud = $('hud').getBoundingClientRect();
  rosaCall.tick(dt, [sx - hud.left, sy - hud.top]);
}

/**
 * Sitting keeps the traveler in the picture: the frame eases across to
 * center them and down so they sit on its lower third, with the place in
 * front of them. The walk's lookahead had left them at the edge of a frame
 * that then zoomed in on the middle. Past a map's edge only as far as the
 * sitting zoom hides; a map smaller than the view stays centered.
 */
let sitFrame: [number, number] = [0, 0];
function frameSitting(dt: number) {
  let tx = 0;
  let ty = 0;
  if (sitting && mode === 'play') {
    const [px, py] = player.renderPos();
    const worldW = map.w * TILE;
    const worldH = map.h * TILE;
    const z = 1.15;
    if (worldW > VIEW_W) {
      const mx = (VIEW_W * (1 - 1 / z)) / 2;
      const want = Math.min(worldW - VIEW_W + mx, Math.max(-mx, px + TILE / 2 - VIEW_W / 2));
      tx = want - camera.x;
    }
    if (worldH > VIEW_H) {
      const my = (VIEW_H * (1 - 1 / z)) / 2;
      const want = Math.min(worldH - VIEW_H + my, Math.max(-my, py + TILE / 2 - (VIEW_H * 2) / 3));
      ty = want - camera.y;
    }
  }
  // A seat with its own view (La Bajada's, toward the sea) frames itself:
  // this framing gives way as that one comes in, or it undid the pan (r2).
  tx *= 1 - seatK;
  ty *= 1 - seatK;
  const k = 1 - Math.exp(-dt * 2.6);
  sitFrame = [sitFrame[0] + (tx - sitFrame[0]) * k, sitFrame[1] + (ty - sitFrame[1]) * k];
  if (!sitting && Math.abs(sitFrame[0]) < 0.05 && Math.abs(sitFrame[1]) < 0.05) sitFrame = [0, 0];
  camera.x += sitFrame[0];
  camera.y += sitFrame[1];
  // The thoughts ride the sitter's head wherever the frame puts it.
  if (!sitThoughts.active) return;
  const [hx, hy] = player.renderPos();
  const [sx, sy] = worldToScreen(hx + TILE / 2, hy - FIGURE_HAT);
  const hud = $('hud').getBoundingClientRect();
  sitThoughts.tick(dt, [sx - hud.left, sy - hud.top]);
}

/** The person the chip's task is about, re-read twice a second. */
let taskLeadId: string | null = null;
let taskLeadAt = -Infinity;
function taskLead(): string | null {
  const now = performance.now();
  if (now - taskLeadAt > 500) {
    taskLeadAt = now;
    const t = journalUI.activeTaskDefs()[0];
    taskLeadId = t && t.who !== undefined ? (threadWho(t, state)[0] ?? null) : null;
  }
  return taskLeadId;
}

/** How long the thread's person waits where it found them, in ms. */
const THREAD_HOLD_MS = 30000;
/** The person the red thread last pointed at, and the map it was laid on. */
let threadAim: Villager | null = null;
let threadAimMap = '';

/**
 * The thread's person, if they are standing right beside you now. The yarn
 * ends on a free cell beside them, but you arrive facing along the yarn, and
 * that is often a crate, an awning or a bicycle; Space read the prop and the
 * person the whole thread was about stood ignored at your elbow (Mr. Gong's
 * crate, Shionoura's bicycle). While the thread's person is at your side,
 * they come first. Talking to them settles it.
 */
function threadPersonBeside(): Villager | null {
  const v = threadAim;
  if (!v || threadAimMap !== map.id || !villagersHere().includes(v) || v.actor.isMoving) return null;
  const [px, py] = player.occupies();
  const [ox, oy] = v.actor.occupies();
  return Math.abs(px - ox) + Math.abs(py - oy) === 1 ? v : null;
}

/**
 * The thing the errand in hand is about, if you are standing at its side.
 * Nani's letter wanted opening at the gate: a player who walked up the road
 * and stopped beside the gate posts facing the grass (or the ridge) pressed
 * Space and read the grass, and learned to face east before the letter
 * would open. The thread's thing answers from any side you stand on, the
 * way its person does (threadPersonBeside). A thing drawn over two cells
 * (the gate's two leaves) answers from beside either.
 */
function errandThingBeside(): [number, number] | null {
  for (const task of journalUI.activeTaskDefs()) {
    if (task.who === undefined && !task.at) continue;
    const at = atFor(task, state);
    // Only the first task with a target counts: the one the chip and the thread name.
    if (!at || at[0] !== map.id || map.triggerAt(at[1], at[2])) return null;
    const kind = map.object(at[1], at[2])?.t;
    if (!kind) return null;
    const cells: [number, number][] = [[at[1], at[2]]];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (map.object(at[1] + dx, at[2] + dy)?.t === kind) cells.push([at[1] + dx, at[2] + dy]);
    }
    const [px, py] = player.occupies();
    return cells.find(([cx, cy]) => Math.abs(cx - px) + Math.abs(cy - py) === 1) ?? null;
  }
  return null;
}

/** An undug mound at (x, y), while Justina's invitation stands. */
function moundAt(x: number, y: number) {
  if (map.id !== 'village' || !state.has('dig.invite') || state.has('dig.done')) return undefined;
  return DIG_SPOTS.find((s) => s.at[0] === x && s.at[1] === y && !state.has(s.flag));
}

/**
 * Dig the mound you face, or (`near`) the one underfoot or at your side.
 * Mounds are soft ground you can walk over, so a player often ends up on one
 * or beside one facing the terrace wall; Space read the terraces and
 * Justina's lines while the mound sat at their feet, and one tester spent
 * ten minutes learning to stand exactly beside and facing it. Near a mound,
 * Space digs it.
 */
function tryDig(near: boolean): boolean {
  const cell = near ? nearMound() : player.facingCell();
  const spot = cell && moundAt(cell[0], cell[1]);
  if (!cell || !spot) return false;
  const [px, py] = player.occupies();
  // Turn to a mound at your side; one underfoot is dug where you stand.
  if (cell[0] !== px || cell[1] !== py) {
    player.face(cell[0] > px ? 'right' : cell[0] < px ? 'left' : cell[1] > py ? 'down' : 'up');
  }
  audio.dig();
  renderer.puffAt(cell[0], cell[1]);
  papaPop.start(DIG_SPOTS.indexOf(spot), cell, spot.node);
  startNarration(spot.node);
  return true;
}

/** The mound Space would dig: the one faced, else underfoot, else beside. */
function nearMound(): [number, number] | null {
  const [fx, fy] = player.facingCell();
  if (moundAt(fx, fy)) return [fx, fy];
  const [px, py] = player.occupies();
  for (const [dx, dy] of [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
    if (moundAt(px + dx, py + dy)) return [px + dx, py + dy];
  }
  return null;
}

/** `aimFirst`: Space and the button; a click names its own target. */
function tryInteract(aimFirst = true): boolean {
  // The dig is the errand in hand: a mound you face, stand on or stand
  // beside answers Space before anything else does.
  if (tryDig(aimFirst)) return true;
  const [fx, fy] = player.facingCell();
  const v = villagersHere().find((n) => {
    const [ox, oy] = n.actor.occupies();
    return ox === fx && oy === fy;
  });
  if (v) {
    if (v === threadAim) threadAim = null;
    startNpcDialogue(v === dog ? (personPastDog() ?? v) : v);
    return true;
  }
  const aside = steppedAsideFrom(fx, fy);
  if (aside) {
    const [ox, oy] = aside.actor.occupies();
    if (ox === player.x || oy === player.y) {
      player.face(ox > player.x ? 'right' : ox < player.x ? 'left' : oy > player.y ? 'down' : 'up');
    }
    startNpcDialogue(aside);
    if (ox !== player.x && oy !== player.y) aside.actor.face(towardPlayer([ox, oy]));
    return true;
  }
  const aim = aimFirst ? threadPersonBeside() : null;
  if (aim) {
    threadAim = null;
    const [ox, oy] = aim.actor.occupies();
    player.face(ox > player.x ? 'right' : ox < player.x ? 'left' : oy > player.y ? 'down' : 'up');
    startNpcDialogue(aim);
    return true;
  }
  // The errand's thing at your side answers before the grass you happen to face.
  const thing = aimFirst ? errandThingBeside() : null;
  if (thing && (thing[0] !== fx || thing[1] !== fy)) {
    const tk = map.object(thing[0], thing[1])?.t ?? '';
    const tarm = EXAMINES[tk]?.find(
      (a) => (!a.map || a.map === map.id) && state.check(a.when) && (!a.dark || nightLevel(dayT) > 0.3),
    );
    if (tarm && !sitKindsOn(map.id).has(tk)) {
      const [px, py] = player.occupies();
      player.face(thing[0] > px ? 'right' : thing[0] < px ? 'left' : thing[1] > py ? 'down' : 'up');
      startNarration(tarm.node, 'examine');
      return true;
    }
  }
  const kind = map.object(fx, fy)?.t ?? map.ground(fx, fy).t;
  if (sitKindsOn(map.id).has(kind)) {
    startSitting(kind, false, [fx, fy]);
    return true;
  }
  const arm = EXAMINES[kind]?.find(
    (a) => (!a.map || a.map === map.id) && state.check(a.when) && (!a.dark || nightLevel(dayT) > 0.3),
  );
  if (arm) {
    startNarration(arm.node, 'examine');
    settleBesideProp(fx, fy);
    return true;
  }
  return false;
}

/**
 * Reading a tall thing from where its paint falls over you: step beside it.
 * Examined from below, a well's posts and arch rise round the reader's head
 * and from above its stone is drawn over their legs, and the last page is
 * written there and the night after it held there, so the frame was the
 * traveler standing inside the well (g1, g2 night-01/04). While its words
 * are on screen the reader takes one or two steps to a clean cell beside it,
 * like the side-by-side settle of a talk, and turns back to it. Nowhere clean
 * within two steps (a gate set in a wall): they stay where they are.
 */
function settleBesideProp(fx: number, fy: number) {
  const o = map.object(fx, fy);
  if (!o?.tall || !o.solid || o.t === 'blocked' || renderer.isBuildingKind(o.t) || player.isMoving) return;
  const plan = planBesideProp(
    {
      passable: (x, y) => map.inBounds(x, y) && !map.solid(x, y) && !map.triggerAt(x, y),
      clean: cleanStand,
      held: (x, y) => heldByOther(x, y, player),
    },
    player.occupies(),
    [fx, fy],
  );
  if (!plan) return;
  settleSteps.set(player, { steps: [...plan.steps], face: plan.face });
  landHeldSteps(0);
}

// ---------------------------------------------------------------- nani's red thread
//
// The band Carmen ties in chapter one carries the same red thread Zoila
// sewed into the journal's spine. Ask it (N) and a needle runs it out from
// your feet along the ground, the whole way to where the story continues
// (or to the door that leads there), and it stays down while you follow it,
// fading behind your heels. It used to lay seven tiles and stop, and a road
// took ten asks. Her hand pointing, not a quest arrow: when nothing
// resolves, the thread simply rests, because a wrong thread would be worse
// than none.

/** The resting whisper may repeat at most this often, in ms. */
const THREAD_TOAST_COOLDOWN = 60000;
/** The band's glint: an invitation to press N, never a spoiler. Seconds;
 * mutable so the dev desk (soup.glintTune) can hurry them for automation. */
const GLINT = {
  /** How long no task may progress before the band considers stirring. */
  taskIdleS: 60,
  /** Quiet time after any thread or glint. */
  cooldownS: 180,
  /** A fresh session is left entirely alone this long. */
  sessionGraceS: 300,
};

/**
 * The walk from `from` to a floor tile beside `cell`, the tile Space faces it
 * from. Never a tile somebody else is standing on (the thread once ended under
 * Chasca, beside Mr. Bak, and read as pointing at her); only when every side
 * is taken does it settle for any floor beside. `solid` is what the walk
 * may not cross (the thread passes the people standing about; see
 * threadPathFrom).
 */
function pathBeside(
  from: [number, number],
  cell: [number, number],
  solid = (x: number, y: number) => map.solid(x, y),
): [number, number][] | null {
  const bodies = new Set(villagersHere().map((v) => v.actor.occupies().join(',')));
  let best: [number, number][] | null = null;
  let bestCost = Infinity;
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
    const nx = cell[0] + dx;
    const ny = cell[1] + dy;
    if (solid(nx, ny) || bodies.has(`${nx},${ny}`)) continue;
    const p = yarnPath(from, nx, ny, solid);
    // Bare floor beats a tuft or a coil of hose by a step: the end is where
    // the player stands, and it should read as somewhere to stand.
    const cost = p ? p.length + (dressedCell(nx, ny) ? 1.5 : 0) : Infinity;
    if (p && cost < bestCost) {
      best = p;
      bestCost = cost;
    }
  }
  return best ?? yarnPath(from, cell[0], cell[1], solid, true);
}

/** What a step onto floor painted over by a tall prop costs the yarn, in
 * steps: a detour of up to this many tiles is taken to keep the thread out
 * from under a lamp's head or a tree's canopy, and none longer. */
const YARN_OVERHANG_COST = 6;

/**
 * The thread's own walk: pathBetween's rules (walkable ground, bodies
 * ignored by the callers, a goal beside the cell when `adjacentTo`), except
 * that floor under a tall prop's overhang costs extra. Yarn laid there was
 * drawn straight through a lamppost and under a tree's crown, so it read as
 * a line through solids, not a way to walk.
 */
function yarnPath(
  from: [number, number],
  tx: number,
  ty: number,
  blocked: (x: number, y: number) => boolean,
  adjacentTo = false,
): [number, number][] | null {
  const w = map.w;
  const goals = new Set<number>();
  if (adjacentTo) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const gx = tx + dx;
      const gy = ty + dy;
      if (map.inBounds(gx, gy) && !blocked(gx, gy)) goals.add(gy * w + gx);
    }
    if (goals.size === 0) return null;
  } else {
    if (tx === from[0] && ty === from[1]) return [];
    if (!map.inBounds(tx, ty) || blocked(tx, ty)) return null;
    goals.add(ty * w + tx);
  }
  const over = renderer.overhung(map);
  // A rug or a crate lid underfoot costs a step too: bare floor reads as a
  // way to walk, yarn over a prop reads as pointing at the prop.
  return cheapestPath(map.w, map.h, from, goals, blocked, (x, y) =>
    (over[y * w + x] ? YARN_OVERHANG_COST : dressedCell(x, y) ? 1 : 0) +
    (YARN_OFFROAD.has(map.ground(x, y).t) ? YARN_OFFROAD_COST : 0),
  );
}

/** A walkable cell with something on it (a tuft, a hose, pigeons): not bare floor. */
function dressedCell(x: number, y: number): boolean {
  const o = map.object(x, y);
  return !!o && o.t !== 'blocked' && !map.triggerAt(x, y);
}

/** The thread's walk with its turns taken early (engine/path.ts, straighten). */
function straightenThread(
  from: [number, number],
  path: [number, number][],
  solid = (x: number, y: number) => map.solid(x, y),
): [number, number][] {
  const over = renderer.overhung(map);
  return straighten(from, path, {
    // Never through a doorway the shortest walk did not already take.
    blocked: (x, y) => solid(x, y) || !!map.triggerAt(x, y),
    under: (x, y) => over[y * map.w + x] === 1,
    offroad: (x, y) => YARN_OFFROAD.has(map.ground(x, y).t),
  });
}

/**
 * Where a task continues, as a cell on the current map, measured from `from`.
 * An `at` names a door to walk through, or a thing to face: the thread ends
 * beside the thing and its loop lands on the thing itself, never on the
 * player's own feet. A `who` names one person or a crowd; the thread takes
 * the nearest of them here who still has something new to say (the guide
 * has already dropped anyone down to their idle line). Anything on another
 * map resolves to the closest door on this one that leads toward it.
 */
function threadTargetFor(
  task: WorldTask,
  from: [number, number],
): { cell: [number, number]; adjacent: boolean } | null {
  const solid = (x: number, y: number) => map.solid(x, y);
  let targetMap: string | null = null;
  const at = atFor(task, state);
  if (at) {
    const [m, x, y] = at;
    if (m === map.id) return { cell: [x, y], adjacent: map.triggerAt(x, y)?.type !== 'door' };
    targetMap = m;
  } else {
    // The task's lead first (the person its sentence is about), then anyone
    // named with news; see threadWho. Only people the thread can reach.
    const live = threadWho(task, state, (id) => {
      const m = npcMap(id);
      return !!m && (m === map.id || nextMapToward(map.id, m, state) !== null);
    });
    let best = Infinity;
    let bestCell: [number, number] | null = null;
    for (const id of live) {
      const v = villagers.find((n) => n.def.id === id);
      // Here but faded for the night: not somewhere the thread can end.
      if (!v || v.def.map !== map.id || v.fade <= 0.02) continue;
      const cell = v.actor.occupies();
      const p = pathBeside(from, cell);
      if (p && p.length < best) {
        best = p.length;
        bestCell = cell;
      }
    }
    if (bestCell) return { cell: bestCell, adjacent: true };
    targetMap =
      live
        .map((id) => npcMap(id))
        .find((m): m is string => !!m && m !== map.id && !!nextMapToward(map.id, m, state)) ?? null;
  }
  if (!targetMap) return null;
  const hop = nextMapToward(map.id, targetMap, state);
  if (!hop) return null;
  // Several doors can lead the same way; the thread takes the closest one.
  let best: number = Infinity;
  let bestAt: [number, number] | null = null;
  for (const d of doorsFrom(map.id, state)) {
    if (d.to !== hop) continue;
    const p = yarnPath(from, d.at[0], d.at[1], solid);
    if (p && p.length < best) {
      best = p.length;
      bestAt = d.at;
    }
  }
  return bestAt ? { cell: bestAt, adjacent: false } : null;
}

/**
 * The walk path the thread would lie along, from `from` to the first open
 * task that resolves, the whole way, over walkable ground. It goes round
 * the people standing about (and the dog), the way the player following it
 * will have to: laid through the villager you had just spoken to, it walked
 * you into her and opened her idle line instead of the errand. Only where
 * they close the way does it run under them. A task with nowhere to point
 * hands the thread to the next one down; only when none resolves does the
 * thread rest.
 */
function threadPathFrom(
  from: [number, number],
): { tiles: [number, number][]; loop: [number, number] | null; task: WorldTask; person: [number, number] | null } | null {
  const floor = (x: number, y: number) => map.solid(x, y);
  // Asked from a villager's feet, their own cell is where it starts.
  const bodies = new Set(villagersHere().map((v) => v.actor.occupies().join(',')));
  bodies.delete(from.join(','));
  for (const task of journalUI.activeTaskDefs()) {
    if (task.who === undefined && !task.at) continue;
    const aim = threadTargetFor(task, from);
    if (!aim) continue;
    let path = aroundBodies(
      (solid) =>
        aim.adjacent
          ? pathBeside(from, aim.cell, solid)
          : // A fixed spot can be a prop with no floor of its own; point beside it.
            (yarnPath(from, aim.cell[0], aim.cell[1], solid) ?? pathBeside(from, aim.cell, solid)),
      floor,
      bodies,
    );
    if (!path) continue;
    // Nor does straightening a corner step it onto someone's feet.
    path = straightenThread(from, path, (x, y) => floor(x, y) || bodies.has(`${x},${y}`));
    // The whole way, always: it arrives at the person, the thing, or the door.
    return {
      tiles: [from, ...path],
      loop: aim.cell,
      task,
      // Where the person it leads to stands (a thing or a door: null).
      person: aim.adjacent && villagersHere().some((v) => v.actor.occupies().join() === aim.cell.join()) ? aim.cell : null,
    };
  }
  return null;
}

let threadToastAt = -Infinity;
/** When the thread last actually unspooled (performance.now ms). */
let threadShownAt = -Infinity;
/** What the last summon resolved, published on the dev bridge so automation
 * can hold the thread honest: the task it followed and where it pointed. */
let threadLast: {
  task: string;
  end: [number, number];
  loop: [number, number] | null;
  dressed: boolean;
  tiles: [number, number][];
  /** Laid cells that lie under a tall prop's overhang (want: none). */
  under: number;
} | null = null;

/** Ask the thread, from the player's feet or from a helpful villager's. */
function summonThread(from: [number, number] = player.occupies()): boolean {
  const found = threadPathFrom(from);
  if (!found) {
    const now = performance.now();
    if (now - threadToastAt > THREAD_TOAST_COOLDOWN) {
      threadToastAt = now;
      toasts.show('the thread rests; the journal’s ribbon knows more');
    }
    return false;
  }
  layThread(found);
  // One soft note from Carmen's loom, the terracotta string, same as the
  // band; then the yarn's faint zip for as long as the needle runs.
  audio.weaveNote(0);
  if (!calmFlash()) audio.threadZip(threadRunTime(renderer.threadLength));
  queueWhisper();
  return true;
}

/** Put a resolved thread on the ground and remember what it points at.
 * `instant`: laid again for someone who moved, with no needle run. */
function layThread(found: NonNullable<ReturnType<typeof threadPathFrom>>, instant = false) {
  renderer.showThread(found.tiles, found.loop, instant);
  // Remember who the thread leads to: at its end, Space greets them
  // before any crate or bicycle that happens to be in front of you.
  const loop = found.person;
  threadAim = loop
    ? (villagersHere().find((v) => {
        const [ox, oy] = v.actor.occupies();
        return ox === loop[0] && oy === loop[1];
      }) ?? null)
    : null;
  threadAimMap = map.id;
  threadShownAt = performance.now();
  const end = found.tiles[found.tiles.length - 1] ?? found.tiles[0]!;
  threadLast = {
    task: found.task.text,
    end,
    loop: found.loop,
    dressed: dressedCell(end[0], end[1]),
    tiles: found.tiles,
    under: found.tiles.filter(([x, y]) => renderer.overhung(map)[y * map.w + x] === 1).length,
  };
}

/**
 * While the yarn is down, it follows the player's feet (the walked part
 * fades) and stays honest about its end: if the person it loops has moved
 * on (a wanderer, or Bantu leaving the langar for the night), it is laid
 * again from where you stand to wherever the errand now is, or let go when
 * nothing resolves. It once kept looping an empty seat.
 */
let threadCheckT = 0;
function tendThread(dt: number) {
  if (!renderer.threadOut) return;
  const [rx, ry] = player.renderPos();
  renderer.followThread(rx, ry, dt);
  threadCheckT -= dt;
  if (threadCheckT > 0 || !threadLast?.loop || threadAimMap !== map.id) return;
  threadCheckT = 0.4;
  const aimV = threadAim;
  const loop = threadLast.loop;
  if (!aimV) return;
  const here = villagersHere().includes(aimV) && aimV.fade > 0.02;
  const [ox, oy] = aimV.actor.occupies();
  if (here && Math.abs(ox - loop[0]) + Math.abs(oy - loop[1]) <= 1) return;
  if (here && aimV.actor.isMoving) return;
  const found = threadPathFrom(player.occupies());
  if (found) layThread(found, true);
  else renderer.clearThread();
}

/** The engine half of ask-a-villager: the same thread, from their feet. */
function threadFromNpc(v: Villager): boolean {
  return summonThread(v.actor.occupies());
}

/** A 'thread:' effect raised mid-conversation; drawn once the words close. */
let pendingThread = false;
state.on('thread', () => {
  pendingThread = true;
});

// -- her whispers -------------------------------------------------------
//
// The first time the thread is asked in each chapter, one line of Nani's
// arrives a breath after the unspool, in her hand. Once per chapter, ever.

/** The journey's live chapter: the last stop whose arrival flag is set.
 * Progress-based on purpose; the return walks the old maps, and a map
 * lookup would hand its whisper to chapter one. */
function currentChapterId(): string {
  let cur = CHAPTERS[0]?.id ?? 'chaska-pampa';
  for (const c of CHAPTERS) {
    if (c.arrival?.flag && state.has(c.arrival.flag)) cur = c.id;
  }
  return cur;
}

/** One whisper waiting for the unspool to finish and the screen to be hers. */
let pendingWhisper: { chapter: string; text: string } | null = null;
let whisperDelay = 0;

function queueWhisper() {
  if (pendingWhisper) return;
  const chapter = currentChapterId();
  const text = WHISPERS[chapter];
  if (!text || state.has(`thread.whisper.${chapter}`)) return;
  pendingWhisper = { chapter, text };
  whisperDelay = 1.1;
}

/** Nothing may talk over the story: the whisper waits out dialogue, panels,
 * ceremonies and doors, the way a held letter does. */
function whisperMustWait(): boolean {
  return (
    textbox.isOpen || journalUI.isOpen || pauseMenu.isOpen || albumUI.isOpen ||
    anyGameOpen() || uiCardOpen() || chapterClose.isOpen || title.letterOpen ||
    // A SCHEDULED ceremony counts too: the spread once opened over a landing
    // whisper and her line spent its once-ever life unreadable behind it.
    ceremonyTimer !== 0 ||
    sitting || warp !== null || celebrateT > 0 || player.frozen
  );
}

function tickWhisper(dt: number) {
  if (!pendingWhisper || mode !== 'play') return;
  whisperDelay -= dt;
  if (whisperDelay > 0 || whisperMustWait()) return;
  // The flag is written only when the words actually land, so a moment
  // interrupted by a reload still owes her the line.
  state.set(`thread.whisper.${pendingWhisper.chapter}`);
  showWhisper(pendingWhisper.text);
  pendingWhisper = null;
}

/** Her line, toast-shaped but in her hand. It steps around the toast queue
 * on purpose: it is timed to the thread, not to whatever page-fill slips
 * happen to be waiting. Opacity-only motion, so reduced motion needs no
 * special case beyond what every toast already gets. */
function showWhisper(text: string) {
  const el = document.createElement('div');
  el.className = 'toast wh';
  el.textContent = text;
  $('toasts').appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  window.setTimeout(() => {
    el.classList.remove('in');
    window.setTimeout(() => el.remove(), 450);
  }, 4600);
}

// -- the auto-breathe glint -------------------------------------------------

const sessionStart = performance.now();
let glintShownAt = -Infinity;
let glintPoll = 0;
let taskSig = '';
let taskProgressAt = performance.now();
/** Last moment the player was actually walking (performance.now ms). */
let walkAt = -Infinity;

function watchTaskProgress() {
  const sig = journalUI.activeTasks().join('|');
  if (sig !== taskSig) {
    taskSig = sig;
    taskProgressAt = performance.now();
  }
}
watchTaskProgress();
state.on('changed', watchTaskProgress);

/**
 * If a task with a resolvable target has sat untouched for a minute while
 * the player wanders, the band glints once at the wrist: a half-second red
 * shimmer, no thread, no sound. An invitation to press N, not a spoiler.
 * Never during dialogue, panels, ceremonies, or a session's first minutes.
 */
function maybeGlint(dt: number) {
  glintPoll -= dt;
  if (glintPoll > 0) return;
  glintPoll = 1;
  if (mode !== 'play' || !state.has('keepsake.band')) return;
  const now = performance.now();
  if (now - sessionStart < GLINT.sessionGraceS * 1000) return;
  if (now - taskProgressAt < GLINT.taskIdleS * 1000) return;
  if (now - threadShownAt < GLINT.cooldownS * 1000) return;
  if (now - glintShownAt < GLINT.cooldownS * 1000) return;
  if (now - walkAt > 2500) return; // for the wandering, not the idle
  if (
    textbox.isOpen || journalUI.isOpen || pauseMenu.isOpen || albumUI.isOpen ||
    anyGameOpen() || uiCardOpen() || chapterClose.isOpen || title.letterOpen ||
    sitting || warp !== null || celebrateT > 0 || player.frozen
  ) {
    return;
  }
  if (!threadPathFrom(player.occupies())) return; // nothing resolvable: stay quiet
  glintShownAt = now;
  // A soft shimmer where the band sits, tinted the thread's own red.
  const [px, py] = player.renderPos();
  renderer.burst(px + TILE / 2 + 3, py + 10, 'sparkle', ['#c1512f', '#e08a5e', '#f2d9c8']);
}

// ---------------------------------------------------------------- modes

type Mode = 'title' | 'naming' | 'letter' | 'play';
let mode: Mode = 'title';
let attractT = 0;
let quietHud = false;

function beginPlay(freshStart: boolean) {
  mode = 'play';
  askToKeepStorage();
  if (freshStart && !override) {
    // Begin again has to mean the beginning. The title screen idles over
    // wherever the journey paused, and this function only ever repositioned
    // for Continue, so erasing the save left the player standing in whatever
    // chapter they had reached: a new game that opened in Delhi.
    map = startMap;
    player.placeAt(startMap.spawn[0], startMap.spawn[1], startMap.spawnFacing);
    const [px, py] = player.renderPos();
    camera.resetLead();
    camera.follow(px, py, map.w, map.h);
  } else if (!freshStart && !override && state.place && maps[state.place.map]) {
    // Continue resumes the journey where it paused, anywhere in the world.
    map = maps[state.place.map] as TileMap;
    const [sx, sy] = safeStand(map, state.place.x, state.place.y);
    player.placeAt(sx, sy, state.place.dir as Dir);
    const [px, py] = player.renderPos();
    camera.follow(px, py, map.w, map.h);
  }
  showPlate(map.name);
  audio.setScene(sceneFor(map.id));
  audio.setRegion(regionFor(map.id));
  renderer.setMood(moodFor(map.id));
  renderer.setRaining(rainingOn(map.id));
  renderer.setFires((fireCells[map.id] ?? []).map(([fx, fy]) => [fx, fy]));
  stage.setAmbient(AMBIENT[moodFor(map.id)] ?? 0xfdf6ea);
  // A session starts with the traveler free to move, whatever state the save
  // was written in (the autosave also fires mid-warp and mid-letter, when
  // frozen is legitimately true). Every freeze after this point is paired
  // with a live release path; a stale one from before it must not survive
  // into play, where nothing would ever release it.
  player.frozen = false;
  if (freshStart) {
    // If a mashing player has an examine open when the timer fires, wait for
    // the box to close instead of dropping the intro forever. Reproduced by
    // a pacing bot: Enter through the letter, examine the well inside the
    // 900ms window, and the game's first words never played.
    const introTry = () => {
      introTimer = 0;
      if (state.has('intro.done')) return;
      // Not only the textbox: a journal or the pause menu opened inside the
      // 900ms once let the intro start underneath it, where Space and Esc
      // advanced dialogue nobody could see for over a minute.
      if (!ceremonyMustWait()) startNarration('intro.wake');
      else introTimer = window.setTimeout(introTry, 400);
    };
    window.clearTimeout(introTimer);
    introTimer = window.setTimeout(introTry, 900);
    // The welcome waits for the intro to finish. Shown here it was invisible:
    // the narration holds the textbox open for over a minute, quiet-hud fades
    // the plate and the toasts for all of it, and their timers run out behind
    // the fade. The village nameplate and both control hints were authored,
    // good, and never once seen by a new player.
    pendingWelcome = true;
  } else {
    resumeInterrupted();
  }
}

/**
 * Everything queued or counted for the journey being put down dies here,
 * whichever way it is put down (another journal chosen, or Begin again). A
 * pending whisper once crossed this seam and stamped its once-ever flag into
 * the wrong save; a fading toast once followed the player into another
 * journal's morning; a half-spilled chicha carried its sloshes into a fresh
 * one, and petals sown in one journal counted toward another's path.
 */
function dropJourneyTransients() {
  pendingWhisper = null;
  pendingWelcome = false;
  pendingLetter = null;
  armed.clear();
  window.clearTimeout(ceremonyTimer);
  ceremonyTimer = 0;
  window.clearTimeout(introTimer);
  introTimer = 0;
  window.clearTimeout(welcomeTimer);
  welcomeTimer = 0;
  window.clearTimeout(resumeTimer);
  resumeTimer = 0;
  clearSaveWarning(); // the next journal's saves will speak for themselves
  toasts.dismissAll();
  dropPlate();
  sloshes = 0;
  PETAL_SOWN.clear();
  // The ending's latches: a new journey begun right after the last page
  // opened with the clock held at dusk, and a second ending in the same tab
  // lost its hearth hush and the lamp's lean.
  afterglow = false;
  lampOver = false;
  lampT = 0;
  // Steps queued to settle someone for a talk belong to the old world.
  settleSteps.clear();
}

/**
 * A different journal was put on the table (chosen, erased, or unpacked
 * over): the loaded journey is forgotten wholesale and the new slot is read
 * from a clean slate, exactly like a boot. The world is stood back up for
 * the title's attract drift; Continue and Begin then travel the usual paths.
 */
function reloadJourney() {
  dropJourneyTransients();
  state.forget();
  state.load();
  dropOrphanedReplays();
  settleOldOmiyage();
  journalUI.resync();
  void loadPrints(state.flagSet());
  for (const tm of Object.values(maps)) tm.clearOverrides();
  // The boats went with the overrides; forget them too, or a boat moored in
  // the old journal never moors again in this one.
  moored.clear();
  resyncCelebrations();
  applyGateState();
  applyDressings();
  refreshTaskChip();
  refreshPlayerSheet();
  // The title idles over wherever this journal's journey paused, like boot.
  if (state.place && maps[state.place.map]) {
    map = maps[state.place.map] as TileMap;
    const [sx, sy] = safeStand(map, state.place.x, state.place.y);
    player.placeAt(sx, sy, state.place.dir as Dir);
  } else {
    map = startMap;
    player.placeAt(startMap.spawn[0], startMap.spawn[1], startMap.spawnFacing);
  }
  camera.resetLead();
  audio.setScene(sceneFor(map.id));
  audio.setRegion(regionFor(map.id));
  renderer.setMood(moodFor(map.id));
  renderer.setRaining(rainingOn(map.id));
  renderer.setFires((fireCells[map.id] ?? []).map(([fx, fy]) => [fx, fy]));
  stage.setAmbient(AMBIENT[moodFor(map.id)] ?? 0xfdf6ea);
}

/** The opening's stagecraft, held until the player can actually see it. */
let pendingWelcome = false;
/** At most one welcome in flight: every dialogue close used to schedule
 * another while the first waited its 420ms, and two could land. */
let welcomeTimer = 0;
/** The intro's retry loop; a journal switch must be able to stop it. */
let introTimer = 0;
function playWelcome() {
  welcomeTimer = 0;
  if (!pendingWelcome) return;
  pendingWelcome = false;
  showPlate(map.name, WELCOME_PLATE_MS);
  // The tips wait for the plate to go. All three at once (the plate, the
  // new thread's chip and the walking tip) stacked over the first face on
  // screen, Don Aurelio's at the well on an upright tablet; one at a time
  // each is read and none covers the plaza for long.
  // The plate takes 1.1s to fade; the tips wait until it has, or for a
  // second three overlays shared the top of a phone.
  welcomeTimer = window.setTimeout(playWelcomeTips, WELCOME_PLATE_MS + 1200);
}

/** How long the first place plate holds before the welcome tips come in. */
const WELCOME_PLATE_MS = 3200;

function playWelcomeTips() {
  welcomeTimer = 0;
  toasts.show(keysOrTaps(
    'walk with the arrow keys or WASD, or click where you want to go',
    'slide a thumb in the lower left to walk, or tap where you want to go',
  ));
  // Not led by the bare glyph: a toast opening on \u2726 is dressed as a journal
  // moment (ink dot, page curl), and the glyph's fallback font ate the space.
  toasts.show(keysOrTaps('Space talks to people and touches things', 'tap \u2726 to talk to people and touch things'));
}

/** Confirm the title menu's current option; shared by Space and click. */
function titleActivate() {
  const choice = title.choose();
  if (choice === 'none') {
    // The warning armed itself; nothing else happens on this press.
    audio.denied();
    return;
  }
  audio.confirm();
  if (choice === 'journals') {
    // The shelf: the cover steps aside, the three journals come down.
    title.openShelf();
    return;
  }
  if (choice === 'settings' || choice === 'credits') {
    title.hideTitle();
    pauseMenu.open(choice, true);
    return;
  }
  title.hideTitle();
  if (choice === 'new') {
    // Begin again never costs a journey when the shelf has room: it starts
    // in the first blank journal and the old one stays where it was. (Two
    // presses of Begin again once erased the active journal outright.) The
    // switch happens only when the traveler actually sets out: Esc on the
    // flyleaf returns to the cover with nothing touched.
    const blank = state.hasSave() ? firstBlankSlot() : null;
    openFlyleaf(
      blank === null
        ? () => {
            // The journal this window holds, not whichever one the shared
            // shelf key names now: another window may have moved it, and
            // Begin again here once erased the journal being played there.
            setActiveSlot(state.slot);
            freshSlate();
          }
        : () => {
            setActiveSlot(blank);
            freshSlate();
          },
    );
  } else {
    continueJourney();
  }
}

/** Continue, from the cover or straight off the shelf. */
function continueJourney() {
  title.hideTitle();
  if (!state.has('intro.done')) {
    // The flyleaf saves the moment it is finished, so a tab closed during
    // Nani's letter or the three wake lines left a save with no intro in it;
    // Continue then stood the traveler at the well in silence and her letter
    // and the game's first words never came back. Pick up at the letter.
    mode = 'letter';
    title.showLetter(undefined, state.playerName);
  } else {
    beginPlay(false);
  }
}

/** Begin again's clean slate: wipe the active slot, stand the world back up. */
function freshSlate() {
  dropJourneyTransients();
  state.reset();
  // A new journey starts in the morning, as the first one did, not at
  // whatever hour the last one was put down.
  if (!Number.isFinite(todOverride)) dayT = 0.18;
  journalUI.resync();
  void loadPrints(state.flagSet());
  for (const tm of Object.values(maps)) tm.clearOverrides();
  // The boats went with the overrides; forget them too, or a boat moored in
  // the old journal never moors again in this one.
  moored.clear();
  resyncCelebrations();
  applyGateState();
  applyDressings();
  refreshTaskChip();
  refreshPlayerSheet();
}

/** The flyleaf first: a name (or not) and the traveler's look, then the
 * letter. Continue never passes through here, so it never asks. `setOut`
 * clears the slate, and runs only when the flyleaf is finished; backing
 * out returns to the cover with nothing touched. */
function openFlyleaf(setOut: () => void) {
  mode = 'naming';
  naming.open((res) => {
    setOut();
    if (konamiThisSession) state.markQuietly(['konami']);
    state.playerName = res.name;
    state.playerLook = res.look;
    state.save();
    refreshPlayerSheet();
    mode = 'letter';
    title.showLetter(undefined, state.playerName);
  }, () => {
    mode = 'title';
    title.showTitle(state.hasSave());
  });
}

/**
 * A second reading: a finished journal begins again in its own slot, and
 * exactly one thing crosses over, the words. That is what travel does; the
 * languages stay in you when everything else becomes a story. The flyleaf
 * runs again (a new name is allowed), Nani's letter plays again, and every
 * page that is not a word starts blank. The old code, being only a shimmer,
 * comes along too.
 */
function beginSecondReading(row: number) {
  // The inheritance is read off the shelf before the slot goes blank.
  const data = peekSlot(row);
  const words = (data?.journal ?? []).filter((p) => p.startsWith('words.'));
  const konami = (data?.flags ?? []).includes('konami');
  title.hideTitle();
  openFlyleaf(() => {
    // Only on setting out: backing off the flyleaf leaves the finished
    // journal whole and the shelf exactly as it was.
    setActiveSlot(row);
    freshSlate();
    // Quietly: two dozen toasts and chimes at once would bury the moment the
    // player actually chose. The pages are not news; they came with you.
    state.grantPagesQuietly(words);
    state.set('second.reading');
    if (konami) state.set('konami');
  });
}

/** Put down whichever letter is open; shared by Space and click. */
function letterAdvance() {
  if (mode === 'letter') {
    audio.confirm();
    title.hideLetter();
    beginPlay(true);
  } else if (title.letterOpen) {
    // Space while the strips are still coming lays them all down at once.
    if (telegramShow?.finish()) return;
    audio.confirm();
    title.hideLetter();
    if (openLetterId) {
      state.apply([`letterread:${openLetterId}`]);
      openLetterId = null;
    }
    player.frozen = false;
    // One line written back, chosen once the letter is down.
    if (letterReply && !pendingTravel) {
      const node = letterReply;
      letterReply = null;
      startNarration(node);
      return;
    }
    if (telegramShow) {
      // After it, nothing prompts: you sit where you stand, the music comes
      // back slowly, and the thread rests until you get up yourself.
      telegramShow = null;
      audio.setCut(false);
      if (!takeTravel()) {
        startSitting('', true);
      }
      return;
    }
    takeTravel();
  }
}
/** The node a letter asks to be answered with, while it is open. */
let letterReply: string | null = null;
/** The telegram's strips while its form is open (see src/ui/telegram.ts). */
let telegramShow: ReturnType<typeof revealTelegram> | null = null;

// ---------------------------------------------------------------- loop

let showDebug = false;
let bumps = 0;
/** Time until a wall may knock aloud again; see the bumped branch. */
let bumpQuiet = 0;
/** Paca's scripted amble off the pass, and her patience when blocked. */
let pacaWalk: Dir[] = [];
let pacaRetry = 0;
/** Consecutive refused steps with no progress between them; hint fuel. */
let stuckKnocks = 0;
let lastStuckHint = -Infinity;

/**
 * The always-armed motion witness (dev builds only). Records the player's
 * screen displacement every frame and flags micro-freezes: walking, then a
 * handful of frames without motion, then walking again. Survives reloads
 * because it lives in the build, not in an injected script. Read it with
 * soup.witness().
 */
type MotionEvent = { at: number; frames: number; gaps: number[]; gates?: string[] };
const MW = {
  ring: [] as [number, number, number, number][],
  events: [] as MotionEvent[],
  last: 0,
  lastIntent: '-' as string,
  gates: [] as string[],
};
function motionWitness() {
  if (!import.meta.env.DEV) return;
  const now = performance.now();
  const gap = MW.last ? now - MW.last : 0;
  MW.last = now;
  const [px, py] = player.renderPos();
  const r = MW.ring;
  r.push([now, gap, px, py]);
  const g = player.debugState();
  MW.gates.push(
    `${MW.lastIntent[0] ?? '-'}${g.moving ? 'M' : '.'} t${g.t} turn${g.turn} bump${g.bump} flow${g.flow}`,
  );
  if (r.length > 6000) {
    r.shift();
    MW.gates.shift();
  }
  const L = r.length;
  if (L < 15) return;
  const d = (i: number) => Math.hypot(r[i]![2] - r[i - 1]![2], r[i]![3] - r[i - 1]![3]);
  const mid = L - 8;
  if (d(mid) < 0.01 && d(mid - 1) >= 0.3) {
    let stillEnd = mid;
    while (stillEnd < L - 1 && d(stillEnd + 1) < 0.01) stillEnd++;
    const frozen = stillEnd - mid + 1;
    if (frozen <= 12 && stillEnd < L - 1 && d(stillEnd + 1) >= 0.3) {
      MW.events.push({
        at: now,
        frames: frozen,
        gaps: r.slice(mid - 2, stillEnd + 2).map((x) => +x[1].toFixed(1)),
        gates: MW.gates.slice(mid - 2, stillEnd + 2),
      });
      if (MW.events.length > 40) MW.events.shift();
    }
  }
}

/** Reused every frame; see renderer.setKept. */
const keptBodies: Actor[] = [];
function update(dt: number) {
  feetClock += dt;
  renderer.tick(dt);
  textbox.tick(dt);
  yes.ceremonies.tick(dt);
  // The pause strip is a real pause: no panel clock runs while it is up.
  tickPanels(panelList, dt, !stripEl.hidden);
  audio.tick(dt);
  stage.tick(dt);

  // The world turns.
  if (!Number.isFinite(todOverride) && mode === 'play') dayT = (dayT + dt / DAY_LEN) % 1;
  updateRhythm(dt);
  // Scheduled customs keep moving even while the player sits and watches;
  // sitting through one is, in fact, the whole point of two of them.
  updateStations(dt);
  updateStaging(dt);
  updateEndLight(dt);
  updateLampShot(dt);
  updateShots(dt);
  tendThread(dt);
  renderer.setNight(moodFor(shownMap().id) === 'interior' ? 0 : nightNow());
  renderer.setSun(sunNow());
  // The coast's mood follows the clock (garúa lid, noon glare), so keep it live.
  renderer.setMood(moodFor(shownMap().id));
  renderer.setRaining(rainingOn(map.id));
  stage.setAmbient(endAmbient(ambientNow()));
  stage.setGrade(0.28 * endLight.gold + 0.12 * endLight.lamp, 0.45 * endLight.gold + 0.7 * endLight.lamp);
  renderer.setShadowBoost(1 + 0.9 * endLight.gold + 0.5 * endLight.lamp);
  audio.setDucked(textbox.isOpen || celebrateT > 0 || curtainT !== null);
  audio.setWorldAmbience(nightLevel(dayT), rainingOn(map.id), dayT);

  // Sitting pushes in slowly, like settling; dialogue leans in just a little.
  // The last page leans in further, and slowly, on its own clock.
  const zoomT = endZoom() ||
    (yes.ceremonies.bowlUp && !calmFlash() ? 1.14 : sitting ? 1.15 : celebrateT > 0 ? 1.12 : textbox.isOpen || anyGameOpen() || uiCardOpen() || journalUI.isOpen || pauseMenu.isOpen || albumUI.isOpen ? 1.06 : 1);
  stage.setZoomTarget(zoomT);
  // Mirror the stage's zoom easing so pointer math maps screen to world
  // without reaching into the presenter's internals.
  uiZoom += (zoomT - uiZoom) * (1 - Math.exp(-dt * 9));
  if (Math.abs(uiZoom - zoomT) < 0.001) uiZoom = zoomT;
  // Story surfaces quiet the ambient HUD (toasts, chip, plate) around them.
  {
    const quiet =
      mode !== 'play' || textbox.isOpen || title.letterOpen || chapterClose.isOpen || journalUI.isOpen || anyGameOpen() || pauseMenu.isOpen || albumUI.isOpen || sitBreath;
    if (quiet !== quietHud) {
      quietHud = quiet;
      document.body.classList.toggle('quiet-hud', quiet);
      // Held, not lost: toasts and plates wait behind the hush and play
      // whole once it lifts.
      toasts.setHeld(quiet);
      holdPlate(quiet);
    }
    // A refresh held back behind a scene runs the moment the scene is gone.
    if (chipStale && !textbox.isOpen && !uiCardOpen() && !anyGameOpen()) refreshTaskChip();
    chipFold.tick(quiet);
    faceClearHud(quiet);
  }
  // The touch pad follows the same rhythm: overlays up, pad away.
  syncVpad();

  // Whoever is mid-sentence leans into it.
  renderer.setSpeaker(textbox.isTyping && talkingTo ? talkingTo.actor : null);
  // The player, and whoever they are talking to, are never lost behind a prop.
  keptBodies.length = 0;
  if (mode === 'play') keptBodies.push(player);
  if (talkingTo) keptBodies.push(talkingTo.actor);
  renderer.setKept(keptBodies);

  // The curiosity dot: does the cell you face have anything to say?
  if (mode === 'play' && !textbox.isOpen && !journalUI.isOpen && !sitting && !warp && !anyGameOpen() && !albumUI.isOpen) {
    const [fx, fy] = player.facingCell();
    const npcThere = villagersHere().some((v) => {
      const [ox, oy] = v.actor.occupies();
      return ox === fx && oy === fy;
    });
    // Only THINGS earn the dot (props, seats, mounds, people); bare ground
    // still answers when examined, but quietly, undiscovered on purpose,
    // unless a live arm there carries `cue` (an errand laid on the ground).
    const objKind = map.object(fx, fy)?.t;
    const groundKind = objKind === undefined ? map.ground(fx, fy).t : undefined;
    const groundCue =
      groundKind !== undefined &&
      (EXAMINES[groundKind]?.some((a) => a.cue && (!a.map || a.map === map.id) && state.check(a.when)) ?? false);
    const examThere =
      groundCue ||
      (objKind !== undefined &&
        objKind !== 'blocked' &&
        (sitKindsOn(map.id).has(objKind) ||
          (EXAMINES[objKind]?.some((a) => (!a.map || a.map === map.id) && state.check(a.when)) ?? false)));
    // Space goes to the thread's person before a prop (tryInteract): so does the dot.
    const aim = npcThere ? null : threadPersonBeside();
    // A mound near your feet is what Space digs (tryDig), so the dot sits on it.
    const mound = nearMound();
    renderer.setHint(mound ?? (aim ? aim.actor.occupies() : npcThere || examThere ? [fx, fy] : null));
  } else {
    renderer.setHint(null);
  }
  // The undug mounds glint until they are dug, wherever you stand.
  renderer.setGlints(moundCells());
  updatePapas(dt);
  updateSitting(dt);
  updateWarp(dt);

  // Chasca's camera: a quick white blink over the world.
  if (flashT > 0) {
    flashT = Math.max(0, flashT - dt);
    const a = flashT > 0.35 ? 1 : flashT / 0.35;
    // Calm mode (either reduced-motion signal) caps the blink at a glow.
    fadeEl.style.background = '#f8f4ea';
    fadeEl.style.opacity = String(calmFlash() ? Math.min(a * 0.9, 0.25) : a * 0.9);
    if (flashT === 0) {
      fadeEl.style.opacity = '0';
      fadeEl.style.background = '#17120e';
    }
  }

  if (input.takeDebug()) {
    showDebug = !showDebug;
    debugEl.dataset.on = showDebug ? '1' : '0';
  }
  if (input.takeMute()) {
    // The key was just pressed, so someone is looking: the reply shows even
    // over the title or the pause card.
    const line = audio.toggleMute() ? 'sound off' : 'sound on';
    if (quietHud) toasts.showNow(line);
    else toasts.show(line);
    if (pauseMenu.isOpen) pauseMenu.refresh();
  }

  input.pollGamepad();
  const act = input.takeAction() || dev.takeAction();
  if (act) noteAct(performance.now());
  const menuDir = input.takeMenuDir() ?? dev.takeMenuDir();
  const back = input.takeBack();
  const pauseKey = input.takePause();
  const journalKey = input.takeJournal() || dev.takeJournal();
  const threadKey = input.takeThread();
  const helpKey = input.takeHelp();
  maybeGlint(dt);
  tickWhisper(dt);

  // Any deliberate input or story freeze cancels a click-to-walk in flight.
  if (autoGoal && (player.frozen || warp || textbox.isOpen || act || back || pauseKey || journalKey || menuDir)) {
    cancelAuto();
  }

  // The savor pause: the world keeps breathing, input rests.
  if (celebrateT > 0) {
    celebrateT -= dt;
    if (celebrateT <= 0) audio.setDucked(textbox.isOpen || curtainT !== null);
  }

  if (pauseMenu.isOpen) {
    if (menuDir) {
      pauseMenu.onDir(menuDir);
      audio.select();
    }
    if (act) {
      pauseMenu.onAction();
      audio.confirm();
    }
    if ((back || pauseKey) && !act) {
      pauseMenu.onBack();
      audio.back();
    }
  } else if (mode === 'title') {
    if (title.confirmOpen) {
      // The erase question owns the keys: arrows choose, Space answers, Esc keeps.
      if (menuDir) {
        title.confirmDir(menuDir);
        audio.select();
      }
      if (act) {
        const did = title.confirmActivate();
        if (did === 'cancel') audio.back();
        else if (did === 'confirm' && !title.titleOpen) {
          // The deed's own callback already sounded (Begin again) or the
          // shelf took it; nothing more here.
        } else if (did === 'confirm') audio.confirm();
      } else if (back || pauseKey) {
        title.confirmBack();
        audio.back();
      }
    } else if (title.shelfOpen) {
      // The shelf owns the keys: arrows browse, Space acts, Esc backs out.
      if (menuDir) {
        title.shelfDir(menuDir);
        audio.select();
      }
      if (act) {
        const did = title.shelfActivate();
        if (did === 'confirm') audio.confirm();
        else if (did === 'warn') audio.denied();
      } else if (back || pauseKey) {
        title.closeShelf();
        audio.back();
      }
    } else {
      if (pauseKey) {
        // Nothing to pause yet; Esc on the title is a no-op.
      }
      if (menuDir) {
        title.onDir(menuDir);
        feedKonami(menuDir);
        audio.select();
      }
      if (act) titleActivate();
    }
  } else if (mode === 'naming') {
    // The flyleaf card owns the keyboard entirely (capture-phase listener),
    // so keys never arrive here. A gamepad's stick and buttons do: they steer
    // the look rows the same way the arrows do, or the highlight would sit
    // on "skin" while the pad had nowhere to go.
    if (menuDir) naming.dir(menuDir);
    if (act) naming.act();
    else if (back) naming.cancel();
  } else if (mode === 'letter') {
    if (act || back) letterAdvance();
  } else if (title.letterOpen) {
    // Mail from home, read mid-journey.
    if (act || back) letterAdvance();
  } else if (chapterClose.isOpen) {
    // The chapter-close spread: any affirmative puts it down. Onward. The
    // arrows reach the postcard, a detour that comes back to this card.
    if (menuDir) chapterClose.onDir(menuDir);
    if (act || back || pauseKey) {
      if (!(act ? chapterClose.onAction() : chapterClose.onBack())) {
        audio.pageFlip();
        chapterClose.close();
      }
    }
  } else if (!howtoEl.hidden) {
    // The how-to card: begin, or not yet. Either way, no harm done.
    if (menuDir === 'up' || menuDir === 'down' || menuDir === 'left' || menuDir === 'right') {
      const fwd = menuDir === 'down' || menuDir === 'right';
      howtoSel = (howtoSel + (fwd ? 1 : howtoOpts.length - 1)) % howtoOpts.length;
      renderHowto();
      audio.select();
    }
    if (act && howtoInGrace()) {
      // A leftover press from the panel that just closed: the card stays.
    } else if (act) {
      audio.confirm();
      closeHowto(howtoOpts[howtoSel] ?? null);
    } else if (back || pauseKey) {
      audio.back();
      closeHowto(null);
    }
  } else if (!stripEl.hidden) {
    // The in-panel pause strip: start over, keep at it, or step away. It
    // lies as a row, so left and right walk it as well as up and down.
    if (menuDir) {
      const fwd = menuDir === 'down' || menuDir === 'right';
      stripSel = (stripSel + (fwd ? 1 : STRIP_OPTS.length - 1)) % STRIP_OPTS.length;
      renderStrip();
      audio.select();
    }
    if (act) {
      audio.confirm();
      stripActivate();
    } else if (back || pauseKey) {
      audio.back();
      closeStrip();
    }
  } else if (albumUI.isOpen) {
    // Arrows are the album's page-turn keys; drain the walk-tap buffer so the
    // last turn does not spin the player around once the album is handed back.
    input.intent();
    if (menuDir) albumUI.onDir(menuDir);
    if (act || back || pauseKey) {
      albumUI.close();
      audio.pageFlip();
    }
  } else if (anyGameOpen()) {
    const g = games.find((x) => x.panel.isOpen);
    if (g) {
      const resting = panelResting(g.panel);
      if (panelDone(g.panel) && finishedChrome !== g.panel) {
        finishedChrome = g.panel;
        finishChrome(g.root);
      }
      if ((back || pauseKey) && panelDone(g.panel)) {
        // On the payoff, Esc means 'done here', not 'Start over' or 'Step
        // away': the strip's choices threw the win away, and the card came
        // back to be won again.
        if (!resting) g.panel.onAction();
      } else if (back || pauseKey) {
        showStrip(g);
        audio.pageFlip();
      } else if (helpKey && !panelDone(g.panel)) {
        showHowto(g, true);
      } else if (threadKey && panelDone(g.panel) && keepNow()) {
        // A pad's X keeps a copy of a finish, as K does on a keyboard.
      } else {
        // A fresh press inside the ready beat ends it and plays: the beat
        // only keeps the clock from starting under a hand that is not there yet.
        if (act) RUN.ready = 0;
        if (menuDir) g.panel.onDir(menuDir);
        if (act && !resting) g.panel.onAction();
        g.panel.hold?.(!resting && input.actionHeld());
        g.panel.steer?.(resting ? null : input.heldDir());
      }
    }
  } else if (textbox.isOpen) {
    walkHeading = null;
    landHeldSteps(dt);
    if (menuDir) {
      textbox.onDir(menuDir);
      audio.select();
    }
    // Esc mid-conversation opens the settings, straight to the sliders and
    // with no road back to the title: volume and text speed were out of
    // reach for the whole minute-long intro. X and Backspace still advance.
    if (pauseKey && celebrateT <= 0) {
      pauseMenu.open('settings');
      audio.pageFlip();
    } else if (act || back) textbox.onAction();
  } else if (journalUI.isOpen) {
    if (menuDir) {
      journalUI.onDir(menuDir);
      // Left and right turn a page of her book; up and down only point.
      if (menuDir === 'left' || menuDir === 'right') audio.pageTurn();
      else audio.select();
    }
    if (back || journalKey || act) {
      journalUI.close();
      audio.pageFlip();
    }
  } else if (sitting) {
    if (act || back || menuDir || journalKey || input.intent()) standUp();
  } else if (curtainT !== null) {
    // The held dark after the book: a stray key here once dropped the
    // player straight back at the well. Nothing answers until it lifts.
    input.intent();
  } else if (!warp) {
    if (pauseKey && celebrateT <= 0) {
      pauseMenu.open('menu');
      audio.pageFlip();
    } else if (journalKey) {
      journalUI.open();
      audio.pageFlip();
    } else if (threadKey && !state.has('keepsake.band') && !player.frozen && celebrateT <= 0) {
      // Before Carmen ties the band, N used to do nothing at all, and a
      // silent key reads as a broken one. One quiet line that does not spoil
      // the band (the reveal is hers) and points at the ribbon instead.
      const now = performance.now();
      if (now - threadToastAt > 20000) {
        threadToastAt = now;
        toasts.show('nothing on your wrist to ask yet; the journal’s ribbon knows the way');
      }
    } else if (threadKey && state.has('keepsake.band') && !player.frozen && celebrateT <= 0) {
      // Ask the band. The first deliberate press, ever, also retires the
      // chip's nudge: only a manual N counts, never a villager's offer or an
      // effect.
      state.set('thread.used');
      summonThread();
    } else if (celebrateT > 0) {
      // The moment is still landing; let it.
    } else if (settling()) {
      // A talk's settling steps still landing after its words closed.
      landHeldSteps(dt);
    } else if (act && (afterTalkHush() || spamHush() || groundHush() || introTimer !== 0 || resumeTimer !== 0)) {
      // The press that closed the last line had company: swallowed. So is
      // a press in the breath between the letter and the first words: it
      // used to read the well before the game had said anything at all.
    } else if (act) {
      if (!tryInteract()) {
        // Open air, and a game still waiting on its start flag: the how-to
        // card offers itself again. Declined lessons are only postponed,
        // and only re-offered back where they were declined.
        const g = pendingGame() ?? declinedNearHere();
        if (g) offerGame(g);
      }
    } else {
      const manual = dev.heldOverride() ?? input.intent();
      // A held key or stick always outranks a click-to-walk in progress.
      if (manual && autoGoal) cancelAuto();
      const intent = manual ?? autoIntent();
      if (manual) slideIfSnagged(manual);
      MW.lastIntent = intent ?? '-';
      walkHeading = intent;
      // The camera leans a little into sustained walking, easing home at rest.
      const lead = intent
        ? { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[intent]
        : [0, 0];
      camera.lead(lead?.[0] ?? 0, lead?.[1] ?? 0, dt);
      const prevX = player.x;
      const prevY = player.y;
      const ev = player.update(dt, { intent, blocked: blockedFor(player) });
      // Feet in motion: the band's glint only invites people mid-wander.
      if (intent && player.isMoving) walkAt = performance.now();
      if (ev?.kind === 'arrived') stuckKnocks = 0;
      // The quiet decays whether or not you are still leaning on the wall, so
      // walking off and bumping again later knocks properly.
      if (bumpQuiet > 0) bumpQuiet = Math.max(0, bumpQuiet - dt);
      if (ev?.kind === 'bumped') {
        bumps++;
        // Holding into a wall re-thudded every fifth of a second, which turns
        // a soft cue into a woodpecker. The first knock speaks; leaning on it
        // only murmurs.
        if (bumpQuiet <= 0) {
          audio.bump();
          bumpQuiet = 0.5;
        }
        // The gentle-hint valve: a player pushing on the same closed door is
        // asking the game a question. After a few insistent knocks, answer
        // it with the open thread the chip is already showing, where their
        // eyes are. Never more than once a minute; stuck, not nagged.
        // The answer is the chip itself, glowing once and unfolding on a
        // phone: it used to toast the chip's own sentence again under it,
        // the same words twice, every minute the wall was leaned on.
        stuckKnocks++;
        if (stuckKnocks >= 4 && performance.now() - lastStuckHint > 60000) {
          if (!errandEl.hidden) {
            chipFold.call();
            lastStuckHint = performance.now();
          }
          stuckKnocks = 0;
        }
        // A villager stepped into the planned path; route around them.
        // Leaning on someone with the keys: after a few knocks, they make way.
        const into = stepFrom(...player.occupies(), player.dir);
        if (pushCell && pushCell[0] === into[0] && pushCell[1] === into[1] && feetClock - pushAt < 0.5) pushKnocks++;
        else pushKnocks = 1;
        pushCell = into;
        pushAt = feetClock;
        if (autoGoal) replanAuto();
        // The full caporal does not appreciate walls.
        if (state.has('carry.chicha')) {
          sloshes++;
          audio.slosh();
          if (sloshes >= 3) {
            sloshes = 0;
            state.clearFlag('carry.chicha');
            state.set('chicha.spilled');
            toasts.show('...the glass is empty. Rosa is going to enjoy this.');
          } else {
            toasts.show(`the chicha sloshes! (${sloshes}/3)`);
          }
        }
      }
      if (ev?.kind === 'arrived') {
        lastStepDir = stepDirBetween([prevX, prevY], [ev.x, ev.y]);
        audio.step(map.ground(ev.x, ev.y).t);
        petalStep(ev.x, ev.y);
        renderer.puffAt(prevX, prevY);
        const trig = map.triggerAt(ev.x, ev.y);
        if (trig?.type === 'door') startWarp(trig);
      }
      releaseIdleLean();
      for (const v of villagersHere()) {
        if (v === paca && pacaWalk.length > 0) continue;
        updateVillager(v, dt);
      }
      unstack();
    }
  }

  // Paca yields the pass, one llama-meter, once Faustino whistles. If the
  // player is on the road to see it, she ambles aside like a creature with
  // legs; the teleport is only for catching up with events nobody watched.
  if (paca && state.has('paca.moved') && paca.actor.x === 30 && paca.actor.y === 6) {
    if (map.id === 'east-road' && pacaRetry <= 0) {
      if (pacaWalk.length === 0) pacaWalk = ['left', 'left', 'up', 'up'];
    } else if (map.id !== 'east-road') {
      paca.actor.placeAt(28, 4, 'down');
    }
  }
  if (pacaRetry > 0) pacaRetry -= dt;
  if (paca && pacaWalk.length > 0 && map.id === 'east-road' && mode === 'play') {
    const d = pacaWalk[0]!;
    const ev = paca.actor.update(dt, { intent: d, blocked: blockedFor(paca.actor) });
    if (ev?.kind === 'arrived') pacaWalk.shift();
    else if (ev?.kind === 'bumped') {
      // Someone is standing in her considered route. She waits them out and
      // reconsiders shortly; llamas are patient about being right.
      pacaWalk = [];
      pacaRetry = 1.2;
    }
  }

  if (mode === 'title') {
    // Attract mode: the camera drifts across wherever the journey paused,
    // like a memory browsing itself behind the cover.
    attractT += dt;
    const wx = (map.w * TILE) / 2 + Math.sin(attractT * 0.045) * map.w * TILE * 0.32 - TILE / 2;
    const wy = (map.h * TILE) / 2 + Math.sin(attractT * 0.031 + 1.7) * map.h * TILE * 0.32 - TILE / 2;
    camera.follow(wx, wy, map.w, map.h);
    fitCameraToCrop(wx, wy);
  } else {
    const [rpx, rpy] = player.renderPos();
    // The ending frames its own shots; everywhere else the player is it.
    const [ppx, ppy] = endFocus(rpx, rpy);
    camera.follow(ppx, ppy, map.w, map.h, 1 - endFrameK());
    fitCameraToCrop(ppx, ppy);
    clearHomeBar(ppy);
    clearPadStrip(dt);
    liftForWords(dt);
    frameSitting(dt);
    updateRosaCall(dt);
  }

  // Remember where we stand; persisted alongside the next save. Mutated in
  // place: allocating a fresh object 60 times a second is how GC hitches start.
  if (mode === 'play') {
    if (!state.place) state.place = { map: map.id, x: player.x, y: player.y, dir: player.dir };
    else {
      state.place.map = map.id;
      state.place.x = player.x;
      state.place.y = player.y;
      state.place.dir = player.dir;
    }
  }

  motionWitness();
  // The dev snapshot is built only where a walker can read it: in a shipped
  // build publish() returned at once, after the object was built every frame.
  if (import.meta.env.DEV) {
    dev.publish({
      mode,
      map: map.id,
      tile: [player.x, player.y],
      px: player.renderPos(),
      cam: [camera.x, camera.y],
      dir: player.dir,
      facing: player.facingCell(),
      dialogue: textbox.currentNode,
      journalOpen: journalUI.isOpen,
      weaveOpen: games.some((g) => g.def.flag === 'weave.start' && g.panel.isOpen),
      howtoOpen: !howtoEl.hidden,
      stripOpen: !stripEl.hidden,
      card: modalCard(),
      pages: state.pageCount(),
      sitting,
      pose: player.pose,
      ceremony: yes.ceremonies.snapshot(),
      errand: state.errand,
      npcs: Object.fromEntries(villagersHere().map((v) => [v.def.id, v.actor.occupies()])),
      rhythm: {
        nk: Number(nightLevel(dayT).toFixed(3)),
        seated: villagersHere().filter((v) => v.seated).map((v) => v.def.id),
        gone: villagers.filter((v) => v.def.map === map.id && v.fade <= 0.02).map((v) => v.def.id),
        fading: villagers
          .filter((v) => v.def.map === map.id && v.fade > 0.02 && v.fade < 1)
          .map((v) => v.def.id),
      },
      stations: stationsRt.map((st) => ({
        id: st.def.id,
        on: st.def.mode === 'gather' ? gatherOn(st, nightLevel(dayT)) : roundRuns(st, nightLevel(dayT)),
        idx: st.round.idx,
        done: st.round.done,
        here: st.berths.filter((b) => b.v.def.map === st.def.map).map((b) => b.v.def.id),
        seated: st.berths.filter((b) => b.v.def.map === st.def.map && b.v.seated).map((b) => b.v.def.id),
        at: st.berths.map((b) => [b.v.def.map, ...b.v.actor.occupies(), b.v.actor.frozen ? 'F' : '']),
        lamps: [...stationLampEase.entries()]
          .filter(([k]) => k.startsWith(`${st.def.map}:`))
          .map(([, e]) => Number(e.k.toFixed(2))),
      })),
      bumps,
      auto: autoGoal ? { kind: autoGoal.kind, cell: autoGoal.cell, path: autoPath.slice(0, 8) } : null,
      thread: {
        out: renderer.threadOut,
        shownAt: Math.round(threadShownAt),
        glintAt: Math.round(glintShownAt),
        last: threadLast,
      },
    });
  }
}

/** Frames that rendered to the end; the loader waits for the first. */
let framesDrawn = 0;
function render() {
  renderFrame();
  framesDrawn++;
}
function renderFrame() {
  // The vista draws the village below the pass, from its own camera.
  const vm = shownMap();
  const cam = shownCam();
  const sprites = vistaOn
    ? villagers.filter((v) => v.def.map === vm.id && v.fade > 0.02 && state.check(v.def.when))
    : // Mounds first: the sort is stable, so a body standing on one draws
      // over the soil instead of wearing it on its feet.
      [...moundsHere(), ...spritesHere()];
  renderer.drawWorld(vm, cam, sprites);

  // Every fire and lamp on this map becomes a flickering point light.
  // Outdoors they wake with the dusk; interior fires carry the room all day.
  const indoors = moodFor(vm.id) === 'interior';
  const nk = indoors ? 0 : nightNow();
  const outdoorK = indoors ? 1 : 0.25 + 0.75 * Math.min(1, nk * 2);
  const specs: LightSpec[] = (fireCells[vm.id] ?? []).flatMap(([cx, cy, kind]) => {
    const def = GLOW_STYLE[kind] ?? { r: 30, color: 0xffb066, flicker: 0.4, lift: 3 };
    const x = cx * TILE + TILE / 2 - cam.x;
    const y = cy * TILE + TILE / 2 - def.lift - cam.y;
    // A lamp on a lamplighter's round holds its daytime ember until she
    // reaches it; every other light wakes with the dusk as it always has,
    // except in the vista, where they come on ahead of the camera.
    const wake = stationLampWake(vm.id, cx, cy) ?? (vistaOn ? vistaWake(cx * TILE, cy * TILE) : null);
    const dayK = wake === null ? outdoorK : 0.25 + Math.max(0, outdoorK - 0.25) * wake;
    // On the last evening the lamps carry the stone: a wider pool each.
    const pool = indoors ? 1.35 : 1 + 0.35 * endLight.lamp;
    const core: LightSpec = { x, y, r: def.r * pool * dayK, color: def.color, flicker: def.flicker };
    // Indoors, every fire also pools a broad dim warmth across the room, so
    // the space feels inhabited rather than spot-lit.
    return indoors
      ? [core, { x, y: y + 6, r: def.r * 3.2, color: 0x54331c, flicker: 0.08 }]
      : [core];
  });
  // The last page is written in a pool of lamplight at the well: the people
  // round it warm, the plaza beyond going down into the evening. Not yet in
  // the vista: the well is still waiting for the page.
  if (vm.id === 'village' && endLight.lamp > 0 && !vistaOn) {
    specs.push({
      x: WELL_PX[0] - cam.x,
      y: WELL_PX[1] + 10 - cam.y,
      r: 58 * endLight.lamp,
      color: 0xffc07a,
      flicker: 0.1,
    });
  }
  // The vigil candle Refugio lit for you, in your hands until it is set.
  if (vm.id === 'camposanto' && state.has('c9.candle') && !state.has('c9.candle.set') && !vistaOn) {
    const [rx, ry] = player.renderPos();
    specs.push({ x: rx + TILE / 2 + 3 - cam.x, y: ry + 2 - cam.y, r: 30, color: 0xffc070, flicker: 0.35 });
  }
  // And after the book, wherever you wander in the village, a little of it goes with you.
  // (At the well itself its own pool already holds you.)
  if (afterglow && !vistaOn) {
    const [rx, ry] = player.renderPos();
    const fromWell = Math.hypot(rx + TILE / 2 - WELL_PX[0], ry + TILE / 2 - WELL_PX[1]);
    const k = smooth01((fromWell - 20) / 40) * endLight.lamp;
    if (k > 0) specs.push({ x: rx + TILE / 2 - cam.x, y: ry + 4 - cam.y, r: 34 * k, color: 0xffc58a, flicker: 0.06 });
  }
  // At dusk the houses light their windows from inside.
  if (nk > 0.3) {
    for (const [wx, wy] of houseWindows[vm.id] ?? []) {
      const wake = windowWake(vm.id, wx, wy);
      if (wake <= 0) continue;
      specs.push({
        x: wx - cam.x,
        y: wy - cam.y,
        r: (15 + nk * 6) * wake,
        color: 0xffc878,
        flicker: 0.08,
      });
    }
  }
  stage.setLights(specs);
  stage.render();

  // The walk marker rides the world through the same lens the click used.
  if (markCell) {
    const [mx, my] = worldToScreen(markCell[0] * TILE + TILE / 2, markCell[1] * TILE + TILE / 2);
    markEl.style.left = `${mx}px`;
    markEl.style.top = `${my}px`;
  }

  if (showDebug) {
    const [fx, fy] = player.facingCell();
    debugEl.textContent = [
      `map    ${map.name} (${map.id})  ${map.w}x${map.h}  mode ${mode}`,
      `tile   ${player.x},${player.y}  facing ${player.dir}`,
      `front  ${fx},${fy}  ${blockedFor(player)(fx, fy) ? 'solid' : 'open'}`,
      `pages  ${state.pageCount()}  errand ${state.errand ?? '-'}`,
      `node   ${textbox.currentNode || '-'}  bumps ${bumps}`,
      `step   ${(STEP_DUR * 1000).toFixed(0)}ms  turn ${(TURN_DELAY * 1000).toFixed(0)}ms`,
    ].join('\n');
  }
}

// ---------------------------------------------------------------- pointer & touch
//
// First-class mouse and touch play. One rule keeps double-fires impossible:
// game surfaces (canvas, dialogue, minigame panels, d-pad) act on pointerdown;
// menu rows act on click, with mouseover driving the same cursor the keyboard
// drives. Every activation goes through the components' existing public
// methods, so a click is indistinguishable from the key it stands in for.

const frameEl = $('frame');
const choicesEl = $('tb-choices');

// The presenter eases its zoom every tick; mirror it (same constant) so
// screen-to-world stays exact without reaching into the stage's internals.
let uiZoom = 1;

function viewScale(): number {
  return Math.max(1, window.innerWidth / VIEW_W, window.innerHeight / VIEW_H) * uiZoom;
}

/**
 * The words never cover the people saying them. The textbox lies across the
 * bottom of the screen, and the camera stops at a map's edge, so a talk near
 * the bottom of a map (Rosa's first, in front of her pot; the terraces'
 * corner on a phone) happened under the box with only two hats showing.
 * While words are on screen the frame lifts until both speakers stand clear
 * above the box, past the map's edge if it must (what lies beyond is the
 * frame's own dark margin), eased in and eased back out when the words close.
 */
let wordsLift = 0;
let wordsTop = -1;
/** The box's bottom edge when it sits at the top of the frame (TalkSeat wordsUp), else -1. */
let wordsUnder = -1;
let wordsTopAt = -Infinity;
const WORDS_MARGIN = 6; // logical px of air between feet and the box
const WORDS_HEADROOM = 6; // and between the hats and the frame's top
/** How far a standing figure's hat rises above its cell, in logical px. */
const FIGURE_HAT = 13;
/**
 * Who the words are about: the player, whoever they are talking to, and the
 * person named on the line if they are here and near. A narration can be
 * spoken by someone standing beside you (Justina at the dig: "Puma maki!"
 * came from under the textbox, g3 desk-37), and an arrival's narration has
 * nobody but the traveler.
 */
function wordsPeople(): Actor[] {
  const people = [player, ...(talkingTo ? [talkingTo.actor] : [])];
  const who = NODES[textbox.currentNode]?.lines[textbox.currentLine]?.who;
  if (who) {
    const [px, py] = player.occupies();
    const named = villagersHere().find((v) => {
      if (v.def.name !== who || v === talkingTo) return false;
      const [x, y] = v.actor.occupies();
      // Near enough to share the frame: a speaker further off is a voice
      // from elsewhere, and the camera should not leave the traveler for it.
      return Math.abs(x - px) <= 8 && Math.abs(y - py) <= 7;
    });
    if (named) people.push(named.actor);
  }
  return people;
}
function liftForWords(dt: number) {
  let target = 0;
  if (textbox.isOpen && mode === 'play' && !vistaOn) {
    const now = performance.now();
    if (now - wordsTopAt > 200) {
      // Re-read now and then: the box grows when choices appear.
      wordsTopAt = now;
      const r = document.getElementById('textbox')?.getBoundingClientRect();
      wordsTop = r && r.height > 0 ? r.top : -1;
      wordsUnder = r && r.height > 0 && textboxEl.classList.contains('up') ? r.bottom : -1;
    }
    if (wordsTop > 0) {
      let feet = -Infinity;
      let head = Infinity;
      for (const a of wordsPeople()) {
        const [, ry] = a.renderPos();
        feet = Math.max(feet, ry + TILE);
        head = Math.min(head, ry - FIGURE_HAT);
      }
      // Words at the top: clear of the box above and the frame's foot below.
      const up = wordsUnder > 0;
      const boxWorld = screenToWorld(0, up ? window.innerHeight : wordsTop)[1];
      const topWorld = screenToWorld(0, up ? wordsUnder : 0)[1];
      // Clear of the box below and of the frame's top above, at either edge of the map.
      target = wordsLiftTarget(head, feet, topWorld, boxWorld, WORDS_MARGIN, WORDS_HEADROOM);
    }
  } else {
    wordsTopAt = -Infinity;
  }
  wordsLift += (target - wordsLift) * (1 - Math.exp(-dt * 6));
  if (Math.abs(wordsLift) < 0.05) wordsLift = 0;
  camera.y += wordsLift;
}

function screenToWorld(sx: number, sy: number): [number, number] {
  const s = viewScale();
  return [
    (sx - (window.innerWidth - VIEW_W * s) / 2) / s + camera.x,
    (sy - (window.innerHeight - VIEW_H * s) / 2) / s + camera.y,
  ];
}

function worldToScreen(wx: number, wy: number): [number, number] {
  const s = viewScale();
  return [
    (wx - camera.x) * s + (window.innerWidth - VIEW_W * s) / 2,
    (wy - camera.y) * s + (window.innerHeight - VIEW_H * s) / 2,
  ];
}

/**
 * Cover-fit crops the long axis: a very tall or very wide window shows only
 * the middle of the frame the camera frames (the frame itself turns upright
 * on upright screens, config.viewFor, so the crop stays modest). The engine
 * camera clamps to the full frame, so within a few tiles of a map edge the player could
 * stand entirely outside the visible slice. After each follow, re-center the
 * followed point inside what is actually on screen, letting the camera run
 * into the cropped margin, which is off-screen by definition. On 16:9
 * desktops the crop is zero and this never fires; the threshold also spares
 * mild ratios (16:10, 21:9) so their camera lead stays exactly as it was.
 */
/**
 * At a map's south edge the camera stops and the traveler's feet stood
 * under a phone's home indicator. The view rises past the edge (into the
 * frame's own dark margin) just enough to keep them clear. Zero on a desk.
 */
function clearHomeBar(py: number) {
  const lift = homeBarLift(worldToScreen(0, py + TILE)[1], window.innerHeight, safeBottom());
  if (lift > 0) camera.y += lift / viewScale();
}

/**
 * Upright, the thumb's strip (the stick's corner, the ✦ and its column)
 * spans the bottom of a phone, and at a map's south edge the camera parked
 * the traveler and Rosa inside it: her call cut off at the edge, taps on her
 * caught by the pad (r3). The view rises past the edge, as it does for the
 * home bar, until the traveler and whoever they are heading to (the one
 * they tapped, else the one the chip is about, once near the frame) stand
 * above the strip: the bottom inset plus the pad's height, plus a little
 * air. Never so far that the traveler's hat leaves the top (the chip steps
 * aside for a body under it). Zero on a desk, lying down, and under words
 * or a game, which frame themselves.
 */
const PAD_AIR = 10; // CSS px between feet and the strip
let padLift = 0;
let padStrip = -1;
let padStripAt = -Infinity;
function clearPadStrip(dt: number) {
  const now = performance.now();
  if (now - padStripAt > 250) {
    padStripAt = now;
    padStrip = padStripTop();
  }
  let target = 0;
  if (padStrip > 0 && mode === 'play' && !textbox.isOpen && !sitting && !warp && !anyGameOpen()) {
    const roof = safeInsets().top + PAD_AIR;
    const [, py] = player.renderPos();
    let feet = py + TILE;
    const lead = autoGoal?.npc ?? villagersHere().find((v) => v.def.id === taskLead());
    if (lead && lead.fade > 0.02) {
      const [lx, ly] = lead.actor.renderPos();
      const [sx, sy] = worldToScreen(lx + TILE / 2, ly + TILE);
      const W = window.innerWidth;
      if (sx > -W / 2 && sx < W * 1.5 && sy > roof && sy < window.innerHeight + TILE * viewScale()) feet = Math.max(feet, ly + TILE);
    }
    const lift = wordsLiftTarget(py - FIGURE_HAT, feet, screenToWorld(0, roof)[1], screenToWorld(0, padStrip)[1], 0, 0);
    target = Math.max(0, lift);
  }
  padLift += (target - padLift) * (1 - Math.exp(-dt * 5));
  if (padLift < 0.05) padLift = 0;
  camera.y += padLift;
}

/** Upright with the pad out, the strip's top in CSS px (the ✦'s top, less air); -1 otherwise. */
function padStripTop(): number {
  if (vpad.hidden || vpad.classList.contains('vp-quiet') || window.innerHeight <= window.innerWidth) return -1;
  const act = vpad.querySelector('[data-act="action"]')?.getBoundingClientRect();
  return act && act.height > 0 ? act.top - PAD_AIR : -1;
}

function fitCameraToCrop(tx: number, ty: number) {
  const s = viewScale();
  const cropX = (VIEW_W - window.innerWidth / s) / 2;
  const cropY = (VIEW_H - window.innerHeight / s) / 2;
  const SIG = 24; // logical px of one-sided crop before recentering matters
  if (cropX > SIG) {
    const worldW = map.w * TILE;
    const want = tx + TILE / 2 - VIEW_W / 2;
    camera.x =
      worldW <= VIEW_W - 2 * cropX
        ? (worldW - VIEW_W) / 2
        : Math.min(Math.max(want, -cropX), worldW - VIEW_W + cropX);
  }
  if (cropY > SIG) {
    const worldH = map.h * TILE;
    const want = ty + TILE / 2 - VIEW_H / 2;
    camera.y =
      worldH <= VIEW_H - 2 * cropY
        ? (worldH - VIEW_H) / 2
        : Math.min(Math.max(want, -cropY), worldH - VIEW_H + cropY);
  }
}

// Injected styles: overlays become clickable (the HUD layer is pointer-inert
// by design), menu rows advertise themselves, and the walk marker + touch
// pad get their journal-ink dress. index.html stays untouched.
{
  const style = document.createElement('style');
  style.textContent = `
    #textbox, #journal, #pause, #title, #letter, #weave, .mg-overlay { pointer-events: auto; }
    #textbox, .tb-choice, .t-opt, .p-opt, .p-row, .j-tab, .j-item, .letter-paper { cursor: pointer; }
    #stagegl { touch-action: none; }
    #walkmark {
      position: absolute;
      width: 26px; height: 26px;
      margin: -13px 0 0 -13px;
      border-radius: 50%;
      border: 2px solid rgba(242, 230, 208, 0.85);
      box-shadow: 0 0 10px rgba(217, 164, 65, 0.55), inset 0 0 6px rgba(217, 164, 65, 0.45);
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.35s ease;
    }
    #walkmark.on { opacity: 1; animation: walkRipple 1s ease-out infinite; }
    @keyframes walkRipple {
      0% { transform: scale(0.5); opacity: 0.95; }
      70% { transform: scale(1); opacity: 0.5; }
      100% { transform: scale(1.2); opacity: 0.1; }
    }
    #vpad {
      position: absolute; inset: 0;
      pointer-events: none;
      transition: opacity 0.22s ease;
    }
    #vpad[hidden] { display: none; }
    /* A paper overlay is up (dialogue, journal, pause, a card, the title):
     * every one of those is tap-first, so the pad steps out of the light. */
    #vpad.vp-quiet { opacity: 0; }
    #vpad.vp-quiet .vp-b { pointer-events: none; }
    .vp-pad {
      position: absolute;
      left: calc(14px + env(safe-area-inset-left, 0px));
      bottom: calc(14px + env(safe-area-inset-bottom, 0px));
      width: 168px; height: 168px;
      display: grid; gap: 5px;
      grid-template-areas: '. u .' 'l . r' '. d .';
      grid-template-columns: 1fr 1fr 1fr;
      grid-template-rows: 1fr 1fr 1fr;
    }
    .vp-b {
      pointer-events: auto;
      touch-action: none;
      -webkit-user-select: none; user-select: none;
      -webkit-tap-highlight-color: transparent;
      min-width: 44px; min-height: 44px; padding: 0;
      border: 1.5px solid rgba(242, 230, 208, 0.38);
      border-radius: 12px;
      background: rgba(23, 18, 14, 0.34);
      color: rgba(242, 230, 208, 0.9);
      font-size: 16px;
      font-family: inherit;
      line-height: 1;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 240, 210, 0.08);
    }
    .vp-b:active {
      background: rgba(122, 59, 34, 0.55);
      border-color: rgba(242, 230, 208, 0.6);
    }
    .vp-pad [data-dir='up'] { grid-area: u; }
    .vp-pad [data-dir='left'] { grid-area: l; }
    .vp-pad [data-dir='right'] { grid-area: r; }
    .vp-pad [data-dir='down'] { grid-area: d; }
    /* The Walking setting picks one lower-left tenant: the floating stick
     * by default, the button cluster for anyone who asks. */
    body:not(.walk-buttons) .vp-pad { display: none; }
    body.walk-buttons .vp-stick { display: none; }
    .vp-stick {
      position: absolute;
      left: 0;
      bottom: 0;
      width: min(46vw, 340px);
      height: min(52vh, 300px);
      pointer-events: auto;
      touch-action: none;
      -webkit-user-select: none; user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    #vpad.vp-quiet .vp-stick { pointer-events: none; }
    .vp-ring {
      position: absolute;
      width: 96px; height: 96px;
      margin: -48px 0 0 -48px;
      border-radius: 50%;
      border: 1.5px solid rgba(242, 230, 208, 0.42);
      background: rgba(23, 18, 14, 0.22);
      box-shadow: inset 0 0 10px rgba(217, 164, 65, 0.18);
      pointer-events: none;
    }
    .vp-ring[hidden] { display: none; }
    .vp-pebble {
      position: absolute;
      left: 50%; top: 50%;
      width: 40px; height: 40px;
      border-radius: 50%;
      background: rgba(242, 230, 208, 0.82);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3), 0 0 10px rgba(217, 164, 65, 0.4);
    }
    .vp-hint {
      position: absolute;
      left: 36px;
      bottom: calc(64px + env(safe-area-inset-bottom, 0px));
      width: 150px;
      text-align: center;
      pointer-events: none;
      transition: opacity 0.8s ease;
    }
    .vp-hint.gone { opacity: 0; }
    .vp-hint.over-face:not(.gone) { opacity: 0.22; }
    /* A minigame panel owns the middle and its left rule runs through this
     * corner; the lesson is about walking and waits for the world. */
    #vpad.vp-game .vp-hint { opacity: 0; }
    .vp-hint-ring {
      width: 72px; height: 72px;
      margin: 0 auto 7px;
      border-radius: 50%;
      border: 2px dashed rgba(242, 230, 208, 0.55);
      animation: vpHintPulse 2.2s ease-in-out infinite;
    }
    .vp-hint-line {
      font-family: var(--hand, cursive);
      font-size: 15px;
      /* #frame zeroes line-height for the canvas; without its own leading
       * the two wrapped lines of this hint printed on top of each other. */
      line-height: 1.3;
      color: rgba(242, 230, 208, 0.9);
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.65);
      transform: rotate(-1.2deg);
    }
    @keyframes vpHintPulse {
      0%, 100% { transform: scale(1); opacity: 0.55; }
      50% { transform: scale(1.07); opacity: 0.95; }
    }
    body.reduce-motion .vp-hint-ring { animation: none; opacity: 0.7; }
    .vp-side {
      position: absolute;
      right: calc(14px + env(safe-area-inset-right, 0px));
      bottom: calc(14px + env(safe-area-inset-bottom, 0px));
      display: flex; flex-direction: column; align-items: flex-end; gap: 12px;
    }
    .vp-act {
      width: 72px; height: 72px;
      border-radius: 50%;
      font-size: 24px;
      border-color: rgba(200, 165, 91, 0.55);
    }
    .vp-small { width: 48px; height: 48px; border-radius: 50%; opacity: 0.92; }
    .vp-small[hidden] { display: none; }
    /* A phone lying down is a short room: the pad hugs the corners tighter
     * so the minigame panels keep the middle of the stage. */
    @media (pointer: coarse) and (max-height: 500px) {
      .vp-pad {
        left: calc(10px + env(safe-area-inset-left, 0px));
        bottom: calc(10px + env(safe-area-inset-bottom, 0px));
        width: 140px; height: 140px; gap: 4px;
      }
      .vp-pad .vp-b { min-width: 42px; min-height: 42px; }
      .vp-side {
        right: calc(10px + env(safe-area-inset-right, 0px));
        bottom: calc(10px + env(safe-area-inset-bottom, 0px));
        gap: 8px;
      }
      .vp-act { width: 60px; height: 60px; }
      .vp-small { width: 44px; height: 44px; }
      /* Half of a short room is a strip: the hint ring sat above it, and a
       * thumb resting in the ring landed outside the corner it teaches. */
      .vp-stick { height: min(85vh, 300px); }
    }
    /* A minigame owns the middle: the journal and the thread wait for the
     * world (they sat on the panel's legend), and the stick keeps to the
     * margin the panel leaves it, so a finger on the art reaches the art. */
    #vpad.vp-game [data-act="journal"], #vpad.vp-game [data-act="thread"], #vpad.vp-game #sidewaystab { display: none; }
    @media (pointer: coarse) and (max-height: 500px) and (orientation: landscape) {
      #vpad.vp-game .vp-stick { width: calc(env(safe-area-inset-left, 0px) + 92px); height: 100%; }
    }
    @media (pointer: coarse) and (hover: none) and (orientation: portrait) and (max-width: 600px) {
      #vpad.vp-game .vp-stick { height: calc(130px + env(safe-area-inset-bottom, 0px)); }
    }
  `;
  document.head.appendChild(style);
}

// ---- the walk marker: a soft ripple on the clicked tile ----

const markEl = document.createElement('div');
markEl.id = 'walkmark';
frameEl.insertBefore(markEl, $('hud'));
let markCell: [number, number] | null = null;

function showMark(x: number, y: number) {
  markCell = [x, y];
  markEl.classList.add('on');
}

function hideMark() {
  markEl.classList.remove('on');
}

// ---- click-to-walk: BFS over the live collision the player actually faces ----

type AutoGoal = { kind: 'walk' | 'interact'; cell: [number, number]; npc?: Villager };
let autoPath: [number, number][] = [];
let autoGoal: AutoGoal | null = null;

function cancelAuto() {
  autoPath = [];
  autoGoal = null;
  hideMark();
}

/**
 * Shortest path from the player to (tx,ty), or to any open cell beside it
 * when `adjacentTo` (for talking to someone rather than standing on them).
 * Returns the cells to walk, start excluded, or null when unreachable.
 */
function findPath(tx: number, ty: number, adjacentTo: boolean): [number, number][] | null {
  // Plan from the cell the player is committed to, not the one being left.
  const from = player.occupies();
  return alongThread(from, tx, ty, adjacentTo) ?? pathBetween(from, tx, ty, blockedFor(player), adjacentTo);
}

/**
 * A tap on the yarn ahead (or on the person it loops), from a cell the yarn
 * runs through: the walk keeps to the yarn, the way it was shown. The
 * shortest walk cut the corners off the marigold lane, and a lane is sown by
 * walking it. Null when the player is off the thread, the tap is elsewhere,
 * or someone now stands on the way.
 */
function alongThread(from: [number, number], tx: number, ty: number, adjacentTo: boolean): [number, number][] | null {
  if (!renderer.threadOut || !threadLast || threadAimMap !== map.id) return null;
  const tiles = threadLast.tiles;
  const loop = threadLast.loop;
  const i = tiles.findIndex(([x, y]) => x === from[0] && y === from[1]);
  const j = adjacentTo
    ? loop && loop[0] === tx && loop[1] === ty ? tiles.length - 1 : -1
    : tiles.findIndex(([x, y]) => x === tx && y === ty);
  if (i < 0 || j <= i) return null;
  const rest = tiles.slice(i + 1, j + 1);
  const blocked = blockedFor(player);
  return rest.some(([x, y]) => blocked(x, y)) ? null : rest;
}

/** The BFS itself, over the current map, from any walker's committed cell.
 * Click-to-walk and the scheduled customs both plan through here. */
function pathBetween(
  from: [number, number],
  tx: number,
  ty: number,
  blocked: (x: number, y: number) => boolean,
  adjacentTo = false,
): [number, number][] | null {
  const w = map.w;
  const [px, py] = from;
  const goals = new Set<number>();
  if (adjacentTo) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const gx = tx + dx;
      const gy = ty + dy;
      if (map.inBounds(gx, gy) && !blocked(gx, gy)) goals.add(gy * w + gx);
    }
    if (goals.size === 0) return null;
    if (goals.has(py * w + px)) return [];
  } else {
    if (tx === px && ty === py) return [];
    goals.add(ty * w + tx);
  }
  const prev = new Map<number, number>();
  const start = py * w + px;
  const queue = [start];
  const seen = new Set([start]);
  for (let head = 0; head < queue.length; head++) {
    const ci = queue[head] ?? 0;
    const cx = ci % w;
    const cy = (ci - cx) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      const ni = ny * w + nx;
      if (!map.inBounds(nx, ny) || seen.has(ni)) continue;
      seen.add(ni);
      if (blocked(nx, ny)) continue;
      prev.set(ni, ci);
      if (goals.has(ni)) {
        const path: [number, number][] = [];
        for (let at = ni; at !== start; at = prev.get(at) ?? start) {
          const ax = at % w;
          path.unshift([ax, (at - ax) / w]);
        }
        return path;
      }
      queue.push(ni);
    }
  }
  return null;
}

/** Is this cell where an open task's `at` points, on this map? */
function isTaskTarget(x: number, y: number): boolean {
  return journalUI.activeTaskDefs().some((t) => {
    const at = atFor(t, state);
    return !!at && at[0] === map.id && at[1] === x && at[2] === y;
  });
}

/** Anything on this cell the action button would engage with. */
function interactableAt(x: number, y: number): boolean {
  if (
    villagersHere().some((v) => {
      const [ox, oy] = v.actor.occupies();
      return ox === x && oy === y;
    })
  ) {
    return true;
  }
  if (moundAt(x, y)) return true;
  // Only THINGS invite the pointer (props, seats, mounds, people), matching
  // the curiosity dot: bare ground still answers the button, but a click on
  // it should simply walk there.
  // A door outranks whatever sits on it. Some exits carry an examinable mat,
  // and if the click examines instead of walking, a pointer-only player can
  // stand in the langar reading the threshold forever and never leave.
  if (map.triggerAt(x, y)) return false;
  const obj = map.object(x, y);
  const objKind = obj?.t;
  if (objKind === undefined || objKind === 'blocked') return false;
  if (sitKindsOn(map.id).has(objKind)) return true;
  // A prop you can stand on (pecking pigeons, a fallen kite, wires strung
  // overhead) is floor to a pointer: a click walks onto it and Space still
  // reads it. Otherwise it ate every click on the red thread laid across it,
  // and a pointer player following the thread read wire bundles instead of
  // walking. A task's own target is the one exception: that IS the thing.
  if (!obj?.solid && !isTaskTarget(x, y)) return false;
  return EXAMINES[objKind]?.some((a) => (!a.map || a.map === map.id) && state.check(a.when)) ?? false;
}

/** Turn toward an adjacent cell and press the same button Space presses. */
function faceAndInteract(tx: number, ty: number) {
  // The intro is about to speak: a tap on the canvas in that moment read the
  // q'epi before the game's first words, as the keyboard's act already may not.
  if (introTimer || resumeTimer) return;
  const dir: Dir =
    tx > player.x ? 'right' : tx < player.x ? 'left' : ty > player.y ? 'down' : 'up';
  player.face(dir);
  tryInteract(false);
}

/**
 * The villager drawn under a world point. A figure stands about a tile and a
 * half tall, and one mid-stride is drawn between two cells, so a click on a
 * head or on someone walking used to land on the cell behind them and read
 * the geraniums there instead. Their drawn body is what the eye clicks.
 */
function villagerAtPoint(wx: number, wy: number): Villager | undefined {
  // A figure is two tiles tall: the head and hat fill most of the cell
  // above. The box used to stop half a tile up, so a click on the face of
  // someone walking past landed on the ground behind them and walked you
  // to where they had been (Bantu, the Caleta stalls). The hat's crown,
  // the top couple of pixels, still belongs to whatever is up there. And a
  // click on where someone stood a moment ago still means them (aim.ts).
  const now = performance.now();
  return aimedAt(
    wx,
    wy,
    villagersHere()
      .filter((v) => v.fade > 0.02)
      .map((v) => ({
        who: v,
        at: v.actor.renderPos(),
        small: v === dog,
        left:
          stagedControls(v) || stationControls(v)
            ? undefined
            : v.actor.left.map((l) => ({ cell: [l.x, l.y] as [number, number], ago: now - l.at })),
      })),
  );
}

function requestMove(tx: number, ty: number, hit?: Villager) {
  cancelAuto();
  const npc =
    hit ??
    villagersHere().find((v) => {
      const [ox, oy] = v.actor.occupies();
      return ox === tx && oy === ty;
    });
  // Whoever was clicked is the goal, wherever their feet have got to.
  if (npc) [tx, ty] = npc.actor.occupies();
  const [ox, oy] = player.occupies();
  const d = Math.abs(ox - tx) + Math.abs(oy - ty);
  if (npc || interactableAt(tx, ty)) {
    // Standing on the very mound you clicked: dig it where you stand.
    if (d === 0) {
      if (!npc && !player.isMoving) tryDig(true);
      return;
    }
    if (d === 1 && !player.isMoving && !npc?.actor.isMoving) {
      faceAndInteract(tx, ty);
      return;
    }
    if (d === 1) {
      // Somebody's feet are still in the air: hold the hail until both land
      // (autoIntent), instead of turning toward where they are leaving.
      autoPath = [];
      autoGoal = { kind: 'interact', cell: [tx, ty], npc };
      return;
    }
    // Bodies in the way are walked around as they move (replanAuto on a
    // bump); only the bare map can make a thing truly out of reach.
    const path =
      findPath(tx, ty, true) ?? pathBetween(player.occupies(), tx, ty, (x, y) => map.solid(x, y), true);
    if (!path) {
      // Nowhere beside it to stand: walk as near as the ground goes.
      const near = walkGoalNear(tx, ty);
      const p = near && pathBetween(player.occupies(), near[0], near[1], (x, y) => map.solid(x, y));
      if (!near || !p || p.length === 0) return;
      autoPath = p;
      autoGoal = { kind: 'walk', cell: near };
      showMark(near[0], near[1]);
      return;
    }
    autoPath = path;
    autoGoal = { kind: 'interact', cell: [tx, ty], npc };
    showMark(tx, ty);
  } else {
    // A click on a bench, a lamp, a wall, or ground nobody can reach from
    // here used to do nothing at all: the walk stopped dead at the bench.
    // Now it walks as close as the ground allows, around every prop.
    const goal = walkGoalNear(tx, ty);
    if (!goal) return;
    const path = findPath(goal[0], goal[1], false) ?? pathBetween(player.occupies(), goal[0], goal[1], (x, y) => map.solid(x, y));
    if (!path || path.length === 0) return;
    autoPath = path;
    autoGoal = { kind: 'walk', cell: goal };
    showMark(goal[0], goal[1]);
  }
}

/**
 * Where a click on (tx, ty) should walk to: the cell itself when the player
 * can reach it, else the reachable floor nearest it (by distance to the
 * click, then by the walk). Reach is judged on the bare map; villagers are
 * walked around as they come, since they move. Null only when already there.
 */
function walkGoalNear(tx: number, ty: number): [number, number] | null {
  const [px, py] = player.occupies();
  const w = map.w;
  const dist = new Map<number, number>([[py * w + px, 0]]);
  const queue = [py * w + px];
  let best: [number, number] | null = null;
  let bestScore = Infinity;
  for (let head = 0; head < queue.length; head++) {
    const ci = queue[head]!;
    const cx = ci % w;
    const cy = (ci - cx) / w;
    const d = dist.get(ci)!;
    const score = (Math.abs(cx - tx) + Math.abs(cy - ty)) * 1000 + d;
    if (score < bestScore) {
      bestScore = score;
      best = [cx, cy];
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      const ni = ny * w + nx;
      if (!map.inBounds(nx, ny) || dist.has(ni) || map.solid(nx, ny)) continue;
      dist.set(ni, d + 1);
      queue.push(ni);
    }
  }
  if (!best || (best[0] === px && best[1] === py)) return null;
  return best;
}

/** Recompute the path to the standing goal (a villager stepped into it). */
function replanAuto() {
  const goal = autoGoal;
  if (!goal) return;
  const [tx, ty] = goal.npc ? goal.npc.actor.occupies() : goal.cell;
  // Bodies in the way are walked around as they move, exactly as the first
  // plan does: only the bare map can put the goal out of reach. A follow-up
  // plan that gave up whenever someone stood in a lane dropped the talk
  // silently and left the player beside the person, facing nowhere.
  const path =
    findPath(tx, ty, goal.kind === 'interact') ??
    pathBetween(player.occupies(), tx, ty, (x, y) => map.solid(x, y), goal.kind === 'interact');
  if (!path) {
    cancelAuto();
    return;
  }
  autoPath = path;
  autoGoal = goal;
  goal.cell = [tx, ty];
  showMark(tx, ty);
}

/**
 * The direction click-to-walk wants this frame; handles arrival + interact.
 * Steering is relative to the cell the player is COMMITTED to (occupies()),
 * not the one being left: when a step lands, the actor immediately starts the
 * next one with this frame's intent, so mid-step the intent must already be
 * the upcoming segment or corners overshoot.
 */
function autoIntent(): Dir | null {
  const goal = autoGoal;
  if (!goal) return null;
  // Walking toward someone who has since moved: the walk follows them.
  if (goal.npc) {
    const [nx, ny] = goal.npc.actor.occupies();
    if (nx !== goal.cell[0] || ny !== goal.cell[1]) {
      replanAuto();
      if (!autoGoal) return null;
    }
  }
  const [px, py] = player.occupies();
  while (autoPath.length) {
    const head = autoPath[0];
    if (head && head[0] === px && head[1] === py) autoPath.shift();
    else break;
  }
  const next = autoPath[0];
  if (!next) {
    if (player.isMoving) return null; // let the last step land first
    // Hailed mid-stride, they finish the step and wait; talk once they have.
    if (goal.npc?.actor.isMoving) return null;
    cancelAuto();
    if (goal.kind === 'interact') {
      const [tx, ty] = goal.npc ? goal.npc.actor.occupies() : goal.cell;
      if (Math.abs(player.x - tx) + Math.abs(player.y - ty) === 1) faceAndInteract(tx, ty);
      else if (goal.npc) {
        // They wandered off mid-walk; follow up once more.
        autoGoal = goal;
        replanAuto();
      }
    }
    return null;
  }
  const dx = next[0] - px;
  const dy = next[1] - py;
  if (Math.abs(dx) + Math.abs(dy) !== 1) {
    replanAuto();
    return null;
  }
  return dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
}

// ---- the canvas: walk, interact, advance dialogue, rise from a bench ----

// The stage canvas arrives asynchronously and is replaced wholesale if the
// GPU device is ever lost; pointer bindings follow each new canvas.
stage.withCanvas(bindPointer);

function bindPointer(glCanvas: HTMLCanvasElement) {
glCanvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (textbox.isOpen) {
    // While choices are on screen a click must land on a row, not fall
    // through to "pick whatever the cursor happens to be on".
    if (choicesEl.childElementCount > 0 && !textbox.isTyping) return;
    textbox.onAction();
    return;
  }
  if (mode !== 'play' || warp || celebrateT > 0) return;
  if (pauseMenu.isOpen || journalUI.isOpen || anyGameOpen() || uiCardOpen() || title.letterOpen || albumUI.isOpen || chapterClose.isOpen) return;
  if (sitting) {
    standUp();
    return;
  }
  if (player.frozen) return;
  // An extra tap after the last line is not a walk order.
  if (afterTalkHush()) return;
  // Nor is a tap where the textbox just was: tapping through the last lines
  // at a reading pace, the next tap came 700ms on and walked the player
  // eight tiles toward the bottom edge.
  if (onTextboxThatWas(e.clientX, e.clientY)) return;
  const [wx, wy] = screenToWorld(e.clientX, e.clientY);
  const tx = Math.floor(wx / TILE);
  const ty = Math.floor(wy / TILE);
  if (!map.inBounds(tx, ty)) return;
  const hit = villagerAtPoint(wx, wy);
  // A click near a glinting mound is the mound's: walk to it and dig.
  const mound = thingAimed(wx, wy, moundCells(), !!hit);
  if (mound) requestMove(mound[0], mound[1]);
  else requestMove(tx, ty, hit);
});

// Cursor affordance: a pointer over anything the action button would engage.
glCanvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  let cursor = 'default';
  if (textbox.isOpen) {
    cursor = 'pointer';
  } else if (
    mode === 'play' && !player.frozen && !warp &&
    !pauseMenu.isOpen && !journalUI.isOpen && !anyGameOpen() && !uiCardOpen() && !albumUI.isOpen
  ) {
    const [wx, wy] = screenToWorld(e.clientX, e.clientY);
    const tx = Math.floor(wx / TILE);
    const ty = Math.floor(wy / TILE);
    if (map.inBounds(tx, ty) && (villagerAtPoint(wx, wy) || interactableAt(tx, ty) || thingAimed(wx, wy, moundCells()))) cursor = 'pointer';
  }
  if (glCanvas.style.cursor !== cursor) glCanvas.style.cursor = cursor;
});
}

// ---- menu steering: drive each component's own cursor to the hovered row ----
//
// Two pointer worlds, one contract. A mouse hovers first, so mouseover steers
// (with the select sound) and click activates. A finger cannot hover: the
// browser replays mouseover just before click, the steer re-renders the menu,
// and the click hit-tests a rebuilt DOM, landing wrong or vanishing. Touch
// therefore runs through onTouchTap (target taken at pointerdown, action at
// pointerup, compat chain suppressed), and every mouseover/click handler
// below ignores events while touchActive(). See src/ui/pointer.ts.

/**
 * True while a menu card is still sliding in. A finger aimed at where the
 * card is arriving must not be read as a backdrop tap: mid-entrance the
 * card has not reached the touched point yet, and closing the menu for it
 * is exactly the misfire being fixed. Mouse clicks are unaffected.
 */
function entranceRunning(root: HTMLElement, cardSel: string): boolean {
  const card = root.querySelector(cardSel);
  if (!card || typeof card.getAnimations !== 'function') return false;
  return card.getAnimations().some((a) => a.playState !== 'finished');
}

// A keyboard re-render puts a fresh element under a resting pointer and the
// browser re-fires mouseover at the exact same coordinates, which snapped the
// cursor back to the hovered row and made arrow keys feel dead until the
// mouse moved. An echo carries the same pixel; real hovering does not.
let lastHoverX = -9;
let lastHoverY = -9;
function hoverEcho(e: MouseEvent): boolean {
  if (e.clientX === lastHoverX && e.clientY === lastHoverY) return true;
  lastHoverX = e.clientX;
  lastHoverY = e.clientY;
  return false;
}

/**
 * Move a menu's selection to the given row using its public onDir, reading
 * the current position straight from the rendered classes ('sel' or 'on').
 * Returns true when the cursor actually moved.
 */
function steerTo(
  root: HTMLElement,
  selector: string,
  targetEl: Element,
  onDir: (d: Dir) => void,
  axis: 'v' | 'h' = 'v',
): boolean {
  const rows = [...root.querySelectorAll(selector)];
  const target = rows.indexOf(targetEl);
  const cur = rows.findIndex((r) => r.classList.contains('sel') || r.classList.contains('on'));
  if (target < 0 || cur < 0 || target === cur) return false;
  const n = rows.length;
  const fwd = (target - cur + n) % n;
  const [plus, minus]: [Dir, Dir] = axis === 'v' ? ['down', 'up'] : ['right', 'left'];
  if (fwd <= n - fwd) for (let i = 0; i < fwd; i++) onDir(plus);
  else for (let i = 0; i < n - fwd; i++) onDir(minus);
  return true;
}

// ---- dialogue: click advances, choice rows hover-select and click-confirm ----

const tbRoot = $('textbox');
tbRoot.addEventListener('pointerdown', (e) => {
  if (!textbox.isOpen || e.button !== 0) return;
  e.preventDefault();
  // Remember where the words are while they are being tapped; see onTextboxThatWas.
  const r = tbRoot.getBoundingClientRect();
  if (r.height > 0) textboxWas = r;
  const row = (e.target as HTMLElement).closest('.tb-choice');
  if (row) {
    steerTo(choicesEl, '.tb-choice', row, (d) => textbox.onDir(d));
    textbox.onAction();
    return;
  }
  if (choicesEl.childElementCount > 0 && !textbox.isTyping) return;
  textbox.onAction();
});
tbRoot.addEventListener('mouseover', (e) => {
  if (touchActive() || hoverEcho(e)) return;
  if (!textbox.isOpen) return;
  const row = (e.target as HTMLElement).closest('.tb-choice');
  if (row && steerTo(choicesEl, '.tb-choice', row, (d) => textbox.onDir(d))) audio.select();
});

// ---- title: hover moves the hand, click chooses ----

const titleRoot = $('title');
function titleTap(target: HTMLElement) {
  const opt = target.closest('.t-opt');
  if (!opt) return;
  steerTo(titleRoot, '.t-opt', opt, (d) => title.onDir(d));
  titleActivate();
}
titleRoot.addEventListener('click', (e) => {
  if (touchActive() || !title.titleOpen) return;
  titleTap(e.target as HTMLElement);
});
onTouchTap(titleRoot, () => title.titleOpen, (t) => titleTap(t));
titleRoot.addEventListener('mouseover', (e) => {
  if (touchActive() || hoverEcho(e)) return;
  if (!title.titleOpen) return;
  const opt = (e.target as HTMLElement).closest('.t-opt');
  if (opt && steerTo(titleRoot, '.t-opt', opt, (d) => title.onDir(d))) audio.select();
});

$('letter').addEventListener('click', () => {
  if (touchActive()) return;
  if (title.letterOpen) letterAdvance();
});
onTouchTap($('letter'), () => title.letterOpen, () => letterAdvance());

$('chapterclose').addEventListener('click', (e) => {
  if (touchActive()) return;
  if (chapterClose.isOpen && !chapterClose.onTap(e.target as HTMLElement)) {
    audio.pageFlip();
    chapterClose.close();
  }
});
onTouchTap($('chapterclose'), () => chapterClose.isOpen, (t) => {
  if (chapterClose.onTap(t)) return;
  audio.pageFlip();
  chapterClose.close();
});

// ---- pause: options click, settings rows adjust by clicked half ----

const pauseRoot = $('pause');
function pauseTap(t: HTMLElement, clientX: number, viaTouch: boolean) {
  const opt = t.closest('.p-opt');
  if (opt) {
    steerTo(pauseRoot, '.p-opt', opt, (d) => pauseMenu.onDir(d));
    audio.confirm();
    pauseMenu.onAction();
    return;
  }
  const inSettings = !!pauseRoot.querySelector('.p-settings');
  const row = t.closest('.p-row');
  if (inSettings && row) {
    // Left half of the row nudges down, right half nudges up: the same
    // gesture the arrow keys make, aimed with the pointer.
    const r = row.getBoundingClientRect();
    steerTo(pauseRoot, '.p-row', row, (d) => pauseMenu.onDir(d));
    pauseMenu.onDir(clientX >= r.left + r.width / 2 ? 'right' : 'left');
    audio.select();
    return;
  }
  if (!t.closest('.p-card')) {
    // A finger that lands beside a card still sliding in was aiming at the
    // card, not at the dark; only a settled backdrop tap means "back".
    if (viaTouch && entranceRunning(pauseRoot, '.p-card')) return;
    pauseMenu.onBack();
    audio.back();
    return;
  }
  if (!pauseRoot.querySelector('.p-menu') && !inSettings) {
    // Help and credits: any click on the page turns back.
    pauseMenu.onAction();
    audio.back();
  }
}
pauseRoot.addEventListener('click', (e) => {
  if (touchActive() || !pauseMenu.isOpen) return;
  pauseTap(e.target as HTMLElement, e.clientX, false);
});
onTouchTap(pauseRoot, () => pauseMenu.isOpen, (t, x) => pauseTap(t, x, true));
pauseRoot.addEventListener('mouseover', (e) => {
  if (touchActive() || hoverEcho(e)) return;
  if (!pauseMenu.isOpen) return;
  const t = e.target as HTMLElement;
  const opt = t.closest('.p-opt');
  if (opt) {
    if (steerTo(pauseRoot, '.p-opt', opt, (d) => pauseMenu.onDir(d))) audio.select();
    return;
  }
  const row = t.closest('.p-row');
  if (row && pauseRoot.querySelector('.p-settings')) {
    if (steerTo(pauseRoot, '.p-row', row, (d) => pauseMenu.onDir(d))) audio.select();
  }
});

// ---- journal: tabs click, entries hover/click, wheel turns pages ----

const journalRoot = $('journal');
function journalTap(t: HTMLElement, viaTouch: boolean) {
  if (t.closest('.j-close')) {
    journalUI.close();
    audio.pageFlip();
    return;
  }
  const act = t.closest<HTMLElement>('[data-j-act]');
  if (act) {
    journalUI.act(act.dataset.jAct ?? '');
    return;
  }
  const tab = t.closest('.j-tab');
  if (tab) {
    if (steerTo(journalRoot, '.j-tab', tab, (d) => journalUI.onDir(d), 'h')) audio.pageTurn();
    return;
  }
  const item = t.closest('.j-item');
  if (item) {
    if (steerTo(journalRoot, '.j-item', item, (d) => journalUI.onDir(d))) audio.select();
    return;
  }
  if (!t.closest('.j-book')) {
    // Same entrance rule as the pause card: while the book is still
    // arriving, a finger beside it was aiming at the book.
    if (viaTouch && entranceRunning(journalRoot, '.j-book')) return;
    journalUI.close();
    audio.pageFlip();
  }
}
journalRoot.addEventListener('click', (e) => {
  if (touchActive() || !journalUI.isOpen) return;
  journalTap(e.target as HTMLElement, false);
});
onTouchTap(journalRoot, () => journalUI.isOpen, (t) => journalTap(t, true));
journalRoot.addEventListener('mouseover', (e) => {
  if (touchActive() || hoverEcho(e)) return;
  if (!journalUI.isOpen) return;
  const item = (e.target as HTMLElement).closest('.j-item');
  if (item && steerTo(journalRoot, '.j-item', item, (d) => journalUI.onDir(d))) audio.select();
});
// The book decides: page text scrolls natively, entry lists step by cursor.
journalRoot.addEventListener('wheel', (e) => journalUI.onWheel(e), { passive: false });

// ---- minigame panels: the center acts, the edges steer all four ways ----
//
// The old scheme was three vertical bands, so a mouse could never send Up or
// Down and the loom was unplayable by pointer. Now the card is a compass:
// whichever edge band the click lands in wins by depth, the middle acts.

/** The action stays held (input.actionHeld) until this touch lifts. */
function holdUntilLift(el: HTMLElement, e: PointerEvent) {
  if (e.pointerType !== 'touch') return;
  const id = e.pointerId;
  input.holdAction(id, true);
  try {
    el.setPointerCapture(id);
  } catch {
    // Synthetic events carry no active pointer; the lift still finds us.
  }
  const lift = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    input.holdAction(id, false);
    window.removeEventListener('pointerup', lift, true);
    window.removeEventListener('pointercancel', lift, true);
  };
  window.addEventListener('pointerup', lift, true);
  window.addEventListener('pointercancel', lift, true);
}

function attachPanelPointer(
  root: HTMLElement,
  panel: { readonly isOpen: boolean; onDir(d: Dir): void; onAction(): void } & Pointable,
) {
  root.addEventListener('pointerdown', (e) => {
    if (!panel.isOpen || e.button !== 0) return;
    e.preventDefault();
    // The pause strip or the how-to card is over the panel: its clock is
    // held, and a press that reached it now would land a frozen marker in
    // the gold (or play a card behind "Keep at it"). Only the card answers.
    if (uiCardOpen()) return;
    // A touch inside the ready beat ends it, as a press does, and plays on.
    RUN.ready = 0;
    // A painted key cap is a button: it presses its own key, whatever
    // third of the card it sits in. So is a cap in the legend row, under
    // a finger (a desk's mouse keeps the compass there, as it always had).
    const keyEl =
      e.pointerType === 'touch' ? ((e.target as Element | null)?.closest?.('[data-key]') as HTMLElement | null) : null;
    const cap = (keyEl?.dataset.key as KeyGlyph | undefined) ?? capUnder(root, e.clientX, e.clientY);
    if (cap) {
      if (cap !== 'space') panel.onDir(cap);
      else if (!panelResting(panel)) {
        panel.onAction();
        if ('hold' in panel) holdUntilLift(root, e);
      }
      // A finger that sets out from a cap and keeps going is a gesture.
      routePoint(root, panel, e, true);
      return;
    }
    // A finger on the art goes where it touched, when the panel listens.
    if (!panelResting(panel) && routePoint(root, panel, e)) return;
    const card = root.querySelector('.w-panel') ?? root;
    const r = card.getBoundingClientRect();
    const fromLeft = (e.clientX - r.left) / r.width;
    const fromTop = (e.clientY - r.top) / r.height;
    const dx = fromLeft - 0.5;
    const dy = fromTop - 0.5;
    const EDGE = 1 / 6; // beyond a third from center in either axis steers
    if (Math.abs(dx) < EDGE + 0.0 && Math.abs(dy) < EDGE) {
      if (!panelResting(panel)) {
        panel.onAction();
        // On glass, a finger left on a lean game's art keeps leaning.
        if (e.pointerType === 'touch' && 'hold' in panel) holdUntilLift(root, e);
      }
      return;
    }
    if (Math.abs(dx) >= Math.abs(dy)) panel.onDir(dx < 0 ? 'left' : 'right');
    else panel.onDir(dy < 0 ? 'up' : 'down');
  });
}
for (const g of games) attachPanelPointer(g.root, g.panel);
// The album turns pages by the same thirds; the middle keeps going, and past
// the last spread it hands the album back.
attachPanelPointer($('album'), albumUI);

// The how-to card and the pause strip also answer the mouse: hover to hold a
// row, click to take it. Keyboard and pointer stay in step through the same
// selection index each render reads.
howtoEl.addEventListener('pointermove', (e) => {
  // A touch tap fires pointermove before pointerdown; steering there would
  // re-render the card under the finger. Fingers act on pointerdown alone.
  if (e.pointerType === 'touch') return;
  const row = (e.target as HTMLElement).closest('[data-ht]');
  if (!row) return;
  const i = Number((row as HTMLElement).dataset.ht);
  if (i !== howtoSel) {
    howtoSel = i;
    renderHowto();
    audio.select();
  }
});
howtoEl.addEventListener('pointerdown', (e) => {
  const row = (e.target as HTMLElement).closest('[data-ht]');
  if (!row) return;
  e.preventDefault();
  if (howtoInGrace()) return; // the double tap that closed the panel, still landing
  howtoSel = Number((row as HTMLElement).dataset.ht);
  audio.confirm();
  closeHowto(howtoOpts[howtoSel] ?? null);
});
stripEl.addEventListener('pointermove', (e) => {
  // Same guard as the how-to card: no steer-and-rebuild under a tap.
  if (e.pointerType === 'touch') return;
  const row = (e.target as HTMLElement).closest('[data-ht]');
  if (!row) return;
  const i = Number((row as HTMLElement).dataset.ht);
  if (i !== stripSel) {
    stripSel = i;
    renderStrip();
    audio.select();
  }
});
stripEl.addEventListener('pointerdown', (e) => {
  const row = (e.target as HTMLElement).closest('[data-ht]');
  if (!row) return;
  e.preventDefault();
  stripSel = Number((row as HTMLElement).dataset.ht);
  audio.confirm();
  stripActivate();
});

// ---- the touch pad ----
//
// On a touch-first device (coarse pointer, no hover: capability, never UA)
// the pad is simply there from boot; on hybrids it waits for the first
// finger. Every frame, syncVpad() steps it out of the light whenever a paper
// overlay is up: those are all tap-first, and the pad was sitting on the
// dialogue text. It stays for free roam and for the minigame panels, which
// its directions and action drive.

const vpad = document.createElement('div');
vpad.id = 'vpad';
vpad.hidden = true;
vpad.innerHTML = `
  <div class="vp-pad">
    <button class="vp-b" data-dir="up" aria-label="walk up">&#9650;</button>
    <button class="vp-b" data-dir="left" aria-label="walk left">&#9664;</button>
    <button class="vp-b" data-dir="right" aria-label="walk right">&#9654;</button>
    <button class="vp-b" data-dir="down" aria-label="walk down">&#9660;</button>
  </div>
  <div class="vp-side">
    <button class="vp-b vp-small" data-act="thread" aria-label="ask the thread which way" hidden>&#10547;</button>
    <button class="vp-b vp-small" data-act="journal" aria-label="journal">&#9998;</button>
    <button class="vp-b vp-small" data-act="pause" aria-label="pause / back">&#9776;</button>
    <button class="vp-b vp-act" data-act="action" aria-label="talk / touch">&#10022;</button>
  </div>`;
frameEl.appendChild(vpad);
const threadBtn = vpad.querySelector<HTMLElement>('[data-act="thread"]')!;
// The floating stick shares the pad's lower-left with the button cluster;
// the Walking setting decides which of the two is present via a body class,
// so neither this file nor the pause menu ever call each other about it.
// A tap on someone drawn in its corner is theirs, however slowly it lifts.
const stick = makeStick(
  vpad,
  (d) => input.holdDir(d),
  (d) => input.releaseDir(d),
  () => audio.ensure(),
  (x, y) => mode === 'play' && !!villagerAtPoint(...screenToWorld(x, y)),
);
// A blur or a released Cmd drops every held direction; the stick, still
// believing it held one, ignored the thumb until it changed direction.
input.onReleaseAll = () => stick.calm();

if (isCoarseTouch()) {
  vpad.hidden = false;
} else {
  const revealVpad = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    vpad.hidden = false;
    window.removeEventListener('pointerdown', revealVpad, true);
  };
  window.addEventListener('pointerdown', revealVpad, true);
}

/**
 * Once per frame: the pad belongs to the world and the minigame panels; any
 * paper overlay (dialogue, journal, pause, cards, title, album) is tap-first
 * and the pad only obscured it. The thread button appears with the band,
 * standing in for N exactly as the pause button stands in for Escape.
 */
function syncVpad() {
  if (vpad.hidden) return;
  const wanted =
    mode === 'play' &&
    !textbox.isOpen && !journalUI.isOpen && !pauseMenu.isOpen && !albumUI.isOpen &&
    !chapterClose.isOpen && !title.letterOpen && !uiCardOpen();
  vpad.classList.toggle('vp-quiet', !wanted);
  const inGame = anyGameOpen();
  if (vpad.classList.contains('vp-game') !== inGame) vpad.classList.toggle('vp-game', inGame);
  // A drag caught mid-air by an opening overlay must not keep walking
  // under the paper, nor resume by itself when the paper lifts.
  if (!wanted) stick.calm();
  const band = state.has('keepsake.band');
  if (threadBtn.hidden === band) threadBtn.hidden = !band;
}

for (const btn of vpad.querySelectorAll<HTMLElement>('.vp-b')) {
  const dir = btn.dataset.dir as Dir | undefined;
  const act = btn.dataset.act;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); // no focus ring, no synthesized mouse events
    audio.ensure();
    if (dir) {
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events have no active pointer; the hold still works.
      }
      input.holdDir(dir);
    } else if (act === 'action') {
      input.injectAction();
      // A thumb resting on the star is a held Space (the hotteok press).
      holdUntilLift(btn, e);
    } else if (act === 'journal') {
      input.injectJournal();
    } else if (act === 'pause') {
      input.injectPause();
    } else if (act === 'thread') {
      // The band's N key, spoken through the same keyboard path so the
      // engine's edge handling stays the single source of truth.
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyN' }));
    }
  });
  if (dir) {
    const release = () => input.releaseDir(dir);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
  }
}

// The sideways offer waits for a tap in the world: on the cover or a card it
// ate Begin, then the name card's "write it down". Its pin joins the column.
initRotateNudge({
  canOffer: () =>
    mode === 'play' && !warp && !textbox.isOpen && !journalUI.isOpen && !pauseMenu.isOpen &&
    !albumUI.isOpen && !chapterClose.isOpen && !title.letterOpen && !uiCardOpen() && !anyGameOpen(),
  pinHost: vpad.querySelector<HTMLElement>('.vp-side') ?? undefined,
});

// ---------------------------------------------------------------- start

// `?skiptitle=1` drops straight into play for quick dev iteration.
if (dev.enabled && new URLSearchParams(location.search).has('skiptitle')) {
  beginPlay(!state.has('intro.done'));
} else {
  title.showTitle(state.hasSave());
}

/**
 * The cheat desk. Dev builds only. Everything here exists so the game can be
 * inspected out of order: eleven chapters is a long way to walk to check one
 * roof at dusk. Type `soup.help()` in the console.
 */
function installCheats() {
  if (!dev.enabled) return;

  /**
   * Chapter order, with the flag that says you got there, where it is, and
   * the flag that says it is finished. Flag numbers follow authorship, not
   * play order (Delhi is c11, wedged between Kerala's c6 and Zanzibar's c7),
   * so each completion is spelled out rather than derived from `n`: deriving
   * it once handed Zanzibar c8.complete, Sicily c9.complete, and so on for
   * every chapter after Delhi. The Return has no complete flag; it ends.
   */
  const CHAPTERS_CHEAT: { n: number; id: string; map: string; flag: string; complete?: string }[] = [
    { n: 1, id: 'chaska-pampa', map: 'village', flag: 'intro.done', complete: 'story.complete' },
    { n: 2, id: 'la-caleta', map: 'la-caleta', flag: 'c2.arrived', complete: 'c2.complete' },
    { n: 3, id: 'crossing', map: 'ship', flag: 'c3.arrived', complete: 'c3.complete' },
    { n: 4, id: 'shionoura', map: 'shionoura', flag: 'c4.arrived', complete: 'c4.complete' },
    { n: 5, id: 'busan', map: 'busan', flag: 'c5.arrived', complete: 'c5.complete' },
    { n: 6, id: 'kerala', map: 'kerala', flag: 'c6.arrived', complete: 'c6.complete' },
    { n: 7, id: 'delhi', map: 'delhi', flag: 'c11.arrived', complete: 'c11.complete' },
    { n: 8, id: 'zanzibar', map: 'zanzibar', flag: 'c7.arrived', complete: 'c7.complete' },
    { n: 9, id: 'sicily', map: 'sicily', flag: 'c8.arrived', complete: 'c8.complete' },
    { n: 10, id: 'oaxaca', map: 'oaxaca', flag: 'c9.arrived', complete: 'c9.complete' },
    { n: 11, id: 'home', map: 'la-caleta', flag: 'c10.arrived' },
  ];
  /**
   * What a real journey carries out of a chapter besides its two flags: the
   * things later chapters gate on. Skipping Ch'aska Pampa without the band
   * and a moved Paca, or Kerala with Joseph's letter still undelivered, left
   * soup.go() standing in a world no player could reach.
   */
  const CARRY: Record<number, { set?: string[]; clear?: string[] }> = {
    1: { set: ['pallay.done', 'keepsake.band', 'paca.moved', 'her.zoila'] },
    3: { set: ['joseph.letter'] },
    // Gong's stamped berth; without it a skipped Busan reopens his window.
    5: { set: ['c5.berth'] },
    6: { set: ['c6.letter.delivered'], clear: ['joseph.letter'] },
  };
  /** Mark chapter `c` walked: its flags and whatever it hands onward. */
  const walk = (c: (typeof CHAPTERS_CHEAT)[number]) => {
    state.set(c.flag);
    if (c.complete) state.set(c.complete);
    for (const f of CARRY[c.n]?.set ?? []) state.set(f);
    for (const f of CARRY[c.n]?.clear ?? []) state.clearFlag(f);
  };

  const jump = (mapId: string, at?: [number, number]) => {
    const dest = maps[mapId];
    if (!dest) return `no such map: ${mapId}`;
    // startWarp drops the request while a transition is running; without this
    // check the desk would still print the arrow and the caller would believe
    // it. A dropped teleport that reports success cost an evening once.
    if (warp) return `mid-transition; wait for the wipe, then warp again`;
    const spawn: [number, number] = at ?? (dest.spawn as [number, number]);
    if (mode !== 'play') {
      title.hideTitle();
      title.hideLetter();
      beginPlay(false);
    }
    startWarp({ at: [player.x, player.y], type: 'door', to: mapId, spawn, facing: dest.spawnFacing });
    return `-> ${mapId} at ${spawn[0]},${spawn[1]}`;
  };

  const api = {
    /** Everything this desk can do. */
    help() {
      console.log(
        [
          'soup.go(n | id)      jump to a chapter, granting everything before it',
          'soup.warp(map, x, y) teleport to any map by id',
          'soup.maps()          list every map id',
          'soup.chapters()      list chapters with their numbers',
          'soup.flag(f, on?)    set or clear one story flag',
          'soup.flags(sub?)     list flags currently set, optionally filtered',
          'soup.games()         list every minigame and its start flag',
          'soup.play(flag)      open a minigame right now',
          'soup.replay(flag)    offer its replay card now, hard telling included',
          'soup.panel(flag)     the live panel object, for automation',
          'soup.pages()         fill the journal, every page',
          "soup.page(id)        grant one page properly (soup.flag can't)",
          'soup.perf()          frame costs and a log of every hitch over 14ms',
          'soup.witness()       micro-freezes seen in the player\'s own motion',
          'soup.photos()        grant every photograph Chasca can take',
          'soup.tod(t)          set time of day, 0 dawn, 0.35 day, 0.57 gold, 0.85 night',
          'soup.band()          tie Carmen\'s band on now (unlocks the red thread, N)',
          'soup.thread()        ask the thread right now, exactly like pressing N',
          'soup.glintTune(i,c,g) hurry the band\'s glint: idle, cooldown, grace, seconds',
          'soup.rain(on?)       toggle the monsoon and the sawan rain',
          'soup.end()           set up the endgame at the well',
          'soup.wipe()          erase the save and return to the title',
        ].join('\n'),
      );
      return 'the cheat desk is open';
    },
    chapters: () => CHAPTERS_CHEAT.map((c) => `${c.n}. ${c.id} (${c.map})`),
    maps: () => Object.keys(maps).sort(),
    /** Jump to a chapter, granting every arrival and completion before it. */
    go(which: number | string) {
      const target =
        typeof which === 'number'
          ? CHAPTERS_CHEAT.find((c) => c.n === which)
          : CHAPTERS_CHEAT.find((c) => c.id === which || c.map === which);
      if (!target) return `no such chapter: ${which}. try soup.chapters()`;
      state.set('intro.done');
      // Every chapter BEFORE the target is arrived-at and completed, each
      // with its own flags from the table; the target itself only arrives.
      for (const c of CHAPTERS_CHEAT) {
        if (c.n >= target.n) break;
        walk(c);
      }
      // The target's own arrival narration plays on landing, as in play, and
      // raises its flag itself; only a chapter without one is marked here.
      const arrival = ARRIVALS.find((a) => a.flag === target.flag);
      if (!arrival || arrival.map !== target.map || !state.check(arrival.when)) state.set(target.flag);
      // Chapters skipped over are already celebrated; without this, the
      // next dialogue to end replayed every plate and chapter-close at once.
      resyncCelebrations(true);
      return jump(target.map);
    },
    /** Where on screen a villager's body (or a cell, given x and y) is drawn,
     * in CSS pixels: what a walker clicks to click it the way a hand would. */
    screenAt(who: string | number, y?: number): [number, number] | null {
      let wx: number;
      let wy: number;
      if (typeof who === 'number') {
        wx = who * TILE + TILE / 2;
        wy = (y ?? 0) * TILE + TILE / 2;
      } else {
        const v = villagersHere().find((n) => n.def.id === who);
        if (!v) return null;
        const [rx, ry] = v.actor.renderPos();
        wx = rx + TILE / 2;
        wy = ry + 2;
      }
      return worldToScreen(wx, wy).map(Math.round) as [number, number];
    },
    warp: (mapId: string, x?: number, y?: number) =>
      jump(mapId, x !== undefined && y !== undefined ? [x, y] : undefined),
    /** Open someone's talk on a given node, as if their entry had chosen it (capture rigs). */
    talk(id: string, node: string) {
      const v = villagersHere().find((x) => x.def.id === id);
      if (!v || !NODES[node]) return `no ${id} here, or no node ${node}`;
      const keep = v.def.visiting;
      v.def.visiting = { ...keep, [v.def.map]: node };
      startNpcDialogue(v);
      v.def.visiting = keep;
      return `${id}: ${node}`;
    },
    flag(f: string, on = true) {
      if (on) state.set(f);
      else state.clearFlag(f);
      return `${f} = ${on}`;
    },
    /** Flags currently set, read back out of the save the game just wrote
     * (whichever journal on the shelf is open on the table). */
    flags(sub?: string) {
      const set = peekSlot(activeSlot())?.flags ?? [];
      return set.filter((f) => !sub || f.includes(sub)).sort();
    },
    games: () => GAMES.map((g) => `${g.title ?? g.flag}  ->  soup.play('${g.flag}')`),
    play(flag: string) {
      const g = games.find((x) => x.def.flag === flag);
      if (!g) return `no game with start flag ${flag}. try soup.games()`;
      state.set(flag);
      if (textbox.isOpen) return `${flag} armed; it opens when this conversation ends`;
      openPanel(g);
      return `playing ${flag}`;
    },
    /** Offer a game's replay card right now, hard telling included, exactly
     * as a return visit does: the card, then whichever telling you pick. */
    replay(flag: string) {
      const g = games.find((x) => x.def.flag === flag);
      if (!g) return `no game with start flag ${flag}. try soup.games()`;
      state.set('replay.mode');
      state.set(flag);
      showHowto(g);
      return `the card for ${flag} is on the table`;
    },
    /** Where a cell's centre is on screen (client px), for automation that
     * clicks or taps the world the way a player does. */
    screenOf(x: number, y: number) {
      return worldToScreen(x * TILE + TILE / 2, y * TILE + TILE / 2);
    },
    /** Floor cells on this map the thread steps around (under a lamp's head,
     * a tree's crown), as "x,y" strings. */
    overhung() {
      const o = renderer.overhung(map);
      const out: string[] = [];
      o.forEach((v, i) => {
        if (v) out.push(`${i % map.w},${Math.floor(i / map.w)}`);
      });
      return out;
    },
    /** The live panel behind a start flag, for automation that plays it. */
    panel(flag: string) {
      return games.find((x) => x.def.flag === flag)?.panel ?? null;
    },
    pages() {
      for (const e of JOURNAL) state.apply([`journal:${e.id}`]);
      return `${JOURNAL.length} pages filled`;
    },
    /** One page, granted the way play grants it, so rhymes and gates see it.
     * A raw soup.flag('page.x') writes a flag the journal never reads. */
    /** Turn the player in place (a key tap along open floor takes a step instead). */
    face(dir: 'up' | 'down' | 'left' | 'right') {
      player.face(dir);
      return `facing ${dir}`;
    },
    page(id: string) {
      if (!JOURNAL.some((e) => e.id === id)) return `no such page: ${id}`;
      state.apply([`journal:${id}`]);
      return `page.${id} granted`;
    },
    /** The stutter witness. gapMs far above gameCpuMs points outside the game:
     * an extension, a screen recorder, the display changing refresh rate. */
    perf() {
      const p = (globalThis as unknown as { __soupPerf?: { sample(): unknown } }).__soupPerf;
      return p ? p.sample() : 'perf meter is dev-only';
    },
    /** Micro-freezes the motion witness has seen: when, how many frames the
     * player stood mid-walk, and the frame gaps around it. Normal gaps with
     * a freeze means the sim stopped the player; big gaps mean the browser
     * skipped frames; an empty list while the eye saw stutter points below
     * the browser entirely. */
    witness() {
      const now = performance.now();
      return MW.events.map((e) => ({
        secondsAgo: +((now - e.at) / 1000).toFixed(1),
        frozenFrames: e.frames,
        gapsAroundMs: e.gaps,
        gates: e.gates,
      }));
    },
    photos() {
      // Straight from the album's own list, so a renamed photo cannot leave
      // this desk granting flags nothing reads.
      for (const p of PHOTOS) state.set(p.flag);
      return `${PHOTOS.length} photographs granted`;
    },
    /** Seconds left of the open panel's ready beat (0 once its clock runs). */
    ready: () => RUN.ready,
    tod(t: number) {
      dayT = Math.max(0, Math.min(0.999, t));
      return `time of day = ${dayT.toFixed(2)}`;
    },
    /** The light right now: the clock, the mood it picked, how dark it reads,
     * and the ambient the stage is multiplying the world by. */
    light() {
      return {
        t: +dayT.toFixed(3),
        mood: moodFor(map.id),
        night: +nightLevel(dayT).toFixed(2),
        ambient: ambientNow().toString(16),
        raining: rainingOn(map.id),
      };
    },
    band() {
      state.set('keepsake.band');
      return 'the band is on your wrist';
    },
    thread() {
      return summonThread() ? 'the thread unspools' : 'the thread rests';
    },
    /** One region's served cadence, for the pitch check in the polish rig. */
    served(region: string) {
      audio.setRegion(region);
      audio.served();
      return region;
    },
    /** Hurry the band's glint so automation does not wait out real minutes. */
    glintTune(taskIdleS = 2, cooldownS = 5, sessionGraceS = 0) {
      GLINT.taskIdleS = taskIdleS;
      GLINT.cooldownS = cooldownS;
      GLINT.sessionGraceS = sessionGraceS;
      return `glint: idle ${taskIdleS}s, cooldown ${cooldownS}s, grace ${sessionGraceS}s`;
    },
    rain(on = true) {
      for (const f of ['c6.rain', 'c11.rain']) {
        if (on) state.set(f);
        else state.clearFlag(f);
      }
      return on ? 'it is raining' : 'the rain has stopped';
    },
    end() {
      api.pages();
      api.photos();
      for (const c of CHAPTERS_CHEAT) walk(c);
      // Every homecoming the well waits on: the reunions, the album, and
      // Doña Carmen's word, so the last page is one Space away.
      for (const f of [
        'c10.marisol.seen', 'c10.rosa.seen', 'c10.aurelio.seen', 'c10.carmen.seen',
        'c10.pilar.seen', 'c10.album.seen', 'c10.well.called', 'c10.carmen.her', 'c10.apacheta.done',
      ]) state.set(f);
      // The endgame has its own authored ending; nothing here celebrates.
      resyncCelebrations(true);
      return jump('village');
    },
    wipe() {
      state.reset();
      location.reload();
      return 'erased';
    },
  };

  (globalThis as unknown as { soup: typeof api }).soup = api;
  console.log('%csoup cheat desk ready. soup.help() for the list.', 'color:#c8a55b');
}
if (import.meta.env.DEV) installCheats(); // the guard here, not inside, lets the build drop the desk

// Dev-only: lets automation advance the simulation synchronously, independent
// of rAF (which Chrome pauses entirely in hidden tabs).
dev.attachCommands((frames) => {
  for (let i = 0; i < frames; i++) update(1 / 60);
  render();
});

type BootWindow = Window & { __soupBooted?: boolean; __soupFail?: (why: string) => void; __soupStep?: (f: number) => void };
stage.onGiveUp = () => {
  const w = window as BootWindow;
  if (!w.__soupBooted) w.__soupFail?.('the graphics would not start');
  else toasts.showNow('⚠ the picture has stopped; reloading the page brings it back, and the journal is saved');
};
startLoop(update, render, (err) => {
  const why = err instanceof Error ? err.message.slice(0, 220) : '';
  const w = window as BootWindow;
  if (!w.__soupBooted) w.__soupFail?.(why);
  else toasts.showNow('⚠ the picture has stopped; reloading the page brings it back, and the journal is saved');
});

// The loader in index.html has been covering the wait since first paint; lift
// it once the world has drawn a real frame beneath it (a frame that threw
// does not count: the loader's own script then explains instead).
const liftLoader = () => {
  if (framesDrawn === 0 || !stage.isLive) {
    requestAnimationFrame(liftLoader);
    return;
  }
  (window as BootWindow).__soupBooted = true;
  const loader = document.getElementById('loader');
  if (!loader) return;
  loader.classList.add('done');
  setTimeout(() => loader.remove(), 700);
};
requestAnimationFrame(() => requestAnimationFrame(liftLoader));
