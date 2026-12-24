/**
 * The 1975 telegram is not a letter from a friend, so it does not look like
 * one: a yellowed Telégrafos form, the words struck on paper tape and pasted
 * on in strips, revealed a strip at a time with a typebar tick per word, the
 * music cut away under it. Space while it is still coming lays every strip
 * down at once (Space always skips); the next Space puts the form down.
 *
 * The form is built from the letter's own body: its first line is the
 * office header, the rest are the pasted strips.
 */

/** ms between words on one strip, and the breath before each new strip. */
export const TELEGRAM_TIMING = { word: 110, strip: 420 } as const;

export function telegramHtml(body: string[], sign: string): string {
  const [head, ...strips] = body;
  const strip = (line: string) =>
    `<p class="tg-strip">${line
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => `<span class="tg-w">${w}</span>`)
      .join(' ')}</p>`;
  return `
    <div class="letter-fold">
      <div class="letter-paper telegram">
        <div class="tg-head"><span>TELÉGRAFOS NACIONALES</span><span class="tg-no">Nº 4471</span></div>
        <div class="tg-office">${head ?? ''}</div>
        <div class="tg-body">${strips.map(strip).join('')}</div>
        <p class="letter-sign tg-sign">${sign}</p>
        <div class="letter-hint">&nbsp;</div>
      </div>
    </div>`;
}

/** Reveal the strips word by word; returns a handle that can finish early. */
export function revealTelegram(
  root: HTMLElement,
  onWord: () => void,
  calm: boolean,
  hint: string,
): { finish(): boolean; done(): boolean } {
  const words = [...root.querySelectorAll<HTMLElement>('.tg-w')];
  const hintEl = root.querySelector<HTMLElement>('.letter-hint');
  const timers: number[] = [];
  let shown = 0;
  const showHint = () => {
    if (hintEl) hintEl.textContent = hint;
  };
  const all = () => {
    for (const w of words) w.classList.add('on');
    shown = words.length;
    showHint();
  };
  if (calm) {
    all();
  } else {
    let t = 500;
    let prevStrip: Element | null = null;
    for (const w of words) {
      const s = w.parentElement;
      if (prevStrip && s !== prevStrip) t += TELEGRAM_TIMING.strip;
      prevStrip = s;
      timers.push(
        window.setTimeout(() => {
          w.classList.add('on');
          s?.classList.add('on');
          shown++;
          onWord();
          if (shown >= words.length) showHint();
        }, t),
      );
      t += TELEGRAM_TIMING.word;
    }
  }
  return {
    finish() {
      if (shown >= words.length) return false;
      for (const id of timers) window.clearTimeout(id);
      for (const w of words) w.parentElement?.classList.add('on');
      all();
      return true;
    },
    done: () => shown >= words.length,
  };
}
