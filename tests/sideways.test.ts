import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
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

/**
 * r3: a minute into an upright session the full card still opened and took
 * the taps meant for Rosa. Nothing escalated: the paper tab hung out over
 * the ground south of the traveler, and taps walking toward her landed on
 * it. Upright, the suggestion is only ever the small key in the pad's
 * column; the card opens from the key, or from a sideways request the
 * player made themselves (the card's own button, the pause menu).
 */
describe('upright, the card opens only when asked for', () => {
  const src = readFileSync('src/ui/responsive.ts', 'utf8');
  /** Names of the functions whose bodies call `call` (its definition aside). */
  const callers = (call: string) => {
    const out = new Set<string>();
    for (let i = src.indexOf(call); i >= 0; i = src.indexOf(call, i + 1)) {
      if (/function \w+\($/.test(src.slice(src.lastIndexOf('\n', i), i + call.indexOf('(') + 1))) continue;
      const heads = [...src.slice(0, i).matchAll(/^(?:export )?(?:async )?function (\w+)/gm)];
      out.add(heads[heads.length - 1]![1]!);
    }
    return [...out].sort();
  };
  const body = (name: string) => {
    const at = src.indexOf(`function ${name}(`);
    assert.ok(at >= 0, name);
    return src.slice(at, src.indexOf('\n}\n', at));
  };

  it('every path to the card', () => {
    assert.deepEqual(callers('showOffer()'), ['ensureTab'], 'the key');
    assert.deepEqual(callers('ensureOffer('), ['enterFallback', 'showOffer']);
    assert.deepEqual(callers('enterFallback()'), ['goSideways'], 'a lock that failed after the player asked');
    assert.equal(src.match(/\.hidden = false/g)!.length, 3, 'the offer twice, the key once: no other way to show either');
  });

  it('goSideways answers only a request the player made', () => {
    const uses: string[] = [];
    for (const f of readdirSync('src', { recursive: true }) as string[]) {
      if (!f.endsWith('.ts')) continue;
      const text = readFileSync(`src/${f}`, 'utf8');
      if (text.includes('goSideways()')) uses.push(f);
    }
    assert.deepEqual(uses.sort(), ['ui/pause.ts', 'ui/responsive.ts']);
    // In the menu: the sideways row and the Fullscreen row, each a press.
    assert.match(readFileSync('src/ui/pause.ts', 'utf8'), /act: \(\) => \{ this\.close\(\); sideways\.act\(\); \}/);
  });

  it('the key keeps to the pad column, and its line of ink takes no taps', () => {
    const html = readFileSync('index.html', 'utf8');
    const rule = (sel: string) => {
      const at = html.indexOf(`${sel} {`);
      assert.ok(at >= 0, sel);
      return html.slice(at, html.indexOf('}', at));
    };
    assert.doesNotMatch(rule('#sidewaystab'), /right: calc\(100%/, 'no longer hung out over the ground');
    assert.match(rule('.sw-tab-note'), /pointer-events: none/);
    assert.match(src, /className = 'vp-b vp-small sw-tab'/, 'a round key like its neighbours');
    assert.match(body('ensureTab'), /pinHost\.prepend\(tab\)/);
  });
});
