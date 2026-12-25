import type { Staging } from '../staging';

/**
 * Fukoni's stage directions. Mzee Rashid's "Sit down on the baraza" is the
 * chapter's thesis as a verb, so the sitting is done, not narrated: while
 * the words of it are on screen you sit on the bench's free end beside him,
 * and get up when they close. The later sittings (the kahawa, her season on
 * that end, his tide) are sat too: standing on the bench to hear them read
 * as standing (back-half r2).
 */

/** The guest's end of Rashid's baraza, the cat on his other side. */
export const BARAZA_GUEST: [number, number] = [16, 10];

export const STAGING: Staging = {
  seats: [
    {
      nodes: [
        'c7.rashid.sat',
        'c7.rashid.sat.rise',
        'c7.rashid.sat.stay',
        'c7.rashid.sat.end',
        'c7.rashid.coffee',
        'c7.rashid.her',
        'c7.rashid.her.quiet',
        'c7.rashid.her.meant',
        'c7.rashid.her2',
        'c7.rashid.idle',
      ],
      map: 'zanzibar',
      at: BARAZA_GUEST,
      dir: 'down',
    },
  ],
};
