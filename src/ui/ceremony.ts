import { makeDishArt } from '../art/dishes';

/**
 * The small ceremonies of saying yes. Two of them, sharing one clock:
 *
 * - The bowl lands. Someone feeds you, the words pause, the dish the journal
 *   already paints drops into the lower third with a squash and a tok, steam
 *   writes its name in Nani's hand, one note holds in the region's instrument,
 *   and the prompt asks you to say yes. On yes the traveler bows with both
 *   hands and the page stamps into the journal. About three seconds; one press.
 * - A page is learned. A word lifts out of the words in her handwriting, the
 *   speaker says it, and it floats off into the ✎; a dish or a keepsake does
 *   the same with its own painting. The box holds about 1.2 s; Space goes on.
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
  };
  /** The traveler bows (with both hands). */
  bow(): void;
  /** Whoever fed you answers the bow. */
  nod(): void;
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
  /** After yes: the bow, then the bowl lifts off toward the journal. */
  lift: 0.45,
  /** After yes: the page takes the stamp. */
  stamp: 0.9,
  /** After yes: all gone, the words go on. */
  done: 1.15,
} as const;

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

/**
 * The bowl's body at time t: how far above its rest it is (as a fraction of
 * its own height), its squash, and its opacity. Falls, lands at BOWL.land,
 * squashes wide and short, rebounds a touch tall, settles by BOWL.settled.
 * With reduced motion it is simply there, fading in.
 */
export function bowlBody(t: number, calm: boolean): { y: number; sx: number; sy: number; a: number } {
  if (calm) return { y: 0, sx: 1, sy: 1, a: clamp01(t / 0.2) };
  if (t < BOWL.land) {
    const k = t / BOWL.land;
    return { y: -1.4 * (1 - easeIn(k)), sx: 1, sy: 1.04, a: clamp01(k * 3) };
  }
  const k = clamp01((t - BOWL.land) / (BOWL.settled - BOWL.land));
  // Three beats: flat on the landing, a little tall, then home.
  const s = k < 1 / 3 ? 0.13 * Math.sin(Math.PI * k * 3) : -0.04 * Math.sin(Math.PI * (k - 1 / 3) * 1.5) * (1 - k);
  return { y: 0, sx: 1 + s * 0.7, sy: 1 - s, a: 1 };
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
.cer-bowl { position: absolute; left: 50%; bottom: 13%; width: 264px; height: 300px;
  transform: translateX(-50%) scale(calc(var(--ui-k, 1) * 0.7)); transform-origin: 50% 100%; pointer-events: none; }
.cer-bowl canvas.cer-dish { position: absolute; left: 0; bottom: 0; width: 264px; height: 192px;
  transform-origin: 50% 85%; }
.cer-bowl canvas.cer-steam { position: absolute; left: 32px; bottom: 120px; width: 200px; height: 70px; }
.cer-shadow { position: absolute; left: 50%; bottom: 10px; width: 170px; height: 26px; margin-left: -85px;
  border-radius: 50%; background: radial-gradient(closest-side, rgba(20,12,6,0.45), rgba(20,12,6,0)); }
.cer-name { position: absolute; left: -60px; right: -60px; bottom: 214px; text-align: center; white-space: nowrap;
  font-family: var(--hand, 'Caveat', cursive); font-weight: 600; font-size: 60px; line-height: 1;
  color: var(--ink, #2b2118); text-shadow: 0 0 3px #f4ead6, 0 0 8px #f4ead6, 0 0 16px rgba(244,234,214,0.9); }
.cer-name span { display: inline-block; }
.cer-yes { position: absolute; left: -80px; right: -80px; bottom: -34px; text-align: center; white-space: nowrap;
  font: italic 600 15px/1.2 Literata, Georgia, serif; letter-spacing: 0.06em; color: #f4ead6;
  text-shadow: 0 1px 3px rgba(20,12,6,0.9); opacity: 0; }
.cer-yes b { font-style: normal; font-family: var(--display, Fraunces, serif); padding: 1px 7px; margin-right: 6px;
  border: 1px solid rgba(244,234,214,0.8); border-radius: 3px; background: rgba(43,33,24,0.55); }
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
.cer-quill { position: absolute; top: 16px; right: 16px; pointer-events: none; opacity: 0; display: flex;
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
  private root: HTMLElement;
  private veil: HTMLElement;
  private dish: HTMLCanvasElement | null;
  private steam: HTMLCanvasElement;
  private shadow: HTMLElement;
  private name: HTMLElement;
  private letters: HTMLElement[] = [];
  private yes: HTMLElement;
  private toked = false;
  private noted = false;
  private stamped = false;
  private flight: { dx: number; dy: number } | null = null;
  /** The UI scale the bowl is drawn at (it is scaled from its bottom edge). */
  private uiK = 1;

  constructor(
    private host: CeremonyHost,
    readonly req: BowlReq,
    private quill: () => DOMRect,
  ) {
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
    this.name = el('div', 'cer-name', this.root);
    for (const ch of req.title) {
      const s = document.createElement('span');
      s.textContent = ch === ' ' ? ' ' : ch;
      this.name.appendChild(s);
      this.letters.push(s);
    }
    this.yes = el('div', 'cer-yes', this.root);
    const [key, ...rest] = host.yesPrompt().split(':');
    const b = document.createElement('b');
    b.textContent = key ?? '';
    this.yes.append(b, (rest.join(':') || '').trim());
    host.textboxEl.classList.remove('cer-back');
    host.textboxEl.classList.add('cer-away');
    // The bowl is held at 0.7 of the UI scale: a bowl handed to you, not a pot.
    this.uiK = 0.7 * (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-k')) || 1);
    this.paint();
  }

  /** The one press: say yes (or, mid-landing, skip to it). */
  action() {
    if (this.yesT >= 0) return;
    this.t = Math.max(this.t, BOWL.written);
    if (!this.toked) {
      this.toked = true;
      this.host.audio.tok();
    }
    this.yesT = 0;
    this.host.bow();
    this.host.nod();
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
    if (this.yesT >= BOWL.stamp && !this.stamped) {
      this.stamped = true;
      this.host.audio.stamp();
      if (this.req.fresh) {
        this.host.audio.chime();
        this.host.sparkle();
      }
    }
    if (this.yesT >= BOWL.done) this.finish();
    else this.paint();
  }

  /** Set down in front of the traveler, so the bowl and the bow share the frame. */
  private place() {
    if (this.flight) return;
    const f = this.host.feet();
    if (!f) return;
    const h = this.host.layer.getBoundingClientRect().height;
    this.root.style.left = `${f[0].toFixed(1)}px`;
    const bottom = Math.max(8, h - (f[1] + 2 + 150 * this.uiK));
    this.root.style.bottom = `${bottom.toFixed(1)}px`;
    // The name is written in the air over the traveler's head, not across them.
    const hd = this.host.head();
    if (hd) this.name.style.bottom = `${Math.max(150, (h - bottom - hd[1] + 6) / this.uiK).toFixed(1)}px`;
  }

  private paint() {
    const calm = this.host.reduceMotion();
    const t = this.t;
    const b = bowlBody(t, calm);
    this.place();
    // After yes: a small lift as the bowl is taken, then off to the journal.
    let ox = 0;
    let oy = b.y * 192;
    let sc = 1;
    let a = b.a;
    if (this.yesT >= 0) {
      const y = this.yesT;
      if (y < BOWL.lift) {
        oy -= calm ? 0 : Math.sin((Math.PI / 2) * (y / BOWL.lift)) * 8;
      } else {
        const k = clamp01((y - BOWL.lift) / (BOWL.stamp - BOWL.lift));
        if (calm) {
          oy -= 0;
          a = 1 - k;
        } else {
          if (!this.flight) {
            const q = this.quill();
            const r = this.root.getBoundingClientRect();
            const zoom = this.root.offsetWidth ? r.width / this.root.offsetWidth : 1;
            this.flight = {
              dx: (q.left + q.width / 2 - (r.left + r.width / 2)) / zoom,
              dy: (q.top + q.height / 2 - (r.bottom - 96)) / zoom,
            };
          }
          const e = easeOut(k);
          ox = this.flight.dx * e;
          oy = -8 + (this.flight.dy + 8) * e;
          sc = 1 - 0.85 * e;
          a = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
        }
      }
    }
    if (this.dish) {
      this.dish.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px) scale(${(b.sx * sc).toFixed(3)}, ${(b.sy * sc).toFixed(3)})`;
      this.dish.style.opacity = a.toFixed(3);
    }
    // The shadow waits on the table and firms up as the bowl comes down.
    const near = calm ? b.a : clamp01(1 + b.y / 1.4);
    this.shadow.style.opacity = (this.yesT >= BOWL.lift ? a * 0.6 : near * 0.9).toFixed(3);
    this.shadow.style.transform = `scale(${(0.6 + near * 0.4).toFixed(3)})`;
    // The veil and the textbox's leave.
    const out = this.yesT >= 0 ? clamp01((this.yesT - BOWL.stamp) / (BOWL.done - BOWL.stamp)) : 0;
    this.veil.style.opacity = (clamp01(t / 0.3) * (1 - out) * 0.85).toFixed(3);
    // Steam writes the name, a letter at a time, each rising as it arrives.
    const wk = clamp01((t - BOWL.write) / (BOWL.written - BOWL.write));
    const fade = this.yesT >= 0 ? 1 - clamp01(this.yesT / BOWL.lift) : 1;
    const n = this.letters.length;
    this.letters.forEach((s, i) => {
      const lk = clamp01(wk * (n + 2) - i);
      const sway = calm ? 0 : Math.sin(t * 2.2 + i * 0.7) * 1.6;
      const rise = calm ? 0 : (1 - easeOut(lk)) * 10 + (this.yesT >= 0 ? this.yesT * 30 : 0);
      s.style.opacity = (lk * fade).toFixed(3);
      s.style.transform = `translate(${sway.toFixed(1)}px, ${rise.toFixed(1)}px)`;
      s.style.filter = lk < 1 && !calm ? `blur(${((1 - lk) * 3).toFixed(1)}px)` : '';
    });
    this.yes.style.opacity = (this.yesT >= 0 ? 0 : clamp01((t - BOWL.prompt) / 0.25)).toFixed(3);
    this.paintSteam(calm, fade);
  }

  /** Three curls off the bowl, rising and leaning. */
  private paintSteam(calm: boolean, a: number) {
    const g = this.steam.getContext('2d');
    if (!g) return;
    const W = this.steam.width;
    const H = this.steam.height;
    g.clearRect(0, 0, W, H);
    const on = clamp01((this.t - BOWL.land) / 0.4) * a;
    if (on <= 0.01) return;
    const clock = calm ? 0 : this.t;
    g.lineCap = 'round';
    for (let c = 0; c < 3; c++) {
      const x0 = W * (0.32 + c * 0.18);
      g.beginPath();
      for (let s = 0; s <= 24; s++) {
        const k = s / 24;
        const x = x0 + Math.sin(k * 5 + clock * 1.6 + c * 2) * (4 + k * 12);
        const y = H - k * (H - 8);
        if (s === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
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
    if (!this.stamped && this.req.fresh) {
      this.host.audio.chime();
      this.host.sparkle();
    }
    this.root.remove();
    this.veil.remove();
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

  constructor(
    private host: CeremonyHost,
    readonly req: PageReq,
    private quill: () => DOMRect,
    private showQuill: () => void,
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
    if (!this.chimed && this.t >= LIFT.arrive) {
      this.chimed = true;
      this.host.audio.chime();
      this.host.sparkle();
      this.showQuill();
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
      this.showQuill();
    }
    this.root.remove();
  }
}

// ----------------------------------------------------------- the conductor

export class Ceremonies {
  private bowls: BowlReq[] = [];
  private pages: PageReq[] = [];
  private bowl: BowlRun | null = null;
  private lifts: LiftRun[] = [];
  /** The textbox is ours until these runs let it go. */
  private holding = false;
  private quillEl: HTMLElement;
  private quillT = -1;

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

  /** What is waiting, for the dev snapshot. */
  snapshot(): { bowl: string | null; t: number; yes: number; lifts: string[]; queued: number } {
    return {
      bowl: this.bowl ? this.bowl.req.dish : null,
      t: this.bowl ? +this.bowl.t.toFixed(3) : this.lifts[0] ? +this.lifts[0].t.toFixed(3) : -1,
      yes: this.bowl ? +this.bowl.yesT.toFixed(3) : -1,
      lifts: this.lifts.map((l) => l.req.id),
      queued: this.bowls.length + this.pages.length,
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
    if (bowl) this.bowl = new BowlRun(this.host, bowl, () => this.quillRect());
    // Pages on the same line as a bowl wait for it, then go one after another.
    this.waiting = pages;
    if (!bowl) this.nextLift();
    this.holding = true;
    return true;
  }

  private waiting: PageReq[] = [];

  private nextLift() {
    const req = this.waiting.shift();
    if (!req) return;
    this.lifts.push(new LiftRun(this.host, req, () => this.quillRect(), () => this.pulseQuill()));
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
    if (this.quillT >= 0) {
      this.quillT += dt;
      const k = this.quillT;
      const a = k < 0.15 ? k / 0.15 : k < 1.3 ? 1 : Math.max(0, 1 - (k - 1.3) / 0.4);
      this.quillEl.style.opacity = a.toFixed(3);
      const pop = this.host.reduceMotion() ? 1 : 1 + 0.18 * Math.max(0, 1 - k / 0.25) * Math.sin(Math.min(1, k / 0.25) * Math.PI);
      this.quillEl.style.transform = `scale(${pop.toFixed(3)})`;
      if (a <= 0 && k > 1) this.quillT = -1;
    }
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

  private pulseQuill() {
    this.quillT = 0;
  }

  /** Where a page flies: the pad's ✎, else the corner where the pen sigil shows. */
  private quillRect(): DOMRect {
    const pad = this.host.quill();
    if (pad) return pad;
    return this.quillEl.querySelector('i')?.getBoundingClientRect() ?? this.quillEl.getBoundingClientRect();
  }
}
