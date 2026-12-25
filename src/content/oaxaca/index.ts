import type { ChapterDef } from '../schema';
import type { AudioBus } from '../../engine/audio';
import { OAXACA_EVENTS, OAXACA_EXAMINES, OAXACA_NODES, OAXACA_NPCS } from './npcs';
import { OAXACA_JOURNAL, OAXACA_TASKS } from './journal';
import { CAMPOSANTO_MAP, CAMPO_VIGIL_CELLS, COCINA_MAP, OAXACA_MAP, PETAL_LANE, VIGIL_SPOT } from './map';
import { RECALL } from './recall';
import { VIGIL_PETATE } from './staging';
import { MolePanel, OfrendaPanel } from '../../ui/games/oaxaca';
import { handWords } from '../../ui/games/scene';
import { keysOrTaps } from '../../ui/responsive';

/** Chapter Nine: the valley village, where the ledger closes both directions. */
export const CHAPTER: ChapterDef = {
  id: 'oaxaca',
  maps: [OAXACA_MAP, COCINA_MAP, CAMPOSANTO_MAP],
  npcs: OAXACA_NPCS,
  nodes: OAXACA_NODES,
  examines: OAXACA_EXAMINES,
  events: OAXACA_EVENTS,
  journal: OAXACA_JOURNAL,
  tasks: OAXACA_TASKS,
  errands: [
    { id: 'chela-market', label: 'Chela’s chiles and chocolate, off the market lane' },
    { id: 'chela-chiles', label: 'Chela’s chiles, held at Eugenia’s stall' },
    { id: 'chela-choco', label: 'The good chocolate disc, from Tacho' },
    { id: 'pan-refugio', label: 'Pan de muerto, warm, for Refugio’s altar' },
  ],
  letters: [
    {
      id: 'oax.pilar',
      from: 'Pilar, Bridge Authority (co-owner: you)',
      when: { has: ['pilar.gift.puffer', 'c2.gift.sent'] },
      body: [
        'Dear business partner. This letter contains no bridge news. The bridge would understand.',
        'It is quiet here since you left, and I have checked the ledgers: the quiet is your fault. Aurelio asks the road about you in his slow way, and the road takes an hour to answer him too.',
        'Your puffer fish watches the museum door like it is waiting for somebody. I know exactly how it feels, which is the third sentence, and the last one I will admit to.',
        'BALANCE DUE: three (3) sentiments at one hug each, plus interest for every month you are not home. The Bridge Authority does not extend credit. Hurry.',
      ],
    },
    {
      id: 'oax.pilar',
      from: 'Pilar, Bridge Authority (co-owner: you)',
      when: { has: ['pilar.gift.star', 'c2.gift.sent'] },
      body: [
        'Dear business partner. This letter contains no bridge news. The bridge would understand.',
        'It is quiet here since you left, and I have checked the ledgers: the quiet is your fault. Aurelio asks the road about you in his slow way, and the road takes an hour to answer him too.',
        'Your four-armed sea star sits in the museum reaching in every direction at once. I know exactly how it feels, which is the third sentence, and the last one I will admit to.',
        'BALANCE DUE: three (3) sentiments at one hug each, plus interest for every month you are not home. The Bridge Authority does not extend credit. Hurry.',
      ],
    },
    {
      id: 'oax.pilar',
      from: 'Pilar, Bridge Authority (co-owner: you)',
      when: { has: ['pilar.gift.claw', 'c2.gift.sent'] },
      body: [
        'Dear business partner. This letter contains no bridge news. The bridge would understand.',
        'It is quiet here since you left, and I have checked the ledgers: the quiet is your fault. Aurelio asks the road about you in his slow way, and the road takes an hour to answer him too.',
        'Your comma claw sits in the museum like a sentence waiting to go on. I know exactly how it feels, which is the third sentence, and the last one I will admit to.',
        'BALANCE DUE: three (3) sentiments at one hug each, plus interest for every month you are not home. The Bridge Authority does not extend credit. Hurry.',
      ],
    },
    {
      id: 'oax.pilar',
      from: 'Pilar, Bridge Authority (co-owner: you)',
      body: [
        'Dear business partner. This letter contains no bridge news. The bridge would understand.',
        'It is quiet here since you left, and I have checked the ledgers: the quiet is your fault. Aurelio asks the road about you in his slow way, and the road takes an hour to answer him too.',
        'The museum keeps a shelf labeled RESERVED for whatever you bring home. It has been reserved a long time. I know how the shelf feels, which is the third sentence, and the last one I will admit to.',
        'BALANCE DUE: three (3) sentiments at one hug each, plus interest for every month you are not home. The Bridge Authority does not extend credit. Hurry.',
      ],
    },
    {
      id: 'oax.concetta',
      from: 'Concetta, from the east coast of Sicily',
      body: [
        'The granita season closed the week you sailed, which is how I know time is passing. The mountain still smokes politely. She says nothing about you, but she is like that with everyone.',
        'Your chair at the circolo is being sat in wrong by my nephew. He loses at scopa with none of your style.',
        'Light a candle where you are going. We do that here too, the same days, in our own way. The sea between us is just a very wide table.',
      ],
    },
    // The 1975 telegram, kept folded at the ledger's last page for fifty
    // years. Refugio puts it in your hands; the paper does the rest.
    {
      id: 'oax.telegram',
      from: 'kept fifty years at the back of the ledger',
      typed: true,
      telegram: true,
      body: [
        'TELEGRAMA URGENTE · OFICINA DE OAXACA · 30 OCTUBRE 1975',
        'PARA: ZOILA · SAN ISIDRO GUELAZANA',
        'MAMA MUY GRAVE. VEN PRONTO. TE ESPERAMOS. LA CALETA.',
      ],
    },
  ],
  games: [
    {
      flag: 'c9.mole.start',
      doneNode: 'c9.mole.stirred',
      title: 'The hour of stirring',
      howTo: [
        keysOrTaps(
          'The spoon stands up in the pot by itself. Walk it in circles: up, right, down, left.',
          'The spoon stands up in the pot by itself. Walk it round with a finger, in slow circles, the way it leans.',
        ),
        'With the pot, never against it, and never ahead of it: let the spoon finish each quarter before the next. A hurried stroke only sloshes.',
        keysOrTaps(
          'Chiles toast on the comal beside you. When they start to smoke, Space sweeps them off the heat.',
          'Chiles toast on the comal beside you. When they start to smoke, tap the comal to sweep them off the heat.',
        ),
        'Burn them and the pot goes bitter. Chela has done it twice herself. You wash the pot and begin again.',
      ],
      hardHow:
        'The fiesta pot: ten rounds, a quicker comal, a stroke crowding the last one only splashes, and the bottom catches the moment the spoon rests. Somewhere between hurry and rest there is a pace, and Chela swears you have it.',
      make: (root, audio) => new MolePanel(root, audio as AudioBus),
    },
    {
      flag: 'c9.ofrenda.start',
      doneNode: 'c9.ofrenda.built',
      title: 'Her ofrenda',
      // A moment, not a game: no goal, no score, nothing to get right.
      howTo: [
        'Refugio hands you her things one at a time: what every altar asks for, and what the road gave you.',
        handWords('Set each thing where it belongs. Up and down chooses the shelf, and Space lays it down.'),
        'There is no wrong answer here, only her. Take as long as you like.',
      ],
      // Built once, for one person, out of what this particular road carried
      // here. Offering to do it again would turn a remembering into a task.
      replayable: false,
      make: (root, audio, flags) => new OfrendaPanel(root, audio as AudioBus, flags),
    },
  ],
  recall: RECALL,
  meta: {
    oaxaca: { scene: 'outdoor', mood: 'cempaluz', moodDawn: 'albazo' },
    cocina: { scene: 'interior', mood: 'interior' },
    // The camposanto used to be hardcoded to the vigil, so a first scouting
    // visit at noon arrived in deep-blue candle night. It is a graveyard being
    // swept in the afternoon until the day actually ends; then it is velacion.
    camposanto: { scene: 'outdoor', mood: 'campodia', moodDusk: 'velacion' },
  },
  moods: {
    // Marigold afternoon: high dry valley light with an orange undertone.
    cempaluz: {
      top: 'rgba(255,190,110,0.12)',
      mid: 'rgba(255,224,170,0.05)',
      bottom: 'rgba(190,110,150,0.07)',
      vig: 0.26,
      ambient: 0xffe8c2,
    },
    // First light at the colectivo corner, after the vigil: the valley still
    // blue in its shadows, the first gold on the walls, candle smoke thinning.
    albazo: {
      top: 'rgba(150,160,206,0.22)',
      mid: 'rgba(236,206,196,0.08)',
      bottom: 'rgba(255,186,110,0.14)',
      vig: 0.3,
      ambient: 0xe6d6d0,
    },
    // The camposanto by day: whitewash, dust, and a lot of open sky.
    campodia: {
      top: 'rgba(224,232,240,0.10)',
      mid: 'rgba(255,240,206,0.05)',
      bottom: 'rgba(198,162,124,0.06)',
      vig: 0.18,
      ambient: 0xfff2d8,
    },
    // The candle-lit camposanto: deep blue night held back by warm glass.
    velacion: {
      top: 'rgba(24,26,58,0.34)',
      mid: 'rgba(52,40,84,0.16)',
      bottom: 'rgba(255,150,60,0.10)',
      vig: 0.42,
      glow: 'rgba(255,166,74,0.14)',
      ambient: 0x4a4c72,
      noClouds: true,
    },
  },
  sitLines: {
    oaxaca: [
      'Band practice leaks from behind a door: the same eight bars, again, again, each time nearly triumphant.',
      'Cempasuchil on the air. The scent of the field arrives whole minutes before the field does.',
      'A cohete goes up for no listed reason. The dogs object; the sky takes it well.',
      'The portales hold their strip of shade like a promise the plaza made to itself centuries ago.',
      'Papel picado shivers overhead, telling the wind apart from the stillness one snip at a time.',
    ],
    cocina: [
      'The mole is not done. The mole is nowhere near done. The mole is teaching the whole room how to wait.',
      'Steam off the comal, smoke to the rafters. The kitchen breathes slower than anywhere else in the village.',
      'On the altar shelf the veladora flames stand up straight, sit, and stand again.',
      'The spoon lies at rest across the rim of the pot, which is the kitchen’s way of saying not yet.',
    ],
    camposanto: [
      'The vigil settles in around you, family by family, blanket by blanket. Nobody hurries, and nobody speaks of leaving.',
      'One by one the candles stop flickering and steady, as if the night had put a hand around each flame.',
      'Along the wall, names are being read aloud, softly. Each name has a story attached, and each story has a laugh somewhere inside it.',
      'You are not visiting the graves. You are sitting among the family, and tonight the family is all of them.',
    ],
  },
  sitKinds: ['stool'],
  // The night before the vigil, candles line the marigold path to the gate,
  // and the camposanto itself stops being an empty swept yard: a candle at the
  // foot of every grave, and one on the south wall that belongs to nobody
  // buried here. The vigil families arrive on the same flag (see the `when`
  // clauses on the camposanto villagers in npcs.ts).
  dressings: [
    {
      map: 'camposanto',
      when: { has: ['c9.ofrenda.done'] },
      // A candle at the foot of every grave, wherever the grave stands: the
      // list comes from the graves themselves so the two can never disagree.
      cells: CAMPO_VIGIL_CELLS.map(([x, y]): [number, number, { t: string; solid: boolean }] => [
        x,
        y,
        { t: 'veladora', solid: true },
      ]),
    },
    {
      // The lane you walked stays walked: once the costal is empty, the
      // petals lie where they fell, arch to street, heaped at the bends.
      // (Not on the camposanto doorway itself, which stays a door.)
      map: 'oaxaca',
      when: { has: ['c9.path.laid'] },
      cells: PETAL_LANE.filter(({ at }) => !OAXACA_MAP.triggers?.some((t) => t.at[0] === at[0] && t.at[1] === at[1])).map(
        ({ at, bend }): [number, number, { t: string }] => [at[0], at[1], { t: bend ? 'petalbend' : 'petalheap' }],
      ),
    },
    {
      // Your candle, set in the place kept for it beside Refugio's: her two
      // lights, ringed in marigold, her photograph propped against hers, so
      // they read as hers and not as one more pair on the wall.
      map: 'camposanto',
      when: { has: ['c9.candle.set'] },
      cells: [
        [VIGIL_SPOT[0], VIGIL_SPOT[1], { t: 'velanani', solid: true }],
        [VIGIL_SPOT[0] + 1, VIGIL_SPOT[1], { t: 'velanani', solid: true }],
      ],
    },
    {
      // The blanket the tellers bring down the rows, laid for the stories.
      map: 'camposanto',
      when: { has: ['c9.candle.set'], not: ['c9.vigil.done'] },
      cells: VIGIL_PETATE.map(([x, y]): [number, number, { t: string }] => [x, y, { t: 'rugPetate' }]),
    },
    {
      map: 'oaxaca',
      when: { has: ['c9.ofrenda.done'] },
      cells: [
        [41, 3, { t: 'veladora', solid: true }],
        [38, 4, { t: 'veladora', solid: true }],
        [41, 5, { t: 'veladora', solid: true }],
        [38, 7, { t: 'veladora', solid: true }],
        [41, 9, { t: 'veladora', solid: true }],
        [41, 11, { t: 'veladora', solid: true }],
        [38, 12, { t: 'veladora', solid: true }],
      ],
    },
  ],
  arrival: { map: 'oaxaca', node: 'c9.arrive', flag: 'c9.arrived' },
  completion: {
    flag: 'c9.complete',
    toasts: ['✦ the ledger closes, both directions', 'the long way home is open'],
    // The goodbye at the corner completes it; the card waits until you
    // have boarded the colectivo.
    closeOn: 'c9.seenoff',
  },
};
