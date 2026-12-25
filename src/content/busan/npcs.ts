import type { EventNode, ExamineArm, LetterDef, NodeMap, NpcDef } from '../schema';

/**
 * Mulmang-gol's people. Busan satoori by temperament: blunt, fast, warm
 * underneath, allergic to ceremony. Rules unchanged: nobody lectures, people
 * disagree, the wrong branch is the warmer scene, two short sentences.
 */

export const BUSAN_NPCS: NpcDef[] = [
  {
    id: 'sunhee',
    name: 'Sun-hee',
    map: 'busan',
    pos: [17, 12],
    range: 1,
    look: {
      skin: '#e0b68a',
      hair: '#241a12',
      cloth: '#b03a4a',
      stripe: '#f2e6d0',
      hat: '#d9694a',
      hatStyle: 'none',
      skirt: '#2e4a44',
    },
    entry: [
      { when: { not: ['c5.met.sunhee'] }, node: 'c5.sunhee.first' },
      { when: { has: ['c5.met.sunhee', 'c5.met.cook'], not: ['c5.sunhee2'] }, node: 'c5.sunhee.second' },
      // The third visit comes after the hotteok, not straight after the second.
      { when: { has: ['c5.sunhee2', 'c5.hotteok.done'], not: ['c5.deom'] }, node: 'c5.sunhee.deom' },
      // Once the extra fish has made you a regular, the stall talks about the
      // lane's own business, which once included a foreigner in a queue.
      // The berth is stamped: the next visit is the goodbye, at first light.
      // It outranks the old story; a stall in the auction rush has no time
      // for one. The goodbye, not the stamp, closes the chapter, so the
      // journal's closing card follows the best scene instead of a window.
      { when: { has: ['c5.berth'], not: ['c5.complete'] }, node: 'c5.sunhee.bye' },
      { when: { has: ['c5.deom'], not: ['c5.her'] }, node: 'c5.sunhee.her' },
      { node: 'c5.sunhee.idle' },
    ],
  },
  {
    id: 'cho',
    name: 'Old Man Cho',
    map: 'teahouse',
    pos: [4, 2],
    range: 0,
    look: {
      skin: '#d8ac80',
      hair: '#b8b2a6',
      cloth: '#7a8a96',
      stripe: '#e8e2d4',
      hat: '#8c8479',
      hatStyle: 'none',
    },
    entry: [
      { when: { has: ['c5.deom'], not: ['c5.met.cho', 'riddle.cho'] }, node: 'c5.cho.meet' },
      { when: { not: ['c5.met.cho'] }, node: 'c5.cho.first' },
      { when: { has: ['c5.met.cho', 'c5.deom'], not: ['riddle.cho'] }, node: 'c5.cho.riddle' },
      { when: { has: ['riddle.cho'], not: ['c5.riddle2'] }, node: 'c5.cho.again' },
      { node: 'c5.cho.idle' },
    ],
  },
  {
    id: 'mija',
    name: 'Mi-ja',
    map: 'busan',
    pos: [12, 14],
    range: 0,
    look: {
      skin: '#dcae82',
      hair: '#2e2018',
      cloth: '#8a4a7d',
      stripe: '#f2e6d0',
      hat: '#c9a35f',
      hatStyle: 'none',
      skirt: '#54455c',
    },
    entry: [
      { when: { not: ['c5.met.mija'] }, node: 'c5.mija.first' },
      { when: { has: ['c5.met.mija'], not: ['c5.hotteok.done'] }, node: 'c5.mija.offer' },
      { when: { has: ['c5.hotteok.done'] }, node: 'c5.mija.again' },
      { node: 'c5.mija.idle' },
    ],
  },
  {
    id: 'daeho',
    name: 'Dae-ho',
    map: 'busan',
    pos: [13, 14],
    range: 1,
    look: {
      skin: '#cfa06f',
      hair: '#4a4038',
      cloth: '#4d6a44',
      stripe: '#c9a35f',
      hat: '#5c4630',
      hatStyle: 'none',
    },
    entry: [
      { when: { not: ['c5.met.daeho'] }, node: 'c5.daeho.first' },
      { node: 'c5.daeho.idle' },
    ],
  },
  {
    id: 'byeongok',
    name: 'Emo Byeong-ok',
    map: 'busan',
    pos: [5, 14],
    range: 1,
    look: {
      skin: '#d8a878',
      hair: '#3a2e24',
      cloth: '#a34a2a',
      stripe: '#e8dcc4',
      hat: '#e8dcc4',
      hatStyle: 'none',
      skirt: '#3c4a5c',
    },
    entry: [
      { when: { not: ['c5.met.cook'] }, node: 'c5.cook.first' },
      { when: { has: ['c5.met.cook'], not: ['c5.sticks.why'] }, node: 'c5.cook.ask' },
      { when: { has: ['c5.sticks.why'], not: ['c5.sikhye'] }, node: 'c5.cook.second' },
      { node: 'c5.cook.idle' },
    ],
  },
  {
    id: 'bak',
    name: 'Mr. Bak',
    map: 'busan',
    pos: [26, 13],
    range: 2,
    look: {
      skin: '#c99a68',
      hair: '#1c1410',
      cloth: '#3e5a77',
      stripe: '#8fcbe8',
      hat: '#2c3e57',
      hatStyle: 'none',
    },
    entry: [
      { when: { not: ['c5.met.bak'] }, node: 'c5.bak.first' },
      { node: 'c5.bak.idle' },
    ],
  },
  {
    id: 'gong',
    name: 'Mr. Gong',
    map: 'busan',
    // One step east of the crane's right leg: at 37 the leg ran straight
    // through him for every word at his window.
    pos: [38, 24],
    range: 0,
    look: {
      skin: '#d3a678',
      hair: '#2e2018',
      cloth: '#2c3e57',
      stripe: '#e8dcc4',
      hat: '#2c3e57',
      hatStyle: 'montera',
    },
    entry: [
      {
        when: { has: ['c5.deom', 'riddle.cho', 'c5.hotteok.done'], not: ['c5.met.gong', 'c5.berth'] },
        node: 'c5.gong.meet',
      },
      { when: { not: ['c5.met.gong'] }, node: 'c5.gong.first' },
      {
        when: {
          has: ['c5.met.gong', 'c5.deom', 'riddle.cho', 'c5.hotteok.done', 'joseph.letter'],
          not: ['c5.berth'],
        },
        node: 'c5.gong.berth',
      },
      {
        when: { has: ['c5.met.gong', 'c5.deom', 'riddle.cho', 'c5.hotteok.done'], not: ['c5.berth'] },
        node: 'c5.gong.berth2',
      },
      { when: { has: ['c5.bye'] }, node: 'c5.gong.sail' },
      { when: { has: ['c5.berth'] }, node: 'c5.gong.wait' },
      { node: 'c5.gong.not' },
    ],
  },
  {
    // Hana day-trips over on the Shimonoseki ferry, as she has since cadet
    // days. Gone once the berth is stamped; the evening boat is at six.
    id: 'hanaC5',
    name: 'Hana',
    map: 'busan',
    when: { has: ['c5.arrived'], not: ['c5.berth'] },
    // West of the crane, with her wander kept clear of its left leg.
    pos: [33, 25],
    range: 1,
    look: {
      skin: '#e8c39a',
      hair: '#241a12',
      cloth: '#2c3e57',
      stripe: '#f2e6d0',
      hat: '#e8dcc4',
      hatStyle: 'none',
    },
    entry: [
      { when: { not: ['c5.met.hana5'] }, node: 'c5.hana.dock' },
      { when: { has: ['c5.met.hana5'], not: ['c5.hana.quizzed'] }, node: 'c5.hana.quiz' },
      { node: 'c5.hana.idle' },
    ],
  },
  {
    // At the alley's north corner, not in it: the corridor is two tiles wide
    // and she needs it empty to shoot down it anyway.
    id: 'chascaC5',
    name: 'Chasca',
    map: 'busan',
    pos: [29, 15],
    range: 0,
    look: {
      skin: '#c98f5e',
      hair: '#241a12',
      cloth: '#8a4a7d',
      stripe: '#8fcbe8',
      hat: '#d9694a',
      hatStyle: 'montera',
      skirt: '#54708a',
    },
    entry: [
      { when: { not: ['c5.met.chasca'] }, node: 'c5.chasca.alley' },
      { node: 'c5.chasca.album' },
    ],
  },
];

export const BUSAN_NODES: NodeMap = {
  // The walls themselves; without this arm they fall through to the
  // village's adobe line, which reads strangely far from the altiplano.
  'c5.ex.wall': {
    lines: [{ text: 'Painted block. A phone number fades under the newest coat.' }],
  },
  // ---------------- arrival ----------------
  'c5.arrive': {
    lines: [
      { text: 'The ferry waited at anchor for morning. You woke to gulls.' },
      { text: 'Diesel, salt, a dawn like oyster shell, cranes like orange giraffes. Somewhere close, sugar is frying.' },
    ],
    effects: ['set:c5.arrived'],
  },

  // ---------------- Sun-hee, the stall ----------------
  'c5.sunhee.first': {
    lines: [
      { text: 'Red awning, red basins, mackerel nose to tail like a drawer of knives.' },
      { who: 'Sun-hee', text: 'Off the night ferry, still smelling of Japan. Looking is free today.' },
      { who: 'Sun-hee', text: 'Ajumma, you may call me. Say it like you mean somebody who works.' },
    ],
    effects: ['set:c5.met.sunhee', 'journal:people.sunhee', 'journal:words.ajumma'],
  },
  'c5.sunhee.second': {
    lines: [
      { who: 'Sun-hee', text: 'You came back. A face turns into a person on the second visit.' },
      { who: 'Sun-hee', text: 'My mother sold fish from this corner through the hard years. That is the whole story, and it fed three children.' },
      { who: 'Sun-hee', text: 'And the post came for you. It is in the basin, keeping company with the mackerel.' },
    ],
    effects: ['set:c5.sunhee2'],
  },
  'c5.sunhee.deom': {
    lines: [
      { text: 'Third visit. One small extra fish goes into the bag, without a word or a glance.' },
      { text: 'You take it one-handed. Laughing, she tucks your other hand up under it.' },
      { who: 'Sun-hee', text: 'Two hands. A thing given is heavier than a thing bought. Carry it properly.' },
    ],
    effects: ['set:c5.deom', 'journal:words.deom', 'journal:customs.twohands'],
    choices: [
      { text: '"In Peru they call this yapa."', goto: 'c5.sunhee.yapa', when: { has: ['page.words.yapa'] } },
      { text: 'Ask what the extra fish is called', goto: 'c5.sunhee.deomword' },
      { text: 'Just say thank you, with both hands', goto: 'c5.sunhee.thanks' },
    ],
  },
  'c5.sunhee.yapa': {
    lines: [
      { who: 'Sun-hee', text: 'Yapa. Hm. Then Peru has good manners.' },
      { who: 'Sun-hee', text: 'Here it is deom. If you have to ask for it, it is not deom, it is haggling.' },
    ],
  },
  // The word arrives on the wrapping, not in a lecture: she wrote it before
  // you thought to ask. Backfills the yapa rhyme for players without the page.
  'c5.sunhee.deomword': {
    lines: [
      { text: 'She turns the parcel over. 덤 is already on it in grease pencil: deom, the little more riding on what you paid for.' },
      { who: 'Sun-hee', text: 'Not charity, not a discount. It means the scale is between friends now.' },
    ],
  },
  'c5.sunhee.thanks': {
    lines: [
      { who: 'Sun-hee', text: 'Mm. Both hands, no fuss. You learn fast for somebody off a ferry.' },
    ],
  },
  // She is not telling you a story. She is complaining about a queue.
  'c5.sunhee.her': {
    lines: [
      { text: 'She snaps heads off anchovies, chin pointed at the post window.' },
      { who: 'Sun-hee', text: 'Last morning of every month, my mother sent me to that window. A foreign woman was always ahead of me.' },
      { who: 'Sun-hee', text: 'The clerk called her name across the counter and the whole queue learned it. Zoila.' },
    ],
    choices: [
      { text: 'Say nothing.', goto: 'c5.sunhee.her.quiet' },
      { text: '"What was she sending?"', goto: 'c5.sunhee.her.ask' },
    ],
  },
  'c5.sunhee.her.quiet': {
    lines: [{ text: 'You let the anchovies keep the count.' }],
    next: 'c5.sunhee.her2',
  },
  'c5.sunhee.her.ask': {
    lines: [{ who: 'Sun-hee', text: 'Sending? What everyone in that queue sent.' }],
    next: 'c5.sunhee.her2',
  },
  'c5.sunhee.her2': {
    lines: [
      { who: 'Sun-hee', text: 'Money going home. She spelled her village for him every month, and every month he wrote it wrong.' },
      { who: 'Sun-hee', text: 'I was small. I thought she worked there.' },
    ],
    effects: ['set:c5.her', 'journal:her.busan'],
  },
  'c5.sunhee.idle': {
    lines: [
      { who: 'Sun-hee', text: 'Mackerel, hairtail, whatever the dawn decided. Come earlier and argue with me properly.' },
    ],
  },
  // The goodbye is the deom. No speech, no ceremony: the auction is on, she
  // is three customers deep, and the bag was packed before you arrived. It
  // closes the chapter; the gangway is Mr. Gong's, a walk down the quay.
  'c5.sunhee.bye': {
    lines: [
      { text: 'First light, the auction spilling up the lane. Sun-hee does not look up. She presses your bag into your hands, the extra fish already in it.' },
      { who: 'Sun-hee', text: 'Bap meogeosseo? Of course not. Eat on the boat.' },
      { text: 'She has turned to the next customer. You are halfway down the quay before you understand that was goodbye.' },
    ],
    effects: ['set:c5.bye', 'journal:customs.dawnmarket', 'set:c5.complete'],
  },

  // ---------------- Old Man Cho, the tea house ----------------
  'c5.cho.first': {
    lines: [
      { text: 'Shoes off at the step. A kettle breathing, light through paper the color of morning.' },
      { who: 'Old Man Cho', text: 'You came up the stairs slowly. Did the market teach you that, or did you bring it with you?' },
      { text: 'He pours ssanghwacha, dark as bark and honey, and does not hurry it.' },
    ],
    effects: ['set:c5.met.cho', 'journal:people.cho'],
    choices: [
      { text: '"The market taught me."', goto: 'c5.cho.a1' },
      { text: '"I brought it with me."', goto: 'c5.cho.a2' },
    ],
  },
  'c5.cho.a1': {
    lines: [
      { who: 'Old Man Cho', text: 'Did it? Then you were listening under the noise.' },
      { text: 'You drink instead of answering. This appears to be correct.' },
    ],
  },
  'c5.cho.a2': {
    lines: [
      { who: 'Old Man Cho', text: 'Did you? Then why did the ferry feel so long?' },
      { text: 'The kettle laughs first, in steam.' },
    ],
  },
  // Climbing the stairs with the question already in hand: the tea and the
  // riddle in one sitting.
  'c5.cho.meet': {
    lines: [
      { text: 'Shoes off at the step. A kettle breathing, light through paper the color of morning.' },
      { text: 'An old man pours ssanghwacha, dark as bark and honey, and looks at the fish in your hands before he looks at you.' },
    ],
    effects: ['set:c5.met.cho', 'journal:people.cho'],
    next: 'c5.cho.riddle',
  },
  'c5.cho.riddle': {
    lines: [
      { who: 'Old Man Cho', text: 'The ajumma below gave you one fish too many. Where you have walked, what is that called?' },
      { who: 'Old Man Cho', text: 'Here, jeong. Do not ask me to explain it.' },
      { text: 'He refills your cup before it is empty.' },
    ],
    effects: ['set:riddle.cho', 'journal:words.jeong'],
    choices: [
      { text: '"In the mountains they call it ayni. Help that comes back."', goto: 'c5.cho.ayni', when: { has: ['page.customs.ayni'] } },
      { text: 'Hold the question and drink the tea', goto: 'c5.cho.listen' },
    ],
  },
  'c5.cho.ayni': {
    lines: [
      { who: 'Old Man Cho', text: 'Ayni. So the mountain answers work with work, and the market answers fish with fish. And what answers time?' },
      { text: 'You suspect the tea is a piece of the answer.' },
    ],
  },
  'c5.cho.listen': {
    lines: [
      { who: 'Old Man Cho', text: 'Where my wife grew up, help went up the valley and came back down a season later. Nobody wrote it down; nobody forgot.' },
      { who: 'Old Man Cho', text: 'The fish, the seed in the pancake, the plate that refills. One thing, many aprons. Keep counting the names.' },
    ],
  },
  'c5.cho.again': {
    lines: [
      { who: 'Old Man Cho', text: 'Still carrying my question? Has it grown lighter, or have you grown stronger? Those feel the same from inside.' },
    ],
    effects: ['set:c5.riddle2'],
  },
  'c5.cho.idle': {
    lines: [{ who: 'Old Man Cho', text: 'More tea? The kettle is patient. Are you?' }],
    choices: [
      { text: '"Where was I going, Mr. Cho?"', goto: 'c5.cho.thread' },
      { text: 'More tea, then', goto: 'c5.cho.threadNo' },
    ],
  },
  'c5.cho.thread': {
    lines: [
      { who: 'Old Man Cho', text: 'A question with an answer. How refreshing. Your wrist knows; whether you follow it is the real tea.' },
    ],
    effects: ['thread:'],
  },
  'c5.cho.threadNo': {
    lines: [{ who: 'Old Man Cho', text: 'Mm. The kettle wins again.' }],
  },

  // ---------------- Mi-ja and Dae-ho, the griddle ----------------
  'c5.mija.first': {
    lines: [
      { text: 'A round griddle, dough going gold, sugar deciding to become caramel.' },
      { who: 'Mi-ja', text: 'Ssiat hotteok, seeds in the fold. Seoul sells it plain, which is their loss.' },
      { who: 'Dae-ho', text: 'Thirty years she flips, I stuff. The marriage survives because we never swap jobs.' },
    ],
    effects: ['set:c5.met.mija', 'journal:people.hotteokcouple'],
    choices: [
      { text: 'Take the spatula', goto: 'c5.mija.start' },
      { text: 'Watch a round first', goto: 'c5.mija.watch' },
    ],
  },
  'c5.mija.start': {
    lines: [
      { who: 'Mi-ja', text: 'Press when the edge goes gold. The griddle will tell you; listen with your eyes.' },
    ],
    effects: ['set:c5.hotteok.start'],
  },
  'c5.mija.watch': {
    lines: [
      { text: 'Press, sizzle, flip. She makes it look like the pancake does the work.' },
    ],
  },
  'c5.mija.offer': {
    lines: [{ who: 'Mi-ja', text: 'The spatula is still warm. Ready this time?' }],
    choices: [
      { text: 'Take the spatula', goto: 'c5.mija.start' },
      { text: 'Not just yet', goto: 'c5.mija.later' },
    ],
  },
  'c5.mija.later': {
    lines: [{ who: 'Mi-ja', text: 'The dough can wait. Not long, but it can.' }],
  },
  'c5.hotteok.flipped': {
    lines: [
      { text: 'The good ones go into paper cups.' },
      { who: 'Mi-ja', text: 'Burnt ones are for the cook. Nothing wasted, nobody shamed.' },
      { text: 'You eat yours too fast and the sugar lava finds your chin.' },
      { who: 'Mi-ja', text: 'The griddle likes you. It does not like everyone; ask my husband.' },
      { who: 'Dae-ho', text: 'It has never liked me. Thirty years.' },
    ],
    effects: ['clear:c5.hotteok.start', 'set:c5.hotteok.done', 'journal:dishes.hotteok'],
  },
  'c5.mija.again': {
    lines: [
      { who: 'Mi-ja', text: 'The iron is still hot. Hands like yours should not stand around holding a paper cup.' },
    ],
    choices: [
      { text: 'Take the spatula again', when: { has: ['c5.hotteok.done'] }, goto: 'c5.mija.hotteokReplay' },
      { text: 'Just here for the eating today', goto: 'c5.mija.idle' },
    ],
  },
  'c5.mija.hotteokReplay': {
    lines: [
      { who: 'Mi-ja', text: 'Go on. Nothing to prove tonight. If one goes dark it is mine, same as always.' },
    ],
    effects: ['set:replay.mode', 'set:c5.hotteok.start'],
  },
  'c5.mija.idle': {
    lines: [{ who: 'Mi-ja', text: 'One more? The line forms behind the smell.' }],
  },
  'c5.daeho.first': {
    lines: [
      { who: 'Dae-ho', text: 'Sunflower, pumpkin, peanut. My grandfather ate hotteok exactly like this.' },
      { who: 'Mi-ja', text: 'He ate it plain. The seeds are younger than our marriage.' },
      { who: 'Dae-ho', text: 'A tradition is anything your wife has done for thirty years. I stand by it.' },
    ],
    effects: ['set:c5.met.daeho'],
  },
  'c5.daeho.idle': {
    lines: [
      { who: 'Dae-ho', text: 'I count seeds and coins. Only one may be approximate.' },
    ],
    choices: [
      { text: '"Dae-ho, where was I off to?"', goto: 'c5.daeho.thread' },
      { text: 'Just smelling the sugar', goto: 'c5.daeho.threadNo' },
    ],
  },
  'c5.daeho.thread': {
    lines: [
      { who: 'Dae-ho', text: 'You ask a man who has stood at one griddle for thirty years? Hold out the wrist.' },
    ],
    effects: ['thread:'],
  },
  'c5.daeho.threadNo': {
    lines: [{ who: 'Dae-ho', text: 'That part is free. The second smell costs a hotteok.' }],
  },

  // ---------------- Emo Byeong-ok, the gukbap counter ----------------
  // Nobody explains the greeting or the dish: the bowl answers the one and is
  // the other. The gukbap page fills at the moment it lands.
  'c5.cook.first': {
    lines: [
      { who: 'Emo Byeong-ok', text: 'Bap meogeosseo? Have you eaten?' },
    ],
    effects: ['journal:words.bapmeogeosseo'],
    next: 'c5.cook.meal',
  },
  'c5.cook.meal': {
    lines: [
      { text: 'A bowl lands before your answer does, and little plates crowd in around it. You ordered one thing.' },
      { text: 'You stand your chopsticks in the rice. Mid-sentence, she lays them flat and keeps talking.' },
    ],
    effects: ['set:c5.met.cook', 'bowl:dishes.gukbap@0', 'journal:dishes.gukbap', 'journal:customs.banchan'],
    choices: [
      { text: 'Ask why she moved your chopsticks', goto: 'c5.cook.sticks' },
      { text: 'Eat quietly and watch the table', goto: 'c5.cook.quiet' },
    ],
  },
  'c5.cook.sticks': {
    lines: [
      { who: 'Emo Byeong-ok', text: 'Standing up, they look like incense at a funeral rite. We do not point dinner at the dead.' },
      { who: 'Emo Byeong-ok', text: 'You did not know, so it cost nothing. Now you know. Eat.' },
    ],
    effects: ['set:c5.sticks.why'],
  },
  'c5.cook.quiet': {
    lines: [
      { text: 'The little plates empty and refill like tide pools.' },
    ],
  },
  'c5.cook.ask': {
    lines: [
      { who: 'Emo Byeong-ok', text: 'The chopsticks? Upright, they are incense for the dead. At my table we feed the living.' },
      { who: 'Emo Byeong-ok', text: 'You did not know, so it cost nothing. Now you know. Eat.' },
    ],
    effects: ['set:c5.sticks.why'],
    next: 'c5.cook.second',
  },
  'c5.cook.second': {
    lines: [
      { who: 'Emo Byeong-ok', text: 'Before the spoon, the words. Jal meokkessumnida: I will eat well.' },
      { text: 'After, unprompted: jal meogeossumnida, I ate well. Her nod is a whole paragraph.' },
      { text: 'Sikhye arrives, unasked. "Service," she says. That is all the explanation the extra ever gets.' },
    ],
    effects: ['set:c5.sikhye', 'journal:words.jalmeok', 'journal:dishes.sikhye'],
  },
  'c5.cook.idle': {
    lines: [
      { who: 'Emo Byeong-ok', text: 'Bap meogeosseo? If yes, sit anyway. Broth waits better than people do.' },
    ],
  },

  // ---------------- Mr. Bak, who does not care that you exist ----------------
  'c5.bak.first': {
    lines: [
      { text: 'An ice cart takes the lane at ramming speed. You are, briefly, in the way.' },
      { who: 'Mr. Bak', text: 'Ppalli ppalli! Move, walk, live, whichever, but do it faster!' },
      { text: 'He is gone before your apology lands. He will never ask your name.' },
    ],
    effects: ['set:c5.met.bak'],
  },
  'c5.bak.idle': {
    lines: [{ who: 'Mr. Bak', text: 'Still here? The ice is not.' }],
    choices: [
      { text: '"Which way was I rushing, Mr. Bak?"', goto: 'c5.bak.thread' },
      { text: 'Step out of the lane', goto: 'c5.bak.threadNo' },
    ],
  },
  'c5.bak.thread': {
    lines: [
      { who: 'Mr. Bak', text: 'Direction is for people who slow down! Wrist out, follow the red, ppalli ppalli!' },
    ],
    effects: ['thread:'],
  },
  'c5.bak.threadNo': {
    lines: [{ text: 'You step aside. The cart is already a rumor two stalls down.' }],
  },

  // ---------------- Mr. Gong, ferry and freight ----------------
  'c5.gong.first': {
    lines: [
      { text: 'Under the FERRY AND FREIGHT board a man works the quay on his feet. No window, no desk: a loud stamp, and hands faster than it.' },
      { who: 'Mr. Gong', text: 'Name, destination, purpose. Quickly. The boats respect neither of us.' },
    ],
    effects: ['set:c5.met.gong'],
    choices: [
      { text: 'Show him the address on Joseph’s letter', goto: 'c5.gong.letter', when: { has: ['joseph.letter'] } },
      { text: 'Ask about passage to Kerala', goto: 'c5.gong.ask' },
    ],
  },
  // First time at the window, already vouched for: no form, just the stamp.
  'c5.gong.meet': {
    lines: [
      { text: 'Under the FERRY AND FREIGHT board a man works the quay on his feet. No window, no desk: a loud stamp, and hands faster than it.' },
    ],
    effects: ['set:c5.met.gong'],
    choices: [
      { text: 'Hand him Joseph’s letter', goto: 'c5.gong.berth', when: { has: ['joseph.letter'] } },
      { text: 'Ask for a berth to Kerala', goto: 'c5.gong.berth2' },
    ],
  },
  'c5.gong.letter': {
    lines: [
      { who: 'Mr. Gong', text: 'Joseph? His cousin Thomas runs a freighter to Kochi out of this office. Deliver that with your own hands.' },
      { who: 'Mr. Gong', text: 'Berths on that boat are vouched, not sold. The lane decides, not me. Ppalli ppalli.' },
    ],
  },
  'c5.gong.ask': {
    lines: [
      { who: 'Mr. Gong', text: 'Kochi. The Malabar Star, run by a cousin of a sailor this office trusts. Berths are vouched, not sold.' },
      { who: 'Mr. Gong', text: 'Let the market know you first. Then come back, quickly.' },
    ],
  },
  // No speech about who vouched: the lane told him before you got here. The
  // goodbye happens at the stall at first light, not at this window.
  'c5.gong.berth': {
    lines: [
      { who: 'Mr. Gong', text: 'Thomas sails for Kochi on the morning tide. Joseph’s letter rides in warm hands, not a mailbag.' },
      { text: 'He does not ask who vouched; the lane talks faster than you walk. Stamp. Berth: one. Galley duty: assumed.' },
      { who: 'Mr. Gong', text: 'Your fish is at Sun-hee’s. First light, before the auction eats her.' },
      { text: 'You sleep in a bunk above the ferry office, the cranes clanking until the small hours.' },
    ],
    // The night passes in one door's dark and you wake into the lane at
    // first light (the hour and the auction are staged in ./staging.ts).
    effects: ['set:c5.berth', 'travel:busan,18,12,left'],
  },
  'c5.gong.berth2': {
    lines: [
      { who: 'Mr. Gong', text: 'The Malabar Star, morning tide, Kochi.' },
      { text: 'He does not ask who vouched; the lane talks faster than you walk. Stamp. Berth: one.' },
      { who: 'Mr. Gong', text: 'Your fish is at Sun-hee’s. First light, before the auction eats her.' },
      { text: 'You sleep in a bunk above the ferry office, the cranes clanking until the small hours.' },
    ],
    effects: ['set:c5.berth', 'travel:busan,18,12,left'],
  },
  'c5.gong.wait': {
    lines: [
      { who: 'Mr. Gong', text: 'Stamped is stamped. Your fish is at Sun-hee’s, and the tide does not wait for it.' },
    ],
  },
  'c5.gong.sail': {
    lines: [
      { who: 'Mr. Gong', text: 'The Malabar Star is loading. Board now, or make your bows first. Either way, ppalli ppalli.' },
    ],
    choices: [
      { text: 'Board for Kochi', goto: 'c5.gong.go' },
      { text: 'Not yet. The lane deserves goodbyes.', goto: 'c5.gong.stay' },
    ],
  },
  'c5.gong.go': {
    lines: [
      { text: 'The gangway bounces underfoot. Busan stacks itself up the hill behind you, cranes waving a slow orange goodbye.' },
    ],
    effects: ['travel:kerala'],
  },
  'c5.gong.stay': {
    lines: [{ who: 'Mr. Gong', text: 'Sentiment. Fine. The tide is less flexible than I am.' }],
  },
  'c5.gong.not': {
    lines: [
      { who: 'Mr. Gong', text: 'Berths are vouched, not bought, and the lane has not finished with you. Fish stall, tea house, griddle. Go.' },
    ],
  },

  // ---------------- Hana, over on the day boat ----------------
  'c5.hana.dock': {
    lines: [
      { text: 'A familiar figure by the ferry office, weighing two sacks of dried anchovies like a jeweler.' },
      { who: 'Hana', text: 'You! Of course you. Over on the day boat, my old cadet run.' },
      { who: 'Hana', text: 'Iriko for Obaachan’s dashi. Busan iriko is controversial at home, so we call it mine.' },
    ],
    effects: ['set:c5.met.hana5'],
    next: 'c5.hana.quiz',
  },
  'c5.hana.quiz': {
    lines: [
      { who: 'Hana', text: 'An examination before my boat: did Shionoura stick? You choose the question.' },
    ],
    effects: ['set:c5.hana.quizzed'],
    choices: [
      { text: '"The goldfish uncle acts fierce, but the poi never sinks on a kid."', goto: 'c5.hana.kingyo', when: { has: ['c4.kingyo.done'] } },
      { text: '"I hung a tanzaku. And no, I am not telling you what it said."', goto: 'c5.hana.wish', when: { has: ['wish.written'] } },
      { text: '"I respectfully fail. Grade me on eating instead."', goto: 'c5.hana.fail' },
    ],
  },
  'c5.hana.kingyo': {
    lines: [
      { who: 'Hana', text: 'Rigged mercy! You saw it. He has bankrupted grown men at that stall. Full marks.' },
    ],
  },
  'c5.hana.wish': {
    lines: [
      { who: 'Hana', text: 'Correct, and you passed a test I did not set. The paper is small so the wish stays yours. I will not ask.' },
    ],
  },
  'c5.hana.fail': {
    lines: [
      { who: 'Hana', text: 'Ha! Honest. The model answer was the goldfish uncle and his rigged mercy.' },
      { who: 'Hana', text: 'Graded on appetite instead: pass, with distinction.' },
    ],
  },
  'c5.hana.idle': {
    lines: [
      { who: 'Hana', text: 'The evening boat back is at six, and it will be three minutes early.' },
    ],
  },

  // ---------------- Chasca, in the dried-fish alley ----------------
  'c5.chasca.alley': {
    lines: [
      { who: 'Chasca', text: 'The soup-eater! A whole ocean later. Do not move.' },
      { text: 'She frames the alley: silver fish on strings, steam, you.' },
      { who: 'Chasca', text: 'Say fuzzy pickles!' },
    ],
    effects: ['set:c5.met.chasca', 'set:photo.flash', 'set:photo.c5.alley'],
    choices: [
      { text: 'Ask about the photo from the pier', goto: 'c5.chasca.pier', when: { has: ['photo.c2.pier'] } },
      { text: 'Ask how the album is growing', goto: 'c5.chasca.why' },
    ],
  },
  'c5.chasca.pier': {
    lines: [
      { who: 'Chasca', text: 'You at the pier, the fog like a lid? This one goes beside it, sea to sea.' },
    ],
  },
  'c5.chasca.why': {
    lines: [
      { who: 'Chasca', text: 'The album is turning into a route. I have stopped pretending otherwise.' },
    ],
  },
  'c5.chasca.album': {
    lines: [
      { who: 'Chasca', text: 'No second picture in the same town. The first one is true; the second one starts posing.' },
    ],
  },

  // ---------------- the post window ----------------
  'c5.post.pilar': {
    lines: [
      { text: 'A postal window the size of a biscuit tin. The clerk produces an envelope addressed in furious capitals, underlined twice.' },
    ],
    effects: ['letter:c5.pilar'],
  },
  'c5.post.marisol': {
    lines: [
      { text: 'The clerk checks a pigeonhole and slides out an envelope that smells faintly of salt and lime.' },
    ],
    effects: ['letter:c5.marisol'],
  },
  'c5.mail.fish': {
    lines: [
      { text: 'In the basin by Sun-hee’s elbow, one mackerel is wrapped twice: newspaper, then an envelope with your name on it.' },
      { who: 'Sun-hee', text: 'The post auntie gave it to me, I gave it to the fish. Fish keeps letters better than pockets.' },
    ],
    effects: ['letter:c5.marisol'],
  },
  'c5.post.idle': {
    lines: [
      { text: 'MULMANG-GOL POST. Clerk asleep with great dignity. No more mail today.' },
    ],
  },

  // ---------------- examines, market ----------------
  'c5.ex.lane': {
    lines: [
      { text: 'Paving stones dark with hose water and fish scales. The ajummas wash the lane before the town wakes.' },
    ],
  },
  'c5.ex.awning': {
    lines: [
      { text: 'A patched stall awning. Under it the catch is arranged like an argument you will lose.' },
    ],
  },
  'c5.ex.hongawning': {
    lines: [
      { text: 'The red awning, lit since four. The morning is run from here.' },
    ],
  },
  // Once you have received the deom, the stall visibly keeps the habit.
  'c5.ex.hongawning2': {
    lines: [
      { text: 'At the scale’s elbow one small fish sits already wrapped: somebody’s deom, riding ahead of its buyer.' },
    ],
  },
  'c5.ex.barrow': {
    lines: [
      { text: 'A barrow tipped on its legs mid-errand. The lane keeps its middle clear for these.' },
    ],
  },
  'c5.ex.rack': {
    lines: [
      { text: 'Drying fish, silver going gold in rows. The smell is absolute; your coat has decided to keep it.' },
    ],
  },
  'c5.ex.basin': {
    lines: [
      { text: 'A red basin of seawater, fish nosing the rim. One basin, one knife, one formidable woman.' },
    ],
  },
  'c5.egg.scale': {
    lines: [
      { text: 'A bright scale comes away on your thumb. By market custom you press it onto the crate by the sleeping cat: tax, paid in silver.' },
    ],
    effects: ['set:egg.c5.scale'],
  },
  'c5.egg.receipt': {
    lines: [
      { text: 'The scale is gone. The cat gazes magnificently elsewhere, which is how this office issues receipts.' },
    ],
    effects: ['set:egg.c5.scale.paid'],
  },
  'c5.egg.echo': {
    lines: [
      { text: 'Held up, the print fits the alley exactly. Fifty years, and the wind still hangs the same laundry.' },
    ],
    effects: ['set:egg.c5.echo'],
  },
  'c5.ex.vent': {
    lines: [{ text: 'A grate breathing steam up from some kitchen below. The lane wears it like a scarf.' }],
  },
  'c5.ex.eomuk1': {
    lines: [
      { text: 'Eomuk skewers in a kettle of broth, paper cups on the honor system.' },
      { text: 'You sip. Warmth goes down like a lit hallway. Free broth is a philosophy here.' },
    ],
    effects: ['set:c5.eomuk', 'journal:dishes.eomuk'],
  },
  'c5.ex.eomuk2': {
    lines: [{ text: 'The broth kettle steams on. You are developing a taste for standing soup.' }],
  },
  'c5.ex.griddle': {
    lines: [
      { text: 'The griddle idles between rushes. Three dents mark thirty years of the same flip.' },
    ],
  },
  // After your batch, the iron shows it: the game leaves a trace on the prop.
  'c5.ex.griddle2': {
    lines: [
      { text: 'The iron is a shade darker where your batch went down. One of the three dents knows your wrist now.' },
    ],
  },
  'c5.ex.hill': {
    lines: [
      { text: 'Pastel houses stacked up the hill, each roof somebody’s floor. Refugees built them; their grandchildren painted them.' },
    ],
  },
  'c5.ex.crane': {
    lines: [{ text: 'The cranes swing boxes ashore all night. By dawn the ship rides higher, unburdened.' }],
  },
  'c5.ex.teahouse': {
    lines: [
      { text: 'A wooden tea house above the noise. The door stands open the width of an invitation.' },
    ],
  },
  'c5.ex.ferrysign': {
    lines: [
      { text: 'FERRY AND FREIGHT: SHIMONOSEKI, KOCHI, PLACES THE STAMP CAN REACH. Below, smaller: BERTHS VOUCHED, NOT SOLD.' },
    ],
  },
  'c5.ex.kettle': {
    lines: [
      { text: 'The kettle mutters on the brazier. Cho says it is the only thing in the room allowed to hurry.' },
    ],
  },
  'c5.ex.lamp': {
    lines: [
      { text: 'A hanji paper lamp. The light comes through the way morning comes through fog.' },
    ],
  },
  'c5.ex.ondol': {
    lines: [
      { text: 'The floor is warm underfoot. The fire lives under the room, and the house sits in its lap.' },
    ],
  },
  'c5.ex.bench': {
    lines: [{ text: 'A bench polished by decades of aunties resting exactly here. It is the true town hall.' }],
  },
  'c5.ex.farol': {
    lines: [
      { text: 'A harbor lamp, lit at dusk for the boats and left burning until the auction calls the dawn.' },
    ],
  },
  'c5.ex.crate': {
    lines: [
      { text: 'Fish crates packed with ice. Numbers were chanted over these at five, while you slept.' },
    ],
  },
  // The century of the crossing lives here now, where the boat itself is the
  // thing in front of you, instead of in a stranger's speech on arrival.
  'c5.ex.pier': {
    lines: [
      { text: 'The overnight ferry dwarfs the quay, gently. It has made this crossing for most of a century.' },
    ],
  },
  'c5.ex.sea': {
    lines: [
      { text: 'Harbor water, grey-green, an oil-sheen rainbow at the pilings. Gulls work it end to end.' },
    ],
  },
  'c5.ex.gukbap': {
    lines: [
      { text: 'One pot going since before dawn. The menu is the smell.' },
    ],
  },
  'c5.ex.teatable': {
    lines: [
      { text: 'A knee-high table, older than the room. The floor is the chair here.' },
    ],
  },
  'c5.ex.stool': {
    lines: [
      { text: 'A low stool, tea-colored from forty years of hands.' },
    ],
  },

  // ---------------- examines, the clutter the lane is made of ----------------
  'c5.ex.basinstack': {
    lines: [
      { text: 'Red basins stacked a head higher than the woman who owns them. The count has never once been wrong.' },
    ],
  },
  'c5.ex.squidline': {
    lines: [
      { text: 'Dried squid pinned to the line like laundry, arms down, very flat, very surprised.' },
    ],
  },
  'c5.ex.onggi1': {
    lines: [
      { text: 'Brown onggi jars, each a different grandmother’s. Mixing them up has started feuds.' },
    ],
    effects: ['set:c5.onggi.looked'],
  },
  'c5.ex.onggi2': {
    lines: [
      { text: 'You lift a lid one polite centimeter. Kimchi, months deep into its education. Lid back, exactly so.' },
    ],
  },
  'c5.ex.chilimat': {
    lines: [
      { text: 'Chilies drying on a mat: a whole winter of kimchi, sunbathing.' },
    ],
  },
  'c5.ex.foambox': {
    lines: [
      { text: 'Styrofoam boxes markered with a fish, a weight, and an auntie who will notice if either is wrong.' },
    ],
  },
  'c5.ex.foambox2': {
    lines: [
      { text: 'One stack is markered KOCHI and taped apart. The morning tide is already being packed for.' },
    ],
  },
  'c5.ex.parasol': {
    lines: [
      { text: 'A parasol faded to weak tea. Under it, one stool: the throne of whoever sat down first.' },
    ],
  },
  'c5.ex.scooter': {
    lines: [
      { text: 'A scooter under a tower of boxes three times its height. The driver calls the load light.' },
    ],
  },
  'c5.ex.lotusline': {
    lines: [
      { text: 'Lotus lanterns left up from the last festival, or early for the next. Hope keeps well.' },
    ],
  },
  'c5.ex.magpie1': {
    lines: [
      { text: 'A magpie on the wire, black, white, and certain. Its chatter means a welcome guest is on the way.' },
    ],
  },
  'c5.ex.magpie2': {
    lines: [
      { text: 'The magpie chatters twice. Good news, says the old belief; the morning tide, says the ferry office.' },
    ],
  },
  'c5.ex.pricewall': {
    lines: [
      { text: 'Price signs over price signs. Underneath, mackerel costs what it used to.' },
    ],
  },
  'c5.ex.hosecoil': {
    lines: [{ text: 'A green hose by the drain, still dripping. It washed the whole lane before you woke.' }],
  },
  'c5.ex.bootfence': {
    lines: [
      { text: 'Rubber boots drying on the fence: small, small, large, patched, and one retired with honors.' },
    ],
  },
  'c5.ex.steamerstack': {
    lines: [
      { text: 'Wooden steamers, faintly breathing sweet rice. The sign says closed; the smell says any minute now.' },
    ],
  },
  'c5.ex.handrail': {
    lines: [
      { text: 'A stool parked exactly halfway up the hill steps. It is a signed confession: the hill won.' },
    ],
  },
  'c5.ex.cat1': {
    lines: [
      { text: 'A cat asleep on a styrofoam lid beside a ton of fish. It has solved life.' },
    ],
    effects: ['set:c5.cat.seen'],
  },
  'c5.ex.cat2': {
    lines: [
      { text: 'One eye opens to a slit, files you under harmless, and closes. You have been processed.' },
    ],
  },
  // The dressing moves the cat to the stall once the extra fish is a habit.
  'c5.ex.cat.stall': {
    lines: [
      { text: 'The cat has moved offices to Sun-hee’s ice. Where extra fish happen, more can be arranged.' },
    ],
  },
  'c5.ex.gullpost': {
    lines: [
      { text: 'The rope holds the ferry, the bollard holds the rope, the gull holds the bollard.' },
    ],
  },
  'c5.ex.shoerow': {
    lines: [
      { text: 'Shoes at the step, toes pointed out the door. Past this line, the warm floor belongs to socks.' },
    ],
  },
  'c5.ex.steamerstack.tea': {
    lines: [
      { text: 'Rice cakes on the days Cho decides there are rice cakes.' },
    ],
  },
  'c5.ex.onggi.tea': {
    lines: [
      { text: 'One onggi under a river stone: last spring’s tea leaves, rationed.' },
    ],
  },
  'c5.ex.cat.tea': {
    lines: [
      { text: 'The tea house cat, flat on the floor exactly over the briquettes.' },
    ],
  },
  'c5.ex.goboard': {
    lines: [
      { text: 'A baduk board mid-game. Black is losing politely; both players intend to finish some other decade.' },
    ],
  },
  'c5.ex.yeontan': {
    lines: [
      { text: 'Yeontan briquettes, grey as old moons. Every warm thing here is in their debt.' },
    ],
  },
  'c5.ex.tuft': {
    lines: [
      { text: 'Weeds in the corners. The hill sends green down to check on everyone.' },
    ],
  },
  'c5.ex.wallhanji': {
    lines: [
      { text: 'Hanji over lath, patched in a newer white. It will match in about ten years.' },
    ],
  },
};

/** Examine arms; shared props keep their coastal words at home via map tags. */
export const BUSAN_EXAMINES: Record<string, ExamineArm[]> = {
  blocked: [{ map: 'busan', node: 'c5.ex.wall' }, { map: 'teahouse', node: 'c5.ex.wall' }],
  // Cho's wall is papered hanji, not Andean adobe: skinned in
  // `art/sets/busan.ts`, worded here.
  wallInt: [{ map: 'teahouse', node: 'c5.ex.wallhanji' }],
  lanepave: [{ node: 'c5.ex.lane' }],
  awning: [{ node: 'c5.ex.awning' }],
  hongawning: [
    { when: { has: ['c5.deom'] }, node: 'c5.ex.hongawning2' },
    { node: 'c5.ex.hongawning' },
  ],
  barrow: [{ node: 'c5.ex.barrow' }],
  fishrack: [{ node: 'c5.ex.rack' }],
  basin: [
    // Marisol's letter came to the fish, not the window: Sun-hee kept it dry.
    // Handed over on the second visit (she says where it is), not the first.
    { map: 'busan', when: { has: ['c5.sunhee2'], not: ['letter.read.c5.marisol'] }, node: 'c5.mail.fish', cue: true },
    // Once the market cat has processed you, a basin offers the customary
    // tribute; the cat issues its receipt on the next visit.
    { when: { has: ['c5.cat.seen'], not: ['egg.c5.scale'] }, node: 'c5.egg.scale' },
    { node: 'c5.ex.basin' },
  ],
  steamvent: [{ node: 'c5.ex.vent' }],
  eomukcart: [
    { when: { not: ['c5.eomuk'] }, node: 'c5.ex.eomuk1' },
    { node: 'c5.ex.eomuk2' },
  ],
  hotteokcart: [
    { when: { has: ['c5.hotteok.done'] }, node: 'c5.ex.griddle2' },
    { node: 'c5.ex.griddle' },
  ],
  hillhouses: [{ node: 'c5.ex.hill' }],
  crane: [{ node: 'c5.ex.crane' }],
  teahouse: [{ node: 'c5.ex.teahouse' }],
  ferrysign: [{ node: 'c5.ex.ferrysign' }],
  postwindow: [
    // Pilar writes only to someone who has met her at the bridge.
    { when: { has: ['met.pilar'], not: ['letter.read.c5.pilar'] }, node: 'c5.post.pilar' },
    { when: { not: ['letter.read.c5.marisol'] }, node: 'c5.post.marisol' },
    { node: 'c5.post.idle' },
  ],
  kettle: [{ node: 'c5.ex.kettle' }],
  hanjilamp: [{ node: 'c5.ex.lamp' }],
  floorOndol: [{ node: 'c5.ex.ondol' }],
  bench: [{ map: 'busan', node: 'c5.ex.bench' }],
  farol: [{ map: 'busan', node: 'c5.ex.farol' }],
  crate: [{ map: 'busan', node: 'c5.ex.crate' }],
  pierdeck: [{ map: 'busan', node: 'c5.ex.pier' }],
  sea: [{ map: 'busan', node: 'c5.ex.sea' }],
  stall: [{ map: 'busan', node: 'c5.ex.gukbap' }],
  table: [{ map: 'teahouse', node: 'c5.ex.teatable' }],
  stool: [{ map: 'teahouse', node: 'c5.ex.stool' }],
  tuft: [{ map: 'busan', node: 'c5.ex.tuft' }],
  basinstack: [{ node: 'c5.ex.basinstack' }],
  squidline: [
    // The dried-fish alley, photographed: hold the print against fifty years.
    { when: { has: ['photo.c5.alley'], not: ['egg.c5.echo'] }, node: 'c5.egg.echo' },
    { node: 'c5.ex.squidline' },
  ],
  onggi: [
    { map: 'teahouse', node: 'c5.ex.onggi.tea' },
    { when: { not: ['c5.onggi.looked'] }, node: 'c5.ex.onggi1' },
    { node: 'c5.ex.onggi2' },
  ],
  chilimat: [{ node: 'c5.ex.chilimat' }],
  foambox: [
    { when: { has: ['c5.berth'] }, node: 'c5.ex.foambox2' },
    { node: 'c5.ex.foambox' },
  ],
  parasol: [{ node: 'c5.ex.parasol' }],
  scooter: [{ node: 'c5.ex.scooter' }],
  lotusline: [{ node: 'c5.ex.lotusline' }],
  magpie: [
    { when: { has: ['c5.berth'] }, node: 'c5.ex.magpie2' },
    { node: 'c5.ex.magpie1' },
  ],
  pricewall: [{ node: 'c5.ex.pricewall' }],
  hosecoil: [{ node: 'c5.ex.hosecoil' }],
  bootfence: [{ node: 'c5.ex.bootfence' }],
  steamerstack: [
    { map: 'teahouse', node: 'c5.ex.steamerstack.tea' },
    { node: 'c5.ex.steamerstack' },
  ],
  handrail: [{ node: 'c5.ex.handrail' }],
  marketcat: [
    { map: 'teahouse', node: 'c5.ex.cat.tea' },
    { when: { has: ['egg.c5.scale'], not: ['egg.c5.scale.paid'] }, node: 'c5.egg.receipt' },
    { when: { has: ['c5.deom'] }, node: 'c5.ex.cat.stall' },
    { when: { not: ['c5.cat.seen'] }, node: 'c5.ex.cat1' },
    { node: 'c5.ex.cat2' },
  ],
  gullpost: [{ node: 'c5.ex.gullpost' }],
  shoerow: [{ node: 'c5.ex.shoerow' }],
  goboard: [{ node: 'c5.ex.goboard' }],
  yeontan: [{ node: 'c5.ex.yeontan' }],
};

/** Event-triggered nodes, listed with gating so tests can prove them reachable. */
export const BUSAN_EVENTS: EventNode[] = [
  { node: 'c5.arrive' },
  { when: { has: ['c5.hotteok.start'] }, node: 'c5.hotteok.flipped' },
];

/** Mail waiting at the tiny post window. */
export const BUSAN_LETTERS: LetterDef[] = [
  {
    id: 'c5.pilar',
    from: 'Pilar, Museum of the Sea (Gift Shop Division)',
    when: { has: ['c2.gift.sent'] },
    body: [
      'Dear co-owner. Museum attendance is steady. Admission remains one fact, but facts about Korea will be accepted at a favorable exchange rate.',
      'The sea thing you mailed has been promoted to Exhibit A. Visitors ask if it is real. I charge a second fact for the answer.',
      'NEW: the museum has a GIFT SHOP. Inventory: rocks. Customers say they recognize them from my first enterprise. Correct. Provenance doubles the price.',
      'Send nothing this time. The shelf is full. This is not sentiment, it is inventory management.',
    ],
  },
  {
    id: 'c5.pilar',
    from: 'Pilar, Museum of the Sea',
    body: [
      'Dear traveler. The museum thrives. The gift shop opened Tuesday. It sells rocks.',
      'Some customers claim they saw these rocks in an earlier scheme of mine. Correct. The rocks have experience now, and experienced rocks cost more.',
      'The dog has opinions about the gift shop. As he pays in neither facts nor money, they are noted and ignored.',
    ],
  },
  {
    // She got your postcard, and answers the line you wrote.
    id: 'c5.marisol',
    from: 'Marisol, the stall on the malecón',
    when: { has: ['c2.casero', 'c4.reply.scale'] },
    body: [
      'To my regular. Your postcard came. "A scale as honest as yours," you wrote. I read it to the pelican twice.',
      'Tell the Korea aunties their scales will be inspected when I visit, which is never, so they are safe.',
      'Learn their word for the yapa and bring it home to me, pe.',
    ],
  },
  {
    id: 'c5.marisol',
    from: 'Marisol, the stall on the malecón',
    when: { has: ['c2.casero', 'c4.reply.yapa'] },
    body: [
      'To my regular. Your postcard came. "Keep my yapa warm," it says. It is warm. It is also getting bigger, pe.',
      'The bonito came back the week you left. Typical. Your fish waits for no one, but your stall remembers you.',
      'They tell me the markets there are run by the aunties. Learn their word for the yapa and bring it home to me.',
    ],
  },
  {
    id: 'c5.marisol',
    from: 'Marisol, the stall on the malecón',
    when: { has: ['c2.casero'] },
    body: [
      'To my regular. The harbor office swears this will find you in Korea, which I only half believe, so I keep it short in case the ocean reads it.',
      'The bonito came back the week you left. Typical. Your fish waits for no one, but your stall remembers you.',
      'They tell me the markets there are run by the aunties. Of course they are, pe. Learn their word for the yapa and bring it home to me.',
    ],
  },
  {
    id: 'c5.marisol',
    from: 'Marisol, fishmonger of La Caleta',
    body: [
      'You bought fish from me once, maybe twice. Not enough for the yapa, but enough for a letter, it seems.',
      'The stall stands, the sea provides, the pelican is still a criminal. Come back someday and make a habit of us.',
    ],
  },
];
