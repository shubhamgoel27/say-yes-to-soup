import type { Look } from '../art/character';

/** Condition over game flags. All listed flags must hold / must not hold. */
export type Cond = { has?: string[]; not?: string[] };

export type Line = {
  /** Speaker name for the chip. Omitted = narrator (italic, no chip). */
  who?: string;
  text: string;
};

/**
 * One beat of conversation. Effects apply when the node is entered, so a page
 * can fill while someone is still talking, which feels like noticing.
 */
export type DialogueNode = {
  lines: Line[];
  effects?: string[];
  /** A choice with a `when` only appears once the player has earned it. */
  choices?: { text: string; goto: string; when?: Cond }[];
  /** Auto-advance to another node after the lines, when there are no choices. */
  next?: string;
};

export type NodeMap = Record<string, DialogueNode>;

export type NpcDef = {
  id: string;
  name: string;
  /** Which map this villager lives on. */
  map: string;
  /** Present only while this holds: travelers arrive, homecomings happen. */
  when?: Cond;
  pos: [number, number];
  /** Wander leash radius in tiles. 0 = stands still. */
  range: number;
  /**
   * Seated where they stand, facing this way, for good: diners on the stools
   * of a long table. Put them on the stool's own cell (it draws under them)
   * with range 0. They turn to talk and settle back after.
   */
  sits?: 'up' | 'down' | 'left' | 'right';
  look: Look;
  /** Animals use a bespoke sheet and no portrait; people are drawn from look. */
  sprite?: 'llama' | 'llamaBrown' | 'dog';
  /** First matching entry wins. Last one should be unconditional. */
  entry: { when?: Cond; node: string }[];
  /**
   * What they say while away from home on a scheduled custom, by map: a lane
   * walker seated in the langar at mealtime speaks from the row, not the lane.
   * Live talk only; the thread and its walkers keep to `entry`. A list is
   * read like `entry` (first matching arm wins; end on an unconditional one),
   * for a row that has something more to say once the story moves on.
   */
  visiting?: Record<string, string | { when?: Cond; node: string }[]>;
};

/**
 * Nodes triggered by gameplay events (minigames, digging) rather than by
 * talking. Listed with their gating so tests can prove them reachable.
 */
export type EventNode = { when?: Cond; node: string };

/**
 * Examine arms for one tile kind; first matching condition wins. An arm with
 * `map` only applies on that map, letting the same prop speak differently in
 * different chapters (the merged record lists map-tagged arms first).
 */
/**
 * `cue` earns bare ground the curiosity dot while the arm is live. Ground
 * normally answers quietly, undiscovered on purpose; an arm that is the
 * player's current errand (the petal path) must not hide like that.
 */
export type ExamineArm = {
  when?: Cond;
  node: string;
  map?: string;
  cue?: boolean;
  /**
   * For untagged arms only. By default an untagged arm speaks on its own
   * chapter's maps AND serves as the world's fallback for that kind. 'home'
   * keeps it to its own maps; 'away' makes it the fallback only. The Andes
   * grass ("the only place in the valley") once answered in Kerala.
   */
  scope?: 'home' | 'away';
  /**
   * Only after dark: the arm is passed over while there is daylight on the
   * map, so words about a sky at night are only said under one (the star
   * river over Shionoura). List a daylight arm after it for the same kind.
   */
  dark?: boolean;
};

/**
 * `her` is the thread about Nani herself, assembled from what strangers along
 * her route remember. Its pages carry no `nani` field on purpose: every other
 * tab is what she wrote, and this one is what she left in other people.
 */
export type JournalTab = 'words' | 'dishes' | 'people' | 'customs' | 'her';

export type JournalEntry = {
  id: string;
  tab: JournalTab;
  title: string;
  /** The word in its own writing (ハングル, かな, മലയാളം...), shown beside the title. */
  script?: string;
  /** Short gloss shown under the title. */
  sub?: string;
  /** Nani's faded 1974 entry. Absent = she never reached this page. */
  nani?: string;
  /** The player's entry, written when the page unlocks. */
  you: string;
  /**
   * This page rhymes with an earlier one (yapa with ayni, one sky in two
   * hemispheres). When BOTH pages are unlocked, the journal stitches a thread
   * between them and Nani's margin note becomes legible. Derived from the two
   * pages, so a rhyme can never be missed, only found late.
   */
  rhyme?: { with: string; note: string };
};

export type ErrandDef = { id: string; label: string };

/**
 * A letter from a previous chapter's villager, waiting at a post office or
 * harbor counter. `when` gates which variant you get: letters react to what
 * you actually did, not to the fact that you exist.
 */
export type LetterDef = {
  id: string;
  from: string;
  when?: Cond;
  /** Paragraphs. */
  body: string[];
  /** Struck on a machine, not written by hand (a telegram): the body is set
   * in a typed face, and only the signature keeps the hand. */
  typed?: boolean;
  /** The telegram itself: a Telégrafos form, struck strips revealed one at a
   * time, the music cut, and a seated breath after (src/ui/telegram.ts). */
  telegram?: boolean;
  /** A node opened once the letter is put down: one line written back,
   * chosen from two, which the sender can quote in a later letter. */
  reply?: string;
};

/**
 * Each chapter declares how it participates in cross-chapter recall. Tests
 * hold these honest: consumed keys must be planted earlier or backfilled,
 * chapter-local flags must not leak across borders.
 */
export type RecallManifest = {
  /** Keys from earlier chapters this chapter reacts to (3-5). */
  consumes: string[];
  /** Keys this chapter leaves for later ones (3-5). */
  plants: string[];
  /** For each consumed knowledge key: the local node that teaches it anyway. */
  backfills: Record<string, string>;
  /** [newPageId, oldPageId] pairs stitched in the journal. */
  rhymes: [string, string][];
};

/** One open thread in the Tasks tab; first matching entry is the HUD chip. */
export type TaskDef = {
  when: Cond;
  text: string;
  /** Where this thread continues: an NPC the player should find. Nani's red
   * thread (the band Carmen tied) unspools toward them when asked. A list
   * names a crowd: the thread picks the nearest of them who still has
   * something new to say, and skips anyone down to their idle line. */
  who?: string | string[];
  /** Or a fixed spot: [mapId, x, y]. Wins over `who` when both are given. */
  at?: [string, number, number];
  /** Flags this thread counts: `{tally}` in the text reads "2 of 5", how
   * many of them are raised. A count the player can see is a task with an
   * end; "Dig every one" with no count once left a player hunting. */
  tally?: string[];
};

/** A screen-space light pass tinting a whole map's mood. */
export type MoodSpec = {
  top: string;
  mid: string;
  bottom: string;
  /** Vignette strength 0..1. */
  vig: number;
  /** Optional warm center glow (interiors). */
  glow?: string;
  /** Ambient light-map color for the PixiJS lighting pass. */
  ambient: number;
  /** Skip the drifting cloud shadows (fog ceilings have no sky). */
  noClouds?: boolean;
};

/** Per-map presentation: scene arrangement, mood, optional dusk mood swap,
 * and the musical/voice region (defaults are assigned centrally by map). */
export type MapMeta = {
  scene: 'outdoor' | 'interior' | 'road';
  mood: string;
  /** When dusk falls, outdoors maps may change into their evening light. */
  moodDusk?: string;
  /** The first half hour of light, where a chapter's words are written at
   * first light (Busan's "dawn the color of oyster shell"). */
  moodDawn?: string;
  /** Music + babble region key; falls back to a central per-map table. */
  region?: string;
};

/**
 * A hands-on mini-game panel. The chapter provides a factory; the engine owns
 * the overlay root, routes input while open, ticks it, and runs `doneNode`
 * as narration when the panel closes itself via the onDone callback.
 */
export type GamePanel = {
  readonly isOpen: boolean;
  /**
   * Where the run stands, in the panel's own words ('play', 'lost', ...),
   * with one word shared by every panel: 'done' means the won payoff is up,
   * and the engine relies on it. Exactly while phase is 'done', the panel is
   * finished and the next onAction closes it with the win, calling onDone
   * (a panel may ignore presses for a short beat of its own first, but never
   * does anything else with them); at no other time does onAction close a
   * won run. The engine rests the action key for a moment after 'done'
   * appears, so the press that won does not also skip the payoff, and routes
   * Esc or back on a 'done' panel to onAction instead of the Start over /
   * Step away strip, which would throw the win away. A story beat that
   * looks finished but plays on with Space (a second set, a second plate,
   * the dig) is not 'done'; neither is a lost run, even one Space closes.
   */
  readonly phase: string;
  open(onDone: () => void): void;
  onDir(dir: 'up' | 'down' | 'left' | 'right'): void;
  onAction(): void;
  /** Optional: a finger on the panel's art (src/ui/games/point.ts). */
  onPoint?(u: number, v: number, phase: 'down' | 'move' | 'up'): boolean;
  /**
   * Optional: told every frame whether the action key is held down, for a
   * panel whose verb is a lean rather than a tap. A press still arrives as
   * onAction first; a panel that never hears hold() (a tap screen, a test
   * rig) must still finish on presses alone.
   */
  hold?(down: boolean): void;
  /** Optional: told every frame which arrow is held (null for none), for a
   * panel that moves while an arrow is held. Presses still arrive as onDir. */
  steer?(dir: 'up' | 'down' | 'left' | 'right' | null): void;
  tick?(dt: number): void;
};

export type GameDef = {
  /** One-shot flag that launches the panel when a dialogue ends with it set. */
  flag: string;
  /** Narration node run after the panel closes (its effects clear the flag). */
  doneNode: string;
  /** Card title on the how-to card ("The loom"). Falls back to a soft generic. */
  title?: string;
  /**
   * Two to four short lines for the how-to card, warm second person
   * ("Space paddles. Time it to the swell's arrival."). Absent = the card
   * shows only the title and the begin prompt.
   */
  howTo?: string[];
  /**
   * Whether the game welcomes a return visit (default true). Replays run on
   * the `replay.mode` convention: a dialogue arm sets `replay.mode` plus the
   * start flag; completion then clears both, skips the doneNode narration,
   * and celebrates quietly instead.
   */
  replayable?: boolean;
  /**
   * A panel that asks nothing of the hands (a goodbye that plays itself)
   * opens without its how-to card. Space still skips it.
   */
  cardless?: boolean;
  /** One line for the hard telling's how-to card; its presence declares the
   * game HAS a hard telling. Panels read RUN.hard and tighten accordingly. */
  hardHow?: string;
  /**
   * Where a game nobody offers in person waits once it is set aside (or a
   * reload cut it off): a thing on a map, named for the chip. The thread
   * leads back there, and an examine arm there raises the start flag again.
   * A game a villager offers waits with them instead (GAME_HOSTS).
   */
  station?: { at: [string, number, number]; name: string };
  /** `flags` is the live journey's flag set, read at the moment of asking,
   * for panels whose contents depend on the road (the ofrenda). */
  make: (root: HTMLElement, audio: unknown, flags: () => ReadonlySet<string>) => GamePanel;
};

/**
 * Later chapters may add entries to an EARLIER chapter's villager (the whole
 * village reacts when you come home). Prepended before the NPC's own chain.
 */
export type NpcExtension = { npcId: string; entry: { when?: Cond; node: string }[] };

/**
 * One self-contained chapter. `src/content/world.ts` is the only file that
 * knows there is more than one; everything merges from these.
 */
export type ChapterDef = {
  id: string;
  /** Maps in this chapter, keyed into the world by their own ids. */
  maps: import('../engine/grid').MapData[];
  npcs: NpcDef[];
  npcExtensions?: NpcExtension[];
  nodes: NodeMap;
  examines: Record<string, ExamineArm[]>;
  events: EventNode[];
  journal: JournalEntry[];
  tasks: TaskDef[];
  errands?: ErrandDef[];
  letters?: LetterDef[];
  games?: GameDef[];
  recall: RecallManifest;
  /** Presentation per map id. */
  meta: Record<string, MapMeta>;
  /** Custom moods this chapter introduces, by name used in `meta`. */
  moods?: Record<string, MoodSpec>;
  /**
   * Sitting: per-map thoughts that drift by while the player rests on a bench
   * (or baraza, or church step). Three to six lines per map, rotated.
   */
  sitLines?: Record<string, string[]>;
  /** Extra tile kinds that count as sittable in this chapter's maps. */
  sitKinds?: string[];
  /** Narration fired on first arrival: entering `map` runs `node` once.
   * `when` gates it (the Return reuses old maps and must wait its turn). */
  arrival?: { map: string; node: string; flag: string; when?: Cond };
  /**
   * Festival dressing: the map changes as the story does. While `when` holds,
   * either every object of kind `swap.from` becomes `swap.to`, or the listed
   * cells gain the given object (null clears a cell). Idempotent; reapplied
   * whenever flags change.
   */
  dressings?: {
    map: string;
    when: Cond;
    swap?: { from: string; to: { t: string; solid?: boolean; tall?: boolean } };
    cells?: [number, number, { t: string; solid?: boolean; tall?: boolean } | null][];
  }[];
  /** Chapter-complete beat: when `flag` first appears, show the plate. The
   * plate's words ("CHAPTER EIGHT · COMPLETE") are derived from play order
   * in world.ts, so inserting a chapter can never misnumber the rest. */
  completion?: {
    flag: string;
    toasts: string[];
    /**
     * The goodbye's flag, when the story peaks before the farewell: the
     * journal closes a chapter only after its people have seen you off
     * (Shionoura's festival completes it, but Fumi still bows on the pier
     * the next morning). Absent, the card follows `flag` itself. When the
     * goodbye also casts off, the card unfolds before the boat leaves.
     */
    closeOn?: string;
  };
};
