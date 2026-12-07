// World generation for the Aurelia star system.
// Everything is derived from the seed: planet angles, belt asteroids, anomalies.
// Bodies move on slow circular orbits; positions are a pure function of (world, time).
import { CFG, PLANET_DEFS, BELT_DEFS } from './config.js';
import { makeRng } from './random.js';

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    time: 0,
    star: { x: 0, y: 0, r: CFG.starRadius },
    planets: [],
    belts: [],
    anomalies: [],
    station: null,
    nebulae: [],
  };

  // Planets: fixed orbit radii, seeded starting angle and slow orbital drift.
  for (const def of PLANET_DEFS) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(0.004, 0.009) * (rng.chance(0.5) ? 1 : -1);
    const craters = [];
    const craterCount = def.kind === 'lava' ? 5 : def.kind === 'ice' ? 9 : 7;
    for (let i = 0; i < craterCount; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(0, def.size * 0.55);
      craters.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: rng.range(3, def.size * 0.16) });
    }
    world.planets.push({
      ...def,
      angle,
      speed,
      x: 0,
      y: 0,
      charted: false,
      landed: false,
      samplesTaken: [],
      craters,
    });
  }

  // Meridian Station rides alongside Meridian at a fixed offset angle.
  const meridian = world.planets.find((p) => p.name === 'Meridian');
  world.station = {
    name: 'Meridian Station',
    planet: meridian,
    offsetAngle: 0.55,
    offsetDist: meridian.size + 78,
    x: 0,
    y: 0,
  };

  // Asteroid belts: ore (gold-tinted) and ice (cyan, refines to fuel).
  for (const belt of BELT_DEFS) {
    const rocks = [];
    for (let i = 0; i < belt.count; i++) {
      const orbit = belt.orbit + rng.range(-belt.width / 2, belt.width / 2);
      const kind = rng.chance(0.62) ? 'ore' : 'ice';
      rocks.push({
        orbit,
        angle: rng.range(0, Math.PI * 2),
        speed: rng.range(0.002, 0.005) * (rng.chance(0.5) ? 1 : -1),
        size: rng.range(8, 20),
        kind,
        yieldLeft: 3,
        x: 0,
        y: 0,
        wobble: rng.range(0, Math.PI * 2),
      });
    }
    world.belts.push({ ...belt, rocks });
  }

  // Five scan anomalies; three hide rare artifacts, two are empty echoes.
  // Fisher-Yates with the seeded RNG (never Array.sort with a random
  // comparator — its call count is engine-dependent and would break
  // determinism across browsers).
  const slots = [0, 1, 2, 3, 4];
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const artifactSlots = slots.slice(0, 3);
  for (let i = 0; i < 5; i++) {
    const orbit = rng.range(520, 1980);
    world.anomalies.push({
      id: i + 1,
      orbit,
      angle: rng.range(0, Math.PI * 2),
      speed: rng.range(0.002, 0.006),
      hasArtifact: artifactSlots.includes(i),
      scanned: false,
      pulse: rng.range(0, Math.PI * 2),
      x: 0,
      y: 0,
    });
  }

  // Soft nebula clouds, fixed in world space for the background.
  const nebulaColors = ['rgba(90, 60, 160, 0.30)', 'rgba(30, 120, 160, 0.24)', 'rgba(160, 60, 90, 0.22)'];
  for (let i = 0; i < 6; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(600, 2100);
    world.nebulae.push({
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      r: rng.range(380, 720),
      color: nebulaColors[i % nebulaColors.length],
    });
  }

  updateWorld(world, 0);
  return world;
}

// Advance every orbiting body to time t (seconds).
export function updateWorld(world, t) {
  world.time = t;
  for (const p of world.planets) {
    const a = p.angle + p.speed * t;
    p.x = Math.cos(a) * p.orbit;
    p.y = Math.sin(a) * p.orbit;
  }
  const m = world.station.planet;
  const sa = m.angle + m.speed * t + world.station.offsetAngle;
  world.station.x = m.x + Math.cos(sa) * world.station.offsetDist;
  world.station.y = m.y + Math.sin(sa) * world.station.offsetDist;
  for (const belt of world.belts) {
    for (const rock of belt.rocks) {
      const a = rock.angle + rock.speed * t;
      rock.x = Math.cos(a) * rock.orbit;
      rock.y = Math.sin(a) * rock.orbit;
    }
  }
  for (const an of world.anomalies) {
    const a = an.angle + an.speed * t;
    an.x = Math.cos(a) * an.orbit;
    an.y = Math.sin(a) * an.orbit;
  }
}

export function allAsteroids(world) {
  const out = [];
  for (const belt of world.belts) out.push(...belt.rocks);
  return out;
}
