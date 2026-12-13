// BAGAN MALAM 3D — game logic.
// Screens: menu -> place/mode -> play, plus shop, book (per place),
// options. In play, the gear panel (g.gearOpen) holds depth/bait/
// info so the 3D view stays clean (Ahmad 14 Des 00:15 WIB).
// Economy: coins are scarce (COIN_RATE), gear costs many nights.
// Modes differ in earnings AND in how hard fish fight on the reel.
// All three place books complete = TAMAT.

import { makeRng, rngRange } from './rng.js';
import {
  SPECIES, BAITS, GEAR, TIERS, tierOf,
  speciesByDepth, speciesOfPlace, placeById, placeProgress, gameComplete,
} from './species.js';

export const COIN_RATE = 0.015;

export const MODES = [
  { id: 'easy', name: 'EASY', note: 'ikan jinak · koin kecil · target 40', fightMul: 0.5, tensionMul: 0.55, rareMul: 0.6, target: 40, valueMul: 0.7, reelSpeedMul: 1.4, biteWin: 1.4 },
  { id: 'medium', name: 'MEDIUM', note: 'seimbang · target 90', fightMul: 1, tensionMul: 1, rareMul: 1, target: 90, valueMul: 1, reelSpeedMul: 1, biteWin: 1 },
  { id: 'hard', name: 'HARD', note: 'tarikan kuat · koin besar · target 160', fightMul: 1.45, tensionMul: 1.5, rareMul: 2.4, target: 160, valueMul: 1.6, reelSpeedMul: 0.95, biteWin: 0.65 },
];

export function modeById(id) {
  return MODES.find((m) => m.id === id) || MODES[1];
}

export function newProfile() {
  return {
    coins: 12,
    gear: {},
    baitStock: { teri: 30, udang: 3, cumi: 3, kembung: 1 },
    nights: [],
    records: {},
    caughtAll: [],
    nightCount: 0,
    totalEarned: 0,
    totalCatches: 0,
    tamat: false,
    options: { sound: true, vibrate: true, quality: 'high' },
  };
}

export function newGame(seed, profile) {
  const p = profile || newProfile();
  return {
    rng: makeRng(seed),
    seed,
    profile: p,
    screen: 'menu',
    returnTo: 'menu',
    placeId: 'bagan',
    modeId: 'medium',
    bookPlace: 'bagan',
    gearOpen: false,
    phase: 'idle',
    phaseT: 0,
    depth: 2,
    baitId: 'cumi',
    coins: p.coins,
    gear: p.gear,
    baitStock: p.baitStock,
    clock: placeById('bagan').session.start,
    catches: [],
    caughtSet: new Set(p.caughtAll),
    castPower: 0,
    castDir: 1,
    fish: null,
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
    tamatJustNow: false,
  };
}

function setPhase(g, phase) {
  g.phase = phase;
  g.phaseT = 0;
}

export function startNight(g) {
  const place = placeById(g.placeId);
  g.screen = 'play';
  g.gearOpen = false;
  setPhase(g, 'idle');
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
  g.tamatJustNow = false;
  g.message = '';
  g.msgTimer = 0;
}

export function openScreen(g, screen) {
  if (screen === 'shop' || screen === 'book' || screen === 'options') {
    g.returnTo = g.screen === 'play' ? 'play' : 'menu';
  }
  if (screen === 'book') g.bookPlace = g.placeId;
  g.screen = screen;
}

export function closeScreen(g) {
  g.screen = g.returnTo === 'play' ? 'play' : 'menu';
}

export function toMenu(g) {
  g.screen = 'menu';
  g.gearOpen = false;
  setPhase(g, 'idle');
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

export function fishValue(sp, weight, mode) {
  return Math.max(1, Math.round(weight * sp.price * COIN_RATE * mode.valueMul));
}

export function chooseFish(g) {
  const mode = modeById(g.modeId);
  const pool = speciesByDepth(g.depth, g.placeId);
  const bait = baitById(g.baitId);
  const weighted = [];
  for (const sp of pool) {
    const tier = tierOf(sp);
    let w = tier.spawn;
    if (sp.bait === bait.id) w *= 3.2;
    if (g.gear.joran && sp.tier >= 1) w *= 1.8;
    if (sp.tier >= 2) w *= mode.rareMul;
    else if (sp.tier === 1) w *= 1 + (mode.rareMul - 1) * 0.4;
    weighted.push({ sp, w });
  }
  const total = weighted.reduce((s, x) => s + x.w, 0);
  let roll = g.rng() * total;
  let chosen = weighted[0].sp;
  for (const x of weighted) {
    roll -= x.w;
    if (roll <= 0) { chosen = x.sp; break; }
  }
  const tier = tierOf(chosen);
  const raw = rngRange(g.rng, chosen.wMin, chosen.wMax) * tier.weightMul;
  const weight = Math.round(raw * 10) / 10;
  return {
    sp: chosen,
    weight,
    dist: rngRange(g.rng, 34, 48),
    fightEff: chosen.fight * mode.fightMul,
    pullTimer: rngRange(g.rng, 0.5, 1.1),
    pulling: false,
  };
}

export function startCast(g) {
  if (g.screen !== 'play' || g.phase !== 'idle' || g.nightOver) return;
  if ((g.baitStock[g.baitId] || 0) <= 0) {
    g.message = 'Umpan habis';
    g.msgTimer = 1.6;
    return;
  }
  setPhase(g, 'cast');
  g.castPower = 0;
  g.castDir = 1;
}

export function releaseCast(g) {
  if (g.phase !== 'cast') return;
  g.baitStock[g.baitId] -= 1;
  setPhase(g, 'wait');
  const lampBonus = g.gear.lampu ? 0.6 : 1;
  g.waitTimer = rngRange(g.rng, 1.0, 2.2) * lampBonus * (1.25 - g.castPower / 160);
  g.fish = chooseFish(g);
}

export function strike(g) {
  if (g.phase !== 'bite') return;
  setPhase(g, 'reel');
  g.tension = 42;
  g.reelTime = 0;
}

export function update(g, dt, input) {
  if (g.msgTimer > 0) g.msgTimer -= dt;
  if (g.snapFlash > 0) g.snapFlash -= dt;
  g.phaseT += dt;
  g.reeling = !!input.reel;
  if (g.screen !== 'play') return;
  const place = placeById(g.placeId);
  if (!g.nightOver) {
    g.clock += dt * 2.2;
    if (g.clock >= place.session.end) {
      g.nightOver = true;
      setPhase(g, 'idle');
      g.fish = null;
      recordNight(g);
    }
  }

  if (g.phase === 'cast') {
    g.castPower += g.castDir * dt * 130;
    if (g.castPower > 100) { g.castPower = 100; g.castDir = -1; }
    if (g.castPower < 0) { g.castPower = 0; g.castDir = 1; }
  } else if (g.phase === 'wait') {
    g.waitTimer -= dt;
    if (g.waitTimer <= 0) {
      setPhase(g, 'bite');
      g.biteTimer = biteWindow(g);
    }
  } else if (g.phase === 'bite') {
    g.biteTimer -= dt;
    if (g.biteTimer <= 0) {
      setPhase(g, 'idle');
      g.fish = null;
      g.message = 'Lepas';
      g.msgTimer = 1.2;
    }
  } else if (g.phase === 'reel' && g.fish) {
    const f = g.fish;
    const mode = modeById(g.modeId);
    g.reelTime += dt;
    f.pullTimer -= dt;
    if (f.pullTimer <= 0) {
      f.pulling = !f.pulling;
      const pullSpan = mode.id === 'hard' ? [0.6, 1.2] : [0.4, 0.9];
      const restSpan = mode.id === 'hard' ? [0.4, 0.9] : [0.6, 1.3];
      f.pullTimer = f.pulling
        ? rngRange(g.rng, pullSpan[0], pullSpan[1])
        : rngRange(g.rng, restSpan[0], restSpan[1]);
    }
    const fight = f.fightEff;
    if (input.reel) {
      g.tension += dt * (16 + fight * 2.0) * mode.tensionMul * (f.pulling ? 1.45 : 1);
      const speed = (g.gear.reel ? 36 : 27) * mode.reelSpeedMul * (1 - fight * 0.015);
      f.dist -= dt * speed * (f.pulling ? 0.6 : 1);
    } else {
      g.tension -= dt * 42;
      f.dist += dt * (f.pulling ? 0.9 + fight * 0.12 : 0.2);
    }
    g.tension = Math.max(0, Math.min(115, g.tension));
    f.dist = Math.max(0, Math.min(100, f.dist));
    if (g.tension >= 100) {
      g.lastReelTime = g.reelTime;
      g.maxReelTime = Math.max(g.maxReelTime, g.reelTime);
      setPhase(g, 'idle');
      g.fish = null;
      g.snapFlash = 0.8;
      g.message = 'Tali putus';
      g.msgTimer = 1.4;
    } else if (f.dist <= 0) {
      landCatch(g);
    }
  }
}

function landCatch(g) {
  const f = g.fish;
  const mode = modeById(g.modeId);
  const value = fishValue(f.sp, f.weight, mode);
  const rec = { name: f.sp.name, weight: f.weight, value, depth: f.sp.depth, tier: f.sp.tier };
  g.catches.push(rec);
  const p = g.profile;
  const placeBefore = placeProgress(p, g.placeId).done;
  const newSpecies = !p.caughtAll.includes(f.sp.name);
  if (newSpecies) p.caughtAll.push(f.sp.name);
  g.caughtSet.add(f.sp.name);
  const isRecord = f.weight > (p.records[f.sp.name] || 0);
  if (isRecord) p.records[f.sp.name] = f.weight;
  g.coins += value;
  p.coins = g.coins;
  p.totalEarned += value;
  p.totalCatches += 1;
  const placeDoneNow = !placeBefore && placeProgress(p, g.placeId).done;
  if (!p.tamat && gameComplete(p)) {
    p.tamat = true;
    g.tamatJustNow = true;
  }
  g.lastReelTime = g.reelTime;
  g.maxReelTime = Math.max(g.maxReelTime, g.reelTime);
  g.lastCatch = { ...rec, sp: f.sp, timer: 3.2, isRecord, newSpecies, placeDoneNow };
  setPhase(g, 'caught');
  g.fish = null;
}

export function dismissCatch(g) {
  if (g.phase === 'caught') setPhase(g, 'idle');
}

export function buyBait(g, baitId) {
  const b = baitById(baitId);
  if (g.coins < b.price) return false;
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
  g.gearOpen = false;
  setPhase(g, 'idle');
  g.fish = null;
  g.nightOver = false;
}

// Deterministic staged states for screenshots (real game states).
export function stageShot(g, shot) {
  const p = g.profile;
  const kakap = SPECIES.find((s) => s.name === 'Kakap Merah');
  const mode = modeById('medium');
  const seedCatches = [
    { name: 'Layang', weight: 0.4, value: fishValue(SPECIES[3], 0.4, mode), depth: 0, tier: 0 },
    { name: 'Kembung', weight: 0.5, value: fishValue(SPECIES[4], 0.5, mode), depth: 0, tier: 1 },
    { name: 'Tongkol', weight: 1.8, value: fishValue(SPECIES[8], 1.8, mode), depth: 1, tier: 0 },
    { name: 'Baronang', weight: 0.9, value: fishValue(SPECIES[9], 0.9, mode), depth: 1, tier: 1 },
    { name: 'Kakap Putih', weight: 2.4, value: fishValue(SPECIES[10], 2.4, mode), depth: 1, tier: 1 },
    { name: 'Tenggiri', weight: 3.1, value: fishValue(SPECIES[14], 3.1, mode), depth: 1, tier: 2 },
    { name: 'Kuwe', weight: 2.2, value: fishValue(SPECIES[13], 2.2, mode), depth: 1, tier: 1 },
  ];
  p.coins = 64;
  p.gear = { senar: true };
  p.baitStock = { teri: 99, udang: 5, cumi: 4, kembung: 2 };
  p.nightCount = 3;
  p.nights = [
    { n: 1, place: 'BAGAN MALAM', mode: 'MEDIUM', count: 9, coins: 48, best: 'Tenggiri 3.1 kg' },
    { n: 2, place: 'DANAU VULKANIK', mode: 'EASY', count: 11, coins: 36, best: 'Gurame 2.4 kg' },
    { n: 3, place: 'BAGAN MALAM', mode: 'MEDIUM', count: 8, coins: 82, best: 'Kakap Merah 4.2 kg' },
  ];
  p.records = {
    'Kakap Merah': 4.2, 'Kerapu Macan': 5.6, 'Tenggiri': 3.1, 'Kakap Putih': 2.4,
    'Tongkol': 1.8, 'Gurame': 2.4, 'Bandeng': 1.8, 'Lele Dumbo': 2.9, 'Gabus': 2.2,
    'Kuwe': 2.2, 'Baronang': 0.9, 'Mujair': 0.8, 'Nila Merah': 1.1, 'Layang': 0.4,
  };
  p.caughtAll = Object.keys(p.records);
  p.totalEarned = 166;
  p.totalCatches = 28;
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
    setPhase(g, 'reel');
    g.phaseT = 0.45;
    g.fish = { sp: kakap, weight: 4.2, dist: 11, fightEff: 7, pullTimer: 0.8, pulling: true };
    g.tension = 58;
    g.reeling = true;
  } else if (shot === 'menu') {
    g.screen = 'menu';
  } else if (shot === 'place') {
    g.screen = 'place';
  } else if (shot === 'book') {
    g.screen = 'book';
    g.bookPlace = 'bagan';
    g.returnTo = 'menu';
    g.catches.push({ name: 'Kakap Merah', weight: 4.2, value: fishValue(kakap, 4.2, mode), depth: 2, tier: 2 });
  } else if (shot === 'bagan' || shot === 'danau' || shot === 'muara') {
    g.placeId = shot;
    g.screen = 'play';
    setPhase(g, 'wait');
    g.phaseT = 1.1;
    g.depth = 1;
    g.baitId = 'udang';
    g.clock = placeById(shot).session.start + 95;
    const pool = speciesOfPlace(shot).filter((s) => s.depth === 1);
    const sp = pool[Math.min(2, pool.length - 1)];
    g.fish = { sp, weight: Math.round(((sp.wMin + sp.wMax) / 2) * 10) / 10, dist: 40, fightEff: sp.fight, pullTimer: 0.8, pulling: false };
  } else if (shot === 'cast') {
    g.screen = 'play';
    g.depth = 2; g.baitId = 'cumi';
    setPhase(g, 'wait');
    g.phaseT = 0.22;
    g.castPower = 82;
    g.fish = { sp: kakap, weight: 4.2, dist: 40, fightEff: 7, pullTimer: 0.8, pulling: false };
  }
  return g;
}

export { TIERS };
