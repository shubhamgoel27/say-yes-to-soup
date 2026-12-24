import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BOWL, bowlBody, lineNaming, parseBowl } from '../src/ui/ceremony';
import { THOUGHT, thoughtAt } from '../src/ui/thoughts';
import { callPlace } from '../src/ui/call';
import { syllablesOf } from '../src/engine/audio';
import { Textbox } from '../src/ui/textbox';
import { CHAPTERS, JOURNAL_BY_ID, NODES, NPCS } from '../src/content/world';
import { SEATS } from '../src/content/staging';
import type { GameState } from '../src/engine/state';
import type { NodeMap } from '../src/content/schema';

/**
 * Saying yes is the game's signature gesture: the bowl lands, the traveler
 * bows, a word lifts out of the words. These pin the timing those beats are
 * built on and the content that calls them.
 */

describe('the bowl lands', () => {
  it('falls, lands on its beat, squashes wide, and settles still', () => {
    assert.ok(bowlBody(0, false).y < -1, 'starts well above the table');
    assert.equal(bowlBody(BOWL.land, false).y, 0);
    const squash = bowlBody(BOWL.land + 0.04, false);
    assert.ok(squash.sx > 1.03 && squash.sy < 0.97, 'flat and wide just after the tok');
    const rest = bowlBody(BOWL.settled + 0.01, false);
    assert.deepEqual([rest.sx, rest.sy, rest.y], [1, 1, 0]);
  });

  it('with reduced motion it is simply there, fading in', () => {
    for (const t of [0, 0.1, 0.4, 1]) {
      const b = bowlBody(t, true);
      assert.deepEqual([b.y, b.sx, b.sy], [0, 1, 1]);
    }
    assert.equal(bowlBody(0.3, true).a, 1);
  });

  it('keeps the whole beat to about three seconds', () => {
    // Landing to prompt, then the yes: the bow, the stamp, gone.
    assert.ok(BOWL.prompt + BOWL.done <= 3, `${BOWL.prompt + BOWL.done}s`);
  });

  it('reads its line from the effect, the last line when none is given', () => {
    assert.deepEqual(parseBowl('dishes.sudado@2', 4), { dish: 'dishes.sudado', line: 2 });
    assert.deepEqual(parseBowl('dishes.rosasoup', 4), { dish: 'dishes.rosasoup', line: 3 });
    assert.deepEqual(parseBowl('dishes.rosasoup@9', 4), { dish: 'dishes.rosasoup', line: 3 });
  });
});

describe('every chapter says yes to a bowl', () => {
  const bowlsIn = (nodes: NodeMap) =>
    Object.entries(nodes).flatMap(([id, n]) => (n.effects ?? []).filter((e) => e.startsWith('bowl:')).map((e) => [id, e] as const));

  it('the first meal of every chapter lands as a bowl', () => {
    for (const ch of CHAPTERS) {
      const feeds = Object.values(ch.nodes).some((n) => (n.effects ?? []).some((e) => e.startsWith('journal:dishes.')));
      if (!feeds) continue;
      assert.ok(bowlsIn(ch.nodes).length >= 1, `${ch.id} feeds you and never lands a bowl`);
    }
  });

  it('each bowl brings its own dish page, or one already in the book', () => {
    for (const [id, eff] of bowlsIn(NODES)) {
      const { dish } = parseBowl(eff.slice(5), NODES[id]!.lines.length);
      assert.ok(JOURNAL_BY_ID.has(dish), `${id}: ${dish} is no page`);
      const grants = NODES[id]!.effects!.includes(`journal:${dish}`);
      const earlier = Object.values(NODES).some((n) => n !== NODES[id] && n.effects?.includes(`journal:${dish}`));
      assert.ok(grants || earlier, `${id}: ${dish} is never written`);
    }
  });

  it('Rosa’s "Sit, sit" sits you down, by her pot, before the bowl lands', () => {
    const seat = SEATS.find((s) => s.nodes.includes('rosa.first'));
    assert.ok(seat, 'rosa.first is a talk you sit down for');
    assert.equal(seat!.map, 'village');
    const rosa = NPCS.find((n) => n.id === 'rosa')!;
    const d = Math.abs(seat!.at[0] - rosa.pos[0]) + Math.abs(seat!.at[1] - rosa.pos[1]);
    assert.ok(d <= 2, `the stool is ${d} cells from her`);
    assert.ok(NODES['rosa.first']!.effects!.includes('bowl:dishes.rosasoup'));
  });

  it('the baraza’s "You sit" and Teófilo’s kept stool sit you down too', () => {
    assert.ok(SEATS.some((s) => s.nodes.includes('c7.rashid.sat')));
    assert.ok(SEATS.some((s) => s.nodes.includes('teofilo.first')));
  });
});

describe('Zoila is seeded in the first five minutes', () => {
  it('Aurelio looks at the stitch, both ways his first talk can go', () => {
    for (const id of ['aurelio.first.echo', 'aurelio.first.business']) {
      assert.ok(NODES[id]!.lines.some((l) => /That stitch/.test(l.text)), id);
    }
  });
  it('Teófilo names the stool, and the epilogue still pays it off', () => {
    assert.ok(NODES['teofilo.first']!.lines.some((l) => l.who === 'Don Teófilo' && /Zoila/.test(l.text)));
    assert.ok(NODES['teofilo.epilogue']!.lines.some((l) => /Zoila/.test(l.text)));
  });
});

describe('a word is learned on the line that says it', () => {
  it('finds the word in the words, whatever its accents or case', () => {
    const lines = [{ text: 'Sulpayki, we say. Sool-PIE-kee.' }, { text: 'It costs nothing.' }];
    assert.equal(lineNaming(lines, 'Sulpayki'), 0);
    assert.equal(lineNaming([{ text: 'one' }, { text: 'Said: ALLILLANCHU.' }], 'Allillanchu'), 1);
    assert.equal(lineNaming([{ text: 'Cafe con leche' }], 'Café'), 0);
  });
  it('finds a word said in another form by its stem', () => {
    const echo = [{ text: 'Allillanmi! Ha. You said it like a sneeze.' }, { text: 'But you said it.' }, { text: 'That stitch.' }];
    assert.equal(lineNaming(echo, 'Allillanchu'), 0);
  });
  it('falls back to the last line', () => {
    assert.equal(lineNaming([{ text: 'a' }, { text: 'b' }, { text: 'c' }], 'Rosa’s soup'), 2);
  });
  it('says a word in as many syllables as it has', () => {
    assert.equal(syllablesOf('Sulpayki'), 3);
    assert.equal(syllablesOf('Haku'), 2);
    assert.equal(syllablesOf('Allillanchu'), 4);
    assert.equal(syllablesOf('ハングル'), 2);
    assert.ok(syllablesOf('Jal meokkessumnida') <= 6);
  });
});

describe('the text box waits for a ceremony', () => {
  function el() {
    return {
      hidden: true,
      textContent: '',
      innerHTML: '',
      offsetWidth: 0,
      children: [],
      style: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      appendChild() {},
    };
  }

  it('holds a finished line: no arrow, the button goes to the ceremony, then goes on', () => {
    (globalThis as { document?: unknown }).document = {
      body: { classList: { toggle() {}, contains: () => false } },
      documentElement: {},
    };
    const arrow = el();
    const els = { root: el(), portrait: el(), name: el(), text: el(), arrow, choices: el() };
    const state = { apply() {}, check: () => true, playerName: '' } as unknown as GameState;
    const tb = new Textbox(els as never, state);
    const nodes = { n: { lines: [{ text: 'A bowl lands.' }, { text: 'Steam.' }] } } as unknown as NodeMap;
    let held = 0;
    tb.onLineDone = (node, line) => node === 'n' && line === 0;
    tb.onHeldAction = () => held++;
    tb.open(nodes, 'n', null);
    tb.onAction(); // finish typing: the line is done, and held
    assert.equal(tb.isHeld, true);
    assert.equal(arrow.hidden, true);
    tb.onAction();
    tb.onDir('down');
    assert.equal(held, 1, 'the press went to the ceremony');
    assert.equal(tb.currentLine, 0, 'and did not turn the line');
    tb.release();
    assert.equal(tb.isHeld, false);
    assert.equal(arrow.hidden, false, 'the way on appears as it would have');
    tb.onAction();
    assert.equal(tb.currentLine, 1);
  });
});

describe('sitting keeps the traveler in the picture', () => {
  it('a thought rises, holds, and fades', () => {
    assert.equal(thoughtAt(0, false).a, 0);
    assert.equal(thoughtAt(2, false).a, 1);
    assert.ok(thoughtAt(THOUGHT.life - 0.1, false).a < 0.2);
    assert.ok(thoughtAt(THOUGHT.life, false).y >= THOUGHT.drift - 0.01, 'drifts its 20px');
  });
  it('with reduced motion a thought fades where it is', () => {
    for (const t of [0.3, 2, 5]) assert.equal(thoughtAt(t, true).y, 0);
  });
});

describe('Rosa calls from where she is', () => {
  it('over her head in view, pinned to the nearest edge out of it', () => {
    assert.deepEqual(callPlace(300, 200, 1280, 720, 70).edge, false);
    const below = callPlace(500, 1400, 1280, 720, 70);
    assert.equal(below.edge, true);
    assert.equal(Math.round(below.y), 720 - 70);
    assert.ok(below.x > 500 && below.x < 640, 'on the line from the middle toward her');
  });
});
