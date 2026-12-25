import type { GameState } from '../engine/state';
import type { Dir } from '../engine/input';
import type { NodeMap } from '../content/schema';

/**
 * The dialogue box: Pokémon rhythm, storybook skin. Typewriter text, a
 * portrait, choice arrows, and one button doing everything: complete the line,
 * advance the line, pick the choice.
 *
 * DOM rather than canvas because crisp text at arbitrary window scales matters
 * more here than pixel purity, and the box sits over the world, not in it.
 */

/** Characters revealed per second (default; Settings can change it). Driven by
 * the game loop, not a timer, so it cannot be throttled independently. */
const DEFAULT_CPS = 60;

/** How long the live region stays empty before a line is written into it:
 * long enough for a screen reader to see the clearing as its own change. */
const LIVE_GAP_MS = 100;

type Els = {
  root: HTMLElement;
  portrait: HTMLElement;
  name: HTMLElement;
  text: HTMLElement;
  arrow: HTMLElement;
  choices: HTMLElement;
  /** A polite live region for screen readers: each line arrives whole, not
   * one typed letter at a time. */
  live?: HTMLElement;
};

export class Textbox {
  private nodes: NodeMap = {};
  private nodeId = '';
  private lineIdx = 0;
  /** The current line with tokens resolved; what the typewriter reveals. */
  private lineText = '';
  private shown = 0;
  private typing = false;
  private cursor = 0;
  private portraitCv: HTMLCanvasElement | null = null;
  private cps = DEFAULT_CPS;
  /** Per-line cadence: trailing-off lines ("...") type a little slower. */
  private lineCpsK = 1;
  /** Who spoke last, so the portrait settles only when a speaker starts. */
  private lastWho: string | undefined;
  /** True during the brief press animation after confirming a choice. */
  private picking = false;
  private onClose: (() => void) | null = null;
  /** Told of each node as it opens, before its effects apply (so the save
   * those effects trigger already knows which talk is open). */
  onEnter: ((id: string) => void) | null = null;
  /** Told when the box closes, before the caller's own onClose. */
  onLeave: (() => void) | null = null;
  /**
   * Asked as each line finishes typing. True holds the box on that line: no
   * arrow, no choices, and the action button goes to onHeldAction instead,
   * until release(). A small ceremony (a bowl landing, a word learned) plays
   * in the pause and lets the words go on when it is done.
   */
  onLineDone: ((node: string, line: number) => boolean) | null = null;
  /** The action button while the box is held. */
  onHeldAction: (() => void) | null = null;
  private held = false;
  /** `after:` flags raised in this talk, held until its words close. */
  private afterWords: string[] = [];
  /** The line waiting to be handed to the screen reader. */
  private liveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private els: Els,
    private state: GameState,
    /** Called once per newly revealed character, with the speaker (if any),
     * so the tick can babble in the speaker's language. */
    private onType?: (who?: string) => void,
    /** The face for a named speaker, when the game knows one. A conversation
     * opens with one villager's portrait, but other people speak in it too:
     * Appu in Shaji's, Dae-ho in Mi-ja's. Undefined means no such person, and
     * the opener's face stands in; null means a known speaker without one. */
    private portraitOf?: (who: string) => HTMLCanvasElement | null | undefined,
  ) {}

  get isOpen(): boolean {
    return !this.els.root.hidden;
  }

  get currentNode(): string {
    return this.isOpen ? this.nodeId : '';
  }

  /** Which line of the current node is on the page (0 when closed). */
  get currentLine(): number {
    return this.isOpen ? this.lineIdx : 0;
  }

  /** True while a ceremony holds the box on a finished line. */
  get isHeld(): boolean {
    return this.isOpen && this.held;
  }

  /** Let a held line go on: its arrow or its choices appear as they would have. */
  release() {
    if (!this.held) return;
    this.held = false;
    if (this.isOpen) this.showContinue();
  }

  /** True while the typewriter is still revealing the current line. */
  get isTyping(): boolean {
    return this.isOpen && this.typing;
  }

  /** Settings hook: characters per second (a huge number reads as instant). */
  setSpeed(cps: number) {
    this.cps = cps;
  }

  open(nodes: NodeMap, startId: string, portrait: HTMLCanvasElement | null, onClose?: () => void) {
    this.nodes = nodes;
    this.portraitCv = portrait;
    this.onClose = onClose ?? null;
    this.lastWho = undefined;
    this.picking = false;
    this.held = false;
    this.els.root.hidden = false;
    // Every other surface in the game unfolds; the dialogue box was the one
    // hard cut, and it is the most repeated moment there is. Retrigger the
    // entrance on each open by clearing the class and forcing a reflow.
    this.els.root.classList.remove('tb-in');
    void this.els.root.offsetWidth;
    this.els.root.classList.add('tb-in');
    this.enterNode(startId);
  }

  private close() {
    this.stopType();
    this.held = false;
    // Raised now, before onLeave saves: the scene they strike has been said.
    const after = this.afterWords.splice(0);
    if (after.length) this.state.apply(after.map((f) => `set:${f}`));
    this.onLeave?.();
    this.els.root.hidden = true;
    this.els.choices.innerHTML = '';
    // The last line must not linger in the live region once the box is
    // gone: it was read again on review, and a conversation reopened on the
    // same first line was not news to the reader, so it went unspoken.
    this.say('');
    const done = this.onClose;
    this.onClose = null;
    done?.();
  }

  /**
   * Hand a line to the screen reader. The region is emptied at once and the
   * line written a moment later, so a line identical to the one before (a
   * villager repeating themselves, a conversation reopened on its first
   * line) is still a change, and so still spoken. A newer line replaces one
   * still waiting, so fast reading or arrowing through choices does not
   * queue up a backlog.
   */
  private say(text: string) {
    const live = this.els.live;
    if (!live) return;
    if (this.liveTimer !== null) clearTimeout(this.liveTimer);
    this.liveTimer = null;
    live.textContent = '';
    if (!text) return;
    this.liveTimer = setTimeout(() => {
      this.liveTimer = null;
      live.textContent = text;
    }, LIVE_GAP_MS);
  }

  /** Choices whose `when` the player has earned (or that have none). */
  private activeChoices(node: NodeMap[string]) {
    return (node.choices ?? []).filter((c) => this.state.check(c.when));
  }

  private enterNode(id: string) {
    const node = this.nodes[id];
    if (!node) {
      console.warn(`missing dialogue node: ${id}`);
      this.close();
      return;
    }
    this.nodeId = id;
    this.lineIdx = 0;
    this.onEnter?.(id);
    const effects = node.effects ?? [];
    for (const e of effects) if (e.startsWith('after:')) this.afterWords.push(e.slice('after:'.length));
    this.state.apply(effects.filter((e) => !e.startsWith('after:')));
    this.els.choices.innerHTML = '';
    this.showLine();
  }

  /** Token substitution: `{name}` becomes the name on the flyleaf, or
   * "traveler" when it was left blank. The only token dialogue knows. */
  private withTokens(text: string): string {
    return text.replace(/\{name\}/g, this.state.playerName?.trim() || 'traveler');
  }

  private showLine() {
    const node = this.nodes[this.nodeId];
    const line = node?.lines[this.lineIdx];
    if (!node || !line) return;
    this.lineText = this.withTokens(line.text);

    const narrator = !line.who;
    this.els.name.textContent = line.who ?? '';
    this.els.name.hidden = narrator;
    this.els.text.classList.toggle('narrator', narrator);
    // Portrait only while a named person is speaking, and it is their own.
    const known = line.who ? this.portraitOf?.(line.who) : undefined;
    const face = narrator ? null : known === undefined ? this.portraitCv : known;
    this.els.portrait.innerHTML = '';
    if (face) this.els.portrait.appendChild(face);
    this.els.portrait.hidden = !face;
    // Portrait personality: an exclaimed line earns a tiny hop; a speaker
    // taking over the box gets a 2px settle into the tape. CSS keyframes,
    // so both the reduce-motion setting and the OS preference silence them.
    if (face) {
      const cls = this.lineText.includes('!') ? 'hop' : line.who !== this.lastWho ? 'settle' : '';
      this.els.portrait.classList.remove('hop', 'settle');
      if (cls) {
        void this.els.portrait.offsetWidth;
        this.els.portrait.classList.add(cls);
      }
    }
    this.lastWho = line.who;
    // Trailing-off lines take their time; everything else keeps the pace.
    this.lineCpsK = /…|\.\.\./.test(this.lineText) ? 0.55 : 1;

    this.els.arrow.hidden = true;
    this.shown = 0;
    this.els.text.textContent = '';
    this.typing = true;
    this.say(line.who ? `${line.who}: ${this.lineText}` : this.lineText);
  }

  /** Advance the typewriter. Called from the fixed-timestep update. */
  tick(dt: number) {
    if (!this.isOpen || !this.typing) return;
    const line = this.nodes[this.nodeId]?.lines[this.lineIdx];
    if (!line) return;
    const before = Math.floor(this.shown);
    this.shown = Math.min(this.lineText.length, this.shown + dt * this.cps * this.lineCpsK);
    const now = Math.floor(this.shown);
    this.els.text.textContent = this.lineText.slice(0, now);
    if (now > before) this.onType?.(line.who);
    if (this.shown >= this.lineText.length) this.finishLine();
  }

  private stopType() {
    this.typing = false;
  }

  private finishLine() {
    this.stopType();
    const node = this.nodes[this.nodeId];
    const line = node?.lines[this.lineIdx];
    if (!node || !line) return;
    this.els.text.textContent = this.lineText;
    this.shown = this.lineText.length;
    if (this.onLineDone?.(this.nodeId, this.lineIdx)) {
      this.held = true;
      this.els.arrow.hidden = true;
      return;
    }
    this.showContinue();
  }

  /** The finished line's way on: the arrow, or the choices on a node's last line. */
  private showContinue() {
    const node = this.nodes[this.nodeId];
    if (!node) return;
    const last = this.lineIdx >= node.lines.length - 1;
    if (last && this.activeChoices(node).length) {
      this.cursor = 0;
      // The list's first appearance staggers in; cursor moves re-render flat.
      this.renderChoices(node, true);
    } else {
      this.els.arrow.hidden = false;
    }
  }

  private renderChoices(node: NodeMap[string], entering = false) {
    this.els.arrow.hidden = true;
    this.els.choices.innerHTML = '';
    this.activeChoices(node).forEach((c, i) => {
      const div = document.createElement('div');
      div.className = 'tb-choice' + (i === this.cursor ? ' sel' : '') + (entering ? ' in' : '');
      if (entering) div.style.animationDelay = `${i * 30}ms`;
      div.textContent = c.text;
      this.els.choices.appendChild(div);
    });
    // Read the options once as they appear, then each one the cursor lands on.
    if (this.els.live) {
      const opts = this.activeChoices(node).map((c) => c.text);
      this.say(entering ? `Choose: ${opts.map((t, i) => `${i + 1}, ${t}`).join('; ')}` : (opts[this.cursor] ?? ''));
    }
  }

  /** The single action button. */
  onAction() {
    if (this.held) {
      this.onHeldAction?.();
      return;
    }
    if (this.picking) return;
    const node = this.nodes[this.nodeId];
    if (!node) return;
    const line = node.lines[this.lineIdx];

    if (this.typing) {
      this.finishLine();
      return;
    }

    const last = this.lineIdx >= node.lines.length - 1;
    if (!last) {
      this.lineIdx++;
      this.showLine();
      return;
    }

    const active = this.activeChoices(node);
    if (active.length) {
      const choice = active[this.cursor];
      if (!choice) return;
      // A soft press on the chosen line, then the story moves. Reduced
      // motion (either flavor) skips the beat entirely.
      const el = this.els.choices.children[this.cursor] as HTMLElement | undefined;
      const calm =
        document.body.classList.contains('reduce-motion') ||
        (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (!el || calm) {
        this.enterNode(choice.goto);
        return;
      }
      this.picking = true;
      el.classList.add('pick');
      window.setTimeout(() => {
        this.picking = false;
        if (this.isOpen) this.enterNode(choice.goto);
      }, 110);
      return;
    }
    if (node.next) {
      this.enterNode(node.next);
      return;
    }
    void line;
    this.close();
  }

  onDir(dir: Dir) {
    if (this.picking || this.held) return;
    const node = this.nodes[this.nodeId];
    if (!node || this.typing) return;
    if (this.lineIdx < node.lines.length - 1) return;
    const n = this.activeChoices(node).length;
    if (n === 0) return;
    if (dir === 'up') this.cursor = (this.cursor + n - 1) % n;
    else if (dir === 'down') this.cursor = (this.cursor + 1) % n;
    else return;
    this.renderChoices(node);
  }
}
