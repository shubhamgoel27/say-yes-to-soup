import { ROUTE } from '../content/route';
import { charmsHeld } from '../art/charms';
import { stampName } from './passport';
import { makeHerBack, makeHerCard } from '../art/hercards';
import { POSTCARD_LINES, frontOf, paintFront, postcardsIn, printPlace } from './postcards';
import { paintPrint, printImage, printTitle, printsIn, printsReady } from './keepcopy';
import { prefersShare } from './keepsave';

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

/** Which of her four cards have been looked at, as the bag's look tells it. */
export function herCardsRead(flags: ReadonlySet<string>): boolean[] {
  return HERS.map((h) => flags.has(h.flag));
}

export function bagHtml(flags: ReadonlySet<string>): string {
  // Her cards are painted like yours, only older; one not yet looked at
  // shows its back.
  const hers = HERS.map((h, i) => {
    const read = flags.has(h.flag);
    return `<li class="bg-her${read ? '' : ' unread'}" style="--tilt:${[-2, 1.5, -1, 2][i]}deg">
        <canvas class="bg-hcard" width="300" height="200" data-her="${read ? i : 'back'}"></canvas>
        <div class="bg-hcap">${read ? esc(h.card) : 'still in the pocket, unread'}</div></li>`;
  }).join('');
  // A phone sends a card on; a desk saves it.
  const save = prefersShare() ? 'send it on' : 'save it as a picture';
  const mine = postcardsIn(flags);
  const cards = mine.map((w) => {
    const stop = ROUTE.findIndex((s) => s.id === w.chapter);
    const line = POSTCARD_LINES[w.chapter]?.[w.line] ?? '';
    return `<li class="bg-mine"><canvas class="bg-front" width="180" height="120" data-pc="${w.chapter}"></canvas>
            <div><div class="bg-place">${esc(stampName(stop))}</div><div class="bg-line">${esc(line)}</div>
            <button type="button" class="jp-save" data-j-act="save-postcard:${w.chapter}">${save}</button></div></li>`;
  });
  // The prints kept from the finishes, newest first.
  const prints = printsIn(flags)
    .reverse()
    .map(
      (p) => `<li class="bg-mine bg-kept"><canvas class="bg-print" width="200" height="180" data-print="${p.id}"></canvas>
            <div><div class="bg-place">${esc(printPlace(p))} &middot; a print you kept</div><div class="bg-line">${esc(printTitle(p.key))}</div>
            <button type="button" class="jp-save" data-j-act="save-print:${p.id}">${save}</button></div></li>`,
    );
  const yours = cards.length || prints.length
    ? [...cards, ...prints].join('')
    : `<li class="bg-none">None of yours yet. At the close of a chapter, the journal offers you a card; at a finish worth keeping, K keeps a copy.</li>`;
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

/** Paint her cards, the fronts of yours and your prints once the page's
 * HTML has landed; prints still coming in from storage paint when they do. */
export function mountBagArt(root: HTMLElement, hasPage: (id: string) => boolean, flags: ReadonlySet<string>) {
  for (const cv of root.querySelectorAll<HTMLCanvasElement>('canvas.bg-hcard')) {
    const art = cv.dataset.her === 'back' ? makeHerBack() : makeHerCard(Number(cv.dataset.her));
    if (art) cv.getContext('2d')?.drawImage(art, 0, 0, cv.width, cv.height);
  }
  const paintCards = () => {
    const mine = new Map(postcardsIn(flags).map((w) => [w.chapter, w] as const));
    for (const cv of root.querySelectorAll<HTMLCanvasElement>('canvas.bg-front')) {
      const w = mine.get(cv.dataset.pc ?? '');
      const g = cv.getContext('2d');
      if (!w || !g) continue;
      paintFront(g, frontOf(w, hasPage, flags), stampName(ROUTE.findIndex((s) => s.id === w.chapter)), 0, 0, 180, 120);
    }
    const kept = new Map(printsIn(flags).map((p) => [p.id, p] as const));
    for (const cv of root.querySelectorAll<HTMLCanvasElement>('canvas.bg-print')) {
      const p = kept.get(cv.dataset.print ?? '');
      const shot = p ? printImage(p.id) : null;
      const g = cv.getContext('2d');
      if (!p || !shot || !g) continue;
      g.clearRect(0, 0, cv.width, cv.height);
      paintPrint(g, shot, { title: printTitle(p.key), place: printPlace(p), name: null }, 8, 8, 184);
    }
  };
  paintCards();
  void printsReady().then(() => {
    if (root.contains(root.querySelector('canvas.bg-print, canvas.bg-front'))) paintCards();
  });
}

export const BAG_CSS = `
  .j-bag { flex: 1; min-height: 0; overflow-y: auto; padding-right: 8px; }
  .j-bag ul { list-style: none; margin: 4px 0 12px; padding: 0; }
  .bg-hers { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .bg-her { transform: rotate(var(--tilt)); display: grid; gap: 4px; align-content: start; }
  .bg-hcard { width: 100%; aspect-ratio: 3 / 2; box-shadow: 0 2px 5px rgba(30,20,10,0.3); }
  .bg-hcap { font-family: var(--hand); font-size: 15px; line-height: 1.05; color: #43331f; }
  .bg-her.unread .bg-hcap { color: rgba(70,52,34,0.5); font-style: italic; }
  .bg-yours { display: grid; gap: 10px; }
  .bg-mine { display: grid; grid-template-columns: 120px 1fr; gap: 12px; align-items: center; }
  .bg-front { width: 120px; aspect-ratio: 3 / 2; box-shadow: 0 2px 6px rgba(30,20,10,0.3); transform: rotate(-1.5deg); }
  .bg-print { width: 120px; aspect-ratio: 10 / 9; transform: rotate(1.2deg); }
  .bg-place { font-family: var(--display); font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #8a6a3c; }
  .bg-line { font-family: var(--hand); font-size: 18px; line-height: 1.15; color: #2b2118; margin: 2px 0 4px; }
  .bg-none { font-style: italic; color: #6f5c40; font-size: var(--fs-13, 13px); }
  .bg-charms { display: grid; gap: 6px; }
  .bg-charms li { display: grid; gap: 1px; }
  .bg-cname { font-size: var(--fs-13, 13px); color: #43331f; }
  .bg-cline { font-family: var(--hand); font-size: 17px; color: #6a4c2e; line-height: 1.1; }
  @media (max-width: 560px) { .bg-hers { grid-template-columns: repeat(2, 1fr); } }
`;
