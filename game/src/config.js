// Starfall Prospector — tuning constants and the Aurelia system layout.
// All numbers are in world pixels unless noted; one Sol (in-game day) is 60s.
export const CFG = {
  canvasW: 1280,
  canvasH: 720,
  worldRadius: 2500,
  starRadius: 115,
  shipRadius: 16,
  thrustAccel: 165,
  rotateSpeed: 3.6,
  maxSpeed: 360,
  driftDamp: 0.10,
  brakeDamp: 2.4,
  fuelMax: 100,
  fuelDrain: 6.5,
  hullMax: 100,
  scanRange: 470,
  scanCooldown: 3.0,
  mineRange: 98,
  mineTime: 1.1,
  dockRange: 160,
  stationRadius: 22,
  solSeconds: 60,
  orePrice: 12,
  rescueCost: 25,
  oreGoal: 30,
  artifactGoal: 3,
  startCredits: 40,
  // Planet gravity and the slingshot (see gravity.js).
  gravityWellScale: 5.6,
  gravityStrength: 450000,
  gravityMaxPull: 48,
  slingshotZone: 190,
  slingshotMinSpeed: 85,
  slingshotBoost: 38,
  slingshotCooldown: 20,
  // Scan-then-land surface sampling (see landing.js).
  landRange: 175,
  sampleData: 8,
  samplePrice: 18,
};

// The six chartable worlds of the Aurelia system, in orbit order.
export const PLANET_DEFS = [
  {
    name: 'Pyrrhos', kind: 'lava', orbit: 430, size: 46,
    base: '#ff6a2e', dark: '#7c1d06', light: '#ffb347',
    blurb: 'a lava world, rivers of molten rock',
  },
  {
    name: 'Thalassa', kind: 'ocean', orbit: 650, size: 58,
    base: '#2a7fff', dark: '#0a3a7d', light: '#7fd4ff',
    blurb: 'an ocean world, endless blue seas',
  },
  {
    name: 'Meridian', kind: 'desert', orbit: 890, size: 52,
    base: '#d9a066', dark: '#7d4f22', light: '#f2d3a0',
    blurb: 'a desert world of old ruins — home of Meridian Station',
  },
  {
    name: 'Glacies', kind: 'ice', orbit: 1160, size: 50,
    base: '#bfe8ff', dark: '#4d8fb5', light: '#ffffff',
    blurb: 'an ice world, frozen methane plains',
  },
  {
    name: 'Verdania', kind: 'jungle', orbit: 1430, size: 62,
    base: '#46a84e', dark: '#144d22', light: '#8fe388',
    blurb: 'a jungle world, green canopy from orbit',
  },
  {
    name: 'Nyx', kind: 'dark', orbit: 1730, size: 40, ringed: true,
    base: '#6a5f8a', dark: '#221d33', light: '#a89fd0',
    blurb: 'a dark ringed planetoid at the edge of the system',
  },
];

export const BELT_DEFS = [
  { orbit: 770, width: 95, count: 44, label: 'Inner Belt' },
  { orbit: 1300, width: 110, count: 42, label: 'Outer Belt' },
];

// Fixed palette for UI / HUD.
export const COLORS = {
  hudPanel: 'rgba(8, 18, 34, 0.78)',
  hudBorder: 'rgba(120, 200, 255, 0.45)',
  hudText: '#d8f0ff',
  hudDim: '#8fb8d8',
  accent: '#ffd166',
  good: '#7dff9e',
  warn: '#ffb347',
  bad: '#ff6b6b',
  logBg: 'rgba(6, 14, 26, 0.72)',
};
