// BAGAN MALAM v6 HYBRID — illustrated 2D fish as sprites in the
// 3D world (Ahmad: ikan dibuat 2D supaya gambarnya bagus).
// Each species is painted procedurally on an offscreen canvas
// (body profile per family, scales, fins, eye, pattern), then
// mapped on a segmented plane whose vertices undulate with a
// travelling head-to-tail wave. Painting is seeded per species
// name and animation is a pure function of t, so staged
// screenshots stay byte-identical.

import * as THREE from '../vendor/three.module.min.js';
import { hash01 } from './rng.js';

const fClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fLerp = (a, b, k) => a + (b - a) * k;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbCss(r, g, b, a = 1) {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
}
function mixCss(h1, h2, k, a = 1) {
  const A = hexRgb(h1); const B = hexRgb(h2);
  return rgbCss(fLerp(A[0], B[0], k), fLerp(A[1], B[1], k), fLerp(A[2], B[2], k), a);
}
function shadeCss(hex, k, a = 1) {
  const A = hexRgb(hex);
  return rgbCss(A[0] * k, A[1] * k, A[2] * k, a);
}
function nameSeed(name) {
  let s = 7;
  for (let i = 0; i < name.length; i++) s = (Math.imul(s, 31) + name.charCodeAt(i)) >>> 0;
  return s % 100000;
}

// Shape families (pure, node-testable): deep-bodied kakap/kerapu,
// torpedo tuna/tenggiri/marlin, long cendro/julung/eel, plus
// ray and catfish specials.
export function fishKindOf(sp) {
  if (!sp) return 'mid';
  const n = sp.name;
  if (n.includes('Pari')) return 'ray';
  if (n === 'Sidat' || n === 'Belida') return 'eel';
  if (n.includes('Lele') || n.includes('Baung') || n.includes('Sembilang') || n.includes('Manyung') || n === 'Patin') return 'catfish';
  if (sp.pattern === 'fin' || sp.len >= 1.05) return 'torpedo';
  if (sp.hgt <= 0.14) return 'long';
  if (sp.hgt >= 0.32) return 'deep';
  return 'mid';
}

// Half-height profile along the spine, u=0 nose .. 1 tail base.
export function profileHalf(sp, u) {
  const kind = fishKindOf(sp);
  let p;
  if (kind === 'deep') p = Math.pow(Math.sin(Math.PI * (0.06 + u * 0.8)), 0.8);
  else if (kind === 'torpedo') p = Math.pow(Math.sin(Math.PI * (0.1 + u * 0.78)), 0.95) * (1 - u * 0.22);
  else if (kind === 'long') p = Math.sin(Math.PI * (0.05 + u * 0.86)) * 0.85 + 0.12;
  else if (kind === 'eel') p = Math.sin(Math.PI * (0.04 + u * 0.88)) * 0.7 + 0.18;
  else if (kind === 'catfish') p = Math.pow(Math.sin(Math.PI * (0.09 + u * 0.8)), 0.9) * (1 - u * 0.12);
  else if (kind === 'ray') p = Math.pow(Math.sin(Math.PI * (0.05 + u * 0.82)), 0.7);
  else p = Math.pow(Math.sin(Math.PI * (0.08 + u * 0.8)), 0.9);
  return Math.max(0.05, p);
}

const TEX_W = 640;
const TEX_H = 320;

function paintRay(ctx, sp, seed) {
  // flat diamond disc, spotted, whip tail trailing left
  const cx = 400; const cy = 160;
  const rx = 190; const ry = 118;
  const grad = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  grad.addColorStop(0, shadeCss(sp.c2, 1.05));
  grad.addColorStop(0.45, sp.c2);
  grad.addColorStop(0.8, sp.c1);
  grad.addColorStop(1, mixCss(sp.c1, '#f4f7f5', 0.5));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx + rx, cy);
  ctx.quadraticCurveTo(cx + rx * 0.35, cy - ry, cx - rx * 0.55, cy - ry * 0.42);
  ctx.quadraticCurveTo(cx - rx, cy, cx - rx * 0.55, cy + ry * 0.42);
  ctx.quadraticCurveTo(cx + rx * 0.35, cy + ry, cx + rx, cy);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(18,24,20,0.4)';
  for (let i = 0; i < 26; i++) {
    const px = cx - rx * 0.7 + hash01(seed + i * 3) * rx * 1.55;
    const py = cy + (hash01(seed + i * 5) - 0.5) * ry * 1.5;
    ctx.beginPath();
    ctx.arc(px, py, 4 + hash01(seed + i * 7) * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.ellipse(cx + 30, cy - ry * 0.42, rx * 0.55, ry * 0.2, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // whip tail
  ctx.strokeStyle = shadeCss(sp.c2, 0.8);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.95, cy);
  ctx.quadraticCurveTo(cx - rx * 1.5, cy + 26, 36, cy + 44);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.95, cy);
  ctx.quadraticCurveTo(cx - rx * 1.5, cy - 20, 44, cy - 30);
  ctx.stroke();
  // eyes on top of the disc + spiracles
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#14181c';
    ctx.beginPath();
    ctx.arc(cx + rx * 0.52, cy + s * 16, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + rx * 0.52 + 3, cy + s * 16 - 3, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintFish(ctx, sp) {
  const seed = nameSeed(sp.name);
  const kind = fishKindOf(sp);
  if (kind === 'ray') { paintRay(ctx, sp, seed); return; }

  const cy = TEX_H / 2;
  const marlin = sp.name.includes('Marlin');
  const noseX = marlin ? 548 : 596;
  const tailBaseX = kind === 'eel' ? 120 : 176;
  const maxH = Math.min(130, 292 * sp.hgt * (kind === 'eel' ? 0.62 : 1));
  const N = 26;
  const spine = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    spine.push({
      u,
      x: noseX - u * (noseX - tailBaseX),
      h: maxH * profileHalf(sp, u),
    });
  }
  const at = (u) => spine[Math.round(fClamp(u, 0, 1) * N)];

  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(spine[0].x, cy - spine[0].h * 0.3);
    for (let i = 1; i <= N; i++) {
      const p = spine[i]; const q = spine[i - 1];
      ctx.quadraticCurveTo(q.x, cy - q.h, (q.x + p.x) / 2, cy - (q.h + p.h) / 2);
    }
    ctx.lineTo(tailBaseX, cy);
    for (let i = N; i >= 1; i--) {
      const p = spine[i]; const q = spine[i - 1];
      ctx.quadraticCurveTo(p.x, cy + p.h, (q.x + p.x) / 2, cy + (q.h + p.h) / 2);
    }
    ctx.quadraticCurveTo(spine[0].x, cy + spine[0].h * 0.34, spine[0].x, cy - spine[0].h * 0.3);
    ctx.closePath();
  };

  const finFill = (alpha) => mixCss(sp.c2, sp.c1, 0.25, alpha);
  const finRays = (x0, y0, x1, y1, n, spread) => {
    ctx.strokeStyle = shadeCss(sp.c2, 0.55, 0.5);
    ctx.lineWidth = 1.6;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(fLerp(x0, x1, k) + spread * (k - 0.5), fLerp(y0, y1, k));
      ctx.stroke();
    }
  };

  // tail fin (behind body)
  const tailH = kind === 'deep' ? maxH * 1.25 : kind === 'torpedo' ? maxH * 1.5 : maxH * 1.05;
  const tailW = kind === 'eel' ? 84 : 128;
  ctx.fillStyle = finFill(0.95);
  ctx.beginPath();
  ctx.moveTo(tailBaseX + 6, cy);
  if (kind === 'torpedo') {
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.62, cy - tailH * 0.6, tailBaseX - tailW, cy - tailH);
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.5, cy - tailH * 0.16, tailBaseX - tailW * 0.56, cy);
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.5, cy + tailH * 0.16, tailBaseX - tailW, cy + tailH);
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.62, cy + tailH * 0.6, tailBaseX + 6, cy);
  } else if (kind === 'eel') {
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.8, cy - tailH * 0.5, tailBaseX - tailW, cy);
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.8, cy + tailH * 0.5, tailBaseX + 6, cy);
  } else {
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.8, cy - tailH * 0.85, tailBaseX - tailW, cy - tailH * 0.7);
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.55, cy, tailBaseX - tailW, cy + tailH * 0.7);
    ctx.quadraticCurveTo(tailBaseX - tailW * 0.8, cy + tailH * 0.85, tailBaseX + 6, cy);
  }
  ctx.closePath();
  ctx.fill();
  finRays(tailBaseX, cy, tailBaseX - tailW * 0.92, cy - tailH * 0.6, 4, tailH * 0.9);
  finRays(tailBaseX, cy, tailBaseX - tailW * 0.92, cy + tailH * 0.6, 4, tailH * 0.9);

  // dorsal + anal fins (behind body top/bottom edges)
  const d0 = at(0.3); const d1 = at(0.62);
  const dorsalH = marlin ? maxH * 0.85 : kind === 'deep' ? maxH * 0.42 : maxH * 0.34;
  ctx.fillStyle = finFill(0.92);
  ctx.beginPath();
  ctx.moveTo(d0.x, cy - d0.h * 0.94);
  ctx.quadraticCurveTo((d0.x + d1.x) / 2, cy - Math.max(d0.h, d1.h) - dorsalH, d1.x, cy - d1.h * 0.94);
  ctx.closePath();
  ctx.fill();
  finRays(d0.x, cy - d0.h * 0.9, d1.x, cy - d1.h * 0.9, 6, dorsalH * 0.5);
  const a0 = at(0.58); const a1 = at(0.82);
  ctx.beginPath();
  ctx.moveTo(a0.x, cy + a0.h * 0.94);
  ctx.quadraticCurveTo((a0.x + a1.x) / 2, cy + Math.max(a0.h, a1.h) + maxH * 0.26, a1.x, cy + a1.h * 0.94);
  ctx.closePath();
  ctx.fill();
  if (kind === 'eel') {
    // continuous fin fringe along the rear body
    ctx.strokeStyle = finFill(0.85);
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (let i = 12; i <= N; i++) {
      const p = spine[i];
      const y = cy - p.h - 3 + Math.sin(i * 1.7) * 2;
      if (i === 12) ctx.moveTo(p.x, y); else ctx.lineTo(p.x, y);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let i = 12; i <= N; i++) {
      const p = spine[i];
      const y = cy + p.h + 3 + Math.sin(i * 1.7 + 1) * 2;
      if (i === 12) ctx.moveTo(p.x, y); else ctx.lineTo(p.x, y);
    }
    ctx.stroke();
  }

  // body fill: dark back -> flank -> bright belly
  const grad = ctx.createLinearGradient(0, cy - maxH, 0, cy + maxH);
  grad.addColorStop(0, shadeCss(sp.c2, 0.82));
  grad.addColorStop(0.28, sp.c2);
  grad.addColorStop(0.52, mixCss(sp.c2, sp.c1, 0.55));
  grad.addColorStop(0.74, sp.c1);
  grad.addColorStop(0.9, mixCss(sp.c1, '#f6f9f7', 0.65));
  grad.addColorStop(1, mixCss(sp.c1, '#aebfc6', 0.55));
  ctx.fillStyle = grad;
  bodyPath();
  ctx.fill();

  ctx.save();
  bodyPath();
  ctx.clip();

  // dark back band + iridescent sheen streaks
  ctx.fillStyle = shadeCss(sp.c2, 0.7, 0.35);
  ctx.beginPath();
  ctx.ellipse((noseX + tailBaseX) / 2, cy - maxH * 0.86, (noseX - tailBaseX) * 0.52, maxH * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,235,255,0.20)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 3; i++) {
    const p = at(0.24 + i * 0.16);
    ctx.beginPath();
    ctx.moveTo(p.x + 26, cy - p.h * 0.55);
    ctx.quadraticCurveTo(p.x, cy - p.h * 0.3, p.x - 30, cy - p.h * 0.42);
    ctx.stroke();
  }

  // species pattern
  if (sp.pattern === 'stripe') {
    ctx.fillStyle = 'rgba(8,26,48,0.34)';
    for (let i = 0; i < 5; i++) {
      const p = at(0.2 + i * 0.15);
      ctx.save();
      ctx.translate(p.x, cy);
      ctx.rotate(0.1);
      ctx.fillRect(-9, -maxH * 1.2, 18, maxH * 2.4);
      ctx.restore();
    }
  } else if (sp.pattern === 'band') {
    ctx.fillStyle = 'rgba(8,26,48,0.27)';
    for (let i = 0; i < 4; i++) {
      const p = at(0.26 + i * 0.17);
      ctx.beginPath();
      ctx.ellipse(p.x, cy, 15, p.h * 1.02, 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'spot') {
    const ringed = sp.name.includes('Macan');
    for (let i = 0; i < 22; i++) {
      const p = at(0.08 + hash01(seed + i * 3) * 0.82);
      const py = cy + (hash01(seed + i * 5) - 0.5) * p.h * 1.5;
      const r = 4 + hash01(seed + i * 7) * 8;
      ctx.fillStyle = 'rgba(16,20,16,0.42)';
      ctx.beginPath();
      ctx.arc(p.x + (hash01(seed + i * 11) - 0.5) * 22, py, r, 0, Math.PI * 2);
      ctx.fill();
      if (ringed) {
        ctx.strokeStyle = 'rgba(16,20,16,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, py, r * 1.7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (sp.pattern === 'fin') {
    // tuna/marlin: finlets + dark cape over the back
    ctx.fillStyle = shadeCss(sp.c2, 0.75, 0.5);
    ctx.beginPath();
    ctx.ellipse((noseX + tailBaseX) / 2, cy - maxH * 0.62, (noseX - tailBaseX) * 0.5, maxH * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sp.c1;
    for (let i = 0; i < 4; i++) {
      const p = at(0.68 + i * 0.07);
      ctx.beginPath();
      ctx.moveTo(p.x, cy - p.h * 0.92);
      ctx.lineTo(p.x - 13, cy - p.h * 1.5);
      ctx.lineTo(p.x - 22, cy - p.h * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x, cy + p.h * 0.92);
      ctx.lineTo(p.x - 13, cy + p.h * 1.5);
      ctx.lineTo(p.x - 22, cy + p.h * 0.88);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // plain: soft mottling so the flank never reads flat
    for (let i = 0; i < 12; i++) {
      const p = at(0.1 + hash01(seed + i * 13) * 0.75);
      ctx.fillStyle = `rgba(20,30,40,${0.05 + hash01(seed + i) * 0.06})`;
      ctx.beginPath();
      ctx.ellipse(p.x, cy + (hash01(seed + i * 17) - 0.5) * p.h, 16 + hash01(seed + i * 19) * 20, 8 + hash01(seed + i * 23) * 10, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // scale shimmer rows
  ctx.lineWidth = 1.4;
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 9; i++) {
      const p = at(0.16 + i * 0.085);
      const yy = cy - p.h * 0.5 + r * p.h * 0.34;
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(p.x, yy, 13, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.07)';
      ctx.beginPath();
      ctx.arc(p.x, yy + 3, 13, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
  }

  // lateral line following the spine
  ctx.strokeStyle = 'rgba(6,18,30,0.3)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  spine.forEach((p, i) => {
    const y = cy - p.h * 0.1;
    if (i === 0) ctx.moveTo(p.x - 8, y); else ctx.lineTo(p.x, y);
  });
  ctx.stroke();

  // wet specular band + head sheen
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.beginPath();
  ctx.ellipse(at(0.34).x, cy - at(0.34).h * 0.52, 120, maxH * 0.17, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(at(0.12).x, cy - at(0.12).h * 0.4, 42, maxH * 0.2, -0.1, 0, Math.PI * 2);
  ctx.fill();
  // belly soft shadow
  const bellyGrad = ctx.createLinearGradient(0, cy + maxH * 0.3, 0, cy + maxH);
  bellyGrad.addColorStop(0, 'rgba(10,24,40,0)');
  bellyGrad.addColorStop(1, 'rgba(10,24,40,0.22)');
  ctx.fillStyle = bellyGrad;
  ctx.fillRect(tailBaseX - 20, cy, noseX - tailBaseX + 40, maxH);
  ctx.restore();

  // gill curve + operculum sheen
  const gill = at(0.17);
  ctx.strokeStyle = 'rgba(8,20,34,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gill.x + 6, cy - gill.h * 0.72);
  ctx.quadraticCurveTo(gill.x - 16, cy, gill.x + 6, cy + gill.h * 0.72);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gill.x + 12, cy - gill.h * 0.6);
  ctx.quadraticCurveTo(gill.x - 8, cy, gill.x + 12, cy + gill.h * 0.6);
  ctx.stroke();

  // pectoral fin (painted base; a 3D flap plane adds motion)
  const pec = at(0.2);
  ctx.fillStyle = finFill(0.85);
  ctx.beginPath();
  ctx.moveTo(pec.x, cy + pec.h * 0.28);
  ctx.quadraticCurveTo(pec.x - 34, cy + pec.h * 0.95, pec.x - 58, cy + pec.h * 0.72);
  ctx.quadraticCurveTo(pec.x - 26, cy + pec.h * 0.42, pec.x, cy + pec.h * 0.28);
  ctx.closePath();
  ctx.fill();
  finRays(pec.x, cy + pec.h * 0.3, pec.x - 52, cy + pec.h * 0.78, 3, 16);

  // marlin bill
  if (marlin) {
    ctx.fillStyle = shadeCss(sp.c2, 0.9);
    ctx.beginPath();
    ctx.moveTo(noseX - 4, cy - 5);
    ctx.lineTo(634, cy + 1);
    ctx.lineTo(noseX - 4, cy + 7);
    ctx.closePath();
    ctx.fill();
  }

  // mouth + lips; catfish whiskers
  ctx.strokeStyle = 'rgba(10,16,22,0.65)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(noseX - 2, cy + spine[0].h * 0.12);
  ctx.quadraticCurveTo(noseX - 20, cy + spine[0].h * 0.3, noseX - 34, cy + spine[0].h * 0.24);
  ctx.stroke();
  if (kind === 'catfish') {
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(noseX - 8, cy + s * 4);
      ctx.quadraticCurveTo(noseX + 16, cy + s * 16, noseX + 30, cy + s * 30);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(noseX - 14, cy + s * 8);
      ctx.quadraticCurveTo(noseX + 4, cy + s * 24, noseX + 12, cy + s * 38);
      ctx.stroke();
    }
  }

  // eye: iris, pupil, highlight, eyelid
  const eyeP = at(0.09);
  const eyeR = kind === 'eel' ? 6 : 10.5;
  const ex = eyeP.x - 2;
  const ey = cy - eyeP.h * 0.3;
  ctx.fillStyle = mixCss(sp.c2, '#d8b25a', 0.45);
  ctx.beginPath();
  ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#101418';
  ctx.beginPath();
  ctx.arc(ex + 1.5, ey, eyeR * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex + eyeR * 0.32, ey - eyeR * 0.34, eyeR * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,20,34,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ex, ey, eyeR + 1.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  // nostril
  ctx.fillStyle = 'rgba(8,20,34,0.5)';
  ctx.beginPath();
  ctx.arc(noseX - 26, cy - spine[0].h * 0.3, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

const textureCache = new Map();
export function getFishTexture(sp) {
  let tex = textureCache.get(sp.name);
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = TEX_W;
  c.height = TEX_H;
  paintFish(c.getContext('2d'), sp);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(sp.name, tex);
  return tex;
}

let finTexture = null;
function getFinTexture() {
  if (finTexture) return finTexture;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.moveTo(64, 4);
  ctx.quadraticCurveTo(6, 60, 18, 118);
  ctx.quadraticCurveTo(64, 96, 110, 118);
  ctx.quadraticCurveTo(122, 60, 64, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(64, 8);
    ctx.lineTo(22 + i * 21, 112);
    ctx.stroke();
  }
  finTexture = new THREE.CanvasTexture(c);
  finTexture.colorSpace = THREE.SRGBColorSpace;
  return finTexture;
}

// Build one illustrated fish sprite. Root group yaw = heading;
// body group takes pitch/roll. animate() bends the plane's
// vertices with a travelling wave (pure function of t).
export function buildFishSprite(sp, scale = 1) {
  const kind = fishKindOf(sp);
  const W = 2.05 * sp.len * scale;
  const H = W * 0.5;
  const geo = new THREE.PlaneGeometry(W, H, 28, 6);
  const base = geo.attributes.position.array.slice();
  const mat = new THREE.MeshBasicMaterial({
    map: getFishTexture(sp),
    transparent: true,
    alphaTest: 0.06,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const body = new THREE.Group();
  body.add(mesh);

  // flapping pectoral fin plane (pivot at its top edge)
  const finGeo = new THREE.PlaneGeometry(W * 0.2, H * 0.34);
  finGeo.translate(0, -H * 0.17, 0);
  const finMat = new THREE.MeshBasicMaterial({
    map: getFinTexture(),
    color: new THREE.Color(sp.c2),
    transparent: true,
    alphaTest: 0.06,
    side: THREE.DoubleSide,
  });
  const fin = new THREE.Mesh(finGeo, finMat);
  fin.position.set(W * 0.17, -H * 0.1, 0.012);
  body.add(fin);

  // mouth dot that opens while fighting
  const mouth = new THREE.Mesh(
    new THREE.CircleGeometry(W * 0.032, 12),
    new THREE.MeshBasicMaterial({ color: 0x14100e, transparent: true, opacity: 0.85 }),
  );
  mouth.position.set(W * 0.452, -H * 0.045, 0.014);
  mouth.scale.set(1, 0.3, 1);
  body.add(mouth);

  const root = new THREE.Group();
  root.add(body);
  root.traverse((o) => o.layers.enable(1));

  const white = new THREE.Color(0xffffff);
  const deepTint = new THREE.Color(0x5f87ad);
  const tmpColor = new THREE.Color();

  function animate(t, speed = 1, amp = 1, fight = 0) {
    const w = t * 5.4 * speed;
    const pos = geo.attributes.position.array;
    const ampY = 0.17 * H * amp * (1 + fight * 0.75);
    const ampZ = 0.11 * H * amp * (1 + fight * 0.5);
    for (let i = 0; i < pos.length; i += 3) {
      const bx = base[i];
      const by = base[i + 1];
      const u = 0.5 - bx / W;
      const wave = Math.pow(Math.max(0, u), 1.3);
      const ph = w - u * 3.8;
      let dy = Math.sin(ph) * ampY * wave + Math.sin(w + 0.7) * 0.02 * H * (1 - u);
      let dz = Math.cos(ph) * ampZ * wave;
      if (kind === 'ray') {
        const wing = Math.pow(Math.abs(by) / (H / 2), 2);
        dz += Math.sin(w * 1.05) * 0.24 * H * wing * amp;
        dy *= 0.4;
      }
      pos[i] = bx;
      pos[i + 1] = by + dy;
      pos[i + 2] = dz;
    }
    geo.attributes.position.needsUpdate = true;
    fin.rotation.z = 0.55 + Math.sin(w * 1.7) * 0.38 * (0.55 + amp * 0.45);
    fin.rotation.y = Math.sin(w * 1.7 + 0.6) * 0.3;
    body.rotation.x = Math.sin(w * 0.5) * 0.05 * amp;
  }

  function setSubmerged(k) {
    tmpColor.copy(white).lerp(deepTint, fClamp(k, 0, 1));
    mat.color.copy(tmpColor);
    finMat.color.copy(new THREE.Color(sp.c2)).lerp(deepTint, fClamp(k, 0, 1) * 0.7);
  }

  function setMouth(open) {
    mouth.scale.y = 0.3 + fClamp(open, 0, 1) * 1.5;
    mouth.material.opacity = 0.35 + fClamp(open, 0, 1) * 0.6;
  }

  const mouthLocal = new THREE.Vector3(W * 0.47, -H * 0.04, 0);
  function mouthWorld(out) {
    root.updateMatrixWorld(true);
    return out.copy(mouthLocal).applyMatrix4(body.matrixWorld);
  }

  function dispose() {
    geo.dispose();
    finGeo.dispose();
    mouth.geometry.dispose();
    mat.dispose();
    finMat.dispose();
    mouth.material.dispose();
  }

  return { root, body, animate, setSubmerged, setMouth, mouthWorld, dispose, L: W, H, kind };
}
