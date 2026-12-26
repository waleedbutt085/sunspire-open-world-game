// Damped open-world camera with velocity look-ahead, speed zoom, horizon framing, and lock shake.

export function createCamera(x, y) {
  return {
    x,
    y,
    zoom: 1.0,
    targetZoom: 1.0,
    lookX: 0,
    lookY: 0,
    shake: 0,
    lockedView: null,
  };
}

/** Updates camera position, look-ahead, dynamic zoom, and micro-shake. */
export function updateCamera(camera, player, skiff, world, viewportW, viewportH, dt) {
  if (camera.lockedView) {
    const lv = camera.lockedView;
    camera.x = lv.x;
    camera.y = lv.y;
    camera.zoom = lv.zoom;
    camera.shake = Math.max(0, camera.shake - dt * 2.2);
    return;
  }

  const vx = player.onSkiff ? skiff.vx : player.vx;
  const vy = player.onSkiff ? skiff.vy : player.vy;
  const speed = Math.hypot(vx, vy);

  // Look ahead so the player sees upcoming landmarks, route ribbons, and canyon arches.
  const lookFactor = player.onSkiff ? 0.34 : 0.22;
  const maxLook = player.onSkiff ? 185 : 70;
  let desiredLookX = vx * lookFactor;
  let desiredLookY = vy * lookFactor;
  const lookMag = Math.hypot(desiredLookX, desiredLookY);
  if (lookMag > maxLook) {
    desiredLookX = (desiredLookX / lookMag) * maxLook;
    desiredLookY = (desiredLookY / lookMag) * maxLook;
  }
  // Bias slightly northward while sailing so the towering Sun-Observatory horizon stays dramatic.
  desiredLookY -= player.onSkiff ? 44 : 20;

  camera.lookX += (desiredLookX - camera.lookX) * Math.min(1, dt * 4.2);
  camera.lookY += (desiredLookY - camera.lookY) * Math.min(1, dt * 4.2);

  // Close intimate framing on foot (keeps Kira >= 48px tall at 1280x720), wider sweeping zoom on skiff.
  const boostPull = skiff.boostTimer > 0 ? 0.08 : 0;
  camera.targetZoom = player.onSkiff
    ? Math.max(0.68, 0.92 - (speed / 720) * 0.18 - boostPull)
    : 1.12;
  camera.zoom += (camera.targetZoom - camera.zoom) * Math.min(1, dt * 3.0);

  const targetX = (player.onSkiff ? skiff.x : player.x) + camera.lookX;
  const targetY = (player.onSkiff ? skiff.y : player.y) + camera.lookY;

  camera.x += (targetX - camera.x) * Math.min(1, dt * 6.5);
  camera.y += (targetY - camera.y) * Math.min(1, dt * 6.5);

  const halfW = viewportW / (2 * camera.zoom);
  const halfH = viewportH / (2 * camera.zoom);
  const minX = halfW * 0.72;
  const maxX = world.width - halfW * 0.72;
  // Allow peeking up to y = 140 so the sunlit northern sky horizon shows majestically behind the Spire.
  const minY = Math.max(140, halfH * 0.78);
  const maxY = world.height - halfH * 0.65;

  camera.x = Math.max(minX, Math.min(maxX, camera.x));
  camera.y = Math.max(minY, Math.min(maxY, camera.y));
  camera.shake = Math.max(0, camera.shake - dt * 2.5);
}

/** Converts screen coordinates (CSS pixels) into world coordinates. */
export function screenToWorld(camera, sx, sy, viewportW, viewportH) {
  return {
    x: (sx - viewportW * 0.5) / camera.zoom + camera.x,
    y: (sy - viewportH * 0.5) / camera.zoom + camera.y,
  };
}
