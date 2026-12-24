export type Dir = 'up' | 'down' | 'left' | 'right';

export const DIR_VEC: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

const DIR_KEYS: Record<string, Dir> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

/** One action button, one back button. Anything more is more than this game needs. */
const ACTION_KEYS = new Set(['Space', 'Enter', 'KeyZ', 'KeyE']);
const BACK_KEYS = new Set(['Escape', 'KeyX', 'Backspace']);
const JOURNAL_KEYS = new Set(['KeyJ', 'Tab']);
/** Keys the browser would spend scrolling the page. The game's own page
 * cannot scroll, so in an embed (itch) the scroll lands on the host page. */
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End']);

/** Typing into a field (the flyleaf's name): its keys are the field's. */
function typingIn(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true);
}

export class Input {
  /**
   * Directions in press order. The most recent held direction wins, which is
   * what makes rolling your fingers around a corner feel right instead of
   * sticking to whichever key you happened to press first.
   */
  private dirStack: Dir[] = [];
  private pressed = new Set<string>();
  /**
   * A direction press that arrived and released between two simulation frames.
   * Without this, a fast tap is invisible to the game and you don't even turn,
   * which feels broken. Held input always takes priority over it.
   */
  private tapDir: Dir | null = null;

  private actionEdge = false;
  private backEdge = false;
  private journalEdge = false;
  /** ?: the how-to card for the game on screen, any time. */
  private helpEdge = false;
  /** N: ask the band's red thread which way the story continues. */
  private threadEdge = false;
  private debugEdge = false;
  private muteEdge = false;
  private pauseEdge = false;
  /** Gamepad state from the previous poll, for edge detection. */
  private padButtons: boolean[] = [];
  private padDir: Dir | null = null;
  /** Direction keydown edge for menu navigation, independent of held movement. */
  private menuDirEdge: Dir | null = null;

  attach(target: Window = window) {
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
    // Releasing focus mid-walk would otherwise leave a key stuck down forever.
    target.addEventListener('blur', this.releaseAll);
    target.addEventListener('gamepadconnected', () => {
      this.padSeen = true;
    });
    target.addEventListener('gamepaddisconnected', () => {
      this.padSeen = (navigator.getGamepads?.() ?? []).some((p) => p && p.connected);
      // pollGamepad() stops looking once no pad is seen, so a stick held at
      // the moment the battery died would walk the player on forever.
      // Let go of everything the pad was holding, here, while we still can.
      if (this.padDir) {
        this.dirStack = this.dirStack.filter((d) => d !== this.padDir);
        this.padDir = null;
      }
      this.padButtons = [];
      this.padAwake = false;
    });
  }

  private onDown = (e: KeyboardEvent) => {
    const chord = e.metaKey || e.ctrlKey || e.altKey;
    const ours = !chord && !typingIn(e.target) && (!!DIR_KEYS[e.code] || ACTION_KEYS.has(e.code) || SCROLL_KEYS.has(e.code));
    if (e.repeat) {
      // A held key's repeats carry no new input, but each one would still
      // scroll: inside itch's iframe, holding Down slid the game frame off
      // the host page while the traveler kept walking.
      if (ours) e.preventDefault();
      return;
    }
    // A browser or OS shortcut (Cmd+S, Ctrl+D, Alt+Tab...) is not a step,
    // and it stays the browser's: macOS never sends the keyup for a key
    // let go while Cmd is down, so a Cmd+A walked left until focus moved.
    if (chord) return;
    if (ours && SCROLL_KEYS.has(e.code)) {
      e.preventDefault();
      return;
    }
    const dir = DIR_KEYS[e.code];
    if (dir) {
      e.preventDefault();
      this.dirStack = this.dirStack.filter((d) => d !== dir);
      this.dirStack.push(dir);
      this.tapDir = dir;
      this.menuDirEdge = dir;
      // Held keys are what stillHeld() and releaseDir() consult: W and
      // ArrowUp both down must survive either one's release.
      this.pressed.add(e.code);
      return;
    }
    if (ACTION_KEYS.has(e.code)) {
      e.preventDefault();
      this.actionEdge = true;
    } else if (e.code === 'Escape') {
      e.preventDefault();
      this.pauseEdge = true;
      this.backEdge = true;
    } else if (BACK_KEYS.has(e.code)) {
      e.preventDefault();
      this.backEdge = true;
    } else if (JOURNAL_KEYS.has(e.code)) {
      e.preventDefault();
      this.journalEdge = true;
    } else if (e.code === 'Slash') {
      e.preventDefault();
      this.helpEdge = true;
    } else if (e.code === 'KeyN') {
      e.preventDefault();
      this.threadEdge = true;
    } else if (e.code === 'KeyM') {
      e.preventDefault();
      this.muteEdge = true;
    } else if (e.code === 'F3') {
      e.preventDefault();
      this.debugEdge = true;
    }
    this.pressed.add(e.code);
  };

  private onUp = (e: KeyboardEvent) => {
    // Every key released under Cmd lost its keyup on macOS; letting go of
    // Cmd is the last word we will hear about any of them.
    if (e.code === 'MetaLeft' || e.code === 'MetaRight') {
      this.releaseAll();
      return;
    }
    const dir = DIR_KEYS[e.code];
    if (dir && !this.stillHeld(dir, e.code)) {
      this.dirStack = this.dirStack.filter((d) => d !== dir);
    }
    this.pressed.delete(e.code);
  };

  /** Told when focus loss (or letting go of Cmd) drops every held input,
   * so an on-screen stick that still thinks it holds a direction lets go. */
  onReleaseAll: (() => void) | null = null;

  private releaseAll = () => {
    this.onReleaseAll?.();
    this.dirStack = [];
    this.pressed.clear();
    this.touchHolds.clear();
    this.tapDir = null;
    // The stick, if still held, is re-read on the next poll; kept, it was
    // ignored until it changed direction.
    this.padDir = null;
  };

  /** WASD and arrows can map to the same direction; don't drop it while either is down. */
  private stillHeld(dir: Dir, releasing: string): boolean {
    for (const code of this.pressed) {
      if (code !== releasing && DIR_KEYS[code] === dir) return true;
    }
    return false;
  }

  /**
   * Gamepad: dpad or left stick walks, A talks, B backs, Y opens the journal,
   * Start pauses. Polled once per simulation frame; standard mapping only,
   * which covers every pad a cozy player is likely to own.
   */
  private padAwake = false;
  private padSeen = false;
  /** Told of every pad button press: the pad is the device in hand, and a
   * press is the moment to try waking audio (a keyboard or tap would have). */
  onPadPress: (() => void) | null = null;
  /** Told once when a pad is connected that the browser gives no standard
   * button layout for, so it cannot be read. */
  onOddPad: (() => void) | null = null;
  private oddPadTold = false;

  pollGamepad() {
    // navigator.getGamepads() every frame is measurable overhead; skip it
    // entirely until the browser tells us a pad exists.
    if (!this.padSeen) return;
    const pads = navigator.getGamepads?.() ?? [];
    const pad = pads.find((p) => p && p.connected && p.mapping === 'standard');
    // A pad the browser cannot map was ignored without a word, and its owner
    // pressed buttons at a game that seemed not to listen. Say so once, and
    // only for a press: some keyboards and motion sensors also present as
    // unmapped 'gamepads', and their owners were never holding one.
    if (
      !pad &&
      !this.oddPadTold &&
      pads.some((p) => p && p.connected && p.mapping !== 'standard' && p.buttons.some((b) => b.pressed))
    ) {
      this.oddPadTold = true;
      this.onOddPad?.();
    }
    // A resting controller with axis drift must not ghost-drive the menus:
    // ignore every pad until it shows a deliberate press or a hard stick push.
    if (pad && !this.padAwake) {
      const deliberate = pad.buttons.some((b) => b.pressed) || pad.axes.some((a) => Math.abs(a) > 0.7);
      if (!deliberate) return;
      this.padAwake = true;
    }
    if (!pad) {
      if (this.padDir) {
        this.dirStack = this.dirStack.filter((d) => d !== this.padDir);
        this.padDir = null;
      }
      return;
    }
    const b = (i: number) => pad.buttons[i]?.pressed ?? false;
    const edge = (i: number) => {
      const now = b(i);
      const was = this.padButtons[i] ?? false;
      this.padButtons[i] = now;
      return now && !was;
    };
    const act = edge(0); // A / Cross
    const back = edge(1); // B / Circle
    const thread = edge(2); // X / Square: the red thread, N on a keyboard
    const journal = edge(3); // Y / Triangle
    const pause = edge(9); // Start / Options
    if (act) this.actionEdge = true;
    if (back) this.backEdge = true;
    if (thread) this.threadEdge = true;
    if (journal) this.journalEdge = true;
    if (pause) this.pauseEdge = true;
    if (act || back || thread || journal || pause) this.onPadPress?.();

    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    let dir: Dir | null = null;
    if (b(12)) dir = 'up';
    else if (b(13)) dir = 'down';
    else if (b(14)) dir = 'left';
    else if (b(15)) dir = 'right';
    else if (Math.abs(ax) > 0.45 || Math.abs(ay) > 0.45) {
      dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : ay > 0 ? 'down' : 'up';
    }
    if (dir !== this.padDir) {
      if (this.padDir) this.dirStack = this.dirStack.filter((d) => d !== this.padDir);
      if (dir) {
        this.onPadPress?.(); // the stick is the pad in hand as much as a button
        this.dirStack = this.dirStack.filter((d) => d !== dir);
        this.dirStack.push(dir);
        this.tapDir = dir;
        this.menuDirEdge = dir;
      }
      this.padDir = dir;
    }
  }

  // ------------------------------------------------------------- pointer/touch
  //
  // The on-screen touch pad and mouse UI inject through the same edges and
  // stack the keyboard uses, so everything downstream (menus, panels, held
  // movement) sees a single input stream and no path is special-cased.

  /** Hold a direction, exactly like a key going down (touch d-pad press). */
  holdDir(dir: Dir) {
    this.dirStack = this.dirStack.filter((d) => d !== dir);
    this.dirStack.push(dir);
    this.tapDir = dir;
    this.menuDirEdge = dir;
  }

  /** Release a held direction (touch d-pad lift). A real key still holding the
   * same direction keeps it alive, mirroring the WASD/arrow overlap rule. */
  releaseDir(dir: Dir) {
    for (const code of this.pressed) if (DIR_KEYS[code] === dir) return;
    this.dirStack = this.dirStack.filter((d) => d !== dir);
  }

  /** One action press (touch button, click routed as Space). */
  injectAction() {
    this.actionEdge = true;
  }

  /** Fingers resting on the action (the star, or a hold game's art), by pointer id. */
  private touchHolds = new Set<number>();

  /**
   * A finger stays down on the action: what a held Space is on a desk, for
   * the panels that read actionHeld (the hotteok press). Each touch is
   * released by its own lift; a blur drops them all.
   */
  holdAction(pointerId: number, down: boolean) {
    if (down) this.touchHolds.add(pointerId);
    else this.touchHolds.delete(pointerId);
  }

  /** One journal press (touch button, same as J). */
  injectJournal() {
    this.journalEdge = true;
  }

  /** One pause press (touch button). Doubles as back, exactly like Escape. */
  injectPause() {
    this.pauseEdge = true;
    this.backEdge = true;
  }

  takePause(): boolean {
    const v = this.pauseEdge;
    this.pauseEdge = false;
    return v;
  }

  /**
   * The direction the player wants this frame. A held key wins; otherwise a
   * tap that came and went since the last frame is consumed once, which turns
   * you in place without stepping (the turn delay in Actor sees it for a single
   * frame, far short of the hold needed to commit to a step).
   */
  intent(): Dir | null {
    const held = this.dirStack.at(-1);
    if (held) {
      this.tapDir = null;
      return held;
    }
    const tap = this.tapDir;
    this.tapDir = null;
    return tap ?? null;
  }

  /** One direction press for menus, consumed on read. */
  takeMenuDir(): Dir | null {
    const v = this.menuDirEdge;
    this.menuDirEdge = null;
    return v;
  }

  /** Edge reads: true once per press, then consumed. */
  takeAction(): boolean {
    const v = this.actionEdge;
    this.actionEdge = false;
    return v;
  }
  takeBack(): boolean {
    const v = this.backEdge;
    this.backEdge = false;
    return v;
  }
  takeJournal(): boolean {
    const v = this.journalEdge;
    this.journalEdge = false;
    return v;
  }
  takeHelp(): boolean {
    const v = this.helpEdge;
    this.helpEdge = false;
    return v;
  }
  takeThread(): boolean {
    const v = this.threadEdge;
    this.threadEdge = false;
    return v;
  }
  takeDebug(): boolean {
    const v = this.debugEdge;
    this.debugEdge = false;
    return v;
  }
  takeMute(): boolean {
    const v = this.muteEdge;
    this.muteEdge = false;
    return v;
  }
  /** The direction held down right now, without consuming any tap. */
  heldDir(): Dir | null {
    return this.dirStack.at(-1) ?? null;
  }

  /** True while an action key is down: the panels that know a held press
   * (the hotteok press, flattening for as long as you lean on it) read it. */
  actionHeld(): boolean {
    if (this.touchHolds.size > 0) return true;
    for (const code of this.pressed) if (ACTION_KEYS.has(code)) return true;
    return false;
  }
  /** True while any key is currently held; used to detect a first user gesture. */
  anyPressed(): boolean {
    return this.pressed.size > 0;
  }
}
