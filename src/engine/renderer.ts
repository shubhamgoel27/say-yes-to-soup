import { ART, TILE, VIEW_H, VIEW_W } from './config';
import type { Actor } from './actor';
import type { Dir } from './input';
import type { MapData, TileMap } from './grid';
import type { Camera } from './camera';
import { OVER_SEA, PATHY, Tileset, WATERY } from '../art/tiles';
import { CHAR_H, CHAR_W, DIR_ROW } from '../art/character';
import { cellHash, context2d, outlineSheet, release, surface, type Surface } from '../art/pix';
import { bodyCovered } from './stand';

/**
 * The world composer, smooth-art era. Renders the scene at 4x logical
 * resolution (1280x720) with antialiasing into an offscreen canvas that the
 * GPU stage presents with lighting, bloom, and zoom. Game logic stays in
 * 16px tiles; only drawing knows about ART scale.
 */

const A = ART;

/**
 * How many tiles beyond the viewport we still draw, per side. These are not
 * arbitrary: a sprite is anchored at its bottom cell and drawn upward, so the
 * anchor of a visible building can sit well below and left of the screen.
 * `tests/engine.test.ts` holds these against the real art extents; the values
 * were once padded on the wrong sides and houses blinked out as you walked
 * away from them.
 */
export const CULL = { left: 7, right: 3, top: 3, bottom: 6 } as const;

/** The widest and tallest sprite the world draws, in tiles, and its overhang
 * to the left of its anchor cell. Buildings: 352x256 art plus a roof cap. */
export const SPRITE_EXTENT = { wide: 5.5, tall: 5.25, leftOverhang: 0.25 } as const;
const S = TILE * A;

/** Which ground kinds grow which family of walkable micro-decor. */
const LIFE_FAMILY: Record<string, string> = {
  grass: 'green', puna: 'green',
  dirt: 'earth', laterite: 'earth',
  sand: 'sand',
  // A coral lane is crushed shell, not paving with weeds in it: green sprigs
  // at even spacing across it read as litter dropped on clean sand.
  corallane: 'sand',
  plaza: 'stone', lanepave: 'stone', basalto: 'stone', tataki: 'stone',
  galistone: 'stone', chowkbrick: 'stone',
  // Busan's yard is the shared dirt re-skinned as hosed concrete: what grows
  // there grows in its cracks, not pebbles strewn on earth. Looked up by art.
  yardBusan: 'stone', trackBusan: 'stone',
};
/**
 * Base fraction of eligible cells that sprout, before the density field has
 * its say. Ground life is not weather: it gathers where feet do not go, so
 * this number is a ceiling that only wall bases, seams and shorelines reach.
 */
const LIFE_DENSITY: Record<string, number> = { green: 0.19, earth: 0.15, sand: 0.15, stone: 0.18 };
const AW = CHAR_W * A;
const AH = CHAR_H * A;
// The frame in art pixels. `let`, because the frame turns with the screen
// (config.setView); Renderer.resizeView re-reads it.
let W = VIEW_W * A;
let H = VIEW_H * A;
/** Seconds a vessel takes to cast off and go out of sight. */
const CAST_OFF_DUR = 7;

/**
 * The sun's shadows are composed in a small buffer and blown back up to the
 * screen: one composite instead of hundreds, and the upscale is where the
 * soft painterly edge comes from, for free.
 */
const SH_DIV = 7;
let SHW = Math.ceil(W / SH_DIV);
let SHH = Math.ceil(H / SH_DIV);

/** How far past the view a caster can stand and still throw into it. */
const SH_MX = 12;
const SH_MY = 9;

/**
 * How tall a person is, in tiles, for the sun. Not the height of the sprite,
 * which includes the headroom the art is drawn in, but the height a figure has
 * to stand next to a house whose castHeight is three and a half.
 */
const ACTOR_H = 1.15;

/**
 * A strip and its three tapered cousins: [as is, left end faded, right end
 * faded, both]. A wall's shade that stops dead at a tile edge is a ruled line.
 */
function taperings(src: HTMLCanvasElement): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = [src];
  for (const mode of [1, 2, 3]) {
    const { cv, g } = surface(src.width, src.height);
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    const grad = g.createLinearGradient(0, 0, src.width, 0);
    grad.addColorStop(0, mode & 1 ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)');
    grad.addColorStop(0.45, 'rgba(0,0,0,1)');
    grad.addColorStop(0.55, 'rgba(0,0,0,1)');
    grad.addColorStop(1, mode & 2 ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, src.width, src.height);
    out.push(cv);
  }
  return out;
}

/**
 * Object kinds that are walls, whatever chapter named them. Two cacti or two
 * haystacks side by side are still props, and a prop lies on its own cast
 * shadow rather than on a tile-wide wall strip.
 */
/** How opaque a tall prop stays while a kept body stands behind it. */
const PROP_VEIL = 0.4;
/**
 * Points down a standing figure's middle, in logical pixels from its cell's
 * top-left: head, chest, hips, shins, each at the centre and either side.
 * A figure is two tiles tall, so the head sits in the cell above.
 */
const VEIL_SAMPLES: [number, number][] = [];
for (const fy of [-11, -4, 3, 10]) for (const fx of [5, 8, 11]) VEIL_SAMPLES.push([fx, fy]);
/** The first rows of VEIL_SAMPLES: the head and face. */
const HEAD_SAMPLES = 6;

/** Walls drawn as their top where they run north-south, not as a stack of faces. */
const RUN_WALLS = new Set(['wallInt', 'wallStone', 'wallShoji', 'wallSteel']);
export const WALL_KIND = /wall|mural|fence|pirca|gate|portales|parapet|hedge/i;

/** The seam wobble repeats every this many tiles; masks are cached per phase. */
const SEAM_PERIOD = 4;
/** Seam masks are smooth fields, so they are made at half resolution. */
const SEAM_RES = 32;

/**
 * How a material's edge behaves. Soil, sand and grass (0) blur into their
 * neighbours over a wandering edge. Laid stone (1) was set by hand: its edge
 * still wanders a little, but it is an edge, not a smudge; a plaza feathered
 * like grass reads as cobbles seen through dirty glass. Boards and floors (2)
 * are cut straight.
 */
const EDGE_LAID = new Set([
  'plaza', 'plazaWorn', 'wellstone', 'chowkbrick', 'galistone', 'lanepave', 'basalto', 'cempa',
  'molo', 'molonord', 'molosud',
  // A field is dug to a line. Feathered like grass, the terraces' furrows
  // dissolved into the puna down a wavy grey seam at their east end.
  'crop',
]);
const EDGE_CUT = new Set([
  'pierdeck', 'deck', 'bridge', 'floorWood', 'floorSteel', 'floorOndol', 'floorEarth', 'tatami', 'tataki',
  'terrace', 'terracelime', 'terracerose',
  // A ship's side and a mole's face: built, so the shoreline never wanders them.
  'hullstern', 'hullport', 'hullstbd', 'hullbowport', 'hullbowstbd', 'hullquarterport', 'hullquarterstbd',
  'moloface', 'scogliera',
]);
/** Per class: wobble amplitude, then the width of the blend in tiles. */
const EDGE_SHAPE: [number, number][] = [
  [1.5, 0.3],
  [0.6, 0.16],
  [0, 0.1],
];

/**
 * Which of four wobbles a material's edge follows, stable per name, plus four
 * times its edge class: one small number that both shapes the mask and keys
 * its cache.
 */
function wobbleOf(kind: string): number {
  let h = 7;
  for (let i = 0; i < kind.length; i++) h = (h * 31 + kind.charCodeAt(i)) | 0;
  const cls = EDGE_CUT.has(kind) ? 2 : EDGE_LAID.has(kind) ? 1 : 0;
  return ((h >>> 0) % 4) + cls * 4;
}

/**
 * Alpha masks for one cell: `code` is its 3x3 neighbourhood as indices into
 * the cell's material list (index 0 is the cell's own ground), `wob` each
 * material's wobble, `px, py` the cell's phase in the wobble's period. Returns
 * one mask per neighbouring material (index 1 onward), each already holding
 * the sequential alpha w_i / (w_0 + ... + w_i).
 */
function seamMasks(code: string, wob: number[], px: number, py: number): (HTMLCanvasElement | null)[] {
  const k = wob.length;
  const at = (c: number) => code.charCodeAt(c) - 48;
  // Each material's share is interpolated between the CENTRES of the four
  // nearest cells: a cell is wholly itself at its middle and half and half on
  // a shared edge, which both sides compute identically. Interpolating the
  // corners instead (the mean of each corner's four cells) put a one-tile
  // path at a flat 0.5 across its whole width, so the wobble alone decided
  // where it was, and every lane and doorstep path dissolved into a blotchy
  // half-mix two tiles wide: the soot smears.
  const ind: number[][] = [];
  for (let m = 0; m < k; m++) {
    const row: number[] = [];
    for (let c = 0; c < 9; c++) row.push(at(c) === m ? 1 : 0);
    ind.push(row);
  }
  const outs: { cv: HTMLCanvasElement; g: CanvasRenderingContext2D; img: ImageData }[] = [];
  for (let m = 1; m < k; m++) {
    const { cv, g } = surface(SEAM_RES, SEAM_RES);
    outs.push({ cv, g, img: g.createImageData(SEAM_RES, SEAM_RES) });
  }
  const TAU = Math.PI * 2;
  const w = new Float64Array(k);
  for (let y = 0; y < SEAM_RES; y++) {
    const v = (y + 0.5) / SEAM_RES;
    const ty = (TAU * (py + v)) / SEAM_PERIOD;
    const r0 = v < 0.5 ? 0 : 3;
    const fv = v < 0.5 ? v + 0.5 : v - 0.5;
    for (let x = 0; x < SEAM_RES; x++) {
      const u = (x + 0.5) / SEAM_RES;
      const tx = (TAU * (px + u)) / SEAM_PERIOD;
      const c0 = r0 + (u < 0.5 ? 0 : 1);
      const fu = u < 0.5 ? u + 0.5 : u - 0.5;
      let sum = 0;
      for (let m = 0; m < k; m++) {
        const c = ind[m]!;
        const f =
          (c[c0]! * (1 - fu) + c[c0 + 1]! * fu) * (1 - fv) + (c[c0 + 3]! * (1 - fu) + c[c0 + 4]! * fu) * fv;
        const o = (wob[m]! % 4) * 1.7;
        const [amp, width] = EDGE_SHAPE[wob[m]! >> 2]!;
        const n = amp * (
          0.075 * Math.sin(tx + ty + 0.7 + o) +
          0.06 * Math.sin(2 * tx - ty + 2.1 + o * 2) +
          0.05 * Math.sin(tx - 2 * ty + 4.0 - o) +
          0.03 * Math.sin(3 * ty + tx + 1.3 + o * 3) +
          0.02 * Math.sin(5 * tx + 3 * ty + 0.4 + o));
        const t = Math.min(1, Math.max(0, (f + n - 0.5 + width / 2) / width));
        // A sliver of the raw fraction keeps the sum off zero where three
        // materials meet and none of them clears the sharpening threshold.
        const wm = t * t * (3 - 2 * t) + f * 0.001;
        w[m] = wm;
        sum += wm;
      }
      let acc = w[0]!;
      const i = ((y + 1) * SEAM_RES + x) * 4;
      for (let m = 1; m < k; m++) {
        acc += w[m]!;
        const a = sum > 0 && acc > 0 ? w[m]! / acc : 0;
        const d = outs[m - 1]!.img.data;
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = Math.round(255 * a);
      }
    }
  }
  return outs.map((o) => {
    o.g.putImageData(o.img, 0, 0);
    return o.cv;
  });
}

/** One cell's shoreline: its masks, which side it is on, and both grounds. */
type ShoreHit = { masks: ShoreMasks; wet: boolean; water: string; land: string };

/** The four masks one shore cell needs, all at SEAM_RES. */
/**
 * One shore cell's four masks stacked in one small canvas, a row each, so a
 * coast costs one texture per neighbourhood rather than four.
 */
type ShoreMasks = { cv: HTMLCanvasElement; has: number };
/**
 * The rows sit SHORE_STRIDE apart with a one-pixel gutter above and below
 * each, holding a copy of the row's own edge. A smoothed drawImage of one row
 * samples half a texel past its source rect, and with the rows butted
 * together the land mask's last line was read off the top of the sea mask
 * under it: every shore cell drew a hairline of land along its tile edge,
 * ruled across the water (Sicily's arrival, under the lava point).
 */
const SHORE_STRIDE = SEAM_RES + 2;
const SHORE_LAND = 1;
const SHORE_SEA = SHORE_STRIDE + 1;
const SHORE_FOAM = SHORE_STRIDE * 2 + 1;
const SHORE_DAMP = SHORE_STRIDE * 3 + 1;

/**
 * Where land meets water inside one cell, from its 3x3 neighbourhood as a
 * bit per cell (set for wet, row by row) and its phase in the wobble period.
 * The same centre-interpolated field the material seams use, so two cells sharing an
 * edge agree on the line exactly, and a coast that the grid lays out in
 * stair steps comes out as a shoreline: inside corners fill with sand,
 * outside corners are eaten back by the water.
 *
 * Rows: the land's alpha, its complement (the sea), a thin band of foam on
 * the water side of the line, and a wider damp band on the land side. `has`
 * holds a bit per row that is not empty, so a cell that only touches water
 * at a far corner skips the draws that would add nothing.
 */
function shoreMasks(wetBits: number, px: number, py: number): ShoreMasks {
  const dry: number[] = [];
  for (let c = 0; c < 9; c++) dry.push((wetBits >> c) & 1 ? 0 : 1);
  const { cv, g } = surface(SEAM_RES, SHORE_STRIDE * 4);
  const img = g.createImageData(SEAM_RES, SHORE_STRIDE * 4);
  const d = img.data;
  const LINE = SEAM_RES * 4;
  const ROW = SHORE_STRIDE * LINE;
  let has = 0;
  const TAU = Math.PI * 2;
  for (let y = 0; y < SEAM_RES; y++) {
    const v = (y + 0.5) / SEAM_RES;
    const ty = (TAU * (py + v)) / SEAM_PERIOD;
    const r0 = v < 0.5 ? 0 : 3;
    const fv = v < 0.5 ? v + 0.5 : v - 0.5;
    for (let x = 0; x < SEAM_RES; x++) {
      const u = (x + 0.5) / SEAM_RES;
      const tx = (TAU * (px + u)) / SEAM_PERIOD;
      const c0 = r0 + (u < 0.5 ? 0 : 1);
      const fu = u < 0.5 ? u + 0.5 : u - 0.5;
      const f =
        (dry[c0]! * (1 - fu) + dry[c0 + 1]! * fu) * (1 - fv) + (dry[c0 + 3]! * (1 - fu) + dry[c0 + 4]! * fu) * fv;
      const n =
        0.07 * Math.sin(tx + ty + 2.3) +
        0.05 * Math.sin(2 * tx - ty + 0.4) +
        0.04 * Math.sin(tx - 2 * ty + 5.1) +
        0.025 * Math.sin(3 * tx + 2 * ty + 1.7);
      const q = f + n;
      const a = Math.min(1, Math.max(0, (q - 0.45) / 0.1));
      const i = ((y + 1) * SEAM_RES + x) * 4;
      const put = (row: number, al: number, rgb: number[]) => {
        const k = row * ROW + i;
        d[k] = rgb[0]!;
        d[k + 1] = rgb[1]!;
        d[k + 2] = rgb[2]!;
        const v = Math.round(255 * Math.min(1, Math.max(0, al)));
        d[k + 3] = v;
        if (v > 3) has |= 1 << row;
      };
      put(0, a, WHITE);
      put(1, 1 - a, WHITE);
      const fz = (q - 0.41) / 0.04;
      put(2, Math.exp(-fz * fz), FOAM_RGB);
      put(3, (q > 0.5 ? 1 - (q - 0.5) / 0.22 : a) * 0.22, DAMP_RGB);
    }
  }
  for (let row = 0; row < 4; row++) {
    const top = row * ROW;
    d.copyWithin(top, top + LINE, top + 2 * LINE);
    d.copyWithin(top + (SEAM_RES + 1) * LINE, top + SEAM_RES * LINE, top + (SEAM_RES + 1) * LINE);
  }
  g.putImageData(img, 0, 0);
  return { cv, has };
}

const WHITE = [255, 255, 255];
const FOAM_RGB = [244, 250, 246];
const DAMP_RGB = [58, 52, 44];

/** Open water, as far as a shoreline is concerned. Bridges stand over it. */
const SHORE_WET = new Set(['sea', 'water']);
/** Door overlays that close a building's doorway when it is latched. */
const LATCH_KINDS = new Set(['doorShut', 'mlango']);
/**
 * Built, or the world's edge: these take no side in a shoreline. A pier, a
 * bridge, a ship's deck or a stone quay keeps the edge it was built with, and
 * the water beside it stays square to it; only beaches and banks wander.
 */
const SHORE_NEUTRAL = new Set(['void', 'scree', ...EDGE_LAID, ...EDGE_CUT]);
/**
 * Built, but standing in open water: a beach meeting armour stone meets the
 * sea between the stones, so the land's edge wanders there as it would at
 * the water. Without this the lava shore at the mole's root ended in a
 * square block against the scogliera.
 */
const SHORE_BREAK = new Set(['scogliera']);

/**
 * Every ground kind a seam on this map can ask to be feathered with. The draw
 * loop asks for a cell's neighbour's kind, and a cell on the border neighbours
 * the outside of the world, which reads as 'scree' whether or not the map
 * contains any. Miss a kind here and it gets cut mid-stride instead.
 */
export function seamKinds(map: TileMap): Set<string> {
  const kinds = new Set<string>(['scree']);
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) kinds.add(map.ground(x, y).t);
  }
  return kinds;
}

export type Sprite = {
  actor: Actor;
  sheet: HTMLCanvasElement;
  /** Humans use the 7-column 6-frame rig with breathe/blink; animals the 3-column. */
  rig?: 'human' | 'animal';
  /** Marks the player for idle-life and NPC-glance logic; index 0 is assumed otherwise. */
  isPlayer?: boolean;
  /** Which animal this is, for species idle life (tail wags, chewing). */
  species?: 'dog' | 'llama' | 'llamaBrown';
  /** Roster id for the greeting nod; paired with the met-check from setMet. */
  greetId?: string;
  /** The traveler's own cells (art/character.ts makeYesSheet): a bowl held
   * and sipped, standing and seated, and sitting on the floor. */
  yesSheet?: HTMLCanvasElement;
};

/** See Renderer.setOverlay. */
export type WorldOverlay = (
  ctx: CanvasRenderingContext2D,
  toScreen: (wx: number, wy: number) => [number, number],
  scale: number,
) => void;

/** The species of ambient flier a mood invites across its sky. */
type FlierKind = 'gull' | 'songbird' | 'pigeon' | 'butterfly';
/** One passing flock: screen-space, timed, gone when it exits. */
type Flock = {
  kind: FlierKind;
  t: number;
  dur: number;
  sign: 1 | -1;
  y0: number;
  birds: { ox: number; oy: number; ph: number; sc: number }[];
};

/** Coastal skies get gulls. */
const GULL_MOODS = new Set([
  'garua', 'glare', 'openocean', 'setouchi', 'jagalchi', 'tideout', 'dusklamp',
  'ciclopi', 'passeggiata', 'tanabataNight',
]);
/** Delhi's air is pigeons, famously so at pigeon hour. */
const PIGEON_MOODS = new Set(['brasslight', 'pigeonhour']);
/** Nothing flies indoors or through real rain. */
const NO_FLIER_MOODS = new Set(['interior', 'monsoon', 'sawanrain']);

/** Building kinds that plausibly keep a hearth lit morning and evening. */
const HEARTH_KINDS = new Set([
  'house', 'casa', 'veedu', 'machiya', 'haveli', 'casona', 'casedda', 'nyumba', 'teahouse',
]);

/** A brief thought made visible: !, ♥, ♪, ? above someone's head. */
type Emote = { actor: Actor; kind: string; t: number };
/** A puff of dust where a foot just left. */
type Puff = { x: number; y: number; t: number };
/** Celebration particles: sparkle rings and drifting petals, cozy physics. */
type Party = { x: number; y: number; vx: number; vy: number; t: number; life: number; kind: 'sparkle' | 'petal'; hue: string; spin: number };

const EMOTE_DUR = 0.8;
const PUFF_DUR = 0.35;

/**
 * Nani's red thread: the band Carmen tied, asked which way the story goes.
 * One ask lays the whole way: a needle runs ahead of the player's feet along
 * the walk path, drawing the yarn behind it, and the yarn stays on the ground
 * while it is being followed, fading out behind the player's heels as they
 * walk it. It lets go when the end is reached, when the player wanders well
 * off it for a while, or after a long rest. Timings are named here so main,
 * tests, and any dev hook agree on the same clock.
 */
export const THREAD_TIMING = {
  /** The needle's pace, world px per second... */
  speed: 340,
  /** ...unless the whole way would take longer than this: then faster (s). */
  maxRun: 1.5,
  /** Lying still with nobody following it, it lets go after this (s). */
  rest: 24,
  /** This far off the yarn (world px) for `strayHold` seconds lets it go. */
  stray: 52,
  strayHold: 1.2,
  /** The fade once it lets go (s). */
  fade: 0.8,
} as const;

/** How long the needle takes to run a thread of `total` world px, in s. */
export function threadRunTime(total: number): number {
  return Math.min(THREAD_TIMING.maxRun, total / THREAD_TIMING.speed);
}

/** The thread's baked polyline: world-px points, cumulative lengths, and the
 * loose end-loop's center at its target. `walked` is how far along it the
 * player has come; `gone` counts the fade once it lets go. */
type ThreadFx = {
  pts: [number, number][];
  cum: number[];
  total: number;
  loop: [number, number] | null;
  t: number;
  run: number;
  walked: number;
  strayT: number;
  gone: number;
};

/** The celebration two-hop: total length, and the two landing beats. */
const HOP_DUR = 1.0;
const HOP_LANDS = [0.42, 0.82] as const;

/** Baked set-piece sprites for the regional sky signatures. */
type RegionalArt = {
  kites: HTMLCanvasElement[];
  swift: HTMLCanvasElement[];
  condor: HTMLCanvasElement[];
  sail: HTMLCanvasElement;
  dragonfly: HTMLCanvasElement[];
};

/** Market fixtures that plausibly breathe steam: pots, griddles, vents. */
const STEAMY_KINDS = new Set(['stall', 'eomukcart', 'hotteokcart', 'steamvent']);

/**
 * Cooking that steams at every hour, on any map, indoors or out: the pots a
 * line of text tells the player to follow or names as "going". Unlike
 * chimney smoke these never wait for the hearth hours.
 */
/** The settle onto a seat, as [t, scaleX, scaleY] keys: three beats of weight. */
const SIT_SETTLE: [number, number, number][] = [
  [0, 1, 1],
  [0.05, 1.08, 0.88],
  [0.11, 0.97, 1.04],
  [0.17, 1.01, 0.98],
  [0.24, 1, 1],
];
/** The yes sheet's columns (art/character.ts YES_FRAMES): seated is one to the right. */
const YES_COL = { hold: 0, sip: 2, floor: 4 } as const;
export type YesPose = 'hold' | 'sip';
const POT_STEAM_KINDS = new Set(['olla', 'stove']);

/** What a map offers its set-pieces to hang from, scanned once per map. */
type RegionAnchors = {
  water: [number, number][];
  stalls: [number, number][];
  /** The longest open run of sea cells: row, first and last column. */
  seaRow: number;
  seaX0: number;
  seaX1: number;
};

/** Per-map light. Built-ins below; chapters register their own by name. */
export type Mood = string;

/** The paintable half of a chapter's MoodSpec (ambient lives in the stage). */
type MoodPaint = { top: string; mid: string; bottom: string; vig: number; glow?: string; noClouds?: boolean };

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  private time = 0;
  private tiles: Tileset;
  /**
   * The frame-sized light pass, baked for the moods actually lit and no
   * others. Each is a full-frame canvas (3.5 MB at 1280x720) and the
   * chapters register twenty moods, so baking them all at boot, and again
   * on every turn of the phone, held 91 MB for the one on screen. The
   * current mood and the one before it are kept: a doorway walked back and
   * forth bakes nothing.
   */
  private atmospheres = new Map<string, HTMLCanvasElement>();
  private noClouds = new Set<string>(['garua', 'interior']);
  private mood: Mood = 'warm';
  private nightK = 0;
  /** Rain is weather, not a look: it falls through whatever mood is lit. */
  private raining = false;
  private emotes: Emote[] = [];
  private puffs: Puff[] = [];
  private party: Party[] = [];
  /** Nani's red thread, while it is out of the band. */
  private thread: ThreadFx | null = null;

  /**
   * Per-frame gradients are the silent frame killer: at 60fps every
   * createRadialGradient is a small allocation and a shader rebuild. All the
   * soft blobs below are baked ONCE here and drawn with drawImage + alpha,
   * which is why the layered look stays and the jank goes.
   */
  private shadowBlob: HTMLCanvasElement;
  private tintPatches: HTMLCanvasElement[] = [];
  /** Baked walkable micro-decor per ground family; see groundLifePass. */
  private groundLife = new Map<string, HTMLCanvasElement[]>();
  /** Foot-of-wall shade; [plain, left end tapered, right end tapered, both]. */
  private wallShadeStrip: HTMLCanvasElement[];
  /** The ground's own darkening where it runs up against a tall thing's back. Same four. */
  private northContact: HTMLCanvasElement[];
  private cloudPuff: HTMLCanvasElement;
  private fireflyGlow: HTMLCanvasElement;
  /** Surface history: damp, worn-pale, grime, and the pale standing-print. */
  private wearBlobs: HTMLCanvasElement[] = [];
  private standPrint: HTMLCanvasElement;
  /** Freestanding casters this frame: x, y, r, dx, dy per entry. Reused. */
  private roundCasters: number[] = [];
  /** Seam masks keyed by 3x3 material pattern, wobble phase and wobbles; see featherCell. */
  private seamMasks = new Map<string, (HTMLCanvasElement | null)[]>();
  /** One tile of scratch for cutting a neighbour's ground to a seam mask. */
  private seamScratch = surface(S, S);
  /** Maps whose seam masks have all been made already. */
  private warmedMaps = new Set<string>();
  /** Sun geometry, driven by the world clock: skew sign is throw direction. */
  private sunSkew = -0.55;
  private sunLen = 1;
  /** Where the sun is in its arc, 0 dawn to 1 dusk; kept for setNight. */
  private sunD = 0.5;
  /**
   * How much sun is still above the horizon, 1 to 0 across the sunset. Every
   * direct-light cue is multiplied by it, so when it reaches zero the world is
   * lit by lamps and nothing else throws.
   */
  private sunUp = 1;
  /** The cast-shadow throw for one tile of object height, in tiles. */
  private castX = 0;
  private castY = 0.2;
  private shadowRGB = '#2e2840';
  private shadowA = 0.26;
  /** Low-res composition buffer for the whole screen's cast shadows. */
  private shadowBuf = surface(SHW, SHH);
  /** Per-map caster heights in tiles, spread across each footprint. Once. */
  private casterCache = new Map<string, { h: Float32Array; foot: Float32Array }>();
  /** The visible window's fields: distance to solid, to water, seam flag. */
  /** Which map and object revision the fields were last built for. */
  private fieldKey = '';
  private fx0 = 0;
  private fy0 = 0;
  private fw = 0;
  private fh = 0;
  private dSolid = new Uint8Array(0);
  private dWater = new Uint8Array(0);
  private fSeam = new Uint8Array(0);
  private fKind: string[] = [];
  /**
   * Baked ground chunks: pass 1a (seamless ground plus feathered seams) is
   * static per map, because ground kinds never mutate at runtime (dressings
   * only touch the object layer) and every hash in it is keyed by cell. So
   * it is painted once per 8x8-tile chunk and blitted, which removes several
   * hundred per-cell draws from every frame; measured under a 6x CPU
   * throttle this pass was ~70% of drawWorld. Only living water (sea/water
   * kinds animate with time) is left out of the bake and drawn fresh.
   * Keyed by map id and chunk coords; LRU-capped with canvas reuse.
   */
  private groundChunks = new Map<string, GroundChunk>();
  private chunkClock = 0;
  /** ?nobake keeps the old per-cell path, for A/B parity checks. */
  private groundCacheOn =
    typeof location === 'undefined' || !new URLSearchParams(location.search).has('nobake');
  /** Fires on the current map (tile coords), for the warm-side sprite pass. */
  private fires: [number, number][] = [];
  private fireScreen: [number, number][] = [];
  /** Scratch cell for per-sprite compositing (fire rim). */
  private scratch = surface(AW, AH);
  /** This frame's sprite world positions, x,y interleaved. Grown, never rebuilt. */
  private spriteXY = new Float64Array(64);
  /** Greeting waves and happy hops, keyed by actor, counted down in tick. */
  private waves = new Map<Actor, number>();
  /** The traveler with a bowl in both hands, held or at the lips (ui/ceremony.ts). */
  private yesPoses = new Map<Actor, YesPose>();
  /** Sat on bare floor, not a seat: the legs cross on the ground. */
  private floorSitters = new Set<Actor>();
  private bounces = new Map<Actor, number>();
  /** Whoever is mid-sentence bobs gently. */
  private speaker: Actor | null = null;
  /** The facing-cell hint: a quiet pulse over whatever would respond. */
  private hint: [number, number] | null = null;
  /** Last frame's dt, for the few smoothed values updated at draw time. */
  private frameDt = 1 / 60;
  /** World clock as last given to setSun; gates hearth smoke by hour. */
  private dayT = 0.25;
  /** Per-actor walk lean (radians), eased toward the travel direction. */
  private leans = new Map<Actor, number>();
  /** The player's screen position this frame, for NPC glances. */
  private playerSX = -9999;
  private playerSY = -9999;

  // -- ambient fliers --------------------------------------------------
  /** Baked wing frames per species, each facing right. */
  private flierFrames: Record<FlierKind, HTMLCanvasElement[]>;
  private flock: Flock | null = null;
  /** Seconds until the next flock is considered; first one arrives earlyish. */
  private flockWait = 12;
  private flockSeq = 1;
  /** Debug knob (`?fliers=N`): force the between-flock gap to N seconds. */
  private flierEvery: number | null = null;
  /** Optional per-map species override; null follows the mood. */
  private flierKind: FlierKind | null = null;

  // -- hearth smoke ----------------------------------------------------
  /** Two baked wisp puffs, alternated so no two columns look stamped. */
  private smokePuffs: HTMLCanvasElement[] = [];
  /** Chimney anchors per map id, world-logical coords, found once. */
  private chimneyCache = new Map<string, [number, number][]>();

  // -- creature life, settles, greetings -------------------------------
  /** Celebration two-hop countdowns, per actor; puffs fire on each landing. */
  private hops = new Map<Actor, number>();
  /** Last pose seen per actor, for the sit-settle and the stand-up shake. */
  private settles = new Map<Actor, { pose: 'none' | 'sit'; t: number }>();
  /** When each villager last dipped a hello, in renderer time. */
  private greetsAt = new Map<Actor, number>();
  /** Active greeting-nod countdowns. */
  private nods = new Map<Actor, number>();
  /** Nods that answer (deeper, twice), until they end. */
  private answers = new Set<Actor>();
  /** Asks main whether a roster id carries a met.* flag; set once at boot. */
  private metCheck: ((id: string) => boolean) | null = null;
  /** The player's facing and tile this frame, for the dog's play-bow. */
  private playerDir: Dir = 'down';
  /** Cached reduce-motion class, polled about once a second. */
  private reduceMotion = false;
  private rmPoll = 0;

  // -- regional sky and ambient signatures ------------------------------
  /** Baked set-piece sprites: kites, swifts, a condor, a sail, dragonflies. */
  private regionalArt: RegionalArt;
  /** Per-map anchor scan: water cells, market stalls, the open-sea lane. */
  private anchorCache = new Map<string, RegionAnchors>();
  /** Per map: logical-pixel points steam rises from, with a strength each. */
  private potCache = new Map<string, [number, number, number][]>();
  /** Debug knob (`?ambient=1`): keep rare set-pieces (condor, sail) on screen. */
  private ambientDebug = false;

  /** Given the maps, the tileset keeps one copy of each kind's art; see Tileset.roles. */
  constructor(
    readonly canvas: HTMLCanvasElement,
    maps?: Record<string, MapData>,
  ) {
    this.tiles = new Tileset(maps && { maps, runKinds: RUN_WALLS });
    const ctx = context2d(canvas, { alpha: false });
    this.ctx = ctx;
    // Guarded softly: node-side tests build a Renderer with no import.meta.env.
    const devEnv = (import.meta as unknown as { env?: { DEV?: boolean } }).env;
    if (devEnv?.DEV) (globalThis as unknown as { __soupWorld: Renderer }).__soupWorld = this;
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Bake the soft-blob library.
    {
      const sh = surface(128, 128);
      const g1 = sh.g.createRadialGradient(64, 64, 2, 64, 64, 64);
      g1.addColorStop(0, 'rgba(38,26,14,1)');
      g1.addColorStop(0.7, 'rgba(38,26,14,0.4)');
      g1.addColorStop(1, 'rgba(38,26,14,0)');
      sh.g.fillStyle = g1;
      sh.g.fillRect(0, 0, 128, 128);
      this.shadowBlob = sh.cv;

      const TINTS = [
        'rgba(96,70,36,0.11)',
        'rgba(255,236,180,0.10)',
        'rgba(88,104,60,0.10)',
        'rgba(140,90,50,0.08)',
      ];
      for (const tint of TINTS) {
        const tp = surface(256, 256);
        const g2 = tp.g.createRadialGradient(128, 128, 38, 128, 128, 128);
        g2.addColorStop(0, tint);
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        tp.g.fillStyle = g2;
        tp.g.fillRect(0, 0, 256, 256);
        this.tintPatches.push(tp.cv);
      }

      const ws = surface(S, 16);
      const g3 = ws.g.createLinearGradient(0, 0, 0, 16);
      g3.addColorStop(0, 'rgba(30,22,14,0.26)');
      g3.addColorStop(1, 'rgba(30,22,14,0)');
      ws.g.fillStyle = g3;
      ws.g.fillRect(0, 0, S, 16);
      this.wallShadeStrip = taperings(ws.cv);

      // The far side. Where walkable ground runs into the back of a wall or
      // the eave of a roof, the ground goes dark before it gets there: it is
      // the only cue that says the plane beyond is lower and further away,
      // and without it a player standing on that row stands on the roof.
      const nc = surface(S, 26);
      const g3b = nc.g.createLinearGradient(0, 0, 0, 26);
      g3b.addColorStop(0, 'rgba(26,19,13,0)');
      g3b.addColorStop(0.55, 'rgba(26,19,13,0.13)');
      g3b.addColorStop(1, 'rgba(26,19,13,0.36)');
      nc.g.fillStyle = g3b;
      nc.g.fillRect(0, 0, S, 26);
      this.northContact = taperings(nc.cv);

      const cp = surface(256, 256);
      const g4 = cp.g.createRadialGradient(128, 128, 26, 128, 128, 128);
      g4.addColorStop(0, 'rgba(30,24,40,0.10)');
      g4.addColorStop(0.7, 'rgba(30,24,40,0.06)');
      g4.addColorStop(1, 'rgba(30,24,40,0)');
      cp.g.fillStyle = g4;
      cp.g.fillRect(0, 0, 256, 256);
      this.cloudPuff = cp.cv;

      const ff = surface(16, 16);
      const g5 = ff.g.createRadialGradient(8, 8, 0, 8, 8, 8);
      g5.addColorStop(0, 'rgba(232,255,160,0.9)');
      g5.addColorStop(0.4, 'rgba(210,245,130,0.35)');
      g5.addColorStop(1, 'rgba(210,245,130,0)');
      ff.g.fillStyle = g5;
      ff.g.fillRect(0, 0, 16, 16);
      this.fireflyGlow = ff.cv;

      // Surface history. Four washes at the scale a place actually wears at:
      // damp where the water reaches, pale where feet keep it swept, grime
      // banked against the walls, and the bleached print of something that
      // has stood in one spot for years.
      const WEAR: [string, string][] = [
        ['rgba(34,46,56,0.19)', 'rgba(34,46,56,0.11)'], // damp
        ['rgba(228,212,174,0.18)', 'rgba(228,212,174,0.11)'], // worn pale, desire path
        ['rgba(50,38,24,0.15)', 'rgba(50,38,24,0.09)'], // grime banked at a wall
      ];
      for (const [core, mid] of WEAR) {
        const wp = surface(256, 256);
        const gw = wp.g.createRadialGradient(128, 128, 20, 128, 128, 128);
        gw.addColorStop(0, core);
        gw.addColorStop(0.55, mid);
        gw.addColorStop(1, 'rgba(0,0,0,0)');
        wp.g.fillStyle = gw;
        wp.g.fillRect(0, 0, 256, 256);
        this.wearBlobs.push(wp.cv);
      }
      const sp = surface(256, 192);
      const gsp = sp.g.createRadialGradient(128, 96, 24, 128, 96, 118);
      gsp.addColorStop(0, 'rgba(236,226,198,0.19)');
      gsp.addColorStop(0.62, 'rgba(236,226,198,0.11)');
      gsp.addColorStop(1, 'rgba(236,226,198,0)');
      sp.g.save();
      sp.g.translate(128, 96);
      sp.g.scale(1, 0.62);
      sp.g.translate(-128, -96);
      sp.g.fillStyle = gsp;
      sp.g.fillRect(0, 0, 256, 192);
      sp.g.restore();
      this.standPrint = sp.cv;
    }

    this.bakeGroundLife();
    this.flierFrames = bakeFliers();
    this.smokePuffs = bakeSmokePuffs();
    this.regionalArt = bakeRegionalArt();

    // Debug knob: `?fliers=2` makes flocks near-constant for screenshots;
    // `?fliers=2,gull` also pins the species.
    try {
      const q = new URLSearchParams(location.search).get('fliers');
      if (q !== null) {
        const [n, kind] = q.split(',');
        this.flierEvery = Math.max(0.5, Number(n) || 2);
        this.flockWait = Math.min(this.flockWait, this.flierEvery);
        if (kind === 'gull' || kind === 'songbird' || kind === 'pigeon' || kind === 'butterfly') {
          this.flierKind = kind;
        }
      }
      this.ambientDebug = new URLSearchParams(location.search).has('ambient');
    } catch {
      // No location (tests); the default timers stand.
    }
  }

  /**
   * Ground life: the small stuff a place accumulates when people live in it.
   * Sprigs and clover on grass, pebbles and straw on earth lanes, shells on
   * sand, weeds working the joints of paving. Baked once as tile-sized
   * stamps; scattered deterministically so the world never reshuffles.
   */
  private bakeGroundLife() {
    const sprig = (g: CanvasRenderingContext2D, x: number, y: number, c1: string, c2: string, s = 1) => {
      g.lineCap = 'round';
      g.lineWidth = 2.2 * s;
      g.strokeStyle = c1;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x - 3 * s, y - 5 * s, x - 4 * s, y - 9 * s);
      g.stroke();
      g.strokeStyle = c2;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 3 * s, y - 6 * s, x + 3.6 * s, y - 10 * s);
      g.stroke();
    };
    const flower = (g: CanvasRenderingContext2D, x: number, y: number, c: string, heart: string) => {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.5;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.6, 1.8, a, 0, Math.PI * 2);
        g.fillStyle = c;
        g.fill();
      }
      g.beginPath();
      g.arc(x, y, 1.8, 0, Math.PI * 2);
      g.fillStyle = heart;
      g.fill();
    };
    const pebble = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, c: string) => {
      g.beginPath();
      g.ellipse(x, y, rx, rx * 0.72, 0, 0, Math.PI * 2);
      g.fillStyle = c;
      g.fill();
      g.beginPath();
      g.ellipse(x - rx * 0.2, y - rx * 0.25, rx * 0.55, rx * 0.34, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,250,235,0.28)';
      g.fill();
    };
    const straw = (g: CanvasRenderingContext2D, x: number, y: number, c: string) => {
      g.lineCap = 'round';
      g.lineWidth = 1.7;
      g.strokeStyle = c;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 6, y - 2, x + 12, y - 1);
      g.moveTo(x + 3, y + 3);
      g.quadraticCurveTo(x + 8, y + 1, x + 11, y + 3);
      g.stroke();
    };
    const clover = (g: CanvasRenderingContext2D, x: number, y: number, c: string) => {
      for (const [dx, dy] of [[-2.4, 0.8], [2.4, 0.8], [0, -2.2]] as const) {
        g.beginPath();
        g.arc(x + dx, y + dy, 2.5, 0, Math.PI * 2);
        g.fillStyle = c;
        g.fill();
      }
    };
    const shell = (g: CanvasRenderingContext2D, x: number, y: number, c: string, rib: string) => {
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, 5, Math.PI * 1.15, Math.PI * 1.85);
      g.closePath();
      g.fillStyle = c;
      g.fill();
      g.strokeStyle = rib;
      g.lineWidth = 1;
      for (const a of [1.3, 1.5, 1.7]) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(Math.PI * a) * 4.6, y + Math.sin(Math.PI * a) * 4.6);
        g.stroke();
      }
    };
    const moss = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
      g.beginPath();
      g.ellipse(x, y, r, r * 0.6, 0.3, 0, Math.PI * 2);
      g.fillStyle = 'rgba(96,118,58,0.42)';
      g.fill();
      g.beginPath();
      g.ellipse(x + r * 0.5, y + r * 0.3, r * 0.5, r * 0.32, 0.3, 0, Math.PI * 2);
      g.fillStyle = 'rgba(96,118,58,0.30)';
      g.fill();
    };
    const crack = (g: CanvasRenderingContext2D, x: number, y: number) => {
      g.strokeStyle = 'rgba(50,40,30,0.16)';
      g.lineWidth = 1.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 7, y + 4);
      g.lineTo(x + 10, y + 11);
      g.moveTo(x + 7, y + 4);
      g.lineTo(x + 13, y + 5);
      g.stroke();
    };

    const G1 = '#5d7a3c';
    const G2 = '#7a9a4e';
    const bake = (family: string, painters: ((g: CanvasRenderingContext2D) => void)[]) => {
      this.groundLife.set(
        family,
        painters.map((paint) => {
          const { cv, g } = surface(S, S);
          paint(g);
          return cv;
        }),
      );
    };

    bake('green', [
      (g) => { sprig(g, 22, 40, G1, G2); sprig(g, 40, 30, G1, G2, 0.8); },
      (g) => { flower(g, 30, 32, '#efe9d4', '#d9a441'); sprig(g, 44, 44, G1, G2, 0.8); },
      (g) => { clover(g, 24, 36, 'rgba(74,102,52,0.55)'); clover(g, 40, 26, 'rgba(74,102,52,0.4)'); },
      (g) => { flower(g, 40, 40, '#d9a441', '#b5713f'); },
      (g) => { sprig(g, 18, 30, G1, G2); sprig(g, 34, 44, G1, G2, 0.9); sprig(g, 46, 26, G1, G2, 0.7); },
      (g) => { flower(g, 24, 28, '#c9a9d9', '#8a6b9a'); sprig(g, 42, 42, G1, G2, 0.8); },
    ]);
    bake('earth', [
      (g) => { pebble(g, 26, 36, 4, '#8d8578'); pebble(g, 36, 42, 2.8, '#9a9184'); },
      (g) => { straw(g, 20, 34, 'rgba(200,169,94,0.6)'); },
      (g) => { pebble(g, 40, 28, 3.2, '#8d8578'); straw(g, 18, 44, 'rgba(200,169,94,0.45)'); },
      (g) => { crack(g, 24, 26); },
      (g) => { pebble(g, 22, 40, 2.6, '#97836d'); pebble(g, 30, 34, 3.6, '#8d8578'); pebble(g, 41, 41, 2.2, '#9a9184'); },
      (g) => { sprig(g, 44, 36, 'rgba(122,138,84,0.7)', 'rgba(150,164,104,0.7)', 0.7); },
    ]);
    bake('sand', [
      (g) => { shell(g, 30, 38, '#d8c8ae', 'rgba(150,130,105,0.5)'); },
      (g) => { pebble(g, 24, 32, 3, '#b8a88e'); pebble(g, 40, 44, 2.2, '#c4b49a'); },
      (g) => {
        g.strokeStyle = 'rgba(255,252,240,0.22)';
        g.lineWidth = 2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(16, 34); g.quadraticCurveTo(28, 30, 40, 34);
        g.stroke();
      },
      (g) => { shell(g, 42, 28, '#c9b295', 'rgba(140,120,95,0.5)'); pebble(g, 22, 44, 2.4, '#b8a88e'); },
      (g) => { pebble(g, 34, 36, 2, '#7fa8a0'); },
      (g) => { shell(g, 26, 42, '#d8c8ae', 'rgba(150,130,105,0.5)'); },
    ]);
    bake('stone', [
      (g) => { sprig(g, 30, 40, 'rgba(86,116,52,0.95)', 'rgba(116,150,70,0.95)', 1.05); },
      (g) => { moss(g, 24, 44, 8); sprig(g, 30, 46, 'rgba(86,116,52,0.8)', 'rgba(116,150,70,0.8)', 0.7); },
      (g) => { crack(g, 30, 28); },
      (g) => { moss(g, 44, 26, 6); sprig(g, 20, 38, 'rgba(86,116,52,0.9)', 'rgba(116,150,70,0.9)', 0.85); },
      (g) => {
        g.fillStyle = 'rgba(239,233,212,0.5)';
        g.beginPath(); g.ellipse(28, 34, 2.4, 1.6, 0.4, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(38, 42, 2, 1.4, -0.6, 0, Math.PI * 2); g.fill();
      },
      (g) => { sprig(g, 46, 30, 'rgba(93,122,60,0.7)', 'rgba(122,154,78,0.7)', 0.7); },
    ]);
  }

  /**
   * Boundary feathering.
   *
   * Every map paints its ground by rule, `y >= 26 is sand`, so every seam
   * between two materials is a ruled line along the tile grid. The first cure
   * cut a ragged tongue into each side of a seam independently, and the eye
   * still found the grid: where both tongues crossed the same stretch of edge
   * the colours swapped over at the line, a cell that "held its line" stopped
   * at full strength, and wherever the boundary turned a corner the diagonal
   * cell took no part and left a step. Blocks of path a shade darker than the
   * dirt, squares of dirt a shade lighter than the cobbles.
   *
   * So the mix is now one continuous field shared by every cell. Each tile
   * corner knows what fraction of its four cells each material holds; inside
   * a cell a material's weight is the bilinear blend of its corners plus a
   * slow world-anchored wobble of its own, sharpened, then normalised so the
   * weights sum to one. Every cell computes the same weights at the same
   * point, whichever material it happens to be, so the seam has no step along
   * an edge, at a corner, or where three materials meet. Corners come out
   * rounded because the field is. The cell's own ground is drawn first and
   * each neighbour goes over it at w_i / (w_0 + ... + w_i), which composes
   * to exactly the weighted mix whatever order the materials come in.
   */
  private featherCell(
    g: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    kind: string,
    sx: number,
    sy: number,
    kindAt: (x: number, y: number) => string,
  ) {
    const n = this.seamLayers(cx, cy, kind, kindAt);
    const { cv, g: sg } = this.seamScratch;
    for (let i = 1; i < n; i++) {
      const mask = this.seamLayerMask[i - 1];
      const src = this.tiles.groundImage(this.seamMats[i]!, 0);
      if (!mask || !src) continue;
      sg.globalCompositeOperation = 'copy';
      sg.drawImage(src, 0, 0);
      sg.globalCompositeOperation = 'destination-in';
      sg.drawImage(mask, 0, 0, S, S);
      sg.globalCompositeOperation = 'source-over';
      g.drawImage(cv, sx, sy);
    }
  }

  /**
   * One cell's seam layers: fills `seamMats` with [own kind, then every
   * neighbouring material in name order] and `seamLayerMask` with each
   * neighbour's mask, and returns how many materials there are (1: no seam).
   * Name order is global, so a whole chunk can lay each material in one pass
   * and every cell still receives its layers in the order its masks assume.
   */
  private seamLayers(cx: number, cy: number, kind: string, kindAt: (x: number, y: number) => string): number {
    // Water banks autotile themselves and the outside of the world stays
    // calm; neither takes part in either direction, so a neighbour of either
    // kind counts as more of this cell's own ground. Nor does anything built
    // over the sea take a feather: the shore's lava reached into the armour
    // stone at the mole's root and laid a square of beach on the water.
    if (WATERY.has(kind) || OVER_SEA.has(kind) || kind === 'void' || kind === 'scree') return 1;
    const mats = this.seamMats;
    const near = this.seamNear;
    mats.length = 1;
    mats[0] = kind;
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 3; i++) {
        let k = kindAt(cx + i - 1, cy + j - 1);
        if (k !== kind && (WATERY.has(k) || k === 'void' || k === 'scree' || !this.tiles.groundImage(k, 0))) k = kind;
        near[j * 3 + i] = k;
        if (mats.indexOf(k) < 0) mats.push(k);
      }
    }
    if (mats.length === 1) return 1;
    if (mats.length > 2) {
      const rest = mats.slice(1).sort();
      for (let i = 0; i < rest.length; i++) mats[i + 1] = rest[i]!;
    }
    let code = '';
    for (let c = 0; c < 9; c++) code += mats.indexOf(near[c]!);
    const px = ((cx % SEAM_PERIOD) + SEAM_PERIOD) % SEAM_PERIOD;
    const py = ((cy % SEAM_PERIOD) + SEAM_PERIOD) % SEAM_PERIOD;
    let key = `${code}|${px}${py}`;
    for (const m of mats) key += `|${wobbleOf(m)}`;
    let masks = this.seamMasks.get(key);
    if (!masks) {
      masks = seamMasks(code, mats.map(wobbleOf), px, py);
      this.seamMasks.set(key, masks);
    }
    this.seamLayerMask = masks;
    return mats.length;
  }
  private seamMats: string[] = [];
  private seamNear: string[] = new Array<string>(9).fill('');
  private seamLayerMask: (HTMLCanvasElement | null)[] = [];
  /** Chunk-sized scratch for laying one material's feathers at once. */
  private chunkMask: Surface | null = null;
  private chunkLayer: Surface | null = null;

  /**
   * Make every seam mask this map can ask for while the screen is still
   * covered by the transition, so a chunk baked mid-stride never allocates.
   */
  private warmSeams(map: TileMap, kindAt: (x: number, y: number) => string) {
    if (this.warmedMaps.has(map.id)) return;
    this.warmedMaps.add(map.id);
    for (let y = -1; y <= map.h; y++) {
      for (let x = -1; x <= map.w; x++) {
        this.seamLayers(x, y, kindAt(x, y), kindAt);
        this.shoreAt(x, y, kindAt(x, y), kindAt);
      }
    }
  }

  /**
   * Whether the cell holds part of a wall or building, and if so which of its
   * ends are open: -1 for a freestanding prop or nothing at all, else an
   * index into the tapered strip sets (bit 1: left end open, bit 2: right).
   */
  private wallRun(map: TileMap, x: number, y: number): number {
    const wallish = (ox: number, oy: number) => {
      const o = map.object(ox, oy);
      if (!o?.solid) return false;
      return o.t === 'blocked' || (o.tall === true && (WALL_KIND.test(o.t) || this.tiles.isBuilding(o.t)));
    };
    if (!wallish(x, y)) return -1;
    return (wallish(x - 1, y) ? 0 : 1) | (wallish(x + 1, y) ? 0 : 2);
  }

  /** Chapters bring their own weather. */
  registerMoods(specs: Record<string, MoodPaint>) {
    for (const [name, s] of Object.entries(specs)) {
      this.moodSpecs[name] = s;
      this.dropAtmosphere(name);
      if (s.noClouds) this.noClouds.add(name);
    }
  }

  /** Every mood's paint, built-in and registered: what an overlay is baked from. */
  private moodSpecs: Record<string, MoodPaint> = { ...BUILT_IN_MOODS };

  /** The current mood's light pass, baked the first time it is lit. Unknown moods light as warm. */
  private atmosphere(mood: Mood = this.mood): HTMLCanvasElement | null {
    const name = Object.hasOwn(this.moodSpecs, mood) ? mood : 'warm';
    let cv = this.atmospheres.get(name);
    if (cv) {
      // Most recently lit last.
      this.atmospheres.delete(name);
    } else {
      const s = this.moodSpecs[name];
      if (!s) return null;
      cv = makeAtmosphere(s.top, s.mid, s.bottom, s.vig, s.glow);
      for (const [old, ocv] of this.atmospheres) {
        if (this.atmospheres.size < 2) break;
        this.dropAtmosphere(old, ocv);
      }
    }
    this.atmospheres.set(name, cv);
    return cv;
  }

  /** Forget a baked overlay and hand its pixels back; it is drawn from nowhere else. */
  private dropAtmosphere(name: string, cv = this.atmospheres.get(name)) {
    this.atmospheres.delete(name);
    if (cv) release(cv);
  }

  /**
   * The frame turned (config.setView): resize the canvas and re-bake every
   * pass that is painted at the frame's size. Nothing else holds the frame.
   */
  resizeView() {
    W = VIEW_W * A;
    H = VIEW_H * A;
    SHW = Math.ceil(W / SH_DIV);
    SHH = Math.ceil(H / SH_DIV);
    if (this.canvas.width === W && this.canvas.height === H) return;
    this.canvas.width = W;
    this.canvas.height = H;
    // A resized canvas drops its context state.
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.shadowBuf = surface(SHW, SHH);
    // Re-baked at the new size when next lit: only the mood on screen.
    for (const name of [...this.atmospheres.keys()]) this.dropAtmosphere(name);
  }

  setMood(mood: Mood) {
    this.mood = mood;
  }

  /**
   * A second mood laid over the first by `k` (0..1): the light changing
   * across a single map, the way La Bajada goes from puna gold to the
   * coast's salt-white on the way down. Null or 0 for none.
   */
  private moodB: { mood: Mood; k: number } | null = null;
  setMoodBlend(mood: Mood | null, k = 0) {
    this.moodB = mood && k > 0.01 ? { mood, k: Math.min(1, k) } : null;
  }

  /** Set by the world when the sky is actually open, whatever the mood. */
  setRaining(on: boolean) {
    this.raining = on;
  }

  /**
   * Force the ambient flier species for the current map, or null to let the
   * mood decide (gulls on coasts, pigeons in Delhi, songbirds inland).
   */
  setFlierKind(kind: 'gull' | 'songbird' | 'pigeon' | 'butterfly' | null) {
    this.flierKind = kind;
  }

  /**
   * Weight of the sun's cast shadows, 1 as the hour paints them. The ending's
   * low sun asks for more: long shadows are the whole of golden hour.
   */
  private shadowBoost = 1;
  setShadowBoost(k: number) {
    if (Math.abs(k - this.shadowBoost) < 0.01) return;
    this.shadowBoost = k;
    this.sunQ = -1;
    this.refreshSun();
  }

  /** 0 = full day, 1 = deep night; gates the fireflies. */
  setNight(k: number) {
    this.nightK = k;
    this.refreshSun();
  }

  /**
   * The sun crosses the sky. Morning throws shadows one way, noon pulls them
   * short, evening throws them the other, and then it sets. Between 0.60 and
   * 0.72 the last of the direct light leaves the world; after that the only
   * light with a direction is the one coming out of somebody's window, and a
   * night frame belongs entirely to its lamps.
   */
  setSun(dayT: number) {
    this.dayT = dayT;
    this.sunD = Math.max(0, Math.min(1, (dayT - 0.02) / 0.58));
    const k = Math.max(0, Math.min(1, (dayT - 0.6) / 0.12));
    this.sunUp = 1 - k * k * (3 - 2 * k); // smoothstep out, no kink at either end
    this.refreshSun();
  }

  /**
   * Everything the hour decides about light, worked out once when the clock
   * moves rather than once a frame: nothing below allocates, and no gradient
   * is built after boot.
   *
   * The throw is cot(altitude), not a ramp; that is what makes a low sun run
   * five times noon rather than one and a half, and it is the difference
   * between golden hour reading as a direction and reading as a filter. The
   * colour goes with it: high sun casts a near-neutral shadow, low sun casts a
   * cold one, because the only light left in it is the sky's.
   */
  private sunQ = -1;
  private refreshSun() {
    // The clock ticks every frame and the light barely moves: quantise, so the
    // one string this builds is built a few hundred times a day, not 60 times
    // a second. Nothing in the draw path allocates.
    const q =
      Math.round(this.sunD * 400) * 4096 +
      Math.round(this.sunUp * 63) * 64 +
      Math.round(this.nightK * 63);
    if (q === this.sunQ) return;
    this.sunQ = q;
    const d = this.sunD;
    const c = Math.cos(Math.PI * d);
    this.sunSkew = -c * 0.75;
    this.sunLen = 0.55 + Math.abs(c) * 0.9 + this.nightK * 0.3;

    const alt = Math.max(0.06, Math.sin(Math.PI * d));
    const ang = ((10 + alt * 68) * Math.PI) / 180;
    const len = Math.max(0.45, Math.min(2.6, 0.9 / Math.tan(ang)));
    // Away from the sun: swinging east to west across the day, always leaning
    // a little down-screen so the shadow lands on ground the player can read.
    this.castX = this.sunSkew * len * 1.05;
    this.castY = 0.2 * len + 0.1;

    const cool = Math.max(0, Math.min(1, 0.34 + (1 - alt) * 0.56));
    const mix = (warm: number, cold: number) => Math.round(warm + (cold - warm) * cool);
    const r = mix(56, 40);
    const g = mix(43, 42);
    const b = mix(28, 76);
    this.shadowRGB = `rgb(${r},${g},${b})`;
    // Long shadows are more penumbra than umbra; and once the sun is down
    // there is nothing left to throw one, so the whole pass goes out with it
    // rather than leaving grey wedges lying across the lamplight all night.
    this.shadowA =
      0.3 * (1 - Math.min(0.32, (len - 0.45) * 0.16)) * (1 - this.nightK * 0.62) * this.sunUp * this.shadowBoost;
  }

  /**
   * True when the sun's own pass is running: outdoors, with the sun still up.
   * When it is not, every sprite's little contact shadow goes back to being
   * the whole of its shadow, at the weight it carried before the pass existed.
   */
  private get sunPassOn(): boolean {
    return this.shadowA >= 0.02 && this.mood !== 'interior';
  }

  private contactA(lit: number, unlit: number): number {
    return this.sunPassOn ? lit : unlit;
  }

  /** The current map's fires, for warming the near side of whoever stands close. */
  setFires(cells: [number, number][]) {
    this.fires = cells;
  }

  /**
   * A kite let go from a hand, for a goodbye that releases one (Delhi's
   * roof: "It climbs over the domes... West over the roofs it goes, small,
   * then smaller"). `k` runs 0..1 along the whole flight: the climb on its
   * line to 0.4, then the line let out and the drift west, shrinking, gone
   * at 1. The story sets `goal` line by line and the kite eases toward it,
   * so it is never further on than the words, and never waits mid-air.
   */
  private loosed: { x: number; y: number; k: number; goal: number } | null = null;
  loseKite(wx: number, wy: number) {
    this.loosed = { x: wx, y: wy, k: 0, goal: 0 };
  }
  kiteGoal(goal: number) {
    if (this.loosed) this.loosed.goal = Math.max(this.loosed.goal, Math.min(1, goal));
  }
  endKite() {
    this.loosed = null;
  }
  get kiteFlight(): number | null {
    return this.loosed ? this.loosed.k : null;
  }

  /**
   * A moored vessel casting off in view: its prop has left the map, and its
   * art goes on drawing here, sliding away along the water, easing up to
   * speed and getting smaller, until it is a mark on the horizon and gone.
   */
  /**
   * A map's tall props changed at runtime (a vessel moored or gone): its
   * per-map caches of who casts what and what overhangs where are rebuilt
   * on the next frame, so a boat that has left leaves no shadow behind.
   */
  forgetProps(mapId: string) {
    this.casterCache.delete(mapId);
    this.overhangCache.delete(mapId);
    this.coverCache.delete(mapId);
    this.chimneyCache.delete(mapId);
    this.anchorCache.delete(mapId);
    this.potCache.delete(mapId);
  }

  /** The object-layer revision each map's caches were worked out against. */
  private propsRev = new Map<string, number>();

  /** Drop a map's prop caches if its objects changed since they were built:
   * a dressing adding a tall prop, a gate opening, a journal switched. */
  private freshProps(map: TileMap) {
    if (this.propsRev.get(map.id) === map.objectsRev) return;
    this.propsRev.set(map.id, map.objectsRev);
    this.forgetProps(map.id);
  }
  private castOffs: { kind: string; cx: number; cy: number; dir: number; t: number }[] = [];
  castOff(kind: string, cx: number, cy: number, away: 'left' | 'right') {
    this.castOffs.push({ kind, cx, cy, dir: away === 'left' ? -1 : 1, t: 0 });
  }
  private drawCastOffs(cam: Camera) {
    const ctx = this.ctx;
    for (const c of this.castOffs) {
      const k = Math.min(1, c.t / CAST_OFF_DUR);
      const go = k * k * (3 - 2 * k);
      const sc = 1 - 0.55 * go;
      const alpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      if (alpha <= 0.01) continue;
      const x = (c.cx * TILE + TILE / 2 - cam.x) * A + c.dir * go * 8 * TILE * A;
      const y = ((c.cy + 1) * TILE - cam.y) * A - go * 0.6 * TILE * A + Math.sin(this.time * 1.6) * 1.5;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.scale(sc, sc);
      this.tiles.drawTall(ctx, c.kind, -S / 2, -S, c.cx, c.cy);
      ctx.restore();
    }
  }

  /** Advance ambient animation. Called from the fixed-timestep update. */
  tick(dt: number) {
    this.time += dt;
    this.frameDt = dt;
    for (const c of this.castOffs) c.t += dt;
    this.castOffs = this.castOffs.filter((c) => c.t < CAST_OFF_DUR);
    if (this.loosed) {
      const f = this.loosed;
      const d = f.goal - f.k;
      if (d > 0) f.k += Math.min(d, dt * (0.05 + d * 0.45));
    }
    if (this.flock) {
      this.flock.t += dt;
      if (this.flock.t > this.flock.dur) this.flock = null;
    } else {
      this.flockWait -= dt;
      if (this.flockWait <= 0) this.trySpawnFlock();
    }
    for (const e of this.emotes) e.t += dt;
    this.emotes = this.emotes.filter((e) => e.t < EMOTE_DUR);
    if (this.thread) {
      const th = this.thread;
      th.t += dt;
      if (th.gone > 0) th.gone += dt;
      else if (th.t > th.run + THREAD_TIMING.rest || th.walked >= th.total - TILE * 0.75) th.gone = 1e-6;
      if (th.gone >= THREAD_TIMING.fade) this.thread = null;
    }
    for (const p of this.puffs) p.t += dt;
    this.puffs = this.puffs.filter((p) => p.t < PUFF_DUR);
    for (const p of this.party) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'sparkle') {
        p.vx *= 1 - dt * 3;
        p.vy *= 1 - dt * 3;
      } else {
        p.vy += 26 * dt; // low gravity: flutter, not fall
        p.x += Math.sin(p.t * 3 + p.spin * 5) * 14 * dt;
      }
    }
    this.party = this.party.filter((p) => p.t < p.life);
    for (const [a, t] of this.waves) {
      if (t - dt <= 0) this.waves.delete(a);
      else this.waves.set(a, t - dt);
    }
    for (const [a, t] of this.bounces) {
      if (t - dt <= 0) this.bounces.delete(a);
      else this.bounces.set(a, t - dt);
    }
    for (const [a, t] of this.nods) {
      if (t - dt <= 0) {
        this.nods.delete(a);
        this.answers.delete(a);
      } else this.nods.set(a, t - dt);
    }
    // The celebration two-hop: each landing kicks a little dust, then done.
    for (const [a, t] of this.hops) {
      const was = HOP_DUR - t;
      const now = was + dt;
      for (const land of HOP_LANDS) {
        if (was < land && now >= land) {
          const [px, py] = a.renderPos();
          this.puffs.push({ x: px + TILE / 2, y: py + TILE - 2, t: 0 });
        }
      }
      if (t - dt <= 0) this.hops.delete(a);
      else this.hops.set(a, t - dt);
    }
    // Reduce-motion is a body class; poll it about once a second, not per frame.
    this.rmPoll -= dt;
    if (this.rmPoll <= 0) {
      this.rmPoll = 1;
      this.reduceMotion =
        typeof document !== 'undefined' && document.body.classList.contains('reduce-motion');
    }
  }

  /** A raised-arm hello, played as dialogue opens. */
  wave(actor: Actor) {
    this.waves.set(actor, 0.9);
  }

  /** A bowl in both hands: held at the chest, or at the lips; null puts it down. */
  yesPose(actor: Actor, pose: YesPose | null) {
    if (pose) this.yesPoses.set(actor, pose);
    else this.yesPoses.delete(actor);
  }

  /** Sat on the floor where they stand (no seat): drawn cross-legged. */
  sitOnFloor(actor: Actor, on: boolean) {
    if (on) this.floorSitters.add(actor);
    else this.floorSitters.delete(actor);
  }

  /** Two deep nods toward the traveler: someone answering a yes, not a passing hello. */
  nod(actor: Actor) {
    this.nods.set(actor, 0.9);
    this.answers.add(actor);
    this.greetsAt.set(actor, this.time);
  }

  /** A happy little hop (petting, gifts, good news). */
  bounce(actor: Actor) {
    this.bounces.set(actor, 0.45);
  }

  /**
   * A joyful two-hop for a filled journal page: one real jump, one smaller
   * echo, dust on each landing. Delight at the scale of this world, which is
   * to say: small.
   */
  celebrateHop(actor: Actor) {
    if (this.reduceMotion) return;
    this.hops.set(actor, HOP_DUR);
  }

  /** Main hands over its met.* roster check so familiar villagers can nod. */
  setMet(check: (id: string) => boolean) {
    this.metCheck = check;
  }

  /** The actor currently mid-sentence, or null. */
  setSpeaker(actor: Actor | null) {
    this.speaker = actor;
  }

  /**
   * Who must stay visible through the props: the player, and whoever the
   * player is talking to. A tree's crown, a lamp's head or a gate's roof
   * that would paint over one of them thins to a veil (see propVeil).
   */
  setKept(actors: Actor[]) {
    this.kept = actors;
  }
  private kept: Actor[] = [];
  /** Eased render offsets per actor, chasing Actor.nudge. */
  private nudges = new Map<Actor, [number, number]>();
  /** Eased opacity per tall prop cell ("x,y"), 1 when nobody is behind it. */
  private veils = new Map<string, number>();
  /** The map the veils belong to; another map starts every prop solid. */
  private veilMap = '';
  private alphaCache = new Map<HTMLCanvasElement, Uint8ClampedArray | null>();

  /** Opaque enough at this pixel of a canvas to hide what is behind it? */
  private solidPixel(cvs: HTMLCanvasElement, px: number, py: number): boolean {
    let data = this.alphaCache.get(cvs);
    if (data === undefined) {
      try {
        data = cvs.getContext('2d')?.getImageData(0, 0, cvs.width, cvs.height).data ?? null;
      } catch {
        data = null;
      }
      this.alphaCache.set(cvs, data);
    }
    const x = Math.round(px);
    const y = Math.round(py);
    if (!data || x < 0 || y < 0 || x >= cvs.width || y >= cvs.height) return false;
    return (data[(y * cvs.width + x) * 4 + 3] ?? 0) > 140;
  }

  /**
   * How opaque to draw the tall prop at (cx, cy): eased toward a veil while
   * its painted pixels lie over a kept body that stands behind it (drawn
   * first), back to solid once nobody is. Sampled on the prop's own art at
   * points down the body's middle, so the empty corners of a tree's canvas
   * never count, only leaves and posts actually in front of a face or chest.
   */
  private propVeil(kind: string, cx: number, cy: number, positions: [number, number, boolean][]): number {
    const key = `${cx},${cy}`;
    let target = 1;
    const img = this.tiles.tallImage(kind, cx, cy);
    if (img) {
      // The art's origin in world units (logical pixels).
      const ox = cx * TILE - img.ox / A;
      const oy = cy * TILE - img.oy / A;
      const ow = img.cvs.width / A;
      const solid = (px: number, py: number, fx: number, fy: number) =>
        this.solidPixel(img.cvs, (px + fx - ox) * A, (py + fy - oy) * A);
      for (const [px, py, kept] of positions) {
        // Nowhere near this prop's art: the common case, cheaply.
        if (px + TILE < ox || px > ox + ow || py - TILE > cy * TILE + TILE || py + TILE < oy) continue;
        if (cy + 0.5 > py / TILE) {
          // Drawn after the body, nearer the eye. The player and whoever they
          // talk to are kept whole; anyone else keeps at least their face.
          let hits = 0;
          const n = kept ? VEIL_SAMPLES.length : HEAD_SAMPLES;
          for (let i = 0; i < n; i++) {
            const [fx, fy] = VEIL_SAMPLES[i]!;
            if (solid(px, py, fx, fy)) hits++;
          }
          if (hits >= 2) {
            target = PROP_VEIL;
            break;
          }
        } else if (Math.round(py / TILE) - 1 === cy && Math.abs(px - cx * TILE) < TILE / 2) {
          // Standing just in front of it: a lamp post or a pole rising from
          // behind the head reads as growing out of the hat. Narrow over the
          // head (a post, not a stall's roof or a wall behind them), it thins.
          const over = solid(px, py, 8, -17) && solid(px, py, 8, -12);
          const wide = solid(px, py, 1, -17) && solid(px, py, 15, -17);
          if (over && !wide) {
            // Further than a veil: what is left of a post above a hat still
            // reads as a feather in it.
            target = PROP_VEIL * 0.5;
            break;
          }
        }
      }
    }
    const cur = this.veils.get(key) ?? 1;
    const next = cur + (target - cur) * Math.min(1, this.frameDt * 10);
    if (target === 1 && next > 0.995) {
      this.veils.delete(key);
      return 1;
    }
    this.veils.set(key, next);
    return next;
  }

  /**
   * Is this prop one cell of a block of the same kind (a container bay, a
   * hedge, a row of stalls)? Thinning one cell of a block leaves a pale
   * hole in it, a square of deck showing through a stack of containers,
   * so blocks are never veiled; what stands behind one is simply behind it.
   */
  private blockRun(map: TileMap, kind: string, cx: number, cy: number): boolean {
    return (
      map.object(cx - 1, cy)?.t === kind || map.object(cx + 1, cy)?.t === kind ||
      map.object(cx, cy - 1)?.t === kind || map.object(cx, cy + 1)?.t === kind
    );
  }

  /** World tile that would respond to the action button, or null. */
  setHint(cell: [number, number] | null) {
    this.hint = cell;
  }

  /** Cells holding something that glints until it is found (the dig's mounds). */
  setGlints(cells: [number, number][]) {
    this.glints = cells;
  }
  private glints: [number, number][] = [];

  /**
   * A world-space layer over the figures, for small moments a module owns
   * (the dig's papa, the ring round a mound underfoot). It is handed the
   * frame's context, a world-to-device mapping, and the art scale.
   */
  setOverlay(fn: WorldOverlay | null) {
    this.overlay = fn;
  }
  private overlay: WorldOverlay | null = null;

  /** Pop a little thought bubble over someone's head. */
  emote(actor: Actor, kind: '!' | '♥' | '♪' | '?') {
    this.emotes = this.emotes.filter((e) => e.actor !== actor);
    this.emotes.push({ actor, kind, t: 0 });
  }

  /**
   * Cozy celebration burst at a world position. Sparkles: a small ring, no
   * gravity, half a second. Petals: a slow flutter with sine drift, seconds.
   * Per the cookbook: overshoot small, gravity low, nothing startles.
   */
  burst(wx: number, wy: number, kind: 'sparkle' | 'petal', hues: string[] = ['#f2e6d0']) {
    const n = kind === 'sparkle' ? 10 : 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const sp = kind === 'sparkle' ? 26 + Math.random() * 18 : 8 + Math.random() * 16;
      this.party.push({
        x: wx,
        y: wy,
        vx: Math.cos(a) * sp,
        vy: kind === 'sparkle' ? Math.sin(a) * sp : -14 - Math.random() * 18,
        t: 0,
        life: kind === 'sparkle' ? 0.55 : 1.8 + Math.random() * 1.2,
        kind,
        hue: hues[i % hues.length] ?? '#f2e6d0',
        spin: (Math.random() - 0.5) * 3,
      });
    }
  }

  /** Kick up dust at a tile a foot just left. */
  puffAt(cx: number, cy: number) {
    this.puffs.push({ x: cx * TILE + TILE / 2, y: cy * TILE + TILE - 2, t: 0 });
  }

  /**
   * Lay Nani's red thread along a walk path. `tiles` is the whole route in
   * tile coords, the player's own tile first; `loopTile` is where the loose
   * end-loop rests when the path reaches its target (null when the thread
   * runs out before arriving). The wavy polyline is baked here, once, so the
   * per-frame cost is a handful of line segments.
   */
  showThread(tiles: [number, number][], loopTile: [number, number] | null, instant = false) {
    if (tiles.length === 0) return;
    const ctr = tiles.map(
      ([tx, ty]) => [tx * TILE + TILE / 2, ty * TILE + TILE / 2 + 3] as [number, number],
    );
    // Two soft sines push each sample sideways: yarn that fell where it fell,
    // never a ruler line. Amplitudes are world px (about 3 screen px peak).
    const ph1 = Math.random() * Math.PI * 2;
    const ph2 = Math.random() * Math.PI * 2;
    const pts: [number, number][] = [];
    let dist = 0;
    if (ctr.length === 1) pts.push(ctr[0]!);
    for (let i = 0; i < ctr.length - 1; i++) {
      const [ax, ay] = ctr[i]!;
      const [bx, by] = ctr[i + 1]!;
      const segLen = Math.hypot(bx - ax, by - ay) || 1;
      const nx = -(by - ay) / segLen;
      const ny = (bx - ax) / segLen;
      const steps = Math.max(1, Math.round(segLen / 3));
      for (let s = i === 0 ? 0 : 1; s <= steps; s++) {
        const k = s / steps;
        const d = dist + segLen * k;
        const wob = Math.sin(d * 0.85 + ph1) * 0.5 + Math.sin(d * 2.2 + ph2) * 0.28;
        pts.push([ax + (bx - ax) * k + nx * wob, ay + (by - ay) * k + ny * wob]);
      }
      dist += segLen;
    }
    const cum: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
    }
    const total = cum[cum.length - 1] ?? 0;
    this.thread = {
      pts,
      cum,
      total,
      loop: loopTile ? [loopTile[0] * TILE + TILE / 2, loopTile[1] * TILE + TILE / 2 + 3] : null,
      // Laid again for a person who moved: the yarn is simply there.
      t: instant ? threadRunTime(total) : 0,
      run: threadRunTime(total),
      walked: 0,
      strayT: 0,
      gone: 0,
    };
  }

  /**
   * Where the player's feet are (world px, the sprite's top-left), once a
   * frame: the yarn behind them fades, and a player who wanders well off it
   * for a moment is taken to have stopped following.
   */
  followThread(wx: number, wy: number, dt: number) {
    const th = this.thread;
    if (!th || th.gone > 0) return;
    const fx = wx + TILE / 2;
    const fy = wy + TILE / 2 + 3;
    // Nearest point at or a little behind the progress so far: forward only
    // in effect, so a path that doubles back never skips its middle.
    let best = Infinity;
    let at = th.walked;
    const laid = th.total * Math.min(1, th.t / (th.run || 1));
    for (let i = 0; i < th.pts.length; i++) {
      const c = th.cum[i]!;
      if (c < th.walked - TILE * 2 || c > laid) continue;
      const p = th.pts[i]!;
      const d = Math.hypot(p[0] - fx, p[1] - fy);
      if (d < best) {
        best = d;
        at = c;
      }
    }
    if (best < TILE * 0.9) th.walked = Math.max(th.walked, at);
    th.strayT = best > THREAD_TIMING.stray ? th.strayT + dt : 0;
    if (th.strayT > THREAD_TIMING.strayHold) th.gone = 1e-6;
  }

  /** How far along its yarn the player has walked, 0..1 (dev bridge). */
  get threadWalked(): number {
    return this.thread ? this.thread.walked / (this.thread.total || 1) : 0;
  }

  /**
   * Floor cells whose middle is painted over by a tall prop standing below
   * them: the cell above a lamp holds the lamp's head, the cell above a tree
   * its canopy. Yarn laid there reads as running through the lamp. The red
   * thread routes around these when it can. Read off the art's own pixels
   * where the thread would lie, so a thin lamp only claims its own column
   * and a tree's air beside the canopy stays floor. Worked out once per map.
   */
  overhung(map: TileMap): Uint8Array {
    this.freshProps(map);
    const hit = this.overhangCache.get(map.id);
    if (hit) return hit;
    const out = new Uint8Array(map.w * map.h);
    const pixels = new Map<HTMLCanvasElement, Uint8ClampedArray | null>();
    const alphaAt = (cvs: HTMLCanvasElement, px: number, py: number): number => {
      let data = pixels.get(cvs);
      if (data === undefined) {
        try {
          data = cvs.getContext('2d')?.getImageData(0, 0, cvs.width, cvs.height).data ?? null;
        } catch {
          data = null;
        }
        pixels.set(cvs, data);
      }
      if (!data) return 0;
      const x = Math.round(px);
      const y = Math.round(py);
      if (x < 0 || y < 0 || x >= cvs.width || y >= cvs.height) return 0;
      return data[(y * cvs.width + x) * 4 + 3] ?? 0;
    };
    for (let cy = 0; cy < map.h; cy++) {
      for (let cx = 0; cx < map.w; cx++) {
        const o = map.object(cx, cy);
        if (!o?.tall || o.solid !== true || o.t === 'blocked') continue;
        const img = this.tiles.tallImage(o.t, cx, cy);
        if (!img) continue;
        const rows = Math.ceil(img.oy / S);
        const left = Math.ceil(img.ox / S);
        const right = Math.ceil((img.cvs.width - img.ox - S) / S);
        for (let dy = 1; dy <= rows; dy++) {
          for (let dx = -left; dx <= right; dx++) {
            const x = cx + dx;
            const y = cy - dy;
            if (!map.inBounds(x, y) || map.solid(x, y)) continue;
            // Where the yarn would lie in this cell, in the art's own pixels:
            // the art's origin sits at (cx*S - ox, cy*S - oy) in cell space.
            const ax = (x - cx) * S + img.ox + S / 2;
            const ay = (y - cy) * S + img.oy + S / 2 + 3 * A;
            let covered = false;
            for (const sx of [-4, 0, 4]) {
              if (alphaAt(img.cvs, ax + sx * A, ay) > 140) covered = true;
            }
            if (covered) out[y * map.w + x] = 1;
          }
        }
      }
    }
    this.overhangCache.set(map.id, out);
    return out;
  }
  private overhangCache = new Map<string, Uint8Array>();

  /**
   * Would a body standing on (x, y) be drawn under a prop's painted pixels,
   * or with its head inside a wall or a prop (see stand.ts bodyCovered)?
   * Read off the art itself, once per cell per map.
   */
  /** Is this kind a building (a house's facade, drawn from its anchor up)? */
  isBuildingKind(kind: string): boolean {
    return this.tiles.isBuilding(kind);
  }

  coversBody(map: TileMap, x: number, y: number): boolean {
    this.freshProps(map);
    let memo = this.coverCache.get(map.id);
    if (!memo) {
      memo = new Uint8Array(map.w * map.h);
      this.coverCache.set(map.id, memo);
    }
    const i = y * map.w + x;
    if (!map.inBounds(x, y)) return true;
    if (memo[i]) return memo[i] === 2;
    const art = (kind: string, cx: number, cy: number) => {
      const img = this.tiles.tallImage(kind, cx, cy);
      return img ? { w: img.cvs.width, h: img.cvs.height, ox: img.ox, oy: img.oy } : null;
    };
    const pixel = (kind: string, cx: number, cy: number, ax: number, ay: number) => {
      const img = this.tiles.tallImage(kind, cx, cy);
      return !!img && this.solidPixel(img.cvs, ax, ay);
    };
    const hit = bodyCovered(map, x, y, art, (k) => this.tiles.isBuilding(k), pixel);
    memo[i] = hit ? 2 : 1;
    return hit;
  }
  private coverCache = new Map<string, Uint8Array>();

  /** The laid yarn's length in world px (0 when none is out). */
  get threadLength(): number {
    return this.thread?.total ?? 0;
  }

  /** True while the thread is still out of the band. */
  get threadOut(): boolean {
    return this.thread !== null;
  }

  /** Wind the thread back in early (a door swallows it, the map changes). */
  clearThread() {
    this.thread = null;
  }

  /** The thread on the ground: under every actor, above the ground's wear. */
  private drawThread(cam: Camera) {
    const th = this.thread;
    if (!th) return;
    const ctx = this.ctx;
    const calm = this.reduceMotion;
    const alpha = th.gone > 0 ? Math.max(0, 1 - th.gone / THREAD_TIMING.fade) : 1;
    if (alpha <= 0) return;
    // Calm mode: the whole stitch at once, no needle, no running.
    const k = calm ? 1 : Math.min(1, th.t / (th.run || 1));
    const drawn = th.total * (1 - (1 - k) ** 2);
    // Behind the player's heels it fades over a tile and a half.
    const tail = Math.max(0, th.walked - TILE * 0.5);
    const FADE_LEN = TILE * 1.5;
    const pts = th.pts;
    const at = (d: number): [number, number] => {
      let i = 1;
      while (i < pts.length - 1 && th.cum[i]! < d) i++;
      const a = pts[i - 1]!;
      const b = pts[i] ?? a;
      const span = th.cum[i]! - th.cum[i - 1]! || 1;
      const f = Math.max(0, Math.min(1, (d - th.cum[i - 1]!) / span));
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    };
    // Only what the camera can see is stroked: a whole village's yarn is
    // hundreds of points, and most of them are off the frame.
    const viewL = cam.x - TILE;
    const viewT = cam.y - TILE;
    const viewR = cam.x + VIEW_W + TILE;
    const viewB = cam.y + VIEW_H + TILE;
    const seen = (p: [number, number]) => p[0] > viewL && p[0] < viewR && p[1] > viewT && p[1] < viewB;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (calm) ctx.setLineDash([7, 6]);
    /** One stroke from `d0` to `d1` along the yarn. */
    const run = (d0: number, d1: number, color: string, width: number, dy: number, a: number) => {
      if (d1 - d0 < 0.5) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = Math.min(1, a * alpha);
      ctx.beginPath();
      let pen = false;
      const put = (p: [number, number]) => {
        const x = (p[0] - cam.x) * A;
        const y = (p[1] - cam.y) * A + dy;
        if (!pen) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        pen = true;
      };
      put(at(d0));
      for (let i = 0; i < pts.length; i++) {
        const c = th.cum[i]!;
        if (c <= d0 || c >= d1) continue;
        if (!seen(pts[i]!) && !seen(pts[Math.max(0, i - 1)]!) && !seen(pts[Math.min(pts.length - 1, i + 1)]!)) {
          if (pen) ctx.stroke();
          ctx.beginPath();
          pen = false;
          continue;
        }
        put(pts[i]!);
      }
      put(at(d1));
      ctx.stroke();
    };
    const layer = (d0: number, d1: number, a: number) => {
      // Ground shadow, terracotta body, then the light catching the twist.
      run(d0, d1, 'rgba(46,26,15,0.55)', 4.2, 1.6, 0.4 * a);
      run(d0, d1, '#c1512f', 2.6, 0, 0.92 * a);
      run(d0, d1, 'rgba(235,148,102,0.8)', 1.1, -0.9, 0.85 * a);
    };
    const solidFrom = Math.min(drawn, tail + FADE_LEN);
    // The fading tail behind the heels, in three soft steps.
    if (th.walked > 0 && solidFrom > tail) {
      const step = (solidFrom - tail) / 3;
      for (let s = 0; s < 3; s++) layer(tail + step * s, tail + step * (s + 1) + 0.6, (s + 1) / 4);
    }
    layer(th.walked > 0 ? solidFrom : 0, drawn, 1);
    // The needle, while it is still running ahead: a bright sliver along
    // the yarn's last heading, its eye trailing the thread.
    if (!calm && drawn < th.total - 0.01) {
      const tip = at(drawn);
      const back = at(Math.max(0, drawn - 6));
      const ang = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
      const x = (tip[0] - cam.x) * A;
      const y = (tip[1] - cam.y) * A;
      ctx.setLineDash([]);
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(x, y - 2);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(46,26,15,0.45)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-9, 2.2);
      ctx.lineTo(3, 2.2);
      ctx.stroke();
      ctx.strokeStyle = '#e9e4da';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
      ctx.strokeStyle = '#8f8a80';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(-7, 0, 1.6, 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // The target: the thread ends in a tiny loose loop at its tile.
    if (th.loop && drawn >= th.total - 0.01) {
      const lx = (th.loop[0] - cam.x) * A;
      const ly = (th.loop[1] - cam.y) * A;
      const ring = (color: string, width: number, dy: number, a: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.globalAlpha = Math.min(1, a * alpha);
        ctx.beginPath();
        ctx.arc(lx, ly + dy, 6.5, 0.7, 6.1);
        ctx.stroke();
      };
      ring('rgba(46,26,15,0.55)', 4.2, 1.6, 0.4);
      ring('#c1512f', 2.6, 0, 0.92);
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /**
   * Every so often something crosses the sky: gulls on the coast, pigeons in
   * Delhi, songbirds inland, butterflies low over daytime grass. Spawning is
   * deterministic-ish (hashed off a running sequence number); drawing is a
   * handful of baked frames, so a flock costs six drawImages.
   */
  private trySpawnFlock() {
    const seq = this.flockSeq++;
    const h = (salt: number) => cellHash(seq, 0, salt);
    const wait = (this.flierEvery ?? 20 + h(97) * 30);
    this.flockWait = Math.min(wait, 10); // retry soon if conditions refuse below
    if (typeof document !== 'undefined' && document.body.classList.contains('reduce-motion')) return;
    if (NO_FLIER_MOODS.has(this.mood)) return;
    if (this.nightK > 0.55) return; // deep night skies stay still

    let kind: FlierKind = PIGEON_MOODS.has(this.mood)
      ? 'pigeon'
      : GULL_MOODS.has(this.mood)
        ? 'gull'
        : this.nightK < 0.15 && h(11) < 0.4
          ? 'butterfly'
          : 'songbird';
    if (this.flierKind) kind = this.flierKind;

    const butterfly = kind === 'butterfly';
    const n = butterfly ? 2 + Math.floor(h(17) * 2) : 3 + Math.floor(h(17) * 4);
    const sign: 1 | -1 = h(19) < 0.5 ? 1 : -1;
    const birds: Flock['birds'] = [];
    for (let i = 0; i < n; i++) {
      birds.push({
        // A loose trailing vee: each bird hangs back and steps outward.
        ox: -sign * i * (butterfly ? 60 + h(29 + i) * 50 : 30 + h(29 + i) * 26),
        oy: (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (butterfly ? 26 : 15) + (h(41 + i) - 0.5) * 12,
        ph: h(53 + i) * Math.PI * 2,
        sc: 0.82 + h(67 + i) * 0.3,
      });
    }
    this.flock = {
      kind,
      t: 0,
      dur: butterfly ? 17 : kind === 'gull' ? 10.5 : kind === 'pigeon' ? 8.5 : 7.5,
      sign,
      y0: butterfly ? H * (0.5 + h(23) * 0.34) : H * (0.09 + h(23) * 0.3),
      birds,
    };
    this.flockWait = wait;
  }

  /** The current flock, drawn in the sky layer: above world, under the vignette. */
  private drawFliers() {
    const f = this.flock;
    if (!f) return;
    const ctx = this.ctx;
    const frames = this.flierFrames[f.kind];
    if (!frames.length) return;
    const M = 160;
    const head = -M + (f.t / f.dur) * (W + 2 * M);
    const xBase = f.sign > 0 ? head : W - head;
    const fade = Math.min(1, f.t / 0.8, (f.dur - f.t) / 0.8);
    const butterfly = f.kind === 'butterfly';
    const flapHz = f.kind === 'gull' ? 3.4 : f.kind === 'pigeon' ? 6.2 : butterfly ? 0 : 7.6;
    for (const b of f.birds) {
      let x = xBase + b.ox;
      let y = f.y0 + b.oy + Math.sin(this.time * 1.3 + b.ph) * (butterfly ? 10 : 5);
      let idx: number;
      if (butterfly) {
        // Butterflies do not travel so much as get carried.
        x += Math.sin(this.time * 0.7 + b.ph) * 26;
        y += Math.sin(this.time * 1.9 + b.ph * 2) * 14;
        idx = [0, 1, 2, 1][Math.floor(this.time * 8 + b.ph * 4) % 4] ?? 0;
      } else {
        // Flap with a glide in it: hold the upstroke, snap through the middle.
        const s = Math.sin(this.time * flapHz + b.ph * 6);
        idx = s > 0.35 ? 0 : s < -0.35 ? 2 : 1;
      }
      const img = frames[idx];
      if (!img) continue;
      if (x < -M || x > W + M) continue;
      const w = img.width * b.sc;
      const hh = img.height * b.sc;
      // A faint shadow trailing below is what says "in the air, not on the
      // ground"; butterflies fly low, so theirs sits close.
      const drop = butterfly ? 16 : 46;
      ctx.globalAlpha = fade * (butterfly ? 0.1 : 0.08);
      ctx.drawImage(this.shadowBlob, x - w * 0.3 + 5, y + drop, w * 0.6, w * 0.22);
      ctx.save();
      ctx.globalAlpha = fade * (butterfly ? 0.95 : 0.9);
      ctx.translate(x, y);
      if (f.sign < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, -hh / 2, w, hh);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawWorld(map: TileMap, cam: Camera, sprites: Sprite[]) {
    const ctx = this.ctx;
    // Which room we are in decides what its walls are made of. One lookup a
    // frame, and only when the map actually changed.
    this.tiles.setMap(map.id);
    if (map.id !== this.veilMap) {
      this.veilMap = map.id;
      this.veils.clear();
    }
    const kindAt = (x: number, y: number) => (map.inBounds(x, y) ? map.ground(x, y).t : 'scree');
    this.warmSeams(map, kindAt);

    // Cull margins, and which side each one is actually for. A building is
    // drawn from its anchor cell UPWARD and a quarter tile left: its art is
    // 5.5 tiles wide and about 5 tall, so the anchor can sit far below and far
    // left of the view while the roof is still on screen. The old margins
    // padded 5 tiles ABOVE, where tall art never reaches, and only 1 below and
    // 3 left, where it always does, so houses blinked out as you walked away
    // from them and blinked back as you returned.
    const x0 = Math.floor(cam.x / TILE) - CULL.left;
    const y0 = Math.floor(cam.y / TILE) - CULL.top;
    const x1 = Math.ceil((cam.x + VIEW_W) / TILE) + CULL.right;
    const y1 = Math.ceil((cam.y + VIEW_H) / TILE) + CULL.bottom;

    type TallEntry = { cx: number; cy: number; kind: string };
    const tall: TallEntry[] = [];

    // The fields depend only on the map's ground and objects, so they are
    // worked out over the whole map (plus a ring of off-map solid) once per
    // object revision. Built from the cull window instead, cells near its
    // edge could not see walls or water just past it, and wear patches up to
    // five tiles wide changed colour and strength as the window slid.
    const fieldKey = `${map.id}:${map.objectsRev}`;
    if (fieldKey !== this.fieldKey) {
      this.fieldKey = fieldKey;
      this.buildFields(map, -1, -1, map.w, map.h);
    }

    // Where everybody is, worked out once. Two passes want it now: the sun
    // lays their shadows down with the buildings' before the ground is
    // finished, then the depth sort draws them, and `renderPos` hands back a
    // fresh pair every time it is asked.
    const need = sprites.length * 2;
    if (this.spriteXY.length < need) this.spriteXY = new Float64Array(need + 32);
    for (let i = 0; i < sprites.length; i++) {
      const a = sprites[i]!.actor;
      const [px, py] = a.renderPos();
      // The lean-apart of two speakers with no room to step aside: eased,
      // never snapped, and gone again the same way.
      let n = this.nudges.get(a);
      if (n || a.nudge[0] !== 0 || a.nudge[1] !== 0) {
        n ??= [0, 0];
        const k = Math.min(1, this.frameDt * 9);
        n[0] += (a.nudge[0] - n[0]) * k;
        n[1] += (a.nudge[1] - n[1]) * k;
        if (a.nudge[0] === 0 && a.nudge[1] === 0 && Math.abs(n[0]) + Math.abs(n[1]) < 0.05) this.nudges.delete(a);
        else this.nudges.set(a, n);
      }
      this.spriteXY[i * 2] = px + (n?.[0] ?? 0);
      this.spriteXY[i * 2 + 1] = py + (n?.[1] ?? 0);
    }

    // Pass 1a: seamless ground, then the seams between materials broken.
    // The whole pass is static per map, so it normally comes in as baked
    // chunk blits (see bakeGroundChunk, which mirrors the loop below); the
    // per-cell path remains for ?nobake A/B parity checks.
    if (this.groundCacheOn) {
      this.drawBakedGround(map, cam, x0, y0, x1, y1, kindAt);
    } else {
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const sx = (cx * TILE - cam.x) * A;
        const sy = (cy * TILE - cam.y) * A;
        const kind = kindAt(cx, cy);
        const group = WATERY.has(kind) ? WATERY : PATHY.has(kind) ? PATHY : null;
        const conn = group
          ? (dx: number, dy: number) => group.has(kindAt(cx + dx, cy + dy))
          : NEVER;
        this.tiles.drawGround(ctx, kind, sx, sy, cx, cy, conn, this.time);

        // Where two materials meet, each reaches into the other, and the two
        // sides agree on the mix everywhere (see featherCell).
        this.featherCell(ctx, cx, cy, kind, sx, sy, kindAt);
      }
    }
    }

    // Pass 1b: large soft tonal patches spanning many tiles, so the land
    // breathes without any per-tile seams, and under them the record of use.
    this.groundTint(map, cam, x0, y0, x1, y1);
    this.groundWear(map, cam, x0, y0, x1, y1);

    // Pass 1b2: the water is alive. Sun glints ride the swell by day; the
    // foam breathing along the shoreline went down with the baked ground.
    this.drawWaterLife(map, cam, x0, y0, x1, y1, kindAt);

    // Pass 1b3: ground life, clustered. A uniform probability makes static,
    // and static is invisible; growth gathers at wall bases, in the joints of
    // a seam and along a tide line, and the middle of a thoroughfare stays
    // bare because feet keep it bare.
    ctx.globalAlpha = 1 - this.nightK * 0.6;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (!map.inBounds(cx, cy) || map.object(cx, cy)) continue;
        const family = LIFE_FAMILY[this.tiles.artName(kindAt(cx, cy))];
        if (!family) continue;
        const fk = this.fi(cx, cy);
        if (fk < 0) continue;
        const ds = this.dSolid[fk]!;
        if (ds === 0) continue;
        const dw = this.dWater[fk]!;
        let dens = LIFE_DENSITY[family] ?? 0;
        dens *= ds === 1 ? 2.8 : ds === 2 ? 1.3 : ds === 3 ? 0.55 : 0.16;
        if (this.fSeam[fk]) dens *= 2.0;
        if (dw <= 1) dens *= family === 'sand' ? 3.0 : 1.5;
        else if (dw === 2) dens *= 1.3;
        if (cellHash(cx, cy, 131) >= dens) continue;
        const stamps = this.groundLife.get(family);
        if (!stamps?.length) continue;
        const pick = stamps[Math.floor(cellHash(cx, cy, 137) * stamps.length)];
        if (!pick) continue;
        const jx = (cellHash(cx, cy, 139) - 0.5) * 14;
        const jy = (cellHash(cx, cy, 149) - 0.5) * 10;
        ctx.drawImage(pick, (cx * TILE - cam.x) * A + jx, (cy * TILE - cam.y) * A + jy);
      }
    }
    ctx.globalAlpha = 1;

    // Pass 1b3b: and a ceiling on the ones that blow out.
    this.capGround();

    // Pass 1b4: and then the sun lays every standing thing across all of it,
    // the people included.
    this.drawCastShadows(map, cam, x0, y0, x1, y1, sprites);

    // Pass 1c: contact shade and walkable decor.
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const sx = (cx * TILE - cam.x) * A;
        const sy = (cy * TILE - cam.y) * A;
        if (!map.inBounds(cx, cy)) continue;

        const self = map.object(cx, cy);
        if (!self?.solid) {
          // Anything wall-like above shades the foot of its own near side.
          // Only walls and buildings: a tile-wide band under a lone cactus or
          // haystack is a square stain on the ground, and freestanding props
          // already lie on their own soft cast shadows. A run's open ends
          // fade out instead of stopping at the tile edge.
          const ab = this.wallRun(map, cx, cy - 1);
          if (ab >= 0) ctx.drawImage(this.wallShadeStrip[ab]!, sx, sy);
          // And the ground running into its far side goes dark before it gets
          // there. This is the whole depth cue for a roof that reaches the row
          // below you: without it the ridge lands at your feet and you read as
          // standing on the thatch.
          const be = this.wallRun(map, cx, cy + 1);
          if (be >= 0) ctx.drawImage(this.northContact[be]!, sx, sy + S - 26);
        }

        const obj = self;
        if (!obj) continue;
        if (obj.t === 'blocked') continue;
        if (!obj.tall) this.tiles.drawFlat(ctx, obj.t, sx, sy, cx, cy, this.time);
        else if (!this.doorInFacade(map, obj.t, cx, cy)) tall.push({ cx, cy, kind: obj.t });
      }
    }

    // Pass 1d: Nani's red thread lies on the ground, so it goes down with
    // the ground: above wear and decor, under every actor and tall thing.
    this.drawThread(cam);

    // Pass 2: actors and tall objects, interleaved by depth.
    type Layer = { sort: number; draw: () => void };
    const layers: Layer[] = [];

    // Fires into screen space once per frame for the warm-side pass.
    this.fireScreen = this.fires.map(([fx, fy]) => [
      (fx * TILE + TILE / 2 - cam.x) * A,
      (fy * TILE + TILE / 2 - cam.y) * A,
    ]);

    const watery = (k: string) => k === 'sea' || k === 'water';
    // Note where the player stands (screen space) so idle NPCs can notice.
    let pi = sprites.findIndex((s) => s.isPlayer);
    if (pi < 0 && sprites.length) pi = 0;
    if (pi >= 0) {
      this.playerSX = (this.spriteXY[pi * 2]! - cam.x) * A;
      this.playerSY = (this.spriteXY[pi * 2 + 1]! - cam.y) * A;
      this.playerDir = sprites[pi]!.actor.dir;
    }
    sprites.forEach((s, i) => {
      const px = this.spriteXY[i * 2]!;
      const py = this.spriteXY[i * 2 + 1]!;
      const bx = Math.round(px / TILE);
      const by = Math.round(py / TILE);
      // Standing at the water's edge, you are in the water too, upside down.
      const reflect = watery(kindAt(bx, by + 1))
        ? { x: (bx * TILE - cam.x) * A - S * 0.5, y: ((by + 1) * TILE - cam.y) * A, w: S * 2, h: S * 1.5 }
        : null;
      layers.push({
        sort: py / TILE,
        draw: () => this.drawSprite(s, (px - cam.x) * A, (py - cam.y) * A, i, reflect),
      });
    });
    // A room's back wall is one tile of face and its people are two tiles
    // tall, so anyone standing against it had their head over the top of
    // the room, poking into the dark (Rosa's chichería, the corner by the
    // charango). Rooms get the wall they need: the back wall's face carries
    // on one more course above the top row, behind everything.
    if (this.mood === 'interior' && y0 <= 0) {
      const wall = map.object(0, 0)?.t;
      if (wall && RUN_WALLS.has(wall)) {
        layers.push({
          sort: -1,
          draw: () => {
            for (let cx = Math.max(0, x0); cx <= Math.min(map.w - 1, x1); cx++) {
              if (!map.object(cx, 0)?.solid) continue;
              const tx = (cx * TILE - cam.x) * A;
              const ty = (-TILE - cam.y) * A;
              this.tiles.drawTall(ctx, wall, tx, ty, cx, -1);
            }
          },
        });
      }
    }
    // Where the people stand this frame, for the props' veils. A creature
    // knee-high (the dog, a mound) never needs one.
    const bodyAt: [number, number, boolean][] = [];
    sprites.forEach((s, i) => {
      if (s.rig === 'animal') return;
      bodyAt.push([this.spriteXY[i * 2]!, this.spriteXY[i * 2 + 1]!, this.kept.includes(s.actor)]);
    });
    for (const t of tall) {
      const veil =
        bodyAt.length && !this.tiles.isBuilding(t.kind) && !RUN_WALLS.has(t.kind) && !this.blockRun(map, t.kind, t.cx, t.cy)
          ? this.propVeil(t.kind, t.cx, t.cy, bodyAt)
          : 1;
      layers.push({
        sort: t.cy + 0.5,
        draw: () => {
          if (veil < 1) {
            ctx.save();
            ctx.globalAlpha = veil;
          }
          const tx = (t.cx * TILE - cam.x) * A;
          const ty = (t.cy * TILE - cam.y) * A;
          // The sun's own throw is laid down by drawCastShadows; what is left
          // for each sprite here is the contact darkness at its own feet.
          // Where that pass does not run, indoors and after the sun is down,
          // this pool is the whole shadow again, at its old weight, because a
          // teahouse floor with nothing on it is flatter than one with.
          if (t.kind === 'tree' || t.kind === 'palm') {
            this.castShadow(tx + S / 2, ty + S - 8, 44, this.contactA(0.13, 0.2));
            this.drawDapple(tx + S / 2, ty + S - 8, t.cx, t.cy);
          } else if (this.tiles.isBuilding(t.kind)) {
            this.castShadow(tx + S * 2.2, ty + S - 4, 108, this.contactA(0.1, 0.16));
            // A house sprite is four tiles of art on a five-tile footprint, so
            // the row above it is solid with nothing painted on it and reads
            // as open street. Where the map agrees that row is solid, give it
            // the building's own roof; where it does not, leave the ground be.
            if (this.footprintCapped(map, t.kind, t.cx, t.cy)) {
              this.tiles.drawBuildingCap(ctx, t.kind, tx, ty, t.cx, t.cy);
            }
          } else if (this.tiles.castsSun(t.kind)) {
            this.castShadow(tx + S / 2, ty + S - 6, 30, this.contactA(0.12, 0.18));
          }
          if (!this.tiles.isBuilding(t.kind) && watery(kindAt(t.cx, t.cy + 1))) {
            this.reflectTall(t.kind, tx, ty, t.cx, t.cy, cam);
          }
          if (RUN_WALLS.has(t.kind) && map.object(t.cx, t.cy + 1)?.t === t.kind) {
            // A wall seen along its length: a room's side wall, a stone
            // ridge running north-south (see drawWallRun).
            const open = (dx: number, dy: number) =>
              map.inBounds(t.cx + dx, t.cy + dy) && map.object(t.cx + dx, t.cy + dy)?.t !== t.kind;
            this.tiles.drawWallRun(ctx, t.kind, tx, ty, t.cx, t.cy, {
              left: open(-1, 0),
              right: open(1, 0),
              top: open(0, -1),
            });
          } else {
            if (veil < 1) ctx.globalAlpha = veil;
            this.tiles.drawTall(ctx, t.kind, tx, ty, t.cx, t.cy);
          }
          if (veil < 1) ctx.restore();
        },
      });
    }
    layers.sort((a, b) => a.sort - b.sort);
    for (const l of layers) l.draw();

    // "Promising mounds, glinting": a small star of light catches on each in
    // turn, never all at once, so the eye is led from one to the next.
    for (let i = 0; i < this.glints.length; i++) {
      const [gx, gy] = this.glints[i]!;
      const phase = (this.time * 0.55 + i * 0.37) % 1;
      // A quick catch of light, then a long rest.
      const k = phase < 0.22 ? Math.sin((phase / 0.22) * Math.PI) : 0;
      const x = (gx * TILE + TILE / 2 + 3 - cam.x) * A;
      const y = (gy * TILE + TILE * 0.62 - cam.y) * A;
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.75 * k;
      ctx.fillStyle = 'rgba(255,246,214,0.35)';
      ctx.beginPath();
      ctx.arc(x, y, 3 + 6 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8e2';
      const arm = 4 + 12 * k;
      ctx.beginPath();
      ctx.moveTo(x, y - arm); ctx.lineTo(x + 1.6, y); ctx.lineTo(x, y + arm); ctx.lineTo(x - 1.6, y); ctx.closePath();
      ctx.moveTo(x - arm, y); ctx.lineTo(x, y + 1.6); ctx.lineTo(x + arm, y); ctx.lineTo(x, y - 1.6); ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // The quiet cursor of curiosity: a breathing dot over what would answer.
    if (this.hint) {
      const [hx, hy] = this.hint;
      const x = (hx * TILE + TILE / 2 - cam.x) * A;
      const y = (hy * TILE - cam.y) * A - 10;
      const pulse = 0.5 + Math.sin(this.time * 3.2) * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.4 + pulse * 0.3;
      ctx.fillStyle = '#f2e6d0';
      ctx.strokeStyle = 'rgba(38,26,16,0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y - pulse * 3, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    this.drawPuffs(cam);
    this.drawParty(cam);
    this.overlay?.(ctx, (wx, wy) => [(wx - cam.x) * A, (wy - cam.y) * A], A);
    this.drawEmotes(cam);
    this.drawSmoke(map, cam);
    this.drawPotSteam(map, cam);
    if (this.mood !== 'interior') {
      // Fog-lid moods have no sky to cast cloud shadows from.
      if (this.nightK < 0.5 && !this.noClouds.has(this.mood)) this.drawClouds(map, cam);
      this.drawLeaves(map, cam);
      if (this.nightK > 0.4) this.drawFireflies(map, cam);
      this.drawFliers();
      this.drawRegional(map, cam);
      this.drawLoosedKite(cam);
    }
    this.drawCastOffs(cam);
    this.drawMotes(map, cam);
    this.drawWeather(map, cam);
    const atm = this.atmosphere();
    const mb = this.moodB;
    if (atm) {
      if (mb) ctx.globalAlpha = 1 - mb.k;
      ctx.drawImage(atm, 0, 0);
    }
    if (mb) {
      const atmB = this.atmosphere(mb.mood);
      ctx.globalAlpha = mb.k;
      if (atmB) ctx.drawImage(atmB, 0, 0);
      ctx.globalAlpha = 1;
    }

  }

  /**
   * The visible baked chunks over their living water. Open water, and the
   * land cells that touch it, are drawn first and live, because the baked
   * shoreline lets the water show through wherever it eats into the land;
   * then the chunk goes over them, then bridges, then the foam breathing on
   * the line where the two meet.
   */
  private drawBakedGround(
    map: TileMap,
    cam: Camera,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    kindAt: (x: number, y: number) => string,
  ) {
    const ctx = this.ctx;
    const gx0 = Math.floor(x0 / GCHUNK);
    const gy0 = Math.floor(y0 / GCHUNK);
    const gx1 = Math.floor(x1 / GCHUNK);
    const gy1 = Math.floor(y1 / GCHUNK);
    // Live water is laid tile by tile, and a tile at a sub-pixel position has
    // two antialiased half-covered edges that never add up to an opaque
    // pixel: a faint dark grid ruled across every sea (Sicily's arrival read
    // as a tiled floor). The camera's fraction is the same for every tile, so
    // snapping the shared offset to a whole pixel lays the tiles edge to edge
    // exactly. The half pixel this moves the water against the land is
    // invisible under the shoreline's feathered edge.
    const camPX = Math.round(cam.x * A);
    const camPY = Math.round(cam.y * A);
    const live = (list: number[], kinds: string[]) => {
      for (let i = 0, j = 0; i < list.length; i += 2, j++) {
        const wx = list[i]!;
        const wy = list[i + 1]!;
        const sx = wx * TILE * A - camPX;
        const sy = wy * TILE * A - camPY;
        const conn = (dx: number, dy: number) => WATERY.has(kindAt(wx + dx, wy + dy));
        this.tiles.drawGround(ctx, kinds[j]!, sx, sy, wx, wy, conn, this.time);
      }
    };
    // The night ambient is a blue multiply, and over teal water it came out
    // a bright royal blue, livelier than the land around it. Water alone
    // takes a little ink as night comes, so the sea goes dark before it
    // goes blue. Whole-pixel rects: neighbours meet exactly, never overlap.
    const ink = this.nightK * 0.36;
    const dim = (list: number[]) => {
      if (ink < 0.01 || list.length === 0) return;
      ctx.fillStyle = `rgba(58,56,46,${ink.toFixed(3)})`;
      for (let i = 0; i < list.length; i += 2) {
        const x0 = Math.floor((list[i]! * TILE - cam.x) * A);
        const y0 = Math.floor((list[i + 1]! * TILE - cam.y) * A);
        const x1 = Math.floor(((list[i]! + 1) * TILE - cam.x) * A);
        const y1 = Math.floor(((list[i + 1]! + 1) * TILE - cam.y) * A);
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    };
    const breathe = Math.sin(this.time * 1.4);
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const e = this.groundChunk(map, gx, gy, kindAt);
        const ox = (gx * GCHUNK * TILE - cam.x) * A;
        const oy = (gy * GCHUNK * TILE - cam.y) * A;
        live(e.water, e.waterKind);
        dim(e.water);
        ctx.drawImage(e.cv, ox, oy);
        // The sub-pixel camera puts every chunk edge mid-pixel, and two
        // antialiased half-covered edges never add up to an opaque pixel:
        // a faint line of background showed every eight tiles. So each chunk
        // also lays its own last two columns and rows one pixel outward,
        // which fully covers the shared pixel before the neighbour's soft
        // edge lands on it. The neighbour is drawn later and covers the rest.
        ctx.drawImage(e.cv, GW - 2, 0, 2, GW, ox + GW - 1, oy, 2, GW);
        ctx.drawImage(e.cv, 0, GW - 2, GW, 2, ox, oy + GW - 1, GW, 2);
        ctx.drawImage(e.cv, GW - 2, GW - 2, 2, 2, ox + GW - 1, oy + GW - 1, 2, 2);
        live(e.over, e.overKind);
        if (e.foam.length) {
          // The wash comes up the sand and slides back.
          ctx.globalAlpha = (0.42 + 0.2 * breathe) * (1 - this.nightK * 0.5);
          const fy = oy - 1.5 - breathe * 1.5;
          for (let i = 0, j = 0; i < e.foam.length; i += 2, j++) {
            ctx.drawImage(e.foamMask[j]!, 0, SHORE_FOAM, SEAM_RES, SEAM_RES, ox + e.foam[i]!, fy + e.foam[i + 1]!, S, S);
          }
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  /** Fetch a chunk, baking it on first sight; LRU-evicted with canvas reuse. */
  private groundChunk(
    map: TileMap,
    gx: number,
    gy: number,
    kindAt: (x: number, y: number) => string,
  ): GroundChunk {
    const key = `${map.id}|${gx},${gy}`;
    let e = this.groundChunks.get(key);
    if (!e) {
      if (this.groundChunks.size >= GCHUNK_CAP) {
        let oldest: string | null = null;
        let oldestUsed = Infinity;
        for (const [k, v] of this.groundChunks) {
          if (v.used < oldestUsed) {
            oldestUsed = v.used;
            oldest = k;
          }
        }
        if (oldest) {
          e = this.groundChunks.get(oldest);
          this.groundChunks.delete(oldest);
        }
      }
      if (e) {
        e.g.clearRect(0, 0, GCHUNK * S, GCHUNK * S);
        e.water.length = 0;
        e.waterKind.length = 0;
        e.over.length = 0;
        e.overKind.length = 0;
        e.foam.length = 0;
        e.foamMask.length = 0;
      } else {
        const { cv, g } = surface(GCHUNK * S, GCHUNK * S);
        e = { cv, g, water: [], waterKind: [], over: [], overKind: [], foam: [], foamMask: [], used: 0 };
      }
      this.bakeGroundChunk(e, gx, gy, kindAt);
      this.groundChunks.set(key, e);
    }
    e.used = ++this.chunkClock;
    return e;
  }

  /**
   * Paint one chunk's ground and seams. This mirrors the per-cell pass in
   * drawWorld exactly (both feather through featherCell), with two
   * deliberate differences: watery cells are recorded instead of painted,
   * because their frames animate, and the seam gate tests neighbours
   * directly instead of going through the frame window's fSeam field, which
   * does not exist at bake time. Both gates answer the same question: does
   * any 4-neighbour hold a different ground kind.
   */
  private bakeGroundChunk(
    e: GroundChunk,
    gx: number,
    gy: number,
    kindAt: (x: number, y: number) => string,
  ) {
    const g = e.g;
    const bx0 = gx * GCHUNK;
    const by0 = gy * GCHUNK;
    const layers = new Map<string, (number | HTMLCanvasElement)[]>();
    const shores: (number | ShoreMasks)[] = [];
    for (let j = 0; j < GCHUNK; j++) {
      for (let i = 0; i < GCHUNK; i++) {
        const cx = bx0 + i;
        const cy = by0 + j;
        const sx = i * S;
        const sy = j * S;
        const kind = kindAt(cx, cy);
        const shore = this.shoreAt(cx, cy, kind, kindAt);
        if (shore) {
          shores.push(sx, sy, shore.wet ? 0 : 2, shore.masks);
          if (!shore.wet) {
            e.water.push(cx, cy);
            e.waterKind.push(shore.water);
          }
        }
        if (SHORE_WET.has(kind)) {
          e.water.push(cx, cy);
          e.waterKind.push(kind);
          // The land reaching into this cell goes down with the land's own
          // feathers, one composite per material for the whole chunk.
          if (shore && shore.masks.has & 1) {
            let list = layers.get(shore.land);
            if (!list) layers.set(shore.land, (list = []));
            list.push(sx, sy, shore.masks.cv, SHORE_LAND);
          }
          continue;
        }
        if (WATERY.has(kind)) {
          e.over.push(cx, cy);
          e.overKind.push(kind);
          continue;
        }
        const group = PATHY.has(kind) ? PATHY : null;
        const conn = group
          ? (dx: number, dy: number) => group.has(kindAt(cx + dx, cy + dy))
          : NEVER;
        if (OVER_SEA.has(kind)) {
          // A hull's side, a quay face, a heap of armour stone: the sea round
          // and under it moves with the rest of the sea. Baked over a frozen
          // frame it showed as a still tile of water in a moving one.
          e.water.push(cx, cy);
          e.waterKind.push('sea');
          this.tiles.drawOverSea(g, kind, sx, sy, cx, cy);
          // Where a beach runs into armour stone, the beach's own edge
          // wanders over the first stones, as it does into the water.
          if (shore && shore.masks.has & 1) {
            let list = layers.get(shore.land);
            if (!list) layers.set(shore.land, (list = []));
            list.push(sx, sy, shore.masks.cv, SHORE_LAND);
          }
        } else this.tiles.drawGround(g, kind, sx, sy, cx, cy, conn, 0);
        const n = this.seamLayers(cx, cy, kind, kindAt);
        for (let m = 1; m < n; m++) {
          const mask = this.seamLayerMask[m - 1];
          if (!mask) continue;
          const mat = this.seamMats[m]!;
          let list = layers.get(mat);
          if (!list) layers.set(mat, (list = []));
          list.push(sx, sy, mask, 0);
        }
      }
    }
    // Then every material's feathers across the whole chunk in one go: its
    // masks into one alpha sheet, its ground tiled under it, one composite.
    // Cutting each cell's fragment separately cost a canvas flush apiece and
    // made a cold chunk thirty times slower to bake.
    if (layers.size === 0 && shores.length === 0) return;
    const W2 = GCHUNK * S;
    this.chunkMask ??= surface(W2, W2);
    this.chunkLayer ??= surface(W2, W2);
    const mg = this.chunkMask.g;
    const lg = this.chunkLayer.g;
    for (const mat of [...layers.keys()].sort()) {
      const src = this.tiles.groundImage(mat, 0);
      const list = layers.get(mat)!;
      if (!src) continue;
      mg.clearRect(0, 0, W2, W2);
      for (let i = 0; i < list.length; i += 4) {
        const src = list[i + 2] as HTMLCanvasElement;
        mg.drawImage(src, 0, list[i + 3] as number, SEAM_RES, SEAM_RES, list[i] as number, list[i + 1] as number, S, S);
      }
      lg.globalCompositeOperation = 'copy';
      lg.fillStyle = lg.createPattern(src, 'repeat') ?? '#000';
      lg.fillRect(0, 0, W2, W2);
      lg.globalCompositeOperation = 'destination-in';
      lg.drawImage(this.chunkMask.cv, 0, 0);
      lg.globalCompositeOperation = 'source-over';
      g.drawImage(this.chunkLayer.cv, 0, 0);
    }
    if (shores.length === 0) return;
    // The shore, cell by cell from masks that already carry their colour:
    // the damp band darkening the sand, then the water let through wherever
    // the line eats back into the land. The foam is drawn live, so it can
    // breathe. No chunk-wide composites here; those are what a bake pays for.
    for (let i = 0; i < shores.length; i += 4) {
      const m = shores[i + 3] as ShoreMasks;
      if (m.has & 8) g.drawImage(m.cv, 0, SHORE_DAMP, SEAM_RES, SEAM_RES, shores[i] as number, shores[i + 1] as number, S, S);
    }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < shores.length; i += 4) {
      // Only land cells are cut; a water cell holds nothing but the land
      // already masked into it.
      const m = shores[i + 3] as ShoreMasks;
      const cut = m.has & (shores[i + 2] as number);
      if (cut) g.drawImage(m.cv, 0, SHORE_SEA, SEAM_RES, SEAM_RES, shores[i] as number, shores[i + 1] as number, S, S);
      if (m.has & 4) {
        e.foam.push(shores[i] as number, shores[i + 1] as number);
        e.foamMask.push(m.cv);
      }
    }
    g.globalCompositeOperation = 'source-over';
  }

  private shoreCache = new Map<number, ShoreMasks>();

  /**
   * The shoreline through one cell, or null where land does not meet open
   * water. `water` is the water a land cell shows through its bites, `land`
   * the ground a water cell's inside corners fill with.
   */
  private shoreAt(
    cx: number,
    cy: number,
    kind: string,
    kindAt: (x: number, y: number) => string,
  ): ShoreHit | null {
    const breaks = SHORE_BREAK.has(kind);
    if (SHORE_NEUTRAL.has(kind) && !breaks) return null;
    const meWet = breaks || SHORE_WET.has(kind);
    // Every cell of every chunk asks, so the common answer (no water near)
    // must cost nine lookups and nothing else: no strings, no allocation.
    let bits = 0;
    let mixed = false;
    for (let c = 0; c < 9; c++) {
      const k = kindAt(cx + (c % 3) - 1, cy + ((c / 3) | 0) - 1);
      // The world's edge and anything built take no side: they count as
      // more of whatever this cell is.
      const wet = SHORE_NEUTRAL.has(k) ? meWet || SHORE_BREAK.has(k) : SHORE_WET.has(k);
      if (wet) bits |= 1 << c;
      if (wet !== meWet) mixed = true;
    }
    if (!mixed) return null;
    if (!meWet && !this.tiles.groundImage(kind, 0)) return null;
    let water = breaks ? 'sea' : meWet ? kind : '';
    let land = meWet ? '' : kind;
    for (let c = 0; c < 9; c++) {
      const wet = (bits >> c) & 1 ? true : false;
      if (wet === meWet) continue;
      const k = kindAt(cx + (c % 3) - 1, cy + ((c / 3) | 0) - 1);
      // Edge neighbours name the other side before diagonal ones do.
      const edge = c === 1 || c === 3 || c === 5 || c === 7;
      if (wet && (!water || edge)) water = SHORE_BREAK.has(k) ? 'sea' : k;
      if (!wet && (!land || edge) && this.tiles.groundImage(k, 0)) land = k;
    }
    if (!water || !land) return null;
    const px = ((cx % SEAM_PERIOD) + SEAM_PERIOD) % SEAM_PERIOD;
    const py = ((cy % SEAM_PERIOD) + SEAM_PERIOD) % SEAM_PERIOD;
    const key = bits | (px << 9) | (py << 11);
    let masks = this.shoreCache.get(key);
    if (!masks) {
      masks = shoreMasks(bits, px, py);
      this.shoreCache.set(key, masks);
    }
    return { masks, wet: meWet, water, land };
  }

  /** A/B escape hatch: live per-cell ground vs baked chunks (dev probes). */
  setGroundCache(on: boolean) {
    this.groundCacheOn = on;
    if (!on) this.groundChunks.clear();
  }

  /**
   * A map's three fields, rebuilt when the map or its objects change and read
   * by every pass that needs to know what a cell is *near*: how far to the nearest
   * solid thing, how far to water, and whether a ground seam runs through it.
   *
   * This is what turns a flat probability into a place. Weeds want wall bases
   * and seams; shells want the tide line; the middle of a thoroughfare wants
   * to stay bare, because feet keep it bare. Two chamfer sweeps over the map,
   * into arrays grown only when a bigger map comes along.
   */
  private buildFields(map: TileMap, x0: number, y0: number, x1: number, y1: number) {
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const n = w * h;
    if (this.dSolid.length < n) {
      this.dSolid = new Uint8Array(n);
      this.dWater = new Uint8Array(n);
      this.fSeam = new Uint8Array(n);
      this.fKind = new Array<string>(n).fill('void');
    }
    this.fx0 = x0;
    this.fy0 = y0;
    this.fw = w;
    this.fh = h;
    const CAP = 9;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const cx = x0 + i;
        const cy = y0 + j;
        const k = j * w + i;
        const inb = map.inBounds(cx, cy);
        const g = inb ? map.ground(cx, cy) : null;
        const kind = g ? g.t : 'void';
        this.fKind[k] = kind;
        const solid = !inb || g?.solid === true || map.object(cx, cy)?.solid === true;
        this.dSolid[k] = solid ? 0 : CAP;
        this.dWater[k] = WATERY.has(kind) ? 0 : CAP;
        this.fSeam[k] = 0;
      }
    }
    // Chamfer, both ways. Four-neighbour distance is close enough for a field
    // nobody measures and half the cost of the eight-neighbour one.
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        const up = j > 0 ? k - w : -1;
        const lf = i > 0 ? k - 1 : -1;
        let s = this.dSolid[k]!;
        let a = this.dWater[k]!;
        if (up >= 0) { s = Math.min(s, this.dSolid[up]! + 1); a = Math.min(a, this.dWater[up]! + 1); }
        if (lf >= 0) { s = Math.min(s, this.dSolid[lf]! + 1); a = Math.min(a, this.dWater[lf]! + 1); }
        this.dSolid[k] = s;
        this.dWater[k] = a;
      }
    }
    for (let j = h - 1; j >= 0; j--) {
      for (let i = w - 1; i >= 0; i--) {
        const k = j * w + i;
        const dn = j < h - 1 ? k + w : -1;
        const rt = i < w - 1 ? k + 1 : -1;
        let s = this.dSolid[k]!;
        let a = this.dWater[k]!;
        if (dn >= 0) { s = Math.min(s, this.dSolid[dn]! + 1); a = Math.min(a, this.dWater[dn]! + 1); }
        if (rt >= 0) { s = Math.min(s, this.dSolid[rt]! + 1); a = Math.min(a, this.dWater[rt]! + 1); }
        this.dSolid[k] = s;
        this.dWater[k] = a;
        // Seams, marked on both sides at once.
        const kind = this.fKind[k];
        if (rt >= 0 && this.fKind[rt] !== kind) { this.fSeam[k] = 1; this.fSeam[rt] = 1; }
        if (dn >= 0 && this.fKind[dn] !== kind) { this.fSeam[k] = 1; this.fSeam[dn] = 1; }
      }
    }
  }

  /** Field index for a world cell, or -1 outside this frame's window. */
  private fi(cx: number, cy: number): number {
    const i = cx - this.fx0;
    const j = cy - this.fy0;
    if (i < 0 || j < 0 || i >= this.fw || j >= this.fh) return -1;
    return j * this.fw + i;
  }

  /**
   * How tall every cell of this map stands, in tiles, spread across whole
   * footprints so a five-by-five house throws one shadow and not one from the
   * single cell that happens to carry its sprite. Worked out once per map.
   */
  private casterHeights(map: TileMap): { h: Float32Array; foot: Float32Array } {
    this.freshProps(map);
    const hit = this.casterCache.get(map.id);
    if (hit) return hit;
    const grid = new Float32Array(map.w * map.h);
    const foot = new Float32Array(map.w * map.h).fill(1);
    const tallHere: boolean[] = new Array(map.w * map.h).fill(false);
    for (let y = 0; y < map.h; y++) {
      for (let x = 0; x < map.w; x++) {
        const o = map.object(x, y);
        if (!o?.tall || o.solid !== true) continue;
        const k = y * map.w + x;
        tallHere[k] = true;
        grid[k] = this.tiles.castHeight(o.t);
        foot[k] = this.tiles.castFootprint(o.t);
      }
    }
    // The invisible collision cells of a building carry no art and so no
    // height; four dilations hand them their neighbour's roofline.
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (let y = 0; y < map.h; y++) {
        for (let x = 0; x < map.w; x++) {
          const k = y * map.w + x;
          // Only cells with no art of their own inherit: a garden wall that
          // happens to touch a house is a garden wall, and must not be handed
          // the house's roofline and throw a three-storey shadow.
          if (!tallHere[k] || grid[k]! > 0) continue;
          let best = 0;
          if (x > 0 && tallHere[k - 1]) best = Math.max(best, grid[k - 1]! - 0.02);
          if (x < map.w - 1 && tallHere[k + 1]) best = Math.max(best, grid[k + 1]! - 0.02);
          if (y > 0 && tallHere[k - map.w]) best = Math.max(best, grid[k - map.w]! - 0.02);
          if (y < map.h - 1 && tallHere[k + map.w]) best = Math.max(best, grid[k + map.w]! - 0.02);
          if (best > grid[k]!) { grid[k] = best; moved = true; }
        }
      }
      if (!moved) break;
    }
    const out = { h: grid, foot };
    this.casterCache.set(map.id, out);
    return out;
  }

  /**
   * A ceiling on the ground.
   *
   * A hard coastal noon is meant to be bright, but La Caleta was putting a
   * sixth of the frame at pure white: sand near the top of the range, a pale
   * wear wash over it, then an ambient of 0xffffff and the bloom on top, and
   * everything above the ceiling is the same colour: a hole in the picture
   * where the drawing should be. One `darken` fill per frame, in the one mood
   * that reaches it, holds the ground under the ceiling in a warm tone, so the
   * light keeps its temperature and the cloud-break silhouette comes back.
   * Nothing dimmer than the cap is touched at all: measured on
   * `caleta-mid-day`, pixels at a saturated channel go 23.6% to 2.5% while
   * the mean only moves 165 to 151, because what it takes away is the part
   * that had stopped being a drawing.
   */
  private static readonly GROUND_CEILING: Record<string, string> = {
    glare: 'rgb(192,183,165)',
  };

  private capGround() {
    const cap = Renderer.GROUND_CEILING[this.mood];
    if (!cap || this.nightK > 0.3) return;
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'darken';
    ctx.fillStyle = cap;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }

  /**
   * The sun lays every standing thing on the ground.
   *
   * The old model was a sixteen-pixel strip under any wall, always straight
   * down, always the same length, whatever the hour. This one projects each
   * footprint cell along the sun's own throw and unions the lot: a building's
   * five-by-five plan swept along one vector is exactly its shadow, and the
   * union means no two cells double-darken their overlap.
   *
   * It composes into a fifth-scale buffer and blows it back up, which is one
   * screen composite for the whole frame's shadows and gives the soft edge the
   * painterly idiom needs without a blur or a per-frame gradient anywhere.
   *
   * People are in it too. A figure standing in a lit street with nothing but a
   * dot under her is the one thing in the frame disobeying the light, and the
   * dot sits on her shoes rather than on the ground she is standing on, which
   * is exactly what made her read as floating over a roofline. She goes into
   * the same union as the houses, agreeing with them in direction, length and
   * colour, and her shadow lands where her feet are.
   */
  private drawCastShadows(
    map: TileMap,
    cam: Camera,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    sprites: Sprite[],
  ) {
    // No sun reaches a room; indoors the lamps and the wall shade do the work.
    if (!this.sunPassOn) return;
    const { h: grid, foot } = this.casterHeights(map);
    const { cv, g } = this.shadowBuf;
    const k = A / SH_DIV;
    const s = TILE * k;
    g.clearRect(0, 0, SHW, SHH);
    g.beginPath();
    let any = false;
    const round = this.roundCasters;
    round.length = 0;
    // The convex hull of a base rectangle and its translate: the exact shape a
    // footprint sweeps along the sun. One subpath per caster, all into the same
    // path, so overlapping casters can never double darken.
    const sweep = (bx: number, by: number, w: number, hgt: number, dx: number, dy: number) => {
      if (by + dy + hgt < 0 || by > SHH) return;
      if (bx + Math.min(0, dx) > SHW || bx + w + Math.max(0, dx) < 0) return;
      g.moveTo(bx, by);
      g.lineTo(bx + w, by);
      if (dx >= 0) {
        g.lineTo(bx + w + dx, by + dy);
        g.lineTo(bx + w + dx, by + dy + hgt);
        g.lineTo(bx + dx, by + dy + hgt);
        g.lineTo(bx, by + hgt);
      } else {
        g.lineTo(bx + w, by + hgt);
        g.lineTo(bx + w + dx, by + dy + hgt);
        g.lineTo(bx + dx, by + dy + hgt);
        g.lineTo(bx + dx, by + dy);
      }
      g.closePath();
      any = true;
    };
    for (let cy = y0 - SH_MY; cy <= y1; cy++) {
      if (cy < 0 || cy >= map.h) continue;
      const row = cy * map.w;
      const by = (cy * TILE - cam.y) * k;
      for (let cx = x0 - SH_MX; cx <= x1 + SH_MX; cx++) {
        if (cx < 0 || cx >= map.w) continue;
        const hh = grid[row + cx];
        if (!hh) continue;
        // The far end of each cell's throw wanders a little. Nothing else in
        // the union shows, so this is the whole cost of an edge that reads as
        // painted rather than ruled.
        const wob = TILE * k * 0.34;
        const dx = this.castX * hh * TILE * k + (cellHash(cx, cy, 181) - 0.5) * wob;
        const dy = Math.max(0, this.castY * hh * TILE * k + (cellHash(cx, cy, 191) - 0.5) * wob * 0.7);
        // A post stands on a base, not on the whole cell it occupies.
        const fp = foot[row + cx]!;
        const w = s * fp;
        const inset = (s - w) / 2;
        const bx = (cx * TILE - cam.x) * k + inset;
        // Walls and buildings union as swept squares, which is their shape.
        // A lone tree, cactus or lamp swept as a square left a tile-edged
        // block on the ground; its base is round, so its shadow is a capsule.
        if (this.wallRun(map, cx, cy) >= 0) sweep(bx, by + inset, w, w, dx, dy);
        else {
          // Only a capsule that can reach the buffer takes a slot. Scanned in
          // row order from well off the top-left, the margin's props once
          // filled the budget and on-screen trees in the lower right went
          // shadowless, popping as the camera moved.
          const x = bx + w / 2;
          const y = by + inset + w / 2;
          const r = w / 2;
          const onBuffer =
            x + r + Math.max(0, dx) >= 0 && x - r + Math.min(0, dx) <= SHW && y + r + Math.max(0, dy) >= 0 && y - r + Math.min(0, dy) <= SHH;
          if (onBuffer && round.length < 2048) round.push(x, y, r, dx, dy);
        }
      }
    }
    // And the people. Their base is a shoe's width of ground at their feet,
    // and they are as tall as a person is next to a house.
    for (let i = 0; i < sprites.length; i++) {
      const sp = sprites[i]!;
      const hh =
        sp.rig === 'animal' ? ACTOR_H * 0.42 : sp.actor.pose === 'sit' ? ACTOR_H * 0.62 : ACTOR_H;
      const fx = (this.spriteXY[i * 2]! + TILE / 2 - cam.x) * k;
      const fy = (this.spriteXY[i * 2 + 1]! + TILE - 2 - cam.y) * k;
      const w = TILE * k * 0.68;
      const d = TILE * k * 0.48;
      sweep(fx - w / 2, fy - d / 2, w, d, this.castX * hh * TILE * k, this.castY * hh * TILE * k);
    }
    if (!any && round.length === 0) return;
    g.fillStyle = this.shadowRGB;
    g.fill();
    // Opaque into the buffer, so overlaps cannot double darken either.
    for (let i = 0; i < round.length; i += 5) {
      const x = round[i]!, y = round[i + 1]!, r = round[i + 2]!, dx = round[i + 3]!, dy = round[i + 4]!;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * r;
      const ny = (dx / len) * r;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.moveTo(x + dx + r, y + dy);
      g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(x + nx, y + ny);
      g.lineTo(x + dx + nx, y + dy + ny);
      g.lineTo(x + dx - nx, y + dy - ny);
      g.lineTo(x - nx, y - ny);
      g.closePath();
      g.fill();
    }
    const ctx = this.ctx;
    ctx.globalAlpha = this.shadowA;
    ctx.drawImage(cv, 0, 0, SHW, SHH, 0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  /**
   * True when the whole footprint row above a building's art is solid object:
   * the row a 4-tile-tall sprite on a 5-tile-deep footprint can never paint.
   * Anything less than solid all the way across is somebody's walkable ground
   * and gets left exactly as it is.
   */
  private footprintCapped(map: TileMap, kind: string, cx: number, cy: number): boolean {
    const span = this.tiles.buildingSpan(kind);
    if (!span) return false;
    const y = cy - span.rows;
    if (!map.inBounds(cx, y)) return false;
    for (let i = 0; i < span.cols; i++) {
      if (map.object(cx + i, y)?.solid !== true) return false;
    }
    return true;
  }

  /**
   * True for a latched-door overlay standing in the doorway of a building
   * whose own art already paints its door. Every house sprite carries a
   * closed door of its own, so the overlay drew a second, smaller one a
   * little lower and in front: the double doors. The cell keeps its object
   * (it is still solid and still answers when examined); it just stops
   * painting over the house.
   */
  private doorInFacade(map: TileMap, kind: string, cx: number, cy: number): boolean {
    if (!LATCH_KINDS.has(kind)) return false;
    for (let c = 1; c <= 4; c++) {
      const o = map.object(cx - c, cy);
      if (!o || !this.tiles.isBuilding(o.t)) continue;
      const span = this.tiles.buildingSpan(o.t);
      return !!span && c < span.cols;
    }
    return false;
  }

  /** World-anchored tonal patches, keyed to a coarse grid so they never move. */
  private groundTint(map: TileMap, cam: Camera, x0: number, y0: number, x1: number, y1: number) {
    const ctx = this.ctx;
    // Two octaves of gouache: broad warm/cool washes the size of a meadow,
    // then the familiar smaller patches. Flat fields stop being flat.
    const TINTS = [
      this.tintPatches[0]!, // dry shadowed earth
      this.tintPatches[1]!, // sun-bleached
      this.tintPatches[2]!, // faint green flush
      this.tintPatches[3]!, // iron warmth
    ];
    const octave = (cell: number, salt: number, rBase: number, rVar: number, boost: number) => {
      const gy0 = Math.floor(y0 / cell) - 1;
      const gy1 = Math.floor(y1 / cell) + 1;
      const gx0 = Math.floor(x0 / cell) - 1;
      const gx1 = Math.floor(x1 / cell) + 1;
      for (let gy = gy0; gy <= gy1; gy++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const h = cellHash(gx, gy, salt);
          if (h > 0.62) continue;
          const tint = TINTS[Math.floor(h * 40) % TINTS.length] ?? TINTS[0]!;
          const wx = (gx * cell + cell / 2 + (cellHash(gx, gy, salt + 3) - 0.5) * cell) * TILE;
          const wy = (gy * cell + cell / 2 + (cellHash(gx, gy, salt + 7) - 0.5) * cell) * TILE;
          // Skip patches centered outside the map so scree stays calm.
          if (!map.inBounds(Math.floor(wx / TILE), Math.floor(wy / TILE))) continue;
          const x = (wx - cam.x) * A;
          const y = (wy - cam.y) * A;
          const r = (rBase + cellHash(gx, gy, salt + 11) * rVar) * TILE * A;
          ctx.globalAlpha = boost;
          ctx.drawImage(tint, x - r, y - r, r * 2, r * 2);
        }
      }
    };
    octave(9, 131, 5.5, 4.5, 1); // the meadow-scale washes
    // A room's floor is swept. Outdoors the close-up octave was replaced by
    // `groundWear`, which knows about tide damp, grime banked against a wall
    // and lanes worn by feet, none of which is true of a tea house, where it
    // only ever put a dark rim around the room and took the contrast out of
    // the floor. Indoors, the old dapple stays.
    if (this.mood === 'interior') octave(4, 101, 2.2, 2.4, 0.9);
    ctx.globalAlpha = 1;
  }

  /**
   * What has happened here.
   *
   * The close-up octave of `groundTint` used to be pure hash: the same amount
   * of information everywhere, which is the same as none. This replaces it at
   * the same cost with a field that knows the map: damp within reach of the
   * water, grime banked against the walls, and the pale worn lanes where feet
   * have crossed a square for years. Five to fifteen tiles across, which is
   * the scale a two-hundred-tile piazza is empty at; twelve-pixel sprigs were
   * never going to fill it.
   */
  private groundWear(map: TileMap, cam: Camera, x0: number, y0: number, x1: number, y1: number) {
    if (this.mood === 'interior') return; // a floor is not a street
    const ctx = this.ctx;
    const damp = this.wearBlobs[0];
    const worn = this.wearBlobs[1];
    const grime = this.wearBlobs[2];
    if (!damp || !worn || !grime) return;
    const cell = 4;
    for (let gy = Math.floor(y0 / cell) - 1; gy <= Math.floor(y1 / cell) + 1; gy++) {
      for (let gx = Math.floor(x0 / cell) - 1; gx <= Math.floor(x1 / cell) + 1; gx++) {
        const h = cellHash(gx, gy, 101);
        const wx = gx * cell + cell / 2 + (cellHash(gx, gy, 104) - 0.5) * cell;
        const wy = gy * cell + cell / 2 + (cellHash(gx, gy, 108) - 0.5) * cell;
        const cx = Math.floor(wx);
        const cy = Math.floor(wy);
        if (!map.inBounds(cx, cy)) continue;
        const fk = this.fi(cx, cy);
        if (fk < 0) continue;
        const ds = this.dSolid[fk]!;
        const dw = this.dWater[fk]!;

        let img = worn;
        let a = 0;
        // The sea is not a damp bank. Its own cells were scoring dw = 0 and
        // taking the tideline wash at full strength, which laid a flat navy
        // sheet over every water tile in the game: half of Sicily's frame,
        // ten grey levels of contrast, and the glints under it.
        if (dw === 0) continue;
        if (dw <= 3) {
          // The tideline and the bank stay dark long after the water leaves.
          img = damp;
          a = (1 - (dw - 1) / 3) * 0.95;
        } else if (ds <= 1) {
          // Grit, splash and soot bank up wherever a wall stops a broom.
          img = grime;
          a = 0.8;
        } else {
          // Desire paths: two long-wavelength fields, one stretched along each
          // axis, so the worn ground runs in lanes the way walking wears it,
          // and the untrodden middle of a square keeps its colour.
          const lanes = Math.max(
            cellHash(Math.floor(wx / 7), Math.floor(wy / 2.4), 83),
            cellHash(Math.floor(wx / 2.4), Math.floor(wy / 7), 89),
          );
          if (lanes > 0.54) {
            a = (lanes - 0.54) * 2.6 * (ds >= 3 ? 1 : 0.6);
          } else if (lanes < 0.3) {
            // And between the lanes, where nobody walks, everything settles.
            img = grime;
            a = (0.3 - lanes) * 2.1;
          }
        }
        if (a < 0.06) continue;
        const r = (2.1 + h * 2.6) * TILE * A;
        ctx.globalAlpha = Math.min(1, a);
        ctx.drawImage(img, (wx * TILE - cam.x) * A - r, (wy * TILE - cam.y) * A - r, r * 2, r * 2);
      }
    }

    // And the pale rectangle where something has stood so long the sun went
    // round it: a charpai, a crate stack, a boat pulled up every winter.
    const big = 13;
    for (let gy = Math.floor(y0 / big) - 1; gy <= Math.floor(y1 / big); gy++) {
      for (let gx = Math.floor(x0 / big) - 1; gx <= Math.floor(x1 / big); gx++) {
        if (cellHash(gx, gy, 97) > 0.45) continue;
        const wx = gx * big + 1 + cellHash(gx, gy, 111) * (big - 2);
        const wy = gy * big + 1 + cellHash(gx, gy, 117) * (big - 2);
        const fk = this.fi(Math.floor(wx), Math.floor(wy));
        if (fk < 0) continue;
        const ds = this.dSolid[fk]!;
        if (ds < 1 || ds > 3 || this.dWater[fk]! < 3) continue;
        const rw = (2.2 + cellHash(gx, gy, 123) * 1.6) * TILE * A;
        const rh = rw * 0.66;
        ctx.globalAlpha = 1;
        ctx.drawImage(
          this.standPrint,
          (wx * TILE - cam.x) * A - rw,
          (wy * TILE - cam.y) * A - rh,
          rw * 2,
          rh * 2,
        );
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawWaterLife(
    _map: TileMap,
    cam: Camera,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    kindAt: (x: number, y: number) => string,
  ) {
    const ctx = this.ctx;
    const dayK = 1 - this.nightK;
    const watery = (k: string) => k === 'sea' || k === 'water';
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const kind = kindAt(cx, cy);
        if (!watery(kind)) continue;
        const sx = (cx * TILE - cam.x) * A;
        const sy = (cy * TILE - cam.y) * A;

        // Glints: two per tile, pulsing out of phase, gone after dark.
        if (dayK > 0.25) {
          ctx.fillStyle = '#f2f8f4';
          for (let i = 0; i < 2; i++) {
            const h = cellHash(cx, cy, 300 + i * 17);
            const pulse = Math.sin(this.time * (1.1 + h) + h * 40);
            if (pulse < 0.55) continue;
            const a = (pulse - 0.55) * 1.6 * dayK * (kind === 'sea' ? 0.55 : 0.4);
            const gx = sx + 8 + h * (S - 16);
            const gy = sy + 8 + cellHash(cx, cy, 350 + i * 13) * (S - 16);
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.ellipse(gx, gy, 4.5, 1.4, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

      }
    }
  }

  /**
   * The sun has a direction. Everything that stands casts a soft skewed
   * shadow toward the north-west of the screen; at dusk the shadows stretch.
   * This one pass does more "real place" work than any texture.
   */
  /** Light through leaves: bright coins wobbling inside a canopy's shadow. */
  private drawDapple(sx: number, sy: number, cx: number, cy: number) {
    const dayK = 1 - this.nightK;
    if (dayK < 0.35) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const h1 = cellHash(cx, cy, 400 + i * 7);
      const h2 = cellHash(cx, cy, 430 + i * 11);
      const wob = Math.sin(this.time * 1.2 + i * 1.9 + cx) * 4;
      const px = sx + this.sunSkew * this.sunLen * 26 + (h1 - 0.5) * 64 + wob;
      const py = sy - 2 + h2 * 16;
      ctx.globalAlpha = (0.05 + h2 * 0.05) * dayK;
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.ellipse(px, py, 8 + h1 * 5, 3.4 + h2 * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A tall prop doubled into the water below it, wobbling with the swell. */
  private reflectTall(kind: string, sx: number, sy: number, cx: number, cy: number, cam: Camera) {
    const img = this.tiles.tallImage(kind, cx, cy);
    if (!img) return;
    const ctx = this.ctx;
    const baseY = sy + S - 2;
    const clipY = ((cy + 1) * TILE - cam.y) * A;
    const wob = Math.sin(this.time * 1.7 + cx * 1.3) * 2;
    // Fading with depth, in bands: one flat 18% copy clipped two tiles down
    // ended in a hard straight edge, and a sea stack's reflection read as a
    // pale slab laid on the water.
    const BANDS = [0.2, 0.15, 0.1, 0.06, 0.03];
    const bh = (S * 2) / BANDS.length;
    for (let b = 0; b < BANDS.length; b++) {
      ctx.save();
      ctx.beginPath();
      // Whole-pixel band edges, so neighbouring bands meet without a seam.
      const t0 = Math.round(clipY + b * bh);
      ctx.rect(sx - S, t0, S * 3, Math.round(clipY + (b + 1) * bh) - t0);
      ctx.clip();
      ctx.globalAlpha = BANDS[b]!;
      ctx.translate(wob, 2 * baseY);
      ctx.scale(1, -1);
      ctx.drawImage(img.cvs, sx - img.ox, sy - img.oy);
      ctx.restore();
    }
  }

  private castShadow(sx: number, sy: number, w: number, strength = 0.22) {
    const ctx = this.ctx;
    const a = strength * (1 - this.nightK * 0.55);
    if (a < 0.02) return;
    // A room's lamps never set; outdoors the lean of this pool goes out with
    // the sun, so after dark it is a contact shadow and not a leftover angle.
    const lean = this.mood === 'interior' ? 1 : this.sunUp;
    const len = 1 + (this.sunLen - 1) * lean;
    const ww = w * (0.7 + 0.35 * len);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.transform(1, 0, this.sunSkew * len * lean, 0.32, 0, 0);
    ctx.globalAlpha = a;
    ctx.drawImage(this.shadowBlob, -ww, -ww, ww * 2, ww * 2);
    ctx.restore();
  }

  private drawSprite(
    s: Sprite,
    sxf: number,
    syf: number,
    index: number,
    reflect: { x: number; y: number; w: number; h: number } | null = null,
  ) {
    const ctx = this.ctx;
    // Fractional positions: sprites glide with the sub-pixel camera instead
    // of ticking against it.
    const sx = sxf;
    const sy = syf;
    // The figure's own throw is in the sun pass with everything else's; this
    // is only the darkness where her feet meet the ground. With no sun up it
    // is the whole of her shadow, so it goes back to its old weight.
    this.castShadow(sx + S / 2, sy + S - 6, 26, this.contactA(0.13, 0.24));

    // Walk lean: under two degrees into the direction of travel, eased in and
    // out so it reads as weight, never wobble. The rotation pivots at the feet.
    // The sit-settle shares the same feet pivot: a tiny squash on sitting
    // down, a small rise-and-shake on standing up.
    const lean = this.updateLean(s.actor);
    const st = this.updateSettle(s.actor);
    if (lean !== 0 || st) {
      const fx = sx + S / 2;
      const fy = sy + S - 2;
      ctx.save();
      ctx.translate(fx, fy);
      if (lean !== 0) ctx.rotate(lean);
      if (st) ctx.scale(st.sx, st.sy);
      ctx.translate(-fx + (st?.dx ?? 0), -fy + (st?.dy ?? 0));
      this.drawSpriteBody(s, sx, sy, index, reflect);
      ctx.restore();
    } else {
      this.drawSpriteBody(s, sx, sy, index, reflect);
    }
  }

  /**
   * Pose transitions get a body: entering 'sit' plays a 200ms settle, a tiny
   * squash easing to rest; leaving it plays a small rise with a shake, the
   * way anyone stands up off a low bench. Returns null once settled.
   */
  private updateSettle(a: Actor): { dx: number; dy: number; sx: number; sy: number } | null {
    let st = this.settles.get(a);
    if (!st) {
      // First sight of this actor: adopt the pose already held, no animation,
      // or every seated villager would flinch on map load.
      this.settles.set(a, { pose: a.pose, t: 9 });
      return null;
    }
    if (st.pose !== a.pose) {
      st = { pose: a.pose, t: 0 };
      this.settles.set(a, st);
    } else {
      if (st.t >= 1) return null;
      st.t += this.frameDt;
    }
    if (this.reduceMotion) return null;
    if (a.pose === 'sit') {
      // Three beats of weight: down wide onto the seat, back up a touch
      // tall, a last small give, then still.
      const keys = SIT_SETTLE;
      const end = keys[keys.length - 1]![0];
      if (st.t >= end) return null;
      let i = 1;
      while (i < keys.length - 1 && keys[i]![0] <= st.t) i++;
      const [t0, x0, y0] = keys[i - 1]!;
      const [t1, x1, y1] = keys[i]!;
      const k = (st.t - t0) / (t1 - t0);
      const e = k * k * (3 - 2 * k);
      return { dx: 0, dy: 0, sx: x0 + (x1 - x0) * e, sy: y0 + (y1 - y0) * e };
    }
    if (st.t >= 0.3) return null;
    const k = st.t / 0.3;
    return {
      dx: Math.sin(k * Math.PI * 3) * 1.8 * (1 - k),
      dy: -Math.sin(Math.PI * Math.min(1, k * 1.6)) * 2.5,
      sx: 1,
      sy: 1,
    };
  }

  /** Ease this actor's lean toward its target; returns radians. */
  private updateLean(a: Actor): number {
    const target =
      a.isMoving && !a.isBumping ? (a.dir === 'left' ? -1 : a.dir === 'right' ? 1 : 0) * 0.03 : 0;
    let cur = this.leans.get(a) ?? 0;
    // Slow on purpose. At the old rate a single step built the lean and threw
    // it away again, so a villager wandering one tile at a time rocked back
    // and forth on every step. A lean should describe travelling, not
    // stepping: over one step it barely registers, and it only reaches full
    // tilt when somebody is actually going somewhere.
    cur += (target - cur) * Math.min(1, this.frameDt * 3.2);
    if (target === 0 && Math.abs(cur) < 0.0015) {
      this.leans.delete(a);
      return 0;
    }
    this.leans.set(a, cur);
    return cur;
  }

  private drawSpriteBody(
    s: Sprite,
    sx: number,
    sy: number,
    index: number,
    reflect: { x: number; y: number; w: number; h: number } | null,
  ) {
    const ctx = this.ctx;
    const isPlayer = s.isPlayer ?? index === 0;
    // Pose-idle includes the stride grace, so a micro-pause between steps
    // keeps the walk cycle instead of flashing the standing frame. The slow
    // idle life (blinks, glances, breath) still keys off idleT elsewhere.
    const idle = !s.actor.striding();

    // Idle life. After ten quiet seconds the player glances left, then right,
    // and now and then rolls a small stretch through the shoulders. Idle NPCs
    // near the player occasionally turn to look: noticed, not tracked.
    let drawDir = s.actor.dir;
    let stretch = 0;
    if (idle && s.rig !== 'animal' && s.actor.pose !== 'sit' && !s.actor.frozen) {
      if (isPlayer) {
        const it = s.actor.idleT - 10;
        if (it > 0) {
          const cyc = it % 13;
          if (cyc < 0.7) drawDir = 'left';
          else if (cyc >= 1.0 && cyc < 1.7) drawDir = 'right';
          else if (cyc >= 8 && cyc < 8.6) stretch = -Math.sin(((cyc - 8) / 0.6) * Math.PI) * 6;
        }
      } else {
        const ddx = this.playerSX - sx;
        const ddy = this.playerSY - sy;
        if (Math.abs(ddx) <= S * 2 && Math.abs(ddy) <= S * 2 && (this.time + index * 3.1) % 11 < 1.5) {
          drawDir = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 'right' : 'left') : ddy > 0 ? 'down' : 'up';
        }
      }
    }

    // Greeting nod: someone the traveler has already met acknowledges her
    // when she passes within a tile. A glance her way and a small head-dip,
    // at most once per half minute per villager. Noticed, not needy.
    let nodT = this.nods.get(s.actor) ?? 0;
    if (
      nodT === 0 && !isPlayer && s.greetId && s.rig !== 'animal' && idle &&
      !s.actor.frozen && s.actor.pose !== 'sit' && this.metCheck && !this.reduceMotion
    ) {
      const gdx = this.playerSX - sx;
      const gdy = this.playerSY - sy;
      if (
        Math.abs(gdx) <= S * 1.4 && Math.abs(gdy) <= S * 1.4 &&
        this.time - (this.greetsAt.get(s.actor) ?? -99) > 30 && this.metCheck(s.greetId)
      ) {
        this.greetsAt.set(s.actor, this.time);
        this.nods.set(s.actor, 0.9);
        nodT = 0.9;
      }
    }
    if (nodT > 0 && idle) {
      const gdx = this.playerSX - sx;
      const gdy = this.playerSY - sy;
      drawDir = Math.abs(gdx) > Math.abs(gdy) ? (gdx > 0 ? 'right' : 'left') : gdy > 0 ? 'down' : 'up';
    }

    const row = DIR_ROW[drawDir];
    const dx = sx - Math.floor((AW - S) / 2);
    const dy = sy - (AH - S);

    const mirror = (col: number) => {
      if (!reflect) return;
      const baseY = sy + S - 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(reflect.x, reflect.y, reflect.w, reflect.h);
      ctx.clip();
      ctx.globalAlpha = 0.2;
      ctx.translate(Math.sin(this.time * 2 + sx * 0.02) * 2, 2 * baseY);
      ctx.scale(1, -1);
      ctx.drawImage(s.sheet, col * AW, row * AH, AW, AH, dx, dy, AW, AH);
      ctx.restore();
    };

    /**
     * Firelight warms the near side. Composited on a scratch cell so the
     * tint stays inside the figure's silhouette.
     */
    const drawLit = (col: number, ddy: number) => {
      const near = this.nearestFire(sx + S / 2, sy + S / 2);
      const strength = near ? near.k * (0.22 + this.nightK * 0.2) : 0;
      if (strength < 0.05) {
        ctx.drawImage(s.sheet, col * AW, row * AH, AW, AH, dx, dy + ddy, AW, AH);
        return;
      }
      const { cv, g } = this.scratch;
      g.clearRect(0, 0, AW, AH);
      g.globalCompositeOperation = 'source-over';
      g.drawImage(s.sheet, col * AW, row * AH, AW, AH, 0, 0, AW, AH);
      g.globalCompositeOperation = 'source-atop';
      const fromLeft = near !== null && near.dx < 0;
      const grad = g.createLinearGradient(fromLeft ? 0 : AW, 0, fromLeft ? AW : 0, 0);
      grad.addColorStop(0, `rgba(255,158,74,${strength})`);
      grad.addColorStop(0.65, 'rgba(255,158,74,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, AW, AH);
      ctx.drawImage(cv, dx, dy + ddy);
    };

    // Happy hops, speaking bobs, and idle stretches ride on top of any pose.
    const bounceT = this.bounces.get(s.actor) ?? 0;
    const hop = bounceT > 0 ? -Math.sin((1 - bounceT / 0.45) * Math.PI) * 7 : 0;
    const speakBob = this.speaker === s.actor ? Math.sin(this.time * 9) * 1.6 : 0;
    const lift = hop + speakBob + stretch + this.hopLift(s.actor);

    if (s.rig === 'animal') {
      const col = s.actor.walkFrame();
      const species = s.species === 'llamaBrown' ? 'llama' : s.species;
      mirror(col);
      if (species && idle && !this.reduceMotion) {
        if (species === 'dog' && this.drawDogIdle(s, col, row, drawDir, sx, sy, lift)) return;
        if (species === 'llama' && this.drawLlamaIdle(s, col, row, sx, sy, lift, index)) return;
      }
      drawLit(col, lift);
      return;
    }

    // Humans: six-frame walk; at rest, a slow breath and the occasional blink.
    // A seated pose overrides the legs entirely; a wave overrides the arms.
    let col = idle ? 0 : s.actor.walkFrame6();
    if (idle && drawDir === 'down' && ((this.time + index * 1.37) % 4.1) < 0.14) {
      col = 6; // blink
    }
    if (idle && (this.waves.get(s.actor) ?? 0) > 0) col = 8;
    const yesPose = this.yesPoses.get(s.actor);
    const floor = s.actor.pose === 'sit' && this.floorSitters.has(s.actor);
    if ((yesPose || floor) && s.yesSheet) {
      // The traveler's own cells: the bowl taken in both hands, or the floor.
      const seated = s.actor.pose === 'sit' && !floor;
      const c = yesPose ? YES_COL[yesPose] + (seated ? 1 : 0) : YES_COL.floor;
      ctx.drawImage(s.yesSheet, c * AW, row * AH, AW, AH, dx, dy + lift, AW, AH);
      return;
    }
    if (s.actor.pose === 'sit') {
      mirror(7);
      drawLit(7, lift);
      return;
    }
    mirror(col);
    // The greeting head-dip: the head slice bows and returns, the body stays.
    if (nodT > 0 && idle && hop === 0 && col !== 8) {
      const split = 18 * A;
      const k = Math.min(1, (0.9 - nodT) / 0.9);
      const dip = this.answers.has(s.actor) ? Math.abs(Math.sin(2 * Math.PI * k)) * 9 : Math.sin(Math.PI * k) * 4;
      ctx.drawImage(s.sheet, col * AW, row * AH, AW, split, dx, dy + lift + dip, AW, split);
      ctx.drawImage(s.sheet, col * AW, row * AH + split, AW, AH - split, dx, dy + lift + split, AW, AH - split);
      return;
    }
    if (idle && lift === 0 && col !== 8) {
      const breathe = Math.sin((this.time + index * 0.9) * 2.6) * 1.6;
      if (breathe > 0.4) {
        const split = 18 * A;
        const dip = Math.min(3, breathe);
        ctx.drawImage(s.sheet, col * AW, row * AH, AW, split, dx, dy + dip, AW, split);
        ctx.drawImage(s.sheet, col * AW, row * AH + split, AW, AH - split, dx, dy + split, AW, AH - split);
        return;
      }
    }
    drawLit(col, lift);
  }

  /** Nearest fire within reach, as direction + falloff. */
  private nearestFire(sx: number, sy: number): { dx: number; k: number } | null {
    let best: { dx: number; k: number } | null = null;
    for (const [fx, fy] of this.fireScreen) {
      // Fires arrive in screen space from drawWorld's precompute.
      const ddx = fx - sx;
      const ddy = fy - sy;
      const d = Math.hypot(ddx, ddy) / (TILE * A);
      if (d > 3.5) continue;
      const k = 1 - d / 3.5;
      if (!best || k > best.k) best = { dx: ddx, k };
    }
    return best;
  }

  /** Vertical lift for the celebration two-hop, in device pixels. */
  private hopLift(a: Actor): number {
    const t = this.hops.get(a);
    if (t === undefined) return 0;
    const p = HOP_DUR - t;
    if (p < HOP_LANDS[0]) return -Math.sin((Math.PI * p) / HOP_LANDS[0]) * 11;
    if (p >= 0.5 && p < HOP_LANDS[1]) {
      return -Math.sin((Math.PI * (p - 0.5)) / (HOP_LANDS[1] - 0.5)) * 6;
    }
    return 0;
  }

  /**
   * Dog idle life. Near the traveler the tail wags: side-on, the rear slice
   * of the sprite bobs so the curled tail visibly beats; face-on, the whole
   * dog does a tiny happy quiver. Stand right beside it, facing it, and every
   * so often it drops into a play-bow. Fire rim is skipped on these frames;
   * a wagging dog outshines a warm one.
   */
  private drawDogIdle(
    s: Sprite,
    col: number,
    row: number,
    drawDir: Dir,
    sx: number,
    sy: number,
    lift: number,
  ): boolean {
    const pdx = this.playerSX - sx;
    const pdy = this.playerSY - sy;
    if (Math.abs(pdx) > S * 2.2 || Math.abs(pdy) > S * 2.2) return false;
    const ctx = this.ctx;
    const dx = sx - Math.floor((AW - S) / 2);
    const dy = sy - (AH - S) + lift;

    // Play-bow: only when the traveler stands adjacent and is facing the dog.
    const adjacent = Math.abs(pdx) <= S * 1.35 && Math.abs(pdy) <= S * 1.35;
    const toDog: Dir =
      Math.abs(pdx) > Math.abs(pdy) ? (pdx < 0 ? 'right' : 'left') : pdy < 0 ? 'down' : 'up';
    const bowCyc = this.time % 9;
    if (adjacent && this.playerDir === toDog && bowCyc < 1.2) {
      const amp = Math.sin((Math.PI * bowCyc) / 1.2);
      ctx.save();
      if (drawDir === 'left' || drawDir === 'right') {
        // Front end dips, rump stays up: rotate about the rear feet.
        const px = drawDir === 'left' ? dx + AW * 0.72 : dx + AW * 0.28;
        const py = sy + S - 2;
        ctx.translate(px, py);
        ctx.rotate((drawDir === 'left' ? -1 : 1) * 0.13 * amp);
        ctx.translate(-px, -py + amp * 1.5);
      } else {
        // Face-on the bow reads as a little crouch.
        const fy = sy + S - 2;
        ctx.translate(0, fy);
        ctx.scale(1, 1 - 0.07 * amp);
        ctx.translate(0, -fy);
      }
      ctx.drawImage(s.sheet, col * AW, row * AH, AW, AH, dx, dy, AW, AH);
      ctx.restore();
      return true;
    }

    if (drawDir === 'left' || drawDir === 'right') {
      // The wag: the tail-bearing rear slice bobs a couple of pixels.
      const wag = Math.sin(this.time * 15) * 2;
      const rear = 24; // width of the tail slice, in sheet pixels
      const rx = drawDir === 'left' ? AW - rear : 0;
      const fx = drawDir === 'left' ? 0 : rear;
      ctx.drawImage(s.sheet, col * AW + fx, row * AH, AW - rear, AH, dx + fx, dy, AW - rear, AH);
      ctx.drawImage(s.sheet, col * AW + rx, row * AH, rear, AH, dx + rx, dy + wag, rear, AH);
    } else {
      const quiver = -Math.abs(Math.sin(this.time * 6)) * 2;
      ctx.drawImage(s.sheet, col * AW, row * AH, AW, AH, dx, dy + quiver, AW, AH);
    }
    return true;
  }

  /**
   * Llama idle life: a slow chew that lowers the head a pixel on a lazy sine,
   * with a rest between mouthfuls, and an ear flick every seven to thirteen
   * seconds. Llamas are patient about everything, including animation.
   */
  private drawLlamaIdle(
    s: Sprite,
    col: number,
    row: number,
    sx: number,
    sy: number,
    lift: number,
    index: number,
  ): boolean {
    const ctx = this.ctx;
    const dx = sx - Math.floor((AW - S) / 2);
    const dy = sy - (AH - S) + lift;
    const ph = index * 1.73;

    // Ear flick: a brief sideways shiver of the very top of the head.
    const period = 7 + ((index * 2.9) % 6);
    const fc = (this.time + ph * 5) % period;
    if (fc < 0.14) {
      const split = 38;
      const jx = Math.sin(this.time * 60) * 1.5;
      ctx.drawImage(s.sheet, col * AW, row * AH, AW, split, dx + jx, dy, AW, split);
      ctx.drawImage(s.sheet, col * AW, row * AH + split, AW, AH - split, dx, dy + split, AW, AH - split);
      return true;
    }

    // Chew for a while, rest for a while.
    if ((this.time + ph) % 11 < 6.5) {
      const split = 54;
      const jaw = (Math.sin(this.time * 3.4 + ph) * 0.5 + 0.5) * 1.3;
      ctx.drawImage(s.sheet, col * AW, row * AH, AW, split, dx, dy + jaw, AW, split);
      ctx.drawImage(s.sheet, col * AW, row * AH + split, AW, AH - split, dx, dy + split, AW, AH - split);
      return true;
    }
    return false;
  }

  // -- regional sky and ambient signatures ------------------------------
  //
  // Each place gets one small thing that only happens there: kites over
  // Delhi, swifts at a Sicilian dusk, a sail off Zanzibar, dragonflies on
  // the Kerala backwater, steam over the Busan market, a condor on an Andean
  // thermal. A few sprites each, on slow precomputed paths, anchored to what
  // the map actually contains. Rare on purpose: a signature, not a screensaver.

  /** Scan a map once for the things its set-pieces hang from. */
  private regionalAnchors(map: TileMap): RegionAnchors {
    this.freshProps(map);
    let a = this.anchorCache.get(map.id);
    if (a) return a;
    const water: [number, number][] = [];
    const stalls: [number, number][] = [];
    let seaRow = -1;
    let best = 0;
    let seaX0 = 0;
    let seaX1 = 0;
    for (let y = 0; y < map.h; y++) {
      let run = 0;
      for (let x = 0; x < map.w; x++) {
        const t = map.ground(x, y).t;
        if (t === 'water') water.push([x, y]);
        if (t === 'sea') {
          run++;
          if (x === map.w - 1 && run >= best) {
            best = run;
            seaRow = y;
            seaX1 = x;
            seaX0 = x - run + 1;
          }
        } else {
          if (run >= best && run > 0) {
            best = run;
            seaRow = y;
            seaX1 = x - 1;
            seaX0 = x - run;
          }
          run = 0;
        }
        const o = map.object(x, y);
        if (o && STEAMY_KINDS.has(o.t)) stalls.push([x, y]);
      }
    }
    a = { water, stalls, seaRow, seaX0, seaX1 };
    this.anchorCache.set(map.id, a);
    return a;
  }

  /** Dispatch by map id; every branch is a handful of drawImages at most. */
  private drawRegional(map: TileMap, cam: Camera) {
    if (this.reduceMotion) return;
    const id = map.id;
    if (id === 'delhi' || id === 'delhi-rooftop') this.drawKites();
    else if (id === 'sicily') this.drawSwifts();
    else if (id === 'zanzibar') this.drawSail(map, cam);
    else if (id === 'kerala') this.drawDragonflies(map, cam);
    else if (id === 'busan') this.drawMarketSteam(map, cam);
    else if (id === 'village' || id === 'east-road' || id === 'la-bajada') {
      if (id === 'east-road') this.drawPassWind();
      this.drawCondor();
    }
  }

  /**
   * The pass: the wind made visible. Long pale strokes sweep across the
   * pampa the way it is drawn in picture books, and loose ichu blows past
   * low and fast. The road is the windy one, and it used to say so only in
   * words and grey light.
   */
  private drawPassWind() {
    const ctx = this.ctx;
    const t = this.time;
    const day = 1 - this.nightK * 0.7;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const h1 = cellHash(i, 3, 211);
      const h2 = cellHash(i, 7, 223);
      const len = W * (0.18 + h1 * 0.14);
      const p = (t * (0.07 + h2 * 0.04) + h1) % 1;
      const x0 = -len + p * (W + len * 2);
      const y0 = H * (0.12 + ((i * 0.19 + h2 * 0.3) % 0.78));
      const a = Math.sin(p * Math.PI) ** 2 * 0.3 * day;
      if (a < 0.01) continue;
      ctx.strokeStyle = `rgba(255,250,236,${a.toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const amp = 10 + h2 * 12;
      for (let k = 0; k <= 16; k++) {
        const u = k / 16;
        const x = x0 + u * len;
        const y = y0 + Math.sin(u * Math.PI * 2 + t * 1.3 + i) * amp * Math.sin(u * Math.PI);
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
      // Now and then the stroke curls over at its head, a gust turning.
      if (h1 > 0.5) {
        ctx.beginPath();
        ctx.arc(x0 + len + 8, y0 - 6, 9, Math.PI * 0.5, Math.PI * 1.9);
        ctx.stroke();
      }
    }
    // Loose ichu: short golden strands tumbling past, low over the grass.
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 9; i++) {
      const h1 = cellHash(i, 11, 227);
      const h2 = cellHash(i, 13, 229);
      const x = (((t * (90 + h1 * 70) + h2 * W) % (W + 80)) + W + 80) % (W + 80) - 40;
      const y = H * (0.2 + h1 * 0.7) + Math.sin(t * 2.3 + i * 1.7) * 14;
      const rot = t * (3 + h2 * 3) + i;
      ctx.strokeStyle = `rgba(214,178,98,${(0.7 * day).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(rot) * 6, y - Math.sin(rot) * 2.5);
      ctx.lineTo(x + Math.cos(rot) * 6, y + Math.sin(rot) * 2.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Delhi: paper kites high over the rooftops, each on the end of its string. */
  private drawKites() {
    // A goodbye kite in the air has the sky to itself.
    if (this.raining || this.nightK > 0.45 || this.loosed) return;
    const ctx = this.ctx;
    const arts = this.regionalArt.kites;
    const t = this.time;
    for (let i = 0; i < 2; i++) {
      const img = arts[i % arts.length];
      if (!img) continue;
      const sc = i === 0 ? 1.5 : 1.1;
      const x = W * (0.3 + i * 0.42) + Math.sin(t * 0.11 + i * 2.6) * W * 0.12 + Math.cos(t * 0.05 + i) * 26;
      const y = H * (0.1 + i * 0.07) + Math.sin(t * 0.17 + i * 1.3) * H * 0.05;
      const tilt = Math.sin(t * 0.6 + i * 1.9) * 0.2 + Math.sin(t * 0.11 + i * 2.6) * 0.3;
      // The hint of string: slack, falling away toward an unseen rooftop hand.
      ctx.strokeStyle = 'rgba(38,26,16,0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 12 * sc);
      ctx.quadraticCurveTo(x - 34, y + 70, x - 84, y + 150);
      ctx.stroke();
      ctx.save();
      ctx.globalAlpha = (i === 0 ? 0.95 : 0.8) * (1 - this.nightK);
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.drawImage(img, (-img.width * sc) / 2, (-img.height * sc) / 2, img.width * sc, img.height * sc);
      ctx.restore();
    }
  }

  /** The goodbye kite: climbing on its line, then loosed and drifting west. */
  private drawLoosedKite(cam: Camera) {
    const f = this.loosed;
    const img = this.regionalArt.kites[0];
    if (!f || !img) return;
    const ctx = this.ctx;
    const t = this.time;
    const rise = Math.min(1, f.k / 0.4);
    const drift = Math.max(0, (f.k - 0.4) / 0.6);
    const ease = 1 - (1 - rise) ** 2;
    // The climb: up and a little west of the hand, swaying as it bites the wind.
    // The top of the climb is the skyline: just under the top of the view
    // (where the roof's far edge and the domes are), never off it.
    const ax = f.x - 1.2 * TILE;
    const ay = Math.max(cam.y + 1.3 * TILE, f.y - 4.2 * TILE);
    let wx = f.x + (ax - f.x) * ease + Math.sin(rise * Math.PI) * 10;
    let wy = f.y + (ay - f.y) * ease;
    // Loosed: west over the roofs, a little higher, small, then smaller.
    wx -= drift * 9 * TILE;
    wy -= drift * 0.7 * TILE + Math.sin(drift * 5 + t) * 3 * drift;
    const sc = 1.3 * (1 - 0.82 * drift);
    const alpha = drift > 0.8 ? (1 - drift) / 0.2 : 1;
    if (alpha <= 0.01) return;
    const x = (wx - cam.x) * A;
    const y = (wy - cam.y) * A;
    const hx = (f.x - cam.x) * A;
    const hy = (f.y - cam.y) * A;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(38,26,16,0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (drift === 0) {
      // On the line: from the hand to the kite, a slack belly under it.
      ctx.moveTo(hx, hy);
      ctx.quadraticCurveTo((hx + x) / 2 + 10, (hy + y) / 2 + 24, x, y + 10 * sc);
    } else {
      // Let go: the dor trails under it, shorter as it goes.
      const len = 120 * (1 - drift) + 20;
      ctx.moveTo(x, y + 10 * sc);
      ctx.quadraticCurveTo(x + len * 0.3, y + len * 0.5, x + len * 0.6, y + len);
    }
    ctx.stroke();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 1.4) * 0.22 - drift * 0.3);
    ctx.drawImage(img, (-img.width * sc) / 2, (-img.height * sc) / 2, img.width * sc, img.height * sc);
    ctx.restore();
  }

  /** Sicily: two swifts chasing each other in tight loops at dusk. */
  private drawSwifts() {
    if (this.dayT < 0.5 || this.dayT > 0.75) return;
    const ctx = this.ctx;
    const frames = this.regionalArt.swift;
    const t = this.time;
    const cx0 = W * 0.55 + Math.sin(t * 0.05) * W * 0.22;
    const cy0 = H * 0.26 + Math.cos(t * 0.041) * H * 0.07;
    for (let j = 0; j < 2; j++) {
      const ang = t * 2.4 - j * 0.85;
      const rx = 64 + Math.sin(t * 0.7 + j) * 22;
      const x = cx0 + Math.cos(ang) * rx;
      const y = cy0 + Math.sin(ang) * rx * 0.42;
      const img = frames[Math.floor(t * 14 + j * 2) % frames.length];
      if (!img) continue;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.translate(x, y);
      if (Math.sin(ang) > 0) ctx.scale(-1, 1); // face the way it is going
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();
    }
  }

  /** Zanzibar: a distant lateen sail crossing the open water, then gone. */
  private drawSail(map: TileMap, cam: Camera) {
    if (this.nightK > 0.6) return;
    const an = this.regionalAnchors(map);
    if (an.seaRow < 0 || an.seaX1 - an.seaX0 < 10) return;
    const CYCLE = 150;
    const CROSS = 40;
    const t0 = this.ambientDebug ? (this.time % CROSS) : this.time % CYCLE;
    if (t0 > CROSS) return;
    const ci = Math.floor(this.time / CYCLE);
    const flip = cellHash(ci, 5, 907) < 0.5;
    const k = t0 / CROSS;
    const wx = ((flip ? 1 - k : k) * (an.seaX1 - an.seaX0) + an.seaX0) * TILE;
    const wy = an.seaRow * TILE;
    const x = (wx - cam.x) * A;
    const y = (wy - cam.y) * A + Math.sin(this.time * 0.9) * 1.5;
    if (x < -60 || x > W + 60 || y < -60 || y > H + 60) return;
    const ctx = this.ctx;
    const img = this.regionalArt.sail;
    const fade = Math.min(1, t0 / 6, (CROSS - t0) / 6);
    ctx.save();
    ctx.globalAlpha = 0.85 * fade * (1 - this.nightK * 0.5);
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -img.width / 2, -img.height + 6);
    ctx.restore();
  }

  /** Kerala: dragonflies skimming the backwater between rains. */
  private drawDragonflies(map: TileMap, cam: Camera) {
    if (this.raining || this.nightK > 0.35) return;
    const an = this.regionalAnchors(map);
    if (!an.water.length) return;
    const ctx = this.ctx;
    const frames = this.regionalArt.dragonfly;
    const t = this.time;
    for (let i = 0; i < 4; i++) {
      // Spread down the scan order (so down the map), with a hashed nudge:
      // wherever the camera sits over water, one or two are usually in reach.
      const at = ((i + 0.3 + cellHash(i, 11, 811) * 0.4) / 4) * an.water.length;
      const cell = an.water[Math.floor(at)];
      if (!cell) continue;
      const wx = cell[0] * TILE + TILE / 2 + Math.sin(t * 0.8 + i * 2.2) * 20 + Math.sin(t * 3.1 + i) * 4;
      const wy = cell[1] * TILE + TILE / 2 + Math.cos(t * 0.6 + i * 1.4) * 8;
      const x = (wx - cam.x) * A;
      const y = (wy - cam.y) * A - 10;
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      const img = frames[Math.floor(t * 24 + i) % frames.length];
      if (!img) continue;
      // A fleck of shadow keeps it above the water, not floating in it.
      ctx.globalAlpha = 0.14;
      ctx.drawImage(this.shadowBlob, x - 8, y + 14, 16, 6);
      ctx.globalAlpha = 0.95;
      ctx.save();
      ctx.translate(x, y);
      if (Math.cos(t * 0.8 + i * 2.2) < 0) ctx.scale(-1, 1);
      const dw = img.width * 1.7;
      const dh = img.height * 1.7;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Busan: thin steam wisps working over the market stall cluster. */
  private drawMarketSteam(map: TileMap, cam: Camera) {
    const an = this.regionalAnchors(map);
    if (!an.stalls.length) return;
    const ctx = this.ctx;
    const n = Math.min(3, an.stalls.length);
    for (let i = 0; i < n; i++) {
      const cell = an.stalls[Math.floor((i * an.stalls.length) / n)];
      if (!cell) continue;
      const bx = (cell[0] * TILE + TILE / 2 - cam.x) * A;
      const by = (cell[1] * TILE - cam.y) * A;
      if (bx < -60 || bx > W + 60 || by < -60 || by > H + 120) continue;
      for (let p = 0; p < 2; p++) {
        const t = (this.time * 0.22 + p / 2 + i * 0.37) % 1;
        const x = bx + Math.sin(t * 5 + i * 2.3 + p) * (3 + t * 9);
        const y = by - 44 - t * 62;
        const r = 6 + t * 13;
        const a = (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85) * 0.28;
        const puff = this.smokePuffs[(i + p) % this.smokePuffs.length];
        if (!puff || a < 0.01) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Steam off the pots that are always on: Rosa's olla, the galley range.
   * A column of five wisps per pot, the same baked puffs as the chimneys. With
   * reduced motion the wisps hold still rather than vanish, because a line
   * of text may be pointing the player at them.
   */
  private drawPotSteam(map: TileMap, cam: Camera) {
    this.freshProps(map);
    let pots = this.potCache.get(map.id);
    if (!pots) {
      pots = [];
      for (let y = 0; y < map.h; y++) {
        for (let x = 0; x < map.w; x++) {
          const o = map.object(x, y);
          if (o && POT_STEAM_KINDS.has(o.t)) pots.push([x * TILE + TILE / 2, y * TILE + 4, o.t === 'olla' ? 1 : 0]);
        }
      }
      this.potCache.set(map.id, pots);
    }
    if (!pots.length) return;
    const ctx = this.ctx;
    const clock = this.reduceMotion ? 0 : this.time;
    // Indoors the steam meets the deckhead; outdoors it has the whole sky,
    // and a tall column: "follow the steam" has to be seen from the plaza,
    // over a roof, by a player who has never been told where the pot is.
    const indoor = this.mood === 'interior';
    for (let i = 0; i < pots.length; i++) {
      const [lx, ly, olla] = pots[i]!;
      // Rosa's olla is the first thing the game asks you to find: its column
      // climbs high enough to stand in the frame the village opens on.
      const rise = indoor ? 80 : olla ? 560 : 330;
      const n = indoor ? 5 : olla ? 13 : 9;
      const bx = (lx - cam.x) * A;
      const by = (ly - cam.y) * A;
      if (bx < -80 || bx > W + 80 || by < -40 || by > H + rise + 60) continue;
      for (let p = 0; p < n; p++) {
        const t = (clock * (indoor ? 0.22 : 0.16) + p / n + i * 0.29) % 1;
        const x = bx + Math.sin(t * 4.6 + i * 1.7 + p * 2.1) * (3 + t * (indoor ? 14 : 22));
        const y = by - t * rise;
        const r = indoor ? 9 + t * 24 : 10 + t * 34;
        const a = (t < 0.1 ? t / 0.1 : Math.pow(1 - (t - 0.1) / 0.9, 0.75)) * 0.9;
        const puff = this.smokePuffs[(i + p) % this.smokePuffs.length];
        if (!puff || a < 0.01) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
        // Outdoors on pale earth one pass of white is too thin to find: a
        // second, smaller pass thickens the column's heart.
        if (!indoor) ctx.drawImage(puff, x - r * 0.7, y - r * 0.7, r * 1.4, r * 1.4);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Andes: one condor, very high, riding a thermal in slow circles. Rare. */
  private drawCondor() {
    if (this.nightK > 0.4) return;
    const CYC = 160;
    const ON = 48;
    let t0 = this.time % CYC;
    const ci = Math.floor(this.time / CYC);
    // Never in the first cycle: a condor that greets every session is a
    // pigeon. It earns its entrance by being absent a while first.
    let active = ci > 0 && cellHash(ci, 3, 601) < 0.45;
    if (this.ambientDebug) {
      active = true;
      t0 = (t0 % (ON - 12)) + 6;
    }
    if (!active || t0 > ON) return;
    const fade = Math.min(1, t0 / 5, (ON - t0) / 5);
    const ctx = this.ctx;
    const t = this.time;
    const cx0 = W * 0.5 + Math.sin(t * 0.013) * W * 0.28;
    const cy0 = H * 0.24 + Math.cos(t * 0.017) * H * 0.07;
    const ang = t * 0.33;
    const x = cx0 + Math.cos(ang) * 120;
    const y = cy0 + Math.sin(ang) * 44;
    const img = this.regionalArt.condor[Math.sin(t * 0.7) > 0 ? 0 : 1];
    if (!img) return;
    // A shadow trailing far below is the whole altitude cue: it says the
    // bird is a hundred meters up, not hovering over somebody's hat.
    ctx.globalAlpha = 0.07 * fade * this.sunUp;
    ctx.drawImage(this.shadowBlob, x - 26, y + 150, 52, 16);
    ctx.save();
    ctx.globalAlpha = 0.8 * fade * (1 - this.nightK);
    ctx.translate(x, y);
    if (-Math.sin(ang) < 0) ctx.scale(-1, 1); // bank into the direction of travel
    ctx.rotate(Math.sin(t * 0.5) * 0.08);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawParty(cam: Camera) {
    const ctx = this.ctx;
    for (const p of this.party) {
      const k = p.t / p.life;
      const x = (p.x - cam.x) * A;
      const y = (p.y - cam.y) * A;
      ctx.save();
      if (p.kind === 'sparkle') {
        // A twinkle: a four-point star shrinking as it fades.
        const r = (1 - k) * 6 + 1.5;
        ctx.globalAlpha = (1 - k) * (0.6 + Math.sin(p.t * 30) * 0.3);
        ctx.fillStyle = p.hue;
        ctx.translate(x, y);
        ctx.rotate(p.spin + p.t * 2);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const rr2 = i % 2 === 0 ? r : r * 0.4;
          const a2 = (i / 8) * Math.PI * 2;
          ctx.lineTo(Math.cos(a2) * rr2, Math.sin(a2) * rr2);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        // A petal: a tilted teardrop, alpha easing out at the end.
        ctx.globalAlpha = k > 0.75 ? (1 - k) * 4 : 0.9;
        ctx.fillStyle = p.hue;
        ctx.translate(x, y);
        ctx.rotate(p.spin + Math.sin(p.t * 2.4) * 0.8);
        ctx.beginPath();
        ctx.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawPuffs(cam: Camera) {
    const ctx = this.ctx;
    for (const p of this.puffs) {
      const k = p.t / PUFF_DUR;
      const x = (p.x - cam.x) * A;
      const y = (p.y - cam.y) * A - k * 10;
      ctx.save();
      ctx.globalAlpha = 0.35 * (1 - k);
      ctx.fillStyle = '#d6c4a0';
      ctx.beginPath();
      ctx.arc(x - 8 - k * 6, y, 3 + k * 4, 0, Math.PI * 2);
      ctx.arc(x + 8 + k * 6, y - 3, 2.5 + k * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawEmotes(cam: Camera) {
    const ctx = this.ctx;
    for (const e of this.emotes) {
      const [px, py] = e.actor.renderPos();
      const rise = Math.min(1, e.t / 0.12);
      const x = (px - cam.x) * A + S / 2;
      const y = (py - cam.y) * A - 52 - rise * 14;
      // Soft bubble.
      ctx.fillStyle = 'rgba(250,243,228,0.96)';
      ctx.beginPath();
      ctx.roundRect(x - 17, y - 17, 34, 34, 10);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 16);
      ctx.lineTo(x, y + 25);
      ctx.lineTo(x + 5, y + 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = e.kind === '♥' ? '#c1512f' : '#2b2118';
      ctx.font = '600 22px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(e.kind, x, y + 2);
    }
  }

  /**
   * Hearth hours: how strongly the chimneys smoke right now. Cooking happens
   * at dawn and at dusk; midday and deep night the columns die down to zero.
   */
  private hearthK(): number {
    const d = this.dayT;
    const win = (t: number, a: number, b: number, f: number) =>
      Math.max(0, Math.min(1, (t - a) / f, (b - t) / f));
    const dm = d < 0.5 ? d + 1 : d; // unwrap dawn across the midnight seam
    return Math.max(win(dm, 0.955, 1.21, 0.05), win(d, 0.47, 0.76, 0.06));
  }

  /**
   * Where this map's smoke rises from. Authored `smoke` cells win; maps that
   * never declared any get chimneys derived from their hearth-bearing
   * buildings, anchored to the real roofline of each sprite. Found once.
   */
  private chimneysFor(map: TileMap): [number, number][] {
    this.freshProps(map);
    let cells = this.chimneyCache.get(map.id);
    if (cells) return cells;
    cells = map.smoke.map(([ex, ey]) => [ex * TILE + TILE / 2, ey * TILE] as [number, number]);
    if (cells.length === 0) {
      for (let y = 0; y < map.h; y++) {
        for (let x = 0; x < map.w; x++) {
          const o = map.object(x, y);
          if (!o?.tall || !HEARTH_KINDS.has(o.t)) continue;
          const img = this.tiles.tallImage(o.t, x, y);
          if (!img) continue;
          // A fixed spot on the right shoulder of the roof, just below the ridge.
          cells.push([
            x * TILE - img.ox / A + (img.cvs.width / A) * 0.68,
            (y + 1) * TILE - img.cvs.height / A + 6,
          ]);
        }
      }
    }
    this.chimneyCache.set(map.id, cells);
    return cells;
  }

  /** Cookfire smoke: baked wisps rising with a sway, morning and evening only. */
  private drawSmoke(map: TileMap, cam: Camera) {
    if (this.mood === 'interior') return;
    const k = this.hearthK();
    if (k < 0.02) return;
    const ctx = this.ctx;
    const chimneys = this.chimneysFor(map);
    let onScreen = 0;
    for (let i = 0; i < chimneys.length; i++) {
      const cell = chimneys[i];
      if (!cell) continue;
      const bx = (cell[0] - cam.x) * A;
      const by = (cell[1] - cam.y) * A;
      if (bx < -80 || bx > W + 80 || by < -60 || by > H + 160) continue;
      if (++onScreen > 6) break; // wisp cap: never a screen full of smoke
      for (let p = 0; p < 3; p++) {
        const t = (this.time * 0.14 + p / 3 + i * 0.41) % 1;
        const x = bx + Math.sin(t * 4.2 + i * 2 + p * 1.7) * (5 + t * 15);
        const y = by - 4 - t * 128;
        const r = 10 + t * 26;
        const a = (t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88) * 0.5 * k;
        const puff = this.smokePuffs[(i + p) % this.smokePuffs.length];
        if (!puff || a < 0.01) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Slow cloud shade drifting across the land. */
  /**
   * Live weather, by mood. The monsoon actually rains; the garúa actually
   * drifts. Weather is the difference between a backdrop and a place.
   */
  private drawWeather(map: TileMap, cam: Camera) {
    const ctx = this.ctx;
    const mood = this.mood;
    if (this.raining || mood === 'monsoon' || mood === 'sawanrain') {
      // Rain: fast slanted streaks in two depths, plus splash rings on the
      // ground that bloom and vanish. Steady, warm, unbothered.
      for (let layer = 0; layer < 2; layer++) {
        const n = layer === 0 ? 70 : 45;
        const speed = layer === 0 ? 640 : 430;
        const len = layer === 0 ? 26 : 16;
        const alpha = layer === 0 ? 0.34 : 0.2;
        ctx.strokeStyle = `rgba(205,225,235,${alpha})`;
        ctx.lineWidth = layer === 0 ? 1.8 : 1.2;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const h1 = cellHash(i, 101 + layer, 3);
          const h2 = cellHash(i, 137 + layer, 5);
          const fall = (this.time * speed * (0.8 + h2 * 0.4)) % (H + 80);
          const x = ((h1 * (W + 160) + this.time * 60) % (W + 160)) - 80;
          const y = fall - 40;
          ctx.moveTo(x, y);
          ctx.lineTo(x - len * 0.22, y + len);
        }
        ctx.stroke();
      }
      for (let i = 0; i < 12; i++) {
        const h1 = cellHash(i, 173, 7);
        const h2 = cellHash(i, 191, 11);
        const cycle = (this.time * (1.1 + h2 * 0.5) + h1 * 7) % 1;
        const wx = h1 * map.w * TILE;
        const wy = h2 * map.h * TILE;
        const x = (wx - cam.x) * A;
        const y = (wy - cam.y) * A;
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const a = (1 - cycle) * 0.3;
        ctx.strokeStyle = `rgba(220,235,240,${a})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(x, y, 3 + cycle * 9, (3 + cycle * 9) * 0.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (mood === 'garua' || mood === 'premonsoon') {
      // Fog bands sliding sideways, barely there, plus the finest drizzle.
      for (let i = 0; i < 4; i++) {
        const h1 = cellHash(i, 211, 13);
        // Wrapped both ways: the leftward bands go negative a few minutes in,
        // and JS % keeps the sign, which parked them above the canvas for good.
        const P = H * 1.4;
        const wy = ((((h1 * P + this.time * 6 * (i % 2 ? 1 : -1)) % P) + P) % P) - H * 0.2;
        const grad = ctx.createLinearGradient(0, wy - 40, 0, wy + 40);
        grad.addColorStop(0, 'rgba(215,222,226,0)');
        grad.addColorStop(0.5, `rgba(215,222,226,${mood === 'garua' ? 0.1 : 0.06})`);
        grad.addColorStop(1, 'rgba(215,222,226,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, wy - 40, W, 80);
      }
      if (mood === 'garua') {
        ctx.fillStyle = 'rgba(210,222,228,0.4)';
        for (let i = 0; i < 30; i++) {
          const h1 = cellHash(i, 227, 17);
          const h2 = cellHash(i, 241, 19);
          const x = (h1 * W + Math.sin(this.time * 0.8 + i) * 20) % W;
          const y = (h2 * H + this.time * 34 * (0.7 + h1 * 0.5)) % H;
          ctx.fillRect(x, y, 1.6, 3.2);
        }
      }
    }
  }

  private drawClouds(map: TileMap, cam: Camera) {
    const ctx = this.ctx;
    const worldW = map.w * TILE + 260;
    for (let i = 0; i < 3; i++) {
      const h1 = cellHash(i, 31, 7);
      const speed = 7 + h1 * 5;
      const wx = ((h1 * worldW + this.time * speed) % worldW) - 130;
      const wy = h1 * map.h * TILE * 0.8 + Math.sin(this.time * 0.05 + i * 2) * 14;
      const x = (wx - cam.x * 0.92) * A;
      const y = (wy - cam.y * 0.92) * A;
      const r = (55 + h1 * 40) * A;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.42);
      ctx.drawImage(this.cloudPuff, -r, -r, r * 2, r * 2);
      ctx.restore();
    }
  }

  /** Fireflies: slow wanderers with a pulse, out only after dark. */
  private drawFireflies(map: TileMap, cam: Camera) {
    const ctx = this.ctx;
    const worldW = map.w * TILE;
    const worldH = map.h * TILE;
    const strength = Math.min(1, (this.nightK - 0.4) / 0.4);
    for (let i = 0; i < 10; i++) {
      const h1 = cellHash(i, 53, 13);
      const h2 = cellHash(i, 71, 19);
      const wx = h1 * worldW + Math.sin(this.time * 0.5 + i * 2.2) * 26 + Math.sin(this.time * 1.3 + i) * 8;
      const wy = h2 * worldH + Math.cos(this.time * 0.4 + i * 1.7) * 18;
      const x = (((wx % worldW) + worldW) % worldW - cam.x) * A;
      const y = (((wy % worldH) + worldH) % worldH - cam.y) * A;
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const pulse = Math.max(0, Math.sin(this.time * 1.8 + i * 2.6));
      const a = pulse * pulse * strength;
      if (a < 0.05) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(this.fireflyGlow, x - 8, y - 8);
    }
    ctx.globalAlpha = 1;
  }

  /** A few leaves forever on their way somewhere else. */
  private drawLeaves(map: TileMap, cam: Camera) {
    const ctx = this.ctx;
    const worldW = map.w * TILE;
    const worldH = map.h * TILE;
    for (let i = 0; i < 6; i++) {
      const h1 = cellHash(i, 17, 23);
      const h2 = cellHash(i, 29, 41);
      const wx = (h1 * worldW + this.time * (11 + h2 * 8) + Math.sin(this.time * 1.7 + i) * 7) % worldW;
      const wy = (h2 * worldH + this.time * 16) % worldH;
      const x = (wx - cam.x) * A;
      const y = (wy - cam.y) * A;
      if (x < -8 || x >= W || y < -8 || y >= H) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(this.time * 5 + i * 2) * 0.9);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = i % 2 ? '#6e9e5a' : '#a2823f';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Faint sunlit dust drifting on the wind. */
  private drawMotes(map: TileMap, cam: Camera) {
    const ctx = this.ctx;
    const worldW = map.w * TILE;
    const worldH = map.h * TILE;
    for (let i = 0; i < 14; i++) {
      const h1 = cellHash(i, 7, 3);
      const h2 = cellHash(i, 13, 5);
      const wx = (h1 * worldW + this.time * (4 + h2 * 5)) % worldW;
      const wy = (h2 * worldH + this.time * 2 + Math.sin(this.time * 0.8 + i) * 4 + worldH) % worldH;
      const x = (wx - cam.x) * A;
      const y = (wy - cam.y) * A;
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#f2e6d0';
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

const NEVER = () => false;

/** Baked ground chunks: 8x8 tiles each; ~20 cover the view plus margins. */
const GCHUNK = 8;
const GCHUNK_CAP = 30;
/** One baked chunk's side in canvas pixels. */
const GW = GCHUNK * S;
type GroundChunk = {
  cv: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  /** Cells drawn live under the chunk (cx,cy interleaved): open water, and
   * the land cells whose shoreline lets it show through. */
  water: number[];
  /** Which water each of those cells shows, one entry per pair. */
  waterKind: string[];
  /** Bridges: watery but standing over it, drawn live over the chunk. */
  over: number[];
  overKind: string[];
  /** Shore cells (chunk-local px, interleaved) and their masks, for the foam. */
  foam: number[];
  foamMask: HTMLCanvasElement[];
  used: number;
};

/**
 * Bake the ambient flier frames once: tiny painted birds (three wing beats,
 * facing right; the renderer mirrors for the other way) and a butterfly whose
 * frames fold its wings. Gouache shapes, no outlines; they read at sky size.
 */
function bakeFliers(): Record<FlierKind, HTMLCanvasElement[]> {
  const wing = (
    g: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w: number,
    c: string,
  ) => {
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    let nx = -(y1 - y0);
    let ny = x1 - x0;
    const n = Math.hypot(nx, ny) || 1;
    nx /= n;
    ny /= n;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(mx + nx * w, my + ny * w, x1, y1);
    g.quadraticCurveTo(mx - nx * w * 0.5, my - ny * w * 0.5, x0, y0 + 1.5);
    g.closePath();
    g.fill();
  };

  const bird = (
    wCv: number,
    hCv: number,
    body: string,
    belly: string,
    wingC: string,
    wingFar: string,
    beak: string,
    size: number,
  ): HTMLCanvasElement[] => {
    // Three beats: wings up, level, down.
    const TIPS: [number, number][] = [
      [-0.5, -0.85],
      [-1, -0.12],
      [-0.55, 0.75],
    ];
    return TIPS.map(([tx, ty]) => {
      const { cv, g } = surface(wCv, hCv);
      const cx = wCv * 0.52;
      const cy = hCv * 0.56;
      const L = size;
      // Far wing: shorter and darker, mostly lost behind the body.
      wing(g, cx + 3, cy - 2, cx + 3 + tx * L * 0.66, cy - 2 + ty * L * 0.5, L * 0.16, wingFar);
      // Body: a soft teardrop, tail trailing.
      g.fillStyle = body;
      g.beginPath();
      g.ellipse(cx, cy, L * 0.56, L * 0.28, -0.06, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(cx - L * 0.5, cy - L * 0.16);
      g.lineTo(cx - L * 0.88, cy - L * 0.02);
      g.lineTo(cx - L * 0.46, cy + L * 0.15);
      g.closePath();
      g.fill();
      // Belly light.
      g.fillStyle = belly;
      g.beginPath();
      g.ellipse(cx + L * 0.08, cy + L * 0.1, L * 0.4, L * 0.15, -0.05, 0, Math.PI);
      g.fill();
      // Head and beak.
      g.fillStyle = body;
      g.beginPath();
      g.arc(cx + L * 0.56, cy - L * 0.14, L * 0.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = beak;
      g.beginPath();
      g.moveTo(cx + L * 0.72, cy - L * 0.19);
      g.lineTo(cx + L * 0.94, cy - L * 0.1);
      g.lineTo(cx + L * 0.72, cy - L * 0.05);
      g.closePath();
      g.fill();
      // Near wing, the one that sells the beat.
      wing(g, cx + 1, cy - L * 0.06, cx + 1 + tx * L, cy - L * 0.06 + ty * L * 0.9, L * 0.22, wingC);
      // The same soft ink edge every figure in the game wears.
      return outlineSheet(cv, wCv, hCv, 'rgba(38,26,16,0.4)', 1.4);
    });
  };

  const butterfly = (): HTMLCanvasElement[] =>
    // Three beats: open, half, folded; foreshortened by squeezing the lobes.
    [1, 0.55, 0.2].map((open) => {
      const { cv, g } = surface(22, 20);
      const cx = 11;
      const cy = 10;
      for (const sgn of [-1, 1] as const) {
        g.fillStyle = '#e0a94f';
        g.beginPath();
        g.ellipse(cx + sgn * 4.6 * open, cy - 2.4, 4.8 * open, 3.6, sgn * 0.5 * open, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#d18f3c';
        g.beginPath();
        g.ellipse(cx + sgn * 3.6 * open, cy + 2.6, 3.4 * open, 2.6, sgn * -0.4 * open, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(248,240,220,0.8)';
        g.beginPath();
        g.ellipse(cx + sgn * 5.4 * open, cy - 2.8, 1.5 * open, 1.1, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#4a3a28';
      g.beginPath();
      g.ellipse(cx, cy, 1.1, 3.4, 0, 0, Math.PI * 2);
      g.fill();
      return outlineSheet(cv, 22, 20, 'rgba(38,26,16,0.35)', 1.2);
    });

  return {
    gull: bird(46, 34, '#f1efe4', '#dcd8ca', '#e9e7db', '#b9b7ac', '#d9a441', 16),
    songbird: bird(34, 27, '#7d5c38', '#d9a441', '#5c452c', '#4a3826', '#5a4a34', 12),
    pigeon: bird(36, 27, '#98a0b0', '#c4c8d2', '#7e8698', '#5f6678', '#8a7a6a', 12),
    butterfly: butterfly(),
  };
}

/** Two baked smoke wisps: a round breath and a lumpier curl. */
function bakeSmokePuffs(): HTMLCanvasElement[] {
  const puff = (lumpy: boolean): HTMLCanvasElement => {
    const { cv, g } = surface(64, 64);
    const blobAt = (x: number, y: number, r: number, a: number) => {
      const grad = g.createRadialGradient(x, y, 1, x, y, r);
      grad.addColorStop(0, `rgba(240,238,234,${a})`);
      grad.addColorStop(0.6, `rgba(232,230,228,${a * 0.55})`);
      grad.addColorStop(1, 'rgba(232,230,228,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    if (lumpy) {
      blobAt(26, 36, 22, 0.8);
      blobAt(40, 26, 18, 0.7);
      blobAt(34, 42, 14, 0.5);
    } else {
      blobAt(32, 32, 28, 0.85);
    }
    return cv;
  };
  return [puff(false), puff(true)];
}

/**
 * Bake the regional set-piece sprites once. Same gouache idiom as the fliers:
 * soft shapes, a whisper of ink edge, all readable at sky distance.
 */
function bakeRegionalArt(): RegionalArt {
  const kite = (c1: string, c2: string): HTMLCanvasElement => {
    const { cv, g } = surface(26, 30);
    g.beginPath();
    g.moveTo(13, 1);
    g.lineTo(24, 11);
    g.lineTo(13, 24);
    g.lineTo(2, 11);
    g.closePath();
    g.fillStyle = c1;
    g.fill();
    // One bright lune, paper catching the sun.
    g.beginPath();
    g.moveTo(13, 1);
    g.lineTo(24, 11);
    g.lineTo(13, 11);
    g.closePath();
    g.fillStyle = c2;
    g.fill();
    // Spine and spar, the patang's bones.
    g.strokeStyle = 'rgba(38,26,16,0.4)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(13, 1);
    g.lineTo(13, 24);
    g.moveTo(2, 11);
    g.lineTo(24, 11);
    g.stroke();
    // A little tail flick.
    g.strokeStyle = c2;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(13, 24);
    g.quadraticCurveTo(16, 27, 13, 29);
    g.stroke();
    return outlineSheet(cv, 26, 30, 'rgba(38,26,16,0.35)', 1.2);
  };

  const swift = (up: number): HTMLCanvasElement => {
    const { cv, g } = surface(22, 14);
    g.strokeStyle = '#3a332c';
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(4, 7 - up * 4);
    g.quadraticCurveTo(9, 7 + up * 2, 12, 6);
    g.quadraticCurveTo(15, 7 + up * 2, 20, 7 - up * 4);
    g.stroke();
    g.fillStyle = '#3a332c';
    g.beginPath();
    g.ellipse(12, 6.5, 2.6, 1.6, 0, 0, Math.PI * 2);
    g.fill();
    return cv;
  };

  const condor = (dihedral: number): HTMLCanvasElement => {
    const { cv, g } = surface(88, 32);
    const cx = 44;
    const cy = 18;
    g.fillStyle = '#332a22';
    for (const sgn of [-1, 1] as const) {
      g.beginPath();
      g.moveTo(cx, cy);
      g.quadraticCurveTo(cx + sgn * 18, cy - 7 - dihedral * 4, cx + sgn * 34, cy - 5 - dihedral * 6);
      // Fingered wingtips, the condor's signature.
      for (let f = 0; f < 4; f++) {
        const fx = cx + sgn * (34 + f * 2.4);
        g.lineTo(fx, cy - 9 - dihedral * 6 - f * 1.2);
        g.lineTo(fx + sgn * 1.2, cy - 4 - dihedral * 5);
      }
      g.quadraticCurveTo(cx + sgn * 16, cy + 1 - dihedral * 2, cx, cy + 3);
      g.closePath();
      g.fill();
    }
    g.beginPath();
    g.ellipse(cx, cy + 1, 7, 3.4, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(cx - 3, cy + 2);
    g.lineTo(cx, cy + 10);
    g.lineTo(cx + 3, cy + 2);
    g.closePath();
    g.fill();
    // The pale collar that says condor and not crow.
    g.fillStyle = 'rgba(242,238,228,0.85)';
    g.beginPath();
    g.ellipse(cx, cy - 1.6, 3.4, 1.4, 0, 0, Math.PI * 2);
    g.fill();
    return cv;
  };

  const sail = (): HTMLCanvasElement => {
    const { cv, g } = surface(30, 28);
    // The hull, a dark sliver riding the haze line.
    g.fillStyle = '#4a3826';
    g.beginPath();
    g.ellipse(15, 24.5, 9, 2.2, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#4a3826';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(15, 24);
    g.lineTo(15, 4);
    g.stroke();
    // The lateen sail, a curved triangle on a raked yard.
    g.fillStyle = '#f2e6d0';
    g.beginPath();
    g.moveTo(15, 5);
    g.quadraticCurveTo(24, 12, 25, 22);
    g.lineTo(16, 22);
    g.quadraticCurveTo(14, 12, 15, 5);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(74,56,38,0.7)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(15, 5);
    g.quadraticCurveTo(24, 12, 25, 22);
    g.stroke();
    return outlineSheet(cv, 30, 28, 'rgba(38,26,16,0.3)', 1);
  };

  const dragonfly = (shimmer: number): HTMLCanvasElement => {
    const { cv, g } = surface(18, 12);
    g.fillStyle = `rgba(236,248,250,${0.65 - shimmer * 0.25})`;
    for (const [wx, ang] of [[7, -0.5 - shimmer * 0.3], [10, 0.5 + shimmer * 0.3]] as const) {
      g.save();
      g.translate(wx, 5);
      g.rotate(ang);
      g.beginPath();
      g.ellipse(0, -3, 1.6, 4.2, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(0, 3, 1.6, 4.2, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.strokeStyle = '#3f8f8a';
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(3, 6);
    g.lineTo(14, 5.4);
    g.stroke();
    g.fillStyle = '#2f6f6c';
    g.beginPath();
    g.arc(15, 5.3, 1.7, 0, Math.PI * 2);
    g.fill();
    return cv;
  };

  return {
    kites: [kite('#e8556a', '#f2a03c'), kite('#8fcbe8', '#f2e6d0')],
    swift: [swift(1), swift(0.3), swift(-0.6)],
    condor: [condor(0), condor(1)],
    sail: sail(),
    dragonfly: [dragonfly(0), dragonfly(1)],
  };
}

/** One static light pass at full art resolution. */
function makeAtmosphere(
  top: string,
  mid: string,
  bottom: string,
  vigStrength: number,
  glow?: string,
): HTMLCanvasElement {
  const { cv, g } = surface(W, H);
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, top);
  grad.addColorStop(0.5, mid);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  if (glow) {
    const gl = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, H * 0.75);
    gl.addColorStop(0, glow);
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gl;
    g.fillRect(0, 0, W, H);
  }
  const vig = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(16,10,5,${vigStrength})`);
  g.fillStyle = vig;
  g.fillRect(0, 0, W, H);
  return cv;
}

/** The built-in moods every chapter can use without registering anything. */
const BUILT_IN_MOODS: Record<string, MoodPaint> = {
  warm: { top: 'rgba(255,214,140,0.09)', mid: 'rgba(255,214,140,0.02)', bottom: 'rgba(120,80,140,0.06)', vig: 0.3 },
  cool: { top: 'rgba(150,180,215,0.10)', mid: 'rgba(170,190,210,0.03)', bottom: 'rgba(90,110,150,0.07)', vig: 0.34 },
  dusty: { top: 'rgba(255,196,120,0.13)', mid: 'rgba(255,220,160,0.05)', bottom: 'rgba(200,140,90,0.07)', vig: 0.26 },
  interior: {
    top: 'rgba(40,24,12,0.10)',
    mid: 'rgba(0,0,0,0)',
    bottom: 'rgba(30,18,10,0.12)',
    vig: 0.46,
    glow: 'rgba(255,170,80,0.10)',
  },
  // Winter coast: a pearl-grey fog ceiling, sea and sky one color. Flat
  // light, soft vignette, no gold anywhere.
  garua: { top: 'rgba(202,208,214,0.20)', mid: 'rgba(192,199,205,0.11)', bottom: 'rgba(168,180,190,0.10)', vig: 0.2 },
  // Summer coast: hard blue glare off the water, black noon shadows.
  glare: { top: 'rgba(165,215,250,0.10)', mid: 'rgba(255,250,235,0.05)', bottom: 'rgba(255,238,200,0.06)', vig: 0.2 },
};
