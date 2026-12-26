// Quest chain ("Light the Three Sun-Mirrors"), interact prompts, and terrain-aware dashed route line.

import { getLandmarkById } from './world.js';
import { pushToast, spawnSpark } from './entities.js';

export function createQuestState() {
  return {
    chartPickedUp: false,
    mirrorsAligned: 0,
    spireLit: false,
    completed: false,
    activeTargetId: 'chart',
  };
}

/** Finds the closest valid interactive prompt near Kira or the Sand-Skiff. */
export function getNearbyPrompt(state) {
  const { world, quest, player, skiff, mirrors } = state;
  const px = player.x;
  const py = player.y;

  if (!quest.chartPickedUp && Math.hypot(px - world.chartPedestal.x, py - world.chartPedestal.y) <= 115) {
    return { key: 'E', action: 'chart', label: 'Take Wind-Chart', x: world.chartPedestal.x, y: world.chartPedestal.y - 52 };
  }

  for (const m of mirrors) {
    if (!m.aligned && Math.hypot(px - m.x, py - m.y) <= 145) {
      return { key: 'E', action: 'mirror', mirrorId: m.id, label: `Align ${m.label.replace(' Mirror', '')}`, x: m.x, y: m.y - 84 };
    }
  }

  const spire = getLandmarkById(world, 'observatory');
  if (quest.mirrorsAligned >= 3 && !quest.completed && Math.hypot(px - spire.x, py - spire.y) <= 200) {
    return { key: 'E', action: 'spire', label: 'Enter Sun-Observatory', x: spire.x, y: spire.y - 115 };
  }

  if (!player.onSkiff && Math.hypot(px - skiff.x, py - skiff.y) <= 105) {
    return { key: 'E', action: 'mount', label: 'Board Sand-Skiff', x: skiff.x, y: skiff.y - 62 };
  }

  return null;
}

/** Executes context interaction for the E key or direct mouse click on an object. */
export function performContextAction(state, camera, audio) {
  const prompt = getNearbyPrompt(state);
  if (!prompt) return false;
  const { world, quest, mirrors, particles } = state;

  if (prompt.action === 'chart') {
    quest.chartPickedUp = true;
    audio?.playBeamIgnite?.(0.5);
    pushToast(particles, 'Wind-Chart Claimed', 'Follow the turquoise route to all 3 Sun-Mirrors', '#4cf3e0');
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      spawnSpark(particles, world.chartPedestal.x, world.chartPedestal.y - 18, Math.cos(a) * 150, Math.sin(a) * 150, 4, 0.85, '#58fff0');
    }
    updateQuestProgress(state);
    return true;
  }

  if (prompt.action === 'mirror') {
    const mirror = mirrors.find((m) => m.id === prompt.mirrorId);
    if (!mirror || mirror.aligned) return false;
    mirror.angle = mirror.targetAngle;
    mirror.aligned = true;
    mirror.beamIntensity = 0.25;
    camera.shake = Math.max(camera.shake, 0.72);
    audio?.playBeamIgnite?.(1.0);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      spawnSpark(particles, mirror.x, mirror.y - 18, Math.cos(a) * (150 + Math.random() * 140), Math.sin(a) * (150 + Math.random() * 140), 5, 1.0, '#ffe87c');
    }
    updateQuestProgress(state);
    pushToast(
      particles,
      `${mirror.label} Aligned!`,
      quest.mirrorsAligned === 3 ? 'All beams converge! Return to the Spire' : `${quest.mirrorsAligned}/3 Sun-Mirrors lit`,
      '#ffe47d',
    );
    return true;
  }

  if (prompt.action === 'spire') {
    quest.completed = true;
    state.mode = 'victory';
    camera.shake = Math.max(camera.shake, 0.9);
    audio?.playVictory?.();
    return true;
  }

  return false;
}

/** Syncs mirror counters and active objective landmark id. */
export function updateQuestProgress(state) {
  const { quest, mirrors } = state;
  quest.mirrorsAligned = mirrors.filter((m) => m.aligned).length;
  quest.spireLit = quest.mirrorsAligned >= 3;

  if (!quest.chartPickedUp) {
    quest.activeTargetId = 'chart';
    return;
  }
  const preferredOrder = ['mirror_west', 'mirror_east', 'mirror_north'];
  for (const id of preferredOrder) {
    const m = mirrors.find((item) => item.id === id);
    if (m && !m.aligned) {
      quest.activeTargetId = id;
      return;
    }
  }
  quest.activeTargetId = 'observatory';
}

/** Returns checklist items displayed on the top-left HUD and full-screen map overlay. */
export function getQuestChecklist(state) {
  const { quest, mirrors } = state;
  const west = mirrors.find((m) => m.id === 'mirror_west');
  const north = mirrors.find((m) => m.id === 'mirror_north');
  const east = mirrors.find((m) => m.id === 'mirror_east');
  return [
    { id: 'chart', label: 'Claim Wind-Chart at Bazaar', done: quest.chartPickedUp },
    { id: 'mirror_west', label: 'Align West Cliff Mirror', done: Boolean(west?.aligned) },
    { id: 'mirror_north', label: 'Align North Dunes Mirror', done: Boolean(north?.aligned) },
    { id: 'mirror_east', label: 'Align East Oasis Mirror', done: Boolean(east?.aligned) },
    { id: 'observatory', label: 'Reach Lit Sun-Observatory', done: quest.completed },
  ];
}

/** Returns world coordinates of the current objective marker. */
export function getActiveObjectiveCoords(state) {
  const { world, quest, mirrors } = state;
  if (quest.activeTargetId === 'chart') {
    return { x: world.chartPedestal.x, y: world.chartPedestal.y, label: 'Wind-Chart' };
  }
  if (quest.activeTargetId === 'observatory') {
    const spire = getLandmarkById(world, 'observatory');
    return { x: spire.x, y: spire.y + 80, label: 'Sun-Observatory' };
  }
  const m = mirrors.find((item) => item.id === quest.activeTargetId);
  if (m) return { x: m.x, y: m.y, label: m.label };
  return { x: world.chartPedestal.x, y: world.chartPedestal.y, label: 'Wind-Chart' };
}

/**
 * Computes a smooth, obstacle-aware dashed route ribbon from the player to the active objective.
 * Uses the LULL mirage salt-paths when calm wind clears the dust!
 */
export function computeActiveRoute(state) {
  const { world, wind, player, quest } = state;
  const start = { x: player.x, y: player.y };
  const target = getActiveObjectiveCoords(state);
  const lullOpen = wind.mirageClarity > 0.4;

  // Pick scenic safe waypoints respecting canyon cliffs, the Salt Gate, and Wind-Bell Viaduct.
  if (quest.activeTargetId === 'chart') {
    return [start, { x: world.chartPedestal.x, y: world.chartPedestal.y }];
  }
  if (quest.activeTargetId === 'mirror_west') {
    if (lullOpen && start.y < 2350) {
      return [start, { x: 1960, y: 2040 }, { x: 1620, y: 1850 }, { x: 1140, y: 1760 }, target];
    }
    return [start, { x: 2400, y: 2380 }, { x: 1900, y: 2220 }, { x: 1460, y: 2020 }, target];
  }
  if (quest.activeTargetId === 'mirror_east') {
    if (start.y < 2350) {
      return [start, { x: 2710, y: 2110 }, { x: 3100, y: 1850 }, { x: 3500, y: 1590 }, target];
    }
    return [start, { x: 2560, y: 2460 }, { x: 3160, y: 2300 }, { x: 3650, y: 1870 }, target];
  }
  if (quest.activeTargetId === 'mirror_north') {
    if (start.x > 2900) {
      return [start, { x: 3250, y: 1620 }, { x: 2720, y: 1480 }, target];
    }
    return [start, { x: 2400, y: 2050 }, { x: 2400, y: 1640 }, target];
  }
  // Observatory route: cleanly guides through the Salt Gate up the grand highway to the Spire.
  if (start.y > 1950) {
    return [start, { x: 2400, y: 2050 }, { x: 2400, y: 1560 }, { x: 2400, y: 1120 }, target];
  }
  if (start.x > 2900) {
    return [start, { x: 3120, y: 1440 }, { x: 2660, y: 1080 }, target];
  }
  if (start.x < 1900) {
    return [start, { x: 1700, y: 1460 }, { x: 2160, y: 1080 }, target];
  }
  return [start, { x: 2400, y: 1080 }, target];
}
