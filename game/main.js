// SUNSPIRE - The Saffron Steppe entrypoint: wires world simulation, HUD, audio, input, and loop.

import { createWorld } from './world.js';
import { createWindState, updateWind } from './wind.js';
import { createMirrors, createParticlePool, createPlayer, createShards, createSkiff, createVistas } from './entities.js';
import { stepSimulation, triggerWindBoost, tryToggleMount } from './physics.js';
import { createQuestState, performContextAction } from './quests.js';
import { createCamera, updateCamera } from './camera.js';
import { createRenderer } from './renderer.js';
import { createMapUI } from './map-ui.js';
import { createAudioEngine } from './audio.js';
import { createInputController } from './input.js';
import { applyShotStaging, getShotParams } from './shots.js';

const canvas = document.getElementById('world-canvas');
const srStatus = document.getElementById('sr-status');
const titleOverlay = document.getElementById('title-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const victoryOverlay = document.getElementById('victory-overlay');
const mapOverlay = document.getElementById('map-overlay');

const renderer = createRenderer(canvas);
const mapUI = createMapUI();
const audio = createAudioEngine();
const { shot, seed } = getShotParams();

let state = buildFreshState(seed);
let viewportW = 1280;
let viewportH = 720;
let frameCount = 0;
let lastTs = 0;

function buildFreshState(worldSeed) {
  const world = createWorld(worldSeed);
  return {
    world,
    wind: createWindState(),
    player: createPlayer(world),
    skiff: createSkiff(world),
    mirrors: createMirrors(world),
    shards: createShards(world),
    vistas: createVistas(world),
    particles: createParticlePool(),
    quest: createQuestState(),
    camera: createCamera(world.spawnPlayer.x, world.spawnPlayer.y - 30),
    mode: 'title', // 'title' | 'playing' | 'paused' | 'victory'
    mapOpen: false,
    shardsCollected: 0,
    vistasDiscovered: 1,
    elapsedPlayTime: 0,
    time: 0,
  };
}

function announce(msg) {
  if (srStatus) srStatus.textContent = msg;
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewportW = Math.max(320, window.innerWidth);
  viewportH = Math.max(240, window.innerHeight);
  canvas.width = Math.round(viewportW * dpr);
  canvas.height = Math.round(viewportH * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function setMode(nextMode) {
  state.mode = nextMode;
  titleOverlay.classList.toggle('hidden', nextMode !== 'title');
  pauseOverlay.classList.toggle('hidden', nextMode !== 'paused');
  victoryOverlay.classList.toggle('hidden', nextMode !== 'victory');
  if (nextMode !== 'playing') input.clear();
}

function toggleMap() {
  if (state.mode === 'title') return;
  state.mapOpen = !state.mapOpen;
  mapOverlay.classList.toggle('hidden', !state.mapOpen);
  if (state.mapOpen) input.clear();
  announce(state.mapOpen ? 'Full canyon map opened' : 'Full canyon map closed');
}

function togglePause() {
  if (state.mapOpen) {
    state.mapOpen = false;
    mapOverlay.classList.add('hidden');
    return;
  }
  if (state.mode === 'playing') setMode('paused');
  else if (state.mode === 'paused') setMode('playing');
}

function restartGame() {
  state = buildFreshState(seed);
  state.camera.lockedView = null;
  state.mapOpen = false;
  mapOverlay.classList.add('hidden');
  setMode('playing');
  announce('SUNSPIRE started fresh');
}

const input = createInputController(canvas, {
  onFirstGesture: () => audio.unlock(),
  getCamera: () => state.camera,
  onInteract: () => {
    if (state.mode !== 'playing' || state.mapOpen) return;
    if (!performContextAction(state, state.camera, audio)) {
      tryToggleMount(state, audio);
    }
  },
  onBoost: () => {
    if (state.mode !== 'playing' || state.mapOpen) return;
    triggerWindBoost(state, state.camera, audio);
  },
  onToggleMap: () => toggleMap(),
  onTogglePause: () => togglePause(),
  onToggleMute: () => audio.toggleMute(),
  onConfirm: () => {
    if (state.mode === 'title') setMode('playing');
    else if (state.mode === 'paused') setMode('playing');
  },
  onWorldClick: (pt) => {
    if (state.mode !== 'playing' || state.mapOpen) return false;
    // Allow clicking directly on nearby interactable objects (pedestal, mirror, skiff, spire).
    if (Math.hypot(pt.x - state.world.chartPedestal.x, pt.y - state.world.chartPedestal.y) < 60) {
      return performContextAction(state, state.camera, audio);
    }
    for (const m of state.mirrors) {
      if (!m.aligned && Math.hypot(pt.x - m.x, pt.y - m.y) < 95) {
        return performContextAction(state, state.camera, audio);
      }
    }
    if (!state.player.onSkiff && Math.hypot(pt.x - state.skiff.x, pt.y - state.skiff.y) < 72) {
      return tryToggleMount(state, audio);
    }
    return false;
  },
});

// Wire crisp DOM buttons.
document.getElementById('btn-play')?.addEventListener('click', () => {
  audio.unlock();
  setMode('playing');
});
document.getElementById('btn-resume')?.addEventListener('click', () => setMode('playing'));
document.getElementById('btn-restart-pause')?.addEventListener('click', restartGame);
document.getElementById('btn-play-again')?.addEventListener('click', restartGame);
document.getElementById('btn-keep-exploring')?.addEventListener('click', () => setMode('playing'));
document.getElementById('btn-map')?.addEventListener('click', toggleMap);
document.getElementById('btn-close-map')?.addEventListener('click', toggleMap);
document.getElementById('btn-pause')?.addEventListener('click', togglePause);
document.getElementById('btn-mute')?.addEventListener('click', () => {
  audio.unlock();
  audio.toggleMute();
});

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Apply deterministic URL staging when requested for screenshots.
window.__shotReady = false;
if (shot) {
  applyShotStaging(shot, state);
}

function tick(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  state.time += dt;

  // Keep world subtly alive during title and map shots, simulate fully while playing.
  updateWind(state.wind, dt);
  if (state.mode === 'playing' && !state.mapOpen && !shot) {
    state.elapsedPlayTime += dt;
    stepSimulation(state, input.state, audio, dt);
  }
  updateCamera(state.camera, state.player, state.skiff, state.world, viewportW, viewportH, dt);
  audio.update(state.wind, state.mode, dt);

  renderer.render(state, viewportW, viewportH);
  mapUI.update(state, audio);

  frameCount += 1;
  if (frameCount >= 2 && !window.__shotReady) {
    window.__shotReady = true;
  }
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
