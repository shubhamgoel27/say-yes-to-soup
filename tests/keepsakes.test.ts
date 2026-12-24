import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CHAPTERS, DIG_SPOTS, EXAMINES, REGION_MAPS, TASKS } from '../src/content/world';
import { taskText } from '../src/content/guide';
import { papasOwed, shelfCell, shelfFlag } from '../src/ui/papapop';
import { PAPA_LOOKS } from '../src/art/papas';
import { passport, stampName } from '../src/ui/passport';
import { ROUTE } from '../src/content/route';

/**
 * Keepsakes: what you collect is visible, small, and finishable. Every one
 * of them is derived from flags a journey already keeps (or adds flags old
 * journeys simply lack), so a journal walked before any of this opens with
 * its keepsakes already in place.
 */

const flagsOf = (...f: string[]) => {
  const s = new Set(f);
  return { has: (x: string) => s.has(x), set: s };
};

describe('potatoes you can see', () => {
  const digFlags = DIG_SPOTS.map((s) => s.flag);

  it('five papas, five looks, five stones on the pirca', () => {
    assert.equal(DIG_SPOTS.length, 5);
    assert.equal(PAPA_LOOKS.length, 5);
    const village = REGION_MAPS['village'];
    assert.ok(village);
    for (let i = 0; i < 5; i++) {
      const [x, y] = shelfCell(i);
      const oc = village.objects?.[y]?.[x] ?? ' ';
      assert.equal(village.legend[oc]?.t, 'pirca', `the stone at ${x},${y} is plain pirca to dress`);
      assert.ok(EXAMINES[`pircapapa${i + 1}`]?.length, `papa ${i + 1} on the wall can be looked at`);
    }
  });

  it('every shelf stone is a chapter dressing on its papa flag', () => {
    const ch = CHAPTERS[0]!;
    for (let i = 0; i < 5; i++) {
      const d = ch.dressings?.find((x) => x.when.has?.includes(shelfFlag(i)));
      assert.ok(d, `a dressing for ${shelfFlag(i)}`);
      const [x, y] = shelfCell(i);
      assert.deepEqual(d.cells?.[0]?.slice(0, 2), [x, y]);
      assert.equal(d.cells?.[0]?.[2]?.t, `pircapapa${i + 1}`);
    }
  });

  it('an old journey that dug before the row existed gets its whole row', () => {
    const s = flagsOf('dig.invite', 'dig.1', 'dig.3', 'dig.5', 'dig.done');
    assert.deepEqual(papasOwed(s.has, digFlags, null), [0, 2, 4]);
  });

  it('the papa in the air is not shelved twice, and shelved ones are not owed', () => {
    const s = flagsOf('dig.1', 'dig.2', 'papa.1');
    assert.deepEqual(papasOwed(s.has, digFlags, 1), []);
    assert.deepEqual(papasOwed(s.has, digFlags, null), [1]);
  });

  it('a fresh journey owes nothing', () => {
    assert.deepEqual(papasOwed(flagsOf().has, digFlags, null), []);
  });

  it('the dig task counts as it goes', () => {
    const t = TASKS.find((x) => x.tally?.includes('dig.1'));
    assert.ok(t, 'the dig task carries a tally');
    assert.match(taskText(t, flagsOf('dig.invite')), /\(0 of 5\)/);
    const four = flagsOf('dig.invite', 'dig.1', 'dig.2', 'dig.4', 'dig.5');
    assert.match(taskText(t, four), /\(4 of 5\)/);
    assert.ok(!taskText(t, four).includes('{tally}'));
  });

  it('a task with no tally reads exactly as written', () => {
    const t = TASKS.find((x) => !x.tally);
    assert.ok(t);
    assert.equal(taskText(t, flagsOf()), t.text);
  });
});

describe('the stamp passport', () => {
  it('has a frame for every stop, named as the journey card names it', () => {
    const p = passport([]);
    assert.equal(p.length, ROUTE.length);
    assert.equal(p.length, 11);
    assert.equal(stampName(6), 'Kucha Aab-o-Daana');
    assert.equal(stampName(10), 'home');
    for (const f of p) assert.ok(f.hop.length > 0);
  });

  it('a blank journal has its first stop inked: every journey began there', () => {
    const p = passport([]);
    assert.ok(p[0]?.inked);
    assert.ok(p.slice(1).every((f) => !f.inked));
  });

  it('inks a stop by its arrival flag, wherever the journal was saved', () => {
    const p = passport(['c2.arrived', 'c3.arrived', 'c4.arrived']);
    assert.deepEqual(
      p.map((f) => f.inked),
      [true, true, true, true, false, false, false, false, false, false, false],
    );
    assert.ok(p[3]?.here);
  });
});

describe('the little more', () => {
  it('one name per stop on her route, each carried by a real page', async () => {
    const { LITTLE_MORE, littleMoreCount, littleMoreWord } = await import('../src/ui/littlemore');
    const { JOURNAL } = await import('../src/content/world');
    const ids = new Set(JOURNAL.map((e) => e.id));
    assert.deepEqual(LITTLE_MORE.map((m) => m.stop), ROUTE.map((_r, i) => i));
    for (const m of LITTLE_MORE) {
      assert.ok(ids.has(m.page), `${m.page} is a journal page`);
      if (m.also) assert.ok(ids.has(m.also.page), `${m.also.page} is a journal page`);
      assert.ok(!/—/.test(m.gloss), 'no em dashes');
    }
    assert.equal(littleMoreWord('words.deom'), 'deom');
    assert.equal(littleMoreWord('words.jeong'), 'jeong');
    assert.equal(littleMoreWord('words.wawa'), null);
    // An old journal simply counts what it already holds.
    const held = new Set(['words.yapa', 'words.jeong']);
    assert.equal(littleMoreCount((id) => held.has(id)), 2);
  });
});
