import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ghost } from './panelrig';
import { GAMES } from '../src/content/world';

/**
 * Round 2: the chair's point turned a 0 to 3 loss into a win, and a careful
 * player felt the evening handed to them. It now forgives a tie or a single
 * point; a rout earns one more short deal, and the score after it stands.
 */

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function atCount(mine: number, theirs: number, deals = 1): Any {
  const g = GAMES.find((x) => x.flag === 'c8.scopa.start')!;
  const p = g.make(ghost(), ghost(), () => new Set()) as Any;
  p.open(() => {});
  p.myPts = mine;
  p.oppPts = theirs;
  p.deals = deals;
  p.phase = 'between';
  p.onAction();
  return p;
}

describe('the chair is not handed to you', () => {
  it('a level count goes to the chair\'s point', () => {
    const p = atCount(2, 2);
    assert.equal(p.phase, 'done');
    assert.match(p.hint, /chair's point/);
  });
  it('one point down is forgiven by the house rule', () => {
    assert.match(atCount(1, 2).hint, /chair's point/);
  });
  it('a rout deals once more, with the points kept', () => {
    const p = atCount(0, 3);
    assert.equal(p.phase, 'play');
    assert.equal(p.oppPts, 3);
    assert.match(p.hint, /One more short deal/);
  });
  it('after the second deal a rout is his, honestly, and the evening still goes on', () => {
    const p = atCount(0, 3, 2);
    assert.equal(p.phase, 'done');
    assert.equal(p.oppPts > p.myPts, true);
    assert.match(p.hint, /fair and square/);
  });
});
