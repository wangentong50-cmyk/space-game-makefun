// Planet gravity and the slingshot: every charted or uncharted world bends
// the Kestrel's course inside its gravity well. Skim a planet tangentially
// at speed and the well throws you out faster than you came in — a free
// velocity boost that saves fuel on long legs, if you dare fly that close.
import { CFG } from './config.js';

// How far a planet's pull reaches, in world pixels.
export function gravityWellRadius(planet) {
  return planet.size * CFG.gravityWellScale;
}

// Acceleration toward a planet at distance d: inverse-square, capped so a
// close pass bends the course instead of trapping the ship against the hull.
export function gravityPullAt(planet, d) {
  if (d <= planet.size || d > gravityWellRadius(planet)) return 0;
  const pull = (CFG.gravityStrength * (planet.size / 50)) / (d * d);
  return Math.min(CFG.gravityMaxPull, pull);
}

// Apply every planet's pull for this frame, then check for a slingshot:
// inside the boost zone, moving fast, and moving mostly sideways relative
// to the planet (a skim, not a head-on dive). The boost adds speed along
// the current heading, costs no fuel, and can only trigger once per planet
// per cooldown so it cannot be farmed by orbiting in circles.
export function applyPlanetGravity(ship, world, G, dt) {
  ship.gravityPlanet = null;
  let strongest = 0;
  for (const p of world.planets) {
    const dx = p.x - ship.x;
    const dy = p.y - ship.y;
    const d = Math.hypot(dx, dy);
    const pull = gravityPullAt(p, d);
    if (pull <= 0) continue;
    ship.vx += (dx / d) * pull * dt;
    ship.vy += (dy / d) * pull * dt;
    if (pull > strongest) {
      strongest = pull;
      ship.gravityPlanet = p;
    }
    maybeTriggerSlingshot(ship, p, d, G);
  }
  if (G.slingshot && G.slingshot.t > 0) G.slingshot.t -= dt;
  // The curved trail behind the ship while a slingshot is fresh: sampled
  // positions, drawn as an arc so the bend in the course is visible.
  if (G.slingshot && G.slingshot.t > 0) {
    G.slingshot.trail.push({ x: ship.x, y: ship.y });
    if (G.slingshot.trail.length > 90) G.slingshot.trail.shift();
  }
}

function maybeTriggerSlingshot(ship, planet, d, G) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed < CFG.slingshotMinSpeed) return;
  if (d > planet.size + CFG.slingshotZone) return;
  if (planet.slingshotCooldownUntil && G.elapsed < planet.slingshotCooldownUntil) return;
  // Tangential check: the velocity must be mostly perpendicular to the
  // line to the planet. |cos| near 1 means diving at it or fleeing it.
  const rx = (planet.x - ship.x) / d;
  const ry = (planet.y - ship.y) / d;
  const radial = Math.abs((ship.vx * rx + ship.vy * ry) / speed);
  if (radial > 0.55) return;
  const boost = CFG.slingshotBoost;
  ship.vx += (ship.vx / speed) * boost;
  ship.vy += (ship.vy / speed) * boost;
  planet.slingshotCooldownUntil = G.elapsed + CFG.slingshotCooldown;
  G.slingshot = {
    planet: planet.name,
    boost,
    speed: Math.round(Math.hypot(ship.vx, ship.vy)),
    t: 3.2,
    trail: [{ x: ship.x, y: ship.y }],
  };
  G.addLog(`Slingshot around ${planet.name} — +${boost} u/s, no fuel burned`);
  G.sfx.chime();
}

// Dashed gravity-well rings around on-screen planets, the slingshot arc
// trail, and the boost callout beside the ship while it is fresh.
export function drawGravityWellsAndSlingshotArc(ctx, G, W, H, toX, toY) {
  for (const p of G.world.planets) {
    const sx = toX(p.x);
    const sy = toY(p.y);
    const well = gravityWellRadius(p);
    if (sx < -well || sx > W + well || sy < -well || sy > H + well) continue;
    const inside = G.ship.gravityPlanet === p;
    ctx.save();
    ctx.strokeStyle = inside ? 'rgba(125, 255, 158, 0.55)' : 'rgba(170, 150, 255, 0.22)';
    ctx.lineWidth = inside ? 2 : 1.5;
    ctx.setLineDash([7, 9]);
    ctx.lineDashOffset = -(G.world.time * 14) % 16;
    ctx.beginPath();
    ctx.arc(sx, sy, well, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const sling = G.slingshot;
  if (!sling || sling.t <= 0) return;
  // The arc the ship actually flew, brightening toward the ship.
  if (sling.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 255, 158, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    sling.trail.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(toX(pt.x), toY(pt.y));
      else ctx.lineTo(toX(pt.x), toY(pt.y));
    });
    ctx.stroke();
    ctx.restore();
  }
  // Callout chip above the ship: what happened and the new speed.
  const sx = toX(G.ship.x);
  const sy = toY(G.ship.y);
  const text = `SLINGSHOT +${sling.boost} u/s · ${sling.speed} u/s`;
  ctx.font = 'bold 15px "Courier New", monospace';
  const w = ctx.measureText(text).width + 22;
  // Up and to the left of the ship, clear of the hull, the route line and
  // whatever planet the ship just skimmed past.
  const cx = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, sx - 150));
  const cy = Math.max(168, sy - 64);
  ctx.fillStyle = 'rgba(6, 26, 16, 0.9)';
  ctx.strokeStyle = '#7dff9e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - 14, w, 28, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7dff9e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
}
