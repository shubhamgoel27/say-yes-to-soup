import { dot, glowSpot, oval, shade, softShadow } from './pix';

/**
 * Justina's five named papas, each drawn from the line that introduced it:
 * the golden cat's paw, the purple-red that almost glows, the well-fed round
 * one, the pale gold with crimson eyes, and the knobbly fist with spiteful
 * eyes. One painter serves the dig's pop, the row on the pirca and anything
 * else that wants to show the harvest. Coordinates are art pixels (4 per
 * logical pixel), centred on (cx, cy), about 22 wide at scale 1.
 */

export type PapaLook = {
  /** The short name on its paper tag. */
  tag: string;
  skin: string;
};

export const PAPA_LOOKS: readonly PapaLook[] = [
  { tag: 'puma maki', skin: '#d9a64a' },
  { tag: 'yana wayru', skin: '#6e2440' },
  { tag: 'wira pasña', skin: '#b98a55' },
  { tag: 'puka ñawi', skin: '#e6cf8e' },
  { tag: 'llumchuy', skin: '#7a5c40' },
];

/** Paint papa `i` (0-4). `shadow` lays a soft contact shadow under it. */
export function paintPapa(g: CanvasRenderingContext2D, i: number, cx: number, cy: number, scale = 1, shadow = true) {
  const look = PAPA_LOOKS[i];
  if (!look) return;
  g.save();
  g.translate(cx, cy);
  g.scale(scale, scale);
  if (shadow) softShadow(g, 0, 8, 13, 3.5, 0.3);
  const skin = look.skin;
  const dark = shade(skin, -0.22);
  const light = shade(skin, 0.22);
  switch (i) {
    case 0: {
      // Puma maki: a fat golden pad with three toes, the cat's paw.
      oval(g, 0, 2, 10, 7.5, dark);
      oval(g, 0, 1, 9.5, 7, skin);
      for (const [tx, ty] of [[-7, -5], [0, -7.5], [7, -5]] as const) {
        dot(g, tx, ty + 0.6, 3.6, dark);
        dot(g, tx, ty, 3.3, skin);
      }
      oval(g, -3, -1, 4, 2.2, light, -0.3);
      break;
    }
    case 1: {
      // Yana wayru: deep purple-red, almost glowing.
      glowSpot(g, 0, 0, 16, '#e0507a', 0.35);
      oval(g, 0, 1, 10.5, 7, dark, 0.15);
      oval(g, 0, 0, 10, 6.6, skin, 0.15);
      oval(g, -3, -2.4, 5, 2, shade('#e0507a', 0.1), 0.15);
      dot(g, 5, 1, 0.9, shade(skin, -0.4));
      break;
    }
    case 2: {
      // Wira pasña: smooth and generously rounded.
      oval(g, 0, 1, 10, 8.5, dark);
      oval(g, 0, 0, 9.6, 8.2, skin);
      oval(g, -3, -3, 4.2, 2.6, light, -0.4);
      dot(g, 4, 2, 0.8, dark);
      break;
    }
    case 3: {
      // Puka ñawi pasña: pale gold with crimson eyes.
      oval(g, 0, 1, 10.5, 6.8, dark, -0.1);
      oval(g, 0, 0, 10, 6.4, skin, -0.1);
      oval(g, -3, -2, 4.4, 2, light, -0.1);
      for (const [ex, ey] of [[-5, 1], [1, -1.5], [5, 2.5], [-1, 3.2]] as const) dot(g, ex, ey, 1.3, '#b8263a');
      break;
    }
    default: {
      // Llumchuy waqachi: knobbly. Aggressively knobbly. A fist of knuckles.
      for (const [kx, ky, r] of [[-6, -1, 4.6], [-1, -4, 4.4], [5, -2, 4.6], [6, 3, 4], [0, 3, 5.4], [-5, 4, 3.8]] as const) {
        dot(g, kx, ky + 0.7, r, dark);
        dot(g, kx, ky, r - 0.3, skin);
      }
      dot(g, -2, -5, 1.6, light);
      // The spiteful eyes, two dark slits narrowed at the peeler.
      g.strokeStyle = '#2a1a10';
      g.lineWidth = 1.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-3.5, 0.5);
      g.lineTo(-1.2, 1.4);
      g.moveTo(2.4, 1.4);
      g.lineTo(4.6, 0.4);
      g.stroke();
      break;
    }
  }
  g.restore();
}

/**
 * A paper tag on a string, the papa's name on it in pencil. Drawn with its
 * string's top at (x, y). The canvas font is the system serif: tiles are
 * painted at boot, often before the web fonts have arrived.
 */
export function paintPapaTag(g: CanvasRenderingContext2D, i: number, x: number, y: number) {
  const look = PAPA_LOOKS[i];
  if (!look) return;
  g.save();
  g.font = 'italic 600 11px Georgia, serif';
  const w = Math.min(62, Math.ceil(g.measureText(look.tag).width) + 8);
  const h = 13;
  g.strokeStyle = 'rgba(60,40,24,0.7)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y + 4);
  g.stroke();
  g.translate(x, y + 4);
  g.rotate(i % 2 === 0 ? -0.05 : 0.06);
  g.fillStyle = 'rgba(30,20,12,0.25)';
  g.fillRect(-w / 2 + 1, 1, w, h);
  g.fillStyle = '#f3e8d0';
  g.fillRect(-w / 2, 0, w, h);
  g.fillStyle = '#3a2a1c';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(look.tag, 0, h / 2 + 0.5, w - 4);
  g.restore();
}
