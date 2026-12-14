// Builds the single-file phone preview by inlining the game modules.
import { readFileSync, writeFileSync } from 'node:fs';

const order = ['rng.js', 'species.js', 'state.js', 'render.js', 'main.js'];
let js = '';
for (const f of order) {
  let src = readFileSync(new URL(`./game/src/${f}`, import.meta.url), 'utf8');
  src = src
    .replace(/^import[\s\S]*?from\s+'[^']+';$/gm, '')
    .replace(/^export\s*\{[^}]*\};?$/gm, '')
    .replace(/^export\s+/gm, '');
  js += `\n// ===== ${f} =====\n${src}`;
}

const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>BAGAN MALAM: 48 Ikan · 3 Tempat · 3 Mode · 4 Umpan · 6 Alat</title>
<style>
  html, body { margin:0; padding:0; height:100%; background:#04101f; display:flex; align-items:center; justify-content:center; overflow:hidden; font-family:system-ui,sans-serif; touch-action:none; -webkit-user-select:none; user-select:none; }
  #game { display:block; border-radius:8px; box-shadow:0 0 42px rgba(255,180,60,.22); background:#0a2c4e; }
</style>
</head>
<body>
<canvas id="game" width="1280" height="480"></canvas>
<script>
${js}
</script>
</body>
</html>`;

const out = new URL('../../files/fishing-v7-play.html', import.meta.url).pathname;
writeFileSync(out, html);
console.log('preview written', out, html.length, 'bytes');
