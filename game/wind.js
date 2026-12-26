// Rotating 3-minute Wind-Shift Cycle driving sails, dust, banners, bells, and lull salt-paths.

export const WIND_CYCLE_SECONDS = 180;

export function createWindState() {
  return {
    cycleTime: 18, // Starts in a breezy sunrise moment before escalating into GALE
    angle: -Math.PI * 0.62, // Direction wind blows TOWARD (radians, canvas +x right, +y down)
    speed: 0.58, // Normalized 0..1
    state: 'BREEZE', // 'GALE' | 'BREEZE' | 'LULL'
    mirageClarity: 0, // 0 = dust-veiled, 1 = crisp walkable salt-bridge
    gustPhase: 0,
    lockedOverride: null,
  };
}

/** Updates wind angle, state, strength, and lull mirage clarity along the 180s cycle. */
export function updateWind(wind, dt) {
  if (wind.lockedOverride) {
    const ov = wind.lockedOverride;
    wind.angle = ov.angle;
    wind.speed = ov.speed;
    wind.state = ov.state;
    wind.mirageClarity = ov.mirageClarity;
    wind.gustPhase += dt * (wind.state === 'GALE' ? 6.2 : wind.state === 'BREEZE' ? 3.0 : 1.2);
    return;
  }

  wind.cycleTime = (wind.cycleTime + dt) % WIND_CYCLE_SECONDS;
  const phase = wind.cycleTime / WIND_CYCLE_SECONDS; // 0..1 across 3 minutes

  // Wind swings smoothly around the compass with subtle organic sway.
  wind.angle = -Math.PI * 0.72 + phase * Math.PI * 2 + Math.sin(phase * Math.PI * 6) * 0.22;
  wind.gustPhase += dt * 3.1;

  // Cycle breakdown: 0..0.38 BREEZE, 0.38..0.72 GALE, 0.72..1.00 LULL (clears mirage paths).
  let targetSpeed;
  if (phase < 0.32) {
    wind.state = 'BREEZE';
    targetSpeed = 0.48 + Math.sin(phase * Math.PI * 4) * 0.08;
  } else if (phase < 0.68) {
    wind.state = 'GALE';
    targetSpeed = 0.88 + Math.sin(wind.gustPhase * 1.4) * 0.10;
  } else if (phase < 0.76) {
    wind.state = 'BREEZE';
    targetSpeed = 0.36;
  } else {
    wind.state = 'LULL';
    targetSpeed = 0.11 + Math.sin(wind.gustPhase * 0.7) * 0.03;
  }

  wind.speed += (Math.max(0.06, Math.min(1, targetSpeed)) - wind.speed) * Math.min(1, dt * 1.8);
  const targetClarity = wind.state === 'LULL' ? 1 : wind.state === 'BREEZE' && phase > 0.71 ? 0.55 : 0;
  wind.mirageClarity += (targetClarity - wind.mirageClarity) * Math.min(1, dt * 1.4);
}

/** Forces a crisp deterministic wind snapshot for shot staging. */
export function setWindOverride(wind, state, angle, speed, mirageClarity = 0) {
  wind.lockedOverride = { state, angle, speed, mirageClarity };
  wind.state = state;
  wind.angle = angle;
  wind.speed = speed;
  wind.mirageClarity = mirageClarity;
}

/** Returns unit vector pointing in the direction the wind blows toward. */
export function getWindVector(wind) {
  return { x: Math.cos(wind.angle), y: Math.sin(wind.angle) };
}

/** Alignment dot product (-1 headwind, +1 pure tailwind) relative to a heading angle. */
export function getTailwindFactor(wind, heading) {
  return Math.cos(heading - wind.angle);
}

/** Seconds remaining until the next wind state transition. */
export function getSecondsToNextShift(wind) {
  const phase = wind.cycleTime / WIND_CYCLE_SECONDS;
  let nextMark = 0.32;
  if (phase >= 0.32 && phase < 0.68) nextMark = 0.68;
  else if (phase >= 0.68 && phase < 0.76) nextMark = 0.76;
  else if (phase >= 0.76) nextMark = 1.0;
  return Math.max(0, Math.round((nextMark - phase) * WIND_CYCLE_SECONDS));
}

/** Compass cardinal label for where wind is blowing TOWARD. */
export function getWindCompassLabel(angle) {
  const deg = (((angle * 180) / Math.PI) + 90 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}
