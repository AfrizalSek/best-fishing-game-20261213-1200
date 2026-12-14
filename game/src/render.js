// BAGAN MALAM renderer v5 — open-water camera pass.
// Ahmad (14 Dec 00:03 WIB): the v4 hut roof + big deck on the left
// made it look like the player had moved places. v5 puts the
// camera at the deck edge facing open water: sky/horizon on top,
// a wide water surface in the middle, the underwater cutaway
// below, and the deck reduced to a low strip at the very bottom
// where the first-person hands and rod sit. No hut, roof or posts
// in gameplay or on the cover; the lamp lives behind the player
// and shows only as warm light and its glitter path on the water.
// Each place faces its own water: night sea + moon (bagan),
// sunset lake + volcano on the horizon (danau), foggy morning
// water + distant mangrove line (muara). The main menu keeps a
// distant bagan silhouette as its title backdrop. All animation
// stays a pure function of (state, t) plus t-delta smoothing, so
// staged screenshots (fixed t) stay byte-identical.
// Logical canvas 1280x480.

import { hash01 } from './rng.js';
import { DEPTHS, BAITS, GEAR, SPECIES, PLACES, ALL_SPECIES, placeById, speciesOfPlace } from './species.js';
import { clockLabel, dayEarnings, safeZone, targetWithBonus, MODES, modeById } from './state.js';

export const W = 1280;
export const H = 480;
const HORIZON = 148;
const VPX = 640; // vanishing point x — camera faces the water dead ahead
const DECK_TOP = H - 34; // deck strip top edge; cutaway ends just under it

// Gradient cache: canvas gradients are reusable across frames; creating
// dozens per frame was the main render cost.
const gradCache = new Map();
function cachedGrad(ctx, key, make) {
  let gr = gradCache.get(key);
  if (!gr) { gr = make(); gradCache.set(key, gr); }
  return gr;
}
function linGrad(ctx, key, x0, y0, x1, y1, stops) {
  return cachedGrad(ctx, key, () => {
    const gr = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    return gr;
  });
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// --- easing + smoothing ----------------------------------------------------
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, f) => a + (b - a) * f;
const easeOutCubic = (v) => 1 - Math.pow(1 - clamp01(v), 3);
const easeInOut = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const easeOutBack = (v) => { v = clamp01(v); const c = 1.70158; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); };
// Frame-rate independent approach: rate ~ responsiveness per second.
const approach = (cur, target, rate, dt) => (dt <= 0 ? target : cur + (target - cur) * (1 - Math.exp(-rate * dt)));

// Visual state: smoothed positions so phase changes glide instead of
// snapping. Driven only by t-deltas; at fixed t (screenshots) dt is 0
// and everything snaps to its target, keeping shots deterministic.
const vis = {
  init: false, lastT: 0, phase: '', phaseT: -99,
  cam: 0, rodBend: 0.16, tension: 0, castPower: 0,
  fishX: 0, fishY: 0, fishLen: 0, fishRot: 0, fishOk: false,
  castFromX: 640, castFromY: 150, splashT: -99, splashX: 880,
  catchFromX: 760, catchFromY: 240,
  rodTipX: 640, rodTipY: 150,
};

function visUpdate(g, t) {
  const dt = vis.init ? Math.min(0.05, Math.max(0, t - vis.lastT)) : 0;
  vis.lastT = t;
  if (!vis.init) {
    vis.init = true;
    vis.phase = g.phase;
    vis.phaseT = t - 99; // settled: no transition animation on frame 1
    vis.tension = g.tension;
    vis.castPower = g.castPower;
  }
  if (g.phase !== vis.phase) {
    if (vis.phase === 'cast' && g.phase === 'wait') {
      vis.castFromX = vis.rodTipX; vis.castFromY = vis.rodTipY;
    }
    if (g.phase === 'caught' && vis.fishOk) {
      vis.catchFromX = vis.fishX; vis.catchFromY = vis.fishY;
    }
    vis.phase = g.phase;
    vis.phaseT = t;
  }
  vis.tension = approach(vis.tension, g.tension, 14, dt);
  vis.castPower = approach(vis.castPower, g.castPower, 18, dt);
  return dt;
}

// --- perspective helpers -------------------------------------------------
function projY(z) {
  return HORIZON + (H + 40 - HORIZON) * Math.pow(1 - z, 2.1);
}
function projScale(z) {
  return 1 - z * 0.82;
}
function projX(xw, z, cam) {
  return VPX + xw * 1050 * projScale(z) - cam * (1 - z * 0.55);
}
// The waterline runs the full width of the screen now: open water
// from the left edge to the right edge, with a gentle perspective
// tilt (right side a touch nearer). Bands sit under it and end at
// the deck strip.
function surfaceEdgeY(x) {
  return 264 + (x - 640) * 0.02;
}
function bandTopY(band, x) {
  const base = [0, 56, 108][band];
  return surfaceEdgeY(x) + base * (0.9 + (x - 640) / 3800);
}
function bandMidY(band, x) {
  const tops = [bandTopY(0, x), bandTopY(1, x), bandTopY(2, x), DECK_TOP + 4];
  return (tops[band] + tops[band + 1]) / 2;
}

// --- sky (per-place theme) -------------------------------------------------
function drawSky(ctx, t, cam, place) {
  const th = place.theme;
  ctx.fillStyle = linGrad(ctx, `sky-${place.id}`, 0, 0, 0, HORIZON + 26, [[0, th.sky[0]], [0.55, th.sky[1]], [1, th.sky[2]]]);
  ctx.fillRect(0, 0, W, HORIZON + 26);
  ctx.save();
  ctx.translate(-cam * 0.15, 0);
  if (th.stars) {
    // faint milky-way band
    ctx.save();
    ctx.translate(430, 44);
    ctx.rotate(-0.32);
    const mw = ctx.createLinearGradient(0, -26, 0, 26);
    mw.addColorStop(0, 'rgba(190,215,255,0)');
    mw.addColorStop(0.5, 'rgba(190,215,255,0.07)');
    mw.addColorStop(1, 'rgba(190,215,255,0)');
    ctx.fillStyle = mw;
    ctx.fillRect(-520, -26, 1040, 52);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 100; i++) {
      const sx = hash01(i * 3 + 1) * (W + 60) - 30;
      const sy = hash01(i * 7 + 2) * (HORIZON - 26);
      const tw = 0.5 + 0.5 * Math.sin(t * (0.9 + hash01(i * 5) * 1.6) + i * 2.39);
      ctx.globalAlpha = (0.3 + 0.7 * tw) * (1 - sy / HORIZON) * 0.9;
      ctx.fillRect(sx, sy, hash01(i) > 0.85 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  if (th.celestial === 'moon') {
    const mx = 1052, my = 66;
    const glow = ctx.createRadialGradient(mx, my, 8, mx, my, 95);
    glow.addColorStop(0, 'rgba(255,244,200,0.5)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mx - 95, my - 95, 190, 190);
    ctx.fillStyle = '#fdf3c9';
    ctx.beginPath(); ctx.arc(mx, my, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(214,196,140,0.8)';
    ctx.beginPath(); ctx.arc(mx - 8, my - 5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 9, my + 8, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 3, my - 11, 3, 0, Math.PI * 2); ctx.fill();
  } else if (th.celestial === 'sunset') {
    const sx = 980, sy = HORIZON - 16;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 260);
    glow.addColorStop(0, 'rgba(255,170,80,0.55)');
    glow.addColorStop(0.5, 'rgba(255,120,70,0.22)');
    glow.addColorStop(1, 'rgba(255,120,70,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 260, sy - 260, 520, 520);
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,140,70,0.5)';
    ctx.beginPath(); ctx.arc(sx, sy, 44, 0, Math.PI * 2); ctx.fill();
  } else {
    // pale morning sun behind fog
    const sx = 1020, sy = 58;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 150);
    glow.addColorStop(0, 'rgba(255,250,220,0.5)');
    glow.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 150, sy - 150, 300, 300);
    ctx.fillStyle = 'rgba(255,252,235,0.85)';
    ctx.beginPath(); ctx.arc(sx, sy, 24, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // distant silhouette per place
  ctx.save();
  ctx.translate(-cam * 0.35, 0);
  if (th.silhouette === 'volcano') {
    // distant volcano across the lake, left of centre on the horizon
    ctx.fillStyle = '#241536';
    ctx.beginPath();
    ctx.moveTo(-40, HORIZON);
    ctx.lineTo(180, HORIZON - 22); ctx.lineTo(390, HORIZON - 82);
    ctx.lineTo(452, HORIZON - 90); ctx.lineTo(610, HORIZON - 26);
    ctx.lineTo(760, HORIZON);
    ctx.closePath(); ctx.fill();
    // smoke wisp from the crater
    ctx.strokeStyle = 'rgba(230,200,210,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(422, HORIZON - 92);
    ctx.quadraticCurveTo(436 + Math.sin(t * 0.7) * 5, HORIZON - 112, 458 + Math.sin(t * 0.5) * 8, HORIZON - 124);
    ctx.stroke();
    ctx.fillStyle = '#1c0f2c';
    ctx.beginPath();
    ctx.moveTo(700, HORIZON); ctx.lineTo(840, HORIZON - 16); ctx.lineTo(980, HORIZON);
    ctx.closePath(); ctx.fill();
  } else if (th.silhouette === 'mangrove') {
    // low mangrove treeline far away, running the whole horizon
    ctx.fillStyle = '#33473c';
    ctx.beginPath();
    ctx.moveTo(-40, HORIZON);
    for (let x = -40; x <= 1320; x += 60) {
      const peak = HORIZON - 10 - hash01(x * 0.13) * 16;
      const valley = HORIZON - 4 - hash01(x * 0.29) * 6;
      ctx.quadraticCurveTo(x + 18, peak - 4, x + 34, peak + 3);
      ctx.quadraticCurveTo(x + 48, valley + 2, x + 60, valley);
    }
    ctx.lineTo(1320, HORIZON);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(240,246,235,0.5)';
    ctx.fillRect(-40, HORIZON - 8, 1380, 10);
  } else {
    // low island hills far left + lighthouse; open sea elsewhere
    ctx.fillStyle = '#071830';
    ctx.beginPath();
    ctx.moveTo(-40, HORIZON);
    ctx.lineTo(70, HORIZON - 16); ctx.lineTo(170, HORIZON - 26);
    ctx.lineTo(280, HORIZON - 14); ctx.lineTo(380, HORIZON - 22);
    ctx.lineTo(480, HORIZON - 8); ctx.lineTo(560, HORIZON);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(296, HORIZON - 44, 8, 22);
    const blink = Math.pow(0.5 + 0.5 * Math.sin(t * 1.8), 3);
    ctx.fillStyle = '#ffd54f';
    ctx.globalAlpha = 0.15 + 0.85 * blink;
    ctx.beginPath(); ctx.arc(300, HORIZON - 46, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (th.fog > 0) {
    ctx.fillStyle = `rgba(235,242,232,${th.fog * 0.35})`;
    ctx.fillRect(0, HORIZON - 26, W, 30);
    ctx.fillStyle = `rgba(235,242,232,${th.fog * 0.22})`;
    ctx.fillRect(0, HORIZON - 60, W, 26);
  }
}

// --- sea surface plane ---------------------------------------------------
// Full-width open water from the horizon to the waterline: the
// player stands at the deck edge and the whole view ahead is water.
function drawSeaSurface(ctx, t, cam, place) {
  const th = place.theme;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, HORIZON);
  ctx.lineTo(W, HORIZON);
  ctx.lineTo(W, surfaceEdgeY(W));
  ctx.lineTo(0, surfaceEdgeY(0));
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = linGrad(ctx, `sea-${place.id}`, 0, HORIZON, 0, 340, [[0, th.sea[0]], [0.45, th.sea[1]], [1, th.sea[2]]]);
  ctx.fillRect(0, HORIZON, W, 210);
  for (let i = 0; i < 10; i++) {
    const z0 = i / 10, z1 = (i + 1) / 10;
    if (i % 2 === 0) continue;
    ctx.fillStyle = 'rgba(160,220,250,0.05)';
    ctx.fillRect(0, projY(z1), W, projY(z0) - projY(z1));
  }
  // travelling wave crests: phase moves toward the camera over time
  ctx.lineWidth = 1.6;
  for (let i = 1; i <= 9; i++) {
    const z = i / 10;
    const y = projY(z);
    const amp = 1 + (1 - z) * 3.4;
    ctx.strokeStyle = `rgba(150,215,248,${0.10 + (1 - z) * 0.12})`;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 26) {
      const yy = y + Math.sin(x * 0.016 - t * (1.6 + (1 - z) * 1.8) + z * 9) * amp
        + Math.sin(x * 0.05 + t * 2.6) * amp * 0.3;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(140,210,245,0.05)';
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(projX(i * 0.16, 0.02, cam), projY(0.02));
    ctx.lineTo(projX(i * 0.16, 0.97, cam), projY(0.97));
    ctx.stroke();
  }
  // wave sparkle: continuous twinkle, no hash jumps
  for (let r = 0; r < 7; r++) {
    const z = 0.12 + r * 0.12;
    const y = projY(z);
    const s = projScale(z);
    for (let i = 0; i < 14; i++) {
      const ph = hash01(r * 31 + i * 7);
      const x = projX(-0.95 + ph * 1.9 + Math.sin(t * 0.4 + i * 1.7 + r) * 0.02, z, cam);
      const tw = 0.5 + 0.5 * Math.sin(t * (2 + ph * 3) + i * 2.7 + r * 1.3);
      if (tw < 0.18) continue;
      ctx.globalAlpha = 0.04 + tw * 0.2;
      ctx.fillStyle = '#bfe9ff';
      ctx.fillRect(x, y + Math.sin(t * 1.6 + i * 2.1) * 1.6, (10 + ph * 20) * s, 2);
    }
  }
  ctx.globalAlpha = 1;
  // celestial glitter path: a shimmering column under the moon/sun,
  // narrow at the horizon and spreading as it reaches the player
  const celX = th.celestial === 'sunset' ? 980 : th.celestial === 'moon' ? 1052 : 1020;
  for (let i = 0; i < 40; i++) {
    const z = 0.06 + i * 0.023;
    const y = projY(z);
    const near = 1 - z;
    const cx = celX - near * 46 + Math.sin(t * 2.2 + i * 1.9) * (3 + near * 9);
    const spread = 8 + near * 105;
    const x = cx + (hash01(i * 11) - 0.5) * spread;
    const tw = 0.5 + 0.5 * Math.sin(t * (3 + hash01(i * 5) * 4) + i * 3.3);
    ctx.globalAlpha = 0.05 + tw * 0.32;
    ctx.fillStyle = th.celestial === 'sunset' ? '#ffc490' : '#ffeeb0';
    ctx.fillRect(x, y, (6 + hash01(i * 3) * 20) * projScale(z), 2);
  }
  ctx.globalAlpha = 1;
  // lamp glitter: the petromaks hangs behind the player, so its
  // warm reflection spreads on the water right in front of the
  // deck edge and flickers with the flame
  if (th.lamps > 0) {
    const lampFlick = 0.9 + 0.1 * (0.6 * Math.sin(t * 7.3) + 0.4 * Math.sin(t * 13.7 + 1.3));
    for (let i = 0; i < 42; i++) {
      const z = 0.03 + i * 0.022;
      const y = projY(z);
      const near = 1 - z;
      const cx = 585 + z * 55 + Math.sin(t * 2.8 + i * 1.6) * (2 + near * 8);
      const spread = 10 + near * 150;
      const x = cx + (hash01(i * 13) - 0.5) * spread;
      const tw = 0.5 + 0.5 * Math.sin(t * (4 + hash01(i * 7) * 5) + i * 2.9);
      ctx.globalAlpha = (0.07 + tw * 0.38) * lampFlick * (0.35 + near * 0.65);
      ctx.fillStyle = th.glitter;
      ctx.fillRect(x, y, (8 + hash01(i) * 24) * projScale(z), 2.2);
    }
    ctx.globalAlpha = 1;
  }
  const farBagans = place.id === 'bagan' ? [
    { xw: -0.72, z: 0.92 }, { xw: 0.5, z: 0.95 }, { xw: 0.92, z: 0.88 },
  ] : [];
  for (const fb of farBagans) {
    const bx = projX(fb.xw, fb.z, cam);
    const by = projY(fb.z) + Math.sin(t * 1.4 + fb.xw * 9) * 0.8;
    const s = projScale(fb.z) * 1.5;
    ctx.fillStyle = 'rgba(5,16,32,0.9)';
    ctx.fillRect(bx - 16 * s, by - 3 * s, 32 * s, 3 * s);
    ctx.fillRect(bx - 13 * s, by, 2 * s, 7 * s);
    ctx.fillRect(bx + 11 * s, by, 2 * s, 7 * s);
    ctx.beginPath();
    ctx.moveTo(bx - 18 * s, by - 14 * s);
    ctx.lineTo(bx, by - 21 * s);
    ctx.lineTo(bx + 18 * s, by - 14 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,205,100,0.9)';
    ctx.beginPath(); ctx.arc(bx, by - 9 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.3 + 0.12 * Math.sin(t * 3 + fb.xw * 20);
    ctx.fillRect(bx - 1.5 * s, by + 3 * s, 3 * s, 8 * s);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // waterline foam across the whole view, breathing with the waves
  ctx.strokeStyle = 'rgba(200,240,255,0.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, surfaceEdgeY(0));
  for (let x = 0; x <= W; x += 16) {
    ctx.lineTo(x, surfaceEdgeY(x) + Math.sin(x * 0.03 - t * 2.6) * 2.4 + Math.sin(x * 0.11 + t * 4.2) * 0.8);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(235,250,255,0.5)';
  for (let i = 0; i < 40; i++) {
    const x = 14 + i * 32 + hash01(i * 7) * 14;
    const a = 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2 + i * 1.8));
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.ellipse(x, surfaceEdgeY(x) + 3 + Math.sin(x * 0.03 - t * 2.6) * 2, 9 + hash01(i) * 8, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- underwater cutaway ----------------------------------------------------
function drawUnderwater(ctx, g, t, cam) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, surfaceEdgeY(0));
  ctx.lineTo(W, surfaceEdgeY(W));
  ctx.lineTo(W, DECK_TOP + 6);
  ctx.lineTo(0, DECK_TOP + 6);
  ctx.closePath();
  ctx.clip();
  ctx.translate(-cam * 0.8, 0);
  const place = placeById(g.placeId);
  const th = place.theme;
  const lowQ = g.profile && g.profile.options && g.profile.options.quality === 'low';
  const bandCols = th.bands;
  for (let b = 0; b < 3; b++) {
    const y0 = bandTopY(b, 640) - 10;
    const y1 = b < 2 ? bandTopY(b + 1, 640) : DECK_TOP + 8;
    ctx.fillStyle = linGrad(ctx, `band-${place.id}-${b}`, 0, y0, 0, y1, [[0, bandCols[b][0]], [0.5, bandCols[b][1]], [1, bandCols[b][2]]]);
    ctx.fillRect(-60, y0, W + 120, y1 - y0 + 6);
    if (g.depth === b) {
      ctx.fillStyle = 'rgba(255,183,77,0.10)';
      ctx.fillRect(-60, y0, W + 120, y1 - y0 + 6);
    }
    // soft separator glow between bands
    if (b > 0) {
      const sy = bandTopY(b, 640);
      const sg = ctx.createLinearGradient(0, sy - 7, 0, sy + 7);
      sg.addColorStop(0, 'rgba(160,220,250,0)');
      sg.addColorStop(0.5, 'rgba(160,220,250,0.13)');
      sg.addColorStop(1, 'rgba(160,220,250,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(-60, sy - 7, W + 120, 14);
    }
  }
  // caustic dapples drifting in the top band
  for (let i = 0; i < (lowQ ? 4 : 12); i++) {
    const x = 30 + ((hash01(i * 17) * 1220 + t * (7 + hash01(i) * 8)) % 1220);
    const y = bandMidY(0, x) + Math.sin(t * 0.9 + i * 2.4) * 9;
    const a = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 3.1));
    ctx.fillStyle = `rgba(190,235,255,${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 26 + hash01(i * 3) * 22, 5.5, Math.sin(t * 0.6 + i) * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // light cone pouring into the water from the lamp behind the
  // player (two nested, soft edges), centred on the view
  for (const [spread, alpha] of [[1, 0.15], [0.62, 0.19]]) {
    const cone = ctx.createLinearGradient(0, surfaceEdgeY(620), 0, DECK_TOP);
    cone.addColorStop(0, `rgba(${th.cone},${alpha})`);
    cone.addColorStop(1, `rgba(${th.cone},0.015)`);
    ctx.fillStyle = cone;
    const cx0 = 620, hw = 85 * spread, bw = 230 * spread;
    ctx.beginPath();
    ctx.moveTo(cx0 - hw, surfaceEdgeY(cx0 - hw));
    ctx.lineTo(cx0 + hw, surfaceEdgeY(cx0 + hw));
    ctx.lineTo(cx0 + bw, DECK_TOP + 6);
    ctx.lineTo(cx0 - bw, DECK_TOP + 6);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,220,150,0.09)';
  ctx.lineWidth = 7;
  for (let i = 0; i < 5; i++) {
    const x = 545 + i * 44 + Math.sin(t * 0.6 + i * 1.7) * 7;
    ctx.beginPath();
    ctx.moveTo(x, surfaceEdgeY(x));
    ctx.lineTo(x - 30 + Math.sin(t * 0.8 + i) * 5, DECK_TOP + 4);
    ctx.stroke();
  }
  // marine snow: slow drifting particles for depth
  ctx.fillStyle = 'rgba(210,240,255,0.35)';
  for (let i = 0; i < (lowQ ? 6 : 22); i++) {
    const x = 20 + ((hash01(i * 13) * 1240 + t * (3 + hash01(i * 3) * 5)) % 1240);
    const y = surfaceEdgeY(x) + 12 + ((hash01(i * 7) * 165 + t * (2 + hash01(i) * 3)) % 168);
    ctx.globalAlpha = 0.14 + 0.2 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 2.2));
    ctx.beginPath();
    ctx.arc(x + Math.sin(t * 0.8 + i * 1.9) * 4, y, 1 + hash01(i * 5) * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // rocky bottom with swaying weed, spread across the whole view
  ctx.fillStyle = 'rgba(3,14,28,0.8)';
  for (let i = 0; i < 14; i++) {
    const x = 30 + i * 92 + hash01(i * 7) * 34;
    ctx.beginPath();
    ctx.ellipse(x, DECK_TOP + 2, 36 + hash01(i * 3) * 26, 12 + hash01(i) * 7, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,60,90,0.9)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 10; i++) {
    const x = 70 + i * 126 + hash01(i * 11) * 30;
    ctx.beginPath();
    ctx.moveTo(x, DECK_TOP + 4);
    ctx.quadraticCurveTo(x + 6 + Math.sin(t * 0.9 + i) * 3, DECK_TOP - 16, x - 4 + Math.sin(t * 1.2 + i * 1.4) * 4, DECK_TOP - 28);
    ctx.stroke();
  }
  // ambient fish per band — sine swim paths, body wave, floor shadows
  const bandLen = [52, 78, 112];
  const placeSpecies = speciesOfPlace(g.placeId);
  for (let b = 0; b < 3; b++) {
    const pool = placeSpecies.filter((s) => s.depth === b);
    for (let i = 0; i < 3; i++) {
      const sp = pool[(i * 2 + b) % pool.length];
      const dir = i % 2 === 0 ? 1 : -1;
      const baseSpeed = 15 + i * 4 + b * 3;
      const span = 1220;
      const surge = Math.sin(t * 0.7 + i * 2.3 + b * 1.1) * 9; // speed breathes
      let x = 30 + ((hash01(b * 17 + i * 29) * span + t * baseSpeed * dir + surge * dir) % span + span) % span;
      const swimPh = t * (1.1 + i * 0.16) + i * 2.1 + b * 1.7;
      const y = bandMidY(b, x) + Math.sin(swimPh) * 8 + Math.sin(swimPh * 2.7) * 2.2;
      const slope = Math.cos(swimPh) * 0.14 * dir;
      const len = bandLen[b] * (0.8 + hash01(i * 5 + b) * 0.45) * sp.len;
      const selected = g.depth === b;
      // soft shadow on the band floor gives the fish a place in the water
      ctx.fillStyle = 'rgba(2,10,22,0.35)';
      ctx.beginPath();
      ctx.ellipse(x, bandMidY(b, x) + len * sp.hgt * 1.15 + 12, len * 0.42, len * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = selected ? 1 : 0.62;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(slope);
      drawFishShape(ctx, 0, 0, len, dir, sp, false, t * (5 + i * 0.7) + i * 1.7, { light: b === 0 ? 0.5 : 0.18 });
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  // bubbles rising with wobble
  ctx.fillStyle = 'rgba(200,240,255,0.5)';
  for (let i = 0; i < (lowQ ? 6 : 20); i++) {
    const x = 30 + hash01(i * 13) * 1220;
    const y = DECK_TOP - ((t * (12 + hash01(i) * 16) + hash01(i * 7) * 180) % 175);
    ctx.beginPath();
    ctx.arc(x + Math.sin(t * 2.4 + i * 1.6) * 3.4, y, 1.4 + hash01(i * 3) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Depth band labels, drawn after the fish so a fish closing on the
// bait never covers the label text.
function drawDepthLabels(ctx, g) {
  if (g.screen !== 'play') return;
  for (let b = 0; b < 3; b++) {
    const y = bandMidY(b, 980);
    const sel = g.depth === b;
    ctx.fillStyle = sel ? 'rgba(255,143,0,0.95)' : 'rgba(6,24,46,0.82)';
    rr(ctx, 918, y - 13, 118, 26, 7); ctx.fill();
    text(ctx, `${sel ? '▶ ' : ''}${DEPTHS[b].name.toUpperCase()}`, 977, y, 13.5, sel ? '#1a1206' : '#9fd4f5', 'center');
  }
}

// --- fish shape: segmented spine, travelling body wave ----------------------
// Shape families from species proportions: deep (kakap/kerapu),
// torpedo (tuna/tenggiri/marlin — forked tail), long (cendro/julung).
function fishShapeKind(sp) {
  if (!sp) return 'mid';
  if (sp.pattern === 'fin' || sp.len >= 1.05) return 'torpedo';
  if (sp.hgt <= 0.14) return 'long';
  if (sp.hgt >= 0.32) return 'deep';
  return 'mid';
}

export function drawFishShape(ctx, x, y, len, dir, sp, shadow = false, wag = 0, opts = {}) {
  const hgt = len * (sp ? sp.hgt : 0.26);
  const kind = fishShapeKind(sp);
  const fight = opts.fight || 0; // 0 calm .. 1 thrashing
  const light = opts.light || 0; // warm lamp light on the back
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  const c1 = shadow ? 'rgba(4,20,40,0.55)' : sp.c1;
  const c2 = shadow ? 'rgba(4,20,40,0.55)' : sp.c2;

  // spine: u=0 nose .. 1 tail base. Offset grows toward the tail so
  // the head stays steady and the body waves like a real fish.
  const N = 10;
  const ampBase = kind === 'long' ? 0.085 : kind === 'torpedo' ? 0.045 : 0.06;
  const amp = len * ampBase * (1 + fight * 0.9);
  const spine = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const sx = len * 0.5 - u * len * 0.98;
    const sy = Math.sin(wag - u * 3.1) * amp * Math.pow(u, 1.25);
    // half-height profile per shape family: peak near the head third,
    // long taper to a narrow tail peduncle (not a disc)
    let prof;
    if (kind === 'deep') prof = Math.pow(Math.sin(Math.PI * (0.1 + u * 0.76)), 0.85) * 0.8;
    else if (kind === 'torpedo') prof = Math.pow(Math.sin(Math.PI * (0.14 + u * 0.74)), 0.9) * (1 - u * 0.3) * 0.82;
    else if (kind === 'long') prof = Math.sin(Math.PI * (0.08 + u * 0.84)) * 0.66 + 0.06;
    else prof = Math.pow(Math.sin(Math.PI * (0.08 + u * 0.82)), 0.9) * 0.78;
    prof = Math.max(0.04, prof);
    spine.push({ x: sx, y: sy, h: hgt * prof, u });
  }
  const tailPt = spine[N];
  const tailSlope = Math.atan2(spine[N].y - spine[N - 2].y, spine[N].x - spine[N - 2].x);

  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(spine[0].x, spine[0].y - spine[0].h * 0.25);
    for (let i = 1; i <= N; i++) {
      const p = spine[i], q = spine[i - 1];
      ctx.quadraticCurveTo(q.x, q.y - q.h, (q.x + p.x) / 2, (q.y - q.h + p.y - p.h) / 2);
    }
    ctx.lineTo(tailPt.x, tailPt.y);
    for (let i = N; i >= 1; i--) {
      const p = spine[i], q = spine[i - 1];
      ctx.quadraticCurveTo(p.x, p.y + p.h, (q.x + p.x) / 2, (q.y + q.h + p.y + p.h) / 2);
    }
    ctx.quadraticCurveTo(spine[0].x, spine[0].y + spine[0].h * 0.3, spine[0].x, spine[0].y - spine[0].h * 0.25);
    ctx.closePath();
  };

  // far pectoral fin behind the body, flapping gently (skip tiny fish)
  if (!shadow && len > 55) {
    const flap = Math.sin(wag * 0.85 + 1.2) * 0.18;
    ctx.fillStyle = c2;
    ctx.globalAlpha = 0.55;
    ctx.save();
    ctx.translate(len * 0.12, hgt * 0.3);
    ctx.rotate(0.5 + flap);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-len * 0.06, hgt * 0.85, len * 0.16, hgt * 0.5);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // tail fin follows the spine slope + extra wag
  ctx.save();
  ctx.translate(tailPt.x, tailPt.y);
  ctx.rotate(tailSlope + Math.sin(wag - 3.1) * 0.16 * (1 + fight * 0.6));
  ctx.fillStyle = c2;
  const tw = kind === 'torpedo' ? len * 0.34 : len * 0.3;
  const th = kind === 'deep' ? hgt * 1.3 : hgt * 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  if (kind === 'torpedo') {
    ctx.quadraticCurveTo(-tw * 0.7, -th * 0.55, -tw, -th);
    ctx.quadraticCurveTo(-tw * 0.55, -th * 0.18, -tw * 0.62, 0);
    ctx.quadraticCurveTo(-tw * 0.55, th * 0.18, -tw, th);
    ctx.quadraticCurveTo(-tw * 0.7, th * 0.55, 0, 0);
  } else if (kind === 'long') {
    ctx.quadraticCurveTo(-tw * 0.8, -th * 0.4, -tw * 1.15, 0);
    ctx.quadraticCurveTo(-tw * 0.8, th * 0.4, 0, 0);
  } else {
    ctx.quadraticCurveTo(-tw * 0.85, -th * 0.8, -tw, -th * 0.72);
    ctx.quadraticCurveTo(-tw * 0.6, 0, -tw, th * 0.72);
    ctx.quadraticCurveTo(-tw * 0.85, th * 0.8, 0, 0);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // body with richer vertical shading (dark back, bright belly);
  // gradient cached per species + height bucket
  const hBucket = Math.round(hgt / 6) * 6;
  const bg = shadow
    ? c1
    : linGrad(ctx, `fish-${sp.name}-${hBucket}`, 0, -hBucket, 0, hBucket, [[0, c2], [0.38, c1], [0.72, '#f5f5f5'], [1, '#c3ced4']]);
  ctx.fillStyle = bg;
  bodyPath(); ctx.fill();

  if (!shadow && sp) {
    ctx.save();
    bodyPath(); ctx.clip();
    if (sp.pattern === 'stripe') {
      ctx.fillStyle = 'rgba(10,30,60,0.32)';
      for (let i = 0; i < 4; i++) {
        const sx = spine[2 + i * 2].x;
        ctx.save();
        ctx.translate(sx, spine[2 + i * 2].y);
        ctx.rotate(0.12);
        ctx.fillRect(-len * 0.035, -hgt * 1.2, len * 0.07, hgt * 2.4);
        ctx.restore();
      }
    } else if (sp.pattern === 'band') {
      ctx.fillStyle = 'rgba(10,30,60,0.28)';
      for (let i = 0; i < 3; i++) {
        const p = spine[3 + i * 2];
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, len * 0.05, p.h * 0.95, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sp.pattern === 'spot') {
      ctx.fillStyle = 'rgba(20,20,20,0.38)';
      for (let i = 0; i < 11; i++) {
        const seg = spine[1 + (i % 8)];
        const px = seg.x + (hash01(i * 3 + len) - 0.5) * len * 0.08;
        const py = seg.y + (hash01(i * 7 + len) - 0.5) * seg.h * 1.3;
        ctx.beginPath(); ctx.arc(px, py, len * (0.03 + hash01(i) * 0.025), 0, Math.PI * 2); ctx.fill();
      }
    } else if (sp.pattern === 'fin') {
      // finlets along the rear back/belly (tuna/marlin)
      ctx.fillStyle = c2;
      for (let i = 0; i < 3; i++) {
        const p = spine[7 + i];
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - p.h * 0.9);
        ctx.lineTo(p.x - len * 0.05, p.y - p.h * 1.5);
        ctx.lineTo(p.x - len * 0.09, p.y - p.h * 0.85);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + p.h * 0.9);
        ctx.lineTo(p.x - len * 0.05, p.y + p.h * 1.5);
        ctx.lineTo(p.x - len * 0.09, p.y + p.h * 0.85);
        ctx.closePath(); ctx.fill();
      }
    }
    // scale shimmer rows on larger fish
    if (len > 95) {
      ctx.strokeStyle = 'rgba(255,255,255,0.13)';
      ctx.lineWidth = 1.1;
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 7; i++) {
          const p = spine[2 + i];
          const cy = p.y - p.h * 0.4 + r * p.h * 0.42;
          ctx.beginPath();
          ctx.arc(p.x, cy, len * 0.045, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        }
      }
    }
    // lateral line following the spine (skip on small fish)
    if (len > 55) {
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = Math.max(1, len * 0.012);
      ctx.beginPath();
      spine.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x - len * 0.06, p.y - p.h * 0.08);
        else ctx.lineTo(p.x, p.y - p.h * 0.08);
      });
      ctx.stroke();
    }
    // wet specular band travelling along the back with the wave
    const specX = len * 0.05 + Math.sin(wag * 0.6) * len * 0.05;
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.ellipse(specX, spine[3].y - spine[3].h * 0.55, len * 0.3, hgt * 0.18, -0.08, 0, Math.PI * 2);
    ctx.fill();
    // warm lamp light wash from above
    if (light > 0) {
      const lg = ctx.createLinearGradient(0, -hgt, 0, hgt * 0.4);
      lg.addColorStop(0, `rgba(255,205,110,${0.34 * light})`);
      lg.addColorStop(1, 'rgba(255,205,110,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(-len * 0.6, -hgt * 1.3, len * 1.2, hgt * 1.8);
    }
    ctx.restore();

    // dorsal fin riding the spine, slight flutter
    const d0 = spine[3], d1 = spine[5];
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.moveTo(d0.x, d0.y - d0.h * 0.92);
    ctx.quadraticCurveTo((d0.x + d1.x) / 2, Math.min(d0.y, d1.y) - hgt * (0.62 + Math.sin(wag * 0.9) * 0.05), d1.x, d1.y - d1.h * 0.9);
    ctx.closePath(); ctx.fill();
    // near pectoral fin, flapping
    const flap2 = Math.sin(wag * 0.85) * 0.22;
    ctx.save();
    ctx.translate(len * 0.16, spine[2].y + spine[2].h * 0.3);
    ctx.rotate(0.45 + flap2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-len * 0.07, hgt * 0.95, len * 0.17, hgt * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // gill plate curve + operculum sheen
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = Math.max(1.4, len * 0.02);
    ctx.beginPath();
    ctx.arc(spine[1].x + len * 0.02, spine[1].y, spine[1].h * 0.85, -1.05, 1.05);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = Math.max(1, len * 0.012);
    ctx.beginPath();
    ctx.arc(spine[1].x + len * 0.035, spine[1].y, spine[1].h * 0.8, -0.9, 0.9);
    ctx.stroke();
    // eye with highlight
    const ex = len * 0.36, ey = spine[1].y - spine[1].h * 0.22;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex, ey, len * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#101418';
    ctx.beginPath(); ctx.arc(ex + len * 0.012, ey, len * 0.03, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(ex + len * 0.02, ey - len * 0.014, len * 0.011, 0, Math.PI * 2); ctx.fill();
    // mouth: opens when hooked/fighting (small, subtle)
    const open = opts.mouth ? 0.07 + 0.045 * (0.5 + 0.5 * Math.sin(wag * 1.4)) : 0.02;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = Math.max(1.2, len * 0.016);
    ctx.beginPath();
    ctx.moveTo(len * 0.5, spine[0].y);
    ctx.quadraticCurveTo(len * 0.43, spine[0].y + hgt * open, len * 0.35, spine[0].y + hgt * open * 0.6);
    ctx.stroke();
    if (opts.mouth) {
      ctx.fillStyle = 'rgba(60,10,10,0.4)';
      ctx.beginPath();
      ctx.moveTo(len * 0.5, spine[0].y);
      ctx.quadraticCurveTo(len * 0.44, spine[0].y + hgt * open * 1.1, len * 0.37, spine[0].y + hgt * open * 0.5);
      ctx.quadraticCurveTo(len * 0.45, spine[0].y + hgt * open * 0.2, len * 0.5, spine[0].y);
      ctx.fill();
    }
    // marlin bill
    if (sp.name === 'Marlin Biru') {
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.6, len * 0.02);
      ctx.beginPath();
      ctx.moveTo(len * 0.5, spine[0].y - hgt * 0.05);
      ctx.lineTo(len * 0.78, spine[0].y - hgt * 0.12);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Gravity splash: droplets on ballistic arcs + expanding fading rings.
function drawSplash(ctx, x, y, scale, t, intensity = 1) {
  if (intensity <= 0.02) return;
  for (let i = 0; i < 20; i++) {
    const cyc = (t * 1.5 + hash01(i * 7)) % 1;
    const age = cyc * 0.6;
    const ang = -Math.PI * (0.15 + hash01(i * 3) * 0.7);
    const spd = (90 + hash01(i * 11) * 150) * scale;
    const px = x + Math.cos(ang) * spd * age;
    const py = y + Math.sin(ang) * spd * age + 300 * scale * age * age;
    if (py > y + 6) continue;
    ctx.globalAlpha = (1 - cyc) * 0.9 * intensity;
    ctx.fillStyle = '#dcf5ff';
    ctx.beginPath();
    ctx.arc(px, py, (1.4 + hash01(i) * 2.4) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgba(235,250,255,${0.75 * intensity})`;
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 42 * scale, 8 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 3; k++) {
    const cyc = (t * 0.9 + k / 3) % 1;
    const r = (16 + cyc * 74) * scale;
    ctx.strokeStyle = `rgba(220,245,255,${(1 - cyc) * 0.55 * intensity})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y + 3, r, r * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

// --- deck strip at the player's feet -------------------------------------
// The camera stands at the deck edge facing open water, so the
// deck is only a low strip along the bottom of the screen where
// the hands and rod rest. No hut, roof or posts in gameplay.
function drawDeckStrip(ctx, t, cam, place) {
  const deckKind = place.theme.deck;
  ctx.save();
  ctx.translate(-cam, 0);
  const topY = (x) => DECK_TOP + 6 - (x + 80) * 0.0056; // gentle slope
  const grad = ctx.createLinearGradient(0, DECK_TOP, 0, H + 10);
  if (deckKind === 'bank') {
    grad.addColorStop(0, '#6b6242');
    grad.addColorStop(1, '#453d2b');
  } else if (deckKind === 'dock') {
    grad.addColorStop(0, '#8a6a44');
    grad.addColorStop(1, '#5d4226');
  } else {
    grad.addColorStop(0, '#7d5c30');
    grad.addColorStop(1, '#543d1e');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-80, topY(-80));
  ctx.lineTo(1360, topY(1360));
  ctx.lineTo(1360, H + 12);
  ctx.lineTo(-80, H + 12);
  ctx.closePath(); ctx.fill();
  // deck edge thickness facing the water
  ctx.fillStyle = deckKind === 'bank' ? 'rgba(46,40,24,0.85)' : 'rgba(52,34,12,0.9)';
  ctx.beginPath();
  ctx.moveTo(-80, topY(-80));
  ctx.lineTo(1360, topY(1360));
  ctx.lineTo(1360, topY(1360) + 7);
  ctx.lineTo(-80, topY(-80) + 7);
  ctx.closePath(); ctx.fill();
  // rim light along the edge
  ctx.strokeStyle = deckKind === 'bank' ? 'rgba(220,230,200,0.4)' : 'rgba(255,220,150,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-80, topY(-80));
  ctx.lineTo(1360, topY(1360));
  ctx.stroke();
  if (deckKind === 'bank') {
    // muddy bank: sparse low grass along the edge, root knees at corners
    ctx.strokeStyle = 'rgba(120,150,90,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 34; i++) {
      const gx = 20 + hash01(i * 7) * 1240;
      const gy = topY(gx) + 4 + hash01(i * 13) * 10;
      const sway = Math.sin(t * 1.4 + i * 1.7) * 2;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + sway, gy - 7, gx + sway * 1.6, gy - 11 - hash01(i) * 5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3d3226';
    ctx.lineCap = 'round';
    for (const rx of [64, 1206]) {
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(rx, H + 6);
      ctx.quadraticCurveTo(rx + 8, DECK_TOP + 16, rx + 18, DECK_TOP + 2);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  } else {
    // plank seams converging toward the water + wood grain
    ctx.strokeStyle = 'rgba(48,32,12,0.55)';
    ctx.lineWidth = 2;
    for (const dy of [15, 25]) {
      ctx.beginPath();
      ctx.moveTo(-80, topY(-80) + dy);
      ctx.lineTo(1360, topY(1360) + dy);
      ctx.stroke();
    }
    for (let i = 0; i <= 16; i++) {
      const xTop = -40 + i * 85;
      const xBot = -90 + i * 95;
      ctx.beginPath();
      ctx.moveTo(xTop, topY(xTop) + 2);
      ctx.lineTo(xBot, H + 10);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(60,40,16,0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xTop + 6, topY(xTop) + 9);
      ctx.lineTo(xBot + 9, H + 4);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(48,32,12,0.55)';
      ctx.lineWidth = 2;
    }
    if (deckKind === 'dock') {
      // short reeds framing the far corners only
      ctx.strokeStyle = 'rgba(110,140,80,0.85)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 8; i++) {
        const gx = i < 4 ? 10 + hash01(i * 11) * 46 : 1224 + hash01(i * 11) * 46;
        const sway = Math.sin(t * 1.2 + i * 1.9) * 3;
        ctx.beginPath();
        ctx.moveTo(gx, topY(gx) + 6);
        ctx.quadraticCurveTo(gx + sway, topY(gx) - 12, gx + sway * 1.7, topY(gx) - 24 - hash01(i * 3) * 8);
        ctx.stroke();
      }
    }
  }
  // small bucket + coiled rope resting on the strip, clear of the HUD
  ctx.fillStyle = '#546e7a';
  ctx.beginPath();
  ctx.moveTo(548, DECK_TOP + 4); ctx.lineTo(578, DECK_TOP + 4);
  ctx.lineTo(573, DECK_TOP + 22); ctx.lineTo(553, DECK_TOP + 22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(160,220,250,0.75)';
  ctx.beginPath(); ctx.ellipse(563, DECK_TOP + 5, 14, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(t * 3.1)})`;
  ctx.beginPath(); ctx.ellipse(559, DECK_TOP + 5, 5, 1.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(210,180,120,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(1006, DECK_TOP + 20, 22, 6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(1006, DECK_TOP + 17, 15, 4.4, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// Warm light from the lamp hanging behind the player: a soft glow
// spilling over the near water and the deck strip, flickering with
// the flame. The lamp itself is never in frame during gameplay.
function drawLampGlow(ctx, t, place) {
  const th = place.theme;
  const flick = 0.9 + 0.1 * (0.6 * Math.sin(t * 7.3) + 0.4 * Math.sin(t * 13.7 + 1.3));
  const glow = ctx.createRadialGradient(300, 540, 30, 300, 540, 580);
  glow.addColorStop(0, `rgba(${th.cone},${0.2 * flick})`);
  glow.addColorStop(0.55, `rgba(${th.cone},${0.08 * flick})`);
  glow.addColorStop(1, `rgba(${th.cone},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 150, W, H - 150);
  const pool = ctx.createRadialGradient(610, 470, 10, 610, 470, 330);
  pool.addColorStop(0, `rgba(${th.cone},${0.14 * flick})`);
  pool.addColorStop(1, `rgba(${th.cone},0)`);
  ctx.fillStyle = pool;
  ctx.fillRect(260, 240, 700, 240);
}

// Menu-only backdrop: a distant bagan silhouette with its lamp,
// sitting on the water left of the title. Gameplay never shows it.
function drawMenuBagan(ctx, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,30,0.92)';
  // stilts into the water
  ctx.fillRect(158, 212, 7, 44);
  ctx.fillRect(216, 212, 6, 40);
  ctx.fillRect(378, 212, 6, 40);
  ctx.fillRect(424, 212, 7, 44);
  // platform
  ctx.fillRect(128, 204, 336, 9);
  // posts + roof
  ctx.fillRect(150, 150, 7, 56);
  ctx.fillRect(424, 150, 7, 56);
  ctx.beginPath();
  ctx.moveTo(118, 154); ctx.lineTo(292, 118); ctx.lineTo(462, 154);
  ctx.lineTo(446, 166); ctx.lineTo(292, 134); ctx.lineTo(134, 166);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(118, 154); ctx.lineTo(292, 118); ctx.lineTo(462, 154); ctx.stroke();
  // lamp glow + reflection streak
  const flick = 0.9 + 0.1 * Math.sin(t * 7.3);
  const glow = ctx.createRadialGradient(292, 184, 4, 292, 184, 66);
  glow.addColorStop(0, `rgba(255,214,120,${0.55 * flick})`);
  glow.addColorStop(1, 'rgba(255,180,70,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(222, 114, 140, 140);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.ellipse(292, 184, 7, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.28 + 0.1 * Math.sin(t * 3.1);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(288, 240, 8, 30);
  ctx.globalAlpha = 1;
  ctx.restore();
}

// --- first-person hands + rod ----------------------------------------------
// The player sees their own two hands: left hand grips the rod, right
// hand cranks the reel handle in a real circle while reeling. Casting
// swings the rod back (charge) then forward (release), and the bait
// flies its parabola from the moving tip.
function drawHand(ctx, x, y, angle, grip, skin = '#b97f52') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1.5, 1.5);
  // palm
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.beginPath();
  ctx.ellipse(-3, 4, 12, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // fingers wrapped over the grip (4 arcs) or reaching (open)
  ctx.strokeStyle = skin;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const fx = -9 + i * 6.5;
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    if (grip) {
      ctx.moveTo(fx, -9);
      ctx.quadraticCurveTo(fx + 2, -1, fx - 1, 8);
    } else {
      ctx.moveTo(fx, -8);
      ctx.quadraticCurveTo(fx + 3, -16, fx + 5, -21);
    }
    ctx.stroke();
  }
  // thumb
  ctx.lineWidth = 5.6;
  ctx.beginPath();
  ctx.moveTo(13, 4);
  ctx.quadraticCurveTo(19, -3, 15, -11);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.restore();
}

function drawFirstPerson(ctx, g, t, dt) {
  // rod tip target by phase — charge pulls back, release swings forward
  const phaseAge = t - vis.phaseT;
  let tipTX = 730, tipTY = 185;
  let bend = vis.rodBend;
  if (g.phase === 'cast') {
    const p = vis.castPower / 100;
    tipTX = 730 - p * 190;
    tipTY = 185 + p * 96;
    bend = 0.25 + p * 0.55;
  } else if (g.phase === 'wait' && phaseAge < 0.34) {
    const e = easeOutCubic(phaseAge / 0.34);
    tipTX = lerp(552, 820, e);
    tipTY = lerp(281, 150, e) - Math.sin(Math.PI * e) * 26;
    bend = 0.8 - e * 0.45;
  } else if (g.phase === 'bite') {
    tipTY = 185 + 16 + Math.sin(t * 13) * 4;
    bend = 0.55;
  } else if (g.phase === 'reel' && g.fish) {
    tipTX = 652 + (vis.fishX - 820) * 0.06;
    tipTY = 154 + Math.sin(t * 2.6) * 3 * (g.fish.pulling ? 1.6 : 0.6);
    bend = 0.45 + vis.tension / 170;
  } else if (g.phase === 'caught') {
    tipTY = 168;
    bend = 0.3;
  }
  vis.rodTipX = approach(vis.rodTipX, tipTX, 16, dt);
  vis.rodTipY = approach(vis.rodTipY, tipTY, 16, dt);
  vis.rodBend = approach(vis.rodBend, bend, 9, dt);
  const tipX = vis.rodTipX, tipY = vis.rodTipY;

  // reel handle angle: spins only while the player actually reels
  if (g.reeling && g.phase === 'reel') vis.reelAngle = (vis.reelAngle || 0) + dt * 11;
  const reelCx = 466, reelCy = 414;
  const knobX = reelCx + Math.cos(vis.reelAngle || 0) * 32;
  const knobY = reelCy + Math.sin(vis.reelAngle || 0) * 32;

  const gripX = 402, gripY = 406; // left hand on the rod handle
  const buttX = 348, buttY = 444;

  // sleeves / forearms coming from the bottom of the frame
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2e6f6a';
  ctx.lineWidth = 44;
  ctx.beginPath(); ctx.moveTo(252, 496); ctx.quadraticCurveTo(330, 448, gripX - 10, gripY + 8); ctx.stroke();
  ctx.strokeStyle = '#265c57';
  ctx.lineWidth = 40;
  ctx.beginPath(); ctx.moveTo(612, 496); ctx.quadraticCurveTo(556, 452, knobX + 8, knobY + 10); ctx.stroke();
  // cuffs
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(316, 460); ctx.lineTo(338, 444); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(564, 466); ctx.lineTo(546, 450); ctx.stroke();
  ctx.lineCap = 'butt';

  // rod: three-segment progressive bend from butt to tip
  const b = vis.rodBend;
  const m1x = buttX + (tipX - buttX) * 0.34, m1y = buttY + (tipY - buttY) * 0.4 - 14 + b * 10;
  const m2x = buttX + (tipX - buttX) * 0.68, m2y = buttY + (tipY - buttY) * 0.72 - 18 + b * 26;
  const rodPath = (dy) => {
    ctx.beginPath();
    ctx.moveTo(buttX, buttY + dy);
    ctx.quadraticCurveTo(m1x, m1y + dy, m2x, m2y + dy);
    ctx.quadraticCurveTo((m2x + tipX) / 2, (m2y + tipY) / 2 + dy - 4 + b * 5, tipX, tipY + dy);
  };
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 6;
  rodPath(0); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,140,0.8)';
  ctx.lineWidth = 2;
  rodPath(-1.8); ctx.stroke();
  // handle wrap
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(buttX, buttY); ctx.lineTo(gripX + 14, gripY - 4); ctx.stroke();
  // line guides
  ctx.fillStyle = '#90a4ae';
  for (const [gx, gy] of [[m1x, m1y], [m2x, m2y], [tipX, tipY]]) {
    ctx.beginPath(); ctx.arc(gx, gy + 3, 3, 0, Math.PI * 2); ctx.fill();
  }
  // reel body + spool + rotating handle
  ctx.fillStyle = '#37474f';
  ctx.beginPath(); ctx.arc(reelCx, reelCy, 25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#546e7a';
  ctx.beginPath(); ctx.arc(reelCx, reelCy, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#cfd8dc';
  ctx.beginPath(); ctx.arc(reelCx, reelCy, 6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#eceff1';
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(reelCx, reelCy); ctx.lineTo(knobX, knobY); ctx.stroke();
  ctx.fillStyle = '#37474f';
  ctx.beginPath(); ctx.arc(knobX, knobY, 8, 0, Math.PI * 2); ctx.fill();
  // hands: left grips the rod, right rides the reel knob
  drawHand(ctx, gripX, gripY, -0.5, true);
  drawHand(ctx, knobX, knobY, (vis.reelAngle || 0) + 0.6, true, '#a8734a');
  return { tipX, tipY };
}

// --- line, bait and the hooked fish -----------------------------------------
function fishTargets(g, t) {
  if (g.phase === 'reel' && g.fish) {
    const f = g.fish;
    const d = f.dist / 100;
    const pullAmt = f.pulling ? 1 : 0.25;
    const x = 700 + d * 300 + Math.sin(t * 2.1) * (6 + pullAmt * 13) + Math.sin(t * 5.3) * pullAmt * 4;
    const surfY = surfaceEdgeY(x);
    const bandY = bandMidY(f.sp.depth, x);
    const rise = easeOutCubic(1 - d);
    let y = bandY - rise * (bandY - surfY - 6);
    const leaping = f.dist < 26 || (f.pulling && f.dist < 46);
    let rot = Math.sin(t * 1.8) * 0.05;
    if (leaping) {
      const cyc = (t * 0.55) % 1;
      const arc = Math.sin(Math.PI * cyc);
      y = surfY - 12 - arc * (44 + f.weight * 4);
      rot = -0.55 + cyc * 0.9; // nose up, then nose down
    }
    const len = (150 + f.weight * 21) * (1.42 - d * 0.42);
    return { x, y, len, rot, leaping, sp: f.sp, surfY, dir: -1, wag: t * (f.pulling ? 13 : 8), fight: f.pulling ? 1 : 0.35, pullAmt };
  }
  if (g.phase === 'caught' && g.lastCatch) {
    // arc from the water to the deck strip at the player's feet,
    // then flop with decaying energy
    const age = t - vis.phaseT;
    const fly = easeInOut(age / 0.8);
    const x = lerp(vis.catchFromX, 664, fly);
    const y = lerp(vis.catchFromY, DECK_TOP - 16, fly) - Math.sin(Math.PI * fly) * 90;
    const flop = age > 0.8 ? Math.exp(-(age - 0.8) * 1.6) : 0;
    const bounce = flop > 0.02 ? Math.abs(Math.sin((age - 0.8) * 7)) * 10 * flop : 0;
    return {
      x, y: y - bounce, len: 140, rot: (1 - fly) * -0.4 + Math.sin((age - 0.8) * 7) * 0.14 * flop,
      leaping: fly < 1, sp: g.lastCatch.sp, surfY: surfaceEdgeY(664), dir: 1,
      wag: t * 10, fight: flop, pullAmt: 0, onDeck: fly >= 1,
    };
  }
  if ((g.phase === 'wait' || g.phase === 'bite') && g.fish) {
    const f = g.fish;
    const baitX = 880;
    const bandY = bandMidY(f.sp.depth, baitX);
    const flightDone = easeOutCubic((t - vis.phaseT) / 0.75);
    const approach = g.phase === 'bite' ? 0 : (46 + Math.sin(t * 0.9) * 22) * (0.4 + 0.6 * flightDone);
    const x = baitX + approach + Math.sin(t * 1.4) * 5;
    const y = bandY + Math.sin(t * 1.8) * 6;
    return { x, y, len: 58 + f.weight * 7, rot: Math.sin(t * 1.8) * 0.05, leaping: false, sp: f.sp, surfY: surfaceEdgeY(baitX), dir: -1, wag: t * 7, baitX, baitY: bandY, fight: 0.1, pullAmt: 0 };
  }
  if (g.phase === 'cast' || g.phase === 'wait') {
    return { baitX: 880, baitY: bandMidY(g.depth, 880), surfY: surfaceEdgeY(880) };
  }
  return null;
}

function drawLineAndFish(ctx, g, rod, t, dt) {
  const tgt = fishTargets(g, t);
  // cast flight: after the rod swing (0.15s), the bait flies a
  // parabola from the moving tip to the entry point
  let flight = 1;
  let baitFlyX = null, baitFlyY = null;
  if (g.phase === 'wait') {
    flight = clamp01((t - vis.phaseT - 0.15) / 0.7);
    if (flight < 1) {
      const e = easeOutCubic(flight);
      baitFlyX = lerp(820, 880, e);
      baitFlyY = lerp(150, surfaceEdgeY(880), e) - Math.sin(Math.PI * flight) * 110;
    } else if (vis.splashT < vis.phaseT) {
      vis.splashT = t; vis.splashX = 880;
    }
  }
  if (!tgt && baitFlyX == null) { vis.fishOk = false; return; }

  // smooth the fish toward its target so phase changes glide
  let pos = null;
  if (tgt && tgt.x != null) {
    if (!vis.fishOk || dt <= 0) {
      vis.fishX = tgt.x; vis.fishY = tgt.y; vis.fishLen = tgt.len; vis.fishRot = tgt.rot || 0;
      vis.fishOk = true;
    } else {
      const rate = g.phase === 'caught' ? 30 : 11;
      vis.fishX = approach(vis.fishX, tgt.x, rate, dt);
      vis.fishY = approach(vis.fishY, tgt.y, rate, dt);
      vis.fishLen = approach(vis.fishLen, tgt.len, 9, dt);
      vis.fishRot = approach(vis.fishRot, tgt.rot || 0, 10, dt);
    }
    pos = { ...tgt, x: vis.fishX, y: vis.fishY, len: vis.fishLen, rot: vis.fishRot };
  } else {
    vis.fishOk = false;
    pos = tgt;
  }

  const entryX = baitFlyX != null ? baitFlyX : (pos && pos.baitX) || (pos && pos.x) || 880;
  const entryY = baitFlyY != null ? baitFlyY : surfaceEdgeY(entryX) + Math.sin(entryX * 0.03 - t * 2.6) * 2.4;
  const mouthX = pos && pos.x != null ? pos.x - pos.len * 0.48 : entryX;
  const mouthY = pos && pos.y != null ? pos.y : (pos ? pos.baitY : entryY);
  const taut = g.phase === 'reel';
  ctx.strokeStyle = taut && vis.tension > 82 ? '#ff8a80' : 'rgba(240,248,255,0.92)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(rod.tipX, rod.tipY);
  if (baitFlyX != null) {
    ctx.quadraticCurveTo((rod.tipX + entryX) / 2, Math.min(rod.tipY, entryY) - 30, entryX, entryY);
    ctx.stroke();
  } else if (taut && pos.leaping) {
    ctx.lineTo(mouthX, mouthY);
    ctx.stroke();
  } else {
    const sag = taut ? 3 : 13 + Math.sin(t * 1.7) * 2;
    ctx.quadraticCurveTo((rod.tipX + entryX) / 2, Math.max(rod.tipY, entryY) + sag, entryX, entryY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200,235,255,0.75)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(entryX, entryY);
    ctx.quadraticCurveTo(entryX + 8 + Math.sin(t * 1.3) * 3, (entryY + mouthY) / 2, mouthX, mouthY);
    ctx.stroke();
  }
  // landing splash from the cast
  if (t - vis.splashT < 1.1) {
    drawSplash(ctx, vis.splashX, surfaceEdgeY(vis.splashX) + 2, 0.55, t, 1 - (t - vis.splashT) / 1.1);
  }
  if (g.phase === 'wait' || g.phase === 'bite' || g.phase === 'cast') {
    if (baitFlyX == null) {
      const plungeT = g.phase === 'bite' ? 5 + Math.sin(t * 13) * 2.2 : Math.sin(t * 2.1) * 2 + Math.sin(t * 3.7) * 0.7;
      ctx.fillStyle = '#e53935';
      ctx.beginPath(); ctx.arc(entryX, entryY + plungeT, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(entryX, entryY + plungeT - 2, 7.5, Math.PI, 0); ctx.fill();
      for (let k = 0; k < 2; k++) {
        const cyc = (t * (g.phase === 'bite' ? 1.6 : 0.55) + k * 0.5) % 1;
        const r = 12 + cyc * 34;
        ctx.strokeStyle = `rgba(220,245,255,${(1 - cyc) * 0.6})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(entryX, entryY + 2, r, r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if (pos && pos.baitY != null) {
        ctx.fillStyle = 'rgba(255,224,130,0.95)';
        ctx.beginPath(); ctx.arc(entryX, pos.baitY + Math.sin(t * 2.2) * 1.6, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,224,130,0.4)';
        ctx.beginPath(); ctx.arc(entryX, pos.baitY, 9 + Math.sin(t * 3) * 2, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  if (!pos || pos.x == null) return;
  // shadow on the water under a leaping fish
  if (pos.leaping && !pos.onDeck) {
    ctx.fillStyle = 'rgba(2,12,26,0.4)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.surfY + 5, pos.len * 0.34, pos.len * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    drawSplash(ctx, pos.x, pos.surfY + 3, pos.len / 125, t, 1);
  }
  const nearSurface = pos.y < pos.surfY + 30;
  if (pos.leaping) {
    const glow = ctx.createRadialGradient(pos.x, pos.y, 10, pos.x, pos.y, pos.len * 0.75);
    glow.addColorStop(0, 'rgba(255,213,79,0.35)');
    glow.addColorStop(1, 'rgba(255,213,79,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(pos.x, pos.y, pos.len * 0.75, 0, Math.PI * 2); ctx.fill();
  }
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(pos.rot || 0);
  drawFishShape(ctx, 0, 0, pos.len, pos.dir, pos.sp, false, pos.wag, {
    fight: pos.fight || 0,
    light: nearSurface ? 1.0 : 0.45,
    mouth: g.phase === 'reel' || g.phase === 'bite',
  });
  ctx.restore();
  if (g.phase === 'reel' && g.fish) {
    const rareTxt = g.fish.sp.rare >= 4 ? ' · LANGKA' : g.fish.sp.rare >= 3 ? ' · UNIK' : '';
    const label = `${g.fish.sp.name.toUpperCase()} ${g.fish.weight.toFixed(1)} kg${rareTxt}`;
    ctx.font = 'bold 23px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 30;
    const lx = Math.max(8, Math.min(W - tw - 150, pos.x + pos.len * 0.28));
    const ly = pos.leaping ? pos.y - 44 : pos.y - pos.len * 0.42 - 46;
    ctx.fillStyle = 'rgba(183,28,28,0.95)';
    rr(ctx, lx, ly, tw, 38, 10); ctx.fill();
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2.5;
    rr(ctx, lx, ly, tw, 38, 10); ctx.stroke();
    text(ctx, label, lx + tw / 2, ly + 19, 23, '#ffffff', 'center');
  }
}

// --- HUD & panels -------------------------------------------------------------
function panelBox(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(5,18,36,0.93)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#ffb74d';
  ctx.lineWidth = 2.6;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  text(ctx, title, x + w / 2, y + 26, 25, '#ffd54f', 'center');
}

function drawHud(ctx, g, t) {
  const place = placeById(g.placeId);
  const mode = modeById(g.modeId);
  ctx.fillStyle = 'rgba(4,14,30,0.78)';
  ctx.fillRect(0, 0, W, 54);
  text(ctx, place.name, 18, 20, 27, '#ffd54f');
  text(ctx, `${ALL_SPECIES.length} IKAN · ${PLACES.length} TEMPAT · ${MODES.length} MODE`, 18, 42, 19, '#ffe082');
  text(ctx, `🕐 ${clockLabel(g)}`, 700, 27, 21, '#e1f5fe', 'center');
  text(ctx, `🪙 ${g.coins} koin`, 872, 27, 21, '#ffe082', 'center');
  ctx.fillStyle = 'rgba(255,143,0,0.94)';
  rr(ctx, 986, 6, 282, 42, 10); ctx.fill();
  text(ctx, `🎣 ${g.catches.length} ikan · Koleksi ${g.caughtSet.size}/${ALL_SPECIES.length}`, 1127, 27, 19, '#1a1206', 'center');
  // menu button (back to main menu)
  ctx.fillStyle = 'rgba(10,35,60,0.92)';
  rr(ctx, 16, 62, 104, 34, 8); ctx.fill();
  text(ctx, '☰ MENU', 68, 79, 16, '#b3e5fc', 'center');
  if (g.message && !g.nightOver) {
    const urgent = g.phase === 'bite' || g.snapFlash > 0;
    ctx.fillStyle = urgent ? 'rgba(183,28,28,0.92)' : 'rgba(4,20,40,0.85)';
    const wdt = Math.min(760, 40 + g.message.length * 11.5);
    rr(ctx, (W - wdt) / 2, 60, wdt, 36, 10); ctx.fill();
    text(ctx, g.message, W / 2, 78, 20, '#ffffff', 'center');
  }
  DEPTHS.forEach((d, i) => {
    const x = 16 + i * 118, y = H - 96;
    ctx.fillStyle = g.depth === d.id ? '#ffb74d' : 'rgba(10,35,60,0.9)';
    rr(ctx, x, y, 110, 34, 8); ctx.fill();
    text(ctx, d.name, x + 55, y + 17, 16, g.depth === d.id ? '#1a1206' : '#b3e5fc', 'center');
  });
  const bait = BAITS.find((b) => b.id === g.baitId);
  ctx.fillStyle = 'rgba(10,35,60,0.9)';
  rr(ctx, 16, H - 54, 232, 34, 8); ctx.fill();
  text(ctx, `Umpan: ${bait.name} ×${g.baitStock[g.baitId] >= 99 ? '∞' : g.baitStock[g.baitId]}`, 132, H - 37, 16, '#ffe082', 'center');
  ctx.fillStyle = '#1565c0';
  rr(ctx, 262, H - 54, 104, 34, 8); ctx.fill();
  text(ctx, '📖 BUKU', 314, H - 37, 17, '#ffffff', 'center');
  ctx.fillStyle = '#2e7d32';
  rr(ctx, 374, H - 54, 104, 34, 8); ctx.fill();
  text(ctx, '🛒 TOKO', 426, H - 37, 17, '#ffffff', 'center');

  if (g.phase === 'cast') {
    const x = 560, y = 372, w = 300, h = 26;
    ctx.fillStyle = 'rgba(4,20,40,0.9)';
    rr(ctx, x - 8, y - 30, w + 16, h + 44, 10); ctx.fill();
    text(ctx, 'KEKUATAN LEMPAR', x + w / 2, y - 14, 16, '#ffe082', 'center');
    ctx.fillStyle = '#263238';
    rr(ctx, x, y, w, h, 6); ctx.fill();
    const pg = ctx.createLinearGradient(x, 0, x + w, 0);
    pg.addColorStop(0, '#66bb6a'); pg.addColorStop(0.7, '#ffee58'); pg.addColorStop(1, '#ef5350');
    ctx.fillStyle = pg;
    rr(ctx, x, y, (w * vis.castPower) / 100, h, 6); ctx.fill();
  }

  if (g.phase === 'reel' && g.fish) {
    const x = 520, y = 356, w = 380, h = 30;
    const zone = safeZone(g);
    ctx.fillStyle = 'rgba(4,20,40,0.93)';
    rr(ctx, x - 10, y - 34, w + 20, h + 68, 12); ctx.fill();
    text(ctx, `TEGANGAN TALI · ${g.fish.weight.toFixed(1)} kg`, x + w / 2, y - 21, 20, '#ffe082', 'center');
    ctx.fillStyle = '#263238';
    rr(ctx, x, y, w, h, 7); ctx.fill();
    ctx.fillStyle = 'rgba(102,187,106,0.85)';
    ctx.fillRect(x + (w * zone.lo) / 100, y, (w * (zone.hi - zone.lo)) / 100, h);
    ctx.fillStyle = 'rgba(239,83,80,0.8)';
    ctx.fillRect(x + w * 0.86, y, w * 0.14, h);
    const nx = x + (w * Math.min(100, vis.tension)) / 100;
    ctx.fillStyle = vis.tension > 82 ? '#ff1744' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(nx, y - 4); ctx.lineTo(nx - 7, y - 12); ctx.lineTo(nx + 7, y - 12);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(nx - 2, y, 4, h);
    text(ctx, 'ZONA AMAN', x + (w * (zone.lo + zone.hi)) / 200, y + h / 2, 14, '#0d2818', 'center');
    text(ctx, 'PUTUS!', x + w * 0.93, y + h / 2, 14, '#ffffff', 'center');
    const dy = y + h + 8;
    ctx.fillStyle = '#263238';
    rr(ctx, x, dy, w, 14, 5); ctx.fill();
    ctx.fillStyle = '#4fc3f7';
    rr(ctx, x, dy, (w * (100 - g.fish.dist)) / 100, 14, 5); ctx.fill();
    text(ctx, g.fish.pulling ? 'IKAN MENARIK! lepas gulungan' : 'gulung sekarang!', x + w / 2, dy + 7, 13, '#06283d', 'center');
  }

  const bx = 1052, by = H - 92, bw = 212, bh = 62;
  const label = g.phase === 'idle' ? '🎣 LEMPAR' : g.phase === 'cast' ? 'LEPAS!' : g.phase === 'bite' ? '⚡ SENTAK!' : g.phase === 'reel' ? 'GULUNG (tahan)' : g.phase === 'caught' ? 'LANJUT' : '...';
  const pulse = g.phase === 'bite' ? 1 + Math.sin(t * 10) * 0.03 : 1;
  ctx.save();
  ctx.translate(bx + bw / 2, by + bh / 2);
  ctx.scale(pulse, pulse);
  ctx.translate(-bw / 2, -bh / 2);
  ctx.fillStyle = g.phase === 'bite' ? '#d32f2f' : '#ef6c00';
  rr(ctx, 0, 0, bw, bh, 14); ctx.fill();
  ctx.strokeStyle = '#ffe0b2';
  ctx.lineWidth = 3;
  rr(ctx, 0, 0, bw, bh, 14); ctx.stroke();
  text(ctx, label, bw / 2, bh / 2, 24, '#ffffff', 'center');
  ctx.restore();

  const earn = dayEarnings(g);
  const target = targetWithBonus(g);
  ctx.fillStyle = 'rgba(4,20,40,0.85)';
  rr(ctx, 640, H - 46, 340, 30, 8); ctx.fill();
  ctx.fillStyle = '#37474f';
  rr(ctx, 652, H - 37, 180, 12, 5); ctx.fill();
  ctx.fillStyle = '#ffd54f';
  rr(ctx, 652, H - 37, 180 * Math.min(1, earn / target), 12, 5); ctx.fill();
  text(ctx, `Hasil: ${earn}/${target}`, 890, H - 31, 14, '#ffffff', 'center');
}

function drawCatchBanner(ctx, g, t) {
  if (g.phase !== 'caught' || !g.lastCatch) return;
  const c = g.lastCatch;
  const pop = easeOutBack((t - vis.phaseT) / 0.45);
  const w = 560, x = (W - w) / 2, y = 110;
  ctx.save();
  ctx.translate(W / 2, y + 54);
  ctx.scale(pop, pop);
  ctx.translate(-W / 2, -(y + 54));
  ctx.fillStyle = 'rgba(255,193,7,0.96)';
  rr(ctx, x, y, w, 108, 16); ctx.fill();
  ctx.strokeStyle = '#fff8e1';
  ctx.lineWidth = 4;
  rr(ctx, x, y, w, 108, 16); ctx.stroke();
  text(ctx, c.isRecord ? '🏆 REKOR BARU!' : '🎉 DAPAT IKAN!', W / 2, y + 26, 26, '#4e2c00', 'center');
  text(ctx, `${c.name.toUpperCase()}  ${c.weight.toFixed(1)} kg`, W / 2, y + 58, 34, '#1a1206', 'center');
  text(ctx, `+${c.value} koin · koleksi ${g.caughtSet.size}/${ALL_SPECIES.length}${c.newSpecies ? ' · SPESIES BARU!' : ''}`, W / 2, y + 88, 19, '#5d4037', 'center');
  drawFishShape(ctx, x + 60, y + 54, 82, 1, c.sp, false, t * 9, { fight: 0.4 });
  drawFishShape(ctx, x + w - 60, y + 54, 82, -1, c.sp, false, t * 9 + 2, { fight: 0.4 });
  ctx.restore();
}

function drawNightOver(ctx, g) {
  ctx.fillStyle = 'rgba(3,10,24,0.72)';
  ctx.fillRect(0, 0, W, H);
  const x = 340, y = 96, w = 600, h = 290;
  panelBox(ctx, x, y, w, h, `🌅 SESI SELESAI — ${placeById(g.placeId).name}`);
  const earn = dayEarnings(g);
  const target = targetWithBonus(g);
  let best = null;
  for (const c of g.catches) if (!best || c.weight > best.weight) best = c;
  text(ctx, `Tangkapan: ${g.catches.length} ikan`, x + w / 2, y + 84, 24, '#ffffff', 'center');
  text(ctx, `Hasil: ${earn} koin (target ${target}) ${earn >= target ? '✓ TERCAPAI' : ''}`, x + w / 2, y + 120, 22, earn >= target ? '#a5d6a7' : '#ffe082', 'center');
  text(ctx, best ? `Terbesar: ${best.name} ${best.weight.toFixed(1)} kg` : 'Tidak ada tangkapan sesi ini', x + w / 2, y + 154, 20, '#b3e5fc', 'center');
  text(ctx, 'Hasil tercatat di BUKU HASIL.', x + w / 2, y + 186, 16, '#90caf9', 'center', 'normal');
  ctx.fillStyle = '#ef6c00';
  rr(ctx, x + 60, y + 216, 220, 52, 12); ctx.fill();
  text(ctx, 'SESI LAGI', x + 170, y + 242, 21, '#ffffff', 'center');
  ctx.fillStyle = '#1565c0';
  rr(ctx, x + 320, y + 216, 220, 52, 12); ctx.fill();
  text(ctx, 'MENU UTAMA', x + 430, y + 242, 21, '#ffffff', 'center');
}

// --- main menu ---------------------------------------------------------------
function menuButton(ctx, z, label, fill, size = 22) {
  ctx.fillStyle = fill;
  rr(ctx, z.x, z.y, z.w, z.h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,178,0.85)';
  ctx.lineWidth = 2.4;
  rr(ctx, z.x, z.y, z.w, z.h, 12); ctx.stroke();
  text(ctx, label, z.x + z.w / 2, z.y + z.h / 2, size, '#ffffff', 'center');
}

function drawMenu(ctx, g, t) {
  ctx.fillStyle = 'rgba(3,10,24,0.55)';
  ctx.fillRect(0, 0, W, H);
  const place = placeById(g.placeId);
  const mode = modeById(g.modeId);
  text(ctx, 'BAGAN MALAM', W / 2, 84, 64, '#ffd54f', 'center');
  text(ctx, '48 Ikan · 3 Tempat · 3 Mode · 4 Umpan · 6 Alat', W / 2, 126, 20, '#b3e5fc', 'center');
  text(ctx, `🪙 ${g.coins} koin   ·   Koleksi ${g.caughtSet.size}/${ALL_SPECIES.length} spesies`, W / 2, 156, 19, '#ffe082', 'center');
  menuButton(ctx, ZONES.menu.mulai, '🎣  MULAI MAIN', '#ef6c00', 30);
  menuButton(ctx, ZONES.menu.tempat, '🗺 PILIH TEMPAT', '#1565c0', 17);
  menuButton(ctx, ZONES.menu.mode, `MODE: ${mode.name}`, '#6a1b9a', 17);
  menuButton(ctx, ZONES.menu.toko, '🛒 TOKO', '#2e7d32', 16);
  menuButton(ctx, ZONES.menu.buku, '📖 BUKU HASIL', '#455a64', 16);
  menuButton(ctx, ZONES.menu.option, '⚙ OPTION', '#37474f', 16);
  text(ctx, `Tempat: ${place.name} — ${place.sub} · ikan langka: ${place.rareName}`, W / 2, 446, 17, '#e1f5fe', 'center');
}

// --- place + mode picker -------------------------------------------------------
function drawPlaceScreen(ctx, g, t) {
  ctx.fillStyle = 'rgba(3,10,24,0.78)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PILIH TEMPAT & MODE', W / 2, 44, 34, '#ffd54f', 'center');
  PLACES.forEach((place, i) => {
    const z = ZONES.place.cards[i];
    const th = place.theme;
    const sel = g.placeId === place.id;
    // mini scene swatch
    const sg = ctx.createLinearGradient(0, z.y, 0, z.y + z.h);
    sg.addColorStop(0, th.sky[1]); sg.addColorStop(0.45, th.sky[2]);
    sg.addColorStop(0.55, th.sea[0]); sg.addColorStop(1, th.bands[2][1]);
    ctx.fillStyle = sg;
    rr(ctx, z.x, z.y, z.w, z.h, 14); ctx.fill();
    ctx.strokeStyle = sel ? '#ffb74d' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = sel ? 4 : 2;
    rr(ctx, z.x, z.y, z.w, z.h, 14); ctx.stroke();
    if (th.celestial === 'moon') {
      ctx.fillStyle = '#fdf3c9';
      ctx.beginPath(); ctx.arc(z.x + z.w - 44, z.y + 34, 15, 0, Math.PI * 2); ctx.fill();
    } else if (th.celestial === 'sunset') {
      ctx.fillStyle = '#ffd9a0';
      ctx.beginPath(); ctx.arc(z.x + z.w - 52, z.y + 62, 20, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,252,235,0.85)';
      ctx.beginPath(); ctx.arc(z.x + z.w - 46, z.y + 36, 14, 0, Math.PI * 2); ctx.fill();
    }
    // sample fish of the place
    const sample = place.species[16] || place.species[place.species.length - 1];
    drawFishShape(ctx, z.x + z.w / 2, z.y + 118, 150, 1, sample, false, t * 6, { light: 0.5 });
    text(ctx, place.name, z.x + z.w / 2, z.y + 26, 24, '#ffffff', 'center');
    text(ctx, place.sub, z.x + z.w / 2, z.y + 168, 15, '#e1f5fe', 'center', 'normal');
    text(ctx, `${place.species.length} spesies · langka: ${place.rareName}`, z.x + z.w / 2, z.y + 192, 15, '#ffe082', 'center');
    if (sel) text(ctx, '✓ DIPILIH', z.x + z.w / 2, z.y + 216, 16, '#ffb74d', 'center');
  });
  text(ctx, 'MODE:', 300, 372, 20, '#b3e5fc', 'center');
  MODES.forEach((m, i) => {
    const z = ZONES.place.modes[i];
    const sel = g.modeId === m.id;
    ctx.fillStyle = sel ? '#ffb74d' : 'rgba(10,35,60,0.92)';
    rr(ctx, z.x, z.y, z.w, z.h, 10); ctx.fill();
    text(ctx, m.name, z.x + z.w / 2, z.y + 20, 20, sel ? '#1a1206' : '#ffffff', 'center');
    text(ctx, m.note, z.x + z.w / 2, z.y + 42, 12.5, sel ? '#4e2c00' : '#b3e5fc', 'center', 'normal');
  });
  menuButton(ctx, ZONES.back, '← KEMBALI', '#37474f', 18);
}

// --- logbook (buku hasil perolehan) --------------------------------------------
function drawBookScreen(ctx, g, t) {
  ctx.fillStyle = 'rgba(3,10,24,0.85)';
  ctx.fillRect(0, 0, W, H);
  const x = 40, y = 34, w = 1200, h = 412;
  panelBox(ctx, x, y, w, h, `📖 BUKU HASIL PEROLEHAN — Koleksi ${g.caughtSet.size}/${ALL_SPECIES.length} spesies`);
  // left: night history
  text(ctx, 'RIWAYAT SESI', x + 30, y + 58, 18, '#ffe082');
  const nights = g.profile.nights.slice(-6).reverse();
  if (nights.length === 0) text(ctx, 'Belum ada sesi tercatat. Main dulu!', x + 30, y + 92, 16, '#b3e5fc', 'left', 'normal');
  nights.forEach((n, i) => {
    const ry = y + 84 + i * 30;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)';
    rr(ctx, x + 22, ry - 14, 540, 28, 6); ctx.fill();
    text(ctx, `Sesi ${n.n} · ${n.place}`, x + 34, ry, 14, '#ffffff');
    text(ctx, `${n.mode} · ${n.count} ikan · ${n.coins} koin`, x + 552, ry, 13.5, '#ffe082', 'right');
  });
  // tonight so far
  if (g.catches.length > 0) {
    text(ctx, `Sesi ini: ${g.catches.length} ikan · ${dayEarnings(g)} koin`, x + 30, y + 272, 16, '#a5d6a7');
  }
  // right: biggest records
  text(ctx, 'REKOR TERBESAR', x + 610, y + 58, 18, '#ffe082');
  const recs = Object.entries(g.profile.records).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (recs.length === 0) text(ctx, 'Belum ada rekor.', x + 610, y + 92, 16, '#b3e5fc', 'left', 'normal');
  recs.forEach(([name, kg], i) => {
    const ry = y + 84 + i * 30;
    const sp = ALL_SPECIES.find((s) => s.name === name);
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)';
    rr(ctx, x + 600, ry - 14, 560, 28, 6); ctx.fill();
    if (sp) drawFishShape(ctx, x + 636, ry, 52, 1, sp);
    text(ctx, name, x + 676, ry, 16, '#ffffff');
    text(ctx, `${kg.toFixed(1)} kg`, x + 1146, ry, 17, '#ffe082', 'right');
  });
  // collection grid: all 48, silhouettes for uncaught
  text(ctx, 'KOLEKSI SPESIES (siluet = belum tertangkap)', x + w / 2, y + 292, 15, '#90caf9', 'center');
  ALL_SPECIES.forEach((sp, i) => {
    const cx = x + 52 + (i % 16) * 72;
    const cy = y + 314 + Math.floor(i / 16) * 32;
    const got = g.caughtSet.has(sp.name);
    drawFishShape(ctx, cx, cy, 52, 1, sp, !got, 0, {});
    if (!got) text(ctx, '?', cx, cy + 2, 15, 'rgba(200,225,245,0.8)', 'center');
  });
  menuButton(ctx, ZONES.back, '← KEMBALI', '#37474f', 18);
}

// --- options -------------------------------------------------------------------
function drawOptionsScreen(ctx, g, t) {
  ctx.fillStyle = 'rgba(3,10,24,0.85)';
  ctx.fillRect(0, 0, W, H);
  const x = 390, y = 70, w = 500, h = 330;
  panelBox(ctx, x, y, w, h, '⚙ OPTION');
  const o = g.profile.options;
  const rows = [
    { z: ZONES.options.sound, label: 'Suara', val: o.sound ? 'ON' : 'OFF', on: o.sound },
    { z: ZONES.options.vibrate, label: 'Getar', val: o.vibrate ? 'ON' : 'OFF', on: o.vibrate },
    { z: ZONES.options.quality, label: 'Kualitas Grafis', val: o.quality === 'high' ? 'TINGGI' : 'RENDAH', on: o.quality === 'high' },
  ];
  for (const r of rows) {
    text(ctx, r.label, x + 40, r.z.y + r.z.h / 2, 20, '#ffffff');
    ctx.fillStyle = r.on ? '#2e7d32' : '#5d4037';
    rr(ctx, r.z.x, r.z.y, r.z.w, r.z.h, 9); ctx.fill();
    text(ctx, r.val, r.z.x + r.z.w / 2, r.z.y + r.z.h / 2, 18, '#ffffff', 'center');
  }
  ctx.fillStyle = '#b71c1c';
  rr(ctx, ZONES.options.reset.x, ZONES.options.reset.y, ZONES.options.reset.w, ZONES.options.reset.h, 9); ctx.fill();
  text(ctx, 'RESET DATA', ZONES.options.reset.x + ZONES.options.reset.w / 2, ZONES.options.reset.y + 22, 18, '#ffffff', 'center');
  text(ctx, 'Reset menghapus koin, alat, dan buku hasil.', x + w / 2, y + h - 24, 14, '#90caf9', 'center', 'normal');
  menuButton(ctx, ZONES.back, '← KEMBALI', '#37474f', 18);
}

// --- shop (reachable from menu and in-game) --------------------------------------
function drawShopScreen(ctx, g, t) {
  ctx.fillStyle = 'rgba(3,10,24,0.85)';
  ctx.fillRect(0, 0, W, H);
  const x = 200, y = 46, w = 880, h = 384;
  panelBox(ctx, x, y, w, h, `🛒 TOKO UMPAN & ALAT — saldo ${g.coins} koin`);
  text(ctx, 'UMPAN (dapat 3)', x + 30, y + 58, 18, '#ffe082');
  BAITS.forEach((b, i) => {
    const bx = x + 24 + i * 212, by = y + 74;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(ctx, bx, by, 196, 96, 10); ctx.fill();
    text(ctx, b.name, bx + 98, by + 22, 19, '#ffffff', 'center');
    text(ctx, b.note, bx + 98, by + 46, 12.5, '#b3e5fc', 'center', 'normal');
    text(ctx, `Stok: ${g.baitStock[b.id] >= 99 ? '∞' : g.baitStock[b.id]}`, bx + 98, by + 66, 14, '#ffe082', 'center');
    ctx.fillStyle = b.price === 0 ? '#455a64' : g.coins >= b.price ? '#2e7d32' : '#5d4037';
    rr(ctx, bx + 48, by + 74, 100, 18, 6); ctx.fill();
    text(ctx, b.price === 0 ? 'GRATIS' : `Beli ${b.price}`, bx + 98, by + 83, 13, '#ffffff', 'center');
  });
  text(ctx, 'ALAT (sekali beli, permanen)', x + 30, y + 196, 18, '#ffe082');
  GEAR.forEach((item, i) => {
    const bx = x + 24 + (i % 3) * 286, by = y + 212 + Math.floor(i / 3) * 76;
    const owned = g.gear[item.id];
    ctx.fillStyle = owned ? 'rgba(102,187,106,0.18)' : 'rgba(255,255,255,0.08)';
    rr(ctx, bx, by, 270, 66, 10); ctx.fill();
    text(ctx, item.name, bx + 14, by + 18, 18, '#ffffff');
    text(ctx, item.note, bx + 14, by + 40, 12.5, '#b3e5fc', 'left', 'normal');
    text(ctx, owned ? '✓ TERPASANG' : `${item.price} koin`, bx + 256, by + 18, 16, owned ? '#a5d6a7' : '#ffe082', 'right');
  });
  text(ctx, `Koin dari hasil tangkapanmu. Koleksi: ${g.caughtSet.size}/${ALL_SPECIES.length} spesies`, x + w / 2, y + h - 22, 17, '#ffd54f', 'center');
  menuButton(ctx, ZONES.back, '← KEMBALI', '#37474f', 18);
}

export function render(ctx, g, t) {
  const dt = visUpdate(g, t);
  const place = placeById(g.placeId);
  const th = place.theme;
  // camera: breathing sway + eased lean toward the fight
  let camTarget = Math.sin(t * 0.22) * 4 + Math.sin(t * 0.53) * 1.6;
  if (g.phase === 'reel' && g.fish) camTarget += (g.fish.dist - 50) * 0.1;
  camTarget = Math.max(-16, Math.min(16, camTarget));
  vis.cam = approach(vis.cam, camTarget, 3.2, dt);
  const cam = vis.cam;

  drawSky(ctx, t, cam, place);
  drawSeaSurface(ctx, t, cam, place);
  drawUnderwater(ctx, g, t, cam);
  drawDeckStrip(ctx, t, cam, place);
  if (th.lamps > 0) drawLampGlow(ctx, t, place);
  if (g.screen === 'menu') drawMenuBagan(ctx, t);
  const rod = drawFirstPerson(ctx, g, t, dt);
  drawLineAndFish(ctx, g, rod, t, dt);
  drawDepthLabels(ctx, g);
  // gentle vignette (cached)
  ctx.fillStyle = cachedGrad(ctx, 'vignette', () => {
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.55, W / 2, H / 2, W * 0.62);
    vg.addColorStop(0, 'rgba(2,6,16,0)');
    vg.addColorStop(1, 'rgba(2,6,16,0.32)');
    return vg;
  });
  ctx.fillRect(0, 0, W, H);
  if (th.fog > 0.3) {
    ctx.fillStyle = `rgba(235,242,232,${(th.fog - 0.3) * 0.35})`;
    ctx.fillRect(0, HORIZON + 40, W, 90);
  }
  if (g.snapFlash > 0) {
    ctx.fillStyle = `rgba(255,60,60,${0.25 * g.snapFlash})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (g.screen === 'play') {
    drawHud(ctx, g, t);
    drawCatchBanner(ctx, g, t);
    if (g.nightOver) drawNightOver(ctx, g);
  } else if (g.screen === 'menu') {
    drawMenu(ctx, g, t);
  } else if (g.screen === 'place') {
    drawPlaceScreen(ctx, g, t);
  } else if (g.screen === 'book') {
    drawBookScreen(ctx, g, t);
  } else if (g.screen === 'options') {
    drawOptionsScreen(ctx, g, t);
  } else if (g.screen === 'shop') {
    drawShopScreen(ctx, g, t);
  }
}

// Click zones shared with main.js input handling.
export const ZONES = {
  // in-game
  depth: DEPTHS.map((d, i) => ({ id: d.id, x: 16 + i * 118, y: H - 96, w: 110, h: 34 })),
  bait: { x: 16, y: H - 54, w: 232, h: 34 },
  log: { x: 262, y: H - 54, w: 104, h: 34 },
  shop: { x: 374, y: H - 54, w: 104, h: 34 },
  action: { x: 1052, y: H - 92, w: 212, h: 62 },
  menuBtn: { x: 16, y: 62, w: 104, h: 34 },
  nightAgain: { x: 400, y: 312, w: 220, h: 52 },
  nightMenu: { x: 660, y: 312, w: 220, h: 52 },
  // shop items (panel at x=200, y=46)
  shopBaits: BAITS.map((b, i) => ({ id: b.id, x: 224 + i * 212, y: 120, w: 196, h: 96 })),
  shopGear: GEAR.map((item, i) => ({ id: item.id, x: 224 + (i % 3) * 286, y: 258 + Math.floor(i / 3) * 76, w: 270, h: 66 })),
  // main menu
  menu: {
    mulai: { x: 470, y: 186, w: 340, h: 58 },
    tempat: { x: 465, y: 256, w: 175, h: 48 },
    mode: { x: 650, y: 256, w: 175, h: 48 },
    toko: { x: 465, y: 314, w: 110, h: 44 },
    buku: { x: 583, y: 314, w: 120, h: 44 },
    option: { x: 711, y: 314, w: 122, h: 44 },
  },
  // place + mode picker
  place: {
    cards: PLACES.map((p, i) => ({ id: p.id, x: 90 + i * 380, y: 84, w: 340, h: 232 })),
    modes: MODES.map((m, i) => ({ id: m.id, x: 370 + i * 212, y: 344, w: 200, h: 58 })),
  },
  // options toggles (panel x=390, y=70)
  options: {
    sound: { x: 700, y: 140, w: 140, h: 44 },
    vibrate: { x: 700, y: 200, w: 140, h: 44 },
    quality: { x: 700, y: 260, w: 140, h: 44 },
    reset: { x: 540, y: 330, w: 200, h: 44 },
  },
  back: { x: 16, y: 424, w: 150, h: 44 },
};
