import type { Dir } from '../../engine/input';
import type { AudioBus } from '../../engine/audio';
import { Scene, mountScene, wobble, easeOutBack, squashed, calm } from './scene';
import { freshRun } from './run';
import { Rng, dot, oval, rr, vgrad, surface, glowSpot } from '../../art/pix';

/**
 * Karaoke night on the crossing: your turn at the mic.
 *
 * The song plays itself on the vallam's kind of beat: a gold ball hops along
 * the lyric on a 1974 laser-disc screen, one word a beat, and Space as it
 * lands on a word sings that word. The song never waits and never stops for
 * a missed word; the crew simply hums it for you. On the chorus they join
 * in, one at a time: Ben first, then the bosun with his trident, then Olena,
 * then Joseph. Whatever you do, the machine says 74, and the mess erupts.
 */

const SING_FLAG = 'c3.sing.start';

/** Seconds from one word to the next, and from one line to the next. */
const BEAT = 0.62;
const LINE_GAP = 0.9;
/** A press this close to a word's beat (either side) sings it. */
const WINDOW = 0.2;
/** A press between words spends your breath: the next word inside this is not sung. */
const BREATH = 0.3;
/** Seconds of the screen's countdown before the first word. */
const LEAD_IN = 1.6;

const LYRIC: string[][] = [
  ['Far', 'from', 'home,', 'the', 'sea', 'is', 'wide,'],
  ['Ben', 'is', 'cooking,', 'come', 'inside,'],
  ['Sing', 'it', 'loud', 'and', 'sing', 'it', 'wrong,'],
  ['the', 'whole', 'ship', 'knows', 'this', 'song!'],
];
/** The chorus starts at this line; from here the crew joins in. */
const CHORUS = 2;

type Word = { text: string; line: number; at: number; sung: boolean; hummed: boolean };

/** Every word with its beat time, laid out once. */
function wordsOf(): { words: Word[]; end: number } {
  const words: Word[] = [];
  let t = LEAD_IN;
  LYRIC.forEach((line, li) => {
    for (const text of line) {
      words.push({ text, line: li, at: t, sung: false, hummed: false });
      t += BEAT;
    }
    t += LINE_GAP - BEAT;
  });
  return { words, end: t + 0.6 };
}

/** The crew, by who joins first on the chorus. */
const CREW = [
  { name: 'Ben', x: 128, cloth: '#b8443a', skin: '#a8754a', hair: '#2b2118' },
  { name: 'the bosun', x: 232, cloth: '#2e4a6a', skin: '#c08a5c', hair: '#5a4a3a', trident: true },
  { name: 'Olena', x: 408, cloth: '#e0c48a', skin: '#e8c4a0', hair: '#c9a35f' },
  { name: 'Joseph', x: 512, cloth: '#5d8a4a', skin: '#7a4f30', hair: '#1b1410' },
] as const;

const SING_LEGEND = [{ keys: ['space'], does: 'sing the word as the ball lands on it' }] as const;

let tvCache: HTMLCanvasElement | null = null;
/** The mess at night and the karaoke set: wood, a lamp, the big TV. */
function messBg(): HTMLCanvasElement {
  if (tvCache) return tvCache;
  const { cv, g } = surface(640, 340);
  vgrad(g, 0, 0, 640, 340, '#2e2420', '#1a1412');
  glowSpot(g, 320, 30, 260, '#ffd98a', 0.18);
  // The long bolted table along the bottom, and the karaoke cabinet.
  rr(g, 0, 300, 640, 40, 0, '#4a3324');
  rr(g, 0, 300, 640, 4, 0, 'rgba(255,230,190,0.2)');
  rr(g, 170, 18, 300, 182, 14, '#3a3634'); // the TV's wooden-cased bezel
  rr(g, 176, 24, 288, 170, 10, '#1d1b1a');
  rr(g, 290, 200, 60, 16, 4, '#2a2624');
  const rng = new Rng(74);
  for (let i = 0; i < 30; i++) dot(g, rng.next() * 640, 220 + rng.next() * 70, 0.8, 'rgba(255,230,190,0.08)');
  tvCache = cv;
  return cv;
}

export class SingPanel {
  /** 'done' is the won payoff and only that; see GamePanel.phase. */
  phase: 'sing' | 'score' | 'done' = 'sing';
  private t = 0;
  private words: Word[] = [];
  private end = 0;
  private sung = 0;
  private early = 0;
  private breathUntil = 0;
  private hint = '';
  private onDone: (() => void) | null = null;

  private scene: Scene | null = null;
  private setHint: ((h: string) => void) | null = null;
  private joinT = [-1, -1, -1, -1];
  private scoreT = 0;

  constructor(
    private root: HTMLElement,
    private audio: AudioBus,
  ) {}

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(onDone: () => void) {
    this.onDone = onDone;
    freshRun(SING_FLAG);
    const w = wordsOf();
    this.words = w.words;
    this.end = w.end;
    this.t = 0;
    this.sung = 0;
    this.early = 0;
    this.breathUntil = 0;
    this.phase = 'sing';
    this.joinT = [-1, -1, -1, -1];
    this.scoreT = 0;
    this.hint = 'Ben hands you the microphone like a ladle. Space as the gold ball lands on each word.';
    this.root.hidden = false;
    this.scene ??= new Scene();
    this.scene.restart();
    this.setHint = mountScene(this.root, 'Karaoke Night', this.scene, SING_LEGEND).setHint;
    this.setHint(this.hint);
  }

  /** The word whose beat is nearest the clock, and how far off it is. */
  private nearest(): { w: Word | null; off: number } {
    let best: Word | null = null;
    let off = Infinity;
    for (const w of this.words) {
      const d = this.t - w.at;
      if (Math.abs(d) < Math.abs(off)) {
        off = d;
        best = w;
      }
    }
    return { w: best, off };
  }

  /** Whether a word is under the ball right now, within the window. */
  get onWord(): boolean {
    const n = this.nearest();
    return !!n.w && !n.w.sung && Math.abs(n.off) <= WINDOW;
  }

  tick(dt: number) {
    if (!this.isOpen) return;
    if (this.phase === 'sing') {
      this.t += dt;
      // A word the ball has left behind unsung: the crew hums it for you.
      for (const w of this.words) {
        if (!w.sung && !w.hummed && this.t - w.at > WINDOW) w.hummed = true;
      }
      // The chorus brings the crew in, one at a time, a beat apart.
      const chorusAt = this.words.find((w) => w.line === CHORUS)?.at ?? Infinity;
      CREW.forEach((_, i) => {
        if (this.joinT[i]! < 0 && this.t >= chorusAt + i * BEAT * 1.5) {
          this.joinT[i] = this.scene?.time ?? 0;
          this.audio.weaveNote(i + 2);
          this.hint = [
            'Ben comes in on the chorus, a whole tone flat and proud of it.',
            'The bosun stands on the bench and conducts with his trident.',
            'Olena joins, and suddenly it is a real song.',
            'Joseph sings it in Malayalam, which the machine does not score.',
          ][i] as string;
        }
      });
      if (this.t >= this.end) this.toScore();
    } else if (this.phase === 'score') {
      this.scoreT += dt;
      if (this.scoreT >= 1.1 && this.hint.indexOf('74') < 0) {
        this.hint = this.verdict();
        this.phase = 'done';
        // The whole mess on its feet for the last chorus.
        this.audio.served('crowd');
        const s = this.scene;
        if (s) {
          s.flash('#ffe9b0', 0.35);
          if (!calm()) s.thump(4, 0.04);
          s.confettiSoft(320, 120, ['#ffd98a', '#e8c86a', '#c1512f', '#7fa8b5']);
        }
      }
    }
    this.scene?.frame(dt, (g) => this.paint(g));
    this.setHint?.(this.hint);
  }

  private toScore() {
    this.phase = 'score';
    this.scoreT = 0;
    this.hint = 'The screen goes blue. The machine thinks about it, loudly.';
  }

  /** The same 74, whatever happened; only the mess's reasons change. */
  private verdict(): string {
    const n = this.words.length;
    if (this.sung >= n - 2) return 'The machine says 74. The mess cheers like it said 100, and the bosun calls it a ship record. Press Space.';
    if (this.sung * 2 >= n) return 'The machine says 74. You sang most of it and the crew sang the rest; the cheer does not distinguish. Press Space.';
    if (this.early > n) return 'The machine says 74. You sang every word at once, which the bosun says is a style. The mess roars. Press Space.';
    return 'The machine says 74. The crew carried the tune and you carried the microphone, and the cheer is exactly as loud. Press Space.';
  }

  onDir(_dir: Dir) {
    // The microphone has one button, and it is your mouth.
  }

  /** On glass the whole screen is the microphone: a touch anywhere on the
   * scene sings, on the touch, as Space would. The won card answers the
   * compass, which rests the press that won. */
  onPoint(_u: number, _v: number, phase: 'down' | 'move' | 'up'): boolean {
    if (this.phase === 'done') return false;
    if (phase === 'down') this.onAction();
    return true;
  }

  onAction() {
    if (this.phase === 'done') {
      this.root.hidden = true;
      const done = this.onDone;
      this.onDone = null;
      done?.();
      return;
    }
    if (this.phase !== 'sing') return;
    const { w, off } = this.nearest();
    const breathless = this.t < this.breathUntil;
    if (w && !w.sung && Math.abs(off) <= WINDOW && !breathless) {
      w.sung = true;
      this.sung++;
      // Each word one step up the scale, so a sung line rises and falls back.
      const i = this.words.indexOf(w) - this.words.findIndex((x) => x.line === w.line);
      this.audio.weaveNote(i);
      const s = this.scene;
      if (s) s.burst(320, 150, { n: calm() ? 2 : 6, color: '#ffe08a', kind: 'spark', speed: 70, grav: 60, size: 2, life: 0.4 });
    } else {
      // Singing between the words, or over your own last one: the breath
      // goes, and the next word comes out as a croak the crew covers.
      this.early++;
      this.breathUntil = this.t + BREATH;
    }
  }

  // ---------------------------------------------------------------- painting

  private paint(g: CanvasRenderingContext2D) {
    const s = this.scene;
    if (!s) return;
    const time = s.time;
    g.drawImage(messBg(), 0, 0);
    this.paintScreen(g, time);
    this.paintCrew(g, time);
  }

  private paintScreen(g: CanvasRenderingContext2D, time: number) {
    // The laser-disc blue, scanlines and all.
    rr(g, 180, 28, 280, 162, 8, '#1f3f8a');
    g.globalAlpha = 0.12;
    for (let y = 30; y < 188; y += 3) rr(g, 180, y, 280, 1, 0, '#000');
    g.globalAlpha = 1;
    if (this.phase !== 'sing') {
      const k = Math.min(1, this.scoreT / 0.6);
      g.save();
      g.translate(320, 108);
      g.scale(easeOutBack(k), easeOutBack(k));
      g.font = "700 64px Georgia, 'Times New Roman', serif";
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#ffe08a';
      g.fillText(this.scoreT >= 1.1 ? '74' : '..', 0, 0);
      g.restore();
      return;
    }
    if (this.t < LEAD_IN) {
      g.font = "700 30px Georgia, 'Times New Roman', serif";
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#f2e6d0';
      g.fillText(String(Math.max(1, Math.ceil(LEAD_IN - this.t))), 320, 108);
    }
    // The current line and the next one, karaoke-style.
    const cur = this.words.find((w) => this.t <= w.at + BEAT * 0.5)?.line ?? LYRIC.length - 1;
    g.font = "600 19px Georgia, 'Times New Roman', serif";
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    for (const [row, li] of [[0, cur], [1, cur + 1]] as const) {
      if (li >= LYRIC.length) continue;
      const ws = this.words.filter((w) => w.line === li);
      const widths = ws.map((w) => g.measureText(w.text).width + 9);
      const total = widths.reduce((a, b) => a + b, 0);
      const y = row === 0 ? 120 : 160;
      let x = 320 - total / 2;
      const mids: number[] = [];
      ws.forEach((w, i) => {
        const done = this.t >= w.at;
        g.fillStyle = row === 1 ? 'rgba(242,230,208,0.45)' : w.sung ? '#ffd24a' : done ? '#a9c4f0' : '#f2e6d0';
        g.fillText(w.text, x, y);
        mids.push(x + (widths[i] ?? 0) / 2 - 4);
        x += widths[i] ?? 0;
      });
      if (row !== 0) continue;
      // The ball hops onto the next word due, from the one before it.
      const ni = ws.findIndex((w) => w.at >= this.t);
      if (ni < 0) continue;
      const k = Math.max(0, Math.min(1, 1 - (ws[ni]!.at - this.t) / BEAT));
      const fromX = ni > 0 ? mids[ni - 1]! : mids[0]! - 30;
      const bx = fromX + (mids[ni]! - fromX) * k;
      const by = y - 22 - Math.sin(k * Math.PI) * 20;
      dot(g, bx, by, 5, '#ffd24a');
      dot(g, bx - 1.5, by - 1.5, 1.6, '#fff6d0');
    }
    void time;
  }

  private paintCrew(g: CanvasRenderingContext2D, time: number) {
    // You, at the mic, centre stage.
    this.figure(g, 320, 300, '#c1512f', '#c69060', '#2b2118', time, 1, false);
    rr(g, 334, 244, 3, 26, 1, '#888');
    oval(g, 335, 242, 4, 5, '#555');
    CREW.forEach((c, i) => {
      const at = this.joinT[i]!;
      if (at < 0) {
        // Sitting at the table, heads only, until the chorus.
        oval(g, c.x, 296, 14, 15, c.skin);
        oval(g, c.x, 286, 13, 8, c.hair);
        return;
      }
      const k = Math.min(1, ((this.scene?.time ?? 0) - at) / 0.4);
      this.figure(g, c.x, 300 + (1 - easeOutBack(k)) * 30, c.cloth, c.skin, c.hair, time, k, (c as { trident?: boolean }).trident === true);
    });
  }

  private figure(g: CanvasRenderingContext2D, x: number, base: number, cloth: string, skin: string, hair: string, time: number, k: number, trident: boolean) {
    const sway = Math.sin(time * 4 + x) * 3 * k;
    squashed(g, x, base, 1, 0.96 + 0.04 * wobble(time, 4, x), (gg) => {
      rr(gg, x - 18 + sway * 0.3, base - 50, 36, 50, 12, cloth);
      oval(gg, x + sway, base - 62, 14, 15, skin);
      oval(gg, x + sway, base - 72, 13, 8, hair);
    });
    if (trident) {
      const wave = Math.sin(time * 5) * 0.4;
      g.save();
      g.translate(x + 22, base - 50);
      g.rotate(wave);
      rr(g, -1.5, -46, 3, 50, 1, '#c9a35f');
      for (const dx of [-7, 0, 7]) rr(g, dx - 1, -54, 2, 10, 1, '#d8b870');
      rr(g, -8, -46, 16, 2, 1, '#d8b870');
      g.restore();
    }
  }
}
