// Takes the 4 staged screenshots at exactly 1280x480 with Playwright.
// WebGL renders through SwiftShader headless; the staged state and
// fixed clock make every run produce the same pixels.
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

const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
mkdirSync(new URL('./screenshots/', import.meta.url).pathname, { recursive: true });
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 480 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
for (const s of shots) {
  await page.goto(`http://localhost:${port}/${s.query}`, { waitUntil: 'load' });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: new URL(`./screenshots/${s.name}`, import.meta.url).pathname, type: 'jpeg', quality: 88 });
  console.log('shot', s.name);
}
await browser.close();
server.close();
console.log('pageerrors:', errors.length ? errors : 'none');
