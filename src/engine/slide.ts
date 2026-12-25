import { DIR_VEC, type Dir } from './input';

/**
 * Held keys slip round single small things. Pure, so the tests can hold it.
 *
 * Walking with the keys, a lone rock, a cactus or a tree in the line of
 * travel stopped the player dead: a knock, a lean, and a fiddly two-key
 * shuffle round something one tile wide (g1 at the pass and down La
 * Bajada, g3 on the terraces). A held direction into such a thing now steps
 * one cell aside and carries on past it, the way feet do.
 *
 * Only a thing exactly one cell across the line of travel counts: the cells
 * either side of it must be open ground. A wall, a fence, a house, a stall
 * row, anything two or more cells wide, stays exactly as solid as it was,
 * so leaning on it still knocks. Nothing slides into a doorway or onto a
 * cell somebody holds.
 *
 * Loose things are the exception to "one cell across": a tree with a brick
 * stack at its foot, or a villager standing beside a pot, is a small clump
 * in open ground, not a wall, and a held key into it stopped dead east of
 * Rosa's house (r3 fresh). A clump of a few loose things, nothing structural
 * touching it, is walked round on whichever side it ends sooner, one
 * sidestep per knock, always onto open ground, never through a corner.
 * A seat is never slid past: the knock is how you come to face it.
 */
export type SlideGround = {
  /** Map collision only: walls, props, water. */
  solid(x: number, y: number): boolean;
  /** Can the player step onto this cell right now (no body, no door)? */
  free(x: number, y: number): boolean;
  /** A free-standing thing feet go round: a tree, a rock, a pot, a stack, a
   * standing body. Never a wall, a fence, a building or the ground itself. */
  loose?(x: number, y: number): boolean;
  /** Something a walker may be walking up to on purpose (a seat): the knock
   * stands, so Space can take it. */
  meant?(x: number, y: number): boolean;
};

/** The most cells a clump of loose things may hold and still be walked round. */
const CLUMP_MAX = 4;
/** The most sidesteps the way round may take before the line ahead opens. */
const REACH = 2;

/** Is the solid thing at (x, y) a small clump of loose things in open ground? */
function looseClump(g: SlideGround, x: number, y: number): boolean {
  if (!g.loose) return false;
  const seen = new Set([`${x},${y}`]);
  const queue: [number, number][] = [[x, y]];
  for (let i = 0; i < queue.length; i++) {
    const [cx, cy] = queue[i]!;
    if (!g.loose(cx, cy)) return false;
    for (const [sx, sy] of Object.values(DIR_VEC)) {
      const nx = cx + sx;
      const ny = cy + sy;
      if (seen.has(`${nx},${ny}`) || !g.solid(nx, ny)) continue;
      seen.add(`${nx},${ny}`);
      if (seen.size > CLUMP_MAX) return false;
      queue.push([nx, ny]);
    }
  }
  return true;
}

const PERP: Record<Dir, [Dir, Dir]> = {
  up: ['left', 'right'],
  down: ['left', 'right'],
  left: ['up', 'down'],
  right: ['up', 'down'],
};

/**
 * The sidestep for a held `dir` from `at`, or null to knock as usual.
 * `prefer` breaks a tie between the two sides (the side the walker last
 * moved toward reads as the natural one).
 */
export function slideAround(g: SlideGround, at: [number, number], dir: Dir, prefer?: Dir | null): Dir | null {
  const [x, y] = at;
  const [dx, dy] = DIR_VEC[dir];
  const ox = x + dx;
  const oy = y + dy;
  if (!g.solid(ox, oy) || g.meant?.(ox, oy)) return null;
  const [a, b] = PERP[dir];
  // One cell across: open ground on both of its flanks.
  const flank = (s: Dir) => {
    const [sx, sy] = DIR_VEC[s];
    return !g.solid(ox + sx, oy + sy);
  };
  const lone = flank(a) && flank(b);
  if (!lone && !looseClump(g, ox, oy)) return null;
  // How many sidesteps a side takes: the first cell across where the line
  // ahead opens, with every cell the walker passes free now and the open
  // cell past the thing free too, so the next held step carries on. Null
  // when that side does not open within reach.
  const steps = (s: Dir): number | null => {
    const [sx, sy] = DIR_VEC[s];
    for (let k = 1; k <= (lone ? 1 : REACH); k++) {
      if (!g.free(x + sx * k, y + sy * k)) return null;
      if (!g.solid(ox + sx * k, oy + sy * k)) return g.free(ox + sx * k, oy + sy * k) ? k : null;
    }
    return null;
  };
  const sides = ([a, b] as Dir[]).filter((s) => steps(s) !== null);
  if (sides.length === 0) return null;
  if (sides.length === 1) return sides[0]!;
  // The side that ends sooner, then the side the walker leans toward, else
  // the one with the longer open run ahead (a rock at a lane's edge sends
  // you down the lane).
  if (steps(a) !== steps(b)) return steps(a)! < steps(b)! ? a : b;
  if (prefer && sides.includes(prefer)) return prefer;
  const run = (s: Dir) => {
    const [sx, sy] = DIR_VEC[s];
    let n = 0;
    for (let k = 1; k <= 4 && g.free(x + sx + dx * k, y + sy + dy * k); k++) n++;
    return n;
  };
  return run(b) > run(a) ? b : a;
}
