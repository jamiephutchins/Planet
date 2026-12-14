(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LandmarkModels = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  // ==========================================================================
  // 3D FACETED LOW-POLY LANDMARK ENGINE & CLAY SCULPTOR
  // Renders Volcanoes, Geysers, Hydrothermal Vents, Ancient Monoliths,
  // Glacial Icebergs, and Crystal Spires in the EXACT same crisp 3D faceted
  // triangle-mesh style as AnimalModels, PlantModels, and 3D Street Terrain!
  // ==========================================================================

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hexToRgb(h) {
    var s = String(h || '#4b5563').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16);
    if (isNaN(n)) n = 0x4b5563;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shadeHex(hex, mul) {
    var c = hexToRgb(hex);
    return '#' + [clamp(Math.round(c[0] * mul), 0, 255), clamp(Math.round(c[1] * mul), 0, 255), clamp(Math.round(c[2] * mul), 0, 255)]
      .map(function (v) { var s = v.toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  }
  function blendHex(h1, h2, t) {
    var a = hexToRgb(h1), b = hexToRgb(h2);
    return '#' + [clamp(Math.round(lerp(a[0], b[0], t)), 0, 255), clamp(Math.round(lerp(a[1], b[1], t)), 0, 255), clamp(Math.round(lerp(a[2], b[2], t)), 0, 255)]
      .map(function (v) { var s = v.toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  }
  function hashSeed(str) {
    var h = 2166136261 >>> 0;
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  }

  function createMesh(name) { return { name: name || 'landmark', vertices: [], faces: [], vAnim: [] }; }
  function addV(m, x, y, z) { m.vertices.push([x, y, z]); m.vAnim.push(null); return m.vertices.length - 1; }
  function addTri(m, a, b, c, color, emissive) { m.faces.push({ a: a, b: b, c: c, color: color, emissive: !!emissive }); }
  function addQuad(m, a, b, c, d, color, emissive) { addTri(m, a, b, c, color, emissive); addTri(m, a, c, d, color, emissive); }
  function tagVerts(m, startIdx, type, pivot, phaseOff) {
    var tag = { type: type, px: pivot[0], py: pivot[1], pz: pivot[2], off: phaseOff || 0 };
    for (var i = startIdx; i < m.vAnim.length; i++) m.vAnim[i] = tag;
  }

  // Faceted rock / snow / crystal boulder lobe
  function addRockLobe(m, cx, cy, cz, rx, ry, rz, segs, rings, color, jag, emissive) {
    var jAmt = jag !== undefined ? jag : 0.14;
    var ringIdxs = [];
    var topIdx = addV(m, cx, cy + ry, cz);
    var botIdx = addV(m, cx, Math.max(0, cy - ry * 0.85), cz);
    for (var r = 1; r < rings; r++) {
      var phi = (r / rings) * Math.PI;
      var sp = Math.sin(phi), cp = Math.cos(phi);
      var row = [];
      for (var s = 0; s < segs; s++) {
        var th = (s / segs) * Math.PI * 2 + (r % 2) * (Math.PI / segs);
        var j = 1 + Math.sin(th * 3.1 + r * 2.4 + cx * 5 + cz * 4) * jAmt;
        row.push(addV(m, cx + Math.cos(th) * sp * rx * j, Math.max(0, cy + cp * ry * j), cz + Math.sin(th) * sp * rz * j));
      }
      ringIdxs.push(row);
    }
    for (var s0 = 0; s0 < segs; s0++) {
      var s1 = (s0 + 1) % segs;
      addTri(m, topIdx, ringIdxs[0][s1], ringIdxs[0][s0], shadeHex(color, 1.08), emissive);
      addTri(m, botIdx, ringIdxs[ringIdxs.length - 1][s0], ringIdxs[ringIdxs.length - 1][s1], shadeHex(color, 0.78), emissive);
    }
    for (var ri = 0; ri < ringIdxs.length - 1; ri++) {
      for (var si = 0; si < segs; si++) {
        var sn = (si + 1) % segs;
        addQuad(m, ringIdxs[ri][si], ringIdxs[ri][sn], ringIdxs[ri + 1][sn], ringIdxs[ri + 1][si], (ri + si) % 2 === 0 ? color : shadeHex(color, 0.91), emissive);
      }
    }
  }

  // Faceted hexagonal crystal / obelisk spire column
  function addFacetedSpire(m, bx, by, bz, yaw, tilt, rBase, rTop, height, sides, color, tipColor, emissive) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var ct = Math.cos(tilt), st = Math.sin(tilt);
    var ax = cy * st, ay = ct, az = sy * st;
    var rx = -sy, ry = 0, rz = cy;
    var ux = ay * rz - az * ry, uy = az * rx - ax * rz, uz = ax * ry - ay * rx;
    var baseRing = [], topRing = [];
    for (var s = 0; s < sides; s++) {
      var a = (s / sides) * Math.PI * 2;
      var ca = Math.cos(a), sa = Math.sin(a);
      baseRing.push(addV(m, bx + (rx * ca + ux * sa) * rBase, Math.max(0, by + (ry * ca + uy * sa) * rBase), bz + (rz * ca + uz * sa) * rBase));
      var midH = height * 0.78;
      topRing.push(addV(m, bx + ax * midH + (rx * ca + ux * sa) * rTop, Math.max(0, by + ay * midH + (ry * ca + uy * sa) * rTop), bz + az * midH + (rz * ca + uz * sa) * rTop));
    }
    var apex = addV(m, bx + ax * height, Math.max(0.02, by + ay * height), bz + az * height);
    for (var i = 0; i < sides; i++) {
      var n = (i + 1) % sides;
      addQuad(m, baseRing[i], baseRing[n], topRing[n], topRing[i], i % 2 === 0 ? color : shadeHex(color, 0.88), emissive);
      addTri(m, apex, topRing[n], topRing[i], tipColor || shadeHex(color, 1.14), emissive);
    }
  }

  // Multi-tier volcanic / sinter / chimney sculpted cone with recessed crater/opening!
  function addCraterCone(m, cx, cz, height, baseR, rimR, tiers, sides, jag, rockCol, rockAlt, coreCol, accentCol, lavaRibs, snowCap, seed) {
    var rings = [];
    for (var ti = 0; ti <= tiers; ti++) {
      var t = ti / tiers;
      var curveR = lerp(baseR, rimR, Math.pow(t, 0.74));
      var yBase = t * height;
      var row = [];
      for (var s = 0; s < sides; s++) {
        var ang = (s / sides) * Math.PI * 2 + t * 0.14;
        var rib = Math.sin(ang * (sides * 0.5) + seed) * 0.10 * (1 - t * 0.4);
        var noise = Math.sin(ang * 3.0 + t * 5.2 + seed * 1.7) * jag * (0.35 + t * 0.65);
        var rad = Math.max(rimR * 0.35, curveR * (1 + rib + noise));
        var yJ = (ti === 0) ? 0 : (yBase + (ti === tiers ? Math.sin(ang * 4 + seed) * jag * height * 0.12 : 0));
        row.push(addV(m, cx + Math.cos(ang) * rad, Math.max(0, yJ), cz + Math.sin(ang) * rad));
      }
      rings.push(row);
    }

    // Exterior faceted slopes (rock ridges + optional lava veins + alpine snow cap!)
    for (var ri = 0; ri < tiers; ri++) {
      var tMid = (ri + 0.5) / tiers;
      for (var si = 0; si < sides; si++) {
        var sn = (si + 1) % sides;
        var isLavaSlot = lavaRibs && (si % 3 === 0) && tMid > 0.32;
        var isSnowSlot = snowCap && !isLavaSlot && tMid > 0.64;
        var col = isLavaSlot
          ? blendHex(coreCol, '#fef08a', tMid > 0.8 ? 0.45 : 0.15)
          : (isSnowSlot ? accentCol : ((ri + si) % 2 === 0 ? rockCol : rockAlt));
        addQuad(m, rings[ri][si], rings[ri][sn], rings[ri + 1][sn], rings[ri + 1][si], col, isLavaSlot);
      }
    }

    // Recessed glowing crater / spring throat inside summit rim!
    var rimRow = rings[tiers];
    var innerR = rimR * 0.58;
    var pitY = Math.max(0.05, height * 0.80);
    var innerRow = [];
    for (var s2 = 0; s2 < sides; s2++) {
      var a2 = (s2 / sides) * Math.PI * 2 + 0.14;
      innerRow.push(addV(m, cx + Math.cos(a2) * innerR, pitY, cz + Math.sin(a2) * innerR));
    }
    var pitCenter = addV(m, cx, pitY - height * 0.04, cz);
    for (var si2 = 0; si2 < sides; si2++) {
      var sn2 = (si2 + 1) % sides;
      addQuad(m, rimRow[si2], rimRow[sn2], innerRow[sn2], innerRow[si2], shadeHex(rockCol, 0.58), false);
      addTri(m, pitCenter, innerRow[si2], innerRow[sn2], si2 % 2 === 0 ? coreCol : shadeHex(coreCol, 1.18), true);
    }
  }

  // ==========================================================================
  // 7 ICONIC 3D FACETED LANDMARK PRESETS (SCULPTABLE IN WORKSHOP & IN-GAME!)
  // ==========================================================================
  var LANDMARK_PRESETS = {
    stratovolcano: {
      id: 'stratovolcano', kind: 'volcano', name: 'Magma Stratovolcano', icon: '🌋',
      height: 1.55, width: 1.35, crater: 0.28, jagged: 0.18, twist: 0.0, leanX: 0.0, subPeaks: 1,
      lavaVeins: true, snowCap: false, activeFx: true,
      palette: { rock: '#47434a', rockAlt: '#333036', core: '#f97316', accent: '#fde047' }
    },
    snow_volcano: {
      id: 'snow_volcano', kind: 'volcano', name: 'Alpine Frost Volcano', icon: '🏔️',
      height: 1.75, width: 1.45, crater: 0.22, jagged: 0.22, twist: 0.12, leanX: 0.05, subPeaks: 2,
      lavaVeins: true, snowCap: true, activeFx: true,
      palette: { rock: '#525866', rockAlt: '#3d4352', core: '#fb923c', accent: '#e8f4fc' }
    },
    thermal_geyser: {
      id: 'thermal_geyser', kind: 'geyser', name: 'Turquoise Thermal Geyser', icon: '💨',
      height: 0.82, width: 1.15, crater: 0.42, jagged: 0.15, twist: 0.0, leanX: 0.0, subPeaks: 2,
      lavaVeins: false, snowCap: false, activeFx: true,
      palette: { rock: '#c9b38c', rockAlt: '#a8916a', core: '#38bdf8', accent: '#f0f9ff' }
    },
    hydro_vent: {
      id: 'hydro_vent', kind: 'vent', name: 'Abyssal Black-Smoker Vent', icon: '♨️',
      height: 1.48, width: 0.92, crater: 0.30, jagged: 0.24, twist: 0.18, leanX: 0.08, subPeaks: 3,
      lavaVeins: true, snowCap: false, activeFx: true,
      palette: { rock: '#2d3748', rockAlt: '#1e293b', core: '#f97316', accent: '#fdba74' }
    },
    ancient_monolith: {
      id: 'ancient_monolith', kind: 'monolith', name: 'Ancient Rune Monolith', icon: '🗿',
      height: 1.82, width: 0.85, crater: 0.18, jagged: 0.12, twist: 0.08, leanX: 0.0, subPeaks: 2,
      lavaVeins: false, snowCap: false, activeFx: true,
      palette: { rock: '#334155', rockAlt: '#1e293b', core: '#a855f7', accent: '#38bdf8' }
    },
    glacial_iceberg: {
      id: 'glacial_iceberg', kind: 'iceberg', name: 'Crystalline Glacial Iceberg', icon: '🧊',
      height: 1.40, width: 1.45, crater: 0.15, jagged: 0.26, twist: 0.0, leanX: 0.10, subPeaks: 3,
      lavaVeins: false, snowCap: true, activeFx: false,
      palette: { rock: '#7dd3fc', rockAlt: '#38bdf8', core: '#0284c7', accent: '#f0f9ff' }
    },
    crystal_spire: {
      id: 'crystal_spire', kind: 'crystal_spire', name: 'Prism Crystal Outcrop', icon: '💎',
      height: 1.50, width: 1.15, crater: 0.20, jagged: 0.16, twist: 0.14, leanX: 0.0, subPeaks: 4,
      lavaVeins: false, snowCap: false, activeFx: true,
      palette: { rock: '#475569', rockAlt: '#334155', core: '#ec4899', accent: '#67e8f9' }
    }
  };

  function buildLandmarkModel(config) {
    var baseP = (config && config.preset && LANDMARK_PRESETS[config.preset])
      ? LANDMARK_PRESETS[config.preset]
      : ((config && config.kind === 'geyser') ? LANDMARK_PRESETS.thermal_geyser
        : (config && config.kind === 'vent') ? LANDMARK_PRESETS.hydro_vent
        : (config && config.kind === 'monolith') ? LANDMARK_PRESETS.ancient_monolith
        : (config && config.kind === 'iceberg') ? LANDMARK_PRESETS.glacial_iceberg
        : (config && config.kind === 'crystal_spire') ? LANDMARK_PRESETS.crystal_spire
        : LANDMARK_PRESETS.stratovolcano);

    var cfg = Object.assign({}, baseP, config || {});
    var pal = Object.assign({}, baseP.palette, cfg.palette || {});
    var H = clamp(cfg.height !== undefined ? cfg.height : 1.5, 0.45, 2.45);
    var W = clamp(cfg.width !== undefined ? cfg.width : 1.2, 0.45, 2.20);
    var crater = clamp(cfg.crater !== undefined ? cfg.crater : 0.28, 0.08, 0.65);
    var jag = clamp(cfg.jagged !== undefined ? cfg.jagged : 0.18, 0.02, 0.42);
    var subN = clamp(Math.round(cfg.subPeaks !== undefined ? cfg.subPeaks : 1), 0, 5);
    var seed = (cfg.seed !== undefined ? cfg.seed : (hashSeed(cfg.name || cfg.kind) % 997));

    var m = createMesh(cfg.name || baseP.name);

    if (cfg.kind === 'volcano') {
      // Main sculpted 3D faceted stratovolcano cone + jagged crater + lava veins + optional snow cap!
      addCraterCone(m, 0, 0, H, 1.05 * W, 1.05 * W * crater, 5, 11, jag, pal.rock, pal.rockAlt, pal.core, pal.accent, cfg.lavaVeins !== false, !!cfg.snowCap, seed);
      // Secondary sculpted parasitic side cones / rock buttresses
      for (var vp = 0; vp < Math.min(3, subN); vp++) {
        var va = (vp / Math.max(1, Math.min(3, subN))) * Math.PI * 2 + seed * 0.7;
        var vDist = 0.64 * W;
        var subH = H * (0.46 + (vp % 2) * 0.14);
        var subR = 0.52 * W;
        addCraterCone(m, Math.cos(va) * vDist, Math.sin(va) * vDist, subH, subR, subR * 0.26, 3, 7, jag * 0.9, pal.rockAlt, pal.rock, pal.core, pal.accent, vp === 0 && cfg.lavaVeins !== false, !!cfg.snowCap, seed + vp * 11);
      }
      // Animated 3D faceted lava-bomb / eruption plume emerging from caldera!
      if (cfg.activeFx !== false) {
        var plStart = m.vertices.length;
        addRockLobe(m, 0, H * 1.10, 0, 0.24 * W * (0.6 + crater), 0.22 * H * 0.6, 0.24 * W * (0.6 + crater), 7, 3, pal.core, 0.16, true);
        addRockLobe(m, 0.08 * W, H * 1.34, -0.05 * W, 0.28 * W * 0.6, 0.20 * H * 0.5, 0.26 * W * 0.6, 6, 3, '#94a3b8', 0.22, false);
        addRockLobe(m, -0.10 * W, H * 1.54, 0.08 * W, 0.34 * W * 0.6, 0.18 * H * 0.5, 0.32 * W * 0.6, 6, 3, '#cbd5e1', 0.22, false);
        tagVerts(m, plStart, 'erupt_plume', [0, H * 0.92, 0], seed);
      }
    } else if (cfg.kind === 'geyser') {
      // Sculpted 3D terraced silica sinter mound + turquoise geothermal basin + live 3D erupting water jet!
      addCraterCone(m, 0, 0, H * 0.72, 0.95 * W, 0.95 * W * Math.max(0.32, crater), 4, 10, jag, pal.rock, pal.rockAlt, pal.core, pal.accent, false, false, seed);
      // Terraced travertine mineral pool steps around base
      for (var gp = 0; gp < Math.min(4, subN + 2); gp++) {
        var ga = (gp / Math.max(2, subN + 2)) * Math.PI * 2 + seed;
        var gDist = 0.78 * W;
        addRockLobe(m, Math.cos(ga) * gDist, 0.10 * H, Math.sin(ga) * gDist, 0.36 * W, 0.16 * H, 0.32 * W, 7, 3, gp % 2 === 0 ? pal.rock : pal.rockAlt, 0.14, false);
      }
      // Animated 3D faceted geyser water/steam jet spire!
      if (cfg.activeFx !== false) {
        var jetStart = m.vertices.length;
        addFacetedSpire(m, 0, H * 0.58, 0, 0, 0, 0.22 * W * crater * 2.2, 0.10 * W, H * 1.55, 7, pal.core, pal.accent, true);
        addRockLobe(m, 0, H * 2.05, 0, 0.32 * W, 0.26 * H, 0.32 * W, 7, 3, pal.accent, 0.18, true);
        tagVerts(m, jetStart, 'geyser_jet', [0, H * 0.58, 0], seed);
      }
    } else if (cfg.kind === 'vent') {
      // Multi-chimney dark basalt submarine hydrothermal black-smoker cluster!
      addCraterCone(m, 0, 0, H, 0.58 * W, 0.58 * W * Math.max(0.26, crater), 5, 8, jag * 1.2, pal.rock, pal.rockAlt, pal.core, pal.accent, true, false, seed);
      for (var ch = 0; ch < Math.min(4, Math.max(1, subN)); ch++) {
        var ca = (ch / Math.max(1, Math.min(4, subN))) * Math.PI * 2 + 0.5;
        var cd = 0.44 * W;
        addCraterCone(m, Math.cos(ca) * cd, Math.sin(ca) * cd, H * (0.58 + (ch % 2) * 0.18), 0.34 * W, 0.11 * W, 4, 7, jag, pal.rockAlt, pal.rock, pal.core, pal.accent, ch % 2 === 0, false, seed + ch * 7);
      }
      if (cfg.activeFx !== false) {
        var vmStart = m.vertices.length;
        addRockLobe(m, 0, H * 1.18, 0, 0.22 * W, 0.24 * H * 0.55, 0.22 * W, 6, 3, pal.accent, 0.18, true);
        addRockLobe(m, 0.08 * W, H * 1.48, -0.06 * W, 0.28 * W, 0.24 * H * 0.55, 0.26 * W, 6, 3, '#475569', 0.22, false);
        tagVerts(m, vmStart, 'erupt_plume', [0, H * 0.96, 0], seed);
      }
    } else if (cfg.kind === 'monolith') {
      // Sculpted stepped stone plinth + towering ancient rune-veined obelisk + orbiting crystal shards!
      addCraterCone(m, 0, 0, H * 0.22, 0.92 * W, 0.62 * W, 2, 6, jag * 0.5, pal.rockAlt, pal.rock, pal.core, pal.accent, false, false, seed);
      addFacetedSpire(m, 0, H * 0.16, 0, 0.2, 0.02, 0.38 * W, 0.26 * W, H * 0.98, 4, pal.rock, pal.core, false);
      // Glowing carved rune band wrapped around monolith
      addRockLobe(m, 0, H * 0.62, 0, 0.35 * W, 0.08 * H, 0.35 * W, 4, 2, pal.core, 0.02, true);
      // Flanking angled stone shards / pillars
      for (var mp = 0; mp < Math.min(4, subN + 1); mp++) {
        var ma = (mp / Math.max(2, subN + 1)) * Math.PI * 2 + 0.4;
        addFacetedSpire(m, Math.cos(ma) * 0.62 * W, 0, Math.sin(ma) * 0.62 * W, ma, 0.24, 0.16 * W, 0.08 * W, H * (0.44 + (mp % 2) * 0.14), 5, pal.rockAlt, pal.accent, false);
      }
      if (cfg.activeFx !== false) {
        var orbStart = m.vertices.length;
        addFacetedSpire(m, 0, H * 1.24, 0, 0, 0, 0.15 * W, 0.02 * W, 0.36 * H, 5, pal.accent, '#ffffff', true);
        tagVerts(m, orbStart, 'float_bob', [0, H * 1.24, 0], seed);
      }
    } else if (cfg.kind === 'iceberg') {
      // Dramatic multi-peak sculpted 3D crystalline glacial iceberg!
      addCraterCone(m, 0, 0, H * 0.35, 1.18 * W, 0.88 * W, 2, 8, jag, pal.rockAlt, pal.rock, pal.accent, pal.accent, false, true, seed);
      addFacetedSpire(m, -0.08 * W, H * 0.15, 0.04 * W, 0.4, 0.14, 0.62 * W, 0.18 * W, H * 0.95, 6, pal.rock, pal.accent, false);
      for (var ip = 0; ip < Math.min(4, Math.max(2, subN)); ip++) {
        var ia = (ip / Math.max(2, Math.min(4, subN))) * Math.PI * 2 + 0.6;
        addFacetedSpire(m, Math.cos(ia) * 0.48 * W, H * 0.10, Math.sin(ia) * 0.48 * W, ia, 0.26, 0.36 * W, 0.10 * W, H * (0.58 + (ip % 2) * 0.22), 5, ip % 2 === 0 ? pal.accent : pal.rock, '#ffffff', false);
      }
    } else {
      // Giant Prism Crystal Outcrop erupting from a rugged low-poly rock boulder!
      addRockLobe(m, 0, 0.22 * H, 0, 0.82 * W, 0.28 * H, 0.78 * W, 8, 3, pal.rock, jag, false);
      addFacetedSpire(m, 0, 0.22 * H, 0, 0.3, 0.08, 0.24 * W, 0.15 * W, H * 0.95, 6, pal.core, pal.accent, true);
      var cCnt = Math.min(6, Math.max(3, subN + 2));
      for (var ci = 0; ci < cCnt; ci++) {
        var ca2 = (ci / cCnt) * Math.PI * 2 + 0.2;
        addFacetedSpire(m, Math.cos(ca2) * 0.28 * W, 0.18 * H, Math.sin(ca2) * 0.28 * W, ca2, 0.36 + (ci % 2) * 0.16, 0.15 * W, 0.08 * W, H * (0.56 + (ci % 3) * 0.15), 5, ci % 2 === 0 ? pal.core : pal.accent, '#ffffff', true);
      }
    }

    // Apply 3D Clay Sculpting Deformations (Twist + Lean/Overhang — keeps base firmly planted at y = 0!)
    var tw = cfg.twist || 0;
    var lx = cfg.leanX || 0;
    var lz = cfg.leanZ || 0;
    if (Math.abs(tw) > 0.001 || Math.abs(lx) > 0.001 || Math.abs(lz) > 0.001) {
      for (var vi = 0; vi < m.vertices.length; vi++) {
        var v = m.vertices[vi];
        var y = v[1];
        if (y <= 0.015) continue;
        var x = v[0], z = v[2];
        if (Math.abs(tw) > 0.001) {
          var ta = y * tw * 0.55;
          var ct2 = Math.cos(ta), st2 = Math.sin(ta);
          var nx = x * ct2 - z * st2;
          var nz = x * st2 + z * ct2;
          x = nx; z = nz;
        }
        var bf = y * y * 0.20;
        v[0] = x + lx * bf;
        v[1] = Math.max(0, y);
        v[2] = z + lz * bf;
      }
    }

    return { name: cfg.name || baseP.name, kind: cfg.kind, config: cfg, palette: pal, mesh: m };
  }

  function renderLandmark3DToCanvas(ctx, model, opts) {
    if (!ctx || !model || !model.mesh) return;
    var o = opts || {};
    var cx = o.cx !== undefined ? o.cx : 80;
    var cy = o.cy !== undefined ? o.cy : 132;
    var scale = o.scale !== undefined ? o.scale : 46;
    var yaw = o.yaw !== undefined ? o.yaw : 0.45;
    var pitch = o.pitch !== undefined ? o.pitch : 0.24;
    var phase = o.phase || 0;

    var verts = model.mesh.vertices;
    var vAnim = model.mesh.vAnim;
    var faces = model.mesh.faces;
    var cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);

    var autoScale = scale;
    if (o.autoFitHeight) {
      var maxY = 1.4, maxR = 0.9;
      for (var k = 0; k < verts.length; k++) {
        if (verts[k][1] > maxY) maxY = verts[k][1];
        var rr = Math.sqrt(verts[k][0] * verts[k][0] + verts[k][2] * verts[k][2]);
        if (rr > maxR) maxR = rr;
      }
      autoScale = Math.min(scale, o.autoFitHeight / (maxY + 0.35), (o.autoFitWidth || o.autoFitHeight) / (maxR * 2.25 + 0.3));
    }

    var doAnim = Math.abs(phase) > 0.0001;
    var tv = new Array(verts.length);
    for (var i = 0; i < verts.length; i++) {
      var v = verts[i];
      var vx = v[0], vy = v[1], vz = v[2];
      if (doAnim && vAnim && vAnim[i]) {
        var an = vAnim[i];
        var dx = vx - an.px, dy = vy - an.py, dz = vz - an.pz;
        if (an.type === 'erupt_plume') {
          var rise = ((phase * 0.45 + an.off) % 1);
          var swell = 0.85 + Math.sin(phase * 2.4 + an.off) * 0.22;
          vx = an.px + dx * swell + Math.sin(phase * 1.8 + vy * 2.2) * 0.08;
          vy = an.py + dy * (0.9 + rise * 0.38);
          vz = an.pz + dz * swell;
        } else if (an.type === 'geyser_jet') {
          var jetH = 0.25 + 0.85 * Math.pow(0.5 + 0.5 * Math.sin(phase * 1.9 + an.off), 1.4);
          vx = an.px + dx * (0.85 + 0.25 * jetH);
          vy = an.py + dy * jetH;
          vz = an.pz + dz * (0.85 + 0.25 * jetH);
        } else if (an.type === 'float_bob') {
          var bob = Math.sin(phase * 2.4 + an.off) * 0.10;
          var spinA = phase * 0.9;
          var cs = Math.cos(spinA), ss = Math.sin(spinA);
          vx = an.px + dx * cs - dz * ss;
          vy = an.py + dy + bob;
          vz = an.pz + dx * ss + dz * cs;
        }
      }
      var x1 = vx * cyaw - vz * syaw;
      var z1 = vx * syaw + vz * cyaw;
      var y2 = vy * cp - z1 * sp;
      var z2 = vy * sp + z1 * cp;
      tv[i] = [x1, y2, z2];
    }

    if (o.groundShadow !== false) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, autoScale * 0.92, autoScale * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    var tris = [];
    for (var fi = 0; fi < faces.length; fi++) {
      var f = faces[fi];
      var a = tv[f.a], b = tv[f.b], c = tv[f.c];
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      var vvx = c[0] - a[0], vvy = c[1] - a[1], vvz = c[2] - a[2];
      var nx = uy * vvz - uz * vvy, ny = uz * vvx - ux * vvz, nz = ux * vvy - uy * vvx;
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      var dot = clamp(nx * 0.45 + ny * 0.74 + nz * 0.50, -1, 1);
      var lit = f.emissive ? (0.95 + (dot * 0.5 + 0.5) * 0.22) : (0.58 + (dot * 0.5 + 0.5) * 0.52);
      tris.push({
        z: (a[2] + b[2] + c[2]) * 0.333,
        ax: cx + a[0] * autoScale, ay: cy - a[1] * autoScale,
        bx: cx + b[0] * autoScale, by: cy - b[1] * autoScale,
        cx: cx + c[0] * autoScale, cy: cy - c[1] * autoScale,
        col: shadeHex(f.color, lit)
      });
    }
    tris.sort(function (a, b) { return a.z - b.z; });
    for (var ti = 0; ti < tris.length; ti++) {
      var t = tris[ti];
      ctx.fillStyle = t.col;
      ctx.strokeStyle = t.col;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(t.ax, t.ay);
      ctx.lineTo(t.bx, t.by);
      ctx.lineTo(t.cx, t.cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  var lmSpriteCache = Object.create(null);
  function getCachedLandmarkSprite(cfgOrPreset, yawBucket, animBin, activeFx) {
    var cfg = (typeof cfgOrPreset === 'string') ? (LANDMARK_PRESETS[cfgOrPreset] || LANDMARK_PRESETS.stratovolcano) : (cfgOrPreset || LANDMARK_PRESETS.stratovolcano);
    var yB = (yawBucket || 0) & 3;
    var aB = activeFx ? ((animBin || 0) & 3) : 0;
    var key = [
      cfg.id || cfg.preset || cfg.kind, cfg.kind,
      Math.round((cfg.height || 1.5) * 10), Math.round((cfg.width || 1.2) * 10),
      Math.round((cfg.crater || 0.28) * 10), Math.round((cfg.jagged || 0.18) * 10),
      Math.round((cfg.twist || 0) * 10), Math.round((cfg.leanX || 0) * 10),
      cfg.subPeaks || 0, cfg.lavaVeins ? 1 : 0, cfg.snowCap ? 1 : 0,
      cfg.palette && cfg.palette.rock, cfg.palette && cfg.palette.core,
      activeFx ? 1 : 0, yB, aB
    ].join('|');
    if (lmSpriteCache[key]) return lmSpriteCache[key];

    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    var model = buildLandmarkModel(Object.assign({}, cfg, { activeFx: !!activeFx }));
    var animPhases = [0.2, 1.1, 2.2, 3.3];
    renderLandmark3DToCanvas(cv.getContext('2d'), model, {
      cx: 128, cy: 224, scale: 68, autoFitHeight: 200, autoFitWidth: 228,
      yaw: 0.35 + yB * 0.82, pitch: 0.24, phase: activeFx ? animPhases[aB] : 0, groundShadow: true
    });
    lmSpriteCache[key] = cv;
    return cv;
  }

  return {
    version: '1.0.0',
    LANDMARK_PRESETS: LANDMARK_PRESETS,
    buildLandmarkModel: buildLandmarkModel,
    renderLandmark3DToCanvas: renderLandmark3DToCanvas,
    getCachedLandmarkSprite: getCachedLandmarkSprite,
    clearSpriteCache: function () { lmSpriteCache = Object.create(null); }
  };
}));
