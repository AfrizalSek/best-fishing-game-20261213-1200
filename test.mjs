// Logic tests for BAGAN MALAM 3D.
// Covers Ahmad's corrections: scarce coins (slow economy), rarity
// tiers (rare fish spawn far less, weigh more), Hard mode fights
// harder on the reel, per-place books, TAMAT on full completion,
// and short reel fights. Run: node test.mjs

import {
  newGame, newProfile, update, startCast, releaseCast, strike, dismissCatch,
  buyBait, buyGear, dayEarnings, safeZone, startNight, chooseFish, modeById,
  fishValue,
} from './game/src/state.js';
import {
  SPECIES, BAITS, GEAR, PLACES, ALL_SPECIES, TIERS, tierOf,
  placeProgress, gameComplete, speciesByName,
} from './game/src/species.js';
import { fishKindOf, profileHalf } from './game/src/fish2d.js';

let failures = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failures++;
}

check('48 spesies (24+12+12)', ALL_SPECIES.length === 48 && SPECIES.length === 24);
check('3 tempat, tiap tempat 3 kedalaman terisi', PLACES.length === 3 && PLACES.every((p) => [0, 1, 2].every((d) => p.species.some((s) => s.depth === d))));
check('tiap tempat punya ikan Legenda', PLACES.every((p) => p.species.some((s) => s.tier === 3)));
check('4 umpan, 6 alat', BAITS.length === 4 && GEAR.length === 6);

// --- illustrated fish sprites (v6 hybrid) ------------------------------------
{
  const kinds = new Set(ALL_SPECIES.map((s) => fishKindOf(s)));
  check('sprite: semua spesies terklasifikasi bentuk', ALL_SPECIES.every((s) => typeof fishKindOf(s) === 'string' && fishKindOf(s).length > 0));
  check('sprite: keluarga bentuk beragam (deep/torpedo/long/ray/catfish)', ['deep', 'torpedo', 'long', 'ray', 'catfish'].every((k) => kinds.has(k)));
  check('sprite: profil badan valid 0..1 semua spesies', ALL_SPECIES.every((s) => [0, 0.25, 0.5, 0.75, 1].every((u) => { const p = profileHalf(s, u); return Number.isFinite(p) && p >= 0.05 && p <= 1.05; })));
  check('sprite: Kakap Merah deep, Marlin torpedo, Pari ray', fishKindOf(speciesByName('Kakap Merah')) === 'deep' && fishKindOf(speciesByName('Marlin Biru')) === 'torpedo' && fishKindOf(speciesByName('Pari Kembang')) === 'ray');
}

// Bot with tension-aware reeling (same policy as a careful player).
function botNight(seed, placeId = 'bagan', modeId = 'medium', profile = null) {
  const g = newGame(seed, profile || newProfile());
  g.placeId = placeId;
  g.modeId = modeId;
  startNight(g);
  const input = { reel: false };
  const fights = [];
  let fightStart = 0;
  let simT = 0;
  let steps = 0;
  let snaps = 0;
  let prevPhase = g.phase;
  while (!g.nightOver && steps < 200000) {
    steps++;
    simT += 1 / 30;
    if (g.phase === 'idle') {
      g.depth = steps % 3;
      g.baitId = ['teri', 'udang', 'cumi', 'kembung'][steps % 4];
      if ((g.baitStock[g.baitId] || 0) <= 0) g.baitId = 'teri';
      startCast(g);
    } else if (g.phase === 'cast') {
      if (g.castPower > 85) releaseCast(g);
    } else if (g.phase === 'bite') {
      strike(g);
      fightStart = simT;
    } else if (g.phase === 'reel') {
      const zone = safeZone(g);
      input.reel = g.tension < zone.hi - 4 && !g.fish.pulling ? true : g.tension < zone.lo;
      if (g.fish.pulling) input.reel = g.tension < zone.lo + 6;
    } else if (g.phase === 'caught') {
      fights.push({ dur: simT - fightStart, fight: g.lastCatch.sp.fight, name: g.lastCatch.name, tier: g.lastCatch.tier });
      dismissCatch(g);
    }
    update(g, 1 / 30, input);
    input.reel = false;
    if (prevPhase === 'reel' && g.phase === 'idle' && g.snapFlash > 0) snaps++;
    prevPhase = g.phase;
  }
  return { g, fights, snaps };
}

for (const seed of [7, 42, 99, 1234]) {
  const { g } = botNight(seed);
  check(`seed ${seed}: sesi selesai, ${g.catches.length} ikan, ${dayEarnings(g)} koin`, g.nightOver && g.catches.length >= 3);
  check(`seed ${seed}: buku mencatat sesi`, g.profile.nights.length === 1 && g.profile.nights[0].count === g.catches.length);
}

// --- scarce-coin economy ------------------------------------------------------
// Typical-player bot: misses every 3rd bite and idles between casts,
// unlike the perfect bot above. Economy is tuned against this pace.
function typicalNight(seed) {
  const g = newGame(seed);
  startNight(g);
  const input = { reel: false };
  let bites = 0;
  let idleWait = 0;
  let steps = 0;
  while (!g.nightOver && steps < 200000) {
    steps++;
    if (g.phase === 'idle') {
      idleWait += 1 / 30;
      if (idleWait > 1.2) {
        idleWait = 0;
        g.depth = steps % 3;
        g.baitId = ['teri', 'udang', 'cumi', 'kembung'][steps % 4];
        if ((g.baitStock[g.baitId] || 0) <= 0) g.baitId = 'teri';
        startCast(g);
      }
    } else if (g.phase === 'cast') {
      if (g.castPower > 85) releaseCast(g);
    } else if (g.phase === 'bite') {
      bites++;
      if (bites % 3 !== 0) strike(g);
    } else if (g.phase === 'reel') {
      const zone = safeZone(g);
      input.reel = g.tension < zone.hi - 4 && !g.fish.pulling ? true : g.tension < zone.lo;
      if (g.fish.pulling) input.reel = g.tension < zone.lo + 6;
    } else if (g.phase === 'caught') {
      dismissCatch(g);
    }
    update(g, 1 / 30, input);
    input.reel = false;
  }
  return g;
}
{
  const earnings = [7, 42, 99, 1234, 555, 2026].map((s) => dayEarnings(typicalNight(s)));
  const avg = earnings.reduce((a, b) => a + b, 0) / earnings.length;
  const bestGear = Math.max(...GEAR.map((x) => x.price));
  check(`ekonomi lambat: pemain biasa rata-rata ${avg.toFixed(0)} koin/sesi (alat termahal ${bestGear})`, avg > 30 && avg < 550);
  check('alat termahal tidak terbeli dalam 1 sesi', earnings.every((e) => e + 12 < bestGear));
  check('alat termahal (1.700) butuh ≥3 sesi rata-rata', bestGear === 1700 && bestGear / avg >= 3);
  const kakap = speciesByName('Kakap Merah');
  check(`Kakap Merah 4,2 kg = ${fishValue(kakap, 4.2, modeById('medium'))} koin (medium)`, fishValue(kakap, 4.2, modeById('medium')) >= 10 && fishValue(kakap, 4.2, modeById('medium')) <= 30);
  const marlin = speciesByName('Marlin Biru');
  check(`Marlin 18,5 kg = ${fishValue(marlin, 18.5, modeById('medium'))} koin (jackpot tapi < alat termahal)`, fishValue(marlin, 18.5, modeById('medium')) > 60 && fishValue(marlin, 18.5, modeById('medium')) < bestGear);
  const teri = speciesByName('Teri Nasi');
  check('ikan kecil bernilai satuan koin', fishValue(teri, 0.05, modeById('medium')) <= 2);
}

// --- rarity tiers -------------------------------------------------------------
{
  const g = newGame(2024);
  startNight(g);
  const counts = [0, 0, 0, 0];
  const byDepth = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  const weights = [[], [], [], []];
  for (let i = 0; i < 4000; i++) {
    g.depth = i % 3;
    g.baitId = ['teri', 'udang', 'cumi', 'kembung'][i % 4];
    const f = chooseFish(g);
    counts[f.sp.tier]++;
    byDepth[g.depth][f.sp.tier]++;
    weights[f.sp.tier].push(f.weight / ((f.sp.wMin + f.sp.wMax) / 2));
  }
  // Tier rarity is per depth pool: shallow water is mostly Umum,
  // deep water is where Super Langka live and Legenda barely shows.
  check(`permukaan: Umum ${byDepth[0][0]} >> Langka ${byDepth[0][1]}`, byDepth[0][0] > byDepth[0][1] * 3);
  check(`tengah: Umum ${byDepth[1][0]} > Langka ${byDepth[1][1]} >> Super ${byDepth[1][2]}`, byDepth[1][0] > byDepth[1][1] && byDepth[1][1] > byDepth[1][2] * 4);
  check(`dalam: Super ${byDepth[2][2]} >> Legenda ${byDepth[2][3]}`, byDepth[2][2] > byDepth[2][3] * 5);
  check(`Legenda langka keseluruhan: ${counts[3]}/4000 (<3,5%)`, counts[3] / 4000 < 0.035);
  check('Legenda tidak muncul di permukaan', byDepth[0][3] === 0);
  const avgW = weights.map((w) => (w.length ? w.reduce((a, b) => a + b, 0) / w.length : 0));
  check(`berat per tingkatan naik (Legenda ×${avgW[3].toFixed(2)} vs Umum ×${avgW[0].toFixed(2)})`, avgW[3] > avgW[0] * 1.3);
  check('pengali berat tingkatan sesuai tabel', TIERS[3].weightMul === 1.6 && tierOf(speciesByName('Marlin Biru')).name === 'Legenda');
}

// --- modes: hard fights harder, pays more --------------------------------------
{
  check('hard: tarikan lebih kuat (fightMul 1,45 · tensionMul 1,5)', modeById('hard').fightMul === 1.45 && modeById('hard').tensionMul === 1.5);
  check('hard: koin lebih besar (×1,6), easy lebih kecil (×0,7)', modeById('hard').valueMul === 1.6 && modeById('easy').valueMul === 0.7);
  const medFights = [];
  const hardFights = [];
  for (const seed of [7, 42, 99, 1234]) {
    medFights.push(...botNight(seed, 'bagan', 'medium').fights);
    hardFights.push(...botNight(seed, 'bagan', 'hard').fights);
  }
  const avgDur = (arr) => arr.reduce((a, f) => a + f.dur, 0) / Math.max(1, arr.length);
  check(`reel HARD lebih lama (${avgDur(hardFights).toFixed(1)} dtk) dari MEDIUM (${avgDur(medFights).toFixed(1)} dtk)`, avgDur(hardFights) > avgDur(medFights));
  const maxCommon = Math.max(...medFights.filter((f) => f.fight <= 5).map((f) => f.dur));
  const maxBig = Math.max(...medFights.filter((f) => f.fight >= 8).map((f) => f.dur), 0);
  const maxHard = Math.max(...hardFights.map((f) => f.dur), 0);
  check(`reel biasa maks ${maxCommon.toFixed(1)} dtk (≤6)`, maxCommon <= 6);
  check(`reel besar maks ${maxBig.toFixed(1)} dtk (≤12)`, maxBig <= 12);
  check(`reel HARD maks ${maxHard.toFixed(1)} dtk (≤15)`, maxHard <= 15);
  // mashing reel on hard snaps more than on easy
  function mashSnaps(modeId) {
    let snaps = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const g = newGame(seed);
      g.modeId = modeId;
      startNight(g);
      const input = { reel: true };
      let steps = 0;
      while (steps < 20000 && !g.nightOver) {
        steps++;
        if (g.phase === 'idle') startCast(g);
        else if (g.phase === 'cast' && g.castPower > 90) releaseCast(g);
        else if (g.phase === 'bite') strike(g);
        else if (g.phase === 'caught') dismissCatch(g);
        update(g, 1 / 30, input);
        if (g.snapFlash > 0) { snaps++; break; }
      }
    }
    return snaps;
  }
  const hardSnaps = mashSnaps('hard');
  const easySnaps = mashSnaps('easy');
  check(`mashing: HARD putus ${hardSnaps}/10 ≥ EASY ${easySnaps}/10`, hardSnaps >= easySnaps && hardSnaps >= 5);
}

// --- per-place books + TAMAT ----------------------------------------------------
{
  const profile = newProfile();
  const a = botNight(7, 'bagan', 'medium', profile).g;
  const progA = placeProgress(profile, 'bagan');
  check(`buku bagan: ${progA.caught}/${progA.total} terkumpul`, progA.caught >= 3 && !progA.done);
  check('buku danau belum tersentuh', placeProgress(profile, 'danau').caught === 0);
  check('belum TAMAT', !gameComplete(profile) && !profile.tamat);
  check('rekor = tangkapan terberat', Object.keys(profile.records).every((n) => {
    const best = Math.max(...a.catches.filter((c) => c.name === n).map((c) => c.weight));
    return Math.abs(profile.records[n] - best) < 0.001;
  }));
  // simulate a near-complete book, then land the final species
  for (const sp of ALL_SPECIES) {
    if (!profile.caughtAll.includes(sp.name)) profile.caughtAll.push(sp.name);
  }
  profile.caughtAll = profile.caughtAll.filter((n) => n !== 'Marlin Biru');
  check('48-1 spesies: belum TAMAT', !gameComplete(profile));
  const g = newGame(3, profile);
  startNight(g);
  g.depth = 2;
  g.baitId = 'kembung';
  // force the last species through the real landing path
  const marlin = speciesByName('Marlin Biru');
  g.phase = 'reel';
  g.fish = { sp: marlin, weight: 18.5, dist: 0.01, fightEff: 10, pullTimer: 1, pulling: false };
  g.tension = 40;
  update(g, 1 / 30, { reel: true });
  check('ikan terakhir mendarat → TAMAT', g.phase === 'caught' && profile.tamat && g.tamatJustNow && gameComplete(profile));
  check('buku tempat ditandai lengkap', g.lastCatch.placeDoneNow === true);
}

// --- shop ----------------------------------------------------------------------
{
  const g = newGame(9);
  g.coins = 1100;
  g.profile.coins = 1100;
  const before = g.coins;
  check('beli umpan cumi (18 koin, +3 stok)', buyBait(g, 'cumi') && g.coins === before - 18 && g.baitStock.cumi === 6);
  check('beli umpan teri dasar (3 koin, +3 stok)', buyBait(g, 'teri') && g.coins === before - 21 && g.baitStock.teri === 33);
  check('saldo profil ikut berkurang', g.profile.coins === g.coins);
  const poor = newGame(11);
  poor.coins = 10;
  poor.profile.coins = 10;
  check('koin tidak cukup → beli kembung gagal tanpa potongan', buyBait(poor, 'kembung') === false && poor.coins === 10 && poor.baitStock.kembung === 1);
  check('harga umpan tampil & masuk akal (dasar murah, premium mahal)', BAITS[0].price === 3 && BAITS[3].price === 32 && BAITS.every((b) => b.price > 0));
  check('harga alat turun 500 (200..1700)', GEAR[0].price === 200 && GEAR[5].price === 1700);
  check('beli senar 500 koin', buyGear(g, 'senar') && g.gear.senar === true);
  check('gear tidak bisa dibeli dua kali', buyGear(g, 'senar') === false);
  check('koin tidak cukup → gagal beli joran', buyGear(g, 'joran') === false);
  const zone = safeZone(g);
  check('senar memperlebar zona aman', zone.hi - zone.lo > 40);
}

// --- places + determinism --------------------------------------------------------
for (const place of PLACES) {
  const { g } = botNight(31, place.id);
  const names = new Set(place.species.map((s) => s.name));
  check(`tempat ${place.id}: sesi selesai, ikan hanya dari tempat itu`, g.nightOver && g.catches.length >= 2 && g.catches.every((c) => names.has(c.name)));
}
{
  const a = botNight(555).g;
  const b = botNight(555).g;
  check('deterministik: dua sesi seed sama identik',
    JSON.stringify(a.catches) === JSON.stringify(b.catches) && a.coins === b.coins);
}

console.log(failures === 0 ? '\nSEMUA LULUS' : `\n${failures} GAGAL`);
process.exit(failures === 0 ? 0 : 1);
