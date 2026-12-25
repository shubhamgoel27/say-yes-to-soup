/**
 * Shortest walks over a tile grid, where some floor costs more than other
 * floor. The red thread uses it to lie around the cell under a lamp's head or
 * a tree's canopy (walkable, but painted over) whenever a short detour
 * exists, and to go straight through when none does. Pure, so the tests can
 * hold the yarn to it without a renderer.
 */

/**
 * Open ground with a drawn road somewhere near it. The yarn walked east
 * across bare sand on arrival in La Caleta while the painted road ran down
 * beside it; a person shown the way follows the road when the road is not
 * much longer. A third of a step per bare cell buys that: a road detour of
 * up to a third longer wins, and a map with no road at all is unchanged.
 */
export const YARN_OFFROAD: ReadonlySet<string> = new Set(['sand', 'sandWet', 'grass', 'dirt', 'puna', 'ladera', 'lavashore']);
export const YARN_OFFROAD_COST = 0.34;

/** Four-way neighbours, in the order every walk in the game tries them. */
const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Cheapest path from `from` to any cell in `goals` (cell indices y*w+x).
 * Each step costs 1 plus `extra(x, y)` for the cell stepped onto. Returns the
 * cells walked, start excluded, or null when no goal can be reached. Equal
 * costs keep the first-found order, so with no extra cost anywhere this
 * returns exactly what a breadth-first search would.
 */
export function cheapestPath(
  w: number,
  h: number,
  from: [number, number],
  goals: Set<number>,
  blocked: (x: number, y: number) => boolean,
  extra: (x: number, y: number) => number,
): [number, number][] | null {
  const start = from[1] * w + from[0];
  if (goals.has(start)) return [];
  const dist = new Map<number, number>([[start, 0]]);
  const prev = new Map<number, number>();
  // A tiny binary heap of [cost, order, cell]; order breaks ties FIFO.
  const heap: [number, number, number][] = [[0, 0, start]];
  let order = 1;
  const less = (a: [number, number, number], b: [number, number, number]) =>
    a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const push = (n: [number, number, number]) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!less(heap[i]!, heap[p]!)) break;
      [heap[i], heap[p]] = [heap[p]!, heap[i]!];
      i = p;
    }
  };
  const pop = (): [number, number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && less(heap[l]!, heap[m]!)) m = l;
        if (r < heap.length && less(heap[r]!, heap[m]!)) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m]!, heap[i]!];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, , ci] = pop();
    if (d > (dist.get(ci) ?? Infinity)) continue;
    if (goals.has(ci)) {
      const path: [number, number][] = [];
      for (let at = ci; at !== start; at = prev.get(at) ?? start) {
        const ax = at % w;
        path.unshift([ax, (at - ax) / w]);
      }
      return path;
    }
    const cx = ci % w;
    const cy = (ci - cx) / w;
    for (const [dx, dy] of STEPS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || blocked(nx, ny)) continue;
      const ni = ny * w + nx;
      const nd = d + 1 + extra(nx, ny);
      if (nd >= (dist.get(ni) ?? Infinity)) continue;
      dist.set(ni, nd);
      prev.set(ni, ci);
      push([nd, order++, ni]);
    }
  }
  return null;
}

/**
 * A route laid round the people standing in it. `route` is asked first with
 * every cell in `bodies` ("x,y") as solid as a wall, the way a person walking
 * it would go; only when they close the way entirely is it asked again with
 * the floor alone, and runs under them. The red thread once ran straight
 * through Sun-hee at her stall, and following it bumped into her.
 */
export function aroundBodies<T>(
  route: (blocked: (x: number, y: number) => boolean) => T | null,
  floor: (x: number, y: number) => boolean,
  bodies: ReadonlySet<string>,
): T | null {
  if (bodies.size === 0) return route(floor);
  return route((x, y) => floor(x, y) || bodies.has(`${x},${y}`)) ?? route(floor);
}

/**
 * The same walk with its turns taken as early as they can be: of all the
 * equally short ways there, the one that gets onto the target's line first
 * and arrives along it. A thread to the east road's exit used to run beside
 * the road and dive onto it at the map's very edge; now it steps onto the
 * road and follows it out, and a thread to a thing arrives facing it.
 * A corner is never squared onto a `blocked` cell, in under an overhang
 * (`under`) the walk had stepped around, or off a drawn way onto bare
 * ground (`offroad`): squared off early, the marigold lane's thread left
 * the lane at the arch and ran down the dirt beside it.
 */
export function straighten(
  from: [number, number],
  path: [number, number][],
  rules: {
    blocked: (x: number, y: number) => boolean;
    under: (x: number, y: number) => boolean;
    offroad: (x: number, y: number) => boolean;
  },
): [number, number][] {
  if (path.length < 2) return path;
  const pts: [number, number][] = [from, ...path.map((c) => [c[0], c[1]] as [number, number])];
  const last = pts[pts.length - 1]!;
  const prev = pts[pts.length - 2]!;
  const finalX = last[0] !== prev[0]; // the axis the walk arrives along
  for (let pass = 0; pass < pts.length; pass++) {
    let moved = false;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      const c = pts[i + 1]!;
      const abAlong = finalX ? a[1] === b[1] : a[0] === b[0];
      const bcCross = finalX ? b[0] === c[0] : b[1] === c[1];
      if (!abAlong || !bcCross) continue;
      // a -> b runs along the final line, b -> c crosses onto it: cross first.
      const [sx, sy] = [a[0] + (c[0] - b[0]), a[1] + (c[1] - b[1])];
      if (rules.blocked(sx, sy)) continue;
      if (rules.under(sx, sy) && !rules.under(b[0], b[1])) continue;
      if (rules.offroad(sx, sy) && !rules.offroad(b[0], b[1])) continue;
      pts[i] = [sx, sy];
      moved = true;
    }
    if (!moved) break;
  }
  return pts.slice(1);
}
