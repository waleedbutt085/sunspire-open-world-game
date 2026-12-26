// Shared terrain minimap, full-screen illustrated map overlay, compass ribbon, and DOM HUD updater.

import { PALETTE } from './world.js';
import { getSecondsToNextShift, getWindCompassLabel, getWindVector } from './wind.js';
import { computeActiveRoute, getQuestChecklist } from './quests.js';

export function createMapUI() {
  const dom = {
    questObjective: document.getElementById('quest-objective'),
    shardCounter: document.getElementById('shard-counter'),
    mirrorCount: document.getElementById('mirror-count'),
    vistaCount: document.getElementById('vista-count'),
    mirrorPips: Array.from(document.querySelectorAll('#mirror-pips .pip')),
    windArrow: document.getElementById('wind-arrow-group'),
    windStatePill: document.getElementById('wind-state-pill'),
    windMeta: document.getElementById('wind-meta'),
    modeLabel: document.getElementById('mode-label'),
    speedValue: document.getElementById('speed-value'),
    boostFill: document.getElementById('boost-fill'),
    minimapZone: document.getElementById('minimap-zone'),
    toastStack: document.getElementById('toast-stack'),
    compassCanvas: document.getElementById('compass-canvas'),
    minimapCanvas: document.getElementById('minimap-canvas'),
    fullmapCanvas: document.getElementById('fullmap-canvas'),
    mapOverlay: document.getElementById('map-overlay'),
    mapChecklist: document.getElementById('map-checklist'),
    mapWindBadge: document.getElementById('map-wind-badge'),
    mapStatMirrors: document.getElementById('map-stat-mirrors'),
    mapStatShards: document.getElementById('map-stat-shards'),
    mapStatVistas: document.getElementById('map-stat-vistas'),
    mapStatWind: document.getElementById('map-stat-wind'),
    vicMirrors: document.getElementById('vic-mirrors'),
    vicShards: document.getElementById('vic-shards'),
    vicVistas: document.getElementById('vic-vistas'),
    vicTime: document.getElementById('vic-time'),
    btnMute: document.getElementById('btn-mute'),
  };

  let lastToastSignature = '';

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  /** Updates DOM HUD panels, SVG wind dial, compass ribbon, minimap, and full map when open. */
  function update(state, audio) {
    const { world, wind, player, skiff, mirrors, shards, vistas, quest, particles } = state;

    // Quest tracker panel.
    const checklist = getQuestChecklist(state);
    const nextItem = checklist.find((item) => !item.done);
    dom.questObjective.textContent = nextItem ? nextItem.label : 'All Sun-Mirrors Lit!';
    dom.shardCounter.textContent = `${state.shardsCollected}/${shards.length}`;
    dom.mirrorCount.textContent = `${quest.mirrorsAligned}/3 Lit`;
    dom.vistaCount.textContent = `${vistas.filter((v) => v.discovered).length}/${vistas.length} Vistas`;
    dom.mirrorPips.forEach((pip, idx) => {
      pip.classList.toggle('lit', Boolean(mirrors[idx]?.aligned));
    });

    // Wind Dial SVG arrow + state pill + countdown timer.
    const deg = (wind.angle * 180) / Math.PI + 90;
    dom.windArrow.setAttribute('transform', `translate(32 32) rotate(${deg.toFixed(1)})`);
    const stateClass = wind.state.toLowerCase();
    dom.windStatePill.textContent = wind.state;
    dom.windStatePill.className = `wind-state ${stateClass}`;
    const compassLbl = getWindCompassLabel(wind.angle);
    const left = getSecondsToNextShift(wind);
    dom.windMeta.textContent = `${compassLbl} · ${formatTime(left)}`;

    // Mode & speed pill + gust boost meter.
    const knots = Math.round(player.speed * 0.115);
    dom.modeLabel.textContent = player.onSkiff ? 'SKIFF' : 'ON FOOT';
    dom.speedValue.textContent = `${knots} kt`;
    const boostReady = player.onSkiff
      ? Math.max(0, Math.min(1, 1 - skiff.boostCooldown / 2.6))
      : 1;
    dom.boostFill.style.width = `${Math.round(boostReady * 100)}%`;

    // Mute label.
    dom.btnMute.textContent = audio?.isMuted?.() ? 'OFF' : 'SFX';

    // Nearest landmark label beneath minimap.
    let nearest = world.landmarks[0];
    let bestD = Infinity;
    for (const lm of world.landmarks) {
      const d = Math.hypot(player.x - lm.x, player.y - lm.y);
      if (d < bestD) {
        bestD = d;
        nearest = lm;
      }
    }
    dom.minimapZone.textContent = nearest.shortName;

    // Floating event toasts.
    const sig = particles.toasts.map((t) => t.title + t.subtitle).join('|');
    if (sig !== lastToastSignature) {
      lastToastSignature = sig;
      dom.toastStack.innerHTML = '';
      for (const t of particles.toasts) {
        const el = document.createElement('div');
        el.className = 'toast-item';
        const title = document.createElement('div');
        title.className = 'toast-title';
        title.textContent = t.title;
        el.appendChild(title);
        if (t.subtitle) {
          const sub = document.createElement('div');
          sub.className = 'toast-sub';
          sub.textContent = t.subtitle;
          el.appendChild(sub);
        }
        dom.toastStack.appendChild(el);
      }
    }

    // Draw compass ribbon and terrain minimap every frame.
    drawCompassRibbon(dom.compassCanvas, state);
    drawTerrainMap(dom.minimapCanvas, state, false);

    // Draw full-screen illustrated map when open.
    if (state.mapOpen) {
      dom.mapWindBadge.textContent = `${wind.state} · ${compassLbl}`;
      dom.mapWindBadge.className = `wind-state ${stateClass}`;
      dom.mapStatMirrors.textContent = `${quest.mirrorsAligned} / 3`;
      dom.mapStatShards.textContent = `${state.shardsCollected} / ${shards.length}`;
      dom.mapStatVistas.textContent = `${vistas.filter((v) => v.discovered).length} / ${vistas.length}`;
      dom.mapStatWind.textContent = wind.state;

      dom.mapChecklist.innerHTML = '';
      for (const item of checklist) {
        const li = document.createElement('li');
        if (item.done) li.classList.add('done');
        const box = document.createElement('span');
        box.className = 'check-box';
        box.textContent = item.done ? '✓' : '';
        const text = document.createElement('span');
        text.textContent = item.label;
        li.appendChild(box);
        li.appendChild(text);
        dom.mapChecklist.appendChild(li);
      }
      drawTerrainMap(dom.fullmapCanvas, state, true);
    }

    // Victory panel summary values.
    dom.vicMirrors.textContent = `${quest.mirrorsAligned} / 3`;
    dom.vicShards.textContent = `${state.shardsCollected} / ${shards.length}`;
    dom.vicVistas.textContent = `${vistas.filter((v) => v.discovered).length} / ${vistas.length}`;
    dom.vicTime.textContent = formatTime(state.elapsedPlayTime);
  }

  return { update };
}

function drawCompassRibbon(canvas, state) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Heading defaults to north (-PI/2) so landmarks align intuitively with the top of the screen.
  const heading = state.player.onSkiff ? state.skiff.heading : -Math.PI * 0.5;
  const cardinals = [
    { label: 'N', angle: -Math.PI * 0.5 },
    { label: 'NE', angle: -Math.PI * 0.25 },
    { label: 'E', angle: 0 },
    { label: 'SE', angle: Math.PI * 0.25 },
    { label: 'S', angle: Math.PI * 0.5 },
    { label: 'SW', angle: Math.PI * 0.75 },
    { label: 'W', angle: Math.PI },
    { label: 'NW', angle: -Math.PI * 0.75 },
  ];

  const wrap = (a) => {
    let d = a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  // Subtle horizon ruler line.
  ctx.strokeStyle = 'rgba(231, 181, 96, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, h - 10);
  ctx.lineTo(w - 14, h - 10);
  ctx.stroke();

  const span = Math.PI * 0.9;
  for (const c of cardinals) {
    const diff = wrap(c.angle - heading);
    if (Math.abs(diff) > span * 0.52) continue;
    const x = w * 0.5 + (diff / span) * (w - 36);
    ctx.fillStyle = c.label === 'N' ? '#ffd86b' : '#f0d7a7';
    ctx.font = '800 18px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.label, x, 16);
  }

  // Objective & major landmark diamond pips along the ribbon.
  for (const lm of state.world.landmarks) {
    if (!['observatory', 'mirror_west', 'mirror_north', 'mirror_east', 'viaduct'].includes(lm.id)) continue;
    const angle = Math.atan2(lm.y - state.player.y, lm.x - state.player.x);
    const diff = wrap(angle - heading);
    if (Math.abs(diff) > span * 0.52) continue;
    const x = w * 0.5 + (diff / span) * (w - 36);
    const isActive = lm.id === state.quest.activeTargetId;
    ctx.fillStyle = lm.id === 'observatory' ? '#ffe47d' : isActive ? '#3ef6e3' : '#e67d3c';
    ctx.beginPath();
    ctx.moveTo(x, h - 16);
    ctx.lineTo(x + 6, h - 10);
    ctx.lineTo(x, h - 4);
    ctx.lineTo(x - 6, h - 10);
    ctx.closePath();
    ctx.fill();
  }

  // Center indicator needle.
  ctx.fillStyle = '#fff5da';
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 29);
  ctx.lineTo(w * 0.5 - 5, 36);
  ctx.lineTo(w * 0.5 + 5, 36);
  ctx.closePath();
  ctx.fill();
}

/** Shared exact-geometry canyon terrain renderer used by both the minimap and full-screen map! */
function drawTerrainMap(canvas, state, fullMode) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const { world, wind, player, skiff, mirrors, shards, vistas, time } = state;

  const sx = w / world.width;
  const sy = h / world.height;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // Warm parchment-ochre canyon base matching the world palette 1:1.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#5a6b82');
  bg.addColorStop(0.12, '#d58c4d');
  bg.addColorStop(0.32, '#e2a357');
  bg.addColorStop(1, '#c87e3d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Northern horizon ridge line.
  ctx.fillStyle = '#a84f32';
  ctx.fillRect(0, 0, w, world.horizonY * sy);

  // Salt-flat basins.
  for (const f of world.saltFlats) {
    ctx.save();
    ctx.translate(f.x * sx, f.y * sy);
    ctx.rotate(f.rot);
    ctx.fillStyle = '#f2d48f';
    ctx.beginPath();
    ctx.ellipse(0, 0, f.rx * sx, f.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Elevation contour rings.
  ctx.strokeStyle = 'rgba(110, 50, 22, 0.35)';
  ctx.lineWidth = fullMode ? 2 : 1;
  ctx.setLineDash(fullMode ? [8, 6] : [4, 4]);
  for (const b of world.contourBands) {
    ctx.beginPath();
    ctx.ellipse(b.x * sx, b.y * sy, b.rx * sx, b.ry * sy, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Stepped terraces.
  for (const t of world.terraces) {
    ctx.fillStyle = '#e59254';
    ctx.strokeStyle = '#6f2e1f';
    ctx.lineWidth = fullMode ? 2 : 1;
    ctx.beginPath();
    ctx.ellipse(t.x * sx, t.y * sy, t.rx * sx, t.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Solid extruded mesas & canyon cliffs.
  for (const c of world.cliffs) {
    ctx.fillStyle = 'rgba(34, 24, 62, 0.42)';
    ctx.beginPath();
    ctx.ellipse((c.x + 28) * sx, (c.y + 28) * sy, c.rx * sx, c.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9f3b26';
    ctx.strokeStyle = '#5c1f1a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(c.x * sx, c.y * sy, c.rx * sx, c.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Glowing turquoise oasis pools.
  for (const o of world.oases) {
    ctx.fillStyle = PALETTE.oasisMid;
    ctx.strokeStyle = '#a7fff0';
    ctx.lineWidth = fullMode ? 2 : 1;
    ctx.beginPath();
    ctx.ellipse(o.x * sx, o.y * sy, o.rx * sx, o.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Wind-Bell Viaduct span.
  ctx.strokeStyle = '#f8d28b';
  ctx.lineWidth = fullMode ? 12 : 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(world.viaduct.x1 * sx, world.viaduct.y1 * sy);
  ctx.lineTo(world.viaduct.x2 * sx, world.viaduct.y2 * sy);
  ctx.stroke();

  // Lull-triggered mirage salt-paths.
  ctx.strokeStyle = wind.mirageClarity > 0.4 ? '#8efdf2' : 'rgba(130, 252, 238, 0.55)';
  ctx.lineWidth = fullMode ? 6 : 2.5;
  ctx.setLineDash(wind.mirageClarity > 0.4 ? [] : [5, 5]);
  for (const m of world.miragePaths) {
    ctx.beginPath();
    ctx.moveTo(m.x1 * sx, m.y1 * sy);
    ctx.lineTo(m.x2 * sx, m.y2 * sy);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Field of cartographic wind-flow arrows across the full map.
  const windVec = getWindVector(wind);
  if (fullMode) {
    ctx.strokeStyle = 'rgba(255, 245, 210, 0.46)';
    ctx.fillStyle = 'rgba(255, 245, 210, 0.62)';
    ctx.lineWidth = 2;
    for (let gy = 1; gy <= 4; gy++) {
      for (let gx = 1; gx <= 5; gx++) {
        const ax = (w / 6) * gx;
        const ay = 65 + ((h - 110) / 4) * (gy - 0.5);
        const len = 18 + wind.speed * 14;
        const ex = ax + windVec.x * len;
        const ey = ay + windVec.y * len;
        ctx.beginPath();
        ctx.moveTo(ax - windVec.x * 10, ay - windVec.y * 10);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        const a = wind.angle;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(a - 0.5) * 8, ey - Math.sin(a - 0.5) * 8);
        ctx.lineTo(ex - Math.cos(a + 0.5) * 8, ey - Math.sin(a + 0.5) * 8);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else {
    // Crisp wind indicator arrow in top-right corner of minimap.
    const ax = w - 24;
    const ay = 22;
    ctx.fillStyle = 'rgba(28, 17, 11, 0.78)';
    ctx.beginPath();
    ctx.arc(ax, ay, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#46f5e3';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ax - windVec.x * 8, ay - windVec.y * 8);
    ctx.lineTo(ax + windVec.x * 8, ay + windVec.y * 8);
    ctx.stroke();
  }

  // Discovered vista aura rings on full map.
  if (fullMode) {
    for (const v of vistas) {
      ctx.strokeStyle = v.discovered ? 'rgba(69, 244, 226, 0.65)' : 'rgba(255, 228, 150, 0.3)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(v.x * sx, v.y * sy, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Aligned Sun-Mirror golden light beams converging straight onto the Observatory!
  const spire = world.landmarks.find((l) => l.id === 'observatory');
  for (const m of mirrors) {
    if (!m.aligned && m.beamIntensity <= 0.1) continue;
    ctx.strokeStyle = 'rgba(255, 210, 74, 0.48)';
    ctx.lineWidth = fullMode ? 12 : 6;
    ctx.beginPath();
    ctx.moveTo(m.x * sx, m.y * sy);
    ctx.lineTo(spire.x * sx, spire.y * sy);
    ctx.stroke();
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = fullMode ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(m.x * sx, m.y * sy);
    ctx.lineTo(spire.x * sx, spire.y * sy);
    ctx.stroke();
  }

  // Thick dashed turquoise-gold route line (identical waypoints to the in-world route!).
  const route = computeActiveRoute(state);
  if (route.length >= 2) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(24, 18, 44, 0.8)';
    ctx.lineWidth = fullMode ? 8 : 5;
    ctx.setLineDash(fullMode ? [14, 10] : [7, 5]);
    ctx.lineDashOffset = -time * 16;
    ctx.beginPath();
    ctx.moveTo(route[0].x * sx, route[0].y * sy);
    for (let i = 1; i < route.length; i++) ctx.lineTo(route[i].x * sx, route[i].y * sy);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.routeTurquoise;
    ctx.lineWidth = fullMode ? 4.5 : 2.8;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Remaining Sun-Shard dots on full map.
  if (fullMode) {
    for (const s of shards) {
      if (s.collected) continue;
      ctx.fillStyle = '#ffe987';
      ctx.strokeStyle = '#733e10';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(s.x * sx, s.y * sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Landmarks & crisp labels.
  for (const lm of world.landmarks) {
    const lx = lm.x * sx;
    const ly = lm.y * sy;
    const isMirror = lm.kind === 'mirror';
    const mirrorObj = isMirror ? mirrors.find((m) => m.id === lm.id) : null;
    const isSpire = lm.kind === 'spire';

    ctx.fillStyle = isSpire
      ? '#ffd86b'
      : mirrorObj?.aligned
        ? '#ffe87c'
        : lm.kind === 'oasis'
          ? '#32f2df'
          : '#ff9d4a';
    ctx.strokeStyle = '#24140d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lx, ly, fullMode ? (isSpire ? 11 : 8) : (isSpire ? 5.5 : 4), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (fullMode) {
      ctx.font = '800 16px "Trebuchet MS", system-ui, sans-serif';
      const label = lm.shortName;
      const tw = ctx.measureText(label).width + 12;
      const tx = lx;
      const ty = isSpire ? ly - 24 : ly + 22;
      ctx.fillStyle = 'rgba(26, 16, 10, 0.86)';
      ctx.beginPath();
      ctx.roundRect(tx - tw * 0.5, ty - 11, tw, 22, 6);
      ctx.fill();
      ctx.fillStyle = isSpire || mirrorObj?.aligned ? '#ffe994' : '#fff5df';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tx, ty);
    } else if (['observatory', 'bazaar', 'viaduct'].includes(lm.id)) {
      ctx.font = '800 11px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillStyle = '#fff5dc';
      ctx.strokeStyle = '#1b110b';
      ctx.lineWidth = 3;
      ctx.textAlign = 'center';
      const textY = lm.id === 'observatory' ? ly - 9 : ly + 13;
      ctx.strokeText(lm.id === 'observatory' ? 'SPIRE' : lm.id === 'bazaar' ? 'BAZAAR' : 'VIADUCT', lx, textY);
      ctx.fillText(lm.id === 'observatory' ? 'SPIRE' : lm.id === 'bazaar' ? 'BAZAAR' : 'VIADUCT', lx, textY);
    }
  }

  // Compass rose in bottom-left of full map.
  if (fullMode) {
    const cx = 66;
    const cy = h - 66;
    ctx.fillStyle = 'rgba(26, 16, 10, 0.82)';
    ctx.strokeStyle = '#e8b661';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd86b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8673a';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 30);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.font = '900 14px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#fff6df';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, cy - 33);
  }

  // Skiff marker (crimson diamond).
  ctx.fillStyle = '#d92638';
  ctx.strokeStyle = '#fff5d4';
  ctx.lineWidth = 2;
  const kx = skiff.x * sx;
  const ky = skiff.y * sy;
  ctx.beginPath();
  ctx.moveTo(kx, ky - (fullMode ? 9 : 6));
  ctx.lineTo(kx + (fullMode ? 8 : 5), ky);
  ctx.lineTo(kx, ky + (fullMode ? 9 : 6));
  ctx.lineTo(kx - (fullMode ? 8 : 5), ky);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Kira player marker (bright cobalt circle with ivory ring).
  ctx.fillStyle = '#1c63ff';
  ctx.strokeStyle = '#fff5d4';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(player.x * sx, player.y * sy, fullMode ? 7 : 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
