import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { regionCadences } from '../src/engine/audio';

/**
 * The served cadence is each coast's signature at the end of a minigame.
 * Round 2 measured the old one: the same triangle stinger everywhere, the
 * Andes and the coast note for note alike, Zanzibar and Delhi alike, and
 * four coasts landing on a fourth. These hold the fix in place.
 */

(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const REGIONS = ['andes', 'coast', 'ocean', 'shionoura', 'busan', 'kerala', 'zanzibar', 'sicily', 'oaxaca', 'delhi'];
const all = regionCadences();

/** Semitones above the home note, folded into one octave. */
const pc = (f: number, home: number) => (((Math.round(12 * Math.log2(f / home)) % 12) + 12) % 12);
/** A pitch as a MIDI number, so octaves count as different notes. */
const midi = (f: number) => Math.round(69 + 12 * Math.log2(f / 440));

describe('every coast says served in its own notes', () => {
  it('all ten regions have a cadence', () => {
    for (const r of REGIONS) assert.ok(all[r], `${r} has no cadence`);
  });

  for (const r of REGIONS) {
    it(`${r}: the instrument lands on the home note or its fifth, never the fourth`, () => {
      const { cadence, home } = all[r]!;
      const at = pc(cadence.land, home);
      assert.ok(at === 0 || at === 7, `${r} lands ${at} semitones above home`);
    });
    it(`${r}: the plucks under the landing are the home chord's root and fifth`, () => {
      const { cadence, home } = all[r]!;
      for (const f of cadence.under) assert.ok([0, 7].includes(pc(f, home)), `${r} plucks ${pc(f, home)} under the landing`);
    });
  }

  it('no two regions end on the same notes', () => {
    const sig = (r: string) => {
      const c = all[r]!.cadence;
      return [...c.fig.map(([f, n]) => `${midi(f)}:${n}`), `L${midi(c.land)}`, ...c.under.map(midi).sort()].join(' ');
    };
    const seen = new Map<string, string>();
    for (const r of REGIONS) {
      const s = sig(r);
      assert.ok(!seen.has(s), `${r} and ${seen.get(s)} share a cadence`);
      seen.set(s, r);
    }
  });

  it('no two regions land on the same chord, octave for octave', () => {
    const seen = new Map<string, string>();
    for (const r of REGIONS) {
      const c = all[r]!.cadence;
      const chord = [c.land, ...c.under].map(midi).sort((a, b) => a - b).join(',');
      assert.ok(!seen.has(chord), `${r} lands on the same chord as ${seen.get(chord)}`);
      seen.set(chord, r);
    }
  });

  it('neighbors in the journey do not share a voice and a landing note', () => {
    for (let i = 1; i < REGIONS.length; i++) {
      const a = all[REGIONS[i - 1]!]!;
      const b = all[REGIONS[i]!]!;
      assert.ok(a.voice !== b.voice || midi(a.cadence.land) !== midi(b.cadence.land), `${REGIONS[i - 1]} and ${REGIONS[i]}`);
    }
  });
});
