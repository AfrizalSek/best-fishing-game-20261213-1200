// Touch playtest v4: phone portrait 412x800 + landscape 800x412.
// Drives the real game through menu -> place/mode -> play -> catch
// (measuring reel duration) -> book -> shop -> options. Fails on
// any page error.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';

const root = new URL('./game/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = normalize(p === '/' ? 'index.html' : p.slice(1));
  const file = join(root, rel);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404); res.end(); return;
  }
  res.writeHead(200, { 'content-type': TYPES[file.slice(file.lastIndexOf('.'))] || 'text/plain' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
});

async function playFlow(viewport, label, shotName) {
  const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${port}/?seed=7`, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const box = await page.locator('#game').boundingBox();
  const tap = async (lx, ly) => {
    await page.touchscreen.tap(box.x + (lx / 1280) * box.width, box.y + (ly / 480) * box.height);
  };
  const state = () => page.evaluate(() => {
    const g = window.__bagan.g;
    return {
      screen: g.screen, phase: g.phase, placeId: g.placeId, modeId: g.modeId,
      catches: g.catches.length, coins: g.coins, tension: g.tension,
      pulling: g.fish ? g.fish.pulling : false, nights: g.profile.nights.length,
      sound: g.profile.options.sound,
    };
  });

  const log = {};
  // menu -> place picker: choose Danau + Hard, back
  log.menuScreen = (await state()).screen;
  await tap(552, 280); // PILIH TEMPAT
  await page.waitForTimeout(250);
  log.placeScreen = (await state()).screen;
  await tap(640, 200); // Danau card (middle)
  await tap(894, 373); // HARD chip
  await page.waitForTimeout(150);
  const picked = await state();
  log.pickedPlace = picked.placeId;
  log.pickedMode = picked.modeId;
  await tap(91, 446); // KEMBALI
  await page.waitForTimeout(200);
  // back to bagan+medium for the catch measurement
  await tap(552, 280);
  await page.waitForTimeout(200);
  await tap(260, 200); // Bagan card
  await tap(682, 373); // MEDIUM chip
  await tap(91, 446);
  await page.waitForTimeout(200);

  // MULAI MAIN
  await tap(640, 215);
  await page.waitForTimeout(300);
  log.playScreen = (await state()).screen;

  // cast: tap action, wait for power, tap again
  await tap(1158, 419);
  await page.waitForTimeout(700);
  await tap(1158, 419);
  for (let i = 0; i < 60; i++) {
    if ((await state()).phase === 'bite') break;
    await page.waitForTimeout(100);
  }
  await tap(1158, 419); // strike
  // reel with tension reading; measure fight duration
  let reelStart = null;
  let reelDur = 0;
  for (let i = 0; i < 400; i++) {
    const st = await state();
    if (st.phase === 'reel' && reelStart === null) reelStart = Date.now();
    if (st.phase === 'caught') { reelDur = (Date.now() - reelStart) / 1000; break; }
    if (st.phase !== 'reel') break;
    if (st.tension < 55 && !st.pulling) {
      await page.keyboard.down('Space');
      await page.waitForTimeout(200);
      await page.keyboard.up('Space');
    } else {
      await page.waitForTimeout(140);
    }
  }
  await page.waitForTimeout(400);
  const after = await state();
  log.catches = after.catches;
  log.coins = after.coins;
  log.reelDur = reelDur;
  await page.screenshot({ path: new URL(`./${shotName}`, import.meta.url).pathname, type: 'jpeg', quality: 85 });

  // book via BUKU button, back to play
  await tap(314, 443);
  await page.waitForTimeout(250);
  log.bookScreen = (await state()).screen;
  await tap(91, 446);
  await page.waitForTimeout(200);
  log.backToPlay = (await state()).screen;
  // shop via TOKO, back
  await tap(426, 443);
  await page.waitForTimeout(250);
  log.shopScreen = (await state()).screen;
  await tap(91, 446);
  await page.waitForTimeout(200);
  // menu via MENU button, options toggle sound off/on
  await tap(68, 79);
  await page.waitForTimeout(200);
  log.menuAgain = (await state()).screen;
  await tap(753, 336); // OPTION
  await page.waitForTimeout(250);
  log.optionsScreen = (await state()).screen;
  await tap(770, 162); // sound toggle
  await page.waitForTimeout(150);
  log.soundAfterToggle = (await state()).sound;
  await tap(770, 162);
  await tap(91, 446);
  await page.waitForTimeout(200);
  log.finalScreen = (await state()).screen;

  await page.close();
  return { label, log, errors };
}

const a = await playFlow({ width: 412, height: 800 }, 'portrait 412x800', 'play-portrait.jpg');
const b = await playFlow({ width: 800, height: 412 }, 'landscape 800x412', 'play-landscape.jpg');
await browser.close();
server.close();

let fail = 0;
for (const r of [a, b]) {
  const L = r.log;
  const ok = r.errors.length === 0
    && L.menuScreen === 'menu' && L.placeScreen === 'place'
    && L.pickedPlace === 'danau' && L.pickedMode === 'hard'
    && L.playScreen === 'play' && L.catches >= 1 && L.reelDur > 0 && L.reelDur <= 15
    && L.bookScreen === 'book' && L.backToPlay === 'play' && L.shopScreen === 'shop'
    && L.menuAgain === 'menu' && L.optionsScreen === 'options'
    && L.soundAfterToggle === false && L.finalScreen === 'menu';
  console.log(`${ok ? 'PASS' : 'FAIL'} ${r.label}: catches=${L.catches} reel=${L.reelDur.toFixed(1)}s coins=${L.coins} place=${L.pickedPlace}/${L.pickedMode} book=${L.bookScreen} shop=${L.shopScreen} opt=${L.optionsScreen} sound=${L.soundAfterToggle} errors=${r.errors.length}`);
  if (!ok) { fail++; console.log('  detail:', JSON.stringify(L), r.errors.slice(0, 3)); }
}
process.exit(fail ? 1 : 0);
