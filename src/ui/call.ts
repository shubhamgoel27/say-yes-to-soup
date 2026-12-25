/**
 * Someone calling out to you from somewhere you cannot see yet: a speech
 * bubble at the edge of the frame nearest them, its tail pointing their way,
 * or over their head once they are in view. Rosa uses it in the first
 * minute, so the soup is a voice before it is a place.
 *
 * Driven by the game's dt; reduced motion drops the bob and the pop.
 */

/** Seconds a call stays up. */
export const CALL_SECONDS = 2.8;

/**
 * Where the bubble sits for a speaker at (x, y) in a w x h frame: on them
 * when they are inside the margin, else pinned to the nearest edge on the
 * line from the frame's middle toward them. `edge` is false on screen.
 */
export function callPlace(x: number, y: number, w: number, h: number, margin: number): { x: number; y: number; edge: boolean; angle: number } {
  const cx = w / 2;
  const cy = h / 2;
  const inside = x >= margin && x <= w - margin && y >= margin && y <= h - margin;
  const angle = Math.atan2(y - cy, x - cx);
  if (inside) return { x, y, edge: false, angle };
  // Scale the ray from the middle until it meets the inset rectangle.
  const dx = x - cx;
  const dy = y - cy;
  const sx = dx === 0 ? Infinity : (w / 2 - margin) / Math.abs(dx);
  const sy = dy === 0 ? Infinity : (h / 2 - margin) / Math.abs(dy);
  const s = Math.min(sx, sy, 1);
  return { x: cx + dx * s, y: cy + dy * s, edge: true, angle };
}

/** A rectangle in the layer's pixels. */
export type Room = { left: number; top: number; right: number; bottom: number };

/**
 * Keep a bubble whose bottom middle is at (x, y), `w` x `h`, wholly inside
 * `room`. It used to be placed by its middle alone, so a speaker near the
 * left edge had half her name cut off by the glass (r3, Rosa upright).
 * A bubble wider than the room sits in its middle.
 */
export function clampCall(x: number, y: number, w: number, h: number, room: Room): [number, number] {
  const cx = room.right - room.left <= w ? (room.left + room.right) / 2 : Math.min(Math.max(x, room.left + w / 2), room.right - w / 2);
  const cy = Math.min(Math.max(y, room.top + h), room.bottom);
  return [cx, cy];
}

const CSS = `
.call-out { position: absolute; pointer-events: none; transform: translate(-50%, -100%); white-space: nowrap;
  padding: 5px 12px 6px; border: 2px solid var(--ink, #2b2118); border-radius: 14px; background: #f8efdc;
  color: var(--ink, #2b2118); font: italic 600 calc(17px * var(--ui-k, 1))/1.15 Literata, Georgia, serif;
  box-shadow: 2px 3px 0 rgba(43,33,24,0.35); opacity: 0; }
.call-out b { font-style: normal; font-family: var(--display, Fraunces, serif); font-size: 0.82em; letter-spacing: 0.04em;
  margin-right: 6px; color: #8a3a2e; }
.call-out i.call-tail { position: absolute; width: 12px; height: 12px; background: #f8efdc; font-style: normal;
  border-right: 2px solid var(--ink, #2b2118); border-bottom: 2px solid var(--ink, #2b2118); }
`;

export class CallOut {
  private el: HTMLElement;
  private tail: HTMLElement;
  private text: HTMLElement;
  private t = -1;

  constructor(
    private layer: HTMLElement,
    private calm: () => boolean,
    /** The safe part of the layer a bubble must stay inside; the whole layer if absent. */
    private room?: () => Room,
  ) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.el = document.createElement('div');
    this.el.className = 'call-out';
    this.el.setAttribute('aria-hidden', 'true');
    this.text = document.createElement('span');
    this.tail = document.createElement('i');
    this.tail.className = 'call-tail';
    this.el.append(this.text, this.tail);
    layer.appendChild(this.el);
  }

  get showing(): boolean {
    return this.t >= 0;
  }

  /** Call out `line`, signed `who`. */
  show(who: string, line: string) {
    this.text.replaceChildren();
    const b = document.createElement('b');
    b.textContent = who;
    this.text.append(b, line);
    this.t = 0;
  }

  hide() {
    this.t = -1;
    this.el.style.opacity = '0';
  }

  /** `at` is the speaker's head in layer pixels. */
  tick(dt: number, at: [number, number]) {
    if (this.t < 0) return;
    this.t += dt;
    if (this.t >= CALL_SECONDS) {
      this.hide();
      return;
    }
    const r = this.layer.getBoundingClientRect();
    const p = callPlace(at[0], at[1], r.width, r.height, 70);
    const calm = this.calm();
    const t = this.t;
    const a = t < 0.15 ? t / 0.15 : t > CALL_SECONDS - 0.4 ? (CALL_SECONDS - t) / 0.4 : 1;
    const pop = calm ? 1 : t < 0.18 ? 0.85 + 0.15 * Math.sin((t / 0.18) * (Math.PI / 2)) * 1.08 : 1;
    const bob = calm ? 0 : Math.sin(t * 7) * 1.5;
    // On screen it rides over their head; at an edge it leans in from there.
    // Either way the whole bubble stays on the glass, clear of the notch and the pad.
    const room = this.room?.() ?? { left: 0, top: 0, right: r.width, bottom: r.height };
    const [left, top] = clampCall(p.edge ? p.x : at[0], p.edge ? p.y + 14 : at[1] - 4, this.el.offsetWidth, this.el.offsetHeight, room);
    this.el.style.left = `${left.toFixed(1)}px`;
    this.el.style.top = `${(top + bob).toFixed(1)}px`;
    this.el.style.opacity = a.toFixed(3);
    this.el.style.transform = `translate(-50%, -100%) scale(${pop.toFixed(3)})`;
    // The tail points at the speaker: under the bubble when over them,
    // otherwise on the side they are on.
    const tail = this.tail.style;
    const down = !p.edge || Math.sin(p.angle) > 0.5;
    const up = p.edge && Math.sin(p.angle) < -0.5;
    tail.left = tail.right = tail.top = tail.bottom = '';
    // A bubble held in from the edge keeps its tail over the speaker.
    const half = Math.max(0, this.el.offsetWidth / 2 - 16);
    const tailX = `calc(50% - 7px + ${Math.max(-half, Math.min(half, at[0] - left)).toFixed(1)}px)`;
    if (down) {
      tail.left = tailX;
      tail.bottom = '-8px';
      tail.transform = 'rotate(45deg)';
    } else if (up) {
      tail.left = tailX;
      tail.top = '-8px';
      tail.transform = 'rotate(-135deg)';
    } else if (Math.cos(p.angle) < 0) {
      tail.left = '-8px';
      tail.top = 'calc(50% - 7px)';
      tail.transform = 'rotate(135deg)';
    } else {
      tail.right = '-8px';
      tail.top = 'calc(50% - 7px)';
      tail.transform = 'rotate(-45deg)';
    }
  }
}
