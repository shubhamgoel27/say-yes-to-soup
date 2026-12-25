import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/**
 * "K keeps a copy": a kept print is one flag, print.<chapter>.<key>.<id>,
 * and a postcard whose front is that print names it as k-<key>. Old journals
 * have neither, and their postcards must read exactly as they always did.
 */

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};
(globalThis as { location?: unknown }).location = { search: '' };

const { parsePrint, printsIn, printKey, printTitle } = await import('../src/ui/keepcopy');
const { parsePostcard, postcardFlag, postcardsIn, frontsFor, frontOf } = await import('../src/ui/postcards');
const { PLAY_LINE } = await import('../src/ui/keepsave');

const none = () => false;

describe('a kept print', () => {
  it('reads back from its flag', () => {
    assert.deepEqual(parsePrint('print.shionoura.kingyo.my2nt42n55'), {
      chapter: 'shionoura',
      key: 'kingyo',
      id: 'my2nt42n55',
      flag: 'print.shionoura.kingyo.my2nt42n55',
    });
  });

  it('ignores anything that is not one, or names no stop on her route', () => {
    for (const f of ['print', 'print.shionoura.kingyo', 'print.nowhere.kingyo.abc', 'print.shionoura.Kingyo.abc', 'printx.a.b.c']) {
      assert.equal(parsePrint(f), null, f);
    }
  });

  it('keys a dish by its written name', () => {
    assert.equal(printKey('mole negro'), 'mole-negro');
    assert.equal(printKey('ssiat hotteok'), 'ssiat-hotteok');
    assert.equal(printTitle('mole-negro'), 'mole negro');
    assert.equal(printTitle('ofrenda'), 'An ofrenda for Nani');
  });

  it('lists in the order kept, one chapter at a time when asked', () => {
    const flags = ['intro.done', 'print.chaska-pampa.watia.a1', 'print.shionoura.kingyo.b2', 'print.shionoura.onigiri.c3'];
    assert.deepEqual(printsIn(flags).map((p) => p.id), ['a1', 'b2', 'c3']);
    assert.deepEqual(printsIn(flags, 'shionoura').map((p) => p.key), ['kingyo', 'onigiri']);
  });
});

describe('a print as a postcard front', () => {
  const flags = ['print.shionoura.kingyo.b2', 'print.shionoura.onigiri.c3'];

  it('comes first, newest first, before the three painted fronts', () => {
    const fronts = frontsFor('shionoura', none, flags);
    assert.deepEqual(fronts.map((f) => f.token), ['k-onigiri', 'k-kingyo', '0', '1', '2']);
    assert.equal(fronts[0]?.kind, 'print');
  });

  it('leaves a chapter with no print exactly the three it always offered', () => {
    assert.deepEqual(frontsFor('busan', none, flags).map((f) => f.token), ['0', '1', '2']);
    assert.deepEqual(frontsFor('busan', none).map((f) => f.kind), ['view', 'detail', 'dish']);
  });

  it('is written as k-<key> and read back', () => {
    const flag = postcardFlag('shionoura', 'k-kingyo', 1);
    assert.equal(flag, 'postcard.shionoura.k-kingyo.1');
    assert.deepEqual(parsePostcard(flag), { chapter: 'shionoura', front: 0, line: 1, print: 'kingyo' });
    assert.equal(frontOf(parsePostcard(flag)!, none, flags).print?.key, 'kingyo');
  });

  it('falls back to the painted view when the journal no longer keeps that print', () => {
    const w = parsePostcard('postcard.shionoura.k-kingyo.1')!;
    assert.equal(frontOf(w, none, []).kind, 'view');
  });
});

describe('an old journal’s postcards', () => {
  it('read exactly as before, by painted-front index', () => {
    assert.deepEqual(parsePostcard('postcard.chaska-pampa.2.0'), { chapter: 'chaska-pampa', front: 2, line: 0 });
    const w = postcardsIn(['postcard.busan.1.2', 'postcard.written'])[0]!;
    assert.equal(frontOf(w, none).kind, 'detail');
  });

  it('keep the same front even once a print is kept in that chapter', () => {
    const w = parsePostcard('postcard.shionoura.2.0')!;
    assert.equal(frontOf(w, none, ['print.shionoura.kingyo.b2']).kind, 'dish');
  });
});

describe('every picture that leaves the game', () => {
  it('says where to play it', () => {
    assert.equal(PLAY_LINE, 'Say Yes to Soup · shubham.gg/say-yes-to-soup');
  });
});
