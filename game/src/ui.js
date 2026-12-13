// BAGAN MALAM 3D — 2D overlay UI drawn over the WebGL view.
// In play the screen stays clean (Ahmad: tulisan masuk gerigi):
// only coin/fish counters, clock, gear icon, tension meter and
// the action button. Depth/bait/info live in the gear panel.

import { BAITS, GEAR, DEPTHS, PLACES, TIERS, tierOf, placeById, placeProgress, gameComplete } from './species.js';
import { MODES, modeById, clockLabel, dayEarnings, targetWithBonus, safeZone, baitById } from './state.js';

export const W = 1280;
export const H = 480;

const GOLD = '#ffc94d';
const INK = '#f4f8ff';
const DIM = '#b9c9d8';
const PANEL = 'rgba(6,18,34,0.82)';
const PANEL_EDGE = 'rgba(255,201,77,0.35)';

export const ZONES = {
  gearBtn: { x: 1196, y: 14, w: 62, h: 62 },
  action: { x: 1036, y: 372, w: 220, h: 84 },
  gearPanel: {
    close: { x: 1212, y: 92, w: 44, h: 44 },
    depth: [0, 1, 2].map((i) => ({ id: i, x: 948 + i * 102, y: 168, w: 96, h: 44 })),
    bait: { x: 948, y: 232, w: 308, h: 46 },
    book: { x: 948, y: 330, w: 96, h: 44 },
    shop: { x: 1054, y: 330, w: 96, h: 44 },
    menu: { x: 1160, y: 330, w: 96, h: 44 },
  },
  menu: {
    mulai: { x: 440, y: 196, w: 400, h: 64 },
    tempat: { x: 440, y: 272, w: 196, h: 52 },
    mode: { x: 644, y: 272, w: 196, h: 52 },
    toko: { x: 440, y: 334, w: 126, h: 48 },
    buku: { x: 577, y: 334, w: 126, h: 48 },
    option: { x: 714, y: 334, w: 126, h: 48 },
  },
  place: {
    cards: PLACES.map((p, i) => ({ id: p.id, x: 70 + i * 396, y: 108, w: 376, h: 150 })),
    modes: MODES.map((m, i) => ({ id: m.id, x: 70 + i * 396, y: 292, w: 376, h: 84 })),
    mulai: { x: 490, y: 398, w: 300, h: 56 },
  },
  back: { x: 24, y: 404, w: 150, h: 52 },
  shopBaits: BAITS.map((b, i) => ({ id: b.id, x: 330, y: 124 + i * 62, w: 160, h: 48 })),
  shopGear: GEAR.map((gitem, i) => ({ id: gitem.id, x: 1000, y: 124 + i * 50, w: 190, h: 42 })),
  bookTabs: PLACES.map((p, i) => ({ id: p.id, x: 330 + i * 210, y: 64, w: 200, h: 44 })),
  options: {
    sound: { x: 520, y: 130, w: 240, h: 52 },
    vibrate: { x: 520, y: 196, w: 240, h: 52 },
    quality: { x: 520, y: 262, w: 240, h: 52 },
    reset: { x: 520, y: 340, w: 240, h: 48 },
  },
  nightAgain: { x: 440, y: 300, w: 190, h: 56 },
  nightMenu: { x: 650, y: 300, w: 190, h: 56 },
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, r = 14) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function button(ctx, z, label, opts = {}) {
  const { fill = 'rgba(20,44,74,0.92)', color = INK, size = 20, edge = PANEL_EDGE } = opts;
  rr(ctx, z.x, z.y, z.w, z.h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, z.x + z.w / 2, z.y + z.h / 2 + 1, size, color, 'center', '700');
}

function pill(ctx, x, y, label) {
  ctx.font = '700 19px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 30;
  rr(ctx, x, y, w, 40, 20);
  ctx.fillStyle = 'rgba(6,18,34,0.72)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 21, 19, INK, 'center', '700');
  return w;
}

function drawGearIcon(ctx, x, y, s, open) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = open ? GOLD : 'rgba(6,18,34,0.72)';
  ctx.beginPath();
  ctx.arc(0, 0, s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const ink = open ? '#23180a' : INK;
  ctx.fillStyle = ink;
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    ctx.fillRect(-s * 0.15, -s * 0.8, s * 0.3, s * 0.34);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.26, 0, Math.PI * 2);
  ctx.fillStyle = open ? GOLD : 'rgba(6,18,34,0.95)';
  ctx.fill();
  ctx.restore();
}

function stars(ctx, tier, x, y, size = 15) {
  const n = TIERS[tier].stars;
  ctx.font = `${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TIERS[tier].color;
  ctx.fillText('★'.repeat(n), x, y);
}

// --- play HUD -----------------------------------------------------------------
function drawPlayHud(ctx, g, t) {
  const w1 = pill(ctx, 16, 14, `🪙 ${g.coins}`);
  pill(ctx, 16 + w1 + 10, 14, `🐟 ${g.catches.length} · Koleksi ${g.caughtSet.size}/48`);
  // clock + gear (top right)
  ctx.font = '700 19px system-ui, sans-serif';
  const clock = `🕐 ${clockLabel(g)}`;
  const cw = ctx.measureText(clock).width + 30;
  pill(ctx, 1196 - cw - 12, 24, clock);
  drawGearIcon(ctx, 1227, 45, 27, g.gearOpen);

  if (g.msgTimer > 0 && g.message) {
    pill(ctx, 16, 420, g.message);
  }

  // tension meter (reel only)
  if (g.phase === 'reel' && g.fish) {
    const x = 390; const y = 414; const w = 500; const h = 22;
    panel(ctx, x - 12, y - 34, w + 24, 78, 12);
    const zone = safeZone(g);
    rr(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(10,24,44,0.9)';
    ctx.fill();
    ctx.fillStyle = 'rgba(90,200,120,0.55)';
    ctx.fillRect(x + (zone.lo / 100) * w, y, ((zone.hi - zone.lo) / 100) * w, h);
    ctx.fillStyle = 'rgba(230,70,60,0.6)';
    ctx.fillRect(x + (92 / 100) * w, y, (8 / 100) * w, h);
    const nx = x + (Math.min(100, g.tension) / 100) * w;
    ctx.fillStyle = g.tension >= 92 ? '#ff5040' : '#ffffff';
    ctx.fillRect(nx - 3, y - 6, 6, h + 12);
    text(ctx, `${g.fish.sp.name} ${g.fish.weight.toFixed(1)} kg`, x + w / 2, y - 16, 19, INK, 'center', '700');
    // distance bar
    const dw = (1 - Math.min(1, g.fish.dist / 48)) * w;
    rr(ctx, x, y + 28, w, 8, 4);
    ctx.fillStyle = 'rgba(10,24,44,0.9)';
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(x, y + 28, dw, 8);
  }

  // cast power bar
  if (g.phase === 'cast') {
    const x = 1006; const y = 250; const h = 150;
    panel(ctx, x - 8, y - 8, 40, h + 16, 10);
    rr(ctx, x, y, 24, h, 6);
    ctx.fillStyle = 'rgba(10,24,44,0.9)';
    ctx.fill();
    const fh = (g.castPower / 100) * h;
    ctx.fillStyle = g.castPower > 80 ? '#7fd08a' : GOLD;
    ctx.fillRect(x, y + h - fh, 24, fh);
  }

  // bite flash
  if (g.phase === 'bite') {
    const pulse = 1 + Math.sin(t * 18) * 0.15;
    ctx.save();
    ctx.translate(640, 150);
    ctx.scale(pulse, pulse);
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(6,18,34,0.85)';
    ctx.strokeText('!', 0, 0);
    ctx.fillStyle = GOLD;
    ctx.fillText('!', 0, 0);
    ctx.restore();
  }

  // action button
  if (!g.nightOver && !g.gearOpen) {
    const z = ZONES.action;
    let label = 'LEMPAR';
    let fill = 'rgba(214,120,30,0.95)';
    if (g.phase === 'cast') { label = 'LEPAS!'; fill = 'rgba(90,170,80,0.95)'; }
    else if (g.phase === 'wait') { label = '···'; fill = 'rgba(20,44,74,0.8)'; }
    else if (g.phase === 'bite') { label = 'SENTAK!'; fill = `rgba(230,70,60,${0.85 + Math.sin(t * 16) * 0.15})`; }
    else if (g.phase === 'reel') { label = 'GULUNG'; fill = g.reeling ? 'rgba(230,150,40,0.98)' : 'rgba(214,120,30,0.95)'; }
    else if (g.phase === 'caught') { label = 'LANJUT'; fill = 'rgba(90,170,80,0.95)'; }
    button(ctx, z, label, { fill, size: 26 });
    if (g.phase === 'idle') {
      text(ctx, `${DEPTHS[g.depth].name} · ${baitById(g.baitId).name}`, z.x + z.w / 2, z.y - 16, 16, DIM, 'center');
    }
  }

  if (g.snapFlash > 0) {
    ctx.fillStyle = `rgba(255,60,40,${g.snapFlash * 0.18})`;
    ctx.fillRect(0, 0, W, H);
  }

  if (g.phase === 'caught' && g.lastCatch) drawCatchBanner(ctx, g, t);
  if (g.gearOpen) drawGearPanel(ctx, g);
  if (g.nightOver) drawNightOver(ctx, g);
}

function drawCatchBanner(ctx, g, t) {
  const c = g.lastCatch;
  const pop = Math.min(1, g.phaseT / 0.25);
  const scale = 0.85 + 0.15 * (1 - Math.pow(1 - pop, 3));
  ctx.save();
  ctx.translate(640, 128);
  ctx.scale(scale, scale);
  panel(ctx, -230, -52, 460, 104, 16);
  text(ctx, `${c.name}  ${c.weight.toFixed(1)} kg`, 0, -22, 30, INK, 'center', '800');
  stars(ctx, c.tier, -60, 8, 18);
  text(ctx, `${TIERS[c.tier].name} · +${c.value} 🪙`, 40, 8, 19, TIERS[c.tier].color, 'left', '700');
  const flags = [];
  if (c.newSpecies) flags.push('SPESIES BARU!');
  if (c.isRecord) flags.push('REKOR!');
  if (c.placeDoneNow) flags.push(`BUKU ${placeById(g.placeId).name} LENGKAP!`);
  if (flags.length) text(ctx, flags.join('  '), 0, 36, 17, GOLD, 'center', '800');
  ctx.restore();
  if (g.tamatJustNow) {
    panel(ctx, 340, 196, 600, 64, 16);
    text(ctx, '🏆 GAME TAMAT — semua buku lengkap! 🏆', 640, 228, 24, GOLD, 'center', '800');
  }
}

function drawGearPanel(ctx, g) {
  const x = 932; const y = 84; const w = 332; const h = 372;
  panel(ctx, x, y, w, h, 16);
  text(ctx, '⚙ Pengaturan', x + 18, y + 28, 21, INK, 'left', '800');
  button(ctx, ZONES.gearPanel.close, '✕', { size: 20 });
  const place = placeById(g.placeId);
  const mode = modeById(g.modeId);
  text(ctx, `${place.name} · ${mode.name}`, x + 18, y + 62, 17, GOLD, 'left', '700');
  text(ctx, `Hasil sesi: ${dayEarnings(g)} / ${targetWithBonus(g)} 🪙 · ${g.catches.length} ikan`, x + 18, y + 86, 15, DIM);

  text(ctx, 'Kedalaman', x + 18, y + 122, 16, DIM, 'left', '700');
  for (const z of ZONES.gearPanel.depth) {
    const active = g.depth === z.id;
    button(ctx, z, DEPTHS[z.id].name, {
      fill: active ? 'rgba(214,120,30,0.95)' : 'rgba(20,44,74,0.92)',
      size: 16,
    });
  }
  text(ctx, 'Umpan (ketuk untuk ganti)', x + 18, y + 152 + 76, 16, DIM, 'left', '700');
  const bait = baitById(g.baitId);
  button(ctx, ZONES.gearPanel.bait, `${bait.name} ×${g.baitStock[g.baitId] || 0}`, { size: 18 });
  text(ctx, bait.note, x + 18, y + 296, 14, DIM);

  button(ctx, ZONES.gearPanel.book, 'BUKU', { size: 17 });
  button(ctx, ZONES.gearPanel.shop, 'TOKO', { size: 17 });
  button(ctx, ZONES.gearPanel.menu, 'MENU', { size: 17 });
}

function drawNightOver(ctx, g) {
  const earned = dayEarnings(g);
  const target = targetWithBonus(g);
  panel(ctx, 380, 130, 520, 250, 18);
  text(ctx, 'Sesi Selesai', 640, 172, 30, INK, 'center', '800');
  text(ctx, `${g.catches.length} ikan · ${earned} 🪙`, 640, 214, 22, GOLD, 'center', '700');
  text(ctx, earned >= target ? `Target ${target} tercapai! 🎉` : `Target ${target} belum tercapai`, 640, 248, 18, DIM, 'center');
  const best = g.catches.reduce((b, c) => (!b || c.weight > b.weight ? c : b), null);
  if (best) text(ctx, `Terbesar: ${best.name} ${best.weight.toFixed(1)} kg`, 640, 278, 17, INK, 'center');
  button(ctx, ZONES.nightAgain, 'MAIN LAGI', { fill: 'rgba(214,120,30,0.95)', size: 20 });
  button(ctx, ZONES.nightMenu, 'MENU', { size: 20 });
}

// --- menus --------------------------------------------------------------------
function drawMenu(ctx, g, t) {
  ctx.fillStyle = 'rgba(3,10,22,0.35)';
  ctx.fillRect(0, 0, W, H);
  const w1 = pill(ctx, 16, 14, `🪙 ${g.coins}`);
  pill(ctx, 16 + w1 + 10, 14, `Koleksi ${g.caughtSet.size}/48`);
  if (g.profile.tamat) pill(ctx, 1020, 14, '🏆 TAMAT');
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(4,12,26,0.8)';
  ctx.strokeText('BAGAN MALAM', 640, 96);
  ctx.fillStyle = GOLD;
  ctx.fillText('BAGAN MALAM', 640, 96);
  ctx.restore();
  text(ctx, '48 Ikan · 3 Tempat · 3 Mode', 640, 138, 20, INK, 'center', '700');
  const place = placeById(g.placeId);
  const mode = modeById(g.modeId);
  text(ctx, `${place.name} · ${mode.name}`, 640, 166, 17, DIM, 'center');
  button(ctx, ZONES.menu.mulai, '▶ MULAI MAIN', { fill: 'rgba(214,120,30,0.96)', size: 26 });
  button(ctx, ZONES.menu.tempat, 'PILIH TEMPAT', { size: 19 });
  button(ctx, ZONES.menu.mode, 'MODE', { size: 19 });
  button(ctx, ZONES.menu.toko, 'TOKO', { size: 18 });
  button(ctx, ZONES.menu.buku, 'BUKU', { size: 18 });
  button(ctx, ZONES.menu.option, 'OPTION', { size: 18 });
  void t;
}

function drawPlace(ctx, g) {
  ctx.fillStyle = 'rgba(3,10,22,0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'Pilih Tempat & Mode', 640, 52, 30, INK, 'center', '800');
  for (const z of ZONES.place.cards) {
    const place = placeById(z.id);
    const prog = placeProgress(g.profile, z.id);
    const active = g.placeId === z.id;
    rr(ctx, z.x, z.y, z.w, z.h, 16);
    ctx.fillStyle = active ? 'rgba(214,120,30,0.9)' : PANEL;
    ctx.fill();
    ctx.strokeStyle = active ? GOLD : PANEL_EDGE;
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.stroke();
    text(ctx, place.name, z.x + z.w / 2, z.y + 34, 24, INK, 'center', '800');
    text(ctx, place.sub, z.x + z.w / 2, z.y + 64, 16, active ? '#ffe9c4' : DIM, 'center');
    text(ctx, `${place.species.length} spesies`, z.x + z.w / 2, z.y + 92, 16, INK, 'center');
    text(ctx, prog.done ? '✓ BUKU LENGKAP' : `Buku: ${prog.caught}/${prog.total}`, z.x + z.w / 2, z.y + 120, 16, prog.done ? '#7fd08a' : GOLD, 'center', '700');
  }
  for (const z of ZONES.place.modes) {
    const mode = modeById(z.id);
    const active = g.modeId === z.id;
    rr(ctx, z.x, z.y, z.w, z.h, 16);
    ctx.fillStyle = active ? 'rgba(90,170,80,0.9)' : PANEL;
    ctx.fill();
    ctx.strokeStyle = active ? '#a8e6a0' : PANEL_EDGE;
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.stroke();
    text(ctx, mode.name, z.x + z.w / 2, z.y + 28, 22, INK, 'center', '800');
    text(ctx, mode.note, z.x + z.w / 2, z.y + 58, 15, active ? '#eaffea' : DIM, 'center');
  }
  button(ctx, ZONES.place.mulai, '▶ MULAI', { fill: 'rgba(214,120,30,0.96)', size: 24 });
  button(ctx, ZONES.back, '← Kembali', { size: 18 });
}

function drawShop(ctx, g) {
  ctx.fillStyle = 'rgba(3,10,22,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 40, 36, 1200, 408, 18);
  text(ctx, 'TOKO', 76, 74, 30, INK, 'left', '800');
  pill(ctx, 1040, 54, `🪙 ${g.coins}`);
  // bait column: price per pack on every buy button (Ahmad fix)
  text(ctx, 'Umpan (harga per paket 3)', 76, 106, 17, GOLD, 'left', '700');
  BAITS.forEach((b, i) => {
    const y = 124 + i * 62;
    text(ctx, b.name, 76, y + 17, 19, INK, 'left', '700');
    text(ctx, `${b.note}`, 76, y + 39, 14, DIM);
    text(ctx, `stok ${g.baitStock[b.id] || 0}`, 220, y + 39, 14, '#a8e6a0', 'left', '700');
    const z = ZONES.shopBaits[i];
    button(ctx, z, `BELI ${b.price} 🪙`, { size: 17, fill: g.coins >= b.price ? 'rgba(214,120,30,0.95)' : 'rgba(60,60,70,0.9)' });
  });
  text(ctx, 'Umpan premium mahal, tapi ikan besar lebih mau datang.', 196, 408, 14, DIM);
  // gear column on the right side of the panel
  text(ctx, 'Alat (sekali beli)', 540, 106, 17, GOLD, 'left', '700');
  GEAR.forEach((item, i) => {
    const y = 124 + i * 50;
    const x = 540;
    text(ctx, item.name, x, y + 14, 17, INK, 'left', '700');
    text(ctx, item.note, x, y + 34, 13, DIM);
    const z = ZONES.shopGear[i];
    if (g.gear[item.id]) {
      text(ctx, '✓ TERPASANG', z.x + z.w / 2, z.y + z.h / 2, 15, '#7fd08a', 'center', '700');
    } else {
      button(ctx, z, `${item.price} 🪙`, { size: 17, fill: g.coins >= item.price ? 'rgba(214,120,30,0.95)' : 'rgba(60,60,70,0.9)' });
    }
  });
  button(ctx, ZONES.back, '← Kembali', { size: 18 });
}

function drawBook(ctx, g) {
  ctx.fillStyle = 'rgba(3,10,22,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 40, 30, 1200, 420, 18);
  text(ctx, 'BUKU HASIL', 76, 62, 26, INK, 'left', '800');
  for (const z of ZONES.bookTabs) {
    const active = g.bookPlace === z.id;
    button(ctx, z, placeById(z.id).name, {
      fill: active ? 'rgba(214,120,30,0.95)' : 'rgba(20,44,74,0.92)',
      size: 15,
    });
  }
  const place = placeById(g.bookPlace);
  const prog = placeProgress(g.profile, g.bookPlace);
  text(ctx, prog.done ? '✓ BUKU INI LENGKAP' : `Terkumpul ${prog.caught}/${prog.total}`, 76, 100, 17, prog.done ? '#7fd08a' : GOLD, 'left', '700');
  // progress bar
  rr(ctx, 76, 116, 240, 12, 6);
  ctx.fillStyle = 'rgba(10,24,44,0.9)';
  ctx.fill();
  ctx.fillStyle = '#7fd08a';
  ctx.fillRect(76, 116, 240 * (prog.caught / prog.total), 12);

  // species grid (2 columns)
  const list = place.species;
  const rows = Math.ceil(list.length / 2);
  list.forEach((sp, i) => {
    const col = Math.floor(i / rows);
    const row = i % rows;
    const x = 340 + col * 330;
    const y = 118 + row * 26;
    const caught = g.profile.caughtAll.includes(sp.name);
    const rec = g.profile.records[sp.name];
    stars(ctx, sp.tier, x, y, 13);
    text(ctx, caught ? sp.name : '? ? ?', x + 62, y, 15, caught ? INK : DIM, 'left', '600');
    text(ctx, caught && rec ? `${rec.toFixed(1)} kg` : '—', x + 300, y, 14, caught ? GOLD : DIM, 'right');
  });

  // history + totals (left column)
  text(ctx, 'Riwayat sesi', 76, 152, 16, GOLD, 'left', '700');
  const nights = g.profile.nights.slice(-6).reverse();
  nights.forEach((n, i) => {
    const y = 180 + i * 34;
    text(ctx, `#${n.n} ${n.place}`, 76, y, 14, INK);
    text(ctx, `${n.mode} · ${n.count} ikan · ${n.coins} 🪙`, 76, y + 15, 12, DIM);
  });
  const p = g.profile;
  text(ctx, `Total: ${p.totalCatches} ikan · ${p.totalEarned} 🪙 · ${p.nightCount} sesi`, 76, 430, 14, INK);
  if (gameComplete(p)) {
    text(ctx, '🏆 GAME TAMAT — semua buku lengkap!', 640, 428, 16, GOLD, 'center', '800');
  }
  button(ctx, ZONES.back, '← Kembali', { size: 18 });
}

function drawOptions(ctx, g) {
  ctx.fillStyle = 'rgba(3,10,22,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 420, 70, 440, 340, 18);
  text(ctx, 'OPTION', 640, 104, 28, INK, 'center', '800');
  const o = g.profile.options;
  button(ctx, ZONES.options.sound, `Suara: ${o.sound ? 'ON' : 'OFF'}`, { size: 19 });
  button(ctx, ZONES.options.vibrate, `Getar: ${o.vibrate ? 'ON' : 'OFF'}`, { size: 19 });
  button(ctx, ZONES.options.quality, `Grafis: ${o.quality === 'high' ? 'TINGGI' : 'RENDAH'}`, { size: 19 });
  button(ctx, ZONES.options.reset, 'RESET DATA', { fill: 'rgba(150,50,40,0.9)', size: 17 });
  button(ctx, ZONES.back, '← Kembali', { size: 18 });
}

export function drawUI(ctx, g, t) {
  ctx.clearRect(0, 0, W, H);
  if (g.screen === 'play') drawPlayHud(ctx, g, t);
  else if (g.screen === 'menu') drawMenu(ctx, g, t);
  else if (g.screen === 'place') drawPlace(ctx, g);
  else if (g.screen === 'shop') drawShop(ctx, g);
  else if (g.screen === 'book') drawBook(ctx, g);
  else if (g.screen === 'options') drawOptions(ctx, g);
}
