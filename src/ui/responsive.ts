/**
 * Small-screen helpers: knowing when we are on a touch-first device, and the
 * landscape-first welcome for phones. Detection is capability-based (coarse
 * pointer, no hover, screen size), never user-agent sniffing, so a desktop
 * with a mouse can never match and a phone in a desktop-mode browser still
 * does.
 *
 * The game is landscape-native (a 320x180 frame). Held upright the frame
 * turns (180x320, config.viewFor), which plays, but the road reads best
 * wide, so phones are still steered sideways, firmly but kindly:
 *
 * - On the first natural tap in the world while upright (never on the
 *   cover or a card, whose taps are spoken for), the tap walks as it meant
 *   to, and a small paper tab in the pad's column says Nani drew her pages
 *   wide. Only a tap on the tab opens the card that offers to lay the
 *   journal sideways, once a session. The card used to answer that first
 *   tap itself, so the player's first step in the world was a modal.
 *   Upright stays playable either way: one policy on every phone.
 * - Where the browser can lock orientation (Android, mostly), accepting goes
 *   fullscreen and locks landscape, and a decline leaves a small pin at the
 *   top of the pad's button column instead.
 * - Where it cannot (iOS, or a lock that failed), the card asks for the turn
 *   itself, says how to lift a rotation lock, and leaves the instant the
 *   phone turns or the player says upright is fine. It used to be a wall
 *   that waited for the turn, so an iPhone could not play upright while an
 *   Android phone could.
 *
 * Tablets and desktops are exempt: nothing here mounts, nothing changes.
 * All styling lives in index.html behind (pointer: coarse) and (hover: none).
 */

const COARSE_TOUCH_QUERY = '(pointer: coarse) and (hover: none)';

/** A touch-first device: the on-screen pad belongs on it from the start. */
export function isCoarseTouch(): boolean {
  return typeof matchMedia === 'function' && matchMedia(COARSE_TOUCH_QUERY).matches;
}

/** What the player last played with: the keys, a mouse (still the desk's
 * words), a finger, or a gamepad. */
export type Device = 'keys' | 'mouse' | 'touch' | 'pad';

let device: Device | null = null;

/**
 * Record the hand on the game. Keys and pointers are heard here; the engine's
 * gamepad poll (src/engine/input.ts) calls noteDevice('pad') on each button
 * press or deliberate stick push, since a pad fires no DOM events.
 */
export function noteDevice(d: Device): void {
  device = d;
}

/** The device the player last used, or the one this screen implies before
 * anything has been pressed. */
export function lastDevice(): Device {
  return device ?? (isCoarseTouch() ? 'touch' : 'keys');
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  // Capture on window, before any card can stop the event on its way down.
  window.addEventListener('keydown', () => noteDevice('keys'), { capture: true, passive: true });
  window.addEventListener('pointerdown', (e) => noteDevice(e.pointerType === 'mouse' ? 'mouse' : 'touch'), {
    capture: true,
    passive: true,
  });
}

/**
 * Keyboard copy in a gamepad's words: Space (and Enter) is A, Esc is B, J is
 * Y, N is X, the arrow keys are the stick or the d-pad, and any key is any
 * button. Only the spellings the game's copy uses are rewritten; a lone
 * capital J or N in prose is left alone. Pure, for the tests.
 */
export function padWords(keys: string): string {
  if (keys === 'space') return 'A'; // a painted key cap
  // In prose a sentence opening on a bare 'A' reads as the article ("A to
  // paddle"), so there the key is named as a button. Legends and chips
  // ('A to begin · B, not yet') keep the short form.
  const prose = /[.!?](\s|$)/.test(keys);
  const opener = prose ? /(^|[.!?]\s+)(Space|Enter|Esc)\b/g : /(?!)/g;
  return keys
    .replace(opener, (_m, lead: string, k: string) => `${lead}The ${k === 'Esc' ? 'B' : 'A'} button`)
    .replace(/\bthe arrow keys or WASD\b/g, 'the stick or the d-pad')
    .replace(/\b(?:the )?arrow keys\b/g, 'the d-pad')
    .replace(/\bany key\b/g, 'any button')
    .replace(/\b(?:Space|Enter)\b/g, 'A')
    .replace(/\bEsc\b/g, 'B')
    .replace(/\b([Pp]ress) J\b/g, '$1 Y')
    .replace(/\bJ (close|closes|opens)\b/g, 'Y $1')
    .replace(/\b([Pp]ress) N\b/g, '$1 X');
}

/**
 * Keyboard words on a desk, finger words on glass, and pad words while a
 * gamepad is in hand. Copy that names a key (Space, Esc, N, the arrows)
 * reads as a riddle under a thumb, so every such line passes both spellings
 * through here; a pad player gets the keyboard spelling in the pad's words.
 * Same capability test as the touch pad.
 */
export function keysOrTaps(keys: string, taps: string, coarse = isCoarseTouch(), pad = device === 'pad'): string {
  if (pad) return padWords(keys);
  return coarse ? taps : keys;
}

/**
 * How much the HUD grows on a wide screen: 1 up to the 1280x800 frame the
 * HUD was drawn for, then the smaller of the two stretches, capped at 1.7.
 * A phone or tablet never exceeds 1.
 */
export function uiScaleFor(w: number, h: number): number {
  const k = Math.min(w / 1280, h / 800);
  return Math.round(Math.min(1.7, Math.max(1, k)) * 100) / 100;
}

/** Keep --ui-k on the root in step with the window (see index.html). */
export function trackUiScale(): void {
  const apply = () =>
    document.documentElement.style.setProperty('--ui-k', String(uiScaleFor(window.innerWidth, window.innerHeight)));
  apply();
  window.addEventListener('resize', apply);
}

/** How long a new thread reads in full before the chip folds to two lines. */
export const CHIP_FRESH_MS = 8000;
/** The quill's pass over a rewritten chip, left to right (CSS matches). */
export const CHIP_WRITE_MS = 650;

/**
 * The errand chip: a new thread reads in full, then folds to two lines so
 * the world keeps the room (an ellipsis says there is more; a hover or a tap
 * opens it again, and the journal always has the whole of it). The clock
 * starts only once the chip can be seen, since a thread usually changes at
 * the end of a conversation, while the HUD is still hushed. So does the
 * quill: a changed errand is written onto the chip, left to right, with a
 * turn of paper, the moment the HUD comes back, so the player knows the goal
 * moved even when the wording is close. Only classes are toggled here:
 * `fresh` (unfolded), `open` (a tap's reading time), `writing` (the quill).
 */
export class ChipFold {
  private text = '';
  /** 0 while fresh but unseen; the fold time once the clock is running. */
  private foldAt = 0;
  /** A rewrite waiting for the HUD to show it, and when its quill ends. */
  private writeDue = false;
  private writeEnd = 0;
  private openUntil = 0;

  /** `onWrite`: the quill touches the chip (the paper sound goes here). */
  constructor(
    private el: HTMLElement,
    private onWrite: () => void = () => {},
  ) {}

  /**
   * The chip's text was (re)written; a different thread reads fresh. The
   * very first errand of a session is not a change, so it is not written.
   */
  note(text: string): void {
    if (text === this.text) return;
    if (this.text !== '') this.writeDue = true;
    this.text = text;
    this.foldAt = 0;
    this.el.classList.add('fresh');
  }

  /**
   * Point at the chip without repeating it: it unfolds fresh (the whole
   * thread again) and glows once.
   */
  call(): void {
    this.foldAt = 0;
    this.el.classList.add('fresh');
    this.el.classList.remove('call');
    // Restart the glow even if it is mid-run: a reflow between the two.
    void (this.el as { offsetWidth?: number }).offsetWidth;
    this.el.classList.add('call');
  }

  /** A tap on the folded chip: the whole errand for `ms`, then folded again. */
  open(ms = 6000, now = performance.now()): void {
    this.openUntil = now + ms;
    this.el.classList.add('open');
  }

  /** Once per frame with whether the HUD is hushed. */
  tick(quiet: boolean, now = performance.now()): void {
    if (this.writeEnd && now >= this.writeEnd) {
      this.writeEnd = 0;
      this.el.classList.remove('writing');
    }
    if (this.openUntil && now >= this.openUntil) {
      this.openUntil = 0;
      this.el.classList.remove('open');
    }
    if (quiet) return;
    if (this.writeDue) {
      this.writeDue = false;
      this.writeEnd = now + CHIP_WRITE_MS;
      this.el.classList.remove('writing');
      void (this.el as { offsetWidth?: number }).offsetWidth;
      this.el.classList.add('writing');
      this.onWrite();
    }
    if (!this.el.classList.contains('fresh')) return;
    if (this.foldAt === 0) this.foldAt = now + CHIP_FRESH_MS;
    else if (now >= this.foldAt) this.el.classList.remove('fresh');
  }
}

/** The pair watchScrollCue last armed, re-measured when the window turns. */
let cuePair: [HTMLElement, HTMLElement] | null = null;
let cueResizeArmed = false;

function syncCue(box: HTMLElement, cue: HTMLElement): void {
  const more = box.scrollHeight - box.clientHeight - box.scrollTop > 6;
  cue.classList.toggle('on', more);
}

/**
 * A card taller than the room scrolls, but a scroll box shows no sign of
 * itself on glass until a thumb happens to move it: options below the fold
 * simply did not exist. `cue` (positioned and shown by CSS only where a
 * card can overflow) carries `on` while there is more below, and a tap on
 * it brings the rest up.
 */
export function watchScrollCue(box: HTMLElement | null, cue: HTMLElement | null): void {
  if (!box || !cue) return;
  cuePair = [box, cue];
  box.addEventListener('scroll', () => syncCue(box, cue), { passive: true });
  cue.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    box.scrollBy({ top: Math.max(80, box.clientHeight * 0.7), behavior: 'smooth' });
  });
  requestAnimationFrame(() => syncCue(box, cue));
  if (!cueResizeArmed) {
    cueResizeArmed = true;
    window.addEventListener('resize', () => {
      if (cuePair && cuePair[0].isConnected) syncCue(cuePair[0], cuePair[1]);
    });
  }
}

/**
 * A phone proper: touch-first and the screen's smaller side under 600 CSS px.
 * Screen dimensions, not window: fullscreen and browser chrome move the
 * window, the glass never changes. iPad mini's short side is 744px, so every
 * tablet clears the bar and stays exempt.
 */
export function isPhone(): boolean {
  if (!isCoarseTouch()) return false;
  const s = window.screen;
  if (!s || !s.width || !s.height) return false;
  return Math.min(s.width, s.height) < 600;
}

/**
 * Whether a window of iw x ih covers a screen of sw x sh, to within `slack`
 * CSS px on each side. Sides are compared long to long and short to short,
 * since some browsers keep reporting the screen upright when it lies down.
 * Pure, for the tests.
 */
export function fillsScreen(iw: number, ih: number, sw: number, sh: number, slack = 8): boolean {
  if (!(iw > 0 && ih > 0 && sw > 0 && sh > 0)) return false;
  return (
    Math.abs(Math.max(iw, ih) - Math.max(sw, sh)) <= slack && Math.abs(Math.min(iw, ih) - Math.min(sw, sh)) <= slack
  );
}

function windowFillsScreen(): boolean {
  if (typeof window === 'undefined' || !window.screen) return false;
  return fillsScreen(window.innerWidth, window.innerHeight, window.screen.width, window.screen.height);
}

/**
 * Fullscreen as the player sees it: this page's own, or a window that covers
 * the glass anyway. Inside itch's embed the Fullscreen button makes the
 * parent page's iframe the fullscreen element, so this document's
 * fullscreenElement stays null while the game fills the screen; the
 * browser's own full screen (F11) looks the same from in here.
 */
export function looksFullscreen(): boolean {
  if (typeof document !== 'undefined' && document.fullscreenElement) return true;
  return windowFillsScreen();
}

function inPortrait(): boolean {
  if (typeof matchMedia === 'function') return matchMedia('(orientation: portrait)').matches;
  return window.innerHeight > window.innerWidth;
}

/** TS 5.x dropped lock/unlock from ScreenOrientation; they exist where we need them. */
type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
};

function canLockLandscape(): boolean {
  const so = window.screen?.orientation as LockableOrientation | undefined;
  return (
    typeof document.documentElement.requestFullscreen === 'function' &&
    typeof so?.lock === 'function'
  );
}

/** Declines are remembered for the session only; nothing outlives the tab. */
const DECLINE_KEY = 'elsewhere.sidewaysDeclines';

function readDeclines(): number {
  try {
    return Number(sessionStorage.getItem(DECLINE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeDeclines(n: number): void {
  try {
    sessionStorage.setItem(DECLINE_KEY, String(n));
  } catch {
    // Storage blocked: the in-memory count still holds for this page's life.
  }
}


// ---------------------------------------------------------------------------
// Shared state (module-scoped; initRotateNudge arms everything once).
// ---------------------------------------------------------------------------

let armed = false;
let fallbackMode = false;
let lockActive = false;
let declines = 0;
/** Whether a tap right now belongs to the world (main.ts knows). */
let offerAllowed: () => boolean = () => true;
/** Where the pin goes: the pad's side column. */
let pinHost: HTMLElement | null = null;

let offerEl: HTMLElement | null = null;
let offerKind: OfferKind | null = null;
let pinEl: HTMLButtonElement | null = null;
let tabEl: HTMLButtonElement | null = null;
let tabTimer: ReturnType<typeof setTimeout> | null = null;
/** How long the tab waits for a tap before it folds away (and counts as a decline). */
export const TAB_MS = 10000;

// ---------------------------------------------------------------------------
// DOM builders. Everything mounts hidden and only ever on a phone.
// ---------------------------------------------------------------------------

function buildGlyph(): HTMLElement {
  const glyph = document.createElement('div');
  glyph.className = 'sw-glyph';
  glyph.setAttribute('aria-hidden', 'true');
  const phone = document.createElement('div');
  phone.className = 'sw-phone';
  glyph.appendChild(phone);
  return glyph;
}

/** 'lock': the browser can lay the journal sideways itself. 'turn': the
 * player has to turn the phone, so the card says how. */
export type OfferKind = 'lock' | 'turn';

function ensureOffer(kind: OfferKind): HTMLElement {
  if (offerEl && offerKind === kind) return offerEl;
  offerEl?.remove();
  offerKind = kind;
  const veil = document.createElement('div');
  veil.id = 'sideways';
  veil.hidden = true;

  const card = document.createElement('div');
  card.className = 'sw-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'The journal reads best sideways');

  const title = document.createElement('div');
  title.className = 'sw-title';
  title.textContent = 'The journal reads best sideways.';

  const line = document.createElement('div');
  line.className = 'sw-line';
  line.textContent = 'Nani drew her pages wide. Turn with them and the whole road fits in your hands.';

  const stay = document.createElement('button');
  stay.type = 'button';
  stay.className = 'sw-stay';
  stay.addEventListener('click', declineOffer);

  if (kind === 'lock') {
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'sw-go';
    go.textContent = 'Lay it sideways';
    go.addEventListener('click', () => {
      hideOffer();
      void goSideways();
    });
    stay.textContent = 'Maybe in a moment';
    card.append(buildGlyph(), title, line, go, stay);
  } else {
    // The browser cannot turn the page, so the card asks the hands to. A
    // phone that will not turn almost always has its rotation lock on, and
    // the card has no way to know; say how to lift it.
    const lock = document.createElement('div');
    lock.className = 'sw-lock';
    lock.textContent = 'Not turning? The rotation lock may be on: open Control Center and tap the lock.';
    stay.textContent = 'Upright is fine';
    card.append(buildGlyph(), title, line, lock, stay);
  }
  veil.appendChild(card);
  document.body.appendChild(veil);
  offerEl = veil;
  return veil;
}

function ensurePin(): HTMLButtonElement {
  if (pinEl) return pinEl;
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.id = 'sidewayspin';
  pin.className = 'vp-b vp-small';
  pin.hidden = true;
  pin.setAttribute('aria-label', 'Lay the journal sideways');
  pin.title = 'Lay the journal sideways';
  const phone = document.createElement('span');
  phone.className = 'sw-phone sw-phone-small';
  phone.setAttribute('aria-hidden', 'true');
  // Says what it does in words: a bare phone glyph in the corner read as a
  // mystery button. syncPin keeps the word in step with the orientation.
  const word = document.createElement('span');
  word.className = 'sw-pin-word';
  pin.append(phone, word);
  pin.addEventListener('click', () => {
    void goSideways();
  });
  if (pinHost) pinHost.prepend(pin);
  else document.body.appendChild(pin);
  pinEl = pin;
  return pin;
}

/**
 * The first ask: a paper tab at the top of the pad's column, in Nani's
 * hand. It pulses once, opens the card only if tapped, and folds away by
 * itself, which counts as the session's one decline.
 */
function ensureTab(): HTMLButtonElement {
  if (tabEl) return tabEl;
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.id = 'sidewaystab';
  tab.className = 'sw-tab';
  tab.hidden = true;
  tab.setAttribute('aria-label', 'The journal reads best sideways');
  tab.textContent = '\u21bb Nani drew her pages wide';
  tab.addEventListener('pointerdown', (e) => {
    // The whole touch is the tab's: its lift and click must not land on the
    // card that opens under the finger, nor walk the world beneath.
    swallowGesture(e);
    hideTab();
    showOffer();
  });
  if (pinHost) pinHost.prepend(tab);
  else document.body.appendChild(tab);
  tabEl = tab;
  return tab;
}

function showTab(): void {
  const tab = ensureTab();
  tab.hidden = false;
  if (tabTimer) clearTimeout(tabTimer);
  tabTimer = setTimeout(() => {
    if (tabEl && !tabEl.hidden) declineOffer();
  }, TAB_MS);
}

function hideTab(): void {
  if (tabTimer) clearTimeout(tabTimer);
  tabTimer = null;
  if (tabEl) tabEl.hidden = true;
}

// ---------------------------------------------------------------------------
// Offer path (browsers that can lock orientation).
// ---------------------------------------------------------------------------

function showOffer(): void {
  ensureOffer(fallbackMode || !canLockLandscape() ? 'turn' : 'lock').hidden = false;
}

function hideOffer(): void {
  if (offerEl) offerEl.hidden = true;
}

function declineOffer(): void {
  hideOffer();
  hideTab();
  declines += 1;
  writeDeclines(declines);
  syncPin();
}

/**
 * The one firm ask, made only inside a user gesture: fullscreen first, then
 * the landscape lock. Every refusal lands softly in the rotate page instead.
 */
export async function goSideways(): Promise<void> {
  const root = document.documentElement;
  try {
    await root.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    // Fullscreen refused: no lock is possible, ask for the turn instead.
    enterFallback();
    return;
  }
  const so = window.screen?.orientation as LockableOrientation | undefined;
  try {
    if (typeof so?.lock !== 'function') throw new Error('orientation lock unsupported');
    await so.lock('landscape');
    lockActive = true;
    syncPin();
  } catch {
    // Fullscreen held but the lock refused: keep the room, ask for the turn.
    enterFallback();
  }
}

/**
 * Any failure of the lock path: for the rest of the session the browser is
 * treated as one that cannot turn the page. The player just asked to go
 * sideways, so the card says how to turn by hand; upright stays playable.
 */
function enterFallback(): void {
  fallbackMode = true;
  lockActive = false;
  if (pinEl) pinEl.hidden = true;
  if (inPortrait()) ensureOffer('turn').hidden = false;
  else hideOffer();
}

/** Whether a natural tap right now earns the sideways card. Pure, for the tests. */
export function offerDue(at: {
  portrait: boolean;
  declines: number;
  lockActive: boolean;
  fullscreen: boolean;
  offerShowing: boolean;
  allowed: boolean;
}): boolean {
  if (at.lockActive || at.fullscreen || !at.portrait || at.offerShowing) return false;
  // Once a session. It used to come back on the next tap after five
  // seconds, which was the name card's "write it down": two interruptions
  // in the first half minute.
  if (at.declines >= 1) return false;
  return at.allowed;
}

function offerEligible(): boolean {
  return offerDue({
    portrait: inPortrait(),
    declines,
    lockActive,
    fullscreen: !!document.fullscreenElement,
    offerShowing: (!!offerEl && !offerEl.hidden) || (!!tabEl && !tabEl.hidden),
    allowed: offerAllowed(),
  });
}

/**
 * A natural tap while upright is the invitation to offer. The tap is the
 * player's: it walks, talks, or reads whatever it meant to, and the offer
 * waits in the tab beside the pad. Only a tap in the world counts (main.ts
 * says when), so the cover and the cards never grow a tab.
 */
function onGesture(_e: PointerEvent): void {
  if (offerEligible()) showTab();
  else syncPin();
}

/**
 * Consume one whole touch: its pointerdown now, its pointerup when the finger
 * lifts, and the click the browser still synthesizes afterwards (preventing
 * a touch pointerdown stops the compat mouse events, never the click).
 */
function swallowGesture(e: PointerEvent): void {
  e.preventDefault();
  e.stopImmediatePropagation();
  const id = e.pointerId;
  const eat = (ev: Event) => {
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };
  const dropClick = () => window.removeEventListener('click', onClick, true);
  const onClick = (ev: MouseEvent) => {
    eat(ev);
    dropClick();
  };
  const onEnd = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    eat(ev);
    window.removeEventListener('pointerup', onEnd, true);
    window.removeEventListener('pointercancel', onEnd, true);
    // The click, if one comes, follows the lift within a frame or two.
    setTimeout(dropClick, 400);
  };
  window.addEventListener('pointerup', onEnd, true);
  window.addEventListener('pointercancel', onEnd, true);
  window.addEventListener('click', onClick, true);
}

/**
 * The quiet corner pin. Upright, the big card is the affordance and the pin
 * appears only once it has been declined away. Lying down there is no card
 * at all, so whenever fullscreen is gone (an app switch, a back swipe, a
 * fresh landscape boot) the pin is the one road back to the full spread.
 */
function syncPin(): void {
  if (fallbackMode || !canLockLandscape()) return;
  // Lying down, a frame that already fills the glass (itch's Fullscreen
  // button around the embed) has no fuller spread to go back to. Upright
  // the pin still lays it sideways, which itch's button does not.
  const bare = !lockActive && !document.fullscreenElement && (inPortrait() || !windowFillsScreen());
  const wanted = bare && (!inPortrait() || declines >= 1);
  if (!wanted && !pinEl) return;
  const pin = ensurePin();
  pin.hidden = !wanted;
  const label = inPortrait() ? 'Lay the journal sideways' : 'Back to the full spread';
  pin.title = label;
  pin.setAttribute('aria-label', label);
  const word = pin.querySelector('.sw-pin-word');
  if (word) word.textContent = inPortrait() ? 'sideways' : 'full screen';
}

// ---------------------------------------------------------------------------
// Entry point. main.ts calls this once at boot.
// ---------------------------------------------------------------------------

/**
 * Arms the landscape-first flow on phones. Historically this showed a one-off
 * portrait whisper; the name stays so main.ts needs no change. On tablets and
 * desktops it does nothing at all.
 */
export function initRotateNudge(opts: { canOffer?: () => boolean; pinHost?: HTMLElement } = {}): void {
  if (armed || !isPhone()) return;
  armed = true;
  if (opts.canOffer) offerAllowed = opts.canOffer;
  pinHost = opts.pinHost ?? null;
  declines = readDeclines();

  const onOrientationSettled = (): void => {
    syncPin();
    if (!inPortrait()) {
      hideOffer();
      hideTab();
    }
  };

  if (typeof matchMedia === 'function') {
    const mq = matchMedia('(orientation: portrait)');
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onOrientationSettled);
    }
  }
  window.addEventListener('resize', onOrientationSettled);

  // Every phone gets the same offer on its first natural upright tap.
  window.addEventListener('pointerdown', onGesture, { capture: true, passive: false });
  if (canLockLandscape()) {
    document.addEventListener('fullscreenchange', () => {
      // Entering counts too: the pin that asked for the room must leave the
      // moment the room is granted, whatever the orientation lock decides
      // (and however long it takes to decide).
      if (document.fullscreenElement) {
        syncPin();
      } else {
        // The system took us back (back gesture, swipe). Release cleanly and
        // wait for the next natural tap; no nagging on the way out.
        lockActive = false;
        try {
          (window.screen?.orientation as LockableOrientation | undefined)?.unlock?.();
        } catch {
          // Already released; nothing to tidy.
        }
        syncPin();
      }
    });
    // Coming back from another app: fullscreenchange may have fired while
    // the tab was hidden, so the pin re-checks the room on every return.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncPin();
    });
    syncPin();
  }
}
