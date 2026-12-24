import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Cond } from '../src/content/schema';
import { COMPLETIONS, NODES, NPCS } from '../src/content/world';

/**
 * Flow snags that broke the spell in the back half: an exit the red thread
 * pointed at but the scene there could not open, and the like. Each is
 * checked against the merged world, the data the engine reads.
 */

const holds = (flags: Set<string>, c?: Cond) =>
  !c || ((c.has ?? []).every((f) => flags.has(f)) && !(c.not ?? []).some((f) => flags.has(f)));

/** Every node a conversation can reach from `start` under these flags. */
function reach(start: string, flags: Set<string>): Set<string> {
  const seen = new Set<string>();
  const todo = [start];
  while (todo.length) {
    const id = todo.pop()!;
    if (seen.has(id) || !NODES[id]) continue;
    seen.add(id);
    const n = NODES[id]!;
    if (n.next) todo.push(n.next);
    for (const c of n.choices ?? []) if (holds(flags, c.when)) todo.push(c.goto);
  }
  return seen;
}
const travels = (ids: Set<string>) => [...ids].some((id) => (NODES[id]?.effects ?? []).some((e) => e.startsWith('travel:')));

describe('a person met away from home still offers the road out', () => {
  // The Delhi exit at dusk: the thread sent the player to Bantu in the
  // langar, whose langar line had no ride to the station.
  for (const npc of NPCS.filter((n) => n.visiting)) {
    for (const arm of npc.entry) {
      const flags = new Set(arm.when?.has ?? []);
      if (!travels(reach(arm.node, flags))) continue;
      for (const [mapId, away] of Object.entries(npc.visiting!)) {
        // What they say there under these flags, as the engine picks it.
        const node = typeof away === 'string' ? away : away.find((e) => holds(flags, e.when))?.node;
        it(`${npc.id} on ${mapId} can still take the road ${arm.node} offers`, () => {
          assert.ok(node && travels(reach(node, flags)), `${node} reaches no travel under ${[...flags].join(', ')}`);
        });
      }
    }
  }

  it('Bantu in the langar offers the ride once the kite is flown, and not before', () => {
    const bantu = NPCS.find((n) => n.id === 'bantu')!;
    const away = bantu.visiting!['delhi-langar']!;
    assert.ok(Array.isArray(away));
    const pick = (flags: string[]) => away.find((e) => holds(new Set(flags), e.when))!.node;
    assert.ok(!travels(reach(pick(['c11.chit.bombay']), new Set(['c11.chit.bombay']))));
    const done = ['c11.chit.bombay', 'c11.complete'];
    assert.ok(reach(pick(done), new Set(done)).has('c11.depart'));
    assert.equal(away[away.length - 1]!.when, undefined, 'the row list ends on an unconditional arm');
  });
});

describe('a chapter closes after its goodbye, not during it', () => {
  const setters = (flag: string) =>
    Object.entries(NODES).filter(([, n]) => (n.effects ?? []).includes(`set:${flag}`)).map(([id]) => id);

  it('every chapter-close flag is set somewhere', () => {
    for (const c of COMPLETIONS) {
      const f = c.closeOn ?? c.flag;
      assert.ok(setters(f).length > 0, `nothing sets ${f}`);
    }
  });

  // Zanzibar's card used to unfold over the dawn walk, between the kanga on
  // the empty bench and the girl waving from her doorway.
  it('Zanzibar unfolds its card on the launch, after the jetty', () => {
    const c = COMPLETIONS.find((x) => x.flag === 'c7.complete')!;
    assert.ok(c.closeOn, 'the close waits on its own flag');
    const at = setters(c.closeOn!);
    assert.ok(!at.includes('c7.dawn.bench'));
    const fromJetty = reach('c7.dawn.jetty', new Set(['c7.dawn', 'c7.complete']));
    assert.ok(at.length > 0 && at.every((id) => fromJetty.has(id)), `${at} reached from the jetty`);
  });
});

describe('every shutter leaves a print', () => {
  // Chasca's Delhi shutter clicked and showed nothing. The flash now brings
  // the frame it took as a print (src/ui/print.ts), found by the photo flag
  // the same node sets, so every shutter must set one the album knows.
  it('each node that flashes sets a photograph the album can show', async () => {
    const { PHOTOS } = await import('../src/ui/album');
    const known = new Set(PHOTOS.map((p) => p.flag));
    const flashing = Object.entries(NODES).filter(([, n]) => (n.effects ?? []).includes('set:photo.flash'));
    assert.ok(flashing.length >= 10);
    for (const [id, n] of flashing) {
      const shot = (n.effects ?? []).filter((e) => e.startsWith('set:photo.') && e !== 'set:photo.flash');
      assert.ok(shot.some((e) => known.has(e.slice(4))), `${id} flashes without a print (${shot.join(', ') || 'no photo flag'})`);
    }
    assert.ok(known.has('photo.c11.kites'));
  });
});
