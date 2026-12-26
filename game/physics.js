// Movement, drifting vehicle physics, wind interactions, mirage shortcuts, and world triggers.

import { getSurfaceAt, pointToSegment, resolveWorldCollisions } from './world.js';
import { getTailwindFactor, getWindVector } from './wind.js';
import { pushToast, spawnDust, spawnSpark } from './entities.js';

/** Shortest signed angle difference from a to b in [-PI, PI]. */
export function wrapAngleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Updates Kira or the Sand-Skiff depending on current mode, plus wind-driven particles & triggers. */
export function stepSimulation(state, input, audio, dt) {
  const { world, wind, player, skiff, mirrors, shards, vistas, particles } = state;

  // Update boost timers
  if (skiff.boostTimer > 0) skiff.boostTimer = Math.max(0, skiff.boostTimer - dt);
  if (skiff.boostCooldown > 0) skiff.boostCooldown = Math.max(0, skiff.boostCooldown - dt);

  const windVec = getWindVector(wind);
  const mirageActive = wind.mirageClarity > 0.45;

  // Compute movement vector from WASD/Arrows or active mouse steer target.
  let moveX = input.moveX;
  let moveY = input.moveY;
  if (Math.abs(moveX) < 0.01 && Math.abs(moveY) < 0.01 && input.pointerTarget) {
    const activeX = player.onSkiff ? skiff.x : player.x;
    const activeY = player.onSkiff ? skiff.y : player.y;
    const dx = input.pointerTarget.x - activeX;
    const dy = input.pointerTarget.y - activeY;
    const dist = Math.hypot(dx, dy);
    if (dist > 34) {
      moveX = dx / dist;
      moveY = dy / dist;
    } else {
      input.pointerTarget = null;
    }
  }
  const moveLen = Math.hypot(moveX, moveY);
  if (moveLen > 1) {
    moveX /= moveLen;
    moveY /= moveLen;
  }

  if (player.onSkiff) {
    stepSkiff(state, moveX, moveY, windVec, mirageActive, audio, dt);
    player.x = skiff.x;
    player.y = skiff.y;
    player.facing = skiff.heading;
    player.speed = skiff.speed;
  } else {
    stepPlayerOnFoot(state, moveX, moveY, windVec, mirageActive, audio, dt);
    // Keep moored skiff gently settled with sail fluttering in wind.
    skiff.vx *= Math.pow(0.08, dt);
    skiff.vy *= Math.pow(0.08, dt);
    skiff.speed = Math.hypot(skiff.vx, skiff.vy);
  }

  // Update dynamic sail angle & billow even when parked (shows live Wind-Shift!).
  const targetSail = wind.angle + (player.onSkiff ? wrapAngleDiff(wind.angle, skiff.heading) * 0.25 : 0);
  skiff.sailAngle += wrapAngleDiff(skiff.sailAngle, targetSail) * Math.min(1, dt * 4.5);
  const billowTarget = 0.22 + wind.speed * 0.72 + (skiff.boostTimer > 0 ? 0.35 : 0);
  skiff.sailBillow += (billowTarget - skiff.sailBillow) * Math.min(1, dt * 5);

  // Wind-Bell Viaduct chimes as player or skiff sweeps near hanging brass bells.
  checkViaductBells(world, player, skiff, state.time, audio, particles);

  // Check shard pickups & vista discoveries.
  checkCollectibles(world, player, shards, vistas, state, audio, particles);

  // Smooth mirror beam glow interpolation.
  for (const m of mirrors) {
    const targetBeam = m.aligned ? 1 : 0;
    m.beamIntensity += (targetBeam - m.beamIntensity) * Math.min(1, dt * 3.0);
    m.glowPulse += dt * (m.aligned ? 3.2 : 1.5);
  }

  // Update particles & toasts.
  stepParticles(particles, windVec, wind, dt);
}

function stepPlayerOnFoot(state, moveX, moveY, windVec, mirageActive, audio, dt) {
  const { world, player, particles, wind } = state;
  const surface = getSurfaceAt(world, player.x, player.y, mirageActive);

  let maxSpeed = 248;
  let accel = 1120;
  let friction = 9.2;
  if (surface === 'salt' || surface === 'plaza') maxSpeed = 262;
  else if (surface === 'mirage') maxSpeed = 286; // Swift shimmering lull shortcuts
  else if (surface === 'terrace') maxSpeed = 232; // Slight slope weight on sandstone
  else if (surface === 'sand') maxSpeed = 216;

  // Mild wind nudge gives the world physical weight without fighting the player.
  const gustPush = wind.state === 'GALE' ? 28 : 0;
  const targetVx = moveX * maxSpeed + windVec.x * gustPush;
  const targetVy = moveY * maxSpeed + windVec.y * gustPush;

  if (Math.hypot(moveX, moveY) > 0.05) {
    player.vx += (targetVx - player.vx) * Math.min(1, (accel / maxSpeed) * dt);
    player.vy += (targetVy - player.vy) * Math.min(1, (accel / maxSpeed) * dt);
    const goalFacing = Math.atan2(moveY, moveX);
    player.facing += wrapAngleDiff(player.facing, goalFacing) * Math.min(1, dt * 11);
  } else {
    player.vx *= Math.exp(-friction * dt);
    player.vy *= Math.exp(-friction * dt);
  }

  const nextX = player.x + player.vx * dt;
  const nextY = player.y + player.vy * dt;
  const col = resolveWorldCollisions(world, nextX, nextY, player.radius);
  player.x = col.x;
  player.y = col.y;
  player.speed = Math.hypot(player.vx, player.vy);

  if (player.speed > 26) {
    player.stridePhase += dt * (player.speed * 0.048);
    player.stepTimer -= dt;
    if (player.stepTimer <= 0) {
      player.stepTimer = 0.25;
      const spread = (Math.sin(player.stridePhase * 3) * 0.5) * 8;
      spawnDust(
        particles,
        player.x - Math.cos(player.facing) * 8 + spread,
        player.y + 8,
        -player.vx * 0.14 + windVec.x * 18,
        -player.vy * 0.14 + windVec.y * 18,
        6 + Math.random() * 5,
        0.55,
        surface === 'mirage' ? '#8bf8ec' : '#efd295',
        0.55,
      );
      audio?.playFootstep?.(surface);
    }
  } else {
    player.stepTimer = 0.06;
  }

  // Flowing cobalt cloak trail lags naturally behind movement & snaps into live wind!
  let prevX = player.x - Math.cos(player.facing) * 4;
  let prevY = player.y - 12;
  for (let i = 0; i < player.cloakTrail.length; i++) {
    const node = player.cloakTrail[i];
    const desiredX = prevX + windVec.x * (7 + wind.speed * 11) - Math.cos(player.facing) * 5;
    const desiredY = prevY + windVec.y * (5 + wind.speed * 7) + 4;
    node.x += (desiredX - node.x) * Math.min(1, dt * 11);
    node.y += (desiredY - node.y) * Math.min(1, dt * 11);
    prevX = node.x;
    prevY = node.y;
  }
}

function stepSkiff(state, moveX, moveY, windVec, mirageActive, audio, dt) {
  const { world, skiff, wind, particles } = state;
  const surface = getSurfaceAt(world, skiff.x, skiff.y, mirageActive);
  const tailwind = getTailwindFactor(wind, skiff.heading); // -1..1
  const windBonus = tailwind > 0 ? wind.speed * tailwind * (wind.state === 'GALE' ? 235 : 95) : wind.speed * tailwind * 45;

  let baseTop = 435;
  if (surface === 'salt' || surface === 'viaduct') baseTop = 515;
  else if (surface === 'mirage') baseTop = 535;
  else if (surface === 'sand' || surface === 'terrace') baseTop = 365;

  const boostBonus = skiff.boostTimer > 0 ? 275 : 0;
  const maxSpeed = baseTop + windBonus + boostBonus;

  const inputLen = Math.hypot(moveX, moveY);
  if (inputLen > 0.08) {
    const targetHeading = Math.atan2(moveY, moveX);
    const diff = wrapAngleDiff(skiff.heading, targetHeading);
    const turnRate = 3.9 + (surface === 'salt' ? 0.45 : 0);
    skiff.heading += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff * 4.8 * dt));
    const thrust = (560 + (skiff.boostTimer > 0 ? 520 : 0) + Math.max(0, windBonus * 0.9)) * inputLen;
    skiff.vx += Math.cos(skiff.heading) * thrust * dt;
    skiff.vy += Math.sin(skiff.heading) * thrust * dt;
  }

  // Decompose velocity into forward & lateral components for signature smooth salt-flat drifting.
  const fx = Math.cos(skiff.heading);
  const fy = Math.sin(skiff.heading);
  const rx = -fy;
  const ry = fx;

  let forward = skiff.vx * fx + skiff.vy * fy;
  let lateral = skiff.vx * rx + skiff.vy * ry;

  // Low lateral damping on salt-flats lets the crimson Sand-Skiff sweep wide golden drifts!
  const lateralGrip = surface === 'salt' ? 2.15 : surface === 'viaduct' ? 3.2 : 3.8;
  const forwardDrag = inputLen > 0.08 ? 0.85 : 1.75;
  forward *= Math.exp(-forwardDrag * dt);
  lateral *= Math.exp(-lateralGrip * dt);

  if (forward > maxSpeed) forward += (maxSpeed - forward) * Math.min(1, dt * 4);
  if (forward < -140) forward = -140;

  skiff.vx = fx * forward + rx * lateral;
  skiff.vy = fy * forward + ry * lateral;
  skiff.speed = Math.hypot(skiff.vx, skiff.vy);
  skiff.driftSlip = Math.min(1, Math.abs(lateral) / 145);

  const nextX = skiff.x + skiff.vx * dt;
  const nextY = skiff.y + skiff.vy * dt;
  const col = resolveWorldCollisions(world, nextX, nextY, skiff.radius);
  if (col.collided) {
    skiff.vx *= 0.65;
    skiff.vy *= 0.65;
  }
  skiff.x = col.x;
  skiff.y = col.y;

  // Record twin runner wake tracks and spawn thick golden sand plumes on speed & drift.
  skiff.wakeTimer -= dt;
  if (skiff.speed > 70 && skiff.wakeTimer <= 0) {
    skiff.wakeTimer = 0.032;
    const outX = rx * 17;
    const outY = ry * 17;
    const backX = -fx * 22;
    const backY = -fy * 22;
    skiff.wakeLeft.push({ x: skiff.x + backX - outX, y: skiff.y + backY - outY, life: 1.4 });
    skiff.wakeRight.push({ x: skiff.x + backX + outX, y: skiff.y + backY + outY, life: 1.4 });
    if (skiff.wakeLeft.length > 42) skiff.wakeLeft.shift();
    if (skiff.wakeRight.length > 42) skiff.wakeRight.shift();

    const plumeCount = skiff.driftSlip > 0.25 || skiff.boostTimer > 0 ? 2 : 1;
    for (let i = 0; i < plumeCount; i++) {
      const side = i === 0 ? -1 : 1;
      spawnDust(
        particles,
        skiff.x + backX + rx * (14 * side),
        skiff.y + backY + ry * (14 * side),
        -skiff.vx * 0.22 + rx * lateral * 0.35 + windVec.x * 48,
        -skiff.vy * 0.22 + ry * lateral * 0.35 + windVec.y * 48,
        12 + skiff.speed * 0.03 + skiff.driftSlip * 12,
        0.72 + Math.random() * 0.35,
        surface === 'mirage' ? '#8bf8ec' : i % 2 === 0 ? '#f4cd7c' : '#e49f4f',
        0.48 + skiff.driftSlip * 0.25,
      );
    }
    if (skiff.driftSlip > 0.38) audio?.playDriftTick?.();
  }

  // Decay runner wake ribbons.
  for (const w of skiff.wakeLeft) w.life -= dt;
  for (const w of skiff.wakeRight) w.life -= dt;
  while (skiff.wakeLeft.length > 0 && skiff.wakeLeft[0].life <= 0) skiff.wakeLeft.shift();
  while (skiff.wakeRight.length > 0 && skiff.wakeRight[0].life <= 0) skiff.wakeRight.shift();
}

/** Triggers the Space wind-gust boost on the Sand-Skiff (or a quick hop dash on foot). */
export function triggerWindBoost(state, camera, audio) {
  const { player, skiff, particles, wind } = state;
  if (!player.onSkiff) {
    // Crisp breeze-assisted dash step on foot.
    player.vx += Math.cos(player.facing) * 280;
    player.vy += Math.sin(player.facing) * 280;
    spawnDust(particles, player.x, player.y + 8, -Math.cos(player.facing) * 70, -Math.sin(player.facing) * 70, 14, 0.5, '#ffe7a6', 0.7);
    audio?.playFootstep?.('salt');
    return true;
  }
  if (skiff.boostCooldown > 0) return false;
  skiff.boostTimer = 1.25;
  skiff.boostCooldown = 2.6;
  const gustStrength = wind.state === 'GALE' ? 390 : 300;
  skiff.vx += Math.cos(skiff.heading) * gustStrength;
  skiff.vy += Math.sin(skiff.heading) * gustStrength;
  camera.shake = Math.max(camera.shake, 0.48);
  for (let i = 0; i < 14; i++) {
    const spread = (Math.random() - 0.5) * 0.9;
    const ang = skiff.heading + Math.PI + spread;
    spawnSpark(
      particles,
      skiff.x + Math.cos(ang) * 24,
      skiff.y + Math.sin(ang) * 24,
      Math.cos(ang) * (160 + Math.random() * 140),
      Math.sin(ang) * (160 + Math.random() * 140),
      3 + Math.random() * 3,
      0.45,
      '#fff0b0',
    );
  }
  audio?.playBoost?.();
  return true;
}

/** Boards or dismounts the crimson Sand-Skiff when close enough. */
export function tryToggleMount(state, audio) {
  const { player, skiff, particles } = state;
  if (player.onSkiff) {
    player.onSkiff = false;
    player.x = skiff.x - Math.cos(skiff.heading) * 42;
    player.y = skiff.y - Math.sin(skiff.heading) * 42 + 12;
    player.vx = 0;
    player.vy = 0;
    pushToast(particles, 'On Foot', 'Explore terraces & lull salt-paths', '#55f0df');
    audio?.playMount?.(false);
    return true;
  }
  if (Math.hypot(player.x - skiff.x, player.y - skiff.y) <= 105) {
    player.onSkiff = true;
    player.x = skiff.x;
    player.y = skiff.y;
    pushToast(particles, 'Sand-Skiff Boarded', 'Hold Space for wind-gust boost', '#ffd46a');
    audio?.playMount?.(true);
    return true;
  }
  return false;
}

function checkViaductBells(world, player, skiff, time, audio, particles) {
  const v = world.viaduct;
  const x = player.onSkiff ? skiff.x : player.x;
  const y = player.onSkiff ? skiff.y : player.y;
  for (const bell of v.bells) {
    const bx = v.x1 + (v.x2 - v.x1) * bell.t;
    const by = v.y1 + (v.y2 - v.y1) * bell.t;
    const dist = Math.hypot(x - bx, y - by);
    if (dist < 110 && time - bell.lastChime > 1.8) {
      bell.lastChime = time;
      bell.swung = 1;
      audio?.playWindBell?.();
      spawnSpark(particles, bx, by - 26, 0, -24, 5, 0.7, '#ffd76a');
    }
    bell.swung *= 0.94;
  }
}

function checkCollectibles(world, player, shards, vistas, state, audio, particles) {
  const pickupRadius = player.onSkiff ? 54 : 38;
  for (const shard of shards) {
    if (shard.collected) continue;
    if (Math.hypot(player.x - shard.x, player.y - shard.y) <= pickupRadius) {
      shard.collected = true;
      state.shardsCollected += 1;
      audio?.playShard?.();
      pushToast(particles, 'Sun-Shard Found', `${shard.zone} (${state.shardsCollected}/${shards.length})`, '#ffe47d');
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        spawnSpark(particles, shard.x, shard.y, Math.cos(a) * 140, Math.sin(a) * 140, 4, 0.7, '#ffe47d');
      }
    }
  }

  for (const vista of vistas) {
    if (vista.discovered) continue;
    if (Math.hypot(player.x - vista.x, player.y - vista.y) <= vista.radius) {
      vista.discovered = true;
      state.vistasDiscovered += 1;
      audio?.playVista?.();
      pushToast(particles, `Vista Discovered`, vista.name, '#4cf3e0');
    }
  }
}

function stepParticles(particles, windVec, wind, dt) {
  for (let i = particles.dust.length - 1; i >= 0; i--) {
    const p = particles.dust[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.dust.splice(i, 1);
      continue;
    }
    p.x += (p.vx + windVec.x * wind.speed * 42) * dt;
    p.y += (p.vy + windVec.y * wind.speed * 42) * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy *= Math.exp(-2.2 * dt);
    p.size += dt * 18;
  }

  for (let i = particles.sparks.length - 1; i >= 0; i--) {
    const s = particles.sparks[i];
    s.life -= dt;
    if (s.life <= 0) {
      particles.sparks.splice(i, 1);
      continue;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= Math.exp(-2.5 * dt);
    s.vy *= Math.exp(-2.5 * dt);
  }

  for (let i = particles.toasts.length - 1; i >= 0; i--) {
    const t = particles.toasts[i];
    t.life -= dt;
    if (t.life <= 0) particles.toasts.splice(i, 1);
  }
}
