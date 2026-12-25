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
import { offerKeep } from '../keepcopy';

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
  /** Finish layers (a plate, a crowd) painted over the panel's own scene. */
  private overlays: Overlay[] = [];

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
    this.overlays.length = 0;
    this.shakeT = this.wobT = this.flashT = this.hitstopT = 0;
  }

  /** Lay a finish layer over the scene until the panel (re)opens. */
  overlay(o: Overlay) {
    this.overlays.push(o);
  }

  /**
   * Petals (or paper, or marigolds) drifting down from the top edge over the
   * whole frame: the soft rain of a finish. Reduced motion lets three fall.
   */
  petalRain(palette: readonly string[] = PETAL_NEUTRALS, n = 14) {
    const count = calm() ? 3 : n;
    for (let i = 0; i < count; i++) {
      this.parts.push({
        x: ((i + fxRandom()) / count) * this.W,
        y: -6 - fxRandom() * 40,
        vx: (fxRandom() - 0.5) * 24,
        vy: 26 + fxRandom() * 26,
        life: 2.4 + fxRandom() * 1.2,
        age: 0,
        size: 2.8 + fxRandom() * 1.6,
        color: palette[i % palette.length] ?? '#e8c86a',
        grav: 14,
        drag: 0.3,
        kind: 'petal',
        spin: (fxRandom() - 0.5) * 7,
        rot: fxRandom() * Math.PI * 2,
      });
    }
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
    for (let i = 0; i < this.overlays.length; i++) {
      const o = this.overlays[i]!;
      if (o.tick(dt) === false) this.overlays.splice(i--, 1);
      else o.paint(g);
    }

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
): PanelChrome {
  root.innerHTML = `
    <div class="w-panel">
      <div class="w-title">${title}</div>
      <div class="g-stage"><div class="w-say" aria-live="polite"></div></div>
      <div class="w-hint"></div>
      <div class="w-legend"${legend ? '' : ' style="display:none"'}>${legendHtml(legend ?? [])}</div>
    </div>`;
  root.querySelector('.g-stage')?.appendChild(scene.cv);
  const hintEl = root.querySelector('.w-hint') as HTMLElement | null;
  const legendEl = root.querySelector('.w-legend') as HTMLElement | null;
  const sayEl = root.querySelector('.w-say') as HTMLElement | null;
  const panelEl = root.querySelector('.w-panel') as HTMLElement | null;
  let last = '';
  let lastLegend = legend;
  return {
    /**
     * Somebody in the scene talks: a small bubble at the painting's top
     * edge that fades on its own, so the caption under the painting can stay
     * what the hands do. The net's gossip and Hana's sky lines used to take
     * the caption's place while you were steering by it. Call it when they
     * speak; the same line said twice is said twice.
     */
    setSay(text: string) {
      if (!sayEl) return;
      // The fade is a CSS animation, so a pause or a virtual clock holds it.
      sayEl.classList.remove('on');
      if (!text) return;
      sayEl.innerHTML = text;
      sayEl.style.setProperty('--hold', `${sayHold(text)}s`);
      void sayEl.offsetWidth; // restart the animation for a new line
      sayEl.classList.add('on');
    },
    setHint(h: string) {
      if (h === last || !hintEl) return;
      last = h;
      // Every panel speaks through here, so this is where a thumb's words
      // replace a keyboard's: no panel can forget to.
      hintEl.innerHTML = handWords(h);
      // A long caption takes its room from the painting, not from below the
      // screen: a phone lying down sizes the art to what is left (index.html).
      panelEl?.style.setProperty('--hint-h', `${hintEl.offsetHeight}px`);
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

/** What a panel's chrome lets it say: the cue, a villager's line, the keys. */
export type PanelChrome = {
  setHint: (h: string) => void;
  setSay: (text: string) => void;
  setLegend: (l: readonly LegendItem[]) => void;
};

/** Seconds a spoken line stays up: long enough to read twice at a glance. */
export function sayHold(text: string): number {
  const words = text.replace(/<[^>]*>/g, '').trim().split(/\s+/).length;
  return Math.min(7, 2.2 + words * 0.32);
}

/**
 * A finish screen: whoever was speaking has finished (a stale bubble sat
 * over the row's and the star deck's payoffs, two voices at once), and the
 * legend says only how to go on, not the verbs the game no longer wants.
 * main.ts calls it once, on the frame a panel reaches 'done'.
 */
export function finishChrome(root: HTMLElement): void {
  root.querySelector('.w-say')?.classList.remove('on');
  const legendEl = root.querySelector('.w-legend') as HTMLElement | null;
  if (legendEl && legendEl.style.display !== 'none') legendEl.innerHTML = legendHtml(GO_ON, false);
}

const GO_ON: readonly LegendItem[] = [{ keys: ['space'], does: 'go on', touch: 'tap to go on' }];

function legendHtml(legend: readonly LegendItem[], help = true): string {
  const glass = isCoarseTouch() && lastDevice() !== 'pad';
  const keys = legend
    .filter((it) => !glass || it.touch !== null)
    .map((it) =>
      glass && it.touch
        ? `<span class="w-key w-touch"><i class="w-finger" aria-hidden="true"></i>${it.touch}</span>`
        : // Every cap is a button (main.ts): a thumb that taps the arrow
          // drawn under the painting presses that arrow.
          `<span class="w-key">${it.keys.map((k) => `<i data-key="${k}">${k === 'space' ? keysOrTaps('space', TAP_MARK) : (GLYPH[k] ?? k)}</i>`).join('')}${it.does}</span>`,
    )
    .join('');
  // The how-to card no longer stands in front of a first meeting; it is one
  // key away instead, for a keyboard (glass has no ? to press).
  return help && legend.length && !isCoarseTouch() ? `${keys}<span class="w-key w-help"><i>?</i>how to</span>` : keys;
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

// ------------------------------------------------------------- the finish kit
//
// A finish should feel like a celebration, and it should be done, not told.
// Every panel's won payoff can lay one of these over its own scene: the
// plate moment for a cooked dish, a crowd that comes to its feet where the
// text says a crowd roars, two old hands on a card table. Each is short
// (under 2 s to land), never takes input, and stays put while the payoff is
// up; Space closes the panel through it exactly as before.

/** A layer the scene paints over the panel's own picture, every frame. */
export type Overlay = {
  /** Return false when the layer is spent and should go. */
  tick(dt: number): boolean | void;
  paint(g: CanvasRenderingContext2D): void;
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** A cream ceramic plate seen at a low angle, centred on (0, 0). */
export function plateUnder(g: CanvasRenderingContext2D, w = 150) {
  const h = w * 0.3;
  g.fillStyle = 'rgba(14,9,4,0.35)';
  g.beginPath();
  g.ellipse(0, h * 0.28, w * 0.52, h * 0.55, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#efe6d2';
  g.beginPath();
  g.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e2d6bb';
  g.beginPath();
  g.ellipse(0, h * 0.04, w * 0.36, h * 0.34, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,252,240,0.75)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.ellipse(0, -h * 0.02, w * 0.47, h * 0.42, 0, Math.PI * 1.05, Math.PI * 1.95);
  g.stroke();
}

export type PlateSpec = {
  /** The dish's own name, written in Nani's hand ("adobong manok"). */
  name: string;
  /** Paints the dish centred on (0, 0), about 150 wide. Absent when the
   * panel's own picture is already the hero (the folded sadya leaf): then
   * only the name, the petals and the pen come. */
  dish?: (g: CanvasRenderingContext2D) => void;
  /** Where the name's slip sits when there is no dish, in scene units. */
  nameY?: number;
  /** Where the dish slides in from, in scene units; defaults to below centre. */
  from?: readonly [number, number];
  /** Draw a plate under the dish (default true; a pot or a glass may not want one). */
  plate?: boolean;
  /** The region's petals, for the soft rain. */
  petals?: readonly string[];
  /** Steam off the dish (default true). */
  steam?: boolean;
  /** Called once as the pen starts writing: the scratch. */
  onWrite?: () => void;
  /** Size of the dish on its plate, 1 = as painted. */
  size?: number;
  /** Where the dish lands, in scene units; the middle by default. A bowl
   * handed across lands with the people it was for, not on its own pot. */
  to?: readonly [number, number];
  /** Skin of the two hands that carry the dish in and let it go. */
  hands?: string;
};

const PLATE_DIM = 0.36;
const PLATE_SLIDE = 0.36;
const PLATE_SETTLE = 0.66;
const PLATE_WRITE: readonly [number, number] = [0.45, 1.15];
const PLATE_PEN: readonly [number, number] = [1.2, 1.75];

/**
 * The plate moment: the kitchen dims, the dish slides to the centre and
 * lands with a squash (0.85, 1.06, 1.0), steam rises, the region's petals
 * fall, and the dish's own name writes itself on a slip of Nani's paper
 * before a small pen flies off to the journal's corner. Kamla's tawa did
 * this alone; now every cooked finish does. Reduced motion keeps the
 * picture and the name and drops the travel.
 */
export function platePop(scene: Scene, spec: PlateSpec): void {
  offerKeep(scene, spec.name);
  const still = calm();
  const [cx, cy] = spec.to ?? [scene.W / 2, scene.H * 0.44];
  const [fx, fy] = spec.from ?? [cx, scene.H + 60];
  const size = spec.size ?? 1.2;
  let t = 0;
  let wrote = false;
  let steamAt = 0.2;
  let rained = false;
  const slip = nameSlip(spec.name);
  let baked: HTMLCanvasElement | null = null;
  scene.overlay({
    tick(dt) {
      t += dt;
      if (!rained && t >= 0.3) {
        rained = true;
        scene.petalRain(spec.petals);
      }
      if (!wrote && t >= PLATE_WRITE[0]) {
        wrote = true;
        spec.onWrite?.();
      }
      if (spec.dish && spec.steam !== false && t >= steamAt && t < 6) {
        steamAt = t + (still ? 0.6 : 0.22);
        scene.waft(cx + (fxRandom() - 0.5) * 50 * size, cy - 18 * size, 'rgba(255,252,244,0.42)', 7);
      }
    },
    paint(g) {
      if (spec.dish) paintDish(g, t);
      // The name, written left to right on its slip.
      const w = clamp01((t - PLATE_WRITE[0]) / (PLATE_WRITE[1] - PLATE_WRITE[0]));
      if (w > 0) paintName(g, w, t);
    },
  });

  function paintDish(g: CanvasRenderingContext2D, t: number) {
    const dimK = clamp01(t / 0.25);
    g.fillStyle = `rgba(16,10,6,${(PLATE_DIM * dimK).toFixed(3)})`;
    g.fillRect(-20, -20, scene.W + 40, scene.H + 40);
    // A pool of warm light where the dish is going to land.
    const hw = 190 * size;
    g.globalAlpha = 0.55 * dimK;
    g.drawImage(halo(), cx - hw, cy - hw * 0.62, hw * 2, hw * 1.24);
    g.globalAlpha = 1;
    const k = still ? 1 : easeOutCubic(clamp01(t / PLATE_SLIDE));
    const x = fx + (cx - fx) * k;
    const y = fy + (cy - fy) * k;
    // The landing: squashed flat on arrival, a little tall, then home.
    let sy = 1;
    if (!still && t >= PLATE_SLIDE && t < PLATE_SETTLE) {
      const u = (t - PLATE_SLIDE) / (PLATE_SETTLE - PLATE_SLIDE);
      sy = u < 0.4 ? 0.85 + (1.06 - 0.85) * (u / 0.4) : 1.06 - 0.06 * ((u - 0.4) / 0.6);
    }
    const sx = 1 / Math.sqrt(sy);
    baked ??= bakeDish(spec);
    const bw = (baked.width / DISH_SS) * size;
    const bh = (baked.height / DISH_SS) * size;
    squashed(g, x, y + 16 * size, sx, sy, (g2) => g2.drawImage(baked!, x - bw / 2, y - bh / 2, bw, bh));
    if (spec.hands && !still) paintHands(g, x, y, size, t, spec.hands);
  }

  /** Two hands carry the bowl across, hold it a breath once it lands, and let go. */
  function paintHands(g: CanvasRenderingContext2D, x: number, y: number, size: number, t: number, skin: string) {
    const gone = clamp01((t - PLATE_SETTLE - 0.2) / 0.35);
    if (gone >= 1) return;
    g.save();
    g.globalAlpha = 1 - gone;
    for (const s of [-1, 1]) {
      const hx = x + s * 50 * size;
      const hy = y + 8 * size + gone * 36;
      g.strokeStyle = '#e8dcc4';
      g.lineWidth = 13;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(hx + s * 26, scene.H + 30);
      g.quadraticCurveTo(hx + s * 22, hy + 40, hx + s * 4, hy + 9);
      g.stroke();
      g.fillStyle = skin;
      g.beginPath();
      g.ellipse(hx, hy, 9, 7, s * 0.4, 0, Math.PI * 2);
      g.fill();
      // The thumb over the rim, holding on.
      g.beginPath();
      g.ellipse(hx - s * 4, hy - 8, 4, 3, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function paintName(g: CanvasRenderingContext2D, w: number, t: number) {
    const sw = slip.paper.width / CAP_SS;
    const sh = slip.paper.height / CAP_SS;
    const nx = cx - sw / 2;
    const ny = spec.dish ? cy + 62 * size : (spec.nameY ?? scene.H * 0.7);
    g.save();
    g.globalAlpha = clamp01(w * 4);
    g.translate(cx, ny + sh / 2);
    g.rotate(-0.025);
    g.translate(-cx, -(ny + sh / 2));
    // The paper first, then the ink as far as the pen has got.
    g.drawImage(slip.paper, nx, ny, sw, sh);
    const inkW = still ? 1 : easeInOutSine(w);
    if (inkW > 0) g.drawImage(slip.ink, 0, 0, slip.ink.width * inkW, slip.ink.height, nx, ny, sw * inkW, sh);
    g.restore();
    // The pen leaves the slip for the journal's corner.
    const p = clamp01((t - PLATE_PEN[0]) / (PLATE_PEN[1] - PLATE_PEN[0]));
    if (p > 0 && p < 1) {
      const q = still ? 0 : easeInCubic(p);
      const px = nx + sw + 4 + (scene.W - 22 - (nx + sw + 4)) * q;
      const py = ny + 8 + (20 - (ny + 8)) * q - Math.sin(Math.PI * q) * 30;
      g.save();
      g.globalAlpha = still ? 1 - p : p < 0.85 ? 1 : (1 - p) / 0.15;
      g.font = "600 20px Literata, Georgia, serif";
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(30,20,10,0.7)';
      g.strokeText('✎', px, py);
      g.fillStyle = '#fff1cf';
      g.fillText('✎', px, py);
      g.restore();
    }
  }
}

let haloCv: HTMLCanvasElement | null = null;

/** The plate moment's warm light, one radial gradient baked for good. */
function halo(): HTMLCanvasElement {
  if (haloCv) return haloCv;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2d context unavailable');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,214,150,0.9)');
  grad.addColorStop(0.5, 'rgba(255,196,120,0.35)');
  grad.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  haloCv = cv;
  return cv;
}

const DISH_SS = 2;
const DISH_W = 240;
const DISH_H = 180;

/** The dish on its plate, painted once at twice the size it is shown. */
function bakeDish(spec: PlateSpec): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = DISH_W * DISH_SS;
  cv.height = DISH_H * DISH_SS;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2d context unavailable');
  g.scale(DISH_SS, DISH_SS);
  g.translate(DISH_W / 2, DISH_H / 2);
  if (spec.plate !== false) {
    g.save();
    g.translate(0, 12);
    plateUnder(g, 170);
    g.restore();
  }
  spec.dish?.(g);
  return cv;
}

type Slip = { paper: HTMLCanvasElement; ink: HTMLCanvasElement };
const slipCache = new Map<string, Slip>();

/** A torn slip of journal paper and, apart, the name in Caveat; baked once. */
function nameSlip(name: string): Slip {
  const hit = slipCache.get(name);
  if (hit) return hit;
  const font = "600 28px Caveat, 'Segoe Script', cursive";
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) throw new Error('2d context unavailable');
  probe.font = font;
  const w = Math.ceil(probe.measureText(name).width) + 34;
  const h = 40;
  const sheet = (draw: (g: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement('canvas');
    cv.width = w * CAP_SS;
    cv.height = h * CAP_SS;
    const g = cv.getContext('2d');
    if (!g) throw new Error('2d context unavailable');
    g.scale(CAP_SS, CAP_SS);
    draw(g);
    return cv;
  };
  const slip = {
    paper: sheet((g) => {
      g.fillStyle = 'rgba(14,9,4,0.35)';
      g.fillRect(3, 4, w - 4, h - 4);
      g.fillStyle = '#f4ead2';
      g.beginPath();
      // A ragged right edge, as if torn from the back of the book.
      g.moveTo(1, 1);
      g.lineTo(w - 6, 1);
      for (let y = 1; y < h - 2; y += 4) g.lineTo(w - 3 - ((y * 7) % 5), y + 2);
      g.lineTo(w - 6, h - 2);
      g.lineTo(1, h - 2);
      g.closePath();
      g.fill();
    }),
    ink: sheet((g) => {
      g.fillStyle = '#2b2118';
      g.font = font;
      g.textBaseline = 'middle';
      g.fillText(name, 14, h / 2 + 1);
    }),
  };
  slipCache.set(name, slip);
  return slip;
}

/**
 * A painted thing that drops into place over the scene at `at` seconds and
 * lands with a squash: a slate, a sign, a second dish. Baked once.
 */
export function popIn(
  scene: Scene,
  spec: { draw: (g: CanvasRenderingContext2D) => void; x: number; y: number; at?: number; size?: number },
): void {
  const still = calm();
  const at = spec.at ?? 0.5;
  const size = spec.size ?? 1;
  let baked: HTMLCanvasElement | null = null;
  let t = 0;
  scene.overlay({
    tick(dt) {
      t += dt;
    },
    paint(g) {
      const u = t - at;
      if (u <= 0) return;
      baked ??= bakeDish({ name: '', dish: spec.draw, plate: false });
      const k = still ? 1 : easeOutBack(clamp01(u / 0.32));
      const bw = (baked.width / DISH_SS) * size;
      const bh = (baked.height / DISH_SS) * size;
      g.save();
      g.globalAlpha = clamp01(u / 0.12);
      squashed(g, spec.x, spec.y + bh * 0.3, 1 / Math.sqrt(k || 0.01), k, (g2) =>
        g2.drawImage(baked!, spec.x - bw / 2, spec.y - bh / 2, bw, bh),
      );
      g.restore();
    },
  });
}

export type CrowdSpec = {
  /** The stretch of bank, beach, or roofline the crowd stands along. */
  x0: number;
  x1: number;
  /** Where their feet are. A number, or a function of x for a sloped roofline. */
  y: number | ((x: number) => number);
  /** 6 to 10 is a crowd; fewer is a family. */
  n?: number;
  /** Height of a grown figure in scene units. */
  height?: number;
  /** Silhouette inks, cycled. */
  inks?: readonly string[];
  /** Seconds before the first one comes up. */
  delay?: number;
  /** Seconds they stay before sitting back down; forever when absent. */
  life?: number;
};

/**
 * A crowd where the text says one roars: simple silhouettes that come up
 * to their feet, hop twice with their arms up (each a beat after the last,
 * so it ripples), squash on landing, and keep waving. Reduced motion stands
 * them up with their arms raised and leaves it there.
 */
export function crowd(scene: Scene, spec: CrowdSpec): void {
  const still = calm();
  const n = spec.n ?? 8;
  const H0 = spec.height ?? 26;
  const inks = spec.inks ?? ['rgba(30,22,30,0.88)', 'rgba(44,30,34,0.88)', 'rgba(26,28,38,0.88)'];
  const folk = Array.from({ length: n }, (_, i) => {
    const x = spec.x0 + ((i + 0.5 + (fxRandom() - 0.5) * 0.6) / n) * (spec.x1 - spec.x0);
    return {
      x,
      y: typeof spec.y === 'number' ? spec.y : spec.y(x),
      h: H0 * (0.82 + fxRandom() * 0.34) * (i % 4 === 3 ? 0.72 : 1), // a child in every few
      at: (spec.delay ?? 0) + i * 0.07 + fxRandom() * 0.08,
      ink: inks[i % inks.length] ?? 'rgba(30,22,30,0.88)',
      wave: fxRandom() * Math.PI * 2,
    };
  });
  let t = 0;
  const life = spec.life ?? Number.POSITIVE_INFINITY;
  scene.overlay({
    tick(dt) {
      t += dt;
      return t < life + 0.5;
    },
    paint(g) {
      for (const f of folk) {
        const u = t - f.at;
        if (u <= 0) continue;
        // Up onto their feet from behind the bank line, and down again after.
        const down = clamp01((t - life) / 0.3);
        const rise = (still ? 1 : easeOutCubic(clamp01(u / 0.22))) * (1 - down);
        const hopT = u - 0.22;
        let lift = 0;
        let sy = 1;
        if (!still && hopT > 0 && hopT < 0.72) {
          const hop = hopT % 0.36;
          if (hop < 0.28) lift = Math.sin((Math.PI * hop) / 0.28) * f.h * 0.32;
          else sy = 0.86;
        }
        const arms = still ? 1 : hopT < 0.72 ? 1 : 0.65 + 0.35 * Math.sin(t * 5 + f.wave);
        g.save();
        g.beginPath();
        g.rect(f.x - f.h, f.y - f.h * 2, f.h * 2, f.h * 2); // the bank hides their feet as they rise
        g.clip();
        squashed(g, f.x, f.y, 1 / Math.sqrt(sy), sy, (g2) => figure(g2, f.x, f.y + (1 - rise) * f.h - lift, f.h, arms, f.ink));
        g.restore();
      }
    },
  });
}

/** One cheering silhouette with its feet at (x, y). `arms` 1 = straight up. */
function figure(g: CanvasRenderingContext2D, x: number, y: number, h: number, arms: number, ink: string) {
  g.fillStyle = ink;
  g.strokeStyle = ink;
  g.beginPath();
  g.roundRect(x - h * 0.17, y - h * 0.64, h * 0.34, h * 0.64, [h * 0.14, h * 0.14, h * 0.04, h * 0.04]);
  g.fill();
  g.beginPath();
  g.arc(x, y - h * 0.79, h * 0.14, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = Math.max(1.6, h * 0.09);
  g.lineCap = 'round';
  const reach = h * (0.18 + 0.2 * arms);
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + side * h * 0.13, y - h * 0.58);
    g.lineTo(x + side * (h * 0.2 + reach * 0.35), y - h * 0.58 - reach);
    g.stroke();
  }
}

export type SlapSpec = {
  /** The table edge the palms come down on. */
  table: number;
  /** Where each hand lands. */
  left: number;
  right: number;
  skin?: string;
  sleeve?: string;
  /** Each palm landing: the thump and its sound. */
  onSlap?: () => void;
};

/**
 * Two old hands come in from the table's edges and slap it, one and then
 * the other: the circolo's applause, which is louder than clapping.
 */
export function slapHands(scene: Scene, spec: SlapSpec): void {
  const still = calm();
  const hits = [0.28, 0.52];
  let t = 0;
  let next = 0;
  scene.overlay({
    tick(dt) {
      t += dt;
      while (next < hits.length && t >= (hits[next] ?? 0)) {
        next++;
        spec.onSlap?.();
        if (!still) scene.thump(4, 0.04);
      }
    },
    paint(g) {
      // In from the edge and hovering, then down on its beat, then resting.
      const pose = (land: number) => ({
        k: still ? 1 : easeOutCubic(clamp01(t / 0.22)),
        up: still || t >= land ? 0 : 14 * clamp01((land - t) / 0.12),
      });
      hand(g, scene, spec, -1, pose(hits[0] ?? 0.28));
      hand(g, scene, spec, 1, pose(hits[1] ?? 0.52));
    },
  });
}

function hand(
  g: CanvasRenderingContext2D,
  scene: Scene,
  spec: SlapSpec,
  side: -1 | 1,
  p: { k: number; up: number },
) {
  const edge = side < 0 ? -30 : scene.W + 30;
  const land = side < 0 ? spec.left : spec.right;
  const hx = edge + (land - edge) * p.k;
  const hy = spec.table - p.up;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = spec.sleeve ?? '#3b3242';
  g.lineWidth = 22;
  g.beginPath();
  g.moveTo(edge, spec.table + 26);
  g.lineTo(hx - side * 22, hy + 4);
  g.stroke();
  g.strokeStyle = 'rgba(255,248,236,0.5)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(hx - side * 30, hy - 2);
  g.lineTo(hx - side * 22, hy + 14);
  g.stroke();
  // A flat palm, four fingers spread toward the middle of the table, a thumb.
  const skin = spec.skin ?? '#b98663';
  g.fillStyle = 'rgba(20,12,6,0.28)';
  g.beginPath();
  g.ellipse(hx + side * 4, hy + 8, 26, 9, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(hx, hy + 2, 19, 12, side * 0.1, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.ellipse(hx + side * (20 + (i === 0 || i === 3 ? 0 : 3)), hy - 7 + i * 5.2, 9, 2.9, side * (0.12 - i * 0.08), 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.ellipse(hx + side * 6, hy - 11, 4, 8, side * 0.9, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(70,40,24,0.45)';
  g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(hx - side * 6, hy + 8);
  g.quadraticCurveTo(hx + side * 4, hy + 3, hx + side * 12, hy + 6);
  g.stroke();
  g.restore();
}
