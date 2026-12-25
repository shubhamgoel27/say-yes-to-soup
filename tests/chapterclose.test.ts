import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/**
 * The chapter-close spread and a reload. The card used to note itself seen
 * the moment it unfolded, so a tab closed while it was open came back with
 * the spread spent and its postcard offer gone for good. Now the note is
 * written when the player puts the card down, and Continue unfolds any spread
 * a journal is still owed, on that chapter's own ground.
 */

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};
(globalThis as { location?: unknown }).location = { search: '' };

const { GameState } = await import('../src/engine/state');
const { CHAPTERS } = await import('../src/content/world');
const { ChapterCloseUI, closeSeenMark, owedClose } = await import('../src/ui/chapterclose');

const has = (...flags: string[]) => {
  const set = new Set(flags);
  return (f: string) => set.has(f);
};
const firstMap = CHAPTERS[0]!.maps[0]!.id;
const closer = CHAPTERS.find((c) => c.completion?.closeOn)!;
const closerMap = closer.maps[0]!.id;
const done = closer.completion!;

describe('a chapter spread a journal is still owed', () => {
  it('is chapter one’s, on its ground, until it is put down', () => {
    assert.equal(owedClose(has('story.complete'), firstMap), 'story.complete');
    assert.equal(owedClose(has('story.complete', closeSeenMark('story.complete')), firstMap), null);
  });

  it('is let go off the chapter’s ground, as the live moment is', () => {
    assert.equal(owedClose(has('story.complete'), closerMap), null);
  });

  it('waits for the goodbye when the story peaks before it', () => {
    assert.equal(owedClose(has(done.flag), closerMap), null);
    assert.equal(owedClose(has(done.flag, done.closeOn!), closerMap), done.flag);
    assert.equal(owedClose(has(done.flag, done.closeOn!, closeSeenMark(done.flag)), closerMap), null);
  });

  it('is nothing for a chapter not yet finished', () => {
    assert.equal(owedClose(has(), firstMap), null);
  });
});

describe('the spread, put down or swept away', () => {
  const root = { hidden: true, innerHTML: '' } as unknown as HTMLElement;
  const state = new GameState();
  const ui = new ChapterCloseUI(root, state);

  it('tells the engine the player put it down', () => {
    let heard: boolean | null = null;
    ui.open(CHAPTERS[0]!, ['#c1512f'], (forgotten) => (heard = forgotten));
    assert.equal(ui.isOpen, true);
    ui.close();
    assert.equal(heard, false);
    assert.equal(ui.isOpen, false);
  });

  it('says so when a changed journal swept it away, so nothing is noted in the new one', () => {
    let heard: boolean | null = null;
    ui.open(CHAPTERS[0]!, ['#c1512f'], (forgotten) => (heard = forgotten));
    ui.close(true);
    assert.equal(heard, true);
  });

  it('unfolding it writes nothing into the journal', () => {
    const before = [...state.flagSet()].length;
    ui.open(CHAPTERS[0]!, ['#c1512f'], () => {});
    assert.equal([...state.flagSet()].length, before);
    assert.equal(state.has(closeSeenMark('story.complete')), false);
    ui.close(true);
  });
});

const { postcardsOwed } = await import('../src/ui/bagpage');

describe('a postcard not sent at the time', () => {
  const first = CHAPTERS[0]!.id;

  it('is owed once its chapter’s card was put down without one', () => {
    assert.deepEqual(postcardsOwed(new Set(['story.complete'])), []);
    assert.deepEqual(postcardsOwed(new Set(['story.complete', closeSeenMark('story.complete')])), [first]);
    assert.deepEqual(postcardsOwed(new Set(['story.complete', closeSeenMark('story.complete'), `postcard.${first}.0.1`])), []);
  });

  it('is written from the q’epi as the postcard alone, and leaving it puts it all down', () => {
    const root = { hidden: true, innerHTML: '', querySelector: () => null, querySelectorAll: () => [] } as unknown as HTMLElement;
    const state = new GameState();
    const ui = new ChapterCloseUI(root, state);
    let heard: boolean | null = null;
    ui.openPostcard(CHAPTERS[0]!, (forgotten) => (heard = forgotten));
    assert.equal(ui.isOpen, true);
    assert.equal(ui.onBack(), true, 'Esc on the front leaves the postcard');
    assert.equal(ui.isOpen, false);
    assert.equal(heard, false);
  });

  it('is not offered again once written', () => {
    const root = { hidden: true, innerHTML: '', querySelector: () => null, querySelectorAll: () => [] } as unknown as HTMLElement;
    const state = new GameState();
    state.set(`postcard.${first}.0.0`);
    const ui = new ChapterCloseUI(root, state);
    ui.openPostcard(CHAPTERS[0]!, () => {});
    assert.equal(ui.isOpen, false);
  });
});
