// Deterministic URL shot staging (?shot=cover|bazaar|skimmer|map&seed=N).
// Ensures crisp showcase frames rendered by the game's own code and sets window.__shotReady
// only after at least two rendered animation frames.

import { setWindOverride } from './wind.js';
import { spawnDust, spawnSpark } from './entities.js';
import { updateQuestProgress } from './quests.js';

export function getShotParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedRaw = Number(params.get('seed'));
  const seed = Number.isFinite(seedRaw) && seedRaw > 0 ? Math.floor(seedRaw) : 1;
  return { shot, seed };
}

/** Configures the exact world, entities, wind, mirrors, particles, and camera for a shot. */
export function applyShotStaging(shot, state) {
  const { world, wind, player, skiff, mirrors, shards, vistas, particles, camera, quest } = state;

  // Hide title overlay and enter active play mode cleanly.
  state.mode = 'playing';
  state.mapOpen = false;
  document.getElementById('title-overlay')?.classList.add('hidden');
  document.getElementById('pause-overlay')?.classList.add('hidden');
  document.getElementById('victory-overlay')?.classList.add('hidden');
  document.getElementById('map-overlay')?.classList.add('hidden');

  if (shot === 'cover') {
    // 1-cover.jpg: Sand-Skiff racing across the golden salt-flat in GALE toward the bronze Sun-Observatory,
    // billowing crimson sail, thick turquoise route line, dust plume, oasis & cliff arches visible!
    quest.chartPickedUp = true;
    mirrors[0].aligned = true; // West Cliff Mirror casts dramatic diagonal gold beam into the Spire!
    mirrors[0].angle = mirrors[0].targetAngle;
    mirrors[0].beamIntensity = 1;
    updateQuestProgress(state);

    state.shardsCollected = 3;
    shards[0].collected = true;
    shards[1].collected = true;
    shards[2].collected = true;
    vistas[1].discovered = true;

    setWindOverride(wind, 'GALE', -Math.PI * 0.42, 0.96, 0);

    player.onSkiff = true;
    skiff.x = 2290;
    skiff.y = 1480;
    skiff.heading = -Math.PI * 0.44;
    skiff.vx = 250;
    skiff.vy = -440;
    skiff.speed = 506;
    skiff.driftSlip = 0.52;
    skiff.sailBillow = 1.05;
    skiff.boostTimer = 0.72;
    skiff.boostCooldown = 0.4;
    player.x = skiff.x;
    player.y = skiff.y;

    // Carved twin wake tracks & lush billowing golden sand drift plume trailing behind the skiff.
    skiff.wakeLeft = [];
    skiff.wakeRight = [];
    for (let i = 0; i < 18; i++) {
      const k = 1 - i / 18;
      const wx = skiff.x - Math.cos(skiff.heading) * (i * 22);
      const wy = skiff.y - Math.sin(skiff.heading) * (i * 22);
      skiff.wakeLeft.push({ x: wx - 16, y: wy + 8, life: 0.35 + k * 0.95 });
      skiff.wakeRight.push({ x: wx + 16, y: wy - 4, life: 0.35 + k * 0.95 });
    }
    particles.dust = [];
    for (let i = 0; i < 16; i++) {
      spawnDust(
        particles,
        skiff.x - i * 16 + (i % 3) * 8,
        skiff.y + i * 22 + 6,
        -12,
        18,
        18 + i * 2.2,
        1.1,
        i % 2 === 0 ? '#f6d58b' : '#e5a454',
        0.58,
      );
    }

    camera.lockedView = { x: 2345, y: 1120, zoom: 0.62 };
    return;
  }

  if (shot === 'bazaar') {
    // 2-bazaar-on-foot.jpg: Kira on foot in cobalt cloak beside the Saffron Bazaar Arch & turquoise oasis
    // with the Wind-Chart pedestal, parked skiff nearby, outward turquoise route toward first mirror.
    quest.chartPickedUp = false;
    updateQuestProgress(state);
    setWindOverride(wind, 'BREEZE', -Math.PI * 0.18, 0.52, 0.15);

    player.onSkiff = false;
    player.x = 2328;
    player.y = 2748;
    player.facing = -Math.PI * 0.58;
    player.vx = 0;
    player.vy = 0;
    player.speed = 0;
    player.cloakTrail = [
      { x: 2340, y: 2736 },
      { x: 2354, y: 2742 },
      { x: 2368, y: 2748 },
    ];

    skiff.x = 2565;
    skiff.y = 2640;
    skiff.heading = -Math.PI * 0.62;
    skiff.vx = 0;
    skiff.vy = 0;
    skiff.speed = 0;
    skiff.sailBillow = 0.68;

    camera.lockedView = { x: 2335, y: 2710, zoom: 1.12 };
    return;
  }

  if (shot === 'skimmer') {
    // 3-skiff-gale-route.jpg: Sand-Skiff drifting along the elevated Wind-Bell Viaduct / canyon channel
    // with a blazing golden sun-beam connecting the aligned East Oasis Mirror straight to the Observatory!
    quest.chartPickedUp = true;
    mirrors[0].aligned = true;
    mirrors[0].angle = mirrors[0].targetAngle;
    mirrors[0].beamIntensity = 1;
    mirrors[2].aligned = true; // East Oasis Mirror blazing straight across the viaduct frame!
    mirrors[2].angle = mirrors[2].targetAngle;
    mirrors[2].beamIntensity = 1;
    updateQuestProgress(state);

    state.shardsCollected = 6;
    state.vistasDiscovered = 4;
    vistas[1].discovered = true;
    vistas[2].discovered = true;
    vistas[3].discovered = true;

    setWindOverride(wind, 'GALE', -Math.PI * 0.72, 0.98, 0);

    player.onSkiff = true;
    skiff.x = 3070;
    skiff.y = 1865;
    skiff.heading = -0.56;
    skiff.vx = 430;
    skiff.vy = -265;
    skiff.speed = 505;
    skiff.driftSlip = 0.76;
    skiff.sailBillow = 1.1;
    skiff.boostTimer = 0.92;
    skiff.boostCooldown = 0.25;
    player.x = skiff.x;
    player.y = skiff.y;

    // Swinging brass bells along the viaduct!
    for (const b of world.viaduct.bells) b.swung = 0.8;

    skiff.wakeLeft = [];
    skiff.wakeRight = [];
    for (let i = 0; i < 16; i++) {
      const k = 1 - i / 16;
      const wx = skiff.x - Math.cos(skiff.heading) * (i * 22);
      const wy = skiff.y - Math.sin(skiff.heading) * (i * 22);
      skiff.wakeLeft.push({ x: wx - 12, y: wy + 12, life: 0.4 + k * 0.9 });
      skiff.wakeRight.push({ x: wx + 12, y: wy - 10, life: 0.4 + k * 0.9 });
    }
    particles.dust = [];
    for (let i = 0; i < 18; i++) {
      spawnDust(
        particles,
        skiff.x - i * 19,
        skiff.y + i * 13 + 8,
        -24,
        10,
        16 + i * 2.1,
        1.1,
        i % 2 === 0 ? '#ffe092' : '#e08e44',
        0.62,
      );
    }
    for (let i = 0; i < 10; i++) {
      spawnSpark(particles, skiff.x - 20 - i * 12, skiff.y + i * 8, -40, -10, 4, 0.7, '#fff2aa');
    }

    camera.lockedView = { x: 3120, y: 1580, zoom: 0.70 };
    return;
  }

  if (shot === 'map') {
    // 4-sun-map-complete.jpg: Full-screen illustrated map over dimmed sunlit canyon,
    // all 3 aligned mirror beams converging on the Spire, route, landmarks, wind arrows & checklist ticks.
    quest.chartPickedUp = true;
    for (const m of mirrors) {
      m.aligned = true;
      m.angle = m.targetAngle;
      m.beamIntensity = 1;
    }
    updateQuestProgress(state);
    state.shardsCollected = 8;
    for (let i = 0; i < 8; i++) shards[i].collected = true;
    for (const v of vistas) v.discovered = true;
    state.vistasDiscovered = vistas.length;

    setWindOverride(wind, 'LULL', -Math.PI * 0.35, 0.14, 1.0);

    player.onSkiff = true;
    skiff.x = 2400;
    skiff.y = 1490;
    player.x = skiff.x;
    player.y = skiff.y;

    camera.lockedView = { x: 2400, y: 1120, zoom: 0.64 };
    state.mapOpen = true;
    document.getElementById('map-overlay')?.classList.remove('hidden');
  }
}
