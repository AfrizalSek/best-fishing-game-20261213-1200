// FPS probe: measures render FPS in play (reel phase) headless,
// with antialias on and off. SwiftShader software rendering on a
// shared-CPU VM — real phone GPUs are far faster.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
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
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
for (const aa of ['1', '0']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 480 } });
  await page.goto(`http://localhost:${port}/?seed=7&aa=${aa}`, { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const api = window.__bagan3d;
    api.startNight(api.g);
    api.g.phase = 'reel';
    api.g.tension = 58;
    api.g.reeling = true;
    api.g.fish = { sp: api.g.profile ? null : null, weight: 4.2, dist: 15, fightEff: 7, pullTimer: 1, pulling: true };
  }).catch(() => {});
  await page.evaluate(() => {
    const api = window.__bagan3d;
    // stage a real fish through the shot stager instead
    api.g.fish = null;
    api.g.phase = 'idle';
    api.pressAction();
  });
  await page.waitForTimeout(2500);
  const fps = await page.evaluate(() => window.__bagan3d.getFps());
  console.log(`antialias=${aa === '1' ? 'on' : 'off'}: ${fps} fps (play, headless SwiftShader)`);
  await page.close();
}
await browser.close();
server.close();
