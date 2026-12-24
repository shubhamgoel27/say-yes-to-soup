import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/**
 * Old journals and the keepsakes. Every keepsake is read from flags and pages
 * a journey already keeps, plus postcard flags an old journal simply lacks,
 * so a save written before any of this must load untouched and open with its
 * keepsakes already in place: the papa row, the stamps, the little more and
 * the charms; no postcards, and nothing broken. state.ts touches
 * localStorage only at call time, so an in-memory stand-in is all it needs.
 */

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};
(globalThis as { location?: unknown }).location = { search: '' };

const { GameState, setActiveSlot } = await import('../src/engine/state');
const { papasOwed } = await import('../src/ui/papapop');
const { DIG_SPOTS } = await import('../src/content/world');
const { passport } = await import('../src/ui/passport');
const { charmsHeld, charmsWorn } = await import('../src/art/charms');
const { postcardFlag, postcardsIn, parsePostcard, POSTCARD_LINES } = await import('../src/ui/postcards');
const { littleMoreCount } = await import('../src/ui/littlemore');

/** A save exactly as the game wrote it before the keepsakes existed. */
const OLD_SAVE = {
  flags: [
    'intro.done', 'dig.invite', 'dig.1', 'dig.2', 'dig.3', 'dig.4', 'dig.5', 'dig.done', 'story.complete',
    'c2.arrived', 'c2.ride.done', 'c2.complete', 'c3.arrived', 'c3.complete', 'c4.arrived', 'c4.kingyo.done',
    'c4.complete', 'c5.arrived', 'c5.complete', 'c6.arrived', 'c6.complete', 'c11.arrived', 'c11.kite.done',
  ],
  journal: ['customs.ayni', 'words.yapa', 'words.deom', 'customs.thodaaur'],
  errand: null,
  place: { map: 'delhi', x: 20, y: 20, dir: 'down' },
  name: 'Mira',
  look: null,
  walked: 1766000000000,
};

function loadOld(): InstanceType<typeof GameState> {
  store.clear();
  setActiveSlot(0);
  store.set('elsewhere.save', JSON.stringify(OLD_SAVE));
  const s = new GameState();
  s.load();
  return s;
}

describe('a journal from before the keepsakes', () => {
  it('loads whole', () => {
    const s = loadOld();
    assert.equal(s.playerName, 'Mira');
    assert.equal(s.pageCount(), 4);
    assert.ok(s.has('c11.kite.done'));
  });

  it('owes its whole papa row, and nothing else is in flight', () => {
    const s = loadOld();
    assert.deepEqual(papasOwed((f) => s.has(f), DIG_SPOTS.map((d) => d.flag), null), [0, 1, 2, 3, 4]);
  });

  it('opens its passport stamped as far as it came', () => {
    const s = loadOld();
    const p = passport(s.flagSet());
    assert.deepEqual(p.map((f) => f.inked), [true, true, true, true, true, true, true, false, false, false, false]);
    assert.ok(p[6]?.here, 'Delhi is where it is');
  });

  it('wears its three most recent charms, and holds every one', () => {
    const s = loadOld();
    assert.deepEqual(charmsHeld(s.flagSet()).map((c) => c.kind), ['reed', 'goldfish', 'patang']);
    assert.deepEqual(charmsWorn(s.flagSet()), ['reed', 'goldfish', 'patang']);
  });

  it('counts the little more from the pages it already has', () => {
    const s = loadOld();
    assert.equal(littleMoreCount((id) => s.hasPage(id)), 4);
  });

  it('has no postcards, and a written one survives the next save and load', () => {
    const s = loadOld();
    assert.deepEqual(postcardsIn(s.flagSet()), []);
    s.set(postcardFlag('kerala', 2, 0));
    s.save();
    const again = new GameState();
    again.load();
    assert.deepEqual(postcardsIn(again.flagSet()), [{ chapter: 'kerala', front: 2, line: 0 }]);
  });
});

describe('postcards are kept as flags', () => {
  it('reads back only real cards', () => {
    assert.deepEqual(parsePostcard('postcard.delhi.1.2'), { chapter: 'delhi', front: 1, line: 2 });
    assert.equal(parsePostcard('postcard.written'), null);
    assert.equal(parsePostcard('postcard.nowhere.1.1'), null);
    assert.equal(parsePostcard('postcard.delhi.7.1'), null);
  });

  it('keeps one card per chapter, the first written, in the order written', () => {
    const got = postcardsIn(['postcard.busan.0.1', 'x', 'postcard.crossing.2.2', 'postcard.busan.1.1']);
    assert.deepEqual(got.map((w) => w.chapter), ['busan', 'crossing']);
    assert.equal(got[0]?.front, 0);
  });

  it('every chapter that closes has three short lines, no em dashes', () => {
    for (const [ch, lines] of Object.entries(POSTCARD_LINES)) {
      assert.equal(lines.length, 3, ch);
      for (const l of lines) {
        assert.ok(l.length <= 90, `${ch}: "${l}" is short`);
        assert.ok(!l.includes('—'), `${ch}: no em dash`);
      }
    }
  });
});

describe('charms by recency', () => {
  it('shows at most three, the newest, and lets the kanga go to the altar', () => {
    const flags = ['c2.ride.done', 'c4.kingyo.done', 'c7.kanga.done', 'c11.kite.done', 'c9.ofrenda.done'];
    assert.deepEqual(charmsWorn(flags), ['kanga', 'patang', 'sprig']);
    assert.deepEqual(charmsWorn([...flags, 'c9.of.kanga']), ['goldfish', 'patang', 'sprig']);
    assert.deepEqual(charmsWorn([]), []);
  });
});

describe('every closing chapter can be written home from', () => {
  it('has postcard lines', async () => {
    const { CHAPTERS } = await import('../src/content/world');
    const { ROUTE } = await import('../src/content/route');
    for (const c of CHAPTERS) {
      const at = ROUTE.findIndex((s) => s.id === c.id);
      if (at < 0 || !ROUTE[at + 1]) continue;
      assert.ok(POSTCARD_LINES[c.id], `${c.id} has lines`);
    }
  });
});
