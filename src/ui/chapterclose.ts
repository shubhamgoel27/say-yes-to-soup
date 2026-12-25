import type { GameState } from '../engine/state';
import type { ChapterDef, JournalTab } from '../content/schema';
import { ROUTE } from '../content/route';
import { CHAPTERS } from '../content/world';
import { PHOTOS } from './album';
import { lastDevice } from './responsive';
import { ensureCss, fileSlug, paintAndHandOver, prefersShare } from './keepsave';
import { buzz } from './haptic';
import {
  POSTCARD_LINES,
  frontOf,
  frontsFor,
  paintBack,
  paintFront,
  paintPostcardPicture,
  postcardFlag,
  postcardFor,
  POSTCARD_WRITTEN,
  type Written,
} from './postcards';
import { stampName } from './passport';

/**
 * The chapter-close spread: when a chapter's story finishes, the journal
 * closes it the way Zoila would have, one card on dark cloth. What the road
 * put in the pockets, then her pencil pointing at the next stop. A warm
 * exhale, not a victory screen; the pull onward is her handwriting.
 *
 * The engine owns timing (it waits for the petals) and input (frozen like
 * the letter); this class only builds the spread and holds it open.
 *
 * The postcard is a detour from that card and back to it: "Write her a
 * postcard" sits under Onward, the arrows reach it, and Space on the card
 * is Onward exactly as it always was. Front, back, stamp; then the same
 * card again, Onward waiting where it was.
 */

/** Chapter 1 predates the completion table; its flag is the story's own. */
const FIRST_CHAPTER_FLAG = 'story.complete';

/**
 * The chapter a completion flag closes, if its ceremony should show here.
 * Null when there is nothing to close: an unknown flag, a chapter without a
 * next stop on Nani's route, or a completion granted from afar (the cheat
 * desk pre-sets whole chapters; only the chapter the player is standing in
 * gets its moment). The Return never appears: it has no completion flag,
 * it ends, and the ending is authored elsewhere.
 */
export function closingChapter(flag: string, mapId: string): ChapterDef | null {
  const chapter =
    flag === FIRST_CHAPTER_FLAG
      ? CHAPTERS[0]
      : CHAPTERS.find((c) => c.completion?.flag === flag);
  if (!chapter) return null;
  if (!chapter.maps.some((m) => m.id === mapId)) return null;
  const at = ROUTE.findIndex((s) => s.id === chapter.id);
  if (at < 0 || !ROUTE[at + 1]) return null;
  return chapter;
}

/** The journal's own note that a chapter's spread was put down. */
export const closeSeenMark = (flag: string) => `seen.close.${flag}`;

/**
 * The spread a journal is still owed, on this ground: a chapter whose closing
 * moment has come (its goodbye, else its completion) and whose spread was
 * never put down. The mark is written when the player puts the card down,
 * not when it unfolds, so a tab closed while it was open brings it back on
 * Continue instead of losing the postcard offer for good.
 */
export function owedClose(has: (flag: string) => boolean, mapId: string): string | null {
  const due = [
    FIRST_CHAPTER_FLAG,
    ...CHAPTERS.flatMap((c) => (c.completion ? [c.completion] : []))
      .filter((c) => has(c.closeOn ?? c.flag))
      .map((c) => c.flag),
  ];
  return due.find((f) => has(f) && !has(closeSeenMark(f)) && closingChapter(f, mapId)) ?? null;
}

const POCKETS: { tab: JournalTab; one: string; many: string }[] = [
  { tab: 'words', one: 'word', many: 'words' },
  { tab: 'dishes', one: 'dish', many: 'dishes' },
  { tab: 'people', one: 'person', many: 'people' },
  { tab: 'customs', one: 'custom', many: 'customs' },
];

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Touch-first devices read a tap hint; desktop pointers are never coarse,
 * so the keyboard wording there stays exactly as it was. */
const COARSE =
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Where the spread is: the card itself, or a step of the postcard. */
type Mode = 'close' | 'front' | 'back' | 'done';

/** How long the stamp takes to come down on the card's back, ms. */
const STAMP_MS = 340;

export class ChapterCloseUI {
  private onClose: ((forgotten: boolean) => void) | null = null;
  private chapter: ChapterDef | null = null;
  private hues: string[] = [];
  private mode: Mode = 'close';
  /** On the card: 0 is Onward, 1 the postcard. */
  private sel = 0;
  private front = 0;
  private line = 0;
  /** The stamp's fall, 0..1, while it comes down; null when still. */
  private stampK: number | null = null;
  /** The postcard alone, opened from the q'epi for a card not sent at the
   * time: no chapter card behind it, so leaving it puts it all down. */
  private solo = false;
  /** The sounds a postcard makes; main wires them to the audio bus. */
  fx: { select(): void; turn(): void; stamp(): void; shutter(): void } | null = null;
  /** A card saved as a picture; main says so. */
  onSaved: ((what: string) => void) | null = null;

  constructor(
    private root: HTMLElement,
    private state: GameState,
  ) {
    if (typeof window !== 'undefined') {
      window.addEventListener?.('keydown', (e) => {
        if (!e.repeat && this.isOpen && e.code === 'KeyD' && this.mode === 'done') {
          e.preventDefault();
          // D saves it wide; Shift+D tall, the 4:5 a phone's feed wants.
          this.savePicture(e.shiftKey);
        }
      });
    }
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** Unfold the spread for a chapter; hues are the chapter's petal colors.
   * `onClose` hears whether the spread was put down by the player (false)
   * or swept away because the journal under it changed (true). */
  open(chapter: ChapterDef, hues: string[], onClose: (forgotten: boolean) => void) {
    const at = ROUTE.findIndex((s) => s.id === chapter.id);
    if (!ROUTE[at] || !ROUTE[at + 1]) return; // closingChapter vouched; belt and braces
    this.onClose = onClose;
    this.chapter = chapter;
    this.hues = hues;
    this.solo = false;
    this.mode = 'close';
    this.sel = 0;
    this.renderCard();
    this.root.hidden = false;
  }

  /**
   * The postcard by itself, for a chapter whose card was put down without
   * one (Onward is the default, and a quick Space spent the chance): the
   * same front, back and stamp, written from the q'epi later.
   */
  openPostcard(chapter: ChapterDef, onClose: (forgotten: boolean) => void) {
    if (!POSTCARD_LINES[chapter.id] || postcardFor(this.state.flagSet(), chapter.id)) return;
    this.onClose = onClose;
    this.chapter = chapter;
    this.hues = [];
    this.solo = true;
    this.front = 0;
    this.line = 0;
    this.mode = 'front';
    this.renderFront();
    this.root.hidden = false;
  }

  /** The card written for this chapter, if one is in the q'epi already. */
  private written(): Written | null {
    return this.chapter ? postcardFor(this.state.flagSet(), this.chapter.id) : null;
  }

  /** Whether this chapter has a postcard to write at all. */
  private writable(): boolean {
    return !!this.chapter && !!POSTCARD_LINES[this.chapter.id];
  }

  private renderCard() {
    const chapter = this.chapter;
    if (!chapter) return;
    const hues = this.hues;
    const at = ROUTE.findIndex((s) => s.id === chapter.id);
    const stop = ROUTE[at];
    const next = ROUTE[at + 1];
    if (!stop || !next) return; // closingChapter vouched; belt and braces

    // The woven band, in this coast's colors.
    const stripes = hues.map((h, i) => `${h} ${i * 9}px ${(i + 1) * 9}px`).join(', ');
    const band = `repeating-linear-gradient(90deg, ${stripes})`;

    // The pockets: what this chapter actually pressed into the pages.
    const rows = POCKETS.map(({ tab, one, many }) => {
      const n = chapter.journal.filter(
        (e) => e.tab === tab && this.state.hasPage(e.id),
      ).length;
      return n > 0
        ? `<div class="cx-row"><span class="cx-n">${n}</span> ${n === 1 ? one : many}</div>`
        : '';
    }).join('');
    const herKept = chapter.journal.some(
      (e) => e.tab === 'her' && this.state.hasPage(e.id),
    );
    const her = herKept
      ? `<div class="cx-her">&#10087; a page of her, in what they remember</div>`
      : '';
    const shot = PHOTOS[at];
    const photo =
      shot && this.state.has(shot.flag)
        ? `<div class="cx-photo"><span class="cx-print"></span>${esc(shot.stamp)}</div>`
        : '';
    const pockets =
      rows || her || photo
        ? `<div class="cx-pockets">
            <div class="cx-sub">pressed into its pages:</div>
            ${rows}${her}${photo}
          </div>`
        : '';

    // Her pencil, pointing onward. Past Sicily it goes quiet; the journal
    // shows that honestly, the same words the route page uses.
    const note = next.nani
      ? `<div class="cx-nani">${esc(next.nani)}</div>`
      : `<div class="cx-nani empty">(her pencil stops here)</div>`;

    ensureCss('postcard-css', POSTCARD_CSS);
    const done = this.written();
    const post = this.writable()
      ? `<div class="cx-post${this.sel === 1 ? ' sel' : ''}" data-cx="postcard">&#9993; ${done ? 'your postcard, in the q’epi' : 'Write her a postcard'}</div>`
      : '';
    const pad = lastDevice() === 'pad';
    const hint = pad ? 'A or B' : COARSE ? 'tap anywhere' : 'Space, Enter, or Esc';
    const postHint = this.writable() ? (pad || COARSE ? '' : ' &middot; &#8595; a postcard') : '';
    this.root.innerHTML = `
      <div class="cx-card">
        <div class="cx-kicker">the journal closes a chapter</div>
        <div class="cx-name">${esc(stop.name)}</div>
        <div class="cx-band" style="background:${band}"></div>
        ${pockets}
        <div class="cx-onward">
          <div class="cx-sub">Nani&rsquo;s route runs on:</div>
          <div class="cx-next">${esc(next.name)} <span class="cx-hop">&middot; ${esc(next.hop)}</span></div>
          ${note}
        </div>
        <div class="cx-go${this.sel === 0 ? ' sel' : ''}" data-cx="onward">Onward</div>
        ${post}
        <div class="cx-hint">${hint}${postHint}</div>
      </div>`;
  }

  // ------------------------------------------------------------ the postcard

  /** The fronts on offer: any print kept here first, then the painted three. */
  private fronts() {
    return this.chapter ? frontsFor(this.chapter.id, (id) => this.state.hasPage(id), this.state.flagSet()) : [];
  }

  private renderFront() {
    const chapter = this.chapter;
    if (!chapter) return;
    const fronts = this.fronts();
    const thumbs = fronts
      .map((f, i) => `<button type="button" class="pc-thumb${i === this.front ? ' sel' : ''}${f.kind === 'print' ? ' kept' : ''}" data-cx="front-${i}" aria-label="${esc(f.label)}"><canvas width="180" height="120"></canvas></button>`)
      .join('');
    this.root.innerHTML = `
      <div class="cx-card pc">
        <div class="cx-kicker">a postcard home</div>
        <div class="pc-step">Choose the front: <i>${esc(fronts[this.front]?.label ?? '')}</i></div>
        <canvas class="pc-big" width="600" height="400"></canvas>
        <div class="pc-thumbs">${thumbs}</div>
        <div class="pc-go" data-cx="next">&#9656; turn it over</div>
        <div class="cx-hint">${this.hintFor('front')}</div>
      </div>`;
    const place = stampName(ROUTE.findIndex((s) => s.id === chapter.id));
    const big = this.root.querySelector<HTMLCanvasElement>('.pc-big')?.getContext('2d');
    const spec = fronts[this.front];
    if (big && spec) paintFront(big, spec, place, 0, 0, 600, 400);
    this.root.querySelectorAll<HTMLCanvasElement>('.pc-thumb canvas').forEach((cv, i) => {
      const g = cv.getContext('2d');
      const f = fronts[i];
      if (g && f) paintFront(g, f, place, 0, 0, 180, 120);
    });
  }

  private renderBack() {
    const chapter = this.chapter;
    if (!chapter) return;
    const lines = POSTCARD_LINES[chapter.id] ?? ['', '', ''];
    const opts = lines
      .map((l, i) => `<div class="pc-line${i === this.line ? ' sel' : ''}" data-cx="line-${i}">${i === this.line ? '&#9656; ' : ''}${esc(l)}</div>`)
      .join('');
    this.root.innerHTML = `
      <div class="cx-card pc">
        <div class="cx-kicker">a postcard home</div>
        <div class="pc-step">One line on the back:</div>
        <canvas class="pc-big" width="600" height="400"></canvas>
        <div class="pc-lines">${opts}</div>
        <div class="pc-go" data-cx="write">&#9656; stamp it and put it in the q&rsquo;epi</div>
        <div class="cx-hint">${this.hintFor('back')}</div>
      </div>`;
    this.paintBackNow();
  }

  private paintBackNow() {
    const chapter = this.chapter;
    const g = this.root.querySelector<HTMLCanvasElement>('.pc-big')?.getContext('2d');
    if (!chapter || !g) return;
    const stop = ROUTE.findIndex((s) => s.id === chapter.id);
    const line = POSTCARD_LINES[chapter.id]?.[this.line] ?? '';
    g.clearRect(0, 0, 600, 400);
    paintBack(g, { line, stop, name: this.state.playerName, stamp: this.stampK ?? 0 }, 0, 0, 600, 400);
  }

  private renderDone() {
    const chapter = this.chapter;
    const w = this.written();
    if (!chapter || !w) return;
    // A phone sends it on through the share sheet, tall; a desk saves it
    // wide, and either can have the other shape.
    const phone = prefersShare();
    this.root.innerHTML = `
      <div class="cx-card pc done">
        <div class="cx-kicker">a postcard home</div>
        <div class="pc-pair"><canvas class="pc-half f" width="600" height="400"></canvas><canvas class="pc-half b" width="600" height="400"></canvas></div>
        <div class="pc-step">In the top pocket of the q&rsquo;epi, on top of hers.</div>
        <div class="pc-saves">
          <button type="button" class="pc-save" data-cx="${phone ? 'save-tall' : 'save'}">${phone ? 'send it home' : 'save it as a picture'}</button>
          <button type="button" class="pc-save alt" data-cx="${phone ? 'save' : 'save-tall'}">${phone ? 'wide' : 'tall, 4:5'}</button>
        </div>
        <div class="pc-go" data-cx="back">&#9656; ${this.solo ? 'back to the journal' : 'back to the card'}</div>
        <div class="cx-hint">${this.hintFor('done')}</div>
      </div>`;
    const stop = ROUTE.findIndex((s) => s.id === chapter.id);
    const f = this.root.querySelector<HTMLCanvasElement>('.pc-half.f')?.getContext('2d');
    const b = this.root.querySelector<HTMLCanvasElement>('.pc-half.b')?.getContext('2d');
    const spec = frontOf(w, (id) => this.state.hasPage(id), this.state.flagSet());
    if (f) paintFront(f, spec, stampName(stop), 0, 0, 600, 400);
    if (b) paintBack(b, { line: POSTCARD_LINES[chapter.id]?.[w.line] ?? '', stop, name: this.state.playerName, stamp: 1 }, 0, 0, 600, 400);
  }

  private hintFor(mode: Mode): string {
    if (lastDevice() === 'pad') {
      return mode === 'front' ? 'left, right choose &middot; A turn over &middot; B back' : mode === 'back' ? 'up, down choose &middot; A stamp &middot; B back' : this.solo ? 'A back to the journal' : 'A back to the card';
    }
    const to = this.solo ? 'the journal' : 'the card';
    if (COARSE) return mode === 'done' ? `tap to go back to ${to}` : 'tap to choose';
    if (mode === 'front') return '&#8592;&#8594; choose a front &middot; Space turn it over &middot; Esc back';
    if (mode === 'back') return '&#8593;&#8595; choose a line &middot; Space stamp it &middot; Esc back';
    return `Space back to ${to} &middot; D saves a picture &middot; Shift+D tall`;
  }

  private render() {
    if (this.mode === 'close') this.renderCard();
    else if (this.mode === 'front') this.renderFront();
    else if (this.mode === 'back') this.renderBack();
    else this.renderDone();
  }

  private go(mode: Mode) {
    this.mode = mode;
    this.fx?.turn();
    this.render();
  }

  /** Open the postcard from the card: to the front, or the one written. */
  private startPostcard() {
    if (!this.writable()) return;
    const w = this.written();
    if (w) {
      this.go('done');
      return;
    }
    this.front = 0;
    this.line = 0;
    this.go('front');
  }

  /** The stamp comes down; the card is written and goes into the pocket. */
  private stampIt() {
    const chapter = this.chapter;
    if (!chapter || this.stampK !== null || this.written()) return;
    const front = this.fronts()[this.front]?.token ?? '0';
    const finish = () => {
      this.stampK = null;
      this.state.set(postcardFlag(chapter.id, front, this.line));
      this.state.set(POSTCARD_WRITTEN);
      this.mode = 'done';
      this.render();
    };
    const calm =
      document.body.classList.contains('reduce-motion') ||
      (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (calm) {
      this.fx?.stamp();
      finish();
      return;
    }
    // The stamp is felt in the hand as it lands, the way a dig is.
    const thunk = () => {
      this.fx?.stamp();
      buzz('tick');
    };
    const t0 = performance.now();
    this.stampK = 0;
    const tick = () => {
      if (this.mode !== 'back' || this.stampK === null) return;
      const k = Math.min(1, (performance.now() - t0) / STAMP_MS);
      this.stampK = k * k;
      this.paintBackNow();
      if (k < 1) requestAnimationFrame(tick);
      else {
        thunk();
        window.setTimeout(finish, 380);
      }
    };
    requestAnimationFrame(tick);
  }

  /** Save (or, on a phone, send) the written card as a picture. */
  private savePicture(tall = false) {
    const w = this.written();
    if (!w) return;
    const btn = this.root.querySelector<HTMLElement>(`[data-cx="${tall ? 'save-tall' : 'save'}"]`);
    paintAndHandOver(
      () => paintPostcardPicture(w, this.state.playerName, (id) => this.state.hasPage(id), this.state.flagSet(), tall),
      `soup-postcard-${w.chapter}-${fileSlug(this.state.playerName)}${tall ? '-tall' : ''}.png`,
      (how) => {
        if (!how) return;
        this.fx?.shutter();
        if (btn?.isConnected) {
          btn.textContent = how === 'shared' ? 'sent ✓' : 'saved ✓';
          btn.classList.add('saved');
        }
        this.onSaved?.(how === 'shared' ? 'the postcard, sent on' : 'the postcard, saved as a picture');
      },
    );
  }

  /** The arrows. On the card they move between Onward and the postcard. */
  onDir(dir: 'up' | 'down' | 'left' | 'right') {
    if (this.stampK !== null) return;
    if (this.mode === 'close') {
      if (!this.writable()) return;
      const next = dir === 'down' || dir === 'right' ? 1 : 0;
      if (next === this.sel) return;
      this.sel = next;
      this.fx?.select();
      this.renderCard();
    } else if (this.mode === 'front' && (dir === 'left' || dir === 'right')) {
      const n = this.fronts().length;
      this.front = (this.front + (dir === 'right' ? 1 : n - 1)) % n;
      this.fx?.select();
      this.renderFront();
    } else if (this.mode === 'back' && (dir === 'up' || dir === 'down')) {
      this.line = (this.line + (dir === 'down' ? 1 : 2)) % 3;
      this.fx?.select();
      this.renderBack();
    }
  }

  /** Space or Enter. False means Onward: the engine puts the spread down. */
  onAction(): boolean {
    if (this.stampK !== null) return true;
    if (this.mode === 'close') {
      if (this.sel === 1) {
        this.startPostcard();
        return true;
      }
      return false;
    }
    if (this.mode === 'front') this.go('back');
    else if (this.mode === 'back') this.stampIt();
    else this.leavePostcard();
    return true;
  }

  /** Esc or B. On the card it is Onward, as always; in the postcard, back. */
  onBack(): boolean {
    if (this.mode === 'close') return false;
    if (this.stampK !== null) return true;
    if (this.mode === 'back') this.go('front');
    else this.leavePostcard();
    return true;
  }

  private leavePostcard() {
    if (this.solo) {
      this.fx?.turn();
      this.close();
      return;
    }
    this.sel = 0;
    this.go('close');
  }

  /**
   * A click or a tap. On the card, the postcard line opens the postcard and
   * anything else is Onward (false), as a tap always was. In the postcard a
   * tap chooses; a stray tap does nothing rather than end the chapter.
   */
  onTap(target: HTMLElement): boolean {
    const el = target.closest<HTMLElement>('[data-cx]');
    const what = el?.dataset.cx ?? '';
    if (this.mode === 'close') {
      if (what === 'postcard') {
        this.sel = 1;
        this.startPostcard();
        return true;
      }
      return false;
    }
    if (this.stampK !== null) return true;
    if (what.startsWith('front-')) {
      const i = Number(what.slice(6));
      if (i === this.front) this.go('back');
      else {
        this.front = i;
        this.fx?.select();
        this.renderFront();
      }
    } else if (what.startsWith('line-')) {
      const i = Number(what.slice(5));
      if (i === this.line) this.stampIt();
      else {
        this.line = i;
        this.fx?.select();
        this.renderBack();
      }
    } else if (what === 'next') this.go('back');
    else if (what === 'write') this.stampIt();
    else if (what === 'save' || what === 'save-tall') this.savePicture(what === 'save-tall');
    else if (what === 'back') this.leavePostcard();
    else if (this.mode === 'done' && !target.closest('.cx-card')) this.leavePostcard();
    return true;
  }

  /** Put the spread down; the engine's callback lets the world move again.
   * `forgotten`: the journal it belonged to is no longer on the table, so
   * nothing about it should be written into the one that is. */
  close(forgotten = false) {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.root.innerHTML = '';
    this.mode = 'close';
    this.stampK = null;
    const done = this.onClose;
    this.onClose = null;
    done?.(forgotten);
  }
}

/** The postcard's styles, carried by the card that uses them. */
const POSTCARD_CSS = `
  .cx-go.sel, .cx-post.sel { text-decoration: underline; text-decoration-color: rgba(163,84,47,0.6); text-underline-offset: 4px; }
  .cx-go:not(.sel)::before { color: transparent; }
  .cx-post { font-family: var(--hand); font-size: 21px; color: #5d4b35; margin-top: 4px; transform: rotate(0.6deg); }
  .cx-post.sel { color: var(--ink); }
  .cx-post.sel::before { content: '\\25B8\\00a0'; color: #a3542f; }
  .cx-card.pc { width: min(90vw, 460px); max-width: none; padding: 18px 22px 12px; }
  .pc-step { font-size: var(--fs-13, 13px); font-style: italic; color: #5d4b35; margin: 6px 0 8px; }
  .pc-big { width: min(100%, 44vh * 1.5, 420px); margin: 0 auto; aspect-ratio: 3 / 2; display: block; border-radius: 2px; box-shadow: 0 3px 10px rgba(30,20,10,0.35); transform: rotate(-0.6deg); }
  .pc-thumbs { display: flex; gap: 8px; justify-content: center; margin-top: 10px; }
  .pc-thumb { padding: 0; border: 2px solid transparent; border-radius: 3px; background: none; cursor: pointer; flex: 1 1 0; max-width: 31%; }
  .pc-thumb.kept { outline: 1px dashed rgba(163,84,47,0.5); outline-offset: 2px; }
  .pc-thumb canvas { width: 100%; display: block; }
  .pc-thumb.sel { border-color: #a3542f; }
  .pc-lines { display: grid; gap: 4px; margin-top: 10px; text-align: left; }
  .pc-line { font-family: var(--hand); font-size: 18px; line-height: 1.15; color: #5d4b35; padding: 3px 8px; border-radius: 3px; cursor: pointer; }
  .pc-line.sel { color: var(--ink); background: rgba(43,33,24,0.08); }
  .pc-go { font-family: var(--hand); font-size: 21px; margin-top: 10px; cursor: pointer; transform: rotate(-0.6deg); }
  .pc-pair { display: flex; gap: 10px; align-items: center; margin: 12px 0 4px; }
  .pc-half { width: 50%; min-width: 0; aspect-ratio: 3 / 2; box-shadow: 0 3px 10px rgba(30,20,10,0.35); }
  .pc-half.f { transform: rotate(-2deg); }
  .pc-half.b { transform: rotate(1.5deg); }
  /* Both sides readable: as wide as the screen's height lets two 3:2 cards be. */
  .cx-card.pc.done { width: min(94vw, 820px, calc((100vh - 220px) * 3 + 60px)); max-width: none; }
  .pc-saves { display: flex; gap: 8px; justify-content: center; align-items: center; flex-wrap: wrap; margin-top: 6px; }
  .pc-save {
    font: italic var(--fs-125, 12.5px) Literata, Georgia, serif; color: #5d4b35;
    background: rgba(43,33,24,0.06); border: 1.5px solid rgba(43,33,24,0.3); border-radius: 14px; padding: 3px 12px; cursor: pointer;
  }
  .pc-save.alt { border-style: dashed; color: #6f5c40; }
  .pc-save.saved { color: #3d6a3a; border-color: rgba(61,106,58,0.5); background: rgba(61,106,58,0.08); }
  /* Upright, the two sides stack, each as wide as the card. */
  @media (max-aspect-ratio: 1/1) {
    .cx-card.pc.done { width: min(94vw, 520px); }
    .pc-pair { flex-direction: column; gap: 12px; }
    .pc-half { width: 92%; }
  }
  /* A phone on its side: the two sides as large as the height allows, and
     the chrome tightened so the card never runs off the foot. */
  @media (max-height: 500px) and (min-aspect-ratio: 1/1) {
    .cx-card.pc.done { width: min(94vw, calc((100vh - 170px) * 3)); padding: 8px 18px 6px; }
    .cx-card.pc.done .pc-pair { margin: 6px 0 2px; }
    .cx-card.pc.done .pc-step { margin: 2px 0; }
    .cx-card.pc.done .pc-go { margin-top: 2px; }
    .cx-card.pc.done .cx-hint { display: none; }
  }
  @media (pointer: coarse) {
    .pc-save { min-height: 44px; padding: 8px 18px; font-size: 15px; border-radius: 22px; }
    .cx-post { min-height: 44px; display: flex; align-items: center; justify-content: center; margin-top: 8px; }
  }
`;
