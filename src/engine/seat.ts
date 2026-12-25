import type { Dir } from './input';
import { TILE } from './config';

/**
 * Sitting on a seat you face. The traveler sits from the cell beside it, the
 * way every villager perches (engine/perch.ts), but drawn there, beside the
 * bench, a seated body reads as somebody standing in the grass (feel r2,
 * first-hour r2). So the sitter is drawn onto the seat: a render-only nudge
 * toward it (Actor.nudge never moves the cell or the collision), and turned
 * to face the picture, the way a body sits down on a bench with its back to
 * the wall. A seat below is already faced; a walkable seat (a stool you could
 * stand on) takes the whole step.
 */
export function seatOnto(from: [number, number], at: [number, number], walkable: boolean): { nudge: [number, number]; face: Dir } {
  const dx = Math.sign(at[0] - from[0]);
  const dy = Math.sign(at[1] - from[1]);
  // A seat below is sat on from its top edge, so the body goes further down
  // onto it than up or across onto one beside.
  const reach = walkable ? TILE : dy > 0 ? SEAT_REACH + 4 : SEAT_REACH;
  return { nudge: [dx * reach, dy * reach], face: 'down' };
}

/** How far onto a solid seat the sitter is drawn, in logical pixels: over its near half. */
export const SEAT_REACH = 9;
