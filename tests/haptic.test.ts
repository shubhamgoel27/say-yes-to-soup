import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { BUZZ_ON, attachHaptics, buzzAllowed } from '../src/ui/haptic';

/**
 * A tiny buzz for the small joys (phone lens r1, #7): it rides on the
 * sounds that already mark them, has its own Settings row, and is quieted
 * by Reduce motion.
 */
const cls = (...on: string[]) => ({ contains: (c: string) => on.includes(c) });

describe('the gentle buzz', () => {
  it('buzzes only where it can, and only when allowed', () => {
    assert.equal(buzzAllowed(true, cls()), true);
    assert.equal(buzzAllowed(false, cls()), false, 'iOS Safari has no vibrate');
    assert.equal(buzzAllowed(true, cls('buzz-off')), false, 'the Settings row');
    assert.equal(buzzAllowed(true, cls('reduce-motion')), false, 'Reduce motion quiets it');
    assert.equal(buzzAllowed(true, null), false);
  });

  it('wraps the joy sounds without changing what they play or return', () => {
    const heard: string[] = [];
    const bus = {
      dig: () => void heard.push('dig'),
      chime: () => void heard.push('chime'),
      weaveDone: () => void heard.push('done'),
      bump: () => void heard.push('bump'),
      self() {
        return this;
      },
    };
    const bump = bus.bump;
    attachHaptics(bus);
    bus.dig();
    bus.chime();
    bus.weaveDone();
    assert.deepEqual(heard, ['dig', 'chime', 'done']);
    assert.equal(bus.bump, bump, 'a miss is not a joy');
    assert.deepEqual(Object.keys(BUZZ_ON).sort(), ['chime', 'dig', 'weaveDone']);
  });

  it('every sound it rides on is a real AudioBus method', () => {
    const src = readFileSync('src/engine/audio.ts', 'utf8');
    for (const name of Object.keys(BUZZ_ON)) assert.match(src, new RegExp(`\\n  ${name}\\(`), name);
  });
});
