/**
 * What a browser run needs to know about the machine it is on.
 *
 * The scripts were written on a Mac with a GPU. On a Linux box with no GPU the
 * page draws through SwiftShader at a few frames a second, and the game loop
 * never steps more than 1/20 s a frame (src/engine/loop.ts), so the game's own
 * clock falls behind the wall. Every wait that stands for game time is scaled
 * by how far behind it runs; what each script asserts stays the same.
 *
 *   E2E_SLOW=3     force the factor (1 on a fast machine; measured otherwise)
 *   E2E_BOOT_MS    how long a page may take to boot (default 60000)
 */

/** The Mac's Metal flags mean nothing elsewhere; Chromium's defaults are best there. */
export const launchArgs =
  process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [];

export const BOOT_MS = Number(process.env.E2E_BOOT_MS ?? 60000);

/** The loop's own cap on one frame's step, in seconds. */
const MAX_DT = 1 / 20;

/** Frames the page draws in a second, counted over `ms`. */
export const fps = (page, ms = 2000) =>
  page.evaluate(
    (span) =>
      new Promise((res) => {
        let n = 0;
        const t0 = performance.now();
        const f = () => {
          n++;
          if (performance.now() - t0 < span) requestAnimationFrame(f);
          else res((n * 1000) / (performance.now() - t0));
        };
        requestAnimationFrame(f);
      }),
    ms,
  );

/** How many wall seconds one second of game time takes here (1 or more). */
export async function slowness(page) {
  if (process.env.E2E_SLOW) return Math.max(1, Number(process.env.E2E_SLOW));
  const f = await fps(page);
  return Math.max(1, 1 / (MAX_DT * f));
}

/** Resolves once the game has drawn two more frames, so a key just pressed has been read. */
export const settle = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
