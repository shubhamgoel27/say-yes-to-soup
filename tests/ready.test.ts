import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ghost } from './panelrig';
import { READY_BEAT, RUN, readyBeat, tickPanels } from '../src/ui/games/run';
import { GAMES } from '../src/content/world';

/**
 * Round 2 caught the loom's first call playing while its panel was still
 * arriving, on the very Space that closed Carmen's line. Every panel now
 * opens on a ready beat: painted, held still, and only then the clock.
 */

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

describe('the ready beat', () => {
  it('holds every panel clock for about a breath after an open, then lets it run', () => {
    const seen: number[] = [];
    const p = { tick: (dt: number) => void seen.push(dt) };
    readyBeat();
    for (let i = 0; i < 60; i++) tickPanels([p], 1 / 60, false);
    assert.ok(seen.slice(0, Math.floor(READY_BEAT * 60) - 1).every((d) => d === 0), 'no clock inside the beat');
    assert.ok(seen.at(-1)! > 0, 'the clock runs after it');
    assert.equal(RUN.ready, 0);
  });

  it('the pause strip still holds everything, beat or not', () => {
    const seen: number[] = [];
    readyBeat();
    tickPanels([{ tick: (dt: number) => void seen.push(dt) }], 1 / 60, true);
    assert.equal(seen.length, 0);
    RUN.ready = 0;
  });

  it('the loom does not call while its clock is held at zero', () => {
    const g = GAMES.find((x) => x.flag === 'weave.start')!;
    const notes: number[] = [];
    const audio = new Proxy({}, { get: (_t, k) => (k === 'weaveNote' ? (n: number) => void notes.push(n) : () => {}) });
    const p = g.make(ghost(), audio as Any, () => new Set()) as Any;
    p.open(() => {});
    for (let i = 0; i < 54; i++) p.tick(0);
    assert.equal(notes.length, 0, 'Carmen waits for the page to arrive');
    p.tick(1 / 60);
    assert.equal(notes.length, 1, 'then she calls');
  });
});
