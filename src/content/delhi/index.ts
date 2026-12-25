import type { ChapterDef } from '../schema';
import type { AudioBus } from '../../engine/audio';
import { DELHI_EVENTS, DELHI_EXAMINES, DELHI_LETTERS, DELHI_NODES, DELHI_NPCS } from './npcs';
import { DELHI_JOURNAL, DELHI_TASKS } from './journal';
import { DELHI_HAVELI_MAP, DELHI_LANGAR_MAP, DELHI_MAP, DELHI_ROOFTOP_MAP } from './map';
import { DELHI_STATION_EVENTS, DELHI_STATION_NODES } from './stations';
import { RECALL } from './recall';
import { LetGoPanel, ParanthaPanel, PatangPanel } from '../../ui/games/delhi';
import { handWords } from '../../ui/games/scene';
import { keysOrTaps } from '../../ui/responsive';

/** The Delhi chapter: Kucha Aab-o-Daana, where the monsoon you chased north
 * catches up, the langar erases its own ledger, and the roofs are a country. */
export const CHAPTER: ChapterDef = {
  id: 'delhi',
  maps: [DELHI_MAP, DELHI_ROOFTOP_MAP, DELHI_LANGAR_MAP, DELHI_HAVELI_MAP],
  npcs: DELHI_NPCS,
  nodes: { ...DELHI_NODES, ...DELHI_STATION_NODES },
  examines: DELHI_EXAMINES,
  events: [...DELHI_EVENTS, ...DELHI_STATION_EVENTS],
  journal: DELHI_JOURNAL,
  tasks: DELHI_TASKS,
  errands: [
    { id: 'seva-atta', label: 'Tuesday seva at the langar: sleeves up, atta ready' },
    { id: 'pigeon-home', label: 'Begum the pigeon, splinted and unimpressed, bound for Yusuf\'s roof' },
  ],
  letters: DELHI_LETTERS,
  games: [
    {
      flag: 'c11.cook.start',
      doneNode: 'c11.cook.finish',
      title: "Kamla Chachi's tawa",
      howTo: [
        handWords('Space stops the rolling pin. Catch it in the middle of the meter and the disc comes out even.'),
        handWords('Cup the stuffing, seal it, roll again. Then the tawa: Space on the bright band, when the ghee starts to sing.'),
        'Burn one and Kamla laughs and slaps down fresh dough. The burnt one goes to Sheru, who is always available.',
      ],
      hardHow:
        'The hard telling is the dinner rush: Kamla steps back, the batch runs four and rabri-heavy, the singing band is a breath wide, and the atta bowl has a bottom. Feed Sheru twice and the evening is his.',
      make: (root, audio) => new ParanthaPanel(root, audio as AudioBus),
    },
    {
      flag: 'c11.kite.start',
      doneNode: 'c11.kite.flown',
      title: 'The patang',
      // Two lines only: the sky itself teaches the rest. Gusts, rivals, and
      // pigeons each announce themselves in the panel, and the first frayed
      // dor teaches the one law more gently than any card could.
      howTo: [
        keysOrTaps(
          'Space launches her when the breeze leans in. After that, Up is kheench, the pull; Down is dheel, the slack.',
          '✦ launches her when the breeze leans in. After that, the stick pushed up is kheench, the pull; pulled down is dheel, the slack.',
        ),
        'The wind will tell you which it wants. Whatever the sky takes, Yusuf\'s charkhi replaces: paper is cheap, the wind is free.',
      ],
      hardHow:
        'The hard telling: the black patang flies waxed dor and saws back on its own, the birds cross oftener, the gusts mean it, and Yusuf ties exactly three patangs to the evening. The sky keeps what it takes.',
      make: (root, audio) => new PatangPanel(root, audio as AudioBus, false),
    },
    {
      flag: 'c11.duel.start',
      doneNode: 'c11.duel.won',
      title: 'The sawan tournament',
      howTo: [
        'Three rivals, a rising wind, and a storm queueing behind the fort. The same two hands: kheench and dheel.',
        'A cut costs you that round and nothing else. Yusuf hands you the next kite and the roofs shout you back up.',
      ],
      hardHow:
        'The hard telling: waxed dor on every rival roof, rivals that saw while you hesitate, more pigeons than sky, and three patangs on the charkhi with not one more behind them. The kucha will remember either way.',
      make: (root, audio) => new PatangPanel(root, audio as AudioBus, true),
    },
    {
      // The goodbye kite: one verb, named under the painting, so no card
      // stands in front of it; ? still finds these lines.
      flag: 'c11.letgo.start',
      doneNode: 'c11.yusuf.five',
      title: 'The fifth kite',
      howTo: [
        keysOrTaps(
          'One plain patang on a short line over the domes. Hold Space and the dor stays in your fingers: she climbs while you hold, and dips, patient, when you ease off.',
          'One plain patang on a short line over the domes. Keep a finger on the sky and the dor stays in your fingers: she climbs while you hold, and dips, patient, when you lift it.',
        ),
        'When she is as high as the dor goes, let go. That is the whole of it.',
      ],
      replayable: false,
      cardless: true,
      make: (root, audio) => new LetGoPanel(root, audio as AudioBus),
    },
  ],
  recall: RECALL,
  meta: {
    delhi: { scene: 'outdoor', mood: 'brasslight', moodDusk: 'pigeonhour', region: 'delhi' },
    'delhi-rooftop': { scene: 'outdoor', mood: 'brasslight', moodDusk: 'pigeonhour', region: 'delhi' },
    'delhi-langar': { scene: 'interior', mood: 'interior', region: 'delhi' },
    'delhi-haveli': { scene: 'interior', mood: 'interior', region: 'delhi' },
  },
  moods: {
    // Pre-storm sawan: brass light under a lid of heat, the whole lane
    // slightly overexposed, waiting for the sky to open its accounts.
    // Brass, not fog: the old grade laid a cream veil over a chowk that is
    // already all brick and dust, and the arrival frame went to one flat
    // orange with nothing standing out of it. Less veil, a deeper foot, and
    // an ambient closer to white keep the heat and give the lane back its
    // shadows and its reds.
    brasslight: {
      top: 'rgba(232,200,140,0.1)',
      mid: 'rgba(236,214,170,0.03)',
      bottom: 'rgba(110,84,66,0.12)',
      vig: 0.24,
      ambient: 0xfbf1e0,
    },
    // The pigeon-wheeling hour: the sky stays lit long after the lanes
    // give up. Rose-gold afterglow off the domes, a warm west-facing glow,
    // violet only at the feet. Silhouettes must read; this is the shot.
    pigeonhour: {
      top: 'rgba(255,166,110,0.30)',
      mid: 'rgba(240,170,140,0.16)',
      bottom: 'rgba(112,86,128,0.14)',
      vig: 0.2,
      glow: 'rgba(255,190,120,0.16)',
      ambient: 0xffdcb8,
    },
    // After the first storm: silver-grey rain ceiling, lanes mirrored,
    // colors rinsed and louder for it. The integrator may switch the
    // outdoor maps to this once c11.rain is set; the scenes already speak
    // as if it has.
    sawanrain: {
      top: 'rgba(122,134,142,0.22)',
      mid: 'rgba(128,140,146,0.12)',
      bottom: 'rgba(86,96,104,0.15)',
      vig: 0.3,
      ambient: 0xc4ccd2,
      noClouds: true,
    },
  },
  sitKinds: ['charpai', 'charpaibed', 'parapet', 'pangat', 'divan', 'stool'],
  sitLines: {
    delhi: [
      'The gali breathes in rickshaw bells and breathes out ghee. Somewhere a kulhad shatters, musically, on schedule.',
      'Three scripts on one signboard, four faiths on one street, one monkey auditing the wire. Nobody finds any of it remarkable.',
      'The pre-storm light turns the whole lane brass. Even the pigeons look expensive in it.',
      'A porter passes under a sack pyramid\'s worth of cargo, sneezes twice, and keeps his line like a tightrope man.',
      'Kamla\'s tawa hisses. Akhtar\'s kettle answers. The lane\'s two oldest instruments, tuning for the evening show.',
      'From high overhead comes a faint woh kata. Somewhere in the sky, paper politics.',
    ],
    'delhi-rooftop': [
      'The domes hold the last light like it was poured. The Red Fort\'s wall runs north, red as a held breath.',
      'Pigeon flocks wheel in silver sheets, each obeying a private language from a roof you cannot see.',
      'Thunderheads stack behind the fort, an audience arriving early. The kites climb anyway; paper is brave.',
      'The dhobi line semaphores the forecast: wind rising, rain likely, laundry doomed and cheerful about it.',
      'A monkey commutes the wire below, pauses over the gali, and judges the entire economy before moving on.',
      'From up here the mohalla is one creature: smoke, bells, ghee, argument. It breathes.',
    ],
    'delhi-langar': [
      'The deg simmers its one continuous sentence. It has never once cooked for fewer than everyone.',
      'Kirtan drifts in from the hall, unhurried. The dal absorbs it; everything here is seasoned with it.',
      'Rows of striped matting, all one level. The floor is the architecture\'s whole argument, and it wins.',
      'A volunteer stacks five hundred thalis with the calm of tides. Seva has no shift bell; hands arrive when they arrive.',
      'Flour hangs in the light like weather. Somewhere in it, your rotis are being eaten without ceremony. Correct.',
    ],
    'delhi-haveli': [
      'The lane roars politely outside; in here the loudest thing is ink. The couplets hold the walls up.',
      'The mango crate perfumes the room. Sweet, and many: the doctrine holds.',
      'Dust rides the light from the jaali like it has somewhere unhurried to be. It does. So do you.',
      'A thousand desires, says the wall, each worth a life. You count yours until the light moves.',
    ],
  },
  arrival: { map: 'delhi', node: 'c11.arrive', flag: 'c11.arrived' },
  dressings: [
    {
      // After the first storm, the lanes keep mirrors. Kids commandeer them.
      map: 'delhi',
      when: { has: ['c11.rain'] },
      cells: [
        [21, 15, { t: 'puddle' }],
        [10, 15, { t: 'puddle' }],
        [30, 22, { t: 'puddle' }],
        [14, 24, { t: 'puddle' }],
        [40, 18, { t: 'puddle' }],
        [27, 8, { t: 'puddle' }],
        [6, 25, { t: 'puddle' }],
        [43, 27, { t: 'puddle' }],
      ],
    },
    {
      // Tournament aftermath: cut kites come to rest on the terraces.
      map: 'delhi-rooftop',
      when: { has: ['photo.c11.kites'] },
      cells: [
        [15, 9, { t: 'kitecut' }],
        [26, 13, { t: 'kitecut' }],
        [12, 15, { t: 'kitecut' }],
      ],
    },
    {
      // The night the kucha flew: what the roofs cut, the lanes inherit.
      // Paper settles in the kinari lane, on the maidan, on the chowk brick.
      map: 'delhi',
      when: { has: ['c11.duel.done'] },
      cells: [
        [25, 22, { t: 'kitecut' }],
        [9, 25, { t: 'kitecut' }],
        [41, 17, { t: 'kitecut' }],
      ],
    },
    {
      // Sher for chai, standing offer: a regular's kulhads join the lane's
      // percussion section outside Akhtar's corner.
      map: 'delhi',
      when: { has: ['c11.sherchai'] },
      cells: [
        [30, 15, { t: 'kulhadshards' }],
        [35, 15, { t: 'kulhadshards' }],
      ],
    },
    {
      // After your Tuesday: the stack you rolled leans beside the atta board.
      map: 'delhi-langar',
      when: { has: ['c11.seva.done'] },
      cells: [[14, 1, { t: 'rotistack' }]],
    },
  ],
  completion: {
    flag: 'c11.complete',
    toasts: ['✦ the kucha counts you among its own', 'a chit opens the sea road west'],
  },
};
