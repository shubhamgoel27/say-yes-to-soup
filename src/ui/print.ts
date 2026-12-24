import { makePhotoArt } from '../art/albumart';
import type { PhotoDef } from './album';

/**
 * Chasca's print, the moment it is taken. The shutter used to be one line of
 * narration and a half-second white blink after the words closed; on the
 * Delhi roof in the storm a player saw nothing at all. Now the frame she just
 * caught slides in at the right edge as a small polaroid, develops out of
 * white, holds long enough to read her caption, then shrinks away toward the
 * journal, where it is already pasted into the Photos tab.
 *
 * Never input-blocking: you can walk while it shows, and any key or tap sends
 * it on early. Calm motion keeps the print still and only fades it.
 */

/** Develop, hold, tuck: ms. The whole thing stays under three seconds. */
export const PRINT_TIMING = { develop: 600, hold: 1700, tuck: 550 } as const;

export class PrintPop {
  private el: HTMLElement | null = null;
  private timers: number[] = [];
  private shownAt = 0;

  constructor(private root: HTMLElement) {
    // Any key or tap sends a showing print on its way (it never waits on
    // one), once it has developed: the Space that closed the shutter's line
    // must not throw away the print it caused.
    const away = () => {
      if (this.el && performance.now() - this.shownAt > PRINT_TIMING.develop) this.dismiss();
    };
    window.addEventListener('keydown', away);
    window.addEventListener('pointerdown', away);
  }

  get isShowing(): boolean {
    return this.el !== null;
  }

  /** Show `photo` as a fresh print. `calm`: no slide, no shrink, fades only. */
  show(photo: PhotoDef, calm: boolean) {
    this.dismiss(true);
    const el = document.createElement('figure');
    el.className = `print-pop${calm ? ' calm' : ''}`;
    el.setAttribute('aria-hidden', 'true');
    const art = document.createElement('div');
    art.className = 'print-art';
    const src = makePhotoArt(photo.art);
    if (src) {
      const copy = document.createElement('canvas');
      copy.width = src.width;
      copy.height = src.height;
      copy.getContext('2d')?.drawImage(src, 0, 0);
      art.appendChild(copy);
    }
    const cap = document.createElement('figcaption');
    cap.className = 'print-cap';
    cap.textContent = photo.caption;
    const tag = document.createElement('div');
    tag.className = 'print-tag';
    tag.textContent = 'tucked into the journal · Photos';
    el.append(art, cap, tag);
    this.root.appendChild(el);
    this.el = el;
    this.shownAt = performance.now();
    requestAnimationFrame(() => el.classList.add('in'));
    this.timers.push(window.setTimeout(() => el.classList.add('dev'), 30));
    this.timers.push(window.setTimeout(() => this.dismiss(), PRINT_TIMING.develop + PRINT_TIMING.hold));
  }

  /** Send it on now (a key, a tap): the tuck plays, or with `now`, nothing does. */
  dismiss(now = false) {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
    const el = this.el;
    if (!el) return;
    this.el = null;
    if (now) {
      el.remove();
      return;
    }
    el.classList.add('tuck');
    window.setTimeout(() => el.remove(), PRINT_TIMING.tuck);
  }
}
