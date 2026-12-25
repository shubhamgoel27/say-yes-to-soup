import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BOWL, Ceremonies, LIFT, LIFT_COALESCE, SERVINGS, YES, bowlBody, bowlHeld, lineNaming, parseBowl, servingFor, type CeremonyHost } from '../src/ui/ceremony';
import { seatOnto, SEAT_REACH } from '../src/engine/seat';
import { THOUGHT, thoughtAt } from '../src/ui/thoughts';
import { callPlace, clampCall } from '../src/ui/call';
import { syllablesOf } from '../src/engine/audio';
import { Textbox } from '../src/ui/textbox';
import { CHAPTERS, JOURNAL_BY_ID, NODES, NPCS } from '../src/content/world';
import { SEATS } from '../src/content/staging';
import type { GameState } from '../src/engine/state';
import type { NodeMap } from '../src/content/schema';

/**
 * Saying yes is the game's signature gesture: the bowl lands, the traveler
 * takes it up in both hands and tastes it, the feeder answers, and only then
 * the page is filed; a word lifts out of the words. These pin the timing
 * those beats are built on and the content that calls them.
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
    // Landing to prompt, then the yes: taken, tasted, answered, filed.
    assert.ok(BOWL.prompt + YES.done <= 3, `${BOWL.prompt + YES.done}s`);
  });

  it('is eaten before it is filed: take, sip, thought, answer, and only then the page', () => {
    const order = [YES.take, YES.savor, YES.think, YES.lower, YES.fly, YES.stamp, YES.done];
    for (let i = 1; i < order.length; i++) assert.ok(order[i]! > order[i - 1]!, `beat ${i} after beat ${i - 1}`);
    assert.ok(YES.sip >= YES.take && YES.answer > YES.savor && YES.answer < YES.fly);
  });

  it('goes from the table to the chest to the lips and back down', () => {
    assert.equal(bowlHeld(0, false), 0);
    assert.equal(bowlHeld(YES.take, false), 1);
    assert.equal(bowlHeld(YES.sip + 0.2, false), 2);
    assert.equal(bowlHeld(YES.lower + 0.2, false), 1);
    // Reduced motion: in one place, then the next, never between.
    for (let y = 0; y < YES.fly; y += 0.05) assert.ok(Number.isInteger(bowlHeld(y, true)), `calm at ${y}`);
  });

  it('a glass set down by a hand falls a shorter way and gives less', () => {
    assert.ok(bowlBody(0, false, true).y > bowlBody(0, false).y);
    assert.ok(bowlBody(BOWL.land + 0.04, false, true).sx < bowlBody(BOWL.land + 0.04, false).sx);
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

  it('every later sitting on the baraza is sat, not stood on the bench', () => {
    for (const n of ['c7.rashid.coffee', 'c7.rashid.her', 'c7.rashid.her2', 'c7.rashid.idle']) {
      assert.ok(SEATS.some((s) => s.map === 'zanzibar' && s.nodes.includes(n)), n);
    }
  });
});

describe('yes is asked once', () => {
  const bowlNodes = Object.entries(NODES).filter(([, n]) => (n.effects ?? []).some((e) => e.startsWith('bowl:')));

  it('no bowl asks again: no thank-you, no "eat first", no coins on its own words', () => {
    for (const [id, n] of bowlNodes) {
      for (const c of n.choices ?? []) assert.doesNotMatch(c.text, /thank you|eat first|coins|say yes/i, `${id}: "${c.text}"`);
    }
  });

  it('Rosa’s bowl is the thank-you; the coins come after it, if at all', () => {
    assert.equal(NODES['rosa.first']!.choices, undefined);
    assert.equal(NODES['rosa.first']!.next, 'rosa.thanks');
    assert.ok(NODES['rosa.thanks']!.choices!.some((c) => c.goto === 'rosa.coins'));
    assert.ok(NODES['rosa.coins']!.effects!.includes('journal:customs.ayni'), 'ayni still has its scene');
  });

  it('the sudado lands once it is cooked, not as the fish goes in', () => {
    for (const id of ['mar.petro.sudado.first', 'mar.petro.sudado']) {
      const n = NODES[id]!;
      const eff = n.effects!.find((e) => e.startsWith('bowl:'))!;
      const { line } = parseBowl(eff.slice(5), n.lines.length);
      const cooked = n.lines.findIndex((l) => /hisses like gossip/.test(l.text));
      assert.ok(cooked >= 0 && line > cooked, `${id}: lands on line ${line}, cooked on ${cooked}`);
      assert.match(n.lines[line]!.text, /bowl/);
    }
  });
});

describe('each dish is taken its own way', () => {
  const dishes = Object.entries(NODES).flatMap(([id, n]) =>
    (n.effects ?? []).filter((e) => e.startsWith('bowl:')).map((e) => ({ id, dish: parseBowl(e.slice(5), n.lines.length).dish })),
  );

  it('every bowl in the game has a way of being taken', () => {
    for (const d of dishes) assert.ok(SERVINGS[d.dish], `${d.id}: ${d.dish} has no serving`);
  });

  it('the eleven are not one stamp: sips and bites, nods, waves and hops, many thoughts', () => {
    const ways = dishes.map((d) => servingFor(d.dish, d.id));
    assert.deepEqual(new Set(ways.map((w) => w.eat)), new Set(['sip', 'bite']));
    assert.deepEqual(new Set(ways.map((w) => w.answer)), new Set(['nod', 'wave', 'hop']));
    assert.ok(new Set(ways.map((w) => w.thought)).size >= 8, 'thoughts repeat too much');
    assert.ok(new Set(ways.map((w) => w.temp)).size === 3);
  });

  it('the Return’s bowl of Rosa’s soup is not the first one again', () => {
    const first = servingFor('dishes.rosasoup', 'rosa.first');
    const again = servingFor('dishes.rosasoup', 'c10.rosa.reunion');
    assert.notEqual(first.thought + first.answer, again.thought + again.answer);
  });
});

/** Just enough DOM for the conductor to build its overlays in node. */
function fakeDom() {
  const mk = (): Record<string, unknown> => {
    const e: Record<string, unknown> = {
      style: {},
      dataset: {},
      className: '',
      textContent: '',
      innerHTML: '',
      offsetWidth: 0,
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      appendChild() {},
      append() {},
      remove() {},
      querySelector: () => null,
      getContext: () => null,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    };
    return e;
  };
  (globalThis as Record<string, unknown>).document = {
    createElement: mk,
    head: mk(),
    body: mk(),
    documentElement: mk(),
  };
  (globalThis as Record<string, unknown>).getComputedStyle = () => ({ getPropertyValue: () => '1' });
  return mk;
}

function host(log: string[]): CeremonyHost {
  const mk = fakeDom();
  return {
    layer: mk() as unknown as HTMLElement,
    textboxEl: mk() as unknown as HTMLElement,
    audio: {
      tok: () => log.push('tok'),
      stamp: () => log.push('stamp'),
      chime: () => log.push('chime'),
      heldNote: () => log.push('note'),
      sayWord: () => log.push('word'),
      savor: (bite) => log.push(bite ? 'bite' : 'sip'),
    },
    pose: (p) => log.push(`pose:${p}`),
    answer: (g) => log.push(`answer:${g}`),
    facing: () => 'right',
    seated: () => true,
    sparkle: () => {},
    reduceMotion: () => false,
    feet: () => [640, 500],
    head: () => [640, 440],
    quill: () => null,
    yesPrompt: () => 'Space: say yes',
    release: () => log.push('release'),
    advance: () => log.push('advance'),
  };
}

describe('the conductor', () => {
  const run = (c: Ceremonies, s: number) => {
    for (let t = 0; t < s; t += 1 / 60) c.tick(1 / 60);
  };

  it('one press: the bowl is taken, tasted, answered, filed, and the words go on', () => {
    const log: string[] = [];
    const c = new Ceremonies(host(log));
    // A dish with no painting (node has no canvas); taken the default way: a sip and a nod.
    c.queueBowl({ node: 'n', line: 0, dish: 'test.soup', title: 'Soup', fresh: true });
    assert.equal(c.lineDone('n', 0), true);
    run(c, BOWL.prompt + 0.2);
    assert.ok(!log.includes('release'), 'waits for the yes');
    c.action();
    run(c, YES.done + 0.1);
    const beats = log.filter((l) => /^(pose|answer|sip|bite|stamp|release)/.test(l));
    assert.deepEqual(beats, ['pose:hold', 'pose:sip', 'sip', 'pose:hold', 'answer:nod', 'pose:null', 'stamp', 'release']);
    assert.equal(log.filter((l) => l === 'advance').length, 0, 'the yes does not also turn the line');
  });

  it('a second press after yes skips what is left, still filing the page', () => {
    const log: string[] = [];
    const c = new Ceremonies(host(log));
    c.queueBowl({ node: 'n', line: 0, dish: 'test.rice', title: 'Rice', fresh: false });
    c.lineDone('n', 0);
    c.action();
    run(c, 0.2);
    c.action();
    c.tick(1 / 60);
    assert.ok(log.includes('stamp') && log.includes('release') && log.includes('pose:null'));
  });

  it('a word close behind the last one lifts without holding the box again', () => {
    const log: string[] = [];
    const c = new Ceremonies(host(log));
    for (const [line, id] of [[2, 'w.lliclla'], [3, 'w.sumaq'], [5, 'w.later']] as const) {
      c.queuePage({ node: 'n', line, id, kind: 'word', title: id.slice(2) });
    }
    assert.equal(c.lineDone('n', 2), true, 'the first word holds');
    run(c, LIFT.hold + 0.1);
    assert.equal(c.lineDone('n', 3), false, 'the next line’s word does not');
    c.tick(1 / 60);
    assert.ok(c.snapshot().lifts.includes('w.sumaq'), 'but it still lifts');
    run(c, LIFT_COALESCE + 0.5);
    assert.equal(c.lineDone('n', 5), true, 'a word long after holds again');
  });
});

describe('a seat you face is sat on, not beside', () => {
  it('drawn onto it and facing the picture', () => {
    assert.deepEqual(seatOnto([5, 5], [5, 4], false), { nudge: [0, -SEAT_REACH], face: 'down' });
    assert.deepEqual(seatOnto([5, 5], [6, 5], false).nudge, [SEAT_REACH, 0]);
    assert.deepEqual(seatOnto([5, 5], [5, 6], true).nudge, [0, 16]);
    assert.deepEqual(seatOnto([5, 5], [5, 6], false).nudge, [0, SEAT_REACH + 4]);
  });
});

describe('Zoila is seeded in the first five minutes', () => {
  it('Aurelio looks at the stitch, both ways his first talk can go', () => {
    for (const id of ['aurelio.first.echo', 'aurelio.first.business']) {
      assert.ok(NODES[id]!.lines.some((l) => /That stitch/.test(l.text)), id);
    }
  });
  it('met only after Carmen, he still looks at it before he tells it', () => {
    assert.ok(NODES['aurelio.nani.meet']!.lines.some((l) => /red stitch/.test(l.text)));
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

  // r3: upright, her call was placed by its middle 70 px in from the left,
  // and half of "Rosa ¡Oye! ¡Sopa!" (170 px wide) was off the glass.
  it('the whole bubble stays inside the safe room, clear of the pad', () => {
    const room = { left: 8, top: 55, right: 382, bottom: 524 };
    assert.deepEqual(clampCall(70, 459, 170, 36, room), [93, 459], 'held in from the left edge');
    assert.deepEqual(clampCall(370, 300, 170, 36, room), [297, 300], 'and from the right');
    assert.deepEqual(clampCall(200, 560, 170, 36, room), [200, 524], 'above the pad strip');
    assert.deepEqual(clampCall(200, 60, 170, 36, room), [200, 91], 'below the notch');
    assert.deepEqual(clampCall(200, 300, 170, 36, room), [200, 300], 'untouched where it fits');
    assert.deepEqual(clampCall(10, 300, 400, 36, room), [195, 300], 'wider than the room: centred');
  });
});
