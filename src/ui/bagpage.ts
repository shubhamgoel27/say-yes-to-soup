import { ROUTE } from '../content/route';
import { charmsHeld } from '../art/charms';
import { stampName } from './passport';
import { POSTCARD_LINES, frontsFor, paintFront, postcardsIn } from './postcards';

/**
 * The q'epi, opened: what rides in the bag on the traveler's back. Her
 * postcards in the top pocket, in the order she sent them; yours on top of
 * hers, one for each chapter you wrote home from; and the small things the
 * road hung on the straps, each with a line in her voice. A page to look at,
 * not to manage: nothing here can be dropped, sorted or spent.
 */

/** Her four cards, as the bag's own look tells them, and the flag that
 * says that look has been taken. */
const HERS: { flag: string; card: string }[] = [
  { flag: 'bag.card1', card: 'a camel she never met, mid-opinion; the camel started it' },
  { flag: 'bag.card2', card: 'a sea the color of a bruise; “Cold is a rumor,” she lied' },
  { flag: 'bag.card3', card: '“Eat first, ask after,” in six languages' },
  { flag: 'bag.done', card: 'the last ones, no longer from elsewhere' },
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function bagHtml(flags: ReadonlySet<string>): string {
  const hers = HERS.map((h, i) =>
    flags.has(h.flag)
      ? `<li class="bg-her" style="--tilt:${[-2, 1.5, -1, 2][i]}deg">${esc(h.card)}</li>`
      : `<li class="bg-her unread" style="--tilt:${[-2, 1.5, -1, 2][i]}deg">still in the pocket, unread</li>`,
  ).join('');
  const mine = postcardsIn(flags);
  const yours = mine.length
    ? mine
        .map((w) => {
          const stop = ROUTE.findIndex((s) => s.id === w.chapter);
          const line = POSTCARD_LINES[w.chapter]?.[w.line] ?? '';
          return `<li class="bg-mine"><canvas class="bg-front" width="180" height="120" data-pc="${w.chapter}"></canvas>
            <div><div class="bg-place">${esc(stampName(stop))}</div><div class="bg-line">${esc(line)}</div>
            <button type="button" class="jp-save" data-j-act="save-postcard:${w.chapter}">save it as a picture</button></div></li>`;
        })
        .join('')
    : `<li class="bg-none">None of yours yet. At the close of a chapter, the journal offers you a card.</li>`;
  const charms = charmsHeld(flags);
  const straps = charms.length
    ? `<div class="jt-k">on the straps</div><ul class="bg-charms">${charms
        .map((c) => `<li><span class="bg-cname">${esc(c.name)}</span><span class="bg-cline">${esc(c.line)}</span></li>`)
        .join('')}</ul>`
    : '';
  return `<div class="j-bag">
      <div class="j-sub">The q&rsquo;epi on your back, opened on the journal&rsquo;s table:</div>
      <div class="jt-k">her postcards, top pocket</div>
      <ul class="bg-hers">${hers}</ul>
      <div class="jt-k">yours, on top of hers</div>
      <ul class="bg-yours">${yours}</ul>
      ${straps}
    </div>`;
}

/** Paint the fronts of your cards once the page's HTML has landed. */
export function mountBagArt(root: HTMLElement, hasPage: (id: string) => boolean, flags: ReadonlySet<string>) {
  const mine = new Map(postcardsIn(flags).map((w) => [w.chapter, w] as const));
  for (const cv of root.querySelectorAll<HTMLCanvasElement>('canvas.bg-front')) {
    const w = mine.get(cv.dataset.pc ?? '');
    const g = cv.getContext('2d');
    if (!w || !g) continue;
    const fronts = frontsFor(w.chapter, hasPage);
    const spec = fronts[w.front] ?? fronts[0];
    if (spec) paintFront(g, spec, stampName(ROUTE.findIndex((s) => s.id === w.chapter)), 0, 0, 180, 120);
  }
}

export const BAG_CSS = `
  .j-bag { flex: 1; min-height: 0; overflow-y: auto; padding-right: 8px; }
  .j-bag ul { list-style: none; margin: 4px 0 12px; padding: 0; }
  .bg-hers { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .bg-her {
    font-family: var(--hand); font-size: 15px; line-height: 1.1; color: #43331f; background: #f6eedc;
    border: 1px solid rgba(43,33,24,0.25); padding: 8px 8px 10px; min-height: 52px; transform: rotate(var(--tilt));
    box-shadow: 0 2px 4px rgba(30,20,10,0.18);
  }
  .bg-her.unread { color: rgba(70,52,34,0.45); font-style: italic; background: #efe4cc; }
  .bg-yours { display: grid; gap: 10px; }
  .bg-mine { display: grid; grid-template-columns: 120px 1fr; gap: 12px; align-items: center; }
  .bg-front { width: 120px; aspect-ratio: 3 / 2; box-shadow: 0 2px 6px rgba(30,20,10,0.3); transform: rotate(-1.5deg); }
  .bg-place { font-family: var(--display); font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #8a6a3c; }
  .bg-line { font-family: var(--hand); font-size: 18px; line-height: 1.15; color: #2b2118; margin: 2px 0 4px; }
  .bg-none { font-style: italic; color: #6f5c40; font-size: var(--fs-13, 13px); }
  .bg-charms { display: grid; gap: 6px; }
  .bg-charms li { display: grid; gap: 1px; }
  .bg-cname { font-size: var(--fs-13, 13px); color: #43331f; }
  .bg-cline { font-family: var(--hand); font-size: 17px; color: #6a4c2e; line-height: 1.1; }
  @media (max-width: 560px) { .bg-hers { grid-template-columns: repeat(2, 1fr); } }
`;
