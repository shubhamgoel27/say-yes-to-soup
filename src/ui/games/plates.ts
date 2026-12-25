/**
 * The dishes, as they go out. One painter per cooked finish, for the plate
 * moment (scene.ts platePop): each draws its dish centred on (0, 0), about
 * 150 wide, sitting on a plate whose middle is at y = +12. Painted once and
 * baked by platePop, so a painter may take its time.
 */

import { Rng, dot, oval, rr, softShadow } from '../../art/pix';

type G = CanvasRenderingContext2D;

/** A glossy highlight arc across the top of a mound or a sauce. */
function gloss(g: G, x: number, y: number, rx: number, ry: number, a = 0.5) {
  g.strokeStyle = `rgba(255,248,230,${a})`;
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, Math.PI * 1.15, Math.PI * 1.6);
  g.stroke();
}

/** A shallow bowl seen at the plate's angle; returns the soup's surface y. */
function bowl(g: G, w: number, rim: string, body: string, soup: string): number {
  const h = w * 0.62;
  softShadow(g, 0, h * 0.36, w * 0.55, w * 0.12, 0.4);
  g.fillStyle = body;
  g.beginPath();
  g.ellipse(0, -h * 0.12, w / 2, w * 0.14, 0, 0, Math.PI);
  g.quadraticCurveTo(-w * 0.44, h * 0.34, -w * 0.18, h * 0.36);
  g.lineTo(w * 0.18, h * 0.36);
  g.quadraticCurveTo(w * 0.44, h * 0.34, w / 2, -h * 0.12);
  g.fill();
  oval(g, 0, -h * 0.12, w / 2, w * 0.14, rim);
  oval(g, 0, -h * 0.1, w * 0.44, w * 0.115, soup);
  return -h * 0.1;
}

/** Petro's ceviche: lisa in lime, red onion, camote, cancha, a glass of the tiger's milk. */
export function paintCeviche(g: G) {
  const r = new Rng(21);
  // The leche de tigre in its own small glass, behind and to the right.
  rr(g, 40, -40, 26, 38, 5, 'rgba(236,244,240,0.55)');
  rr(g, 42, -28, 22, 25, 4, '#efe9d8');
  oval(g, 53, -28, 11, 3, '#f8f4e8');
  dot(g, 48, -22, 1.6, '#c1512f');
  dot(g, 56, -18, 1.3, '#6b8e4e');
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(44, -37);
  g.lineTo(44, -6);
  g.stroke();
  // The fish, cubed and turned white by the lime.
  for (let i = 0; i < 16; i++) {
    const x = -46 + r.next() * 70;
    const y = -8 + r.next() * 22;
    rr(g, x - 6, y - 5, 12, 10, 2.5, i % 3 ? '#f4efe2' : '#e9e1cd');
    rr(g, x - 6, y - 5, 12, 3.5, 2, '#fffbf2');
  }
  // Red onion slivers, ají, cilantro.
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = -42 + r.next() * 64;
    const y = -10 + r.next() * 20;
    g.strokeStyle = i % 2 ? '#a0466e' : '#c2709a';
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(x, y, 7, Math.PI * (1.1 + r.next() * 0.3), Math.PI * (1.6 + r.next() * 0.3));
    g.stroke();
  }
  for (let i = 0; i < 7; i++) dot(g, -40 + r.next() * 60, -8 + r.next() * 18, 1.8, i % 2 ? '#5e8a3e' : '#e05a2a');
  // A wheel of camote and a pile of cancha at the rim.
  oval(g, -60, 12, 15, 7, '#d9792c');
  oval(g, -60, 11, 11, 5, '#ec9a46');
  for (let i = 0; i < 6; i++) oval(g, 30 + (i % 3) * 7, 14 + Math.floor(i / 3) * 5, 4, 3, i % 2 ? '#d9a441' : '#c48a2f');
  oval(g, -20, 18, 8, 4, '#b7d36a');
  oval(g, -20, 17, 5, 2.4, '#e3f0a2');
}

/** Ben's adobong manok on rice, with two spoons: Joseph's two helpings. */
export function paintAdobo(g: G) {
  // Rice, a white hill.
  oval(g, 28, 2, 36, 18, '#f3efe4');
  oval(g, 24, -4, 28, 14, '#fbf8f0');
  const r = new Rng(7);
  for (let i = 0; i < 18; i++) oval(g, 6 + r.next() * 44, -10 + r.next() * 20, 2.2, 1.1, '#e8e2d2', r.next());
  // The chicken, dark and glossy, in a pool of its sauce.
  oval(g, -26, 6, 44, 16, '#4a2410');
  oval(g, -26, 5, 40, 13, '#5c2f15');
  for (const [x, y, w] of [[-44, -2, 15], [-22, -6, 17], [-8, 4, 13], [-36, 8, 14]] as const) {
    oval(g, x, y, w, w * 0.62, '#6e3a1a');
    oval(g, x - 2, y - 2, w * 0.78, w * 0.45, '#8a4d24');
    gloss(g, x - 1, y - 1, w * 0.6, w * 0.35, 0.55);
  }
  // Bay leaf, peppercorns, garlic.
  g.fillStyle = '#5e6b33';
  g.beginPath();
  g.ellipse(-28, -14, 11, 4, -0.4, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 6; i++) dot(g, -48 + r.next() * 40, -4 + r.next() * 16, 1.3, '#1c120c');
  oval(g, -12, -8, 4, 3, '#f0e2c0');
  // Two spoons, one for each helping.
  for (const [x, a] of [[58, -0.5], [68, -0.35]] as const) {
    g.save();
    g.translate(x, 0);
    g.rotate(a);
    rr(g, -2, -30, 4, 30, 2, '#c9c5bc');
    oval(g, 0, 4, 6, 9, '#dcd8ce');
    oval(g, -1, 2, 3, 5, '#f2efe8');
    g.restore();
  }
}

/**
 * Mi-ja's ssiat hotteok as the stall sells them: folded in half in a paper
 * cup, as many as came off the iron golden enough to go out, and the top
 * one bitten where she tasted it, the syrup and seeds showing.
 */
export function paintHotteok(n: number): (g: G) => void {
  return (g) => {
    const k = Math.max(1, Math.min(5, n));
    // The folded halves stand up out of the cup, fanned, back ones first.
    for (let i = 0; i < k; i++) {
      const a = (i - (k - 1) / 2) * 0.24;
      g.save();
      g.translate((i - (k - 1) / 2) * 13, -6);
      g.rotate(a);
      g.fillStyle = '#9a5a22';
      g.beginPath();
      g.ellipse(0, 0, 25, 32, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = '#c98234';
      g.beginPath();
      g.ellipse(0, 1, 22, 29, 0, Math.PI, 0);
      g.fill();
      oval(g, -7, -16, 7, 3.5, 'rgba(255,236,190,0.45)', -0.5);
      if (i === k - 1) {
        // Mi-ja's bite out of the top edge, and what it let out.
        for (const [bx, by] of [[6, -27], [13, -24], [18, -19]] as const) dot(g, bx, by, 5.2, '#f3ead6');
        oval(g, 11, -20, 7, 3, '#7a3f14', 0.5);
        const r = new Rng(3);
        for (let j = 0; j < 5; j++) oval(g, 6 + r.next() * 10, -23 + r.next() * 5, 1.6, 1, j % 2 ? '#f0e0b0' : '#5b4a2a', r.next() * 3);
      }
      g.restore();
    }
    // The paper cup, a street stall's red band round it.
    softShadow(g, 0, 40, 40, 8, 0.4);
    g.fillStyle = '#f6f0e2';
    g.beginPath();
    g.moveTo(-38, -10);
    g.lineTo(38, -10);
    g.lineTo(29, 40);
    g.lineTo(-29, 40);
    g.closePath();
    g.fill();
    g.fillStyle = '#d9cfba';
    g.beginPath();
    g.moveTo(14, -10);
    g.lineTo(38, -10);
    g.lineTo(29, 40);
    g.lineTo(10, 40);
    g.closePath();
    g.fill();
    g.fillStyle = '#c0392b';
    g.beginPath();
    g.moveTo(-36, 2);
    g.lineTo(36, 2);
    g.lineTo(34.4, 11);
    g.lineTo(-34.4, 11);
    g.closePath();
    g.fill();
    oval(g, 0, -10, 38, 5, '#fbf8ef');
    // A paper cup's worth of syrup down the side.
    g.strokeStyle = 'rgba(150,70,20,0.8)';
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-30, -8);
    g.quadraticCurveTo(-33, 2, -31, 12);
    g.stroke();
  };
}

/**
 * Fumi's breakfast, made to travel: the miso in the dashi behind, two
 * onigiri on a bamboo leaf in front, one already wrapped in her cloth for
 * the road, as she wraps them while the miso blooms.
 */
export function paintOnigiri(g: G) {
  // The miso bowl behind.
  const surf = bowl(g, 58, '#5a2c22', '#6e362a', '#c68c4c');
  oval(g, 0, surf, 20, 4, '#b67a3e');
  dot(g, -6, surf - 1, 2, '#6b8e4e');
  dot(g, 5, surf, 1.8, '#6b8e4e');
  // The leaf, its midrib catching the light.
  softShadow(g, 0, 34, 74, 9, 0.35);
  oval(g, 0, 28, 76, 13, '#4f7a3a', -0.04);
  oval(g, 0, 26, 70, 10, '#6a9a4a', -0.04);
  g.strokeStyle = 'rgba(220,240,190,0.6)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(-70, 29);
  g.lineTo(70, 23);
  g.stroke();
  // The open one, a tuck of umeboshi in its heart.
  const x = -30;
  const y = 16;
  g.fillStyle = '#fbf8ef';
  g.beginPath();
  g.moveTo(x, y - 26);
  g.quadraticCurveTo(x + 24, y + 6, x + 18, y + 12);
  g.lineTo(x - 18, y + 12);
  g.quadraticCurveTo(x - 24, y + 6, x, y - 26);
  g.fill();
  rr(g, x - 13, y - 2, 26, 15, 2, '#1f2a22');
  rr(g, x - 13, y - 2, 26, 3, 1, '#34443a');
  dot(g, x, y - 10, 3.4, '#c0344a');
  gloss(g, x - 4, y - 10, 10, 10, 0.6);
  // The wrapped one: indigo cloth, its two corners tied on top.
  const wx = 32;
  const wy = 14;
  g.fillStyle = '#2f4a72';
  g.beginPath();
  g.moveTo(wx - 22, wy + 12);
  g.quadraticCurveTo(wx - 26, wy - 12, wx, wy - 18);
  g.quadraticCurveTo(wx + 26, wy - 12, wx + 22, wy + 12);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(236,230,214,0.55)';
  g.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(wx - 10 + i * 7, wy + 2, 2.4, 0, Math.PI * 2);
    g.stroke();
  }
  oval(g, wx - 6, wy - 22, 7, 4, '#3b5a86', -0.6);
  oval(g, wx + 6, wy - 22, 7, 4, '#3b5a86', 0.6);
  dot(g, wx, wy - 18, 3.4, '#26405f');
}

/** The urojo: yellow and sour, bhajia, potato, a mishkaki skewer, a chili's opinion. */
export function paintUrojo(g: G) {
  const surf = bowl(g, 112, '#e8dcc0', '#c9b898', '#e8b83c');
  oval(g, 0, surf, 44, 9, '#f0c64a');
  const r = new Rng(5);
  // Bhajia: little fried rounds.
  for (const [x, y] of [[-26, -2], [-12, 2], [18, -4], [30, 0]] as const) {
    oval(g, x, surf + y, 8, 5, '#a8632a');
    oval(g, x - 1, surf + y - 1, 5, 3, '#c98a40');
  }
  // Potato cubes, a halved egg, crisps.
  for (let i = 0; i < 4; i++) rr(g, -8 + i * 6, surf - 6 + (i % 2) * 6, 6, 5, 1.4, '#f2dc8a');
  oval(g, 4, surf + 4, 7, 4, '#fbf6e8');
  dot(g, 4, surf + 4, 2.6, '#f2b632');
  for (let i = 0; i < 5; i++) oval(g, -36 + r.next() * 70, surf - 4 + r.next() * 8, 3.5, 1.8, '#ecd27a', r.next() * 3);
  // The skewer across the rim, and the chili that disagrees.
  g.strokeStyle = '#8a6a3c';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-58, surf - 18);
  g.lineTo(46, surf - 30);
  g.stroke();
  for (let i = 0; i < 4; i++) oval(g, -30 + i * 16, surf - 21 - i * 1.8, 6, 5, i % 2 ? '#7a3a1c' : '#8e4822');
  oval(g, 32, surf + 6, 7, 2.6, '#c8361e', -0.3);
  dot(g, -20, surf + 6, 2, '#5e8a3e');
  dot(g, 22, surf - 6, 2, '#5e8a3e');
}

/** Alfio's cannoli, three of them, ends stopped in the gold. */
export function paintCannoli(g: G) {
  const garnish = ['#7fa34a', '#e08a2a', '#3a2418'];
  for (let i = 0; i < 3; i++) {
    const x = -44 + i * 44;
    const y = 4 - (i === 1 ? 10 : 0);
    g.save();
    g.translate(x, y);
    g.rotate(-0.18);
    softShadow(g, 0, 10, 30, 7, 0.35);
    // The shell, blistered gold.
    rr(g, -28, -11, 56, 22, 11, '#b0702e');
    rr(g, -26, -11, 52, 15, 9, '#cf9447');
    for (let k = 0; k < 6; k++) dot(g, -18 + k * 7, -5 + (k % 2) * 6, 1.6, 'rgba(255,224,160,0.6)');
    // Ricotta at both ends, the garnish pressed in.
    for (const side of [-1, 1]) {
      oval(g, side * 28, 0, 8, 11, '#fbf6ea');
      oval(g, side * 29, -2, 5, 7, '#ffffff');
      const c = garnish[i] ?? '#7fa34a';
      for (let k = 0; k < 4; k++) dot(g, side * (30 + (k % 2) * 3), -6 + k * 4, 1.7, c);
    }
    g.restore();
  }
  // A dusting of icing sugar over everything, which is the point.
  const r = new Rng(13);
  for (let i = 0; i < 30; i++) dot(g, -76 + r.next() * 150, -22 + r.next() * 36, 0.9, 'rgba(255,255,255,0.8)');
}

/** Chela's mole negro over chicken, sesame over the mole, rice at the side. */
export function paintMole(g: G) {
  oval(g, 44, 6, 24, 12, '#f2e6c8');
  oval(g, 42, 2, 19, 9, '#fbf3dc');
  oval(g, -12, 4, 58, 20, '#1e1210');
  oval(g, -14, 2, 52, 16, '#2b1a16');
  oval(g, -20, -2, 26, 11, '#3a241e');
  gloss(g, -18, -2, 40, 12, 0.45);
  gloss(g, -2, 4, 28, 8, 0.3);
  const r = new Rng(31);
  for (let i = 0; i < 26; i++) oval(g, -54 + r.next() * 80, -10 + r.next() * 22, 1.6, 0.9, '#f2e2b8', r.next() * 3);
  // A tortilla folded at the rim, and a cempasúchil petal that wandered in.
  g.fillStyle = '#e9d29a';
  g.beginPath();
  g.ellipse(-62, -16, 18, 7, -0.3, 0, Math.PI);
  g.fill();
  oval(g, 20, -16, 4, 2.2, '#f29a1e', 0.6);
}

/** Zuberi's slate: his name, and yours under it, in chalk. */
export function paintSlate(first: string, second: string) {
  return (g: G) => {
    g.save();
    g.translate(0, -8);
    g.rotate(-0.04);
    softShadow(g, 0, 50, 70, 10, 0.4);
    rr(g, -76, -44, 152, 92, 6, '#7a5634');
    rr(g, -70, -38, 140, 80, 3, '#2e3530');
    g.globalAlpha = 0.18;
    rr(g, -60, -10, 110, 10, 3, '#cfd6cf');
    g.globalAlpha = 1;
    g.fillStyle = '#eef0e8';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = "600 24px Caveat, 'Segoe Script', cursive";
    g.fillText(first, 0, -16);
    g.font = "600 22px Caveat, 'Segoe Script', cursive";
    g.globalAlpha = 0.92;
    g.fillText(second, 4, 16);
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(238,240,232,0.6)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-40, 1);
    g.lineTo(44, -1);
    g.stroke();
    g.restore();
  };
}

/** Each coast's soft rain for the plate moment. */
export const PETALS = {
  caleta: ['#f2e6d0', '#e8c86a', '#d36d4a', '#b7d36a'],
  crossing: ['#f8f4e8', '#e8c86a', '#9fc3d6', '#f2e6d0'],
  shionoura: ['#f6d7de', '#f2e27a', '#fbf4ea', '#e9a8b8'],
  busan: ['#f4c6d2', '#fbf1f4', '#e8c86a', '#d98aa0'],
  kerala: ['#f2a21e', '#fbf6ea', '#e8c86a', '#d9601e'],
  zanzibar: ['#d6468a', '#f2e6d0', '#e8c86a', '#c1512f'],
  sicily: ['#f6e27a', '#fbf6ea', '#f2a23a', '#7fa34a'],
  oaxaca: ['#f29a1e', '#d6266e', '#f6c63a', '#fbf1e0'],
} as const;
