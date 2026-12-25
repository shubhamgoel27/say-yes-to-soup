import type { ChapterDef } from '../schema';
import type { AudioBus } from '../../engine/audio';
import { BUSAN_EVENTS, BUSAN_EXAMINES, BUSAN_LETTERS, BUSAN_NODES, BUSAN_NPCS } from './npcs';
import { BUSAN_JOURNAL, BUSAN_TASKS } from './journal';
import { BUSAN_MAP, TEAHOUSE_MAP } from './map';
import { RECALL } from './recall';
import { AUCTION_DRESSING, AUCTION_NODES, AUCTION_NPCS, QUAY_NPCS } from './staging';
import { HotteokPanel } from '../../ui/games/busan';
import { keysOrTaps } from '../../ui/responsive';

/** Chapter Five: Busan, one warm lane between the hillside and the harbor. */
export const CHAPTER: ChapterDef = {
  id: 'busan',
  maps: [BUSAN_MAP, TEAHOUSE_MAP],
  npcs: [...BUSAN_NPCS, ...AUCTION_NPCS, ...QUAY_NPCS],
  nodes: { ...BUSAN_NODES, ...AUCTION_NODES },
  examines: BUSAN_EXAMINES,
  events: BUSAN_EVENTS,
  journal: BUSAN_JOURNAL,
  tasks: BUSAN_TASKS,
  letters: BUSAN_LETTERS,
  games: [
    {
      flag: 'c5.hotteok.start',
      doneNode: 'c5.hotteok.flipped',
      title: 'The hotteok griddle',
      howTo: [
        keysOrTaps(
          'Hold Space to lean on the press, and let go when the dough fills the chalk ring. Then Space flips it on the golden middle of the heat gauge. Three for the stall.',
          'Hold a finger on the dough to lean on the press, and lift it when the dough fills the chalk ring. Then tap to flip it on the golden middle of the heat gauge. Three for the stall.',
        ),
        'Burn one and nothing is lost: Mi-ja eats the dark one herself, and the next dough drops onto the iron on its own.',
        'Press while the dough is still pale and Mi-ja holds your wrist; that disc keeps your thumbprint and never turns gold.',
      ],
      hardHow:
        'The hard telling: five discs on a hotter iron, a thinner band of gold, and the heat climbs with every flip. Mi-ja pardons exactly one dark one; the second ends the batch.',
      make: (root, audio) => new HotteokPanel(root, audio as AudioBus),
    },
  ],
  recall: RECALL,
  meta: {
    busan: { scene: 'outdoor', mood: 'jagalchi', moodDawn: 'oystershell' },
    teahouse: { scene: 'interior', mood: 'interior' },
  },
  moods: {
    // A cool dawn-market lid with lamp-warmth leaking up from the stalls.
    jagalchi: {
      top: 'rgba(168,188,212,0.16)',
      mid: 'rgba(205,210,218,0.06)',
      bottom: 'rgba(255,178,122,0.07)',
      vig: 0.24,
      ambient: 0xe8edf4,
    },
    // First light on the lane, the hour the auction and the goodbye are
    // written in: "a dawn the color of oyster shell", pearl and pink above,
    // a cool sea haze low, everything a little soft.
    oystershell: {
      top: 'rgba(222,188,196,0.24)',
      mid: 'rgba(244,224,214,0.1)',
      bottom: 'rgba(164,182,204,0.16)',
      vig: 0.3,
      ambient: 0xf2dcd4,
    },
  },
  sitKinds: ['stool'],
  sitLines: {
    busan: [
      'The lane moves like tide: in past your knees, out again, nobody drowned, everybody fed.',
      'Two gulls negotiate over one fish head. A third arrives wearing the face of a lawyer.',
      'Across the water the cranes keep working. Orange necks dip, lift, dip.',
      'Steam climbs from the grates, the kettles, the broth pots. One town, exhaling.',
      'An awning snaps once in the harbor wind. Sun-hee does not look up. It would not dare.',
    ],
    teahouse: [
      'The kettle mutters its one opinion. Given time, everything boils down to the same thing.',
      'Cho’s last question is still hanging in the air. He is in no hurry to reel it in.',
      'Light comes through the paper windows already strained, the drinkable kind of morning.',
      'The floor is warm under you. Somewhere below, a small fire holds up the whole room.',
      'Steam rises off your cup and unties itself. You watch it the way Cho watches you.',
    ],
  },
  // Story beats leave marks on the lane itself.
  dressings: [
    // First light: the auction's crates down both shoulders of the lane.
    AUCTION_DRESSING,
    {
      // Once the extra fish is a habit, the market cat quits the stack yard
      // and takes up a post beside Sun-hee's ice. Cats audit generosity.
      map: 'busan',
      when: { has: ['c5.deom'] },
      cells: [
        [17, 23, null],
        [18, 11, { t: 'marketcat', solid: true }],
      ],
    },
    {
      // After your batch, a fresh yeontan delivery stands at the griddle's
      // back: the iron you fed gets fed in turn, ready for tomorrow.
      map: 'busan',
      when: { has: ['c5.hotteok.done'] },
      cells: [[11, 16, { t: 'yeontan', solid: true }]],
    },
  ],
  arrival: { map: 'busan', node: 'c5.arrive', flag: 'c5.arrived' },
  completion: {
    flag: 'c5.complete',
    toasts: ['✦ the extra fish rides with you', 'the Malabar Star is loading at the quay'],
  },
};
