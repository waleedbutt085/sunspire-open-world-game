// Stylized Silk-Road Canvas 2D renderer with cached canyon terrain, parallax horizon sky,
// extruded strata cliffs, glowing oasis pools, sun-beams, Kira, and the crimson Sand-Skiff.

import { PALETTE, createSeededRandom, valueNoise2D } from './world.js';
import { getWindVector } from './wind.js';
import { computeActiveRoute, getNearbyPrompt } from './quests.js';

const TERRAIN_CACHE_SCALE = 0.25; // 1200x850 offscreen ground canvas for silky 60fps rendering

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let terrainCanvas = null;
  let cachedSeed = null;

  /** Pre-renders the static canyon ground, salt-flats, dune ripples, and contour lines once per seed. */
  function ensureTerrainCache(world) {
    if (terrainCanvas && cachedSeed === world.seed) return;
    cachedSeed = world.seed;
    const tw = Math.round(world.width * TERRAIN_CACHE_SCALE);
    const th = Math.round(world.height * TERRAIN_CACHE_SCALE);
    terrainCanvas = document.createElement('canvas');
    terrainCanvas.width = tw;
    terrainCanvas.height = th;
    const g = terrainCanvas.getContext('2d');
    const rand = createSeededRandom(world.seed * 401 + 29);

    g.save();
    g.scale(TERRAIN_CACHE_SCALE, TERRAIN_CACHE_SCALE);

    // Warm golden-terracotta desert canyon floor gradient (bright sunlit south-center -> rich amber rim).
    const baseGrad = g.createLinearGradient(0, world.horizonY, 0, world.height);
    baseGrad.addColorStop(0, '#c87342');
    baseGrad.addColorStop(0.24, '#de934a');
    baseGrad.addColorStop(0.55, '#e8b35e');
    baseGrad.addColorStop(1, '#d38a42');
    g.fillStyle = baseGrad;
    g.fillRect(0, 0, world.width, world.height);

    // Sweeping wind-carved sand dune ridges across the steppe.
    for (let i = 0; i < 65; i++) {
      const dx = rand() * world.width;
      const dy = world.horizonY + 80 + rand() * (world.height - world.horizonY - 120);
      const len = 240 + rand() * 440;
      const arc = 40 + rand() * 65;
      g.beginPath();
      g.moveTo(dx - len * 0.5, dy + arc * 0.2);
      g.quadraticCurveTo(dx, dy - arc, dx + len * 0.5, dy + arc * 0.3);
      g.lineWidth = 22 + rand() * 28;
      g.strokeStyle = i % 2 === 0 ? 'rgba(182, 92, 42, 0.22)' : 'rgba(255, 224, 152, 0.20)';
      g.lineCap = 'round';
      g.stroke();
    }

    // Golden ochre salt-flat basins (fast drifting highways).
    for (const flat of world.saltFlats) {
      g.save();
      g.translate(flat.x, flat.y);
      g.rotate(flat.rot);
      const fg = g.createRadialGradient(0, 0, flat.rx * 0.12, 0, 0, flat.rx);
      fg.addColorStop(0, '#f8e4b0');
      fg.addColorStop(0.65, '#ecc36c');
      fg.addColorStop(0.92, '#d89f48');
      fg.addColorStop(1, 'rgba(216, 159, 72, 0)');
      g.fillStyle = fg;
      g.beginPath();
      g.ellipse(0, 0, flat.rx, flat.ry, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // Subtle hexagonal salt-crust crack lines inside the central golden salt basin.
    g.strokeStyle = 'rgba(164, 108, 36, 0.18)';
    g.lineWidth = 3;
    const hexStep = 138;
    for (let y = 1020; y < 2900; y += hexStep * 0.86) {
      const rowOff = (Math.floor(y / (hexStep * 0.86)) % 2) * (hexStep * 0.5);
      for (let x = 1100; x < 3700; x += hexStep) {
        const cx = x + rowOff + (valueNoise2D(x * 0.01, y * 0.01) - 0.5) * 34;
        const cy = y + (valueNoise2D(y * 0.01, x * 0.01) - 0.5) * 28;
        if (Math.hypot((cx - 2400) / 1180, (cy - 2080) / 840) > 1.0) continue;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + 0.25;
          const vx = cx + Math.cos(a) * 58;
          const vy = cy + Math.sin(a) * 44;
          if (k === 0) g.moveTo(vx, vy);
          else g.lineTo(vx, vy);
        }
        g.closePath();
        g.stroke();
      }
    }

    // Subtle sunlit topographic contour lines matching the illustrated map.
    g.setLineDash([28, 22]);
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(130, 62, 28, 0.24)';
    for (const band of world.contourBands) {
      g.beginPath();
      g.ellipse(band.x, band.y, band.rx, band.ry, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.setLineDash([]);

    // Faint ancient caravan wheel-track roads linking Bazaar -> Salt Gate -> Mirrors -> Spire.
    const roads = [
      [[2400, 2940], [2400, 2740], [2400, 2050], [2400, 1460], [2400, 880]],
      [[2400, 2500], [1860, 2260], [1360, 1980], [920, 1740]],
      [[2400, 2480], [2820, 2260], [3260, 2120], [3860, 1720]],
      [[2400, 2050], [2710, 2110]],
      [[3500, 1590], [3860, 1720]],
      [[920, 1740], [1560, 1340], [2400, 860]],
      [[3860, 1720], [3160, 1280], [2400, 860]],
    ];
    for (const pts of roads) {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.lineWidth = 64;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(255, 232, 176, 0.34)';
      g.stroke();
      g.lineWidth = 22;
      g.strokeStyle = 'rgba(182, 114, 46, 0.22)';
      g.setLineDash([42, 34]);
      g.stroke();
      g.setLineDash([]);
    }

    // Stepped sandstone terraces beneath the Observatory and the Three Sun-Mirrors.
    for (const t of world.terraces) {
      drawTerraceBase(g, t);
    }

    // Decorative canyon stone mosaics on the Sun-Observatory summit plaza.
    g.save();
    g.translate(2400, 740);
    g.strokeStyle = 'rgba(248, 205, 114, 0.45)';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(0, 0, 230, 160, 0, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * 80, Math.sin(a) * 56);
      g.lineTo(Math.cos(a) * 228, Math.sin(a) * 158);
      g.stroke();
    }
    g.restore();

    // Warm sun-baked mineral speckles across the basin for painterly texture.
    for (let i = 0; i < 420; i++) {
      const px = rand() * world.width;
      const py = world.horizonY + rand() * (world.height - world.horizonY);
      const sz = 4 + rand() * 14;
      g.fillStyle = rand() < 0.5 ? 'rgba(255, 244, 206, 0.24)' : 'rgba(155, 76, 36, 0.16)';
      g.beginPath();
      g.ellipse(px, py, sz * 1.4, sz * 0.6, rand() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }

    g.restore();
  }

  function drawTerraceBase(g, t) {
    // Deep indigo cast shadow.
    g.fillStyle = 'rgba(36, 30, 70, 0.34)';
    g.beginPath();
    g.ellipse(t.x + 26, t.y + 30, t.rx + 18, t.ry + 12, 0, 0, Math.PI * 2);
    g.fill();

    // Lower cliff skirt.
    g.fillStyle = PALETTE.cliffMid;
    g.beginPath();
    g.ellipse(t.x, t.y + 22, t.rx + 10, t.ry + 10, 0, 0, Math.PI * 2);
    g.fill();

    // Middle strata step.
    g.fillStyle = PALETTE.cliffUpper;
    g.beginPath();
    g.ellipse(t.x, t.y + 9, t.rx + 3, t.ry + 4, 0, 0, Math.PI * 2);
    g.fill();

    // Sunlit walkable terrace top.
    g.fillStyle = PALETTE.terraceTop;
    g.beginPath();
    g.ellipse(t.x, t.y, t.rx, t.ry, 0, 0, Math.PI * 2);
    g.fill();

    // Crisp warm rim highlight.
    g.strokeStyle = PALETTE.terraceLip;
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(t.x, t.y, t.rx - 4, t.ry - 4, 0, 0, Math.PI * 2);
    g.stroke();

    // Carved radial approach steps on south-east & south-west sides.
    g.fillStyle = '#f6cb86';
    for (let s = 0; s < 4; s++) {
      g.fillRect(t.x - 48 - s * 4, t.y + t.ry - 18 + s * 11, 96 + s * 8, 8);
    }
  }

  /** Renders a complete frame of the living open world. */
  function render(state, viewportW, viewportH) {
    ensureTerrainCache(state.world);
    const { world, wind, player, skiff, mirrors, shards, particles, camera, time, quest } = state;

    ctx.save();
    ctx.clearRect(0, 0, viewportW, viewportH);

    // 1. Always paint atmospheric desert sky behind the northern canyon horizon.
    drawSkyBackdrop(ctx, camera, world, viewportW, viewportH, time);

    // Apply camera transform + subtle impact shake.
    const shakeMag = camera.shake * 8;
    const shakeX = shakeMag > 0.1 ? Math.sin(time * 58) * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? Math.cos(time * 67) * shakeMag : 0;

    ctx.save();
    ctx.translate(viewportW * 0.5 + shakeX, viewportH * 0.5 + shakeY);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    // 2. Cached sunlit canyon floor & salt-flats.
    ctx.drawImage(terrainCanvas, 0, 0, world.width, world.height);

    // 3. Soft sunlit dust veil across canyon rim for atmospheric depth.
    const rimHaze = ctx.createLinearGradient(0, world.horizonY - 20, 0, world.horizonY + 230);
    rimHaze.addColorStop(0, 'rgba(255, 222, 162, 0.85)');
    rimHaze.addColorStop(0.5, 'rgba(255, 206, 138, 0.25)');
    rimHaze.addColorStop(1, 'rgba(255, 206, 138, 0)');
    ctx.fillStyle = rimHaze;
    ctx.fillRect(0, world.horizonY - 20, world.width, 250);

    // 4. Shimmering mirage salt-paths revealed when wind enters LULL.
    drawMiragePaths(ctx, world.miragePaths, wind, time);

    // 5. Glowing turquoise oasis pools + animated sunlit caustics.
    for (const o of world.oases) {
      drawOasis(ctx, o, time);
    }

    // 6. Active thick turquoise-gold dashed route ribbon (matches minimap & full map).
    const routePts = computeActiveRoute(state);
    drawRouteRibbon(ctx, routePts, time, quest.completed);

    // 7. Skiff twin runner wake tracks carved across the salt-flats.
    drawSkiffWake(ctx, skiff);

    // 8. Wind-Bell Viaduct elevated multi-arch canyon bridge.
    drawViaduct(ctx, world.viaduct, wind, time);

    // 9. Static ground props (rocks, salt cairns, shrubs) & saffron bazaar stalls/rugs.
    drawGroundProps(ctx, world.props);
    drawBazaarStalls(ctx, world.stalls);

    // 10. Wind-Chart pedestal beside the Saffron Bazaar.
    drawChartPedestal(ctx, world.chartPedestal, quest.chartPickedUp, time);

    // 11. Collectibles: gleaming golden Sun-Shards.
    drawShards(ctx, shards, time);

    // 12. Soft billowing ground dust plumes below tall structures.
    drawDustParticles(ctx, particles.dust);

    // 13. Depth-sorted extruded cliffs, mirrors, palms, banners, Kira, Sand-Skiff, arches & Spire!
    const drawList = [];

    for (const c of world.cliffs) {
      drawList.push({ sortY: c.y + c.ry * 0.55, draw: () => drawCliff(ctx, c) });
    }
    for (const a of world.arches) {
      drawList.push({ sortY: a.y + 18, draw: () => drawArch(ctx, a, wind, time) });
    }
    for (const m of mirrors) {
      drawList.push({ sortY: m.y + 18, draw: () => drawMirrorTower(ctx, m, time) });
    }
    for (const p of world.palms) {
      drawList.push({ sortY: p.y + 4, draw: () => drawPalm(ctx, p, wind, time) });
    }
    for (const b of world.banners) {
      drawList.push({ sortY: b.y + 2, draw: () => drawBanner(ctx, b, wind, time) });
    }
    drawList.push({
      sortY: 735,
      draw: () => drawObservatorySpire(ctx, world, mirrors, quest.spireLit, time),
    });

    // Sand-Skiff and Kira.
    drawList.push({
      sortY: skiff.y + 8,
      draw: () => drawSandSkiff(ctx, skiff, wind, player.onSkiff, time),
    });
    if (!player.onSkiff) {
      drawList.push({
        sortY: player.y + 10,
        draw: () => drawKira(ctx, player, wind, time),
      });
    }

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw();

    // 14. Glowing golden Sun-Mirror beams lancing straight to the Sun-Observatory Spire!
    drawMirrorBeams(ctx, mirrors, world, time);

    // 15. Golden sparks (shard pickups, mirror locks, boost bursts).
    drawSparkParticles(ctx, particles.sparks);

    // 16. World-space crisp interaction badge ([E] Take Wind-Chart, Board Skiff, Align Mirror).
    const prompt = getNearbyPrompt(state);
    if (prompt && state.mode === 'playing') {
      drawWorldPrompt(ctx, prompt, time);
    }

    ctx.restore(); // End world camera transform

    // 17. Screen-space wind streaks responding to live Wind-Shift direction & speed.
    drawWindStreaks(ctx, wind, viewportW, viewportH, time);

    // 18. Radial boost speed lines during Space wind-gust boost!
    if (skiff.boostTimer > 0 && player.onSkiff) {
      drawSpeedLines(ctx, viewportW, viewportH, Math.min(1, skiff.boostTimer), time);
    }

    // 19. Subtle warm cinematic vignette framing the viewport corners.
    const vig = ctx.createRadialGradient(
      viewportW * 0.5,
      viewportH * 0.48,
      Math.min(viewportW, viewportH) * 0.36,
      viewportW * 0.5,
      viewportH * 0.5,
      Math.max(viewportW, viewportH) * 0.72,
    );
    vig.addColorStop(0, 'rgba(30, 18, 42, 0)');
    vig.addColorStop(1, 'rgba(30, 18, 42, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, viewportW, viewportH);

    ctx.restore();
  }

  return { render };
}

function drawSkyBackdrop(ctx, camera, world, vw, vh, time) {
  // Position horizon strip dynamically in screen space matching world.horizonY.
  const screenHorizonY = (world.horizonY - camera.y) * camera.zoom + vh * 0.5;
  const bandHeight = Math.max(210, screenHorizonY + 120);

  const sky = ctx.createLinearGradient(0, 0, 0, Math.min(vh, bandHeight));
  sky.addColorStop(0, '#2a6f99');
  sky.addColorStop(0.42, '#6ca9b5');
  sky.addColorStop(0.72, '#f0a668');
  sky.addColorStop(1, '#ffe0a3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, vw, vh);

  // Luminous golden desert morning sun disc above the canyon rim.
  const sunX = vw * 0.5 + (2400 - camera.x) * 0.08;
  const sunY = Math.max(66, Math.min(190, screenHorizonY * 0.42));
  const halo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 210);
  halo.addColorStop(0, 'rgba(255, 250, 214, 0.95)');
  halo.addColorStop(0.28, 'rgba(255, 224, 140, 0.52)');
  halo.addColorStop(1, 'rgba(255, 180, 96, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 210, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff9df';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
  ctx.fill();

  // Gentle drifting sunlit cirrus clouds.
  ctx.fillStyle = 'rgba(255, 244, 214, 0.34)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 290 + time * (6 + i * 1.3) - camera.x * 0.06) % (vw + 340) + (vw + 340)) % (vw + 340) - 170;
    const cy = 54 + (i % 3) * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 90 + (i % 2) * 36, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Two parallax distant vermilion & indigo mesa silhouette ranges along the northern rim.
  if (screenHorizonY > -80) {
    const baseY = Math.max(120, Math.min(vh * 0.46, screenHorizonY + 42));
    const drawRange = (color, shiftFactor, amp, yOff) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, vh);
      for (let sx = 0; sx <= vw + 80; sx += 80) {
        const wx = sx + camera.x * shiftFactor;
        const step = Math.floor(wx / 190);
        const h = ((Math.sin(step * 2.13) * 0.5 + 0.5) * amp) + ((Math.cos(step * 0.91) * 0.5 + 0.5) * amp * 0.45);
        ctx.lineTo(sx, baseY + yOff - h);
      }
      ctx.lineTo(vw, vh);
      ctx.closePath();
      ctx.fill();
    };
    drawRange('rgba(162, 92, 92, 0.48)', 0.12, 82, -16);
    drawRange('rgba(148, 66, 48, 0.62)', 0.22, 56, 8);
  }
}

function drawMiragePaths(ctx, paths, wind, time) {
  const clarity = wind.mirageClarity;
  for (const m of paths) {
    const dx = m.x2 - m.x1;
    const dy = m.y2 - m.y1;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const steps = Math.max(5, Math.floor(len / 56));

    ctx.save();
    ctx.translate(m.x1, m.y1);
    ctx.rotate(angle);

    if (clarity > 0.18) {
      // Shimmering solid stepped alabaster-turquoise salt bridge during LULL.
      ctx.globalAlpha = Math.min(0.95, 0.25 + clarity * 0.75);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const sx = t * len;
        const shimmer = Math.sin(time * 4 + i * 0.8) * 0.12 + 0.88;
        ctx.fillStyle = `rgba(36, 30, 70, ${0.28 * clarity})`;
        ctx.fillRect(sx - 18, -m.width * 0.42 + 8, 38, m.width * 0.84);
        ctx.fillStyle = i % 2 === 0 ? '#a8fff5' : '#fff3ce';
        ctx.fillRect(sx - 18, -m.width * 0.42, 36, m.width * 0.84 * shimmer);
        ctx.strokeStyle = '#32e8d4';
        ctx.lineWidth = 3;
        ctx.strokeRect(sx - 18, -m.width * 0.42, 36, m.width * 0.84);
      }
    } else {
      // Faint swirling amber dust cue hinting a shortcut clears in LULL.
      ctx.strokeStyle = 'rgba(130, 252, 238, 0.28)';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 18]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function drawOasis(ctx, oasis, time) {
  ctx.save();
  // Carved sandstone coping rim.
  ctx.fillStyle = 'rgba(36, 30, 70, 0.28)';
  ctx.beginPath();
  ctx.ellipse(oasis.x + 10, oasis.y + 12, oasis.rx + 18, oasis.ry + 14, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.oasisRim;
  ctx.beginPath();
  ctx.ellipse(oasis.x, oasis.y, oasis.rx + 14, oasis.ry + 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Layered turquoise jewel gradient.
  const wg = ctx.createRadialGradient(
    oasis.x - oasis.rx * 0.16,
    oasis.y - oasis.ry * 0.18,
    oasis.ry * 0.1,
    oasis.x,
    oasis.y,
    oasis.rx,
  );
  wg.addColorStop(0, PALETTE.oasisShallow);
  wg.addColorStop(0.55, PALETTE.oasisMid);
  wg.addColorStop(1, PALETTE.oasisDeep);
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.ellipse(oasis.x, oasis.y, oasis.rx, oasis.ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated sunlit caustic ripple rings.
  ctx.strokeStyle = 'rgba(186, 255, 245, 0.52)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const phase = (time * 0.45 + i * 0.33) % 1;
    ctx.globalAlpha = (1 - phase) * 0.65;
    ctx.beginPath();
    ctx.ellipse(oasis.x, oasis.y, oasis.rx * (0.25 + phase * 0.65), oasis.ry * (0.25 + phase * 0.65), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Crisp bright sunlight specular glints.
  ctx.fillStyle = 'rgba(255, 255, 232, 0.72)';
  for (let i = 0; i < 4; i++) {
    const gx = oasis.x + Math.sin(time * 1.4 + i * 1.7) * oasis.rx * 0.46;
    const gy = oasis.y + Math.cos(time * 1.1 + i * 2.1) * oasis.ry * 0.38;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 10, 3.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRouteRibbon(ctx, pts, time, completed) {
  if (pts.length < 2 || completed) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // High-contrast deep indigo casing so the route pops effortlessly over sunlit golden salt-flats.
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = 'rgba(28, 22, 54, 0.72)';
  ctx.lineWidth = 17;
  ctx.setLineDash([34, 24]);
  ctx.lineDashOffset = -time * 52;
  ctx.stroke();

  // Primary bright turquoise-gold dashed route core.
  ctx.strokeStyle = PALETTE.routeTurquoise;
  ctx.lineWidth = 9.5;
  ctx.setLineDash([30, 28]);
  ctx.lineDashOffset = -time * 52;
  ctx.stroke();

  // Bright gold center sparkle thread.
  ctx.strokeStyle = PALETTE.beamGold;
  ctx.lineWidth = 3.5;
  ctx.setLineDash([12, 46]);
  ctx.lineDashOffset = -time * 52;
  ctx.stroke();
  ctx.setLineDash([]);

  // Pulsing target beacon ring at active destination.
  const end = pts[pts.length - 1];
  const pulse = 0.5 + Math.sin(time * 4.5) * 0.5;
  ctx.strokeStyle = '#38fff0';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(end.x, end.y, 34 + pulse * 18, 24 + pulse * 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffe682';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(end.x, end.y, 20 + pulse * 8, 14 + pulse * 5, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawSkiffWake(ctx, skiff) {
  const drawTrack = (pts) => {
    if (pts.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const alpha = Math.max(0, Math.min(1, b.life / 1.4)) * 0.42;
      ctx.strokeStyle = `rgba(176, 114, 42, ${alpha})`;
      ctx.lineWidth = 5 + (1 - b.life / 1.4) * 5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawTrack(skiff.wakeLeft);
  drawTrack(skiff.wakeRight);
}

function drawViaduct(ctx, v, wind, time) {
  const dx = v.x2 - v.x1;
  const dy = v.y2 - v.y1;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(v.x1, v.y1);
  ctx.rotate(angle);

  // Cast deep indigo diagonal shadow beneath the elevated viaduct arches.
  ctx.fillStyle = 'rgba(36, 30, 70, 0.34)';
  ctx.fillRect(0, 18, len, v.width * 0.62);

  // Multi-arch sandstone facade along the lower side.
  const archSpan = len / v.arches;
  ctx.fillStyle = PALETTE.cliffUpper;
  ctx.fillRect(0, v.width * 0.14, len, 42);
  for (let i = 0; i < v.arches; i++) {
    const ax = i * archSpan + archSpan * 0.5;
    ctx.fillStyle = PALETTE.shadowIndigo;
    ctx.beginPath();
    ctx.arc(ax, v.width * 0.14 + 42, archSpan * 0.27, Math.PI, 0);
    ctx.fill();
    // Carved highlight arch voussoir.
    ctx.strokeStyle = PALETTE.terraceLip;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(ax, v.width * 0.14 + 42, archSpan * 0.29, Math.PI, 0);
    ctx.stroke();
  }

  // Smooth rideable sandstone deck + golden inlaid lane stripes.
  ctx.fillStyle = '#e6aa65';
  ctx.fillRect(0, -v.width * 0.5, len, v.width);
  ctx.fillStyle = '#f8d28b';
  ctx.fillRect(0, -v.width * 0.5, len, 12);
  ctx.fillRect(0, v.width * 0.5 - 12, len, 12);
  ctx.fillStyle = 'rgba(202, 82, 42, 0.35)';
  ctx.fillRect(0, -6, len, 12);

  // Hanging gleaming brass wind-bells & saffron pennants along the viaduct parapet!
  for (const bell of v.bells) {
    const bx = bell.t * len;
    const sway = Math.sin(time * (4.2 + wind.speed * 6) + bx * 0.04) * (0.12 + wind.speed * 0.25 + bell.swung * 0.55);
    ctx.save();
    ctx.translate(bx, -v.width * 0.5);
    // Stone bell post.
    ctx.fillStyle = PALETTE.cliffMid;
    ctx.fillRect(-5, -30, 10, 34);
    ctx.fillStyle = PALETTE.bronzeBright;
    ctx.beginPath();
    ctx.arc(0, -30, 6, 0, Math.PI * 2);
    ctx.fill();
    // Swinging brass bell.
    ctx.translate(0, -24);
    ctx.rotate(sway);
    ctx.fillStyle = bell.swung > 0.2 ? '#fff09d' : '#eab64d';
    ctx.beginPath();
    ctx.moveTo(-8, 16);
    ctx.lineTo(-4, 2);
    ctx.lineTo(4, 2);
    ctx.lineTo(8, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7c4e15';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawGroundProps(ctx, props) {
  for (const p of props) {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.kind === 'cairn') {
      ctx.fillStyle = 'rgba(36, 30, 70, 0.28)';
      ctx.beginPath();
      ctx.ellipse(5, 6, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9783e';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.9, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e89d58';
      ctx.beginPath();
      ctx.ellipse(0, -8, p.size * 0.62, p.size * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe29c';
      ctx.beginPath();
      ctx.arc(0, -15, p.size * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'rock') {
      ctx.fillStyle = 'rgba(36, 30, 70, 0.25)';
      ctx.beginPath();
      ctx.ellipse(6, 5, p.size, p.size * 0.58, p.rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b95c32';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.62, p.rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e89957';
      ctx.beginPath();
      ctx.ellipse(-2, -3, p.size * 0.72, p.size * 0.42, p.rot, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(36, 30, 70, 0.18)';
      ctx.beginPath();
      ctx.ellipse(3, 4, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5f7d47';
      ctx.beginPath();
      ctx.arc(-4, 0, p.size * 0.45, 0, Math.PI * 2);
      ctx.arc(4, -2, p.size * 0.4, 0, Math.PI * 2);
      ctx.arc(0, -5, p.size * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawBazaarStalls(ctx, stalls) {
  for (const s of stalls) {
    ctx.save();
    ctx.translate(s.x, s.y);
    // Deep indigo awning shadow.
    ctx.fillStyle = 'rgba(36, 30, 70, 0.36)';
    ctx.fillRect(-s.w * 0.5 + 10, -s.h * 0.5 + 12, s.w, s.h);
    // Spice rug beneath stall.
    ctx.fillStyle = '#a8332a';
    ctx.fillRect(-s.w * 0.48, -s.h * 0.25, s.w * 0.96, s.h * 0.78);
    // Striped saffron/cream canopy.
    ctx.fillStyle = s.color;
    ctx.fillRect(-s.w * 0.5, -s.h * 0.55, s.w, s.h * 0.65);
    ctx.fillStyle = s.accent;
    for (let x = -s.w * 0.44; x < s.w * 0.44; x += 16) {
      ctx.fillRect(x, -s.h * 0.55, 7, s.h * 0.65);
    }
    // Crisp canopy ridge.
    ctx.strokeStyle = '#3d1e12';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-s.w * 0.5, -s.h * 0.55, s.w, s.h * 0.65);
    ctx.restore();
  }
}

function drawChartPedestal(ctx, ped, picked, time) {
  ctx.save();
  ctx.translate(ped.x, ped.y);
  ctx.fillStyle = 'rgba(36, 30, 70, 0.38)';
  ctx.beginPath();
  ctx.ellipse(8, 12, 30, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiered sandstone lectern.
  ctx.fillStyle = '#c86c39';
  ctx.beginPath();
  ctx.ellipse(0, 6, 26, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f3cb85';
  ctx.fillRect(-16, -24, 32, 28);
  ctx.strokeStyle = '#6c321a';
  ctx.lineWidth = 2;
  ctx.strokeRect(-16, -24, 32, 28);

  if (!picked) {
    const pulse = 0.5 + Math.sin(time * 5) * 0.5;
    ctx.strokeStyle = `rgba(68, 250, 232, ${0.45 + pulse * 0.45})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -14, 28 + pulse * 10, 18 + pulse * 6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Floating glowing rolled Wind-Chart scroll.
    const bob = Math.sin(time * 3.8) * 5;
    ctx.fillStyle = '#fff5d4';
    ctx.strokeStyle = '#26d6c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-14, -44 + bob, 28, 16, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d92638';
    ctx.fillRect(-3, -44 + bob, 6, 16);
  }
  ctx.restore();
}

function drawShards(ctx, shards, time) {
  for (const s of shards) {
    if (s.collected) continue;
    const bob = Math.sin(time * 3.5 + s.bobOffset) * 5;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(36, 30, 70, 0.28)';
    ctx.beginPath();
    ctx.ellipse(4, 12, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing halo.
    const g = ctx.createRadialGradient(0, -8 + bob, 2, 0, -8 + bob, 26);
    g.addColorStop(0, 'rgba(255, 244, 160, 0.95)');
    g.addColorStop(1, 'rgba(255, 198, 66, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -8 + bob, 26, 0, Math.PI * 2);
    ctx.fill();

    // Diamond crystal shard.
    ctx.fillStyle = '#ffe987';
    ctx.strokeStyle = '#b96916';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -24 + bob);
    ctx.lineTo(12, -8 + bob);
    ctx.lineTo(0, 8 + bob);
    ctx.lineTo(-12, -8 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawCliff(ctx, c) {
  ctx.save();
  // Diagonal cast indigo shadow along sun vector.
  ctx.fillStyle = 'rgba(36, 30, 70, 0.42)';
  ctx.beginPath();
  ctx.ellipse(c.x + c.h * 0.42, c.y + c.h * 0.34, c.rx + 12, c.ry + 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // South-facing extruded sandstone cliff strata bands!
  const layers = 4;
  const strataColors = [PALETTE.cliffDeep, PALETTE.cliffMid, PALETTE.cliffUpper, '#d9723d'];
  for (let i = 0; i < layers; i++) {
    const t = i / layers;
    const oy = -t * c.h;
    ctx.fillStyle = strataColors[i];
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + oy, c.rx * (1 - t * 0.08), c.ry * (1 - t * 0.08), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical carved cliff crease lines for crisp geological illustration.
  ctx.strokeStyle = 'rgba(84, 24, 18, 0.35)';
  ctx.lineWidth = 4;
  for (let k = -2; k <= 2; k++) {
    const bx = c.x + k * (c.rx * 0.32);
    ctx.beginPath();
    ctx.moveTo(bx, c.y - c.h + c.ry * 0.65);
    ctx.lineTo(bx + k * 6, c.y + c.ry * 0.72);
    ctx.stroke();
  }

  // Sunlit flat sandstone mesa cap.
  ctx.fillStyle = '#ed9e5b';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y - c.h, c.rx * 0.88, c.ry * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bright warm rim lip.
  ctx.strokeStyle = '#ffd18b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y - c.h, c.rx * 0.86, c.ry * 0.84, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawArch(ctx, a, wind, time) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.angle);

  const half = a.span * 0.56;
  const h = a.height;

  // Cast shadow across the golden salt road.
  ctx.fillStyle = 'rgba(36, 30, 70, 0.36)';
  ctx.fillRect(-half + 14, 10, half * 2, 34);

  // Twin thick carved sandstone pillars.
  for (const side of [-1, 1]) {
    const px = side * half;
    ctx.fillStyle = a.kind === 'bazaar' ? '#c95c30' : '#b74f2c';
    ctx.beginPath();
    ctx.roundRect(px - 26, -h, 52, h + 16, 10);
    ctx.fill();
    // Sunlit bevel edge.
    ctx.fillStyle = '#efa15d';
    ctx.fillRect(px - 24, -h + 4, 16, h + 8);
    // Decorative bands.
    ctx.fillStyle = a.kind === 'bazaar' ? PALETTE.saffron : '#8c2f22';
    ctx.fillRect(px - 26, -h * 0.65, 52, 12);
    ctx.fillRect(px - 26, -h * 0.32, 52, 10);
    // Turquoise ceramic tile medallion on Bazaar arch.
    if (a.kind === 'bazaar') {
      ctx.fillStyle = '#25d5c6';
      ctx.beginPath();
      ctx.arc(px, -h * 0.49, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd978';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Sweeping lintel bridge arch overhead (so Kira & skiff sail dramatically underneath!).
  ctx.fillStyle = '#c86034';
  ctx.beginPath();
  ctx.moveTo(-half - 28, -h);
  ctx.lineTo(half + 28, -h);
  ctx.lineTo(half + 28, -h + 38);
  ctx.quadraticCurveTo(0, -h + 6, -half - 28, -h + 38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffd085';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-half - 28, -h);
  ctx.lineTo(half + 28, -h);
  ctx.stroke();

  if (a.kind === 'bazaar') {
    // Festive saffron & cream scalloped awnings + wind-blown bunting pennant rope.
    const sway = Math.sin(time * (4 + wind.speed * 5)) * (3 + wind.speed * 7);
    ctx.fillStyle = PALETTE.saffron;
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.saffron : PALETTE.cream;
      ctx.beginPath();
      ctx.moveTo(i * 22 - 11, -h + 26);
      ctx.lineTo(i * 22 + 11, -h + 26);
      ctx.lineTo(i * 22 + sway * 0.6, -h + 48);
      ctx.closePath();
      ctx.fill();
    }
    // Twin wind-tower finials atop Bazaar Arch.
    for (const side of [-1, 1]) {
      const px = side * half;
      ctx.fillStyle = '#e7b14b';
      ctx.beginPath();
      ctx.moveTo(px - 14, -h);
      ctx.lineTo(px, -h - 36);
      ctx.lineTo(px + 14, -h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2de4d4';
      ctx.beginPath();
      ctx.arc(px, -h - 38, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (a.kind === 'gate') {
    // Monumental bronze sun-ring crest atop the Ochre Salt Gate.
    ctx.strokeStyle = PALETTE.bronzeBright;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -h - 14, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#48f2df';
    ctx.beginPath();
    ctx.arc(0, -h - 14, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMirrorTower(ctx, mirror, time) {
  ctx.save();
  ctx.translate(mirror.x, mirror.y);

  // Cast indigo shadow.
  ctx.fillStyle = 'rgba(36, 30, 70, 0.42)';
  ctx.beginPath();
  ctx.ellipse(22, 18, 68, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiered bronze & carved stone pedestal.
  ctx.fillStyle = '#8b3724';
  ctx.beginPath();
  ctx.ellipse(0, 10, 62, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d98f46';
  ctx.beginPath();
  ctx.ellipse(0, -2, 50, 31, 0, 0, Math.PI * 2);
  ctx.fill();

  // Central bronze pivot column.
  ctx.fillStyle = '#996520';
  ctx.fillRect(-16, -54, 32, 50);
  ctx.fillStyle = '#e7b14b';
  ctx.fillRect(-10, -54, 12, 50);

  // Radiant golden base glow when aligned.
  if (mirror.aligned) {
    const pulse = 0.72 + Math.sin(time * 5) * 0.28;
    const g = ctx.createRadialGradient(0, -56, 8, 0, -56, 95);
    g.addColorStop(0, `rgba(255, 244, 150, ${0.88 * pulse})`);
    g.addColorStop(1, 'rgba(255, 190, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -56, 95, 0, Math.PI * 2);
    ctx.fill();
  }

  // Giant rotating parabolic bronze sun-mirror dish.
  ctx.save();
  ctx.translate(0, -58);
  ctx.rotate(mirror.angle * 0.15); // Subtle tilt framing for clear 2.5D readability
  ctx.fillStyle = mirror.aligned ? '#ffd863' : '#b7812c';
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a3611';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Reflecting core prism lens.
  ctx.fillStyle = mirror.aligned ? '#fff9d1' : '#35c7bd';
  ctx.beginPath();
  ctx.ellipse(0, 0, 29, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff0b3';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Clear diegetic status ring on ground.
  ctx.strokeStyle = mirror.aligned ? '#ffe47d' : '#43f4e2';
  ctx.lineWidth = 4;
  ctx.setLineDash(mirror.aligned ? [] : [12, 10]);
  ctx.beginPath();
  ctx.ellipse(0, 8, 76, 48, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

function drawObservatorySpire(ctx, world, mirrors, spireLit, time) {
  const x = 2400;
  const y = 700;
  const litCount = mirrors.filter((m) => m.aligned).length;

  ctx.save();
  ctx.translate(x, y);

  // Turquoise reflecting moat encircling the grand summit dais.
  ctx.fillStyle = PALETTE.oasisRim;
  ctx.beginPath();
  ctx.ellipse(0, 20, 178, 96, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.oasisMid;
  ctx.beginPath();
  ctx.ellipse(0, 20, 162, 84, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(182, 255, 245, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 20, 130, 66, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Stone bridge causeway leading into the Spire from the south highway.
  ctx.fillStyle = '#f2ca82';
  ctx.fillRect(-36, 42, 72, 76);

  // Long indigo shadow sweeping east-northeast.
  ctx.fillStyle = 'rgba(36, 30, 70, 0.46)';
  ctx.beginPath();
  ctx.moveTo(-40, 20);
  ctx.lineTo(140, -180);
  ctx.lineTo(190, -155);
  ctx.lineTo(48, 32);
  ctx.closePath();
  ctx.fill();

  // Monumental bronze amphitheater base.
  ctx.fillStyle = '#a7432a';
  ctx.beginPath();
  ctx.ellipse(0, 14, 96, 54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#df954e';
  ctx.beginPath();
  ctx.ellipse(0, -10, 78, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soaring fluted bronze Sun-Observatory tower rising into the golden sky!
  const towerGrad = ctx.createLinearGradient(-46, -260, 46, -20);
  towerGrad.addColorStop(0, '#ffe394');
  towerGrad.addColorStop(0.45, '#c78a2e');
  towerGrad.addColorStop(1, '#6e3a16');
  ctx.fillStyle = towerGrad;
  ctx.beginPath();
  ctx.moveTo(-48, -10);
  ctx.lineTo(-26, -210);
  ctx.lineTo(0, -295);
  ctx.lineTo(26, -210);
  ctx.lineTo(48, -10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4e280f';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Carved horizontal bronze observation decks.
  for (const dy of [-74, -142, -204]) {
    const rw = dy === -74 ? 54 : dy === -142 ? 42 : 34;
    ctx.fillStyle = '#ffd573';
    ctx.fillRect(-rw, dy, rw * 2, 10);
    ctx.fillStyle = '#2de4d4';
    ctx.fillRect(-rw + 10, dy + 10, (rw - 10) * 2, 5);
  }

  // Spinning concentric bronze armillary rings framing the summit solar prism!
  ctx.save();
  ctx.translate(0, -242);
  const glowR = 54 + litCount * 28 + (spireLit ? 45 : 0);
  const pg = ctx.createRadialGradient(0, 0, 10, 0, 0, glowR);
  pg.addColorStop(0, spireLit ? 'rgba(255, 252, 210, 0.98)' : `rgba(255, 224, 128, ${0.42 + litCount * 0.18})`);
  pg.addColorStop(1, 'rgba(255, 190, 56, 0)');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(0, 0, glowR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffd86b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 62, 22, time * 0.45, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 62, 22, -time * 0.35 + 1.0, 0, Math.PI * 2);
  ctx.stroke();

  // Glowing crystal diamond apex.
  ctx.fillStyle = litCount > 0 ? '#fffbe0' : '#65fff0';
  ctx.strokeStyle = '#b46918';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(20, 0);
  ctx.lineTo(0, 34);
  ctx.lineTo(-20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawMirrorBeams(ctx, mirrors, world, time) {
  const spireX = 2400;
  const spireY = 458; // Converges directly into the Observatory's summit solar prism!

  ctx.save();
  for (const m of mirrors) {
    if (m.beamIntensity <= 0.02) continue;
    const sx = m.x;
    const sy = m.y - 58;
    const alpha = m.beamIntensity;
    const pulse = 1 + Math.sin(time * 7 + sx) * 0.12;

    // Outer sunlit golden bloom beam.
    ctx.strokeStyle = `rgba(255, 198, 62, ${0.34 * alpha})`;
    ctx.lineWidth = 34 * pulse;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(spireX, spireY);
    ctx.stroke();

    // Crisp vivid golden lance.
    ctx.strokeStyle = `rgba(255, 232, 125, ${0.86 * alpha})`;
    ctx.lineWidth = 14 * pulse;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(spireX, spireY);
    ctx.stroke();

    // Blazing white-ivory laser core.
    ctx.strokeStyle = `rgba(255, 253, 235, ${0.96 * alpha})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(spireX, spireY);
    ctx.stroke();

    // Bright traveling energy pulses moving from mirror to Observatory.
    for (let k = 0; k < 3; k++) {
      const t = (time * 0.72 + k * 0.33) % 1;
      const px = sx + (spireX - sx) * t;
      const py = sy + (spireY - sy) * t;
      ctx.fillStyle = `rgba(255, 252, 224, ${0.9 * alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPalm(ctx, palm, wind, time) {
  const windVec = getWindVector(wind);
  const swayX = windVec.x * (6 + wind.speed * 16) + Math.sin(time * 2.5 + palm.phase) * 3;
  const swayY = windVec.y * (3 + wind.speed * 8);

  ctx.save();
  ctx.translate(palm.x, palm.y);

  // Diagonal indigo frond shadow.
  ctx.fillStyle = 'rgba(36, 30, 70, 0.28)';
  ctx.beginPath();
  ctx.ellipse(22, 12, 28, 13, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Gently curving trunk.
  ctx.strokeStyle = '#7c4524';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(swayX * 0.4, -palm.height * 0.5, swayX, -palm.height + swayY);
  ctx.stroke();

  // Layered lush date-palm fronds.
  const cx = swayX;
  const cy = -palm.height + swayY;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + palm.phase * 0.3;
    ctx.strokeStyle = i % 2 === 0 ? '#2b8a57' : '#3fb06c';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(
      cx + Math.cos(a) * 20 + swayX * 0.3,
      cy + Math.sin(a) * 10 - 6,
      cx + Math.cos(a) * 32 + swayX * 0.5,
      cy + Math.sin(a) * 18 + 8,
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawBanner(ctx, b, wind, time) {
  const windVec = getWindVector(wind);
  const stretch = 20 + wind.speed * 38;
  const wave = Math.sin(time * (4.5 + wind.speed * 9) + b.x * 0.05) * (4 + wind.speed * 8);

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(36, 30, 70, 0.3)';
  ctx.beginPath();
  ctx.ellipse(6, 4, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pole.
  ctx.strokeStyle = '#5a2f18';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -b.height);
  ctx.stroke();

  // Fluttering silk banner responding to live wind direction.
  ctx.fillStyle = b.color;
  ctx.beginPath();
  ctx.moveTo(0, -b.height + 4);
  ctx.quadraticCurveTo(windVec.x * stretch * 0.5, -b.height + wave, windVec.x * stretch, -b.height + 10 + windVec.y * 8 + wave);
  ctx.lineTo(windVec.x * stretch * 0.78, -b.height + 18 + windVec.y * 8 + wave * 0.6);
  ctx.lineTo(0, -b.height + 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffe59c';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ffd56c';
  ctx.beginPath();
  ctx.arc(0, -b.height, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Kira on foot: vivid cobalt cloak, cream scarf, sun hat, crisp >= 48px tall silhouette at 1280x720. */
function drawKira(ctx, player, wind, time) {
  const windVec = getWindVector(wind);
  const stride = player.speed > 18 ? Math.sin(player.stridePhase * 2) : 0;
  const bob = Math.abs(stride) * 3;

  ctx.save();
  // Ground contact shadow.
  ctx.fillStyle = 'rgba(30, 22, 58, 0.48)';
  ctx.beginPath();
  ctx.ellipse(player.x + 6, player.y + 8, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dynamic wind-blown vivid cobalt cloak tail behind Kira!
  ctx.fillStyle = '#154ed6';
  ctx.strokeStyle = '#0c2b82';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(player.x - 10, player.y - 26 - bob);
  const t2 = player.cloakTrail[2] ?? { x: player.x + windVec.x * 26, y: player.y + 4 };
  ctx.quadraticCurveTo(
    (player.x + t2.x) * 0.5 + windVec.x * 8,
    player.y - 12,
    t2.x + windVec.x * 10,
    t2.y + 4,
  );
  ctx.lineTo(t2.x - windVec.y * 8, t2.y + 12);
  ctx.quadraticCurveTo(player.x + 10, player.y - 8, player.x + 12, player.y - 26 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Boots striding cleanly.
  ctx.fillStyle = '#472617';
  ctx.beginPath();
  ctx.roundRect(player.x - 11, player.y - 4 + stride * 5, 8, 12, 3);
  ctx.roundRect(player.x + 3, player.y - 4 - stride * 5, 8, 12, 3);
  ctx.fill();

  // Vivid cobalt traveler cloak body (unmistakable against golden ochre!).
  ctx.fillStyle = PALETTE.cobalt;
  ctx.strokeStyle = '#fff3d4';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(player.x - 16, player.y - 2 - bob);
  ctx.lineTo(player.x - 13, player.y - 34 - bob);
  ctx.lineTo(player.x + 13, player.y - 34 - bob);
  ctx.lineTo(player.x + 16, player.y - 2 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm sunlit shoulder scarf / cream sash fluttering in wind.
  ctx.strokeStyle = '#fff2ce';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(player.x - 12, player.y - 31 - bob);
  ctx.quadraticCurveTo(player.x, player.y - 26 - bob, player.x + 12, player.y - 31 - bob);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(player.x + 8, player.y - 31 - bob);
  ctx.lineTo(player.x + 16 + windVec.x * (12 + wind.speed * 14), player.y - 24 - bob + Math.sin(time * 8) * 3);
  ctx.stroke();

  // Terracotta courier satchel? No, explorer's brass-bound wind-compass pack!
  ctx.fillStyle = '#cf652b';
  ctx.fillRect(player.x - 16, player.y - 22 - bob, 8, 14);

  // Head & iconic broad desert sun-hat with gleaming brass pin.
  ctx.fillStyle = '#f2c197';
  ctx.beginPath();
  ctx.arc(player.x, player.y - 42 - bob, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f5d287';
  ctx.strokeStyle = '#6f421a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(player.x, player.y - 47 - bob, 19, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d92638';
  ctx.beginPath();
  ctx.arc(player.x, player.y - 51 - bob, 9, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#ffe684';
  ctx.beginPath();
  ctx.arc(player.x + 4, player.y - 49 - bob, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Crimson-sailed Sand-Skiff with carved hull, outrigger runners, and billowing curved lateen sail. */
function drawSandSkiff(ctx, skiff, wind, occupied, time) {
  ctx.save();
  ctx.translate(skiff.x, skiff.y);

  // Deep grounded indigo shadow beneath hull & soaring sail.
  ctx.save();
  ctx.translate(16, 14);
  ctx.rotate(skiff.heading);
  ctx.fillStyle = 'rgba(30, 22, 58, 0.44)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 52, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Hull rotated toward heading.
  ctx.save();
  ctx.rotate(skiff.heading);

  // Twin brass outrigger skis carving golden salt-flat grooves.
  ctx.strokeStyle = '#f2c155';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-28, -22);
  ctx.lineTo(30, -20);
  ctx.moveTo(-28, 22);
  ctx.lineTo(30, 20);
  ctx.stroke();
  // Crossbar struts.
  ctx.strokeStyle = '#5c2818';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-10, -22);
  ctx.lineTo(-10, 22);
  ctx.moveTo(12, -21);
  ctx.lineTo(12, 21);
  ctx.stroke();

  // Carved cedar skiff hull with sharp desert prow.
  ctx.fillStyle = '#73301d';
  ctx.strokeStyle = '#f4c762';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.quadraticCurveTo(22, -19, -32, -15);
  ctx.lineTo(-40, 0);
  ctx.lineTo(-32, 15);
  ctx.quadraticCurveTo(22, 19, 46, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Deck plank ribs.
  ctx.fillStyle = '#b45a33';
  ctx.fillRect(-26, -9, 42, 18);

  // Vivid cobalt rider silhouette when Kira is aboard steering the tiller!
  if (occupied) {
    ctx.fillStyle = PALETTE.cobalt;
    ctx.strokeStyle = '#fff1cb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-14, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5d287';
    ctx.beginPath();
    ctx.arc(-12, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Tall billowing curved crimson lateen sail (visually rises ABOVE hull in 2.5D!).
  const flutter = Math.sin(time * (5 + wind.speed * 8)) * (2.5 + wind.speed * 4);
  const sailDir = wind.angle;
  const puff = (20 + skiff.sailBillow * 34);
  const bx = Math.cos(sailDir) * puff;
  const by = Math.sin(sailDir) * puff * 0.65;

  // Mast pole.
  ctx.strokeStyle = '#472112';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -104);
  ctx.stroke();

  // Glowing golden boost wake aura around mast during Space wind-gust boost.
  if (skiff.boostTimer > 0) {
    const bg = ctx.createRadialGradient(0, -34, 8, 0, -34, 72);
    bg.addColorStop(0, 'rgba(255, 244, 178, 0.72)');
    bg.addColorStop(1, 'rgba(69, 244, 226, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, -34, 72, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sweeping crimson curved sail cloth.
  ctx.fillStyle = PALETTE.crimson;
  ctx.strokeStyle = '#6d101d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -106);
  ctx.quadraticCurveTo(bx * 1.15 + 32, -62 + flutter, bx * 0.78 + 38, -24 + by * 0.35);
  ctx.quadraticCurveTo(bx * 0.25, -18, -26, -24);
  ctx.quadraticCurveTo(bx * 0.45 - 6, -68 - flutter * 0.5, 0, -106);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bright sunlit cream & gold chevron stripe on sail (pops effortlessly at 25% scale!).
  ctx.fillStyle = '#fff2ce';
  ctx.beginPath();
  ctx.moveTo(0, -76);
  ctx.quadraticCurveTo(bx * 0.8 + 18, -58 + flutter * 0.6, bx * 0.65 + 28, -42);
  ctx.lineTo(bx * 0.6 + 22, -32);
  ctx.quadraticCurveTo(bx * 0.75 + 14, -48 + flutter * 0.6, -4, -64);
  ctx.closePath();
  ctx.fill();

  // Highlight sunlit crimson ridge.
  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -104);
  ctx.quadraticCurveTo(bx * 1.05 + 26, -62 + flutter, bx * 0.72 + 34, -26 + by * 0.3);
  ctx.stroke();

  // Masthead cobalt wind-pennant streamer!
  ctx.fillStyle = '#38f4e2';
  ctx.beginPath();
  ctx.moveTo(0, -106);
  ctx.lineTo(Math.cos(sailDir) * (24 + wind.speed * 22), -108 + Math.sin(sailDir) * 14 + flutter);
  ctx.lineTo(0, -98);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawDustParticles(ctx, dust) {
  ctx.save();
  for (const p of dust) {
    const t = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = t * p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.size * 1.25, p.size * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSparkParticles(ctx, sparks) {
  ctx.save();
  for (const s of sparks) {
    const t = Math.max(0, s.life / s.maxLife);
    ctx.globalAlpha = t;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * (0.4 + t * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWorldPrompt(ctx, prompt, time) {
  const bob = Math.sin(time * 5) * 4;
  const text = `[${prompt.key}] ${prompt.label}`;
  ctx.save();
  ctx.font = '800 18px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 26;
  const x = prompt.x - tw * 0.5;
  const y = prompt.y - 22 + bob;

  ctx.fillStyle = 'rgba(28, 17, 11, 0.92)';
  ctx.strokeStyle = '#ffd86b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, tw, 36, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff5dc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, prompt.x, y + 18);
  ctx.restore();
}

function drawWindStreaks(ctx, wind, vw, vh, time) {
  const count = wind.state === 'GALE' ? 30 : wind.state === 'BREEZE' ? 14 : 5;
  const vec = getWindVector(wind);
  const len = wind.state === 'GALE' ? 125 : wind.state === 'BREEZE' ? 68 : 26;
  const speedPx = wind.state === 'GALE' ? 880 : wind.state === 'BREEZE' ? 340 : 75;

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const seedX = ((i * 197.3) % vw);
    const seedY = ((i * 113.7) % vh);
    const sx = ((seedX + vec.x * time * speedPx) % vw + vw) % vw;
    const sy = ((seedY + vec.y * time * speedPx) % vh + vh) % vh;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(130, 255, 240, 0.38)' : 'rgba(255, 245, 210, 0.44)';
    ctx.lineWidth = wind.state === 'GALE' ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - vec.x * len, sy - vec.y * len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpeedLines(ctx, vw, vh, intensity, time) {
  ctx.save();
  const cx = vw * 0.5;
  const cy = vh * 0.5;
  ctx.strokeStyle = `rgba(255, 245, 200, ${0.42 * intensity})`;
  ctx.lineWidth = 3;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + Math.sin(time * 9 + i) * 0.08;
    const r0 = 330 + (i % 3) * 40;
    const r1 = 680;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.65);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.65);
    ctx.stroke();
  }
  ctx.restore();
}
