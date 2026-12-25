import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { aimedAt, AIM_LAG_MS, MOUND_DROP, thingAimed } from '../src/engine/aim';
import { wordsLiftTarget } from '../src/engine/camera';
import { TILE } from '../src/engine/config';
import { slideAround, type SlideGround } from '../src/engine/slide';

/**
 * Input feel, held to numbers: a click aimed at someone means them, a held
 * key slips round one small thing and never through a wall, and the words
 * never sit on the faces they belong to at either edge of a map.
 */

describe('a click means the person it was aimed at', () => {
  const at = (cx: number, cy: number): [number, number] => [cx * TILE, cy * TILE];
  it('the body drawn under the pointer, head and hat included', () => {
    const bodies = [{ who: 'justina', at: at(5, 5) }];
    assert.equal(aimedAt(5 * TILE + 8, 5 * TILE + 8, bodies), 'justina');
    assert.equal(aimedAt(5 * TILE + 8, 5 * TILE - 10, bodies), 'justina'); // the face, up in the cell above
    assert.equal(aimedAt(9 * TILE, 9 * TILE, bodies), undefined);
  });

  it('the cell someone stepped off a moment ago still means them (g3 desk-32)', () => {
    // Justina stepped right as the hand came down: the click lands on the
    // grass she left, and the walk must still end in her talk.
    const moved = { who: 'justina', at: at(6, 5), left: [{ cell: [5, 5] as [number, number], ago: 200 }] };
    assert.equal(aimedAt(5 * TILE + 8, 5 * TILE + 8, [moved]), 'justina');
    // Long gone is gone: a click there later is a walk to the grass.
    const old = { ...moved, left: [{ cell: [5, 5] as [number, number], ago: AIM_LAG_MS + 50 }] };
    assert.equal(aimedAt(5 * TILE + 8, 5 * TILE + 8, [old]), undefined);
  });

  it('the floor behind someone striding past is still floor', () => {
    // Aurelio walking to his place in the ring passed the thread's end; a
    // click there a moment later is a walk to the floor, not a talk.
    const striding = { who: 'aurelio', at: at(8, 5), left: [{ cell: [5, 5] as [number, number], ago: 300 }] };
    assert.equal(aimedAt(5 * TILE + 8, 5 * TILE + 8, [striding]), undefined);
    const purposeful = { who: 'aurelio', at: at(6, 5) };
    assert.equal(aimedAt(5 * TILE + 8, 5 * TILE + 8, [purposeful]), undefined);
  });

  it('a body drawn there now beats one that left it', () => {
    const left = { who: 'rosa', at: at(6, 5), left: [{ cell: [5, 5] as [number, number], ago: 100 }] };
    const here = { who: 'mateo', at: at(5, 5) };
    assert.equal(aimedAt(5 * TILE + 8, 5 * TILE + 8, [left, here]), 'mateo');
  });

  it('a near miss by a pixel or two still lands', () => {
    const bodies = [{ who: 'bantu', at: at(5, 5) }];
    assert.equal(aimedAt(5 * TILE + 1, 5 * TILE + 8, bodies), 'bantu');
  });
});

describe('a click near a glinting mound means the mound (r3 fresh, s10)', () => {
  const heart = (cx: number, cy: number): [number, number] => [cx * TILE + TILE / 2, cy * TILE + TILE / 2 + MOUND_DROP];
  it('on it, or a little under it on the path, is the mound', () => {
    const [hx, hy] = heart(5, 5);
    assert.deepEqual(thingAimed(hx, hy, [[5, 5]]), [5, 5]);
    // The critic's click: the path cell below, most of a tile under the heart.
    assert.deepEqual(thingAimed(hx, 6 * TILE + 6, [[5, 5]]), [5, 5]);
  });
  it('two tiles off is a walk, and the nearer of two mounds wins', () => {
    const [hx, hy] = heart(5, 5);
    assert.equal(thingAimed(hx + 2 * TILE, hy, [[5, 5]]), null);
    assert.deepEqual(thingAimed(hx + TILE * 0.7, hy, [[5, 5], [6, 5]]), [6, 5]);
  });
  it('a person drawn there keeps the click unless it is on the mound itself', () => {
    const [hx, hy] = heart(5, 5);
    assert.equal(thingAimed(hx, hy + TILE * 0.7, [[5, 5]], true), null);
    assert.deepEqual(thingAimed(hx, hy + 2, [[5, 5]], true), [5, 5]);
  });
});

/** A small map: `#` wall, `o` a lone rock, `D` a doorway, `.` floor. */
function ground(rows: string[], bodies: [number, number][] = []): SlideGround {
  const at = (x: number, y: number) => rows[y]?.[x] ?? '#';
  return {
    solid: (x, y) => at(x, y) === '#' || at(x, y) === 'o',
    free: (x, y) => at(x, y) === '.' && !bodies.some(([bx, by]) => bx === x && by === y),
  };
}

describe('held keys slip round single small things', () => {
  it('a lone rock in the way: one step aside, toward the open side', () => {
    const g = ground([
      '.....',
      '..o..',
      '.....',
    ]);
    const side = slideAround(g, [2, 2], 'up');
    assert.ok(side === 'left' || side === 'right');
    // With a body on one side, the other.
    const g2 = ground(['.....', '..o..', '.....'], [[1, 2]]);
    assert.equal(slideAround(g2, [2, 2], 'up'), 'right');
  });

  it('the side the walker last moved toward wins a tie', () => {
    const g = ground(['.....', '..o..', '.....']);
    assert.equal(slideAround(g, [2, 2], 'up', 'right'), 'right');
    assert.equal(slideAround(g, [2, 2], 'up', 'left'), 'left');
  });

  it('walls stay solid: anything two cells across, or a wall end, knocks', () => {
    const wall = ground(['.....', '.###.', '.....']);
    assert.equal(slideAround(wall, [2, 2], 'up'), null);
    // The end of a wall: one flank is wall, so it is not a lone thing.
    const end = ground(['.....', '.##..', '.....']);
    assert.equal(slideAround(end, [2, 2], 'up'), null);
  });

  it('never slides into a doorway or past into nothing', () => {
    // A doorway either side of the rock: the slide would walk into it.
    const door = ground(['.....', '.DoD.', '.....']);
    assert.equal(slideAround(door, [2, 2], 'up'), null);
    const open = ground(['.....', '.....', '.....']);
    assert.equal(slideAround(open, [2, 2], 'up'), null);
  });

  it('works on every axis', () => {
    const g = ground(['.....', '.....', '...o.', '.....', '.....']);
    assert.ok(['up', 'down'].includes(slideAround(g, [2, 2], 'right') ?? ''));
    assert.ok(['left', 'right'].includes(slideAround(ground(['.....', '..o..', '.....']), [2, 0], 'down') ?? ''));
  });
});

/**
 * A small map with loose things: `o` a rock or tree, `b` a standing body,
 * `s` a seat, `#` a wall, `.` floor. Rocks, trees and bodies are loose;
 * a seat is solid and meant; a wall is neither.
 */
function clumps(rows: string[]): SlideGround {
  const at = (x: number, y: number) => rows[y]?.[x] ?? '#';
  return {
    solid: (x, y) => at(x, y) !== '.',
    free: (x, y) => at(x, y) === '.',
    loose: (x, y) => at(x, y) === 'o' || at(x, y) === 'b',
    meant: (x, y) => at(x, y) === 's',
  };
}

describe('held keys go round a small clump of loose things (r3 fresh)', () => {
  it('a tree with a stack at its foot: round the end that is nearer', () => {
    // East of Rosa's house: the queñua, and bricks below it.
    const g = clumps([
      '.....',
      '..o..',
      '..o..',
      '.....',
    ]);
    assert.equal(slideAround(g, [1, 1], 'right'), 'up');
    assert.equal(slideAround(g, [1, 2], 'right'), 'down');
    // Halfway round, the next knock carries on the same way.
    assert.equal(slideAround(g, [1, 2], 'right', 'up'), 'down');
  });

  it('two sidesteps when the near end is the far one, never through a corner', () => {
    const g = clumps([
      '.#...',
      '..o..',
      '..o..',
      '.....',
    ]);
    // Up is a wall beside the walker: down and round, two cells.
    assert.equal(slideAround(g, [1, 1], 'right'), 'down');
    // Boxed in on both sides: the knock stands.
    const boxed = clumps(['.#...', '..o..', '..o..', '.#...']);
    assert.equal(slideAround(boxed, [1, 1], 'right'), null);
  });

  it('a standing body is stepped round like a tree', () => {
    const g = clumps(['.....', '..b..', '..o..', '.....']);
    assert.equal(slideAround(g, [1, 1], 'right'), 'up');
  });

  it('walls, fences and long rows stay solid', () => {
    // A tree against a wall is part of the wall.
    assert.equal(slideAround(clumps(['.....', '..o#.', '..o..', '.....']), [1, 1], 'right'), null);
    assert.equal(slideAround(clumps(['..o..', '..o..', '..o..', '..o..', '..o..']), [1, 2], 'right'), null);
    // Three across, met in the middle: two sidesteps, the leaned-to side.
    assert.equal(slideAround(clumps(['.....', '..o..', '..o..', '..o..', '.....']), [1, 2], 'right', 'down'), 'down');
  });

  it('a seat is never slid past: the knock is how you come to face it', () => {
    assert.equal(slideAround(clumps(['.....', '..s..', '.....']), [2, 2], 'up'), null);
    // Not even a lone one with open ground all round.
    assert.equal(slideAround(clumps(['.....', '.....', '..s..', '.....', '.....']), [1, 2], 'right'), null);
  });
});

describe('the words never sit on the faces', () => {
  // A 200px-tall frame whose textbox starts 140px down: the band people may
  // stand in is the top 140px, less a margin at each end.
  const top = 0;
  const box = 140;
  it('in the open, nothing moves', () => {
    assert.equal(wordsLiftTarget(60, 90, top, box, 6, 6), 0);
  });
  it('a talk near the bottom of a map lifts above the box', () => {
    const lift = wordsLiftTarget(120, 150, top, box, 6, 6);
    assert.equal(lift, 16);
    assert.ok(150 - lift + 6 <= box);
  });
  it('an arrival at the top of a map comes down off the frame edge (La Caleta, g1 126)', () => {
    // The traveler's hat is 13px above their cell, at the very top row.
    const lift = wordsLiftTarget(-13, 16, top, box, 6, 6);
    assert.equal(lift, -19);
    assert.ok(-13 - lift >= top + 6);
  });
  it('a group taller than the band keeps the faces', () => {
    const lift = wordsLiftTarget(-40, 160, top, box, 6, 6);
    assert.equal(lift, -46);
  });
});
