import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { offerDue } from '../src/ui/responsive';

/**
 * One portrait policy on every phone (g3 ip-01): upright is playable, and
 * the first natural tap while upright earns one sideways offer a session.
 * iPhone used to get a wall that waited for the turn while Android played.
 * Nothing in the decision depends on whether the browser can lock: that
 * only changes what the card's button does.
 */
describe('the sideways offer', () => {
  const base = { portrait: true, declines: 0, lockActive: false, fullscreen: false, offerShowing: false, allowed: true };

  it('is offered on the first upright tap in the world', () => {
    assert.equal(offerDue(base), true);
  });

  it('is offered once a session, never again after a decline', () => {
    assert.equal(offerDue({ ...base, declines: 1 }), false);
  });

  it('waits while the tap belongs to the cover or a card, and never comes lying down', () => {
    assert.equal(offerDue({ ...base, allowed: false }), false);
    assert.equal(offerDue({ ...base, portrait: false }), false);
  });

  it('never stacks on itself or on a granted landscape', () => {
    assert.equal(offerDue({ ...base, offerShowing: true }), false);
    assert.equal(offerDue({ ...base, lockActive: true }), false);
    assert.equal(offerDue({ ...base, fullscreen: true }), false);
  });
});

/**
 * The first natural tap in the world used to open the card and end there,
 * so the player's first step was spent on a modal (phone lens r1, #5). The
 * tap now walks; the offer waits in a small tab that opens the card only
 * when tapped itself.
 */
describe('the first upright tap is the player\'s', () => {
  const src = readFileSync('src/ui/responsive.ts', 'utf8');
  const body = (name: string) => {
    const at = src.indexOf(`function ${name}(`);
    assert.ok(at >= 0, name);
    return src.slice(at, src.indexOf('\n}\n', at));
  };

  it('the gesture that earns the offer is never swallowed', () => {
    assert.doesNotMatch(body('onGesture'), /swallowGesture|showOffer/);
    assert.match(body('onGesture'), /showTab\(\)/);
  });

  it('only a tap on the tab opens the card, and its touch ends there', () => {
    const tab = body('ensureTab');
    assert.match(tab, /swallowGesture\(e\)/);
    assert.match(tab, /showOffer\(\)/);
  });
});
