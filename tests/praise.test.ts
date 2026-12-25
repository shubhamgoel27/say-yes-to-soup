import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Round 2 counted about a dozen elders' tells written to one template:
 * "[a small gesture], which [here] is [praise]". Each was fine alone; in a
 * row they became a tic. The gesture should stand on its own. A few earned
 * ones stay; this keeps the count from creeping back up.
 */

const TIC = /, which (?:in [\w ]+|on [\w ]+|from \w+|for \w+|here )?\s*is (?:a |an |high |the )?(?:applause|praise|medal|diploma|standing ovation|ovation|parade|hug|trophy|a lot)\b/gi;
const TIC2 = /\b(?:From (?:her|him)|In this \w+), that is a standing ovation/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('the praise template', () => {
  it('appears a handful of times in the whole game, not a dozen', () => {
    const hits: string[] = [];
    for (const f of [...files('src/content'), ...files('src/ui')]) {
      const s = readFileSync(f, 'utf8');
      for (const m of [...s.matchAll(TIC), ...s.matchAll(TIC2)]) hits.push(`${f}: ${m[0]}`);
    }
    assert.ok(hits.length <= 8, `${hits.length} uses:\n${hits.join('\n')}`);
  });
});
