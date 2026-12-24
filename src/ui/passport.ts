import { ROUTE } from '../content/route';
import { CHAPTERS, REGION_MAPS } from '../content/world';
import { routeStamps } from './shelfline';
import { ensureCss, paintPaper } from './keepsave';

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
        ? `<div class="jp-stamp" style="--tilt:${stampTilt(i)}deg"><div class="jp-name">${esc(f.name)}</div><div class="jp-hop">${esc(f.hop)}</div></div>`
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

/** The spread as a 1200x800 picture to keep. */
export function paintPassport(frames: PassFrame[], name: string | null): HTMLCanvasElement {
  const W = 1200;
  const H = 800;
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
  g.fillText(`inside the back cover of Nani’s journal${name ? `, carried by ${name}` : ''}`, 70, 132);
  const cols = 4;
  const fw = 240;
  const fh = 160;
  const gx = (W - 140 - cols * fw) / (cols - 1);
  const gy = 28;
  frames.forEach((f, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    // The last row of three sits centred under the four above it.
    const rowN = r === 2 ? frames.length - 8 : cols;
    const ox = (W - (rowN * fw + (rowN - 1) * gx)) / 2;
    const x = ox + c * (fw + gx);
    const y = 170 + r * (fh + gy);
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
    g.save();
    g.translate(cx, cy);
    g.rotate((stampTilt(i) * Math.PI) / 180);
    g.globalCompositeOperation = 'multiply';
    const ink = 'rgba(178,92,58,0.88)';
    g.strokeStyle = ink;
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(-fw / 2 + 18, -fh / 2 + 22, fw - 36, fh - 44, 10);
    g.stroke();
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(-fw / 2 + 11, -fh / 2 + 15, fw - 22, fh - 30, 13);
    g.stroke();
    g.fillStyle = ink;
    const label = f.name.toUpperCase();
    fitFont(g, label, fw - 60, 24, '600 {s}px Fraunces, Georgia, serif');
    g.fillText(label, 0, -12);
    g.fillStyle = 'rgba(138,106,60,0.95)';
    fitFont(g, f.hop, fw - 56, 22, '500 {s}px Caveat, "Segoe Script", cursive');
    g.fillText(f.hop, 0, 22);
    g.restore();
  });
  const n = frames.filter((f) => f.inked).length;
  g.textAlign = 'right';
  g.textBaseline = 'alphabetic';
  g.font = 'italic 20px Literata, Georgia, serif';
  g.fillStyle = '#6f5c40';
  g.fillText(`${n} of ${frames.length} stamped`, W - 70, H - 46);
  g.textAlign = 'left';
  g.font = '500 26px Caveat, "Segoe Script", cursive';
  g.fillStyle = '#8a6a3c';
  g.fillText('say yes to soup', 70, H - 46);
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
  .jp-stamp {
    padding: 5px 8px 4px; border: 2px solid rgba(178,92,58,0.85); outline: 1px solid rgba(178,92,58,0.55);
    outline-offset: 2px; border-radius: 6px; color: #b25c3a; transform: rotate(var(--tilt));
    mix-blend-mode: multiply; max-width: 100%;
  }
  .jp-name { font-family: var(--display); font-weight: 600; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; line-height: 1.15; }
  .jp-hop { font-family: var(--hand); font-size: 13px; line-height: 1.05; color: #8a6a3c; margin-top: 2px; }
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
