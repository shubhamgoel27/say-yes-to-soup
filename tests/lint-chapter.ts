/**
 * Chapter lint: fast, self-contained validation of ONE chapter before
 * integration. Usage: npx tsx tests/lint-chapter.ts src/content/<id>
 *
 * The full test suite proves cross-chapter properties after integration; this
 * proves everything provable from one chapter's own data, so authors can
 * iterate without touching shared files. It is also a real gate: every
 * integrated chapter runs through lintChapter() in tests/lint.test.ts.
 *
 * Two rules read the integrated world, because the world is what they are
 * about: which tile kinds are shared (any kind painted on another chapter's
 * maps), and which pages some node somewhere grants (the Her thread lives in
 * chapter one's herthread.ts and grants her.you.* pages owned by later
 * chapters).
 */
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import type { ChapterDef, Cond } from '../src/content/schema';
import { CHAPTERS, JOURNAL_BY_ID, NODES } from '../src/content/world';
import { EFFECT_KINDS } from '../src/engine/state';
import { hasDishArt } from '../src/art/dishes';

/** Kinds painted on any map of a chapter other than `id`. */
function kindsElsewhere(id: string): Set<string> {
  const out = new Set<string>();
  for (const c of CHAPTERS) {
    if (c.id === id) continue;
    for (const m of c.maps) for (const def of Object.values(m.legend)) out.add(def.t);
  }
  return out;
}

/** Every page some node in the integrated world grants. */
function grantedAnywhere(): Set<string> {
  const out = new Set<string>();
  for (const node of Object.values(NODES)) {
    for (const eff of node.effects ?? []) if (eff.startsWith('journal:')) out.add(eff.slice(8));
  }
  return out;
}

/**
 * Gendered forms of address the game once used on the player (the player is
 * never gendered). Matched only in the vocative: at the start of a line or
 * sentence, or after a comma, and followed by punctuation, so describing
 * someone else ("some picciriddu will row your oar") stays allowed.
 */
const GENDERED_ADDRESS = /(?:^|[,.!?]\s+)(casero|casera|caserito|caserita|bedda|beddu|picciriddu|picciridda|se\u00f1or|se\u00f1ora|se\u00f1orita)(?=[,.!?])/i;
export function gendersPlayer(text: string): string | null {
  return GENDERED_ADDRESS.exec(text)?.[1] ?? null;
}

export function lintChapter(ch: ChapterDef): { problems: string[]; warnings: string[] } {
  const problems: string[] = [];
  const warnings: string[] = [];
  const bad = (msg: string) => problems.push(msg);
  const warn = (msg: string) => warnings.push(msg);
  const SHARED_KINDS = kindsElsewhere(ch.id);

  const nodeIds = new Set(Object.keys(ch.nodes));
  const pageIds = new Set(ch.journal.map((j) => j.id));
  const errandIds = new Set((ch.errands ?? []).map((e) => e.id));
  const letterIds = new Set((ch.letters ?? []).map((l) => l.id));
  const mapIds = new Set(ch.maps.map((m) => m.id));
  const consumes = new Set(ch.recall.consumes);

  // ---------------- dialogue graph ----------------
  for (const [id, node] of Object.entries(ch.nodes)) {
    if (node.next && !nodeIds.has(node.next)) bad(`${id}: next -> missing node ${node.next}`);
    for (const c of node.choices ?? []) {
      if (!nodeIds.has(c.goto)) bad(`${id}: choice -> missing node ${c.goto}`);
    }
    if (node.choices?.length && !node.choices.some((c) => !c.when) && !node.next) {
      bad(`${id}: every choice gated and no next`);
    }
    for (const line of node.lines) {
      if (line.text.length > 150) bad(`${id}: line too long (${line.text.length})`);
      if (line.text.includes('—')) bad(`${id}: em dash in line`);
      const g = line.who ? gendersPlayer(line.text) : null;
      if (g) bad(`${id}: "${g}" addresses the player with a gendered word`);
    }
    for (const eff of node.effects ?? []) {
      const sep = eff.indexOf(':');
      const kind = sep < 0 ? eff : eff.slice(0, sep);
      if (!EFFECT_KINDS.has(kind)) bad(`${id}: unknown effect kind ${eff}`);
      if (kind === 'bowl') {
        // The bowl lands with the dish's own journal painting, on a line the node has.
        const [dish = '', at] = eff.slice(sep + 1).split('@');
        if (!dish.startsWith('dishes.') || !hasDishArt(dish)) bad(`${id}: ${eff} names no painted dish`);
        if (at !== undefined && !(Number(at) >= 0 && Number(at) < node.lines.length)) bad(`${id}: ${eff} pauses on a line the node does not have`);
      }
      if (eff.startsWith('journal:') && !pageIds.has(eff.slice(8)) && !JOURNAL_BY_ID.has(eff.slice(8)))
        bad(`${id}: unknown page ${eff}`);
      if (eff.startsWith('errand:') && !errandIds.has(eff.slice(7))) bad(`${id}: unknown errand ${eff}`);
      if (eff.startsWith('letter:') && !letterIds.has(eff.slice(7)) && !eff.slice(7).startsWith('home.'))
        bad(`${id}: unknown letter ${eff}`);
    }
  }

  // ---------------- npcs ----------------
  for (const npc of ch.npcs) {
    if (!mapIds.has(npc.map)) warn(`npc ${npc.id}: lives on external map ${npc.map} (integrator verifies)`);
    for (const e of npc.entry) if (!nodeIds.has(e.node)) bad(`npc ${npc.id}: missing entry node ${e.node}`);
    const last = npc.entry.at(-1);
    if (!last || last.when) bad(`npc ${npc.id}: no unconditional fallback entry`);
    const look = npc.look as Record<string, unknown>;
    for (const f of ['skin', 'hair', 'cloth', 'stripe', 'hat', 'hatStyle']) {
      if (npc.sprite == null && look[f] == null) bad(`npc ${npc.id}: look.${f} missing`);
    }
  }
  for (const ext of ch.npcExtensions ?? []) {
    for (const e of ext.entry) if (!nodeIds.has(e.node)) bad(`npcExtension ${ext.npcId}: missing node ${e.node}`);
  }

  // ---------------- examines ----------------
  for (const [kind, arms] of Object.entries(ch.examines)) {
    for (const a of arms) if (!nodeIds.has(a.node)) bad(`examine ${kind}: missing node ${a.node}`);
    // world.ts scopes an untagged arm to its own chapter's maps AND keeps it
    // as the world's fallback for that kind. On a kind other chapters paint,
    // that fallback speaks there too, so say so unless `scope` was chosen.
    const shared = SHARED_KINDS.has(kind);
    if (shared) {
      for (const a of arms) {
        if (!a.map && !a.when && !a.scope) {
          warn(`examine ${kind}: untagged arm ${a.node} is also the fallback on other chapters' maps (scope: 'home' keeps it here)`);
        }
      }
    } else {
      const last = arms.at(-1);
      if (!last || last.when || last.map) bad(`examine ${kind}: new kind needs untagged unconditional fallback`);
    }
  }

  // ---------------- events / games ----------------
  for (const ev of ch.events) if (!nodeIds.has(ev.node)) bad(`event: missing node ${ev.node}`);
  for (const g of ch.games ?? []) {
    if (!nodeIds.has(g.doneNode)) bad(`game ${g.flag}: missing doneNode ${g.doneNode}`);
    if (!ch.events.some((e) => e.node === g.doneNode)) bad(`game ${g.flag}: doneNode not listed in events for reachability`);
  }

  // ---------------- journal / rhymes ----------------
  const declaredRhymes = new Set(ch.recall.rhymes.map(([a, b]) => `${a}->${b}`));
  for (const j of ch.journal) {
    if (!['words', 'dishes', 'people', 'customs', 'her'].includes(j.tab)) bad(`page ${j.id}: bad tab ${j.tab}`);
    // The Her pages are what she left in other people, not what she wrote.
    if (j.tab === 'her' && j.nani) bad(`page ${j.id}: a her page must carry no nani entry`);
    if (j.rhyme) {
      if (!declaredRhymes.has(`${j.id}->${j.rhyme.with}`)) bad(`page ${j.id}: rhyme not declared in recall.rhymes`);
      if (!j.rhyme.note) bad(`page ${j.id}: rhyme without Nani's note`);
    }
    for (const text of [j.you, j.nani ?? '', j.sub ?? '', j.rhyme?.note ?? '']) {
      if (text.includes('—')) bad(`page ${j.id}: em dash`);
    }
  }
  for (const [a] of ch.recall.rhymes) {
    const page = ch.journal.find((j) => j.id === a);
    if (!page?.rhyme) bad(`recall rhyme ${a}: page missing or missing rhyme field`);
  }

  // every page is granted by some effect, in this chapter or (the Her thread)
  // from another chapter's nodes
  const granted = new Set<string>();
  for (const node of Object.values(ch.nodes)) {
    for (const eff of node.effects ?? []) if (eff.startsWith('journal:')) granted.add(eff.slice(8));
  }
  const worldGrants = grantedAnywhere();
  for (const j of ch.journal) if (!granted.has(j.id) && !worldGrants.has(j.id)) bad(`page ${j.id}: no node ever grants it`);

  // ---------------- flags discipline ----------------
  const condFlags = (c?: Cond) => [...(c?.has ?? []), ...(c?.not ?? [])];
  const referenced = new Set<string>();
  for (const npc of ch.npcs) for (const e of npc.entry) condFlags(e.when).forEach((f) => referenced.add(f));
  for (const ext of ch.npcExtensions ?? []) for (const e of ext.entry) condFlags(e.when).forEach((f) => referenced.add(f));
  for (const arms of Object.values(ch.examines)) for (const a of arms) condFlags(a.when).forEach((f) => referenced.add(f));
  for (const t of ch.tasks) condFlags(t.when).forEach((f) => referenced.add(f));
  for (const ev of ch.events) condFlags(ev.when).forEach((f) => referenced.add(f));
  for (const node of Object.values(ch.nodes))
    for (const c of node.choices ?? []) condFlags(c.when).forEach((f) => referenced.add(f));
  for (const l of ch.letters ?? []) condFlags(l.when).forEach((f) => referenced.add(f));

  const myNum = /^c(\d+)\./.exec([...(ch.recall.plants ?? []), ...Object.keys(ch.nodes)].join(' '))?.[1];
  for (const f of referenced) {
    const m = /^c(\d+)\./.exec(f);
    if (m && myNum && m[1] !== myNum && !consumes.has(f)) {
      bad(`flag "${f}" belongs to another chapter and is not in recall.consumes`);
    }
    if (f.startsWith('page.') && !pageIds.has(f.slice(5)) && !consumes.has(f)) {
      warn(`flag "${f}" references a foreign page; ensure it is planted earlier or add to consumes`);
    }
  }

  // ---------------- letters ----------------
  for (const id of letterIds) {
    const variants = (ch.letters ?? []).filter((l) => l.id === id);
    const last = variants.at(-1);
    if (!last || last.when) bad(`letter ${id}: no unconditional fallback variant`);
    for (const v of variants) for (const p of v.body) if (p.includes('—')) bad(`letter ${id}: em dash`);
    for (const v of variants) for (const p of v.body) if (gendersPlayer(p)) bad(`letter ${id}: "${gendersPlayer(p)}" genders the player`);
  }

  // ---------------- arrival / completion / tasks ----------------
  if (ch.arrival) {
    if (!nodeIds.has(ch.arrival.node)) bad(`arrival node ${ch.arrival.node} missing`);
    const sets = ch.nodes[ch.arrival.node]?.effects?.includes(`set:${ch.arrival.flag}`);
    if (!sets) bad(`arrival node must set:${ch.arrival.flag}`);
    const catchAll = ch.tasks.some(
      (t) =>
        (t.when.has ?? []).length === 1 &&
        t.when.has?.[0] === ch.arrival?.flag &&
        (ch.completion ? (t.when.not ?? []).includes(ch.completion.flag) : true),
    );
    if (!catchAll) bad(`tasks: need a catch-all {has:[${ch.arrival.flag}], not:[completion]} entry`);
  }
  if (ch.completion) {
    const done = ch.tasks.some((t) => (t.when.has ?? []).includes(ch.completion?.flag ?? ''));
    if (!done) bad('tasks: need a post-completion task');
  }

  // ---------------- maps ----------------
  for (const m of ch.maps) {
    const w = m.ground[0]?.length ?? 0;
    m.ground.forEach((row, y) => {
      if (row.length !== w) bad(`${m.id}: ground row ${y} width`);
    });
    (m.objects ?? []).forEach((row, y) => {
      if (row.length !== w) bad(`${m.id}: object row ${y} width`);
    });
    for (const row of m.ground) for (const chr of row) if (!m.legend[chr]) bad(`${m.id}: ground char "${chr}" not in legend`);
    for (const row of m.objects ?? [])
      for (const chr of row) if (chr !== ' ' && !m.legend[chr]) bad(`${m.id}: object char "${chr}" not in legend`);
    const solidAt = (x: number, y: number) => {
      const g = m.legend[m.ground[y]?.[x] ?? ' '];
      const oCh = m.objects?.[y]?.[x] ?? ' ';
      const o = oCh === ' ' ? undefined : m.legend[oCh];
      return g?.solid === true || o?.solid === true;
    };
    if (solidAt(m.spawn[0], m.spawn[1])) bad(`${m.id}: spawn is solid`);
    for (const trig of m.triggers ?? []) {
      if (trig.type !== 'door') continue;
      if (solidAt(trig.at[0], trig.at[1])) bad(`${m.id}: door cell ${trig.at} is solid`);
      if (!mapIds.has(trig.to)) warn(`${m.id}: door to external map ${trig.to} (integrator must verify)`);
    }
    // Every non-shared kind used must be painted by this chapter's ART or aliased.
  }
  for (const npc of ch.npcs) {
    const m = ch.maps.find((mm) => mm.id === npc.map);
    if (!m) continue;
    const g = m.legend[m.ground[npc.pos[1]]?.[npc.pos[0]] ?? ' '];
    const oCh = m.objects?.[npc.pos[1]]?.[npc.pos[0]] ?? ' ';
    const o = oCh === ' ' ? undefined : m.legend[oCh];
    if (g?.solid === true || o?.solid === true) bad(`npc ${npc.id}: home ${npc.pos} is solid`);
  }

  // ---------------- meta ----------------
  for (const m of ch.maps) if (!ch.meta[m.id]) bad(`meta missing for map ${m.id}`);
  for (const [id, meta] of Object.entries(ch.meta)) {
    if (!mapIds.has(id)) warn(`meta for unknown map ${id}`);
    const builtin = ['warm', 'cool', 'dusty', 'interior', 'garua', 'glare'];
    if (!builtin.includes(meta.mood) && !(ch.moods ?? {})[meta.mood]) bad(`meta ${id}: mood ${meta.mood} not declared`);
  }

  return { problems, warnings };
}

// ---------------- CLI ----------------
const invoked = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invoked) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('usage: npx tsx tests/lint-chapter.ts src/content/<id>');
    process.exit(2);
  }
  const mod = await import(pathToFileURL(path.resolve(folder, 'index.ts')).href);
  const ch: ChapterDef | undefined = mod.CHAPTER;
  if (!ch) {
    console.error(`${folder}/index.ts does not export CHAPTER`);
    process.exit(2);
  }
  const { problems, warnings } = lintChapter(ch);
  for (const w of warnings) console.log(`WARN  ${w}`);
  if (problems.length) {
    for (const p of problems) console.log(`FAIL  ${p}`);
    console.log(`\n${problems.length} problem(s), ${warnings.length} warning(s).`);
    process.exit(1);
  }
  console.log(`OK: chapter "${ch.id}" passes lint (${warnings.length} warning(s)).`);
}
