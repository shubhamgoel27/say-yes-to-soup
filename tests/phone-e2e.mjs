/**
 * The phone held upright, by touch only, end to end on :5942 (or BASE).
 * An iPhone 13 context (touch events through CDP, notch and home bar
 * emulated), no mouse and no keys.
 *
 * A: the sideways offer never interrupts. The first world tap raises only the
 *    small key in the pad's column; taps all over the ground (the spot where
 *    the old paper tab hung, the key's own line of ink) walk and never open
 *    the card. Only a tap on the key does, and once waved off it stays gone.
 * B: Rosa's first call, from below the frame's corner, stays whole on the
 *    glass and above the pad.
 * C: beside Rosa's pot at the map's south edge, the view keeps her feet and
 *    the traveler's above the pad strip, and a slow touch on her inside the
 *    stick's corner opens her talk. Then a minute of taps all over, and the
 *    card never comes back.
 * D: lying down, there is no offer at all.
 *
 *   BASE=http://127.0.0.1:5942 node tests/phone-e2e.mjs
 */
import { chromium, devices } from 'playwright';
import { BOOT_MS, launchArgs, slowness } from './e2e-env.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5942';
const PORT = { width: 390, height: 664, insets: { top: 47, bottom: 34, left: 0, right: 0 } };
const LAND = { width: 750, height: 342, insets: { top: 0, bottom: 21, left: 47, right: 47 } };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let SLOW = 1;
/** Wait `ms` of game time. */
const wait = (ms) => sleep(ms * SLOW);
let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'ok ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
};

const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const browser = await chromium.launch({ args: [...launchArgs, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...iphone, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

async function orient(o) {
  await page.setViewportSize({ width: o.width, height: o.height });
  const land = o.width > o.height;
  await cdp.send('Emulation.setScreenOrientationOverride', land ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 }).catch(() => {});
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: o.insets }).catch(() => {});
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
}
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
/** A finger down and up at (x, y), resting `ms` wall time. */
async function tap(x, y, ms = 60) {
  await touch('touchStart', [[x, y]]);
  await sleep(ms);
  await touch('touchEnd', []);
}
const rect = (sel) =>
  page.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e || !e.getClientRects().length) return null;
    const r = e.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  }, sel);
const cardUp = () => page.evaluate(() => !!document.querySelector('#sideways:not([hidden])'));
const boxOpen = () => page.evaluate(() => !document.getElementById('textbox').hidden);
const boxText = () => page.evaluate(() => document.getElementById('textbox').innerText);
const tile = () => page.evaluate(() => JSON.parse(document.body.dataset.wfState ?? '{}').tile);
const soup = (expr) => page.evaluate(`window.soup.${expr}`);
async function waitFor(fn, label, timeout = 8000, step = 150) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeout * SLOW) throw new Error(`timeout: ${label}`);
    await sleep(step);
  }
}
async function tapThroughWords(max = 20) {
  for (let i = 0; i < max && (await boxOpen()); i++) {
    const ch = await rect('#tb-choices > *');
    const at = ch ?? (await rect('#textbox'));
    await tap(at.cx, at.cy);
    await wait(500);
  }
}

try {
  await orient(PORT);
  await page.goto(`${BASE}/?skiptitle&fresh&gl`);
  await orient(PORT);
  await page.waitForFunction(() => window.__soupBooted, null, { timeout: BOOT_MS, polling: 500 });
  await orient(PORT);
  SLOW = await slowness(page);
  console.log(`slowness x${SLOW.toFixed(1)}`);
  await tapThroughWords();
  const vw = PORT.width;
  const act = await rect('[data-act="action"]');
  const column = await rect('.vp-side');

  // B: her first call comes from below the corner, Rosa herself off the glass.
  await waitFor(() => page.evaluate(() => Number(getComputedStyle(document.querySelector('.call-out')).opacity) > 0.6), 'Rosa calls', 12000);
  const call = await rect('.call-out');
  check(call.l >= 0 && call.r <= vw && call.t >= PORT.insets.top, `B: her call is whole on the glass (${call.l.toFixed(0)} to ${call.r.toFixed(0)} of ${vw})`);
  check(call.b <= act.t, `B: and above the pad (bottom ${call.b.toFixed(0)}, pad ${act.t.toFixed(0)})`);

  // A: the first world tap walks and raises only the key. The key folds by
  // itself after ten wall seconds, so the taps below come quickly.
  const t0 = await tile();
  const [gx, gy] = await soup(`screenOf(${t0[0] - 2}, ${t0[1] + 1})`);
  await tap(gx, gy);
  const key = await waitFor(() => rect('#sidewaystab:not([hidden])'), 'the key', 4000, 50);
  check(!(await cardUp()), 'A: the first world tap raises the key, not the card');
  check(key.l >= column.l - 5 && key.r <= column.r + 5, `A: the key keeps to the pad column (${key.l.toFixed(0)} to ${key.r.toFixed(0)}; column ${column.l.toFixed(0)} to ${column.r.toFixed(0)})`);
  const walking = () => page.evaluate(() => document.getElementById('walkmark').classList.contains('on'));
  check(await waitFor(walking, 'the first walk', 3000, 50), 'A: and walks');
  // Where the paper tab used to hang (left of the column's top), and on the key's own line.
  const note = await rect('.sw-tab-note');
  for (const [x, y, what] of [
    [note.cx, note.cy, 'the key\'s line'],
    [key.l - 90, key.b + 30, 'the old tab spot'],
  ]) {
    await tap(x, y);
    await sleep(400);
    check(!(await cardUp()), `A: a tap on ${what} does not open the card`);
    check(await waitFor(walking, 'a walk', 3000, 50), 'A: it walks instead');
  }
  const key2 = await rect('#sidewaystab:not([hidden])');
  if (key2) {
    await tap(key2.cx, key2.cy);
    await sleep(400);
    check(await cardUp(), 'A: a tap on the key itself opens the card');
    const stay = await rect('#sideways .sw-stay');
    await tap(stay.cx, stay.cy);
    await wait(600);
    check(!(await cardUp()), 'A: and it waves off');
  } else {
    check(false, 'A: the key was still up to be tapped');
  }
  // C: beside her pot, at the south edge of the map.
  await soup('warp("village", 17, 26)');
  await wait(4000);
  const s = await page.evaluate(() => (window.soup.screenOf(1, 0)[0] - window.soup.screenOf(0, 0)[0]) / 16);
  const rosa = await soup('screenAt("rosa")');
  const me = await tile();
  const meAt = await soup(`screenOf(${me[0]}, ${me[1]})`);
  const rosaFeet = rosa[1] + 14 * s;
  const myFeet = meAt[1] + 8 * s;
  check(rosaFeet <= act.t + 1, `C: Rosa's feet stand above the pad strip (${rosaFeet.toFixed(0)} vs ${act.t.toFixed(0)})`);
  check(myFeet <= act.t + 1, `C: and so do the traveler's (${myFeet.toFixed(0)})`);
  const stick = await rect('.vp-stick');
  const inCorner = rosa[0] > stick.l && rosa[0] < stick.r && rosa[1] > stick.t && rosa[1] < stick.b;
  console.log(`   Rosa drawn at ${rosa}, stick corner ${inCorner ? 'under her' : 'elsewhere'}`);
  // A slow thumb: longer than the stick's tap clock, never sliding.
  await tap(rosa[0], rosa[1], 700);
  await waitFor(async () => (await boxOpen()) && /Rosa/.test(await boxText()), 'Rosa talks', 15000);
  check(true, 'C: a slow touch on Rosa opens her talk');
  check(!(await cardUp()), 'C: no card');
  await tapThroughWords(40);

  // A minute of play after: taps everywhere, the card never comes back.
  let ever = false;
  for (let i = 0; i < 10; i++) {
    const x = [60, 200, 330, 120, 260][i % 5];
    const y = [250, 420, 330, 470, 380][i % 5] + (i > 4 ? 40 : 0);
    await tap(x, y);
    await wait(1500);
    if (await boxOpen()) await tapThroughWords();
    ever ||= await cardUp();
  }
  check(!ever, 'A: ten more taps over a minute never open the card');

  // D: lying down, no key and no card.
  await orient(LAND);
  await wait(1500);
  for (const [x, y] of [[200, 200], [400, 150], [500, 250]]) {
    await tap(x, y);
    await wait(900);
    if (await boxOpen()) await tapThroughWords();
  }
  check(!(await cardUp()) && !(await rect('#sidewaystab:not([hidden])')), 'D: lying down there is no offer');
} catch (e) {
  console.log('FAIL', e.message);
  failures++;
} finally {
  if (errors.length) {
    console.log('page errors:', errors.slice(0, 5).join(' | '));
    failures++;
  }
  await browser.close();
}
console.log(failures ? `${failures} failure(s)` : 'all phone checks passed');
process.exit(failures ? 1 : 0);
