// Canvas rendering: parallax space, the Aurelia system, the ship, HUD, log,
// minimap, discovery banners and the title / pause / end screens.
import { CFG, COLORS } from './config.js';
import { formatClock, missionsComplete } from './scan.js';
import { drawRoute, routeSummary } from './routes.js';
import { drawGravityWellsAndSlingshotArc } from './gravity.js';
import { drawPlanetSurface, landingPrompt } from './landing.js';
import { makeRng } from './random.js';

// Fixed background stars, generated once from a fixed seed. Three parallax
// layers, dense enough that no frame is mostly empty black, with a few
// bright stars (cross sparkle) and warm/cool tints for depth.
const starLayers = [];
{
  const rng = makeRng(99);
  const counts = [170, 120, 70];
  const tints = ['#ffffff', '#ffffff', '#cfe8ff', '#ffe9c4', '#ffb3a0'];
  for (let layer = 0; layer < 3; layer++) {
    const stars = [];
    for (let i = 0; i < counts[layer]; i++) {
      stars.push({
        x: rng.range(0, 1600), y: rng.range(0, 900),
        r: rng.range(0.5, 1.4 + layer * 0.5),
        tw: rng.range(0, Math.PI * 2),
        color: tints[Math.floor(rng.next() * tints.length)],
        bright: layer === 2 && rng.chance(0.12),
      });
    }
    starLayers.push(stars);
  }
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
  // Dark shadow under light text so the label reads on any bar colour.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.fillText(`${label} ${value}`, x + 7, y + h / 2 + 1.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${label} ${value}`, x + 6, y + h / 2 + 0.5);
}

export function draw(G) {
  const ctx = G.ctx;
  const W = CFG.canvasW;
  const H = CFG.canvasH;
  // Landed: the surface scene is a whole different frame (see landing.js).
  if (G.state === 'surface' && G.surface) {
    drawPlanetSurface(ctx, G, W, H);
    return;
  }
  const ship = G.ship;
  const world = G.world;
  const camX = ship.x - W / 2;
  const camY = ship.y - H / 2;
  const toX = (x) => x - camX;
  const toY = (y) => y - camY;

  // --- deep space background ---
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, W, H);

  // Parallax starfield, three layers drifting at different rates.
  for (let layer = 0; layer < 3; layer++) {
    const factor = 0.15 + layer * 0.2;
    const ox = ((-camX * factor) % 1600 + 1600) % 1600;
    const oy = ((-camY * factor) % 900 + 900) % 900;
    for (const s of starLayers[layer]) {
      let sx = s.x + ox;
      let sy = s.y + oy;
      if (sx >= 1600) sx -= 1600;
      if (sy >= 900) sy -= 900;
      const twinkle = 0.55 + 0.45 * Math.sin(world.time * 1.7 + s.tw);
      ctx.globalAlpha = twinkle * (0.45 + layer * 0.25);
      ctx.fillStyle = s.color;
      ctx.strokeStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
      // Bright stars get a short cross sparkle so the field has a few
      // points of light that read at a glance.
      if (s.bright) {
        ctx.lineWidth = 1;
        const l = s.r * 4;
        ctx.beginPath();
        ctx.moveTo(sx - l, sy);
        ctx.lineTo(sx + l, sy);
        ctx.moveTo(sx, sy - l);
        ctx.lineTo(sx, sy + l);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;

  // Nebula clouds (world-locked, soft radial gradients).
  for (const n of world.nebulae) {
    const sx = toX(n.x);
    const sy = toY(n.y);
    if (sx < -n.r || sx > W + n.r || sy < -n.r || sy > H + n.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }

  // Orbit guide lines.
  ctx.strokeStyle = 'rgba(140, 190, 255, 0.13)';
  ctx.lineWidth = 1;
  for (const p of world.planets) {
    ctx.beginPath();
    ctx.arc(toX(0), toY(0), p.orbit, 0, Math.PI * 2);
    ctx.stroke();
  }

  // --- the star Aurelia ---
  {
    const sx = toX(world.star.x);
    const sy = toY(world.star.y);
    const r = world.star.r;
    const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 3.2);
    glow.addColorStop(0, 'rgba(255, 190, 80, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 140, 40, 0.16)');
    glow.addColorStop(1, 'rgba(255, 120, 20, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - r * 3.2, sy - r * 3.2, r * 6.4, r * 6.4);
    const body = ctx.createRadialGradient(sx - r * 0.25, sy - r * 0.25, r * 0.1, sx, sy, r);
    body.addColorStop(0, '#fff3c4');
    body.addColorStop(0.55, '#ffb347');
    body.addColorStop(1, '#ff7a1a');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('AURELIA', sx, sy - r - 14);
  }

  // --- planets ---
  for (const p of world.planets) {
    const sx = toX(p.x);
    const sy = toY(p.y);
    if (sx < -p.size - 120 || sx > W + p.size + 120 || sy < -p.size - 120 || sy > H + p.size + 120) continue;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(sx, sy, p.size * 0.8, sx, sy, p.size * 1.7);
    glow.addColorStop(0, p.base + '44');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - p.size * 1.7, sy - p.size * 1.7, p.size * 3.4, p.size * 3.4);
    // Body.
    const g = ctx.createRadialGradient(sx - p.size * 0.35, sy - p.size * 0.35, p.size * 0.1, sx, sy, p.size);
    g.addColorStop(0, p.light);
    g.addColorStop(0.55, p.base);
    g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
    // Surface texture clipped to the disc: latitude bands, continent
    // blotches seeded by the crater field, and drifting cloud streaks, so
    // the planet reads as a place with weather, not a flat coloured ball.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.clip();
    for (let band = -3; band <= 3; band++) {
      ctx.fillStyle = band % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(sx - p.size, sy + band * p.size * 0.26 - p.size * 0.1, p.size * 2, p.size * 0.17);
    }
    ctx.fillStyle = p.dark;
    ctx.globalAlpha = 0.22;
    for (const c of p.craters) {
      ctx.beginPath();
      ctx.ellipse(sx + c.x * 1.25, sy + c.y * 1.1, c.r * 1.6, c.r * 1.0, c.x * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (p.kind === 'ocean' || p.kind === 'jungle' || p.kind === 'desert' || p.kind === 'ice') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const cy = sy - p.size * 0.55 + i * p.size * 0.36;
        const drift = Math.sin(world.time * 0.12 + i * 1.9 + p.orbit) * p.size * 0.14;
        ctx.beginPath();
        ctx.ellipse(sx + drift, cy, p.size * (0.42 - i * 0.05), p.size * 0.09, 0, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Craters / surface marks.
    ctx.fillStyle = p.dark;
    ctx.globalAlpha = 0.5;
    for (const c of p.craters) {
      ctx.beginPath();
      ctx.arc(sx + c.x, sy + c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Surface marks that read as places: wave arcs on the ocean world,
    // dune arcs on the desert world, canopy blotches on the jungle world.
    if (p.kind === 'ocean') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.62, 0.3, 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.38, 3.6, 5.4);
      ctx.stroke();
    }
    if (p.kind === 'desert') {
      ctx.strokeStyle = 'rgba(125, 79, 34, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.6, 0.8, 2.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.35, 3.9, 5.6);
      ctx.stroke();
    }
    if (p.kind === 'jungle') {
      ctx.fillStyle = 'rgba(20, 77, 34, 0.65)';
      for (const [ox, oy, or] of [[-0.3, -0.25, 0.22], [0.3, 0.2, 0.26], [0.05, -0.45, 0.16]]) {
        ctx.beginPath();
        ctx.arc(sx + ox * p.size, sy + oy * p.size, or * p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (p.kind === 'dark') {
      ctx.strokeStyle = 'rgba(168, 159, 208, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.7, 1.2, 3.0);
      ctx.stroke();
    }
    // Lava glow on Pyrrhos, ice caps on Glacies.
    if (p.kind === 'lava') {
      ctx.strokeStyle = 'rgba(255, 220, 120, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.55, 0.4, 2.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.3, 3.4, 5.2);
      ctx.stroke();
    }
    if (p.kind === 'ice') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(sx, sy - p.size * 0.82, p.size * 0.5, p.size * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Terminator: the night side falls away from Aurelia, and a bright
    // atmosphere rim catches the light on the sunward edge.
    {
      const lx = toX(0) - sx;
      const ly = toY(0) - sy;
      const ld = Math.hypot(lx, ly) || 1;
      const ux = lx / ld;
      const uy = ly / ld;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
      ctx.clip();
      const night = ctx.createLinearGradient(
        sx + ux * p.size, sy + uy * p.size, sx - ux * p.size, sy - uy * p.size);
      night.addColorStop(0, 'rgba(2,4,18,0)');
      night.addColorStop(0.55, 'rgba(2,4,18,0.18)');
      night.addColorStop(1, 'rgba(2,4,18,0.66)');
      ctx.fillStyle = night;
      ctx.fillRect(sx - p.size, sy - p.size, p.size * 2, p.size * 2);
      ctx.restore();
      ctx.strokeStyle = p.light;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const sunAngle = Math.atan2(uy, ux);
      ctx.arc(sx, sy, p.size + 1.5, sunAngle - 1.15, sunAngle + 1.15);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Rings for Nyx.
    if (p.ringed) {
      ctx.strokeStyle = 'rgba(200, 190, 240, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(sx, sy, p.size * 1.9, p.size * 0.55, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(200, 190, 240, 0.35)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(sx, sy, p.size * 2.2, p.size * 0.66, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Name label on a dark chip (charted planets get a check and their
    // kind), readable over stars, nebulae and the gravity-well ring.
    const label = p.charted ? `✓ ${p.name.toUpperCase()} · ${p.kind.toUpperCase()}` : p.name.toUpperCase();
    ctx.font = 'bold 14px "Courier New", monospace';
    const lw = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(6,14,26,0.78)';
    ctx.beginPath();
    ctx.roundRect(sx - lw / 2, sy + p.size + 7, lw, 21, 6);
    ctx.fill();
    ctx.fillStyle = p.charted ? COLORS.good : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx, sy + p.size + 18);
  }

  // --- Meridian Station ---
  {
    const st = world.station;
    const sx = toX(st.x);
    const sy = toY(st.y);
    const near = Math.hypot(ship.x - st.x, ship.y - st.y) < CFG.dockRange + 120;
    // A proper station: rotating habitat ring, solar wings, lit windows
    // and a blinking docking beacon, big enough to read as a place.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#2a6ab5';
    ctx.strokeStyle = '#9fc6e8';
    ctx.lineWidth = 1.5;
    for (const dir of [-1, 1]) {
      ctx.fillRect(dir * 34 - (dir < 0 ? 34 : 0), -9, 34, 18);
      ctx.strokeRect(dir * 34 - (dir < 0 ? 34 : 0), -9, 34, 18);
      ctx.beginPath();
      ctx.moveTo(dir * 34, -9);
      ctx.lineTo(dir * 34, 9);
      ctx.moveTo(dir * 51, -9);
      ctx.lineTo(dir * 51, 9);
      ctx.stroke();
    }
    ctx.rotate(world.time * 0.25);
    ctx.strokeStyle = near ? COLORS.accent : '#cfe8ff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a) * 27, Math.sin(a) * 27);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#e8f1f8';
    ctx.strokeStyle = '#5a7ea6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    for (const [wx, wy] of [[-6, -4], [5, -5], [-3, 5], [7, 4]]) ctx.fillRect(sx + wx, sy + wy, 3, 3);
    if (Math.floor(world.time * 2) % 2 === 0) {
      ctx.fillStyle = '#7dff9e';
      ctx.beginPath();
      ctx.arc(sx, sy - 34, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = 'bold 13px "Courier New", monospace';
    const sw = ctx.measureText('MERIDIAN STATION').width + 16;
    ctx.fillStyle = 'rgba(6,14,26,0.78)';
    ctx.beginPath();
    ctx.roundRect(sx - sw / 2, sy - 62, sw, 21, 6);
    ctx.fill();
    ctx.fillStyle = near ? COLORS.accent : '#d8f0ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MERIDIAN STATION', sx, sy - 51);
  }

  // --- asteroids ---
  for (const belt of world.belts) {
    for (const rock of belt.rocks) {
      if (rock.yieldLeft <= 0) continue;
      const sx = toX(rock.x);
      const sy = toY(rock.y);
      if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rock.wobble + world.time * 0.1);
      ctx.fillStyle = rock.kind === 'ore' ? '#c89b4a' : '#5fb8d8';
      ctx.strokeStyle = rock.kind === 'ore' ? '#ffd166' : '#aee6ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = rock.size * (0.75 + ((i * 37) % 10) / 28);
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (rock.kind === 'ore') {
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath();
        ctx.arc(sx - rock.size * 0.25, sy - rock.size * 0.2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // --- anomalies: pulsing diamonds ---
  for (const an of world.anomalies) {
    const sx = toX(an.x);
    const sy = toY(an.y);
    if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 3 + an.pulse);
    const r = 12 + pulse * 4;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.globalAlpha = an.scanned ? 0.35 : 0.9;
    ctx.strokeStyle = an.hasArtifact && !an.scanned ? '#ff9dff' : '#b78cff';
    ctx.lineWidth = 2;
    ctx.strokeRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
    ctx.fillStyle = an.hasArtifact && !an.scanned ? 'rgba(255, 157, 255, 0.35)' : 'rgba(183, 140, 255, 0.2)';
    ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.fillStyle = an.scanned ? '#8f7fb8' : '#e0c8ff';
    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(an.scanned ? `ANOMALY ${an.id} ✓` : `? ANOMALY ${an.id}`, sx, sy - r - 10);
  }

  // --- scan rings ---
  for (const ring of G.scanRings) {
    const sx = toX(ring.x);
    const sy = toY(ring.y);
    ctx.strokeStyle = `rgba(120, 220, 255, ${ring.alpha})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // --- particles ---
  for (const pt of G.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.fillRect(toX(pt.x) - pt.size / 2, toY(pt.y) - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  // --- mining beam ---
  if (G.mining) {
    const sx = toX(ship.x);
    const sy = toY(ship.y);
    const mx = toX(G.mining.x);
    const my = toY(G.mining.y);
    // Start the beam at the ship's nose so it isn't hidden under the hull.
    const bd = Math.hypot(mx - sx, my - sy) || 1;
    const nx = sx + ((mx - sx) / bd) * 56;
    const ny = sy + ((my - sy) / bd) * 56;
    // Wide glow pass, then a solid bright core beam.
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.5)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(mx, my);
    ctx.stroke();
    // Progress ring around the rock: faint full ring + thick progress arc.
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.25)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(mx, my, G.mining.size + 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(mx, my, G.mining.size + 16, -Math.PI / 2, -Math.PI / 2 + G.mineProgress * Math.PI * 2);
    ctx.stroke();
  }

  // --- gravity wells, the slingshot arc, and the planned route ---
  drawGravityWellsAndSlingshotArc(ctx, G, W, H, toX, toY);
  drawRoute(ctx, G, W, H, toX, toY);

  // --- the ship ---
  drawShip(ctx, toX(ship.x), toY(ship.y), ship, world.time);

  // ============ HUD ============
  const clock = formatClock(G.elapsed);
  // Top-left: fuel + hull.
  panel(ctx, 12, 10, 300, 64);
  bar(ctx, 22, 20, 280, 16, ship.fuel / CFG.fuelMax, ship.fuel < 25 ? COLORS.bad : '#ffb347', 'FUEL', `${Math.round(ship.fuel)}`);
  bar(ctx, 22, 44, 280, 16, ship.hull / CFG.hullMax, ship.hull < 30 ? COLORS.bad : '#7dff9e', 'HULL', `${Math.round(ship.hull)}`);

  // Top-center: resources.
  panel(ctx, W / 2 - 250, 10, 500, 64);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillText('ORE', W / 2 - 195, 24);
  ctx.fillText('DATA', W / 2 - 100, 24);
  ctx.fillText('CREDITS', W / 2, 24);
  ctx.fillText('SAMPLES', W / 2 + 105, 24);
  ctx.fillText('ARTIFACTS', W / 2 + 198, 24);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 25px "Courier New", monospace';
  ctx.fillText(String(ship.ore), W / 2 - 195, 52);
  ctx.fillText(String(ship.data), W / 2 - 100, 52);
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(`${ship.credits} cr`, W / 2, 52);
  ctx.fillStyle = '#8fe388';
  ctx.fillText(String(ship.samples), W / 2 + 105, 52);
  ctx.fillStyle = '#ff9dff';
  ctx.fillText(`${ship.artifacts}/3`, W / 2 + 198, 52);

  // Top-right: clock + mission checklist + NEXT route.
  const charted = world.planets.filter((p) => p.charted).length;
  panel(ctx, W - 262, 10, 250, 143);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(clock.text, W - 250, 28);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '13px "Courier New", monospace';
  const missions = [
    [`Chart planets  ${charted}/6`, charted >= 6],
    [`Find artifacts  ${ship.artifacts}/3`, ship.artifacts >= 3],
    [`Mine ore  ${G.oreMinedTotal}/${CFG.oreGoal}`, G.oreMinedTotal >= CFG.oreGoal],
    [`Land & sample planets  ${G.samplesTotal}`, G.samplesTotal >= 4],
    ['Dock at Meridian Station', missionsComplete(G)],
  ];
  missions.forEach(([text, done], i) => {
    ctx.fillStyle = done ? COLORS.good : COLORS.hudText;
    ctx.fillText(`${done ? '✓' : '○'} ${text}`, W - 250, 50 + i * 17);
  });
  // NEXT: the nearest uncharted stop, its distance and the fuel the trip
  // should cost at cruise speed — the route decision, visible without
  // opening anything. (The same route is drawn on the map by drawRoute.)
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText(routeSummary(G), W - 250, 135);

  // Discovery log, bottom-left.
  panel(ctx, 12, H - 178, 430, 166);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('— DISCOVERY LOG —', 24, H - 160);
  ctx.font = '12px "Courier New", monospace';
  const entries = G.log.slice(-6);
  entries.forEach((e, i) => {
    ctx.fillStyle = i === entries.length - 1 ? '#ffffff' : COLORS.hudDim;
    ctx.fillText(`${e.stamp}  ${e.text}`, 24, H - 138 + i * 20);
  });
  if (entries.length === 0) {
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText('No discoveries yet — fly out and press E to scan.', 24, H - 138);
  }

  // Minimap, bottom-right.
  drawMinimap(ctx, G, W, H);

  // Context prompts, bottom-center.
  const st = world.station;
  const dStation = Math.hypot(ship.x - st.x, ship.y - st.y);
  let nearRock = false;
  if (!G.mining) {
    for (const belt of world.belts) {
      for (const rock of belt.rocks) {
        if (rock.yieldLeft > 0 && Math.hypot(ship.x - rock.x, ship.y - rock.y) < CFG.mineRange + rock.size) { nearRock = true; break; }
      }
      if (nearRock) break;
    }
  }
  const prompts = [];
  if (G.state === 'playing') {
    if (G.scanCooldown <= 0) prompts.push('[E] SCAN');
    if (nearRock) prompts.push('[HOLD SPACE] MINE');
    if (dStation < CFG.dockRange) prompts.push('[Q] DOCK');
    const landPrompt = landingPrompt(G);
    if (landPrompt) prompts.push(landPrompt);
    if (ship.fuel <= 0) prompts.push('[R] RESCUE TOW −25 cr');
    prompts.push('[P] PAUSE');
  }
  if (prompts.length > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(prompts.join('   ·   '), W / 2, H - 16);
  }

  // Discovery banner.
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

  // Low fuel / hull warnings.
  if (G.state === 'playing' && ship.fuel <= 0) {
    ctx.fillStyle = COLORS.bad;
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ OUT OF FUEL — PRESS R FOR RESCUE TOW (−25 cr)', W / 2, 170);
  } else if (G.state === 'playing' && ship.hull < 30) {
    ctx.fillStyle = COLORS.bad;
    ctx.font = 'bold 16px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ HULL CRITICAL — DOCK AT MERIDIAN STATION (Q)', W / 2, 170);
  }

  // Damage flash.
  if (G.flash > 0) {
    ctx.fillStyle = `rgba(255, 40, 40, ${Math.min(0.35, G.flash)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // Mute indicator.
  if (G.muted) {
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = '12px "Courier New", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED (M)', W - 14, H - 200);
  }

  // --- screens ---
  if (G.state === 'title') drawTitle(ctx, G, W, H);
  if (G.state === 'paused') drawOverlay(ctx, W, H, 'PAUSED', 'Press P to resume · M to mute');
  if (G.state === 'gameover') drawOverlay(ctx, W, H, 'MISSION FAILED', `${G.endReason}  —  press ENTER to try again`);
  if (G.state === 'victory') drawVictory(ctx, G, W, H);
}

// The Kestrel, drawn big enough to be the hero of every frame: swept
// wings with nav lights, twin engine nacelles with long flames, a shaded
// hull, glass cockpit, cargo pods and the ship's name along the spine.
function drawShip(ctx, sx, sy, ship, time) {
  const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 92);
  glow.addColorStop(0, 'rgba(140, 210, 255, 0.30)');
  glow.addColorStop(1, 'rgba(140, 210, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 92, sy - 92, 184, 184);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Twin engine flames, flickering, longer than the hull is wide.
  if (ship.thrusting) {
    for (const ey of [-17, 17]) {
      const len = 58 + Math.sin(time * 42 + ey) * 13;
      const fg = ctx.createLinearGradient(-38, ey, -38 - len, ey);
      fg.addColorStop(0, 'rgba(255, 240, 180, 0.98)');
      fg.addColorStop(0.4, 'rgba(255, 170, 60, 0.85)');
      fg.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-38, ey - 8);
      ctx.lineTo(-38 - len, ey);
      ctx.lineTo(-38, ey + 8);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Swept wings with gold tips.
  for (const dir of [-1, 1]) {
    const wing = ctx.createLinearGradient(0, 0, -30, dir * 52);
    wing.addColorStop(0, '#b9d2e8');
    wing.addColorStop(1, '#5a7ea6');
    ctx.fillStyle = wing;
    ctx.strokeStyle = '#33506e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, dir * 10);
    ctx.lineTo(-34, dir * 52);
    ctx.lineTo(-44, dir * 50);
    ctx.lineTo(-26, dir * 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(-34, dir * 52);
    ctx.lineTo(-44, dir * 50);
    ctx.lineTo(-38, dir * 38);
    ctx.closePath();
    ctx.fill();
    // Nav lights: red to port, green to starboard, blinking.
    if (Math.floor(time * 2.4) % 2 === 0) {
      ctx.fillStyle = dir < 0 ? '#ff6b6b' : '#7dff9e';
      ctx.beginPath();
      ctx.arc(-39, dir * 50, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Engine nacelles.
  for (const ey of [-17, 17]) {
    ctx.fillStyle = '#8fb8d8';
    ctx.strokeStyle = '#33506e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-42, ey - 9, 34, 18, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22384e';
    ctx.beginPath();
    ctx.ellipse(-42, ey, 5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Main hull: long shaded teardrop, nose to the right.
  const hull = ctx.createLinearGradient(0, -24, 0, 24);
  hull.addColorStop(0, '#f4f9fd');
  hull.addColorStop(0.5, '#c3d9ec');
  hull.addColorStop(1, '#6d93b5');
  ctx.fillStyle = hull;
  ctx.strokeStyle = '#33506e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(58, 0);
  ctx.quadraticCurveTo(34, -20, -6, -21);
  ctx.lineTo(-34, -15);
  ctx.lineTo(-38, 0);
  ctx.lineTo(-34, 15);
  ctx.lineTo(-6, 21);
  ctx.quadraticCurveTo(34, 20, 58, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Spine stripe, panel lines and cargo pods.
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-34, -4, 58, 8);
  ctx.strokeStyle = 'rgba(51,80,110,0.55)';
  ctx.lineWidth = 1.5;
  for (const px of [-18, 2, 20]) {
    ctx.beginPath();
    ctx.moveTo(px, -17);
    ctx.lineTo(px, 17);
    ctx.stroke();
  }
  ctx.fillStyle = '#a8c4de';
  for (const py of [-14, 14]) {
    ctx.beginPath();
    ctx.roundRect(-26, py - 5, 22, 10, 4);
    ctx.fill();
  }
  // Glass cockpit with a highlight, plus a sensor dish on the spine.
  ctx.fillStyle = '#123a56';
  ctx.beginPath();
  ctx.ellipse(30, 0, 17, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath();
  ctx.ellipse(34, -3, 10, 6, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#dfe9f5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, -20);
  ctx.lineTo(-14, -34);
  ctx.stroke();
  ctx.fillStyle = '#dfe9f5';
  ctx.beginPath();
  ctx.ellipse(-16, -36, 9, 4, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16324a';
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Keep the name readable when flying left: flip it with the hull.
  ctx.save();
  ctx.translate(-9, 0);
  if (Math.cos(ship.angle) < 0) ctx.rotate(Math.PI);
  ctx.fillText('KESTREL', 0, 0);
  ctx.restore();
  ctx.restore();
  // Invulnerability blink ring.
  if (ship.invuln > 0 && Math.floor(time * 10) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 62, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawMinimap(ctx, G, W, H) {
  const cx = W - 112;
  const cy = H - 112;
  const R = 92;
  const scale = R / (CFG.worldRadius + 150);
  panel(ctx, cx - R - 12, cy - R - 12, R * 2 + 24, R * 2 + 24);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(10, 22, 44, 0.9)';
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  // Star.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  // Planets.
  for (const p of G.world.planets) {
    ctx.fillStyle = p.base;
    ctx.beginPath();
    ctx.arc(cx + p.x * scale, cy + p.y * scale, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Station.
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(cx + G.world.station.x * scale - 3, cy + G.world.station.y * scale - 3, 6, 6);
  // Anomalies.
  for (const an of G.world.anomalies) {
    ctx.fillStyle = an.scanned ? 'rgba(183,140,255,0.4)' : '#ff9dff';
    ctx.beginPath();
    ctx.arc(cx + an.x * scale, cy + an.y * scale, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ship.
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(cx + G.ship.x * scale, cy + G.ship.y * scale);
  ctx.rotate(G.ship.angle);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '11px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA SYSTEM', cx, cy + R + 10);
}

function drawTitle(ctx, G, W, H) {
  ctx.fillStyle = 'rgba(2, 5, 14, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 54px "Courier New", monospace';
  ctx.fillText('STARFALL PROSPECTOR', W / 2, 150);
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillText('A survey of the Aurelia system — chart it, mine it, bring back its secrets', W / 2, 190);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '16px "Courier New", monospace';
  const lines = [
    'You are the survey pilot of the Kestrel, alone in an uncharted star system.',
    'Chart all 6 planets · recover 3 rare artifacts · mine 30 ore · then dock at Meridian Station.',
    '',
    'W / ↑  thrust      A D / ← →  steer      S / ↓  brake',
    'E  scan pulse      HOLD SPACE  mine nearby asteroid      Q  dock at the station',
    'L  land on a charted planet — drive the rover, collect samples, L again to lift off',
    'R  rescue tow when out of fuel (−25 cr)      P  pause      M  mute',
    '',
    'Gravity bends your course: skim a planet fast for a free slingshot boost. Rocks hurt.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 250 + i * 28));
  const blink = 0.6 + 0.4 * Math.sin(G.world.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText('— PRESS ENTER OR CLICK TO LAUNCH —', W / 2, 540);
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText('Seed 7 · Aurelia system · no network, no downloads — just you and the dark', W / 2, 612);
}

function drawOverlay(ctx, W, H, title, sub) {
  ctx.fillStyle = 'rgba(2, 5, 14, 0.68)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px "Courier New", monospace';
  ctx.fillText(title, W / 2, H / 2 - 20);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '18px "Courier New", monospace';
  ctx.fillText(sub, W / 2, H / 2 + 24);
}

function drawVictory(ctx, G, W, H) {
  ctx.fillStyle = 'rgba(2, 8, 4, 0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.good;
  ctx.font = 'bold 50px "Courier New", monospace';
  ctx.fillText('SURVEY COMPLETE', W / 2, 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px "Courier New", monospace';
  ctx.fillText('The Kestrel docks at Meridian Station, holds full of ore and answers.', W / 2, 224);
  const ship = G.ship;
  const rows = [
    ['Planets charted', '6 / 6'],
    ['Artifacts recovered', '3 / 3'],
    ['Ore mined', `${G.oreMinedTotal} / ${CFG.oreGoal}`],
    ['Surface samples', `${G.samplesTotal}`],
    ['Credits banked', `${ship.credits} cr`],
    ['Survey data', `${ship.data}`],
    ['Hull remaining', `${Math.round(ship.hull)}%`],
  ];
  rows.forEach(([k, v], i) => {
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = '17px "Courier New", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(k, W / 2 - 20, 290 + i * 32);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(v, W / 2 + 20, 290 + i * 32);
  });
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 30px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`FINAL SCORE: ${G.score}`, W / 2, 520);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '17px "Courier New", monospace';
  ctx.fillText('Press ENTER to fly again', W / 2, 566);
}
