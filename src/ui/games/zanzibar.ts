import type { Dir } from '../../engine/input';
import type { AudioBus } from '../../engine/audio';
import { Scene, mountScene, wobble, easeOutCubic, easeOutElastic, squashed, keyCap, handWords, calm } from './scene';
import { platePop, crowd, popIn } from './scene';
import { PETALS, paintUrojo, paintSlate } from './plates';
import { Rng, blob, dot, oval, rect, rr, surface, vgrad, glowSpot, softShadow } from '../../art/pix';
import { RUN, coach, freshRun, tip, takeCoach } from './run';
import { Hold } from './attend';

/** The start flags these panels answer to; coach() files advice under them. */
const SAIL_FLAG = 'c7.sail.start';
const UROJO_FLAG = 'c7.cook.start';

// The dev desk's reach-in: automation flips the hard telling the same way the
// replay flow does in production, by writing RUN.hard before a panel opens.
// Guarded softly: node-side tests import this module with no import.meta.env.
const devEnv = (import.meta as unknown as { env?: { DEV?: boolean } }).env;
if (devEnv?.DEV) {
  const g = globalThis as unknown as { __soupRun?: typeof RUN; __soupTakeCoach?: typeof takeCoach };
  g.__soupRun = RUN;
  g.__soupTakeCoach = takeCoach;
}

/**
 * The coast's hands-on verb: trimming a ngalawa's lateen sail on the kaskazi.
 *
 * The wind arrow wanders; you ease the sheet with left/right so the sail
 * angle stays inside the wind's good zone. When the telltale streams, you
 * make way. Luffing costs nothing but way, which on this coast is barely a
 * punishment at all; only sustained neglect, a sail left flogging while the
 * kaskazi walks off without you, puts the ngalawa in irons. That is the one
 * fail here, it announces itself long before it lands, and Space bears away
 * into a fresh reach with Bakari in a good mood about it.
 */

type Cv = HTMLCanvasElement;


/** Maps a 0..1 track value (wind or sheet) onto a visible rig angle in radians. */
const visAng = (v: number) => (v - 0.5) * 0.9;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A soft radial sprite so dynamic glows never build gradients per frame. */
function bakeGlow(color: string): Cv {
  const { cv, g } = surface(128, 128);
  glowSpot(g, 64, 64, 62, color, 1);
  return cv;
}

let shadowSpr: Cv | null = null;
function shadowSprite(): Cv {
  if (shadowSpr) return shadowSpr;
  const { cv, g } = surface(128, 64);
  softShadow(g, 64, 32, 58, 28, 0.55);
  shadowSpr = cv;
  return cv;
}

function blit(g: CanvasRenderingContext2D, cv: Cv, x: number, y: number, w: number, h: number, alpha: number) {
  g.globalAlpha = alpha;
  g.drawImage(cv, x, y, w, h);
  g.globalAlpha = 1;
}

/** A low ribbon of water: a wavy translucent band, cheap enough to animate. */
function waveBand(g: CanvasRenderingContext2D, w: number, y: number, amp: number, wl: number, ph: number, color: string, alpha: number, h = 4) {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-12, y + Math.sin(-12 / wl + ph) * amp);
  for (let x = 4; x <= w + 12; x += 16) g.lineTo(x, y + Math.sin(x / wl + ph) * amp);
  for (let x = w + 12; x >= -12; x -= 16) g.lineTo(x, y + Math.sin(x / wl + ph) * amp + h);
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- sail bakes

let sailBgCv: Cv | null = null;
function sailBackdrop(): Cv {
  if (sailBgCv) return sailBgCv;
  const { cv, g } = surface(640, 340);
  vgrad(g, 0, 0, 640, 152, '#9fd3e8', '#f0e6c8');
  // Layered alpha discs, not a radial gradient: transparent-black stops muddy a light sky.
  for (const [r, a] of [[86, 0.08], [62, 0.1], [42, 0.14], [26, 0.22]] as const) {
    g.globalAlpha = a;
    dot(g, 528, 36, r, '#fff8e0');
  }
  g.globalAlpha = 1;
  dot(g, 528, 36, 16, '#fdf6de');
  const rng = new Rng(707);
  for (let i = 0; i < 4; i++) {
    const x = 46 + i * 158 + rng.int(56);
    const y = 26 + rng.int(54);
    g.globalAlpha = 0.72;
    for (let j = 0; j < 5; j++) oval(g, x + j * 15 - 30 + rng.int(9), y + rng.int(9) - 4, 15 + rng.int(13), 6 + rng.int(5), '#f7f1e2');
    g.globalAlpha = 1;
  }
  // A low green island far off to port, with two lazy palms.
  oval(g, 84, 149, 66, 9, '#86b28a');
  oval(g, 64, 145, 28, 7, '#6e9e5a');
  g.strokeStyle = '#54704a';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(58, 146);
  g.quadraticCurveTo(60, 136, 66, 132);
  g.stroke();
  for (let k = 0; k < 5; k++) oval(g, 66 + Math.cos(k * 1.25) * 7, 131 + Math.sin(k * 1.25) * 3, 6, 2, '#4d7440', k * 0.7);
  // Other sails working the same wind, far off.
  g.fillStyle = '#f4efe0';
  g.beginPath();
  g.moveTo(432, 148); g.lineTo(438, 132); g.lineTo(441, 148); g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(560, 149); g.lineTo(564, 139); g.lineTo(567, 149); g.closePath(); g.fill();
  rect(g, 0, 148, 640, 3, '#ece4c8');
  vgrad(g, 0, 151, 640, 189, '#57bfc9', '#22506a');
  g.globalAlpha = 0.2;
  oval(g, 528, 168, 58, 7, '#ffe9b0');
  oval(g, 522, 192, 42, 6, '#ffe9b0');
  g.globalAlpha = 1;
  sailBgCv = cv;
  return cv;
}

let coralCv: Cv | null = null;
function coralStrip(): Cv {
  if (coralCv) return coralCv;
  const { cv, g } = surface(1280, 108);
  const rng = new Rng(4141);
  const wrap = (draw: (x: number) => void, x: number) => {
    draw(x);
    draw(x - 1280);
    draw(x + 1280);
  };
  for (let i = 0; i < 24; i++) {
    const x = rng.int(1280);
    const y = 18 + rng.int(80);
    const r = 18 + rng.int(28);
    g.globalAlpha = 0.26;
    wrap((wx) => blob(g, wx, y, r, '#8fd8c9', new Rng(i * 31 + 5), 0.35), x);
    g.globalAlpha = 1;
  }
  for (let i = 0; i < 15; i++) {
    const x = rng.int(1280);
    const y = 30 + rng.int(66);
    g.globalAlpha = 0.3;
    wrap((wx) => blob(g, wx, y, 7 + rng.int(9), i % 3 ? '#c07a5a' : '#b8895e', new Rng(i * 17 + 3), 0.5), x);
    g.globalAlpha = 1;
  }
  g.strokeStyle = '#3f7a6a';
  g.lineWidth = 2;
  for (let i = 0; i < 20; i++) {
    const x = rng.int(1280);
    const y = 40 + rng.int(60);
    g.globalAlpha = 0.28;
    wrap((wx) => {
      g.beginPath();
      g.moveTo(wx, y);
      g.quadraticCurveTo(wx + 3, y - 8, wx - 2, y - 14);
      g.stroke();
    }, x);
    g.globalAlpha = 1;
  }
  coralCv = cv;
  return cv;
}

let villageCv: Cv | null = null;
function villageCard(): Cv {
  if (villageCv) return villageCv;
  const { cv, g } = surface(230, 110);
  oval(g, 120, 96, 110, 14, '#e3d4a8');
  for (let i = 0; i < 3; i++) {
    const x = 52 + i * 58;
    rr(g, x, 62, 34, 26, 2, '#c9a06a');
    g.fillStyle = '#8a6238';
    g.beginPath();
    g.moveTo(x - 5, 64); g.lineTo(x + 17, 46); g.lineTo(x + 39, 64); g.closePath(); g.fill();
    rect(g, x + 13, 74, 8, 14, '#5c4a30');
  }
  g.strokeStyle = '#6b4a32';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(196, 92); g.quadraticCurveTo(200, 66, 210, 56);
  g.stroke();
  for (let k = 0; k < 6; k++) oval(g, 210 + Math.cos(k) * 12, 55 + Math.sin(k) * 5, 9, 2.5, '#4d7440', k * 0.9);
  g.strokeStyle = '#7d5836';
  g.lineWidth = 2.5;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(6 + i * 9, 92); g.lineTo(6 + i * 9, 100);
    g.stroke();
  }
  rect(g, 2, 90, 46, 3, '#8a6238');
  villageCv = cv;
  return cv;
}

type SailPhase = 'sail' | 'irons' | 'lost' | 'done';

/** Seconds of unbroken luffing before the boat gives up and rounds up. */
/**
 * A gust darkens the water upwind before it reaches the boat: a cat's-paw
 * patch rides in for GUST_LEAD seconds, then the kaskazi shoves the good
 * sector across the rose. A sharp eye eases before it lands; nobody is
 * punished for missing it, the sail just luffs a moment.
 */
const GUST_LEAD = 1.0;
const GUST_SHOVE = 0.26;

const IRONS_WARN = 5.5;
const IRONS_AT = 9;
// The hard telling forgives less flogging, and in it irons ends the run.
const IRONS_WARN_HARD = 3.5;
const IRONS_AT_HARD = 6;
/** Hard telling only: seconds of tide left to make the whole reach. */
const TIDE_S = 30;

const SAIL_LEGEND = [
  { keys: ['left', 'right'], does: 'ease the sheet' },
  // Space does nothing at all while the reach is being sailed; it bears away
  // when the boat is in irons. A legend that promises otherwise is worse than
  // no legend, because the player presses it and learns the game is lying.
  { keys: ['space'], does: 'bear away, if she comes up into the wind' },
] as const;

// In the hard telling irons is not a restart, so the legend keeps its word.
const SAIL_LEGEND_HARD = [
  { keys: ['left', 'right'], does: 'ease the sheet' },
  { keys: ['space'], does: 'come ashore, when the tide calls the reach' },
] as const;

/**
 * The trim card: Bakari's brass rose, lashed to the fore-deck. Wind and sheet
 * ride the same arc on it, so the question the game actually asks (is my
 * sheet where the wind is?) is answered by looking, not by reading.
 */
const ROSE = { x: 100, y: 94, r: 56 };
const ROSE_A0 = -Math.PI * 0.86;
const ROSE_A1 = -Math.PI * 0.14;
const roseAng = (v: number) => ROSE_A0 + (ROSE_A1 - ROSE_A0) * Math.max(0, Math.min(1, v));

export class SailPanel {
  /** 'done' is the won payoff and only that; see GamePanel.phase. */
  phase: SailPhase = 'sail';
  private wind = 0.5; // where the good trim lives on the track, 0..1
  private windTarget = 0.5;
  private shiftT = 0; // seconds until the kaskazi wanders again
  private sail = 0.5; // your trim, 0..1
  private dist = 0; // way made good
  private need = 12;
  private wasTrim = false;
  private luffT = 0; // seconds the sail has been flogging without a fix
  private ironsT = 0;
  private hint = '';
  private onDone: (() => void) | null = null;

  // The hard telling, read once from RUN at open. Normal runs keep every
  // number they have always had; hard tightens the band, gusts the wind,
  // and puts a tide window on the reach.
  private hard = false;
  private band = 0.11; // half-width of the wind's good sector
  private tideLeft = Infinity;
  private runT = 0;
  private gustAt = -99; // runT of the last gust, for slew and for blame
  private gustDue = -1; // runT a gust on the water will reach the boat, <0 none
  private gustTo = 0.5; // where that gust will shove the wind
  private gusts = 0; // gusts landed this reach, for the story's lines
  private stripText = ''; // the paper strip's words in irons / lost
  /** Story: the run-in to the mangroves, where Bakari goes about. */
  private tackAt = -1;

  // The fault ledger: where the flogging seconds actually went, so the coach
  // line afterward can name the dominant miss instead of shrugging.
  private luffHaul = 0; // luffing with the sheet hauled past the kaskazi
  private luffEase = 0; // luffing with the sheet eased below it
  private gustHaul = 0; // those same seconds, when they landed inside a gust
  private gustEase = 0;

  // The painted layer. Nothing below touches the sailing itself.
  private scene = new Scene();
  private setHint: (h: string) => void = () => {};
  private sailVis = 0; // eased rig angle, radians
  private heelVis = 0;
  private billow = 8;
  private luff = 5;
  private side = 0; // which side of the wind the trim sits, for boom thumps
  private scroll = 0;
  private sprayT = 0;
  private wakeT = 0;
  private doneT = 0;

  constructor(
    private root: HTMLElement,
    private audio: AudioBus,
  ) {}

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(onDone: () => void) {
    this.onDone = onDone;
    freshRun(SAIL_FLAG); // bearing away from irons is a fresh reach
    this.phase = 'sail';
    this.hard = RUN.hard;
    this.band = this.hard ? 0.07 : 0.11;
    this.need = this.hard ? 18 : 16;
    this.tackAt = -1;
    this.tideLeft = this.hard ? TIDE_S : Infinity;
    this.runT = 0;
    this.gustAt = -99;
    this.gustDue = -1;
    this.gusts = 0;
    this.stripText = '';
    this.luffHaul = this.luffEase = this.gustHaul = this.gustEase = 0;
    this.wind = 0.5;
    this.windTarget = 0.62;
    this.shiftT = 3;
    this.sail = 0.24;
    this.dist = 0;
    this.wasTrim = false;
    // A negative start is three seconds of grace: the first moments of a reach
    // are for reading the water, not for being punished by it. The hard
    // telling grants two; the tide is already going.
    this.luffT = this.hard ? -2 : -3;
    this.ironsT = 0;
    this.hint = this.hard
      ? 'The kaskazi is up and gusting, and the tide gives you thirty breaths to make the reach. Narrow trim today; ease small, ease early.'
      : 'The kaskazi fills in from the northeast. Ease the sail with the arrows until the telltale streams.';
    this.root.hidden = false;
    this.root.style.lineHeight = '1.45'; // the #frame ancestor zeroes line-height; hints need it back
    const m = mountScene(this.root, 'The Kaskazi', this.scene, this.hard ? SAIL_LEGEND_HARD : SAIL_LEGEND);
    this.setHint = m.setHint;
    this.scene.restart();
    this.sailVis = visAng(this.sail);
    this.heelVis = 0.012;
    this.billow = 8;
    this.luff = 5;
    this.side = 0;
    this.scroll = 0;
    this.sprayT = 0.4;
    this.wakeT = 0.3;
    this.doneT = 0;
    this.scene.frame(0, (g) => this.paint(g));
    this.setHint(this.hint);
  }

  tick(dt: number) {
    if (!this.isOpen) return;
    if (this.phase === 'sail') {
      this.runT += dt;
      // The wind wanders, pole pole, and sometimes picks a new opinion. In
      // the hard telling it wanders faster, further, and about half its
      // shifts arrive as gusts that shove the whole sector across the rose.
      this.shiftT -= dt;
      if (this.shiftT <= 0) {
        // About half the shifts (a third in the story) arrive as gusts, and a
        // gust is announced on the water before it lands.
        const to = this.hard ? 0.1 + Math.random() * 0.8 : 0.18 + Math.random() * 0.64;
        this.shiftT = this.hard ? 1.5 + Math.random() * 1.7 : 2.6 + Math.random() * 2.6;
        const gust = this.gustDue < 0 && this.runT > 2 && Math.random() < (this.hard ? 0.5 : 0.34);
        if (gust) {
          // A shove worth seeing: at least GUST_SHOVE across the rose.
          const away = this.wind > 0.5 ? -1 : 1;
          this.gustTo = Math.max(0.12, Math.min(0.88, Math.abs(to - this.wind) >= GUST_SHOVE ? to : this.wind + away * GUST_SHOVE));
          this.gustDue = this.runT + GUST_LEAD;
          this.shiftT = Math.max(this.shiftT, GUST_LEAD + 1.2);
        } else this.windTarget = to;
      }
      if (this.gustDue >= 0 && this.runT >= this.gustDue) {
        this.gustDue = -1;
        this.gustAt = this.runT;
        this.windTarget = this.gustTo;
        this.gusts++;
        this.audio.bump();
        if (!calm()) this.scene.thump(2, 0.03);
      }
      const gusting = this.runT - this.gustAt < 1.0;
      const slew = this.hard ? (gusting ? 0.34 : 0.16) : gusting ? 0.24 : 0.09;
      const jitter = this.hard ? 0.04 : 0.02;
      const d = this.windTarget - this.wind;
      this.wind += Math.max(-slew * dt, Math.min(slew * dt, d)) + (Math.random() - 0.5) * jitter * dt;
      this.wind = Math.max(0.05, Math.min(0.95, this.wind));

      if (!this.hard && this.tackAt < 0 && this.dist >= this.need * 0.5) {
        // The story's twist: the reef ahead, and Bakari goes about. The
        // kaskazi comes over to the other side of the rose in one swing.
        this.tackAt = this.runT;
        this.windTarget = this.wind > 0.5 ? 0.22 : 0.78;
        this.shiftT = 5;
        this.audio.chime();
        if (!calm()) this.scene.thump(2.5, 0.03);
      }
      const trimmed = this.isTrim();
      // The ledger: flogging seconds filed by which side of the wind the
      // sheet was on, and whether a gust had just come through.
      if (!trimmed && this.luffT > 0) {
        const hauled = this.sail > this.wind;
        if (hauled) this.luffHaul += dt;
        else this.luffEase += dt;
        if (this.hard && this.runT - this.gustAt < 2.5) {
          if (hauled) this.gustHaul += dt;
          else this.gustEase += dt;
        }
      }
      if (trimmed && !this.wasTrim) {
        this.audio.slosh();
        this.scene.flash('#eaf8ff', 0.12);
        const bow = this.boatPoint(112, -2);
        this.scene.burst(bow.x, bow.y, { n: calm() ? 4 : 10, color: '#f2fbfa', speed: 120, grav: 300, size: 2.6, life: 0.55 });
      }
      this.wasTrim = trimmed;
      this.luffT = trimmed ? 0 : this.luffT + dt;
      this.dist += dt * (trimmed ? 1 : 0.15);
      const warnAt = this.hard ? IRONS_WARN_HARD : IRONS_WARN;
      this.hint = this.gustDue >= 0 && !this.hard
        ? 'Dark water coming across the reef: a gust. Its shadow is already on the card; ease toward it.'
        : this.gustAt >= 0 && this.runT - this.gustAt < 1.4 && !this.hard
        ? (['The gust hits and the hull leans. Meet the new wind.', 'Another puff, right where the water said it would be.'][Math.min(1, this.gusts - 1)] as string)
        : this.tackAt >= 0 && this.runT - this.tackAt < 3.5
        ? 'Reef ahead. Bakari swings the tiller and calls it: we go about. The kaskazi comes over to the other cheek of the rose; meet it there.'
        : trimmed
        ? 'The telltale streams. The hull hums; the outriggers barely kiss the water.'
        : this.luffT >= warnAt
          ? 'The sail is flogging and the bow is creeping up into the wind. Trim to the arrow now, before she stops answering.'
          : this.hard
            ? 'The sail luffs and the tide keeps its own count. Small moves; meet the arrow, do not chase it.'
            : 'The sail luffs and grumbles. No harm done; you just slow. Follow the wind arrow with the arrows.';
      if (this.hard) this.tideLeft -= dt;
      if (this.luffT >= (this.hard ? IRONS_AT_HARD : IRONS_AT)) {
        if (this.hard) this.loseRun('irons');
        else this.goIrons();
      } else if (this.hard && this.tideLeft <= 0) this.loseRun('tide');
      else if (this.dist >= this.need) {
        this.phase = 'done';
        this.audio.served('crowd');
        this.scene.flash('#ffe9b8', 0.3);
        if (!calm()) this.scene.thump(3, 0.04);
        // The village's children, out on the jetty and the sand to meet the boat.
        crowd(this.scene, { x0: 398, x1: 560, y: 140, n: 7, height: 15, delay: 0.2, inks: ['#5a3524', '#2f4a5a', '#7a2f2a'] });
        this.hint = 'Bakari puts the tiller over and the village swings back into view. Press Space to come ashore.';
      }
    }
    this.animate(dt);
    this.scene.frame(dt, (g) => this.paint(g));
    // The way made good shows as the village growing on the bow, not a number.
    const tide = this.hard ? ` <em>${Math.max(0, Math.ceil(this.tideLeft))} breaths of tide left.</em>` : '';
    this.setHint(this.phase === 'sail' ? `${this.hint}${tide}` : this.hint);
    if (devEnv?.DEV) {
      // The dev desk's window into the reach, so automation can crew honestly.
      (globalThis as unknown as { __soupSail?: object }).__soupSail = {
        phase: this.phase, hard: this.hard, wind: this.wind, sail: this.sail, dist: this.dist, need: this.need, tide: this.tideLeft,
      };
    }
  }

  onDir(dir: Dir) {
    if (this.phase !== 'sail') return;
    if (dir === 'left') this.sail -= 0.05;
    if (dir === 'right') this.sail += 0.05;
    this.sail = Math.max(0.02, Math.min(0.98, this.sail));
  }

  onAction() {
    if (this.phase === 'irons') {
      // Bearing away is one motion: the same reach, the same hands, from the top.
      const done = this.onDone;
      if (done) this.open(done);
      return;
    }
    if (this.phase === 'done' || this.phase === 'lost') {
      this.root.hidden = true;
      const done = this.onDone;
      this.onDone = null;
      done?.();
    }
  }

  /** The sail sits inside the wind's good zone, so the telltale streams. */
  private isTrim(): boolean {
    return this.phase !== 'irons' && this.phase !== 'lost' && Math.abs(this.sail - this.wind) < this.band;
  }

  /**
   * The one fail: a sail left flogging long enough that the bow rounds up and
   * the ngalawa stops answering. Costs the reach, costs nothing else. Bakari
   * has done it more times than you have been on a boat.
   */
  private goIrons() {
    this.phase = 'irons';
    this.ironsT = this.scene.time;
    // Even the gentle telling files what went wrong, so the next how-to card
    // can hand the advice back before the next attempt.
    coach(SAIL_FLAG, this.coachLine('irons'));
    this.audio.blip();
    this.scene.flash('#dfe9ee', 0.18);
    if (!calm()) this.scene.thump(2.5, 0.05);
    this.stripText = 'in irons · Space to bear away';
    this.hint =
      'In irons. The bow swings into the wind, the sail slats, and the ngalawa simply stops. ' +
      'Bakari laughs. "Every sailor sleeps here once, mgeni." Space to bear away and take the reach again.';
  }

  /**
   * The hard telling's graceful end short of the bar: irons with no free
   * bear-away, or a tide window that closes first. The run is over, Bakari is
   * kind about it, and the coach line remembers the dominant miss.
   */
  private loseRun(why: 'irons' | 'tide') {
    this.phase = 'lost';
    this.ironsT = this.scene.time;
    coach(SAIL_FLAG, this.coachLine(why));
    this.audio.blip();
    this.scene.flash('#dfe9ee', 0.18);
    if (!calm()) this.scene.thump(2.5, 0.05);
    this.stripText = why === 'irons' ? 'in irons · the tide wins · Space' : 'the tide turns · Space, ashore';
    this.hint =
      why === 'irons'
        ? 'In irons, and this tide will not wait for the bow to fall off. Bakari takes the sheet back, easy about it. ' +
          '"The kaskazi wins this one, mgeni. It wins most of them." Space to come ashore.'
        : 'The tide window closes with the village still small on the bow. Bakari eases the sheet and shrugs. ' +
          '"Short today. The reef does not negotiate." Space to come ashore.';
  }

  /** One sentence for the coach: the dominant miss, read out of the ledger. */
  private coachLine(why: 'irons' | 'tide'): string {
    const gust = this.gustHaul + this.gustEase;
    const chronic = this.luffHaul + this.luffEase;
    if (gust > 1.5 && gust >= chronic * 0.45) {
      return this.gustHaul >= this.gustEase
        ? 'You sheeted in through the gust; ease when the telltale lifts, do not haul.'
        : 'You threw the sheet away through the gust; hold your trim and let the puff pass before you move.';
    }
    if (this.luffHaul > this.luffEase * 1.6) {
      return 'You kept the sheet hauled in past the kaskazi; when the arrow falls away, ease early and small instead of waiting for the flog.';
    }
    if (this.luffEase > this.luffHaul * 1.6) {
      return 'You left the sheet eased below the wind; haul to meet the arrow the moment it climbs, small pulls, not one big one.';
    }
    if (why === 'tide') {
      return 'Your trim was honest but your hands were late; start the sheet moving the moment the arrow moves, and the tide will still be there.';
    }
    return 'You chased the arrow past the sector from both sides; make one small correction, then wait a breath for the telltale before the next.';
  }

  // ------------------------------------------------------------ painted sea

  /** Eases the rig, spawns spray and wake, and thumps the boom across tacks. */
  private animate(dt: number) {
    const trimmed = this.isTrim();
    const irons = this.phase === 'irons' || this.phase === 'lost';
    // In irons the reef stops sliding past, which is how a stop looks from aboard.
    const sp = irons ? -0.28 : this.phase === 'done' ? 0.4 : trimmed ? 1 : 0.25;
    this.scroll += dt * (26 + sp * 84);
    this.sailVis += (visAng(this.sail) - this.sailVis) * Math.min(1, dt * 5);
    this.heelVis += ((trimmed ? 0.05 : irons ? -0.01 : 0.012) - this.heelVis) * Math.min(1, dt * 2.5);
    this.billow += ((trimmed ? 20 : irons ? 2 : 7) - this.billow) * Math.min(1, dt * 4);
    this.luff += ((trimmed ? 1.1 : irons ? 9 : 6) - this.luff) * Math.min(1, dt * 4);
    const side = Math.sign(this.sail - this.wind) || this.side;
    if (side !== this.side && this.side !== 0 && this.phase === 'sail') {
      // The yard swings across and lands on the new tack with a knock.
      if (!calm()) this.scene.thump(3.5, 0.03);
      const m = this.boatPoint(26, -130);
      this.scene.burst(m.x, m.y, { n: calm() ? 2 : 5, color: '#efe6d0', speed: 40, grav: 60, size: 2, life: 0.4 });
    }
    this.side = side;
    this.sprayT -= dt;
    if (this.sprayT <= 0) {
      const bow = this.boatPoint(108, 2);
      const n = trimmed ? (calm() ? 3 : 8) : 2;
      this.scene.burst(bow.x, bow.y, { n, color: '#eefaf8', speed: trimmed ? 120 : 55, grav: 320, size: 2.4, life: 0.5 });
      this.sprayT = trimmed ? 0.32 : 1.1;
    }
    this.wakeT -= dt;
    if (this.wakeT <= 0) {
      const st = this.boatPoint(-98, 8);
      this.scene.burst(st.x, st.y, { n: 2, color: 'rgba(240,252,250,0.85)', kind: 'puff', speed: 16, grav: -4, size: 3, life: 0.9 });
      this.wakeT = trimmed ? 0.14 : 0.4;
    }
    if (this.phase === 'done') this.doneT += dt;
  }

  private boatPose() {
    const t = this.scene.time;
    return {
      x: 268,
      y: 226 + wobble(t, 1.15, 0.7) * 3.5,
      rot: wobble(t, 1.15) * 0.028 + wobble(t, 2.6, 1.4) * 0.01 + this.heelVis,
    };
  }

  /** World position of a boat-local point, for spawning spray off the hull. */
  private boatPoint(lx: number, ly: number) {
    const p = this.boatPose();
    const c = Math.cos(p.rot);
    const s = Math.sin(p.rot);
    return { x: p.x + lx * c - ly * s, y: p.y + lx * s + ly * c };
  }

  private paint(g: CanvasRenderingContext2D) {
    const t = this.scene.time;
    const W = this.scene.W;
    const H = this.scene.H;
    g.drawImage(sailBackdrop(), 0, 0);

    // Wind made visible: streak lines riding the kaskazi across the sky.
    const wa = visAng(this.wind);
    const dx = Math.cos(wa);
    const dy = Math.sin(wa);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.5;
    const span = 780;
    for (let i = 0; i < 11; i++) {
      const d = (t * 150 + i * 293) % span;
      const ox = -60 + ((i * 67) % 40);
      const oy = 14 + ((i * 53) % 112);
      const x = ox + dx * d;
      const y = oy + dy * d;
      if (y > 144 || x > W + 20) continue;
      g.globalAlpha = 0.5 * Math.sin((d / span) * Math.PI);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + dx * 13 - dy * 2.5, y + dy * 13 + dx * 2.5, x + dx * 27, y + dy * 27);
      g.stroke();
    }
    g.globalAlpha = 1;

    waveBand(g, W, 168, 2.5, 46, t * 1.6, '#bfe8e6', 0.35, 3);
    this.paintGust(g, t);

    // The reef sliding past under the hull: how you feel the boat move.
    const cx0 = -(this.scroll % 1280);
    g.drawImage(coralStrip(), cx0, 232);
    g.drawImage(coralStrip(), cx0 + 1280, 232);
    g.globalAlpha = 0.35;
    rect(g, 0, 232, W, H - 232, '#3d7d92');
    g.globalAlpha = 1;
    waveBand(g, W, 246, 3.5, 60, -t * 2.1 + 1.2, '#8fd8d2', 0.3, 4);

    if (this.phase === 'done') {
      const k = easeOutCubic(Math.min(1, this.doneT / 1.6));
      g.drawImage(villageCard(), W - 24 - 216 * k, 54);
    } else {
      this.paintLandfall(g);
    }

    this.paintBoat(g, t);
    waveBand(g, W, 302, 4, 70, t * 1.8 + 3, '#a8e0da', 0.22, 5);
    this.paintCompass(g);
    if (this.phase === 'irons' || this.phase === 'lost') this.paintIrons(g, t, W);
  }

  /**
   * A gust on its way: a dark, ruffled cat's-paw on the water, riding in from
   * upwind and reaching the hull the moment the gust lands.
   */
  private paintGust(g: CanvasRenderingContext2D, t: number) {
    if (this.gustDue < 0 || this.phase !== 'sail') return;
    const k = Math.max(0, Math.min(1, 1 - (this.gustDue - this.runT) / GUST_LEAD));
    const x = 30 + (this.boatPose().x - 70 - 30) * easeOutCubic(k);
    const y = 196 + 18 * k;
    const rx = 70 + 50 * k;
    const ry = 13 + 9 * k;
    g.globalAlpha = 0.18 + 0.22 * Math.min(1, k * 3);
    oval(g, x, y, rx, ry, '#174a5c');
    g.globalAlpha = 0.28 + 0.2 * Math.min(1, k * 3);
    g.strokeStyle = '#0f3443';
    g.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      // Ruffles: short dark ticks scattered through the patch, twitching.
      const a = i * 2.39 + t * 3;
      const px = x + Math.cos(i * 1.7) * rx * 0.7;
      const py = y + Math.sin(i * 2.3) * ry * 0.6;
      g.beginPath();
      g.moveTo(px - 5, py + Math.sin(a) * 1.2);
      g.lineTo(px + 5, py - Math.sin(a) * 1.2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** A paper strip that names the stop, so the screen says what the boat says. */
  private paintIrons(g: CanvasRenderingContext2D, t: number, W: number) {
    const k = easeOutCubic(Math.min(1, (t - this.ironsT) / 0.4));
    const w = 214;
    const x = (W - w) / 2;
    const y = 12 + (1 - k) * -14;
    g.globalAlpha = 0.94 * k;
    rr(g, x, y, w, 32, 5, '#f2e6d0');
    g.strokeStyle = 'rgba(43,33,24,0.45)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(x, y, w, 32, 5);
    g.stroke();
    g.fillStyle = '#2b2118';
    g.font = '600 13px Literata, Georgia, serif';
    g.textAlign = 'center';
    g.fillText(handWords(this.stripText || 'in irons · Space to bear away'), W / 2, y + 21);
    g.globalAlpha = 1;
  }

  private paintBoat(g: CanvasRenderingContext2D, t: number) {
    const pose = this.boatPose();
    const trimmed = this.isTrim();
    g.save();
    g.translate(pose.x, pose.y);
    g.rotate(pose.rot);

    blit(g, shadowSprite(), -92, 8, 184, 48, 0.5);

    // Outrigger float, riding to seaward of the hull.
    g.strokeStyle = '#5c4a30';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(-40, 6); g.quadraticCurveTo(-48, 20, -50, 32);
    g.moveTo(28, 4); g.quadraticCurveTo(24, 20, 18, 32);
    g.stroke();
    rr(g, -72, 28, 108, 8, 4, '#6b4a32');
    rr(g, -72, 33, 108, 3, 2, '#4a3222');

    // Hull: a worked dugout with a raised prow and an eye that watches the reef.
    g.fillStyle = '#7d5836';
    g.beginPath();
    g.moveTo(-95, -10);
    g.quadraticCurveTo(0, -1, 100, -16);
    g.lineTo(114, -34);
    g.quadraticCurveTo(112, -20, 102, -8);
    g.quadraticCurveTo(50, 17, 0, 17);
    g.quadraticCurveTo(-65, 14, -95, -10);
    g.closePath();
    g.fill();
    g.strokeStyle = '#a97c50';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(-93, -9);
    g.quadraticCurveTo(0, 0, 99, -15);
    g.stroke();
    g.globalAlpha = 0.3;
    oval(g, 2, 12, 86, 5, '#241a12');
    g.globalAlpha = 1;
    dot(g, 96, -21, 3.2, '#f2e6d0');
    dot(g, 96.6, -21, 1.4, '#2b2118');

    // Mast, raked a little, with a pennant that knows the wind before you do.
    g.strokeStyle = '#5c4a30';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(14, -8);
    g.lineTo(26, -134);
    g.stroke();
    const wa = visAng(this.wind);
    const pdx = Math.cos(wa);
    const pdy = Math.sin(wa);
    g.fillStyle = '#c1512f';
    g.beginPath();
    g.moveTo(26, -136);
    g.lineTo(26 + pdx * 16, -136 + pdy * 16 + wobble(t, 9) * 1.6);
    g.lineTo(26 + pdx * 3, -130);
    g.closePath();
    g.fill();

    this.paintSail(g, t, trimmed, pdx, pdy);

    // Bakari on the tiller aft, you amidships on the sheet.
    g.strokeStyle = '#4a3222';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-88, -8); g.lineTo(-104, 4);
    g.stroke();
    rr(g, -78, -32, 11, 22, 4, '#2c3e57');
    dot(g, -72.5, -37, 4.5, '#6b4a32');
    dot(g, -71, -38.2, 1, '#e8dcc4');
    rr(g, -12, -34, 11, 22, 4, '#a2543c');
    dot(g, -6.5, -39, 4.5, '#8a5e42');

    if (trimmed) {
      g.strokeStyle = '#f2fbfa';
      g.lineWidth = 2;
      g.globalAlpha = 0.5;
      for (let i = 0; i < 3; i++) {
        const y = -2 + i * 7;
        const x = -100 - ((t * 260 + i * 37) % 46);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - 14, y + 1);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    g.restore();
  }

  private paintSail(g: CanvasRenderingContext2D, t: number, trimmed: boolean, pdx: number, pdy: number) {
    const M = { x: 26, y: -134 };
    const a = this.sailVis;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rp = (px: number, py: number) => {
      const ddx = px - M.x;
      const ddy = py - M.y;
      return { x: M.x + ddx * ca - ddy * sa, y: M.y + ddx * sa + ddy * ca };
    };
    const A = rp(122, -50); // tack, dipped toward the bow
    const B = rp(-38, -168); // peak, high over the stern
    const C = rp(-70, -22); // clew, sheeted from your hand

    // Cloth first, then the yard laid over its luff edge.
    let ex = C.x - B.x;
    let ey = C.y - B.y;
    const el = Math.hypot(ex, ey) || 1;
    ex /= el;
    ey /= el;
    let px = -ey;
    let py = ex;
    if (px < 0) { px = -px; py = -py; }
    g.fillStyle = '#ece1c8';
    g.beginPath();
    g.moveTo(A.x, A.y);
    g.lineTo(B.x, B.y);
    const nL = 9;
    for (let i = 1; i <= nL; i++) {
      const s = i / nL;
      const bell = Math.sin(Math.PI * s);
      const off = bell * this.billow + Math.sin(t * 11 + s * 6.5) * this.luff * bell;
      g.lineTo(B.x + ex * el * s + px * off, B.y + ey * el * s + py * off);
    }
    g.quadraticCurveTo((C.x + A.x) / 2 + px * 5, (C.y + A.y) / 2 + 10, A.x, A.y);
    g.closePath();
    g.fill();

    // Seams and shading so the cloth reads as cloth, not paper.
    g.strokeStyle = 'rgba(90,70,40,0.16)';
    g.lineWidth = 1;
    for (const f of [0.3, 0.55, 0.8]) {
      const y1 = { x: lerp(A.x, B.x, f), y: lerp(A.y, B.y, f) };
      const y2 = { x: lerp(A.x, C.x, f), y: lerp(A.y, C.y, f) };
      const mx = (y1.x + y2.x) / 2 + px * this.billow * 0.5;
      const my = (y1.y + y2.y) / 2 + py * this.billow * 0.5;
      g.beginPath();
      g.moveTo(y1.x, y1.y);
      g.quadraticCurveTo(mx, my, y2.x, y2.y);
      g.stroke();
    }
    g.globalAlpha = 0.07;
    g.fillStyle = '#4a3a24';
    g.beginPath();
    g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.lineTo(lerp(B.x, C.x, 0.4), lerp(B.y, C.y, 0.4));
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
    if (this.luff > 3) {
      // Shiver bands chasing across a sail that has lost the wind.
      g.strokeStyle = 'rgba(43,33,24,0.1)';
      g.lineWidth = 6;
      for (let k = 0; k < 2; k++) {
        const u = 0.15 + (((t * 1.3 + k * 0.5) % 1) * 0.7);
        const y1 = { x: lerp(A.x, B.x, u), y: lerp(A.y, B.y, u) };
        const y2 = { x: lerp(A.x, C.x, u), y: lerp(A.y, C.y, u) };
        g.beginPath();
        g.moveTo(y1.x, y1.y);
        g.quadraticCurveTo((y1.x + y2.x) / 2 + px * 9, (y1.y + y2.y) / 2 + py * 9, y2.x, y2.y);
        g.stroke();
      }
    }

    // The yard, run out past both ends of the luff.
    g.strokeStyle = '#6b4a32';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(A.x + (A.x - B.x) * 0.04, A.y + (A.y - B.y) * 0.04);
    g.lineTo(B.x + (B.x - A.x) * 0.04, B.y + (B.y - A.y) * 0.04);
    g.stroke();

    // Sheet from your hand to the clew.
    g.strokeStyle = 'rgba(58,42,26,0.8)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-4, -26);
    g.quadraticCurveTo((C.x - 4) / 2, Math.max(C.y, -26) + 12, C.x, C.y);
    g.stroke();

    // The telltale: the whole game, one ribbon.
    const T = { x: lerp(A.x, B.x, 0.86), y: lerp(A.y, B.y, 0.86) };
    g.strokeStyle = '#c1512f';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(T.x, T.y);
    let rx = T.x;
    let ry = T.y;
    for (let i = 1; i <= 6; i++) {
      const flap = trimmed ? Math.sin(t * 7 + i * 0.9) * 1.6 : Math.sin(t * 26 + i * 2.2) * 4;
      rx += pdx * (trimmed ? 6.4 : 4.4);
      ry += pdy * (trimmed ? 6.4 : 4.4) + flap;
      g.lineTo(rx, ry);
    }
    g.stroke();
  }

  /**
   * The trim card. Everything the sail game is about lives on this one dial:
   * where the kaskazi is leaning (the brass wind arrow and its lit sector),
   * where your sheet is (the little sail marker), and which key walks the
   * marker which way. It used to be a compass that showed only the wind, and
   * the decision lived in the sentence underneath.
   */
  private paintCompass(g: CanvasRenderingContext2D) {
    const { x, y, r } = ROSE;
    const t = this.scene.time;
    const trimmed = this.isTrim();
    // Card: worn brass ring on a scrubbed paper face.
    g.globalAlpha = 0.5;
    oval(g, x, y + r * 0.9, r * 1.02, r * 0.34, 'rgba(18,12,6,0.55)');
    g.globalAlpha = 1;
    dot(g, x, y, r + 5, '#8a6a3c');
    dot(g, x, y, r + 3, '#c9a35f');
    g.globalAlpha = 0.94;
    dot(g, x, y, r, '#f2e6d0');
    g.globalAlpha = 1;
    dot(g, x, y, r - 2, '#efe1c4');
    g.strokeStyle = 'rgba(43,33,24,0.4)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(x, y, r - 8, ROSE_A0, ROSE_A1);
    g.stroke();
    // Ticks along the arc: the sheet has stops, like a real traveller.
    for (let i = 0; i <= 4; i++) {
      const a = roseAng(i / 4);
      const inner = i % 2 === 0 ? r - 18 : r - 14;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
      g.lineTo(x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
      g.stroke();
    }
    // The wind's good sector, lit: put the sheet in here and the sail breathes.
    const lo = roseAng(this.wind - this.band);
    const hi = roseAng(this.wind + this.band);
    g.lineCap = 'butt';
    g.strokeStyle = 'rgba(43,33,24,0.5)';
    g.lineWidth = 19;
    g.beginPath();
    g.arc(x, y, r - 12, lo, hi);
    g.stroke();
    g.strokeStyle = trimmed ? '#6fae62' : '#e0b13d';
    g.lineWidth = 16;
    g.globalAlpha = trimmed ? 0.9 + 0.1 * wobble(t, 4) : 0.85;
    g.beginPath();
    g.arc(x, y, r - 12, lo, hi);
    g.stroke();
    g.globalAlpha = 1;
    // A gust on the water shows on the card too: a faint sector where the
    // wind is about to be, so easing early is a choice and not a guess.
    if (this.gustDue >= 0) {
      g.strokeStyle = '#174a5c';
      g.lineWidth = 16;
      g.globalAlpha = 0.22 + 0.12 * wobble(t, 6);
      g.beginPath();
      g.arc(x, y, r - 12, roseAng(this.gustTo - this.band), roseAng(this.gustTo + this.band));
      g.stroke();
      g.globalAlpha = 1;
    }
    // The wind arrow itself, pointing out of the sector's middle.
    const wa = roseAng(this.wind);
    g.save();
    g.translate(x, y);
    g.rotate(wa);
    g.fillStyle = '#c1512f';
    g.beginPath();
    g.moveTo(-6, -2.6); g.lineTo(r - 20, -2.6); g.lineTo(r - 20, -6.6); g.lineTo(r - 9, 0);
    g.lineTo(r - 20, 6.6); g.lineTo(r - 20, 2.6); g.lineTo(-6, 2.6);
    g.closePath();
    g.fill();
    g.restore();
    // Which way to ease, drawn on the arc: two chevrons walking from your
    // sheet toward the wind's sector, so the arrow key is never a guess.
    const gap = this.wind - this.sail;
    if (!trimmed && Math.abs(gap) > 0.01) {
      const dir = gap > 0 ? 1 : -1;
      const march = (t * 0.9) % 1;
      for (let i = 0; i < 2; i++) {
        const k = this.sail + dir * (0.045 + i * 0.05 + march * 0.05);
        const a = roseAng(k);
        const cx2 = x + Math.cos(a) * (r - 12);
        const cy2 = y + Math.sin(a) * (r - 12);
        g.save();
        g.translate(cx2, cy2);
        g.rotate(a + (dir > 0 ? 0 : Math.PI));
        g.globalAlpha = 0.85 - i * 0.3;
        g.strokeStyle = '#2b2118';
        g.lineWidth = 2.2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-2.6, -3.6);
        g.lineTo(1.6, 0);
        g.lineTo(-2.6, 3.6);
        g.stroke();
        g.restore();
      }
      g.globalAlpha = 1;
    }
    // Your sheet: a small lateen sail riding the same arc, dark against the card.
    const sa = roseAng(this.sail);
    const sx = x + Math.cos(sa) * (r - 12);
    const sy = y + Math.sin(sa) * (r - 12);
    g.save();
    g.translate(sx, sy);
    g.rotate(sa + Math.PI / 2);
    g.fillStyle = '#f7f3e6';
    g.beginPath();
    g.moveTo(0, -12);
    g.lineTo(8, 7);
    g.lineTo(-8, 7);
    g.closePath();
    g.fill();
    g.strokeStyle = '#2b2118';
    g.lineWidth = 2.2;
    g.lineJoin = 'round';
    g.stroke();
    g.fillStyle = '#2b2118';
    g.beginPath();
    g.moveTo(0, -8);
    g.lineTo(5, 5);
    g.lineTo(-5, 5);
    g.closePath();
    g.fill();
    g.restore();
    dot(g, x, y, 3.4, '#8a6a3c');
    // Which key walks the sail which way, at the ends of its own track.
    keyCap(g, x - r - 3, y + 20, 'left', 0.95, 0.86);
    keyCap(g, x + r + 3, y + 20, 'right', 0.95, 0.86);
    g.fillStyle = 'rgba(43,33,24,0.85)';
    g.font = '600 10px Literata, Georgia, serif';
    g.textAlign = 'center';
    g.fillText('kaskazi', x, y + r - 12);
    g.font = 'italic 9.5px Literata, Georgia, serif';
    g.fillStyle = 'rgba(43,33,24,0.6)';
    g.fillText('the sheet', x, y + r - 1);
  }

  /**
   * Home, coming on. The reach used to be a percentage in the caption; now
   * the village grows out of the haze, which is how you know on a real boat.
   */
  private paintLandfall(g: CanvasRenderingContext2D) {
    const k = Math.max(0, Math.min(1, this.dist / this.need));
    const s = 0.26 + k * 0.5;
    const w = 230 * s;
    const h = 110 * s;
    g.globalAlpha = 0.32 + k * 0.62;
    g.drawImage(villageCard(), 614 - w - k * 46, 152 - h, w, h);
    g.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- the urojo cart

/**
 * UrojoPanel: behind Zuberi's pot at the market corner. The customer calls a
 * bowl; you build it from the components ringed around the vat, each add
 * landing with a visible splash. There is no wrong bowl. There are only bowls
 * Zuberi gets to describe afterward, which is his favorite part of the job.
 *
 * Deliberately unfailable. The verb here is feeding a hungry stranger, and
 * Zuberi's own law is that no bowl is wrong; a fail state would call a man a
 * liar in his own corner. The one correction, serving a nearly empty bowl, is
 * a hand over the rim and a joke, and it costs nothing but the moment.
 */

type UrojoItem = { name: string; color: string; splash: string };

const UROJO_ITEMS: UrojoItem[] = [
  { name: 'Mango sour', color: '#d9a83c', splash: 'The green mango goes in sharp. The broth brightens like it took offense.' },
  { name: 'Potato', color: '#e8d6a8', splash: 'Boiled potato, in with a plunk. The bowl gains ballast.' },
  { name: 'Bhajia', color: '#b06a2e', splash: 'Bhajia splash down and start drinking broth immediately. They know their work.' },
  { name: 'Boiled egg', color: '#f2ead8', splash: 'Half an egg settles in like a passenger who booked ahead.' },
  { name: 'Cassava crunch', color: '#d8c48a', splash: 'A fistful of cassava crisps. The bowl audibly gains an opinion.' },
  { name: 'Coconut chutney', color: '#e6e2d0', splash: 'A white spoonful of coconut chutney spreads calm over the whole argument.' },
  { name: 'Chili chutney', color: '#c1512f', splash: 'Red chutney hits the gold and blooms. Somewhere, a customer sits up straighter.' },
];

type UrojoRound = { call: string; want: 'brave' | 'crunch' | 'filling' };

const UROJO_ROUNDS: UrojoRound[] = [
  { call: 'Hamisi from the flats leans on the cart: "Sour and brave, please. The tide took my whole morning and I want it back."', want: 'brave' },
  { call: 'Bi Mwana the teacher is next: "Gentle for me, and extra crunch. I am grading essays tonight; I need courage, not heartburn."', want: 'crunch' },
  {
    call: 'Last, a boy with coins hot in his fist, sent up from the boats: "For Baba. An egg in it, and potato, and not too much pilipili. He goes back out tonight."',
    want: 'filling',
  },
];

/** Story: a ladle landing hard on the last one's heels. Zuberi stops the hand. */
const ADD_GAP = 0.25;

/** Story telling: seconds Zuberi keeps the bowl covered after a third same-saucer ladle. */
const COVER_HOLD = 1.1;
/** Seconds of reaching at a covered bowl before he lifts his palm anyway. */
const COVER_PATIENCE = 2;

type UrojoPhase = 'build' | 'served' | 'lost' | 'done';

/** Chalk-short names, for the hard telling's call slate and its coach lines. */
const UROJO_CHALK = ['mango', 'potato', 'bhajia', 'egg', 'cassava', 'coconut', 'chili'];

/**
 * The hard telling: the evening rush. Three customers who call exact bowls,
 * in order, while the broth is at a rolling boil; each addition has to land
 * before the surface closes over. Indices are UROJO_ITEMS positions.
 */
type UrojoHardRound = { call: string; seq: number[]; window: number; done: string };

const UROJO_HARD: UrojoHardRound[] = [
  {
    call: 'The dock crew arrive four abreast, still salted. The first one: "Potato, bhajia, chili, and the mango last, so it bites going down."',
    seq: [1, 2, 6, 0],
    window: 8,
    done: 'The docker drinks half the bowl standing up. "The mango bites," he reports, satisfied, and pays for the man behind him.',
  },
  {
    call: 'A mother with a sleeping child on her back: "Egg, potato, coconut, cassava, bhajia on top. And softly. If he wakes, we all pay."',
    seq: [3, 1, 5, 4, 2],
    window: 7,
    done: 'She takes the bowl one-handed without breaking her sway. The child sleeps on. Zuberi bows to the better balancing act.',
  },
  {
    call: 'Old Mzee Salim, who taught Zuberi the pot: "Mango, chili, bhajia, potato, cassava, coconut. The full ladder. In order, or it is soup, not urojo."',
    seq: [0, 6, 2, 1, 4, 5],
    window: 6,
    done: 'Mzee Salim tastes it in silence long enough to reorganize the weather. Then one nod. Zuberi exhales for the first time all evening.',
  },
];

/** Slips the rush allows before the line drifts to the chip cart. */
const RUSH_SLIPS = 3;
/** Extra seconds of grace at the top of each bowl, while the call settles. */
const RUSH_GRACE = 3;

type UrojoSlip = { type: 'order' | 'slow' | 'early'; got?: number; need?: number; short?: number };

type Float = { kind: number; sx: number; sy: number; fx: number; fy: number; born: number; landed: boolean; spin: number; phase: number };
type Ring = { x: number; y: number; t0: number };

const BOWL_X = 330;
const BOWL_Y = 196;
const SLOT_Y = 297;
const slotX = (i: number) => 55 + i * 76;

let urojoBgCv: Cv | null = null;
function urojoBackdrop(): Cv {
  if (urojoBgCv) return urojoBgCv;
  const { cv, g } = surface(640, 340);
  vgrad(g, 0, 0, 640, 132, '#5a4a82', '#d9915e');
  for (const [r, a] of [[92, 0.07], [64, 0.1], [42, 0.14], [24, 0.2]] as const) {
    g.globalAlpha = a;
    dot(g, 552, 78, r, '#ffcf8a');
  }
  g.globalAlpha = 1;
  dot(g, 552, 78, 12, '#ffe6b8');
  // Stone Town giving up its blue: rooftops, a dome, one palm.
  g.fillStyle = '#43333a';
  rect(g, 0, 108, 120, 26, '#43333a');
  rect(g, 128, 98, 90, 36, '#43333a');
  g.beginPath();
  g.arc(260, 112, 22, Math.PI, 0);
  g.fill();
  rect(g, 238, 112, 44, 22, '#43333a');
  rect(g, 300, 104, 110, 30, '#43333a');
  rect(g, 470, 96, 74, 38, '#43333a');
  rect(g, 560, 108, 80, 26, '#43333a');
  g.strokeStyle = '#3a2c31';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(438, 132); g.quadraticCurveTo(442, 106, 452, 96);
  g.stroke();
  for (let k = 0; k < 6; k++) oval(g, 452 + Math.cos(k * 1.1) * 13, 95 + Math.sin(k * 1.1) * 5, 10, 3, '#3a2c31', k * 0.9);
  // Dusk street behind the cart.
  vgrad(g, 0, 132, 640, 104, '#8a5f46', '#6e4a38');
  g.globalAlpha = 0.25;
  for (let i = 0; i < 5; i++) rect(g, 20 + i * 130, 150, 64, 86, '#43333a');
  g.globalAlpha = 1;
  // The lamp wire with its bulbs; their glow flickers live.
  g.strokeStyle = 'rgba(30,22,26,0.8)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, 118);
  g.quadraticCurveTo(320, 152, 640, 108);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    const x = 40 + i * 80;
    const u = x / 640;
    const y = (1 - u) * (1 - u) * 118 + 2 * (1 - u) * u * 152 + u * u * 108;
    dot(g, x, y + 4, 3, '#ffd9a0');
  }
  // The counter: cart wood, planked, with a proud front edge.
  vgrad(g, 0, 236, 640, 104, '#8a5c38', '#6e4526');
  g.strokeStyle = 'rgba(43,26,14,0.5)';
  g.lineWidth = 1.5;
  for (let i = 1; i < 5; i++) {
    g.beginPath();
    g.moveTo(0, 236 + i * 21);
    g.lineTo(640, 236 + i * 21);
    g.stroke();
  }
  const rng = new Rng(9911);
  g.strokeStyle = 'rgba(43,26,14,0.3)';
  for (let i = 0; i < 22; i++) {
    const x = rng.int(640);
    const y = 240 + rng.int(96);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 14, y + 1, x + 30, y);
    g.stroke();
  }
  rect(g, 0, 234, 640, 5, '#a97c50');
  // Zuberi's vat, back left, with its ladle and a charcoal glow beneath.
  glowSpot(g, 92, 240, 46, '#e07830', 0.4);
  rr(g, 38, 166, 108, 76, 12, '#8f867a');
  rect(g, 38, 182, 12, 50, '#7c746a');
  rect(g, 134, 182, 12, 50, '#a29a8c');
  oval(g, 92, 166, 55, 14, '#b8b0a4');
  oval(g, 92, 166, 46, 10, '#5c5248');
  oval(g, 92, 166, 43, 9, '#d9a83c');
  g.strokeStyle = '#5c4a30';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(126, 132); g.lineTo(106, 164);
  g.stroke();
  oval(g, 104, 166, 8, 4, '#8a7a5c');
  // A crate of limes and a stack of clean bowls.
  rr(g, 532, 196, 74, 40, 4, '#7d5836');
  g.strokeStyle = 'rgba(43,26,14,0.5)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(532, 210); g.lineTo(606, 210); g.moveTo(532, 224); g.lineTo(606, 224);
  g.stroke();
  const lr = new Rng(88);
  for (let i = 0; i < 8; i++) dot(g, 542 + lr.int(56), 198 + lr.int(10), 5, i % 2 ? '#7fae4a' : '#6a9440');
  urojoBgCv = cv;
  return cv;
}

let brothCv: Cv | null = null;
function brothDisc(): Cv {
  if (brothCv) return brothCv;
  const { cv, g } = surface(176, 60);
  g.save();
  g.translate(88, 30);
  g.scale(1, 60 / 176);
  const grad = g.createRadialGradient(0, -6, 6, 0, 0, 88);
  grad.addColorStop(0, '#eec254');
  grad.addColorStop(0.62, '#d9a232');
  grad.addColorStop(1, '#9a6a1c');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, 88, 0, Math.PI * 2);
  g.fill();
  g.restore();
  brothCv = cv;
  return cv;
}

let warmGlowCv: Cv | null = null;
function warmGlow(): Cv {
  if (!warmGlowCv) warmGlowCv = bakeGlow('#ffcf8a');
  return warmGlowCv;
}

let goldGlowCv: Cv | null = null;
function goldGlow(): Cv {
  if (!goldGlowCv) goldGlowCv = bakeGlow('#f7d98a');
  return goldGlowCv;
}

const UROJO_LEGEND = [
  { keys: ['left', 'right'], does: 'go round the ring of components' },
  { keys: ['space'], does: 'add it to the bowl, or serve' },
] as const;

export class UrojoPanel {
  /** 'done' is the won payoff and only that; see GamePanel.phase. */
  phase: UrojoPhase = 'build';
  private round = 0;
  private cur = 0;
  private counts: number[] = [];
  private splashT = 0;
  private hint = '';
  private onDone: (() => void) | null = null;

  // The hard telling, read once from RUN at open: the evening rush.
  private hard = false;
  private seqPos = 0; // how far down the called order this bowl has come
  private slips = 0;
  private slipLog: UrojoSlip[] = [];
  private addT = Infinity; // seconds before the broth closes over
  private answered = 0; // story: bowls that were the bowl the customer asked for
  private oneNote = 0; // story: bowls that were mostly one thing, ladled on repeat
  // Story attention: the same saucer three times running and Zuberi covers
  // the bowl a moment (reaching again keeps it covered, a few times).
  private cover = new Hold();
  private lastAdd = -1;
  private lastAddT = -9;
  private sameRun = 0;

  // The painted layer: everything from here down is bowls, steam, and light.
  private scene = new Scene();
  private setHint: (h: string) => void = () => {};
  private floats: Float[] = [];
  private rings: Ring[] = [];
  private bowlOff = 0;
  private steamT = 0;
  private bubbleT = 0;
  private mangoT = -9;
  private limeT = -9;
  private limeDropped = false;
  private nudgeT = -9;

  constructor(
    private root: HTMLElement,
    private audio: AudioBus,
  ) {}

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(onDone: () => void) {
    this.onDone = onDone;
    freshRun(UROJO_FLAG);
    this.phase = 'build';
    this.hard = RUN.hard;
    this.round = 0;
    this.slips = 0;
    this.slipLog = [];
    this.answered = 0;
    this.oneNote = 0;
    // The scene clock restarts at zero below; a ladle time left over from the
    // last run would sit in its future and hold every add until it caught up.
    this.lastAddT = -9;
    this.startRound();
    this.hint = this.hard
      ? 'Zuberi hands you the ladle and does not quite let go. "The evening rush, mgeni. They call the bowl; you build it in the order they say it, ' +
        `while the broth is open. ${RUSH_SLIPS} slips and the line walks." ${UROJO_HARD[0]?.call ?? ''}`
      : `Zuberi hands you the ladle. ${UROJO_ROUNDS[0]?.call ?? ''} Arrows choose, Space adds; choose SERVE when the bowl is a bowl.`;
    this.root.hidden = false;
    this.root.style.lineHeight = '1.45'; // the #frame ancestor zeroes line-height; hints need it back
    const m = mountScene(this.root, 'Behind the Urojo Pot', this.scene, UROJO_LEGEND);
    this.setHint = m.setHint;
    this.scene.restart();
    this.bowlOff = 0;
    this.steamT = 0;
    this.bubbleT = 0.4;
    this.mangoT = this.limeT = this.nudgeT = -9;
    this.limeDropped = false;
    this.scene.frame(0, (g) => this.paint(g));
    this.setHint(this.hint);
  }

  private startRound() {
    this.cur = 0;
    this.counts = UROJO_ITEMS.map(() => 0);
    this.floats = [];
    this.rings = [];
    this.seqPos = 0;
    this.lastAdd = -1;
    this.sameRun = 0;
    this.cover.release();
    this.addT = this.hard ? (UROJO_HARD[this.round]?.window ?? 7) + RUSH_GRACE : Infinity;
  }

  /** The active hard round, when there is one. */
  private hardRound(): UrojoHardRound | null {
    return this.hard ? (UROJO_HARD[this.round] ?? null) : null;
  }

  private total(): number {
    return this.counts.reduce((a, b) => a + b, 0);
  }

  tick(dt: number) {
    if (!this.isOpen) return;
    this.cover.tick(dt);
    if (this.splashT > 0) this.splashT = Math.max(0, this.splashT - dt);
    // The rush clock: in the hard telling, every addition has to land before
    // the broth closes over the last one's splash.
    const hr = this.hardRound();
    if (hr && this.phase === 'build' && this.seqPos < hr.seq.length) {
      this.addT -= dt;
      if (this.addT <= 0) {
        const need = hr.seq[this.seqPos] ?? 0;
        this.recordSlip({ type: 'slow', need });
        if (this.phase === 'build') {
          this.addT = hr.window;
          this.hint =
            `The broth closes over while your hand hovers. Zuberi taps the slate: "${UROJO_CHALK[need]}, mgeni. It was ${UROJO_CHALK[need]}. ` +
            `${this.slipsLeft()}"`;
        }
      }
    }
    this.bowlOff += ((this.phase === 'build' ? 0 : 8) - this.bowlOff) * Math.min(1, dt * 6);
    this.steamT -= dt;
    if (this.steamT <= 0) {
      this.scene.waft(BOWL_X + (Math.random() - 0.5) * 90, BOWL_Y - 6, 'rgba(255,252,244,0.32)', 8);
      this.scene.waft(92, 146, 'rgba(255,252,244,0.3)', 9);
      this.steamT = 0.42;
    }
    this.bubbleT -= dt;
    if (this.bubbleT <= 0 && this.phase !== 'done') {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.8;
      this.scene.burst(BOWL_X + Math.cos(a) * 70 * r, BOWL_Y + Math.sin(a) * 24 * r, {
        n: 1, color: '#f0d488', speed: 5, grav: -22, size: 1.8, life: 0.5,
      });
      this.bubbleT = 0.5 + Math.random() * 0.5;
    }
    this.scene.frame(dt, (g) => this.paint(g));
    const rushed = this.hardRound();
    const ticking = rushed && this.phase === 'build' && this.seqPos < rushed.seq.length && this.addT < 900;
    this.setHint(ticking ? `${this.hint} <em>${Math.max(0, Math.ceil(this.addT))}s before the broth closes over.</em>` : this.hint);
  }

  /** How much patience the rush has left, phrased the way Zuberi phrases it. */
  private slipsLeft(): string {
    const left = RUSH_SLIPS - this.slips;
    if (left <= 0) return '';
    return left === 1 ? 'One more slip and the line walks.' : `${left === 2 ? 'Two' : left} slips left in the evening.`;
  }

  /** File a slip; at RUSH_SLIPS the rush moves on and the run ends, gently. */
  private recordSlip(slip: UrojoSlip) {
    this.slips++;
    this.slipLog.push(slip);
    this.audio.blip();
    this.nudgeT = this.scene.time;
    if (this.slips >= RUSH_SLIPS) {
      this.phase = 'lost';
      coach(UROJO_FLAG, this.coachLine());
      this.hint =
        'The end of the line drifts toward the chip cart, the way tides do. Zuberi takes back the ladle, kind about it. ' +
        '"The rush is a drum, mgeni. Tonight it played you. Next market night, you play it." Space to come out.';
    }
  }

  /** One sentence for the coach: the dominant slip, with its actual names. */
  private coachLine(): string {
    const order = this.slipLog.filter((s) => s.type === 'order');
    const slow = this.slipLog.filter((s) => s.type === 'slow');
    const early = this.slipLog.filter((s) => s.type === 'early');
    const last = <T>(a: T[]) => a[a.length - 1];
    if (order.length >= slow.length && order.length >= early.length && order.length > 0) {
      const s = last(order);
      const got = UROJO_CHALK[s?.got ?? 0] ?? 'wrong saucer';
      const need = UROJO_CHALK[s?.need ?? 0] ?? 'called one';
      return `You reached for the ${got} while the call said ${need}; say the order back to yourself once before your hand moves.`;
    }
    if (slow.length >= early.length && slow.length > 0) {
      const need = UROJO_CHALK[last(slow)?.need ?? 0] ?? 'next thing';
      return `The broth closed over while you hunted for the ${need}; find the next saucer with your eyes while the last one is still splashing.`;
    }
    const short = last(early)?.short ?? 1;
    return `You served ${short} thing${short === 1 ? '' : 's'} short of the call; the bowl leaves when the slate is empty, not when your nerve is.`;
  }

  onDir(dir: Dir) {
    if (this.phase !== 'build') return;
    const n = UROJO_ITEMS.length + 1; // the ring, plus SERVE
    if (dir === 'left' || dir === 'up') this.cur = (this.cur + n - 1) % n;
    if (dir === 'right' || dir === 'down') this.cur = (this.cur + 1) % n;
  }

  /** What Space does after a served bowl: the next customer, or the end of the line. */
  private onward(): string {
    const more = this.hard ? this.round + 1 < UROJO_HARD.length : this.round + 1 < UROJO_ROUNDS.length;
    return more ? 'Space for the next bowl.' : 'That was the last bowl; Space, and the line is fed.';
  }

  /** Zuberi's read of the finished bowl. Every verdict is a passing grade.
   * Called once per served bowl, so it also tallies the story ending. */
  private verdict(): string {
    const [mango = 0, , bhajia = 0, , crunch = 0, coco = 0, chili = 0] = this.counts;
    const everything = this.counts.every((c) => c > 0);
    const want = UROJO_ROUNDS[this.round]?.want;
    const most = Math.max(...this.counts);
    if (most >= 5 && most * 2 > this.total()) {
      // A ladle that never left one saucer: still served, still funny.
      this.oneNote++;
      const name = UROJO_CHALK[this.counts.indexOf(most)] ?? 'mango';
      return `Zuberi peers in. "That is ${most} ${name} and a rumor of broth, mgeni. A bowl, not a harvest." He serves it anyway, and the customer chews for a long, thoughtful time.`;
    }
    const [, potato = 0, , egg = 0] = this.counts;
    const asked =
      want === 'brave'
        ? chili + mango >= 3 && chili > 0
        : want === 'filling'
          ? egg > 0 && potato > 0 && chili < 2
          : crunch + bhajia >= 3 && chili < 2;
    if (asked && !everything) this.answered++;
    if (everything) {
      return 'Zuberi tastes the broth. "Ah, the tourist ratio. One of everything, all politely introduced. Also valid. Nobody leaves this cart wrong."';
    }
    if (want === 'filling') {
      if (egg > 0 && potato > 0 && chili < 2)
        return 'The boy checks the bowl the way his father checks a net: egg, yes; potato, yes; fire, not much. He carries it down the steps with both hands. Zuberi: "A bowl for a night at sea."';
      if (chili >= 2) return 'The boy sniffs the bowl and his eyes water. "Baba will like it," he decides, bravely. Zuberi laughs and adds a spoon of coconut to make peace.';
      return 'The boy looks for the egg and does not find it, and takes it anyway; his father, Zuberi says, eats whatever comes up the steps. "Next time, the egg."';
    }
    if (want === 'brave') {
      if (chili + mango >= 3) return 'Hamisi drinks, coughs once, and salutes the pot. Zuberi nods: "Sour AND brave. That bowl argues back. He needed that."';
      if (coco >= 2) return 'Zuberi grins. "He asked for brave and you gave him a lullaby. Look at him. He is not complaining. Diplomacy is also a spice."';
      return 'Zuberi tilts the bowl, reading it. "Mild, sturdy, honest. Not the bowl he ordered; possibly the bowl he meant. Sawa. It serves."';
    }
    if (chili >= 2) return 'Bi Mwana takes one spoonful and fans herself with an essay. Zuberi beams: "Gentle was requested. Character was delivered. Also valid."';
    if (crunch + bhajia >= 3) return 'The teacher listens to her own bowl crunch and nods like a satisfied examiner. Zuberi: "Extra crunch, honored in full. Top marks."';
    return 'Zuberi shrugs happily. "A quiet bowl for a loud evening of essays. Not what she said; perhaps what she needed. The corner forgives."';
  }

  onAction() {
    if (this.phase === 'build') {
      const hr = this.hardRound();
      if (this.cur === UROJO_ITEMS.length) {
        if (hr && this.seqPos < hr.seq.length) {
          // The rush does not accept air: serving mid-call is a slip.
          const short = hr.seq.length - this.seqPos;
          this.recordSlip({ type: 'early', short });
          if (this.phase === 'build') {
            this.hint =
              `Zuberi's hand closes over the rim. "${short} thing${short === 1 ? ' is' : 's are'} still called and you hand me air? ` +
              `The slate first, mgeni. ${this.slipsLeft()}"`;
          }
          return;
        }
        if (!hr && this.total() < 3) {
          this.audio.blip();
          this.nudgeT = this.scene.time;
          // The gentle telling's one shortfall still teaches: the coach line
          // names what was actually aboard when the bowl came up short.
          const aboard = UROJO_CHALK.filter((_, i) => (this.counts[i] ?? 0) > 0);
          tip(
            UROJO_FLAG,
            aboard.length === 0
              ? 'You offered Zuberi bare broth; broth is a floor, not a meal. Put three things in the bowl before you reach for the slate.'
              : `You went for the slate with only the ${aboard.join(' and the ')} aboard; a bowl wants three things in it before it counts as an answer.`,
          );
          this.hint = 'Zuberi covers the bowl with one hand. "That is not urojo yet, that is a puddle with promise. Two or three more things, mgeni."';
          return;
        }
        this.audio.chime();
        this.hint = `${hr ? hr.done : this.verdict()} ${this.onward()}`;
        this.phase = 'served';
        this.limeT = this.scene.time;
        this.limeDropped = false;
        return;
      }
      const item = UROJO_ITEMS[this.cur];
      if (!item) return;
      if (!hr) {
        if (this.cover.on) {
          if (this.cover.heldFor < COVER_PATIENCE) {
            this.cover.start(COVER_HOLD);
            return;
          }
          this.cover.release();
        }
        if (this.scene.time - this.lastAddT < ADD_GAP) {
          // A ladle on the last one's heels: Zuberi stops the hand, gently.
          this.cover.start(COVER_HOLD);
          this.audio.blip();
          this.nudgeT = this.scene.time;
          this.hint = 'Zuberi\'s hand settles on yours. "One thing at a time, mgeni. Let it land, let it drink, then the next."';
          return;
        }
        this.lastAddT = this.scene.time;
        this.sameRun = this.cur === this.lastAdd ? this.sameRun + 1 : 1;
        this.lastAdd = this.cur;
        if (this.sameRun >= 3) {
          // Zuberi's palm over the bowl: one more of those can wait a breath.
          this.sameRun = 0;
          this.lastAdd = -1;
          this.cover.start(COVER_HOLD);
          this.audio.blip();
          this.nudgeT = this.scene.time;
          this.hint = `Zuberi covers the bowl with his palm. "Three ${UROJO_CHALK[this.cur]} in a row, mgeni? Look at the other saucers first; they came all this way."`;
          return;
        }
      }
      if (hr) {
        if (this.seqPos >= hr.seq.length) {
          // The call is complete; the only thing left to add is the handing over.
          this.audio.blip();
          this.nudgeT = this.scene.time;
          this.hint = 'Zuberi angles the bowl away. "The call is complete, mgeni. Nothing more goes in. SERVE, while it steams."';
          return;
        }
        const need = hr.seq[this.seqPos] ?? 0;
        if (this.cur !== need) {
          // Zuberi's ladle bars the saucer before the wrong thing can land.
          this.recordSlip({ type: 'order', got: this.cur, need });
          if (this.phase === 'build') {
            this.addT = hr.window;
            this.hint =
              `Zuberi's ladle bars the saucer. "Not the ${UROJO_CHALK[this.cur]}. The call says ${UROJO_CHALK[need]}. ` +
              `The order is the recipe, mgeni. ${this.slipsLeft()}"`;
          }
          return;
        }
        this.seqPos++;
        this.addT = this.seqPos >= hr.seq.length ? Infinity : hr.window;
      }
      this.counts[this.cur] = (this.counts[this.cur] ?? 0) + 1;
      this.dropFloat(this.cur);
      this.splashT = 0.6;
      this.audio.slosh();
      this.hint = hr && this.seqPos >= hr.seq.length ? `${item.splash} The call is complete; SERVE while it steams.` : item.splash;
      if (!hr && this.total() >= 10) {
        this.audio.chime();
        this.hint = `The bowl declines further cargo. ${this.verdict()} ${this.onward()}`;
        this.phase = 'served';
        this.limeT = this.scene.time;
        this.limeDropped = false;
      }
    } else if (this.phase === 'served') {
      this.round++;
      const next = this.hard ? UROJO_HARD[this.round] : UROJO_ROUNDS[this.round];
      if (next) {
        this.startRound();
        this.phase = 'build';
        this.hint = `A clean bowl lands in your hands. ${next.call}`;
      } else {
        this.phase = 'done';
        // A rush survived with slips still coaches: the next how-to hands the
        // dominant miss back, so a pass with a wobble is re-armed too. The card forgives two slips, so the win (and the star) stands.
        if (this.hard && this.slips > 0) tip(UROJO_FLAG, this.coachLine());
        this.audio.served('clink');
        this.scene.flash('#ffe9b8', 0.3);
        this.scene.burst(BOWL_X, BOWL_Y - 30, { n: calm() ? 6 : 14, color: '#f2d98a', speed: 90, grav: 140, size: 3, life: 0.8 });
        this.fedLine();
        this.hint =
          !this.hard && this.answered === UROJO_ROUNDS.length
            ? 'The line is fed, every bowl the bowl they asked for. Zuberi chalks your name on the slate under his own. Press Space to come out.'
            : !this.hard && this.oneNote > 0
              ? 'The line is fed, one way or another. Zuberi reclaims the ladle and, gently, the saucers. Press Space to come out.'
              : 'The line is fed. Zuberi reclaims the ladle with the tenderness of a man taking back a sleeping child. Press Space to come out.';
      }
    } else {
      this.root.hidden = true;
      const done = this.onDone;
      this.onDone = null;
      done?.();
    }
  }

  /**
   * The corner, fed, shown: the bowl in the middle, the three who ordered
   * it cheering at the cart's edge, and, when every bowl was the bowl they
   * asked for, Zuberi's slate with your name chalked under his.
   */
  private fedLine() {
    const sc = this.scene;
    // Handed across to the three who ordered it, not floated over its own pot.
    platePop(sc, { name: 'urojo', dish: paintUrojo, plate: false, from: [BOWL_X, BOWL_Y], to: [452, 178], size: 0.92, hands: '#7a4a2c', petals: PETALS.zanzibar, onWrite: () => this.audio.pen() });
    crowd(sc, { x0: 452, x1: 612, y: 236, n: 3, height: 58, delay: 0.25, inks: ['#6a3326', '#28474c', '#73582a'] }); // their kanzu and kanga, against the dusk
    if (!this.hard && this.answered === UROJO_ROUNDS.length) {
      popIn(sc, { draw: paintSlate('Zuberi', RUN.who ?? 'and you'), x: 540, y: 112, at: 0.9, size: 0.78 });
    }
  }

  // ------------------------------------------------------------ painted cart

  /** Launches a topping from its saucer into the broth on a little arc. */
  private dropFloat(kind: number) {
    const i = this.floats.length;
    let fx = BOWL_X + (((i * 53) % 120) - 60) * 0.95;
    let fy = BOWL_Y + (((i * 37) % 36) - 18) * 0.85;
    const nx = (fx - BOWL_X) / 76;
    const ny = (fy - BOWL_Y) / 24;
    const d = Math.hypot(nx, ny);
    if (d > 1) {
      fx = BOWL_X + (fx - BOWL_X) / d;
      fy = BOWL_Y + (fy - BOWL_Y) / d;
    }
    this.floats.push({
      kind,
      sx: slotX(kind),
      sy: SLOT_Y - 12,
      fx,
      fy,
      born: this.scene.time,
      landed: false,
      spin: (Math.random() - 0.5) * 2.4,
      phase: Math.random() * 6.28,
    });
  }

  private paint(g: CanvasRenderingContext2D) {
    const t = this.scene.time;
    g.drawImage(urojoBackdrop(), 0, 0);

    // The lamp string breathes a little.
    for (let i = 0; i < 8; i++) {
      const x = 40 + i * 80;
      const u = x / 640;
      const y = (1 - u) * (1 - u) * 118 + 2 * (1 - u) * u * 152 + u * u * 108;
      blit(g, warmGlow(), x - 14, y - 10, 28, 28, 0.22 + wobble(t, 5, i * 1.7) * 0.06);
    }

    this.paintZuberi(g, t);
    this.paintBowl(g, t);
    this.paintRings(g, t);
    this.paintLime(g, t);
    this.paintSlots(g, t);
    this.paintOrder(g);
    this.paintTag(g);
  }

  private paintZuberi(g: CanvasRenderingContext2D, t: number) {
    // Zuberi keeps the vat company, stirring in no hurry at all.
    const x = 182;
    const y = 156;
    const sway = wobble(t, 1.4) * 1.2;
    rr(g, x - 15 + sway * 0.4, y, 30, 80, 9, '#c98a2e');
    rect(g, x - 15 + sway * 0.4, y + 26, 30, 6, '#f2e6d0');
    rr(g, x - 12 + sway * 0.4, y + 44, 24, 36, 4, '#e8dcc4');
    dot(g, x + sway, y - 10, 9.5, '#6b4a32');
    oval(g, x + sway, y - 18, 9, 4.5, '#e8dcc4');
    dot(g, x - 3 + sway, y - 10, 1.1, '#1c1410');
    dot(g, x + 3.5 + sway, y - 10, 1.1, '#1c1410');
    const stir = this.phase === 'done' ? 0.2 : Math.sin(t * 1.4) * 0.5;
    g.strokeStyle = '#c98a2e';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - 13, y + 12);
    g.quadraticCurveTo(x - 34, y + 10, x - 48 + stir * 12, y - 4 + Math.abs(stir) * 5);
    g.stroke();
    dot(g, x - 48 + stir * 12, y - 4 + Math.abs(stir) * 5, 3.4, '#6b4a32');
  }

  private paintBowl(g: CanvasRenderingContext2D, t: number) {
    const bx = BOWL_X;
    const by = BOWL_Y + this.bowlOff + (this.nudgeT > 0 && t - this.nudgeT < 0.4 ? 0 : 0);
    let nx = 0;
    if (this.nudgeT > 0 && t - this.nudgeT < 0.45) {
      const q = (t - this.nudgeT) / 0.45;
      nx = Math.sin(q * Math.PI * 4) * 4 * (1 - q);
    }
    blit(g, shadowSprite(), bx - 118 + nx, by + 16, 236, 62, 0.55);
    oval(g, bx + nx, by + 8, 100, 42, '#ddceac');
    g.strokeStyle = '#c1512f';
    g.lineWidth = 7;
    g.globalAlpha = 0.75;
    g.beginPath();
    g.ellipse(bx + nx, by + 10, 88, 34, 0, 0.45, Math.PI - 0.45);
    g.stroke();
    g.globalAlpha = 1;
    oval(g, bx + nx, by, 108, 40, '#e8dcc4');
    oval(g, bx + nx, by, 97, 34, '#cbb98f');

    // The broth: gold, simmering, never quite still.
    const sx = 1 + wobble(t, 1.6) * 0.012;
    const sy = 1 + wobble(t, 2.3, 1) * 0.025;
    g.drawImage(brothDisc(), bx + nx - 88 * sx, by + 2 - 30 * sy, 176 * sx, 60 * sy);
    g.globalAlpha = 0.1;
    oval(g, bx + nx - 24 + wobble(t, 0.9) * 7, by - 2, 34, 8, '#fff4d8');
    oval(g, bx + nx + 30 + wobble(t, 1.3, 2) * 5, by + 9, 21, 5.5, '#fff4d8');
    g.globalAlpha = 1;
    g.globalAlpha = 0.3;
    for (let i = 0; i < 5; i++) {
      const a = t * 0.3 + i * 1.26;
      dot(g, bx + nx + Math.cos(a) * (30 + i * 8), by + 2 + Math.sin(a) * (10 + i * 2.4), 2, '#b5741e');
    }
    g.globalAlpha = 1;
    if (t - this.mangoT < 0.6) {
      blit(g, goldGlow(), bx - 70, by - 26, 140, 52, 0.4 * (1 - (t - this.mangoT) / 0.6));
    }

    // Cargo, drawn back-to-front so the bowl stacks honestly.
    const order = this.floats.map((_, i) => i).sort((a, b) => (this.floats[a]?.fy ?? 0) - (this.floats[b]?.fy ?? 0));
    for (const i of order) {
      const f = this.floats[i];
      if (f) this.paintFloat(g, f, t, nx);
    }
    if (this.phase !== 'build' && this.limeT > 0 && t - this.limeT > 1.2) {
      // The squeezed wedge retires to the rim, garnish emeritus.
      oval(g, bx + 84, by - 8, 10, 5, '#d9e8a0', -0.4);
      g.strokeStyle = '#4d7440';
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(bx + 84, by - 10, 10, 5, -0.4, Math.PI * 1.05, Math.PI * 1.95);
      g.stroke();
    }
  }

  private paintFloat(g: CanvasRenderingContext2D, f: Float, t: number, nx: number) {
    const fl = 0.5;
    const age = t - f.born;
    let x = f.fx + nx;
    let y = f.fy;
    let rot = f.spin;
    if (age < fl) {
      const p = age / fl;
      x = lerp(f.sx, f.fx, p);
      y = lerp(f.sy, f.fy, p) - Math.sin(Math.PI * p) * 88;
      rot = p * f.spin * 4;
    } else {
      if (!f.landed) {
        f.landed = true;
        this.rings.push({ x: f.fx, y: f.fy, t0: t });
        const heavy = !calm();
        if ((f.kind === 1 || f.kind === 2) && heavy) this.scene.thump(2.5, 0.02);
        const n = f.kind === 3 ? 3 : heavy ? 9 : 4;
        this.scene.burst(f.fx, f.fy - 2, { n, color: '#e3b74a', speed: f.kind === 2 ? 130 : 80, grav: 320, size: 2.6, life: 0.5 });
        if (f.kind === 0) this.mangoT = t;
      }
      y += wobble(t * 1.5, 1, f.phase) * 1.8;
      rot = f.spin * 0.3 + wobble(t, 0.7, f.phase) * 0.1;
      if (f.kind === 1) {
        // The potato takes a full breath underwater before it agrees to float.
        const q = age - fl;
        y += q < 0.12 ? (q / 0.12) * 12 : 12 * (1 - easeOutElastic(Math.min(1, (q - 0.12) / 0.8)));
      }
    }
    const k = f.kind;
    if (k === 5 || k === 6) {
      this.paintSwirl(g, f, t, x, y, k === 5 ? '#e6e2d0' : '#c1512f', age, fl);
      return;
    }
    if (k === 0) {
      oval(g, x, y, 9, 4.5, '#d9a83c', rot);
      oval(g, x - Math.cos(rot) * 2, y - 3, 7.5, 1.8, '#8a9a44', rot);
    } else if (k === 1) {
      oval(g, x, y, 9, 6.5, '#e8d6a8', rot);
      oval(g, x, y + 2.4, 7, 3, '#c9b280', rot);
    } else if (k === 2) {
      dot(g, x - 3, y, 6, '#b06a2e');
      dot(g, x + 4, y - 2, 5, '#a05f28');
      dot(g, x - 4, y - 2.5, 1.1, '#5c3316');
      dot(g, x + 3, y + 1.5, 1.1, '#5c3316');
      dot(g, x + 6, y - 4, 1.1, '#5c3316');
    } else if (k === 3) {
      oval(g, x, y, 8.5, 6, '#f2ead8', rot * 0.3);
      dot(g, x, y - 0.8, 3.6, '#e0b33e');
    } else if (k === 4) {
      oval(g, x - 6, y - 2, 6.5, 2.6, '#d8c48a', rot + 0.5);
      oval(g, x + 5, y - 3.5, 6.5, 2.6, '#cdb578', rot - 0.4);
      oval(g, x, y + 2.5, 6.5, 2.6, '#d8c48a', rot + 1.2);
    }
  }

  /** Chutney does not land; it arrives, spiraling out into a tinted ribbon. */
  private paintSwirl(g: CanvasRenderingContext2D, f: Float, t: number, x: number, y: number, color: string, age: number, fl: number) {
    if (age < fl) {
      dot(g, x, y, 5.5, color);
      return;
    }
    const k = easeOutCubic(Math.min(1, (age - fl) / 1.2));
    g.globalAlpha = 0.16 * k;
    oval(g, x, y, 26 * k, 10 * k, color);
    g.globalAlpha = 0.45;
    g.strokeStyle = color;
    g.lineWidth = 4.5;
    g.lineCap = 'round';
    g.beginPath();
    const steps = Math.max(2, Math.floor(30 * k));
    const base = t * 0.35 + f.phase;
    for (let i = 0; i <= steps; i++) {
      const th = base + (i / 30) * 2.2 * 2 * Math.PI;
      const r = 3 + (i / 30) * 24;
      const px = x + Math.cos(th) * r;
      const py = y + Math.sin(th) * r * 0.4;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  private paintRings(g: CanvasRenderingContext2D, t: number) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (!r) continue;
      const q = (t - r.t0) / 0.55;
      if (q >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      g.globalAlpha = 0.45 * (1 - q);
      g.strokeStyle = '#f4e2a8';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(r.x, r.y, 6 + q * 26, (6 + q * 26) * 0.38, 0, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  private paintLime(g: CanvasRenderingContext2D, t: number) {
    if (this.limeT < 0) return;
    const la = t - this.limeT;
    if (la >= 1.4) return;
    const p = easeOutCubic(Math.min(1, la / 0.5));
    const x = lerp(490, BOWL_X, p);
    const y = lerp(96, 158, p);
    let sy = 1;
    if (la > 0.55 && la < 0.95) sy = 1 - 0.42 * Math.sin((Math.PI * (la - 0.55)) / 0.4);
    if (la > 0.6 && !this.limeDropped) {
      this.limeDropped = true;
      this.scene.burst(BOWL_X, 172, { n: calm() ? 5 : 13, color: '#e9f2c0', speed: 55, grav: 460, size: 2, life: 0.5 });
      this.scene.flash('#fff3c4', 0.2);
      this.rings.push({ x: BOWL_X, y: BOWL_Y, t0: t + 0.12 });
    }
    g.globalAlpha = la > 1.1 ? 1 - (la - 1.1) / 0.3 : 1;
    squashed(g, x, y, 1, sy, (gg) => {
      oval(gg, x + 2, y - 10, 10, 7.5, '#6b4a32');
      oval(gg, x, y + 3, 12, 7, '#d9e8a0');
      gg.strokeStyle = '#4d7440';
      gg.lineWidth = 3;
      gg.beginPath();
      gg.ellipse(x, y + 1, 12, 7, 0, Math.PI * 1.02, Math.PI * 1.98);
      gg.stroke();
      gg.strokeStyle = 'rgba(120,140,60,0.6)';
      gg.lineWidth = 1;
      for (const a of [-0.5, 0, 0.5]) {
        gg.beginPath();
        gg.moveTo(x, y - 1);
        gg.lineTo(x + Math.sin(a) * 9, y + 8);
        gg.stroke();
      }
    });
    g.globalAlpha = 1;
  }

  private paintSlots(g: CanvasRenderingContext2D, t: number) {
    g.textAlign = 'center';
    for (let i = 0; i <= UROJO_ITEMS.length; i++) {
      const x = slotX(i);
      const sel = this.phase === 'build' && this.cur === i;
      const bob = sel ? wobble(t, 3.2) * 2.2 - 2 : 0;
      const y = SLOT_Y + bob;
      if (sel) blit(g, warmGlow(), x - 36, y - 24, 72, 48, 0.7);
      if (i === UROJO_ITEMS.length) {
        // Zuberi's slate, not a button. It hangs off the cart on two nails and
        // says the word in chalk, in his hand, the way the price does.
        blit(g, shadowSprite(), x - 32, y + 8, 64, 18, 0.4);
        rr(g, x - 32, y - 18, 64, 34, 3, '#5c4030');
        rr(g, x - 28, y - 14, 56, 26, 2, sel ? '#3f4a42' : '#2f3a34');
        if (sel) {
          g.strokeStyle = 'rgba(247,237,214,0.5)';
          g.lineWidth = 1;
          g.beginPath();
          g.roundRect(x - 25, y - 11, 50, 20, 2);
          g.stroke();
        }
        dot(g, x - 26, y - 16, 1.6, '#8a7a5c');
        dot(g, x + 26, y - 16, 1.6, '#8a7a5c');
        g.fillStyle = sel ? '#fdf6e2' : 'rgba(240,232,212,0.72)';
        g.font = `italic ${sel ? 700 : 600} 15px Literata, Georgia, serif`;
        g.fillText('serve', x, y + 4);
        g.fillStyle = sel ? 'rgba(253,246,226,0.8)' : 'rgba(240,232,212,0.5)';
        g.font = 'italic 8.5px Literata, Georgia, serif';
        g.fillText('hand it over', x, 330);
        continue;
      }
      blit(g, shadowSprite(), x - 28, y + 4, 56, 20, 0.4);
      oval(g, x, y + 6, 27, 8.5, '#a97c50');
      oval(g, x, y + 5, 23, 6.5, '#c99a66');
      this.paintIcon(g, i, x, y - 4);
      if (sel) {
        g.strokeStyle = '#c1512f';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(x, y + 2, 31, 15, 0, 0, Math.PI * 2);
        g.stroke();
      }
      const n = this.counts[i] ?? 0;
      if (n > 0) {
        dot(g, x + 24, y - 13, 7.5, '#c1512f');
        g.fillStyle = '#f7edd6';
        g.font = '700 10px Literata, Georgia, serif';
        g.fillText(String(n), x + 24, y - 9.5);
      }
      const short = ['Mango sour', 'Potato', 'Bhajia', 'Boiled egg', 'Cassava', 'Coconut', 'Chili'][i] ?? '';
      g.fillStyle = sel ? '#f7edd6' : 'rgba(242,230,208,0.72)';
      g.font = `${sel ? 600 : 500} 9px Literata, Georgia, serif`;
      g.fillText(short, x, 330);
    }
  }

  private paintIcon(g: CanvasRenderingContext2D, i: number, x: number, y: number) {
    if (i === 0) {
      oval(g, x - 4, y, 9, 4.5, '#d9a83c', -0.4);
      oval(g, x + 5, y - 2, 9, 4.5, '#d9a83c', 0.3);
      oval(g, x + 5, y - 5, 7.5, 1.6, '#8a9a44', 0.3);
    } else if (i === 1) {
      dot(g, x - 5, y + 1, 6, '#e8d6a8');
      dot(g, x + 5, y - 1, 6.5, '#e0cb98');
      dot(g, x + 1, y + 4, 5, '#e8d6a8');
    } else if (i === 2) {
      dot(g, x - 5, y, 5.5, '#b06a2e');
      dot(g, x + 4, y - 2, 5, '#a05f28');
      dot(g, x + 1, y + 4, 4.5, '#b06a2e');
      dot(g, x - 5, y - 2, 1, '#5c3316');
      dot(g, x + 4, y + 1, 1, '#5c3316');
    } else if (i === 3) {
      oval(g, x, y, 8.5, 6.5, '#f2ead8');
      dot(g, x, y - 0.8, 3.6, '#e0b33e');
    } else if (i === 4) {
      oval(g, x - 5, y - 1, 7, 2.6, '#d8c48a', 0.5);
      oval(g, x + 5, y - 2, 7, 2.6, '#cdb578', -0.4);
      oval(g, x, y + 3, 7, 2.6, '#d8c48a', 1.1);
    } else {
      const c = i === 5 ? '#e6e2d0' : '#c1512f';
      oval(g, x, y + 3, 9, 4.5, '#8a5c38');
      dot(g, x, y - 1, 5.5, c);
      dot(g, x - 2, y - 4, 2.5, c);
    }
  }

  /**
   * What the customer actually asked for, chalked on the cart. This is the
   * only decision the game asks you to make, and it lived entirely in the
   * caption: a critic playing cold could not find it in the picture at all.
   */
  private paintOrder(g: CanvasRenderingContext2D) {
    if (this.phase !== 'build') return;
    if (this.hard) {
      this.paintCall(g);
      return;
    }
    const want = UROJO_ROUNDS[this.round]?.want;
    if (!want) return;
    const asked = want === 'brave' ? 'brave' : 'crunchy';
    g.save();
    g.translate(464, 14);
    g.rotate(0.02);
    // A little slate hung on the cart, in Zuberi's chalk.
    rr(g, 0, 0, 164, 46, 4, 'rgba(38,32,28,0.9)');
    g.strokeStyle = 'rgba(226,214,188,0.5)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect(2, 2, 160, 42, 3);
    g.stroke();
    g.fillStyle = 'rgba(238,230,212,0.72)';
    g.font = 'italic 11px Literata, Georgia, serif';
    g.textAlign = 'left';
    g.fillText('he asked for it', 12, 18);
    g.fillStyle = '#f6ecd6';
    g.font = '600 17px Fraunces, Georgia, serif';
    g.fillText(asked, 12, 36);
    g.restore();
  }

  /**
   * The hard telling's slate: the whole call in chalk, in order, done items
   * dimmed and the next one bright. The pressure is the clock and your hands,
   * not your memory; Zuberi repeats an order for anyone who asks.
   */
  private paintCall(g: CanvasRenderingContext2D) {
    const hr = this.hardRound();
    if (!hr) return;
    g.save();
    g.translate(452, 10);
    g.rotate(0.02);
    rr(g, 0, 0, 178, 62, 4, 'rgba(38,32,28,0.9)');
    g.strokeStyle = 'rgba(226,214,188,0.5)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect(2, 2, 174, 58, 3);
    g.stroke();
    g.fillStyle = 'rgba(238,230,212,0.72)';
    g.font = 'italic 10px Literata, Georgia, serif';
    g.textAlign = 'left';
    g.fillText('the call, in order', 10, 15);
    // Three chalk marks of patience, rubbed out one slip at a time.
    for (let i = 0; i < RUSH_SLIPS; i++) {
      const spent = i < this.slips;
      g.strokeStyle = spent ? 'rgba(226,120,90,0.85)' : 'rgba(238,230,212,0.4)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(150 + i * 9, 11, 3, 0, Math.PI * 2);
      g.stroke();
      if (spent) {
        g.beginPath();
        g.moveTo(147 + i * 9, 8);
        g.lineTo(153 + i * 9, 14);
        g.stroke();
      }
    }
    hr.seq.forEach((k, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 10 + col * 56;
      const y = 32 + row * 16;
      const isNext = i === this.seqPos;
      g.fillStyle = i < this.seqPos ? 'rgba(238,230,212,0.32)' : isNext ? '#f6ecd6' : 'rgba(238,230,212,0.66)';
      g.font = `${isNext ? '700' : '500'} 11px Literata, Georgia, serif`;
      g.fillText(`${i < this.seqPos ? '' : isNext ? '▸ ' : ''}${UROJO_CHALK[k] ?? '?'}`, x, y);
      if (i < this.seqPos) {
        g.strokeStyle = 'rgba(238,230,212,0.3)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x - 1, y - 3.5);
        g.lineTo(x + g.measureText(UROJO_CHALK[k] ?? '?').width + 1, y - 3.5);
        g.stroke();
      }
    });
    g.restore();
  }

  private paintTag(g: CanvasRenderingContext2D) {
    const bowls = this.hard ? UROJO_HARD.length : UROJO_ROUNDS.length;
    const label =
      this.phase === 'done'
        ? 'the corner, fed'
        : this.phase === 'lost'
          ? 'the rush moves on'
          : `bowl ${Math.min(this.round + 1, bowls)} of ${bowls}`;
    g.save();
    g.translate(12, 12);
    g.rotate(-0.03);
    rr(g, 0, 0, 132, 24, 4, 'rgba(242,230,208,0.92)');
    g.strokeStyle = 'rgba(43,33,24,0.4)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(0, 0, 132, 24, 4);
    g.stroke();
    g.fillStyle = '#2b2118';
    g.font = '600 11px Literata, Georgia, serif';
    g.textAlign = 'left';
    g.fillText(label, 10, 16);
    g.restore();
  }
}
