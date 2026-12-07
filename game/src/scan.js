// Scanning, mining, docking and the discovery log.
// E scans, hold Space near a rock to mine, Q docks at Meridian Station.
import { CFG } from './config.js';
import { allAsteroids } from './world.js';

export function formatClock(elapsed) {
  const sol = Math.floor(elapsed / CFG.solSeconds) + 1;
  const within = elapsed % CFG.solSeconds;
  const hh = Math.floor(within / 2.5); // 24h per Sol
  const mm = Math.floor(((within % 2.5) / 2.5) * 60);
  return { sol, text: `Sol ${sol} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` };
}

export function tryScan(G) {
  const ship = G.ship;
  if (G.scanCooldown > 0) return;
  G.scanCooldown = CFG.scanCooldown;
  G.scanRings.push({ x: ship.x, y: ship.y, r: 12, max: CFG.scanRange, alpha: 0.9 });
  G.sfx.ping();

  // Nearest uncharted planet or unscanned anomaly inside scan range.
  let best = null;
  let bestD = Infinity;
  for (const p of G.world.planets) {
    if (p.charted) continue;
    const d = Math.hypot(ship.x - p.x, ship.y - p.y) - p.size;
    if (d < CFG.scanRange && d < bestD) { best = { type: 'planet', body: p }; bestD = d; }
  }
  for (const an of G.world.anomalies) {
    if (an.scanned) continue;
    const d = Math.hypot(ship.x - an.x, ship.y - an.y);
    if (d < CFG.scanRange && d < bestD) { best = { type: 'anomaly', body: an }; bestD = d; }
  }
  if (!best) {
    G.addLog('Scan pulse — nothing new in range');
    return;
  }
  if (best.type === 'planet') {
    const p = best.body;
    p.charted = true;
    ship.data += 10;
    G.addLog(`Charted ${p.name} — ${p.blurb}`);
    G.banner = { text: `DISCOVERED: ${p.name.toUpperCase()}`, sub: p.blurb, t: 0, dur: 3.2 };
    G.sfx.chime();
  } else {
    const an = best.body;
    an.scanned = true;
    if (an.hasArtifact) {
      ship.artifacts += 1;
      ship.data += 25;
      G.addLog(`Artifact recovered at anomaly ${an.id} (${ship.artifacts}/3)`);
      G.banner = { text: 'RARE ARTIFACT RECOVERED', sub: `Anomaly ${an.id} — the archive will want this (${ship.artifacts}/3)`, t: 0, dur: 3.6 };
      G.sfx.chime();
    } else {
      ship.data += 5;
      G.addLog(`Anomaly ${an.id} scanned — empty echo, +5 data`);
      G.banner = { text: `ANOMALY ${an.id} SCANNED`, sub: 'Empty echo — no artifact here', t: 0, dur: 2.6 };
      G.sfx.ping();
    }
  }
  checkMissions(G);
}

export function updateMining(G, input, dt) {
  const ship = G.ship;
  G.mining = null;
  if ((!input.mine() && !G.forceMine) || ship.fuel <= 0) {
    G.mineProgress = 0;
    return;
  }
  let best = null;
  let bestD = Infinity;
  for (const rock of allAsteroids(G.world)) {
    if (rock.yieldLeft <= 0) continue;
    const d = Math.hypot(ship.x - rock.x, ship.y - rock.y);
    if (d < CFG.mineRange + rock.size && d < bestD) { best = rock; bestD = d; }
  }
  if (!best) {
    G.mineProgress = 0;
    return;
  }
  G.mining = best;
  G.mineProgress += dt / CFG.mineTime;
  if (Math.random() < dt * 8) {
    G.particles.push({
      x: best.x + (Math.random() - 0.5) * best.size,
      y: best.y + (Math.random() - 0.5) * best.size,
      vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
      life: 0.5, max: 0.5, size: 2, color: best.kind === 'ore' ? '#ffd166' : '#7fd4ff',
    });
  }
  if (G.mineProgress >= 1) {
    G.mineProgress = 0;
    best.yieldLeft -= 1;
    if (best.kind === 'ore') {
      ship.ore += 1;
      G.oreMinedTotal += 1;
      G.addLog(`Mined 1 ore (${G.oreMinedTotal}/${CFG.oreGoal} for the contract)`);
    } else {
      ship.fuel = Math.min(CFG.fuelMax, ship.fuel + 12);
      G.addLog('Refined ice asteroid — +12 fuel');
    }
    G.sfx.clink();
    checkMissions(G);
  }
}

export function tryDock(G) {
  const ship = G.ship;
  const st = G.world.station;
  const d = Math.hypot(ship.x - st.x, ship.y - st.y);
  if (d > CFG.dockRange) return;
  if (G.dockCooldown > 0) return;
  G.dockCooldown = 1.0;
  const sold = ship.ore;
  const samplesSold = ship.samples;
  const earned = sold * CFG.orePrice + samplesSold * CFG.samplePrice;
  ship.credits += earned;
  ship.ore = 0;
  ship.samples = 0;
  const repairCost = Math.ceil((CFG.hullMax - ship.hull) * 0.5);
  const paid = Math.min(repairCost, ship.credits);
  ship.credits -= paid;
  ship.hull = Math.min(CFG.hullMax, ship.hull + paid * 2);
  ship.fuel = CFG.fuelMax;
  G.sfx.dock();
  G.addLog(`Docked at Meridian Station — refueled, sold ${sold} ore + ${samplesSold} samples (+${earned} cr)`);
  if (missionsComplete(G)) {
    G.state = 'victory';
    G.score = Math.round(ship.credits + ship.data * 2 + ship.artifacts * 150 + G.samplesTotal * 25 + ship.hull + ship.fuel);
    G.sfx.chime();
  } else {
    G.banner = { text: 'DOCKED — MERIDIAN STATION', sub: `Refueled · sold ${sold} ore (+${earned} cr) · hull ${Math.round(ship.hull)}%`, t: 0, dur: 3.0 };
  }
}

export function missionsComplete(G) {
  const ship = G.ship;
  const charted = G.world.planets.filter((p) => p.charted).length;
  return charted >= 6 && ship.artifacts >= CFG.artifactGoal && G.oreMinedTotal >= CFG.oreGoal;
}

export function checkMissions(G) {
  if (missionsComplete(G) && !G.returnHintShown) {
    G.returnHintShown = true;
    G.banner = { text: 'CONTRACT COMPLETE', sub: 'Return to Meridian Station and dock (Q) to finish the survey', t: 0, dur: 4.0 };
    G.addLog('All survey goals met — return to Meridian Station');
  }
}
