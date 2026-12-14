// One-off check: the single-file v5 preview loads and plays.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
});
const page = await browser.newPage({ viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(new URL('../../files/fishing-v5-play.html', import.meta.url).href, { waitUntil: 'load' });
await page.waitForTimeout(700);
const box = await page.locator('#game').boundingBox();
const tap = async (lx, ly) => page.touchscreen.tap(box.x + (lx / 1280) * box.width, box.y + (ly / 480) * box.height);
await tap(640, 215); // MULAI MAIN
await page.waitForTimeout(300);
const screen = await page.evaluate(() => window.__bagan.g.screen);
await tap(1158, 419); // LEMPAR (charge)
await page.waitForTimeout(500);
await tap(1158, 419); // release
await page.waitForTimeout(400);
const phase = await page.evaluate(() => window.__bagan.g.phase);
console.log(`preview: screen=${screen} phase=${phase} errors=${errors.length ? errors : 'none'}`);
await browser.close();
process.exit(screen === 'play' && phase === 'wait' && errors.length === 0 ? 0 : 1);
