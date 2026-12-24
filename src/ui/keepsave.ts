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
