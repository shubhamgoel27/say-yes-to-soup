import { CHAR_COLS, CHAR_H, CHAR_W, DIR_ROW } from './character';
import { ART } from '../engine/config';
import { dot, oval, rr, shade } from './pix';

/**
 * Keepsake charms: small things the road gave, riding on the q'epi on the
 * traveler's back. A goldfish in its bag from the Shionoura festival, the
 * torn tip of a patang from the Delhi rooftop, a sprig of cempasúchil from
 * the ofrenda. At most three show at once, the most recent, so the figure
 * keeps its silhouette; the rest are still in the bag, where the journal's
 * Q'epi page lists them all.
 *
 * Painted onto a copy of the traveler's sheet, frame by frame, so the
 * renderer draws one figure exactly as before. All in the 80x128 art cell.
 */

export type CharmKind = 'reed' | 'goldfish' | 'kanga' | 'patang' | 'sprig';

export type Charm = {
  kind: CharmKind;
  /** The flag that hangs it on the bag. */
  flag: string;
  /** The flag that takes it off again (given to the altar). */
  gone?: string;
  /** What it is, for the bag's list. */
  name: string;
  /** Nani's line about it. */
  line: string;
};

export const CHARMS: readonly Charm[] = [
  {
    kind: 'reed',
    flag: 'c2.ride.done',
    name: 'a totora reed from Félix’s caballito',
    line: 'The sea will want this back one day. Let it ask nicely.',
  },
  {
    kind: 'goldfish',
    flag: 'c4.kingyo.done',
    name: 'a goldfish in its bag',
    line: 'Orange as a struck match, and it has opinions about the sea.',
  },
  {
    kind: 'kanga',
    flag: 'c7.kanga.done',
    gone: 'c9.of.kanga',
    name: 'a strip of kanga with half a saying',
    line: 'The other half of the saying is somebody’s hem. That is the point.',
  },
  {
    kind: 'patang',
    flag: 'c11.kite.done',
    name: 'the torn tip of a patang',
    line: 'A cut kite is still a kite. It only flies somewhere else now.',
  },
  {
    kind: 'sprig',
    flag: 'c9.ofrenda.done',
    name: 'a sprig of cempasúchil',
    line: 'The flower that shows the dead the way home. It works on the living too.',
  },
];

/** Every charm the bag holds, most recent last (flags keep their order). */
export function charmsHeld(flags: Iterable<string>): Charm[] {
  const order = new Map<string, number>();
  let n = 0;
  for (const f of flags) order.set(f, n++);
  return CHARMS.filter((c) => order.has(c.flag) && !(c.gone && order.has(c.gone))).sort(
    (a, b) => (order.get(a.flag) ?? 0) - (order.get(b.flag) ?? 0),
  );
}

/** The ones that show: at most three, the most recent. */
export function charmsWorn(flags: Iterable<string>): CharmKind[] {
  return charmsHeld(flags).slice(-3).map((c) => c.kind);
}

const AW = CHAR_W * ART;
const AH = CHAR_H * ART;
const BOB = [0, -3, 0, 0, -3, 0] as const;
const INK = 'rgba(38,26,16,0.75)';

/** One charm, hung from (x, y), about 14 wide and 20 tall. `sway` in px. */
function paintCharm(g: CanvasRenderingContext2D, kind: CharmKind, x: number, y: number, sway: number) {
  g.save();
  g.translate(x, y);
  g.rotate(sway * 0.04);
  g.scale(1.25, 1.25);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // The string it hangs by.
  g.strokeStyle = INK;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 4);
  g.stroke();
  switch (kind) {
    case 'goldfish': {
      // The festival bag: clear plastic, a knot, a match-orange fish.
      g.fillStyle = 'rgba(214,236,244,0.75)';
      g.strokeStyle = INK;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-2, 4);
      g.quadraticCurveTo(-8, 10, -7, 16);
      g.quadraticCurveTo(0, 22, 7, 16);
      g.quadraticCurveTo(8, 10, 2, 4);
      g.closePath();
      g.fill();
      g.stroke();
      oval(g, 0, 14, 7, 3, 'rgba(120,180,210,0.55)');
      oval(g, -0.5, 12.5, 3.6, 2.4, '#f0702a');
      g.fillStyle = '#e85a1e';
      g.beginPath();
      g.moveTo(2.5, 12.5);
      g.lineTo(5.5, 10.5);
      g.lineTo(5.5, 14.5);
      g.closePath();
      g.fill();
      break;
    }
    case 'patang': {
      // A folded diamond of tissue, its torn edge showing. Green paper, so
      // it reads against any poncho the flyleaf chose.
      g.fillStyle = '#2f7a5a';
      g.strokeStyle = INK;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, 4);
      g.lineTo(7, 11);
      g.lineTo(1, 20);
      g.lineTo(-3, 15);
      g.lineTo(-6, 12);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#f2e6d0';
      g.beginPath();
      g.moveTo(0, 4);
      g.lineTo(3.5, 7.5);
      g.lineTo(-2, 9);
      g.closePath();
      g.fill();
      dot(g, 1.5, 12, 1.8, '#f2e6d0');
      break;
    }
    case 'sprig': {
      // Cempasúchil: a tight orange pom on a green stem.
      g.strokeStyle = '#5f7f3a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, 4);
      g.lineTo(0.5, 12);
      g.stroke();
      oval(g, -3, 9, 2.8, 1.4, '#6b8e4e', -0.5);
      for (const [px, py, r] of [[0, 15, 5.2], [-2, 14, 3.2], [2.4, 16.4, 3]] as const) dot(g, px, py, r, '#e98a12');
      dot(g, 0.4, 14.6, 2.4, '#f5a623');
      g.strokeStyle = INK;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(0, 15, 5.4, 0, Math.PI * 2);
      g.stroke();
      break;
    }
    case 'kanga': {
      // A strip of printed cloth, its border and a fleck of the saying.
      rr(g, -3.5, 4, 7, 16, 1.5, '#2f6f8f');
      g.strokeStyle = INK;
      g.lineWidth = 1.3;
      g.strokeRect(-3.5, 4, 7, 16);
      rr(g, -3.5, 4, 7, 3, 0, '#e0b040');
      rr(g, -3.5, 17, 7, 3, 0, '#e0b040');
      dot(g, 0, 12, 1.6, '#f2e6d0');
      break;
    }
    case 'reed': {
      // A short bundle of totora, tied in the middle.
      g.strokeStyle = shade('#b8a05a', -0.1);
      g.lineWidth = 2.2;
      for (const dx of [-2, 0, 2]) {
        g.beginPath();
        g.moveTo(dx, 4);
        g.lineTo(dx * 1.4, 21);
        g.stroke();
      }
      g.strokeStyle = '#7a5a30';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-3.5, 12);
      g.lineTo(3.5, 12);
      g.stroke();
      break;
    }
  }
  g.restore();
}

/** The q'epi itself, the knotted cloth the charms hang from. */
function paintBundle(g: CanvasRenderingContext2D, dir: 'down' | 'up' | 'left' | 'right', cx: number, top: number) {
  if (dir === 'up') {
    rr(g, cx - 13, top + 6, 26, 24, 8, '#7a3a2e');
    for (const y of [12, 18, 24]) rr(g, cx - 13, top + y, 26, 2.5, 1, y === 18 ? '#d9a441' : '#e8dcc4');
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(cx - 13, top + 6, 26, 24, 8);
    g.stroke();
    dot(g, cx - 10, top + 4, 3.2, '#7a3a2e'); // the knot ends over the shoulders
    dot(g, cx + 10, top + 4, 3.2, '#7a3a2e');
  } else if (dir === 'left' || dir === 'right') {
    const s = dir === 'left' ? 1 : -1;
    oval(g, cx + s * 15, top + 18, 6.5, 11, '#7a3a2e');
    rr(g, cx + s * 15 - 6, top + 17, 12, 2.5, 1, '#d9a441');
    g.strokeStyle = INK;
    g.lineWidth = 1.4;
    g.beginPath();
    g.ellipse(cx + s * 15, top + 18, 6.5, 11, 0, 0, Math.PI * 2);
    g.stroke();
  }
}

/**
 * A copy of the traveler's sheet wearing these charms. No charms: the very
 * sheet passed in, untouched.
 */
export function withCharms(sheet: HTMLCanvasElement, charms: readonly CharmKind[]): HTMLCanvasElement {
  if (charms.length === 0) return sheet;
  const cv = document.createElement('canvas');
  cv.width = sheet.width;
  cv.height = sheet.height;
  const g = cv.getContext('2d');
  if (!g) return sheet;
  g.drawImage(sheet, 0, 0);
  const cx = AW / 2;
  for (const dir of ['down', 'up', 'left', 'right'] as const) {
    for (let frame = 0; frame < CHAR_COLS; frame++) {
      const sit = frame === 7;
      const bob = sit ? 14 : (BOB[frame >= 6 ? 0 : frame] ?? 0);
      const top = 58 + bob;
      const sway = frame >= 6 ? 0 : frame % 3 === 1 ? 1.5 : -1;
      g.save();
      g.translate(frame * AW, DIR_ROW[dir] * AH);
      g.beginPath();
      g.rect(0, 0, AW, AH);
      g.clip();
      if (dir === 'down') {
        // Seen from the front, the charms peek out at the hip, behind her.
        g.globalCompositeOperation = 'destination-over';
        charms.forEach((k, i) => paintCharm(g, k, cx + 19 + i * 4, top + 16 + i * 5, sway));
      } else if (dir === 'up') {
        paintBundle(g, 'up', cx, top);
        charms.forEach((k, i) => paintCharm(g, k, cx - 8 + i * 8, top + 26, sway * (i % 2 ? -1 : 1)));
      } else {
        const s = dir === 'left' ? 1 : -1;
        paintBundle(g, dir, cx, top);
        charms.forEach((k, i) => paintCharm(g, k, cx + s * (17 + i * 3), top + 24 + i * 2, sway));
      }
      g.restore();
    }
  }
  return cv;
}
