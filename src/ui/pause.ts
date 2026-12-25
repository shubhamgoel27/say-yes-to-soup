import type { Dir } from '../engine/input';
import type { AudioBus } from '../engine/audio';
import { CHAPTERS, NODES } from '../content/world';
import { ROUTE } from '../content/route';
import { goSideways, isCoarseTouch, isPhone, keysOrTaps, lastDevice, looksFullscreen, sidewaysRow } from './responsive';
import { buzz, canBuzz } from './haptic';

/**
 * The pause menu: a page torn from the journal, because every surface here is.
 * Esc or Start breathes the game out; Resume breathes it back in. Settings are
 * the cozy-canon set: three volume sliders, text speed, reduce motion,
 * fullscreen. Credits are part of the game, not a chore, and once the journal
 * is full they stop being a licence card and become the end of a journey.
 */

/** Just enough of the GameState to ask one question. */
type FlagSource = { has(flag: string): boolean; pageCount?(): number };
let flags: FlagSource | null = null;

/**
 * The engine constructs this menu without a GameState. The album is built one
 * line earlier and does have one, so it lends it here at boot; that is the
 * whole reason the credits can tell a half-filled journal from a full one.
 */
export function lendFlags(src: FlagSource) {
  flags = src;
}

/**
 * Once the journal is full, the credits are pages in the closing book, not
 * a card here. The album owns that book and lends a way to open it.
 */
let creditsBook: (() => void) | null = null;
export function lendCreditsBook(open: () => void) {
  creditsBook = open;
}

const journeyDone = () => flags?.has('story.end') ?? false;

/** Whether this browser lets a page go fullscreen at all (iPhone Safari does not). */
const canFullscreen = () =>
  typeof document.documentElement.requestFullscreen === 'function' && document.fullscreenEnabled !== false;

// ------------------------------------------------------------ the games shelf
//
// Every hands-on thing the journey taught, offered again from the pause menu
// once it has been done once. Selection hands the start flag back to the
// engine, which runs it down the exact replay path a villager's own offer
// takes: replay.mode set, the how-to card, no narration at the end, only joy.

export type ReplayGame = { flag: string; title: string; chapter: string; doneFlag: string };

/**
 * Which flag proves a game was won: its doneNode narration always clears the
 * start flag and sets the game's durable done flag as its FIRST `set:`
 * effect (pallay.done for the loom, c2.ride.done for the caballito, c7.sail.ok
 * for the ngalawa). The replay arms in dialogue gate on exactly these flags,
 * so the shelf and the villagers can never disagree about what counts as won.
 * A test in tests/metagame.test.ts holds the convention honest.
 */
export const REPLAY_GAMES: ReplayGame[] = CHAPTERS.flatMap((c) => {
  const stop = ROUTE.find((r) => r.id === c.id);
  return (c.games ?? [])
    .filter((g) => g.replayable !== false)
    .flatMap((g) => {
      const done = (NODES[g.doneNode]?.effects ?? []).find((e) => e.startsWith('set:'));
      if (!done) return [];
      return [{
        flag: g.flag,
        title: g.title ?? g.flag,
        chapter: stop?.name ?? c.id,
        doneFlag: done.slice('set:'.length),
      }];
    });
});

/** The games this journey has actually won, in chapter order. */
export function wonGames(src: FlagSource): ReplayGame[] {
  return REPLAY_GAMES.filter((g) => src.has(g.doneFlag));
}

type Prefs = {
  textSpeed: 'cozy' | 'brisk' | 'instant';
  reduceMotion: boolean;
  textSize: 'normal' | 'large';
  /** Touch walking: the floating stick, or the four-button cluster. */
  walkControl: 'stick' | 'buttons';
  /** A tiny buzz for the small joys, where the phone can (haptic.ts). */
  buzz: boolean;
};
const PREFS_KEY = 'soup.prefs';

function loadPrefs(): Prefs {
  // On the very first boot the OS-level preference seeds the calm toggle;
  // once anything has been saved, the player's explicit choice wins.
  const osCalm =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const defaults: Prefs = { textSpeed: 'cozy', reduceMotion: osCalm, textSize: 'normal', walkControl: 'stick', buzz: true };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return { ...defaults, reduceMotion: false, ...JSON.parse(raw) };
  } catch {
    /* defaults */
  }
  return defaults;
}

export const TEXT_CPS: Record<Prefs['textSpeed'], number> = { cozy: 60, brisk: 110, instant: 2000 };

type Screen = 'menu' | 'settings' | 'help' | 'credits' | 'games';

type Hooks = {
  onTextSpeed: (cps: number) => void;
  onToTitle: () => void;
  onClosed?: () => void;
  /** A won game chosen from the shelf: the engine reopens it the way a
   * villager's own replay offer would, replay.mode and all. */
  onReplay?: (flag: string) => void;
  /** "The journal" chosen: the menu closes and the engine opens the book. */
  onJournal?: () => void;
  /** Save the journey now; false when the browser would not keep it. */
  /** Save now; 'ok', 'lost' (the browser will not keep it), or 'elsewhere'
   * (another window holds this journal and this one stopped saving). */
  saveNow?: () => 'ok' | 'lost' | 'elsewhere' | null;
};

/** The controls card, in the words of whatever is holding the game. */
function HELP_ROWS(): [string, string][] {
  const desk: [string, string][] = [
    ['Walk', 'arrows / WASD / stick / click a spot'],
    ['Talk, touch, sit', 'Space / Z / A / click it'],
    ['The journal', 'J / Tab / Y'],
    ['Ask the thread', 'N, once the band is on your wrist'],
    ['Pause', 'Esc / Start'],
    ['Mute', 'M'],
  ];
  const glass: [string, string][] = [
    ['Walk', 'the stick, or tap a spot'],
    ['Talk, touch, sit', '&#10022;, or tap them'],
    ['The journal', '&#9998;'],
    ['Ask the thread', '&#10547;, once the band is on your wrist'],
    ['Pause', '&#9776;'],
    ['Volume', 'Settings'],
  ];
  // A gamepad in hand: its own buttons, not a keyboard's.
  const pad: [string, string][] = [
    ['Walk', 'the stick or the d-pad'],
    ['Talk, touch, sit', 'A'],
    ['Back', 'B'],
    ['The journal', 'Y'],
    ['Ask the thread', 'X, once the band is on your wrist'],
    ['Pause', 'Start'],
  ];
  if (lastDevice() === 'pad') return pad;
  return isCoarseTouch() ? glass : desk;
}

export class PauseMenu {
  private screen: Screen = 'menu';
  private cursor = 0;
  private prefs: Prefs = loadPrefs();
  /** While true, "Back to title" is hidden (opened from the title itself). */
  private fromTitle = false;
  /** Opened straight onto a page (Settings from the title, the credits after
   * the closing book): backing out closes, rather than landing on "A rest",
   * a menu the player never passed through. */
  private direct = false;
  /** What the pause card says about the save: written, refused, or nothing (the title). */
  private saved: 'ok' | 'lost' | 'elsewhere' | null = null;

  constructor(
    private root: HTMLElement,
    private audio: AudioBus,
    private hooks: Hooks,
  ) {
    this.applyPrefs();
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(screen: Screen = 'menu', fromTitle = false) {
    this.screen = screen;
    this.fromTitle = fromTitle;
    this.direct = screen !== 'menu';
    this.cursor = 0;
    this.root.hidden = false;
    // A rest is a safe place to stop: the journey is written down the moment
    // the menu opens, and the card says so in one quiet line.
    this.saved = !fromTitle && this.hooks.saveNow ? this.hooks.saveNow() : null;
    // The entrance animation belongs to opening, not to every re-render:
    // render() rebuilds the card on each cursor move, and replaying the
    // book-open there made the whole panel flicker on every arrow press.
    this.justOpened = true;
    this.render();
  }

  /** Redraw in place, for a change made from outside (the M key). */
  refresh() {
    if (this.isOpen) this.render();
  }

  /** True for exactly the first render after open(); gates the entrance. */
  private justOpened = false;

  close() {
    this.root.hidden = true;
    this.hooks.onClosed?.();
  }

  private savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      /* private browsing */
    }
    this.applyPrefs();
  }

  private applyPrefs() {
    this.hooks.onTextSpeed(TEXT_CPS[this.prefs.textSpeed]);
    document.body.classList.toggle('reduce-motion', this.prefs.reduceMotion);
    document.body.classList.toggle('text-large', this.prefs.textSize === 'large');
    document.body.classList.toggle('walk-buttons', this.prefs.walkControl === 'buttons');
    document.body.classList.toggle('buzz-off', !this.prefs.buzz);
  }

  // ---------------------------------------------------------------- items

  private menuItems() {
    // The phone's standing offer to lay the journal sideways, once the first
    // ask has been declined (it was a fifth button stacked on the pad).
    const sideways = this.fromTitle ? null : sidewaysRow();
    const items: { label: string; act: () => void }[] = [
      { label: this.fromTitle ? 'Back' : 'Keep walking', act: () => this.close() },
      ...(sideways ? [{ label: sideways.label, act: () => { this.close(); sideways.act(); } }] : []),
      // The journal from the rest: on glass the menu button is easier to
      // find than the pencil, and on a desk J is not on the card at all.
      ...(!this.fromTitle && this.hooks.onJournal
        ? [{ label: 'The journal', act: () => { this.close(); this.hooks.onJournal?.(); } }]
        : []),
      { label: 'Settings', act: () => this.goto('settings') },
      { label: 'How to play', act: () => this.goto('help') },
      // Once the journal is full this stops being a licence card, and the menu
      // says so, because otherwise nothing in the game ever points here.
      {
        label: journeyDone() ? 'The end of it' : 'Credits',
        // A finished journey reopens the book's own credits pages in play;
        // from the title (no world behind it) the card still serves.
        act: () => {
          if (journeyDone() && creditsBook && !this.fromTitle) {
            this.close();
            creditsBook();
          } else this.goto('credits');
        },
      },
    ];
    // The games shelf earns its row with the first game won, and only while
    // actually playing: opened from the title there is no world to return to.
    if (!this.fromTitle && flags && wonGames(flags).length > 0) {
      // Just before the credits row, wherever the journal row put it.
      items.splice(items.length - 1, 0, { label: 'Play a game again', act: () => this.goto('games') });
    }
    if (!this.fromTitle) {
      items.push({ label: 'Rest here (back to title)', act: () => { this.close(); this.hooks.onToTitle(); } });
    }
    return items;
  }

  /** The games shelf's rows: every won game, grouped by the route's order. */
  private gamesItems() {
    const won = flags ? wonGames(flags) : [];
    return won.map((g) => ({
      // A small star marks a hard telling done properly, once, cleanly.
      label: flags?.has(`hard.${g.flag}`) ? `${g.title} ✶` : g.title,
      tag: g.chapter,
      act: () => {
        this.close();
        this.hooks.onReplay?.(g.flag);
      },
    }));
  }

  private settingsItems() {
    const pct = (v: number) => Math.round(v * 10);
    // Ten cells of one fixed width: two different glyphs for full and empty
    // (▋ and ░) set at different widths, so a bar that was not full drew
    // wider or narrower than its neighbours.
    const bar = (v: number) => {
      const n = pct(v);
      const cells = Array.from({ length: 10 }, (_, i) => `<i class="p-cell${i < n ? ' on' : ''}" style="--i:${i}"></i>`).join('');
      return `<span class="p-bar" role="img" aria-label="${n} of 10">${cells}</span>`;
    };
    const speedNames: Record<Prefs['textSpeed'], string> = {
      cozy: 'cozy', brisk: 'brisk', instant: 'instant',
    };
    return [
      {
        label: 'Music',
        value: () => bar(this.audio.mix.music),
        adjust: (d: number) => this.audio.setMix('music', this.audio.mix.music + d * 0.1),
      },
      {
        label: 'Sounds',
        value: () => bar(this.audio.mix.sfx),
        adjust: (d: number) => {
          this.audio.setMix('sfx', this.audio.mix.sfx + d * 0.1);
          this.audio.blip();
        },
      },
      {
        label: 'Ambience',
        value: () => bar(this.audio.mix.ambience),
        adjust: (d: number) => this.audio.setMix('ambience', this.audio.mix.ambience + d * 0.1),
      },
      {
        label: 'All sound',
        // M is a key; a touch screen or a gamepad has none to press, so the
        // cap is drawn only for a keyboard.
        value: () =>
          (this.audio.muted ? 'muted' : 'on') +
          (isCoarseTouch() || lastDevice() === 'pad' ? '' : ' <span class="p-key" title="the M key">M</span>'),
        adjust: () => void this.audio.toggleMute(),
      },
      {
        label: 'Text speed',
        value: () => speedNames[this.prefs.textSpeed],
        adjust: (d: number) => {
          const order: Prefs['textSpeed'][] = ['cozy', 'brisk', 'instant'];
          const i = (order.indexOf(this.prefs.textSpeed) + d + order.length) % order.length;
          this.prefs.textSpeed = order[i] ?? 'cozy';
          this.savePrefs();
        },
      },
      {
        label: 'Text size',
        value: () => (this.prefs.textSize === 'large' ? 'large' : 'normal'),
        adjust: () => {
          this.prefs.textSize = this.prefs.textSize === 'large' ? 'normal' : 'large';
          this.savePrefs();
        },
      },
      {
        label: 'Reduce motion',
        value: () => (this.prefs.reduceMotion ? 'on' : 'off'),
        adjust: () => {
          this.prefs.reduceMotion = !this.prefs.reduceMotion;
          this.savePrefs();
        },
      },
      // Touch screens only: which control owns the lower-left thumb. The
      // row would be a riddle on a keyboard, so fine pointers never see it.
      ...(isCoarseTouch()
        ? [
            {
              label: 'Walking',
              value: () => (this.prefs.walkControl === 'buttons' ? 'buttons' : 'stick'),
              adjust: () => {
                this.prefs.walkControl = this.prefs.walkControl === 'buttons' ? 'stick' : 'buttons';
                this.savePrefs();
              },
            },
          ]
        : []),
      // Only where a phone can buzz at all (not iOS Safari): a row that does
      // nothing when tapped is a broken promise. Reduce motion quiets it too.
      ...(isCoarseTouch() && canBuzz()
        ? [
            {
              label: 'Gentle buzz',
              value: () => (!this.prefs.buzz ? 'off' : this.prefs.reduceMotion ? 'resting' : 'on'),
              adjust: () => {
                this.prefs.buzz = !this.prefs.buzz;
                this.savePrefs();
                buzz('tick');
              },
            },
          ]
        : []),
      // An iPhone has no fullscreen for pages at all; there the row only ever
      // said "off" and did nothing when tapped, so it is left out.
      ...(canFullscreen()
        ? [
            {
              label: 'Fullscreen',
              // itch's Fullscreen button fills the screen from the page around
              // the game, so this document never sees a fullscreen element
              // there; the row used to read "off" while the game filled the glass.
              value: () => (looksFullscreen() ? 'on' : 'off'),
              adjust: () => {
                if (document.fullscreenElement) void document.exitFullscreen();
                // Full, but not this page's doing (itch's button, the browser's
                // own): only that button or Esc can leave it, and there is
                // nothing fuller to enter.
                else if (looksFullscreen()) return;
                // On a phone the room and the landscape lock travel together;
                // elsewhere fullscreen alone is the whole ask.
                else if (isPhone()) void goSideways();
                else void document.documentElement.requestFullscreen?.();
                setTimeout(() => this.render(), 150);
              },
            },
          ]
        : []),
    ];
  }

  private goto(screen: Screen) {
    this.screen = screen;
    this.cursor = 0;
    this.render();
  }

  // ---------------------------------------------------------------- input

  onDir(dir: Dir) {
    if (this.screen === 'menu' || this.screen === 'games') {
      const n = this.screen === 'menu' ? this.menuItems().length : this.gamesItems().length;
      if (n === 0) return;
      if (dir === 'up') this.cursor = (this.cursor + n - 1) % n;
      else if (dir === 'down') this.cursor = (this.cursor + 1) % n;
      this.render();
    } else if (this.screen === 'settings') {
      const items = this.settingsItems();
      if (dir === 'up') this.cursor = (this.cursor + items.length - 1) % items.length;
      else if (dir === 'down') this.cursor = (this.cursor + 1) % items.length;
      else items[this.cursor]?.adjust(dir === 'right' ? 1 : -1);
      this.render();
    } else if (dir === 'up' || dir === 'down') {
      // How to play and the credits have no cursor: the arrows read down
      // the card instead, so a keyboard or a pad reaches the lines below the
      // fold on a short window (the thanks, the licences, the last word).
      const card = this.root.querySelector<HTMLElement>('.p-card');
      card?.scrollBy?.({ top: dir === 'down' ? 80 : -80, behavior: 'smooth' });
    }
  }

  onAction() {
    if (this.screen === 'menu') this.menuItems()[this.cursor]?.act();
    else if (this.screen === 'games') this.gamesItems()[this.cursor]?.act();
    else if (this.screen === 'settings') this.settingsItems()[this.cursor]?.adjust(1), this.render();
    else this.onBack();
  }

  onBack() {
    if (this.screen === 'menu' || this.direct) this.close();
    else this.goto('menu');
  }

  // ---------------------------------------------------------------- render

  private render() {
    let body = '';
    if (this.screen === 'menu') {
      body = `<div class="p-menu">${this.menuItems()
        .map((it, i) => {
          // The journal's line carries its folio, as the cover's contents do.
          const pages = it.label === 'The journal' ? flags?.pageCount?.() : undefined;
          const folio =
            pages !== undefined
              ? `<span class="p-lead" aria-hidden="true"></span><span class="p-folio">p.&nbsp;${pages}</span>`
              : '';
          return `<div class="p-opt${i === this.cursor ? ' sel' : ''}"><span class="p-opt-lab">${it.label}</span>${folio}</div>`;
        })
        .join('')}</div>${
        `<div class="p-hint-line">${keysOrTaps('&#8593;&#8595; choose &nbsp;&middot;&nbsp; Space opens &nbsp;&middot;&nbsp; Esc back', 'tap a line; tap beside the page to go back')}</div>` +
        (this.saved === 'ok'
          ? '<div class="p-saved">the journal is saved; you can put it down here</div>'
          : this.saved === 'lost'
            ? '<div class="p-saved lost">this browser is not keeping the journal right now</div>'
            : this.saved === 'elsewhere'
              ? '<div class="p-saved lost">another window has this journal now; reload to carry on from there</div>'
              : '')
      }`;
    } else if (this.screen === 'games') {
      // The games shelf: every won game with the village that taught it.
      // The .p-menu wrapper matters: rows keep the menu's hover-and-click
      // steering, and a stray click on the paper does not turn the page.
      let lastChapter = '';
      const rows = this.gamesItems()
        .map((it, i) => {
          const head =
            it.tag !== lastChapter ? `<div class="p-g-chapter">${it.tag}</div>` : '';
          lastChapter = it.tag;
          return `${head}<div class="p-opt p-g-row${i === this.cursor ? ' sel' : ''}"><span class="p-opt-lab">${it.label}</span></div>`;
        })
        .join('');
      // Once every hard telling on the route is done clean, the shelf says
      // so in Nani's hand; until then it keeps the secret.
      const hardSet = CHAPTERS.flatMap((c) => c.games ?? []).filter(
        (g) => g.hardHow && g.replayable !== false,
      );
      const everyStar =
        flags !== null && hardSet.length > 0 && hardSet.every((g) => flags!.has(`hard.${g.flag}`));
      const allLine = everyStar
        ? '<div class="p-g-all">every telling, done properly &#10038;</div>'
        : '';
      body = `<div class="p-menu p-games">${rows}${allLine}
        <div class="p-hint-line">no lesson this time, nothing to keep &nbsp; &middot; &nbsp; ${keysOrTaps('Esc back', 'tap beside the page to go back')}</div></div>`;
    } else if (this.screen === 'settings') {
      body = `<div class="p-settings">${this.settingsItems()
        .map(
          (it, i) => `<div class="p-row${i === this.cursor ? ' sel' : ''}">
            <span class="p-label">${it.label}</span>
            <span class="p-value">${it.value()}</span>
          </div>`,
        )
        .join('')}
        <div class="p-hint-line">${keysOrTaps(
          '&#8592;&#8594; adjust &nbsp; Esc back',
          'tap a row&rsquo;s left or right half to adjust &nbsp;&middot;&nbsp; tap beside the page to go back',
        )}</div></div>`;
    } else if (this.screen === 'help') {
      body = `<div class="p-help">
        ${HELP_ROWS().map(([k, v]) => `<div class="p-row"><span class="p-label">${k}</span><span class="p-value">${v}</span></div>`).join('')}
        <div class="p-note">Nani&rsquo;s actual instructions: say yes to soup, ask about the bread,
        and if someone corrects you, thank them twice. Walk slowly. That is the whole trick.</div>
        <div class="p-hint-line">${keysOrTaps('Esc back', 'tap beside the page to go back')}</div>
      </div>`;
    } else {
      // The subtitle is the one line here that is allowed to change, because
      // it is the only line that was ever a fact about the player.
      const done = journeyDone();
      body = `<div class="p-credits">
        <p class="p-c-head">Say Yes to Soup</p>
        <p>${done ? 'a journal, full' : 'a journal, half full'}</p>
        ${
          done
            ? `<p class="end-envoi">Eleven villages, one grandmother, one book she left half written and you did not.
               Nobody hurried you and you did not hurry. That was the whole assignment.</p>`
            : ''
        }
        <p class="p-c-thanks">Special thanks. To Angli, whose everyday habit of bringing
        different cultures to one table sparked this game.
        And to Nishant, who helped shape the game, its villages, and the
        traveler&rsquo;s long arc home.</p>
        <p class="p-c-sec">Every village in this game is fictional; the texture is researched,
        and corrections from people who know these places are welcome.</p>
        <p class="p-c-sec">Type set in Fraunces, Literata &amp; Caveat (OFL, Google Fonts).
        Paper &amp; cloth textures from ambientCG (CC0). Ornaments from FreeSVG (CC0).
        Nani&rsquo;s star charts are Urania&rsquo;s Mirror, Sidney Hall, 1825 (public domain);
        the kitchen fish print is Utagawa Hiroshige, from Uozukushi (The Met, CC0);
        the pasted mango is a USDA pomological watercolor, D. G. Passmore, 1907 (public domain).
        Everything else, the art, the music, the weather and the gulls, is cooked
        fresh by the game at runtime.</p>
        <p class="p-c-sec">Made with love, and with soup.</p>
        ${done ? '<p class="end-envoi end-last-word">The pot is still on. It is always on. Come back whenever.</p>' : ''}
        <div class="p-hint-line">${keysOrTaps('Esc back', 'tap beside the page to go back')}</div>
      </div>`;
    }
    const title =
      this.screen === 'menu'
        ? 'A rest'
        : this.screen === 'games'
          ? 'Again, for the joy of it'
          : this.screen === 'settings'
            ? 'Settings'
            : this.screen === 'help'
              ? 'How to play'
              : journeyDone()
                ? 'The end of it'
                : 'Credits';
    // A rebuilt card resets its own scroll; carry the reading position over
    // so adjusting a low setting does not bounce the list back to the top.
    const prevScroll = this.root.querySelector('.p-card')?.scrollTop ?? 0;
    this.root.innerHTML = `
      <div class="p-card${this.justOpened ? ' opening' : ''}">
        <div class="p-title">${title}</div>
        ${body}
      </div>`;
    this.justOpened = false;
    const card = this.root.querySelector('.p-card') as HTMLElement | null;
    if (!card) return;
    if (prevScroll > 0) card.scrollTop = prevScroll;
    this.keepCursorVisible(card);
  }

  /**
   * The keyboard cursor never walks off the paper. On a long shelf (twenty
   * two games at 1280x800 runs past the card) the card scrolls just enough
   * to show the selected row, with its chapter heading when it starts one;
   * the last row brings the foot of the card along, so the closing lines
   * (and Nani's "every telling" when it is earned) are read, not hidden.
   */
  private keepCursorVisible(card: HTMLElement) {
    if (card.scrollHeight <= card.clientHeight) return;
    const sel = card.querySelector('.p-opt.sel, .p-row.sel') as HTMLElement | null;
    if (!sel) return;
    const rows = card.querySelectorAll('.p-opt, .p-row');
    if (rows.length > 0 && rows[rows.length - 1] === sel) {
      card.scrollTop = card.scrollHeight;
      return;
    }
    if (rows.length > 0 && rows[0] === sel) {
      card.scrollTop = 0;
      return;
    }
    const head = sel.previousElementSibling;
    const topEl = head && head.classList.contains('p-g-chapter') ? (head as HTMLElement) : sel;
    const box = card.getBoundingClientRect();
    const pad = 10;
    const top = topEl.getBoundingClientRect().top;
    const bottom = sel.getBoundingClientRect().bottom;
    if (top < box.top + pad) card.scrollTop -= box.top + pad - top;
    else if (bottom > box.bottom - pad) card.scrollTop += bottom - (box.bottom - pad);
  }
}
