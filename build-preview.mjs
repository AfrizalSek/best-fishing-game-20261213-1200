// Builds the single-file phone preview for BAGAN MALAM 3D.
// Three.js is inlined by rewriting its module export list into a
// THREE namespace object; the game modules follow with imports
// stripped. The result runs offline from one HTML file.

import { readFileSync, writeFileSync } from 'node:fs';

function inlineThree() {
  const src = readFileSync(new URL('./game/vendor/three.module.min.js', import.meta.url), 'utf8');
  const m = src.match(/export\{([^}]*)\};?\s*$/);
  if (!m) throw new Error('three export list not found');
  const pairs = m[1].split(',').map((p) => {
    const [local, exported] = p.trim().split(/\s+as\s+/);
    return `${exported || local}:${local}`;
  });
  // IIFE scope: the minified build declares single-letter top-level
  // names that would collide with game module scope otherwise.
  return `const THREE=(()=>{\n${src.slice(0, m.index)}\nreturn {${pairs.join(',')}};\n})();\n`;
}

function inlineModule(file) {
  let src = readFileSync(new URL(`./game/src/${file}`, import.meta.url), 'utf8');
  src = src
    .replace(/^import[\s\S]*?from\s+'[^']+';$/gm, '')
    .replace(/^export\s*\{[^}]*\};?$/gm, '')
    .replace(/^export\s+/gm, '');
  return `\n// ===== ${file} =====\n${src}`;
}

const order = ['rng.js', 'species.js', 'state.js', 'fish2d.js', 'scene3d.js', 'ui.js', 'main.js'];
const js = inlineThree() + order.map(inlineModule).join('\n');

const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>BAGAN MALAM: 48 Ikan · 3 Tempat · 3 Mode</title>
<style>
  html, body { margin:0; padding:0; height:100%; background:#04101f; display:flex; align-items:center; justify-content:center; overflow:hidden; font-family:system-ui,sans-serif; touch-action:none; -webkit-user-select:none; user-select:none; }
  #stage { position:relative; border-radius:8px; box-shadow:0 0 42px rgba(255,180,60,.22); background:#0a2c4e; }
  #gl, #ui { position:absolute; left:0; top:0; display:block; }
  #ui { pointer-events:none; }
</style>
</head>
<body>
<div id="stage">
  <canvas id="gl" width="1280" height="480"></canvas>
  <canvas id="ui" width="1280" height="480"></canvas>
</div>
<script type="module">
${js}
</script>
</body>
</html>`;

const out = new URL('../../files/fishing-v6-hybrid-play.html', import.meta.url).pathname;
writeFileSync(out, html);
console.log('preview written', out, html.length, 'bytes');
