/**
 * The minigame scene kit: every panel paints a real illustrated scene on a
 * shared canvas stage instead of abstract DOM bars. Painterly, animated,
 * juicy. All helpers are allocation-light: no per-frame gradients, no
 * per-frame closures in hot paths.
 *
 * A panel builds one Scene, keeps it for its lifetime, and each tick calls
 * scene.frame(dt, (g) => { ...paint with the same pix.ts idiom as the world });
 * tweens, particles, shake, and flash are managed for you.
 */

import { isCoarseTouch, keysOrTaps, lastDevice } from '../responsive';

export type Ease = (t: number) => number;

export const easeOutCubic: Ease = (t) => 1 - (1 - t) ** 3;
export const easeInCubic: Ease = (t) => t ** 3;
export const easeInOutSine: Ease = (t) => 0.5 - Math.cos(Math.PI * t) / 2;
export const easeOutBack: Ease = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
export const easeOutElastic: Ease = (t) =>
  t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;

/**
 * Randomness for looks only: particles, sparks, shake. A stream of its own,
 * so how many sparks a hit throws (fewer under reduced motion) can never
 * reshuffle the deck or the wind. On Math.random, toggling reduce-motion
 * flipped seeded scopa results, and any new particle re-rolled pinned tests.
 */
let fxSeed = (Date.now() ^ 0x9e3779b9) >>> 0 || 1;
export function fxRandom(): number {
  fxSeed ^= fxSeed << 13;
  fxSeed >>>= 0;
  fxSeed ^= fxSeed >>> 17;
  fxSeed ^= fxSeed << 5;
  fxSeed >>>= 0;
  return fxSeed / 4294967296;
}

/** A soft wobble for idle life: wobble(time, 2.3) in [-1, 1]. */
export function wobble(time: number, speed = 1, phase = 0): number {
  return Math.sin(time * speed + phase);
}

type TweenRec = {
  from: number;
  to: number;
  dur: number;
  t: number;
  ease: Ease;
  apply: (v: number) => void;
  done?: () => void;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  color: string;
  grav: number;
  drag: number;
  kind: 'dot' | 'puff' | 'spark' | 'streak' | 'petal';
  spin: number;
  rot: number;
};

/** Warm neutrals for confettiSoft when a panel has no palette of its own. */
const PETAL_NEUTRALS = ['#e8c86a', '#d9a441', '#c1512f', '#f2e6d0'] as const;

/**
 * Less motion, please: the in-game toggle, which the OS preference seeds on
 * first boot and the player's own choice overrides after. The one answer
 * for every panel and the scene alike; eight local copies once disagreed,
 * the scene also reading the OS and so overruling a player who turned
 * motion back on.
 */
export function calm(): boolean {
  return typeof document !== 'undefined' && document.body.classList.contains('reduce-motion');
}

export class Scene {
  readonly cv: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  /** Logical size; paint in these units. */
  readonly W: number;
  readonly H: number;
  /** Seconds since the scene was (re)started; drive idle wobbles from this. */
  time = 0;

  private tweens: TweenRec[] = [];
  private parts: Particle[] = [];
  private shakeT = 0;
  private shakeAmp = 0;
  private wobT = 0;
  private wobAmp = 0;
  private flashT = 0;
  private flashColor = '#fff7e0';
  private hitstopT = 0;

  constructor(w = 640, h = 340) {
    this.W = w;
    this.H = h;
    this.cv = document.createElement('canvas');
    const dpr = Math.min(2, (globalThis.devicePixelRatio as number | undefined) ?? 1);
    this.cv.width = w * dpr;
    this.cv.height = h * dpr;
    this.cv.style.width = '100%';
    this.cv.style.borderRadius = '6px';
    this.cv.style.display = 'block';
    const g = this.cv.getContext('2d');
    if (!g) throw new Error('2d context unavailable');
    this.g = g;
    g.scale(dpr, dpr);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
  }

  /** Reset clocks and effects when a panel (re)opens. */
  restart() {
    this.time = 0;
    this.tweens.length = 0;
    this.parts.length = 0;
    this.shakeT = this.wobT = this.flashT = this.hitstopT = 0;
  }

  /** Animate a value; apply receives the eased value every frame. */
  tween(from: number, to: number, dur: number, ease: Ease, apply: (v: number) => void, done?: () => void) {
    this.tweens.push({ from, to, dur, t: 0, ease, apply, done });
  }

  /** A quick physical impact: tiny freeze + camera shake. */
  thump(amp = 5, freeze = 0.05) {
    this.shakeAmp = amp;
    this.shakeT = 0.28;
    this.hitstopT = freeze;
  }

  /** A soft full-frame glow, for wins and flashes of ghee-light. Calm mode
   *  keeps the cue but takes the sting out: half as long, dimmer (see frame). */
  flash(color = '#fff7e0', dur = 0.22) {
    this.flashColor = color;
    this.flashT = calm() ? dur * 0.5 : dur;
  }

  /**
   * Near-miss feedback: the whole frame sways side to side and settles, a
   * head-shake rather than an impact (that is what thump is for). No-op when
   * motion is reduced. (The exported wobble() below is the idle math helper.)
   */
  wobble(amp = 5) {
    if (calm()) return;
    this.wobAmp = amp;
    this.wobT = 0.36;
  }

  /**
   * Success confetti with the volume turned down: 6 to 10 petal-ish flecks
   * that drift and tumble rather than explode. Pass the region's petal
   * palette when you have one; warm neutrals otherwise. Reduced motion
   * spawns a token three so the beat still reads without the shower.
   */
  confettiSoft(x: number, y: number, palette: readonly string[] = PETAL_NEUTRALS) {
    const n = calm() ? 3 : 6 + Math.floor(fxRandom() * 5);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (fxRandom() - 0.5) * 1.9;
      const sp = 55 + fxRandom() * 55;
      this.parts.push({
        x: x + (fxRandom() - 0.5) * 14,
        y: y + (fxRandom() - 0.5) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.75 + fxRandom() * 0.35,
        age: 0,
        size: 2.6 + fxRandom() * 1.8,
        color: palette[i % palette.length] ?? '#e8c86a',
        grav: 70,
        drag: 1.6,
        kind: 'petal',
        spin: (fxRandom() - 0.5) * 9,
        rot: fxRandom() * Math.PI * 2,
      });
    }
  }

  burst(x: number, y: number, opts: Partial<Particle> & { n?: number; spread?: number; speed?: number } = {}) {
    const n = opts.n ?? 10;
    for (let i = 0; i < n; i++) {
      const a = fxRandom() * Math.PI * 2;
      const sp = (opts.speed ?? 90) * (0.4 + fxRandom() * 0.8);
      this.parts.push({
        x: x + (fxRandom() - 0.5) * (opts.spread ?? 6),
        y: y + (fxRandom() - 0.5) * (opts.spread ?? 6),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (opts.grav ?? 120) * 0.25,
        life: opts.life ?? 0.7,
        age: 0,
        size: opts.size ?? 3.5,
        color: opts.color ?? '#f2e6d0',
        grav: opts.grav ?? 120,
        drag: opts.drag ?? 2.2,
        kind: opts.kind ?? 'dot',
        spin: (fxRandom() - 0.5) * 6,
        rot: fxRandom() * Math.PI * 2,
      });
    }
  }

  /** Slow rising particles: steam over a deg, flour over a rolling board. */
  waft(x: number, y: number, color = 'rgba(255,252,244,0.35)', size = 7) {
    this.parts.push({
      x: x + (fxRandom() - 0.5) * 10,
      y,
      vx: (fxRandom() - 0.5) * 8,
      vy: -14 - fxRandom() * 10,
      life: 1.6,
      age: 0,
      size,
      color,
      grav: -6,
      drag: 0.6,
      kind: 'puff',
      spin: 0,
      rot: 0,
    });
  }

  /**
   * Advance one frame and paint. Handles hit-stop, shake transform, particle
   * update/draw (over your paint), and the win flash. Returns dt actually
   * simulated (0 during hit-stop) so panels can pause their own motion.
   */
  frame(dt: number, paint: (g: CanvasRenderingContext2D) => void): number {
    // The caps painted this frame are the panel's touch targets; last
    // frame's are gone (a cap that stopped being drawn stops answering).
    capHits.set(this.cv, []);
    if (this.hitstopT > 0) {
      this.hitstopT -= dt;
      dt = 0;
    }
    this.time += dt;

    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i]!;
      tw.t = Math.min(tw.t + dt / tw.dur, 1);
      tw.apply(tw.from + (tw.to - tw.from) * tw.ease(tw.t));
      if (tw.t >= 1) {
        this.tweens.splice(i, 1);
        tw.done?.();
      }
    }

    const g = this.g;
    g.save();
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const k = (this.shakeT / 0.28) * this.shakeAmp;
      g.translate((fxRandom() - 0.5) * k, (fxRandom() - 0.5) * k);
    }
    if (this.wobT > 0) {
      this.wobT -= dt;
      const k = Math.max(0, this.wobT / 0.36);
      g.translate(Math.sin(this.wobT * 30) * this.wobAmp * k, 0);
    }
    paint(g);

    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.parts.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.vx -= p.vx * p.drag * dt;
      p.vy -= p.vy * p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      const k = 1 - p.age / p.life;
      g.globalAlpha = p.kind === 'puff' ? k * 0.5 : k;
      g.fillStyle = p.color;
      if (p.kind === 'streak') {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(Math.atan2(p.vy, p.vx));
        g.fillRect(-p.size, -1, p.size * 2, 2);
        g.restore();
      } else if (p.kind === 'petal') {
        // A tumbling fleck: an ellipse rather than a dot, so it reads as a
        // petal or a shred of paper turning over in the air.
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.beginPath();
        g.ellipse(0, 0, p.size, p.size * 0.55 * (0.35 + 0.65 * Math.abs(Math.sin(p.rot))), 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      } else {
        const r = p.kind === 'puff' ? p.size * (1 + p.age * 0.9) : p.size * k;
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;

    if (this.flashT > 0) {
      this.flashT -= dt;
      const a = Math.max(0, this.flashT / 0.22) * 0.5;
      g.globalAlpha = calm() ? Math.min(a, 0.25) : a;
      g.fillStyle = this.flashColor;
      g.fillRect(-20, -20, this.W + 40, this.H + 40);
      g.globalAlpha = 1;
    }
    g.restore();
    return dt;
  }
}

/**
 * One entry in a panel's key legend: the keys, then what they do.
 * `keys` are glyph names ('left', 'right', 'up', 'down', 'space') or short
 * literal caps; the legend survives the how-to card closing, which the card
 * itself does not.
 */
/**
 * One row of a panel's key legend. `touch` is the row as a finger plays it,
 * for panels that answer the finger (point.ts): on glass it replaces the
 * keycaps with a fingertip and these words, and null drops the row there
 * (its job is done by the touch row above it).
 */
export type LegendItem = { readonly keys: readonly string[]; readonly does: string; readonly touch?: string | null };

const GLYPH: Record<string, string> = {
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
  space: 'space',
};

/** The touch pad's action button, named the way the pad draws it. */
export const TAP_MARK = '✦';

/** What a thumb steers with inside a panel: the floating stick, or the pad
 * buttons when the player chose those in Settings. */
function steerWord(): string {
  const body = typeof document !== 'undefined' ? document.body : null;
  return body?.classList?.contains?.('walk-buttons') === true ? 'the pad' : 'the stick';
}

const PLURAL_VERB = /^(choose|pick|walk|steer|drift|find|keep|move|ease|call|guide|turn)$/;

/** "Arrows choose" becomes "the stick chooses": the subject went singular. */
function agree(steer: string, verb?: string): string {
  if (!verb) return steer;
  return `${steer} ${PLURAL_VERB.test(verb) ? `${verb}s` : verb}`;
}

/**
 * A panel hint as a thumb reads it. Copy is written for the keyboard; on
 * glass every named key becomes the control the player can actually see:
 * Space is the pad's star button, the arrows are the stick. Pure, so the
 * tests can hold every hint a run ever shows to the same standard.
 */
export function forTouch(h: string, steer = steerWord()): string {
  const Steer = steer.charAt(0).toUpperCase() + steer.slice(1);
  return h
    .replace(/\b([Pp])ress Space\b/g, (_m, p: string) => `${p === 'P' ? 'T' : 't'}ap ${TAP_MARK}`)
    .replace(/\bUp is (\w+), Down is (\w+)/g, `${Steer} up is $1, ${steer} down is $2`)
    .replace(/\b(Dheel|Kheench), (Down|Up)\b/g, (_m, w: string, d: string) => `${w}, ${steer} ${d.toLowerCase()}`)
    .replace(
      /\b(The |the )?(Left and right|Up and down|left and right|up and down|Arrows|arrows)\b( (\w+))?/g,
      (_m, art: string | undefined, keys: string, _sp?: string, verb?: string) => {
        const capital = art === 'The ' || (!art && /^[A-Z]/.test(keys));
        return agree(capital ? Steer : steer, verb);
      },
    )
    .replace(/\bSpace\b/g, TAP_MARK);
}

/** A hint for whichever hand is playing: keys on a desk, thumbs on glass. */
export function handWords(h: string): string {
  return keysOrTaps(h, forTouch(h));
}

/**
 * Standard panel chrome: the journal-page frame every minigame lives in.
 * Returns the scene plus a hint setter; panels keep their existing root and
 * CSS classes so the pause/backdrop styling is untouched.
 *
 * `legend` paints a small row of key caps under the hint. Every panel whose
 * controls are not self-evident from the picture passes one, in the same
 * shape and the same place, so the player learns to look there once.
 */
export function mountScene(
  root: HTMLElement,
  title: string,
  scene: Scene,
  legend?: readonly LegendItem[],
): { setHint: (h: string) => void; setLegend: (l: readonly LegendItem[]) => void } {
  root.innerHTML = `
    <div class="w-panel">
      <div class="w-title">${title}</div>
      <div class="g-stage"></div>
      <div class="w-hint"></div>
      <div class="w-legend"${legend ? '' : ' style="display:none"'}>${legendHtml(legend ?? [])}</div>
    </div>`;
  root.querySelector('.g-stage')?.appendChild(scene.cv);
  const hintEl = root.querySelector('.w-hint') as HTMLElement | null;
  const legendEl = root.querySelector('.w-legend') as HTMLElement | null;
  let last = '';
  let lastLegend = legend;
  return {
    setHint(h: string) {
      if (h === last || !hintEl) return;
      last = h;
      // Every panel speaks through here, so this is where a thumb's words
      // replace a keyboard's: no panel can forget to.
      hintEl.innerHTML = handWords(h);
    },
    /** A panel whose verbs change mid-run (stack, then feed) swaps its keys. */
    setLegend(l: readonly LegendItem[]) {
      if (l === lastLegend || !legendEl) return;
      lastLegend = l;
      legendEl.innerHTML = legendHtml(l);
      // Inline, not [hidden]: the page's own .w-legend rule sets display.
      legendEl.style.display = l.length ? '' : 'none';
    },
  };
}

function legendHtml(legend: readonly LegendItem[]): string {
  const glass = isCoarseTouch() && lastDevice() !== 'pad';
  return legend
    .filter((it) => !glass || it.touch !== null)
    .map((it) =>
      glass && it.touch
        ? `<span class="w-key w-touch"><i class="w-finger" aria-hidden="true"></i>${it.touch}</span>`
        : // Every cap is a button (main.ts): a thumb that taps the arrow
          // drawn under the painting presses that arrow.
          `<span class="w-key">${it.keys.map((k) => `<i data-key="${k}">${k === 'space' ? keysOrTaps('space', TAP_MARK) : (GLYPH[k] ?? k)}</i>`).join('')}${it.does}</span>`,
    )
    .join('');
}

// ------------------------------------------------------------- painted keys
//
// The loom is the only game the critic could play without reading the caption,
// because each yarn ball wears its own arrow. These helpers make that idiom
// shared: a key cap painted into the scene, on the thing the key acts on.

export type KeyGlyph = 'left' | 'right' | 'up' | 'down' | 'space';

/** Width of the cap for a glyph, so callers can lay caps out in a row. */
export function capWidth(k: KeyGlyph): number {
  return k === 'space' ? 44 : 21;
}

/** Cream tile, ink border, one lit top edge: the shape of every cap and tag. */
function tile(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.fillStyle = 'rgba(18,12,6,0.34)';
  g.beginPath();
  g.roundRect(x + 1, y + 2, w, h, r);
  g.fill();
  g.fillStyle = '#f4ead2';
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
  g.strokeStyle = 'rgba(43,33,24,0.72)';
  g.lineWidth = 1.3;
  g.stroke();
  g.strokeStyle = 'rgba(255,250,236,0.7)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x + 2.5, y + 2);
  g.lineTo(x + w - 2.5, y + 2);
  g.stroke();
}

const CAP_H = 17;
const CAP_SS = 3; // baked at 3x so a cap stays crisp when a panel scales up
const capCache = new Map<string, HTMLCanvasElement>();

function capSprite(k: KeyGlyph): HTMLCanvasElement {
  let cv = capCache.get(k);
  if (cv) return cv;
  const w = capWidth(k);
  cv = document.createElement('canvas');
  cv.width = (w + 4) * CAP_SS;
  cv.height = (CAP_H + 4) * CAP_SS;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2d context unavailable');
  g.scale(CAP_SS, CAP_SS);
  tile(g, 1, 1, w, CAP_H, 4);
  const cx = 1 + w / 2;
  const cy = 1 + CAP_H / 2;
  if (k === 'space') {
    g.fillStyle = '#2b2118';
    // On glass the cap wears the pad's star: the button the thumb will press.
    const glass = isCoarseTouch();
    g.font = glass ? '600 13px Literata, Georgia, serif' : '600 9.5px Literata, Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(glass ? TAP_MARK : 'space', cx, cy + (glass ? 1 : 0.5));
  } else {
    g.translate(cx, cy);
    g.rotate(k === 'up' ? -Math.PI / 2 : k === 'down' ? Math.PI / 2 : k === 'left' ? Math.PI : 0);
    g.strokeStyle = '#2b2118';
    g.lineWidth = 1.7;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-4.5, 0);
    g.lineTo(4, 0);
    g.moveTo(0.8, -3.4);
    g.lineTo(4.6, 0);
    g.lineTo(0.8, 3.4);
    g.stroke();
  }
  capCache.set(k, cv);
  return cv;
}

/**
 * A key cap: a small cream tile with the key's mark on it, drawn where the
 * hand is looking. Baked once per glyph, so a panel that shows four of them
 * every frame pays for one drawImage each.
 */
export function keyCap(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  k: KeyGlyph,
  alpha = 1,
  scale = 1,
): number {
  const cv = capSprite(k);
  // On glass a cap is a button a thumb will try, so it is drawn a size up.
  const glass = isCoarseTouch() ? GLASS_CAP : 1;
  const w = (cv.width / CAP_SS) * scale * glass;
  const h = (cv.height / CAP_SS) * scale * glass;
  const a = g.globalAlpha;
  g.globalAlpha = a * alpha;
  g.drawImage(cv, x - w / 2, y - h / 2, w, h);
  g.globalAlpha = a;
  recordCap(g, k, x, y, w, h);
  // Returned so a caller can place text after the cap. Glyph widths differ a
  // lot ('space' against an arrow), so a fixed gap silently collides.
  return w;
}

/** How much bigger a cap is drawn under a finger. */
const GLASS_CAP = 1.3;

/**
 * Where each painted cap sat this frame, as fractions of its canvas, so a
 * tap on the cap presses its key. The caps look like buttons and players
 * press them; under the panel's compass a tap on the bottom row's left
 * arrow used to read as "down".
 */
export type CapHit = { k: KeyGlyph; cx: number; cy: number; w: number; h: number };
const capHits = new WeakMap<HTMLCanvasElement, CapHit[]>();

function recordCap(g: CanvasRenderingContext2D, k: KeyGlyph, x: number, y: number, w: number, h: number) {
  const list = capHits.get(g.canvas);
  if (!list || typeof g.getTransform !== 'function') return;
  const m = g.getTransform();
  const cx = m.a * x + m.c * y + m.e;
  const cy = m.b * x + m.d * y + m.f;
  const sx = Math.hypot(m.a, m.b);
  const sy = Math.hypot(m.c, m.d);
  const W = g.canvas.width || 1;
  const H = g.canvas.height || 1;
  list.push({ k, cx: cx / W, cy: cy / H, w: (w * sx) / W, h: (h * sy) / H });
}

/** The finger's least target, in CSS px (WCAG and Apple's HIG agree). */
export const TOUCH_MIN = 44;

/**
 * The key a pointer at (px, py), in the canvas's own CSS box of size
 * (bw, bh), presses, if it landed on a painted cap. Every cap answers over
 * at least TOUCH_MIN square, more if it is drawn bigger; the nearest centre
 * wins where two reach. Pure, for the tests.
 */
export function capAtPoint(caps: readonly CapHit[], px: number, py: number, bw: number, bh: number): KeyGlyph | null {
  let best: KeyGlyph | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const c of caps) {
    const cx = c.cx * bw;
    const cy = c.cy * bh;
    const hw = Math.max(c.w * bw, TOUCH_MIN) / 2;
    const hh = Math.max(c.h * bh, TOUCH_MIN) / 2;
    const dx = Math.abs(px - cx);
    const dy = Math.abs(py - cy);
    if (dx > hw || dy > hh) continue;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = c.k;
    }
  }
  return best;
}

/** The painted cap under a pointer in this panel, if any. */
export function capUnder(root: HTMLElement, clientX: number, clientY: number): KeyGlyph | null {
  const cv = root.querySelector<HTMLCanvasElement>('.g-stage canvas');
  if (!cv) return null;
  const caps = capHits.get(cv);
  if (!caps || caps.length === 0) return null;
  const r = cv.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  return capAtPoint(caps, clientX - r.left, clientY - r.top, r.width, r.height);
}

const tagCache = new Map<string, HTMLCanvasElement>();

/**
 * A hand-lettered tag on cream paper: the diegetic way to name the thing the
 * player is looking at, instead of naming it in the caption. Baked per string;
 * panels name a handful of things, so the cache stays small.
 */
export function paperTag(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  size = 11,
  alpha = 1,
): void {
  const key = `${size}|${text}`;
  let cv = tagCache.get(key);
  if (!cv) {
    const probe = document.createElement('canvas').getContext('2d');
    if (!probe) throw new Error('2d context unavailable');
    probe.font = `600 ${size}px Literata, Georgia, serif`;
    const w = Math.ceil(probe.measureText(text).width) + 16;
    const h = size + 9;
    cv = document.createElement('canvas');
    cv.width = (w + 4) * CAP_SS;
    cv.height = (h + 4) * CAP_SS;
    const tg = cv.getContext('2d');
    if (!tg) throw new Error('2d context unavailable');
    tg.scale(CAP_SS, CAP_SS);
    tile(tg, 1, 1, w, h, 3);
    tg.fillStyle = '#2b2118';
    tg.font = `600 ${size}px Literata, Georgia, serif`;
    tg.textAlign = 'center';
    tg.textBaseline = 'middle';
    tg.fillText(text, 1 + w / 2, 1 + h / 2 + 0.5);
    tagCache.set(key, cv);
  }
  const w = cv.width / CAP_SS;
  const h = cv.height / CAP_SS;
  const a = g.globalAlpha;
  g.globalAlpha = a * alpha;
  g.drawImage(cv, x - w / 2, y - h / 2, w, h);
  g.globalAlpha = a;
}

/** Draw with squash and stretch about (x, y): sy < 1 squashes, > 1 stretches. */
export function squashed(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number,
  draw: (g: CanvasRenderingContext2D) => void,
) {
  g.save();
  g.translate(x, y);
  g.scale(sx, sy);
  g.translate(-x, -y);
  draw(g);
  g.restore();
}

// ------------------------------------------------------------- press marks
//
// The timing games used to say only "early" or "late". A hand that is a
// tenth of a second off cannot learn from that, so every strike window now
// keeps the last few presses as small marks on its own bar, and the hard
// tellings say how far off each one was, in the game's own measures.

/** How far off a press landed, as a cook would say it. Negative is early. */
export function offBy(seconds: number): string {
  const s = Math.abs(seconds);
  const size = s < 0.07 ? 'a hair' : s < 0.16 ? 'a breath' : s < 0.35 ? 'half a beat' : 'a full beat';
  return `${size} ${seconds < 0 ? 'early' : 'late'}`;
}

type Mark = { u: number; good: boolean; age: number };
const MARK_LIFE = 6;
const MARK_KEEP = 6;

/** The last few presses on one timing bar, in that bar's own units. */
export class PressMarks {
  private marks: Mark[] = [];

  /** `u` is where the marker stood when the press landed, in the bar's units. */
  add(u: number, good: boolean): void {
    this.marks.push({ u, good, age: 0 });
    if (this.marks.length > MARK_KEEP) this.marks.shift();
  }

  clear(): void {
    this.marks.length = 0;
  }

  tick(dt: number): void {
    for (const m of this.marks) m.age += dt;
    while (this.marks.length && this.marks[0]!.age > MARK_LIFE) this.marks.shift();
  }

  /**
   * Paint each mark as a short stroke across the bar. `at` maps a bar unit
   * to a point and the bar's normal angle there (PI/2 for a flat bar).
   */
  paint(g: CanvasRenderingContext2D, at: (u: number) => { x: number; y: number; a: number }, len = 9): void {
    if (!this.marks.length) return;
    const a0 = g.globalAlpha;
    g.lineCap = 'round';
    const last = this.marks.length - 1;
    this.marks.forEach((m, i) => {
      const p = at(m.u);
      const fade = Math.max(0, 1 - m.age / MARK_LIFE);
      const k = i === last ? 1 : 0.55;
      const dx = Math.cos(p.a) * len;
      const dy = Math.sin(p.a) * len;
      for (const [color, width] of [
        ['rgba(20,12,6,0.55)', 4.2],
        [m.good ? '#ffe7a8' : '#e0785a', 2.2],
      ] as const) {
        g.globalAlpha = a0 * fade * k;
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(p.x - dx, p.y - dy);
        g.lineTo(p.x + dx, p.y + dy);
        g.stroke();
      }
    });
    g.globalAlpha = a0;
  }
}
