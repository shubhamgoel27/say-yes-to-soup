import { ROUTE } from '../content/route';
import { CHAPTERS } from '../content/world';
import { makePhotoArt } from '../art/albumart';
import { makeDishArt } from '../art/dishes';
import { PHOTOS } from './album';
import { paintStamp, stampName } from './passport';
import { paintFooter, paintPaper } from './keepsave';
import { printImage, printsIn, type Print } from './keepcopy';

/** Where a print was kept, as its card says it: that stop's stamp name. */
export const printPlace = (p: Print) => stampName(ROUTE.findIndex((s) => s.id === p.chapter));

/**
 * Postcards home. Her cards ride in the top pocket of the q'epi, in order,
 * until "last winter, they stopped." At the close of each chapter the player
 * may write one back: a painted front, one line on the back from what that
 * place pressed into the pages, and the journey stamp thunked on the corner.
 * The card goes into the same pocket, on top of hers. Nothing is typed, so
 * nothing needs moderating, and nothing leaves the browser except as a
 * picture the player saves on purpose.
 *
 * A written card is one flag, `postcard.<chapter>.<front>.<line>`, raised
 * like any other: a journal from before postcards simply has none, and the
 * flags keep the order they were written in, so the pocket's stack does too.
 */

/** Three back lines per chapter, in that chapter's voice, to her. */
export const POSTCARD_LINES: Record<string, readonly [string, string, string]> = {
  'chaska-pampa': [
    'Dug five papas with names. The knobbly one makes daughters-in-law cry.',
    'Rosa fed me before I could say a word. I said yes.',
    'Carmen tied your red thread on my wrist. She is still annoyed about the half warp.',
  ],
  'la-caleta': [
    'Ceviche at noon, never later. Marisol checked my watch for me.',
    'Got my yapa. Did not mention it. You would be proud.',
    'Don Simón mends nets and sentences. The ship takes working hands; I have two.',
  ],
  crossing: [
    'Kain na, Ben says, before he sees who is in the door. I came and ate.',
    'Crossed the equator. I am a shellback now, and still finding flour.',
    'One river of stars, three names for it on one deck. I learned all three.',
  ],
  shionoura: [
    'Said tadaima at the minshuku. Fumi answered okaeri like she meant it.',
    'Washed before the bath. Nobody had to tell me twice. Fumi told me once.',
    'Bought you omiyage: lemon yokan, wrapped the way sailors furl sails.',
  ],
  busan: [
    'Sun-hee gave me one fish too many. Deom, they call it. Yapa in an apron.',
    'Mi-ja flips, Dae-ho stuffs. Thirty years, and they never swap jobs.',
    'Old Man Cho answers questions with tea. I came down the stairs with two more.',
  ],
  kerala: [
    'Fed on a banana leaf until mathi. Said it three times. Nobody believed me.',
    'Mariamma read Joseph’s letter to the whole kitchen. Even the curry listened.',
    'Rowed in the snake boat. The song is the engine. I was a small piston.',
  ],
  delhi: [
    'Kamla’s parantha: crisp shell, soft heart. I said no twice and got a third.',
    'Woh kata! My kite cut a rival over the domes. Yusuf said acceptable.',
    'Ate at the langar in a long row on the floor. Nobody asked who I was.',
  ],
  zanzibar: [
    'Karibu, Bi Amina said, and fed me. Refusal was not on the menu.',
    'Pole pole. I am learning the pace. The coast is patient with me.',
    'Sat on Mzee Rashid’s baraza, where you sat. He still keeps to the shade.',
  ],
  sicily: [
    'Granita for breakfast. Alfio calls it doctrine. I have converted.',
    'Nonna Concetta’s table held everyone. I finished your sentence for you.',
    'The swordfish escaped, as scripted. The whole town cheered for it.',
  ],
  oaxaca: [
    'Found your line in Refugio’s ledger. Fifty years held open. Closed now.',
    'Abuela Chela’s mole negro: thirty ingredients, days, and no shortcuts.',
    'Built you an ofrenda. There is no wrong shelf. Next year, slower.',
  ],
};

export type FrontSpec = {
  kind: 'view' | 'detail' | 'dish' | 'print';
  /** The painted view's key (albumart), for the view and its detail. */
  art?: string;
  /** The dish page, for a dish front. */
  dish?: string;
  /** A print the player kept here, for a print front. */
  print?: Print;
  /** How a written card names this front in its flag: '0' to '2' for the
   * three painted ones, 'k-<key>' for a kept print. */
  token: string;
  /** What the picker calls it. */
  label: string;
};

/** The fronts a chapter offers: first any print the player kept there
 * (newest first), then its painted view, a close detail of it, and a dish
 * it fed you (the first one in your pages, else its first). */
export function frontsFor(chapterId: string, hasPage: (id: string) => boolean, flags: Iterable<string> = []): FrontSpec[] {
  const at = ROUTE.findIndex((s) => s.id === chapterId);
  const art = PHOTOS[at]?.art ?? 'bajada';
  const ch = CHAPTERS.find((c) => c.id === chapterId);
  const dishes = (ch?.journal ?? []).filter((e) => e.tab === 'dishes');
  const dish = dishes.find((e) => hasPage(e.id)) ?? dishes[0];
  const prints: FrontSpec[] = printsIn(flags, chapterId)
    .reverse()
    .map((p) => ({ kind: 'print', print: p, art, token: `k-${p.key}`, label: 'the print you kept' }));
  return [
    ...prints,
    { kind: 'view', art, token: '0', label: 'the view' },
    { kind: 'detail', art, token: '1', label: 'a closer look' },
    dish ? { kind: 'dish', dish: dish.id, token: '2', label: dish.title } : { kind: 'detail', art, token: '2', label: 'a closer look' },
  ];
}

/** The front a written card shows: its print while the journal still keeps
 * it, else the painted front it names (a print card falls back to the view). */
export function frontOf(w: Written, hasPage: (id: string) => boolean, flags: Iterable<string> = []): FrontSpec {
  const fronts = frontsFor(w.chapter, hasPage, flags);
  const painted = fronts.filter((f) => f.kind !== 'print');
  if (w.print) return fronts.find((f) => f.print?.key === w.print) ?? painted[0]!;
  return painted[w.front] ?? painted[0]!;
}

const PREFIX = 'postcard.';

/** Raised with the first card: the bag's own look mentions your stack. */
export const POSTCARD_WRITTEN = 'postcard.written';

/** The flag a written card is kept as; `front` is a painted front's index
 * or a FrontSpec's token. */
export const postcardFlag = (chapterId: string, front: number | string, line: number) =>
  `${PREFIX}${chapterId}.${front}.${line}`;

/** A written card. `print` names the kept print on its front, if it has one
 * (then `front` is 0, the view it falls back to). */
export type Written = { chapter: string; front: number; line: number; print?: string };

/** Read a postcard flag back, or null for anything that is not one. */
export function parsePostcard(flag: string): Written | null {
  if (!flag.startsWith(PREFIX)) return null;
  const m = /^postcard\.([^.]+)\.([0-2]|k-[a-z0-9-]+)\.([0-2])$/.exec(flag);
  if (!m || !POSTCARD_LINES[m[1]!]) return null;
  const front = m[2]!;
  return front.startsWith('k-')
    ? { chapter: m[1]!, front: 0, line: Number(m[3]), print: front.slice(2) }
    : { chapter: m[1]!, front: Number(front), line: Number(m[3]) };
}

/** Every card written, in the order they went into the pocket; one per chapter. */
export function postcardsIn(flags: Iterable<string>): Written[] {
  const out: Written[] = [];
  const seen = new Set<string>();
  for (const f of flags) {
    const w = parsePostcard(f);
    if (!w || seen.has(w.chapter)) continue;
    seen.add(w.chapter);
    out.push(w);
  }
  return out;
}

/** The card already written for a chapter, if any. */
export function postcardFor(flags: Iterable<string>, chapterId: string): Written | null {
  return postcardsIn(flags).find((w) => w.chapter === chapterId) ?? null;
}

// ----------------------------------------------------------------- painting

/** Draw `src` into the box, cropped to fill it. `zoom` < 1 crops closer,
 * centred a little below the middle, where Chasca keeps the traveler. */
function cover(g: CanvasRenderingContext2D, src: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number, zoom = 1) {
  const sa = src.width / src.height;
  const da = w / h;
  let sw = sa > da ? src.height * da : src.width;
  let sh = sa > da ? src.height : src.width / da;
  sw *= zoom;
  sh *= zoom;
  const sx = (src.width - sw) / 2;
  const sy = Math.min(src.height - sh, (src.height - sh) * (zoom < 1 ? 0.62 : 0.5));
  g.drawImage(src, sx, sy, sw, sh, x, y, w, h);
}

/** A postcard's front, painted into (x, y, w, h). */
export function paintFront(g: CanvasRenderingContext2D, spec: FrontSpec, place: string, x: number, y: number, w: number, h: number) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const u = w / 600;
  if (spec.kind === 'dish' && spec.dish) {
    paintPaper(g, w, h, 23);
    g.fillStyle = '#efe3c8';
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(193,81,47,0.12)';
    g.fillRect(x, y + h * 0.78, w, h * 0.22);
    const art = makeDishArt(spec.dish, 4);
    if (art) {
      const aw = w * 0.62;
      const ah = (aw * art.height) / art.width;
      g.drawImage(art, x + (w - aw) / 2, y + h * 0.42 - ah / 2, aw, ah);
    }
    g.fillStyle = '#2b2118';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `500 ${Math.round(40 * u)}px Caveat, "Segoe Script", cursive`;
    g.fillText(spec.label, x + w / 2, y + h * 0.88);
  } else {
    // A kept print is the painting the player made here; without its
    // picture (another browser, storage cleared) the view stands in.
    const shot = spec.print ? printImage(spec.print.id) : null;
    const art = shot ?? (spec.art ? makePhotoArt(spec.art) : null);
    if (art) cover(g, art, x, y, w, h, spec.kind === 'detail' ? 0.58 : 1);
    // The old-postcard caption along the foot.
    const grad = g.createLinearGradient(0, y + h * 0.7, 0, y + h);
    grad.addColorStop(0, 'rgba(20,14,10,0)');
    grad.addColorStop(1, 'rgba(20,14,10,0.55)');
    g.fillStyle = grad;
    g.fillRect(x, y + h * 0.7, w, h * 0.3);
    g.fillStyle = '#f6ecd6';
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.font = `600 ${Math.round(26 * u)}px Fraunces, Georgia, serif`;
    g.fillText(place.toUpperCase(), x + 22 * u, y + h - 22 * u);
  }
  g.restore();
  // A white border, the way printed cards have one.
  g.save();
  g.strokeStyle = '#f7f0e0';
  g.lineWidth = 12 * u;
  g.strokeRect(x + 6 * u, y + 6 * u, w - 12 * u, h - 12 * u);
  g.restore();
}

/** Break `text` into lines no wider than `max` at the current font. */
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (g.measureText(next).width > max && cur) {
      out.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * A postcard's back: her name and where it is going on the right, the line
 * on the left, the journey stamp in the corner. `stamp` is how far the stamp
 * has come down (0 not yet, 1 inked); the picker draws it falling.
 */
export function paintBack(
  g: CanvasRenderingContext2D,
  o: { line: string; stop: number; name: string | null; stamp: number },
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const u = w / 600;
  g.save();
  g.translate(x, y);
  g.fillStyle = '#f3ead6';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(120,90,50,0.05)';
  for (let i = 0; i < 160; i++) g.fillRect(((i * 97) % 600) * u, ((i * 61) % 400) * (h / 400), 2 * u, 2 * u);
  // The divider.
  g.strokeStyle = 'rgba(43,33,24,0.35)';
  g.lineWidth = 1.5 * u;
  g.beginPath();
  g.moveTo(w * 0.56, h * 0.1);
  g.lineTo(w * 0.56, h * 0.9);
  g.stroke();
  // The line, in the traveler's hand.
  g.fillStyle = '#2b2118';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.font = `500 ${Math.round(34 * u)}px Caveat, "Segoe Script", cursive`;
  const lines = wrap(g, o.line, w * 0.47);
  lines.forEach((l, i) => g.fillText(l, w * 0.05, h * 0.24 + i * 38 * u));
  g.font = `500 ${Math.round(30 * u)}px Caveat, "Segoe Script", cursive`;
  g.fillStyle = '#6a4c2e';
  g.fillText(`love, ${o.name ?? 'your traveler'}`, w * 0.07, h * 0.24 + lines.length * 38 * u + 22 * u);
  // Where it is going: home, the long way, by pocket.
  g.strokeStyle = 'rgba(43,33,24,0.3)';
  g.lineWidth = 1.2 * u;
  const addr = ['Zoila', 'who was here in 1974', 'top pocket of the q’epi'];
  addr.forEach((a, i) => {
    const ly = h * 0.58 + i * 46 * u;
    g.beginPath();
    g.moveTo(w * 0.6, ly + 8 * u);
    g.lineTo(w * 0.94, ly + 8 * u);
    g.stroke();
    g.fillStyle = '#3a2a1c';
    g.font = `500 ${Math.round((i === 0 ? 34 : 24) * u)}px Caveat, "Segoe Script", cursive`;
    g.fillText(a, w * 0.62, ly);
  });
  // The stamp box, then the stamp itself coming down on it. The pencilled
  // box is only a place to aim: the inked stamp covers it for good.
  const sx = w * 0.79;
  const sy = h * 0.22;
  if (o.stamp < 1) {
    g.setLineDash([5 * u, 4 * u]);
    g.strokeStyle = `rgba(43,33,24,${(0.3 * (1 - Math.max(0, o.stamp))).toFixed(3)})`;
    g.strokeRect(sx - 52 * u, sy - 38 * u, 104 * u, 76 * u);
    g.setLineDash([]);
  }
  if (o.stamp > 0) {
    const hop = ROUTE[o.stop]?.hop.split(',')[0] ?? '';
    paintStamp(g, o.stop, { name: stampName(o.stop), sub: hop }, sx, sy, 112 * u, 72 * u, o.stamp);
  }
  g.restore();
}

/**
 * A written card as one picture to keep or share, both sides readable, on
 * the chapter close's dark cloth: wide (1200x800, side by side) or tall
 * (1080x1350, front over back, a phone's feed), with the line that says
 * where to play.
 */
export function paintPostcardPicture(
  w: Written,
  name: string | null,
  hasPage: (id: string) => boolean,
  flags: Iterable<string> = [],
  tall = false,
): HTMLCanvasElement {
  const W = tall ? 1080 : 1200;
  const H = tall ? 1350 : 800;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return cv;
  // A dark cloth under the cards, the chapter close's own.
  g.fillStyle = '#2a201a';
  g.fillRect(0, 0, W, H);
  const vg = g.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, Math.max(W, H) * 0.64);
  vg.addColorStop(0, 'rgba(90,64,44,0.5)');
  vg.addColorStop(1, 'rgba(0,0,0,0.4)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  const stop = ROUTE.findIndex((s) => s.id === w.chapter);
  const front = frontOf(w, hasPage, flags);
  const line = POSTCARD_LINES[w.chapter]?.[w.line] ?? '';
  const cw = tall ? 880 : 540;
  const ch = (cw * 2) / 3;
  const card = (cx: number, cy: number, rot: number, paint: (x: number, y: number) => void) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.shadowColor = 'rgba(0,0,0,0.45)';
    g.shadowBlur = 24;
    g.shadowOffsetY = 8;
    g.fillStyle = '#f3ead6';
    g.fillRect(-cw / 2, -ch / 2, cw, ch);
    g.shadowColor = 'transparent';
    paint(-cw / 2, -ch / 2);
    g.restore();
  };
  // Both sides readable: the front, and what it says.
  const [f, b] = tall
    ? [[W / 2 - 14, 356], [W / 2 + 14, 950]]
    : [[318, 388], [884, 412]];
  card(f[0]!, f[1]!, -0.04, (x, y) => paintFront(g, front, stampName(stop), x, y, cw, ch));
  card(b[0]!, b[1]!, 0.03, (x, y) => paintBack(g, { line, stop, name, stamp: 1 }, x, y, cw, ch));
  paintFooter(g, W, H);
  return cv;
}
