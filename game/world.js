// Deterministic Silk-Road canyon world definition for SUNSPIRE - The Saffron Steppe.
// Serves as the single source of truth for terrain rendering, collision, minimap, and full map.

export const WORLD_WIDTH = 4800;
export const WORLD_HEIGHT = 3400;
export const HORIZON_Y = 390;

export const PALETTE = {
  skyTop: '#2f6f95',
  skyMid: '#e89d64',
  skyHorizon: '#ffdca2',
  saltBase: '#e8be6c',
  saltLight: '#f6dfa4',
  saltDeep: '#cf9844',
  sandBase: '#dc9348',
  sandDune: '#cb7b36',
  terraceTop: '#e79557',
  terraceLip: '#f8be7e',
  cliffUpper: '#c65a31',
  cliffMid: '#9f3b26',
  cliffDeep: '#6c2420',
  shadowIndigo: '#241e46',
  oasisShallow: '#3fe6d3',
  oasisMid: '#12b6ae',
  oasisDeep: '#086778',
  oasisRim: '#f3d499',
  saffron: '#f59e0b',
  cream: '#fff2d0',
  crimson: '#d82638',
  cobalt: '#1c5fff',
  bronze: '#c88d32',
  bronzeBright: '#ffd46a',
  beamGold: '#ffe47d',
  routeTurquoise: '#32f2df',
};

/** Deterministic seeded PRNG (mulberry32) used for terrain details and props. */
export function createSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 2D value noise for organic canyon contours and salt crust streaks. */
export function valueNoise2D(x, y, seed = 17) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const hash = (ix, iy) => {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return (a + (b - a) * u) + (c - a + (a - b - c + d) * u) * v;
}

/** Builds the complete canonical Sunspire canyon world from an integer seed. */
export function createWorld(seed = 1) {
  const rand = createSeededRandom(seed * 9176 + 1337);

  // Primary named landmarks visible in-world, on compass, minimap, and full map.
  const landmarks = [
    {
      id: 'observatory',
      name: 'Sun-Observatory Spire',
      shortName: 'Sun-Observatory',
      kind: 'spire',
      x: 2400,
      y: 700,
      radius: 170,
      elevation: 3,
      discoverRadius: 340,
    },
    {
      id: 'bazaar',
      name: 'Saffron Bazaar Arch',
      shortName: 'Saffron Bazaar',
      kind: 'arch',
      x: 2400,
      y: 2740,
      radius: 130,
      elevation: 0,
      discoverRadius: 300,
    },
    {
      id: 'oasis_cistern',
      name: 'Turquoise Oasis Cistern',
      shortName: 'Oasis Cistern',
      kind: 'oasis',
      x: 2050,
      y: 2770,
      radius: 120,
      elevation: 0,
      discoverRadius: 270,
    },
    {
      id: 'salt_gate',
      name: 'Ochre Salt Gate',
      shortName: 'Ochre Salt Gate',
      kind: 'gate',
      x: 2400,
      y: 2050,
      radius: 115,
      elevation: 0,
      discoverRadius: 270,
    },
    {
      id: 'viaduct',
      name: 'Wind-Bell Viaduct',
      shortName: 'Wind-Bell Viaduct',
      kind: 'viaduct',
      x: 3100,
      y: 1850,
      radius: 190,
      elevation: 1,
      discoverRadius: 310,
    },
    {
      id: 'mirror_west',
      name: 'West Cliff Mirror',
      shortName: 'West Mirror',
      kind: 'mirror',
      x: 920,
      y: 1740,
      radius: 82,
      elevation: 2,
      discoverRadius: 260,
    },
    {
      id: 'mirror_north',
      name: 'North Dunes Mirror',
      shortName: 'North Mirror',
      kind: 'mirror',
      x: 2400,
      y: 1290,
      radius: 82,
      elevation: 2,
      discoverRadius: 250,
    },
    {
      id: 'mirror_east',
      name: 'East Oasis Mirror',
      shortName: 'East Mirror',
      kind: 'mirror',
      x: 3860,
      y: 1720,
      radius: 82,
      elevation: 2,
      discoverRadius: 260,
    },
  ];

  // Sweeping golden salt-flat basins where the Sand-Skiff hits maximum speed and drifts cleanly.
  const saltFlats = [
    { x: 2400, y: 2060, rx: 1080, ry: 760, rot: -0.05 },
    { x: 1620, y: 2300, rx: 560, ry: 340, rot: 0.22 },
    { x: 3200, y: 2220, rx: 640, ry: 360, rot: -0.25 },
    { x: 2400, y: 2740, rx: 720, ry: 290, rot: 0 },
    { x: 3000, y: 1520, rx: 560, ry: 320, rot: 0.28 },
    { x: 1840, y: 1480, rx: 520, ry: 290, rot: -0.22 },
  ];

  // High sandstone canyon mesas (impassable cliff walls with extruded south faces).
  const cliffs = [
    // Western canyon rim & flanking buttresses
    { id: 'rim_w1', x: 190, y: 1380, rx: 320, ry: 560, h: 118, seed: 11, rim: true },
    { id: 'rim_w2', x: 240, y: 2480, rx: 360, ry: 600, h: 105, seed: 12, rim: true },
    { id: 'butte_nw', x: 1260, y: 920, rx: 350, ry: 240, h: 112, seed: 13, rim: false },
    { id: 'butte_w_mid', x: 1420, y: 1680, rx: 135, ry: 95, h: 74, seed: 14, rim: false, arch: true },
    { id: 'butte_sw', x: 860, y: 2560, rx: 220, ry: 140, h: 86, seed: 15, rim: false },
    // Eastern canyon rim & dramatic carved spires
    { id: 'rim_e1', x: 4610, y: 1360, rx: 320, ry: 560, h: 118, seed: 21, rim: true },
    { id: 'rim_e2', x: 4560, y: 2480, rx: 360, ry: 600, h: 105, seed: 22, rim: true },
    { id: 'butte_ne', x: 3540, y: 920, rx: 340, ry: 230, h: 110, seed: 23, rim: false },
    { id: 'butte_e_mid', x: 3320, y: 2160, rx: 120, ry: 85, h: 68, seed: 24, rim: false, arch: true },
    { id: 'butte_se', x: 3980, y: 2540, rx: 230, ry: 145, h: 88, seed: 25, rim: false },
    // Northern flank ridges framing the Sun-Observatory against the horizon
    { id: 'ridge_nw', x: 1840, y: 630, rx: 280, ry: 160, h: 102, seed: 31, rim: true },
    { id: 'ridge_ne', x: 2960, y: 630, rx: 280, ry: 160, h: 102, seed: 32, rim: true },
    // Southern flanking canyon gates beside the Bazaar
    { id: 'gate_sw', x: 1520, y: 3160, rx: 340, ry: 200, h: 92, seed: 41, rim: true },
    { id: 'gate_se', x: 3280, y: 3160, rx: 340, ry: 200, h: 92, seed: 42, rim: true },
    // Iconic sculpted sandstone pillars / hoodoos
    { id: 'pillar_sw1', x: 1920, y: 2260, rx: 66, ry: 52, h: 64, seed: 51, rim: false },
    { id: 'pillar_se1', x: 2850, y: 2340, rx: 68, ry: 54, h: 66, seed: 52, rim: false },
    { id: 'pillar_nw1', x: 1960, y: 1230, rx: 62, ry: 48, h: 60, seed: 53, rim: false },
    { id: 'pillar_ne1', x: 2860, y: 1210, rx: 62, ry: 48, h: 60, seed: 54, rim: false },
  ];

  // Walkable stepped sandstone terraces supporting the Observatory and the Three Sun-Mirrors.
  const terraces = [
    { id: 'terrace_spire', x: 2400, y: 740, rx: 410, ry: 250, h: 36 },
    { id: 'terrace_west', x: 920, y: 1740, rx: 290, ry: 230, h: 28 },
    { id: 'terrace_north', x: 2400, y: 1290, rx: 260, ry: 175, h: 24 },
    { id: 'terrace_east', x: 3860, y: 1720, rx: 290, ry: 225, h: 28 },
  ];

  // Glowing turquoise oasis pools (water colliders with walkable stone coping rims).
  const oases = [
    { id: 'oasis_cistern', x: 2040, y: 2770, rx: 112, ry: 74, kind: 'cistern' },
    { id: 'oasis_west', x: 1280, y: 2340, rx: 118, ry: 72, kind: 'pool' },
    { id: 'oasis_east', x: 3760, y: 2010, rx: 132, ry: 80, kind: 'pool' },
    { id: 'oasis_north_e', x: 3060, y: 1160, rx: 100, ry: 60, kind: 'pool' },
    { id: 'oasis_south_e', x: 2820, y: 2790, rx: 94, ry: 58, kind: 'pool' },
    { id: 'oasis_cover_pool', x: 2020, y: 2210, rx: 88, ry: 48, kind: 'pool' },
  ];

  // Natural sandstone rock arches you can drive or walk right beneath.
  const arches = [
    { id: 'bazaar_arch', x: 2400, y: 2730, span: 158, height: 118, angle: 0, kind: 'bazaar' },
    { id: 'salt_gate', x: 2400, y: 2050, span: 178, height: 132, angle: 0, kind: 'gate' },
    { id: 'west_canyon_arch', x: 1560, y: 2090, span: 140, height: 96, angle: -0.35, kind: 'natural' },
    { id: 'east_canyon_arch', x: 3340, y: 1960, span: 146, height: 98, angle: 0.3, kind: 'natural' },
  ];

  // Elevated Wind-Bell Viaduct crossing the eastern canyon channel.
  const viaduct = {
    id: 'wind_bell_viaduct',
    x1: 2710,
    y1: 2110,
    x2: 3500,
    y2: 1590,
    width: 124,
    arches: 5,
    bells: [
      { t: 0.16, swung: 0, lastChime: -10 },
      { t: 0.33, swung: 0, lastChime: -10 },
      { t: 0.50, swung: 0, lastChime: -10 },
      { t: 0.67, swung: 0, lastChime: -10 },
      { t: 0.84, swung: 0, lastChime: -10 },
    ],
  };

  // Shimmering stepped salt-bridges that clear out of the dust during LULL.
  const miragePaths = [
    {
      id: 'mirage_west',
      name: 'West Prism Cause-Step',
      x1: 1620,
      y1: 1850,
      x2: 1140,
      y2: 1760,
      width: 68,
    },
    {
      id: 'mirage_east',
      name: 'Oasis Mirror Ledge',
      x1: 3250,
      y1: 2290,
      x2: 3650,
      y2: 1870,
      width: 68,
    },
    {
      id: 'mirage_north',
      name: 'North Crest Steps',
      x1: 2160,
      y1: 1660,
      x2: 2310,
      y2: 1380,
      width: 68,
    },
  ];

  // Saffron Bazaar market stalls & spice carpets around the starting hub.
  const stalls = [
    { x: 2205, y: 2710, w: 68, h: 42, color: PALETTE.saffron, accent: PALETTE.cream },
    { x: 2595, y: 2710, w: 68, h: 42, color: PALETTE.crimson, accent: PALETTE.cream },
    { x: 2245, y: 2860, w: 62, h: 38, color: '#e46c2b', accent: '#ffe7aa' },
    { x: 2555, y: 2860, w: 62, h: 38, color: PALETTE.cobalt, accent: PALETTE.cream },
    { x: 2150, y: 2635, w: 54, h: 34, color: PALETTE.saffron, accent: PALETTE.crimson },
  ];

  // Wind-Chart pedestal beside the Bazaar arch and Turquoise Oasis Cistern.
  const chartPedestal = { x: 2285, y: 2705, radius: 26 };

  // Hand-placed scenic palm trees hugging oasis margins + wind-carved banner poles.
  const palms = [];
  for (const oasis of oases) {
    const count = oasis.kind === 'cistern' ? 6 : 5;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand() * 0.45;
      const px = oasis.x + Math.cos(a) * (oasis.rx + 20 + rand() * 24);
      const py = oasis.y + Math.sin(a) * (oasis.ry + 18 + rand() * 20);
      palms.push({ x: px, y: py, height: 34 + rand() * 18, phase: rand() * Math.PI * 2 });
    }
  }

  const banners = [
    { x: 2292, y: 2750, color: PALETTE.crimson, height: 64 },
    { x: 2508, y: 2750, color: PALETTE.cobalt, height: 64 },
    { x: 2260, y: 2050, color: PALETTE.saffron, height: 74 },
    { x: 2540, y: 2050, color: PALETTE.crimson, height: 74 },
    { x: 2720, y: 2140, color: PALETTE.saffron, height: 58 },
    { x: 3480, y: 1620, color: PALETTE.cobalt, height: 58 },
    { x: 2240, y: 820, color: PALETTE.saffron, height: 68 },
    { x: 2560, y: 820, color: PALETTE.saffron, height: 68 },
    { x: 840, y: 1790, color: PALETTE.crimson, height: 56 },
    { x: 3940, y: 1770, color: PALETTE.cobalt, height: 56 },
  ];

  // Scattered canyon boulders, carved obelisks, and salt cairns (visual depth + subtle framing).
  const props = [];
  for (let i = 0; i < 110; i++) {
    const px = 380 + rand() * (WORLD_WIDTH - 760);
    const py = 520 + rand() * (WORLD_HEIGHT - 800);
    // Keep main highway and Bazaar clear so driving stays wide and joyful.
    if (Math.abs(px - 2400) < 220 && py > 920 && py < 2920) continue;
    if (Math.hypot(px - 2400, py - 2740) < 340) continue;
    if (Math.hypot(px - 2400, py - 720) < 420) continue;
    if (pointInAnyOasis(oases, px, py, 36)) continue;
    if (pointInAnyCliff(cliffs, px, py, 24)) continue;
    const kind = rand() < 0.24 ? 'cairn' : rand() < 0.55 ? 'rock' : 'shrub';
    props.push({
      x: px,
      y: py,
      size: kind === 'cairn' ? 14 + rand() * 8 : kind === 'rock' ? 12 + rand() * 16 : 9 + rand() * 9,
      kind,
      rot: rand() * Math.PI * 2,
    });
  }

  // 10 collectible Sun-Shards placed on main highways, oasis docks, viaduct, and mirage routes.
  const shardPositions = [
    { id: 'shard_1', x: 2400, y: 2400, zone: 'Salt Approach' },
    { id: 'shard_2', x: 1850, y: 2560, zone: 'Cistern Trail' },
    { id: 'shard_3', x: 1380, y: 2210, zone: 'Western Pool' },
    { id: 'shard_4', x: 1410, y: 1810, zone: 'West Prism Step' },
    { id: 'shard_5', x: 1790, y: 1490, zone: 'Dune Crest' },
    { id: 'shard_6', x: 2245, y: 1500, zone: 'North Crest Steps' },
    { id: 'shard_7', x: 3000, y: 1920, zone: 'Wind-Bell Viaduct' },
    { id: 'shard_8', x: 3320, y: 1710, zone: 'Bell Span' },
    { id: 'shard_9', x: 3480, y: 2050, zone: 'Oasis Mirror Ledge' },
    { id: 'shard_10', x: 3060, y: 1290, zone: 'Northern Spring' },
  ];

  // 6 panoramic vista discoveries rewarding exploration off the main axis.
  const vistas = [
    { id: 'vista_bazaar', name: 'Bazaar Archway', x: 2400, y: 2740, radius: 220 },
    { id: 'vista_gate', name: 'Ochre Salt Gate', x: 2400, y: 2050, radius: 220 },
    { id: 'vista_viaduct', name: 'Wind-Bell Span', x: 3100, y: 1850, radius: 230 },
    { id: 'vista_west_pool', name: 'Sinkhole Oasis', x: 1280, y: 2340, radius: 230 },
    { id: 'vista_north_spring', name: 'High Dune Spring', x: 3060, y: 1160, radius: 230 },
    { id: 'vista_spire', name: 'Sun-Observatory Plaza', x: 2400, y: 780, radius: 260 },
  ];

  // Contour rings for stylized topographic elevation lines on terrain & illustrated map.
  const contourBands = [
    { x: 2400, y: 2000, rx: 1850, ry: 1220, label: '0m' },
    { x: 2400, y: 1960, rx: 1480, ry: 980, label: '20m' },
    { x: 2400, y: 1920, rx: 1100, ry: 720, label: '40m' },
  ];

  return {
    seed,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    horizonY: HORIZON_Y,
    landmarks,
    saltFlats,
    cliffs,
    terraces,
    oases,
    arches,
    viaduct,
    miragePaths,
    stalls,
    chartPedestal,
    palms,
    banners,
    props,
    shardPositions,
    vistas,
    contourBands,
    spawnPlayer: { x: 2340, y: 2775 },
    spawnSkiff: { x: 2545, y: 2585 },
  };
}

/** Checks whether a point lies inside an ellipse with optional rotation and padding. */
export function pointInEllipse(px, py, cx, cy, rx, ry, rot = 0, pad = 0) {
  const dx = px - cx;
  const dy = py - cy;
  const c = Math.cos(-rot);
  const s = Math.sin(-rot);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const erx = Math.max(1, rx + pad);
  const ery = Math.max(1, ry + pad);
  return (lx * lx) / (erx * erx) + (ly * ly) / (ery * ery) <= 1;
}

export function pointInAnyOasis(oases, x, y, pad = 0) {
  for (const o of oases) {
    if (pointInEllipse(x, y, o.x, o.y, o.rx, o.ry, 0, pad)) return o;
  }
  return null;
}

export function pointInAnyCliff(cliffs, x, y, pad = 0) {
  for (const c of cliffs) {
    if (pointInEllipse(x, y, c.x, c.y, c.rx, c.ry, 0, pad)) return c;
  }
  return null;
}

/** Distance from point (px, py) to segment (x1, y1)-(x2, y2), returning dist and parameter t. */
export function pointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return { dist: Math.hypot(px - x1, py - y1), t: 0, x: x1, y: y1 };
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const sx = x1 + t * dx;
  const sy = y1 + t * dy;
  return { dist: Math.hypot(px - sx, py - sy), t, x: sx, y: sy };
}

/** Returns the dominant ground surface type under world point (x, y). */
export function getSurfaceAt(world, x, y, mirageActive = false) {
  if (mirageActive) {
    for (const m of world.miragePaths) {
      if (pointToSegment(x, y, m.x1, m.y1, m.x2, m.y2).dist <= m.width * 0.56) {
        return 'mirage';
      }
    }
  }
  if (pointToSegment(x, y, world.viaduct.x1, world.viaduct.y1, world.viaduct.x2, world.viaduct.y2).dist <= world.viaduct.width * 0.52) {
    return 'viaduct';
  }
  if (pointInEllipse(x, y, 2400, 720, 240, 175)) return 'plaza';
  for (const t of world.terraces) {
    if (pointInEllipse(x, y, t.x, t.y, t.rx, t.ry)) return 'terrace';
  }
  if (pointInAnyOasis(world.oases, x, y, -4)) return 'oasis';
  for (const f of world.saltFlats) {
    if (pointInEllipse(x, y, f.x, f.y, f.rx, f.ry, f.rot)) return 'salt';
  }
  return 'sand';
}

/** Returns the landmark object matching an id. */
export function getLandmarkById(world, id) {
  return world.landmarks.find((l) => l.id === id) ?? null;
}

/** Smoothly pushes an entity circle (x, y, radius) out of cliffs, oasis water, and canyon bounds. */
export function resolveWorldCollisions(world, x, y, radius) {
  let nx = Math.max(240 + radius, Math.min(world.width - 240 - radius, x));
  let ny = Math.max(540 + radius, Math.min(world.height - 200 - radius, y));
  let collided = nx !== x || ny !== y;

  // Push out of solid sandstone cliffs.
  for (const c of world.cliffs) {
    const rx = c.rx + radius;
    const ry = c.ry + radius;
    const dx = nx - c.x;
    const dy = ny - c.y;
    const dNorm = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
    if (dNorm < 1) {
      const len = Math.sqrt(dNorm) || 0.001;
      nx = c.x + (dx / len) * 1.004;
      ny = c.y + (dy / len) * 1.004;
      collided = true;
    }
  }

  // Push out of deep turquoise oasis basins so player & skiff skirt the stone coping rim.
  for (const o of world.oases) {
    const rx = o.rx + radius * 0.65;
    const ry = o.ry + radius * 0.65;
    const dx = nx - o.x;
    const dy = ny - o.y;
    const dNorm = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
    if (dNorm < 1) {
      const len = Math.sqrt(dNorm) || 0.001;
      nx = o.x + (dx / len) * 1.006;
      ny = o.y + (dy / len) * 1.006;
      collided = true;
    }
  }

  // Arch pillar bases: let player & skiff sail cleanly through the open arch center!
  for (const a of world.arches) {
    const cos = Math.cos(a.angle);
    const sin = Math.sin(a.angle);
    const half = a.span * 0.56;
    for (const side of [-1, 1]) {
      const px = a.x + cos * half * side;
      const py = a.y + sin * half * side;
      const pr = 26 + radius;
      const dx = nx - px;
      const dy = ny - py;
      const dist = Math.hypot(dx, dy);
      if (dist < pr) {
        const inv = dist > 0.001 ? 1 / dist : 1;
        nx = px + dx * inv * pr;
        ny = py + dy * inv * pr;
        collided = true;
      }
    }
  }

  return { x: nx, y: ny, collided };
}
