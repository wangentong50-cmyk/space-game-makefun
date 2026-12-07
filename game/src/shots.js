// Deterministic screenshot staging for ?shot=.
// Each shot poses the live game (never a fake image) at a readable, busy moment:
// start = the big Kestrel slingshotting past Meridian Station toward Verdania,
// landing = rover sampling on Verdania's surface, mine = actively mining,
// discovery = artifact found near Nyx with a full log. All positions derive from
// the seeded world, so the same seed always stages the same frame.
import { CFG } from './config.js';
import { formatClock } from './scan.js';
import { updateWorld } from './world.js';
import { tryLandOnPlanet, collectSurfaceSample } from './landing.js';

function seedLog(G, texts) {
  // Spread the entries over the last few Sols so the log looks lived-in.
  const base = G.elapsed;
  texts.forEach((text, i) => {
    const t = Math.max(0, base - (texts.length - 1 - i) * 14);
    const c = formatClock(t);
    G.log.push({ stamp: c.text, text });
  });
}

function face(G, tx, ty) {
  G.ship.angle = Math.atan2(ty - G.ship.y, tx - G.ship.x);
}

export function stageShot(G, name) {
  const ship = G.ship;
  const world = G.world;

  if (name === 'start') {
    // Cover shot: at t=280 Verdania, Meridian, Meridian Station, an artifact
    // anomaly and both belts' rocks share one frame. The Kestrel skims
    // Meridian tangentially at speed, so the real gravity code fires the
    // slingshot boost (label, arc and log line) as the frame settles, with
    // the dashed route on to uncharted Verdania and [L] LAND in the prompts.
    G.state = 'playing';
    G.elapsed = 280;
    updateWorld(world, 280);
    world.time = 280;
    const meridian = world.planets.find((p) => p.name === 'Meridian');
    for (const n of ['Pyrrhos', 'Thalassa', 'Meridian']) {
      world.planets.find((p) => p.name === n).charted = true;
    }
    meridian.landed = true;
    meridian.samplesTaken = [0, 2];
    ship.x = meridian.x - 150;
    ship.y = meridian.y + 118;
    // Tangential to Meridian at 108 u/s: a skim, not a dive.
    ship.vx = -66;
    ship.vy = -85;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    G.forceThrust = true;
    ship.fuel = 82;
    ship.ore = 18;
    ship.data = 86;
    ship.credits = 132;
    ship.artifacts = 1;
    ship.samples = 2;
    G.samplesTotal = 3;
    G.oreMinedTotal = 18;
    G.scanRings.push({ x: ship.x, y: ship.y, r: 165, max: CFG.scanRange, alpha: 0.75 });
    seedLog(G, [
      'Charted Thalassa — an ocean world, endless blue seas',
      'Landed on Meridian — first touchdown, +6 data',
      'Sample: ruin shard from Meridian (2/4, +8 data)',
      'Scan pulse — Verdania in range, a jungle world',
    ]);
    G.banner = { text: 'STARFALL PROSPECTOR', sub: 'scan · slingshot · land · sample the Aurelia system', t: 0.4, dur: 3.2 };
    return;
  }

  G.state = 'playing';

  if (name === 'landing') {
    // Surface shot, staged through the real mechanic: chart Verdania, park
    // in landing range, press the same code path L uses, collect the sample
    // beside the rover's start, then drive the rover up to the next site so
    // the frame shows lander, rover, a planted flag, glowing samples,
    // field notes and the collect prompt all at once.
    G.elapsed = 196;
    updateWorld(world, 196);
    world.time = 196;
    const verdania = world.planets.find((p) => p.name === 'Verdania');
    for (const n of ['Pyrrhos', 'Thalassa', 'Verdania']) {
      world.planets.find((p) => p.name === n).charted = true;
    }
    ship.x = verdania.x - 150;
    ship.y = verdania.y + 90;
    ship.vx = 0;
    ship.vy = 0;
    ship.fuel = 74;
    ship.ore = 16;
    ship.data = 66;
    ship.credits = 118;
    ship.artifacts = 1;
    G.oreMinedTotal = 16;
    seedLog(G, [
      'Charted Verdania — a jungle world, green canopy from orbit',
      'Slingshot around Meridian — +38 u/s, no fuel burned',
      'Mined 1 ore (16/30 for the contract)',
    ]);
    tryLandOnPlanet(G);
    collectSurfaceSample(G);
    G.surface.roverX = 118;
    G.surface.facing = 1;
    if (G.banner) G.banner.t = 0.4;
    return;
  }

  if (name === 'mine') {
    const belt = world.belts[0];
    // Pick an ore rock that puts the sun (world 0,0) either fully in frame
    // as a backdrop or fully out of it — never a half-disc clipped at the
    // edge, as the v2 shot had. Sun screen pos when parked by rock r:
    // sx = 540 - r.x, sy = 388 - r.y (ship at r.x+100, r.y-28, camera
    // centred on the ship, far enough out that the big hull and the mining
    // beam both read); the disc (r 115) is fully in frame when both are
    // inside [140, 1140] x [140, 580] with its glow fading past the edge.
    let rock = null;
    let bestScore = -Infinity;
    for (const r of belt.rocks) {
      if (r.kind !== 'ore' || r.yieldLeft <= 0) continue;
      // The staged rock must be the nearest rock to the parked ship, or
      // updateMining will retarget the beam onto a closer ice rock.
      const px = r.x + 100;
      const py = r.y - 28;
      let nearestOther = Infinity;
      for (const belt2 of world.belts) {
        for (const other of belt2.rocks) {
          if (other === r || other.yieldLeft <= 0) continue;
          nearestOther = Math.min(nearestOther, Math.hypot(other.x - px, other.y - py));
        }
      }
      if (nearestOther < 118) continue;
      const sx = 540 - r.x;
      const sy = 388 - r.y;
      let score = 0;
      if (sx > 140 && sx < 1140 && sy > 140 && sy < 580) score = 2;
      else if (sx < -420 || sx > 1700 || sy < -420 || sy > 1140) score = 1;
      score += 0.001 * (1 - Math.abs(r.orbit - belt.orbit) / belt.width);
      if (score > bestScore) { bestScore = score; rock = r; }
    }
    if (!rock) rock = belt.rocks.find((r) => r.kind === 'ore' && r.yieldLeft > 0);
    // Park just off the rock: close enough to mine, far enough that the
    // beam reads as a beam instead of hiding under the hull.
    ship.x = rock.x + 100;
    ship.y = rock.y - 28;
    ship.vx = 0;
    ship.vy = 0;
    face(G, rock.x, rock.y);
    for (const n of ['Pyrrhos', 'Thalassa']) {
      world.planets.find((p) => p.name === n).charted = true;
    }
    ship.ore = 14;
    ship.data = 44;
    ship.credits = 64;
    ship.artifacts = 1;
    ship.samples = 1;
    G.samplesTotal = 1;
    G.oreMinedTotal = 14;
    G.elapsed = 150;
    G.forceMine = true;
    G.mining = rock;
    G.mineProgress = 0.25;
    // More, longer-lived particles, sprayed around the rock so the mining
    // spray is still visible when the frame is captured ~1.2 s after staging.
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = rock.size * (0.6 + Math.random() * 1.6);
      G.particles.push({
        x: rock.x + Math.cos(a) * d,
        y: rock.y + Math.sin(a) * d,
        vx: Math.cos(a) * 45, vy: Math.sin(a) * 45,
        life: 2.0, max: 2.0, size: 4, color: '#ffd166',
      });
    }
    seedLog(G, [
      'Charted Pyrrhos — a lava world, rivers of molten rock',
      'Charted Thalassa — an ocean world, endless blue seas',
      'Entered the Inner Belt — ore asteroids ahead',
      'Mined 1 ore (13/30 for the contract)',
      'Mined 1 ore (14/30 for the contract)',
    ]);
    G.banner = { text: 'MINING ORE ASTEROID', sub: 'Hold SPACE — ore refines to credits at Meridian Station', t: 0.4, dur: 3.0 };
    return;
  }

  if (name === 'discovery') {
    // Fast-forward the system to Sol 3 (t=152s): at that moment artifact
    // anomaly 5 swings within ~255px of Nyx, so both fit in one frame.
    G.elapsed = 152;
    updateWorld(world, 152);
    world.time = 152;
    const nyx = world.planets.find((p) => p.name === 'Nyx');
    nyx.charted = true;
    for (const p of world.planets) p.charted = true;
    // Use the artifact anomaly nearest Nyx, and park the ship between the
    // two so both the ringed planetoid and the anomaly are in frame.
    let an = null;
    let bestD = Infinity;
    for (const a of world.anomalies) {
      if (!a.hasArtifact || a.scanned) continue;
      const d = Math.hypot(a.x - nyx.x, a.y - nyx.y);
      if (d < bestD) { an = a; bestD = d; }
    }
    an.scanned = true;
    // Park the ship off Nyx (48% of the way to the anomaly, clear of the
    // ring) moving tangentially at skim speed, so Nyx's gravity fires the
    // slingshot as the frame settles and the big hull has room to read.
    ship.x = nyx.x + (an.x - nyx.x) * 0.48 + 20;
    ship.y = nyx.y + (an.y - nyx.y) * 0.48 - 14;
    const rx = ship.x - nyx.x;
    const ry = ship.y - nyx.y;
    const rd = Math.hypot(rx, ry) || 1;
    ship.vx = (-ry / rd) * 96;
    ship.vy = (rx / rd) * 96;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    ship.ore = 22;
    ship.data = 120;
    ship.credits = 214;
    ship.artifacts = 3;
    ship.samples = 2;
    G.samplesTotal = 6;
    G.oreMinedTotal = 30;
    G.scanRings.push({ x: an.x, y: an.y, r: 260, max: CFG.scanRange, alpha: 0.7 });
    // Artifact burst: gold and magenta sparks flying out of the anomaly so
    // the recovery reads as a moment, not a parked ship. Life 2.2s so the
    // spray is still bright when the frame is captured ~1.2s after staging.
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 10 + Math.random() * 90;
      G.particles.push({
        x: an.x + Math.cos(a) * d,
        y: an.y + Math.sin(a) * d,
        vx: Math.cos(a) * 70, vy: Math.sin(a) * 70,
        life: 2.2, max: 2.2, size: 3, color: i % 2 ? '#ff9dff' : '#ffd166',
      });
    }
    const otherArtifacts = world.anomalies.filter((a) => a.hasArtifact && a !== an);
    const firstFound = otherArtifacts[0] ? otherArtifacts[0].id : 1;
    const emptyAn = world.anomalies.find((a) => !a.hasArtifact);
    seedLog(G, [
      'Sample: seed pod from Verdania (3/4, +8 data)',
      'Charted Nyx — dark ringed planetoid',
      `Artifact recovered at anomaly ${firstFound} (2/3)`,
      'Mined 1 ore (30/30 for the contract)',
      `Anomaly ${emptyAn ? emptyAn.id : 4} scanned — empty echo, +5 data`,
      `Artifact recovered at anomaly ${an.id} (3/3)`,
    ]);
    G.banner = { text: 'RARE ARTIFACT RECOVERED', sub: `Anomaly ${an.id} — the archive will want this (3/3)`, t: 0.4, dur: 3.6 };
    return;
  }

  // Unknown shot name: fall back to the title screen.
  G.state = 'title';
}
