import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { DT, ghost, seedRandom } from './panelrig';
import { BOTS, STORY_BOTS } from './bots';

/**
 * Every finish is a celebration, done rather than told: each cooked dish
 * gets its plate moment, and every place the text says a crowd roars has
 * one standing up. Played for real on the headless stage (panelrig.ts).
 */

const { GAMES } = await import('../src/content/world');
const { RUN, takeCoach } = await import('../src/ui/games/run');
const { Scene, crowd, sayHold } = await import('../src/ui/games/scene');

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

afterEach(() => {
  RUN.hard = false;
  RUN.who = null;
  for (const g of GAMES) takeCoach(g.flag);
});

/** Play `flag`'s story telling by its bot until the payoff is up; the panel stays open. */
function toPayoff(flag: string): Any {
  const g = GAMES.find((x) => x.flag === flag);
  assert.ok(g, `no game ${flag}`);
  const restore = seedRandom(7);
  try {
    const p = g.make(ghost(), ghost(), () => new Set()) as Any;
    p.open(() => {});
    const bot = (STORY_BOTS[flag] ?? BOTS[flag])!();
    for (let t = 0; t < 400 && p.phase !== 'done'; t += DT) {
      bot(p, t);
      if (p.phase === 'done') break;
      p.tick?.(DT);
    }
    assert.equal(p.phase, 'done', `${flag} never reached its payoff`);
    // A second of the payoff, painted as the player would see it.
    for (let i = 0; i < 60; i++) p.tick?.(DT);
    return p;
  } finally {
    restore();
  }
}

/** The finish layers a panel's scene is painting right now. */
const layers = (p: Any): unknown[] => (p.scene ?? p.sc).overlays;

const PLATES = [
  'c2.cook.start',
  'c3.cook.start',
  'c4.cook.start',
  'c5.hotteok.start',
  'c6.sadya.start',
  'c6.cook.start',
  'c7.cook.start',
  'c8.cook.start',
  'c9.mole.start',
];
const CROWDS = ['wave.start', 'c6.row.start', 'c8.pisci.start', 'c8.scopa.start', 'c11.kite.start', 'c11.duel.start', 'c7.sail.start'];

describe('every cooked finish is served', () => {
  for (const flag of PLATES) {
    it(`${flag}: the plate moment is up on the payoff`, () => {
      assert.ok(layers(toPayoff(flag)).length >= 1);
    });
  }

  it("the urojo's slate carries the flyleaf's name under Zuberi's", () => {
    RUN.who = 'Mira';
    const p = toPayoff('c7.cook.start');
    // Plate, the three who ordered it, and the slate.
    assert.equal(layers(p).length, 3);
  });
});

describe('a crowd stands where the text says one roars', () => {
  for (const flag of CROWDS) {
    it(`${flag}: someone is on their feet at the finish`, () => {
      assert.ok(layers(toPayoff(flag)).length >= 1);
    });
  }
});

describe('the finish layers keep to their moment', () => {
  it('a crowd with a life sits back down and leaves', () => {
    const sc = new Scene();
    crowd(sc, { x0: 0, x1: 100, y: 50, n: 6, life: 1 });
    const live = () => (sc as Any).overlays.length;
    for (let t = 0; t < 1.2; t += DT) sc.frame(DT, () => {});
    assert.equal(live(), 1, 'still sitting down');
    for (let t = 0; t < 0.5; t += DT) sc.frame(DT, () => {});
    assert.equal(live(), 0);
  });

  it('a panel that opens again starts with a clean picture', () => {
    const sc = new Scene();
    crowd(sc, { x0: 0, x1: 100, y: 50 });
    sc.restart();
    assert.equal((sc as Any).overlays.length, 0);
  });

  it('a spoken line stays long enough to read, and never for ever', () => {
    assert.ok(sayHold('Knot by knot.') >= 2.5);
    assert.ok(sayHold('word '.repeat(80)) <= 7);
  });
});

describe('the caption is what the hands do', () => {
  it("the net's talk never takes the place of the knot", () => {
    const p = toPayoffOrTies('net.start', 3);
    assert.match(p.hint, /Space ties/);
  });
});

/** Play the net until `n` knots are tied, then hand the panel back mid-run. */
function toPayoffOrTies(flag: string, n: number): Any {
  const g = GAMES.find((x) => x.flag === flag)!;
  const p = g.make(ghost(), ghost(), () => new Set()) as Any;
  p.open(() => {});
  const start = p.holes.size;
  const bot = BOTS[flag]!();
  for (let t = 0; t < 60 && start - p.holes.size < n; t += DT) {
    bot(p, t);
    p.tick?.(DT);
  }
  assert.ok(start - p.holes.size >= n, 'the bot tied its knots');
  return p;
}
