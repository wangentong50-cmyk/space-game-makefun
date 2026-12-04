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
    G.state = 'title';
    return;
  }

  G.state = 'playing';

  if (name === 'orbit') {
    const m = world.planets.find((p) => p.name === 'Meridian');
    const th = world.planets.find((p) => p.name === 'Thalassa');
    const py = world.planets.find((p) => p.name === 'Pyrrhos');
    py.charted = true;
    th.charted = true;
    const artAn = world.anomalies.find((a) => a.hasArtifact);
    if (artAn) artAn.scanned = true;
    ship.x = m.x + 170;
    ship.y = m.y - 120;
    ship.vx = -18;
    ship.vy = 12;
    face(G, m.x, m.y);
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
    const rock = belt.rocks.find((r) => r.kind === 'ore' && r.yieldLeft > 0);
    ship.x = rock.x + 46;
    ship.y = rock.y - 14;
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
    for (let i = 0; i < 6; i++) {
      G.particles.push({
        x: rock.x + (Math.random() - 0.5) * rock.size,
        y: rock.y + (Math.random() - 0.5) * rock.size,
        vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
        life: 0.5, max: 0.5, size: 2, color: '#ffd166',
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
    ship.x = (an.x + nyx.x) / 2 + 30;
    ship.y = (an.y + nyx.y) / 2 - 20;
    ship.vx = 0;
    ship.vy = 0;
    face(G, an.x, an.y);
    ship.ore = 22;
    ship.data = 120;
    ship.credits = 214;
    ship.artifacts = 3;
    G.oreMinedTotal = 30;
    G.scanRings.push({ x: an.x, y: an.y, r: 260, max: CFG.scanRange, alpha: 0.7 });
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
