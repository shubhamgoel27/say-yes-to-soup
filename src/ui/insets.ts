/**
 * The phone's own furniture, read from CSS: env(safe-area-inset-*) has no
 * JavaScript accessor, so a hidden probe carries it as padding and the
 * value is re-read whenever the window turns. Zero on every desk.
 */

let probe: HTMLElement | null = null;
let bottom = -1;

function measure(): void {
  if (!probe) return;
  bottom = Number.parseFloat(getComputedStyle(probe).paddingBottom) || 0;
}

/** The bottom safe-area inset in CSS px (the home indicator's strip). */
export function safeBottom(): number {
  if (bottom >= 0) return bottom;
  if (typeof document === 'undefined' || !document.body) return 0;
  probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(probe);
  measure();
  window.addEventListener('resize', measure);
  return bottom;
}

/**
 * How far (CSS px) the view must rise so feet drawn at `feetY` stand above
 * the home indicator, with `air` px to spare. Pure, for the tests.
 */
export function homeBarLift(feetY: number, innerH: number, inset: number, air = 4): number {
  if (inset <= 0) return 0;
  return Math.max(0, feetY - (innerH - inset - air));
}
