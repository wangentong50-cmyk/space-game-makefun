// Deterministic screenshot staging for ?shot=.
// Each shot poses the live game (never a fake image) at a readable, busy moment:
// start = title screen, orbit = mid-scan near Meridian, mine = actively mining,
// discovery = artifact found near Nyx with a full log. All positions derive from
// the seeded world, so the same seed always stages the same frame.
import { CFG } from './config.js';
import { formatClock } from './scan.js';
import { updateWorld } from './world.js';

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
    // Cover shot: live flight, not the title screen — the Kestrel thrusting
    // past Thalassa, scan ring out, log already lived-in. The title screen
    // stays in the game for real players; it just isn't the cover anymore.
    G.state = 'playing';
    G.elapsed = 48;
    updateWorld(world, 48);
    world.time = 48;
    const th = world.planets.find((p) => p.name === 'Thalassa');
    const py = world.planets.find((p) => p.name === 'Pyrrhos');
    py.charted = true;
    ship.x = th.x - 260;
    ship.y = th.y + 130;
    ship.vx = 42;
    ship.vy = -22;
    face(G, th.x, th.y);
    G.forceThrust = true;
    ship.fuel = 96;
    ship.ore = 3;
    ship.data = 12;
    ship.credits = 52;
    G.oreMinedTotal = 3;
    G.scanRings.push({ x: ship.x, y: ship.y, r: 180, max: CFG.scanRange, alpha: 0.8 });
    seedLog(G, [
      'Launched from Meridian Station — survey the Aurelia system',
      'Charted Pyrrhos — a lava world, rivers of molten rock',
      'Scan pulse — Thalassa in range, an ocean world',
    ]);
    G.banner = { text: 'STARFALL PROSPECTOR', sub: 'chart the Aurelia system', t: 0.4, dur: 3.2 };
    return;
  }

  G.state = 'playing';

  if (name === 'orbit') {
    const th = world.planets.find((p) => p.name === 'Thalassa');
    const py = world.planets.find((p) => p.name === 'Pyrrhos');
    py.charted = true;
    th.charted = true;
    const artAn = world.anomalies.find((a) => a.hasArtifact);
    if (artAn) artAn.scanned = true;
    // Park the ship off Thalassa — the planet the banner announces must be
    // in frame, not somewhere past the edge of the camera.
    ship.x = th.x - 240;
    ship.y = th.y + 140;
    ship.vx = -18;
    ship.vy = 12;
    face(G, th.x, th.y);
    ship.ore = 8;
    ship.data = 35;
    ship.credits = 86;
    ship.artifacts = 1;
    G.oreMinedTotal = 12;
    G.elapsed = 96;
    G.scanRings.push({ x: ship.x, y: ship.y, r: 210, max: CFG.scanRange, alpha: 0.75 });
    seedLog(G, [
      'Launched from Meridian Station — survey the Aurelia system',
      'Charted Pyrrhos — a lava world, rivers of molten rock',
      'Charted Thalassa — an ocean world, endless blue seas',
      'Mined 1 ore (12/30 for the contract)',
      `Artifact recovered at anomaly ${artAn ? artAn.id : 1} (1/3)`,
    ]);
    G.banner = { text: 'DISCOVERED: THALASSA', sub: 'an ocean world, endless blue seas', t: 0.4, dur: 3.2 };
    return;
  }

  if (name === 'mine') {
    const belt = world.belts[0];
    // Pick an ore rock that puts the sun (world 0,0) either fully in frame
    // as a backdrop or fully out of it — never a half-disc clipped at the
    // edge, as the v2 shot had. Sun screen pos when parked by rock r:
    // sx = 582 - r.x, sy = 378 - r.y (ship at r.x+58, r.y-18, camera centred
    // on the ship); the disc (r 115) is fully in frame when both are inside
    // [140, 1140] x [140, 580] with its glow fading past the edge.
    let rock = null;
    let bestScore = -Infinity;
    for (const r of belt.rocks) {
      if (r.kind !== 'ore' || r.yieldLeft <= 0) continue;
      const sx = 582 - r.x;
      const sy = 378 - r.y;
      let score = 0;
      if (sx > 140 && sx < 1140 && sy > 140 && sy < 580) score = 2;
      else if (sx < -420 || sx > 1700 || sy < -420 || sy > 1140) score = 1;
      score += 0.001 * (1 - Math.abs(r.orbit - belt.orbit) / belt.width);
      if (score > bestScore) { bestScore = score; rock = r; }
    }
    if (!rock) rock = belt.rocks.find((r) => r.kind === 'ore' && r.yieldLeft > 0);
    // Park just off the rock: close enough to mine, far enough that the
    // beam reads as a beam instead of hiding under the hull.
    ship.x = rock.x + 58;
    ship.y = rock.y - 18;
    ship.vx = 0;
    ship.vy = 0;
    face(G, rock.x, rock.y);
    ship.ore = 14;
    ship.data = 20;
    ship.credits = 64;
    G.oreMinedTotal = 14;
    G.elapsed = 150;
    G.forceMine = true;
    G.mining = rock;
    G.mineProgress = 0.55;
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
    // Park the ship close to Nyx (30% of the way from Nyx to the anomaly)
    // so the ringed planetoid reads as the discovery's subject, with the
    // anomaly still in frame ahead of the ship.
    ship.x = nyx.x + (an.x - nyx.x) * 0.3 + 20;
    ship.y = nyx.y + (an.y - nyx.y) * 0.3 - 14;
    ship.vx = 0;
    ship.vy = 0;
    face(G, an.x, an.y);
    ship.ore = 22;
    ship.data = 120;
    ship.credits = 214;
    ship.artifacts = 3;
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
      'Charted Verdania — a jungle world, green canopy from orbit',
      'Charted Nyx — a dark ringed planetoid at the edge of the system',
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
