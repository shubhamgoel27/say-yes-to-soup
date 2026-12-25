/**
 * Minigames that answer the finger. Every panel already plays by onDir and
 * onAction, the keys and the pad's star; on glass that made the gestures a
 * hand reaches for first (drag the net, circle the spoon, tap the card) do
 * nothing at all. A panel may now also take `onPoint`: where a finger is on
 * its art, as fractions of the canvas, in three phases. Panels translate a
 * point into the very onDir/onAction calls a key would make, so the rules,
 * the coaching and the forgiveness stay exactly where they were.
 *
 * Touch only. A desk's mouse keeps the compass (edges steer, the middle
 * acts), unchanged; keys and the star keep working while a finger points.
 */

import type { Dir } from '../../engine/input';

export type PointPhase = 'down' | 'move' | 'up';

export type Pointable = {
  /**
   * A finger at (u, v), 0..1 across and down the panel's art. Return true on
   * 'down' to own the whole touch (its moves and its lift follow); false
   * leaves the touch to the compass, as if the panel had no onPoint at all.
   * The return value of 'move' and 'up' is ignored.
   */
  onPoint?(u: number, v: number, phase: PointPhase): boolean;
};

/** Under this many scene px of travel, a touch is a tap, not a drag. */
export const TAP_SLOP = 10;

/** A touch's own record: where it began, how far it ever went. */
export class Touch {
  x0 = 0;
  y0 = 0;
  x = 0;
  y = 0;
  travel = 0;

  begin(x: number, y: number): void {
    this.x0 = this.x = x;
    this.y0 = this.y = y;
    this.travel = 0;
  }

  move(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.travel = Math.max(this.travel, Math.hypot(x - this.x0, y - this.y0));
  }

  get tapped(): boolean {
    return this.travel < TAP_SLOP;
  }
}

/** The quarter of a circle (dx, dy) points into, screen axes (y grows down). */
export function quadrant(dx: number, dy: number): Dir {
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
}

/**
 * A finger drawing circles around a centre, counted as turning: every
 * quarter turn clockwise is one stroke forward (+1), every quarter turn the
 * other way one stroke back (-1). It used to name the quarter the finger
 * entered, so a clean clockwise circle that set out from twelve o'clock
 * opened with "right" while the pot wanted "up", and was told it went the
 * wrong way round. Only turning counts now, from wherever the finger lands.
 * Too close to the centre the angle is noise: it is ignored, and the turn
 * picks up again from where the finger comes back out.
 */
export class CircleStir {
  private last: number | null = null;
  private turned = 0;

  constructor(
    private cx: number,
    private cy: number,
    private minR = 18,
  ) {}

  /** A new touch: where it lands is where the spoon is, not a stroke. */
  begin(x: number, y: number): void {
    this.last = this.far(x, y) ? Math.atan2(y - this.cy, x - this.cx) : null;
    this.turned = 0;
  }

  /** +1 for a quarter turn clockwise (screen axes), -1 for one the other way, else 0. */
  move(x: number, y: number): number {
    if (!this.far(x, y)) {
      this.last = null;
      return 0;
    }
    const a = Math.atan2(y - this.cy, x - this.cx);
    if (this.last !== null) {
      let d = a - this.last;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      this.turned += d;
    }
    this.last = a;
    const q = Math.PI / 2 - 1e-9; // a whole circle is four, rounding and all
    if (this.turned >= q) {
      this.turned -= Math.PI / 2;
      return 1;
    }
    if (this.turned <= -q) {
      this.turned += Math.PI / 2;
      return -1;
    }
    return 0;
  }

  private far(x: number, y: number): boolean {
    return Math.hypot(x - this.cx, y - this.cy) >= this.minR;
  }
}

/**
 * Strokes along one axis: every `step` px of travel in one sense is one
 * stroke. Reversing starts a fresh stroke the other way. Returns the strokes
 * this move made, positive for the axis's forward sense.
 */
export class AxisStrokes {
  private anchor = 0;

  constructor(private step = 22) {}

  begin(at: number): void {
    this.anchor = at;
  }

  move(at: number): number {
    const d = at - this.anchor;
    const n = Math.trunc(d / this.step);
    if (n !== 0) this.anchor += n * this.step;
    return n;
  }
}

/** The index of the point nearest (x, y) within `r`, or -1. */
export function nearestWithin(points: readonly { x: number; y: number }[], x: number, y: number, r: number): number {
  let best = -1;
  let bestD = r * r;
  points.forEach((p, i) => {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** Where a client point lands on a panel's art, as fractions, or null off it. */
export function pointOnArt(root: HTMLElement, clientX: number, clientY: number, clamp = false): [number, number] | null {
  const cv = root.querySelector<HTMLCanvasElement>('.g-stage canvas');
  if (!cv) return null;
  const r = cv.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  let u = (clientX - r.left) / r.width;
  let v = (clientY - r.top) / r.height;
  if (clamp) {
    u = Math.min(1, Math.max(0, u));
    v = Math.min(1, Math.max(0, v));
  } else if (u < 0 || u > 1 || v < 0 || v > 1) {
    return null;
  }
  return [u, v];
}

/**
 * The routing hook main.ts calls from a panel's pointerdown, before the
 * compass. A touch on the art that the panel claims is followed to its lift
 * (moves outside the art still count, clamped to its edge); anything else
 * returns false and the compass handles it exactly as before.
 */
export function routePoint(
  root: HTMLElement,
  panel: Pointable & { readonly isOpen: boolean },
  e: PointerEvent,
  late = false,
): boolean {
  if (e.pointerType !== 'touch' || !panel.onPoint || !panel.isOpen) return false;
  const at = pointOnArt(root, e.clientX, e.clientY);
  if (!at) return false;
  // `late`: the touch began on a painted key cap, which has already pressed
  // its key. A tap stays exactly that; only a finger that then travels
  // becomes a gesture, starting where it has got to (the stir's next-stroke
  // cap sits on the pot's rim, right where a circling finger sets out).
  let live = !late && panel.onPoint(at[0], at[1], 'down');
  if (!late && !live) return false;
  const id = e.pointerId;
  const x0 = e.clientX;
  const y0 = e.clientY;
  try {
    root.setPointerCapture(id);
  } catch {
    // Synthetic events carry no active pointer; the window listeners still follow it.
  }
  const follow = (ev: PointerEvent, phase: PointPhase) => {
    // A panel the touch just finished (a won run, a step away) hears no more of it.
    if (ev.pointerId !== id || !panel.isOpen) return;
    const p = pointOnArt(root, ev.clientX, ev.clientY, true);
    if (!p) return;
    if (!live) {
      if (phase !== 'move' || Math.hypot(ev.clientX - x0, ev.clientY - y0) < TAP_SLOP) return;
      live = !!panel.onPoint?.(p[0], p[1], 'down');
      return;
    }
    panel.onPoint?.(p[0], p[1], phase);
  };
  const onMove = (ev: PointerEvent) => follow(ev, 'move');
  const onEnd = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onEnd, true);
    window.removeEventListener('pointercancel', onEnd, true);
    // A cancelled touch (the system took it) ends where it was, without a lift.
    if (ev.type === 'pointerup') follow(ev, 'up');
  };
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onEnd, true);
  window.addEventListener('pointercancel', onEnd, true);
  return true;
}
