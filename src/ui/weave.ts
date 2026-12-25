import type { Dir } from '../engine/input';
import type { AudioBus } from '../engine/audio';
import { PAL } from '../engine/config';
import { surface, rect, rr, oval, dot, vgrad, shade, glowSpot, softShadow, Rng, type Surface } from '../art/pix';
import { Scene, mountScene, easeOutCubic, easeInCubic, easeOutBack, wobble } from './games/scene';
import { RUN, coach, freshRun } from './games/run';
import { keysOrTaps } from './responsive';

/**
 * The weaving mini-game: Carmen calls a color sequence, you call it back with
 * the arrow keys, and each color is a note, so a woven row is also a little
 * tune. Forgiving on purpose: a miss just means she calls the row again.
 * Four rows, the last a pallay border, and the cloth takes you in.
 *
 * Painted as a real backstrap loom, outdoors, from the weaver's seat: warp
 * under tension between the yard post and the strap around your back, the band growing row by row in the Ch'aska Pampa colors, a shuttle
 * that flies the shed on every good call.
 */

const COLORS = [
  { dir: 'left' as Dir, hex: '#c1512f', name: 'terracotta', note: 0 },
  { dir: 'up' as Dir, hex: '#8fcbe8', name: 'sky', note: 2 },
  { dir: 'right' as Dir, hex: '#c8a55b', name: 'gold', note: 4 },
  { dir: 'down' as Dir, hex: '#7a4460', name: 'violet', note: 6 },
];

/** Three rows of plain cloth, then the pallay border: the longest call of the sit. */
const ROWS = [3, 4, 5, 6];
const SHOW_STEP = 0.55;

/**
 * The hard telling, reached only by replaying: longer rows called fast, a
 * breath to answer each colour, and only two slipped threads in hand. The
 * first, story sit at the loom never reads any of these numbers.
 */
const HARD_ROWS = [5, 6, 7];
const HARD_SHOW_STEP = 0.32;
const HARD_ANSWER = 1.2; // seconds allowed per call-back press
const HARD_SLIPS = 2; // slips forgiven; the next one sets the cloth aside

/** This game's start flag, for coach(); must match its GameDef in content. */
const WEAVE_FLAG = 'weave.start';
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];

type Phase = 'show' | 'input' | 'row-done' | 'done' | 'lost';

// ------------------------------------------------------------- loom geometry
const TOP_Y = 74;
const BOT_Y = 284;
const FELL0 = 240; // top of the starter band; new rows stack above it
const ROW_H = 13;
const TOP_L = 204;
const TOP_R = 306;
const BOT_L = 178;
const BOT_R = 332;

function edgeL(y: number): number {
  return TOP_L + ((BOT_L - TOP_L) * (y - TOP_Y)) / (BOT_Y - TOP_Y);
}
function edgeR(y: number): number {
  return TOP_R + ((BOT_R - TOP_R) * (y - TOP_Y)) / (BOT_Y - TOP_Y);
}

/** Yarn balls in a basket, laid out as a compass so the arrows read at a glance. */
const BALLS = [
  { x: 452, y: 178 }, // left: terracotta
  { x: 523, y: 106 }, // up: sky
  { x: 594, y: 178 }, // right: gold
  { x: 523, y: 250 }, // down: violet
];

/** A finger's reach around each ball, in scene px: its arrow tag included,
 * and still short of halfway to its neighbours so no tap is ambiguous. */
const BALL_REACH = 44;

/** Which yarn ball a point in scene px lands on (a COLORS index), or -1. */
export function ballAt(x: number, y: number): number {
  let best = -1;
  let bestD = BALL_REACH * BALL_REACH;
  BALLS.forEach((b, i) => {
    const d = (x - b.x) ** 2 + (y - b.y) ** 2;
    if (d <= bestD) {
      best = i;
      bestD = d;
    }
  });
  return best;
}

const calm = () => document.body.classList.contains('reduce-motion');

// ------------------------------------------------------------- baked artwork
let bgCache: Surface | null = null;
let starterCache: Surface | null = null;
let shuttleCache: Surface | null = null;
const glowCache = new Map<string, HTMLCanvasElement>();

function glowCv(color: string): HTMLCanvasElement {
  let cv = glowCache.get(color);
  if (!cv) {
    const s = surface(96, 96);
    glowSpot(s.g, 48, 48, 46, color, 1);
    cv = s.cv;
    glowCache.set(color, cv);
  }
  return cv;
}

function paintArrow(g: CanvasRenderingContext2D, x: number, y: number, dir: Dir, scale = 1, halo = false) {
  g.save();
  g.translate(x, y);
  const rot = dir === 'up' ? -Math.PI / 2 : dir === 'down' ? Math.PI / 2 : dir === 'left' ? Math.PI : 0;
  g.rotate(rot);
  g.scale(scale, scale);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const stroke = () => {
    g.beginPath();
    g.moveTo(-5, 0);
    g.lineTo(5, 0);
    g.moveTo(1.5, -3.8);
    g.lineTo(5.5, 0);
    g.lineTo(1.5, 3.8);
    g.stroke();
  };
  // A cream halo under the ink keeps the glyph legible on any yarn color.
  if (halo) {
    g.strokeStyle = PAL.cream;
    g.lineWidth = 4.6;
    stroke();
  }
  g.strokeStyle = PAL.ink;
  g.lineWidth = 2.4;
  stroke();
  g.restore();
}

function bg(): Surface {
  if (bgCache) return bgCache;
  const s = surface(640, 340);
  const g = s.g;
  const rng = new Rng(517);

  // Outdoors, as Carmen weaves: you sit on the ground looking down the warp
  // to the post it is lashed to. A strip of pampa sky and one snowy apu over
  // a low adobe wall, then the courtyard earth running toward you.
  const HZ = 50;
  vgrad(g, 0, 0, 640, HZ, '#a9d4ea', '#e3ecd8');
  g.fillStyle = '#9aa3c4';
  g.beginPath();
  g.moveTo(-10, HZ);
  g.lineTo(70, 14);
  g.lineTo(118, 30);
  g.lineTo(160, 8);
  g.lineTo(236, HZ);
  g.closePath();
  g.fill();
  g.fillStyle = '#eef1f5';
  g.beginPath();
  g.moveTo(146, 16);
  g.lineTo(160, 8);
  g.lineTo(176, 19);
  g.lineTo(166, 22);
  g.lineTo(158, 17);
  g.lineTo(152, 21);
  g.closePath();
  g.fill();
  g.fillStyle = '#b4bccf';
  g.beginPath();
  g.moveTo(380, HZ);
  g.lineTo(470, 22);
  g.lineTo(560, 34);
  g.lineTo(650, 18);
  g.lineTo(650, HZ);
  g.closePath();
  g.fill();
  // The courtyard wall, mud brick under a lip of ichu thatch.
  rect(g, 0, HZ - 14, 640, 18, shade(PAL.adobe, 0.12));
  for (let x = 0; x < 640; x += 22) rect(g, x + (Math.floor(x / 22) % 2) * 11, HZ - 7, 1.2, 9, 'rgba(90,56,30,0.25)');
  rect(g, 0, HZ - 8, 640, 1, 'rgba(90,56,30,0.25)');
  rect(g, 0, HZ - 17, 640, 4, '#c9a85e');
  for (let x = 0; x < 640; x += 5) rect(g, x, HZ - 15, 1.4, 3 + (x % 3), '#a8873f');

  // Courtyard earth, nearer means warmer and coarser.
  vgrad(g, 0, HZ + 4, 640, 340 - HZ - 4, '#a88a5c', '#7a5a34');
  rect(g, 0, HZ + 4, 640, 2, 'rgba(43,33,24,0.25)');
  for (let i = 0; i < 70; i++) {
    const y = HZ + 10 + rng.int(280);
    const k = (y - HZ) / 290;
    g.globalAlpha = 0.25 + k * 0.2;
    oval(g, rng.int(640), y, 1.5 + k * 3, 0.8 + k * 1.6, rng.chance(0.5) ? '#c2a476' : '#5e4426');
  }
  g.globalAlpha = 1;
  // Ichu tufts along the wall foot and the near corners.
  const tuft = (x: number, y: number, s: number) => {
    g.strokeStyle = '#c4a35a';
    g.lineWidth = 1.3;
    for (let k = -3; k <= 3; k++) {
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + k * 2 * s, y - 8 * s, x + k * 4 * s, y - 14 * s);
      g.stroke();
    }
  };
  for (const [x, y, s] of [[40, 70, 0.7], [118, 66, 0.6], [400, 68, 0.6], [612, 72, 0.8], [26, 318, 1.3], [618, 312, 1.2]] as const) tuft(x, y, s);

  // The post the far loom bar is lashed to, standing in the yard.
  softShadow(g, 262, 92, 26, 7, 0.35);
  rr(g, 248, 8, 14, 86, 4, '#6e4a2c');
  rect(g, 251, 10, 3, 82, shade('#6e4a2c', 0.22));
  rect(g, 258, 10, 2, 82, shade('#6e4a2c', -0.25));
  for (let i = 0; i < 4; i++) rect(g, 247, 26 + i * 4, 16, 2, '#c9b490');

  // On the left, the work waiting its turn: a lliklla spread on the ground,
  // a drop spindle, and a cloud of carded wool.
  softShadow(g, 82, 238, 70, 16, 0.25);
  g.save();
  g.translate(82, 226);
  g.rotate(-0.08);
  const ll = ['#c1512f', '#2f4f7a', '#d9a441', '#2f4f7a', '#c1512f', '#6b8e4e', '#c1512f'];
  for (let i = 0; i < ll.length; i++) rect(g, -62, -24 + i * 7, 124, 7, ll[i]!);
  for (let x = -54; x < 60; x += 18) diamond(g, x, -24 + 3.5 * 7, 3, PAL.cream);
  g.restore();
  for (let i = 0; i < 6; i++) dot(g, 58 + (i % 3) * 9, 214 + Math.floor(i / 3) * 7, 7, i % 2 ? '#eee3cc' : '#f6eedd');
  g.strokeStyle = '#8a5f38';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(96, 196);
  g.lineTo(128, 238);
  g.stroke();
  oval(g, 120, 228, 7, 4, '#a0703f');
  oval(g, 110, 214, 6, 5, '#e2d2b2');
  // The yarn basket: a flat coil basket holding the four calls.
  softShadow(g, 523, 202, 116, 40, 0.28);
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    oval(g, 523, 180, 108 - i * 4.6, 94 - i * 4, shade('#b98d54', -0.22 + t * 0.3));
  }
  oval(g, 523, 180, 88, 76, '#8a6537');
  oval(g, 523, 180, 84, 72, '#a57c46');
  // Loose wool tufts where the balls were wound from.
  const trng = new Rng(88);
  for (let i = 0; i < 5; i++) {
    g.globalAlpha = 0.5;
    dot(g, 505 + trng.int(38), 168 + trng.int(24), 4 + trng.int(4), '#e9dcc0');
  }
  g.globalAlpha = 1;

  // Arrow tags, one under each ball, so the keys stay legible.
  for (let i = 0; i < 4; i++) {
    const b = BALLS[i]!;
    const ty = b.y + 26;
    rr(g, b.x - 12, ty, 24, 19, 5, PAL.cream);
    rr(g, b.x - 12, ty + 15, 24, 4, 2, 'rgba(43,33,24,0.18)');
    paintArrow(g, b.x, ty + 9, COLORS[i]!.dir);
  }

  // A soft vignette so the scene sits into the page.
  const vig = g.createRadialGradient(320, 170, 150, 320, 170, 380);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(40,26,16,0.26)');
  g.fillStyle = vig;
  g.fillRect(0, 0, 640, 340);

  bgCache = s;
  return s;
}

/** The band Carmen already wove: title-band stripes, so the cloth has a heritage. */
function starterBand(): Surface {
  if (starterCache) return starterCache;
  const s = surface(128, 44);
  const g = s.g;
  const stripes = ['#c1512f', '#d9a441', '#3f7fb0', '#6b8e4e', '#c1512f', '#d9a441'];
  for (let i = 0; i < 6; i++) {
    const c = stripes[i]!;
    rect(g, 0, i * 8, 128, 8, c);
    rect(g, 0, i * 8, 128, 1.4, shade(c, 0.18));
    rect(g, 0, i * 8 + 7, 128, 1, shade(c, -0.3));
  }
  // Pallay diamonds on the gold rows, little stars on the blue.
  for (let x = 10; x < 128; x += 21) {
    diamond(g, x, 12, 4, PAL.cream);
    diamond(g, x + 10, 20, 3, '#1d3d5c');
    diamond(g, x + 5, 36, 4, '#f4e6c8');
  }
  // Warp grain.
  g.globalAlpha = 0.12;
  for (let x = 2; x < 128; x += 4.5) rect(g, x, 0, 1.2, 44, '#f6ecd8');
  g.globalAlpha = 1;
  starterCache = s;
  return s;
}

function shuttleCv(): Surface {
  if (shuttleCache) return shuttleCache;
  const s = surface(90, 20);
  const g = s.g;
  g.fillStyle = '#8a5f38';
  g.beginPath();
  g.moveTo(3, 10);
  g.quadraticCurveTo(28, 1, 45, 1.5);
  g.quadraticCurveTo(62, 1, 87, 10);
  g.quadraticCurveTo(62, 19, 45, 18.5);
  g.quadraticCurveTo(28, 19, 3, 10);
  g.closePath();
  g.fill();
  g.strokeStyle = shade('#8a5f38', 0.25);
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(8, 8);
  g.quadraticCurveTo(45, 3.5, 82, 8);
  g.stroke();
  g.strokeStyle = shade('#8a5f38', -0.35);
  g.beginPath();
  g.moveTo(8, 12.5);
  g.quadraticCurveTo(45, 17, 82, 12.5);
  g.stroke();
  shuttleCache = s;
  return s;
}

function diamond(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string) {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x, y - r);
  g.lineTo(x + r, y);
  g.lineTo(x, y + r);
  g.lineTo(x - r, y);
  g.closePath();
  g.fill();
}

const LOOM_LEGEND = [
  { keys: ['left', 'up', 'right', 'down'], does: 'call the sequence back, as the basket shows', touch: 'tap the balls in the order the basket showed' },
  { keys: ['space'], does: 'the next row', touch: null },
] as const;

export class WeavePanel {
  /** 'done' is the won payoff and only that; see GamePanel.phase. */
  phase: Phase = 'show';
  private row = 0;
  private seq: number[] = [];
  private at = 0; // reveal index or input index
  private t = 0;
  private lit: number | null = null;
  private woven: number[][] = [];
  private onDone: (() => void) | null = null;

  // The telling and its ledger. `slips` logs every miss this run, in both
  // difficulties: {step, want, got} with got -1 when the row outwaited the
  // hand. diagnose() reads the log to name the dominant failure for coach().
  private hard = false;
  private live = false; // an open run that has not ended; catches step-aways
  private inputT = 0; // hard only: seconds since the last correct press
  private recalls = 0; // hard only: forgiven slips already spent
  private slips: { step: number; want: number; got: number }[] = [];

  // Visual state only; game logic never reads any of this.
  private scene = new Scene();
  private setHintFn: ((h: string) => void) | null = null;
  private hint = '';
  private ballK = [0, 0, 0, 0];
  private slotK: number[] = [];
  private wob = 0;
  private rowSlide = 0;
  private batten = 0;
  private shuttleX = BOT_R + 44;
  private shuttleSide = 1; // which selvedge it rests at
  private shuttleFlying = false;
  private shuttleFrom = BOT_R + 44;
  private shuttleColor = COLORS[2]!.hex;

  constructor(
    private root: HTMLElement,
    private audio: AudioBus,
  ) {
    // A ball is its own answer: touch one and that colour is called back.
    // Only while the hand is answering; otherwise the tap falls through to
    // the panel's compass as before (the middle still means Space). Only the
    // primary button or a finger, and never while the pause strip is up:
    // the strip lets taps through to the canvas, and a ball answered behind
    // it, with the hard clock stopped, was a call-back with no time limit.
    this.scene.cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || RUN.held) return;
      if (this.phase !== 'input' || !this.isOpen) return;
      const r = this.scene.cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const idx = ballAt(
        ((e.clientX - r.left) / r.width) * this.scene.W,
        ((e.clientY - r.top) / r.height) * this.scene.H,
      );
      const dir = COLORS[idx]?.dir;
      if (!dir) return;
      e.preventDefault();
      e.stopPropagation();
      this.onDir(dir);
    });
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(onDone: () => void) {
    this.onDone = onDone;
    freshRun(WEAVE_FLAG);
    this.row = 0;
    this.woven = [];
    this.hard = RUN.hard;
    this.live = true;
    this.slips = [];
    this.recalls = 0;
    this.inputT = 0;
    this.root.hidden = false;
    this.scene.restart();
    this.setHintFn = mountScene(this.root, 'The Loom', this.scene, LOOM_LEGEND).setHint;
    const hintEl = this.root.querySelector('.w-hint') as HTMLElement | null;
    if (hintEl) hintEl.style.lineHeight = '1.4'; // a parent zeroes line-height; wrapped hints must not overlap
    this.ballK = [0, 0, 0, 0];
    this.wob = 0;
    this.rowSlide = 0;
    this.batten = 0;
    this.shuttleSide = 1;
    this.shuttleX = BOT_R + 44;
    this.shuttleFlying = false;
    this.startRow();
  }

  private startRow() {
    const rows = this.hard ? HARD_ROWS : ROWS;
    const len = rows[this.row] ?? 3;
    this.seq = Array.from({ length: len }, () => Math.floor(Math.random() * COLORS.length));
    this.phase = 'show';
    this.at = 0;
    this.t = 0;
    this.lit = null;
    this.inputT = 0;
    this.slotK = this.seq.map(() => 0);
    this.hint = this.hard
      ? 'Watch the basket; the calls come quick, and the cloth counts every slip.'
      : 'Watch which ball lights as Carmen calls...';
  }

  /** Driven by the fixed-timestep loop so it behaves under the dev sim too. */
  tick(dt: number) {
    if (!this.isOpen) {
      // Stepped away mid-run: if the run had already taught something, the
      // cloth keeps the lesson for the next how-to card.
      if (this.live) {
        this.live = false;
        if (this.slips.length && this.phase !== 'done' && this.phase !== 'lost') {
          coach(WEAVE_FLAG, this.diagnose());
        }
      }
      return;
    }
    if (this.phase === 'show') {
      this.t += dt;
      const step = Math.floor(this.t / (this.hard ? HARD_SHOW_STEP : SHOW_STEP));
      if (this.t <= 0) {
        // The ready beat holds the clock at zero: Carmen has not called yet.
      } else if (step < this.seq.length) {
        const idx = this.seq[step] ?? 0;
        if (this.lit !== step) {
          this.lit = step;
          this.audio.weaveNote(COLORS[idx]?.note ?? 0);
          this.animCall(idx, step);
        }
      } else {
        this.phase = 'input';
        this.at = 0;
        this.lit = null;
        this.inputT = 0;
        this.hint = this.hard
          ? 'Now you, and quickly; the shed will not stay open.'
          : keysOrTaps(
              'Now you. Call them back with the arrows.',
              'Now you. Call them back: touch each ball in turn.',
            );
      }
    } else if (this.phase === 'input' && this.hard) {
      this.inputT += dt;
      if (this.inputT > HARD_ANSWER) this.slip(-1);
    }
    if (this.phase === 'done' && !calm() && Math.random() < dt * 2.2) {
      this.scene.burst(200 + Math.random() * 110, 150 + Math.random() * 60, {
        n: 1, kind: 'spark', color: '#ffd98a', speed: 30, grav: -30, life: 0.7, size: 2.4,
      });
    }
    const sdt = this.scene.frame(dt, (g) => this.paint(g));
    for (let i = 0; i < 4; i++) this.ballK[i] = Math.max(0, (this.ballK[i] ?? 0) - sdt * 2.6);
    for (let i = 0; i < this.slotK.length; i++) this.slotK[i] = Math.max(0, (this.slotK[i] ?? 0) - sdt * 3);
    this.wob = Math.max(0, this.wob - sdt * 1.6);
    this.setHintFn?.(this.hint);
  }

  onDir(dir: Dir) {
    if (this.phase !== 'input') return;
    const picked = COLORS.findIndex((c) => c.dir === dir);
    if (picked < 0) return;
    const want = this.seq[this.at];
    if (picked === want) {
      this.audio.weaveNote(COLORS[picked]?.note ?? 0);
      this.at++;
      this.inputT = 0;
      this.animPick(picked, this.at - 1);
      if (this.at >= this.seq.length) {
        this.woven.push([...this.seq]);
        this.row++;
        this.animLock();
        if (this.row >= (this.hard ? HARD_ROWS : ROWS).length) {
          this.phase = 'done';
          this.audio.served();
          this.animWin();
          this.hint = 'The row holds. Carmen nods. Press Space.';
        } else {
          this.phase = 'row-done';
          const rows = this.hard ? HARD_ROWS : ROWS;
          this.hint =
            !this.hard && this.row === rows.length - 1
              ? 'Good. Carmen reaches for the gold: the last row is the pallay border, six calls long, and she will not slow down for it. Space when ready.'
              : 'Good. The next row is longer. Space when ready.';
        }
      }
    } else {
      this.slip(picked);
    }
  }

  /** One miss: log it, then re-call the row, or in the hard telling maybe
   * end the run. `got` is the colour the hand went to, -1 for a timeout. */
  private slip(got: number) {
    this.slips.push({ step: this.at, want: this.seq[this.at] ?? 0, got });
    this.audio.weaveNote(0, false);
    this.animMiss();
    if (this.hard && this.recalls >= HARD_SLIPS) {
      this.phase = 'lost';
      coach(WEAVE_FLAG, this.diagnose());
      this.hint = 'Three slipped threads. Carmen lifts the cloth away, kind about it. Press Space.';
      return;
    }
    this.at = 0;
    this.phase = 'show';
    this.t = 0;
    this.lit = null;
    this.inputT = 0;
    if (this.hard) {
      this.recalls++;
      const left = HARD_SLIPS - this.recalls;
      const base = got < 0 ? 'Too slow; the shed closed on your call.' : 'The thread slips.';
      this.hint =
        left > 0
          ? `${base} Carmen calls it again; ${left === 1 ? 'one slip' : `${left} slips`} left in hand.`
          : `${base} Carmen calls it again; the next slip sets the cloth aside.`;
    } else {
      this.hint = 'The thread slips. Carmen chuckles and calls it again.';
    }
  }

  /** Name the dominant failure of this run from the slip log, warmly. */
  private diagnose(): string {
    const timeouts = this.slips.filter((s) => s.got < 0);
    const wrongs = this.slips.filter((s) => s.got >= 0);
    const cname = (i: number) => COLORS[i]?.name ?? 'that color';
    const cdir = (i: number) => COLORS[i]?.dir ?? 'right';
    const common = (xs: number[]): number => {
      const counts = new Map<number, number>();
      let best = xs[0] ?? 0;
      for (const x of xs) {
        const n = (counts.get(x) ?? 0) + 1;
        counts.set(x, n);
        if (n > (counts.get(best) ?? 0)) best = x;
      }
      return best;
    };
    if (!this.slips.length) {
      return 'Watch the basket, not the cloth, while Carmen calls; the balls light in order.';
    }
    if (timeouts.length > wrongs.length) {
      const step = common(timeouts.map((s) => s.step));
      return `Your colors were true but your hands hung back; the ${ORDINAL[step] ?? 'next'} call died waiting. Answer while the note still rings.`;
    }
    // A repeated confusion: the same call kept drawing the same wrong ball.
    const pairCount = new Map<string, number>();
    let pair: { want: number; got: number } | null = null;
    for (const s of wrongs) {
      const key = `${s.want}:${s.got}`;
      const n = (pairCount.get(key) ?? 0) + 1;
      pairCount.set(key, n);
      if (n >= 2) pair = { want: s.want, got: s.got };
    }
    if (pair) {
      return `The call was ${cname(pair.want)} and your hand kept going to ${cname(pair.got)}; ${cname(pair.want)} is the ${cdir(pair.want)} ball in the basket.`;
    }
    const step = common(wrongs.map((s) => s.step));
    const want = wrongs.find((s) => s.step === step)?.want ?? 0;
    return `You lost it at the ${ORDINAL[step] ?? 'late'} color; the call there was ${cname(want)}, the ${cdir(want)} ball. The early colors keep; spend your care on the tail.`;
  }

  onAction() {
    if (this.phase === 'row-done') {
      this.startRow();
    } else if (this.phase === 'done' || this.phase === 'lost') {
      this.live = false;
      this.root.hidden = true;
      const done = this.onDone;
      this.onDone = null;
      done?.();
    }
  }

  // ------------------------------------------------------- animation triggers

  private fellY(): number {
    return FELL0 - this.woven.length * ROW_H;
  }

  private slotPos(i: number): { x: number; y: number } {
    const n = Math.max(1, this.seq.length);
    const span = Math.min(138, n * 38);
    return { x: 255 - span / 2 + (span * (i + 0.5)) / n, y: this.fellY() - 26 };
  }

  private animCall(idx: number, step: number) {
    this.ballK[idx] = 1;
    this.slotK[step] = 1;
    this.wob = Math.min(1, this.wob + 0.25);
    const b = BALLS[idx]!;
    if (!calm()) {
      this.scene.burst(b.x, b.y - 6, { n: 4, kind: 'spark', color: COLORS[idx]!.hex, speed: 70, grav: -40, life: 0.4, size: 2.6 });
    }
  }

  private animPick(idx: number, slot: number) {
    this.ballK[idx] = 1;
    this.slotK[slot] = 1;
    this.wob = Math.min(1.2, this.wob + 0.45);
    this.shuttleColor = COLORS[idx]!.hex;
    const y = this.fellY();
    const from = this.shuttleSide ? edgeR(y) + 42 : edgeL(y) - 42;
    this.shuttleSide = 1 - this.shuttleSide;
    const to = this.shuttleSide ? edgeR(y) + 42 : edgeL(y) - 42;
    this.shuttleX = from;
    this.shuttleFrom = from;
    this.shuttleFlying = true;
    this.scene.tween(from, to, 0.24, easeOutCubic, (v) => (this.shuttleX = v), () => (this.shuttleFlying = false));
    const p = this.slotPos(slot);
    this.scene.burst(p.x, p.y, { n: calm() ? 3 : 7, color: COLORS[idx]!.hex, speed: 55, life: 0.45, size: 2.6 });
  }

  /** The batten beats the new row down into the cloth; wool dust jumps off the fell. */
  private animLock() {
    this.rowSlide = 16;
    this.scene.tween(16, 0, 0.4, easeOutBack, (v) => (this.rowSlide = v));
    this.scene.tween(0, 30, 0.11, easeInCubic, (v) => (this.batten = v), () => {
      if (!calm()) this.scene.thump(4, 0.04);
      const y = this.fellY() + ROW_H;
      for (let i = 0; i < (calm() ? 3 : 7); i++) {
        this.scene.waft(edgeL(y) + 12 + i * 16, y - 4, 'rgba(242,230,208,0.5)', 6);
      }
      this.scene.burst(255, y - 2, { n: calm() ? 4 : 9, kind: 'puff', color: 'rgba(240,228,205,0.6)', speed: 40, grav: -20, life: 0.7, size: 4 });
      this.scene.tween(30, 0, 0.28, easeOutCubic, (v) => (this.batten = v));
    });
  }

  private animMiss() {
    this.wob = 1.6;
    if (!calm()) this.scene.thump(3, 0.03);
    for (let i = 0; i < this.seq.length; i++) {
      const p = this.slotPos(i);
      this.scene.burst(p.x, p.y, { n: 2, kind: 'puff', color: 'rgba(160,150,135,0.5)', speed: 30, life: 0.5, size: 3.4 });
    }
  }

  private animWin() {
    this.scene.flash('#ffe9b8', 0.35);
    if (!calm()) this.scene.thump(5, 0.06);
    const y = this.fellY() + 6;
    for (let i = 0; i < 4; i++) {
      this.scene.burst(215 + i * 26, y, {
        n: calm() ? 4 : 10, color: COLORS[i]!.hex, speed: 120, grav: 160, life: 0.9, size: 3, kind: i % 2 ? 'spark' : 'dot',
      });
    }
  }

  // ----------------------------------------------------------------- painting

  private paint(g: CanvasRenderingContext2D) {
    const time = this.scene.time;
    const fell = this.fellY();
    g.drawImage(bg().cv, 0, 0);

    // Lash ropes up to the yard post, then the backstrap around the weaver.
    g.strokeStyle = '#c9b490';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(TOP_L + 2, TOP_Y - 2);
    g.lineTo(253, 32);
    g.moveTo(TOP_R - 2, TOP_Y - 2);
    g.lineTo(257, 32);
    g.stroke();
    this.paintStrap(g);

    this.paintWarp(g, time, fell);
    this.paintCloth(g, fell);
    this.paintSlots(g, time, fell);

    // The batten, a wooden sword resting in the shed until it beats.
    const bw = edgeR(fell - 40) - edgeL(fell - 40) + 24;
    const by = fell - 42 + this.batten;
    rr(g, edgeL(fell - 40) - 12, by, bw, 9, 4.5, '#7d5230');
    rect(g, edgeL(fell - 40) - 7, by + 1.6, bw - 10, 2, shade('#7d5230', 0.3));

    this.paintShuttle(g, time, fell);

    // Beams last so the warp tucks under them.
    rr(g, TOP_L - 13, TOP_Y - 6, TOP_R - TOP_L + 26, 11, 5, '#8a5f38');
    rect(g, TOP_L - 8, TOP_Y - 4, TOP_R - TOP_L + 16, 2, shade('#8a5f38', 0.3));
    rr(g, BOT_L - 12, BOT_Y - 3, BOT_R - BOT_L + 24, 12, 5.5, '#8a5f38');
    rect(g, BOT_L - 6, BOT_Y - 1, BOT_R - BOT_L + 12, 2.2, shade('#8a5f38', 0.3));

    this.paintBalls(g, time);
  }

  /**
   * The strap itself: a woven band tied to both ends of the near bar and
   * sweeping out past the frame's lower corners, round your back. It eases
   * taut a hair each time the batten beats, which is the lean the text means.
   */
  private paintStrap(g: CanvasRenderingContext2D) {
    const pull = this.batten / 30;
    const sides: [number, number, number][] = [
      [BOT_L - 8, -1, 40],
      [BOT_R + 8, 1, 470],
    ];
    for (const [x0, dir, xOut] of sides) {
      const y0 = BOT_Y + 3;
      const cx = x0 + dir * (22 - pull * 5);
      const cy = 336 - pull * 4;
      // Tie cord from bar end to strap end.
      g.strokeStyle = '#c9b490';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x0 + dir * 6, y0);
      g.lineTo(x0 + dir * 14, y0 + 10);
      g.stroke();
      // The band: dark wool edge, then a red centre stripe, then pale picks.
      for (const [w, c] of [[20, '#5a3a22'], [15, '#8a5330'], [5, '#c1512f']] as const) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.lineCap = 'butt';
        g.beginPath();
        g.moveTo(x0 + dir * 14, y0 + 10);
        g.quadraticCurveTo(cx, cy, xOut, 352);
        g.stroke();
      }
      g.setLineDash([2, 5]);
      g.strokeStyle = '#efe2c6';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x0 + dir * 14, y0 + 10);
      g.quadraticCurveTo(cx, cy, xOut, 352);
      g.stroke();
      g.setLineDash([]);
    }
  }

  private paintWarp(g: CanvasRenderingContext2D, time: number, fell: number) {
    const n = 26;
    g.lineWidth = 1.5;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const xt = TOP_L + 4 + (TOP_R - TOP_L - 8) * k;
      const xb = edgeL(fell) + 4 + (edgeR(fell) - edgeL(fell) - 8) * k;
      const sway = Math.sin(time * 6.5 + i * 0.8) * (0.5 + this.wob * 4.5);
      const edge = i === 0 || i === n - 1;
      g.strokeStyle = edge ? '#b05032' : i % 2 ? '#e2d2b2' : '#efe2c6';
      g.beginPath();
      g.moveTo(xt, TOP_Y + 3);
      g.quadraticCurveTo((xt + xb) / 2 + sway * 2, (TOP_Y + fell) / 2, xb, fell);
      g.stroke();
    }
  }

  private paintCloth(g: CanvasRenderingContext2D, fell: number) {
    g.drawImage(starterBand().cv, BOT_L, FELL0, BOT_R - BOT_L, BOT_Y - FELL0);
    for (let k = 0; k < this.woven.length; k++) {
      const newest = k === this.woven.length - 1;
      const y = FELL0 - (k + 1) * ROW_H - (newest ? this.rowSlide : 0);
      this.paintRow(g, y, this.woven[k]!, k);
    }
    // Warp grain over the whole cloth, then the selvedges that hold it together.
    const top = fell - (this.woven.length ? this.rowSlide : 0);
    g.globalAlpha = 0.09;
    for (let x = BOT_L + 2; x < BOT_R - 1; x += 4.5) rect(g, x, top, 1.2, BOT_Y - top, '#f6ecd8');
    g.globalAlpha = 1;
    rect(g, edgeL(top) - 1, top, 3.4, BOT_Y - top, '#a34a2c');
    rect(g, edgeR(top) - 2.4, top, 3.4, BOT_Y - top, '#a34a2c');
  }

  private paintRow(g: CanvasRenderingContext2D, y: number, seq: number[], rowIdx: number) {
    const xl = edgeL(y + ROW_H / 2) + 3;
    const xr = edgeR(y + ROW_H / 2) - 3;
    const w = (xr - xl) / seq.length;
    for (let j = 0; j < seq.length; j++) {
      const c = COLORS[seq[j] ?? 0]!.hex;
      const x = xl + j * w;
      rect(g, x, y, w + 0.6, ROW_H, c);
      rect(g, x, y, w + 0.6, 1.6, shade(c, 0.2));
      rect(g, x, y + ROW_H - 1, w + 0.6, 1, shade(c, -0.32));
      const mx = x + w / 2;
      if ((j + rowIdx) % 2 === 0) diamond(g, mx, y + ROW_H / 2, 3.6, PAL.cream);
      else diamond(g, mx, y + ROW_H / 2, 2.6, shade(c, -0.45));
    }
  }

  private paintSlots(g: CanvasRenderingContext2D, time: number, fell: number) {
    // A pick-up stick carries the called pattern above the fell.
    const y = fell - 26;
    g.strokeStyle = '#b9895a';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(edgeL(y) - 14, y);
    g.lineTo(edgeR(y) + 14, y);
    g.stroke();
    for (let i = 0; i < this.seq.length; i++) {
      // In the hard telling the call rides on the basket and the note alone;
      // no chip lights on the stick until your own hand answers.
      const on =
        (this.phase === 'show' && this.lit === i && !this.hard) ||
        (this.phase === 'input' && i < this.at) ||
        this.phase === 'row-done' ||
        this.phase === 'done';
      const p = this.slotPos(i);
      if (on) {
        const c = COLORS[this.seq[i] ?? 0]!.hex;
        const r = 9 * (1 + (this.slotK[i] ?? 0) * 0.45);
        g.globalAlpha = 0.55 + (this.slotK[i] ?? 0) * 0.45;
        g.drawImage(glowCv(c), p.x - 21, p.y - 21, 42, 42);
        g.globalAlpha = 1;
        diamond(g, p.x, p.y, r, c);
        diamond(g, p.x, p.y - r * 0.28, r * 0.4, shade(c, 0.35));
        // Each lit chip wears its arrow, so the call never rides on color alone.
        paintArrow(g, p.x, p.y, COLORS[this.seq[i] ?? 0]!.dir, 0.85, true);
      } else {
        g.strokeStyle = 'rgba(43,33,24,0.4)';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
        g.stroke();
      }
      if (this.phase === 'input' && i === this.at) {
        const r = 10 + wobble(time, 5) * 1.6;
        // Hard telling: the waiting ring fades as the answer window closes.
        const a = this.hard ? Math.max(0.2, 0.9 * (1 - this.inputT / HARD_ANSWER)) : 0.9;
        g.strokeStyle = `rgba(242,230,208,${a})`;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        g.stroke();
      }
    }
  }

  private paintShuttle(g: CanvasRenderingContext2D, time: number, fell: number) {
    const y = fell - 12 + (this.shuttleFlying ? 0 : wobble(time, 2.1) * 1.5);
    if (this.shuttleFlying) {
      g.strokeStyle = this.shuttleColor;
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(this.shuttleFrom, y);
      g.lineTo(this.shuttleX, y);
      g.stroke();
    }
    g.drawImage(shuttleCv().cv, this.shuttleX - 45, y - 10);
    g.strokeStyle = this.shuttleColor;
    g.lineWidth = 2.6;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.moveTo(this.shuttleX - 10 + i * 5, y - 6.5);
      g.lineTo(this.shuttleX - 12 + i * 5, y + 6.5);
      g.stroke();
    }
  }

  /**
   * Which ball the call is holding up right now, and how strongly. "Watch
   * which ball lights" was a coloured glow on a coloured ball that faded in a
   * third of a second, on a basket the same warm tone as the glow: the real
   * cue was the arrow on the heddle stick. Now the called ball is held lit
   * for most of its beat (dark for the rest, so the same ball called twice
   * reads as two calls), rises out of the basket inside a ring of light, and
   * the other three step back.
   */
  private called(): { idx: number; k: number } | null {
    if (this.phase !== 'show' || this.lit === null) return null;
    const stepT = this.hard ? HARD_SHOW_STEP : SHOW_STEP;
    const f = (this.t % stepT) / stepT;
    const idx = this.seq[this.lit];
    if (idx === undefined) return null;
    // Up fast, held, and out before the next call comes.
    const k = f < 0.08 ? f / 0.08 : f < 0.7 ? 1 : Math.max(0, 1 - (f - 0.7) / 0.12);
    return { idx, k };
  }

  private paintBalls(g: CanvasRenderingContext2D, time: number) {
    const call = this.called();
    for (let i = 0; i < 4; i++) {
      const b = BALLS[i]!;
      const c = COLORS[i]!.hex;
      const held = call && call.idx === i ? call.k : 0;
      const k = Math.max(this.ballK[i] ?? 0, held);
      const lift = k * 7;
      const r = 23 * (1 + k * 0.32 + wobble(time, 1.7, i * 1.9) * 0.015);
      const by = b.y - lift;
      // While a call is up, the balls it is not calling step back.
      const dim = call && call.idx !== i ? 0.5 : 1;
      if (k > 0.02) {
        g.globalAlpha = Math.min(1, k * 1.1);
        g.drawImage(glowCv('#fff4d8'), b.x - 60, by - 60, 120, 120);
        g.drawImage(glowCv(c), b.x - 52, by - 52, 104, 104);
        // A ring of light round it, and short rays turning slowly.
        g.strokeStyle = `rgba(255,248,226,${0.95 * k})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(b.x, by, r + 7, 0, Math.PI * 2);
        g.stroke();
        g.lineWidth = 2.2;
        g.lineCap = 'round';
        for (let a = 0; a < 8; a++) {
          const th = (a / 8) * Math.PI * 2 + time * 0.8;
          g.beginPath();
          g.moveTo(b.x + Math.cos(th) * (r + 11), by + Math.sin(th) * (r + 11));
          g.lineTo(b.x + Math.cos(th) * (r + 17), by + Math.sin(th) * (r + 17));
          g.stroke();
        }
        g.lineCap = 'butt';
        g.globalAlpha = 1;
      }
      g.globalAlpha = dim;
      oval(g, b.x, b.y + r * 0.85, r * (0.9 - k * 0.15), r * 0.28, `rgba(30,20,12,${0.3 - k * 0.12})`);
      dot(g, b.x, by, r, k > 0.02 ? shade(c, 0.12 * k) : c);
      g.strokeStyle = shade(c, -0.22);
      g.lineWidth = 1.8;
      for (const [a0, a1, tilt] of [[0.4, 2.6, 0.5], [3.4, 5.6, -0.6], [1.4, 3.6, 1.7]] as const) {
        g.beginPath();
        g.ellipse(b.x, by, r * 0.92, r * 0.5, tilt, a0, a1);
        g.stroke();
      }
      dot(g, b.x - r * 0.34, by - r * 0.4, r * 0.22, shade(c, 0.4));
      g.globalAlpha = 1;
    }
  }
}
