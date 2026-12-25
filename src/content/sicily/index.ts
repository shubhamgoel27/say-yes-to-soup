import type { ChapterDef, LetterDef } from '../schema';
import type { AudioBus } from '../../engine/audio';
import { SICILY_EVENTS, SICILY_EXAMINES, SICILY_NODES, SICILY_NPCS } from './npcs';
import { SICILY_JOURNAL, SICILY_TASKS } from './journal';
import { CIRCOLO_MAP, SICILY_MAP } from './map';
import { RECALL } from './recall';
import { PRANZO_DRESSINGS, SHIP_DRESSING } from './staging';
import { CannoloPanel, PisciPanel, ScopaPanel } from '../../ui/games/sicily';
import { handWords } from '../../ui/games/scene';
import { keysOrTaps } from '../../ui/responsive';

/**
 * Mail waiting at the POSTE window. Pilar's bridge empire has reached the
 * stage of civic appointments; Mariamma writes the way she cooks, generously.
 */
const SICILY_LETTERS: LetterDef[] = [
  {
    id: 'sicily.pilar',
    from: 'Pilar, Mayor of the Bridge (electorate: nine)',
    when: { has: ['pilar.gift.puffer', 'c2.gift.sent'] },
    body: [
      'Dear business partner. Administrative news: the dog has been named DEPUTY. There was a ceremony. He ate the sash, which legally completes it.',
      'The Museum of the Sea thrives. Your permanently astonished puffer fish remains the main exhibit. Visitors ask if it is real. I charge for the answer.',
      'As deputy, the dog now collects tolls when I am at school. Collection is down eighty percent but morale, as an electorate, is up.',
      'Send nothing this time. The museum is full. This is not sentiment, it is a storage report.',
    ],
  },
  {
    id: 'sicily.pilar',
    from: 'Pilar, Mayor of the Bridge (electorate: nine)',
    when: { has: ['pilar.gift.star', 'c2.gift.sent'] },
    body: [
      'Dear business partner. Administrative news: the dog has been named DEPUTY. There was a ceremony. He ate the sash, which legally completes it.',
      'The Museum of the Sea thrives. Your four-armed sea star remains the main exhibit. Visitors ask where the fifth arm went. I charge for the answer.',
      'As deputy, the dog now collects tolls when I am at school. Collection is down eighty percent but morale, as an electorate, is up.',
      'Send nothing this time. The museum is full. This is not sentiment, it is a storage report.',
    ],
  },
  {
    id: 'sicily.pilar',
    from: 'Pilar, Mayor of the Bridge (electorate: nine)',
    when: { has: ['pilar.gift.claw', 'c2.gift.sent'] },
    body: [
      'Dear business partner. Administrative news: the dog has been named DEPUTY. There was a ceremony. He ate the sash, which legally completes it.',
      'The Museum of the Sea thrives. Your comma claw remains the main exhibit. Visitors ask which sentence it belongs to. I charge for the answer.',
      'As deputy, the dog now collects tolls when I am at school. Collection is down eighty percent but morale, as an electorate, is up.',
      'Send nothing this time. The museum is full. This is not sentiment, it is a storage report.',
    ],
  },
  {
    id: 'sicily.pilar',
    from: 'Pilar, Mayor of the Bridge (electorate: nine)',
    body: [
      'Dear business partner. Administrative news: the dog has been named DEPUTY. There was a ceremony. He ate the sash, which legally completes it.',
      'As deputy, he now collects tolls when I am at school. Collection is down eighty percent but morale, as an electorate, is up.',
      'The Museum of the Sea still awaits your promised weird thing, if the first one got lost at sea. The deputy cannot read reminders. You can.',
    ],
  },
  {
    id: 'sicily.mariamma',
    from: 'Mariamma, from the backwaters',
    body: [
      'Child. Joseph writes that his ship crossed yours in a canal so narrow the cooks argued recipes across the water. I choose to believe him.',
      'The rains came proper this year. The house held, the chaya is sweet, and I have taught the neighbor girl your way of eating with too much wonder.',
      'Wherever this finds you, someone there is also somebody’s mother. Let her feed you and think of me. That is how we manage the distance.',
    ],
  },
];

/** Chapter Eight: the black shore under 'a Muntagna. */
export const CHAPTER: ChapterDef = {
  id: 'sicily',
  maps: [SICILY_MAP, CIRCOLO_MAP],
  npcs: SICILY_NPCS,
  nodes: SICILY_NODES,
  examines: SICILY_EXAMINES,
  events: SICILY_EVENTS,
  journal: SICILY_JOURNAL,
  tasks: SICILY_TASKS,
  errands: [{ id: 'turi-pisci', label: 'Nonna Concetta’s swordfish, iced at Turi’s stall' }],
  letters: SICILY_LETTERS,
  games: [
    {
      flag: 'c8.scopa.start',
      doneNode: 'c8.scopa.done',
      title: 'Scopa at the circolo',
      howTo: [
        keysOrTaps(
          'Left and right choose a card, Space plays it. Take a table card of the same number, or several that sum to yours.',
          'Tap a card in your hand to raise it, tap it again to play. Take a table card of the same number, or several that sum to yours.',
        ),
        'One short deal. Sweep the table clean and shout scopa. Lose the count and the elders have a house rule for that.',
      ],
      hardHow: 'The hard telling: he plays to eight and plays properly, sevens guarded, nothing light left on the wood. Lose the match and the evening is his.',
      make: (root, audio) => new ScopaPanel(root, audio as AudioBus),
    },
    {
      flag: 'c8.pisci.start',
      doneNode: 'c8.pisci.done',
      title: 'U pisci a mari',
      howTo: [
        handWords('The rais calls, and the call rolls across the water toward the boat. Space pulls the oar the moment it arrives.'),
        'Three good strokes close each pass. Rush one and the harbor is delighted, and he simply calls again.',
      ],
      hardHow: 'The hard telling: the rais calls at feast tempo and the crest is a hand-width. Three missed calls in one pass and the fish keeps the sea.',
      make: (root, audio) => new PisciPanel(root, audio as AudioBus),
    },
    {
      flag: 'c8.cook.start',
      doneNode: 'c8.cook.finish',
      title: 'The pastry bag',
      howTo: [
        handWords('Space starts the ricotta, Space again stops it in the sweet zone. Both ends, always, then the arrows pick a garnish.'),
        'Every garnish is correct. Overfill and the shell splits; Alfio eats the evidence and hands you a fresh one.',
        'Stop an end short and Alfio takes the bag a second to show you the gold.',
      ],
      hardHow: 'The hard telling: five customers at feast pace and the gold worn thin; an end stopped short of it or past it is a wreck. The third wreck and Alfio takes the bag back.',
      make: (root, audio) => new CannoloPanel(root, audio as AudioBus),
    },
  ],
  recall: RECALL,
  meta: {
    sicily: { scene: 'outdoor', mood: 'ciclopi', moodDusk: 'passeggiata' },
    circolo: { scene: 'interior', mood: 'interior' },
  },
  moods: {
    // Hard blue summer: glare off the water, black shadows at noon. The
    // arrival is "the heat reaches you before the gangway does", so the
    // stone takes a little sun-warmth under the blue instead of a cool cast.
    ciclopi: {
      top: 'rgba(110,185,245,0.13)',
      mid: 'rgba(255,248,228,0.05)',
      bottom: 'rgba(30,45,90,0.07)',
      vig: 0.2,
      ambient: 0xfffaf0,
    },
    // The passeggiata hour: gold pouring down the lungomare. The integrator
    // may swap the exterior to this by clock, as la-caleta does with glare.
    passeggiata: {
      top: 'rgba(255,196,110,0.16)',
      mid: 'rgba(255,176,96,0.07)',
      bottom: 'rgba(120,70,140,0.10)',
      vig: 0.28,
      ambient: 0xffdcae,
    },
  },
  sitLines: {
    sicily: [
      'The passeggiata drifts by in twos and threes, a current with nowhere to get to and all evening to get there.',
      'Above the roofs, ’a Muntagna smokes her one eternal cigarette and says nothing. She is presiding.',
      'From the bar comes the small percussion of espresso: cup, saucer, spoon, cup. The town keeps time in porcelain.',
      'The faraglioni hold perfectly still, the way only thrown things that missed forever can.',
      'Behind a shutter somewhere, a radio argues football with itself, and loses.',
    ],
    circolo: [
      'Between hands, the cards rest face down on the felt and the arguments carry on without them.',
      'From this stool the whole room is visible, which is the point of every seat in it.',
      'The espresso machine exhales like something old and beloved rolling over in its sleep.',
      'Chalk on the slate: a score in a code no living member remembers agreeing to. Still binding.',
    ],
  },
  sitKinds: ['stool'],
  arrival: { map: 'sicily', node: 'c8.arrive', flag: 'c8.arrived' },
  dressings: [
    // The ship to Veracruz comes alongside once the town is ready to see you off.
    SHIP_DRESSING,
    ...PRANZO_DRESSINGS,
    {
      // After the pastry-bag lesson the fryer's work rests in the shade: one
      // more little table by the bar, fresh shells cooling on it, empty on
      // purpose. The bartable examine notices them once.
      map: 'sicily',
      when: { has: ['c8.cook.done'] },
      cells: [[14, 16, { t: 'bartable', solid: true, tall: true }]],
    },
    {
      // The chair you won stops being a monument: after the first game it
      // stands pushed in at the scopa table, set for whoever comes back.
      map: 'circolo',
      when: { has: ['c8.scopa.won'] },
      cells: [[6, 3, { t: 'stool', solid: true }]],
    },
  ],
  completion: {
    flag: 'c8.complete',
    toasts: ['✦ the town signs you out, with regret', 'a ship for Veracruz exists, in principle'],
    // The horn completes the chapter, but Patanè's gangway and Alfio at the
    // rail are still to come: the card waits for the ship.
    closeOn: 'c8.seenoff',
  },
};
