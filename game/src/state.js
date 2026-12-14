// BAGAN MALAM v4 game state — full game structure.
// Screens: menu -> place/mode -> play, plus shop, book (logbook),
// options. Profile (coins, gear, bait, logbook, records, options)
// persists across nights; main.js saves it to localStorage.
// Play phases: idle -> cast -> wait -> bite -> reel -> caught.
// Reel fights are short by design (Ahmad: "kalau lama lama pegel"):
// common fish land in ~3-6s of active reeling, big ones ~8-12s.

import { makeRng, rngRange, rngInt } from './rng.js';
import { SPECIES, BAITS, GEAR, speciesByDepth, speciesOfPlace, placeById } from './species.js';

export const MODES = [
  { id: 'easy', name: 'EASY', note: 'ikan jinak · target 1.200', fightMul: 0.55, tensionMul: 0.6, rareMul: 0.8, target: 1200, valueMul: 1, reelSpeedMul: 1.35, biteWin: 1.3 },
  { id: 'medium', name: 'MEDIUM', note: 'seimbang · target 2.500', fightMul: 1, tensionMul: 1, rareMul: 1, target: 2500, valueMul: 1, reelSpeedMul: 1, biteWin: 1 },
  { id: 'hard', name: 'HARD', note: 'agresif · koin ×1,5 · 4.000', fightMul: 1.45, tensionMul: 1.5, rareMul: 2.2, target: 4000, valueMul: 1.5, reelSpeedMul: 0.92, biteWin: 0.7 },
];

export function modeById(id) {
  return MODES.find((m) => m.id === id) || MODES[1];
}

export function newProfile() {
  return {
    coins: 40,
    gear: {},
    baitStock: { teri: 99, udang: 3, cumi: 3, kembung: 1 },
    nights: [], // {n, place, mode, count, coins, best}
    records: {}, // species name -> heaviest kg
    caughtAll: [], // species names ever caught
    nightCount: 0,
    options: { sound: true, vibrate: true, quality: 'high' },
  };
}

export function newGame(seed, profile) {
  const p = profile || newProfile();
  return {
    rng: makeRng(seed),
    seed,
    profile: p,
    screen: 'menu', // menu | place | shop | book | options | play
    returnTo: 'menu',
    placeId: 'bagan',
    modeId: 'medium',
    phase: 'idle',
    depth: 2,
    baitId: 'cumi',
    coins: p.coins,
    gear: p.gear,
    baitStock: p.baitStock,
    clock: placeById('bagan').session.start,
    catches: [], // tonight: {name, weight, value, depth}
    caughtSet: new Set(p.caughtAll),
    castPower: 0,
    castDir: 1,
    fish: null, // {sp, weight, dist, fightEff, pullTimer, pulling}
    waitTimer: 0,
    biteTimer: 0,
    tension: 0,
    reeling: false,
    message: '',
    msgTimer: 0,
    lastCatch: null,
    snapFlash: 0,
    nightOver: false,
    nightRecorded: false,
    reelTime: 0,
    lastReelTime: 0,
    maxReelTime: 0,
  };
}

export function startNight(g) {
  const place = placeById(g.placeId);
  g.screen = 'play';
  g.phase = 'idle';
  g.fish = null;
  g.catches = [];
  g.clock = place.session.start;
  g.nightOver = false;
  g.nightRecorded = false;
  g.lastCatch = null;
  g.tension = 0;
  g.reelTime = 0;
  g.lastReelTime = 0;
  g.maxReelTime = 0;
  g.message = `${place.name} · Mode ${modeById(g.modeId).name} — pilih kedalaman & umpan, lalu LEMPAR!`;
  g.msgTimer = 3;
}

export function openScreen(g, screen) {
  if (screen === 'shop' || screen === 'book' || screen === 'options') {
    g.returnTo = g.screen === 'play' ? 'play' : 'menu';
  }
  g.screen = screen;
}

export function closeScreen(g) {
  g.screen = g.returnTo === 'play' && !g.nightOver ? 'play' : g.returnTo === 'play' ? 'play' : 'menu';
  if (g.screen !== 'play') g.screen = 'menu';
}

export function toMenu(g) {
  g.screen = 'menu';
  g.phase = 'idle';
  g.fish = null;
}

function recordNight(g) {
  if (g.nightRecorded) return;
  g.nightRecorded = true;
  const p = g.profile;
  p.nightCount += 1;
  let best = null;
  for (const c of g.catches) if (!best || c.weight > best.weight) best = c;
  p.nights.push({
    n: p.nightCount,
    place: placeById(g.placeId).name,
    mode: modeById(g.modeId).name,
    count: g.catches.length,
    coins: dayEarnings(g),
    best: best ? `${best.name} ${best.weight.toFixed(1)} kg` : '—',
  });
}

export function baitById(id) {
  return BAITS.find((b) => b.id === id) || BAITS[0];
}

export function safeZone(g) {
  const mode = modeById(g.modeId);
  let base = 26;
  if (mode.id === 'easy') base *= 1.25;
  if (mode.id === 'hard') base *= 0.8;
  const wide = g.gear.senar ? base * 1.3 : base;
  return { lo: 62 - wide, hi: 62 + wide * 0.55 };
}

export function biteWindow(g) {
  return (g.gear.kail ? 1.15 : 0.8) * modeById(g.modeId).biteWin;
}

export function clockLabel(g) {
  const m = Math.floor(g.clock) % (24 * 60);
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function dayEarnings(g) {
  return g.catches.reduce((sum, c) => sum + c.value, 0);
}

export function targetWithBonus(g) {
  const t = modeById(g.modeId).target;
  return g.gear.ember ? Math.round(t * 1.2) : t;
}

export function chooseFish(g) {
  const mode = modeById(g.modeId);
  const pool = speciesByDepth(g.depth, g.placeId);
  const bait = baitById(g.baitId);
  const weighted = [];
  for (const sp of pool) {
    let w = 10 / sp.rare;
    if (sp.bait === bait.id) w *= 3.2;
    if (g.gear.joran && sp.depth === 2) w *= 1.8;
    if (sp.rare >= 5) w *= mode.rareMul;
    weighted.push({ sp, w });
  }
  const total = weighted.reduce((s, x) => s + x.w, 0);
  let roll = g.rng() * total;
  let chosen = weighted[0].sp;
  for (const x of weighted) {
    roll -= x.w;
    if (roll <= 0) { chosen = x.sp; break; }
  }
  const weight = Math.round(rngRange(g.rng, chosen.wMin, chosen.wMax) * 10) / 10;
  return {
    sp: chosen,
    weight,
    dist: rngRange(g.rng, 34, 48), // short fights: nobody's thumb gets tired
    fightEff: chosen.fight * mode.fightMul,
    pullTimer: rngRange(g.rng, 0.5, 1.1),
    pulling: false,
  };
}

export function startCast(g) {
  if (g.screen !== 'play' || g.phase !== 'idle' || g.nightOver) return;
  if ((g.baitStock[g.baitId] || 0) <= 0) {
    g.message = 'Umpan habis! Beli di TOKO.';
    g.msgTimer = 2;
    return;
  }
  g.phase = 'cast';
  g.castPower = 0;
  g.castDir = 1;
}

export function releaseCast(g) {
  if (g.phase !== 'cast') return;
  g.baitStock[g.baitId] -= 1;
  g.phase = 'wait';
  const lampBonus = g.gear.lampu ? 0.6 : 1;
  g.waitTimer = rngRange(g.rng, 1.0, 2.2) * lampBonus * (1.25 - g.castPower / 160);
  g.fish = chooseFish(g);
  g.message = 'Menunggu ikan mendekat...';
}

export function strike(g) {
  if (g.phase !== 'bite') return;
  g.phase = 'reel';
  g.tension = 42;
  g.reelTime = 0;
  g.message = 'KENA! Tahan GULUNG, jaga jarum di zona hijau!';
}

export function update(g, dt, input) {
  if (g.msgTimer > 0) g.msgTimer -= dt;
  if (g.snapFlash > 0) g.snapFlash -= dt;
  g.reeling = !!input.reel;
  if (g.screen !== 'play') return;
  const place = placeById(g.placeId);
  if (!g.nightOver) {
    g.clock += dt * 2.2; // 1 detik nyata = 2,2 menit sesi
    if (g.clock >= place.session.end) {
      g.nightOver = true;
      g.phase = 'idle';
      g.fish = null;
      recordNight(g);
      g.message = 'Sesi selesai — hasil tercatat di BUKU HASIL.';
    }
  }

  if (g.phase === 'cast') {
    g.castPower += g.castDir * dt * 130;
    if (g.castPower > 100) { g.castPower = 100; g.castDir = -1; }
    if (g.castPower < 0) { g.castPower = 0; g.castDir = 1; }
  } else if (g.phase === 'wait') {
    g.waitTimer -= dt;
    if (g.waitTimer <= 0) {
      g.phase = 'bite';
      g.biteTimer = biteWindow(g);
      g.message = 'SENTAK SEKARANG!';
    }
  } else if (g.phase === 'bite') {
    g.biteTimer -= dt;
    if (g.biteTimer <= 0) {
      g.phase = 'idle';
      g.fish = null;
      g.message = 'Ikan lepas sebelum disentak...';
      g.msgTimer = 2.2;
    }
  } else if (g.phase === 'reel' && g.fish) {
    const f = g.fish;
    const mode = modeById(g.modeId);
    g.reelTime += dt;
    f.pullTimer -= dt;
    if (f.pullTimer <= 0) {
      f.pulling = !f.pulling;
      f.pullTimer = f.pulling
        ? rngRange(g.rng, 0.4, 0.9)
        : rngRange(g.rng, 0.6, 1.3);
    }
    const fight = f.fightEff;
    if (input.reel) {
      g.tension += dt * (20 + fight * 2.6) * mode.tensionMul * (f.pulling ? 1.55 : 1);
      const speed = (g.gear.reel ? 34 : 26) * mode.reelSpeedMul * (1 - fight * 0.02);
      f.dist -= dt * speed * (f.pulling ? 0.55 : 1);
    } else {
      g.tension -= dt * 38;
      f.dist += dt * (f.pulling ? 1.2 + fight * 0.18 : 0.25);
    }
    g.tension = Math.max(0, Math.min(115, g.tension));
    f.dist = Math.max(0, Math.min(100, f.dist));
    if (g.tension >= 100) {
      g.lastReelTime = g.reelTime;
      g.maxReelTime = Math.max(g.maxReelTime, g.reelTime);
      g.phase = 'idle';
      g.fish = null;
      g.snapFlash = 0.8;
      g.message = 'TALI PUTUS! Tegangan terlalu tinggi.';
      g.msgTimer = 2.4;
    } else if (f.dist <= 0) {
      landCatch(g);
    }
  }
}

function landCatch(g) {
  const f = g.fish;
  const mode = modeById(g.modeId);
  const value = Math.round(f.weight * f.sp.price * mode.valueMul);
  const rec = { name: f.sp.name, weight: f.weight, value, depth: f.sp.depth };
  g.catches.push(rec);
  const p = g.profile;
  const newSpecies = !p.caughtAll.includes(f.sp.name);
  if (newSpecies) p.caughtAll.push(f.sp.name);
  g.caughtSet.add(f.sp.name);
  const isRecord = f.weight > (p.records[f.sp.name] || 0);
  if (isRecord) p.records[f.sp.name] = f.weight;
  g.coins += value;
  p.coins = g.coins;
  g.lastReelTime = g.reelTime;
  g.maxReelTime = Math.max(g.maxReelTime, g.reelTime);
  g.lastCatch = { ...rec, sp: f.sp, timer: 3.2, isRecord, newSpecies };
  g.phase = 'caught';
  g.fish = null;
  g.message = `DAPAT! ${rec.name} ${rec.weight.toFixed(1)} kg = ${value} koin`;
}

export function dismissCatch(g) {
  if (g.phase === 'caught') g.phase = 'idle';
}

export function buyBait(g, baitId) {
  const b = baitById(baitId);
  if (b.price === 0 || g.coins < b.price) return false;
  g.coins -= b.price;
  g.profile.coins = g.coins;
  g.baitStock[baitId] = (g.baitStock[baitId] || 0) + 3;
  return true;
}

export function buyGear(g, gearId) {
  const item = GEAR.find((x) => x.id === gearId);
  if (!item || g.gear[gearId] || g.coins < item.price) return false;
  g.coins -= item.price;
  g.profile.coins = g.coins;
  g.gear[gearId] = true;
  return true;
}

export function resetProfile(g) {
  const fresh = newProfile();
  g.profile = fresh;
  g.coins = fresh.coins;
  g.gear = fresh.gear;
  g.baitStock = fresh.baitStock;
  g.caughtSet = new Set();
  g.catches = [];
  g.screen = 'menu';
  g.phase = 'idle';
  g.fish = null;
  g.nightOver = false;
}

// Deterministic staged states for screenshots (real game states).
export function stageShot(g, shot) {
  const p = g.profile;
  const kakap = SPECIES.find((s) => s.name === 'Kakap Merah');
  const seedCatches = [
    { name: 'Layang', weight: 0.4, value: 28, depth: 0 },
    { name: 'Kembung', weight: 0.5, value: 43, depth: 0 },
    { name: 'Tongkol', weight: 1.8, value: 198, depth: 1 },
    { name: 'Baronang', weight: 0.9, value: 117, depth: 1 },
    { name: 'Kakap Putih', weight: 2.4, value: 360, depth: 1 },
    { name: 'Tenggiri', weight: 3.1, value: 527, depth: 1 },
    { name: 'Kuwe', weight: 2.2, value: 319, depth: 1 },
  ];
  p.coins = 1336;
  p.gear = { senar: true };
  p.baitStock = { teri: 99, udang: 5, cumi: 4, kembung: 2 };
  p.nightCount = 3;
  p.nights = [
    { n: 1, place: 'BAGAN MALAM', mode: 'MEDIUM', count: 9, coins: 1840, best: 'Tenggiri 3.1 kg' },
    { n: 2, place: 'DANAU VULKANIK', mode: 'EASY', count: 11, coins: 1320, best: 'Gurame 2.4 kg' },
    { n: 3, place: 'BAGAN MALAM', mode: 'MEDIUM', count: 8, coins: 2516, best: 'Kakap Merah 4.2 kg' },
  ];
  p.records = {
    'Kakap Merah': 4.2, 'Kerapu Macan': 5.6, 'Tenggiri': 3.1, 'Kakap Putih': 2.4,
    'Tongkol': 1.8, 'Gurame': 2.4, 'Bandeng': 1.8, 'Lele Dumbo': 2.9, 'Gabus': 2.2,
    'Kuwe': 2.2, 'Baronang': 0.9, 'Mujair': 0.8, 'Nila Merah': 1.1, 'Layang': 0.4,
  };
  p.caughtAll = Object.keys(p.records);
  g.coins = p.coins;
  g.gear = p.gear;
  g.baitStock = p.baitStock;
  g.caughtSet = new Set(p.caughtAll);
  g.catches = seedCatches.slice();
  g.clock = placeById('bagan').session.start + 187;
  g.placeId = 'bagan';
  g.modeId = 'medium';

  if (shot === 'cover') {
    g.screen = 'play';
    g.depth = 2; g.baitId = 'cumi';
    g.phase = 'reel';
    g.fish = { sp: kakap, weight: 4.2, dist: 16, fightEff: 7, pullTimer: 0.8, pulling: true };
    g.tension = 58;
    g.reeling = true;
    g.message = 'KAKAP MERAH melawan! Jaga jarum di zona hijau!';
  } else if (shot === 'menu') {
    g.screen = 'menu';
  } else if (shot === 'place') {
    g.screen = 'place';
  } else if (shot === 'book') {
    g.screen = 'book';
    g.returnTo = 'menu';
    g.catches.push({ name: 'Kakap Merah', weight: 4.2, value: 924, depth: 2 });
  } else if (shot === 'bagan' || shot === 'danau' || shot === 'muara') {
    // per-place camera checks: mid-wait, a fish closing on the bait
    g.placeId = shot;
    g.screen = 'play';
    g.phase = 'wait';
    g.depth = 1;
    g.baitId = 'udang';
    g.clock = placeById(shot).session.start + 95;
    const pool = speciesOfPlace(shot).filter((s) => s.depth === 1);
    const sp = pool[Math.min(2, pool.length - 1)];
    g.fish = { sp, weight: Math.round(((sp.wMin + sp.wMax) / 2) * 10) / 10, dist: 40, fightEff: sp.fight, pullTimer: 0.8, pulling: false };
    g.message = 'Menunggu ikan mendekat...';
  }
  return g;
}

export { rngInt };
