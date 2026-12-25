import { makeDishArt } from '../art/dishes';

/**
 * The small ceremonies of saying yes. Two of them, sharing one clock:
 *
 * - The bowl lands. Someone feeds you, the words pause, the dish the journal
 *   already paints drops in front of the traveler with a squash and a tok,
 *   steam writes its name in Nani's hand, one note holds in the region's
 *   instrument, and the prompt asks you to say yes. On yes the traveler takes
 *   the bowl up in both hands and drinks (or bites), a small thought rises,
 *   whoever fed you answers in their own way, and only then does the page
 *   fly to the journal. About three seconds; one press. Each dish is taken a
 *   little differently (SERVINGS), so the tenth is not a stamp.
 * - A page is learned. A word lifts out of the words in her handwriting, the
 *   speaker says it, and it floats off into the ✎; a dish or a keepsake does
 *   the same with its own painting. The box holds about 1.2 s; Space goes on.
 *   A second word close behind the first lifts without holding the box.
 *
 * Both are played from the game loop's dt, not CSS keyframes or timers, so a
 * paused game pauses them and a capture rig steps them frame by frame. Both
 * pause the text box on a line (Textbox.onLineDone) and release it after.
 * Reduced motion keeps every beat and drops the travel: things fade where
 * they are. Mute is the audio bus's business; nothing here is only a sound.
 */

/** A bowl about to land: on line `line` of node `node`. */
export type BowlReq = {
  node: string;
  line: number;
  dish: string;
  title: string;
  /** The dish's page fills with this bowl (so the yes stamps it). */
  fresh: boolean;
};

/** A page about to be learned on a line. */
export type PageReq = {
  node: string;
  line: number;
  id: string;
  kind: 'word' | 'dish' | 'keepsake';
  title: string;
  /** The word in its own writing, under it. */
  script?: string;
  /** Who says the word. */
  who?: string;
};

export type CeremonyHost = {
  /** Where the overlays live (the HUD over the frame). */
  layer: HTMLElement;
  textboxEl: HTMLElement;
  audio: {
    tok(): void;
    stamp(): void;
    chime(): void;
    heldNote(): void;
    sayWord(word: string, who?: string): void;
    /** The first taste: a sip or a bite, and a satisfied "mm". */
    savor(bite: boolean): void;
  };
  /** The traveler's hands: the bowl held at the chest, at the lips, or put down. */
  pose(p: 'hold' | 'sip' | null): void;
  /** Whoever fed you answers the yes. */
  answer(g: Gesture): void;
  /** Which way the traveler faces (the bowl is held on that side). */
  facing(): 'up' | 'down' | 'left' | 'right';
  /** Seated, the hands are lower. */
  seated(): boolean;
  /** A page's spark at the traveler's feet, as the old toast had. */
  sparkle(): void;
  reduceMotion(): boolean;
  /** The traveler's feet in layer pixels: the bowl is set down just in front of them. */
  feet(): [number, number] | null;
  /** The top of the traveler's head in layer pixels: the steam writes above it. */
  head(): [number, number] | null;
  /** The ✎ on screen, if one is (the touch pad's); else the corner sigil is used. */
  quill(): DOMRect | null;
  /** "Space: say yes", in the words of the device in hand. */
  yesPrompt(): string;
  /** Let the held line go on. */
  release(): void;
  /** Go on past it too (a press that skipped a hold also turns the line). */
  advance(): void;
};

// ------------------------------------------------------------ the timelines

/** Bowl beats, seconds from the start. */
export const BOWL = {
  /** The bowl reaches the table. */
  land: 0.38,
  /** Squash and settle done. */
  settled: 0.62,
  /** Steam starts writing the name. */
  write: 0.5,
  /** The name is written. */
  written: 1.4,
  /** The prompt is up. */
  prompt: 1.3,
} as const;

/** After yes, seconds from the press: taken, tasted, answered, filed. */
export const YES = {
  /** The bowl is up in both hands, at the chest. */
  take: 0.32,
  /** Up to the lips. */
  sip: 0.36,
  /** The taste: the sound, the steam across the face. */
  savor: 0.5,
  /** The thought rises over the head. */
  think: 0.55,
  /** Back down to the chest. */
  lower: 0.8,
  /** Whoever fed you answers. */
  answer: 0.85,
  /** The empty bowl lifts off toward the journal. */
  fly: 1.15,
  /** The page takes the stamp. */
  stamp: 1.55,
  /** All gone, the words go on. */
  done: 1.7,
} as const;

/** How long the thought over the head lives. */
const THINK_LIFE = 1.3;

export type Gesture = 'nod' | 'wave' | 'hop';

/** How a dish is taken, so no two chapters say yes quite alike. */
export type Serving = {
  /** Drunk from the rim, or bitten. */
  eat: 'sip' | 'bite';
  /** The thought after the first taste, in her hand over the traveler's head. */
  thought: string;
  /** Whoever fed you answers the yes their own way. */
  answer: Gesture;
  /** Hot food steams across the face; a cold glass and dry bread do not. */
  temp: 'hot' | 'cold' | 'dry';
  /** Set down by a hand, not dropped from a height (a glass, a gourd, a bundle). */
  set?: boolean;
};

export const SERVINGS: Record<string, Serving> = {
  'dishes.rosasoup': { eat: 'sip', thought: 'mm.', answer: 'nod', temp: 'hot' },
  'dishes.sudado': { eat: 'sip', thought: 'mm! ají.', answer: 'hop', temp: 'hot' },
  'dishes.galleycoffee': { eat: 'sip', thought: 'ah. strong.', answer: 'wave', temp: 'hot', set: true },
  'dishes.onigiri': { eat: 'bite', thought: 'mm! sour.', answer: 'nod', temp: 'dry', set: true },
  'dishes.gukbap': { eat: 'sip', thought: 'mmm.', answer: 'nod', temp: 'hot' },
  'dishes.meencurry': { eat: 'bite', thought: 'hah. hot.', answer: 'wave', temp: 'hot' },
  'dishes.mandazi': { eat: 'bite', thought: 'mm. ginger.', answer: 'hop', temp: 'dry' },
  'dishes.bedmi': { eat: 'bite', thought: 'wah.', answer: 'wave', temp: 'hot' },
  'dishes.granitabrioche': { eat: 'sip', thought: 'brr. mm.', answer: 'hop', temp: 'cold', set: true },
  'dishes.tejate': { eat: 'sip', thought: 'mm.', answer: 'nod', temp: 'cold', set: true },
};

/** The same dish another time: the Return's bowl of Rosa's soup is not the first. */
export const SERVING_AT: Record<string, Partial<Serving>> = {
  'c10.rosa.reunion': { thought: 'mm. still.', answer: 'hop' },
};

/** How this bowl, on these words, is taken. */
export function servingFor(dish: string, node: string): Serving {
  return { ...(SERVINGS[dish] ?? { eat: 'sip', thought: 'mm.', answer: 'nod', temp: 'hot' }), ...SERVING_AT[node] };
}

/** Page-lift beats, seconds from the start. */
export const LIFT = {
  /** The stroke reveal is written. */
  written: 0.6,
  /** The text box holds this long, then goes on while the page floats off. */
  hold: 1.2,
  /** Arrived at the ✎ (the chime). */
  arrive: 1.7,
  done: 1.8,
} as const;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (k: number) => 1 - (1 - k) * (1 - k) * (1 - k);
const easeIn = (k: number) => k * k;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * The bowl's body at time t: how far above its rest it is (as a fraction of
 * its own height), its squash, and its opacity. Falls, lands at BOWL.land,
 * squashes wide and short, rebounds a touch tall, settles by BOWL.settled.
 * With reduced motion it is simply there, fading in.
 */
export function bowlBody(t: number, calm: boolean, set = false): { y: number; sx: number; sy: number; a: number } {
  if (calm) return { y: 0, sx: 1, sy: 1, a: clamp01(t / 0.2) };
  // Set down by a hand: from just above, and it barely gives.
  const drop = set ? 0.35 : 1.4;
  const give = set ? 0.45 : 1;
  if (t < BOWL.land) {
    const k = t / BOWL.land;
    return { y: -drop * (1 - easeIn(k)), sx: 1, sy: 1.04, a: clamp01(k * 3) };
  }
  const k = clamp01((t - BOWL.land) / (BOWL.settled - BOWL.land));
  // Three beats: flat on the landing, a little tall, then home.
  const s = give * (k < 1 / 3 ? 0.13 * Math.sin(Math.PI * k * 3) : -0.04 * Math.sin(Math.PI * (k - 1 / 3) * 1.5) * (1 - k));
  return { y: 0, sx: 1 + s * 0.7, sy: 1 - s, a: 1 };
}

/**
 * Where the bowl is after yes, at yesT: 0 on the table, 1 at the chest, 2 at
 * the lips (fractions between are on the way). Reduced motion does not
 * travel: it is in one place, then the next.
 */
export function bowlHeld(y: number, calm: boolean): number {
  const ease = (k: number) => (calm ? (k < 0.5 ? 0 : 1) : easeOut(clamp01(k)));
  if (y < YES.take) return ease(y / YES.take);
  if (y < YES.sip) return 1;
  if (y < YES.lower) return 1 + ease((y - YES.sip) / 0.12);
  return 2 - ease((y - YES.lower) / 0.12);
}

/**
 * Which line of a node a page is learned on: the first that says it (the
 * word, the dish), or says its stem, else the last. Accents and case do not
 * matter.
 */
export function lineNaming(lines: { text: string }[], title: string): number {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const want = fold(title).replace(/[^\p{L}\p{N} ]/gu, '').trim();
  if (want) {
    const i = lines.findIndex((l) => fold(l.text).includes(want));
    if (i >= 0) return i;
    // Said in another form (Allillanchu answered as "Allillanmi!"): its stem.
    const stem = want.split(' ')[0]!.slice(0, Math.max(4, Math.ceil(want.length * 0.6)));
    const j = stem.length >= 4 ? lines.findIndex((l) => fold(l.text).includes(stem)) : -1;
    if (j >= 0) return j;
  }
  return Math.max(0, lines.length - 1);
}

/** "bowl:dishes.x@2" -> the dish and the line (the node's last when not given). */
export function parseBowl(arg: string, lineCount: number): { dish: string; line: number } {
  const [dish = '', at] = arg.split('@');
  const n = at === undefined ? NaN : Number(at);
  const line = Number.isInteger(n) && n >= 0 && n < lineCount ? n : Math.max(0, lineCount - 1);
  return { dish, line };
}

// ------------------------------------------------------------ the keepsakes

/** Keepsakes the road hands you, with their own painting. */
export const KEEPSAKES: Record<string, { title: string; paint: (g: CanvasRenderingContext2D, w: number, h: number) => void }> = {
  band: {
    title: 'Carmen’s band',
    paint: (g, w, h) => {
      // A strip of red pallay, tied off at both ends, lying in a loose S.
      const y0 = h * 0.55;
      g.lineCap = 'round';
      g.lineWidth = 16;
      g.strokeStyle = '#a8382a';
      g.beginPath();
      g.moveTo(w * 0.14, y0 + 10);
      g.bezierCurveTo(w * 0.36, y0 - 34, w * 0.62, y0 + 34, w * 0.86, y0 - 10);
      g.stroke();
      g.lineWidth = 4;
      g.setLineDash([6, 5]);
      g.strokeStyle = '#e8d79f';
      g.stroke();
      g.setLineDash([]);
      g.lineWidth = 2;
      g.strokeStyle = '#5f9fc4';
      g.beginPath();
      g.moveTo(w * 0.14, y0 + 16);
      g.bezierCurveTo(w * 0.36, y0 - 28, w * 0.62, y0 + 40, w * 0.86, y0 - 4);
      g.stroke();
      // Fringes.
      g.strokeStyle = '#8a2c20';
      g.lineWidth = 2;
      for (const [fx, fy, dir] of [[w * 0.14, y0 + 10, -1], [w * 0.86, y0 - 10, 1]] as const) {
        for (let k = -3; k <= 3; k++) {
          g.beginPath();
          g.moveTo(fx, fy + k * 2.2);
          g.lineTo(fx + dir * 12, fy + k * 3.4 + 2);
          g.stroke();
        }
      }
    },
  },
};

function keepsakeArt(id: string): HTMLCanvasElement | null {
  const k = KEEPSAKES[id];
  if (!k) return null;
  const cv = document.createElement('canvas');
  cv.width = 264;
  cv.height = 192;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.scale(2, 2);
  k.paint(g, 132, 96);
  return cv;
}

// ------------------------------------------------------------------ styles

const CSS = `
.cer-veil { position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: radial-gradient(120% 70% at 50% 100%, rgba(31,22,12,0.55), rgba(31,22,12,0) 70%); }
.cer-bowl { position: absolute; left: 50%; bottom: 13%; width: 264px; height: 192px;
  transform: translateX(-50%) scale(calc(var(--ui-k, 1) * 0.35)); transform-origin: 50% 100%; pointer-events: none; }
.cer-bowl canvas.cer-dish { position: absolute; left: 0; bottom: 0; width: 264px; height: 192px;
  transform-origin: 50% 85%; }
.cer-bowl canvas.cer-steam { position: absolute; left: 32px; bottom: 120px; width: 200px; height: 70px; }
.cer-shadow { position: absolute; left: 50%; bottom: 10px; width: 170px; height: 26px; margin-left: -85px;
  border-radius: 50%; background: radial-gradient(closest-side, rgba(20,12,6,0.45), rgba(20,12,6,0)); }
.cer-name, .cer-yes, .cer-mm { position: absolute; transform: translateX(-50%); white-space: nowrap; text-align: center;
  pointer-events: none; }
.cer-name { font-family: var(--hand, 'Caveat', cursive); font-weight: 600; font-size: calc(38px * var(--ui-k, 1)); line-height: 1;
  color: var(--ink, #2b2118); text-shadow: 0 0 3px #f4ead6, 0 0 8px #f4ead6, 0 0 16px rgba(244,234,214,0.9); }
.cer-name span { display: inline-block; }
.cer-yes { font: italic 600 calc(15px * var(--ui-k, 1))/1.2 Literata, Georgia, serif; letter-spacing: 0.06em; color: #f4ead6;
  text-shadow: 0 1px 3px rgba(20,12,6,0.9); opacity: 0; }
.cer-yes b { font-style: normal; font-family: var(--display, Fraunces, serif); padding: 1px 7px; margin-right: 6px;
  border: 1px solid rgba(244,234,214,0.8); border-radius: 3px; background: rgba(43,33,24,0.55); }
.cer-mm { transform: translate(-50%, -100%); font-family: var(--hand, 'Caveat', cursive); font-weight: 600;
  font-size: calc(36px * var(--ui-k, 1)); line-height: 1; color: var(--ink, #2b2118); opacity: 0;
  text-shadow: 0 0 3px #f4ead6, 0 0 8px #f4ead6, 0 0 14px rgba(244,234,214,0.85); }
.cer-puff { position: absolute; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; pointer-events: none;
  opacity: 0; background: radial-gradient(closest-side, rgba(255,250,240,0.85), rgba(255,250,240,0)); }
.cer-puff.crumbs { background: radial-gradient(circle at 30% 40%, #b0793f 0 1.6px, transparent 2px),
  radial-gradient(circle at 68% 55%, #c98a4a 0 1.4px, transparent 1.8px), radial-gradient(circle at 48% 75%, #a46a34 0 1.2px, transparent 1.6px); }
#textbox.cer-away { opacity: 0; transform: translateX(-50%) translateY(16px); transition: opacity 0.2s ease, transform 0.2s ease; }
#textbox.cer-back { transition: opacity 0.2s ease, transform 0.2s ease; }
body.reduce-motion #textbox.cer-away { transform: translateX(-50%); }
@media (prefers-reduced-motion: reduce) { #textbox.cer-away { transform: translateX(-50%); } }
.cer-lift { position: absolute; left: 50%; transform: translateX(-50%); pointer-events: none; text-align: center;
  transform-origin: 50% 100%; }
.cer-lift .cer-ink { transform: scale(var(--ui-k, 1)); transform-origin: 50% 100%; }
.cer-lift .cer-word { font-family: var(--hand, 'Caveat', cursive); font-weight: 600; font-size: 50px; line-height: 1;
  color: var(--ink, #2b2118); white-space: nowrap;
  text-shadow: 0 0 3px #f4ead6, 0 0 8px #f4ead6, 0 0 16px rgba(244,234,214,0.9); }
.cer-lift .cer-script { font: italic 17px/1.2 Literata, Georgia, serif; color: var(--ink, #2b2118);
  text-shadow: 0 0 4px #f4ead6, 0 0 10px #f4ead6; }
.cer-lift canvas { display: block; margin: 0 auto -6px; width: 198px; height: 144px; }
.cer-quill { position: absolute; top: calc(16px + env(safe-area-inset-top, 0px)); right: calc(16px + env(safe-area-inset-right, 0px)); pointer-events: none; opacity: 0; display: flex;
  align-items: center; gap: 6px; transform-origin: 100% 0; }
.cer-quill i { font-style: normal; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%;
  background: rgba(244,234,214,0.95); border: 1px solid var(--ink, #2b2118); color: var(--ink, #2b2118); font-size: 17px;
  box-shadow: 2px 2px 0 rgba(43,33,24,0.45); }
.cer-quill span { font-family: var(--hand, 'Caveat', cursive); font-size: 22px; color: #f4ead6;
  text-shadow: 0 1px 3px rgba(20,12,6,0.9); }
`;

function el(tag: string, cls: string, parent: HTMLElement): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

/** A left-to-right pen reveal on an element, `k` from 0 to 1. */
function reveal(e: HTMLElement, k: number) {
  if (k >= 1) {
    e.style.maskImage = '';
    e.style.webkitMaskImage = '';
    return;
  }
  const p = (k * 112 - 6).toFixed(1);
  const m = `linear-gradient(90deg, #000 ${p}%, transparent calc(${p}% + 10%))`;
  e.style.maskImage = m;
  e.style.webkitMaskImage = m;
}

// --------------------------------------------------------------- the bowl

class BowlRun {
  t = 0;
  /** Seconds since yes, or -1 before it. */
  yesT = -1;
  done = false;
  readonly serving: Serving;
  private root: HTMLElement;
  private veil: HTMLElement;
  private dish: HTMLCanvasElement | null;
  private steam: HTMLCanvasElement;
  private shadow: HTMLElement;
  private name: HTMLElement;
  private letters: HTMLElement[] = [];
  private yes: HTMLElement;
  private mm: HTMLElement;
  private puff: HTMLElement;
  private toked = false;
  private noted = false;
  private savored = false;
  private answered = false;
  private flew = false;
  private stamped = false;
  private posed: 'hold' | 'sip' | null = null;
  /** The bowl's anchor (its foot) as it leaves the hands, and the way to the ✎. */
  private flight: { x: number; y: number; dx: number; dy: number } | null = null;
  /** The UI scale the bowl is drawn at (it is scaled from its bottom edge). */
  private uiK = 1;
  /** The table: where the bowl sits, in layer pixels, at its anchor. */
  private rest: [number, number] = [0, 0];
  /** Layer pixels per logical pixel of the traveler, read off their height. */
  private px = 2;

  constructor(
    private host: CeremonyHost,
    readonly req: BowlReq,
    private quill: () => DOMRect,
    private showQuill: () => void,
  ) {
    this.serving = servingFor(req.dish, req.node);
    const layer = host.layer;
    this.veil = el('div', 'cer-veil', layer);
    this.root = el('div', 'cer-bowl', layer);
    this.root.dataset.dish = req.dish;
    this.shadow = el('div', 'cer-shadow', this.root);
    this.steam = document.createElement('canvas');
    this.steam.className = 'cer-steam';
    this.steam.width = 200;
    this.steam.height = 70;
    this.root.appendChild(this.steam);
    this.dish = makeDishArt(req.dish, 3);
    if (this.dish) {
      this.dish.className = 'cer-dish';
      this.root.appendChild(this.dish);
    }
    this.name = el('div', 'cer-name', layer);
    for (const ch of req.title) {
      const s = document.createElement('span');
      s.textContent = ch === ' ' ? '\u00a0' : ch;
      this.name.appendChild(s);
      this.letters.push(s);
    }
    this.yes = el('div', 'cer-yes', layer);
    const [key, ...rest] = host.yesPrompt().split(':');
    const b = document.createElement('b');
    b.textContent = key ?? '';
    this.yes.append(b, (rest.join(':') || '').trim());
    this.mm = el('div', 'cer-mm', layer);
    this.mm.textContent = this.serving.thought;
    this.puff = el('div', this.serving.eat === 'bite' ? 'cer-puff crumbs' : 'cer-puff', layer);
    host.textboxEl.classList.remove('cer-back');
    host.textboxEl.classList.add('cer-away');
    // A bowl handed to you, at the scale of the people in the picture, not a pot.
    this.uiK = 0.35 * (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-k')) || 1);
    this.paint();
  }

  /**
   * The press. Before yes it is the yes (mid-landing, it skips to it); after
   * yes it skips what is left, so the box is never held by a second press.
   */
  action() {
    if (this.yesT >= 0) {
      this.finish();
      return;
    }
    this.t = Math.max(this.t, BOWL.written);
    if (!this.toked) {
      this.toked = true;
      this.host.audio.tok();
    }
    this.yesT = 0;
    this.setPose('hold');
  }

  tick(dt: number) {
    if (this.done) return;
    this.t += dt;
    if (this.yesT >= 0) this.yesT += dt;
    if (!this.toked && this.t >= BOWL.land) {
      this.toked = true;
      this.host.audio.tok();
    }
    if (!this.noted && this.t >= BOWL.write) {
      this.noted = true;
      this.host.audio.heldNote();
    }
    const y = this.yesT;
    if (y >= 0) {
      this.setPose(y < YES.sip ? 'hold' : y < YES.lower ? 'sip' : y < YES.fly ? 'hold' : null);
      if (!this.savored && y >= YES.savor) {
        this.savored = true;
        this.host.audio.savor(this.serving.eat === 'bite');
      }
      if (!this.answered && y >= YES.answer) {
        this.answered = true;
        this.host.answer(this.serving.answer);
      }
      if (!this.flew && y >= YES.fly) {
        this.flew = true;
        this.showQuill();
      }
      if (!this.stamped && y >= YES.stamp) this.stampPage();
    }
    if (y >= YES.done) this.finish();
    else this.paint();
  }

  private setPose(p: 'hold' | 'sip' | null) {
    if (p === this.posed) return;
    this.posed = p;
    this.host.pose(p);
  }

  private stampPage() {
    this.stamped = true;
    this.host.audio.stamp();
    if (this.req.fresh) {
      this.host.audio.chime();
      this.host.sparkle();
    }
  }

  /** Set down in front of the traveler, so the bowl and the hands share the frame. */
  private place(): { head: [number, number] | null } {
    const h = this.host.layer.getBoundingClientRect().height;
    const f = this.host.feet();
    const head = this.host.head();
    if (f && head && f[1] > head[1]) this.px = (f[1] - head[1]) / 29;
    if (!f) return { head };
    // On the ground just in front of them: toward the side they face, or
    // toward the picture when they face it.
    const dir = this.host.facing();
    const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const x = f[0] + side * 7 * this.px;
    // The anchor is the bowl's foot: the dish's transform origin (50% 85%).
    const foot = f[1] + (side ? 3 : 6) * this.px;
    this.root.style.left = `${x.toFixed(1)}px`;
    const bottom = Math.max(8, h - foot - 29 * this.uiK);
    this.root.style.bottom = `${bottom.toFixed(1)}px`;
    this.rest = [x, h - bottom - 29 * this.uiK];
    // The prompt sits just under the bowl, and never in a phone's home strip.
    const under = Math.max(0, bottom - 26 * (this.uiK / 0.35));
    this.yes.style.left = `${x.toFixed(1)}px`;
    this.yes.style.bottom = `max(calc(12px + env(safe-area-inset-bottom, 0px)), ${under.toFixed(1)}px)`;
    // The name is written in the air over the traveler's head, not across them.
    if (head) {
      this.name.style.left = `${head[0].toFixed(1)}px`;
      this.name.style.bottom = `${Math.max(bottom + 40, h - head[1] + 6).toFixed(1)}px`;
    }
    return { head };
  }

  /**
   * The hands, in layer pixels: at the chest to hold the bowl, at the lips to
   * drink, on the side the traveler faces. Read off the rig's own cells
   * (art/character.ts): hands at art y 75 standing, 51 at the lips, 14 lower
   * seated, in a 128-high cell whose bottom is the traveler's feet.
   */
  private hands(lips: boolean): [number, number] {
    const f = this.host.feet() ?? this.rest;
    const artY = (lips ? 51 : 75) + (this.host.seated() ? 14 : 0);
    const dir = this.host.facing();
    // Seen from behind, the bowl in front of them would be hidden by their
    // back: it is shown tipped up past the shoulder instead.
    if (dir === 'up') return [f[0] + 6 * this.px, f[1] - ((128 - artY + (lips ? 6 : 2)) / 4) * this.px];
    const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    return [f[0] + side * 3.6 * this.px, f[1] - ((128 - artY) / 4) * this.px];
  }

  private paint() {
    const calm = this.host.reduceMotion();
    const t = this.t;
    const s = this.serving;
    const b = bowlBody(t, calm, s.set);
    const { head } = this.place();
    const k = this.uiK;
    // In the hands the bowl is about as wide as the traveler's shoulders.
    const held = (18 * this.px) / (264 * k);
    let ox = 0;
    let oy = b.y * 192;
    let sc = 1;
    let rot = 0;
    let a = b.a;
    const y = this.yesT;
    if (y >= 0 && y < YES.fly) {
      const p = bowlHeld(y, calm);
      const chest = this.hands(false);
      const lips = this.hands(true);
      const at: [number, number] =
        p <= 1
          ? [lerp(this.rest[0], chest[0], p), lerp(this.rest[1], chest[1], p)]
          : [lerp(chest[0], lips[0], p - 1), lerp(chest[1], lips[1], p - 1)];
      // A bowl tips toward the mouth; bread is just lifted to it.
      const dir = this.host.facing();
      if (s.eat === 'sip' && p > 1) rot = (p - 1) * (dir === 'left' ? -16 : dir === 'right' ? 16 : 0);
      ox = (at[0] - this.rest[0]) / k;
      // The painting stands above its foot; the foot sits a little under the hands.
      oy = (at[1] + 3 * this.px * Math.min(1, p) - this.rest[1]) / k;
      sc = lerp(1, held, Math.min(1, p));
      // Reduced motion moves it in steps; it dips out and back at each one.
      if (calm) a = Math.min(...[YES.take / 2, YES.sip + 0.06, YES.lower + 0.06].map((j) => clamp01(Math.abs(y - j) / 0.08)));
    } else if (y >= YES.fly) {
      const kf = clamp01((y - YES.fly) / (YES.stamp - YES.fly));
      if (!this.flight) {
        const from = this.hands(false);
        const q = this.quill();
        const hud = this.host.layer.getBoundingClientRect();
        this.flight = { x: from[0], y: from[1], dx: q.left + q.width / 2 - hud.left - from[0], dy: q.top + q.height / 2 - hud.top - from[1] };
      }
      const fl = this.flight;
      if (calm) {
        ox = (fl.x - this.rest[0]) / k;
        oy = (fl.y - this.rest[1]) / k;
        sc = held;
        a = 1 - kf;
      } else {
        const e = easeOut(kf);
        // A slight arc up on the way, like a page lifted, not a thing thrown.
        const arc = Math.sin(Math.PI * kf) * -30;
        ox = (fl.x + fl.dx * e - this.rest[0]) / k;
        oy = (fl.y + fl.dy * e + arc - this.rest[1]) / k;
        sc = held * (1 - 0.6 * e);
        a = kf < 0.8 ? 1 : 1 - (kf - 0.8) / 0.2;
      }
    }
    if (this.dish) {
      this.dish.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${(b.sx * sc).toFixed(3)}, ${(b.sy * sc).toFixed(3)})`;
      this.dish.style.opacity = a.toFixed(3);
    }
    // The shadow waits on the table, firms up as the bowl comes down, and
    // goes when it is taken up.
    const near = calm ? b.a : clamp01(1 + b.y / (s.set ? 0.35 : 1.4));
    const taken = y >= 0 ? clamp01(y / YES.take) : 0;
    this.shadow.style.opacity = (near * 0.9 * (1 - taken)).toFixed(3);
    this.shadow.style.transform = `scale(${(0.6 + near * 0.4).toFixed(3)})`;
    // The veil leaves with the bowl.
    const out = y >= 0 ? clamp01((y - YES.fly) / (YES.done - YES.fly)) : 0;
    this.veil.style.opacity = (clamp01(t / 0.3) * (1 - out) * 0.85).toFixed(3);
    // Steam writes the name, a letter at a time, each rising as it arrives.
    const wk = clamp01((t - BOWL.write) / (BOWL.written - BOWL.write));
    const fade = y >= 0 ? 1 - clamp01(y / YES.take) : 1;
    const n = this.letters.length;
    this.letters.forEach((el, i) => {
      const lk = clamp01(wk * (n + 2) - i);
      const sway = calm ? 0 : Math.sin(t * 2.2 + i * 0.7) * 1.6;
      const rise = calm ? 0 : (1 - easeOut(lk)) * 10 - (y >= 0 ? y * 30 : 0);
      el.style.opacity = (lk * fade).toFixed(3);
      el.style.transform = `translate(${sway.toFixed(1)}px, ${rise.toFixed(1)}px)`;
      el.style.filter = lk < 1 && !calm ? `blur(${((1 - lk) * 3).toFixed(1)}px)` : '';
    });
    this.yes.style.opacity = (y >= 0 ? 0 : clamp01((t - BOWL.prompt) / 0.25)).toFixed(3);
    this.paintSteam(calm, fade);
    // The taste: steam across the face (or crumbs), then the thought.
    const lips = this.hands(true);
    const pk = y >= YES.savor ? (y - YES.savor) / 0.5 : -1;
    const puffs = s.temp === 'hot' || s.eat === 'bite';
    if (puffs && pk >= 0 && pk < 1) {
      const up = calm ? 0 : pk * (s.eat === 'bite' ? -10 : 14);
      this.puff.style.left = `${lips[0].toFixed(1)}px`;
      this.puff.style.top = `${(lips[1] - 3 * this.px - up).toFixed(1)}px`;
      this.puff.style.opacity = (Math.sin(Math.PI * pk) * 0.9).toFixed(3);
      this.puff.style.transform = `scale(${((calm ? 1 : 0.6 + pk * 0.9) * (this.px / 2)).toFixed(3)})`;
    } else {
      this.puff.style.opacity = '0';
    }
    const mk = y >= YES.think ? (y - YES.think) / THINK_LIFE : -1;
    if (head && mk >= 0 && mk < 1) {
      const dir = this.host.facing();
      const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0.6;
      this.mm.style.left = `${(head[0] + side * 6 * this.px).toFixed(1)}px`;
      this.mm.style.top = `${(head[1] - 2 - (calm ? 0 : easeOut(mk) * 16)).toFixed(1)}px`;
      this.mm.style.opacity = (mk < 0.2 ? mk / 0.2 : mk > 0.7 ? (1 - mk) / 0.3 : 1).toFixed(3);
    } else {
      this.mm.style.opacity = '0';
    }
  }

  /** Three curls off a hot bowl, rising and leaning; a cold glass glints instead. */
  private paintSteam(calm: boolean, a: number) {
    const g = this.steam.getContext('2d');
    if (!g) return;
    const W = this.steam.width;
    const H = this.steam.height;
    g.clearRect(0, 0, W, H);
    const on = clamp01((this.t - BOWL.land) / 0.4) * a;
    if (on <= 0.01 || this.serving.temp === 'dry') return;
    const clock = calm ? 0 : this.t;
    if (this.serving.temp === 'cold') {
      // Frost on the glass: a few points of light that come and go.
      for (let c = 0; c < 4; c++) {
        const tw = calm ? 0.7 : 0.5 + 0.5 * Math.sin(clock * 3.1 + c * 1.9);
        g.fillStyle = `rgba(255,255,255,${(0.8 * on * tw).toFixed(3)})`;
        const x = W * (0.3 + c * 0.14);
        const yy = H - 6 - (c % 2) * 14;
        g.fillRect(x - 0.8, yy - 4, 1.6, 8);
        g.fillRect(x - 4, yy - 0.8, 8, 1.6);
      }
      return;
    }
    g.lineCap = 'round';
    for (let c = 0; c < 3; c++) {
      const x0 = W * (0.32 + c * 0.18);
      g.beginPath();
      for (let st = 0; st <= 24; st++) {
        const k = st / 24;
        const x = x0 + Math.sin(k * 5 + clock * 1.6 + c * 2) * (4 + k * 12);
        const yy = H - k * (H - 8);
        if (st === 0) g.moveTo(x, yy);
        else g.lineTo(x, yy);
      }
      const grad = g.createLinearGradient(0, H, 0, 0);
      grad.addColorStop(0, `rgba(255,250,240,${(0.55 * on).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,250,240,0)');
      g.strokeStyle = grad;
      g.lineWidth = 4 - c * 0.6;
      g.stroke();
    }
  }

  finish() {
    if (this.done) return;
    this.done = true;
    // Skipped after yes: the page is still filed, with its sound.
    if (!this.stamped && this.yesT >= 0) this.stampPage();
    else if (!this.stamped && this.req.fresh) {
      this.host.audio.chime();
      this.host.sparkle();
    }
    this.setPose(null);
    for (const e of [this.root, this.veil, this.name, this.yes, this.mm, this.puff]) e.remove();
    this.host.textboxEl.classList.remove('cer-away');
    this.host.textboxEl.classList.add('cer-back');
  }
}

// ------------------------------------------------------------ the page lift

class LiftRun {
  t = 0;
  done = false;
  private root: HTMLElement;
  private ink: HTMLElement;
  private spoke = false;
  private chimed = false;
  private flight: { dx: number; dy: number } | null = null;

  private flying = false;

  constructor(
    private host: CeremonyHost,
    readonly req: PageReq,
    private quill: () => DOMRect,
    private showQuill: () => void,
    private popQuill: () => void,
  ) {
    this.root = el('div', 'cer-lift', host.layer);
    this.root.dataset.page = req.id;
    const art = req.kind === 'dish' ? makeDishArt(req.id, 2) : req.kind === 'keepsake' ? keepsakeArt(req.id) : null;
    this.ink = el('div', 'cer-ink', this.root);
    if (art) this.ink.appendChild(art);
    const word = el('div', 'cer-word', this.ink);
    word.textContent = req.title;
    if (req.kind !== 'word') word.style.fontSize = '36px';
    if (req.script) el('div', 'cer-script', this.ink).textContent = req.script;
    this.place();
    this.paint();
  }

  /** Just above the text box, wherever it is on this screen. */
  private place() {
    const tb = this.host.textboxEl.getBoundingClientRect();
    const frame = this.host.layer.getBoundingClientRect();
    const top = tb.height > 0 ? tb.top : frame.bottom - 160;
    this.root.style.bottom = `${(frame.bottom - top + 10).toFixed(0)}px`;
  }

  /** Jump to the float (a press skipped the hold). */
  skip() {
    this.t = Math.max(this.t, LIFT.hold);
    if (!this.spoke) this.spoke = true;
  }

  tick(dt: number) {
    if (this.done) return;
    this.t += dt;
    if (!this.spoke && this.t >= 0.05) {
      this.spoke = true;
      if (this.req.kind === 'word') this.host.audio.sayWord(this.req.title, this.req.who);
    }
    if (!this.flying && this.t >= LIFT.hold) {
      // The pen it flies to is on screen before it gets there.
      this.flying = true;
      this.showQuill();
    }
    if (!this.chimed && this.t >= LIFT.arrive) {
      this.chimed = true;
      this.host.audio.chime();
      this.host.sparkle();
      this.popQuill();
    }
    if (this.t >= LIFT.done) this.finish();
    else this.paint();
  }

  private paint() {
    const calm = this.host.reduceMotion();
    const t = this.t;
    reveal(this.ink, calm ? 1 : clamp01(t / LIFT.written));
    let a = calm ? clamp01(t / 0.15) : 1;
    let tf = 'translateX(-50%)';
    if (t >= LIFT.hold) {
      const k = clamp01((t - LIFT.hold) / (LIFT.arrive - LIFT.hold));
      if (calm) {
        a = 1 - k;
      } else {
        if (!this.flight) {
          const q = this.quill();
          const r = this.root.getBoundingClientRect();
          this.flight = {
            dx: q.left + q.width / 2 - (r.left + r.width / 2),
            dy: q.top + q.height / 2 - (r.top + r.height / 2),
          };
        }
        const e = easeOut(k);
        // A slight arc up on the way, like a page lifted, not a thing thrown.
        const arc = Math.sin(Math.PI * k) * -24;
        tf = `translate(calc(-50% + ${(this.flight.dx * e).toFixed(1)}px), ${(this.flight.dy * e + arc).toFixed(1)}px) scale(${(1 - 0.78 * e).toFixed(3)})`;
        a = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      }
    } else if (!calm) {
      // Written, it breathes up a few pixels off the line it came from.
      tf = `translate(-50%, ${(-easeOut(clamp01(t / LIFT.written)) * 6).toFixed(1)}px)`;
    }
    this.root.style.transform = tf;
    this.root.style.opacity = a.toFixed(3);
  }

  finish() {
    if (this.done) return;
    this.done = true;
    if (!this.chimed) {
      this.chimed = true;
      this.host.audio.chime();
      this.host.sparkle();
      this.popQuill();
    }
    this.root.remove();
  }
}

// ----------------------------------------------------------- the conductor

/** A word lifted this soon after the last one does not hold the box again. */
export const LIFT_COALESCE = 6;

export class Ceremonies {
  private bowls: BowlReq[] = [];
  private pages: PageReq[] = [];
  private bowl: BowlRun | null = null;
  private lifts: LiftRun[] = [];
  /** Pages waiting their turn to lift, one after another. */
  private waiting: PageReq[] = [];
  /** The textbox is ours until these runs let it go. */
  private holding = false;
  private quillEl: HTMLElement;
  /** The corner pen: seconds since it showed (-1 hidden), seconds it stays, its pop. */
  private quillT = -1;
  private quillLeft = 0;
  private popT = -1;
  /** This conductor's own clock, and when the last word lifted on it. */
  private clock = 0;
  private lastLiftAt = -Infinity;

  constructor(private host: CeremonyHost) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.quillEl = el('div', 'cer-quill', host.layer);
    this.quillEl.innerHTML = '<span>a page fills</span><i>✎</i>';
  }

  /** A bowl to land when its line is done. Its own dish page joins it. */
  queueBowl(req: BowlReq) {
    const i = this.pages.findIndex((p) => p.node === req.node && p.id === req.dish);
    if (i >= 0) {
      this.pages.splice(i, 1);
      req.fresh = true;
    }
    this.bowls.push(req);
  }

  /** A page to learn when its line is done (unless a bowl is bringing it). */
  queuePage(req: PageReq) {
    const b = this.bowls.find((x) => x.node === req.node && x.dish === req.id);
    if (b) {
      b.fresh = true;
      return;
    }
    this.pages.push(req);
  }

  /** Something on screen, or waiting on this node. */
  get busy(): boolean {
    return !!this.bowl || this.lifts.length > 0;
  }

  /** True while the bowl is down: the camera leans in for it. */
  get bowlUp(): boolean {
    return !!this.bowl;
  }

  /** What is waiting, for the dev snapshot (and a capture rig's crop). */
  snapshot(): { bowl: string | null; t: number; yes: number; lifts: string[]; queued: number; held: boolean; feet: number[] | null } {
    const f = this.bowl ? this.host.feet() : null;
    return {
      bowl: this.bowl ? this.bowl.req.dish : null,
      t: this.bowl ? +this.bowl.t.toFixed(3) : this.lifts[0] ? +this.lifts[0].t.toFixed(3) : -1,
      yes: this.bowl ? +this.bowl.yesT.toFixed(3) : -1,
      lifts: this.lifts.map((l) => l.req.id),
      queued: this.bowls.length + this.pages.length,
      held: this.holding,
      feet: f ? [Math.round(f[0]), Math.round(f[1])] : null,
    };
  }

  /** The text box finished a line: play what was waiting for it. */
  lineDone(node: string, line: number): boolean {
    // Anything queued for another node was left behind (a talk closed early).
    this.bowls = this.bowls.filter((b) => b.node === node);
    this.pages = this.pages.filter((p) => p.node === node);
    const bowl = this.bowls.find((b) => b.line === line);
    const pages = this.pages.filter((p) => p.line === line);
    if (!bowl && pages.length === 0) return false;
    this.bowls = this.bowls.filter((b) => b !== bowl);
    this.pages = this.pages.filter((p) => !pages.includes(p));
    // Pages on the same line as a bowl wait for it, then go one after another.
    this.waiting.push(...pages);
    if (bowl) {
      this.bowl = new BowlRun(this.host, bowl, () => this.quillRect(), () => this.showQuill());
    } else {
      // A word close behind the last one lifts as the words go on: three in
      // a row at Carmen's loom were three stops, not one ceremony.
      const free = this.clock - this.lastLiftAt < LIFT_COALESCE;
      if (!this.lifts.length) this.nextLift();
      if (free) return false;
    }
    this.holding = true;
    return true;
  }

  private nextLift() {
    const req = this.waiting.shift();
    if (!req) return;
    this.lastLiftAt = this.clock;
    this.lifts.push(new LiftRun(this.host, req, () => this.quillRect(), () => this.showQuill(), () => this.popQuill()));
  }

  /** The action button while the box is held. */
  action() {
    if (this.bowl) {
      this.bowl.action();
      return;
    }
    if (this.lifts.length || this.waiting.length) {
      // Space goes on: the hold ends and the line turns, as it would have.
      for (const l of this.lifts) l.skip();
      while (this.waiting.length) {
        this.nextLift();
        this.lifts.at(-1)?.skip();
      }
      this.letGo(true);
    }
  }

  private letGo(advance = false) {
    if (!this.holding) return;
    this.holding = false;
    this.host.release();
    if (advance) this.host.advance();
  }

  tick(dt: number) {
    this.clock += dt;
    if (this.bowl) {
      this.bowl.tick(dt);
      if (this.bowl.done) {
        this.bowl = null;
        if (this.waiting.length) this.nextLift();
        else this.letGo();
      }
    }
    for (const l of this.lifts) l.tick(dt);
    const last = this.lifts.at(-1);
    // The next page starts as this one floats off; the words go on with the last.
    if (last && last.t >= LIFT.hold && !this.bowl) {
      if (this.waiting.length) this.nextLift();
      else this.letGo();
    }
    this.lifts = this.lifts.filter((l) => !l.done);
    this.tickQuill(dt);
  }

  /** Drop everything, on screen and waiting (a journey switched, a reload). */
  cancel() {
    this.bowl?.finish();
    this.bowl = null;
    for (const l of this.lifts) l.finish();
    this.lifts = [];
    this.waiting = [];
    this.bowls = [];
    this.pages = [];
    this.letGo();
  }

  /** Something is on its way to the pen: show it, if it is not already up. */
  private showQuill() {
    if (this.quillT < 0) this.quillT = 0;
    this.quillLeft = Math.max(this.quillLeft, 1.1);
  }

  /** It arrived: the pen pops, and stays a moment. */
  private popQuill() {
    if (this.quillT < 0) this.quillT = 0.15;
    this.popT = 0;
    this.quillLeft = Math.max(this.quillLeft, 1);
  }

  private tickQuill(dt: number) {
    if (this.quillT < 0) return;
    this.quillT += dt;
    this.quillLeft -= dt;
    const a = Math.min(1, this.quillT / 0.15) * (this.quillLeft > 0 ? 1 : Math.max(0, 1 + this.quillLeft / 0.4));
    this.quillEl.style.opacity = a.toFixed(3);
    // The layer says when the pen is up, so the toasts in its corner step below it.
    this.host.layer.classList.toggle('quill-up', a > 0);
    let pop = 1;
    if (this.popT >= 0) {
      this.popT += dt;
      if (!this.host.reduceMotion() && this.popT < 0.25) pop = 1 + 0.18 * Math.sin((this.popT / 0.25) * Math.PI);
      if (this.popT >= 0.25) this.popT = -1;
    }
    this.quillEl.style.transform = `scale(${pop.toFixed(3)})`;
    if (a <= 0 && this.quillLeft < 0) this.quillT = -1;
  }

  /** Where a page flies: the pad's ✎, else the corner where the pen sigil shows. */
  private quillRect(): DOMRect {
    const pad = this.host.quill();
    if (pad) return pad;
    return this.quillEl.querySelector('i')?.getBoundingClientRect() ?? this.quillEl.getBoundingClientRect();
  }
}
