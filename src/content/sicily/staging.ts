import type { Cond } from '../schema';
import type { Staging } from '../staging';

/**
 * Sicily's send-off, staged. "Half the town has come down the mole to see
 * you off properly", and Concetta, Alfio, Turi and Don Saro all have lines in
 * it, so they have to be standing on the mole when it is said, and a ship
 * has to be there to be seen off by.
 *
 * The town knows you are leaving before Patanè does: from the end of
 * Concetta's passeggiata (the last thing the ledger waits for) the ship is
 * alongside the mole and the town drifts down to it, "pretending to be
 * passing", so a player walking out to sign finds them already there.
 * They stay through the horn and the gangway, and are still there, arguing,
 * as the ship pulls out.
 *
 * The mole is two rows wide (19 and 20) with a widened end at x 40-42; the
 * row a walker needs stays passable round everyone, and nobody stands
 * within a cell of anybody else (nor of the player's place at Patanè's
 * table, 41,19), so no sprite is drawn over another.
 */

/** The ledger's last condition met: the walk is done, the town is ready. */
const READY = ['c8.pranzo', 'c8.scopa.won', 'c8.pisci.won', 'c8.walk.done'];
const SEEING_OFF: Cond = { has: READY, not: ['c9.arrived'] };
/**
 * Concetta's passeggiata: "The town comes out with you, dressed nicer than
 * the errand requires." From the first step of it the evening comes down
 * to the passeggiata hour and the town is out in the piazza round her.
 */
const WALKING: Cond = { has: ['c8.walking'], not: ['c8.walk.done'] };

/**
 * The Sunday pranzo: "The table has grown two leaves and a church bench.
 * Cousins appear like weather." From the invitation on, the long table
 * stands laid in the piazza (row 12, x 18 to 22) with Concetta at its head
 * waiting for Sunday; when you sit down to it the cast comes out of the
 * lanes and takes the benches either side, so every course is said to a
 * full table. You sit at her right hand. After it, the table goes.
 */
const SUNDAY: Cond = { has: ['c8.pranzo.invite'], not: ['c8.pranzo', 'c8.walking'] };
// Never during the passeggiata, which comes after Sunday and uses the same piazza.
const AT_TABLE: Cond = { has: ['c8.pranzo.table'], not: ['c8.pranzo', 'c8.walking'] };
const TABLE_CELLS: [number, number][] = [18, 19, 20, 21, 22].map((x) => [x, 12]);
export const PRANZO_DRESSINGS = [
  {
    map: 'sicily',
    when: SUNDAY,
    // One table, five cells long (the tavolata art, pinned end, leaves, end).
    cells: TABLE_CELLS.map(([x, y]): [number, number, { t: string; solid: boolean; tall: boolean }] => [x, y, { t: 'tavolata', solid: true, tall: true }]),
  },
  // Cleared again once Sunday is eaten (a dressing never undoes itself).
  { map: 'sicily', when: { has: ['c8.pranzo'] } as Cond, cells: TABLE_CELLS.map(([x, y]): [number, number, null] => [x, y, null]) },
];

/** The ship alongside, its anchor cell (the sprite stands three rows tall above it, below the mole). */
// One row clear of the mole's stone face (row 21), so the hull lies alongside it.
export const SHIP_AT: [number, number] = [37, 24];

/** Where the player stands to sign out: west of Patanè's table. */
export const SIGNING_SPOT: [number, number] = [41, 19];

export const STAGING: Staging = {
  // "The ship noses past two black stone towers in the sea": the steamer
  // that brought you lies off the mole's end while the arrival is read,
  // then goes on east, above the words. (Clear of the barca at 38,22; the send-off's
  // own ship, which comes later and lies at SHIP_AT.)
  vessels: [{ kind: 'boatFerry', map: 'sicily', at: [35, 24], away: 'right', when: { not: ['c8.arrived'] }, node: 'c8.arrive' }],
  hours: [
    // The passeggiata hour (the bar lamp comes on first), and the send-off
    // kept in it: the town walks down to the mole in its evening clothes.
    { when: WALKING, on: ['sicily', 'circolo'], min: 0.585, max: 0.6 },
    { when: SEEING_OFF, on: ['sicily', 'circolo'], min: 0.585, max: 0.62 },
  ],
  // At her right hand, the guest's place, for every course: the first
  // bench on the near side, a step from wherever you greeted her.
  seats: [
    {
      nodes: ['c8.concetta.pranzo', 'c8.pranzo.antipasti', 'c8.pranzo.primo', 'c8.pranzo.listen', 'c8.pranzo.band', 'c8.pranzo.refuse', 'c8.pranzo.eat2', 'c8.pranzo.push', 'c8.pranzo.end'],
      map: 'sicily',
      at: [18, 13],
      dir: 'up',
    },
  ],
  blocking: [
    // Sunday's table: Concetta at its head from the invitation on, the
    // others out of the lanes once you sit, benches either side.
    { id: 'concetta', when: SUNDAY, map: 'sicily', at: [17, 12], dir: 'right', sit: true, busy: false },
    { id: 'nino', when: AT_TABLE, map: 'sicily', at: [18, 11], dir: 'down', sit: true, busy: false },
    { id: 'alfio', when: AT_TABLE, map: 'sicily', at: [20, 11], dir: 'down', sit: true, busy: false },
    { id: 'rosaria', when: AT_TABLE, map: 'sicily', at: [22, 11], dir: 'down', sit: true, busy: false },
    { id: 'turi', when: AT_TABLE, map: 'sicily', at: [22, 13], dir: 'up', sit: true, busy: false },
    { id: 'donsaro', when: AT_TABLE, map: 'sicily', at: [20, 13], dir: 'up', sit: true, busy: false },
    // Out in the piazza for the walk, between Concetta's door and the chair
    // she takes at golden hour, so they are round her wherever she is.
    // A row up from the house front, which at 24,13 was drawn across him.
    { id: 'donsaro', when: WALKING, map: 'sicily', at: [24, 12], dir: 'left' },
    { id: 'alfio', when: WALKING, map: 'sicily', at: [16, 12], dir: 'right' },
    { id: 'turi', when: WALKING, map: 'sicily', at: [24, 10], dir: 'left' },
    { id: 'rosaria', when: WALKING, map: 'sicily', at: [19, 11], dir: 'up' },
    { id: 'nino', when: WALKING, map: 'sicily', at: [22, 12], dir: 'up' },
    // Then down the mole to see you off.
    // Nearest the gangway, with the parcel.
    { id: 'concetta', when: SEEING_OFF, map: 'sicily', at: [40, 21], dir: 'up' },
    // Along the parapet row, with Nino and his bag (38,19), so the quay row
    // stays a clear walk out to Patanè and the gangway. Strung across both
    // rows, the crowd had the player weaving round them.
    { id: 'alfio', when: SEEING_OFF, map: 'sicily', at: [36, 19], dir: 'right' },
    { id: 'turi', when: SEEING_OFF, map: 'sicily', at: [34, 19], dir: 'right' },
    // Trying to bless it from the root of the mole, unheard.
    { id: 'donsaro', when: SEEING_OFF, map: 'sicily', at: [32, 19], dir: 'right' },
    { id: 'rosaria', when: SEEING_OFF, map: 'sicily', at: [30, 21], dir: 'right' },
  ],
};

/** The ship, alongside, from the town's readiness on (a dressing in index.ts). */
export const SHIP_DRESSING = {
  map: 'sicily',
  when: { has: READY } as Cond,
  cells: [
    // The rowing boat that was moored here makes room for her.
    [38, 22, null],
    [SHIP_AT[0], SHIP_AT[1], { t: 'nave', solid: true, tall: true }],
  ] as [number, number, { t: string; solid?: boolean; tall?: boolean } | null][],
};
