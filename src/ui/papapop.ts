import { TILE } from '../engine/config';
import { paintPapa } from '../art/papas';

/**
 * The dig, made physical. Space on a mound kicks up dirt, the papa pops out
 * in a short arc and the traveler holds it up over their head while Justina
 * names it; when her line closes it hops onto its stone on the pirca, where
 * the row of five keeps growing for the rest of the game (the stones are a
 * chapter dressing on `papa.N`). Under a second of motion each way, nothing
 * waits on it, and with reduced motion the papa is simply held, then shelved.
 */

/** Where papa `i` sits on the pirca: the dressing cells in content/dev. */
export function shelfCell(i: number): [number, number] {
  return [30 + i, 20];
}

/** The flag that puts papa `i` on its stone. */
export const shelfFlag = (i: number) => `papa.${i + 1}`;

/** The papas dug but not yet on the wall and not in flight: an old journey
 * dug before the row was drawn, or a tab closed mid-hop. They go straight up. */
export function papasOwed(has: (f: string) => boolean, digFlags: string[], inFlight: number | null): number[] {
  const owed: number[] = [];
  digFlags.forEach((f, i) => {
    if (has(f) && !has(shelfFlag(i)) && i !== inFlight) owed.push(i);
  });
  return owed;
}

const POP = 0.38;
const HOP = 0.55;

type Flight = {
  i: number;
  /** The narration this papa is held up for. */
  node: string;
  /** Where it came out of the ground, world px. */
  from: [number, number];
  phase: 'pop' | 'hold' | 'hop';
  t: number;
  /** The hop's start, world px (the hands, wherever they were). */
  hopFrom: [number, number];
};

export class PapaPop {
  private flight: Flight | null = null;

  constructor(
    private calm: () => boolean,
    /** The papa reached its stone. */
    private land: (i: number) => void,
  ) {}

  /** The papa in the air or in the hands, if any. */
  get inFlight(): number | null {
    return this.flight?.i ?? null;
  }

  /** True while the traveler holds a papa up (the raised-arm pose). */
  get holding(): boolean {
    return this.flight?.phase === 'pop' || this.flight?.phase === 'hold';
  }

  /** A papa comes out of the mound at `cell` for narration `node`. */
  start(i: number, cell: [number, number], node: string) {
    // One papa at a time: a second dig before the first hopped sends the
    // first straight to its stone.
    if (this.flight) this.land(this.flight.i);
    const from: [number, number] = [cell[0] * TILE + TILE / 2, cell[1] * TILE + TILE - 4];
    this.flight = { i, node, from, phase: this.calm() ? 'hold' : 'pop', t: 0, hopFrom: from };
  }

  /**
   * `talkNode` is the conversation on screen (state.talk). The papa is held
   * while its own narration is up and hops once that narration has closed;
   * `hands` is the point above the traveler's head, world px.
   */
  update(dt: number, talkNode: string | null, hands: [number, number]) {
    const f = this.flight;
    if (!f) return;
    f.t += dt;
    if (f.phase === 'pop' && f.t >= POP) {
      f.phase = 'hold';
      f.t = 0;
    }
    if (f.phase === 'hold' && f.t > 0.3 && talkNode !== f.node) {
      if (this.calm()) {
        this.flight = null;
        this.land(f.i);
        return;
      }
      f.phase = 'hop';
      f.t = 0;
      f.hopFrom = hands;
    }
    if (f.phase === 'hop' && f.t >= HOP) {
      this.flight = null;
      this.land(f.i);
    }
  }

  /** Put any papa in flight down at once (a map change, a reload of state). */
  settle() {
    const f = this.flight;
    if (!f) return;
    this.flight = null;
    this.land(f.i);
  }

  /**
   * Draw the papa in flight, and the soft ring round a mound underfoot (the
   * mound draws under the traveler's feet and read as already dug).
   */
  draw(
    ctx: CanvasRenderingContext2D,
    toScreen: (wx: number, wy: number) => [number, number],
    scale: number,
    hands: [number, number],
    underfoot: [number, number] | null,
    time: number,
    /** The traveler's skin, for the two hands that hold the papa up. */
    skin = '#d8a06c',
  ) {
    if (underfoot) {
      const [x, y] = toScreen(underfoot[0] * TILE + TILE / 2, underfoot[1] * TILE + TILE - 3);
      const pulse = this.calm() ? 0.5 : 0.5 + Math.sin(time * 3.4) * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.55 + pulse * 0.3;
      ctx.strokeStyle = '#f2e6d0';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = this.calm() ? 0 : -time * 8;
      ctx.beginPath();
      ctx.ellipse(x, y, TILE * scale * 0.42, TILE * scale * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const f = this.flight;
    if (!f) return;
    let wx: number;
    let wy: number;
    let squash = 1;
    let spin = 0;
    if (f.phase === 'pop') {
      const k = Math.min(1, f.t / POP);
      wx = f.from[0] + (hands[0] - f.from[0]) * k;
      wy = f.from[1] + (hands[1] - f.from[1]) * k - Math.sin(Math.PI * k) * 14;
      spin = (1 - k) * 4;
    } else if (f.phase === 'hold') {
      // Caught: a squash as it lands in the hands, then held up, proud.
      wx = hands[0];
      wy = hands[1] - (this.calm() ? 0 : Math.sin(f.t * 2.4) * 0.6);
      squash = this.calm() ? 1 : 1 + Math.max(0, 0.22 - f.t) * 1.4;
    } else {
      const k = Math.min(1, f.t / HOP);
      const [tx, ty] = shelfCell(f.i);
      const to: [number, number] = [tx * TILE + TILE / 2, ty * TILE + 6];
      const e = k * k * (3 - 2 * k);
      wx = f.hopFrom[0] + (to[0] - f.hopFrom[0]) * e;
      wy = f.hopFrom[1] + (to[1] - f.hopFrom[1]) * e - Math.sin(Math.PI * k) * 12;
      spin = Math.sin(Math.PI * k) * 0.5;
    }
    const [sx, sy] = toScreen(wx, wy);
    if (f.phase === 'hold') {
      // Two hands under it, the way anyone shows off a potato.
      const hw = scale * 1.7;
      for (const side of [-1, 1]) {
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.ellipse(sx + side * hw * 2.3, sy + hw * 0.9, hw, hw * 0.8, side * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,26,16,0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(spin);
    ctx.scale(squash, 1 / squash);
    // A dark rim of soil round it: the golden puma maki held over a golden
    // chullo read as a hat ornament until it had an edge of its own.
    ctx.shadowColor = 'rgba(30,17,7,0.85)';
    ctx.shadowBlur = scale * 2.2;
    paintPapa(ctx, f.i, 0, 0, scale * 0.36, false);
    ctx.restore();
  }
}
