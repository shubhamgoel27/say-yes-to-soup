import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { STICK_DEAD, STICK_GRIP, STICK_TAP_FRAMES, STICK_TAP_MS, STICK_THROW, anchorStick, quantizeStick, stickTapped } from '../src/ui/stick';

describe('the floating stick speaks crisp directions', () => {
  it('rests inside the dead zone', () => {
    assert.equal(quantizeStick(0, 0, null), null);
    assert.equal(quantizeStick(STICK_DEAD - 1, 0, null), null);
    assert.equal(quantizeStick(9, 9, 'right'), null);
  });

  it('takes the dominant axis on a fresh push', () => {
    assert.equal(quantizeStick(30, 4, null), 'right');
    assert.equal(quantizeStick(-30, 4, null), 'left');
    assert.equal(quantizeStick(3, 28, null), 'down');
    assert.equal(quantizeStick(3, -28, null), 'up');
  });

  it('a held direction survives a diagonal wobble', () => {
    // Walking right, the thumb drifts down until down barely dominates:
    // without the grip this is exactly the drunk-walker flicker.
    assert.equal(quantizeStick(30, 33, 'right'), 'right');
    assert.equal(quantizeStick(30, 30 * STICK_GRIP - 0.5, 'right'), 'right');
  });

  it('a committed push to the other axis wins', () => {
    assert.equal(quantizeStick(30, 30 * STICK_GRIP + 1, 'right'), 'down');
    assert.equal(quantizeStick(-20 * STICK_GRIP - 1, 20, 'down'), 'left');
  });

  it('reversing along the held axis needs no ceremony', () => {
    assert.equal(quantizeStick(-25, 4, 'right'), 'left');
    assert.equal(quantizeStick(3, -25, 'down'), 'up');
  });

  it('the wobble never flickers across a long slide', () => {
    // A thumb arcing from due right to due down through the diagonal:
    // the answer must change exactly once, right to down, no bouncing.
    let held: ReturnType<typeof quantizeStick> = null;
    const seen: string[] = [];
    for (let t = 0; t <= 20; t++) {
      const angle = (t / 20) * (Math.PI / 2);
      held = quantizeStick(40 * Math.cos(angle), 40 * Math.sin(angle), held);
      if (held && seen[seen.length - 1] !== held) seen.push(held);
    }
    assert.deepEqual(seen, ['right', 'down']);
  });
});

/**
 * The stick's corner is a fifth of a phone, and taps on Rosa or her pot in
 * that corner did nothing. A touch that never steered is a tap and passes
 * through to the world; anything that walked stays the stick's.
 */
describe('a tap in the stick corner reaches the world', () => {
  it('a still, short touch is a tap', () => {
    assert.equal(stickTapped(false, 0, 90), true);
    assert.equal(stickTapped(false, STICK_DEAD - 1, STICK_TAP_MS - 1), true);
  });

  it('a touch that steered, drifted out, or rested long is not', () => {
    assert.equal(stickTapped(true, 2, 90), false, 'it chose a direction');
    assert.equal(stickTapped(false, STICK_DEAD, 90), false, 'it left the dead zone');
    assert.equal(stickTapped(false, 0, STICK_TAP_MS), false, 'a resting thumb');
  });

  // r3: a busy phone at 7 frames a second reported a 60 ms tap's lift 480
  // to 750 ms on, three frames later; every tap on the ground there died.
  it('a quick tap that a slow phone reported late is still a tap', () => {
    assert.equal(stickTapped(false, 0, 745, 3), true);
    assert.equal(stickTapped(false, 0, 1439, 9), false, 'nine frames is a thumb resting');
    assert.equal(stickTapped(false, 0, 600, STICK_TAP_FRAMES + 1), false);
  });

  it('a touch on someone drawn in the corner is theirs, however long it rests', () => {
    assert.equal(stickTapped(false, 0, 10800, 60, true), true);
    assert.equal(stickTapped(true, 30, 900, 60, true), false, 'a slide from on top of them still walks');
  });
});

/**
 * A phone lying down (iPhone 13, 750x342) drew the hint ring at about
 * (111, 173) while the stick's origin was clamped to y 212 or lower: a thumb
 * resting in the ring and sliding down walked north. The origin is now the
 * thumb, wherever it lands; only the drawn ring is kept on the glass.
 */
describe('the stick anchors where the thumb lands', () => {
  it('a thumb in the hint ring, slid 30 px down, walks down', () => {
    const [x, y] = [111, 173];
    const { origin } = anchorStick(x, y, 750, 342);
    assert.deepEqual(origin, [x, y]);
    assert.equal(quantizeStick(x - origin[0], y + 30 - origin[1], null), 'down');
    assert.equal(quantizeStick(x + 30 - origin[0], y - origin[1], null), 'right');
  });

  it('a thumb at the very edge still reads from the thumb, not the ring', () => {
    const { origin, ring } = anchorStick(6, 338, 750, 342);
    assert.deepEqual(origin, [6, 338]);
    assert.deepEqual(ring, [STICK_THROW, 342 - STICK_THROW]);
    // Resting still at the edge is still a rest, not a slide toward the ring.
    assert.equal(quantizeStick(0, 0, null), null);
  });
});

describe('a tap in the stick corner is timed by the touch, not the handler', () => {
  // On a busy phone the handlers ran 0.7 to 10 s after the touch, so every
  // tap in the stick's corner timed out and never reached the world.
  it('passes a quick tap through even when its handlers run late', async () => {
    const { makeStick } = await import('../src/ui/stick');
    const handlers: Record<string, (e: unknown) => void> = {};
    const el = (): Record<string, unknown> => ({
      hidden: false,
      style: {},
      className: '',
      innerHTML: '',
      appendChild() {},
      contains: () => false,
      querySelector: () => el(),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 300 }),
    });
    const root = { ...el(), addEventListener: (t: string, f: (e: unknown) => void) => (handlers[t] = f), setPointerCapture() {} };
    let reached = 0;
    const g = globalThis as Record<string, unknown>;
    g.window = { innerWidth: 800, innerHeight: 400 };
    g.document = { createElement: () => root, elementFromPoint: () => ({ dispatchEvent: () => reached++ }) };
    g.PointerEvent = class { constructor(public type: string) {} };
    // Frames are drawn by hand here: the stick counts them while a thumb is down.
    let queued: (() => void)[] = [];
    g.requestAnimationFrame = (f: () => void) => queued.push(f);
    const draw = (n: number) => {
      for (let i = 0; i < n; i++) {
        const now = queued;
        queued = [];
        for (const f of now) f();
      }
    };
    makeStick(el() as unknown as HTMLElement, () => {}, () => {}, () => {});
    const at = { pointerId: 1, clientX: 60, clientY: 300, preventDefault() {} };
    handlers.pointerdown!({ ...at, type: 'pointerdown', timeStamp: 1000 });
    // Handled 700 ms of wall clock later, but touched 60 ms after the press.
    const t0 = Date.now();
    while (Date.now() - t0 < 700);
    draw(1);
    handlers.pointerup!({ ...at, type: 'pointerup', timeStamp: 1060 });
    assert.equal(reached, 2, 'the world gets its pointerdown and pointerup');
    reached = 0;
    // A thumb resting half a second on a phone drawing 60 frames a second.
    handlers.pointerdown!({ ...at, type: 'pointerdown', timeStamp: 5000 });
    draw(30);
    handlers.pointerup!({ ...at, type: 'pointerup', timeStamp: 5000 + STICK_TAP_MS });
    assert.equal(reached, 0, 'a resting thumb is still not a tap');
    // The same touch stamped 750 ms apart by a phone drawing 7 frames a second.
    handlers.pointerdown!({ ...at, type: 'pointerdown', timeStamp: 9000 });
    draw(3);
    handlers.pointerup!({ ...at, type: 'pointerup', timeStamp: 9750 });
    assert.equal(reached, 2, 'a quick tap on a slow phone is a tap');
    delete g.requestAnimationFrame;
  });
});
