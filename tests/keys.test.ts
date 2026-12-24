import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/**
 * Held input that outlives the hand holding it. Input only touches the window
 * it is attached to and navigator.getGamepads, so a tiny event target and a
 * pad list we control are all the browser these tests need.
 */

type Pad = { connected: boolean; mapping: string; buttons: { pressed: boolean }[]; axes: number[] };
let pads: (Pad | null)[] = [];
Object.defineProperty(globalThis, 'navigator', {
  value: { getGamepads: () => pads },
  configurable: true,
});

import { Input } from '../src/engine/input';

function rig() {
  const target = new EventTarget();
  const input = new Input();
  input.attach(target as unknown as Window);
  const key = (type: 'keydown' | 'keyup', code: string) => {
    const e = new Event(type) as Event & { code: string; repeat: boolean };
    e.code = code;
    e.repeat = false;
    target.dispatchEvent(e);
  };
  /** Two frames: the first spends any leftover tap, the second is the hold. */
  const held = () => {
    input.intent();
    return input.intent();
  };
  return { target, input, key, held };
}

const stickRight = (): Pad => ({
  connected: true,
  mapping: 'standard',
  buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
  axes: [1, 0, 0, 0],
});

describe('a direction held by two keys', () => {
  it('W still walks after ArrowUp is let go', () => {
    const { key, held } = rig();
    key('keydown', 'KeyW');
    key('keydown', 'ArrowUp');
    key('keyup', 'ArrowUp');
    assert.equal(held(), 'up');
    key('keyup', 'KeyW');
    assert.equal(held(), null);
  });

  it('a touch lift does not drop a direction a key still holds', () => {
    const { input, key, held } = rig();
    key('keydown', 'KeyD');
    input.holdDir('right');
    input.releaseDir('right');
    assert.equal(held(), 'right');
  });
});

describe('a pad that goes away mid-walk', () => {
  it('stops walking when the pad disconnects with the stick held', () => {
    const { target, input, held } = rig();
    pads = [stickRight()];
    target.dispatchEvent(new Event('gamepadconnected'));
    input.pollGamepad();
    assert.equal(held(), 'right');
    pads = [];
    target.dispatchEvent(new Event('gamepaddisconnected'));
    input.pollGamepad();
    assert.equal(held(), null);
  });
});

describe('shortcuts are not steps', () => {
  const chord = (rigged: ReturnType<typeof rig>, code: string, mods: Record<string, boolean>) => {
    const e = new Event('keydown') as Event & Record<string, unknown>;
    Object.assign(e, { code, repeat: false, ...mods });
    rigged.target.dispatchEvent(e);
  };

  it('Cmd+A does not start a walk the missing keyup could never end', () => {
    const r = rig();
    chord(r, 'KeyA', { metaKey: true });
    assert.equal(r.held(), null);
  });

  it('letting go of Cmd releases a direction whose keyup macOS swallowed', () => {
    const r = rig();
    r.key('keydown', 'KeyD');
    assert.equal(r.held(), 'right');
    // Cmd goes down, D comes up under it: macOS sends no keyup for D.
    r.key('keyup', 'MetaLeft');
    assert.equal(r.held(), null);
  });
});

describe('a pad across a lost focus', () => {
  it('a stick still held after the window comes back walks again', () => {
    const { target, input, held } = rig();
    pads = [stickRight()];
    target.dispatchEvent(new Event('gamepadconnected'));
    input.pollGamepad();
    assert.equal(held(), 'right');
    target.dispatchEvent(new Event('blur'));
    assert.equal(held(), null);
    input.pollGamepad();
    assert.equal(held(), 'right');
  });
});

describe('held keys and an embedding page', () => {
  const keyEv = (r: ReturnType<typeof rig>, code: string, repeat: boolean, target?: unknown) => {
    const e = new Event('keydown', { cancelable: true }) as Event & Record<string, unknown>;
    Object.assign(e, { code, repeat });
    if (target) Object.defineProperty(e, 'target', { value: target });
    r.target.dispatchEvent(e);
    return e.defaultPrevented;
  };

  it('a held arrow or Space does not scroll the page around the game', () => {
    const r = rig();
    assert.equal(keyEv(r, 'ArrowDown', true), true);
    assert.equal(keyEv(r, 'Space', true), true);
    assert.equal(keyEv(r, 'PageDown', false), true);
  });

  it("keys typed into a field stay the field's", () => {
    const r = rig();
    assert.equal(keyEv(r, 'Space', true, { tagName: 'INPUT' }), false);
    assert.equal(keyEv(r, 'End', false, { tagName: 'INPUT' }), false);
  });

  it('X on a pad asks for the thread and reports the press', () => {
    const { target, input } = rig();
    let presses = 0;
    input.onPadPress = () => presses++;
    const pad = stickRight();
    pad.axes = [0, 0, 0, 0];
    pads = [pad];
    target.dispatchEvent(new Event('gamepadconnected'));
    pad.buttons[2]!.pressed = true;
    input.pollGamepad();
    assert.equal(input.takeThread(), true);
    assert.equal(presses, 1);
  });
});

/** A touch screen has no Space to hold: a finger resting on the star (or on
 * a lean game's art) stands in for it, until that finger lifts. */
describe('a resting finger is a held action', () => {
  it('holds while any touch rests, and lets go with each lift', () => {
    const input = new Input();
    assert.equal(input.actionHeld(), false);
    input.holdAction(7, true);
    input.holdAction(9, true);
    assert.equal(input.actionHeld(), true);
    input.holdAction(7, false);
    assert.equal(input.actionHeld(), true, 'the other finger still rests');
    input.holdAction(9, false);
    assert.equal(input.actionHeld(), false);
  });
});
