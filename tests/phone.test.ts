import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { JOURNAL } from '../src/content/world';
import { CHIP_FRESH_MS, ChipFold, uiScaleFor } from '../src/ui/responsive';

/**
 * The pocket edition's promises that a screenshot cannot keep by itself:
 * the chip folds only after it has been seen, no global whisper names a key
 * to a thumb, and the README counts the pages the journal actually has.
 */

function fakeChip() {
  const classes = new Set<string>();
  return {
    classes,
    el: {
      classList: {
        add: (c: string) => void classes.add(c),
        remove: (...cs: string[]) => cs.forEach((c) => classes.delete(c)),
        contains: (c: string) => classes.has(c),
      },
    } as unknown as HTMLElement,
  };
}

describe('the task chip reads in full, then folds', () => {
  it('a new thread is fresh, and stays fresh while the HUD is hushed', () => {
    const { el, classes } = fakeChip();
    const fold = new ChipFold(el);
    fold.note('Meet the village.');
    assert.ok(classes.has('fresh'));
    // A conversation is still open: no amount of time folds an unseen chip.
    fold.tick(true, 0);
    fold.tick(true, CHIP_FRESH_MS * 5);
    assert.ok(classes.has('fresh'));
  });

  it('the clock starts when the chip can be seen, and folds it after', () => {
    const { el, classes } = fakeChip();
    const fold = new ChipFold(el);
    fold.note('Meet the village.');
    fold.tick(false, 1000);
    fold.tick(false, 1000 + CHIP_FRESH_MS - 1);
    assert.ok(classes.has('fresh'));
    fold.tick(false, 1000 + CHIP_FRESH_MS);
    assert.ok(!classes.has('fresh'));
  });

  it('rewriting the same thread does not unfold it; a new one does', () => {
    const { el, classes } = fakeChip();
    const fold = new ChipFold(el);
    fold.note('A');
    fold.tick(false, 0);
    fold.tick(false, CHIP_FRESH_MS);
    fold.note('A');
    assert.ok(!classes.has('fresh'));
    fold.note('B');
    assert.ok(classes.has('fresh'));
  });
});

describe('global whispers speak to the hand that holds the game', () => {
  // A literal passed straight to a toast is shown to every device; any key
  // word in it must go through keysOrTaps instead.
  const KEY_WORDS = /\b(press|Space|Esc|Enter|WASD|arrow keys|any key)\b/;
  const LITERAL_TOAST = /toasts\.show(?:Now)?\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1\s*[,)]/g;

  it('no toast literal in main.ts names a key', () => {
    const src = readFileSync('src/main.ts', 'utf8');
    const bad = [...src.matchAll(LITERAL_TOAST)].map((m) => m[2]).filter((t) => KEY_WORDS.test(t));
    assert.deepEqual(bad, []);
  });

  it('the album, the closing book and the pause pages never name a key on glass', () => {
    // Every desk-only phrase in these overlays is the first argument of a
    // keysOrTaps call (or the desk half of the controls card); whatever is
    // left over is shown to a thumb as well, so it must not name a key.
    const KEYISH = /\b(Space|Esc|Enter|WASD|arrow keys|any key)\b|&#8592;|&#8594;/;
    for (const file of ['src/ui/album.ts', 'src/ui/pause.ts']) {
      let src = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/const desk[\s\S]*?\];/, '');
      src = src.replace(/keysOrTaps\(\s*(['"`])(?:\\.|(?!\1)[\s\S])*?\1/g, 'keysOrTaps(');
      const bad = src.split('\n').filter((l) => KEYISH.test(l));
      assert.deepEqual(bad, [], `${file} shows a thumb a key`);
    }
  });

  it('the cover never asks a finger to "press again"', () => {
    const src = readFileSync('src/ui/title.ts', 'utf8');
    const raw = src.split('\n').filter((l) => /press again/.test(l) && !/const AGAIN/.test(l));
    assert.deepEqual(raw, []);
  });
});

describe('the README counts the real journal', () => {
  it('names the number of pages the journal holds', () => {
    const readme = readFileSync('README.md', 'utf8');
    const m = readme.match(/all (\d+) journal pages/);
    assert.ok(m, 'README no longer states the page count');
    assert.equal(Number(m[1]), JOURNAL.length);
  });
});

/**
 * At 1920x1080 the chip read at 12px and the kite panel filled 740 of 1920
 * pixels: the HUD grows with a wide frame, and never changes at or below the
 * 1280x800 frame it was drawn for, nor on any phone or tablet.
 */
describe('the HUD grows on wide screens and only there', () => {
  it('is untouched at 1280x800 and below', () => {
    for (const [w, h] of [[1280, 800], [1024, 768], [932, 430], [412, 915], [1194, 834], [1440, 760]]) {
      assert.equal(uiScaleFor(w, h), 1, `${w}x${h}`);
    }
  });
  it('follows the smaller stretch above it, capped', () => {
    assert.equal(uiScaleFor(1920, 1080), 1.35);
    assert.equal(uiScaleFor(2560, 1440), 1.7);
    assert.equal(uiScaleFor(3840, 2160), 1.7);
    assert.ok(uiScaleFor(1600, 1000) > 1 && uiScaleFor(1600, 1000) < 1.35);
  });
});

/**
 * The flyleaf on a phone lying down (phone lens r1, #8): the keyboard takes
 * the lower half of a 342px screen, and the name field sat at y 175.
 */
describe('the line to sign rises above the keyboard', () => {
  it('slides the page up until the field sits in the top fifth', async () => {
    const { liftFor } = await import('../src/ui/title');
    assert.equal(liftFor(175, 342), Math.round(342 * 0.2 - 175));
    assert.ok(175 + liftFor(175, 342) <= 342 * 0.45, 'clear of a landscape keyboard');
  });

  it('never pushes a field that is already high enough down', async () => {
    const { liftFor } = await import('../src/ui/title');
    assert.equal(liftFor(40, 342), 0);
  });
});

/** The notch and the home bar (phone lens r1, #10). */
describe('the traveler stands clear of the home indicator', () => {
  it('rises only as far as the feet need', async () => {
    const { homeBarLift } = await import('../src/ui/insets');
    assert.equal(homeBarLift(300, 342, 21), 0, 'well clear');
    assert.equal(homeBarLift(330, 342, 21), 330 - (342 - 21 - 4));
    assert.equal(homeBarLift(340, 342, 0), 0, 'a desk has no home bar');
  });
});

/** Upright, the tap on "Begin the journey" echoed as a click on "write it down". */
describe('the flyleaf ignores the echo of the tap that opened it', () => {
  it('a click with no press on the card is the echo; a press then a click is a tap', async () => {
    const { PressGate } = await import('../src/ui/title');
    const g = new PressGate();
    g.shown();
    assert.equal(g.allows, false, 'however late the lift comes');
    g.press();
    assert.equal(g.allows, true);
    g.shown();
    assert.equal(g.allows, false, 'a fresh card starts unpressed');
  });
});

/**
 * Upright, the camera parked Rosa inside the thumb's strip at the map's
 * south edge (r3). The pad strip lift reuses the words' lift: the smallest
 * move that puts the lowest feet above the strip, never pushing the
 * traveler's hat off the top.
 */
describe('upright, people stand above the pad strip', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  it('the lift runs after the follow and the home bar, before the words and the seat', () => {
    const order = ['clearHomeBar(ppy);', 'clearPadStrip(dt);', 'liftForWords(dt);', 'frameSitting(dt);'].map((s) => main.indexOf(s));
    assert.ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1]!)), String(order));
  });

  it('only upright, with the pad out', () => {
    const at = main.indexOf('function padStripTop(');
    const fn = main.slice(at, main.indexOf('\n}\n', at));
    assert.match(fn, /vpad\.hidden/);
    assert.match(fn, /vp-quiet/);
    assert.match(fn, /innerHeight <= window\.innerWidth\) return -1/);
  });

  it('lifts Rosa above the strip, and no further than the traveler\'s hat allows', async () => {
    const { wordsLiftTarget } = await import('../src/engine/camera');
    // World px: traveler head 380 feet 400, Rosa's feet 440, strip at 424, top at 250.
    assert.equal(Math.max(0, wordsLiftTarget(380 - 13, 440, 250, 424, 0, 0)), 16);
    // Rosa ten rows below a traveler near the top: only as far as the hat allows.
    assert.equal(Math.max(0, wordsLiftTarget(260, 440, 250, 424, 0, 0)), 10);
    // Everyone already clear: nothing moves.
    assert.equal(Math.max(0, wordsLiftTarget(300, 400, 250, 424, 0, 0)), 0);
  });
});

/** The corner pen and the toasts shared a corner, and a page toast ran under its ✎ (r3). */
describe('the toasts step down under the corner pen', () => {
  const html = readFileSync('index.html', 'utf8');
  it('the pen raises a flag on its layer while it shows', () => {
    assert.match(readFileSync('src/ui/ceremony.ts', 'utf8'), /layer\.classList\.toggle\('quill-up', a > 0\)/);
  });
  it('desk and lying down drop below the pen; upright stays under the chip', () => {
    assert.match(html, /#hud\.quill-up #toasts \{ top: calc\(54px \+ env\(safe-area-inset-top, 0px\)\)/);
    assert.match(html, /#toasts, #hud\.quill-up #toasts \{\s+top: calc\(148px/);
  });
});
