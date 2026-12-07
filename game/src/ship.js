// The survey ship "Kestrel": inertia flight, fuel, hull and rescue.
// Physics: rotate with Left/Right, thrust with Up, brake with Down, drift otherwise.
import { CFG } from './config.js';
import { allAsteroids } from './world.js';
import { applyPlanetGravity } from './gravity.js';

export function createShip(world) {
  // Start parked just off Meridian Station.
  const s = world.station;
  const m = world.planets.find((p) => p.name === 'Meridian');
  const dx = s.x - m.x;
  const dy = s.y - m.y;
  const away = Math.atan2(dy, dx);
  const x = s.x + Math.cos(away) * 60;
  const y = s.y + Math.sin(away) * 60;
  // Face the clearest of 8 headings: a fresh pilot holding thrust must not
  // fly straight into a planet sitting just past the station.
  const obstacles = [
    ...world.planets.map((p) => ({ x: p.x, y: p.y, r: p.size })),
    { x: world.star.x, y: world.star.y, r: world.star.r },
  ];
  let angle = away;
  let bestClear = -1;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    let clear = Infinity;
    for (const o of obstacles) {
      const odx = o.x - x;
      const ody = o.y - y;
      const d = Math.hypot(odx, ody);
      let diff = Math.abs(Math.atan2(ody, odx) - a);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff < 1.1) clear = Math.min(clear, d - o.r);
    }
    if (clear > bestClear) {
      bestClear = clear;
      angle = a;
    }
  }
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    fuel: CFG.fuelMax,
    hull: CFG.hullMax,
    ore: 0,
    data: 0,
    credits: CFG.startCredits,
    artifacts: 0,
    samples: 0,
    gravityPlanet: null,
    thrusting: false,
    invuln: 0,
    dead: false,
    adrift: false,
  };
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function bounceOff(ship, cx, cy, radius, damage, G) {
  const d = dist(ship.x, ship.y, cx, cy);
  const min = radius + CFG.shipRadius;
  if (d >= min || d === 0) return;
  const nx = (ship.x - cx) / d;
  const ny = (ship.y - cy) / d;
  ship.x = cx + nx * min;
  ship.y = cy + ny * min;
  const dot = ship.vx * nx + ship.vy * ny;
  if (dot < 0) {
    ship.vx -= 1.7 * dot * nx;
    ship.vy -= 1.7 * dot * ny;
  }
  if (ship.invuln <= 0) {
    ship.hull = Math.max(0, ship.hull - damage);
    ship.invuln = 0.9;
    G.flash = 0.35;
    G.sfx.alarm();
    G.addLog(`Hull hit! -${damage} integrity`);
    if (ship.hull <= 0) {
      ship.dead = true;
      G.state = 'gameover';
      G.endReason = 'The Kestrel broke apart in the dark.';
    }
  }
}

export function updateShip(ship, input, world, G, dt) {
  if (ship.invuln > 0) ship.invuln -= dt;

  // Steering.
  if (input.left()) ship.angle -= CFG.rotateSpeed * dt;
  if (input.right()) ship.angle += CFG.rotateSpeed * dt;

  // Thrust (needs fuel) and braking. forceThrust is the screenshot stager's
  // way to hold the engine on for a posed frame (same pattern as forceMine).
  ship.thrusting = false;
  if ((input.thrust() || G.forceThrust) && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * CFG.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * CFG.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - CFG.fuelDrain * dt);
    ship.thrusting = true;
    G.sfx.thrust(true);
  } else {
    G.sfx.thrust(false);
  }
  if (input.brake()) {
    const f = Math.exp(-CFG.brakeDamp * dt);
    ship.vx *= f;
    ship.vy *= f;
  }

  // Planet gravity bends the course; a fast tangential skim slingshots.
  applyPlanetGravity(ship, world, G, dt);

  // Gentle drift damping, then integrate and cap speed.
  const drag = Math.exp(-CFG.driftDamp * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CFG.maxSpeed) {
    ship.vx = (ship.vx / speed) * CFG.maxSpeed;
    ship.vy = (ship.vy / speed) * CFG.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Soft edge of the charted system: push back in, no damage.
  const r = Math.hypot(ship.x, ship.y);
  const edge = CFG.worldRadius + 150;
  if (r > edge) {
    const nx = -ship.x / r;
    const ny = -ship.y / r;
    ship.vx += nx * 120 * dt;
    ship.vy += ny * 120 * dt;
  }

  // Collisions: the star burns, planets and asteroids bruise.
  bounceOff(ship, world.star.x, world.star.y, world.star.r, 25, G);
  for (const p of world.planets) bounceOff(ship, p.x, p.y, p.size, 10, G);
  for (const rock of allAsteroids(world)) {
    if (rock.yieldLeft > 0) bounceOff(ship, rock.x, rock.y, rock.size, 6, G);
  }
  if (ship.dead) return;

  // Out of fuel: drifting. R calls a rescue tow (if you can pay for it).
  if (ship.fuel <= 0 && input.pressed('KeyR')) {
    if (ship.credits >= CFG.rescueCost) {
      ship.credits -= CFG.rescueCost;
      ship.x = world.station.x + 70;
      ship.y = world.station.y + 40;
      ship.vx = 0;
      ship.vy = 0;
      ship.fuel = 60;
      G.addLog(`Rescue tow to Meridian Station (-${CFG.rescueCost} cr)`);
      G.sfx.dock();
    } else {
      ship.adrift = true;
      G.state = 'gameover';
      G.endReason = 'Out of fuel and out of credits — adrift among the stars.';
    }
  }
}
