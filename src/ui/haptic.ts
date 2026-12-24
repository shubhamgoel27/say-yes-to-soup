/**
 * A tiny buzz for the small joys, on phones that can (Android; iOS Safari
 * has no vibrate and simply never buzzes). The buzz rides on the sounds the
 * game already makes for those joys, so every dig, every page that fills
 * and every finished game is felt in the hand exactly when it is heard, and
 * no panel has to remember to call it:
 *
 * - a dig (a named potato, a watia clod that holds, a papa out of the heap)
 *   and a page that fills: one short tick;
 * - a minigame's finish: two soft taps.
 *
 * Settings has a "Gentle buzz" row (pause.ts, body.buzz-off), and Reduce
 * motion quiets it too. It ignores mute on purpose: the hand is not the ear.
 */

export type BuzzKind = 'tick' | 'joy';

const PATTERN: Record<BuzzKind, number | number[]> = { tick: 8, joy: [10, 40, 10] };

/** Whether this browser can buzz at all; Settings only offers the row if so. */
export function canBuzz(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** Whether a buzz would happen right now: able, allowed, not calmed. Pure on its inputs. */
export function buzzAllowed(able: boolean, classes: { contains(c: string): boolean } | null): boolean {
  return able && !!classes && !classes.contains('buzz-off') && !classes.contains('reduce-motion');
}

export function buzz(kind: BuzzKind): void {
  if (!buzzAllowed(canBuzz(), typeof document !== 'undefined' ? document.body?.classList ?? null : null)) return;
  try {
    navigator.vibrate(PATTERN[kind]);
  } catch {
    // No activation yet, or a browser that refuses: a buzz is never worth an error.
  }
}

/** The sounds that carry a buzz, and which. */
export const BUZZ_ON = { dig: 'tick', chime: 'tick', weaveDone: 'joy' } as const satisfies Record<string, BuzzKind>;

/**
 * Wrap the audio bus's joy sounds so each also buzzes. Called once at boot
 * with the game's one bus. The sound itself is untouched, mute and all.
 */
export function attachHaptics(audio: object): void {
  const bus = audio as Record<string, unknown>;
  for (const [name, kind] of Object.entries(BUZZ_ON)) {
    const play = bus[name];
    if (typeof play !== 'function') continue;
    bus[name] = (...args: unknown[]) => {
      buzz(kind);
      return (play as (...a: unknown[]) => unknown).apply(audio, args);
    };
  }
}
