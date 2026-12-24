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
 * 14,12. The three sit east of her along row 11 and one row up, never
 * directly above or below anyone, clear of the graves (14,10 and 17,11).
 */

const TOLD: Cond = { has: ['c9.candle.set'], not: ['c9.vigil.done'] };

export const STAGING: Staging = {
  blocking: [
    { id: 'chela', when: TOLD, map: 'camposanto', at: [14, 11], dir: 'left', sit: true, busy: false },
    { id: 'elias', when: TOLD, map: 'camposanto', at: [15, 11], dir: 'left', sit: true, busy: false },
    { id: 'meliton', when: TOLD, map: 'camposanto', at: [16, 10], dir: 'left', sit: true, busy: false },
  ],
  // You sit with Refugio for the stories, on her west side (Chuy keeps the
  // east, with his little planets), and stay sitting to the low candles.
  seats: [{ nodes: ['c9.vigil.stories', 'c9.vigil.kites', 'c9.vigil3'], map: 'camposanto', at: [10, 11], dir: 'right' }],
};
