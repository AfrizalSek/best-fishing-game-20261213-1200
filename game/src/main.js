// BAGAN MALAM 3D — entry point.
// WebGL scene (scene3d.js) + 2D overlay UI (ui.js), fixed-timestep
// simulation, touch/keyboard input, tiny WebAudio sfx, profile
// save. rAF is scheduled BEFORE drawing and every frame is
// try/caught so one bad frame can never freeze the game.

import {
  newGame, newProfile, update, startCast, releaseCast, strike, dismissCatch,
  buyBait, buyGear, stageShot, startNight, openScreen, closeScreen, toMenu, resetProfile,
} from './state.js';
import { createScene, VIEW_W, VIEW_H } from './scene3d.js';
import { drawUI, ZONES } from './ui.js';
import { BAITS, placeById } from './species.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
const SAVE_KEY = 'baganmalam-3d-profile';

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
    // storage unavailable — game still plays
  }
}

const g = newGame(seed, loadProfile());
if (shot) stageShot(g, shot);

const stage = document.getElementById('stage');
const glCanvas = document.getElementById('gl');
const uiCanvas = document.getElementById('ui');
const uiCtx = uiCanvas.getContext('2d');
const view = createScene(glCanvas, { antialias: params.get('aa') !== '0' });

function fitStage() {
  const scale = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  const w = Math.floor(VIEW_W * scale);
  const h = Math.floor(VIEW_H * scale);
  stage.style.width = `${w}px`;
  stage.style.height = `${h}px`;
  for (const c of [glCanvas, uiCanvas]) {
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
  }
}
addEventListener('resize', fitStage);
fitStage();

// --- tiny WebAudio sfx ---------------------------------------------------------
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
  } catch { /* best-effort */ }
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

// --- input ---------------------------------------------------------------------
const input = { reel: false };

function toLogical(ev) {
  const r = glCanvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - r.left) / r.width) * VIEW_W,
    y: ((ev.clientY - r.top) / r.height) * VIEW_H,
  };
}

function inZone(p, z) {
  return p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h;
}

function pressAction() {
  if (g.screen !== 'play' || g.nightOver || g.gearOpen) return;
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
    if (inZone(p, ZONES.place.mulai)) { startNight(g); sfx.tap(); return; }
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
    for (const z of ZONES.bookTabs) if (inZone(p, z)) { g.bookPlace = z.id; sfx.tap(); return; }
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
  if (inZone(p, ZONES.gearBtn)) { g.gearOpen = !g.gearOpen; sfx.tap(); return; }
  if (g.gearOpen) {
    const gp = ZONES.gearPanel;
    if (inZone(p, gp.close)) { g.gearOpen = false; sfx.tap(); return; }
    for (const z of gp.depth) {
      if (inZone(p, z)) { if (g.phase === 'idle') g.depth = z.id; sfx.tap(); return; }
    }
    if (inZone(p, gp.bait)) {
      if (g.phase === 'idle') {
        const i = BAITS.findIndex((b) => b.id === g.baitId);
        g.baitId = BAITS[(i + 1) % BAITS.length].id;
      }
      sfx.tap();
      return;
    }
    if (inZone(p, gp.book)) { g.gearOpen = false; openScreen(g, 'book'); sfx.tap(); return; }
    if (inZone(p, gp.shop)) { g.gearOpen = false; openScreen(g, 'shop'); sfx.tap(); return; }
    if (inZone(p, gp.menu)) { toMenu(g); saveProfile(); sfx.tap(); return; }
    return;
  }
  if (inZone(p, ZONES.action)) { pressAction(); return; }
  pressAction();
}

glCanvas.addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  ensureAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  input.reel = true;
  handleTap(toLogical(ev));
});
addEventListener('pointerup', () => { input.reel = false; });
glCanvas.addEventListener('pointerleave', () => { input.reel = false; });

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
  else if (ev.code === 'KeyG' && g.screen === 'play') g.gearOpen = !g.gearOpen;
  else if (ev.code === 'KeyB' && g.screen === 'play') {
    const i = BAITS.findIndex((b) => b.id === g.baitId);
    g.baitId = BAITS[(i + 1) % BAITS.length].id;
  } else if (ev.code === 'Escape') {
    if (g.gearOpen) g.gearOpen = false;
    else if (g.screen === 'play') toMenu(g);
    else if (g.screen !== 'menu') closeScreen(g);
    saveProfile();
  }
});
addEventListener('keyup', (ev) => {
  if (ev.code === 'Space' || ev.code === 'Enter') input.reel = false;
});

// --- fixed-timestep loop ---------------------------------------------------------
const STEP = 1 / 60;
let last = performance.now();
let acc = 0;
let t = shot ? 2.35 : 0;
let prevPhase = g.phase;
let clickTimer = 0;
let plopTimer = -1;
let savedNightOver = false;
let fpsFrames = 0;
let fpsTime = 0;
let fps = 0;

function frame(now) {
  requestAnimationFrame(frame);
  try {
    const frameDt = Math.min(0.25, (now - last) / 1000);
    last = now;
    fpsFrames++;
    fpsTime += frameDt;
    if (fpsTime >= 1) {
      fps = Math.round(fpsFrames / fpsTime);
      fpsFrames = 0;
      fpsTime = 0;
    }
    if (!shot) {
      acc += frameDt;
      let guard = 0;
      while (acc >= STEP && guard < 8) {
        update(g, STEP, input);
        t += STEP;
        acc -= STEP;
        guard++;
      }
      if (g.phase === 'caught' && g.lastCatch) {
        g.lastCatch.timer -= frameDt;
        if (g.lastCatch.timer <= 0) dismissCatch(g);
      }
      if (g.phase !== prevPhase) {
        if (g.phase === 'bite') sfx.bite();
        if (g.phase === 'wait') plopTimer = 0.8;
        if (g.phase === 'caught') { sfx.splash(); sfx.caught(); saveProfile(); }
        if (prevPhase === 'reel' && g.phase === 'idle' && g.snapFlash > 0) sfx.snap();
        prevPhase = g.phase;
      }
      if (plopTimer > 0) {
        plopTimer -= frameDt;
        if (plopTimer <= 0) sfx.plop();
      }
      if (g.phase === 'reel' && input.reel) {
        clickTimer -= frameDt;
        if (clickTimer <= 0) { sfx.click(); clickTimer = 0.09; }
      }
      if (g.nightOver && g.nightRecorded && !savedNightOver) { savedNightOver = true; saveProfile(); }
      if (!g.nightOver) savedNightOver = false;
    }
    view.render(g, t, placeById(g.placeId));
    drawUI(uiCtx, g, t);
  } catch (err) {
    console.error('frame error', err);
  }
}
requestAnimationFrame(frame);

// Exposed for automated playtests.
window.__bagan3d = {
  g, input, view, drawUI, uiCtx, update, pressAction, startCast, releaseCast, strike, startNight, ZONES,
  getFps: () => fps,
  getT: () => t,
};
