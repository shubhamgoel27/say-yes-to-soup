/**
 * Handing a keepsake to the player as a picture: a canvas drawn on the page
 * and saved straight from it. Nothing is uploaded and nothing is fetched;
 * the browser writes the file the same way the shelf hands out a packed
 * journal.
 */

/** A filename-safe form of the flyleaf name ("Mira José" -> "mira-jose"). */
export function fileSlug(name: string | null | undefined): string {
  const s = (name ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return s || 'traveler';
}

/** Save a canvas as a PNG download. False where the browser refuses. */
export function saveCanvas(cv: HTMLCanvasElement, filename: string): boolean {
  try {
    const a = document.createElement('a');
    a.download = filename;
    a.href = cv.toDataURL('image/png');
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}

/** Where the game is played, on every picture that leaves it. */
export const PLAY_LINE = 'Say Yes to Soup · shubham.gg/say-yes-to-soup';

/**
 * The quiet line along a picture's foot that tells a stranger where it came
 * from and where to play. `dark` is for pictures on cloth; paper gets ink.
 */
export function paintFooter(g: CanvasRenderingContext2D, w: number, h: number, dark = true) {
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = `500 ${Math.round(w / 40)}px Caveat, "Segoe Script", cursive`;
  g.fillStyle = dark ? 'rgba(232,220,196,0.62)' : 'rgba(106,76,46,0.7)';
  g.fillText(PLAY_LINE, w / 2, h - Math.round(h / 34));
  g.restore();
}

/** A canvas as a PNG file, made at once so a share sheet can still open
 * inside the tap that asked for it. */
function pngFile(cv: HTMLCanvasElement, filename: string): File | null {
  try {
    const url = cv.toDataURL('image/png');
    const bin = atob(url.slice(url.indexOf(',') + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], filename, { type: 'image/png' });
  } catch {
    return null;
  }
}

/** Phones send pictures on through the share sheet; a desk downloads them. */
export function prefersShare(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;
}

/**
 * Hand a picture to the player: on a phone, the system share sheet with the
 * file (Stories, a chat, Photos), where the browser can share files;
 * everywhere else, or if the sheet fails, a download. Resolves to what
 * happened, or null when nothing did (the sheet was dismissed).
 */
export async function handOver(cv: HTMLCanvasElement, filename: string): Promise<'shared' | 'saved' | null> {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  if (prefersShare() && nav?.share && nav.canShare) {
    const file = pngFile(cv, filename);
    if (file && nav.canShare({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: 'Say Yes to Soup' });
        return 'shared';
      } catch (e) {
        if ((e as { name?: string }).name === 'AbortError') return null;
        // Not allowed here after all: the download still works.
      }
    }
  }
  return saveCanvas(cv, filename) ? 'saved' : null;
}

/** True once the page's fonts are in, so a picture can be painted inside the
 * tap that asked for it. */
export function fontsLoaded(): boolean {
  const f = (document as Document & { fonts?: FontFaceSet }).fonts;
  return !f || f.status === 'loaded';
}

/** The page's fonts, once they have arrived (a canvas cannot wait on CSS). */
export function fontsReady(): Promise<void> {
  const f = (document as Document & { fonts?: FontFaceSet }).fonts;
  return f ? f.ready.then(() => undefined, () => undefined) : Promise.resolve();
}

/** Aged paper: a flat cream with a little seeded grain and a darker edge. */
export function paintPaper(g: CanvasRenderingContext2D, w: number, h: number, seed = 7) {
  g.fillStyle = '#efe3c8';
  g.fillRect(0, 0, w, h);
  let s = seed >>> 0 || 1;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < (w * h) / 900; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(120,90,50,0.05)' : 'rgba(255,250,236,0.08)';
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const edge = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  edge.addColorStop(0, 'rgba(110,80,40,0)');
  edge.addColorStop(1, 'rgba(110,80,40,0.22)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
}

/** Put a module's styles on the page once, the first time they are needed. */
export function ensureCss(id: string, css: string) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function' || document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  document.head.appendChild(style);
}

/**
 * Paint a picture once the fonts are in and hand it over. When they already
 * are (nearly always), the painting and the share sheet happen inside the
 * tap itself, which is what a phone's share sheet asks for.
 */
export function paintAndHandOver(
  paint: () => HTMLCanvasElement | null,
  filename: string,
  then: (how: 'shared' | 'saved' | null) => void,
) {
  const go = () => {
    const cv = paint();
    if (!cv) return then(null);
    void handOver(cv, filename).then(then);
  };
  if (fontsLoaded()) go();
  else void fontsReady().then(go);
}
