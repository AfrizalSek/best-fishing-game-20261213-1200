// Per-place camera check shots for Ahmad (not entry screenshots):
// staged mid-wait gameplay at each of the 3 places, 1280x480.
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
});
const page = await browser.newPage({ viewport: { width: 1280, height: 480 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
for (const place of ['bagan', 'danau', 'muara']) {
  await page.goto(`http://localhost:${port}/?shot=${place}&seed=7`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: new URL(`../../files/fishing-v5-place-${place}.jpg`, import.meta.url).pathname, type: 'jpeg', quality: 88 });
  console.log('place shot', place);
}
await browser.close();
server.close();
console.log('pageerrors:', errors.length ? errors : 'none');
