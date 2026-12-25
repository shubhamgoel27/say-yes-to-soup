import type { Cond } from '../schema';
import type { Staging } from '../staging';

/**
 * The vigil, done rather than told. Refugio lights a second candle from hers
 * and puts it in your hands; you carry it (a small light that walks with
 * you) to the south wall and set it down yourself, at the place kept beside
 * hers (VIGIL_SPOT, a dressing in index.ts). Then three of the people who
 * fed you come down the rows and sit by the two lights, and each tells a
 * different Nani, while you sit with Refugio to hear it.
 *
 * Cells: the wall's foot is row 12; Refugio keeps 11,11 and her candle
 * 14,12, yours beside it at 13,12. "Come down the rows with a blanket
 * between them and sit by the two lights": the blanket is a petate along
 * row 11 (VIGIL_PETATE, a dressing in index.ts), and the three sit on it in
 * a row behind the two lights, facing you and Refugio, clear of the graves
 * (14,10 and 17,11). Side by side on one row, nobody is drawn over anybody.
 */

const TOLD: Cond = { has: ['c9.candle.set'], not: ['c9.vigil.done'] };

/** The blanket they bring: row 11, from your place beside Refugio to Elías's. */
export const VIGIL_PETATE: [number, number][] = [10, 11, 12, 13, 14, 15].map((x) => [x, 11]);

export const STAGING: Staging = {
  blocking: [
    { id: 'chela', when: TOLD, map: 'camposanto', at: [13, 11], dir: 'left', sit: true, busy: false },
    { id: 'meliton', when: TOLD, map: 'camposanto', at: [14, 11], dir: 'left', sit: true, busy: false },
    { id: 'elias', when: TOLD, map: 'camposanto', at: [15, 11], dir: 'left', sit: true, busy: false },
  ],
  // You sit with Refugio for the stories, on her west side (Chuy keeps the
  // east, with his little planets), and stay sitting to the low candles.
  // The words go to the top of the frame: the two lights are at its foot.
  seats: [{ nodes: ['c9.vigil.stories', 'c9.vigil.kites', 'c9.vigil3'], map: 'camposanto', at: [10, 11], dir: 'right', wordsUp: true }],
};
