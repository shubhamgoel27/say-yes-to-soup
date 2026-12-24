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

describe('the errand chip holds one place and writes its changes in', () => {
  const fake = () => {
    const classes = new Set<string>();
    const el = {
      offsetWidth: 0,
      classList: {
        add: (c: string) => void classes.add(c),
        remove: (c: string) => void classes.delete(c),
        contains: (c: string) => classes.has(c),
      },
    } as unknown as HTMLElement;
    return { el, classes };
  };

  it('a changed errand is written in once the HUD can show it, with one turn of paper', async () => {
    const { ChipFold, CHIP_WRITE_MS } = await import('../src/ui/responsive');
    const { el, classes } = fake();
    let papers = 0;
    const chip = new ChipFold(el, () => papers++);
    chip.note('Find Rosa.');
    chip.tick(false, 0);
    assert.equal(papers, 0, 'the first errand of a session is not a change');
    chip.note('Take the bundle to Justina.');
    chip.tick(true, 100);
    assert.ok(!classes.has('writing'), 'not written behind a hushed HUD');
    chip.tick(false, 200);
    assert.ok(classes.has('writing'));
    assert.equal(papers, 1);
    chip.tick(false, 200 + CHIP_WRITE_MS);
    assert.ok(!classes.has('writing'));
    chip.note('Take the bundle to Justina.');
    chip.tick(false, 2000);
    assert.equal(papers, 1, 'the same words are not written twice');
  });

  it('a tap opens the folded chip for a while, then it folds again', async () => {
    const { ChipFold } = await import('../src/ui/responsive');
    const { el, classes } = fake();
    const chip = new ChipFold(el);
    chip.open(6000, 1000);
    chip.tick(false, 6999);
    assert.ok(classes.has('open'));
    chip.tick(false, 7000);
    assert.ok(!classes.has('open'));
  });

  it('clamps at two lines everywhere and never jumps to another corner', async () => {
    const { readFileSync } = await import('node:fs');
    const html = readFileSync('index.html', 'utf8');
    const base = html.slice(html.indexOf('#errand {'), html.indexOf('#errand[hidden]'));
    assert.match(base, /-webkit-line-clamp: 2;/);
    assert.ok(!html.includes('face-moved'), 'the chip no longer moves for a face');
    assert.match(html, /#errand\.fresh, #errand\.open, #errand:hover \{ -webkit-line-clamp: unset; \}/);
    assert.ok(!readFileSync('src/main.ts', 'utf8').includes('face-moved'));
  });
});

describe('the dog never steals the conversation', () => {
  it('a click on a person wins over the dog at their feet; the dog alone is still petted', async () => {
    const { aimedAt } = await import('../src/engine/aim');
    const { TILE } = await import('../src/engine/config');
    const bantu = { who: 'bantu', at: [5 * TILE, 5 * TILE] as [number, number] };
    // The dog sits a cell below, its centre nearer the click on Bantu's feet.
    const dog = { who: 'allqu', at: [5 * TILE, 6 * TILE - 6] as [number, number], small: true };
    assert.equal(aimedAt(5 * TILE + 8, 6 * TILE - 2, [dog, bantu]), 'bantu');
    assert.equal(aimedAt(5 * TILE + 8, 5 * TILE - 8, [dog, bantu]), 'bantu', 'his head');
    assert.equal(aimedAt(5 * TILE + 8, 6 * TILE + 6, [dog]), 'allqu');
    // Knee-high: the cell above the dog is not the dog.
    assert.equal(aimedAt(5 * TILE + 8, 6 * TILE - 14, [{ ...dog, at: [5 * TILE, 6 * TILE] as [number, number] }]), undefined);
  });

  it('the pet lines are all still there', () => {
    for (const n of ['allqu.pet1', 'allqu.pet2', 'allqu.pet3', 'allqu.pet4', 'allqu.pet5']) assert.ok(NODES[n], n);
  });
});

describe('the telegram has its own paper', () => {
  it('is marked as the telegram, and its form is built from its body', async () => {
    const { LETTERS } = await import('../src/content/world');
    const t = LETTERS.find((l) => l.id === 'oax.telegram')!;
    assert.ok(t.telegram, 'the 1975 telegram opens on the Telégrafos form');
    const { telegramHtml } = await import('../src/ui/telegram');
    const html = telegramHtml(t.body, t.from);
    assert.match(html, /TELÉGRAFOS NACIONALES/);
    // Every word after the office line is struck, ready to be revealed.
    const words = t.body.slice(1).join(' ').split(/\s+/).filter(Boolean).length;
    assert.equal((html.match(/class="tg-w"/g) ?? []).length, words);
    assert.equal((html.match(/class="tg-strip"/g) ?? []).length, t.body.length - 1);
  });

  it('the market errand replaces the five-hop chain: Chela, the lane, Chela', () => {
    const ask = NODES['c9.chela.mole']!;
    assert.ok(ask.effects?.includes('errand:chela-market'));
    const both = NODES['c9.chela.both']!;
    assert.ok(both.effects?.includes('set:c9.choco.done') && both.effects.includes('set:c9.chiles.done'));
    assert.equal(both.next, 'c9.chela.stir');
  });
});

describe('the "In [earlier place] they call it" callback, once a chapter', () => {
  // By Sicily the same recital shape read as a mechanic, not a memory. One
  // spoken one is kept per chapter; elsewhere the villager notices for you.
  // The middle chapters' two Busan echoes in Kerala are protected (deom at
  // Shaji's stall, the hand under the bag); the back half is what wore thin.
  const BACK_HALF = new Set(['delhi', 'zanzibar', 'sicily', 'oaxaca', 'return']);
  it('no back-half chapter offers the player more than one place-name recital', async () => {
    const { CHAPTERS } = await import('../src/content/world');
    const PLACES = /\b(Peru|Kerala|Zanzibar|Delhi|Japan|Busan|Korea|Shionoura|Sicily|La Caleta)\b/;
    for (const c of CHAPTERS.filter((x) => BACK_HALF.has(x.id))) {
      const recitals = Object.values(c.nodes).flatMap((n) =>
        (n.choices ?? []).filter((ch) => ch.when && /^["“]In /.test(ch.text) && PLACES.test(ch.text)),
      );
      assert.ok(recitals.length <= 1, `${c.id}: ${recitals.map((r) => r.text).join(' | ')}`);
    }
  });
});

describe('mail arrives in the world, and one line goes back', () => {
  it('Marisol\'s letters wait under Fumi\'s cat and in Sun-hee\'s basin, not only at a window', async () => {
    const { EXAMINES } = await import('../src/content/world');
    assert.ok(EXAMINES['nekonap']!.some((a) => a.map === 'minshuku' && a.node === 'c4.mail.neko'));
    assert.ok(EXAMINES['basin']!.some((a) => a.map === 'busan' && a.node === 'c5.mail.fish'));
    assert.ok(NODES['c4.mail.neko']!.effects!.includes('letter:c4.marisol'));
    assert.ok(NODES['c5.mail.fish']!.effects!.includes('letter:c5.marisol'));
  });

  it('the line written back to Marisol is quoted in her next letter', async () => {
    const { LETTERS } = await import('../src/content/world');
    const first = LETTERS.find((l) => l.id === 'c4.marisol' && l.reply)!;
    const reply = NODES[first.reply!]!;
    const flags = reply.choices!.map((c) => NODES[c.goto]!.effects!.find((e) => e.startsWith('set:'))!.slice(4));
    for (const f of flags) {
      assert.ok(LETTERS.some((l) => l.id === 'c5.marisol' && l.when?.has?.includes(f)), `no Busan letter answers ${f}`);
    }
  });
});
