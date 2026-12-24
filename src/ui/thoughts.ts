/**
 * What the traveler thinks while sitting, written in Nani's hand just above
 * their head: each thought rises into view, drifts up a little and fades,
 * the way a thought does. It used to be a toast in the top corner, as far
 * from the person thinking it as the screen allows.
 *
 * Driven by the game's dt (a paused game holds its thought); reduced motion
 * keeps the fades and drops the drift.
 */

/** Seconds a thought lives: in, a long read, out. */
export const THOUGHT = { in: 0.6, life: 5.2, out: 1.2, drift: 20 } as const;

/** A thought's opacity and lift (px above its start) at age t. */
export function thoughtAt(t: number, calm: boolean): { a: number; y: number } {
  const a = t < THOUGHT.in ? t / THOUGHT.in : t > THOUGHT.life - THOUGHT.out ? Math.max(0, (THOUGHT.life - t) / THOUGHT.out) : 1;
  const k = Math.min(1, t / THOUGHT.life);
  // Up quickly as it arrives, then the slow drift.
  const y = calm ? 0 : THOUGHT.drift * (1 - (1 - k) * (1 - k));
  return { a, y };
}

const CSS = `
.sit-thought { position: absolute; transform: translate(-50%, -100%); max-width: 300px; width: max-content;
  text-align: center; pointer-events: none;
  font-family: var(--hand, 'Caveat', cursive); font-weight: 600; font-size: calc(23px * var(--ui-k, 1)); line-height: 1.1;
  color: var(--ink, #2b2118); text-shadow: 0 0 3px #f4ead6, 0 0 8px #f4ead6, 0 0 14px rgba(244,234,214,0.85); }
`;

type Live = { el: HTMLElement; t: number; leaving: boolean };

export class SitThoughts {
  private live: Live[] = [];

  constructor(
    private layer: HTMLElement,
    private calm: () => boolean,
  ) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  /** A new thought; the one before it, if still up, steps aside upward. */
  show(text: string) {
    for (const l of this.live) l.t = Math.max(l.t, THOUGHT.life - THOUGHT.out);
    const el = document.createElement('div');
    el.className = 'sit-thought';
    el.textContent = text;
    el.style.opacity = '0';
    this.layer.appendChild(el);
    this.live.push({ el, t: 0, leaving: false });
  }

  /** Standing up: whatever was being thought fades at once. */
  clear() {
    for (const l of this.live) {
      l.leaving = true;
      l.t = Math.max(l.t, THOUGHT.life - 0.3);
    }
  }

  /** The thinker's head, in layer pixels. */
  tick(dt: number, head: [number, number]) {
    const calm = this.calm();
    for (const l of this.live) {
      l.t += dt;
      const { a, y } = thoughtAt(l.t, calm);
      l.el.style.opacity = a.toFixed(3);
      l.el.style.left = `${head[0].toFixed(1)}px`;
      l.el.style.top = `${(head[1] - 6 - y).toFixed(1)}px`;
    }
    this.live = this.live.filter((l) => {
      if (l.t < THOUGHT.life) return true;
      l.el.remove();
      return false;
    });
  }

  /** Any thought still on screen. */
  get active(): boolean {
    return this.live.length > 0;
  }

  /** The thoughts on screen now, newest last (for the dev snapshot). */
  texts(): string[] {
    return this.live.map((l) => l.el.textContent ?? '');
  }
}
