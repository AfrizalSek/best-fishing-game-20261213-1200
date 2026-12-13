// Extra visual checks: per-place camera + cast swing frame.
// Output: /tmp/fish3d-checks/*.jpg (not part of the entry).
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
mkdirSync('/tmp/fish3d-checks', { recursive: true });
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 480 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
for (const name of ['bagan', 'danau', 'muara', 'cast', 'cover']) {
  await page.goto(`http://localhost:${port}/?shot=${name}&seed=7`, { waitUntil: 'load' });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `/tmp/fish3d-checks/${name}.jpg`, type: 'jpeg', quality: 88 });
  console.log('check', name);
}
await browser.close();
server.close();
console.log('pageerrors:', errors.length ? errors : 'none');
