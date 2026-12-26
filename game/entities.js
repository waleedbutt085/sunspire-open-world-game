// Pure entity factories for Kira, the Crimson Sand-Skiff, Bronze Sun-Mirrors, shards, and particles.

export function createPlayer(world) {
  return {
    x: world.spawnPlayer.x,
    y: world.spawnPlayer.y,
    vx: 0,
    vy: 0,
    facing: -Math.PI * 0.5, // Facing north toward Bazaar arch & Observatory
    stridePhase: 0,
    speed: 0,
    radius: 17,
    onSkiff: false,
    stepTimer: 0,
    cloakTrail: [
      { x: world.spawnPlayer.x, y: world.spawnPlayer.y + 8 },
      { x: world.spawnPlayer.x, y: world.spawnPlayer.y + 18 },
      { x: world.spawnPlayer.x, y: world.spawnPlayer.y + 28 },
    ],
  };
}

export function createSkiff(world) {
  return {
    x: world.spawnSkiff.x,
    y: world.spawnSkiff.y,
    vx: 0,
    vy: 0,
    heading: -Math.PI * 0.52,
    speed: 0,
    driftSlip: 0,
    sailAngle: -Math.PI * 0.45,
    sailBillow: 0.45,
    radius: 28,
    boostTimer: 0,
    boostCooldown: 0,
    wakeLeft: [],
    wakeRight: [],
    wakeTimer: 0,
  };
}

export function createMirrors(world) {
  const spire = world.landmarks.find((l) => l.id === 'observatory');
  const definitions = [
    { id: 'mirror_west', label: 'West Cliff Mirror', startOffset: -1.35 },
    { id: 'mirror_north', label: 'North Dunes Mirror', startOffset: 1.55 },
    { id: 'mirror_east', label: 'East Oasis Mirror', startOffset: 1.25 },
  ];
  return definitions.map((def) => {
    const lm = world.landmarks.find((l) => l.id === def.id);
    const targetAngle = Math.atan2(spire.y - lm.y, spire.x - lm.x);
    return {
      id: def.id,
      label: def.label,
      x: lm.x,
      y: lm.y,
      radius: lm.radius,
      targetAngle,
      angle: targetAngle + def.startOffset,
      aligned: false,
      beamIntensity: 0, // Smoothly ramps 0 -> 1 once aligned
      glowPulse: 0,
    };
  });
}

export function createShards(world) {
  return world.shardPositions.map((p, idx) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    zone: p.zone,
    collected: false,
    bobOffset: idx * 0.9,
  }));
}

export function createVistas(world) {
  return world.vistas.map((v) => ({
    ...v,
    discovered: v.id === 'vista_bazaar',
  }));
}

export function createParticlePool() {
  return {
    dust: [],
    windStreaks: [],
    sparks: [],
    toasts: [],
  };
}

/** Spawns a dust puff in world space (footsteps, skiff drift plumes, landing bursts). */
export function spawnDust(pool, x, y, vx, vy, size, life, color = '#f2ca7d', alpha = 0.65) {
  if (pool.dust.length > 260) pool.dust.shift();
  pool.dust.push({ x, y, vx, vy, size, life, maxLife: life, color, alpha });
}

/** Spawns bright golden sparks (mirror lock, shard pickup, boost flare). */
export function spawnSpark(pool, x, y, vx, vy, size, life, color = '#ffe88a') {
  if (pool.sparks.length > 160) pool.sparks.shift();
  pool.sparks.push({ x, y, vx, vy, size, life, maxLife: life, color });
}

/** Pushes a brief floating UI toast banner for landmark/quest events. */
export function pushToast(pool, title, subtitle = '', color = '#ffd46a') {
  pool.toasts.push({ title, subtitle, color, life: 3.4, maxLife: 3.4 });
  if (pool.toasts.length > 3) pool.toasts.shift();
}
