import { ROUTE } from '../content/route';
import { CHAPTERS, REGION_MAPS } from '../content/world';
import { routeStamps } from './shelfline';
import { ensureCss, paintFooter, paintPaper } from './keepsave';

/**
 * The stamp passport: the inside back cover of the journal, eleven frames,
 * one per stop on her route, each with the hop that reaches it written in
 * faint pencil. The journey card that flashes on every arrival used to be
 * gone the moment it went; now it shrinks into its frame on the card with a
 * thunk, and the same stamp is inked on this spread for good. Eleven is a
 * collection that can be finished, and two short of the end is a tug.
 *
 * Everything here is derived from the arrival flags the journal already
 * keeps (shelfline's routeStamps, the same rule the title's route dots
 * follow), so a journey walked before the passport existed opens to a
 * spread already stamped as far as it has come.
 */

export type PassFrame = {
  /** The stamp's place name: the ground the journey card announced. */
  name: string;
  /** How that stop is reached, from her route; pencil until it is inked. */
  hop: string;
  inked: boolean;
  /** The furthest stop reached. */
  here: boolean;
};

/** The name a stop's stamp carries: the arrival map's own name, exactly as
 * the journey card prints it; the last stop is simply home. */
export function stampName(i: number): string {
  const stop = ROUTE[i];
  if (!stop) return '';
  if (stop.id === 'home') return stop.name;
  const ch = CHAPTERS[i];
  const map = ch?.arrival?.map ?? ch?.maps[0]?.id;
  return (map && REGION_MAPS[map]?.name) || stop.name;
}

/** The spread as far as this journal has come. */
export function passport(flags: Iterable<string>): PassFrame[] {
  const stamps = routeStamps({ flags: [...flags] });
  return ROUTE.map((stop, i) => ({
    name: stampName(i),
    hop: stop.hop,
    inked: stamps[i]?.stamped === true,
    here: stamps[i]?.here === true,
  }));
}

/** Each frame's stamp lands at its own slight angle, the same every time. */
export const stampTilt = (i: number) => ((i * 37) % 9) - 4;

// ------------------------------------------------------------ each its own

export type StampShape = 'stepped' | 'round' | 'ship' | 'hanko' | 'oval' | 'scallop' | 'rail' | 'arch' | 'hex' | 'sun' | 'plain';

/**
 * Every stop inks its own stamp, the way real ones differ from port to port:
 * a stepped Andean frame in earth red, a round port mark in sea blue, the
 * ship's purple rectangle, a vermilion hanko, Busan's green oval, a scalloped
 * backwater green, an indigo railway ticket with clipped corners, a carved
 * arch in clove brown, a Sicilian hexagon in lemon ochre, a marigold sun, and
 * home in the journal's own terracotta. By route stop.
 */
export const STAMP_STYLE: readonly { shape: StampShape; ink: string }[] = [
  { shape: 'stepped', ink: '#a8442b' },
  { shape: 'round', ink: '#2f5f86' },
  { shape: 'ship', ink: '#5b3f7a' },
  { shape: 'hanko', ink: '#c23b26' },
  { shape: 'oval', ink: '#2e7350' },
  { shape: 'scallop', ink: '#3f6b2c' },
  { shape: 'rail', ink: '#2e3f7c' },
  { shape: 'arch', ink: '#73391c' },
  { shape: 'hex', ink: '#9a6a10' },
  { shape: 'sun', ink: '#c2600f' },
  { shape: 'plain', ink: '#b25c3a' },
];

export const stampStyle = (i: number) => STAMP_STYLE[i] ?? STAMP_STYLE[STAMP_STYLE.length - 1]!;

/** A stamp's outline, centred on (0, 0), filling a w x h box. */
function traceStamp(g: CanvasRenderingContext2D, shape: StampShape, w: number, h: number) {
  const x = -w / 2;
  const y = -h / 2;
  g.beginPath();
  switch (shape) {
    case 'round':
    case 'sun':
      g.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2);
      break;
    case 'oval':
      g.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'hanko':
      g.rect(-h / 2, y, h, h);
      break;
    case 'stepped': {
      const k = Math.min(w, h) * 0.16;
      g.moveTo(x + k, y);
      g.lineTo(x + w - k, y);
      g.lineTo(x + w - k, y + k);
      g.lineTo(x + w, y + k);
      g.lineTo(x + w, y + h - k);
      g.lineTo(x + w - k, y + h - k);
      g.lineTo(x + w - k, y + h);
      g.lineTo(x + k, y + h);
      g.lineTo(x + k, y + h - k);
      g.lineTo(x, y + h - k);
      g.lineTo(x, y + k);
      g.lineTo(x + k, y + k);
      g.closePath();
      break;
    }
    case 'rail': {
      const k = Math.min(w, h) * 0.2;
      g.moveTo(x + k, y);
      g.lineTo(x + w - k, y);
      g.lineTo(x + w, y + k);
      g.lineTo(x + w, y + h - k);
      g.lineTo(x + w - k, y + h);
      g.lineTo(x + k, y + h);
      g.lineTo(x, y + h - k);
      g.lineTo(x, y + k);
      g.closePath();
      break;
    }
    case 'arch':
      g.moveTo(x, y + h);
      g.lineTo(x, y + h * 0.42);
      g.quadraticCurveTo(x, y, 0, y);
      g.quadraticCurveTo(x + w, y, x + w, y + h * 0.42);
      g.lineTo(x + w, y + h);
      g.closePath();
      break;
    case 'hex':
      g.moveTo(x + w * 0.2, y);
      g.lineTo(x + w * 0.8, y);
      g.lineTo(x + w, 0);
      g.lineTo(x + w * 0.8, y + h);
      g.lineTo(x + w * 0.2, y + h);
      g.lineTo(x, 0);
      g.closePath();
      break;
    case 'scallop': {
      const n = 9;
      const m = 5;
      const sw = w / n;
      const sh = h / m;
      g.moveTo(x, y);
      for (let i = 0; i < n; i++) g.quadraticCurveTo(x + sw * (i + 0.5), y - sh * 0.35, x + sw * (i + 1), y);
      for (let i = 0; i < m; i++) g.quadraticCurveTo(x + w + sw * 0.35, y + sh * (i + 0.5), x + w, y + sh * (i + 1));
      for (let i = n; i > 0; i--) g.quadraticCurveTo(x + sw * (i - 0.5), y + h + sh * 0.35, x + sw * (i - 1), y + h);
      for (let i = m; i > 0; i--) g.quadraticCurveTo(x - sw * 0.35, y + sh * (i - 0.5), x, y + sh * (i - 1));
      g.closePath();
      break;
    }
    default:
      g.roundRect(x, y, w, h, Math.min(w, h) * 0.1);
  }
}

/** Fit a stamp's words inside it, stepping the font down. */
function fitIn(g: CanvasRenderingContext2D, text: string, max: number, size: number, face: string) {
  let s = size;
  for (; s > 6; s -= 0.5) {
    g.font = face.replace('{s}', String(s));
    if (g.measureText(text).width <= max) break;
  }
}

/**
 * Stop `i`'s stamp, inked at (cx, cy) in a w x h box at its tilt: its shape
 * twice (a firm inner line, a fine outer one), its place in capitals, and
 * `sub` (the hop) in a hand under it. Painted on its own sheet first, so the
 * ink can skip a little where a real stamp does, then laid on with multiply.
 * `k` is how far it has come down (the postcard's fall); 1 is inked.
 */
export function paintStamp(
  g: CanvasRenderingContext2D,
  i: number,
  o: { name: string; sub: string },
  cx: number,
  cy: number,
  w: number,
  h: number,
  k = 1,
) {
  const { shape, ink } = stampStyle(i);
  const round = shape === 'round' || shape === 'sun';
  const hanko = shape === 'hanko';
  const pad = Math.ceil(Math.max(w, h) * 0.25);
  const sheet = document.createElement('canvas');
  const sc = 2;
  sheet.width = (w + pad * 2) * sc;
  sheet.height = (h + pad * 2) * sc;
  const s = sheet.getContext('2d');
  if (!s) return;
  s.scale(sc, sc);
  s.translate(w / 2 + pad, h / 2 + pad);
  s.strokeStyle = ink;
  s.fillStyle = ink;
  const u = Math.min(w, h) / 72;
  if (shape === 'sun') {
    // The marigold's rays round the rim.
    s.lineWidth = 2 * u;
    const r = Math.min(w, h) / 2;
    for (let a = 0; a < 16; a++) {
      const t = (a / 16) * Math.PI * 2;
      s.beginPath();
      s.moveTo(Math.cos(t) * (r + 2 * u), Math.sin(t) * (r + 2 * u));
      s.lineTo(Math.cos(t) * (r + 8 * u), Math.sin(t) * (r + 8 * u));
      s.stroke();
    }
  }
  if (hanko) {
    traceStamp(s, shape, w, h);
    s.fill();
  } else {
    s.lineWidth = 1.2 * u;
    traceStamp(s, shape, w, h);
    s.stroke();
    s.lineWidth = 2.6 * u;
    traceStamp(s, shape, w * 0.86, h * 0.84);
    s.stroke();
  }
  if (shape === 'ship') {
    // A ship's line of waves along the foot.
    s.lineWidth = 1.4 * u;
    s.beginPath();
    for (let x = -w * 0.3; x < w * 0.3; x += 8 * u) s.quadraticCurveTo(x + 2 * u, h * 0.3 - 3 * u, x + 4 * u, h * 0.3);
    s.stroke();
  }
  s.textAlign = 'center';
  s.textBaseline = 'middle';
  s.fillStyle = hanko ? '#f3e7d2' : ink;
  const inner = (hanko ? h : round ? Math.min(w, h) : w) * (round ? 0.66 : 0.74);
  const label = o.name.toUpperCase();
  fitIn(s, label, inner, 14 * u, '600 {s}px Fraunces, Georgia, serif');
  s.fillText(label, 0, -5 * u);
  fitIn(s, o.sub, inner, 13 * u, '500 {s}px Caveat, "Segoe Script", cursive');
  s.fillText(o.sub, 0, 10 * u);
  // Where the pad was dry: a few specks the ink did not reach.
  s.globalCompositeOperation = 'destination-out';
  let seed = (i + 3) * 7919;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let n = 0; n < 40; n++) {
    s.beginPath();
    s.arc((rnd() - 0.5) * w, (rnd() - 0.5) * h, (0.4 + rnd() * 1.1) * u, 0, Math.PI * 2);
    s.fill();
  }
  const kk = Math.min(1, Math.max(0, k));
  const scale = 1 + (1 - kk) * 0.9;
  g.save();
  g.translate(cx, cy);
  g.rotate((stampTilt(i) * Math.PI) / 180);
  g.scale(scale, scale);
  g.globalAlpha = Math.min(1, kk * 1.4) * 0.9;
  g.globalCompositeOperation = 'multiply';
  g.drawImage(sheet, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2);
  g.restore();
}

/** A stamp as its own small canvas, for a page. */
export function stampCanvas(i: number, o: { name: string; sub: string }, w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, (globalThis.devicePixelRatio as number | undefined) ?? 1);
  cv.width = Math.round(w * 1.3 * dpr);
  cv.height = Math.round(h * 1.4 * dpr);
  cv.style.width = `${Math.round(w * 1.3)}px`;
  const g = cv.getContext('2d');
  if (g) {
    g.scale(dpr, dpr);
    paintStamp(g, i, o, w * 0.65, h * 0.7, w, h);
  }
  return cv;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The strip of eleven frames under the journey card's stamp. `dest` is the
 * stop being arrived at: its frame waits empty, ringed, for the stamp.
 */
export function journeyStripHtml(dest: number, frames: PassFrame[]): string {
  if (dest < 0) return '';
  ensureCss('passport-css', PASSPORT_CSS);
  const cells = frames
    .map((f, i) => {
      const cls = i === dest ? ' dest' : f.inked ? ' inked' : '';
      return `<span class="jc-pf${cls}" style="--tilt:${stampTilt(i)}deg"></span>`;
    })
    .join('');
  return `<div class="jc-pass" aria-hidden="true">${cells}</div>`;
}

/** How long the stamp takes to drop into its frame, ms. */
export const FILE_MS = 420;

/**
 * The card's stamp shrinks into its frame on the strip and lands with a
 * thunk. With reduced motion it does not travel: the frame simply inks.
 */
export function fileJourneyStamp(card: HTMLElement, calm: boolean, thunk: () => void) {
  const stamp = card.querySelector<HTMLElement>('.jc-stamp');
  const frame = card.querySelector<HTMLElement>('.jc-pf.dest');
  if (!stamp || !frame) return;
  const land = () => {
    frame.classList.remove('dest');
    frame.classList.add('inked', 'fresh');
    stamp.style.opacity = '0';
    thunk();
  };
  if (calm) {
    land();
    return;
  }
  const a = stamp.getBoundingClientRect();
  const b = frame.getBoundingClientRect();
  if (a.width < 1 || b.width < 1) {
    land();
    return;
  }
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const s = Math.max(0.05, b.width / a.width);
  stamp.style.transition = `transform ${FILE_MS}ms cubic-bezier(0.55, 0, 0.8, 0.2), opacity 120ms ease ${FILE_MS - 60}ms`;
  stamp.style.transform = `translate(${dx}px, ${dy}px) rotate(${stampTilt(0)}deg) scale(${s})`;
  window.setTimeout(land, FILE_MS);
}

/** The spread itself, for the journal's last tab. */
export function passportHtml(frames: PassFrame[]): string {
  ensureCss('passport-css', PASSPORT_CSS);
  const n = frames.filter((f) => f.inked).length;
  const cells = frames
    .map((f, i) => {
      const body = f.inked
        ? `<div class="jp-stamp" data-stamp="${i}" role="img" aria-label="${esc(f.name)}, ${esc(f.hop)}"></div>`
        : `<div class="jp-pencil">${esc(f.hop)}</div>`;
      return `<div class="jp-frame${f.inked ? ' inked' : ''}${f.here ? ' here' : ''}">${body}</div>`;
    })
    .join('');
  const left = frames.length - n;
  const tally =
    left === 0
      ? 'every frame stamped'
      : `${n} of ${frames.length} stamped &middot; ${left === 1 ? 'one frame' : `${left} frames`} still in pencil`;
  return `<div class="j-pass">
      <div class="jp-head"><span class="j-sub">Inside the back cover, a stamp for every stop:</span><span class="jp-tally">${tally}</span></div>
      <div class="jp-grid">${cells}</div>
      <button class="jp-save" type="button" data-j-act="save-stamps">save this spread as a picture</button>
    </div>`;
}

/** Ink the stamps into the spread once its HTML has landed. */
export function mountPassportArt(root: HTMLElement, frames: PassFrame[]) {
  for (const slot of root.querySelectorAll<HTMLElement>('.jp-stamp[data-stamp]')) {
    const i = Number(slot.dataset.stamp);
    const f = frames[i];
    if (f) slot.appendChild(stampCanvas(i, { name: f.name, sub: f.hop.split(',')[0] ?? f.hop }, 92, 58));
  }
}

/** Fit `text` on one line at most `max` wide by stepping the font down. */
function fitFont(g: CanvasRenderingContext2D, text: string, max: number, size: number, face: string): number {
  let s = size;
  for (; s > 9; s--) {
    g.font = face.replace('{s}', String(s));
    if (g.measureText(text).width <= max) break;
  }
  return s;
}

/** Pencil on one line if it fits at a readable size, else broken in two. */
function pencilLines(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const face = '500 {s}px Caveat, "Segoe Script", cursive';
  if (fitFont(g, text, max, 26, face) >= 22) return [text];
  const words = text.split(' ');
  let best = [text];
  let bestW = Infinity;
  for (let k = 1; k < words.length; k++) {
    const a = words.slice(0, k).join(' ');
    const b = words.slice(k).join(' ');
    g.font = face.replace('{s}', '24');
    const w = Math.max(g.measureText(a).width, g.measureText(b).width);
    if (w < bestW) {
      bestW = w;
      best = [a, b];
    }
  }
  fitFont(g, best[0]!.length > (best[1]?.length ?? 0) ? best[0]! : best[1]!, max, 24, face);
  return best;
}

/** The spread as a picture to keep: wide (1200x800, four across) or tall
 * (1080x1350, three across), with the line that says where to play. */
export function paintPassport(frames: PassFrame[], name: string | null, tall = false): HTMLCanvasElement {
  const W = tall ? 1080 : 1200;
  const H = tall ? 1350 : 800;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return cv;
  paintPaper(g, W, H, 11);
  g.fillStyle = '#2b2118';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.font = '600 38px Fraunces, Georgia, serif';
  g.fillText('Stamps', 70, 96);
  g.font = 'italic 22px Literata, Georgia, serif';
  g.fillStyle = '#5d4b35';
  g.fillText(`inside the back cover of Nani’s journal${name ? `, carried by ${name}` : ''}`, 70, 132, W - 140);
  const cols = tall ? 3 : 4;
  const fw = tall ? 280 : 240;
  const fh = tall ? 200 : 160;
  const gx = (W - 140 - cols * fw) / (cols - 1);
  const gy = tall ? 44 : 28;
  const rows = Math.ceil(frames.length / cols);
  frames.forEach((f, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    // A short last row sits centred under the full ones above it.
    const rowN = r === rows - 1 ? frames.length - (rows - 1) * cols : cols;
    const ox = (W - (rowN * fw + (rowN - 1) * gx)) / 2;
    const x = ox + c * (fw + gx);
    const y = (tall ? 190 : 170) + r * (fh + gy);
    g.save();
    g.setLineDash([7, 6]);
    g.strokeStyle = 'rgba(43,33,24,0.32)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(x, y, fw, fh, 12);
    g.stroke();
    g.restore();
    const cx = x + fw / 2;
    const cy = y + fh / 2;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (!f.inked) {
      g.fillStyle = 'rgba(70,52,34,0.4)';
      const lines = pencilLines(g, f.hop, fw - 30);
      lines.forEach((line, k) => g.fillText(line, cx, cy + (k - (lines.length - 1) / 2) * 28));
      return;
    }
    paintStamp(g, i, { name: f.name, sub: f.hop.split(',')[0] ?? f.hop }, cx, cy, fw - 44, fh - 48);
  });
  const n = frames.filter((f) => f.inked).length;
  g.textAlign = 'right';
  g.textBaseline = 'alphabetic';
  g.font = 'italic 20px Literata, Georgia, serif';
  g.fillStyle = '#6f5c40';
  g.fillText(`${n} of ${frames.length} stamped`, W - 70, H - 58);
  paintFooter(g, W, H, false);
  return cv;
}

/** The spread's and the strip's styles, carried by the module that draws them. */
export const PASSPORT_CSS = `
  .j-pass { flex: 1; min-height: 0; overflow-y: auto; padding-right: 6px; display: flex; flex-direction: column; gap: 10px; }
  .jp-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .jp-head .j-sub { margin: 0; }
  .jp-tally { font-size: var(--fs-125, 12.5px); font-style: italic; color: #6f5c40; }
  .jp-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .jp-frame {
    position: relative; min-height: 64px; border: 1.5px dashed rgba(43,33,24,0.3); border-radius: 8px;
    display: grid; place-items: center; text-align: center; padding: 6px;
  }
  .jp-frame.here { border-color: rgba(193,81,47,0.55); }
  .jp-pencil { font-family: var(--hand); font-size: 15px; line-height: 1.1; color: rgba(70,52,34,0.42); }
  .jp-stamp { mix-blend-mode: multiply; max-width: 100%; line-height: 0; }
  .jp-stamp canvas { max-width: 100%; height: auto; }
  .jp-save {
    align-self: flex-start; font: italic var(--fs-125, 12.5px) Literata, Georgia, serif; color: #5d4b35;
    background: rgba(43,33,24,0.06); border: 1.5px solid rgba(43,33,24,0.3); border-radius: 14px; padding: 3px 12px; cursor: pointer;
  }
  .jp-save:hover { background: rgba(43,33,24,0.12); }
  @media (max-width: 560px) { .jp-grid { grid-template-columns: repeat(3, 1fr); } }

  #journeycard .jc-pass { display: flex; gap: 7px; justify-content: center; margin-top: 26px; }
  #journeycard .jc-pf {
    width: 24px; height: 16px; border: 1.5px dashed rgba(232,220,196,0.32); border-radius: 3px;
  }
  #journeycard .jc-pf.inked { border: 2px solid rgba(217,146,106,0.85); transform: rotate(var(--tilt)); }
  #journeycard .jc-pf.dest { border: 1.5px dashed rgba(217,146,106,0.9); box-shadow: 0 0 0 3px rgba(217,146,106,0.16); }
  #journeycard .jc-pf.fresh { animation: jcThunk 0.28s ease-out; background: rgba(217,146,106,0.22); }
  @keyframes jcThunk { 0% { transform: scale(1.6) rotate(var(--tilt)); } 60% { transform: scale(0.9) rotate(var(--tilt)); } 100% { transform: scale(1) rotate(var(--tilt)); } }
  @media (prefers-reduced-motion: reduce) { #journeycard .jc-pf.fresh { animation: none; } }
  body.reduce-motion #journeycard .jc-pf.fresh { animation: none; }
`;
