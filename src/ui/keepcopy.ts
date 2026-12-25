import type { GameState } from '../engine/state';
import { SLOT_COUNT, peekSlot } from '../engine/state';
import { ROUTE } from '../content/route';
import { ensureCss, paintFooter, paintPaper } from './keepsave';
import { isCoarseTouch, lastDevice } from './responsive';

/**
 * "K keeps a copy." A finish worth keeping (the ofrenda set, the goldfish
 * bagged, the patang over the domes, the watia opened, every plate) offers
 * a second, quiet line beside its own: K, or a tap, keeps the painting as a
 * print on a deckled card, captioned in the traveler's hand. Space still
 * closes the panel exactly as before; nothing waits on the print.
 *
 * A kept print becomes that chapter's first postcard front and sits under
 * "yours" in the q'epi. The journal keeps one flag per print,
 * `print.<chapter>.<key>.<id>`, and the picture itself lives in this
 * browser's IndexedDB under that id: a journal from before prints simply has
 * none, a journal packed to a file carries its flags but not the pictures
 * (the postcard falls back to its painted view), and a new journey in the
 * same shelf slot never inherits another journey's prints, because the ids
 * are its own.
 *
 * The finish panels belong to the games; they call offerKeep() from their
 * done phase, and that is all they know of this. (So this module stays
 * clear of the content: the panels are imported by the chapters, and main
 * tells it where the traveler stands.)
 */

/** What a kept print is called, by the finish it was kept from. A plate
 * keeps the dish's own name, as Nani wrote it on the slip. */
const TITLES: Record<string, string> = {
  ofrenda: 'An ofrenda for Nani',
  kingyo: 'One goldfish, bagged with ceremony',
  patang: 'Our patang, over the domes',
  watia: 'Justina’s watia, opened',
  'fifth-kite': 'The fifth kite, gone west',
};

export type Print = { chapter: string; key: string; id: string; flag: string };

const PREFIX = 'print.';

/** A filename- and flag-safe key for a finish ("mole negro" -> "mole-negro"). */
export const printKey = (what: string) =>
  what
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'print';

/** The words on a print's card, from its key. */
export function printTitle(key: string): string {
  return TITLES[key] ?? key.replace(/-/g, ' ');
}

/** Read a print flag back, or null for anything that is not one. */
export function parsePrint(flag: string): Print | null {
  if (!flag.startsWith(PREFIX)) return null;
  const m = /^print\.([a-z0-9-]+)\.([a-z0-9-]+)\.([a-z0-9]+)$/.exec(flag);
  if (!m || !ROUTE.some((s) => s.id === m[1])) return null;
  return { chapter: m[1]!, key: m[2]!, id: m[3]!, flag };
}

/** Every print kept, in the order kept; `chapter` narrows to one place. */
export function printsIn(flags: Iterable<string>, chapter?: string): Print[] {
  const out: Print[] = [];
  for (const f of flags) {
    const p = parsePrint(f);
    if (p && (!chapter || p.chapter === chapter)) out.push(p);
  }
  return out;
}

// ------------------------------------------------------------------ storage

const DB_NAME = 'soup-prints';
const STORE = 'prints';
/** Painted prints this session has seen, by id. */
const cache = new Map<string, HTMLCanvasElement>();

function openDb(): Promise<IDBDatabase | null> {
  try {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
  } catch {
    return Promise.resolve(null);
  }
}

/** One request against the store; null wherever the browser says no. */
async function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    return await new Promise<T | null>((resolve) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

/** Prints still named by some journal on the shelf; the rest can go. */
function idsOnShelf(live: Iterable<string>): Set<string> {
  const ids = new Set(printsIn(live).map((p) => p.id));
  for (let i = 0; i < SLOT_COUNT; i++) for (const p of printsIn(peekSlot(i)?.flags ?? [])) ids.add(p.id);
  return ids;
}

async function prune(live: Iterable<string>) {
  const keys = await withStore('readonly', (s) => s.getAllKeys());
  if (!keys) return;
  const keep = idsOnShelf(live);
  for (const k of keys) if (typeof k === 'string' && !keep.has(k)) await withStore('readwrite', (s) => s.delete(k));
}

/** A print's picture, if this browser has it. */
export function printImage(id: string): HTMLCanvasElement | null {
  return cache.get(id) ?? null;
}

let loading: Promise<void> = Promise.resolve();

/** Bring this journal's prints in from storage; resolves when they are in. */
export function loadPrints(flags: Iterable<string>): Promise<void> {
  const want = printsIn(flags).filter((p) => !cache.has(p.id));
  loading = (async () => {
    for (const p of want) {
      const blob = await withStore<Blob>('readonly', (s) => s.get(p.id));
      if (!(blob instanceof Blob)) continue;
      try {
        const bmp = await createImageBitmap(blob);
        const cv = document.createElement('canvas');
        cv.width = bmp.width;
        cv.height = bmp.height;
        cv.getContext('2d')?.drawImage(bmp, 0, 0);
        bmp.close?.();
        cache.set(p.id, cv);
      } catch {
        // An unreadable picture: the postcard falls back to its painted view.
      }
    }
  })();
  return loading;
}

/** Resolves once the prints asked for so far have arrived. */
export const printsReady = () => loading;

// ----------------------------------------------------------------- the desk

/** What main lends this module: the journal, where the traveler stands, and
 * the sounds and words of a print kept. */
export type KeepDesk = {
  state: GameState;
  /** The chapter the traveler stands in, by route id, and its stamp's name. */
  chapter(): string | null;
  place(chapter: string): string;
  /** The shutter and the stamp's thunk. */
  kept(): void;
  /** Said once a print is in the q'epi. */
  told(what: string): void;
  calm(): boolean;
};

let desk: KeepDesk | null = null;

/** main hands over the desk once; until then offers are quietly ignored
 * (test rigs mount panels with no game around them). */
export function setKeepDesk(d: KeepDesk) {
  desk = d;
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyK' || e.repeat || !liveOffer()) return;
      e.preventDefault();
      keepNow();
    });
  }
}

type Offer = { cv: HTMLCanvasElement; key: string; tag: HTMLElement; kept: boolean };
let offer: Offer | null = null;

/** The offer, while its panel is still up and showing its finish. */
function liveOffer(): Offer | null {
  const o = offer;
  if (!o || o.kept || !o.tag.isConnected || o.tag.closest('[hidden]')) return null;
  return o;
}

/** The words on the offer, for the hand that is playing. */
function offerWords(): string {
  const dev = lastDevice();
  if (dev === 'pad') return '<i class="kc-k">X</i> keeps a copy';
  if (dev === 'touch' || isCoarseTouch()) return 'keep a copy';
  return '<i class="kc-k">K</i> keeps a copy';
}

/**
 * The finish panels call this from their done phase: the painting on
 * `scene` may be kept as a print. `what` names it: 'ofrenda', 'kingyo',
 * 'patang', 'watia', or a plate's dish name.
 */
export function offerKeep(scene: { readonly cv: HTMLCanvasElement }, what: string): void {
  const stage = scene.cv.parentElement;
  if (!desk || !stage || typeof document === 'undefined') return;
  ensureCss('keepcopy-css', KEEP_CSS);
  offer?.tag.remove();
  const tag = document.createElement('button');
  tag.type = 'button';
  tag.className = 'kc-offer';
  tag.innerHTML = offerWords();
  // A finger on the tag keeps the copy and nothing else: the panel's own
  // tap (which would close it) never hears this press.
  tag.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (liveOffer() === o) keepNow();
  });
  tag.addEventListener('click', (e) => e.stopPropagation());
  stage.appendChild(tag);
  const o: Offer = { cv: scene.cv, key: printKey(what), tag, kept: false };
  offer = o;
}

/** Keep the offered painting now (K, X, or a tap on the tag). */
export function keepNow(): boolean {
  const o = liveOffer();
  const d = desk;
  if (!o || !d) return false;
  const chapter = d.chapter();
  if (!chapter) return false;
  o.kept = true;
  // The painting as it stands, at no more than 1280 wide.
  const k = Math.min(1, 1280 / o.cv.width);
  const shot = document.createElement('canvas');
  shot.width = Math.round(o.cv.width * k);
  shot.height = Math.round(o.cv.height * k);
  shot.getContext('2d')?.drawImage(o.cv, 0, 0, shot.width, shot.height);
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  cache.set(id, shot);
  // One print per finish per chapter: keeping again replaces the last.
  for (const p of printsIn(d.state.flagSet(), chapter)) if (p.key === o.key) d.state.clearFlag(p.flag);
  d.state.set(`${PREFIX}${chapter}.${o.key}.${id}`);
  shot.toBlob(
    (blob) => {
      if (!blob) return;
      void withStore('readwrite', (s) => s.put(blob, id)).then(() => prune(d.state.flagSet()));
    },
    'image/jpeg',
    0.9,
  );
  o.tag.innerHTML = 'kept, in the q&rsquo;epi';
  o.tag.classList.add('kept');
  d.kept();
  flyPrint(shot, printTitle(o.key), d.place(chapter), d.state.playerName, d.calm());
  d.told('a print, kept in the q’epi');
  return true;
}

/** The new print rises off the painting as a card and tucks away toward
 * the journal's corner. It never takes input, and it outlives the panel. */
function flyPrint(shot: HTMLCanvasElement, title: string, place: string, name: string | null, calm: boolean) {
  const card = paintPrintCard(shot, title, place, name, 300);
  card.className = `kc-fly${calm ? ' calm' : ''}`;
  card.setAttribute('aria-hidden', 'true');
  document.body.appendChild(card);
  requestAnimationFrame(() => card.classList.add('in'));
  window.setTimeout(() => card.classList.add('tuck'), calm ? 1100 : 900);
  window.setTimeout(() => card.remove(), 1700);
}

// ------------------------------------------------------------------ painting

/** A seeded wobble for the deckle, the same for the same card every time. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** The card's torn-paper outline, traced into the current path. */
function deckle(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const r = rng(seed);
  const step = Math.max(4, w / 60);
  const j = Math.max(1.2, w / 260);
  g.beginPath();
  g.moveTo(x, y);
  for (let t = step; t < w; t += step) g.lineTo(x + t, y + (r() - 0.5) * j);
  for (let t = 0; t < h; t += step) g.lineTo(x + w + (r() - 0.5) * j, y + t);
  for (let t = w; t > 0; t -= step) g.lineTo(x + t, y + h + (r() - 0.5) * j);
  for (let t = h; t > 0; t -= step) g.lineTo(x + (r() - 0.5) * j, y + t);
  g.closePath();
}

/**
 * A print as a deckled card, painted into (x, y) at width w: the painting
 * inset in a cream border, its title and where it was kept in Caveat under
 * it. The card is 4:3.6; returns its height.
 */
export function paintPrint(
  g: CanvasRenderingContext2D,
  shot: CanvasImageSource & { width: number; height: number },
  o: { title: string; place: string; name: string | null },
  x: number,
  y: number,
  w: number,
): number {
  const h = w * 0.9;
  const m = w * 0.055;
  const u = w / 600;
  g.save();
  g.shadowColor = 'rgba(20,12,6,0.4)';
  g.shadowBlur = 18 * u;
  g.shadowOffsetY = 6 * u;
  g.fillStyle = '#f3ead6';
  deckle(g, x, y, w, h, Math.round(w));
  g.fill();
  g.restore();
  g.save();
  deckle(g, x, y, w, h, Math.round(w));
  g.clip();
  paintPaperAt(g, x, y, w, h);
  // The painting, cropped to the window the card leaves it.
  const iw = w - m * 2;
  const ih = h * 0.68;
  const sa = shot.width / shot.height;
  const da = iw / ih;
  const sw = sa > da ? shot.height * da : shot.width;
  const sh = sa > da ? shot.height : shot.width / da;
  g.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, x + m, y + m, iw, ih);
  g.strokeStyle = 'rgba(43,33,24,0.25)';
  g.lineWidth = 1.2 * u;
  g.strokeRect(x + m, y + m, iw, ih);
  g.fillStyle = '#2b2118';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.font = `500 ${Math.round(40 * u)}px Caveat, "Segoe Script", cursive`;
  g.fillText(o.title, x + m + 4 * u, y + m + ih + 48 * u, iw - 8 * u);
  g.fillStyle = '#6a4c2e';
  g.font = `500 ${Math.round(28 * u)}px Caveat, "Segoe Script", cursive`;
  g.fillText(`${o.place}${o.name ? `, kept by ${o.name}` : ''}`, x + m + 4 * u, y + m + ih + 86 * u, iw - 8 * u);
  g.restore();
  return h;
}

/** paintPaper, but at an offset. */
function paintPaperAt(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.save();
  g.translate(x, y);
  paintPaper(g, w, h, 5);
  g.restore();
}

/** A print as its own small canvas, for a page or the flight. */
export function paintPrintCard(
  shot: CanvasImageSource & { width: number; height: number },
  title: string,
  place: string,
  name: string | null,
  w: number,
): HTMLCanvasElement {
  const pad = Math.round(w * 0.06);
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, (globalThis.devicePixelRatio as number | undefined) ?? 1);
  cv.width = (w + pad * 2) * dpr;
  cv.height = (w * 0.9 + pad * 2) * dpr;
  cv.style.width = `${w + pad * 2}px`;
  const g = cv.getContext('2d');
  if (g) {
    g.scale(dpr, dpr);
    paintPrint(g, shot, { title, place, name }, pad, pad, w);
  }
  return cv;
}

/** A kept print as one picture to share: on dark cloth, wide (1200x800) or
 * tall (1080x1350, a phone's feed), with the line that says where to play. */
export function paintPrintPicture(p: Print, place: string, name: string | null, tall: boolean): HTMLCanvasElement | null {
  const shot = printImage(p.id);
  if (!shot) return null;
  const W = tall ? 1080 : 1200;
  const H = tall ? 1350 : 800;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return cv;
  g.fillStyle = '#2a201a';
  g.fillRect(0, 0, W, H);
  const vg = g.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, Math.max(W, H) * 0.7);
  vg.addColorStop(0, 'rgba(90,64,44,0.5)');
  vg.addColorStop(1, 'rgba(0,0,0,0.4)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  const cw = tall ? 900 : 760;
  const ch = cw * 0.9;
  g.save();
  g.translate(W / 2, H / 2 - 20);
  g.rotate(-0.025);
  paintPrint(g, shot, { title: printTitle(p.key), place, name }, -cw / 2, -ch / 2, cw);
  g.restore();
  paintFooter(g, W, H);
  return cv;
}

/** The offer and the flight's styles, carried by the module that uses them. */
const KEEP_CSS = `
  .kc-offer {
    position: absolute; left: 8px; top: 8px; z-index: 3; cursor: pointer;
    font-family: var(--hand); font-size: 19px; line-height: 1; color: #3a2a1c;
    background: #f3ead6; border: 1px solid rgba(43,33,24,0.35); border-radius: 3px;
    padding: 5px 10px 6px; box-shadow: 0 2px 5px rgba(20,12,6,0.35); transform: rotate(-1.5deg);
    animation: kcIn 0.4s ease-out 0.5s both;
  }
  .kc-offer .kc-k {
    font: 600 12px Literata, Georgia, serif; font-style: normal; display: inline-block; min-width: 18px;
    padding: 2px 4px; margin-right: 4px; border: 1px solid rgba(43,33,24,0.45); border-radius: 4px;
    background: #fffaf0; text-align: center; vertical-align: 2px;
  }
  .kc-offer.kept { color: #6a4c2e; cursor: default; font-size: 17px; }
  @media (pointer: coarse) { .kc-offer { min-height: 44px; padding: 10px 14px; font-size: 21px; } }
  @keyframes kcIn { from { opacity: 0; transform: translateY(-6px) rotate(-1.5deg); } to { opacity: 1; transform: rotate(-1.5deg); } }
  .kc-fly {
    position: fixed; left: 50%; top: 46%; z-index: 60; pointer-events: none; height: auto;
    transform: translate(-50%, -50%) scale(0.6) rotate(-4deg); opacity: 0;
    transition: transform 0.42s cubic-bezier(0.2, 0.9, 0.3, 1.15), opacity 0.25s ease;
  }
  .kc-fly.in { opacity: 1; transform: translate(-50%, -50%) scale(1) rotate(-2.5deg); }
  .kc-fly.tuck {
    transition: transform 0.6s cubic-bezier(0.55, 0, 0.8, 0.2), opacity 0.6s ease;
    transform: translate(calc(50vw - 60%), calc(-46vh + 10%)) scale(0.12) rotate(8deg); opacity: 0;
  }
  .kc-fly.calm, .kc-fly.calm.in, .kc-fly.calm.tuck { transform: translate(-50%, -50%) rotate(-2.5deg); transition: opacity 0.4s ease; }
  .kc-fly.calm.tuck { opacity: 0; }
`;
