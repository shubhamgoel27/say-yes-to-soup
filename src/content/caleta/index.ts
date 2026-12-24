import type { ChapterDef } from '../schema';
import type { AudioBus } from '../../engine/audio';
import { CALETA_EVENTS, CALETA_EXAMINES, CALETA_NODES, CALETA_NPCS } from './npcs';
import { CALETA_JOURNAL, CALETA_TASKS } from './journal';
import { LA_CALETA_MAP, PICANTERIA_MAP } from './map';
import { RECALL } from './recall';
import { CevichePanel, NetPanel, WavePanel } from '../../ui/coast';
import { handWords } from '../../ui/games/scene';

/** Chapter Two: La Caleta, where the desert walks down to the sea. */
export const CHAPTER: ChapterDef = {
  id: 'la-caleta',
  maps: [LA_CALETA_MAP, PICANTERIA_MAP],
  npcs: CALETA_NPCS,
  nodes: CALETA_NODES,
  examines: CALETA_EXAMINES,
  events: CALETA_EVENTS,
  journal: CALETA_JOURNAL,
  tasks: CALETA_TASKS,
  errands: [{ id: 'petro-lisa', label: "Doña Petro's lisa, held at Marisol's stall" }],
  games: [
    {
      flag: 'wave.start',
      doneNode: 'mar.rode',
      title: 'The caballito',
      howTo: [
        handWords('Space paddles as each swell reaches you. Too eager and it rolls you back; let the horse meet the water.'),
        handWords('Past the break the horse leans; the arrows keep it in the middle while the wave carries you home.'),
      ],
      hardHow:
        'The hard water: swells come fast, the strike is a handsbreadth wide, and only two may escape you. An eager stroke still hangs the paddle in the air a beat. On the ride home, a rail held under is a swim.',
      make: (root, audio) => new WavePanel(root, audio as AudioBus),
    },
    {
      flag: 'net.start',
      doneNode: 'mar.mended',
      title: 'The net circle',
      howTo: [
        handWords('The arrows walk the shuttle along the mesh. On a gap, Space loops the twine round; the arrow it points along pulls the knot tight.'),
        'No timer, no losing. The talk mends the evening while you mend the net.',
      ],
      hardHow:
        'The dusk telling: eight gaps and the light is going. A knot spent on whole mesh costs you dusk; the net is whole before dark, or it waits for morning.',
      make: (root, audio) => new NetPanel(root, audio as AudioBus),
    },
    {
      flag: 'c2.cook.start',
      doneNode: 'mar.cook.finish',
      title: 'Behind the pots',
      howTo: [
        handWords('Space walks the dish through: cut as the knife rocks down, salt, the lime kiss, onion, the rest.'),
        'Pull the fish while the bar burns bright. The lime kisses, it does not marry; overcook and Petro eats the proof.',
        'Pull too soon and Petro takes the bowl back for a second.',
      ],
      hardHow:
        'The hard noon: the lime works fast, the bright bar is a sliver near the end, and Petro has two lisas and no third. Pull before the sliver and she remembers it; the kiss, exactly, or the noon goes on without you.',
      make: (root, audio) => new CevichePanel(root, audio as AudioBus),
    },
  ],
  recall: RECALL,
  meta: {
    'la-caleta': { scene: 'outdoor', mood: 'garua' },
    picanteria: { scene: 'interior', mood: 'interior' },
  },
  // Sitting on a fish crate at the pier is correct; the picantería stools too,
  // and the driftwood bench that faces the water because of course it does.
  sitKinds: ['crate', 'stool', 'driftbench'],
  sitLines: {
    'la-caleta': [
      'The sea sets the tempo and the malecón keeps it: stroll, pause, greet, stroll. Nobody finishes this walk early.',
      'The caballitos drip dry on their tails, a fence of horses clocking out.',
      'The pelican has not moved. As far as anyone can tell, the pelican is winning.',
      'The garúa hangs low. Somewhere under it, an outboard putters home by memory.',
      'Every seventh wave reaches a little further up the sand, checking on everyone.',
      'Around four, Marisol’s voice will cross the whole malecón: the remate, the day’s last arithmetic.',
    ],
    picanteria: [
      'Between rushes, the room exhales. The pots keep talking; Petro answers only the ones that matter.',
      'The long table holds six strangers and no silence. The ají crosses it twice without being asked.',
      'Steam writes over the doorway and unwrites itself. Today’s dish is whatever the pots say it is.',
      'Petro moves between the pots like a captain on a small, delicious ship.',
      'Someone finishes, sighs, and stays seated. Leaving quickly would be a kind of lie.',
    ],
  },
  arrival: { map: 'la-caleta', node: 'mar.arrive', flag: 'c2.arrived' },
  dressings: [
    {
      // After the evening circle, the mended net lies drying at the pier
      // root: the talk is over, the knots stay.
      map: 'la-caleta',
      when: { has: ['c2.nets.done'] },
      cells: [[21, 26, { t: 'net', solid: true }]],
    },
    {
      // After the ride, one more horse stands bladed in the sand to drain,
      // dark to the waterline. The beach keeps the score.
      map: 'la-caleta',
      when: { has: ['c2.ride.done'] },
      cells: [[12, 25, { t: 'caballito', solid: true, tall: true }]],
    },
  ],
  completion: {
    flag: 'c2.complete',
    toasts: ['✦ a yapa for the road', 'the Crossing is being provisioned'],
  },
};
