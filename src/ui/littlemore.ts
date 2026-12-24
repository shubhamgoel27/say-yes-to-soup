import { ROUTE } from '../content/route';

/**
 * "The little more": the extra given freely has a name in every place she
 * walked, and the road keeps handing it over. Yapa on the coast, deom at the
 * fish stall, pilón in the valley market. Old Man Cho says it plainly ("One
 * thing, many aprons. Keep counting the names."), so the journal keeps the
 * count: one slot per stop on her route, each inked in when the page that
 * carries that place's word fills. Nothing new is stored; a slot is its
 * page, and a journey written before this page existed opens it already
 * filled as far as it has come.
 */

export type LittleMore = {
  /** Index into ROUTE: the stop this name belongs to. */
  stop: number;
  /** The journal page whose filling inks the slot. */
  page: string;
  /** The name itself, as it is said there. */
  word: string;
  /** A few words in the journal's hand. */
  gloss: string;
  /** A second name the same place gives the same thing, when it has one. */
  also?: { page: string; word: string };
};

export const LITTLE_MORE: readonly LittleMore[] = [
  { stop: 0, page: 'customs.ayni', word: 'ayni', gloss: 'help lent between equals, and it comes back' },
  { stop: 1, page: 'words.yapa', word: 'yapa', gloss: 'the extra in the bag, never asked for, never mentioned' },
  { stop: 2, page: 'words.kainna', word: 'kain na', gloss: 'come and eat, whoever is standing in the door' },
  { stop: 3, page: 'customs.omiyage', word: 'omiyage', gloss: 'the place, carried back in small wrapped portions' },
  {
    stop: 4,
    page: 'words.deom',
    word: 'deom',
    gloss: 'one fish too many, and an insulted look if you count',
    also: { page: 'words.jeong', word: 'jeong' },
  },
  { stop: 5, page: 'dishes.sadya', word: 'mathi', gloss: 'enough; said three times before anyone believes it' },
  { stop: 6, page: 'customs.thodaaur', word: 'thoda aur', gloss: 'a little more; the first no is never accepted' },
  { stop: 7, page: 'words.karibu', word: 'karibu', gloss: 'come near; offered with food, shade, and no exit' },
  { stop: 8, page: 'customs.pranzo', word: 'pranzo', gloss: 'refusing a second helping is permitted; succeeding is not' },
  {
    stop: 9,
    page: 'customs.pilon',
    word: 'pilón',
    gloss: 'a fistful of cacao on top, no eye contact, no charge',
    also: { page: 'words.guelaguetza', word: 'guelaguetza' },
  },
  { stop: 10, page: 'words.elsewhere', word: 'say yes to soup', gloss: 'her whole instruction; the rest follows' },
];

/** The name a freshly filled page gives the little more, if it carries one. */
export function littleMoreWord(page: string): string | null {
  for (const m of LITTLE_MORE) {
    if (m.page === page) return m.word;
    if (m.also?.page === page) return m.also.word;
  }
  return null;
}

/** How many places have given their name so far. */
export function littleMoreCount(hasPage: (id: string) => boolean): number {
  return LITTLE_MORE.filter((m) => hasPage(m.page) || (m.also && hasPage(m.also.page))).length;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The page itself. A slot whose place the journey has reached but whose
 * name has not been heard shows the place and a pencil line; a place not yet
 * reached is only a line, so nothing is spoiled the route does not already
 * show. `reached(i)` says whether stop i has been set foot in.
 */
export function littleMoreHtml(hasPage: (id: string) => boolean, reached: (i: number) => boolean): string {
  const n = littleMoreCount(hasPage);
  const rows = LITTLE_MORE.map((m) => {
    const place = ROUTE[m.stop]?.name ?? '';
    const words = [hasPage(m.page) ? m.word : null, m.also && hasPage(m.also.page) ? m.also.word : null].filter(
      (w): w is string => !!w,
    );
    if (words.length === 0) {
      return `<div class="lm-row blank"><span class="lm-place">${reached(m.stop) ? esc(place) : '&nbsp;'}</span><span class="lm-line"></span></div>`;
    }
    return `<div class="lm-row"><span class="lm-place">${esc(place)}</span><span class="lm-word">${words.map(esc).join(', ')}</span><span class="lm-gloss">${esc(m.gloss)}</span></div>`;
  }).join('');
  return `<div class="j-title">The little more</div>
    <div class="j-sub">The extra given freely has a name in every place. One thing, many aprons: ${n} of ${LITTLE_MORE.length} names so far.</div>
    <div class="lm-list">${rows}</div>`;
}

export const LITTLE_MORE_CSS = `
  .j-item.j-more { font-style: italic; color: #8a5a2c; }
  .j-item.j-more.sel { color: #6e3f18; }
  .lm-list { display: grid; gap: 5px; margin-top: 6px; }
  .lm-row { display: grid; grid-template-columns: 7.2em 1fr; column-gap: 10px; align-items: baseline; }
  .lm-place { font-family: var(--display); font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #8a6a3c; grid-row: span 2; padding-top: 3px; }
  .lm-word { font-family: var(--hand); font-size: 21px; line-height: 1; color: #2b2118; }
  .lm-gloss { grid-column: 2; font-size: var(--fs-125, 12.5px); font-style: italic; color: #5d4b35; line-height: 1.25; }
  .lm-row.blank .lm-place { color: rgba(138,106,60,0.55); grid-row: auto; }
  .lm-line { border-bottom: 1.5px dashed rgba(43,33,24,0.22); height: 14px; }
`;
