import { TILE } from './config';

/**
 * Who a click was aimed at. Pure, so the tests can hold it without a page.
 *
 * A figure is drawn about a tile and a half tall: its cell, and the head and
 * hat up in the cell above. The eye clicks the drawn body, so that is what is
 * tested first. But a hand is slower than a wanderer: Justina took one step
 * between the moment the player aimed at her and the moment the button went
 * down, the click landed on the grass she had just left, and the walk ended
 * beside her, facing nowhere, with no talk (g3 desk-32, f3 with Rosa). So a
 * click on the body someone was drawn in a moment ago, or a near miss by a
 * few pixels, still means them.
 */

export type AimBody<T> = {
  who: T;
  /** Where the body is drawn now: its cell's top-left, in world px. */
  at: [number, number];
  /** The cells its last steps left, and how many ms ago each, if it just
   * moved. Leave it out for someone walking with purpose (a scene's walk to
   * its mark): a click on the floor behind them is a click on the floor. */
  left?: { cell: [number, number]; ago: number }[];
  /** Knee-high and agreeable (the dog): drawn inside its own cell, and it
   * yields any click that also lands on a person. "TALK TO THE BOY." */
  small?: boolean;
};

/** How long a body is still "there" after stepping off, in ms: a hand's lag. */
export const AIM_LAG_MS = 650;
/** ...and only while they are still within this many cells of it. */
export const AIM_NEAR = 2;
/** A near miss still counts within this many world px of the drawn body. */
export const AIM_SLOP = 3;

/** The drawn body's box, from the top of the hat to the feet (a small one
 * stands inside its own cell). */
function inBody(wx: number, wy: number, x: number, y: number, slop: number, small = false): boolean {
  const top = small ? y + 2 : y - 13;
  return wx >= x + 2 - slop && wx <= x + TILE - 2 + slop && wy >= top - slop && wy <= y + TILE + slop;
}

const centreDist = (wx: number, wy: number, x: number, y: number) =>
  Math.abs(wx - (x + TILE / 2)) + Math.abs(wy - (y + TILE / 2));

export function aimedAt<T>(wx: number, wy: number, bodies: AimBody<T>[]): T | undefined {
  // 1. The body drawn under the pointer, nearest centre first.
  // 2. The place someone was drawn a moment ago.
  // 3. A near miss on someone drawn now.
  const tiers: ((b: AimBody<T>) => [number, number] | null)[] = [
    (b) => (inBody(wx, wy, b.at[0], b.at[1], 0, b.small) ? b.at : null),
    (b) => {
      for (const l of b.left ?? []) {
        if (l.ago > AIM_LAG_MS) continue;
        // Still near it: an ambler a step or two on, not someone striding past.
        if (Math.abs(b.at[0] / TILE - l.cell[0]) + Math.abs(b.at[1] / TILE - l.cell[1]) > AIM_NEAR) continue;
        const lx = l.cell[0] * TILE;
        const ly = l.cell[1] * TILE;
        if (inBody(wx, wy, lx, ly, 0, b.small)) return [lx, ly];
      }
      return null;
    },
    (b) => (inBody(wx, wy, b.at[0], b.at[1], AIM_SLOP, b.small) ? b.at : null),
  ];
  for (const tier of tiers) {
    let best: T | undefined;
    let bestD = Infinity;
    let bestSmall = true;
    for (const b of bodies) {
      const at = tier(b);
      if (!at) continue;
      const d = centreDist(wx, wy, at[0], at[1]);
      const small = !!b.small;
      // A person under the pointer outranks the dog, however close its centre.
      if (best !== undefined && small && !bestSmall) continue;
      if (best === undefined || (bestSmall && !small) || d < bestD) {
        bestSmall = small;
        best = b.who;
        bestD = d;
      }
    }
    if (best !== undefined) return best;
  }
  return undefined;
}

/**
 * How far from a small ground thing's drawn heart a click still means it, in
 * world px: most of a tile. A glinting mound is drawn small and low in its
 * cell, and a click a little under it landed on the path below; the walk
 * ended beside the mound and the dig waited for a second press (r3 fresh).
 */
export const THING_REACH = 13;
/** How far below its cell's centre a mound's heart is drawn, in world px. */
export const MOUND_DROP = 4;

/**
 * The small ground thing (an undug mound) a click at (wx, wy) means: the
 * nearest whose drawn heart is within reach, or null. A person drawn under
 * the pointer keeps the click unless it lands on the thing itself, in its
 * own half-tile, since a head drawn over a mound row is the larger target.
 */
export function thingAimed(
  wx: number,
  wy: number,
  cells: [number, number][],
  personThere = false,
): [number, number] | null {
  const reach = personThere ? TILE / 2 : THING_REACH;
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (const [x, y] of cells) {
    const d = Math.hypot(wx - (x * TILE + TILE / 2), wy - (y * TILE + TILE / 2 + MOUND_DROP));
    if (d <= reach && d < bestD) {
      best = [x, y];
      bestD = d;
    }
  }
  return best;
}
