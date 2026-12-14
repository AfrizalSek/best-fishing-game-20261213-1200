// Logic tests for BAGAN MALAM v4: bots play whole sessions across
// places and modes; reel fights must stay short (Ahmad: jangan lama).
// Run: node test.mjs

import {
  newGame, newProfile, update, startCast, releaseCast, strike, dismissCatch,
  buyBait, buyGear, dayEarnings, safeZone, startNight, chooseFish, modeById,
} from './game/src/state.js';
import { SPECIES, BAITS, PLACES, ALL_SPECIES, speciesOfPlace } from './game/src/species.js';

let failures = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failures++;
}

check('48 spesies total (24 bagan + 12 danau + 12 muara)', ALL_SPECIES.length === 48 && SPECIES.length === 24);
check('3 tempat, tiap tempat 3 kedalaman terisi', PLACES.length === 3 && PLACES.every((p) => [0, 1, 2].every((d) => p.species.some((s) => s.depth === d))));
check('4 umpan', BAITS.length === 4);

// Bot: cast at full power, strike on bite, reel with tension reading.
// Returns the game plus measured reel-fight durations.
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
      fights.push({ dur: simT - fightStart, fight: g.lastCatch.sp.fight, name: g.lastCatch.name });
      dismissCatch(g);
    }
    update(g, 1 / 30, input);
    input.reel = false;
  }
  return { g, fights };
}

for (const seed of [7, 42, 99, 1234]) {
  const { g } = botNight(seed);
  check(`seed ${seed}: sesi selesai, tangkapan ${g.catches.length}, hasil ${dayEarnings(g)} koin`, g.nightOver && g.catches.length >= 3);
  check(`seed ${seed}: spesies terkumpul ${g.caughtSet.size}`, g.caughtSet.size >= 3);
  check(`seed ${seed}: buku mencatat sesi`, g.profile.nights.length === 1 && g.profile.nights[0].count === g.catches.length);
}

// Reel duration budget: common fish (fight<=5) <=6s, big (fight>=8) <=12s.
{
  const all = [];
  for (const seed of [7, 42, 99, 1234, 555, 2026]) all.push(...botNight(seed).fights);
  const common = all.filter((f) => f.fight <= 5);
  const big = all.filter((f) => f.fight >= 8);
  const maxCommon = Math.max(...common.map((f) => f.dur));
  const maxBig = big.length ? Math.max(...big.map((f) => f.dur)) : 0;
  check(`reel ikan biasa maks ${maxCommon.toFixed(1)} dtk (≤6)`, maxCommon <= 6);
  check(`reel ikan besar maks ${maxBig.toFixed(1)} dtk (≤12)`, maxBig <= 12);
  const hard = [];
  for (const seed of [7, 42, 99]) hard.push(...botNight(seed, 'bagan', 'hard').fights);
  const maxHard = hard.length ? Math.max(...hard.map((f) => f.dur)) : 0;
  check(`reel mode HARD maks ${maxHard.toFixed(1)} dtk (≤15)`, maxHard <= 15);
}

// Places: fish come from the chosen place only.
for (const place of PLACES) {
  const g = newGame(11);
  g.placeId = place.id;
  startNight(g);
  const names = new Set(place.species.map((s) => s.name));
  let ok = true;
  for (let i = 0; i < 30; i++) {
    g.depth = i % 3;
    const f = chooseFish(g);
    if (!names.has(f.sp.name)) ok = false;
  }
  check(`tempat ${place.id}: ikan hanya dari tempat itu`, ok);
  const { g: g2 } = botNight(31, place.id);
  check(`tempat ${place.id}: sesi bot selesai (${g2.catches.length} ikan)`, g2.nightOver && g2.catches.length >= 2);
}

// Modes: hard pays more per fish than medium for the same catch value base.
{
  check('mode hard: pengali koin 1,5 & target 4000', modeById('hard').valueMul === 1.5 && modeById('hard').target === 4000);
  check('mode easy: target 1200 & gulung lebih cepat', modeById('easy').target === 1200 && modeById('easy').reelSpeedMul > 1);
  const easy = botNight(7, 'bagan', 'easy').g;
  check(`mode easy: sesi selesai (${easy.catches.length} ikan)`, easy.nightOver && easy.catches.length >= 3);
}

// Book: records track the heaviest per species; profile persists across nights.
{
  const profile = newProfile();
  const a = botNight(7, 'bagan', 'medium', profile).g;
  const recNames = Object.keys(profile.records);
  check('buku: rekor tercatat', recNames.length >= 3);
  check('buku: rekor = tangkapan terberat spesies itu', recNames.every((n) => {
    const best = Math.max(...a.catches.filter((c) => c.name === n).map((c) => c.weight));
    return Math.abs(profile.records[n] - best) < 0.001;
  }));
  const b = botNight(8, 'danau', 'easy', profile).g;
  check('buku: dua sesi tercatat, koleksi bertambah', profile.nights.length === 2 && b.caughtSet.size >= a.caughtSet.size);
}

// Shop: buy bait and gear with earned coins (works from menu profile too).
{
  const { g } = botNight(7);
  const before = g.coins;
  const boughtBait = buyBait(g, 'cumi');
  check('beli umpan cumi mengurangi koin + stok naik', boughtBait && g.coins === before - 30 && g.baitStock.cumi >= 3);
  const boughtGear = buyGear(g, 'senar');
  check('beli gear senar terpasang', boughtGear && g.gear.senar === true);
  check('gear tidak bisa dibeli dua kali', buyGear(g, 'senar') === false);
  const zoneWide = safeZone(g);
  check('senar memperlebar zona aman', zoneWide.hi - zoneWide.lo > 40);
  check('profil ikut terupdate', g.profile.coins === g.coins && g.profile.gear.senar === true);
}

// Tension: holding reel forever must snap the line sometimes.
{
  let snaps = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = newGame(seed);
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
  check(`mashing gulung membuat tali putus (${snaps}/12 seed)`, snaps >= 6);
}

// Determinism: same seed, same night.
{
  const a = botNight(555).g;
  const b = botNight(555).g;
  check('deterministik: dua sesi seed sama identik',
    JSON.stringify(a.catches) === JSON.stringify(b.catches) && a.coins === b.coins);
}

console.log(failures === 0 ? '\nSEMUA LULUS' : `\n${failures} GAGAL`);
process.exit(failures === 0 ? 0 : 1);
