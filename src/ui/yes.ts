import type { GameState } from '../engine/state';
import type { JournalEntry, NodeMap } from '../content/schema';
import type { Textbox } from './textbox';
import { Ceremonies, KEEPSAKES, lineNaming, parseBowl, type CeremonyHost } from './ceremony';

/**
 * Wires the ceremonies of saying yes (ui/ceremony.ts) into the dialogue:
 * the text box pauses on their lines, `bowl:` effects land bowls, word and
 * dish pages learned mid-talk lift out of the words instead of toasting,
 * and a keepsake handed over gets its moment. Each plays once: a talk
 * reopened on Continue shows its words again, not its bowl.
 */
export type YesDeps = Omit<CeremonyHost, 'release' | 'advance'> & {
  state: GameState;
  textbox: Textbox;
  nodes: NodeMap;
  page(id: string): JournalEntry | undefined;
  /** The name of whoever opened the talk, for a narrator's line. */
  opener(): string | undefined;
};

export type Yes = {
  ceremonies: Ceremonies;
  /** A page just filled: true when a ceremony will carry it (no toast then). */
  takesPage(id: string): boolean;
};

export function wireYes(d: YesDeps): Yes {
  const { state, textbox, nodes } = d;
  const ceremonies = new Ceremonies({
    ...d,
    release: () => textbox.release(),
    advance: () => textbox.onAction(),
  });

  /** Played once per place in the story; book-keeping rides the next save. */
  const seen = (key: string) => state.has(key);
  const mark = (key: string) => state.markQuietly([key]);

  state.on('bowl', (arg) => {
    const node = textbox.currentNode;
    const def = nodes[node];
    // Only from the words on screen: a bowl applied by anything else (a
    // station, a debug grant) has no line to pause on.
    if (!def || !def.effects?.includes(`bowl:${arg}`)) return;
    const key = `cer.bowl.${node}`;
    if (seen(key)) return;
    mark(key);
    const { dish, line } = parseBowl(arg, def.lines.length);
    ceremonies.queueBowl({ node, line, dish, title: d.page(dish)?.title ?? '', fresh: false });
  });

  textbox.onLineDone = (node, line) => {
    const def = nodes[node];
    // A keepsake handed over in these words: its moment comes on the last line.
    if (def && line === def.lines.length - 1) {
      for (const eff of def.effects ?? []) {
        const id = eff.startsWith('set:keepsake.') ? eff.slice('set:keepsake.'.length) : '';
        const k = KEEPSAKES[id];
        if (!k || seen(`cer.keepsake.${id}`)) continue;
        mark(`cer.keepsake.${id}`);
        ceremonies.queuePage({ node, line, id, kind: 'keepsake', title: k.title });
      }
    }
    return ceremonies.lineDone(node, line);
  };
  textbox.onHeldAction = () => ceremonies.action();

  return {
    ceremonies,
    takesPage(id) {
      const entry = d.page(id);
      const node = textbox.currentNode;
      const def = nodes[node];
      if (!entry || !def || (entry.tab !== 'words' && entry.tab !== 'dishes')) return false;
      const line = lineNaming(def.lines, entry.title);
      const who = def.lines[line]?.who ?? d.opener();
      ceremonies.queuePage({
        node,
        line,
        id,
        kind: entry.tab === 'words' ? 'word' : 'dish',
        title: entry.title,
        script: entry.script,
        who,
      });
      return true;
    },
  };
}
