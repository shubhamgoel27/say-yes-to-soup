import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TileMap } from '../src/engine/grid';
import { YARN_OFFROAD, YARN_OFFROAD_COST, aroundBodies, cheapestPath, straighten } from '../src/engine/path';
import { GameState } from '../src/engine/state';
import { Textbox } from '../src/ui/textbox';
import { ArmedCards } from '../src/engine/armed';
import { foldedAsk } from '../src/ui/taskpage';
import { COMPLETIONS, DRESSINGS, EXAMINES, GAMES, NODES, NPCS, REGION_MAPS, TASKS } from '../src/content/world';
import { ARMED_TASKS, asideFlag } from '../src/content/guide';
import { BLOCKING, SEATS } from '../src/content/staging';
import { PRANZO_DRESSINGS } from '../src/content/sicily/staging';
import { PETAL_LANE, VIGIL_SPOT } from '../src/content/oaxaca/map';
import { VIGIL_PETATE } from '../src/content/oaxaca/staging';

/**
 * Story and flow snags from the second round of play: things the player is
 * told or led to that the world then contradicts. Each is checked against
 * the data or the pure helper the engine reads.
 */

describe('the thread goes round the people standing in it', () => {
  // A corridor three wide, five long; Sun-hee stands in the middle of it.
  const W = 5;
  const H = 3;
  const floor = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H;
  const walk = (bodies: Set<string>) =>
    aroundBodies((blocked) => cheapestPath(W, H, [0, 1], new Set([1 * W + 4]), blocked, () => 0), floor, bodies);

  it('steps round a standing villager instead of through her feet', () => {
    const path = walk(new Set(['2,1']));
    assert.ok(path, 'a way round exists');
    assert.ok(!path.some(([x, y]) => x === 2 && y === 1), `laid through her: ${JSON.stringify(path)}`);
  });

  it('runs under people only when they close the way entirely', () => {
    const path = walk(new Set(['2,0', '2,1', '2,2']));
    assert.ok(path, 'a wall of people still leaves the yarn somewhere to go');
    assert.deepEqual(path[path.length - 1], [4, 1]);
  });
});

describe('the marigold path is laid by walking it', () => {
  // Two Space presses at the thread's end once laid the whole lane one tile
  // below the arch. Only the walk (main.ts, petalStep) may finish it now.
  it('no examine lays the lane for you', () => {
    const laying = Object.entries(EXAMINES).flatMap(([kind, arms]) =>
      arms.filter((a) => a.node === 'c9.path.lay').map(() => kind),
    );
    assert.deepEqual(laying, []);
  });

  it('the thread runs the lane downhill from the arch, sowing half of it before the last bend', () => {
    const task = TASKS.find((t) => t.when?.has?.includes('c9.path.task') && t.when.not?.includes('c9.path.laid'))!;
    const bottom = PETAL_LANE.reduce((a, c) => (c.at[1] > a.at[1] ? c : a));
    assert.deepEqual(task.at, ['oaxaca', ...bottom.at], 'the thread loops the street end of the lane');
    const tm = new TileMap(REGION_MAPS.oaxaca!);
    const door = REGION_MAPS.camposanto!.triggers!.find((t) => t.type === 'door' && t.to === 'oaxaca');
    assert.ok(door?.type === 'door');
    const arch = door.spawn;
    const goals = new Set(
      ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
        .map(([dx, dy]) => [bottom.at[0] + dx, bottom.at[1] + dy] as const)
        .filter(([x, y]) => !tm.solid(x, y))
        .map(([x, y]) => y * tm.w + x),
    );
    // The yarn's own costs: it keeps to a drawn way (the lane) over bare ground.
    const offroad = (x: number, y: number) => (YARN_OFFROAD.has(tm.ground(x, y).t) ? YARN_OFFROAD_COST : 0);
    const routed = cheapestPath(tm.w, tm.h, arch, goals, (x, y) => tm.solid(x, y), offroad)!;
    // And laid as the engine lays it, its corners squared off early, which
    // once ran it down the dirt beside the lane from the arch on.
    const walk = straighten(arch, routed, {
      blocked: (x, y) => tm.solid(x, y) || !!tm.triggerAt(x, y),
      under: () => false,
      offroad: (x, y) => YARN_OFFROAD.has(tm.ground(x, y).t),
    });
    const lane = new Set(PETAL_LANE.map((c) => c.at.join()));
    const sown = walk.filter((c) => lane.has(c.join()));
    // petalStep: half the lane (six cells) sown and a step on row 11 or below.
    assert.ok(sown.length >= 6, `the walk down sows ${sown.length} lane cells`);
    assert.ok(walk[walk.length - 1]![1] >= 11, 'and ends at the last bend');
  });
});

describe('the pranzo table stays laid until the words close', () => {
  const pranzo = SEATS.find((s) => s.nodes.includes('c8.pranzo.end'))!;
  const raisedNow = new Set(pranzo.nodes.flatMap((id) => (NODES[id]?.effects ?? []).filter((e) => e.startsWith('set:')).map((e) => e.slice(4))));

  it('no line of the pranzo clears the table or sends the cousins home while it is said', () => {
    const table = PRANZO_DRESSINGS.filter((d) => d.cells.some(([, , def]) => def === null));
    for (const d of table) for (const f of d.when.has ?? []) assert.ok(!raisedNow.has(f), `the table goes on ${f}, raised mid-pranzo`);
    const benches = BLOCKING.filter((b) => b.map === 'sicily' && b.sit && b.when.has?.includes('c8.pranzo.table'));
    assert.ok(benches.length >= 5, 'the cousins are seated');
    for (const b of benches) for (const f of b.when.not ?? []) assert.ok(!raisedNow.has(f), `${b.id} stands up on ${f}, raised mid-pranzo`);
  });

  it('an after: flag is raised as the box closes, not as its line opens', () => {
    const el = () => ({
      hidden: true, textContent: '', innerHTML: '', offsetWidth: 0, children: [], style: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      appendChild() {},
    });
    (globalThis as { document?: unknown }).document = {
      body: { classList: { toggle() {}, contains: () => false } },
      documentElement: {},
    };
    const state = new GameState();
    const tb = new Textbox({ root: el(), portrait: el(), name: el(), text: el(), arrow: el(), choices: el() } as never, state);
    tb.open(NODES, 'c8.pranzo.end', null);
    const lines = NODES['c8.pranzo.end']!.lines.length;
    for (let i = 0; i < lines; i++) {
      assert.ok(!state.has('c8.pranzo'), `still at the table on line ${i + 1}`);
      tb.onAction(); // finish typing
      tb.onAction(); // turn the line
    }
    assert.ok(state.has('c8.pranzo'), 'cleared once the last line is put down');
    assert.ok(state.has('page.customs.pranzo'), 'the page still fills as it opens');
  });
});

describe('a game set aside always has somewhere to come back to', () => {
  // The karaoke, cut off by a reload mid-song, was gone for good: nobody
  // hosts the night, and nothing pointed back at the machine.
  const raises = (start: string, flag: string, seen = new Set<string>()): boolean => {
    if (seen.has(start) || !NODES[start]) return false;
    seen.add(start);
    const n = NODES[start]!;
    if ((n.effects ?? []).includes(`set:${flag}`)) return true;
    return [n.next, ...(n.choices ?? []).map((c) => c.goto)].some((id) => !!id && raises(id, flag, seen));
  };

  it('every story game is led back to: its host, or a station that offers it again', () => {
    for (const g of GAMES) {
      const task = ARMED_TASKS.find((t) => t.when?.has?.includes(g.flag));
      assert.ok(task, `${g.flag}: set aside, nothing leads back to it (no host, no station)`);
      if (task.who !== undefined) continue; // its host offers the card after any talk
      const [m, x, y] = task.at!;
      const tm = new TileMap(REGION_MAPS[m]!);
      const kind = tm.object(x, y)?.t ?? tm.ground(x, y).t;
      const flags = new Set([g.flag, asideFlag(g.flag)]);
      const arm = (EXAMINES[kind] ?? []).find(
        (a) => (!a.map || a.map === m) && (a.when?.has ?? []).every((f) => flags.has(f)) && !(a.when?.not ?? []).some((f) => flags.has(f)),
      );
      assert.ok(arm && raises(arm.node, g.flag), `${g.flag}: Space at its station (${kind}) does not offer it again (${arm?.node ?? 'nothing'})`);
    }
  });

  it('the offer made again lets a card set aside elsewhere come back', () => {
    const armed = new ArmedCards(['c3.sing.start']);
    armed.setAside('c3.sing.start', { map: 'galley', at: [10, 2], npc: null });
    assert.equal(armed.pending(() => true, () => false), null);
    armed.forgive('c3.sing.start');
    assert.equal(armed.pending(() => true, () => false), 'c3.sing.start');
  });
});

describe('the chapter card waits for the last goodbye', () => {
  const setters = (flag: string) => Object.entries(NODES).filter(([, n]) => (n.effects ?? []).includes(`set:${flag}`)).map(([id]) => id);
  const onward = (id: string) => [NODES[id]?.next, ...(NODES[id]?.choices ?? []).map((c) => c.goto)].filter((x): x is string => !!x);

  // Sicily's card unfolded at the horn, before "Up the gangway" and Alfio at
  // the rail; Oaxaca's at the corner, before "Board. The long way home."
  for (const [flag, before, from] of [
    ['c8.complete', 'c8.depart.horn', 'c8.patane.gangway'],
    ['c9.complete', 'c9.bye', 'c9.depart'],
  ] as const) {
    it(`${flag} closes on boarding, after ${before}`, () => {
      const c = COMPLETIONS.find((x) => x.flag === flag)!;
      assert.ok(c.closeOn, 'the close waits on its own flag');
      const at = setters(c.closeOn);
      assert.ok(at.length > 0 && !at.includes(before), `${c.closeOn} set by ${at}`);
      assert.ok(at.every((id) => onward(from).includes(id)), `${at} is the boarding reached from ${from}`);
      assert.ok(at.every((id) => (NODES[id]!.effects ?? []).some((e) => e.startsWith('travel:'))), 'and it is the journey itself');
    });
  }
});

describe('hello before mail, and the deom kept a surprise', () => {
  const live = (kind: string, map: string, flags: string[]) => {
    const f = new Set(flags);
    return (EXAMINES[kind] ?? []).find(
      (a) => (!a.map || a.map === map) && (a.when?.has ?? []).every((x) => f.has(x)) && !(a.when?.not ?? []).some((x) => f.has(x)),
    )?.node;
  };
  const tasksFor = (flags: string[]) => {
    const f = new Set(flags);
    return TASKS.filter((t) => (t.when?.has ?? []).every((x) => f.has(x)) && !(t.when?.not ?? []).some((x) => f.has(x)));
  };

  it('Shionoura: the cat keeps the letter until Fumi has said "Shoes!"', () => {
    assert.notEqual(live('nekonap', 'minshuku', ['c4.arrived']), 'c4.mail.neko');
    assert.ok(!tasksFor(['c4.arrived']).some((t) => t.at?.[0] === 'minshuku' && /Mail/.test(t.text)), 'no thread to the cat on arrival');
    assert.equal(live('nekonap', 'minshuku', ['c4.arrived', 'met.fumi', 'c4.meal']), 'c4.mail.neko');
  });

  it('the ship: an unmet captain looks up from her clipboard before she hands over the sack', () => {
    const rios = NPCS.find((n) => n.id === 'riosC3')!;
    for (const extra of [['pilar.sea'], []]) {
      const f = new Set(['c3.cook.done', 'c3.shellback', ...extra]);
      const e = rios.entry.find((x) => (x.when?.has ?? []).every((y) => f.has(y)) && !(x.when?.not ?? []).some((y) => f.has(y)))!;
      assert.ok(NODES[e.node]!.effects!.includes('set:c3.met.rios'), `${e.node} meets her first`);
      assert.ok(/^c3\.rios\.mail/.test(NODES[e.node]!.next ?? ''), `${e.node} then hands over the mail`);
    }
  });

  it('Busan: the letter waits for the second visit, and does not name the extra fish', () => {
    assert.notEqual(live('basin', 'busan', ['c5.arrived', 'c5.met.sunhee']), 'c5.mail.fish');
    assert.equal(live('basin', 'busan', ['c5.arrived', 'c5.met.sunhee', 'c5.sunhee2']), 'c5.mail.fish');
    const words = [...NODES['c5.mail.fish']!.lines, ...NODES['c5.sunhee.second']!.lines].map((l) => l.text).join(' ');
    assert.ok(!/extra fish/.test(words), 'the deom is still to come');
  });

  it("Busan: Sun-hee's third visit comes after the hotteok, not straight after the second", () => {
    const sunhee = NPCS.find((n) => n.id === 'sunhee')!;
    const deom = sunhee.entry.find((e) => e.node === 'c5.sunhee.deom')!;
    assert.ok(deom.when?.has?.includes('c5.hotteok.done'));
    const between = tasksFor(['c5.arrived', 'c5.met.sunhee', 'c5.met.cook', 'c5.sunhee2', 'c5.met.mija', 'letter.read.c5.marisol']);
    assert.ok(!between.some((t) => t.who === 'sunhee' && /One more visit/.test(t.text)));
  });
});

describe('the vigil is framed on her two lights', () => {
  it('the tellers sit on the blanket they brought, behind the two lights', () => {
    const tellers = BLOCKING.filter((b) => b.map === 'camposanto' && b.when.has?.includes('c9.candle.set'));
    assert.equal(tellers.length, 3);
    const blanket = new Set(VIGIL_PETATE.map((c) => c.join()));
    for (const t of tellers) {
      assert.ok(t.sit, `${t.id} sits`);
      assert.ok(blanket.has(t.at.join()), `${t.id} sits on the petate, not beside it (${t.at})`);
    }
    const lights = [VIGIL_SPOT, [VIGIL_SPOT[0] + 1, VIGIL_SPOT[1]]].map((c) => c.join());
    assert.ok(tellers.some((t) => lights.includes(`${t.at[0]},${t.at[1] + 1}`)), 'someone sits right behind the lights');
  });

  it('her pair is not one more veladora, and the words leave the foot of the frame to them', () => {
    const d = DRESSINGS.find((x) => x.map === 'camposanto' && x.when?.has?.includes('c9.candle.set') && x.cells?.some(([, , def]) => def?.t === 'velanani'));
    assert.ok(d, 'her two lights are dressed as hers');
    const stories = SEATS.find((s) => s.nodes.includes('c9.vigil.stories'))!;
    assert.ok(stories.wordsUp, 'the stories are read with the words at the top');
  });
});

describe('the folded chip keeps the ask', () => {
  it("La Bajada's fold leads with the descent, and the open chip keeps the words as written", () => {
    const t = TASKS.find((x) => x.text.includes('Follow the descent to its end'))!;
    const fold = foldedAsk(t.text)!;
    assert.ok(fold.startsWith('Follow the descent to its end.'), fold);
    assert.equal(fold.length, t.text.length, 'nothing is lost, only led with');
  });

  it('a short ask that leans on the sentence before it, or one already showing, is left alone', () => {
    assert.equal(foldedAsk('Follow the frying-sugar smell to the hotteok cart. The couple behind the griddle are half the neighborhood.'), null);
    assert.equal(foldedAsk('Mang Ben is loose in the pescheria while the Yacana provisions, adopting fish vendors, one per stall. Go back.'), null);
  });
});

describe("Alfio's bar is come back to, not stayed at", () => {
  // Granita, arancino, cannolo and the pastry bag were four visits in a row.
  it('lunch waits for the boat, the cannolo for the cards, and the bag comes with the cannolo', () => {
    const alfio = NPCS.find((n) => n.id === 'alfio')!;
    const arm = (node: string) => alfio.entry.find((e) => e.node === node)!.when!.has!;
    assert.ok(arm('c8.alfio.lunch').includes('c8.pisci.won'));
    assert.ok(arm('c8.alfio.cannolo').includes('c8.scopa.won'));
    assert.equal(NODES['c8.alfio.fills']!.next, 'c8.alfio.bag');
  });
});
