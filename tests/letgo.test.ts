import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ghost } from './panelrig';
import { GAMES } from '../src/content/world';

/**
 * The fifth kite is Delhi's goodbye, and round 2 found it was watched, not
 * done: Space skipped it, and the caption said "you open your fingers" while
 * the hands did nothing. Now the dor is held and let go by the player.
 */

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const FLAG = 'c11.letgo.start';

function open(): Any {
  const g = GAMES.find((x) => x.flag === FLAG);
  assert.ok(g);
  const p = g.make(ghost(), ghost(), () => new Set()) as Any;
  p.open(() => (p.closed = true));
  return p;
}
const run = (p: Any, secs: number, down?: boolean) => {
  for (let i = 0; i < Math.round(secs * 60); i++) {
    if (down !== undefined) p.hold(down);
    p.tick(1 / 60);
  }
};

describe('the fifth kite is let go by hand', () => {
  it('Space no longer skips the goodbye', () => {
    const p = open();
    run(p, 0.2, false);
    for (let i = 0; i < 20; i++) p.onAction();
    run(p, 0.2, false);
    assert.equal(p.phase, 'hold', 'presses with held keys heard do nothing on their own');
    assert.ok(p.atTop === false);
  });

  it('the key that ended the last line is not a grip until it comes up', () => {
    const p = open();
    run(p, 1, true);
    assert.equal(p.ready, false);
    assert.equal(p.atTop, false, 'still on its short line');
    run(p, 0.1, false);
    run(p, 3.2, true);
    assert.equal(p.atTop, true);
  });

  it('she climbs only while held, dips when eased, and waits at the top', () => {
    const p = open();
    run(p, 0.1, false);
    run(p, 1.5, true);
    const mid = p.t;
    run(p, 1, false);
    assert.ok(p.t < mid, 'eased off, she dips');
    assert.equal(p.phase, 'hold', 'letting go early is no goodbye, and no failure');
    run(p, 3, true);
    assert.equal(p.atTop, true);
    run(p, 2, true);
    assert.equal(p.phase, 'hold', 'held at the top, she waits for you');
  });

  it('releasing at the top lets her go, and the goodbye plays to its end with no press', () => {
    const p = open();
    run(p, 0.1, false);
    run(p, 3.1, true);
    run(p, 0.05, false);
    assert.equal(p.phase, 'release');
    assert.match(p.hint, /open your fingers/);
    run(p, 8, false);
    assert.equal(p.phase, 'done');
    p.onAction();
    assert.equal(p.closed, true);
  });

  it('a player who never lets go has their fingers opened by Yusuf', () => {
    const p = open();
    run(p, 0.1, false);
    run(p, 3 + 6.2, true);
    assert.equal(p.phase, 'release');
    assert.match(p.hint, /Yusuf/);
  });

  it('a hand with no held keys climbs by tugs and lets go with one more', () => {
    const p = open();
    for (let i = 0; i < 4; i++) p.onAction();
    assert.equal(p.atTop, true);
    p.onAction();
    assert.equal(p.phase, 'release');
  });
});
