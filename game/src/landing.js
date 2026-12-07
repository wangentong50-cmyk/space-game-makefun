// Scan-then-land: chart a planet from orbit, fly close, and press L to put
// the Kestrel down on its surface. On the ground you drive the rover with
// A/D, collect glowing sample sites with SPACE, read your field notes, and
// press L again to lift off. Samples are worth data now and credits at the
// station — landing is how a charted world pays for the trip out to it.
import { CFG, COLORS } from './config.js';

// What each kind of world gives up when you land on it, and the field note
// the pilot writes about it. One entry per planet kind in config.js.
const SURFACE_KINDS = {
  lava: {
    sample: 'obsidian shard', sky: ['#1c0705', '#571b0a'], ground: '#4a1c0d',
    groundDark: '#2c0f06', accent: '#ffb347', hill: '#38130a',
    note: ['Rivers of rock, still moving.', 'The hull ticks as it cools.', 'Sample the black glass.'],
  },
  ocean: {
    sample: 'coral core', sky: ['#06283d', '#1a6a8a'], ground: '#c9b083',
    groundDark: '#8a744e', accent: '#ff9db0', hill: '#0d4a63',
    note: ['Salt wind, endless blue.', 'Something sang under the hull.', 'Coral grows toward the light.'],
  },
  desert: {
    sample: 'ruin shard', sky: ['#2e1a08', '#a86a2e'], ground: '#d9a066',
    groundDark: '#9c6c38', accent: '#ffd166', hill: '#7d4f22',
    note: ['Ruins older than the station.', 'Wind writes, sand erases.', 'Take a shard, leave a flag.'],
  },
  ice: {
    sample: 'methane crystal', sky: ['#0a1e38', '#3d7ea6'], ground: '#dff2ff',
    groundDark: '#9fc6dd', accent: '#7fd4ff', hill: '#5d93b5',
    note: ['Frozen plains, aurora overhead.', 'The rover crunches, then sings.', 'Crystals hum at -40 degrees.'],
  },
  jungle: {
    sample: 'seed pod', sky: ['#06281c', '#1e7a52'], ground: '#2e6b34',
    groundDark: '#173d1e', accent: '#8fe388', hill: '#0f4028',
    note: ['Canopy to the horizon.', 'Rain smells of copper.', 'Seed pods glow after dark.'],
  },
  dark: {
    sample: 'void crystal', sky: ['#0d0a1e', '#332a55'], ground: '#4a4066',
    groundDark: '#241d38', accent: '#c8b8ff', hill: '#1c1630',
    note: ['The ring arcs over everything.', 'Quiet enough to hear blood.', 'Crystals drink the light.'],
  },
};

// Sample sites sit at fixed offsets from the lander, so every planet has
// four to find and the rover drive between them is the surface game.
const SAMPLE_OFFSETS = [-450, -215, 185, 430];
const LANDER_X = -340; // surface x of the landed Kestrel (screen centre is 0)

export function surfaceKindOf(planet) {
  return SURFACE_KINDS[planet.kind] || SURFACE_KINDS.desert;
}

// The nearest charted planet close enough to land on, or null. Uncharted
// worlds refuse: scan first, land second — that order is the mechanic.
export function nearestLandablePlanet(G) {
  let best = null;
  let bestD = Infinity;
  for (const p of G.world.planets) {
    if (!p.charted) continue;
    const d = Math.hypot(G.ship.x - p.x, G.ship.y - p.y);
    if (d < p.size + CFG.landRange && d < bestD) { best = p; bestD = d; }
  }
  return best;
}

// HUD prompt for the landing key, including the scan-first refusal.
export function landingPrompt(G) {
  const landable = nearestLandablePlanet(G);
  if (landable) return `[L] LAND ON ${landable.name.toUpperCase()}`;
  for (const p of G.world.planets) {
    if (p.charted) continue;
    const d = Math.hypot(G.ship.x - p.x, G.ship.y - p.y);
    if (d < p.size + CFG.landRange) return `[E] SCAN ${p.name.toUpperCase()} BEFORE LANDING`;
  }
  return null;
}

export function tryLandOnPlanet(G) {
  const planet = nearestLandablePlanet(G);
  if (!planet) {
    const prompt = landingPrompt(G);
    if (prompt) {
      G.banner = { text: 'SCAN BEFORE LANDING', sub: 'Chart the world from orbit (E), then press L to land', t: 0, dur: 2.6 };
      G.sfx.alarm();
    }
    return false;
  }
  const kind = surfaceKindOf(planet);
  G.surface = {
    planet,
    roverX: -140,
    roverVX: 0,
    roverY: 0,
    roverVY: 0,
    facing: 1,
    wheelSpin: 0,
    dust: [],
    note: null,
    samples: SAMPLE_OFFSETS.map((x, i) => ({
      x, index: i, taken: (planet.samplesTaken || []).includes(i),
    })),
  };
  G.state = 'surface';
  G.ship.thrusting = false;
  G.sfx.thrust(false);
  G.sfx.dock();
  if (!planet.landed) {
    planet.landed = true;
    G.ship.data += 6;
    G.addLog(`Landed on ${planet.name} — first touchdown, +6 data`);
  } else {
    G.addLog(`Landed on ${planet.name} again — ${kind.sample} sites await`);
  }
  G.banner = {
    text: `LANDED ON ${planet.name.toUpperCase()}`,
    sub: `Drive A/D · collect ${kind.sample} samples with SPACE · L to lift off`,
    t: 0, dur: 3.4,
  };
  return true;
}

export function leavePlanetSurface(G) {
  const planet = G.surface.planet;
  // Re-enter orbit just off the planet's current position, moving
  // tangentially so gravity does not immediately drag the ship back in.
  const a = Math.atan2(G.ship.y - planet.y, G.ship.x - planet.x);
  G.ship.x = planet.x + Math.cos(a) * (planet.size + 150);
  G.ship.y = planet.y + Math.sin(a) * (planet.size + 150);
  G.ship.vx = -Math.sin(a) * 70;
  G.ship.vy = Math.cos(a) * 70;
  G.ship.angle = Math.atan2(G.ship.vy, G.ship.vx);
  G.surface = null;
  G.state = 'playing';
  G.addLog(`Lift-off from ${planet.name} — back in orbit`);
  G.banner = { text: `LIFT-OFF — ${planet.name.toUpperCase()}`, sub: 'Samples bank at Meridian Station (18 cr each)', t: 0, dur: 2.8 };
  G.sfx.chime();
}

// Collect the nearest untaken sample site if the rover is beside it.
export function collectSurfaceSample(G) {
  const surface = G.surface;
  const planet = surface.planet;
  const kind = surfaceKindOf(planet);
  let best = null;
  let bestD = Infinity;
  for (const s of surface.samples) {
    if (s.taken) continue;
    const d = Math.abs(s.x - surface.roverX);
    if (d < 78 && d < bestD) { best = s; bestD = d; }
  }
  if (!best) return false;
  best.taken = true;
  planet.samplesTaken = planet.samplesTaken || [];
  planet.samplesTaken.push(best.index);
  G.ship.samples += 1;
  G.samplesTotal += 1;
  G.ship.data += CFG.sampleData;
  const found = planet.samplesTaken.length;
  G.addLog(`Sample: ${kind.sample} from ${planet.name} (${found}/4, +${CFG.sampleData} data)`);
  surface.note = { text: `${kind.sample.toUpperCase()} COLLECTED +${CFG.sampleData} DATA`, t: 2.6 };
  G.sfx.clink();
  if (found >= 4) {
    G.ship.credits += 20;
    G.addLog(`${planet.name} fully sampled — survey bonus +20 cr`);
    G.banner = { text: `${planet.name.toUpperCase()} FULLY SAMPLED`, sub: 'All 4 sample sites collected · survey bonus +20 cr', t: 0, dur: 3.2 };
  }
  return true;
}

export function updateSurfaceRover(G, input, dt) {
  const surface = G.surface;
  if (!surface) return;
  if (surface.note) surface.note.t -= dt;
  if (input.pressed('KeyL') || input.pressed('Enter')) {
    leavePlanetSurface(G);
    return;
  }
  if (input.pressed('KeyP')) {
    G.resumeState = 'surface';
    G.state = 'paused';
    G.sfx.click();
    return;
  }
  const drive = (input.right() ? 1 : 0) - (input.left() ? 1 : 0);
  surface.roverVX += drive * 680 * dt;
  surface.roverVX *= Math.exp(-3.4 * dt);
  surface.roverX += surface.roverVX * dt;
  surface.roverX = Math.max(-560, Math.min(560, surface.roverX));
  if (drive !== 0) surface.facing = drive;
  surface.wheelSpin += (surface.roverVX * dt) / 13;
  // A little hop on W/Up so the rover can clear the scenery in spirit.
  if (input.thrust() && surface.roverY === 0) surface.roverVY = -215;
  if (surface.roverY < 0 || surface.roverVY !== 0) {
    surface.roverVY += 620 * dt;
    surface.roverY += surface.roverVY * dt;
    if (surface.roverY >= 0) { surface.roverY = 0; surface.roverVY = 0; }
  }
  if (Math.abs(surface.roverVX) > 60 && Math.random() < dt * 14) {
    surface.dust.push({
      x: surface.roverX - surface.facing * 34, y: surface.roverY,
      vx: -surface.roverVX * 0.25, life: 0.7,
    });
  }
  for (const d of surface.dust) { d.life -= dt; d.x += d.vx * dt; }
  surface.dust = surface.dust.filter((d) => d.life > 0);
  if (input.pressed('Space') || input.pressed('KeyF')) collectSurfaceSample(G);
}

// Rolling ground line, a pure function of x so rover, lander and samples
// all sit on the same terrain.
export function surfaceGroundY(x) {
  return 566 + Math.sin(x * 0.006) * 16 + Math.sin(x * 0.017 + 2) * 7;
}

function hash(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.hudPanel;
  ctx.strokeStyle = COLORS.hudBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillText(`${label} ${value}`, x + 7, y + h / 2 + 1.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${label} ${value}`, x + 6, y + h / 2 + 0.5);
}

// The whole surface frame: sky, terrain, the landed Kestrel, the rover,
// sample sites, field notes and the same HUD language as orbit.
export function drawPlanetSurface(ctx, G, W, H) {
  const surface = G.surface;
  const planet = surface.planet;
  const kind = surfaceKindOf(planet);
  const ship = G.ship;
  const sx = (x) => W / 2 + x;

  // Sky and stars.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, kind.sky[0]);
  sky.addColorStop(0.72, kind.sky[1]);
  sky.addColorStop(1, kind.groundDark);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.25 + hash(i) * 0.6;
    ctx.fillRect(hash(i + 200) * W, hash(i + 400) * 330, 2, 2);
  }
  ctx.globalAlpha = 1;
  // Sun disc and, on the ringed world, the ring arcing across the sky.
  const sun = ctx.createRadialGradient(1050, 150, 6, 1050, 150, 90);
  sun.addColorStop(0, 'rgba(255,240,200,0.95)');
  sun.addColorStop(0.35, 'rgba(255,190,90,0.55)');
  sun.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(950, 50, 200, 200);
  ctx.fillStyle = '#ffeec2';
  ctx.beginPath();
  ctx.arc(1050, 150, 26, 0, Math.PI * 2);
  ctx.fill();
  if (planet.ringed) {
    ctx.strokeStyle = 'rgba(200,190,240,0.5)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.ellipse(640, 620, 900, 300, -0.18, Math.PI * 1.08, Math.PI * 1.72);
    ctx.stroke();
  }
  if (planet.kind === 'ice') {
    // Aurora bands over the frozen plains.
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = `rgba(110,255,190,${0.20 - i * 0.05})`;
      ctx.lineWidth = 16 - i * 4;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) {
        const y = 120 + i * 34 + Math.sin(x * 0.006 + i * 2 + G.world.time * 0.3) * 26;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // Distant hills, then the ground the rover drives on.
  ctx.fillStyle = kind.hill;
  ctx.beginPath();
  ctx.moveTo(0, 560);
  for (let x = -640; x <= 640; x += 40) {
    ctx.lineTo(sx(x), 500 + Math.sin(x * 0.008 + 1) * 42 + Math.sin(x * 0.021) * 16);
  }
  ctx.lineTo(W, 560);
  ctx.closePath();
  ctx.fill();
  drawSurfaceScenery(ctx, G, W, kind);
  const ground = ctx.createLinearGradient(0, 520, 0, H);
  ground.addColorStop(0, kind.ground);
  ground.addColorStop(1, kind.groundDark);
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = -640; x <= 640; x += 20) ctx.lineTo(sx(x), surfaceGroundY(x));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = kind.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = -640; x <= 640; x += 20) {
    const y = surfaceGroundY(x);
    if (x === -640) ctx.moveTo(sx(x), y); else ctx.lineTo(sx(x), y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Ground texture: speckles and tufts that read at thumbnail size.
  for (let i = 0; i < 70; i++) {
    const x = -620 + hash(i + 700) * 1240;
    const y = surfaceGroundY(x) + 10 + hash(i + 900) * 110;
    ctx.fillStyle = i % 3 ? kind.groundDark : kind.accent;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(sx(x), y, 5, 3);
  }
  ctx.globalAlpha = 1;

  drawSampleSites(ctx, G, kind, sx);
  drawLandedKestrel(ctx, G, kind, sx(LANDER_X), surfaceGroundY(LANDER_X));
  drawSurfaceRover(ctx, G, kind, sx(surface.roverX),
    surfaceGroundY(surface.roverX) + surface.roverY);

  // Dust kicked up by the wheels.
  ctx.fillStyle = kind.accent;
  for (const d of surface.dust) {
    ctx.globalAlpha = Math.max(0, d.life) * 0.6;
    ctx.beginPath();
    ctx.arc(sx(d.x), surfaceGroundY(d.x) - 4 + d.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawSurfaceHud(ctx, G, W, H, kind);
}

// Kind-specific scenery silhouettes behind the ground line: ruins, trees,
// lava cracks, ice spires, coral, void crystals.
function drawSurfaceScenery(ctx, G, W, kind) {
  const planet = G.surface.planet;
  ctx.fillStyle = kind.hill;
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 145 + hash(i + 31) * 50;
    const base = 566 + Math.sin((x - 640) * 0.006) * 16;
    const h = 60 + hash(i + 77) * 90;
    if (planet.kind === 'jungle') {
      ctx.fillRect(x - 5, base - h * 0.55, 10, h * 0.55);
      ctx.beginPath();
      ctx.arc(x, base - h * 0.72, 34 + hash(i) * 18, 0, Math.PI * 2);
      ctx.arc(x - 30, base - h * 0.55, 24, 0, Math.PI * 2);
      ctx.arc(x + 30, base - h * 0.55, 24, 0, Math.PI * 2);
      ctx.fill();
    } else if (planet.kind === 'desert') {
      ctx.fillRect(x - 13, base - h, 26, h);
      ctx.fillRect(x - 20, base - h - 12, 40, 14);
    } else if (planet.kind === 'lava' || planet.kind === 'dark' || planet.kind === 'ice') {
      ctx.beginPath();
      ctx.moveTo(x - 26, base);
      ctx.lineTo(x, base - h);
      ctx.lineTo(x + 26, base);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, base - 14, 26 + hash(i) * 14, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(x - 4, base - 62 - hash(i) * 30, 8, 62);
    }
  }
  if (planet.kind === 'lava') {
    ctx.strokeStyle = '#ff8a2a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 640);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 640 + Math.sin(x * 0.02) * 12);
    ctx.stroke();
  }
  if (planet.kind === 'ocean') {
    ctx.fillStyle = 'rgba(40,160,210,0.75)';
    ctx.fillRect(0, 612, W, 108);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(140 + i * 300, 640 + i * 14, 46, 0.2, 2.6);
      ctx.stroke();
    }
  }
}

function drawSampleSites(ctx, G, kind, sx) {
  const surface = G.surface;
  ctx.textAlign = 'center';
  for (const s of surface.samples) {
    const x = sx(s.x);
    const y = surfaceGroundY(s.x);
    if (s.taken) {
      // A planted flag marks a collected site.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 44);
      ctx.stroke();
      ctx.fillStyle = '#7dff9e';
      ctx.beginPath();
      ctx.moveTo(x, y - 44);
      ctx.lineTo(x + 24, y - 36);
      ctx.lineTo(x, y - 28);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 12px "Courier New", monospace';
      ctx.fillText('✓ SAMPLE', x, y - 54);
      continue;
    }
    const pulse = 0.65 + 0.35 * Math.sin(G.world.time * 3.4 + s.index * 1.7);
    const glow = ctx.createRadialGradient(x, y - 22, 2, x, y - 22, 52);
    glow.addColorStop(0, kind.accent);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.45 * pulse;
    ctx.fillStyle = glow;
    ctx.fillRect(x - 52, y - 74, 104, 104);
    ctx.globalAlpha = 1;
    // Crystal cluster: three shards, the middle one tallest.
    ctx.fillStyle = kind.accent;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    for (const [dx, h, w] of [[-15, 30, 11], [0, 48, 14], [15, 34, 11]]) {
      ctx.beginPath();
      ctx.moveTo(x + dx - w / 2, y);
      ctx.lineTo(x + dx, y - h);
      ctx.lineTo(x + dx + w / 2, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    const near = Math.abs(s.x - surface.roverX) < 78;
    ctx.font = 'bold 13px "Courier New", monospace';
    const label = near ? `[SPACE] COLLECT ${kind.sample.toUpperCase()}` : 'SAMPLE';
    const w = ctx.measureText(label).width + 16;
    const labelY = near ? y - 142 : y - 92;
    ctx.fillStyle = 'rgba(8,18,34,0.88)';
    ctx.strokeStyle = near ? '#7dff9e' : kind.accent;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, labelY, w, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = near ? '#7dff9e' : '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, labelY + 12);
  }
}

// The Kestrel at rest: big hull, cockpit, fins, legs and a blinking beacon,
// so the surface shot has the same hero ship as the cover.
function drawLandedKestrel(ctx, G, kind, x, groundY) {
  ctx.save();
  ctx.translate(x, groundY);
  // Landing legs and pads.
  ctx.strokeStyle = '#9fc6e8';
  ctx.lineWidth = 6;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 26, -46);
    ctx.lineTo(dir * 58, -4);
    ctx.stroke();
    ctx.fillStyle = '#dfe9f5';
    ctx.fillRect(dir * 58 - 20, -7, 40, 7);
  }
  // Fins.
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = '#8a6a1e';
  ctx.lineWidth = 2;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 24, -118);
    ctx.lineTo(dir * 72, -52);
    ctx.lineTo(dir * 24, -52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Hull: tall teardrop with a lit cockpit and the ship's name.
  const hull = ctx.createLinearGradient(-34, 0, 34, 0);
  hull.addColorStop(0, '#8fb8d8');
  hull.addColorStop(0.45, '#f2f7fc');
  hull.addColorStop(1, '#6d93b5');
  ctx.fillStyle = hull;
  ctx.strokeStyle = '#33506e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -196);
  ctx.quadraticCurveTo(36, -140, 32, -58);
  ctx.lineTo(24, -34);
  ctx.lineTo(-24, -34);
  ctx.lineTo(-32, -58);
  ctx.quadraticCurveTo(-36, -140, 0, -196);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#123a56';
  ctx.beginPath();
  ctx.ellipse(0, -142, 15, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath();
  ctx.ellipse(-4, -150, 7, 12, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-32, -84, 64, 10);
  ctx.fillStyle = '#16324a';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('KESTREL', 0, -96);
  // Beacon and ladder.
  if (Math.floor(G.world.time * 2) % 2 === 0) {
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(0, -202, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#dfe9f5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(38, -70);
  ctx.lineTo(52, -6);
  ctx.moveTo(46, -70);
  ctx.lineTo(60, -6);
  ctx.stroke();
  ctx.restore();
}

function drawSurfaceRover(ctx, G, kind, x, groundY) {
  const surface = G.surface;
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(surface.facing, 1);
  // Wheels with spokes so the spin reads.
  for (const wx of [-34, 0, 34]) {
    ctx.fillStyle = '#1c2733';
    ctx.strokeStyle = '#dfe9f5';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(wx, -14, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = kind.accent;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a = surface.wheelSpin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(wx, -14);
      ctx.lineTo(wx + Math.cos(a) * 12, -14 + Math.sin(a) * 12);
      ctx.stroke();
    }
  }
  // Chassis, sample box, mast camera and sampling arm.
  ctx.fillStyle = '#e8f1f8';
  ctx.strokeStyle = '#33506e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-48, -52, 96, 30, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-48, -44, 46, 16);
  ctx.fillStyle = '#16324a';
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SAMPLES', -25, -32);
  ctx.strokeStyle = '#dfe9f5';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(24, -52);
  ctx.lineTo(24, -92);
  ctx.stroke();
  ctx.fillStyle = '#123a56';
  ctx.beginPath();
  ctx.roundRect(8, -106, 34, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath();
  ctx.arc(34, -97, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(44, -38);
  ctx.lineTo(66, -18);
  ctx.lineTo(76, -30);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ROVER', x, groundY + 24);
}

function drawSurfaceHud(ctx, G, W, H, kind) {
  const ship = G.ship;
  const surface = G.surface;
  const planet = surface.planet;
  panel(ctx, 12, 10, 300, 64);
  bar(ctx, 22, 20, 280, 16, ship.fuel / CFG.fuelMax, ship.fuel < 25 ? COLORS.bad : '#ffb347', 'FUEL', `${Math.round(ship.fuel)}`);
  bar(ctx, 22, 44, 280, 16, ship.hull / CFG.hullMax, ship.hull < 30 ? COLORS.bad : '#7dff9e', 'HULL', `${Math.round(ship.hull)}`);

  panel(ctx, W / 2 - 210, 10, 420, 64);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillText('ORE', W / 2 - 150, 24);
  ctx.fillText('DATA', W / 2 - 50, 24);
  ctx.fillText('CREDITS', W / 2 + 60, 24);
  ctx.fillText('SAMPLES', W / 2 + 160, 24);
  ctx.font = 'bold 26px "Courier New", monospace';
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText(String(ship.ore), W / 2 - 150, 52);
  ctx.fillText(String(ship.data), W / 2 - 50, 52);
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(`${ship.credits} cr`, W / 2 + 60, 52);
  ctx.fillStyle = kind.accent;
  ctx.fillText(String(ship.samples), W / 2 + 160, 52);

  const found = (planet.samplesTaken || []).length;
  panel(ctx, W - 262, 10, 250, 84);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText(`${planet.name.toUpperCase()} SURFACE`, W - 250, 30);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText(`Sample sites  ${found}/4`, W - 250, 54);
  ctx.fillText(`${kind.sample} · +${CFG.sampleData} data each`, W - 250, 74);

  // Field notes: what this world is like, in the pilot's own words.
  panel(ctx, W - 330, 224, 318, 104);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillText(`— FIELD NOTES · ${planet.name.toUpperCase()} —`, W - 314, 246);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '13px "Courier New", monospace';
  kind.note.forEach((line, i) => ctx.fillText(line, W - 314, 272 + i * 20));

  panel(ctx, 12, H - 152, 430, 140);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillText('— DISCOVERY LOG —', 24, H - 134);
  ctx.font = '12px "Courier New", monospace';
  const entries = G.log.slice(-5);
  entries.forEach((e, i) => {
    ctx.fillStyle = i === entries.length - 1 ? '#ffffff' : COLORS.hudDim;
    ctx.fillText(`${e.stamp}  ${e.text}`, 24, H - 112 + i * 20);
  });

  if (surface.note && surface.note.t > 0) {
    ctx.font = 'bold 16px "Courier New", monospace';
    const w = ctx.measureText(surface.note.text).width + 26;
    ctx.fillStyle = 'rgba(6,26,16,0.92)';
    ctx.strokeStyle = '#7dff9e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(W / 2 - w / 2, 238, w, 32, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7dff9e';
    ctx.textAlign = 'center';
    ctx.fillText(surface.note.text, W / 2, 255);
  }

  if (G.banner) {
    const a = G.banner.t < 0.3 ? G.banner.t / 0.3 : G.banner.t > G.banner.dur - 0.5 ? Math.max(0, (G.banner.dur - G.banner.t) / 0.5) : 1;
    ctx.globalAlpha = a;
    panel(ctx, W / 2 - 300, 92, 600, 58);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 22px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(G.banner.text, W / 2, 112);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '14px "Courier New", monospace';
    ctx.fillText(G.banner.sub, W / 2, 136);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('[A/D] DRIVE ROVER   ·   [SPACE] COLLECT SAMPLE   ·   [L] LIFT OFF   ·   [P] PAUSE', W / 2, H - 16);
  if (G.muted) {
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = '12px "Courier New", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED (M)', W - 14, H - 36);
  }
}
