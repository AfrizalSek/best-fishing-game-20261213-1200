// BAGAN MALAM v4 entry point — canvas loop, screen routing,
// touch/keyboard input, tiny WebAudio sfx, vibration, profile save.
// rAF is scheduled BEFORE drawing and every frame is try/caught, so a
// single bad draw can never freeze the game (roguelike freeze lesson).

import {
  newGame, newProfile, update, startCast, releaseCast, strike, dismissCatch,
  buyBait, buyGear, stageShot, startNight, openScreen, closeScreen, toMenu, resetProfile,
} from './state.js';
import { render, W, H, ZONES } from './render.js';
import { BAITS } from './species.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
const SAVE_KEY = 'baganmalam-v4-profile';

function loadProfile() {
  if (shot) return newProfile();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return newProfile();
    const saved = JSON.parse(raw);
    const base = newProfile();
    return {
      ...base,
      ...saved,
      gear: saved.gear || {},
      baitStock: { ...base.baitStock, ...(saved.baitStock || {}) },
      options: { ...base.options, ...(saved.options || {}) },
      nights: Array.isArray(saved.nights) ? saved.nights : [],
      records: saved.records || {},
      caughtAll: Array.isArray(saved.caughtAll) ? saved.caughtAll : [],
    };
  } catch {
    return newProfile();
  }
}

function saveProfile() {
  if (shot) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(g.profile));
  } catch {
    // storage unavailable (private mode etc.) — game still plays
  }
}

const g = newGame(seed, loadProfile());
if (shot) stageShot(g, shot);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
addEventListener('resize', fitCanvas);
fitCanvas();

// --- tiny WebAudio sfx (no external files) ---------------------------------
let audioCtx = null;
function ensureAudio() {
  if (shot || audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    audioCtx = null;
  }
}
function tone(freqFrom, freqTo, dur, type = 'sine', vol = 0.18, delay = 0) {
  if (!audioCtx || !g.profile.options.sound) return;
  try {
    const t0 = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch { /* audio is best-effort */ }
}
function noiseBurst(dur = 0.25, freq = 900, vol = 0.12) {
  if (!audioCtx || !g.profile.options.sound) return;
  try {
    const t0 = audioCtx.currentTime;
    const len = Math.floor(audioCtx.sampleRate * dur);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const filt = audioCtx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = freq;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt).connect(gain).connect(audioCtx.destination);
    src.start(t0);
  } catch { /* best-effort */ }
}
function vibrate(pattern) {
  if (shot || !g.profile.options.vibrate) return;
  try { navigator.vibrate && navigator.vibrate(pattern); } catch { /* best-effort */ }
}
const sfx = {
  cast: () => noiseBurst(0.3, 1400, 0.1),
  plop: () => tone(420, 90, 0.16, 'sine', 0.2),
  bite: () => { tone(880, 880, 0.12, 'triangle', 0.2); vibrate(70); },
  click: () => tone(1250, 900, 0.03, 'square', 0.05),
  splash: () => noiseBurst(0.3, 700, 0.14),
  caught: () => { tone(523, 523, 0.12, 'triangle', 0.2); tone(659, 659, 0.12, 'triangle', 0.2, 0.1); tone(784, 784, 0.2, 'triangle', 0.22, 0.2); vibrate([50, 40, 90]); },
  snap: () => { tone(220, 40, 0.3, 'sawtooth', 0.18); vibrate(140); },
  buy: () => tone(660, 990, 0.1, 'triangle', 0.16),
  tap: () => tone(600, 600, 0.05, 'triangle', 0.08),
};

// --- input -------------------------------------------------------------------
const input = { reel: false };
let last = performance.now();
let t = shot ? 2.35 : 0;

function toLogical(ev) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - r.left) / r.width) * W,
    y: ((ev.clientY - r.top) / r.height) * H,
  };
}

function inZone(p, z) {
  return p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h;
}

function pressAction() {
  if (g.screen !== 'play') return;
  if (g.nightOver) return;
  if (g.phase === 'idle') startCast(g);
  else if (g.phase === 'cast') { releaseCast(g); sfx.cast(); }
  else if (g.phase === 'bite') strike(g);
  else if (g.phase === 'caught') dismissCatch(g);
}

function handleTap(p) {
  if (g.screen === 'menu') {
    if (inZone(p, ZONES.menu.mulai)) { startNight(g); sfx.tap(); return; }
    if (inZone(p, ZONES.menu.tempat) || inZone(p, ZONES.menu.mode)) { g.screen = 'place'; sfx.tap(); return; }
    if (inZone(p, ZONES.menu.toko)) { openScreen(g, 'shop'); sfx.tap(); return; }
    if (inZone(p, ZONES.menu.buku)) { openScreen(g, 'book'); sfx.tap(); return; }
    if (inZone(p, ZONES.menu.option)) { openScreen(g, 'options'); sfx.tap(); return; }
    return;
  }
  if (g.screen === 'place') {
    for (const z of ZONES.place.cards) if (inZone(p, z)) { g.placeId = z.id; sfx.tap(); return; }
    for (const z of ZONES.place.modes) if (inZone(p, z)) { g.modeId = z.id; sfx.tap(); return; }
    if (inZone(p, ZONES.back)) { g.screen = 'menu'; sfx.tap(); }
    return;
  }
  if (g.screen === 'shop') {
    for (const z of ZONES.shopBaits) if (inZone(p, z)) { if (buyBait(g, z.id)) { sfx.buy(); saveProfile(); } return; }
    for (const z of ZONES.shopGear) if (inZone(p, z)) { if (buyGear(g, z.id)) { sfx.buy(); saveProfile(); } return; }
    if (inZone(p, ZONES.back)) { closeScreen(g); sfx.tap(); }
    return;
  }
  if (g.screen === 'book') {
    if (inZone(p, ZONES.back)) { closeScreen(g); sfx.tap(); }
    return;
  }
  if (g.screen === 'options') {
    const o = g.profile.options;
    if (inZone(p, ZONES.options.sound)) { o.sound = !o.sound; sfx.tap(); saveProfile(); return; }
    if (inZone(p, ZONES.options.vibrate)) { o.vibrate = !o.vibrate; vibrate(40); saveProfile(); return; }
    if (inZone(p, ZONES.options.quality)) { o.quality = o.quality === 'high' ? 'low' : 'high'; sfx.tap(); saveProfile(); return; }
    if (inZone(p, ZONES.options.reset)) { resetProfile(g); saveProfile(); sfx.snap(); return; }
    if (inZone(p, ZONES.back)) { closeScreen(g); sfx.tap(); }
    return;
  }
  // play screen
  if (g.nightOver) {
    if (inZone(p, ZONES.nightAgain)) { startNight(g); saveProfile(); sfx.tap(); return; }
    if (inZone(p, ZONES.nightMenu)) { toMenu(g); saveProfile(); sfx.tap(); return; }
    return;
  }
  if (inZone(p, ZONES.menuBtn)) { toMenu(g); saveProfile(); sfx.tap(); return; }
  for (const z of ZONES.depth) {
    if (inZone(p, z)) { if (g.phase === 'idle') g.depth = z.id; return; }
  }
  if (inZone(p, ZONES.bait)) {
    if (g.phase === 'idle') {
      const i = BAITS.findIndex((b) => b.id === g.baitId);
      g.baitId = BAITS[(i + 1) % BAITS.length].id;
    }
    return;
  }
  if (inZone(p, ZONES.log)) { openScreen(g, 'book'); sfx.tap(); return; }
  if (inZone(p, ZONES.shop)) { openScreen(g, 'shop'); sfx.tap(); return; }
  if (inZone(p, ZONES.action)) { pressAction(); return; }
  pressAction();
}

canvas.addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  ensureAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  input.reel = true;
  handleTap(toLogical(ev));
});
addEventListener('pointerup', () => { input.reel = false; });
canvas.addEventListener('pointerleave', () => { input.reel = false; });

addEventListener('keydown', (ev) => {
  if (ev.repeat) return;
  if (ev.code === 'Space' || ev.code === 'Enter') {
    ev.preventDefault();
    ensureAudio();
    input.reel = true;
    if (g.screen === 'menu') startNight(g);
    else pressAction();
  } else if (ev.code === 'Digit1') g.depth = 0;
  else if (ev.code === 'Digit2') g.depth = 1;
  else if (ev.code === 'Digit3') g.depth = 2;
  else if (ev.code === 'KeyB' && g.screen === 'play') {
    const i = BAITS.findIndex((b) => b.id === g.baitId);
    g.baitId = BAITS[(i + 1) % BAITS.length].id;
  } else if (ev.code === 'KeyL') { if (g.screen === 'play') openScreen(g, 'book'); else if (g.screen === 'book') closeScreen(g); }
  else if (ev.code === 'KeyT') { if (g.screen === 'play' || g.screen === 'menu') openScreen(g, 'shop'); else if (g.screen === 'shop') closeScreen(g); }
  else if (ev.code === 'Escape') {
    if (g.screen === 'play') toMenu(g);
    else if (g.screen !== 'menu') closeScreen(g);
    saveProfile();
  }
});
addEventListener('keyup', (ev) => {
  if (ev.code === 'Space' || ev.code === 'Enter') input.reel = false;
});

// --- frame loop with phase-transition sfx -------------------------------------
let prevPhase = g.phase;
let prevCatches = g.catches.length;
let clickTimer = 0;
let plopTimer = -1;
let savedNightOver = false;

function frame(now) {
  requestAnimationFrame(frame);
  try {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!shot) {
      t += dt;
      update(g, dt, input);
      if (g.phase === 'caught' && g.lastCatch) {
        g.lastCatch.timer -= dt;
        if (g.lastCatch.timer <= 0) dismissCatch(g);
      }
      // phase transition sounds + saves
      if (g.phase !== prevPhase) {
        if (g.phase === 'bite') sfx.bite();
        if (g.phase === 'wait') plopTimer = 0.85;
        if (g.phase === 'caught') { sfx.splash(); sfx.caught(); saveProfile(); }
        if (prevPhase === 'reel' && g.phase === 'idle' && g.snapFlash > 0) sfx.snap();
        prevPhase = g.phase;
      }
      if (plopTimer > 0) {
        plopTimer -= dt;
        if (plopTimer <= 0) sfx.plop();
      }
      if (g.phase === 'reel' && input.reel) {
        clickTimer -= dt;
        if (clickTimer <= 0) { sfx.click(); clickTimer = 0.09; }
      }
      if (g.catches.length !== prevCatches) prevCatches = g.catches.length;
      if (g.nightOver && g.nightRecorded && !savedNightOver) { savedNightOver = true; saveProfile(); }
      if (!g.nightOver) savedNightOver = false;
    }
    render(ctx, g, t);
  } catch (err) {
    // Never let one bad frame kill the loop.
    console.error('frame error', err);
  }
}
requestAnimationFrame(frame);

// Exposed for automated playtests.
window.__bagan = { g, pressAction, startCast, releaseCast, strike, startNight, ZONES };
