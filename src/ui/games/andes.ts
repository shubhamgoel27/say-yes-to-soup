import type { Dir } from '../../engine/input';
import type { AudioBus } from '../../engine/audio';
import { surface, rect, rr, oval, dot, vgrad, shade, glowSpot, softShadow, Rng, type Surface } from '../../art/pix';
import { Scene, mountScene, easeInCubic, easeOutCubic, wobble, calm } from './scene';
import { RUN, coach, freshRun } from './run';
import { type PointPhase, nearestWithin } from './point';
import { keysOrTaps } from '../responsive';
import { offerKeep } from '../keepcopy';

/**
 * The highlands' hands-on verb: the watia earth oven, built with Justina at
 * the terrace edge after the dig.
 *
 * WatiaPanel: three phases, none failable.
 *  1. stack: five clods placed with the arrows and Space; they rise into a
 *     little dome over the papas.
 *  2. fire: rhythm presses feed the mouth of the oven until the clods glow.
 *     Overfeeding is not a mistake, it is a show; Justina just whistles.
 *  3. collapse: one committed press brings the dome down on the papas, which
 *     is the whole point and the best part.
 *
 * Painted as a dusk terrace: real clods with baked ember-glow, heat shimmer,
 * and the dome tumbling down in a golden flash at the end.
 */

type WatiaPhase = 'stack' | 'fire' | 'collapse' | 'dig' | 'done' | 'lost';

/** This game's start flag, for coach(); must match its GameDef in content. */
const WATIA_FLAG = 'watia.start';

/** Dome tiers by slot index: footings, shoulders, crown. The hard telling
 * insists on this order; the story build never checks it. */
const TIER = [0, 0, 1, 1, 2];

/**
 * The hard telling's fire, reached only by replaying. The story fire keeps
 * its old numbers (gain 0.11 per press, decay 0.055/s, patient fuel): none
 * of these constants are read on a first build.
 */
const HARD_DECAY = 0.1; // glow lost per second, fire and collapse both
const HARD_GAIN = 0.1; // per on-beat press; off-beat presses land differently
const BEAT_MIN = 0.35; // a gap under this chokes the fire
const BEAT_MAX = 0.95; // a gap over this is a late press, counted for coaching
/** Story telling: a feed closer than this to the last press smothers, adds nothing. */
const STORY_BEAT_MIN = 0.25;
/**
 * Story fire: about ten heartbeats from first spark to a dome that glows.
 * Each landed feed is one step of the crackle, so a steady hand plays a
 * short rising tune (FIRE_STEPS notes up the region's scale).
 */
const STORY_GAIN = 0.1;
/** Seconds between the feeds a flurry still lands: well behind a heartbeat. */
const FLURRY_LAND = 1.6;
const STORY_DECAY = 0.012;
const FIRE_STEPS = 6;

/**
 * Story stack: five clods of visibly different sizes wait on Justina's pile
 * (id 0 the biggest). The dome forgives any order and nothing ever falls,
 * but a big clod on the crown makes it sway and creak, and only big at the
 * bottom, small on top (TIER, the hard telling's own law) earns the flourish.
 */
const CLOD_K = [1.28, 1.1, 0.94, 0.78, 0.6];
/** The pile beside Justina, where the clods wait their turn. */
const PILE_X = 472;
const PILE_Y = 300;
const PILE_DX = 38;
const CHOKE_LOSS = 0.06; // glow lost when the fire chokes on piled presses
const HARD_FUEL = 20; // seconds of fuel; the glow must peak before it spends
const COLLAPSE_FLOOR = 0.7; // commit above this heat or the papas stay raw

/** Slot positions along the dome arc, in percent of the scene box. */
const SLOTS: { x: number; y: number; s: number }[] = [
  { x: 22, y: 74, s: 30 }, // left footing
  { x: 66, y: 74, s: 30 }, // right footing
  { x: 27, y: 56, s: 26 }, // left shoulder
  { x: 61, y: 56, s: 26 }, // right shoulder
  { x: 44, y: 44, s: 24 }, // the crown
];

/** Percent slots mapped into scene pixels: the dome sits big on the dug row. */
function slotPx(i: number): { x: number; y: number; w: number; h: number } {
  const s = SLOTS[i]!;
  return { x: 145 + s.x * 3.5, y: 272 + (s.y - 74) * 1.9, w: s.s * 3.5, h: s.s * 2.2 };
}

/** Where each clod lands when the dome comes down: a proper heap over the papas. */
function fallenPx(i: number): { x: number; y: number } {
  const p = slotPx(i);
  return { x: p.x + (300 - p.x) * 0.55, y: i === 4 ? 280 : i >= 2 ? 292 : 298 };
}

const FALL_DELAY = [0.3, 0.36, 0.16, 0.22, 0.04];

/** The fallen heap, left to right, for the story's dig: slot indexes by x. */
const DIG_ORDER = [0, 2, 4, 3, 1];

/**
 * Where the k-th dig spot (left to right) sits on the heap. Not the clods'
 * own fallen centres: a footing and the shoulder above it land 8px apart,
 * so the ring on one sat on the other's steam and digging there said "only
 * earth". Five spots spread evenly across the mound, the crown highest,
 * each wide of its neighbour's ring.
 */
function digPx(k: number): { x: number; y: number } {
  const off = Math.abs(k - 2);
  return { x: 240 + k * 30, y: off === 0 ? 282 : off === 1 ? 289 : 296 };
}
const digPxOf = (spot: number) => digPx(Math.max(0, DIG_ORDER.indexOf(spot)));
/** Seconds a fresh phase ignores Space, so presses meant for the last one land nowhere. */
const PHASE_GRACE = 0.5;
/** The story's wait between the dome coming down and the stick being handed over. */
const DIG_WAIT = 1.0;
/** Papas buried under the heap; the story dig finds them by their steam. */
const DIG_PAPAS = 3;


// ------------------------------------------------------------- baked artwork
let bgCache: Surface | null = null;
let emberGlow: HTMLCanvasElement | null = null;
let meterBar: Surface | null = null;
const coldClods: (Surface | null)[] = [null, null, null, null, null];
const hotClods: (Surface | null)[] = [null, null, null, null, null];
let papasCache: Surface | null = null;
let splitPapa: Surface | null = null;

function emberCv(): HTMLCanvasElement {
  if (!emberGlow) {
    const s = surface(160, 160);
    glowSpot(s.g, 80, 80, 78, '#ff8c28', 1);
    emberGlow = s.cv;
  }
  return emberGlow;
}

function bg(): Surface {
  if (bgCache) return bgCache;
  const s = surface(640, 340);
  const g = s.g;
  const rng = new Rng(4021);

  // Dusk sky over the pampa, the sun going down low and gold.
  const sky = g.createLinearGradient(0, 0, 0, 175);
  sky.addColorStop(0, '#9dbfd3');
  sky.addColorStop(0.6, '#e5d3a6');
  sky.addColorStop(1, '#efd9a2');
  g.fillStyle = sky;
  g.fillRect(0, 0, 640, 340);
  glowSpot(g, 512, 104, 74, '#ffe9b0', 0.9);
  dot(g, 512, 104, 16, '#f9edd0');

  // Two quiet birds heading home.
  g.strokeStyle = 'rgba(70,60,50,0.55)';
  g.lineWidth = 1.4;
  for (const [bx, by, sw] of [[150, 46, 5], [172, 56, 4]] as const) {
    g.beginPath();
    g.moveTo(bx - sw, by);
    g.quadraticCurveTo(bx - sw * 0.3, by - sw * 0.8, bx, by);
    g.quadraticCurveTo(bx + sw * 0.3, by - sw * 0.8, bx + sw, by);
    g.stroke();
  }

  // Cordillera veils.
  g.fillStyle = '#8d93b8';
  g.beginPath();
  g.moveTo(0, 170);
  g.lineTo(60, 112);
  g.lineTo(128, 152)
  g.lineTo(196, 100);
  g.lineTo(268, 158);
  g.lineTo(340, 126);
  g.lineTo(430, 170);
  g.lineTo(0, 170);
  g.closePath();
  g.fill();
  g.fillStyle = '#eef0f4';
  g.beginPath();
  g.moveTo(186, 111);
  g.lineTo(196, 100);
  g.lineTo(207, 112);
  g.lineTo(196, 116);
  g.closePath();
  g.fill();
  g.fillStyle = '#a4a9c6';
  g.beginPath();
  g.moveTo(340, 170);
  g.lineTo(470, 106);
  g.lineTo(610, 170);
  g.closePath();
  g.fill();

  // Terraces stepping down toward the viewer.
  const bands = ['#a8a05c', '#96975a', '#7f9152'];
  for (let i = 0; i < 3; i++) {
    const y = 152 + i * 16;
    g.fillStyle = bands[i]!;
    g.beginPath();
    g.moveTo(0, y + 18);
    g.quadraticCurveTo(320, y - 7 + (i % 2) * 9, 640, y + 16);
    g.lineTo(640, y + 40);
    g.lineTo(0, y + 40);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(90,84,40,0.4)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(0, y + 18);
    g.quadraticCurveTo(320, y - 7 + (i % 2) * 9, 640, y + 16);
    g.stroke();
  }

  // The dug row up front: dark turned earth, still holding the day's heat.
  vgrad(g, 0, 202, 640, 138, '#63492b', '#352513');
  g.beginPath();
  g.moveTo(0, 212);
  g.quadraticCurveTo(320, 198, 640, 210);
  g.lineTo(640, 202);
  g.lineTo(0, 202);
  g.closePath();
  g.fillStyle = '#7f9152';
  g.fill();
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = 'rgba(30,20,10,0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 232 + i * 24);
    g.quadraticCurveTo(320, 224 + i * 24, 640, 234 + i * 24);
    g.stroke();
  }
  for (let i = 0; i < 52; i++) {
    const y = 214 + rng.int(120);
    g.globalAlpha = 0.5;
    oval(g, rng.int(640), y, 3 + rng.next() * 4.5, 2 + rng.next() * 2.4, rng.chance(0.5) ? '#6b4a32' : '#4a3620');
  }
  g.globalAlpha = 1;

  // The chakitaqlla leaning where the dig left it.
  g.strokeStyle = '#7a5636';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(58, 330);
  g.lineTo(106, 172);
  g.stroke();
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(78, 264);
  g.lineTo(104, 256);
  g.stroke();
  g.fillStyle = '#6b655c';
  g.beginPath();
  g.moveTo(52, 340);
  g.lineTo(62, 316);
  g.lineTo(72, 323);
  g.lineTo(63, 340);
  g.closePath();
  g.fill();

  // Spare clods waiting in a heap by Justina's feet.
  softShadow(g, 508, 322, 56, 15, 0.3);
  for (const [cx, cy, cr] of [[488, 316, 15], [514, 318, 17], [532, 308, 12], [502, 302, 13]] as const) {
    oval(g, cx, cy, cr, cr * 0.7, '#6b4a32');
    oval(g, cx - cr * 0.25, cy - cr * 0.3, cr * 0.5, cr * 0.3, shade('#6b4a32', 0.14));
  }
  softShadow(g, 583, 322, 34, 10, 0.3);

  // The fire pit: scorched earth ringed with small stones.
  oval(g, 300, 294, 112, 27, '#241a10');
  oval(g, 300, 293, 103, 22, '#19110a');
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    dot(g, 300 + Math.cos(a) * 110, 294 + Math.sin(a) * 24, 3.6, i % 2 ? '#8c8479' : '#6b655c');
  }

  const vig = g.createRadialGradient(320, 170, 160, 320, 170, 390);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(40,26,16,0.28)');
  g.fillStyle = vig;
  g.fillRect(0, 0, 640, 340);

  bgCache = s;
  return s;
}

let justinaCache: Surface | null = null;

/** Justina supervising, hands folded, montera against the dusk. Feet at the sprite's bottom center. */
function justinaCv(): Surface {
  if (justinaCache) return justinaCache;
  const s = surface(76, 118);
  const g = s.g;
  const cx = 38;
  // Pollera skirt, layered, with a golden hem.
  g.fillStyle = '#38506e';
  g.beginPath();
  g.moveTo(cx - 13, 52);
  g.quadraticCurveTo(cx - 24, 96, cx - 26, 112);
  g.lineTo(cx + 26, 112);
  g.quadraticCurveTo(cx + 24, 96, cx + 13, 52);
  g.closePath();
  g.fill();
  rect(g, cx - 26, 106, 52, 4, '#c8a55b');
  rect(g, cx - 25, 98, 50, 2.4, shade('#38506e', -0.3));
  // Lliclla over the shoulders, sky-deep with a stripe.
  g.fillStyle = '#5f9fc4';
  g.beginPath();
  g.moveTo(cx - 15, 28);
  g.quadraticCurveTo(cx - 20, 42, cx - 14, 56);
  g.lineTo(cx + 14, 56);
  g.quadraticCurveTo(cx + 20, 42, cx + 15, 28);
  g.closePath();
  g.fill();
  rect(g, cx - 15, 40, 30, 3, '#c8a55b');
  oval(g, cx, 56, 14, 5, shade('#5f9fc4', -0.25));
  // Folded hands.
  oval(g, cx, 58, 6.5, 4, '#c08050');
  // Head, braids, montera.
  dot(g, cx, 22, 10, '#c08050');
  oval(g, cx - 3, 20, 3, 2, shade('#c08050', 0.18));
  g.strokeStyle = '#20140c';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(cx - 9, 20);
  g.quadraticCurveTo(cx - 13, 36, cx - 11, 50);
  g.moveTo(cx + 9, 20);
  g.quadraticCurveTo(cx + 13, 36, cx + 11, 50);
  g.stroke();
  oval(g, cx, 13, 15, 5.5, '#8a3a2e');
  oval(g, cx, 10, 9, 4, shade('#8a3a2e', 0.12));
  rect(g, cx - 15, 12, 30, 2, shade('#8a3a2e', -0.3));
  justinaCache = s;
  return s;
}

/** Bake one clod twice, cold and ember-hot, from the same lumpy geometry. */
function bakeClod(i: number): void {
  const p = slotPx(i);
  const w = p.w;
  const h = p.h;
  const rng = new Rng(31 + i * 77);
  const lumps: { dx: number; dy: number; r: number }[] = [];
  for (let l = 0; l < 5; l++) {
    lumps.push({ dx: (rng.next() - 0.5) * w * 0.6, dy: (rng.next() - 0.5) * h * 0.44, r: w * (0.2 + rng.next() * 0.14) });
  }
  const cracks: [number, number][][] = [];
  for (let c = 0; c < 3; c++) {
    const pts: [number, number][] = [];
    let x = -w * 0.34;
    let y = (rng.next() - 0.5) * h * 0.4;
    for (let k = 0; k < 4; k++) {
      pts.push([x, y]);
      x += w * 0.22;
      y += (rng.next() - 0.5) * h * 0.36;
    }
    cracks.push(pts);
  }
  const paint = (hot: boolean): Surface => {
    const s = surface(w + 20, h + 20);
    const g = s.g;
    g.translate(w / 2 + 10, h / 2 + 10);
    const base = hot ? '#54291a' : '#6b4a32';
    oval(g, 0, 0, w * 0.48, h * 0.46, base);
    for (const l of lumps) {
      oval(g, l.dx, l.dy, l.r, l.r * 0.72, base);
      oval(g, l.dx - l.r * 0.2, l.dy - l.r * 0.28, l.r * 0.6, l.r * 0.36, shade(base, hot ? 0.22 : 0.16));
    }
    oval(g, 0, h * 0.2, w * 0.4, h * 0.22, shade(base, -0.24));
    if (hot) {
      glowSpot(g, 0, 0, w * 0.5, '#ff8c28', 0.5);
      g.lineCap = 'round';
      for (const pts of cracks) {
        g.strokeStyle = '#ff9a3d';
        g.lineWidth = 2.4;
        g.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const [px, py] = pts[k]!;
          if (k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.stroke();
        for (const [px, py] of pts) dot(g, px, py, 1.8, '#ffd75e');
      }
    } else {
      for (let d = 0; d < 4; d++) dot(g, (rng.next() - 0.5) * w * 0.6, (rng.next() - 0.5) * h * 0.4, 1.6, shade(base, -0.35));
    }
    return s;
  };
  coldClods[i] = paint(false);
  hotClods[i] = paint(true);
}

function clodCv(i: number, hot: boolean): Surface {
  if (!coldClods[i]) bakeClod(i);
  return (hot ? hotClods[i] : coldClods[i])!;
}

/** The three papas waiting in the pit: golden, purple, oca-orange. */
function papasCv(): Surface {
  if (papasCache) return papasCache;
  const s = surface(96, 30);
  const g = s.g;
  const draw = (x: number, y: number, rx: number, ry: number, c: string) => {
    oval(g, x, y, rx, ry, c);
    oval(g, x - rx * 0.28, y - ry * 0.34, rx * 0.5, ry * 0.4, shade(c, 0.2));
    for (let d = 0; d < 3; d++) dot(g, x - rx * 0.5 + d * rx * 0.5, y + (d % 2) * 3 - 1, 1.1, shade(c, -0.35));
  };
  draw(18, 16, 13, 9, '#c9a35f');
  draw(46, 19, 11, 8, '#6a3f66');
  draw(74, 16, 13, 8, '#b8803e');
  papasCache = s;
  return s;
}

/** One papa raked out and split open, steam-ready. */
function splitPapaCv(): Surface {
  if (splitPapa) return splitPapa;
  const s = surface(44, 24);
  const g = s.g;
  oval(g, 13, 14, 11, 8, '#a6813e');
  oval(g, 13, 11, 9.5, 5, '#f0d9a8');
  oval(g, 12, 10, 6, 2.6, '#f9ecca');
  oval(g, 32, 15, 10, 7, '#a6813e');
  oval(g, 32, 12, 8.5, 4.4, '#eed4a0');
  splitPapa = s;
  return s;
}

function meterCv(): Surface {
  if (meterBar) return meterBar;
  const s = surface(200, 10);
  const grad = s.g.createLinearGradient(0, 0, 200, 0);
  grad.addColorStop(0, '#8a4a2e');
  grad.addColorStop(0.6, '#e8722c');
  grad.addColorStop(1, '#ffd75e');
  s.g.fillStyle = grad;
  s.g.beginPath();
  s.g.roundRect(0, 0, 200, 10, 5);
  s.g.fill();
  meterBar = s;
  return s;
}

const WATIA_LEGEND = [
  { keys: ['up', 'down'], does: 'choose a clod from the pile', touch: 'touch a clod on the pile to lift it' },
  { keys: ['left', 'right'], does: 'choose a gap in the dome', touch: 'then touch a gap, or drag the clod into it' },
  { keys: ['space'], does: 'set the clod in it', touch: null },
] as const;
const WATIA_LEGEND_HARD = [
  { keys: ['left', 'right'], does: 'choose a gap in the dome', touch: 'touch a gap in the dome to set a clod in it' },
  { keys: ['space'], does: 'set the clod in it', touch: null },
] as const;
/** The verbs change as the oven does; the legend follows them. */
const FIRE_LEGEND = [{ keys: ['space'], does: 'feed the fire, one press a heartbeat', touch: 'tap the oven to feed the fire, one tap a heartbeat' }] as const;
const COLLAPSE_LEGEND = [{ keys: ['space'], does: 'bring the dome down on the papas', touch: 'tap to bring the dome down on the papas' }] as const;
const DIG_LEGEND = [
  { keys: ['left', 'right'], does: 'choose a spot in the heap', touch: 'touch the heap where the steam leaks to dig' },
  { keys: ['space'], does: 'dig where the steam leaks', touch: null },
] as const;
const DONE_LEGEND = [{ keys: ['space'], does: 'go on' }] as const;

export class WatiaPanel {
  private stage: WatiaPhase = 'stack';
  private placed: boolean[] = [];
  private cursor = 0;
  private glow = 0; // 0..1 the clods' heat
  private best = 0; // highest glow reached, for the overshoot whistle
  private pulse = 0; // fire flicker clock
  private fallen = false;
  private hint = '';
  private onDone: (() => void) | null = null;

  // The telling and its ledger. The counts feed diagnoseFire(), which names
  // the run's dominant timing failure for coach().
  private hard = false;
  private live = false; // an open run that has not ended; catches step-aways
  private fuel = 0; // hard only: seconds spent in the fire phase
  private lastFeed = -1; // pulse-clock time of the previous feed press
  private chokes = 0; // presses piled closer than BEAT_MIN
  private lates = 0; // presses further apart than BEAT_MAX
  private lastLand = -9; // story: pulse-clock time of the last feed that landed
  private feeds = 0; // story: feeds that landed, the crackle's step
  /** Which clod sits in each gap (-1 empty), and what still waits on the pile. */
  private sizes: number[] = [];
  private pile: number[] = [];
  private pick = 0; // index into pile
  private sway = 0; // the dome's creaking sway, 1 at its widest
  private blindDigs = 0; // story: digs in a row on cold earth without moving the ring

  // Visual state only; game logic never reads any of this.
  private scene = new Scene();
  private setHintFn: ((h: string) => void) | null = null;
  private setLegendFn: ((l: readonly { keys: readonly string[]; does: string }[]) => void) | null = null;
  // Story only: the dig, after the dome comes down.
  private buried = new Set<number>(); // heap spots (slot indexes) still hiding a papa
  private digCur = 0; // index into DIG_ORDER
  private found = 0;
  private dugOut = false;
  private dropOff: number[] = [];
  private squash: number[] = [];
  private fallT: number[] = [];
  private flare = 1;
  private popped = false;
  private papaPop = 0;
  /** Each dug papa's hop onto the cloth (0 in the heap, 1 on the cloth), and where it left the heap. */
  private clothHop: { t: number; x: number; y: number }[] = [];
  private doneT = 0;
  private emberAcc = 0;
  private shimmerAcc = 0;
  private steamAcc = 0;
  /** Story: Space is ignored until the pulse clock passes this. */
  private graceUntil = 0;

  constructor(
    private root: HTMLElement,
    private audio: AudioBus,
  ) {}

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /**
   * See GamePanel.phase. The story's dome comes down into a 'done' that is
   * not the end: Space there takes Justina's stick and digs, so until the
   * papas are out it reads 'heap', and Esc on it offers the strip as on any
   * other mid-run beat.
   */
  get phase(): WatiaPhase | 'heap' {
    return this.stage === 'done' && !this.hard && !this.dugOut ? 'heap' : this.stage;
  }

  open(onDone: () => void) {
    this.onDone = onDone;
    freshRun(WATIA_FLAG);
    this.stage = 'stack';
    this.placed = SLOTS.map(() => false);
    this.cursor = 0;
    this.glow = 0;
    this.best = 0;
    this.pulse = 0;
    this.fallen = false;
    this.hard = RUN.hard;
    this.live = true;
    this.fuel = 0;
    this.lastFeed = -1;
    this.chokes = 0;
    this.lates = 0;
    this.lastLand = -9;
    this.feeds = 0;
    // The hard dome lays its clods by the law; the story lets you choose.
    this.sizes = SLOTS.map((_, i) => (this.hard ? i : -1));
    this.pile = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
    this.pick = 0;
    this.sway = 0;
    this.blindDigs = 0;
    this.hint = this.hard
      ? 'Tonight the dome keeps its order: footings, then shoulders, then the crown.'
      : keysOrTaps(
          'Five clods on the pile, big to small. Up and down choose one, left and right choose a gap, Space sets it. Big ones at the bottom.',
          'Five clods on the pile, big to small. Drag one from the pile onto a gap in the dome. Big ones at the bottom.',
        );
    this.root.hidden = false;
    this.scene.restart();
    const ui = mountScene(this.root, 'The Watia', this.scene, this.hard ? WATIA_LEGEND_HARD : WATIA_LEGEND);
    this.setHintFn = ui.setHint;
    this.setLegendFn = ui.setLegend;
    this.buried.clear();
    this.digCur = 2;
    this.found = 0;
    this.dugOut = false;
    const hintEl = this.root.querySelector('.w-hint') as HTMLElement | null;
    if (hintEl) hintEl.style.lineHeight = '1.4'; // a parent zeroes line-height; wrapped hints must not overlap
    this.dropOff = SLOTS.map(() => 0);
    this.squash = SLOTS.map(() => 0);
    this.fallT = SLOTS.map(() => 0);
    this.flare = 1;
    this.popped = false;
    this.papaPop = 0;
    this.clothHop = [];
    this.doneT = 0;
    this.emberAcc = this.shimmerAcc = this.steamAcc = 0;
    this.graceUntil = 0;
  }

  tick(dt: number) {
    if (!this.isOpen) {
      // Stepped away mid-run: leave a lesson for the next how-to card if the
      // run's own data has one to give.
      if (this.live) {
        this.live = false;
        if (this.stage !== 'done' && this.stage !== 'lost') this.coachAbandon();
      }
      return;
    }
    this.pulse += dt;
    this.sway = Math.max(0, this.sway - dt * 0.7);
    if (this.stage === 'fire') {
      this.glow = Math.max(0, this.glow - dt * (this.hard ? HARD_DECAY : STORY_DECAY));
      if (this.hard) {
        this.fuel += dt;
        if (this.fuel >= HARD_FUEL) {
          this.lose(
            this.diagnoseFire(),
            'The fuel spends itself and the clods only blushed. Justina shrugs, warm about it: next fire. Press Space.',
          );
        }
      }
    } else if (this.stage === 'collapse' && this.hard) {
      // The hard telling's collapse window: the heat drains while you admire.
      this.glow = Math.max(0, this.glow - dt * HARD_DECAY);
      if (this.glow < COLLAPSE_FLOOR) {
        this.lose(
          'The dome glowed and you admired it too long; once the clods burn past sunset-red, bring them down within a breath or two.',
          'The blush fades before the dome comes down. Cold earth, raw papas, a lesson. Press Space.',
        );
      }
    }
    const sdt = this.scene.frame(dt, (g) => this.paint(g));
    this.emit(sdt);
    this.setHintFn?.(this.hint);
    this.setLegendFn?.(
      this.stage === 'stack'
        ? this.hard ? WATIA_LEGEND_HARD : WATIA_LEGEND
        : this.stage === 'fire'
          ? FIRE_LEGEND
          : this.stage === 'collapse'
            ? COLLAPSE_LEGEND
            : this.stage === 'dig'
              ? DIG_LEGEND
              : DONE_LEGEND,
    );
  }

  onDir(dir: Dir) {
    if (this.stage === 'dig') {
      this.blindDigs = 0;
      if (dir === 'left' || dir === 'up') this.digCur = Math.max(0, this.digCur - 1);
      if (dir === 'right' || dir === 'down') this.digCur = Math.min(DIG_ORDER.length - 1, this.digCur + 1);
      return;
    }
    if (this.stage !== 'stack') return;
    if (!this.hard && (dir === 'up' || dir === 'down') && this.pile.length > 0) {
      const n = this.pile.length;
      this.pick = (this.pick + (dir === 'up' ? n - 1 : 1)) % n;
      this.audio.select();
      return;
    }
    if (dir === 'left' || dir === 'up') this.cursor = (this.cursor + SLOTS.length - 1) % SLOTS.length;
    if (dir === 'right' || dir === 'down') this.cursor = (this.cursor + 1) % SLOTS.length;
  }

  /** Big at the bottom, small on top: every gap holds a clod no bigger than the one beneath. */
  get trueStack(): boolean {
    for (let a = 0; a < SLOTS.length; a++) {
      for (let b = 0; b < SLOTS.length; b++) {
        if ((TIER[a] ?? 0) < (TIER[b] ?? 0) && (this.sizes[a] ?? 0) > (this.sizes[b] ?? 0)) return false;
      }
    }
    return true;
  }

  /** The clod the story hand holds over the dome: the one picked on the pile. */
  get held(): number {
    return this.pile[Math.min(this.pick, this.pile.length - 1)] ?? -1;
  }

  /** Story: set the picked clod in the gap, and let the dome have its say. */
  private setStory(slot: number): string {
    const id = this.held;
    this.pile.splice(this.pile.indexOf(id), 1);
    this.pick = Math.min(this.pick, Math.max(0, this.pile.length - 1));
    this.sizes[slot] = id;
    const tier = TIER[slot] ?? 0;
    const n = this.placed.filter((p) => p).length;
    if (tier === 2 && id <= 1) {
      // A boulder on the crown: the whole dome sways and creaks, and holds.
      this.sway = 1;
      this.audio.bump();
      this.scene.wobble(5);
      return 'The crown takes a boulder, and the whole dome creaks and sways. It holds. Justina raises one eyebrow.';
    }
    if (tier === 0 && id >= 3) return 'It sits, a little lost down there in the footing. The dome forgives it; Justina\'s eyebrow does not.';
    if (tier === 1 && id === 4) return 'The smallest clod, up on a shoulder. It holds, like a pebble holds.';
    return (['Good. It holds.', 'Snug. The earth grips the earth.', 'It settles with a sound like a nod.', 'Solid. The dome is nearly a dome.'][n - 1] ?? 'It holds.') as string;
  }

  onAction() {
    // The story's phase changes swallow a mashing hand's leftover presses:
    // a flurry that finished the fire must not also drop the dome, take the
    // stick and dig a blind hole before the player has read a word.
    if (!this.hard && this.pulse < this.graceUntil) return;
    if (this.stage === 'stack') {
      if (this.placed[this.cursor]) {
        this.audio.bump();
        this.hint = 'That one is set. The dome wants a gap filled, not a clod polished.';
        const slot = this.cursor;
        this.scene.tween(1, 0, 0.25, easeOutCubic, (v) => (this.squash[slot] = v * 0.5));
      } else if (
        this.hard &&
        SLOTS.some((_, i) => (TIER[i] ?? 0) < (TIER[this.cursor] ?? 0) && !this.placed[i])
      ) {
        // Hard telling: nothing under it yet, so the clod rolls back off.
        this.audio.bump();
        this.hint = 'It rolls off; nothing holds it yet. Footings, then shoulders, then the crown.';
        const slot = this.cursor;
        this.scene.tween(1, 0, 0.3, easeOutCubic, (v) => (this.squash[slot] = v * 0.5));
        const p = slotPx(slot);
        this.scene.burst(p.x, p.y + p.h * 0.3, {
          n: calm() ? 3 : 6, kind: 'puff', color: 'rgba(150,116,80,0.45)', speed: 45, grav: -8, life: 0.5, size: 3.5,
        });
      } else {
        const slot = this.cursor;
        this.placed[slot] = true;
        this.audio.dig();
        this.animPlace(slot);
        const left = this.placed.filter((p) => !p).length;
        if (this.hard) {
          this.hint =
            left > 0
              ? `Good. It holds. ${left} more and the little house has a roof.`
              : 'A dome! Crooked, and standing anyway. Now the fire goes in the mouth.';
        } else {
          this.hint = this.setStory(slot);
          // The hand moves on to the next open gap by itself.
          for (let k = 1; k <= SLOTS.length && left > 0; k++) {
            const nx = (slot + k) % SLOTS.length;
            if (!this.placed[nx]) {
              this.cursor = nx;
              break;
            }
          }
        }
        if (left === 0) {
          this.stage = 'fire';
          this.glow = 0.12;
          this.hint = this.hard
            ? 'Feed the fire on a true heartbeat: not a flurry, not a lull, before the fuel spends.'
            : this.trueStack
              ? keysOrTaps(
                  'Big at the bottom, small on top, and the dome sits like it grew there. Now the fire: Space with the flame, steady as a heartbeat.',
                  'Big at the bottom, small on top, and the dome sits like it grew there. Now the fire: tap the oven with the flame, steady as a heartbeat.',
                )
              : keysOrTaps(
                  'A dome! Crooked, and standing anyway. Now the fire: Space with the flame, steady as a heartbeat.',
                  'A dome! Crooked, and standing anyway. Now the fire: tap the oven with the flame, steady as a heartbeat.',
                );
        }
      }
    } else if (this.stage === 'fire') {
      if (!this.hard) {
        // The story fire forgives a slow hand, never a flurry: presses piled
        // on top of each other smother the mouth and add nothing.
        const gap = this.lastFeed < 0 ? 1 : this.pulse - this.lastFeed;
        this.lastFeed = this.pulse;
        // Even a flurry lands a clod now and then (every FLURRY_LAND
        // seconds), so a mashing hand is slow, never stuck.
        if (gap < STORY_BEAT_MIN && this.pulse - this.lastLand < FLURRY_LAND) {
          this.chokes++;
          if (this.chokes % 4 === 1) {
            this.scene.burst(300, 254, {
              n: calm() ? 2 : 5, kind: 'puff', color: 'rgba(120,110,100,0.5)', speed: 36, grav: -60, life: 0.6, size: 4,
            });
          }
          this.hint =
            this.chokes >= 6
              ? 'Justina laughs and fans the smoke away. "You are feeding it like a dog feeds itself. One clod a heartbeat, wawa."'
              : 'Too quick; the clods smother the flame. Steady presses, like a heartbeat.';
          return;
        }
        this.lastLand = this.pulse;
      }
      if (this.hard) {
        const gap = this.lastFeed < 0 ? -1 : this.pulse - this.lastFeed;
        this.lastFeed = this.pulse;
        if (gap >= 0 && gap < BEAT_MIN) {
          // Piled presses choke the mouth: smoke, and the glow slips back.
          this.chokes++;
          this.glow = Math.max(0.05, this.glow - CHOKE_LOSS);
          this.audio.bump();
          this.scene.burst(300, 254, {
            n: calm() ? 3 : 7, kind: 'puff', color: 'rgba(120,110,100,0.55)', speed: 40, grav: -60, life: 0.7, size: 4.5,
          });
          this.hint = 'Too quick; the fire chokes on the pile. One press each heartbeat.';
          return;
        }
        if (gap > BEAT_MAX) this.lates++;
      }
      this.glow = Math.min(1.35, this.glow + (this.hard ? HARD_GAIN : STORY_GAIN));
      this.best = Math.max(this.best, this.glow);
      if (this.hard) this.audio.weaveNote(Math.floor(this.glow * 6));
      else {
        // The crackle climbs one step a heartbeat: a steady hand plays a tune.
        this.audio.weaveNote(Math.min(FIRE_STEPS - 1, Math.round((this.feeds * (FIRE_STEPS - 1)) / 9)));
        this.feeds++;
      }
      this.animFeed();
      if (this.glow >= 1) {
        this.stage = 'collapse';
        this.graceUntil = this.pulse + PHASE_GRACE;
        this.scene.flash('#ffb45e', 0.25);
        this.hint =
          this.best > 1.2
            ? 'Justina whistles, long and low. The clods are practically stars. Space: bring it all down on the papas.'
            : !this.hard && this.chokes === 0
              ? 'The clods glow like a small sunset, fed on a true heartbeat. Justina lays her stick across her knees and watches it glow with you. Space: bring it down.'
              : 'The clods glow like a small sunset. Space: bring the dome down on the papas.';
      } else if (this.glow > 0.75) {
        this.hint = 'Almost. The clods are blushing. Keep the rhythm.';
      } else if (!this.hard && this.feeds >= 4) {
        this.hint = 'The cracks light up between the clods. The fire sings a step higher each heartbeat.';
      } else {
        this.hint = 'The fire eats and asks for more. Steady presses, like a heartbeat.';
      }
    } else if (this.stage === 'collapse') {
      this.fallen = true;
      this.stage = 'done';
      this.graceUntil = this.pulse + DIG_WAIT;
      this.audio.stinger();
      this.animCollapse();
      if (this.hard) offerKeep(this.scene, 'watia');
      if (!this.hard && this.trueStack) this.scene.flash('#ffc46a', 0.45); // the warmer glow, earned
      const wait = keysOrTaps(
        ' Justina makes you wait the length of a long song, then hands you a stick. Space, and dig.',
        ' Justina makes you wait the length of a long song, then hands you a stick. Touch the earth where it steams, and dig.',
      );
      this.hint = this.hard
        ? 'WHUMP. Earth over embers over papas. The field is cooking its own. Press Space.'
        : this.chokes >= 6
          ? `WHUMP. Earth over embers over papas. Justina is still fanning your smoke out of her braid, grinning.${wait}`
          : this.trueStack
            ? `WHUMP. Big ones at the bottom, small on top, and it comes down like a folded blanket: not one clod wasted on the way.${wait}`
            : `WHUMP. Earth over embers over papas. The field is cooking its own.${wait}`;
    } else if (this.stage === 'done' && !this.hard && !this.dugOut) {
      // The story's last beat: the papas come out the way they went in, by hand.
      this.dugOut = true;
      this.stage = 'dig';
      this.buried.clear();
      const spots = [...DIG_ORDER].sort(() => Math.random() - 0.5);
      for (const i of spots.slice(0, DIG_PAPAS)) this.buried.add(i);
      this.graceUntil = this.pulse + PHASE_GRACE;
      this.hint = 'The heap breathes. Three wisps of steam leak out of it: move the ring onto one and dig. Where nothing steams, it is only earth.';
    } else if (this.stage === 'dig') {
      const spot = DIG_ORDER[this.digCur] ?? 0;
      const f = digPx(this.digCur);
      if (this.buried.has(spot)) {
        this.blindDigs = 0;
        this.buried.delete(spot);
        this.found++;
        // Out of the heap and onto the cloth with a hop, so the cloth fills
        // one find at a time instead of standing there before the dig.
        const hop = { t: calm() ? 1 : 0, x: f.x, y: f.y };
        this.clothHop.push(hop);
        if (!calm()) this.scene.tween(0, 1, 0.45, easeOutCubic, (v) => (hop.t = v));
        this.audio.dig();
        this.audio.weaveNote(this.found + 2);
        this.scene.burst(f.x, f.y, { n: calm() ? 4 : 10, kind: 'puff', color: 'rgba(255,250,240,0.6)', speed: 50, grav: -50, life: 0.8, size: 5 });
        if (!calm()) this.scene.thump(2, 0.02);
        if (this.found >= DIG_PAPAS) {
          this.stage = 'done';
          this.popTithe();
          this.audio.served();
          offerKeep(this.scene, 'watia');
          this.scene.flash('#ffd98a', 0.3);
          this.hint =
            this.chokes >= 6
              ? 'Three papas onto the cloth, ash-skinned and steaming, and a little smoky from your fire. Justina breaks one open and hands you half: "Next time, a heartbeat, wawa. Eat." Press Space.'
              : 'Three papas onto the cloth, ash-skinned and steaming. Justina breaks one open with her thumbs and hands you half, too hot to hold, and you hold it anyway. Press Space.';
        } else {
          this.hint = this.found === 1 ? 'A papa, black-skinned and smoking. Another wisp, a little further along.' : 'Two. The last one is still breathing somewhere in the heap.';
        }
      } else {
        this.audio.bump();
        this.scene.burst(f.x, f.y + 4, { n: calm() ? 2 : 5, kind: 'puff', color: 'rgba(140,105,70,0.5)', speed: 40, grav: -10, life: 0.5, size: 4 });
        this.hint = 'Only earth here, still warm, and no steam. Move the ring onto a wisp.';
        this.blindDigs++;
        if (this.blindDigs >= 2) {
          // A stick that keeps digging the same cold earth gets steered: Justina
          // taps the heap one spot nearer the steam. Slower than looking, never stuck.
          let best = this.digCur;
          let bestD = Infinity;
          DIG_ORDER.forEach((spot, i) => {
            if (this.buried.has(spot) && Math.abs(i - this.digCur) < bestD) {
              bestD = Math.abs(i - this.digCur);
              best = i;
            }
          });
          this.digCur += Math.sign(best - this.digCur);
          this.hint = 'Only earth. Justina taps the heap with her stick, one spot over: "There. Where it breathes."';
        }
      }
    } else if (this.stage === 'done' || this.stage === 'lost') {
      this.live = false;
      this.root.hidden = true;
      const done = this.onDone;
      this.onDone = null;
      done?.();
    }
  }

  /**
   * On glass the finger is the cursor: touch a gap in the dome and lifting
   * sets the clod in it (Space's rules, hard telling's footings and all);
   * touch the heap where it steams and lifting digs there. While the fire
   * or the collapse wants a beat, a touch anywhere on the scene is Space,
   * landing on the touch, as a heartbeat should. A finished oven answers
   * the compass.
   */
  onPoint(u: number, v: number, phase: PointPhase): boolean {
    const x = u * this.scene.W;
    const y = v * this.scene.H;
    const stage = this.phase;
    if (stage === 'fire' || stage === 'collapse' || stage === 'heap') {
      if (phase === 'down') this.onAction();
      return true;
    }
    if (stage === 'stack') {
      // The story's pile: touch a clod to lift it, then a gap; or carry it
      // there and let go over the gap.
      const onPile = this.hard ? -1 : nearestWithin(this.pile.map((_, j) => this.pileAt(j)), x, y, 22);
      if (phase === 'down') {
        this.carrying = onPile >= 0;
        if (this.carrying) {
          if (onPile !== this.pick) this.audio.select();
          this.pick = onPile;
          return true;
        }
      }
      const i = nearestWithin(SLOTS.map((_, k) => slotPx(k)), x, y, 60);
      if (phase === 'down' && i < 0) return false;
      if (i >= 0) this.cursor = i;
      if (phase === 'up') {
        if (i >= 0) this.onAction();
        this.carrying = false;
      }
      return true;
    }
    if (stage === 'dig') {
      const k = nearestWithin(DIG_ORDER.map((_, j) => digPx(j)), x, y, 45);
      if (phase === 'down' && k < 0) return false;
      if (k >= 0) this.digCur = k;
      if (phase === 'up' && k >= 0) this.onAction();
      return true;
    }
    return false;
  }

  /** A finger lifted a clod off the pile and has not let go yet. */
  private carrying = false;

  /** Where the j-th clod waits on Justina's pile (paintPile draws it there). */
  private pileAt(j: number): { x: number; y: number } {
    return { x: PILE_X + j * PILE_DX - ((this.pile.length - 1) * PILE_DX) / 2, y: PILE_Y };
  }

  /** End a hard run short: record the lesson, cool the scene, wait for Space. */
  private lose(coachLine: string, hint: string) {
    this.stage = 'lost';
    coach(WATIA_FLAG, coachLine);
    this.audio.bump();
    this.scene.burst(300, 260, {
      n: calm() ? 4 : 9, kind: 'puff', color: 'rgba(130,120,110,0.5)', speed: 45, grav: -50, life: 0.9, size: 5,
    });
    this.hint = hint;
  }

  /** Name the fire's dominant timing failure from this run's own counts. */
  private diagnoseFire(): string {
    if (this.chokes > this.lates && this.chokes > 0) {
      return `The fire choked ${this.chokes === 1 ? 'once' : `${this.chokes} times`} on presses piled too close; it wants one press per heartbeat, steady, not a handful at once.`;
    }
    if (this.lates > 0) {
      return 'Your presses drifted a beat or more apart and the glow bled out between them; keep the heartbeat unbroken and it will climb past red.';
    }
    return 'The glow climbed but the fuel outran it; start the heartbeat sooner and do not stop to watch the clods blush.';
  }

  /** A run walked away from mid-phase still owes its lesson, if it has one. */
  private coachAbandon() {
    if (this.stage === 'fire') {
      if (this.hard && (this.chokes > 0 || this.lates > 0)) {
        coach(WATIA_FLAG, this.diagnoseFire());
      } else if (this.best > 0.2) {
        coach(WATIA_FLAG, 'The clods were already warming when you stepped away; steady presses, like a heartbeat, and they blush past red.');
      }
    } else if (this.stage === 'collapse') {
      coach(WATIA_FLAG, 'The dome was glowing and ready; one committed press brings it down on the papas.');
    }
  }

  // ------------------------------------------------------- animation triggers

  private animPlace(i: number) {
    this.dropOff[i] = -120;
    this.scene.tween(-120, 0, 0.3, easeInCubic, (v) => (this.dropOff[i] = v), () => {
      if (!calm()) this.scene.thump(3, 0.03);
      this.squash[i] = 1;
      this.scene.tween(1, 0, 0.32, easeOutCubic, (v) => (this.squash[i] = v));
      const p = slotPx(i);
      this.scene.burst(p.x, p.y + p.h * 0.3, {
        n: calm() ? 4 : 9, kind: 'puff', color: 'rgba(150,116,80,0.55)', speed: 55, grav: -10, life: 0.6, size: 4,
      });
    });
  }

  private animFeed() {
    this.flare = 1.55;
    this.scene.tween(1.55, 1, 0.35, easeOutCubic, (v) => (this.flare = v));
    if (!calm()) this.scene.thump(1.6, 0.02);
    this.scene.burst(300, 248, {
      n: calm() ? 3 : 8, kind: 'spark', color: '#ffcf6a', speed: 65, grav: -110, life: 0.55, size: 2.4,
    });
  }

  /** The dome comes down clod by clod, crown first, then the golden reveal. */
  private animCollapse() {
    for (let i = 0; i < SLOTS.length; i++) {
      const idx = i;
      this.scene.tween(0, 1, FALL_DELAY[i] ?? 0.2, easeInCubic, () => {}, () => {
        this.scene.tween(0, 1, 0.32, easeInCubic, (v) => (this.fallT[idx] = v), () => {
          const f = fallenPx(idx);
          if (idx === 4 && !calm()) this.scene.thump(6, 0.08);
          this.scene.burst(f.x, f.y + 8, {
            n: calm() ? 4 : 10, kind: 'puff', color: 'rgba(140,105,70,0.6)', speed: 70, grav: -8, life: 0.7, size: 5,
          });
          this.scene.burst(f.x, f.y, { n: calm() ? 2 : 6, kind: 'spark', color: '#ffb347', speed: 90, grav: 60, life: 0.5, size: 2.2 });
        });
      });
    }
    this.scene.flash('#ffdf9a', 0.35);
    // After the dust, one papa tumbles out for the cook's tithe. In the
    // story the heap keeps all of them for the dig (a papa already on the
    // cloth said "no need to dig"); Justina breaks hers open at the end.
    this.scene.tween(0, 1, 1.05, easeInCubic, () => {}, () => {
      if (this.hard) this.popTithe();
    });
  }

  /** The golden reveal: one papa out and split, steaming. */
  private popTithe() {
    this.popped = true;
    this.scene.flash('#ffd98a', 0.4);
    if (!calm()) this.scene.thump(3, 0.04);
    this.scene.burst(316, 288, { n: calm() ? 5 : 12, kind: 'spark', color: '#ffd75e', speed: 110, grav: 140, life: 0.7, size: 2.6 });
    this.scene.tween(0, 1, 0.6, easeOutCubic, (v) => (this.papaPop = v));
  }

  private emit(sdt: number) {
    if (sdt <= 0) return;
    const q = calm() ? 0.4 : 1;
    if (this.stage === 'fire' || this.stage === 'collapse') {
      this.emberAcc += sdt * (1.5 + this.glow * 4.5) * q;
      while (this.emberAcc > 1) {
        this.emberAcc -= 1;
        this.scene.burst(282 + Math.random() * 36, 244, { n: 1, kind: 'spark', color: '#ffcf6a', speed: 26, grav: -85, life: 0.8, size: 2 });
      }
      this.shimmerAcc += sdt * (2 + this.glow * 3) * q;
      while (this.shimmerAcc > 1) {
        this.shimmerAcc -= 1;
        this.scene.waft(230 + Math.random() * 140, 186, 'rgba(255,236,200,0.14)', 14);
      }
    } else if (this.stage === 'dig') {
      this.steamAcc += sdt * 3.2 * q;
      while (this.steamAcc > 1) {
        this.steamAcc -= 1;
        for (const i of this.buried) {
          const f = digPxOf(i);
          // Narrow and bright, so each wisp reads as its own spot.
          if (Math.random() < 0.8) this.scene.waft(f.x + (Math.random() - 0.5) * 4, f.y - 2, 'rgba(255,253,248,0.8)', 8);
        }
      }
    } else if (this.stage === 'done') {
      this.doneT += sdt;
      this.steamAcc += sdt * 2.6 * q;
      while (this.steamAcc > 1) {
        this.steamAcc -= 1;
        this.scene.waft(258 + Math.random() * 84, 268, 'rgba(255,252,244,0.4)', 8);
        if (this.popped && this.papaPop >= 1) this.scene.waft(426 + Math.random() * 12, 288, 'rgba(255,252,244,0.45)', 5);
      }
    }
  }

  // ----------------------------------------------------------------- painting

  private paint(g: CanvasRenderingContext2D) {
    const time = this.scene.time;
    g.drawImage(bg().cv, 0, 0);

    // Justina keeps watch by the clod pile, swaying just enough to be alive.
    const jd = justinaCv();
    g.save();
    g.translate(583, 322);
    g.rotate(Math.sin(time * 1.1) * 0.02);
    g.drawImage(jd.cv, -jd.cv.width / 2, -jd.cv.height + 4);
    g.restore();

    const heat = Math.min(1, this.glow);
    const emberFade = this.stage === 'done' ? Math.max(0.3, 1 - this.doneT * 0.12) : 1;

    // The baked ember glow breathing behind the whole oven.
    if (this.stage !== 'stack') {
      const r = 135 + heat * 70 + Math.sin(this.pulse * 5) * 7;
      g.globalAlpha = (0.2 + heat * 0.45) * emberFade;
      g.drawImage(emberCv(), 300 - r, 252 - r * 0.62, r * 2, r * 1.24);
      g.globalAlpha = 1;
    }

    // Papas in the pit, until the earth takes them.
    if (!this.fallen) g.drawImage(papasCv().cv, 238, 273, 124, 39);

    if (this.stage === 'stack') this.paintGhosts(g, time);
    if (this.fallen) {
      const settle = Math.min(1, (this.fallT[0] ?? 0) + (this.fallT[1] ?? 0));
      g.globalAlpha = settle * 0.9;
      oval(g, 300, 299, 118, 28, '#4a3521');
      g.globalAlpha = 1;
    }
    this.paintClods(g, heat, emberFade);
    if (this.stage === 'fire' || this.stage === 'collapse') this.paintFlame(g, time);
    if (this.stage === 'stack') this.paintCursor(g, time);
    if (this.stage === 'stack' && !this.hard) this.paintPile(g, time);
    if (this.popped) this.paintPoppedPapa(g);
    if (this.stage === 'fire') this.paintMeter(g);
    if (this.stage === 'dig') this.paintDig(g, time);
    if (this.found > 0) this.paintCloth(g);
  }

  /** The dig cursor: a stick's ring on the heap, wherever the hand is. */
  private paintDig(g: CanvasRenderingContext2D, time: number) {
    const f = digPx(this.digCur);
    g.strokeStyle = '#f4d06f';
    g.lineWidth = 2.4;
    g.beginPath();
    g.ellipse(f.x, f.y + 2, 13 + Math.sin(time * 5) * 1.2, 7 + Math.sin(time * 5) * 0.6, 0, 0, Math.PI * 2);
    g.stroke();
  }

  /** The cloth by the row where the dug papas cool. */
  private paintCloth(g: CanvasRenderingContext2D) {
    oval(g, 470, 318, 46, 11, '#b8443a');
    oval(g, 470, 316, 42, 9, '#d0603f');
    for (let k = 0; k < this.found; k++) {
      const hop = this.clothHop[k];
      const t = hop?.t ?? 1;
      const tx = 446 + k * 24;
      const x = hop ? hop.x + (tx - hop.x) * t : tx;
      const y = hop ? hop.y + (311 - hop.y) * t - Math.sin(Math.PI * t) * 40 : 311;
      oval(g, x, y, 10, 7, '#3b2a1e');
      oval(g, x - 2, y - 2, 4.5, 2.6, '#6a5240');
    }
  }

  private paintGhosts(g: CanvasRenderingContext2D, time: number) {
    for (let i = 0; i < SLOTS.length; i++) {
      if (this.placed[i]) continue;
      const p = slotPx(i);
      const cur = i === this.cursor;
      if (cur) {
        g.globalAlpha = 0.35 + 0.15 * Math.sin(time * 5);
        g.drawImage(emberCv(), p.x - p.w * 0.7, p.y - p.w * 0.7, p.w * 1.4, p.w * 1.4);
        g.globalAlpha = 1;
      }
      g.save();
      g.setLineDash([7, 6]);
      g.lineDashOffset = cur ? -time * 14 : 0;
      g.strokeStyle = cur ? '#f4d06f' : 'rgba(255,246,230,0.4)';
      g.lineWidth = cur ? 2.4 : 1.8;
      // The gap in hand previews the clod about to go in it.
      const heldK = cur && !this.hard && this.held >= 0 ? CLOD_K[this.held] ?? 1 : 1;
      const sc = (cur ? 1 + 0.04 * Math.sin(time * 5) : 1) * heldK;
      g.beginPath();
      g.ellipse(p.x, p.y, p.w * 0.48 * sc, p.h * 0.44 * sc, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  }

  private paintClods(g: CanvasRenderingContext2D, heat: number, emberFade: number) {
    for (let i = 0; i < SLOTS.length; i++) {
      if (!this.placed[i]) continue;
      const p = slotPx(i);
      const f = fallenPx(i);
      const ft = this.fallT[i] ?? 0;
      const x = p.x + (f.x - p.x) * ft;
      const y = p.y + (f.y - p.y) * ft + (this.dropOff[i] ?? 0);
      const sq = this.squash[i] ?? 0;
      const cold = clodCv(i, false);
      const hot = clodCv(i, true);
      const shadowK = Math.max(0, 1 - Math.abs(this.dropOff[i] ?? 0) / 120);
      oval(g, x, p.y + (f.y - p.y) * ft + p.h * 0.42, p.w * 0.5 * shadowK, p.h * 0.16 * shadowK, 'rgba(20,12,6,0.35)');
      // The dome sways about its footings when the crown is too heavy.
      const swayX = this.sway * (TIER[i] ?? 0) * 3.2 * Math.sin(this.pulse * 9);
      const k = CLOD_K[this.sizes[i] ?? i] ?? 1;
      g.save();
      g.translate(x + swayX, y);
      if (ft > 0 && ft < 1) g.rotate((i % 2 ? 1 : -1) * 0.35 * ft);
      g.scale((1 + sq * 0.22) * k, (1 - sq * 0.26) * k);
      g.drawImage(cold.cv, -cold.cv.width / 2, -cold.cv.height / 2);
      const flick = 0.85 + 0.15 * Math.sin(this.pulse * 7 + i * 1.7);
      // Story: the cracks light one clod per two heartbeats, footings first.
      const lit = this.hard || this.stage !== 'fire' ? 1 : Math.max(0, Math.min(1, this.feeds / 2 - i));
      const warm = !this.hard && this.trueStack ? 1.15 : 1;
      const hotA = Math.min(1, heat * flick * emberFade * lit * warm) * (this.stage === 'stack' ? 0 : 1);
      if (hotA > 0.01) {
        g.globalAlpha = hotA;
        g.drawImage(hot.cv, -hot.cv.width / 2, -hot.cv.height / 2);
        g.globalAlpha = 1;
      }
      g.restore();
      // Overshoot heat: white-hot glints when the glow passes its peak.
      if (this.glow > 1.05 && !this.fallen) {
        dot(g, x + Math.sin(this.pulse * 9 + i * 2) * p.w * 0.2, y - p.h * 0.1, 1.8, '#fff3c0');
      }
    }
  }

  private paintFlame(g: CanvasRenderingContext2D, time: number) {
    const x = 300;
    const y = 296;
    const fl = this.flare * (1 + 0.09 * Math.sin(time * 11) + 0.05 * Math.sin(time * 23));
    const lean = Math.sin(time * 7) * 5;
    const tongue = (w: number, h: number, c: string, a: number) => {
      g.globalAlpha = a;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - w, y);
      g.quadraticCurveTo(x - w * 0.9, y - h * 0.55, x + lean * (h / 46), y - h);
      g.quadraticCurveTo(x + w * 0.9, y - h * 0.55, x + w, y);
      g.closePath();
      g.fill();
    };
    g.globalAlpha = 0.55;
    g.drawImage(emberCv(), x - 52, y - 68, 104, 104);
    tongue(18, 56 * fl, '#e8722c', 0.92);
    tongue(11.5, 38 * fl, '#ffb347', 0.95);
    tongue(6.5, 21 * fl, '#ffe9a8', 1);
    g.globalAlpha = 1;
  }

  /** Justina's pile: the clods still to set, the picked one lifted and ringed. */
  private paintPile(g: CanvasRenderingContext2D, time: number) {
    this.pile.forEach((id, j) => {
      const k = CLOD_K[id] ?? 1;
      const cv = clodCv(id, false).cv;
      const x = PILE_X + j * PILE_DX - ((this.pile.length - 1) * PILE_DX) / 2;
      const up = j === this.pick ? 6 + Math.sin(time * 5) * 1.5 : 0;
      oval(g, x, PILE_Y + 10, 16 * k, 4.5 * k, 'rgba(20,12,6,0.35)');
      g.save();
      g.translate(x, PILE_Y - up);
      g.scale(k * 0.72, k * 0.72);
      g.drawImage(cv, -cv.width / 2, -cv.height / 2);
      g.restore();
      if (j === this.pick) {
        g.strokeStyle = '#f4d06f';
        g.lineWidth = 2.6;
        g.beginPath();
        g.ellipse(x, PILE_Y - up, 22 * k, 16 * k, 0, 0, Math.PI * 2);
        g.stroke();
      }
    });
  }

  private paintCursor(g: CanvasRenderingContext2D, time: number) {
    if (!this.placed[this.cursor]) return;
    const p = slotPx(this.cursor);
    g.strokeStyle = '#f4d06f';
    g.lineWidth = 2.4;
    g.beginPath();
    g.ellipse(p.x, p.y, p.w * 0.56 + Math.sin(time * 5) * 1.5, p.h * 0.5 + Math.sin(time * 5), 0, 0, Math.PI * 2);
    g.stroke();
  }

  private paintPoppedPapa(g: CanvasRenderingContext2D) {
    const t = this.papaPop;
    const x = 316 + 114 * t;
    const y = 294 - 170 * t * (1 - t);
    if (t < 1) {
      softShadow(g, 430, 306, 18, 6, 0.25 * t);
      g.save();
      g.translate(x, y);
      g.rotate(t * 5.2);
      oval(g, 0, 0, 13, 9.5, '#c9a35f');
      oval(g, -3.4, -3.4, 6.5, 3.8, shade('#c9a35f', 0.2));
      g.restore();
    } else {
      g.drawImage(splitPapaCv().cv, 406, 286, 53, 29);
    }
  }

  private paintMeter(g: CanvasRenderingContext2D) {
    const w = 200;
    const x = 220;
    const y = 318;
    rr(g, x - 3, y - 3, w + 6, 16, 8, 'rgba(20,12,6,0.55)');
    const frac = Math.min(1, this.glow);
    if (frac > 0.01) {
      g.drawImage(meterCv().cv, 0, 0, w * frac, 10, x, y, w * frac, 10);
    }
    const gk = wobble(this.pulse, 6) * 0.5 + 0.5;
    dot(g, x + w * frac, y + 5, 3 + gk * 1.5, '#ffd75e');
    // Hard telling: an ashy underbar burns down with the fuel.
    if (this.hard) {
      const fu = Math.max(0, 1 - this.fuel / HARD_FUEL);
      if (fu > 0.005) rr(g, x, y + 14, Math.max(3, w * fu), 3, 1.5, '#8c8479');
    }
  }
}
