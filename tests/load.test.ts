import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';

/**
 * A faster, more honest cold load (phone lens r1, #9). The journal's papers
 * ship as AVIF and WebP with the JPGs kept as the fallback, the loader's
 * thread follows real milestones, and the slow line only asks for a refresh
 * when nothing has arrived for a while.
 */
const html = readFileSync('index.html', 'utf8');
const TEX = 'public/assets/textures/';

describe('the papers travel light', () => {
  const defs = [...html.matchAll(/--tx-(\w+): url\('assets\/textures\/([\w-]+)\.jpg'\)/g)];

  it('every paper is named once, and every use goes through its name', () => {
    assert.ok(defs.length >= 4, 'the four papers');
    for (const [, v] of defs) assert.match(html, new RegExp(`var\\(--tx-${v}\\)`), v);
  });

  it('each has an AVIF and a WebP beside its JPG, and both are lighter', () => {
    for (const [, , f] of defs) {
      const jpg = statSync(`${TEX}${f}.jpg`).size;
      for (const ext of ['avif', 'webp']) {
        assert.ok(existsSync(`${TEX}${f}.${ext}`), `${f}.${ext}`);
        assert.ok(statSync(`${TEX}${f}.${ext}`).size < jpg, `${f}.${ext} is lighter than its JPG`);
      }
      assert.match(html, new RegExp(`--tx-\\w+: image-set\\(url\\('assets/textures/${f}\\.avif'\\) type\\('image/avif'\\), url\\('assets/textures/${f}\\.webp'\\) type\\('image/webp'\\), url\\('assets/textures/${f}\\.jpg'\\)`));
    }
  });

  it('the upgrade sits behind @supports, so an old browser keeps its JPGs', () => {
    const sup = html.indexOf('@supports (background-image: image-set(');
    assert.ok(sup > 0 && sup < html.indexOf('--tx-cream: image-set('));
  });
});

describe('the loader tells the truth', () => {
  it('the thread is spooled by milestones, not a clock', () => {
    assert.doesNotMatch(html, /ldSpool/);
    assert.match(html, /window\.__soupStep = function/);
    const main = readFileSync('src/main.ts', 'utf8');
    assert.match(main, /bootStep\(0\.55\)/);
    assert.match(main, /bootStep\(0\.8\)/);
  });

  it('a road still delivering is only slow; the refresh line waits for silence', () => {
    assert.match(html, /<p class="ld-slow">Still coming\. Nani&rsquo;s pages are heavy\.<\/p>/);
    assert.match(html, /Date\.now\(\) - heardAt > 8000/);
  });
});
