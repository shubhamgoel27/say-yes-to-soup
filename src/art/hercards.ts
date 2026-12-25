import { Rng, oval, surface } from './pix';
import { makePhotoArt } from './albumart';

/**
 * Her four postcards, the ones in the top pocket of the q'epi, painted the
 * way yours are, only older: the same gouache, then fifty years in a bag.
 * Each front is what the bag's own look says is on it (a camel mid-opinion,
 * a bruise-colored sea, "eat first, ask after" in six languages, the village
 * at last), toned sepia and foxed, with a line in her 1974 hand along the
 * foot. A card not yet looked at shows its back: plain, addressed, unread.
 */

const W = 300;
const H = 200;

const cache = new Map<string, HTMLCanvasElement>();

/** Fifty years in a bag: sepia over everything, foxing, a soft worn edge. */
function age(g: CanvasRenderingContext2D, seed: number) {
  g.save();
  g.globalCompositeOperation = 'color';
  g.globalAlpha = 0.62;
  g.fillStyle = '#8a6a4a';
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = 'rgba(240,214,170,0.55)';
  g.fillRect(0, 0, W, H);
  g.restore();
  const r = new Rng(seed);
  for (let i = 0; i < 14; i++) oval(g, r.next() * W, r.next() * H, 1 + r.next() * 3, 1 + r.next() * 2.4, 'rgba(120,78,36,0.16)');
  const vig = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(70,44,20,0.32)');
  g.fillStyle = vig;
  g.fillRect(0, 0, W, H);
  // The printed white border, gone the color of tea.
  g.strokeStyle = '#efe2c4';
  g.lineWidth = 9;
  g.strokeRect(4.5, 4.5, W - 9, H - 9);
}

/** Her line along the foot, in the 1974 hand. */
function hand(g: CanvasRenderingContext2D, text: string) {
  g.fillStyle = 'rgba(48,30,16,0.85)';
  g.font = '500 21px Caveat, "Segoe Script", cursive';
  g.textAlign = 'right';
  g.textBaseline = 'alphabetic';
  g.fillText(text, W - 18, H - 18);
}

/** A camel she never met, mid-opinion; the camel started it. */
function camel(g: CanvasRenderingContext2D) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#e9cf98');
  sky.addColorStop(1, '#d9a465');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  oval(g, 226, 58, 22, 22, '#f6e7c0');
  g.fillStyle = '#c98f52';
  g.beginPath();
  g.moveTo(0, 150);
  g.quadraticCurveTo(90, 118, 170, 146);
  g.quadraticCurveTo(240, 128, 300, 140);
  g.lineTo(300, 200);
  g.lineTo(0, 200);
  g.fill();
  // The camel, side on, head swung round at the photographer.
  g.fillStyle = '#6b4526';
  g.strokeStyle = '#6b4526';
  g.lineCap = 'round';
  g.lineWidth = 6;
  for (const lx of [92, 104, 140, 152]) {
    g.beginPath();
    g.moveTo(lx, 128);
    g.lineTo(lx + (lx > 120 ? 3 : -2), 160);
    g.stroke();
  }
  oval(g, 122, 118, 40, 17, '#6b4526');
  oval(g, 116, 98, 17, 15, '#6b4526');
  g.lineWidth = 11;
  g.beginPath();
  g.moveTo(152, 112);
  g.quadraticCurveTo(172, 92, 170, 70);
  g.stroke();
  oval(g, 178, 66, 15, 8, '#6b4526');
  // Mid-opinion: the lip pulled back, one tooth, and the ears flat.
  g.fillStyle = '#f2e4c4';
  g.fillRect(186, 68, 3, 4);
  g.strokeStyle = '#4a2e18';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(184, 71);
  g.lineTo(193, 69);
  g.moveTo(168, 59);
  g.lineTo(162, 55);
  g.stroke();
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(198, 60);
  g.lineTo(206, 56);
  g.moveTo(199, 66);
  g.lineTo(208, 66);
  g.stroke();
  hand(g, 'the camel started it');
}

/** A sea the color of a bruise; "Cold is a rumor," she lied. */
function bruise(g: CanvasRenderingContext2D) {
  const sky = g.createLinearGradient(0, 0, 0, 92);
  sky.addColorStop(0, '#b7a7b4');
  sky.addColorStop(1, '#ddd0c6');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, 92);
  const sea = g.createLinearGradient(0, 92, 0, H);
  sea.addColorStop(0, '#5a4e72');
  sea.addColorStop(0.5, '#6f5a6e');
  sea.addColorStop(1, '#4b5a5a');
  g.fillStyle = sea;
  g.fillRect(0, 92, W, H - 92);
  const r = new Rng(41);
  g.strokeStyle = 'rgba(232,222,226,0.45)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 26; i++) {
    const y = 100 + r.next() * 90;
    const x = r.next() * W;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 7, y - 3, x + 15, y);
    g.stroke();
  }
  // One small boat, holding its course out of spite.
  g.fillStyle = '#3a2c2a';
  g.beginPath();
  g.moveTo(78, 112);
  g.lineTo(104, 112);
  g.lineTo(98, 118);
  g.lineTo(84, 118);
  g.fill();
  g.fillRect(90, 96, 1.6, 16);
  g.fillStyle = '#efe6dc';
  g.beginPath();
  g.moveTo(92, 97);
  g.lineTo(103, 109);
  g.lineTo(92, 109);
  g.fill();
  hand(g, '“Cold is a rumor.”');
}

/** "Eat first, ask after," in six languages. */
const SIX = [
  'Eat first, ask after.',
  'Primero come, después pregunta.',
  'Kumain muna, saka magtanong.',
  'まず食べて、話はそれから。',
  'Kula kwanza, uliza baadaye.',
  'Prima mangia, poi chiedi.',
];

function six(g: CanvasRenderingContext2D) {
  g.fillStyle = '#f0e2c2';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120,80,40,0.35)';
  g.lineWidth = 1;
  g.strokeRect(16, 16, W - 32, H - 32);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  SIX.forEach((line, i) => {
    g.fillStyle = i === 0 ? '#5a3418' : 'rgba(90,52,24,0.82)';
    g.font = i === 0 ? '600 19px Fraunces, Georgia, serif' : 'italic 15px Literata, Georgia, serif';
    g.fillText(line, W / 2, 38 + i * 25, W - 44);
  });
}

/** The last ones, no longer from elsewhere: the village itself. */
function village(g: CanvasRenderingContext2D) {
  const art = makePhotoArt('home');
  if (art) g.drawImage(art, 0, 0, W, H);
  else {
    g.fillStyle = '#c9a874';
    g.fillRect(0, 0, W, H);
  }
  hand(g, 'home, for once');
}

const PAINTERS: Record<number, (g: CanvasRenderingContext2D) => void> = { 0: camel, 1: bruise, 2: six, 3: village };

/** Her card `i` (0 to 3), painted and aged once, then kept. */
export function makeHerCard(i: number): HTMLCanvasElement | null {
  const key = `her${i}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const paint = PAINTERS[i];
  if (!paint) return null;
  const { cv, g } = surface(W, H);
  paint(g);
  age(g, 1974 + i * 31);
  cache.set(key, cv);
  return cv;
}

/** A card still unread: its back, addressed in her hand, never turned over. */
export function makeHerBack(): HTMLCanvasElement {
  const hit = cache.get('back');
  if (hit) return hit;
  const { cv, g } = surface(W, H);
  g.fillStyle = '#ecdfc2';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(90,60,30,0.3)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(W * 0.55, 26);
  g.lineTo(W * 0.55, H - 26);
  g.stroke();
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(W * 0.6, 104 + i * 26);
    g.lineTo(W - 22, 104 + i * 26);
    g.stroke();
  }
  g.strokeRect(W - 64, 22, 42, 50);
  age(g, 7);
  cache.set('back', cv);
  return cv;
}
