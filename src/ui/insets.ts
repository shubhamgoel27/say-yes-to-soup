/**
 * The phone's own furniture, read from CSS: env(safe-area-inset-*) has no
 * JavaScript accessor, so a hidden probe carries it as padding and the
 * value is re-read whenever the window turns. Zero on every desk.
 */

export type Insets = { top: number; right: number; bottom: number; left: number };

let probe: HTMLElement | null = null;
let inset: Insets | null = null;

function measure(): void {
  if (!probe) return;
  const cs = getComputedStyle(probe);
  const px = (v: string) => Number.parseFloat(v) || 0;
  inset = { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
}

/** All four safe-area insets in CSS px (the notch, the home indicator). */
export function safeInsets(): Insets {
  if (inset) return inset;
  if (typeof document === 'undefined' || !document.body) return { top: 0, right: 0, bottom: 0, left: 0 };
  probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
    'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.appendChild(probe);
  measure();
  window.addEventListener('resize', measure);
  return inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
}

/** The bottom safe-area inset in CSS px (the home indicator's strip). */
export function safeBottom(): number {
  return safeInsets().bottom;
}

/**
 * How far (CSS px) the view must rise so feet drawn at `feetY` stand above
 * the home indicator, with `air` px to spare. Pure, for the tests.
 */
export function homeBarLift(feetY: number, innerH: number, inset: number, air = 4): number {
  if (inset <= 0) return 0;
  return Math.max(0, feetY - (innerH - inset - air));
}
