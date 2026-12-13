// BAGAN MALAM 3D hand-in program.
// Stages game/ and screenshots/ from this repository into the
// output directory and writes dossier.json via the kit builder.
// Node 22, no build step, no network.

import { cpSync, mkdirSync, writeFileSync, chmodSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function stageTree(src, dst) {
  mkdirSync(dst, { recursive: true });
  chmodSync(dst, 0o755);
  for (const name of readdirSync(src).sort()) {
    const from = join(src, name);
    const to = join(dst, name);
    if (statSync(from).isDirectory()) {
      stageTree(from, to);
    } else {
      cpSync(from, to);
      chmodSync(to, 0o644);
    }
  }
}

stageTree(join(here, 'game'), join(out, 'game'));
stageTree(join(here, 'screenshots'), join(out, 'screenshots'));

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(out, 'dossier.json'), dossier);
chmodSync(join(out, 'dossier.json'), 0o644);

console.log(`BAGAN MALAM 3D staged: dossier ${dossier.length} bytes`);
