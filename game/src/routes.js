// Route planning: the next stop, its distance and the fuel the trip costs.
// The route is the game's central decision — fuel and time make it one — so
// it is drawn on the map itself, with a label, not only listed in the HUD.
// When the next stop is off screen, an arrow at the screen edge points the
// way and carries the same distance and fuel figures.
import { CFG } from './config.js';

// The next stop: nearest uncharted planet, else nearest unscanned anomaly,
// else Meridian Station (the way home once everything is charted). Once
// every planet is charted and every artifact is recovered, the survey is
// done — the route goes home to dock, never to a leftover empty echo.
export function nextTarget(G) {
  const ship = G.ship;
  const charted = G.world.planets.filter((p) => p.charted).length;
  if (charted >= G.world.planets.length && ship.artifacts >= CFG.artifactGoal) {
    const st = G.world.station;
    return { kind: 'station', name: 'Meridian Station', x: st.x, y: st.y, r: CFG.stationRadius, dist: Math.hypot(ship.x - st.x, ship.y - st.y) };
  }
  let best = null;
  let bestD = Infinity;
  for (const p of G.world.planets) {
    if (p.charted) continue;
    const d = Math.max(0, Math.hypot(ship.x - p.x, ship.y - p.y) - p.size);
    if (d < bestD) { best = { kind: 'planet', name: p.name, x: p.x, y: p.y, r: p.size }; bestD = d; }
  }
  if (!best) {
    for (const an of G.world.anomalies) {
      if (an.scanned) continue;
      const d = Math.hypot(ship.x - an.x, ship.y - an.y);
      if (d < bestD) { best = { kind: 'anomaly', name: `Anomaly ${an.id}`, x: an.x, y: an.y, r: 16 }; bestD = d; }
    }
  }
  if (!best) {
    const st = G.world.station;
    const d = Math.hypot(ship.x - st.x, ship.y - st.y);
    best = { kind: 'station', name: 'Meridian Station', x: st.x, y: st.y, r: CFG.stationRadius };
    bestD = d;
  }
  return { ...best, dist: bestD };
}

// Fuel a straight cruise to a target should cost: ~200 u/s at CFG.fuelDrain.
export function fuelFor(dist) {
  return Math.max(1, Math.round((dist / 200) * CFG.fuelDrain));
}

// One line for the HUD: target, distance and the fuel the trip should cost.
// When the tank cannot cover it, say so — the pilot's answer is to mine an
// ice asteroid (+12 fuel) or dock and refuel, not to fly anyway.
export function routeSummary(G) {
  const t = nextTarget(G);
  if (t.kind === 'station') return 'NEXT: dock at Meridian Station';
  const fuel = fuelFor(t.dist);
  if (G.ship.fuel < fuel) return `NEXT ${t.name}  ${Math.round(t.dist)}u  ~${fuel} fuel — TOO FAR`;
  return `NEXT ${t.name}  ${Math.round(t.dist)}u  ~${fuel} fuel`;
}

function labelChip(ctx, x, y, text, color, W, H) {
  ctx.font = 'bold 12px "Courier New", monospace';
  const w = ctx.measureText(text).width + 16;
  // Keep the whole chip on screen and clear of the top HUD panels, the
  // banner (down to y 150) and the bottom prompt row (y H-16).
  x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, x));
  y = Math.max(170, Math.min(H - 40, y));
  ctx.fillStyle = 'rgba(8, 18, 34, 0.88)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 10, w, 20, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
}

// Draw the planned route on the map: a dashed line from the ship's nose to
// the next stop, a waypoint ring on the target, and a label at the midpoint
// with the distance and fuel cost. Gold when the tank covers the trip, red
// when it does not — the fuel decision, visible in the frame itself.
export function drawRoute(ctx, G, W, H, toX, toY) {
  if (G.state !== 'playing') return;
  const t = nextTarget(G);
  const fuel = fuelFor(t.dist);
  const afford = G.ship.fuel >= fuel;
  const color = afford ? '#ffd166' : '#ff6b6b';
  const sx = toX(G.ship.x);
  const sy = toY(G.ship.y);
  const tx = toX(t.x);
  const ty = toY(t.y);
  const onScreen = tx > -40 && tx < W + 40 && ty > -40 && ty < H + 40;
  const dx = tx - sx;
  const dy = ty - sy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  // End of the drawn line: the target's edge when it is on screen, the
  // screen edge (30px margin) when it is not.
  let ex = tx - ux * (t.r + 10);
  let ey = ty - uy * (t.r + 10);
  if (!onScreen) {
    const m = 30;
    const ts = [];
    if (dx > 0) ts.push((W - m - sx) / dx);
    if (dx < 0) ts.push((m - sx) / dx);
    if (dy > 0) ts.push((H - m - sy) / dy);
    if (dy < 0) ts.push((m - sy) / dy);
    const k = Math.min(...ts.filter((v) => v > 0));
    ex = sx + dx * k;
    ey = sy + dy * k;
  }
  // Start at the ship's nose so the line never hides under the hull.
  const bx = sx + ux * 62;
  const by = sy + uy * 62;

  // Animated dashes: the march direction reads as "fly this way".
  const dashOffset = -(G.world.time * 26) % 14;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = dashOffset;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  if (onScreen) {
    // Waypoint ring on the target.
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, ty, t.r + 10, 0, Math.PI * 2);
    ctx.stroke();
    // Waypoint diamond above the target.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tx, ty - t.r - 28);
    ctx.lineTo(tx + 5, ty - t.r - 22);
    ctx.lineTo(tx, ty - t.r - 16);
    ctx.lineTo(tx - 5, ty - t.r - 22);
    ctx.closePath();
    ctx.fill();
    labelChip(ctx, (bx + ex) / 2, (by + ey) / 2 - 16,
      afford ? `${Math.round(t.dist)}u · ~${fuel} fuel` : `! ${Math.round(t.dist)}u · need ~${fuel} fuel`, color, W, H);
  } else {
    // Edge arrow pointing at the off-screen target, label beside it.
    const ang = Math.atan2(dy, dx);
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Label just inside the edge the arrow sits on, so it never covers the
    // arrow itself or the bottom prompt row.
    const ly = ey >= H - 30 ? ey - 24 : ey + 24;
    labelChip(ctx, ex, ly,
      afford ? `${t.name} ${Math.round(t.dist)}u · ~${fuel} fuel` : `! ${t.name} — need ~${fuel} fuel`, color, W, H);
    return;
  }
  ctx.restore();
}
