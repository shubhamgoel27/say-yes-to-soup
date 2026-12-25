import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { ghost, seedRandom, DT } from './panelrig';
import { AxisStrokes, CircleStir, Touch, nearestWithin, quadrant } from '../src/ui/games/point';

/**
 * Minigames answer the finger (phone lens r1, #3): the gesture a phone
 * player reaches for first now does what it looks like it should, through
 * the very onDir/onAction calls the keys make. The panels run for real on
 * the headless stage; a point is given as fractions of the 640x340 art.
 */

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const { GAMES } = await import('../src/content/world');
const NO_FLAGS = () => new Set<string>();
const W = 640;
const H = 340;

function open(flag: string): Any {
  const g = GAMES.find((x) => x.flag === flag);
  assert.ok(g, `no game ${flag}`);
  const p = g.make(ghost(), ghost(), NO_FLAGS) as Any;
  p.open(() => (p.closedWithWin = true));
  return p;
}
/** A finger at scene px (x, y). */
const at = (p: Any, x: number, y: number, phase: 'down' | 'move' | 'up') => p.onPoint(x / W, y / H, phase);
const tap = (p: Any, x: number, y: number) => {
  const took = at(p, x, y, 'down');
  at(p, x, y, 'up');
  return took;
};
const wait = (p: Any, s: number) => {
  for (let t = 0; t < s; t += DT) p.tick?.(DT);
};

describe('the gesture kit', () => {
  it('quarters a circle on screen axes', () => {
    assert.equal(quadrant(0, -10), 'up');
    assert.equal(quadrant(10, 1), 'right');
    assert.equal(quadrant(-1, 10), 'down');
    assert.equal(quadrant(-10, 0), 'left');
  });

  it('a clockwise finger turns four quarters forward; the other way round, four back', () => {
    const say = (sense: 1 | -1) => {
      const c = new CircleStir(0, 0, 10);
      c.begin(0, -40);
      const out: number[] = [];
      for (let k = 1; k <= 32; k++) {
        const a = -Math.PI / 2 + sense * (k / 32) * Math.PI * 2;
        const d = c.move(Math.cos(a) * 40, Math.sin(a) * 40);
        if (d) out.push(d);
      }
      return out;
    };
    assert.deepEqual(say(1), [1, 1, 1, 1]);
    assert.deepEqual(say(-1), [-1, -1, -1, -1]);
  });

  it('ignores a finger near the centre, where the angle is noise', () => {
    const c = new CircleStir(0, 0, 18);
    c.begin(0, -40);
    assert.equal(c.move(5, 5), 0);
  });

  for (const [name, start] of [['twelve', -Math.PI / 2], ['three', 0], ['six', Math.PI / 2], ['nine', Math.PI]] as const) {
    it(`the mole takes a slow clockwise circle begun at ${name} o'clock as four good strokes`, () => {
      const p = open('c9.mole.start');
      wait(p, 1);
      const R = 70;
      const cx = 300; // the pot, as oaxaca.ts paints it
      const cy = 184;
      const hurt = p.sloshes + p.hurries;
      const steps0 = p.rounds * 4 + p.step;
      at(p, cx + Math.cos(start) * R, cy + Math.sin(start) * R, 'down');
      for (let k = 1; k <= 64; k++) {
        const a = start + (k / 64) * Math.PI * 2;
        at(p, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 'move');
        wait(p, 0.06);
      }
      at(p, cx + Math.cos(start) * R, cy + Math.sin(start) * R, 'up');
      assert.equal(p.sloshes + p.hurries, hurt, 'no wrong-way strokes and no sloshes');
      assert.equal(p.rounds * 4 + p.step - steps0, 4, 'one whole circle is four strokes');
    });
  }

  it('counts strokes along an axis, and a reversal starts afresh', () => {
    const s = new AxisStrokes(20);
    s.begin(100);
    assert.equal(s.move(115), 0);
    assert.equal(s.move(121), 1);
    assert.equal(s.move(165), 2);
    assert.equal(s.move(140), -1);
  });

  it('tells a tap from a drag, and finds the nearest target in reach', () => {
    const t = new Touch();
    t.begin(10, 10);
    t.move(14, 13);
    assert.ok(t.tapped);
    t.move(40, 10);
    assert.ok(!t.tapped);
    const pts = [{ x: 0, y: 0 }, { x: 50, y: 0 }];
    assert.equal(nearestWithin(pts, 40, 4, 20), 1);
    assert.equal(nearestWithin(pts, 25, 40, 20), -1);
  });
});

describe('the watia: the gap you touch is the gap you fill', () => {
  it('a touch on the crown sets the crown, not the gap the cursor was on', () => {
    const p = open('watia.start');
    assert.equal(p.cursor, 0);
    // The crown (slot 4) sits top centre of the dome; before, any tap set slot 0.
    assert.equal(tap(p, 299, 215), true);
    assert.deepEqual(p.placed, [false, false, false, false, true]);
  });

  it('five touches build the dome, then a touch anywhere feeds the fire', () => {
    const p = open('watia.start');
    for (const [x, y] of [[222, 272], [376, 272], [240, 238], [358, 238], [299, 215]]) tap(p, x, y);
    assert.equal(p.phase, 'fire');
    const g0 = p.glow;
    wait(p, 1);
    assert.equal(at(p, 80, 60, 'down'), true, 'the sky above the dome is still the oven');
    assert.ok(p.glow > g0 - 0.06, 'the touch fed it');
  });

  it('a clod touched on the pile is the one set, and it can be carried into a gap', () => {
    const p = open('watia.start');
    const last = p.pile.length - 1;
    const c = p.pileAt(last);
    const id = p.pile[last];
    assert.equal(at(p, c.x, c.y, 'down'), true);
    assert.equal(p.pick, last);
    at(p, 260, 250, 'move');
    at(p, 299, 215, 'move');
    at(p, 299, 215, 'up');
    assert.equal(p.sizes[4], id, 'the carried clod sits on the crown');
  });

  it('a touch on bare sky while stacking leaves the touch to the compass', () => {
    const p = open('watia.start');
    assert.equal(at(p, 40, 40, 'down'), false);
  });
});

describe('kingyo: the poi follows the finger, and lifting dips', () => {
  it('a touch over a pale fish catches it', () => {
    const undo = seedRandom(5);
    try {
      const p = open('c4.kingyo.start');
      const fish = p.fish.find((f: Any) => !f.deep);
      assert.ok(fish);
      const x = 38 + 12 + fish.x * (436 - 24);
      assert.equal(at(p, x, 170, 'down'), true);
      assert.equal(p.caught, 0, 'a touch alone does not dip');
      at(p, x, 170, 'up');
      assert.equal(p.caught, 1);
    } finally {
      undo();
    }
  });

  it('a drag carries the poi along the tub', () => {
    const p = open('c4.kingyo.start');
    at(p, 60, 170, 'down');
    at(p, 300, 170, 'move');
    assert.ok(Math.abs(p.cx - (300 - 50) / 412) < 0.01);
  });

  it('the bowl beside the tub is not the tub', () => {
    const p = open('c4.kingyo.start');
    assert.equal(at(p, 572, 244, 'down'), false);
  });
});

describe('the hour of stirring: a real circle stirs', () => {
  it('a slow clockwise finger turns the rounds; the other way only sloshes', () => {
    const p = open('c9.mole.start');
    const ring = (sense: 1 | -1) => {
      at(p, 300, 184 - 70, 'down');
      for (let k = 1; k <= 16; k++) {
        const a = -Math.PI / 2 + sense * (k / 16) * Math.PI * 2;
        at(p, 300 + Math.cos(a) * 70, 184 + Math.sin(a) * 70, 'move');
        wait(p, 0.16);
        // The comal smokes now and then; a touch on it sweeps the chiles off.
        if (p.phase === 'smoke') tap(p, 505, 245);
      }
      at(p, 300, 184 - 70, 'up');
    };
    ring(-1);
    assert.equal(p.rounds, 0, 'against the circle');
    assert.ok(p.sloshes > 0);
    ring(1);
    ring(1);
    assert.ok(p.rounds >= 1, `rounds ${p.rounds}`);
  });

  it('a touch on the comal while it smokes saves the chiles', () => {
    const p = open('c9.mole.start');
    p.lit = true;
    p.smoke = 0.5;
    assert.equal(tap(p, 505, 245), true);
    assert.equal(p.smoke, -1);
  });
});

describe('scopa: the card you touch', () => {
  it('a first touch raises a card, a second plays it', () => {
    const undo = seedRandom(3);
    try {
      const p = open('c8.scopa.start');
      wait(p, 2);
      assert.equal(p.phase, 'play');
      const n = p.hand.length;
      const t = p.handSlot(n - 1, n);
      assert.equal(tap(p, t.x, t.y), true);
      assert.equal(p.cursor, n - 1);
      assert.equal(p.hand.length, n, 'raised, not played');
      tap(p, t.x, t.y);
      assert.equal(p.hand.length, n - 1);
    } finally {
      undo();
    }
  });

  it('a table card the raised card cannot take never plays it', () => {
    const undo = seedRandom(3);
    try {
      const p = open('c8.scopa.start');
      wait(p, 2);
      p.refreshMarks();
      const i = p.table.findIndex((c: Any) => !p.marks.has(c.s * 10 + c.v));
      if (i < 0) return; // this deal rings every card; nothing to prove
      const t = p.tableSlot(i, p.table.length);
      const n = p.hand.length;
      tap(p, t.x, t.y);
      assert.equal(p.hand.length, n);
    } finally {
      undo();
    }
  });
});

describe('the patang: the dor in the hand', () => {
  it('a finger drawn down is kheench, a still touch let go is dheel', () => {
    const p = open('c11.kite.start');
    const said: string[] = [];
    const real = p.onDir.bind(p);
    p.onDir = (d: string) => {
      said.push(d);
      real(d);
    };
    p.phase = 'duel';
    at(p, 320, 100, 'down');
    at(p, 320, 125, 'move');
    at(p, 320, 125, 'up');
    at(p, 320, 100, 'down');
    at(p, 320, 100, 'up');
    assert.deepEqual(said, ['up', 'down']);
  });
});

describe('a panel that answers the finger says so on glass', () => {
  it('every legend row that names arrows has words for the finger', () => {
    const LEGENDS: Record<string, string[]> = {
      andes: ['WATIA_LEGEND', 'WATIA_LEGEND_HARD', 'DIG_LEGEND'],
      shionoura: ['KINGYO_LEGEND'],
      oaxaca: ['MOLE_LEGEND'],
      sicily: ['SCOPA_LEGEND'],
      delhi: ['KITE_LEGEND'],
    };
    for (const [f, names] of Object.entries(LEGENDS)) {
      const src = readFileSync(`src/ui/games/${f}.ts`, 'utf8');
      assert.match(src, /\n  onPoint\(/, `${f} answers the finger`);
      for (const name of names) {
        const at = src.indexOf(`const ${name} = [`);
        assert.ok(at >= 0, name);
        const block = src.slice(at, src.indexOf('] as const;', at));
        const rows = block.match(/\{ keys: \[[^\]]*'(left|right|up|down)'[^\]]*\][^\n]*/g) ?? [];
        assert.ok(rows.length > 0, name);
        for (const r of rows) assert.match(r, /touch: '/, `${name}: ${r.slice(0, 60)}`);
      }
    }
  });
});

describe('a drag on the art is the game\'s, not the page\'s', () => {
  it('the art opts out of panning, so a drag is never cancelled into a scroll', () => {
    assert.match(readFileSync('index.html', 'utf8'), /\.mg-overlay \.g-stage canvas \{ touch-action: none; \}/);
  });
});

describe('the fifth kite is held by a finger on the sky', () => {
  it('a finger down anywhere grips the dor and she climbs; lifted at the top, she is let go', () => {
    const p = open('c11.letgo.start');
    assert.equal(at(p, 20, 20, 'down'), true);
    for (let i = 0; i < 60 * 3.2; i++) p.tick(1 / 60);
    assert.equal(p.atTop, true, 'held for the climb, she is as high as the dor goes');
    at(p, 20, 20, 'up');
    p.tick(1 / 60);
    assert.equal(p.phase, 'release');
  });
});

describe('one-button games take a tap anywhere on glass', () => {
  for (const flag of ['c3.sing.start']) {
    it(`${flag}: a touch on the far corner of the scene is Space`, () => {
      const p = open(flag);
      let pressed = 0;
      const real = p.onAction.bind(p);
      p.onAction = () => {
        pressed++;
        real();
      };
      assert.equal(at(p, 20, 20, 'down'), true);
      at(p, 20, 20, 'up');
      assert.equal(pressed, 1, 'once, on the touch');
    });
  }
});

describe('a phone lying down fits the whole panel, caption included', () => {
  it('the caption reports its height, and the landscape art is capped by it', () => {
    const html = readFileSync('index.html', 'utf8');
    assert.match(html, /max-height: calc\(100dvh - env\(safe-area-inset-top, 0px\) - env\(safe-area-inset-bottom, 0px\) - 40px - var\(--hint-h, 2\.6em\)\)/);
    assert.match(readFileSync('src/ui/games/scene.ts', 'utf8'), /setProperty\('--hint-h', `\$\{hintEl\.offsetHeight\}px`\)/);
  });
});
