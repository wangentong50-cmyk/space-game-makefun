// Starfall Prospector — game loop and state machine.
// States: title → playing ⇄ surface (landed) ⇄ paused → gameover / victory.
// ?seed= picks the system (default 7); ?shot=start|landing|mine|discovery stages a
// deterministic screenshot pose and sets window.__shotReady when it is on screen.
import { CFG } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { createShip, updateShip } from './ship.js';
import { createInput } from './input.js';
import { createSfx } from './audio.js';
import { tryScan, updateMining, tryDock, formatClock } from './scan.js';
import { tryLandOnPlanet, updateSurfaceRover } from './landing.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

window.__errors = [];
window.__shotReady = false;
window.addEventListener('error', (e) => {
  window.__errors.push(String((e && e.message) || e));
});
window.addEventListener('unhandledrejection', (e) => {
  window.__errors.push(`rejection: ${String(e.reason)}`);
});

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot') || null;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput();
const sfx = createSfx();

function freshRun() {
  const world = createWorld(seed);
  const ship = createShip(world);
  return {
    ctx,
    world,
    ship,
    sfx,
    state: 'title',
    elapsed: 0,
    log: [],
    scanRings: [],
    particles: [],
    banner: null,
    scanCooldown: 0,
    dockCooldown: 0,
    mineProgress: 0,
    mining: null,
    oreMinedTotal: 0,
    samplesTotal: 0,
    surface: null,
    slingshot: null,
    resumeState: 'playing',
    flash: 0,
    muted: sfx.muted,
    endReason: '',
    score: 0,
    returnHintShown: false,
    forceMine: false,
    forceThrust: false,
    shot: shotName,
  };
}

let G = freshRun();
window.__game = G;
G.addLog = (text) => {
  const c = formatClock(G.elapsed);
  G.log.push({ stamp: c.text, text });
  if (G.log.length > 40) G.log.shift();
};

function resetGame() {
  const keepMuted = sfx.muted;
  G = freshRun();
  window.__game = G;
  G.muted = keepMuted;
  sfx.muted = keepMuted;
  G.addLog = (text) => {
    const c = formatClock(G.elapsed);
    G.log.push({ stamp: c.text, text });
    if (G.log.length > 40) G.log.shift();
  };
  if (shotName) stageShot(G, shotName);
}

// Stage the requested screenshot pose, if any.
if (shotName) stageShot(G, shotName);

function update(dt) {
  // The system keeps turning even on the title screen.
  G.world.time += dt;
  updateWorld(G.world, G.world.time);

  if (input.pressed('KeyM')) {
    G.muted = sfx.toggleMute();
  }

  if (G.state === 'title') {
    if (input.pressed('Enter') || input.clicked) {
      sfx.unlock();
      sfx.click();
      G.state = 'playing';
      G.addLog('Launched from Meridian Station — survey the Aurelia system');
    }
    return;
  }

  if (G.state === 'paused') {
    if (input.pressed('KeyP') || input.pressed('Enter')) {
      G.state = G.resumeState || 'playing';
      sfx.click();
    }
    return;
  }

  if (G.state === 'gameover' || G.state === 'victory') {
    if (input.pressed('Enter') || input.clicked) {
      sfx.click();
      resetGame();
    }
    return;
  }

  // --- landed on a planet surface: drive the rover, collect samples ---
  if (G.state === 'surface') {
    G.elapsed += dt;
    if (G.banner) {
      G.banner.t += dt;
      if (G.banner.t >= G.banner.dur) G.banner = null;
    }
    updateSurfaceRover(G, input, dt);
    return;
  }

  // --- playing ---
  G.elapsed += dt;
  if (G.scanCooldown > 0) G.scanCooldown -= dt;
  if (G.dockCooldown > 0) G.dockCooldown -= dt;
  if (G.flash > 0) G.flash -= dt;
  if (G.banner) {
    G.banner.t += dt;
    if (G.banner.t >= G.banner.dur) G.banner = null;
  }

  if (input.pressed('KeyP')) {
    G.resumeState = 'playing';
    G.state = 'paused';
    sfx.click();
    return;
  }
  if (input.pressed('KeyE')) tryScan(G);
  if (input.pressed('KeyQ')) tryDock(G);
  if (input.pressed('KeyL')) tryLandOnPlanet(G);
  if (G.state !== 'playing') return;

  updateShip(G.ship, input, G.world, G, dt);
  updateMining(G, input, dt);

  // Engine trail.
  if (G.ship.thrusting) {
    const bx = G.ship.x - Math.cos(G.ship.angle) * 52;
    const by = G.ship.y - Math.sin(G.ship.angle) * 52;
    G.particles.push({
      x: bx, y: by,
      vx: -Math.cos(G.ship.angle) * 40 + (Math.random() - 0.5) * 20,
      vy: -Math.sin(G.ship.angle) * 40 + (Math.random() - 0.5) * 20,
      life: 0.55, max: 0.55, size: 4,
      color: Math.random() < 0.5 ? '#ffb347' : '#ff7a1a',
    });
  }
  if (G.particles.length > 320) G.particles.splice(0, G.particles.length - 320);

  // Particles and scan rings.
  for (const pt of G.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  G.particles = G.particles.filter((pt) => pt.life > 0);
  for (const ring of G.scanRings) {
    ring.r += 220 * dt;
    ring.alpha -= 0.35 * dt;
  }
  G.scanRings = G.scanRings.filter((r) => r.alpha > 0 && r.r < r.max + 40);
}

let last = performance.now();
let readyTimerSet = false;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  draw(G);
  input.endFrame();
  if (!readyTimerSet) {
    readyTimerSet = true;
    // Let one staged frame (and the banner / ring) settle, then signal ready.
    setTimeout(() => { window.__shotReady = true; }, 450);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
