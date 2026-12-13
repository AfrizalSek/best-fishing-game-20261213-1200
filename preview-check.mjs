// Loads the single-file preview from disk and verifies it boots
// to the menu and starts a night with zero page errors.
import { chromium } from 'playwright-core';

const file = new URL('../../files/fishing-v6-hybrid-play.html', import.meta.url).pathname;
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 412, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`file://${file}`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
const booted = await page.evaluate(() => !!window.__bagan3d && window.__bagan3d.g.screen === 'menu');
await page.evaluate(() => window.__bagan3d.startNight(window.__bagan3d.g));
await page.waitForTimeout(800);
const playing = await page.evaluate(() => window.__bagan3d.g.screen === 'play');
await page.screenshot({ path: '/tmp/fish3d-checks/preview-play.jpg', type: 'jpeg', quality: 85 });
console.log('booted menu:', booted, '| playing:', playing, '| pageerrors:', errors.length ? errors : 'none');
await browser.close();
process.exit(booted && playing && errors.length === 0 ? 0 : 1);
