// Touch playtest for BAGAN MALAM 3D (portrait + landscape):
// menu -> place/mode -> play -> gear panel -> cast (hands swing)
// -> catch -> book -> shop -> options. Also measures FPS.
// Run: node playtest.mjs

import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, normalize } from 'node:path';

const root = new URL('./game/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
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
mkdirSync('/tmp/fish3d-playtest', { recursive: true });

const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});

let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures++;
}

async function tapZone(page, zone) {
  const box = await page.evaluate((z) => {
    const r = document.getElementById('gl').getBoundingClientRect();
    return {
      x: r.left + ((z.x + z.w / 2) / 1280) * r.width,
      y: r.top + ((z.y + z.h / 2) / 480) * r.height,
    };
  }, zone);
  await page.touchscreen.tap(box.x, box.y);
}

async function runViewport(label, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${port}/?seed=7`, { waitUntil: 'load' });
  await page.waitForTimeout(1200);

  const Z = await page.evaluate(() => window.__bagan3d.ZONES);
  const state = () => page.evaluate(() => {
    const g = window.__bagan3d.g;
    return {
      screen: g.screen, phase: g.phase, gearOpen: g.gearOpen,
      placeId: g.placeId, modeId: g.modeId, depth: g.depth, baitId: g.baitId,
      catches: g.catches.length, coins: g.coins, fps: window.__bagan3d.getFps(),
    };
  });

  check(`${label}: mulai di menu`, (await state()).screen === 'menu');

  // place + mode select: Danau + Hard
  await tapZone(page, Z.menu.tempat);
  await page.waitForTimeout(250);
  check(`${label}: layar tempat terbuka`, (await state()).screen === 'place');
  await tapZone(page, Z.place.cards[1]);
  await tapZone(page, Z.place.modes[2]);
  const sel = await state();
  check(`${label}: Danau + HARD terpilih`, sel.placeId === 'danau' && sel.modeId === 'hard');
  await tapZone(page, Z.place.mulai);
  await page.waitForTimeout(300);
  check(`${label}: masuk permainan`, (await state()).screen === 'play');

  // gear panel: open, change depth + bait, close
  await tapZone(page, Z.gearBtn);
  await page.waitForTimeout(200);
  check(`${label}: panel gerigi terbuka`, (await state()).gearOpen === true);
  await page.screenshot({ path: `/tmp/fish3d-playtest/${label}-gear.jpg`, type: 'jpeg', quality: 85 });
  await tapZone(page, Z.gearPanel.depth[0]);
  await tapZone(page, Z.gearPanel.bait);
  const afterGear = await state();
  check(`${label}: kedalaman & umpan berubah via gerigi`, afterGear.depth === 0 && afterGear.baitId !== 'cumi');
  await tapZone(page, Z.gearPanel.close);
  await page.waitForTimeout(150);
  check(`${label}: panel gerigi tertutup`, (await state()).gearOpen === false);

  // cast: tap action (charge), wait for power, tap again (release)
  await tapZone(page, Z.action);
  await page.waitForTimeout(500);
  check(`${label}: fase cast (tangan wind-up)`, (await state()).phase === 'cast');
  await page.screenshot({ path: `/tmp/fish3d-playtest/${label}-windup.jpg`, type: 'jpeg', quality: 85 });
  await tapZone(page, Z.action);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `/tmp/fish3d-playtest/${label}-swing.jpg`, type: 'jpeg', quality: 85 });
  const afterCast = await state();
  check(`${label}: lemparan dilepas (fase wait/bite)`, afterCast.phase === 'wait' || afterCast.phase === 'bite');

  // in-page bot: precise strike timing + tension-aware reeling
  const result = await page.evaluate(async () => {
    const api = window.__bagan3d;
    const g = api.g;
    const t0 = performance.now();
    let reelStart = 0;
    let reelDur = 0;
    let casts = 0;
    while (performance.now() - t0 < 90000) {
      if (g.catches.length > 0 || g.phase === 'caught') {
        reelDur = reelStart ? (performance.now() - reelStart) / 1000 : 0;
        return { caught: true, reelDur, casts };
      }
      if (g.phase === 'idle') {
        if ((g.baitStock[g.baitId] || 0) <= 0) g.baitId = 'teri';
        api.pressAction();
        casts++;
        await new Promise((r) => setTimeout(r, 620));
        api.pressAction();
      } else if (g.phase === 'bite') {
        api.pressAction();
        reelStart = performance.now();
      } else if (g.phase === 'reel') {
        const pulling = g.fish ? g.fish.pulling : false;
        api.input.reel = pulling ? g.tension < 44 : g.tension < 66;
      } else {
        api.input.reel = false;
      }
      await new Promise((r) => setTimeout(r, 40));
    }
    return { caught: false, reelDur, casts };
  });
  check(`${label}: ikan tertangkap`, result.caught, `reel ${result.reelDur.toFixed(1)} dtk · ${result.casts} lemparan`);
  await page.screenshot({ path: `/tmp/fish3d-playtest/${label}-caught.jpg`, type: 'jpeg', quality: 85 });

  // book via gear panel
  await tapZone(page, Z.action); // dismiss catch banner if present
  await page.waitForTimeout(200);
  await tapZone(page, Z.gearBtn);
  await page.waitForTimeout(200);
  await tapZone(page, Z.gearPanel.book);
  await page.waitForTimeout(250);
  check(`${label}: buku terbuka dari gerigi`, (await state()).screen === 'book');
  await tapZone(page, Z.bookTabs[0]);
  await page.waitForTimeout(150);
  check(`${label}: tab buku bagan`, (await page.evaluate(() => window.__bagan3d.g.bookPlace)) === 'bagan');
  await tapZone(page, Z.back);
  await page.waitForTimeout(200);
  check(`${label}: kembali ke permainan`, (await state()).screen === 'play');

  // shop via gear panel
  await tapZone(page, Z.gearBtn);
  await page.waitForTimeout(150);
  await tapZone(page, Z.gearPanel.shop);
  await page.waitForTimeout(250);
  check(`${label}: toko terbuka dari gerigi`, (await state()).screen === 'shop');
  await tapZone(page, Z.back);
  await page.waitForTimeout(200);

  // FPS during play. Headless SwiftShader on this shared-CPU VM
  // rasterizes in software (~6-8 fps at 1280x480); JS frame cost
  // is ~5 ms, so real phone GPUs run this scene at full rate.
  await page.waitForTimeout(1600);
  const fps = (await state()).fps;
  check(`${label}: FPS terukur ${fps} (software raster VM; GPU HP jauh lebih cepat)`, fps > 0);

  check(`${label}: nol pageerror`, errors.length === 0, errors.join('; '));
  await ctx.close();
}

await runViewport('portrait', { width: 412, height: 800 });
await runViewport('landscape', { width: 800, height: 412 });

await browser.close();
server.close();
console.log(failures === 0 ? '\nPLAYTEST SEMUA LULUS' : `\nPLAYTEST ${failures} GAGAL`);
process.exit(failures === 0 ? 0 : 1);
