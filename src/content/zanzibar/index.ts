import type { ChapterDef, RecallManifest } from '../schema';
import type { AudioBus } from '../../engine/audio';
import { ZANZIBAR_EVENTS, ZANZIBAR_EXAMINES, ZANZIBAR_NODES, ZANZIBAR_NPCS } from './npcs';
import { ZANZIBAR_JOURNAL, ZANZIBAR_TASKS } from './journal';
import { KANGASHOP_MAP, ZANZIBAR_MAP } from './map';
import { SailPanel, UrojoPanel } from '../../ui/games/zanzibar';
import { handWords } from '../../ui/games/scene';

/** Zanzibar's side of the cross-chapter ledger. */
const RECALL: RecallManifest = {
  consumes: [
    'keepsake.band', // Bi Amina reads Carmen's wrist band like a sentence
    'page.customs.pallay', // cloth that speaks, woven; names the kanga rhyme
    'page.words.chaya', // Kerala's glass of tea lights up Juma's cardamom
    'page.dishes.sudado', // sour soup as medicine; Zuberi recognizes a believer
    'page.words.lamar', // Ríos, ashore, hears her word said back to her
    'c3.shellback', // Neptune's court does not revoke; the Capitana checks
    'c11.chit.bombay', // Sethji's cousin's cargo, unloading at the jahazi
    'c11.attar.mitti', // Mehr Aapa's bottled first rain, breathed out by the clove mats
    'c2.gift.sent', // Pilar's swearing-in shelf holds the sea thing only if it was posted
  ],
  plants: [
    'c7.arrived', // hands the task list over once you step off the jahazi
    'page.words.polepole', // the game's thesis, spoken by a whole coast
    'kanga.gift', // the second kanga, meant for giving; paid off in the Return
    'photo.c7.door', // Chasca's photo at the carved door, album fodder
    'c7.complete', // left at dawn, pole pole; Sicily's harbor agent knows the coast sent you on
  ],
  backfills: {
    // Knowledge keys have local locksmiths: the no-key branch teaches it anyway.
    'keepsake.band': 'c7.amina.speaks',
    'page.customs.pallay': 'c7.amina.speaks',
    'page.words.chaya': 'c7.juma.pods',
    'page.dishes.sudado': 'c7.zuberi.cure',
    'page.words.lamar': 'c7.rios.honest',
    'c3.shellback': 'c7.rios.honest',
  },
  rhymes: [
    ['words.polepole', 'people.nani'],
    ['customs.kanga', 'customs.pallay'],
    // Declared from this side: Delhi's kite page lands four chapters later,
    // so the rhyme can only be found late, never missed.
    ['customs.lateen', 'customs.patang'],
  ],
};

/** Chapter Seven: a shore village near Stone Town, at the speed of the tide. */
export const CHAPTER: ChapterDef = {
  id: 'zanzibar',
  maps: [ZANZIBAR_MAP, KANGASHOP_MAP],
  npcs: ZANZIBAR_NPCS,
  nodes: ZANZIBAR_NODES,
  examines: ZANZIBAR_EXAMINES,
  events: ZANZIBAR_EVENTS,
  journal: ZANZIBAR_JOURNAL,
  tasks: ZANZIBAR_TASKS,
  letters: [
    {
      id: 'c7.pilar',
      from: 'Pilar, Mayor of the Bridge (landslide)',
      when: { has: ['pilar.gift.puffer', 'c2.gift.sent'] },
      body: [
        'Dear constituent abroad. I have been ELECTED. Mayor of the bridge, five votes to four: the fisherman came back with a bonito and voted for the toll. One abstention (the dog, on principle).',
        'The puffer fish you posted presides over the swearing-in shelf. Voters trust a leader with exhibits. It won me the tourist demographic, both of them.',
        'My first act was to declare the bridge a city. My second was to tax it. Government is simple if you keep the books yourself.',
        'Send facts. Museum admission is still one, but as mayor I now also accept taxes.',
      ],
    },
    {
      id: 'c7.pilar',
      from: 'Pilar, Mayor of the Bridge (landslide)',
      when: { has: ['pilar.gift.star', 'c2.gift.sent'] },
      body: [
        'Dear constituent abroad. I have been ELECTED. Mayor of the bridge, five votes to four: the fisherman came back with a bonito and voted for the toll. One abstention (the dog, on principle).',
        'The sea star you posted presides over the swearing-in shelf, four arms raised in every direction like a quorum. Voters trust a leader with exhibits. It won me the tourist demographic, both of them.',
        'My first act was to declare the bridge a city. My second was to tax it. Government is simple if you keep the books yourself.',
        'Send facts. Museum admission is still one, but as mayor I now also accept taxes.',
      ],
    },
    {
      id: 'c7.pilar',
      from: 'Pilar, Mayor of the Bridge (landslide)',
      when: { has: ['pilar.gift.claw', 'c2.gift.sent'] },
      body: [
        'Dear constituent abroad. I have been ELECTED. Mayor of the bridge, five votes to four: the fisherman came back with a bonito and voted for the toll. One abstention (the dog, on principle).',
        'The comma claw you posted presides over the swearing-in shelf. My oath did not end, it paused there, so technically I am still being sworn in. Voters trust a leader with exhibits. It won me the tourist demographic, both of them.',
        'My first act was to declare the bridge a city. My second was to tax it. Government is simple if you keep the books yourself.',
        'Send facts. Museum admission is still one, but as mayor I now also accept taxes.',
      ],
    },
    {
      id: 'c7.pilar',
      from: 'Pilar, Mayor of the Bridge (landslide)',
      body: [
        'Dear voter. You missed the election. I won in a landslide, five to four, once the fisherman came back with a bonito. One abstention (the dog, on principle).',
        'The Museum of the Sea thrives. The gift shop sells rocks, and, new this quarter, smaller rocks.',
        'As mayor I have annexed the fog and half the road. The other half votes wrong and will be dealt with by infrastructure.',
        'Send a fact for the museum. Officeholders cannot accept gifts, so I will log yours as taxes.',
      ],
    },
    {
      id: 'c7.mangben',
      from: 'Mang Ben, M/V Yacana, at sea',
      body: [
        'Kumusta from the galley. The pot you scrubbed still shines wrong in one corner. I show the new hands and say: a traveler did this, and the ocean let us all pass.',
        'If you are in Zanzibar, eat the urojo twice. Once for hunger, once to understand. Sour soup is a doctrine, and we are both believers.',
        'The Capitana says the sea is a village too. She is right, but do not tell her I said so. Sinigang on Sundays, always. Some laws survive any crossing.',
      ],
    },
  ],
  games: [
    {
      flag: 'c7.sail.start',
      doneNode: 'c7.sail.done',
      title: 'The lateen sail',
      howTo: [
        handWords('The brass rose shows where the kaskazi leans. Left and right ease the sheet to meet it.'),
        handWords('When the telltale streams, the sail breathes and you make way. A luff only slows you; from irons, Space bears away and you go again.'),
      ],
      hardHow:
        'The hard telling: the kaskazi gusts, the good sector narrows to a hand-width, and the tide gives you thirty breaths to make the whole reach. Irons ends the run outright.',
      make: (root, audio) => new SailPanel(root, audio as AudioBus),
    },
    {
      flag: 'c7.cook.start',
      doneNode: 'c7.cook.finish',
      title: 'Behind the urojo pot',
      howTo: [
        handWords('A customer calls their bowl. Arrows walk the saucers, Space drops a thing in; choose SERVE when the bowl is a bowl.'),
        'There are no wrong bowls here, only bowls Zuberi gets to describe. Ladle the same saucer three times running, or one thing on the last one\'s heels, and he covers the bowl a moment.',
      ],
      hardHow:
        'The hard telling: the evening rush calls exact bowls. Add what is called, in the order it is called, before the broth closes over. Three slips and the line drifts to the other cart.',
      make: (root, audio) => new UrojoPanel(root, audio as AudioBus),
    },
  ],
  recall: RECALL,
  meta: {
    zanzibar: { scene: 'outdoor', mood: 'tideout', moodDusk: 'dusklamp' },
    kangashop: { scene: 'interior', mood: 'interior' },
  },
  moods: {
    // White-light low-tide noon: bleached, pale, the shadows short and honest.
    tideout: {
      // Coral lime is already near white, so a bright ambient on top of it
      // blew the lanes out and set the bloom halos bleeding across the sand.
      // The cure went too far the other way: a blue-grey lid and a heavy
      // vignette over a khaki ambient turned "a coast the color of bone and
      // palm" into an overcast sepia afternoon. Bone above, a turquoise
      // breath off the flats below, and an ambient just short of white.
      top: 'rgba(246,240,224,0.10)',
      mid: 'rgba(238,230,206,0.04)',
      bottom: 'rgba(110,188,186,0.09)',
      vig: 0.24,
      ambient: 0xf1e9d6,
    },
    // The market corner at dusk: lamp-warm, the sky giving up its blue gently.
    dusklamp: {
      top: 'rgba(70,60,110,0.16)',
      mid: 'rgba(190,110,60,0.10)',
      bottom: 'rgba(255,180,90,0.10)',
      vig: 0.3,
      glow: 'rgba(255,190,110,0.12)',
      ambient: 0xc9a075,
    },
  },
  sitLines: {
    zanzibar: [
      'The tide is still going out. It has somewhere to be, apparently, and it is not hurrying there either.',
      'Cloves on the wind from the drying mats, arriving in slow, spiced paragraphs.',
      'Two houses down, a negotiation proceeds at baraza pitch: low, patient, mostly pauses. A coconut may change hands by Friday.',
      'A cat crosses the lane, audits the jetty, then you. Everything is found adequate, and none of it is her business anymore.',
      'Out on the flats a figure bends to the mwani rows. The moon runs that farm, and the moon is never late.',
    ],
    kangashop: [
      'The stool has held a hundred bargaining sessions. It knows to keep still at the good parts.',
      'Folded color to the ceiling: a hundred printed sentences, each waiting for the right neighbor to walk past.',
      'From the back comes the snip of scissors. Somewhere a gora is becoming two kangas, one to keep, one to give.',
      'The room is cool the way the reef is cool. The walls remember being sea.',
    ],
  },
  sitKinds: ['stool'],
  arrival: { map: 'zanzibar', node: 'c7.arrive', flag: 'c7.arrived' },
  dressings: [
    {
      // Dawn: the other cats are out on the flats. Only the ginger one keeps
      // the bench, so the thing left on it has exactly one place to be.
      map: 'zanzibar',
      when: { has: ['c7.dawn'] },
      cells: [
        [7, 17, null],
        [14, 18, null],
        [44, 18, null],
        // "At Rashid's end of the bench the ginger cat sleeps on a folded
        // kanga left for you": up on the baraza, on the cloth, not the ground.
        [14, 10, { t: 'pakakanga', solid: true, tall: true }],
      ],
    },
  ],
  completion: {
    flag: 'c7.complete',
    toasts: ['✦ the coast lets you go at its own pace', 'a freighter turns north on the dawn tide'],
    // The kanga on the bench completes the chapter, but the lane still has
    // its waving girl and the jetty: the card waits for the launch.
    closeOn: 'c7.seenoff',
  },
};
