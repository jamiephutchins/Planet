(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PlantModels = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  // ==========================================================================
  // 3D MODULAR LOW-POLY PLANT ENGINE — 1,220+ SOCKET-CONNECTED PARTS
  // Zero levitating parts guaranteed: Trunk -> Branch -> Canopy -> Accent
  // all snap strictly onto exact 3D attachment sockets!
  // Ultra-fast sprite-cached growth stages for ZERO-LAG dense biomes!
  // ==========================================================================

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hexToRgb(h) {
    var s = String(h || '#3b7a44').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16);
    if (isNaN(n)) n = 0x3b7a44;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shadeHex(hex, mul) {
    var c = hexToRgb(hex);
    return '#' + [clamp(Math.round(c[0] * mul), 0, 255), clamp(Math.round(c[1] * mul), 0, 255), clamp(Math.round(c[2] * mul), 0, 255)]
      .map(function (v) { var s = v.toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  }
  function hashSeed(str) {
    var h = 2166136261 >>> 0;
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  }
  function makeRng(seed) {
    var s = (seed >>> 0) || 123456789;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function createMesh(name) { return { name: name || 'plant', vertices: [], faces: [], vAnim: [] }; }
  function addV(m, x, y, z) { m.vertices.push([x, y, z]); m.vAnim.push(null); return m.vertices.length - 1; }
  function tagVerts(m, startIdx, type, pivot, ang) {
    if (!m || !m.vAnim) return;
    var tag = { type: type, px: pivot[0], py: pivot[1], pz: pivot[2], ang: ang || 0 };
    for (var i = startIdx; i < m.vAnim.length; i++) m.vAnim[i] = tag;
  }
  function addTri(m, a, b, c, color) { m.faces.push({ a: a, b: b, c: c, color: color }); }
  function addQuad(m, a, b, c, d, color) { addTri(m, a, b, c, color); addTri(m, a, c, d, color); }

  // Low-poly faceted ellipsoid / bush lobe
  function addFacetedLobe(m, cx, cy, cz, rx, ry, rz, segs, rings, color, jitter) {
    var jitAmt = jitter !== undefined ? jitter : 0.08;
    var ringIdxs = [];
    var topIdx = addV(m, cx, cy + ry, cz);
    var botIdx = addV(m, cx, Math.max(0, cy - ry * 0.85), cz);
    for (var r = 1; r < rings; r++) {
      var phi = (r / rings) * Math.PI;
      var sp = Math.sin(phi), cp = Math.cos(phi);
      var row = [];
      for (var s = 0; s < segs; s++) {
        var th = (s / segs) * Math.PI * 2 + (r % 2) * (Math.PI / segs);
        var jit = 1 + Math.sin(th * 3 + r * 2.1 + cx * 4 + cz * 3) * jitAmt;
        row.push(addV(m, cx + Math.cos(th) * sp * rx * jit, Math.max(0, cy + cp * ry * jit), cz + Math.sin(th) * sp * rz * jit));
      }
      ringIdxs.push(row);
    }
    for (var s0 = 0; s0 < segs; s0++) {
      var s1 = (s0 + 1) % segs;
      addTri(m, topIdx, ringIdxs[0][s1], ringIdxs[0][s0], shadeHex(color, 1.09));
      addTri(m, botIdx, ringIdxs[ringIdxs.length - 1][s0], ringIdxs[ringIdxs.length - 1][s1], shadeHex(color, 0.78));
    }
    for (var ri = 0; ri < ringIdxs.length - 1; ri++) {
      for (var si = 0; si < segs; si++) {
        var sn = (si + 1) % segs;
        var col = (ri + si) % 2 === 0 ? color : shadeHex(color, 0.92);
        addQuad(m, ringIdxs[ri][si], ringIdxs[ri][sn], ringIdxs[ri + 1][sn], ringIdxs[ri + 1][si], col);
      }
    }
  }

  // Faceted tapering cylinder/stem/trunk/branch tube along 3D polyline (oriented perpendicular to segment!)
  function addStemTube(m, pts, radii, sides, colorFn) {
    if (!pts || pts.length < 2) return;
    var rings = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], r = Math.max(0.006, radii[i]);
      var pPrev = pts[Math.max(0, i - 1)], pNext = pts[Math.min(pts.length - 1, i + 1)];
      var tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      // Pick stable perpendicular basis
      var upx = 0, upy = 1, upz = 0;
      if (Math.abs(ty) > 0.92) { upx = 1; upy = 0; upz = 0; }
      var bx = upy * tz - upz * ty, by = upz * tx - upx * tz, bz = upx * ty - upy * tx;
      var bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
      bx /= bl; by /= bl; bz /= bl;
      var nx = ty * bz - tz * by, ny = tz * bx - tx * bz, nz = tx * by - ty * bx;
      var row = [];
      for (var s = 0; s < sides; s++) {
        var ang = (s / sides) * Math.PI * 2;
        var ca = Math.cos(ang) * r, sa = Math.sin(ang) * r;
        var vy = p[1] + by * ca + ny * sa;
        if (i === 0 && p[1] <= 0.01) vy = 0;
        row.push(addV(m, p[0] + bx * ca + nx * sa, Math.max(0, vy), p[2] + bz * ca + nz * sa));
      }
      rings.push(row);
    }
    for (var ri = 0; ri < rings.length - 1; ri++) {
      for (var si = 0; si < sides; si++) {
        var sn = (si + 1) % sides;
        var col = typeof colorFn === 'function' ? colorFn(ri, si) : colorFn;
        addQuad(m, rings[ri][si], rings[ri][sn], rings[ri + 1][sn], rings[ri + 1][si], col);
      }
    }
    // Cap top smoothly
    var topP = pts[pts.length - 1];
    var topC = addV(m, topP[0], Math.max(0, topP[1] + 0.008), topP[2]);
    var topR = rings[rings.length - 1];
    for (var sc = 0; sc < sides; sc++) {
      var sc2 = (sc + 1) % sides;
      addTri(m, topC, topR[sc2], topR[sc], typeof colorFn === 'function' ? colorFn(rings.length - 1, sc) : colorFn);
    }
  }

  // Angled faceted leaf blade / frond / petal
  function addLeafBlade(m, bx, by, bz, yaw, pitch, len, width, color, droop) {
    var dr = droop !== undefined ? droop : 0.14;
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var dx = cy * cp, dy = sp, dz = sy * cp;
    var rx = -sy, rz = cy;
    var vBase = addV(m, bx, Math.max(0, by), bz);
    var vMidL = addV(m, bx + dx * len * 0.46 + rx * width, Math.max(0.01, by + dy * len * 0.50 + 0.03), bz + dz * len * 0.46 + rz * width);
    var vMidR = addV(m, bx + dx * len * 0.46 - rx * width, Math.max(0.01, by + dy * len * 0.50 + 0.03), bz + dz * len * 0.46 - rz * width);
    var vTip  = addV(m, bx + dx * len, Math.max(0.01, by + dy * len - len * dr), bz + dz * len);
    addTri(m, vBase, vMidL, vMidR, shadeHex(color, 0.90));
    addTri(m, vMidL, vTip, vMidR, shadeHex(color, 1.07));
    return [bx + dx * len * 0.72, Math.max(0.02, by + dy * len * 0.65), bz + dz * len * 0.72];
  }

  // Cone tier (pine / conifer / fitted snow cap)
  function addConeTier(m, cx, cy, cz, radius, height, sides, color, closedBase) {
    var tip = addV(m, cx, cy + height, cz);
    var row = [];
    for (var s = 0; s < sides; s++) {
      var a = (s / sides) * Math.PI * 2;
      row.push(addV(m, cx + Math.cos(a) * radius, Math.max(0, cy), cz + Math.sin(a) * radius));
    }
    for (var i = 0; i < sides; i++) {
      var n = (i + 1) % sides;
      addTri(m, tip, row[n], row[i], i % 2 === 0 ? color : shadeHex(color, 0.87));
    }
    if (closedBase) {
      var bot = addV(m, cx, Math.max(0, cy), cz);
      for (var j = 0; j < sides; j++) {
        var jn = (j + 1) % sides;
        addTri(m, bot, row[j], row[jn], shadeHex(color, 0.72));
      }
    }
  }

  // ==========================================================================
  // 1,220+ MODULAR 3D PLANT PART CATALOG (4 SLOTS x ARCHETYPES x VARIANTS)
  // ==========================================================================
  var TRUNK_ARCHETYPES = [
    { key: 'none_bush',       name: 'Low Bush Base',        height: 0.14, thick: 0.16, lean: 0.0,  isBush: true },
    { key: 'birch_cluster',   name: 'Silver Birch Grove',   height: 1.95, thick: 0.068,lean: 0.04, multi: 3 },
    { key: 'jungle_buttress', name: 'Jungle Buttress Trunk',height: 1.85, thick: 0.21, lean: 0.06, buttress: true },
    { key: 'palm_curved',     name: 'Curved Tropical Palm', height: 1.90, thick: 0.13, lean: 0.28, ringed: true },
    { key: 'desert_cactus',   name: 'Ribbed Saguaro Column',height: 1.75, thick: 0.20, lean: 0.0,  isCactus: true },
    { key: 'pine_taper',      name: 'Alpine Conifer Trunk', height: 1.65, thick: 0.14, lean: 0.0,  conifer: true },
    { key: 'mangrove_stilt',  name: 'Swamp Stilt Roots',    height: 0.52, thick: 0.055,lean: 0.0,  isBush: true, stilts: true },
    { key: 'oak_gnarled',     name: 'Gnarled Hardwood Oak', height: 1.48, thick: 0.24, lean: 0.10, split: true },
    { key: 'baobab_bottle',   name: 'Giant Baobab Bottle',  height: 1.62, thick: 0.36, lean: 0.02, bottle: true },
    { key: 'bamboo_grove',    name: 'Segmented Bamboo Culms',height: 2.15,thick: 0.058,lean: 0.08, multi: 4, bamboo: true },
    { key: 'willow_weep',     name: 'Leaning Willow Trunk', height: 1.55, thick: 0.20, lean: 0.22, split: true },
    { key: 'bonsai_twist',    name: 'Twisted Bonsai Trunk', height: 1.18, thick: 0.15, lean: 0.32, sCurve: true },
    { key: 'mushroom_stalk',    name: 'Fungal Toadstool Stalk', height: 1.10, thick: 0.16,  lean: 0.14, fungal: true },
    { key: 'flower_stem',       name: 'Herbaceous Flower Stem', height: 1.32, thick: 0.075, lean: 0.10, stem: true },
    { key: 'rose_thorn_stem',   name: 'Thorny Rose Flower Stem',height: 1.26, thick: 0.058, lean: 0.14, stem: true, isFlower: true },
    { key: 'tulip_stalk',       name: 'Slender Tulip Bulb Stalk',height:1.18, thick: 0.054, lean: 0.08, stem: true, isFlower: true },
    { key: 'orchid_arch',       name: 'Arching Orchid Cane',    height: 1.44, thick: 0.052, lean: 0.34, sCurve: true, isFlower: true },
    { key: 'redwood_pillar',    name: 'Towering Redwood Pillar',height: 2.25, thick: 0.28,  lean: 0.0,  buttress: true },
    // CARNIVOROUS PLANT TRUNKS / STEMS
    { key: 'pitcher_stalk',     name: 'Carnivorous Pitcher Vine',   height: 1.35, thick: 0.085, lean: 0.24, sCurve: true },
    { key: 'sundew_mound',      name: 'Carnivorous Sundew Cushion', height: 0.22, thick: 0.20,  lean: 0.0,  isBush: true },
    { key: 'corpse_bulb',       name: 'Carnivorous Chomper Bulb',   height: 0.88, thick: 0.24,  lean: 0.12, bottle: true },
    // 3D MODULAR SEA PLANT TRUNKS / HOLDFASTS / CORAL BASES
    { key: 'kelp_stalks',       name: 'Giant Kelp Holdfast Stalks', height: 2.15, thick: 0.055, lean: 0.14, multi: 3, isSea: true },
    { key: 'staghorn_base',     name: 'Staghorn Coral Reef Base',   height: 0.92, thick: 0.19,  lean: 0.06, split: true, isSea: true },
    { key: 'brain_mound',       name: 'Brain Coral Boulder Base',   height: 0.24, thick: 0.34,  lean: 0.0,  isBush: true, isSea: true },
    { key: 'tube_cluster',      name: 'Hydrothermal Tube Chimneys', height: 1.48, thick: 0.075, lean: 0.05, multi: 4, isSea: true },
    { key: 'sea_anemone_foot',  name: 'Sea Anemone Muscular Foot',  height: 0.42, thick: 0.26,  lean: 0.02, bottle: true, isSea: true },
    { key: 'abyss_crystal_root',name: 'Abyssal Biolume Spire Root', height: 1.56, thick: 0.16,  lean: 0.10, buttress: true, isSea: true }
  ];

  var TRUNK_MODS = [
    { tag: 'Classic',    hMul: 1.00, tMul: 1.00, leanAdd: 0.00, twist: 0.00, stems: 0 },
    { tag: 'Slender',    hMul: 1.12, tMul: 0.78, leanAdd: 0.04, twist: 0.05, stems: 0 },
    { tag: 'Stout',      hMul: 0.86, tMul: 1.28, leanAdd: -0.02,twist: 0.00, stems: 0 },
    { tag: 'Towering',   hMul: 1.24, tMul: 0.96, leanAdd: 0.02, twist: 0.00, stems: 0 },
    { tag: 'Dwarf',      hMul: 0.72, tMul: 1.08, leanAdd: 0.04, twist: 0.12, stems: 0 },
    { tag: 'Windswept',  hMul: 1.02, tMul: 0.92, leanAdd: 0.22, twist: 0.15, stems: 0 },
    { tag: 'Gnarled',    hMul: 0.94, tMul: 1.15, leanAdd: 0.12, twist: 0.35, stems: 0 },
    { tag: 'Spiral',     hMul: 1.06, tMul: 0.95, leanAdd: 0.08, twist: 0.55, stems: 0 },
    { tag: 'Twin-Stem',  hMul: 0.98, tMul: 0.84, leanAdd: 0.06, twist: 0.08, stems: 2 },
    { tag: 'Triple-Grove',hMul:0.95, tMul: 0.74, leanAdd: 0.04, twist: 0.05, stems: 3 },
    { tag: 'Arching',    hMul: 1.08, tMul: 0.88, leanAdd: 0.28, twist: -0.10,stems: 0 },
    { tag: 'Fluted',     hMul: 1.04, tMul: 1.18, leanAdd: 0.00, twist: 0.18, stems: 0 },
    { tag: 'Knotted',    hMul: 0.92, tMul: 1.22, leanAdd: -0.08,twist: 0.26, stems: 0 },
    { tag: 'Ancient',    hMul: 1.16, tMul: 1.32, leanAdd: 0.06, twist: 0.20, stems: 0 },
    { tag: 'Young',      hMul: 0.80, tMul: 0.76, leanAdd: 0.05, twist: 0.00, stems: 0 },
    { tag: 'Weathered',  hMul: 0.96, tMul: 1.05, leanAdd: 0.16, twist: -0.24,stems: 0 },
    { tag: 'Crooked',    hMul: 0.90, tMul: 0.98, leanAdd: -0.18,twist: 0.32, stems: 0 },
    { tag: 'Broad-Root', hMul: 0.98, tMul: 1.24, leanAdd: 0.02, twist: 0.04, stems: 0 },
    { tag: 'Elegant',    hMul: 1.15, tMul: 0.82, leanAdd: 0.11, twist: 0.10, stems: 0 },
    { tag: 'Wild',       hMul: 1.04, tMul: 1.02, leanAdd: 0.19, twist: 0.42, stems: 2 }
  ];

  var CANOPY_ARCHETYPES = [
    { key: 'none',           name: 'No Leaves (Bare Trunk / Stem)' },
    { key: 'berry_lobes',    name: 'Faceted Berry Lobes' },
    { key: 'cup_lotus',      name: 'Cup-Lotus Frond Bowl' },
    { key: 'birch_meadow',   name: 'Meadow Leaf Crown' },
    { key: 'marsh_reeds',    name: 'Swamp Moss & Reeds' },
    { key: 'jungle_fronds',  name: 'Tropical Palm Umbrella' },
    { key: 'cactus_arms',    name: 'Saguaro Cactus Arms' },
    { key: 'pine_tiers',     name: 'Tiered Conifer Boughs' },
    { key: 'sakura_clouds',  name: 'Blossom Cloud Clusters' },
    { key: 'willow_curtain', name: 'Weeping Curtain Fronds' },
    { key: 'acacia_flat',    name: 'Savanna Flat Umbrella' },
    { key: 'mushroom_cap',   name: 'Domed Toadstool Cap' },
    { key: 'sunflower_disc',    name: 'Radiant Petal Crown',           isFlower: true },
    { key: 'rose_bloom',        name: 'Layered Spiral Rose Bloom',     isFlower: true },
    { key: 'tulip_cup',         name: 'Cupped Tulip Goblet Bloom',     isFlower: true },
    { key: 'lily_star',         name: 'Six-Petal Star Lily Bloom',     isFlower: true },
    { key: 'daisy_cluster',     name: 'Wildflower Daisy Bouquet',      isFlower: true },
    { key: 'orchid_spray',      name: 'Cascading Orchid Blossoms',     isFlower: true },
    { key: 'hibiscus_trumpet',  name: 'Tropical Hibiscus Trumpet',     isFlower: true },
    { key: 'lavender_spire',    name: 'Aromatic Lavender Spire',       isFlower: true },
    { key: 'flytrap_jaws',      name: 'Carnivorous Snap-Traps' },
    { key: 'fern_rosette',   name: 'Radial Fern Rosette' },
    { key: 'baobab_crown',   name: 'Branch-Tipped Leaf Pads' },
    // CARNIVOROUS PLANT CANOPIES / TRAPS
    { key: 'pitcher_traps',    name: 'Nepenthes Pitcher Traps' },
    { key: 'sundew_tentacles', name: 'Sticky Sundew Tentacles' },
    { key: 'chomper_maw',      name: 'Giant Toothed Chomper Maw' },
    // 3D MODULAR SEA PLANT CANOPIES / CORALS / FRONDS / POLYPS
    { key: 'kelp_blades',       name: 'Undulating Giant Kelp Fronds',    isSea: true },
    { key: 'staghorn_branches', name: 'Branching Staghorn Coral Antlers',isSea: true },
    { key: 'sea_anemone_crown', name: 'Waving Sea Anemone Tentacles',    isSea: true },
    { key: 'sea_fan_lace',      name: 'Gorgonian Lace Sea Fan',          isSea: true },
    { key: 'brain_coral_dome',  name: 'Grooved Brain Coral Dome',        isSea: true },
    { key: 'seagrass_tuft',     name: 'Swaying Seagrass Meadow Blades',  isSea: true },
    { key: 'tube_plumes',       name: 'Crimson Tube-Worm Gill Plumes',   isSea: true },
    { key: 'abyssal_lanterns',  name: 'Bioluminescent Abyssal Bulbs',    isSea: true }
  ];

  var CANOPY_MODS = [
    { tag: 'Classic',   wMul: 1.00, hMul: 1.00, density: 1.0, droop: 0.14, asym: 0.00 },
    { tag: 'Lush',      wMul: 1.18, hMul: 1.12, density: 1.3, droop: 0.12, asym: 0.05 },
    { tag: 'Compact',   wMul: 0.80, hMul: 0.84, density: 0.9, droop: 0.10, asym: 0.00 },
    { tag: 'Spreading', wMul: 1.34, hMul: 0.82, density: 1.1, droop: 0.18, asym: 0.06 },
    { tag: 'Tall',      wMul: 0.86, hMul: 1.32, density: 1.0, droop: 0.08, asym: 0.00 },
    { tag: 'Tiered',    wMul: 1.06, hMul: 1.18, density: 1.2, droop: 0.14, asym: 0.04 },
    { tag: 'Ruffled',   wMul: 1.12, hMul: 0.96, density: 1.3, droop: 0.22, asym: 0.14 },
    { tag: 'Airy',      wMul: 1.08, hMul: 1.04, density: 0.75,droop: 0.16, asym: 0.08 },
    { tag: 'Dense',     wMul: 1.10, hMul: 1.10, density: 1.45,droop: 0.12, asym: 0.03 },
    { tag: 'Cascading', wMul: 1.16, hMul: 1.05, density: 1.2, droop: 0.34, asym: 0.06 },
    { tag: 'Windswept', wMul: 1.20, hMul: 0.92, density: 1.0, droop: 0.20, asym: 0.24 },
    { tag: 'Sculpted',  wMul: 0.94, hMul: 0.90, density: 1.1, droop: 0.06, asym: 0.10 },
    { tag: 'Twin-Dome', wMul: 1.24, hMul: 0.96, density: 1.2, droop: 0.14, asym: 0.18 },
    { tag: 'Crowned',   wMul: 0.98, hMul: 1.22, density: 1.15,droop: 0.10, asym: 0.02 },
    { tag: 'Broad',     wMul: 1.30, hMul: 0.92, density: 1.15,droop: 0.15, asym: 0.04 },
    { tag: 'Spired',    wMul: 0.78, hMul: 1.38, density: 1.1, droop: 0.05, asym: 0.00 },
    { tag: 'Tufted',    wMul: 0.92, hMul: 1.08, density: 1.25,droop: 0.18, asym: 0.12 },
    { tag: 'Flared',    wMul: 1.26, hMul: 0.88, density: 1.1, droop: 0.04, asym: 0.05 },
    { tag: 'Cushion',   wMul: 1.14, hMul: 0.76, density: 1.2, droop: 0.12, asym: 0.02 },
    { tag: 'Plumed',    wMul: 1.06, hMul: 1.24, density: 1.35,droop: 0.24, asym: 0.08 },
    { tag: 'Feathered', wMul: 1.18, hMul: 1.06, density: 1.3, droop: 0.26, asym: 0.06 },
    { tag: 'Cloudy',    wMul: 1.22, hMul: 1.00, density: 1.35,droop: 0.10, asym: 0.15 },
    { tag: 'Umbrella',  wMul: 1.36, hMul: 0.74, density: 1.1, droop: 0.22, asym: 0.02 },
    { tag: 'Bell',      wMul: 0.96, hMul: 1.14, density: 1.15,droop: 0.30, asym: 0.00 },
    { tag: 'Rosette',   wMul: 1.15, hMul: 0.85, density: 1.3, droop: 0.08, asym: 0.04 },
    { tag: 'Bonsai-Pad',wMul: 1.20, hMul: 0.72, density: 1.1, droop: 0.06, asym: 0.20 },
    { tag: 'Ancient',   wMul: 1.32, hMul: 1.18, density: 1.4, droop: 0.18, asym: 0.11 },
    { tag: 'Wild',      wMul: 1.16, hMul: 1.12, density: 1.25,droop: 0.20, asym: 0.22 }
  ];

  var BRANCH_ARCHETYPES = [
    { key: 'none',           name: 'Clean Stem (No Extra Limbs)' },
    { key: 'forked_limbs',   name: 'Forked Hardwood Limbs' },
    { key: 'cactus_pups',    name: 'Side Succulent Offshoots' },
    { key: 'bamboo_leaves',  name: 'Stem Node Leaf Sprigs' },
    { key: 'aerial_roots',   name: 'Hanging Aerial Prop Roots' },
    { key: 'basal_ferns',    name: 'Base Collar Fern Fronds' },
    { key: 'thorny_boughs',  name: 'Spiky Side Boughs' },
    { key: 'spiral_twigs',   name: 'Bonsai Sculpted Side Limbs' },
    { key: 'shelf_fungi',    name: 'Bark Bracket Shelf Fungi' },
    { key: 'moss_skirt',     name: 'Velvety Root Moss Skirt' },
    { key: 'spiral_leaves',  name: 'Alternating Stem Leaves' },
    { key: 'rose_leaves',    name: 'Serrated Rose Leaflets',    isFlower: true },
    { key: 'flower_buds',    name: 'Side Unopened Flower Buds', isFlower: true },
    { key: 'willow_shoots',  name: 'Mid-Trunk Drooping Shoots' },
    // CARNIVOROUS PLANT BRANCHES
    { key: 'pitcher_tendrils', name: 'Coiling Mini-Pitcher Tendrils' },
    { key: 'sundew_arms',      name: 'Sticky Sundew Tentacle Arms' },
    { key: 'fang_vines',       name: 'Barbed Carnivorous Fang Vines' },
    // 3D MODULAR SEA PLANT BRANCHES
    { key: 'kelp_bladders',    name: 'Buoyant Kelp Gas Bladders',   isSea: true },
    { key: 'coral_offshoots',  name: 'Branching Reef Coral Buds',   isSea: true },
    { key: 'barnacle_plates',  name: 'Calcified Barnacle Clusters', isSea: true },
    { key: 'sea_whips',        name: 'Flowing Marine Sea Whips',    isSea: true }
  ];

  var BRANCH_MODS = [
    { tag: 'Classic', count: 1.0, len: 1.00, angle: 0.0 },
    { tag: 'Light',   count: 0.7, len: 0.82, angle: 0.1 },
    { tag: 'Heavy',   count: 1.3, len: 1.18, angle: -0.1 },
    { tag: 'Swept',   count: 1.0, len: 1.14, angle: 0.25 },
    { tag: 'Upward',  count: 1.0, len: 1.05, angle: 0.35 },
    { tag: 'Drooping',count: 1.1, len: 1.12, angle: -0.32 },
    { tag: 'Short',   count: 1.0, len: 0.72, angle: 0.05 },
    { tag: 'Long',    count: 0.9, len: 1.32, angle: 0.0 },
    { tag: 'Dense',   count: 1.5, len: 0.95, angle: 0.08 },
    { tag: 'Sparse',  count: 0.6, len: 1.08, angle: -0.08 },
    { tag: 'Spiral',  count: 1.2, len: 1.04, angle: 0.18 },
    { tag: 'Twin',    count: 0.8, len: 1.15, angle: 0.12 },
    { tag: 'Cluster', count: 1.4, len: 0.88, angle: -0.15 },
    { tag: 'Arching', count: 1.0, len: 1.22, angle: 0.22 },
    { tag: 'Low',     count: 1.1, len: 0.96, angle: -0.22 },
    { tag: 'High',    count: 1.0, len: 0.92, angle: 0.28 },
    { tag: 'Gnarled', count: 1.1, len: 1.06, angle: -0.18 },
    { tag: 'Broad',   count: 1.2, len: 1.24, angle: 0.04 },
    { tag: 'Fine',    count: 1.3, len: 0.78, angle: 0.14 },
    { tag: 'Wild',    count: 1.4, len: 1.16, angle: -0.05 }
  ];

  var ACCENT_ARCHETYPES = [
    { key: 'none',            name: 'None (Pure Foliage)' },
    { key: 'pink_berries',    name: 'Coral-Pink Berries' },
    { key: 'lime_shoots',     name: 'Lime Center Shoots' },
    { key: 'marsh_stones',    name: 'Wetland River Stones' },
    { key: 'desert_blooms',   name: 'Golden Crown Blooms' },
    { key: 'snow_dust',       name: 'Fitted Frosted Snow Cap' },
    { key: 'hanging_vines',   name: 'Draping Canopy Vines' },
    { key: 'glow_lanterns',   name: 'Glowing Spore Lanterns' },
    { key: 'fruit_orbs',      name: 'Hanging Orchard Fruits' },
    { key: 'pinecones',       name: 'Hanging Conifer Cones' },
    { key: 'blossom_sprinkles',name:'Canopy Flower Petals' },
    { key: 'pollen_stamen',   name: 'Golden Pollen Stamens',    isFlower: true },
    { key: 'floating_petals', name: 'Dewdrop Blossom Petals',   isFlower: true },
    { key: 'crystal_dew',     name: 'Crystal Dew Spires' },
    { key: 'ground_mushrooms',name: 'Root Toadstool Cluster' },
    // CARNIVOROUS PLANT ACCENTS
    { key: 'sticky_dew_drops', name: 'Sticky Carnivorous Dew Drops' },
    { key: 'fang_spines',      name: 'Razor Snap-Trap Fang Teeth' },
    { key: 'lure_nectar_pods', name: 'Glowing Bait Nectar Pods' },
    // 3D MODULAR SEA PLANT ACCENTS
    { key: 'glow_polyps',      name: 'Bioluminescent Reef Polyps',  isSea: true },
    { key: 'sea_pearls',       name: 'Luminous Oyster Pearls',      isSea: true },
    { key: 'bubble_spores',    name: 'Buoyant Oxygen Bubble Pods',  isSea: true },
    { key: 'starfish_gems',    name: 'Reef Starfish & Urchin Studs',isSea: true }
  ];

  var ACCENT_MODS = [
    { tag: 'Classic',  count: 1.0, size: 1.00 },
    { tag: 'Delicate', count: 0.7, size: 0.78 },
    { tag: 'Abundant', count: 1.4, size: 1.08 },
    { tag: 'Giant',    count: 0.8, size: 1.32 },
    { tag: 'Dotted',   count: 1.2, size: 0.85 },
    { tag: 'Clustered',count: 1.3, size: 1.12 },
    { tag: 'Sparse',   count: 0.55,size: 0.95 },
    { tag: 'Lush',     count: 1.5, size: 1.00 },
    { tag: 'Tiny',     count: 1.3, size: 0.68 },
    { tag: 'Bold',     count: 0.9, size: 1.24 },
    { tag: 'Radiant',  count: 1.15,size: 1.10 },
    { tag: 'Crowned',  count: 1.0, size: 1.18 },
    { tag: 'Draped',   count: 1.25,size: 1.04 },
    { tag: 'Scattered',count: 1.1, size: 0.90 },
    { tag: 'Dense',    count: 1.6, size: 0.92 },
    { tag: 'Royal',    count: 1.0, size: 1.26 },
    { tag: 'Soft',     count: 0.85,size: 0.88 },
    { tag: 'Vivid',    count: 1.2, size: 1.14 },
    { tag: 'Mossy',    count: 1.1, size: 1.02 },
    { tag: 'Wild',     count: 1.35,size: 1.06 }
  ];

  // Build deterministic 1,220-part catalog
  var PlantCatalog = (function buildCatalog() {
    var byCat = { trunk: [], canopy: [], branch: [], accent: [] };
    var byId = Object.create(null);

    function gen(cat, archs, mods, prefix) {
      var idx = 0;
      for (var a = 0; a < archs.length; a++) {
        // Keep 'none' canopy as a single clean entry at index 0 ("No Leaves")!
        var mLim = (cat === 'canopy' && archs[a].key === 'none') ? 1 : mods.length;
        for (var m = 0; m < mLim; m++) {
          idx++;
          var id = prefix + '_' + String(idx).padStart(4, '0');
          var item = {
            id: id,
            index: idx - 1,
            cat: cat,
            arch: archs[a].key,
            name: (m === 0 ? archs[a].name : (mods[m].tag + ' ' + archs[a].name)),
            archSpec: archs[a],
            modSpec: mods[m]
          };
          byCat[cat].push(item);
          byId[id] = item;
        }
      }
    }

    gen('trunk', TRUNK_ARCHETYPES, TRUNK_MODS, 'pl_trunk');
    gen('canopy', CANOPY_ARCHETYPES, CANOPY_MODS, 'pl_canopy');
    gen('branch', BRANCH_ARCHETYPES, BRANCH_MODS, 'pl_branch');
    gen('accent', ACCENT_ARCHETYPES, ACCENT_MODS, 'pl_accent');

    var totalCount = byCat.trunk.length + byCat.canopy.length + byCat.branch.length + byCat.accent.length;

    function resolvePart(cat, keyOrId) {
      if (!keyOrId) return byCat[cat][0];
      if (byId[keyOrId] && byId[keyOrId].cat === cat) return byId[keyOrId];
      // Match classic archetype key (backward compatibility!)
      var list = byCat[cat];
      for (var i = 0; i < list.length; i++) {
        if (list[i].arch === keyOrId) return list[i];
      }
      return list[0];
    }

    function search(query, cat) {
      var q = String(query || '').trim().toLowerCase();
      var cats = cat && byCat[cat] ? [cat] : ['trunk', 'canopy', 'branch', 'accent'];
      var out = [];
      for (var ci = 0; ci < cats.length; ci++) {
        var arr = byCat[cats[ci]];
        for (var i = 0; i < arr.length; i++) {
          if (!q || arr[i].name.toLowerCase().indexOf(q) >= 0 || arr[i].arch.indexOf(q) >= 0 || arr[i].id.indexOf(q) >= 0) {
            out.push(arr[i]);
            if (out.length >= 48) return out;
          }
        }
      }
      return out;
    }

    return {
      byCat: byCat,
      byId: byId,
      totalCount: totalCount,
      resolvePart: resolvePart,
      search: search
    };
  })();

  // Backward-compatible summary lists
  var PLANT_PARTS = {
    trunk: TRUNK_ARCHETYPES.map(function (a) { return { key: a.key, label: a.name }; }),
    canopy: CANOPY_ARCHETYPES.map(function (a) { return { key: a.key, label: a.name }; }),
    branch: BRANCH_ARCHETYPES.map(function (a) { return { key: a.key, label: a.name }; }),
    accent: ACCENT_ARCHETYPES.map(function (a) { return { key: a.key, label: a.name }; })
  };

  // ==========================================================================
  // PRESETS (ORIGINAL 7 IMAGE-INSPIRED + 6 NEW ICONIC BOTANICAL PRESETS)
  // ==========================================================================
  var PLANT_PRESETS = {
    berry_bush: {
      id: 'berry_bush', name: 'Coral Berry Bush', icon: '🌺', biome: 'temperate',
      trunk: 'none_bush', canopy: 'berry_lobes', branch: 'none', accent: 'pink_berries',
      palette: { trunk: '#4a3525', foliage: '#2d6e31', foliageAlt: '#438f3d', accent: '#ff3b6b', accentAlt: '#ff8da8' }
    },
    cup_lotus: {
      id: 'cup_lotus', name: 'Turquoise Cup-Lotus', icon: '🪷', biome: 'swamp',
      trunk: 'none_bush', canopy: 'cup_lotus', branch: 'none', accent: 'lime_shoots',
      palette: { trunk: '#1a2e2c', foliage: '#22b8a6', foliageAlt: '#40d6bf', accent: '#c5e858', accentAlt: '#e4f584' }
    },
    silver_birch: {
      id: 'silver_birch', name: 'Silver Birch Grove', icon: '🌳', biome: 'temperate',
      trunk: 'birch_cluster', canopy: 'birch_meadow', branch: 'basal_ferns', accent: 'none',
      palette: { trunk: '#b4c9c4', foliage: '#54b848', foliageAlt: '#7ad45d', accent: '#232e2c', accentAlt: '#c9dbd7' }
    },
    marsh_reed: {
      id: 'marsh_reed', name: 'Swamp Marsh-Reed', icon: '🌿', biome: 'swamp',
      trunk: 'mangrove_stilt', canopy: 'marsh_reeds', branch: 'moss_skirt', accent: 'marsh_stones',
      palette: { trunk: '#594230', foliage: '#5a7836', foliageAlt: '#779642', accent: '#72655d', accentAlt: '#473d38' }
    },
    desert_cactus: {
      id: 'desert_cactus', name: 'Golden Saguaro', icon: '🌵', biome: 'desert',
      trunk: 'desert_cactus', canopy: 'cactus_arms', branch: 'cactus_pups', accent: 'desert_blooms',
      palette: { trunk: '#3d7a47', foliage: '#4a8f52', foliageAlt: '#2e6338', accent: '#facc15', accentAlt: '#fb923c' }
    },
    jungle_canopy: {
      id: 'jungle_canopy', name: 'Jungle Canopy Tree', icon: '🌴', biome: 'jungle',
      trunk: 'jungle_buttress', canopy: 'jungle_fronds', branch: 'aerial_roots', accent: 'hanging_vines',
      palette: { trunk: '#63432b', foliage: '#1e7840', foliageAlt: '#32a854', accent: '#369952', accentAlt: '#facc15' }
    },
    alpine_pine: {
      id: 'alpine_pine', name: 'Frosted Alpine Pine', icon: '🌲', biome: 'tundra',
      trunk: 'pine_taper', canopy: 'pine_tiers', branch: 'none', accent: 'snow_dust',
      palette: { trunk: '#543927', foliage: '#1f5e3e', foliageAlt: '#2c7a52', accent: '#e8f4fb', accentAlt: '#cbe2ee' }
    },
    sakura_tree: {
      id: 'sakura_tree', name: 'Sakura Cherry Blossom', icon: '🌸', biome: 'temperate',
      trunk: 'bonsai_twist', canopy: 'sakura_clouds', branch: 'forked_limbs', accent: 'blossom_sprinkles',
      palette: { trunk: '#4f362c', foliage: '#f9a8d4', foliageAlt: '#fbcfe8', accent: '#f472b6', accentAlt: '#fff1f2' }
    },
    weeping_willow: {
      id: 'weeping_willow', name: 'Weeping Willow', icon: '🍃', biome: 'swamp',
      trunk: 'willow_weep', canopy: 'willow_curtain', branch: 'willow_shoots', accent: 'hanging_vines',
      palette: { trunk: '#5c4636', foliage: '#65a30d', foliageAlt: '#84cc16', accent: '#a3e635', accentAlt: '#4d7c0f' }
    },
    giant_baobab: {
      id: 'giant_baobab', name: 'Savanna Giant Baobab', icon: '🌳', biome: 'savanna',
      trunk: 'baobab_bottle', canopy: 'baobab_crown', branch: 'forked_limbs', accent: 'fruit_orbs',
      palette: { trunk: '#856552', foliage: '#4d7c0f', foliageAlt: '#65a30d', accent: '#ca8a04', accentAlt: '#eab308' }
    },
    glow_mushroom: {
      id: 'glow_mushroom', name: 'Bioluminescent Toadstool', icon: '🍄', biome: 'jungle',
      trunk: 'mushroom_stalk', canopy: 'mushroom_cap', branch: 'shelf_fungi', accent: 'glow_lanterns',
      palette: { trunk: '#e6dcc8', foliage: '#dc2626', foliageAlt: '#ef4444', accent: '#fde047', accentAlt: '#38bdf8' }
    },
    venus_flytrap: {
      id: 'venus_flytrap', name: 'Venus Flytrap', icon: '🪲', biome: 'swamp',
      trunk: 'none_bush', canopy: 'flytrap_jaws', branch: 'basal_ferns', accent: 'lime_shoots',
      palette: { trunk: '#365314', foliage: '#4d7c0f', foliageAlt: '#65a30d', accent: '#dc2626', accentAlt: '#fca5a5' }
    },
    sunflower_giant: {
      id: 'sunflower_giant', name: 'Golden Sunflower', icon: '🌻', biome: 'temperate', isFlower: true,
      trunk: 'flower_stem', canopy: 'sunflower_disc', branch: 'spiral_leaves', accent: 'none',
      palette: { trunk: '#3f7d20', foliage: '#facc15', foliageAlt: '#eab308', accent: '#5c3317', accentAlt: '#854d0e' }
    },
    crimson_rose: {
      id: 'crimson_rose', name: 'Crimson Rose', icon: '🌹', biome: 'temperate', isFlower: true,
      trunk: 'rose_thorn_stem', canopy: 'rose_bloom', branch: 'rose_leaves', accent: 'pollen_stamen',
      palette: { trunk: '#2f6e28', foliage: '#e11d48', foliageAlt: '#fb7185', accent: '#fde047', accentAlt: '#fda4af' }
    },
    spring_tulip: {
      id: 'spring_tulip', name: 'Golden Spring Tulip', icon: '🌷', biome: 'temperate', isFlower: true,
      trunk: 'tulip_stalk', canopy: 'tulip_cup', branch: 'basal_ferns', accent: 'pollen_stamen',
      palette: { trunk: '#3a7d34', foliage: '#f97316', foliageAlt: '#facc15', accent: '#fef08a', accentAlt: '#fb923c' }
    },
    star_lily: {
      id: 'star_lily', name: 'Royal Star Lily', icon: '🌸', biome: 'temperate', isFlower: true,
      trunk: 'tulip_stalk', canopy: 'lily_star', branch: 'spiral_leaves', accent: 'pollen_stamen',
      palette: { trunk: '#2e6f38', foliage: '#f8fafc', foliageAlt: '#fbcfe8', accent: '#f59e0b', accentAlt: '#f472b6' }
    },
    meadow_daisy: {
      id: 'meadow_daisy', name: 'Meadow Daisy Bouquet', icon: '🌼', biome: 'temperate', isFlower: true,
      trunk: 'none_bush', canopy: 'daisy_cluster', branch: 'basal_ferns', accent: 'floating_petals',
      palette: { trunk: '#3b7a2c', foliage: '#ffffff', foliageAlt: '#fef3c7', accent: '#eab308', accentAlt: '#f59e0b' }
    },
    royal_orchid: {
      id: 'royal_orchid', name: 'Cascading Royal Orchid', icon: '🌺', biome: 'jungle', isFlower: true,
      trunk: 'orchid_arch', canopy: 'orchid_spray', branch: 'flower_buds', accent: 'pollen_stamen',
      palette: { trunk: '#346b30', foliage: '#c026d3', foliageAlt: '#f0abfc', accent: '#fde047', accentAlt: '#f472b6' }
    },
    tropical_hibiscus: {
      id: 'tropical_hibiscus', name: 'Tropical Hibiscus', icon: '🌺', biome: 'jungle', isFlower: true,
      trunk: 'rose_thorn_stem', canopy: 'hibiscus_trumpet', branch: 'rose_leaves', accent: 'pollen_stamen',
      palette: { trunk: '#2a6b2e', foliage: '#f43f5e', foliageAlt: '#fb923c', accent: '#fde047', accentAlt: '#fef08a' }
    },
    purple_lavender: {
      id: 'purple_lavender', name: 'Aromatic Lavender Spire', icon: '💜', biome: 'temperate', isFlower: true,
      trunk: 'tulip_stalk', canopy: 'lavender_spire', branch: 'basal_ferns', accent: 'floating_petals',
      palette: { trunk: '#4d7c4a', foliage: '#8b5cf6', foliageAlt: '#c4b5fd', accent: '#a78bfa', accentAlt: '#ede9fe' }
    },
    pitcher_plant: {
      id: 'pitcher_plant', name: 'Nepenthes Pitcher Plant', icon: '🏺', biome: 'jungle',
      trunk: 'pitcher_stalk', canopy: 'pitcher_traps', branch: 'pitcher_tendrils', accent: 'lure_nectar_pods',
      palette: { trunk: '#3f6212', foliage: '#65a30d', foliageAlt: '#b91c1c', accent: '#f59e0b', accentAlt: '#ef4444' }
    },
    sundew_trap: {
      id: 'sundew_trap', name: 'Crimson Sundew Trap', icon: '🔴', biome: 'swamp',
      trunk: 'sundew_mound', canopy: 'sundew_tentacles', branch: 'sundew_arms', accent: 'sticky_dew_drops',
      palette: { trunk: '#365314', foliage: '#4d7c0f', foliageAlt: '#be123c', accent: '#fb7185', accentAlt: '#fde047' }
    },
    chomper_plant: {
      id: 'chomper_plant', name: 'Giant Chomper Maw', icon: '🦷', biome: 'jungle',
      trunk: 'corpse_bulb', canopy: 'chomper_maw', branch: 'fang_vines', accent: 'fang_spines',
      palette: { trunk: '#365314', foliage: '#16a34a', foliageAlt: '#dc2626', accent: '#fef3c7', accentAlt: '#f43f5e' }
    },
    // ========================================================================
    // 8 ICONIC 3D MODULAR SEA PLANT PRESETS (KELP, CORALS, ANEMONES, ABYSSAL!)
    // ========================================================================
    giant_kelp: {
      id: 'giant_kelp', name: 'Giant Bull Kelp', icon: '🌿', biome: 'ocean_mid', isSea: true,
      trunk: 'kelp_stalks', canopy: 'kelp_blades', branch: 'kelp_bladders', accent: 'bubble_spores',
      palette: { trunk: '#2b5e2e', foliage: '#1f8a4c', foliageAlt: '#4ade80', accent: '#a7f3d0', accentAlt: '#67e8f9' }
    },
    staghorn_coral: {
      id: 'staghorn_coral', name: 'Staghorn Coral Reef', icon: '🪸', biome: 'ocean_reef', isSea: true,
      trunk: 'staghorn_base', canopy: 'staghorn_branches', branch: 'coral_offshoots', accent: 'glow_polyps',
      palette: { trunk: '#c2410c', foliage: '#fb7185', foliageAlt: '#f97316', accent: '#fde047', accentAlt: '#fda4af' }
    },
    sea_anemone: {
      id: 'sea_anemone', name: 'Crimson Sea Anemone', icon: '🌺', biome: 'ocean_reef', isSea: true,
      trunk: 'sea_anemone_foot', canopy: 'sea_anemone_crown', branch: 'barnacle_plates', accent: 'glow_polyps',
      palette: { trunk: '#881337', foliage: '#f43f5e', foliageAlt: '#fb7185', accent: '#fef08a', accentAlt: '#38bdf8' }
    },
    gorgonian_fan: {
      id: 'gorgonian_fan', name: 'Gorgonian Sea Fan', icon: '🪭', biome: 'ocean_reef', isSea: true,
      trunk: 'staghorn_base', canopy: 'sea_fan_lace', branch: 'sea_whips', accent: 'sea_pearls',
      palette: { trunk: '#581c87', foliage: '#c026d3', foliageAlt: '#e879f9', accent: '#f5d0fe', accentAlt: '#fde68a' }
    },
    brain_coral: {
      id: 'brain_coral', name: 'Golden Brain Coral', icon: '🧠', biome: 'ocean_reef', isSea: true,
      trunk: 'brain_mound', canopy: 'brain_coral_dome', branch: 'barnacle_plates', accent: 'starfish_gems',
      palette: { trunk: '#78350f', foliage: '#eab308', foliageAlt: '#f59e0b', accent: '#fb7185', accentAlt: '#38bdf8' }
    },
    seagrass_meadow: {
      id: 'seagrass_meadow', name: 'Emerald Seagrass', icon: '🌾', biome: 'ocean_reef', isSea: true,
      trunk: 'brain_mound', canopy: 'seagrass_tuft', branch: 'none', accent: 'bubble_spores',
      palette: { trunk: '#14532d', foliage: '#10b981', foliageAlt: '#34d399', accent: '#bae6fd', accentAlt: '#6ee7b7' }
    },
    tube_worms: {
      id: 'tube_worms', name: 'Vent Tube-Worm Plume', icon: '🔥', biome: 'ocean_abyss', isSea: true,
      trunk: 'tube_cluster', canopy: 'tube_plumes', branch: 'barnacle_plates', accent: 'glow_polyps',
      palette: { trunk: '#cbd5e1', foliage: '#ef4444', foliageAlt: '#f97316', accent: '#fde047', accentAlt: '#fb7185' }
    },
    abyssal_bloom: {
      id: 'abyssal_bloom', name: 'Abyssal Biolume Flora', icon: '✨', biome: 'ocean_abyss', isSea: true,
      trunk: 'abyss_crystal_root', canopy: 'abyssal_lanterns', branch: 'sea_whips', accent: 'glow_polyps',
      palette: { trunk: '#1e293b', foliage: '#06b6d4', foliageAlt: '#8b5cf6', accent: '#67e8f9', accentAlt: '#f472b6' }
    }
  };

  var SEA_PLANT_PRESETS = {
    giant_kelp: PLANT_PRESETS.giant_kelp,
    staghorn_coral: PLANT_PRESETS.staghorn_coral,
    sea_anemone: PLANT_PRESETS.sea_anemone,
    gorgonian_fan: PLANT_PRESETS.gorgonian_fan,
    brain_coral: PLANT_PRESETS.brain_coral,
    seagrass_meadow: PLANT_PRESETS.seagrass_meadow,
    tube_worms: PLANT_PRESETS.tube_worms,
    abyssal_bloom: PLANT_PRESETS.abyssal_bloom
  };

  // ==========================================================================
  // STRICT SOCKET-DRIVEN 3D PLANT BUILDER (ZERO LEVITATING PARTS EVER!)
  // ==========================================================================
  function buildPlantModel(config) {
    var cfg = Object.assign({}, PLANT_PRESETS.berry_bush, config || {});
    var pal = Object.assign({}, PLANT_PRESETS.berry_bush.palette, cfg.palette || {});
    var g = clamp(cfg.growth !== undefined ? cfg.growth : 1.0, 0.25, 1.35);
    var sc = Object.assign({ twist: 0, bendX: 0, bendZ: 0, trunkThick: 1.0, canopyW: 1.0, canopyH: 1.0, clump: 0 }, cfg.sculpt || {});

    var pTrunk  = PlantCatalog.resolvePart('trunk',  cfg.trunkId  || cfg.trunk);
    var pCanopy = PlantCatalog.resolvePart('canopy', cfg.canopyId || cfg.canopy);
    var pBranch = PlantCatalog.resolvePart('branch', cfg.branchId || cfg.branch || 'none');
    var pAccent = PlantCatalog.resolvePart('accent', cfg.accentId || cfg.accent || 'none');

    var rng = makeRng(hashSeed(pTrunk.id + '|' + pCanopy.id + '|' + pBranch.id + '|' + pAccent.id));
    var m = createMesh(cfg.name || 'Modular Plant');

    var tArch = pTrunk.archSpec, tMod = pTrunk.modSpec;
    var cArch = pCanopy.archSpec, cMod = pCanopy.modSpec;
    var bArch = pBranch.archSpec, bMod = pBranch.modSpec;
    var aArch = pAccent.archSpec, aMod = pAccent.modSpec;

    var thickMul = clamp(sc.trunkThick, 0.5, 2.0) * tMod.tMul;
    var hBase = tArch.height * tMod.hMul * g;
    var leanTot = (tArch.lean + tMod.leanAdd) * g;
    var isBush = !!tArch.isBush;

    // ------------------------------------------------------------------------
    // STAGE 1: BUILD TRUNK & COMPUTE EXACT 3D ATTACHMENT SOCKETS
    // ------------------------------------------------------------------------
    var tSockets = {
      top: [0, 0.08 * g, 0],
      tips: [],         // [{ pos:[x,y,z], r: number, h: number }]
      mid: [0, 0.06 * g, 0],
      baseR: Math.max(0.14 * g, tArch.thick * thickMul * g),
      topR: Math.max(0.05 * g, tArch.thick * 0.55 * thickMul * g),
      height: hBase,
      isBush: isBush,
      isCactus: !!tArch.isCactus,
      stems: []         // array of stem polylines for branches/fungi
    };

    function buildSingleStem(ox, oz, hS, r0, r1, leanX, leanZ, styleKey, stemIdx) {
      var segs = 5;
      var pts = [], rads = [];
      for (var i = 0; i <= segs; i++) {
        var t = i / segs;
        var y = t * hS;
        var lx = ox + leanX * t * t;
        var lz = oz + leanZ * t * t;
        if (styleKey === 'bonsai_twist') {
          lx += Math.sin(t * Math.PI * 1.65) * 0.28 * g;
          lz += Math.cos(t * Math.PI * 1.2) * 0.08 * g;
        } else if (styleKey === 'oak_gnarled' || styleKey === 'willow_weep') {
          lx += Math.sin(t * Math.PI * 1.2 + stemIdx) * 0.08 * g;
        }
        var rad = lerp(r0, r1, Math.pow(t, 0.85));
        if (styleKey === 'baobab_bottle') {
          rad = r0 * (0.85 + Math.sin(t * Math.PI * 0.85) * 0.35 - t * 0.25);
        } else if (styleKey === 'desert_cactus') {
          rad = r0 * (0.88 + Math.sin(t * Math.PI * 0.7) * 0.16);
        } else if (styleKey === 'mushroom_stalk') {
          rad = r0 * (1.10 - t * 0.42 + (t < 0.25 ? 0.18 * (1 - t * 4) : 0));
        } else if (styleKey === 'bamboo_grove') {
          rad = r0 * (1.0 - t * 0.15 + (i % 2 === 0 ? 0.08 : 0));
        }
        pts.push([lx, y, lz]);
        rads.push(Math.max(0.022 * g, rad));
      }

      var sides = styleKey === 'desert_cactus' ? 8 : (styleKey === 'baobab_bottle' || styleKey === 'redwood_pillar' ? 8 : 6);
      var colFn = function (ri, si) {
        if (styleKey === 'birch_cluster') {
          return ((ri === 1 && si === 1) || (ri === 3 && si === 4)) ? '#252f2d' : (si % 2 === 0 ? pal.trunk : shadeHex(pal.trunk, 0.88));
        }
        if (styleKey === 'palm_curved' || styleKey === 'bamboo_grove') {
          return ri % 2 === 0 ? pal.trunk : shadeHex(pal.trunk, 0.82);
        }
        if (styleKey === 'desert_cactus') {
          return si % 2 === 0 ? pal.trunk : shadeHex(pal.trunk, 0.80);
        }
        return si % 2 === 0 ? pal.trunk : shadeHex(pal.trunk, 0.90);
      };
      addStemTube(m, pts, rads, sides, colFn);

      if (styleKey === 'desert_cactus') {
        var topP = pts[pts.length - 1];
        addFacetedLobe(m, topP[0], topP[1], topP[2], rads[rads.length - 1] * 1.02, rads[rads.length - 1] * 0.9, rads[rads.length - 1] * 1.02, 8, 3, pal.trunk, 0.03);
      }

      var tipP = pts[pts.length - 1];
      tSockets.tips.push({ pos: [tipP[0], tipP[1], tipP[2]], r: rads[rads.length - 1], h: hS });
      tSockets.stems.push({ pts: pts, rads: rads });
      return { pts: pts, rads: rads, tip: tipP };
    }

    if (tArch.key === 'none_bush' || tArch.key === 'sundew_mound' || tArch.key === 'brain_mound') {
      // Compact rooted wood/bog/reef collar so low bushes, sundews & brain corals sit organically on floor!
      var bCol = tArch.key === 'sundew_mound' ? pal.foliage : pal.trunk;
      var bRx = (tArch.key === 'brain_mound' ? 0.34 : (tArch.key === 'sundew_mound' ? 0.28 : 0.16)) * g * thickMul;
      var bRy = (tArch.key === 'brain_mound' ? 0.14 : (tArch.key === 'sundew_mound' ? 0.12 : 0.08)) * g;
      addFacetedLobe(m, 0, bRy, 0, bRx, bRy, bRx, 8, 3, bCol, 0.06);
      tSockets.top = [0, bRy * 1.15, 0];
      tSockets.mid = [0, bRy * 0.65, 0];
      tSockets.tips.push({ pos: tSockets.top.slice(), r: bRx * 0.85, h: tSockets.top[1] });
      tSockets.height = tSockets.top[1];
    } else if (tArch.key === 'sea_anemone_foot') {
      // Plump muscular marine anemone stalk anchored smoothly to reef floor!
      var afH = Math.max(0.28 * g, hBase);
      var afR = Math.max(0.16 * g, tArch.thick * thickMul * g);
      addStemTube(m, [
        [0, 0, 0],
        [0, afH * 0.45, 0],
        [0, afH * 0.85, 0],
        [0, afH, 0]
      ], [afR * 1.15, afR * 0.88, afR * 0.96, afR * 1.08], 8, function (ri, si) {
        return (ri + si) % 2 === 0 ? pal.trunk : shadeHex(pal.trunk, 0.86);
      });
      tSockets.top = [0, afH, 0];
      tSockets.mid = [0, afH * 0.5, 0];
      tSockets.tips.push({ pos: [0, afH, 0], r: afR, h: afH });
      tSockets.stems.push({ pts: [[0, 0, 0], [0, afH * 0.5, 0], [0, afH, 0]], rads: [afR, afR * 0.9, afR] });
      tSockets.height = afH;
    } else if (tArch.key === 'mangrove_stilt') {
      var stiltH = Math.max(0.36, hBase);
      var stiltN = 5 + (tMod.stems > 0 ? 2 : 0);
      for (var ms = 0; ms < stiltN; ms++) {
        var ma = (ms / stiltN) * Math.PI * 2 + 0.2;
        addStemTube(m, [
          [Math.cos(ma) * 0.28 * g * thickMul, 0, Math.sin(ma) * 0.28 * g * thickMul],
          [Math.cos(ma) * 0.14 * g, stiltH * 0.58, Math.sin(ma) * 0.14 * g],
          [Math.cos(ma) * 0.04 * g, stiltH, Math.sin(ma) * 0.04 * g]
        ], [0.052 * g * thickMul, 0.042 * g * thickMul, 0.034 * g * thickMul], 5, pal.trunk);
      }
      addFacetedLobe(m, 0, stiltH * 0.92, 0, 0.15 * g * thickMul, 0.10 * g, 0.15 * g * thickMul, 6, 3, pal.trunk, 0.05);
      tSockets.top = [0, stiltH, 0];
      tSockets.mid = [0, stiltH * 0.5, 0];
      tSockets.tips.push({ pos: [0, stiltH, 0], r: 0.12 * g, h: stiltH });
      tSockets.height = stiltH;
    } else {
      var stemCount = tArch.multi ? tArch.multi : (tMod.stems > 0 ? tMod.stems : 1);
      if (g < 0.45) stemCount = 1;
      else if (g < 0.70 && stemCount > 2) stemCount = 2;

      var rBase = tArch.thick * thickMul * g;
      var rTop = Math.max(0.035 * g, rBase * (tArch.conifer ? 0.36 : 0.54));
      var sumX = 0, sumY = 0, sumZ = 0, maxTipY = 0;

      if (stemCount === 1) {
        var s0 = buildSingleStem(0, 0, hBase, rBase, rTop, leanTot, leanTot * 0.22, tArch.key, 0);
        sumX = s0.tip[0]; sumY = s0.tip[1]; sumZ = s0.tip[2]; maxTipY = s0.tip[1];
        tSockets.mid = s0.pts[2].slice();
        // Buttress roots for rainforest / redwood / oak / baobab
        if (tArch.buttress || tArch.bottle) {
          for (var br = 0; br < 4; br++) {
            var ba = (br / 4) * Math.PI * 2 + 0.4;
            addStemTube(m, [
              [Math.cos(ba) * rBase * 1.85, 0, Math.sin(ba) * rBase * 1.85],
              [Math.cos(ba) * rBase * 1.05, hBase * 0.18, Math.sin(ba) * rBase * 1.05],
              [Math.cos(ba) * rBase * 0.40, hBase * 0.34, Math.sin(ba) * rBase * 0.40]
            ], [rBase * 0.36, rBase * 0.28, rBase * 0.16], 5, shadeHex(pal.trunk, 0.85));
          }
        }
        // Natural top fork for oak / willow / baobab / bonsai
        if (tArch.split || tArch.bottle) {
          var forkBase = s0.pts[s0.pts.length - 2];
          var forkN = tArch.bottle ? 4 : 3;
          tSockets.tips = []; // Replace main single tip with clean connected fork tips!
          for (var fk = 0; fk < forkN; fk++) {
            var fa = (fk / forkN) * Math.PI * 2 + 0.35;
            var fSpread = (tArch.bottle ? 0.46 : 0.38) * g;
            var fRise = (tArch.bottle ? 0.42 : 0.46) * g;
            var fTip = [forkBase[0] + Math.cos(fa) * fSpread, forkBase[1] + fRise, forkBase[2] + Math.sin(fa) * fSpread];
            addStemTube(m, [
              forkBase,
              [lerp(forkBase[0], fTip[0], 0.5), lerp(forkBase[1], fTip[1], 0.6), lerp(forkBase[2], fTip[2], 0.5)],
              fTip
            ], [rTop * 0.85, rTop * 0.62, rTop * 0.44], 5, shadeHex(pal.trunk, 0.94));
            tSockets.tips.push({ pos: fTip, r: rTop * 0.44, h: fTip[1] });
            if (fTip[1] > maxTipY) maxTipY = fTip[1];
          }
          sumX = forkBase[0]; sumY = forkBase[1] + (tArch.bottle ? 0.40 : 0.44) * g; sumZ = forkBase[2];
        }
      } else {
        for (var si = 0; si < stemCount; si++) {
          var sa = (si / stemCount) * Math.PI * 2 + 0.3;
          var sOff = (stemCount === 2 ? 0.16 : 0.22) * g;
          var hMulS = 0.86 + (si % 3) * 0.11;
          var ox = Math.cos(sa) * sOff, oz = Math.sin(sa) * sOff;
          var lx = leanTot * 0.5 + Math.cos(sa) * 0.08 * g;
          var lz = leanTot * 0.15 + Math.sin(sa) * 0.08 * g;
          var st = buildSingleStem(ox, oz, hBase * hMulS, rBase * 0.85, rTop * 0.85, lx, lz, tArch.key, si);
          sumX += st.tip[0]; sumY += st.tip[1]; sumZ += st.tip[2];
          if (st.tip[1] > maxTipY) maxTipY = st.tip[1];
        }
        sumX /= stemCount; sumY /= stemCount; sumZ /= stemCount;
        tSockets.mid = [0, hBase * 0.48, 0];
      }

      tSockets.top = [sumX, sumY, sumZ];
      tSockets.height = Math.max(hBase, maxTipY);
      tSockets.baseR = rBase;
      tSockets.topR = rTop;
    }

    // ------------------------------------------------------------------------
    // STAGE 2: BUILD BRANCHES / MID-LIMBS DIRECTLY ONTO TRUNK SOCKETS
    // ------------------------------------------------------------------------
    var extraBranchTips = [];
    if (bArch.key !== 'none' && g >= 0.42) {
      var bCnt = Math.max(2, Math.round(4 * bMod.count));
      var bLen = 0.42 * bMod.len * g;
      var stem0 = tSockets.stems[0];

      if (bArch.key === 'basal_ferns') {
        for (var bf = 0; bf < bCnt + 2; bf++) {
          var bfa = (bf / (bCnt + 2)) * Math.PI * 2 + 0.2;
          addLeafBlade(m, Math.cos(bfa) * tSockets.baseR * 0.8, 0.04 * g, Math.sin(bfa) * tSockets.baseR * 0.8, bfa, 0.42 + bMod.angle * 0.3, bLen * 1.1, 0.11 * g, bf % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.16);
        }
      } else if (bArch.key === 'moss_skirt') {
        for (var mk = 0; mk < 4; mk++) {
          var mka = (mk / 4) * Math.PI * 2 + 0.5;
          var mr = tSockets.baseR * 1.15;
          addFacetedLobe(m, Math.cos(mka) * mr, 0.09 * g, Math.sin(mka) * mr, 0.22 * g * bMod.len, 0.11 * g, 0.20 * g * bMod.len, 6, 3, mk % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.08);
        }
      } else if (stem0 && tSockets.height > 0.45 * g) {
        for (var bi = 0; bi < bCnt; bi++) {
          var ptIdx = clamp(Math.floor(lerp(1, stem0.pts.length - 1, (bi + 0.5) / bCnt)), 1, stem0.pts.length - 1);
          var anc = stem0.pts[ptIdx];
          var ancR = stem0.rads[ptIdx] || (0.08 * g);
          var ang = (bi / bCnt) * Math.PI * 2 + bi * 1.1;

          if (bArch.key === 'forked_limbs' || bArch.key === 'spiral_twigs' || bArch.key === 'thorny_boughs') {
            var rise = (0.20 + bMod.angle * 0.35) * g;
            var endP = [anc[0] + Math.cos(ang) * bLen, Math.max(0.18 * g, anc[1] + rise), anc[2] + Math.sin(ang) * bLen];
            var midP = [lerp(anc[0], endP[0], 0.52), lerp(anc[1], endP[1], 0.42), lerp(anc[2], endP[2], 0.52)];
            addStemTube(m, [anc, midP, endP], [ancR * 0.65, ancR * 0.46, ancR * 0.28], 5, shadeHex(pal.trunk, 0.92));
            extraBranchTips.push({ pos: endP, r: ancR * 0.32, h: endP[1] });
          } else if (bArch.key === 'cactus_pups') {
            var sx = (bi % 2 === 0 ? 1 : -1);
            var elbow = [anc[0] + Math.cos(ang) * (ancR + bLen * 0.55), anc[1] + 0.05 * g, anc[2] + Math.sin(ang) * (ancR + bLen * 0.55)];
            var upTip = [elbow[0] + Math.cos(ang) * 0.04 * g, elbow[1] + bLen * 0.85, elbow[2] + Math.sin(ang) * 0.04 * g];
            addStemTube(m, [anc, elbow, upTip], [ancR * 0.56, ancR * 0.52, ancR * 0.46], 6, sx > 0 ? pal.foliage : pal.foliageAlt);
            addFacetedLobe(m, upTip[0], upTip[1], upTip[2], ancR * 0.46, ancR * 0.42, ancR * 0.46, 6, 3, pal.foliage, 0.04);
          } else if (bArch.key === 'aerial_roots') {
            var rootTop = [anc[0] + Math.cos(ang) * (ancR + 0.06 * g), anc[1], anc[2] + Math.sin(ang) * (ancR + 0.06 * g)];
            var rootBot = [anc[0] + Math.cos(ang) * (ancR + 0.24 * g), 0, anc[2] + Math.sin(ang) * (ancR + 0.24 * g)];
            addStemTube(m, [rootBot, [lerp(rootBot[0], rootTop[0], 0.5), anc[1] * 0.52, lerp(rootBot[2], rootTop[2], 0.5)], rootTop], [0.025 * g, 0.022 * g, 0.020 * g], 4, shadeHex(pal.trunk, 0.80));
          } else if (bArch.key === 'shelf_fungi') {
            addFacetedLobe(m, anc[0] + Math.cos(ang) * ancR * 0.95, anc[1], anc[2] + Math.sin(ang) * ancR * 0.95, 0.14 * g * bMod.len, 0.042 * g, 0.12 * g * bMod.len, 6, 3, bi % 2 === 0 ? pal.accent : shadeHex(pal.trunk, 1.35), 0.05);
          } else if (bArch.key === 'bamboo_leaves' || bArch.key === 'spiral_leaves' || bArch.key === 'willow_shoots' || bArch.key === 'rose_leaves') {
            var pitchB = bArch.key === 'willow_shoots' ? -0.35 : (0.35 + bMod.angle * 0.4);
            var lfCol = (bArch.key === 'rose_leaves') ? (bi % 2 === 0 ? pal.trunk : shadeHex(pal.trunk, 1.22)) : (bi % 2 === 0 ? pal.foliage : pal.foliageAlt);
            addLeafBlade(m, anc[0] + Math.cos(ang) * ancR * 0.6, anc[1], anc[2] + Math.sin(ang) * ancR * 0.6, ang, pitchB, bLen * 0.95, 0.095 * g, lfCol, bArch.key === 'willow_shoots' ? 0.35 : 0.12);
            if (bArch.key === 'rose_leaves') {
              addLeafBlade(m, anc[0] + Math.cos(ang + 0.42) * ancR * 0.7, anc[1], anc[2] + Math.sin(ang + 0.42) * ancR * 0.7, ang + 0.42, pitchB + 0.12, bLen * 0.65, 0.075 * g, shadeHex(pal.trunk, 1.15), 0.12);
            }
          } else if (bArch.key === 'flower_buds') {
            var fbTip = [anc[0] + Math.cos(ang) * bLen * 0.72, anc[1] + 0.16 * g, anc[2] + Math.sin(ang) * bLen * 0.72];
            addStemTube(m, [anc, fbTip], [0.018 * g, 0.014 * g], 4, pal.trunk);
            addFacetedLobe(m, fbTip[0], fbTip[1] + 0.03 * g, fbTip[2], 0.072 * g, 0.11 * g, 0.072 * g, 6, 3, bi % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.03);
            extraBranchTips.push({ pos: fbTip, r: 0.05 * g, h: fbTip[1] });
          } else if (bArch.key === 'pitcher_tendrils') {
            var tMid = [anc[0] + Math.cos(ang) * bLen * 0.65, anc[1] + 0.08 * g, anc[2] + Math.sin(ang) * bLen * 0.65];
            var tCup = [tMid[0] + Math.cos(ang) * 0.06 * g, Math.max(0.20 * g, anc[1] - 0.16 * g), tMid[2] + Math.sin(ang) * 0.06 * g];
            addStemTube(m, [anc, tMid, [tCup[0], tCup[1] + 0.12 * g, tCup[2]]], [0.020 * g, 0.016 * g, 0.014 * g], 4, pal.trunk);
            // Mini hanging pitcher cup attached directly to tendril end
            addStemTube(m, [[tCup[0], tCup[1] - 0.10 * g, tCup[2]], [tCup[0], tCup[1], tCup[2]], [tCup[0], tCup[1] + 0.12 * g, tCup[2]]], [0.045 * g, 0.072 * g, 0.056 * g], 6, bi % 2 === 0 ? pal.foliageAlt : pal.accent);
            addConeTier(m, tCup[0], tCup[1] + 0.13 * g, tCup[2], 0.068 * g, 0.045 * g, 6, pal.foliage, true);
          } else if (bArch.key === 'sundew_arms') {
            var sEnd = [anc[0] + Math.cos(ang) * bLen * 0.95, Math.max(0.14 * g, anc[1] + (0.14 + bMod.angle * 0.2) * g), anc[2] + Math.sin(ang) * bLen * 0.95];
            addStemTube(m, [anc, sEnd], [0.022 * g, 0.014 * g], 4, pal.foliageAlt);
            addFacetedLobe(m, sEnd[0], sEnd[1], sEnd[2], 0.046 * g, 0.046 * g, 0.046 * g, 5, 2, pal.accent, 0.03);
          } else if (bArch.key === 'fang_vines') {
            var fvMid = [anc[0] + Math.cos(ang) * bLen * 0.55, anc[1] + 0.12 * g, anc[2] + Math.sin(ang) * bLen * 0.55];
            var fvTip = [anc[0] + Math.cos(ang) * bLen * 1.08, Math.max(0.14 * g, anc[1] - 0.04 * g), anc[2] + Math.sin(ang) * bLen * 1.08];
            addStemTube(m, [anc, fvMid, fvTip], [0.034 * g, 0.024 * g, 0.012 * g], 5, pal.foliage);
            addConeTier(m, fvMid[0], fvMid[1], fvMid[2], 0.032 * g, 0.10 * g, 4, pal.accent || '#fef3c7', true);
          } else if (bArch.key === 'kelp_bladders') {
            var kbP = [anc[0] + Math.cos(ang) * (ancR + 0.07 * g), anc[1] + 0.04 * g, anc[2] + Math.sin(ang) * (ancR + 0.07 * g)];
            addStemTube(m, [anc, kbP], [0.014 * g, 0.012 * g], 4, pal.trunk);
            addFacetedLobe(m, kbP[0], kbP[1], kbP[2], 0.056 * g * bMod.len, 0.068 * g * bMod.len, 0.056 * g * bMod.len, 6, 3, bi % 2 === 0 ? pal.foliageAlt : pal.accent, 0.03);
          } else if (bArch.key === 'coral_offshoots') {
            var coMid = [anc[0] + Math.cos(ang) * bLen * 0.55, anc[1] + 0.14 * g, anc[2] + Math.sin(ang) * bLen * 0.55];
            var coTip = [anc[0] + Math.cos(ang) * bLen * 0.85, anc[1] + 0.36 * g, anc[2] + Math.sin(ang) * bLen * 0.85];
            addStemTube(m, [anc, coMid, coTip], [ancR * 0.58, ancR * 0.44, ancR * 0.32], 6, bi % 2 === 0 ? pal.foliage : pal.foliageAlt);
            addFacetedLobe(m, coTip[0], coTip[1], coTip[2], ancR * 0.38, ancR * 0.38, ancR * 0.38, 6, 3, pal.accent, 0.03);
            extraBranchTips.push({ pos: coTip, r: ancR * 0.34, h: coTip[1] });
          } else if (bArch.key === 'barnacle_plates') {
            var bpX = anc[0] + Math.cos(ang) * ancR * 0.92, bpZ = anc[2] + Math.sin(ang) * ancR * 0.92;
            addConeTier(m, bpX, Math.max(0.02, anc[1] * 0.35), bpZ, 0.075 * g * bMod.len, 0.095 * g * bMod.len, 6, bi % 2 === 0 ? '#cbd5e1' : '#94a3b8', true);
          } else if (bArch.key === 'sea_whips') {
            var swStart = m.vertices.length;
            var sw1 = [anc[0] + Math.cos(ang) * bLen * 0.55, anc[1] + 0.16 * g, anc[2] + Math.sin(ang) * bLen * 0.55];
            var sw2 = [anc[0] + Math.cos(ang + 0.35) * bLen * 1.05, anc[1] + 0.38 * g, anc[2] + Math.sin(ang + 0.35) * bLen * 1.05];
            addStemTube(m, [anc, sw1, sw2], [0.026 * g, 0.018 * g, 0.010 * g], 5, bi % 2 === 0 ? pal.foliageAlt : pal.accent);
            tagVerts(m, swStart, 'kelp_wave', anc, ang);
          }
        }
      } else if (bArch.key === 'barnacle_plates' || bArch.key === 'coral_offshoots' || bArch.key === 'sea_whips') {
        // Low sea-floor bush/mound hosts still get connected base barnacles, reef buds, or whips!
        for (var sbi = 0; sbi < bCnt; sbi++) {
          var sba = (sbi / bCnt) * Math.PI * 2 + 0.3;
          var sbr = tSockets.baseR * 0.95;
          var sbx = Math.cos(sba) * sbr, sbz = Math.sin(sba) * sbr;
          if (bArch.key === 'barnacle_plates') {
            addConeTier(m, sbx, 0.01, sbz, 0.075 * g * bMod.len, 0.10 * g * bMod.len, 6, sbi % 2 === 0 ? '#cbd5e1' : '#94a3b8', true);
          } else if (bArch.key === 'coral_offshoots') {
            var cTop = [sbx * 1.45, 0.32 * g * bMod.len, sbz * 1.45];
            addStemTube(m, [[sbx * 0.7, 0.04 * g, sbz * 0.7], cTop], [0.055 * g, 0.036 * g], 6, pal.foliageAlt);
            addFacetedLobe(m, cTop[0], cTop[1], cTop[2], 0.048 * g, 0.048 * g, 0.048 * g, 5, 2, pal.accent, 0.03);
          } else {
            var swS2 = m.vertices.length;
            addStemTube(m, [[sbx * 0.7, 0.04 * g, sbz * 0.7], [sbx * 1.25, 0.32 * g, sbz * 1.25], [sbx * 1.6, 0.62 * g, sbz * 1.6]], [0.026 * g, 0.018 * g, 0.010 * g], 5, pal.foliageAlt);
            tagVerts(m, swS2, 'kelp_wave', [sbx * 0.7, 0.04 * g, sbz * 0.7], sba);
          }
        }
      }
    }

    // ------------------------------------------------------------------------
    // STAGE 3: BUILD CANOPY DIRECTLY ONTO TRUNK SOCKETS & COLLECT CANOPY SOCKETS
    // (ZERO LEVITATING CANOPIES & ZERO POLES POKING THROUGH CONIFERS!)
    // ------------------------------------------------------------------------
    var cw = clamp(sc.canopyW, 0.5, 2.0) * cMod.wMul;
    var ch = clamp(sc.canopyH, 0.5, 2.0) * cMod.hMul;
    var asymX = cMod.asym * 0.25 * g;

    var cSockets = {
      surfacePts: [], // points RIGHT ON the outer canopy surface for berries/blooms/petals
      rimPts: [],     // outer lower rim points for hanging vines/fruits/lanterns/pinecones
      topApex: [tSockets.top[0], tSockets.top[1] + 0.45 * g, tSockets.top[2]],
      topRadius: 0.26 * g * cw,
      center: [tSockets.top[0], tSockets.top[1] + 0.15 * g, tSockets.top[2]],
      radius: 0.55 * g * cw,
      isConical: false,
      crownTips: []   // individual apexes for multi-stem snow caps!
    };

    function recordLobeSockets(lx, ly, lz, rx, ry, rz) {
      cSockets.crownTips.push({ pos: [lx, ly + ry * 0.88, lz], r: Math.min(rx, rz) * 0.68, conical: false });
      for (var k = 0; k < 4; k++) {
        var ka = (k / 4) * Math.PI * 2 + lx * 3 + lz * 2;
        cSockets.surfacePts.push([lx + Math.cos(ka) * rx * 0.88, ly + ry * 0.38, lz + Math.sin(ka) * rz * 0.88]);
        cSockets.rimPts.push([lx + Math.cos(ka) * rx * 0.82, Math.max(0.18 * g, ly - ry * 0.35), lz + Math.sin(ka) * rz * 0.82]);
      }
    }

    var allTips = tSockets.tips.length ? tSockets.tips : [{ pos: tSockets.top, r: tSockets.topR, h: tSockets.height }];

    if (cArch.key === 'none') {
      // NO LEAVES MODE: Pure bare trunk / branches! Still provide exact branch/trunk sockets so snow/vines/stones never float!
      var bareTips = allTips.concat(extraBranchTips);
      var maxBareY = tSockets.top[1];
      for (var bti = 0; bti < bareTips.length; bti++) {
        var btp2 = bareTips[bti].pos;
        var btR = Math.max(0.08 * g, bareTips[bti].r || 0.10 * g);
        cSockets.surfacePts.push([btp2[0], btp2[1], btp2[2]]);
        cSockets.rimPts.push([btp2[0], Math.max(0.16 * g, btp2[1] - 0.04 * g), btp2[2]]);
        cSockets.crownTips.push({ pos: [btp2[0], btp2[1] + 0.02 * g, btp2[2]], r: btR * 1.45, conical: false });
        if (btp2[1] >= maxBareY) {
          maxBareY = btp2[1];
          cSockets.topApex = [btp2[0], btp2[1] + 0.02 * g, btp2[2]];
          cSockets.topRadius = btR * 1.45;
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1], tSockets.top[2]];
    } else if (cArch.key === 'berry_lobes') {
      if (tSockets.isBush) {
        // Classic Image-3 grounded berry bush cluster!
        var baseL = tSockets.top[1];
        var lobes = [
          [0.00 + asymX, baseL + 0.34 * g * ch, 0.00, 0.52 * g * cw, 0.45 * g * ch, 0.50 * g * cw, pal.foliage],
          [-0.34 * g * cw, baseL + 0.24 * g * ch, 0.15 * g * cw, 0.37 * g * cw, 0.33 * g * ch, 0.35 * g * cw, pal.foliageAlt],
          [0.34 * g * cw, baseL + 0.23 * g * ch, -0.14 * g * cw, 0.35 * g * cw, 0.31 * g * ch, 0.34 * g * cw, pal.foliage],
          [0.08 * g * cw, baseL + 0.26 * g * ch, 0.34 * g * cw, 0.31 * g * cw, 0.29 * g * ch, 0.30 * g * cw, pal.foliageAlt]
        ];
        var lCount = g > 0.65 ? 4 : 3;
        for (var li = 0; li < lCount; li++) {
          var lb = lobes[li];
          addFacetedLobe(m, lb[0], lb[1], lb[2], lb[3], lb[4], lb[5], 8, 4, lb[6]);
          recordLobeSockets(lb[0], lb[1], lb[2], lb[3], lb[4], lb[5]);
        }
        cSockets.center = [asymX, baseL + 0.36 * g * ch, 0];
        cSockets.topApex = [asymX, baseL + 0.78 * g * ch, 0];
        cSockets.topRadius = 0.36 * g * cw;
      } else {
        // Attached DIRECTLY onto each trunk tip (NEVER drops to ground leaving bare sticks!)
        var crownScale = allTips.length > 1 ? 0.72 : 1.0;
        var highestY = 0;
        for (var ti = 0; ti < allTips.length; ti++) {
          var tp = allTips[ti].pos;
          var rx = 0.48 * g * cw * crownScale, ry = 0.38 * g * ch * crownScale, rz = 0.46 * g * cw * crownScale;
          var cy = tp[1] + ry * 0.42;
          addFacetedLobe(m, tp[0] + asymX * 0.5, cy, tp[2], rx, ry, rz, 8, 4, ti % 2 === 0 ? pal.foliage : pal.foliageAlt);
          recordLobeSockets(tp[0] + asymX * 0.5, cy, tp[2], rx, ry, rz);
          // Side satellite puffs glued right into main lobe
          addFacetedLobe(m, tp[0] - rx * 0.58, cy - ry * 0.15, tp[2] + rz * 0.22, rx * 0.65, ry * 0.65, rz * 0.62, 7, 3, pal.foliageAlt);
          addFacetedLobe(m, tp[0] + rx * 0.56, cy - ry * 0.12, tp[2] - rz * 0.20, rx * 0.62, ry * 0.62, rz * 0.60, 7, 3, pal.foliage);
          if (cy + ry > highestY) {
            highestY = cy + ry;
            cSockets.topApex = [tp[0] + asymX * 0.5, cy + ry * 0.88, tp[2]];
            cSockets.topRadius = rx * 0.65;
          }
        }
        cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.18 * g * ch, tSockets.top[2]];
      }
    } else if (cArch.key === 'cup_lotus') {
      // Attaches cleanly at tSockets.top (grounded if bush, epiphytic crown bowl if tall trunk!)
      var cAnc = tSockets.top;
      addFacetedLobe(m, cAnc[0], cAnc[1] + 0.02 * g, cAnc[2], 0.22 * g * cw, 0.11 * g * ch, 0.22 * g * cw, 7, 3, pal.trunk, 0.04);
      var leafN = Math.max(5, Math.round((g < 0.5 ? 5 : 8) * cMod.density));
      for (var ci = 0; ci < leafN; ci++) {
        var ca = (ci / leafN) * Math.PI * 2 + 0.2;
        var tipPt = addLeafBlade(m, cAnc[0] + Math.cos(ca) * 0.08 * g, cAnc[1] + 0.05 * g, cAnc[2] + Math.sin(ca) * 0.08 * g, ca, 0.54, 0.72 * g * cw, 0.24 * g * cw, ci % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.10);
        cSockets.surfacePts.push(tipPt);
        cSockets.rimPts.push([tipPt[0], Math.max(0.14 * g, tipPt[1] - 0.06 * g), tipPt[2]]);
      }
      cSockets.center = [cAnc[0], cAnc[1] + 0.14 * g, cAnc[2]];
      cSockets.topApex = [cAnc[0], cAnc[1] + 0.44 * g * ch, cAnc[2]];
      cSockets.topRadius = 0.34 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.28 * g * cw, conical: false });
    } else if (cArch.key === 'birch_meadow') {
      // Ground meadow ferns around base + CONNECTED leafy crown sitting DIRECTLY on every trunk tip!
      for (var mi = 0; mi < 8; mi++) {
        var ma2 = (mi / 8) * Math.PI * 2;
        var mr = (0.16 + (mi % 3) * 0.12) * g;
        addLeafBlade(m, Math.cos(ma2) * mr, 0.02, Math.sin(ma2) * mr, ma2 + 0.3, 0.72, 0.36 * g * cw, 0.10 * g, mi % 2 === 0 ? pal.foliage : pal.foliageAlt);
      }
      var topMaxB = 0;
      for (var bt = 0; bt < allTips.length; bt++) {
        var btp = allTips[bt].pos;
        var brx = (allTips.length > 1 ? 0.38 : 0.54) * g * cw;
        var bry = (allTips.length > 1 ? 0.26 : 0.36) * g * ch;
        var bcy = btp[1] + bry * 0.32;
        addFacetedLobe(m, btp[0] + asymX * 0.4, bcy, btp[2], brx, bry, brx * 0.94, 7, 3, bt % 2 === 0 ? pal.foliageAlt : pal.foliage);
        recordLobeSockets(btp[0] + asymX * 0.4, bcy, btp[2], brx, bry, brx * 0.94);
        if (bcy + bry > topMaxB) {
          topMaxB = bcy + bry;
          cSockets.topApex = [btp[0] + asymX * 0.4, bcy + bry * 0.88, btp[2]];
          cSockets.topRadius = brx * 0.65;
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.16 * g, tSockets.top[2]];
    } else if (cArch.key === 'marsh_reeds') {
      var mAnc = tSockets.isBush ? [0, tSockets.top[1] * 0.55, 0] : tSockets.top;
      addFacetedLobe(m, mAnc[0] - 0.16 * g * cw, mAnc[1] + 0.08 * g, mAnc[2] + 0.06 * g, 0.42 * g * cw, 0.18 * g * ch, 0.38 * g * cw, 7, 3, pal.foliage);
      addFacetedLobe(m, mAnc[0] + 0.18 * g * cw, mAnc[1] + 0.06 * g, mAnc[2] - 0.10 * g, 0.36 * g * cw, 0.16 * g * ch, 0.34 * g * cw, 7, 3, pal.foliageAlt);
      recordLobeSockets(mAnc[0], mAnc[1] + 0.10 * g, mAnc[2], 0.42 * g * cw, 0.18 * g * ch, 0.38 * g * cw);
      var reedN = Math.max(6, Math.round(9 * cMod.density));
      for (var ri = 0; ri < reedN; ri++) {
        var ra = (ri / reedN) * Math.PI * 2;
        var rTip = addLeafBlade(m, mAnc[0] + Math.cos(ra) * 0.14 * g, mAnc[1] + 0.10 * g, mAnc[2] + Math.sin(ra) * 0.14 * g, ra, 1.15, (0.62 + (ri % 2) * 0.22) * g * ch, 0.048 * g * cw, ri % 2 === 0 ? pal.foliageAlt : shadeHex(pal.foliageAlt, 1.12), 0.06);
        cSockets.surfacePts.push(rTip);
      }
      cSockets.center = [mAnc[0], mAnc[1] + 0.22 * g, mAnc[2]];
      cSockets.topApex = [mAnc[0], mAnc[1] + 0.65 * g * ch, mAnc[2]];
      cSockets.topRadius = 0.24 * g * cw;
    } else if (cArch.key === 'jungle_fronds') {
      var jMax = 0;
      for (var jt = 0; jt < allTips.length; jt++) {
        var jtp = allTips[jt].pos;
        var jSc = allTips.length > 1 ? 0.68 : 1.0;
        var jrx = 0.66 * g * cw * jSc, jry = 0.30 * g * ch * jSc;
        addFacetedLobe(m, jtp[0], jtp[1] + jry * 0.32, jtp[2], jrx, jry, jrx * 0.96, 8, 3, pal.foliage);
        recordLobeSockets(jtp[0], jtp[1] + jry * 0.32, jtp[2], jrx, jry, jrx * 0.96);
        var frondN = Math.max(5, Math.round(7 * cMod.density));
        for (var jf = 0; jf < frondN; jf++) {
          var ja = (jf / frondN) * Math.PI * 2 + jt * 0.5;
          var fp = addLeafBlade(m, jtp[0], jtp[1] + jry * 0.40, jtp[2], ja, 0.20, 0.96 * g * cw * jSc, 0.19 * g * cw * jSc, jf % 2 === 0 ? pal.foliageAlt : pal.foliage, cMod.droop + 0.10);
          cSockets.rimPts.push([fp[0], Math.max(0.20 * g, fp[1] - 0.06 * g), fp[2]]);
        }
        if (jtp[1] + jry * 1.2 > jMax) {
          jMax = jtp[1] + jry * 1.2;
          cSockets.topApex = [jtp[0], jtp[1] + jry * 1.15, jtp[2]];
          cSockets.topRadius = jrx * 0.58;
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.12 * g, tSockets.top[2]];
    } else if (cArch.key === 'cactus_arms') {
      // If paired with a low bush base, grow a rooted central succulent column first so arms NEVER float!
      var armHostY = tSockets.mid[1];
      var armHostX = tSockets.mid[0];
      var armHostZ = tSockets.mid[2];
      var armHostR = tSockets.baseR;
      if (tSockets.isBush) {
        var miniH = 1.25 * g * ch;
        addStemTube(m, [[0, 0, 0], [0, miniH * 0.5, 0], [0, miniH, 0]], [0.18 * g * cw, 0.19 * g * cw, 0.15 * g * cw], 8, function (ri, si) { return si % 2 === 0 ? pal.foliage : pal.foliageAlt; });
        addFacetedLobe(m, 0, miniH, 0, 0.15 * g * cw, 0.13 * g * ch, 0.15 * g * cw, 8, 3, pal.foliage, 0.03);
        armHostY = miniH * 0.45; armHostX = 0; armHostZ = 0; armHostR = 0.16 * g * cw;
        tSockets.top = [0, miniH, 0];
      }
      var armR = Math.max(0.085 * g, armHostR * 0.58) * cw;
      var aL1 = [armHostX + armHostR * 0.55, armHostY, armHostZ];
      var aE1 = [armHostX + (armHostR + 0.30 * g * cw), armHostY + 0.06 * g, armHostZ];
      var aT1 = [aE1[0] + 0.02 * g, aE1[1] + 0.58 * g * ch, armHostZ];
      addStemTube(m, [aL1, aE1, aT1], [armR, armR * 0.96, armR * 0.88], 7, pal.foliage);
      addFacetedLobe(m, aT1[0], aT1[1], aT1[2], armR * 0.88, armR * 0.80, armR * 0.88, 7, 3, pal.foliage, 0.03);

      var aL2 = [armHostX - armHostR * 0.55, armHostY + 0.22 * g * ch, armHostZ];
      var aE2 = [armHostX - (armHostR + 0.28 * g * cw), armHostY + 0.28 * g * ch, armHostZ];
      var aT2 = [aE2[0] - 0.02 * g, aE2[1] + 0.54 * g * ch, armHostZ];
      addStemTube(m, [aL2, aE2, aT2], [armR * 0.92, armR * 0.88, armR * 0.82], 7, pal.foliageAlt);
      addFacetedLobe(m, aT2[0], aT2[1], aT2[2], armR * 0.82, armR * 0.75, armR * 0.82, 7, 3, pal.foliageAlt, 0.03);

      cSockets.surfacePts.push([tSockets.top[0], tSockets.top[1] + 0.08 * g, tSockets.top[2]]);
      cSockets.surfacePts.push([aT1[0], aT1[1] + armR * 0.7, aT1[2]]);
      cSockets.surfacePts.push([aT2[0], aT2[1] + armR * 0.7, aT2[2]]);
      cSockets.rimPts.push(aE1, aE2);
      cSockets.topApex = [tSockets.top[0], tSockets.top[1] + 0.12 * g, tSockets.top[2]];
      cSockets.topRadius = Math.max(0.16 * g, armHostR * 0.95);
      cSockets.crownTips.push({ pos: cSockets.topApex, r: armHostR * 0.88, conical: false });
      cSockets.crownTips.push({ pos: [aT1[0], aT1[1] + armR * 0.65, aT1[2]], r: armR * 0.85, conical: false });
      cSockets.crownTips.push({ pos: [aT2[0], aT2[1] + armR * 0.65, aT2[2]], r: armR * 0.80, conical: false });
    } else if (cArch.key === 'pine_tiers') {
      // FIXED IMAGE-5 BUG: Pine cones ALWAYS fit and cover EACH trunk tip cleanly — zero bare sticks poking out!
      cSockets.isConical = true;
      var highestApexY = 0;
      for (var pt = 0; pt < allTips.length; pt++) {
        var pTip = allTips[pt].pos;
        var pH = allTips[pt].h || tSockets.height;
        var pSc = allTips.length > 1 ? 0.66 : 1.0;
        var tiers = Math.max(3, Math.round(3.2 * cMod.density));
        var startY = tSockets.isBush ? (pTip[1] + 0.04 * g) : Math.max(0.32 * g, pH * 0.28);
        var spanH = Math.max(0.95 * g * ch * pSc, (pTip[1] - startY) + 0.58 * g * ch * pSc);
        var stepY = spanH / (tiers + 0.45);
        for (var k = 0; k < tiers; k++) {
          var kt = k / Math.max(1, tiers - 1);
          var ty = startY + k * stepY;
          var tr = lerp(0.76, 0.36, kt) * g * cw * pSc;
          var th = stepY * 1.48;
          addConeTier(m, pTip[0], ty, pTip[2], tr, th, 7, k % 2 === 0 ? pal.foliage : pal.foliageAlt, true);
          for (var rp = 0; rp < 3; rp++) {
            var rpa = (rp / 3) * Math.PI * 2 + k * 0.8;
            cSockets.surfacePts.push([pTip[0] + Math.cos(rpa) * tr * 0.62, ty + th * 0.38, pTip[2] + Math.sin(rpa) * tr * 0.62]);
            if (k === 0) cSockets.rimPts.push([pTip[0] + Math.cos(rpa) * tr * 0.86, Math.max(0.18 * g, ty), pTip[2] + Math.sin(rpa) * tr * 0.86]);
          }
          if (k === tiers - 1) {
            var apexY = ty + th;
            cSockets.crownTips.push({ pos: [pTip[0], apexY, pTip[2]], baseY: ty + th * 0.42, r: tr * 0.60, h: th * 0.60, conical: true });
            if (apexY > highestApexY) {
              highestApexY = apexY;
              cSockets.topApex = [pTip[0], apexY, pTip[2]];
              cSockets.topRadius = tr * 0.60;
            }
          }
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1], tSockets.top[2]];
    } else if (cArch.key === 'sakura_clouds' || cArch.key === 'baobab_crown') {
      var isBao = (cArch.key === 'baobab_crown');
      var cloudTips = allTips.concat(extraBranchTips);
      var maxCY = 0;
      for (var stI = 0; stI < cloudTips.length; stI++) {
        var stP = cloudTips[stI].pos;
        var scC = cloudTips.length > 2 ? 0.64 : (cloudTips.length === 2 ? 0.80 : 1.0);
        var crx = (isBao ? 0.52 : 0.56) * g * cw * scC;
        var cry = (isBao ? 0.22 : 0.30) * g * ch * scC;
        var ccy = stP[1] + cry * 0.35;
        addFacetedLobe(m, stP[0] + asymX * 0.5, ccy, stP[2], crx, cry, crx * 0.92, 8, 3, stI % 2 === 0 ? pal.foliage : pal.foliageAlt);
        recordLobeSockets(stP[0] + asymX * 0.5, ccy, stP[2], crx, cry, crx * 0.92);
        // Secondary side cloud pad
        addFacetedLobe(m, stP[0] + crx * 0.54, ccy - cry * 0.14, stP[2] + crx * 0.20, crx * 0.64, cry * 0.72, crx * 0.60, 7, 3, pal.foliageAlt);
        addFacetedLobe(m, stP[0] - crx * 0.48, ccy - cry * 0.10, stP[2] - crx * 0.24, crx * 0.58, cry * 0.68, crx * 0.56, 7, 3, pal.foliage);
        if (ccy + cry > maxCY) {
          maxCY = ccy + cry;
          cSockets.topApex = [stP[0] + asymX * 0.5, ccy + cry * 0.88, stP[2]];
          cSockets.topRadius = crx * 0.68;
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.15 * g, tSockets.top[2]];
    } else if (cArch.key === 'willow_curtain') {
      var wMax = 0;
      for (var wt = 0; wt < allTips.length; wt++) {
        var wp = allTips[wt].pos;
        var wSc = allTips.length > 1 ? 0.70 : 1.0;
        var wrx = 0.62 * g * cw * wSc, wry = 0.34 * g * ch * wSc;
        var wcy = wp[1] + wry * 0.38;
        addFacetedLobe(m, wp[0], wcy, wp[2], wrx, wry, wrx * 0.96, 8, 3, pal.foliage);
        recordLobeSockets(wp[0], wcy, wp[2], wrx, wry, wrx * 0.96);
        var drapeN = Math.max(8, Math.round(10 * cMod.density));
        for (var wd = 0; wd < drapeN; wd++) {
          var wa = (wd / drapeN) * Math.PI * 2;
          var startD = [wp[0] + Math.cos(wa) * wrx * 0.82, wcy - wry * 0.10, wp[2] + Math.sin(wa) * wrx * 0.82];
          var dropLen = Math.min(startD[1] - 0.10 * g, (0.78 + (wd % 3) * 0.16) * g * ch * wSc);
          if (dropLen > 0.15 * g) {
            addLeafBlade(m, startD[0], startD[1], startD[2], wa, -1.25, dropLen, 0.085 * g * cw * wSc, wd % 2 === 0 ? pal.foliageAlt : pal.foliage, 0.05);
          }
        }
        if (wcy + wry > wMax) {
          wMax = wcy + wry;
          cSockets.topApex = [wp[0], wcy + wry * 0.88, wp[2]];
          cSockets.topRadius = wrx * 0.66;
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.18 * g, tSockets.top[2]];
    } else if (cArch.key === 'acacia_flat') {
      var aMax = 0;
      for (var at = 0; at < allTips.length; at++) {
        var ap = allTips[at].pos;
        var aSc = allTips.length > 1 ? 0.68 : 1.0;
        var arx = 0.92 * g * cw * aSc, ary = 0.20 * g * ch * aSc;
        var acy = ap[1] + ary * 0.42;
        addFacetedLobe(m, ap[0], acy, ap[2], arx, ary, arx * 0.88, 9, 3, pal.foliage, 0.05);
        addFacetedLobe(m, ap[0] + arx * 0.25, acy + ary * 0.45, ap[2] - arx * 0.12, arx * 0.62, ary * 0.72, arx * 0.56, 8, 3, pal.foliageAlt, 0.05);
        recordLobeSockets(ap[0], acy, ap[2], arx, ary, arx * 0.88);
        if (acy + ary * 1.1 > aMax) {
          aMax = acy + ary * 1.1;
          cSockets.topApex = [ap[0], acy + ary * 0.95, ap[2]];
          cSockets.topRadius = arx * 0.62;
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.12 * g, tSockets.top[2]];
    } else if (cArch.key === 'mushroom_cap') {
      var mMax = 0;
      for (var mt = 0; mt < allTips.length; mt++) {
        var mp = allTips[mt].pos;
        var mSc = allTips.length > 1 ? 0.68 : 1.0;
        var mrx = 0.72 * g * cw * mSc, mry = 0.44 * g * ch * mSc;
        // Underside gill disc glued right onto stalk top
        addFacetedLobe(m, mp[0], mp[1] + 0.02 * g, mp[2], mrx * 0.94, mry * 0.18, mrx * 0.94, 9, 3, shadeHex(pal.trunk, 0.92), 0.02);
        // Domed top cap
        addConeTier(m, mp[0], mp[1] + 0.04 * g, mp[2], mrx, mry * 0.95, 9, pal.foliage, false);
        addFacetedLobe(m, mp[0], mp[1] + mry * 0.32, mp[2], mrx * 0.82, mry * 0.52, mrx * 0.82, 9, 3, pal.foliageAlt, 0.03);
        // Cute mushroom spots directly on cap surface
        for (var sp = 0; sp < 6; sp++) {
          var spa = (sp / 6) * Math.PI * 2 + mt;
          var spx = mp[0] + Math.cos(spa) * mrx * 0.56, spy = mp[1] + mry * 0.52, spz = mp[2] + Math.sin(spa) * mrx * 0.56;
          addFacetedLobe(m, spx, spy, spz, 0.085 * g * mSc, 0.045 * g * mSc, 0.085 * g * mSc, 5, 2, '#fff7ed', 0.02);
          cSockets.surfacePts.push([spx, spy, spz]);
          cSockets.rimPts.push([mp[0] + Math.cos(spa) * mrx * 0.86, Math.max(0.16 * g, mp[1] + 0.04 * g), mp[2] + Math.sin(spa) * mrx * 0.86]);
        }
        cSockets.crownTips.push({ pos: [mp[0], mp[1] + mry * 0.96, mp[2]], r: mrx * 0.52, conical: false });
        if (mp[1] + mry > mMax) {
          mMax = mp[1] + mry;
          cSockets.topApex = [mp[0], mp[1] + mry * 0.95, mp[2]];
          cSockets.topRadius = mrx * 0.52;
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.20 * g, tSockets.top[2]];
    } else if (cArch.key === 'sunflower_disc') {
      var sfP = tSockets.top;
      var sfR = 0.28 * g * cw;
      // Dark seed center disc mounted directly onto top of stem
      addFacetedLobe(m, sfP[0], sfP[1] + sfR * 0.55, sfP[2], sfR, sfR, sfR * 0.42, 8, 3, pal.accent || '#5c3317', 0.03);
      var petN = Math.max(10, Math.round(14 * cMod.density));
      for (var spI = 0; spI < petN; spI++) {
        var spa2 = (spI / petN) * Math.PI * 2;
        var px = sfP[0] + Math.cos(spa2) * sfR * 0.85;
        var py = sfP[1] + sfR * 0.55 + Math.sin(spa2) * sfR * 0.85;
        var pz = sfP[2];
        var tipX = sfP[0] + Math.cos(spa2) * sfR * 2.15;
        var tipY = sfP[1] + sfR * 0.55 + Math.sin(spa2) * sfR * 2.15;
        var perpX = -Math.sin(spa2) * 0.08 * g * cw, perpY = Math.cos(spa2) * 0.08 * g * cw;
        var v0 = addV(m, px, Math.max(0.05, py), pz);
        var v1 = addV(m, lerp(px, tipX, 0.5) + perpX, Math.max(0.05, lerp(py, tipY, 0.5) + perpY), pz + 0.03 * g);
        var v2 = addV(m, lerp(px, tipX, 0.5) - perpX, Math.max(0.05, lerp(py, tipY, 0.5) - perpY), pz + 0.03 * g);
        var v3 = addV(m, tipX, Math.max(0.05, tipY), pz - 0.04 * g);
        var pCol = spI % 2 === 0 ? pal.foliage : pal.foliageAlt;
        addTri(m, v0, v1, v2, shadeHex(pCol, 0.92));
        addTri(m, v1, v3, v2, shadeHex(pCol, 1.06));
        if (spI % 3 === 0) cSockets.surfacePts.push([lerp(px, tipX, 0.6), Math.max(0.1, lerp(py, tipY, 0.6)), pz]);
      }
      cSockets.center = [sfP[0], sfP[1] + sfR * 0.55, sfP[2]];
      cSockets.topApex = [sfP[0], sfP[1] + sfR * 2.15, sfP[2]];
      cSockets.topRadius = sfR * 0.7;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: sfR * 0.55, conical: false });
    } else if (cArch.key === 'rose_bloom') {
      // Multi-ring layered spiral 3D Rose Blossom mounted directly onto every stem tip!
      var maxRY = 0;
      for (var rti = 0; rti < allTips.length; rti++) {
        var rtp = allTips[rti].pos;
        var rSc = allTips.length > 1 ? 0.72 : 1.0;
        var rr = 0.36 * g * cw * rSc;
        // Green calyx base cup
        addConeTier(m, rtp[0], rtp[1] - 0.04 * g, rtp[2], rr * 0.48, 0.14 * g * ch, 6, pal.trunk, true);
        // 3 concentric cupped petal whorls (inner tight bud -> mid -> wide outer petals!)
        for (var ring = 0; ring < 3; ring++) {
          var pN = 5 + ring * 2;
          var pPitch = 1.18 - ring * 0.32;
          var pLen = rr * (0.62 + ring * 0.44);
          var pWid = rr * (0.32 + ring * 0.14);
          for (var rp = 0; rp < pN; rp++) {
            var rpa = (rp / pN) * Math.PI * 2 + ring * 0.55;
            var pColR = ring === 0 ? shadeHex(pal.foliage, 0.85) : (ring === 1 ? pal.foliage : pal.foliageAlt);
            var ptR = addLeafBlade(m, rtp[0] + Math.cos(rpa) * rr * (0.08 + ring * 0.11), rtp[1] + 0.08 * g, rtp[2] + Math.sin(rpa) * rr * (0.08 + ring * 0.11), rpa, pPitch, pLen, pWid, pColR, -0.06);
            if (ring === 2) cSockets.surfacePts.push(ptR);
          }
        }
        cSockets.rimPts.push([rtp[0], rtp[1] + 0.08 * g, rtp[2]]);
        if (rtp[1] + rr * 1.15 > maxRY) { maxRY = rtp[1] + rr * 1.15; cSockets.topApex = [rtp[0], maxRY, rtp[2]]; }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.20 * g, tSockets.top[2]];
      cSockets.topRadius = 0.28 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.22 * g * cw, conical: false });
    } else if (cArch.key === 'tulip_cup') {
      // Graceful 6-petal cupped 3D Tulip Goblet!
      var maxTY = 0;
      for (var tti = 0; tti < allTips.length; tti++) {
        var ttp = allTips[tti].pos;
        var tSc = allTips.length > 1 ? 0.72 : 1.0;
        var tr = 0.34 * g * cw * tSc;
        addFacetedLobe(m, ttp[0], ttp[1] + 0.10 * g, ttp[2], tr * 0.52, 0.14 * g * ch, tr * 0.52, 6, 3, pal.foliage, 0.03);
        for (var tp = 0; tp < 6; tp++) {
          var tpa = (tp / 6) * Math.PI * 2 + (tp % 2) * 0.12;
          var tPt = addLeafBlade(m, ttp[0] + Math.cos(tpa) * tr * 0.32, ttp[1] + 0.06 * g, ttp[2] + Math.sin(tpa) * tr * 0.32, tpa, 1.12 - (tp % 2) * 0.10, 0.62 * g * ch * tSc, 0.22 * g * cw * tSc, tp % 2 === 0 ? pal.foliage : pal.foliageAlt, -0.14);
          cSockets.surfacePts.push(tPt);
        }
        if (ttp[1] + 0.65 * g * ch * tSc > maxTY) { maxTY = ttp[1] + 0.65 * g * ch * tSc; cSockets.topApex = [ttp[0], maxTY, ttp[2]]; }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.28 * g, tSockets.top[2]];
      cSockets.topRadius = 0.24 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.20 * g * cw, conical: false });
    } else if (cArch.key === 'lily_star' || cArch.key === 'hibiscus_trumpet') {
      // Wide flaring 6-petal Star Lily / Ruffled Tropical Hibiscus Trumpet + Central Stamen Spire!
      var isHib = (cArch.key === 'hibiscus_trumpet');
      var maxLY = 0;
      for (var lti = 0; lti < allTips.length; lti++) {
        var ltp = allTips[lti].pos;
        var lSc = allTips.length > 1 ? 0.70 : 1.0;
        var petCnt = isHib ? 5 : 6;
        addFacetedLobe(m, ltp[0], ltp[1] + 0.08 * g, ltp[2], 0.18 * g * cw * lSc, 0.10 * g * ch, 0.18 * g * cw * lSc, 6, 2, pal.foliage, 0.03);
        for (var lp = 0; lp < petCnt; lp++) {
          var lpa = (lp / petCnt) * Math.PI * 2 + 0.25;
          var pPt = addLeafBlade(m, ltp[0], ltp[1] + 0.08 * g, ltp[2], lpa, isHib ? 0.42 : 0.28, (isHib ? 0.68 : 0.78) * g * cw * lSc, (isHib ? 0.34 : 0.20) * g * cw * lSc, lp % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.16);
          cSockets.surfacePts.push(pPt);
          cSockets.rimPts.push([pPt[0], Math.max(0.16 * g, pPt[1] - 0.05 * g), pPt[2]]);
        }
        // Central protruding stamen pistil column
        addStemTube(m, [[ltp[0], ltp[1] + 0.08 * g, ltp[2]], [ltp[0], ltp[1] + (isHib ? 0.56 : 0.42) * g * ch * lSc, ltp[2]]], [0.032 * g, 0.022 * g], 5, pal.accent);
        addFacetedLobe(m, ltp[0], ltp[1] + (isHib ? 0.58 : 0.44) * g * ch * lSc, ltp[2], 0.068 * g, 0.068 * g, 0.068 * g, 5, 2, pal.accentAlt || pal.accent, 0.02);
        if (ltp[1] + 0.58 * g * ch > maxLY) { maxLY = ltp[1] + 0.58 * g * ch; cSockets.topApex = [ltp[0], maxLY, ltp[2]]; }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.22 * g, tSockets.top[2]];
      cSockets.topRadius = 0.36 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.26 * g * cw, conical: false });
    } else if (cArch.key === 'daisy_cluster') {
      // Cheerful Bouquet of 5 Multi-Petal Meadow Daisies on Slender Stalks!
      var dAnc = tSockets.top;
      var dCnt = Math.max(4, Math.round(5 * cMod.density));
      var maxDY = dAnc[1] + 0.5 * g;
      for (var di = 0; di < dCnt; di++) {
        var da = (di / dCnt) * Math.PI * 2 + 0.3;
        var dRad = (di === 0 ? 0.0 : (0.28 + (di % 2) * 0.14)) * g * cw;
        var dH = (di === 0 ? 0.88 : (0.58 + (di % 2) * 0.18)) * g * ch;
        var dTop = [dAnc[0] + Math.cos(da) * dRad, dAnc[1] + dH, dAnc[2] + Math.sin(da) * dRad];
        addStemTube(m, [dAnc, [lerp(dAnc[0], dTop[0], 0.5), dAnc[1] + dH * 0.55, lerp(dAnc[2], dTop[2], 0.5)], dTop], [0.032 * g, 0.026 * g, 0.022 * g], 5, pal.trunk);
        // Golden daisy button center + 8 crisp radiating petals!
        addFacetedLobe(m, dTop[0], dTop[1] + 0.03 * g, dTop[2], 0.11 * g * cw, 0.07 * g * ch, 0.11 * g * cw, 7, 3, pal.accent || '#eab308', 0.03);
        for (var dp = 0; dp < 8; dp++) {
          var dpa = (dp / 8) * Math.PI * 2;
          addLeafBlade(m, dTop[0], dTop[1] + 0.02 * g, dTop[2], dpa, 0.12, 0.30 * g * cw, 0.072 * g * cw, dp % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.06);
        }
        cSockets.surfacePts.push(dTop);
        if (dTop[1] + 0.12 * g > maxDY) { maxDY = dTop[1] + 0.12 * g; cSockets.topApex = [dTop[0], maxDY, dTop[2]]; }
      }
      cSockets.center = [dAnc[0], dAnc[1] + 0.42 * g, dAnc[2]];
      cSockets.topRadius = 0.34 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.24 * g * cw, conical: false });
    } else if (cArch.key === 'orchid_spray') {
      // Cascading Winged Orchid Blossoms hung gracefully along the upper stem!
      var oStems = tSockets.stems.length ? tSockets.stems : [{ pts: [tSockets.top, [tSockets.top[0] + 0.25 * g, tSockets.top[1] + 0.45 * g, tSockets.top[2]], [tSockets.top[0] + 0.45 * g, tSockets.top[1] + 0.65 * g, tSockets.top[2]]] }];
      var oPts = oStems[0].pts;
      var maxOY = tSockets.top[1] + 0.4 * g;
      for (var oi = Math.max(1, oPts.length - 4); oi < oPts.length; oi++) {
        var op = oPts[oi];
        var sideAng = (oi % 2 === 0 ? 0.5 : -0.5) + 0.3;
        // 3 broad orchid wings + central contrasting lip!
        for (var ow = 0; ow < 5; ow++) {
          var owa = sideAng + (ow / 5) * Math.PI * 2;
          addLeafBlade(m, op[0], op[1], op[2], owa, 0.35 + (ow % 2) * 0.25, 0.36 * g * cw, 0.16 * g * cw, ow % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.06);
        }
        addFacetedLobe(m, op[0], op[1] + 0.03 * g, op[2], 0.095 * g * cw, 0.095 * g * ch, 0.095 * g * cw, 6, 2, pal.accent, 0.03);
        cSockets.surfacePts.push(op);
        if (op[1] + 0.28 * g > maxOY) { maxOY = op[1] + 0.28 * g; cSockets.topApex = [op[0], maxOY, op[2]]; }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1], tSockets.top[2]];
      cSockets.topRadius = 0.28 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.22 * g * cw, conical: false });
    } else if (cArch.key === 'lavender_spire') {
      // Multi-tiered Aromatic Lavender Blossom Spires!
      var maxLvY = 0;
      var lvTips = allTips.length > 1 ? allTips : [allTips[0], { pos: [allTips[0].pos[0] + 0.20 * g, allTips[0].pos[1] * 0.85, allTips[0].pos[2] + 0.12 * g] }, { pos: [allTips[0].pos[0] - 0.18 * g, allTips[0].pos[1] * 0.80, allTips[0].pos[2] - 0.14 * g] }];
      for (var lvi = 0; lvi < lvTips.length; lvi++) {
        var lvp = lvTips[lvi].pos;
        if (lvi > 0) addStemTube(m, [[0, 0, 0], [lvp[0] * 0.5, lvp[1] * 0.5, lvp[2] * 0.5], lvp], [0.032 * g, 0.025 * g, 0.020 * g], 5, pal.trunk);
        for (var tierL = 0; tierL < 5; tierL++) {
          var tyL = lvp[1] - 0.12 * g + tierL * 0.16 * g * ch;
          var trL = lerp(0.16, 0.06, tierL / 4) * g * cw;
          addFacetedLobe(m, lvp[0], tyL, lvp[2], trL, 0.11 * g * ch, trL, 6, 3, tierL % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.08);
          if (tierL === 4) {
            cSockets.surfacePts.push([lvp[0], tyL + 0.08 * g, lvp[2]]);
            if (tyL + 0.14 * g > maxLvY) { maxLvY = tyL + 0.14 * g; cSockets.topApex = [lvp[0], maxLvY, lvp[2]]; }
          }
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.25 * g, tSockets.top[2]];
      cSockets.topRadius = 0.22 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.16 * g * cw, conical: false });
    } else if (cArch.key === 'flytrap_jaws') {
      var ftAnc = tSockets.top;
      var traps = Math.max(3, Math.round(4 * cMod.density));
      var maxFY = ftAnc[1];
      for (var fi = 0; fi < traps; fi++) {
        var fa2 = (fi / traps) * Math.PI * 2 + 0.4;
        var stalkH = (0.48 + (fi % 2) * 0.16) * g * ch;
        var stalkR = 0.28 * g * cw;
        var headP = [ftAnc[0] + Math.cos(fa2) * stalkR, ftAnc[1] + stalkH, ftAnc[2] + Math.sin(fa2) * stalkR];
        addStemTube(m, [ftAnc, [lerp(ftAnc[0], headP[0], 0.5), ftAnc[1] + stalkH * 0.55, lerp(ftAnc[2], headP[2], 0.5)], headP], [0.05 * g, 0.042 * g, 0.036 * g], 5, pal.foliage);
        // Upper and lower hinged snap-jaw shells with marginal ivory trigger teeth (ANIMATED CHOMP!)
        var ftUpStart = m.vertices.length;
        addLeafBlade(m, headP[0], headP[1], headP[2], fa2, 0.58, 0.36 * g * cw, 0.15 * g * cw, pal.foliageAlt, -0.05);
        for (var tt = 0; tt < 3; tt++) {
          var tFrac = 0.35 + tt * 0.25;
          var tx = headP[0] + Math.cos(fa2) * 0.32 * g * cw * tFrac;
          var tz = headP[2] + Math.sin(fa2) * 0.32 * g * cw * tFrac;
          addConeTier(m, tx, headP[1] + 0.05 * g, tz, 0.018 * g, 0.065 * g, 4, '#fef3c7', false);
        }
        tagVerts(m, ftUpStart, 'jaw_up', headP, fa2);
        var ftDnStart = m.vertices.length;
        addLeafBlade(m, headP[0], headP[1], headP[2], fa2, -0.06, 0.36 * g * cw, 0.15 * g * cw, pal.accent || '#dc2626', 0.05);
        tagVerts(m, ftDnStart, 'jaw_dn', headP, fa2);
        cSockets.surfacePts.push(headP);
        cSockets.rimPts.push([headP[0], Math.max(0.16 * g, headP[1] - 0.06 * g), headP[2]]);
        if (headP[1] + 0.24 * g > maxFY) {
          maxFY = headP[1] + 0.24 * g;
          cSockets.topApex = [headP[0], headP[1] + 0.22 * g, headP[2]];
        }
      }
      cSockets.center = [ftAnc[0], ftAnc[1] + 0.35 * g, ftAnc[2]];
      cSockets.topRadius = 0.26 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.20 * g * cw, conical: false });
    } else if (cArch.key === 'fern_rosette') {
      var frAnc = tSockets.top;
      addFacetedLobe(m, frAnc[0], frAnc[1] + 0.04 * g, frAnc[2], 0.18 * g * cw, 0.12 * g * ch, 0.18 * g * cw, 6, 3, pal.foliage, 0.05);
      var fCount = Math.max(7, Math.round(10 * cMod.density));
      for (var fr = 0; fr < fCount; fr++) {
        var fra = (fr / fCount) * Math.PI * 2;
        var tierP = (fr % 2 === 0) ? 0.28 : 0.62;
        var fTip = addLeafBlade(m, frAnc[0], frAnc[1] + 0.06 * g, frAnc[2], fra, tierP, (fr % 2 === 0 ? 0.88 : 0.64) * g * cw, 0.16 * g * cw, fr % 2 === 0 ? pal.foliage : pal.foliageAlt, cMod.droop + 0.08);
        cSockets.surfacePts.push(fTip);
        if (fr % 2 === 0) cSockets.rimPts.push([fTip[0], Math.max(0.14 * g, fTip[1] - 0.04 * g), fTip[2]]);
      }
      cSockets.center = [frAnc[0], frAnc[1] + 0.18 * g, frAnc[2]];
      cSockets.topApex = [frAnc[0], frAnc[1] + 0.48 * g * ch, frAnc[2]];
      cSockets.topRadius = 0.32 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.28 * g * cw, conical: false });
    } else if (cArch.key === 'pitcher_traps') {
      // Nepenthes Carnivorous Hanging Pitcher Cups with Overhanging Lids (100% connected via arching tendrils!)
      var ptAnc = tSockets.top;
      var pCount = Math.max(3, Math.round(4 * cMod.density));
      var maxPY = ptAnc[1] + 0.35 * g;
      // Rosette collar of broad green leaves right at trunk top
      for (var pl = 0; pl < pCount + 2; pl++) {
        var pla = (pl / (pCount + 2)) * Math.PI * 2;
        addLeafBlade(m, ptAnc[0], ptAnc[1], ptAnc[2], pla, 0.42, 0.58 * g * cw, 0.16 * g * cw, pal.foliage, 0.12);
      }
      for (var pi2 = 0; pi2 < pCount; pi2++) {
        var pa2 = (pi2 / pCount) * Math.PI * 2 + 0.35;
        var outR = (0.38 + (pi2 % 2) * 0.12) * g * cw;
        var archTop = [ptAnc[0] + Math.cos(pa2) * outR * 0.65, ptAnc[1] + 0.32 * g * ch, ptAnc[2] + Math.sin(pa2) * outR * 0.65];
        var cupTop = [ptAnc[0] + Math.cos(pa2) * outR, Math.max(0.32 * g, ptAnc[1] + 0.08 * g), ptAnc[2] + Math.sin(pa2) * outR];
        var cupBot = [cupTop[0], Math.max(0.08 * g, cupTop[1] - 0.34 * g * ch), cupTop[2]];
        // Arching petiole stem connecting trunk top straight to pitcher cup!
        addStemTube(m, [ptAnc, archTop, cupTop], [0.028 * g, 0.022 * g, 0.020 * g], 5, pal.foliage);
        // Faceted tubular pitcher body + hood lid (ANIMATED PENDULUM SWAY!)
        var pitStart = m.vertices.length;
        addStemTube(m, [
          cupBot,
          [cupTop[0], lerp(cupBot[1], cupTop[1], 0.35), cupTop[2]],
          [cupTop[0], lerp(cupBot[1], cupTop[1], 0.78), cupTop[2]],
          cupTop
        ], [0.055 * g * cw, 0.125 * g * cw, 0.095 * g * cw, 0.118 * g * cw], 7, function (ri) { return ri >= 2 ? pal.foliageAlt : pal.foliage; });
        // Overhanging hood lid right over the pitcher mouth
        addLeafBlade(m, cupTop[0], cupTop[1] + 0.02 * g, cupTop[2], pa2 + Math.PI, 0.48, 0.24 * g * cw, 0.11 * g * cw, pal.foliageAlt, -0.05);
        tagVerts(m, pitStart, 'pitcher', archTop, pa2);
        cSockets.surfacePts.push([cupTop[0], cupTop[1] + 0.06 * g, cupTop[2]]);
        cSockets.rimPts.push([cupBot[0], Math.max(0.14 * g, cupBot[1] + 0.04 * g), cupBot[2]]);
        if (archTop[1] > maxPY) { maxPY = archTop[1]; cSockets.topApex = [ptAnc[0], maxPY, ptAnc[2]]; }
      }
      cSockets.center = [ptAnc[0], ptAnc[1] + 0.16 * g, ptAnc[2]];
      cSockets.topRadius = 0.32 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.26 * g * cw, conical: false });
    } else if (cArch.key === 'sundew_tentacles') {
      // Sticky Crimson-Tipped Sundew Carnivorous Tentacle Crown!
      var sdAnc = tSockets.top;
      addFacetedLobe(m, sdAnc[0], sdAnc[1] + 0.04 * g, sdAnc[2], 0.24 * g * cw, 0.12 * g * ch, 0.24 * g * cw, 7, 3, pal.foliage, 0.06);
      var tenN = Math.max(9, Math.round(12 * cMod.density));
      var maxSY = sdAnc[1] + 0.45 * g;
      for (var st2 = 0; st2 < tenN; st2++) {
        var sa3 = (st2 / tenN) * Math.PI * 2;
        var tier = (st2 % 2 === 0) ? 1.0 : 0.65;
        var lenS = (0.58 + (st2 % 3) * 0.14) * g * ch * tier;
        var spreadS = (0.34 + (st2 % 2) * 0.18) * g * cw;
        var midS = [sdAnc[0] + Math.cos(sa3) * spreadS * 0.55, sdAnc[1] + lenS * 0.62, sdAnc[2] + Math.sin(sa3) * spreadS * 0.55];
        var tipS = [sdAnc[0] + Math.cos(sa3) * spreadS, sdAnc[1] + lenS, sdAnc[2] + Math.sin(sa3) * spreadS];
        var tenStart = m.vertices.length;
        addStemTube(m, [sdAnc, midS, tipS], [0.032 * g, 0.022 * g, 0.014 * g], 5, st2 % 2 === 0 ? pal.foliage : pal.foliageAlt);
        // Glistening crimson sticky mucilage bulb right on every tentacle tip (ANIMATED HUNTING CURL!)
        addFacetedLobe(m, tipS[0], tipS[1], tipS[2], 0.056 * g * cw, 0.056 * g * ch, 0.056 * g * cw, 5, 2, pal.foliageAlt, 0.03);
        tagVerts(m, tenStart, 'tentacle', sdAnc, sa3);
        cSockets.surfacePts.push(tipS);
        if (st2 % 2 === 0) cSockets.rimPts.push(midS);
        if (tipS[1] > maxSY) { maxSY = tipS[1]; cSockets.topApex = [sdAnc[0], maxSY, sdAnc[2]]; }
      }
      cSockets.center = [sdAnc[0], sdAnc[1] + 0.25 * g, sdAnc[2]];
      cSockets.topRadius = 0.30 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.28 * g * cw, conical: false });
    } else if (cArch.key === 'chomper_maw') {
      // Giant Toothed Carnivorous Chomper Plant Head mounted right onto trunk tip(s)!
      var cmTips = allTips;
      var maxCmY = 0;
      for (var cmi = 0; cmi < cmTips.length; cmi++) {
        var cmp = cmTips[cmi].pos;
        var cmSc = cmTips.length > 1 ? 0.68 : 1.0;
        var cr = 0.36 * g * cw * cmSc, ch2 = 0.34 * g * ch * cmSc;
        // Back bulb head glued directly onto trunk top
        addFacetedLobe(m, cmp[0], cmp[1] + ch2 * 0.55, cmp[2], cr * 0.92, ch2 * 0.85, cr * 0.92, 8, 3, pal.foliage, 0.05);
        // Crimson fleshy inner throat
        addFacetedLobe(m, cmp[0] + cr * 0.45, cmp[1] + ch2 * 0.58, cmp[2], cr * 0.56, ch2 * 0.44, cr * 0.58, 7, 3, pal.foliageAlt || '#dc2626', 0.03);
        var jawPivotUp = [cmp[0] + cr * 0.1, cmp[1] + ch2 * 0.72, cmp[2]];
        var jawPivotDn = [cmp[0] + cr * 0.1, cmp[1] + ch2 * 0.44, cmp[2]];
        // Upper hinged gaping jaw dome + upper fangs (ANIMATED SNAP!)
        var cmUpStart = m.vertices.length;
        addLeafBlade(m, cmp[0] + cr * 0.1, cmp[1] + ch2 * 0.85, cmp[2], 0, 0.48, cr * 1.45, cr * 0.72, pal.foliage, -0.04);
        for (var tf = -2; tf <= 2; tf++) {
          var tOffZ = tf * cr * 0.24;
          var tOffX = cmp[0] + cr * (1.05 - Math.abs(tf) * 0.14);
          addConeTier(m, tOffX, cmp[1] + ch2 * 0.92, cmp[2] + tOffZ, 0.030 * g * cmSc, -0.14 * g * cmSc, 4, '#fef3c7', false);
          cSockets.surfacePts.push([tOffX, cmp[1] + ch2 * 1.05, cmp[2] + tOffZ]);
        }
        tagVerts(m, cmUpStart, 'jaw_up', jawPivotUp, cmi * 1.7);
        // Lower hinged gaping jaw lip + lower fangs (ANIMATED SNAP!)
        var cmDnStart = m.vertices.length;
        addLeafBlade(m, cmp[0] + cr * 0.1, cmp[1] + ch2 * 0.34, cmp[2], 0, -0.28, cr * 1.38, cr * 0.68, pal.foliage, 0.04);
        for (var tf2 = -2; tf2 <= 2; tf2++) {
          var tOffZ2 = tf2 * cr * 0.24;
          var tOffX2 = cmp[0] + cr * (1.05 - Math.abs(tf2) * 0.14);
          addConeTier(m, tOffX2, cmp[1] + ch2 * 0.24, cmp[2] + tOffZ2, 0.028 * g * cmSc, 0.13 * g * cmSc, 4, '#fef3c7', false);
        }
        tagVerts(m, cmDnStart, 'jaw_dn', jawPivotDn, cmi * 1.7);
        // Green collar petals around the base of the chomper head
        for (var cp3 = 0; cp3 < 5; cp3++) {
          var cpa = (cp3 / 5) * Math.PI * 2;
          addLeafBlade(m, cmp[0], cmp[1] + 0.04 * g, cmp[2], cpa, -0.22, cr * 1.05, cr * 0.32, shadeHex(pal.foliage, 0.85), 0.10);
          cSockets.rimPts.push([cmp[0] + Math.cos(cpa) * cr * 0.85, Math.max(0.18 * g, cmp[1] + 0.02 * g), cmp[2] + Math.sin(cpa) * cr * 0.85]);
        }
        cSockets.crownTips.push({ pos: [cmp[0], cmp[1] + ch2 * 1.42, cmp[2]], r: cr * 0.65, conical: false });
        if (cmp[1] + ch2 * 1.45 > maxCmY) {
          maxCmY = cmp[1] + ch2 * 1.45;
          cSockets.topApex = [cmp[0], maxCmY, cmp[2]];
          cSockets.topRadius = cr * 0.65;
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.24 * g, tSockets.top[2]];
    } else if (cArch.key === 'kelp_blades') {
      // Undulating 3D Giant Kelp Fronds attached directly along every kelp stalk + swaying in ocean currents!
      var kbStems = tSockets.stems.length ? tSockets.stems : [{ pts: [[0, 0, 0], [0, Math.max(0.8, tSockets.height) * 0.5, 0], [0, Math.max(1.2, tSockets.height), 0]], rads: [0.05 * g, 0.04 * g, 0.03 * g] }];
      var maxKY = 0;
      for (var ksi = 0; ksi < kbStems.length; ksi++) {
        var kPts = kbStems[ksi].pts;
        var kTop = kPts[kPts.length - 1];
        var bladeN = Math.max(5, Math.round(7 * cMod.density));
        for (var kbi = 0; kbi < bladeN; kbi++) {
          var kt = lerp(0.24, 0.98, kbi / Math.max(1, bladeN - 1));
          var segI = Math.min(kPts.length - 1, Math.floor(kt * (kPts.length - 1)));
          var kp = kPts[segI];
          var ka = kbi * 2.15 + ksi * 1.7;
          var kStart = m.vertices.length;
          var blTip = addLeafBlade(m, kp[0], kp[1], kp[2], ka, 0.28 + (kbi % 2) * 0.22, (0.58 + (kbi % 3) * 0.14) * g * cw, 0.13 * g * cw, kbi % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.08);
          tagVerts(m, kStart, 'kelp_wave', kp, ka);
          cSockets.surfacePts.push(blTip);
          if (kbi % 2 === 0) cSockets.rimPts.push(blTip);
        }
        // Buoyant terminal kelp ribbon crown at stalk tip
        var kCrownStart = m.vertices.length;
        addLeafBlade(m, kTop[0], kTop[1], kTop[2], ksi * 1.4, 0.85, 0.62 * g * ch, 0.14 * g * cw, pal.foliageAlt, 0.06);
        addLeafBlade(m, kTop[0], kTop[1], kTop[2], ksi * 1.4 + Math.PI, 0.72, 0.52 * g * ch, 0.12 * g * cw, pal.foliage, 0.08);
        tagVerts(m, kCrownStart, 'kelp_wave', kTop, ksi);
        if (kTop[1] + 0.52 * g * ch > maxKY) {
          maxKY = kTop[1] + 0.52 * g * ch;
          cSockets.topApex = [kTop[0], maxKY, kTop[2]];
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] * 0.72, tSockets.top[2]];
      cSockets.topRadius = 0.34 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.26 * g * cw, conical: false });
    } else if (cArch.key === 'staghorn_branches') {
      // Sculpted 3D Branching Staghorn Coral Antlers radiating cleanly from every reef base socket!
      var shTips = allTips.concat(extraBranchTips);
      var maxShY = 0;
      for (var shi = 0; shi < shTips.length; shi++) {
        var shp = shTips[shi].pos;
        var shR = Math.max(0.052 * g, (shTips[shi].r || 0.075 * g) * 0.95);
        var forkCnt = Math.max(2, Math.round(2.5 * cMod.density));
        for (var sf = 0; sf < forkCnt; sf++) {
          var sfa = (sf / forkCnt) * Math.PI * 2 + shi * 1.1;
          var spr = (0.34 + (sf % 2) * 0.12) * g * cw;
          var riseS = (0.48 + (sf % 2) * 0.18) * g * ch;
          var midS2 = [shp[0] + Math.cos(sfa) * spr * 0.55, shp[1] + riseS * 0.52, shp[2] + Math.sin(sfa) * spr * 0.55];
          var tipS2 = [shp[0] + Math.cos(sfa) * spr, shp[1] + riseS, shp[2] + Math.sin(sfa) * spr];
          addStemTube(m, [shp, midS2, tipS2], [shR, shR * 0.78, shR * 0.58], 6, sf % 2 === 0 ? pal.foliage : pal.foliageAlt);
          addFacetedLobe(m, tipS2[0], tipS2[1], tipS2[2], shR * 0.65, shR * 0.65, shR * 0.65, 6, 3, pal.foliageAlt, 0.04);
          // Secondary forked tine growing right out of mid-antler!
          var subTip = [midS2[0] + Math.cos(sfa + 0.85) * spr * 0.52, midS2[1] + riseS * 0.52, midS2[2] + Math.sin(sfa + 0.85) * spr * 0.52];
          addStemTube(m, [midS2, subTip], [shR * 0.65, shR * 0.44], 5, pal.foliage);
          addFacetedLobe(m, subTip[0], subTip[1], subTip[2], shR * 0.50, shR * 0.50, shR * 0.50, 5, 2, pal.foliageAlt, 0.03);
          cSockets.surfacePts.push(tipS2, subTip);
          cSockets.rimPts.push(midS2);
          if (tipS2[1] > maxShY) { maxShY = tipS2[1]; cSockets.topApex = tipS2.slice(); }
        }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.28 * g, tSockets.top[2]];
      cSockets.topRadius = 0.36 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.24 * g * cw, conical: false });
    } else if (cArch.key === 'sea_anemone_crown') {
      // Lush Radial Animated 3D Sea Anemone Tentacle Crown!
      var anAnc = tSockets.top;
      addFacetedLobe(m, anAnc[0], anAnc[1] + 0.04 * g, anAnc[2], 0.28 * g * cw, 0.14 * g * ch, 0.28 * g * cw, 8, 3, pal.trunk, 0.04);
      var anN = Math.max(12, Math.round(16 * cMod.density));
      var maxAnY = anAnc[1] + 0.45 * g;
      for (var ani = 0; ani < anN; ani++) {
        var ana = (ani / anN) * Math.PI * 2 + (ani % 2) * 0.14;
        var innerRing = (ani % 3 === 0);
        var radA = (innerRing ? 0.18 : 0.44) * g * cw;
        var hA = (innerRing ? 0.72 : 0.54) * g * ch;
        var baseA = [anAnc[0] + Math.cos(ana) * radA * 0.38, anAnc[1] + 0.05 * g, anAnc[2] + Math.sin(ana) * radA * 0.38];
        var midA = [anAnc[0] + Math.cos(ana) * radA * 0.75, anAnc[1] + hA * 0.62, anAnc[2] + Math.sin(ana) * radA * 0.75];
        var tipA = [anAnc[0] + Math.cos(ana) * radA * 1.15, anAnc[1] + hA, anAnc[2] + Math.sin(ana) * radA * 1.15];
        var anStart = m.vertices.length;
        addStemTube(m, [baseA, midA, tipA], [0.052 * g * cw, 0.038 * g * cw, 0.022 * g * cw], 5, ani % 2 === 0 ? pal.foliage : pal.foliageAlt);
        addFacetedLobe(m, tipA[0], tipA[1], tipA[2], 0.042 * g * cw, 0.042 * g * ch, 0.042 * g * cw, 5, 2, pal.accent, 0.02);
        tagVerts(m, anStart, 'anemone_sway', anAnc, ana);
        if (ani % 2 === 0) cSockets.surfacePts.push(tipA);
        if (!innerRing && ani % 3 === 1) cSockets.rimPts.push(midA);
        if (tipA[1] > maxAnY) { maxAnY = tipA[1]; cSockets.topApex = [anAnc[0], maxAnY, anAnc[2]]; }
      }
      cSockets.center = [anAnc[0], anAnc[1] + 0.25 * g, anAnc[2]];
      cSockets.topRadius = 0.38 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.30 * g * cw, conical: false });
    } else if (cArch.key === 'sea_fan_lace') {
      // Sculpted Gorgonian Reef Sea Fan (delicate radiating low-poly lace plane waving gently in current!)
      var sfAnc = tSockets.top;
      var ribN = Math.max(7, Math.round(9 * cMod.density));
      var maxSfY = sfAnc[1] + 0.65 * g;
      for (var sri = 0; sri < ribN; sri++) {
        var frac = (sri / Math.max(1, ribN - 1)) - 0.5; // -0.5 .. +0.5
        var fanAng = frac * Math.PI * 0.82;
        var ribLen = (0.92 - Math.abs(frac) * 0.36) * g * ch;
        var midF = [sfAnc[0] + Math.sin(fanAng) * ribLen * 0.52 * cw, sfAnc[1] + Math.cos(fanAng) * ribLen * 0.55, sfAnc[2] + Math.sin(sri * 1.3) * 0.05 * g];
        var tipF = [sfAnc[0] + Math.sin(fanAng) * ribLen * cw, sfAnc[1] + Math.cos(fanAng) * ribLen, sfAnc[2] + Math.cos(sri * 1.1) * 0.08 * g];
        var sfStart = m.vertices.length;
        addStemTube(m, [sfAnc, midF, tipF], [0.036 * g, 0.025 * g, 0.014 * g], 5, sri % 2 === 0 ? pal.foliage : pal.foliageAlt);
        // Lace web sub-frond petals along each rib
        addLeafBlade(m, midF[0], midF[1], midF[2], fanAng, 0.55, 0.34 * g * cw, 0.13 * g * cw, sri % 2 === 0 ? pal.foliageAlt : pal.foliage, 0.06);
        tagVerts(m, sfStart, 'kelp_wave', sfAnc, fanAng);
        cSockets.surfacePts.push(tipF);
        cSockets.rimPts.push(midF);
        if (tipF[1] > maxSfY) { maxSfY = tipF[1]; cSockets.topApex = tipF.slice(); }
      }
      cSockets.center = [sfAnc[0], sfAnc[1] + 0.42 * g, sfAnc[2]];
      cSockets.topRadius = 0.45 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.30 * g * cw, conical: false });
    } else if (cArch.key === 'brain_coral_dome') {
      // Sculpted Grooved Low-Poly Brain Coral Reef Boulder!
      var bcAnc = tSockets.top;
      var brx = 0.62 * g * cw, bry = 0.46 * g * ch;
      addFacetedLobe(m, bcAnc[0], bcAnc[1] + bry * 0.48, bcAnc[2], brx, bry, brx * 0.96, 10, 5, pal.foliage, 0.09);
      // Sculpted sinuous coral ridge lobes hugging the dome
      var ridgeN = Math.max(5, Math.round(7 * cMod.density));
      for (var bri = 0; bri < ridgeN; bri++) {
        var bra = (bri / ridgeN) * Math.PI * 2;
        var rx2 = bcAnc[0] + Math.cos(bra) * brx * 0.58;
        var ry2 = bcAnc[1] + bry * (0.42 + (bri % 2) * 0.34);
        var rz2 = bcAnc[2] + Math.sin(bra) * brx * 0.58;
        addFacetedLobe(m, rx2, ry2, rz2, brx * 0.32, bry * 0.28, brx * 0.30, 7, 3, bri % 2 === 0 ? pal.foliageAlt : pal.foliage, 0.07);
        cSockets.surfacePts.push([rx2, ry2 + bry * 0.24, rz2]);
        cSockets.rimPts.push([bcAnc[0] + Math.cos(bra) * brx * 0.86, Math.max(0.14 * g, bcAnc[1] + 0.08 * g), bcAnc[2] + Math.sin(bra) * brx * 0.86]);
      }
      cSockets.center = [bcAnc[0], bcAnc[1] + bry * 0.55, bcAnc[2]];
      cSockets.topApex = [bcAnc[0], bcAnc[1] + bry * 1.42, bcAnc[2]];
      cSockets.topRadius = brx * 0.62;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: brx * 0.56, conical: false });
    } else if (cArch.key === 'seagrass_tuft') {
      // Lush Swaying Marine Seagrass Meadow Cluster!
      var sgAnc = tSockets.isBush ? [0, tSockets.top[1] * 0.55, 0] : tSockets.top;
      var sgN = Math.max(10, Math.round(14 * cMod.density));
      var maxSgY = sgAnc[1] + 0.65 * g;
      for (var sgi = 0; sgi < sgN; sgi++) {
        var sga = (sgi / sgN) * Math.PI * 2 + (sgi % 3) * 0.2;
        var sgr = (0.06 + (sgi % 3) * 0.11) * g * cw;
        var sgStart = m.vertices.length;
        var sgLen = (0.85 + (sgi % 4) * 0.22) * g * ch;
        var sgTip = addLeafBlade(m, sgAnc[0] + Math.cos(sga) * sgr, sgAnc[1] + 0.02 * g, sgAnc[2] + Math.sin(sga) * sgr, sga, 1.08 + (sgi % 2) * 0.18, sgLen, 0.062 * g * cw, sgi % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.14);
        tagVerts(m, sgStart, 'kelp_wave', sgAnc, sga);
        if (sgi % 2 === 0) cSockets.surfacePts.push(sgTip);
        if (sgTip[1] > maxSgY) { maxSgY = sgTip[1]; cSockets.topApex = [sgAnc[0], maxSgY, sgAnc[2]]; }
      }
      cSockets.center = [sgAnc[0], sgAnc[1] + 0.36 * g, sgAnc[2]];
      cSockets.topRadius = 0.30 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.22 * g * cw, conical: false });
    } else if (cArch.key === 'tube_plumes') {
      // Feathery Crimson Hydrothermal Tube-Worm Gill Plumes emerging from every chimney tube!
      var maxTbY = 0;
      for (var tbi = 0; tbi < allTips.length; tbi++) {
        var tbp = allTips[tbi].pos;
        var tbR = Math.max(0.065 * g, (allTips[tbi].r || 0.075 * g) * 1.15);
        // Flared chimney collar
        addConeTier(m, tbp[0], tbp[1] - 0.04 * g, tbp[2], tbR * 1.35, 0.10 * g, 7, pal.trunk, true);
        // Animated feathery gill plume crown!
        var tpStart = m.vertices.length;
        addConeTier(m, tbp[0], tbp[1] + 0.02 * g, tbp[2], tbR * 1.65 * cw, 0.44 * g * ch, 8, pal.foliage, true);
        for (var pf = 0; pf < 6; pf++) {
          var pfa = (pf / 6) * Math.PI * 2 + tbi;
          var pTip = addLeafBlade(m, tbp[0], tbp[1] + 0.08 * g, tbp[2], pfa, 0.92, 0.36 * g * ch, 0.085 * g * cw, pf % 2 === 0 ? pal.foliage : pal.foliageAlt, 0.04);
          cSockets.surfacePts.push(pTip);
        }
        tagVerts(m, tpStart, 'anemone_sway', tbp, tbi * 1.5);
        cSockets.rimPts.push([tbp[0], tbp[1], tbp[2]]);
        if (tbp[1] + 0.48 * g * ch > maxTbY) { maxTbY = tbp[1] + 0.48 * g * ch; cSockets.topApex = [tbp[0], maxTbY, tbp[2]]; }
      }
      cSockets.center = [tSockets.top[0], tSockets.top[1] + 0.20 * g, tSockets.top[2]];
      cSockets.topRadius = 0.28 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.22 * g * cw, conical: false });
    } else if (cArch.key === 'abyssal_lanterns') {
      // Glowing Bioluminescent Deep-Sea Crystal Bulbs & Tentacle Fronds!
      var abAnc = tSockets.top;
      var bulbN = Math.max(4, Math.round(5 * cMod.density));
      var maxAbY = abAnc[1] + 0.55 * g;
      // Central glowing beacon pod right on top of spire
      var abMainStart = m.vertices.length;
      addFacetedLobe(m, abAnc[0], abAnc[1] + 0.22 * g * ch, abAnc[2], 0.26 * g * cw, 0.32 * g * ch, 0.26 * g * cw, 7, 4, pal.foliage, 0.04);
      tagVerts(m, abMainStart, 'polyp_pulse', abAnc, 0);
      for (var abi = 0; abi < bulbN; abi++) {
        var aba = (abi / bulbN) * Math.PI * 2 + 0.3;
        var outAb = (0.42 + (abi % 2) * 0.14) * g * cw;
        var archAb = [abAnc[0] + Math.cos(aba) * outAb * 0.65, abAnc[1] + 0.42 * g * ch, abAnc[2] + Math.sin(aba) * outAb * 0.65];
        var bulbP = [abAnc[0] + Math.cos(aba) * outAb, abAnc[1] + (0.28 + (abi % 2) * 0.18) * g * ch, abAnc[2] + Math.sin(aba) * outAb];
        var abStart = m.vertices.length;
        addStemTube(m, [abAnc, archAb, bulbP], [0.026 * g, 0.020 * g, 0.015 * g], 5, pal.foliageAlt);
        addFacetedLobe(m, bulbP[0], bulbP[1], bulbP[2], 0.13 * g * cw, 0.17 * g * ch, 0.13 * g * cw, 6, 3, abi % 2 === 0 ? pal.foliage : pal.accent, 0.03);
        addConeTier(m, bulbP[0], bulbP[1] + 0.12 * g * ch, bulbP[2], 0.075 * g * cw, 0.14 * g * ch, 5, pal.accentAlt || pal.accent, true);
        tagVerts(m, abStart, 'polyp_pulse', abAnc, aba);
        cSockets.surfacePts.push(bulbP);
        cSockets.rimPts.push([bulbP[0], Math.max(0.18 * g, bulbP[1] - 0.12 * g), bulbP[2]]);
        if (bulbP[1] + 0.26 * g * ch > maxAbY) { maxAbY = bulbP[1] + 0.26 * g * ch; cSockets.topApex = [abAnc[0], maxAbY, abAnc[2]]; }
      }
      cSockets.center = [abAnc[0], abAnc[1] + 0.28 * g, abAnc[2]];
      cSockets.topRadius = 0.34 * g * cw;
      cSockets.crownTips.push({ pos: cSockets.topApex, r: 0.26 * g * cw, conical: false });
    }

    // ------------------------------------------------------------------------
    // STAGE 4: BUILD ACCENTS DIRECTLY ONTO CANOPY SOCKETS (ZERO FLOATING!)
    // ------------------------------------------------------------------------
    if (aArch.key !== 'none') {
      var aSz = aMod.size * g;
      var surf = cSockets.surfacePts.length ? cSockets.surfacePts : [cSockets.topApex];
      var rims = cSockets.rimPts.length ? cSockets.rimPts : surf;

      if ((aArch.key === 'pink_berries' || aArch.key === 'blossom_sprinkles') && g >= 0.45) {
        var bMax = clamp(Math.round(surf.length * aMod.count), 4, surf.length);
        var bRad = (aArch.key === 'pink_berries' ? 0.068 : 0.082) * aSz;
        for (var bi2 = 0; bi2 < bMax; bi2++) {
          var bp = surf[bi2 % surf.length];
          addFacetedLobe(m, bp[0], bp[1], bp[2], bRad, bRad * (aArch.key === 'blossom_sprinkles' ? 0.55 : 1.0), bRad, 5, 3, bi2 % 2 === 0 ? pal.accent : pal.accentAlt, 0.04);
        }
      } else if (aArch.key === 'lime_shoots') {
        var lCnt = Math.max(4, Math.round(5 * aMod.count));
        for (var ls = 0; ls < lCnt; ls++) {
          var la = (ls / lCnt) * Math.PI * 2 + 0.3;
          addLeafBlade(m, cSockets.center[0], cSockets.center[1], cSockets.center[2], la, 0.96, 0.42 * aSz, 0.095 * aSz, ls % 2 === 0 ? pal.accent : pal.accentAlt, 0.06);
        }
      } else if (aArch.key === 'marsh_stones') {
        var stR = Math.max(0.32 * g, tSockets.baseR * 1.65);
        addFacetedLobe(m, stR, 0.11 * aSz, stR * 0.55, 0.20 * aSz, 0.15 * aSz, 0.17 * aSz, 6, 3, pal.accent, 0.08);
        addFacetedLobe(m, -stR * 0.9, 0.08 * aSz, -stR * 0.52, 0.15 * aSz, 0.11 * aSz, 0.14 * aSz, 6, 3, pal.accentAlt, 0.08);
      } else if (aArch.key === 'ground_mushrooms') {
        var gmR = Math.max(0.26 * g, tSockets.baseR * 1.45);
        for (var gm = 0; gm < 3; gm++) {
          var gma = (gm / 3) * Math.PI * 2 + 0.6;
          var gx = Math.cos(gma) * gmR, gz = Math.sin(gma) * gmR;
          var gh = (0.16 + (gm % 2) * 0.06) * aSz;
          addStemTube(m, [[gx, 0, gz], [gx, gh, gz]], [0.032 * aSz, 0.025 * aSz], 5, '#e8dcc8');
          addConeTier(m, gx, gh * 0.88, gz, 0.095 * aSz, 0.08 * aSz, 6, gm % 2 === 0 ? pal.accent : pal.accentAlt, true);
        }
      } else if (aArch.key === 'desert_blooms' && g >= 0.45) {
        var dbN = Math.min(surf.length, Math.max(3, Math.round(4 * aMod.count)));
        for (var db = 0; db < dbN; db++) {
          var dp = surf[db];
          addFacetedLobe(m, dp[0], dp[1] + 0.03 * g, dp[2], 0.095 * aSz, 0.075 * aSz, 0.095 * aSz, 6, 3, db % 2 === 0 ? pal.accent : pal.accentAlt, 0.05);
        }
      } else if (aArch.key === 'snow_dust') {
        // FIXED IMAGE-6 BUG: Snow caps sit FLUSH ON each crown apex — conical for pine trees, rounded snow blanket for broadleaf/bush canopies!
        var caps = cSockets.crownTips.length ? cSockets.crownTips : [{ pos: cSockets.topApex, r: cSockets.topRadius, conical: cSockets.isConical }];
        for (var sn = 0; sn < caps.length; sn++) {
          var cap = caps[sn];
          if (cap.conical) {
            addConeTier(m, cap.pos[0], cap.baseY, cap.pos[2], cap.r * 1.03, cap.h * 1.04, 7, pal.accent, true);
          } else {
            addFacetedLobe(m, cap.pos[0], cap.pos[1] - 0.02 * g, cap.pos[2], cap.r * 0.96, Math.max(0.08 * g, cap.r * 0.36), cap.r * 0.94, 7, 3, pal.accent, 0.05);
          }
        }
      } else if (aArch.key === 'hanging_vines' || aArch.key === 'glow_lanterns' || aArch.key === 'fruit_orbs' || aArch.key === 'pinecones') {
        var hN = Math.min(rims.length, Math.max(3, Math.round(5 * aMod.count)));
        for (var hi = 0; hi < hN; hi++) {
          var hp = rims[hi % rims.length];
          if (hp[1] < 0.22 * g) continue;
          if (aArch.key === 'hanging_vines') {
            var vLen = Math.min(hp[1] - 0.06 * g, (0.45 + (hi % 2) * 0.22) * aSz);
            if (vLen > 0.12 * g) {
              addStemTube(m, [[hp[0], hp[1] + 0.03 * g, hp[2]], [hp[0] + 0.03 * g, hp[1] - vLen * 0.5, hp[2]], [hp[0], hp[1] - vLen, hp[2]]], [0.022 * g, 0.018 * g, 0.012 * g], 4, hi % 2 === 0 ? pal.accent : pal.foliageAlt);
            }
          } else if (aArch.key === 'glow_lanterns' || aArch.key === 'fruit_orbs') {
            var drop = Math.min(hp[1] - 0.12 * g, 0.22 * aSz);
            addStemTube(m, [[hp[0], hp[1] + 0.02 * g, hp[2]], [hp[0], hp[1] - drop, hp[2]]], [0.012 * g, 0.010 * g], 4, shadeHex(pal.trunk, 0.85));
            addFacetedLobe(m, hp[0], hp[1] - drop - 0.04 * aSz, hp[2], 0.072 * aSz, 0.082 * aSz, 0.072 * aSz, 6, 3, hi % 2 === 0 ? pal.accent : pal.accentAlt, 0.03);
          } else if (aArch.key === 'pinecones') {
            addFacetedLobe(m, hp[0], hp[1] - 0.05 * aSz, hp[2], 0.052 * aSz, 0.095 * aSz, 0.052 * aSz, 5, 3, shadeHex(pal.trunk, 1.15), 0.06);
          }
        }
      } else if (aArch.key === 'crystal_dew') {
        var cdN = Math.min(surf.length, Math.max(3, Math.round(5 * aMod.count)));
        for (var cd = 0; cd < cdN; cd++) {
          var cp2 = surf[cd];
          addConeTier(m, cp2[0], cp2[1] - 0.02 * g, cp2[2], 0.055 * aSz, 0.22 * aSz, 5, cd % 2 === 0 ? pal.accent : pal.accentAlt, true);
        }
      } else if (aArch.key === 'sticky_dew_drops') {
        var sdN = Math.min(surf.length, Math.max(5, Math.round(8 * aMod.count)));
        for (var sdI = 0; sdI < sdN; sdI++) {
          var sp3 = surf[sdI % surf.length];
          addFacetedLobe(m, sp3[0], sp3[1] + 0.03 * g, sp3[2], 0.062 * aSz, 0.068 * aSz, 0.062 * aSz, 5, 2, sdI % 2 === 0 ? pal.accent : pal.accentAlt, 0.02);
        }
      } else if (aArch.key === 'fang_spines') {
        var fsN = Math.min(surf.length, Math.max(4, Math.round(6 * aMod.count)));
        for (var fsI = 0; fsI < fsN; fsI++) {
          var fp3 = surf[fsI % surf.length];
          addConeTier(m, fp3[0], fp3[1] - 0.01 * g, fp3[2], 0.038 * aSz, 0.18 * aSz, 4, '#fef3c7', true);
        }
      } else if (aArch.key === 'lure_nectar_pods') {
        var lnN = Math.min(rims.length, Math.max(3, Math.round(5 * aMod.count)));
        for (var lnI = 0; lnI < lnN; lnI++) {
          var lp3 = rims[lnI % rims.length];
          if (lp3[1] < 0.16 * g) continue;
          var dropL = Math.min(lp3[1] - 0.10 * g, 0.18 * aSz);
          addStemTube(m, [[lp3[0], lp3[1] + 0.02 * g, lp3[2]], [lp3[0], lp3[1] - dropL, lp3[2]]], [0.012 * g, 0.010 * g], 4, pal.trunk);
          addFacetedLobe(m, lp3[0], lp3[1] - dropL - 0.03 * aSz, lp3[2], 0.066 * aSz, 0.088 * aSz, 0.066 * aSz, 6, 3, lnI % 2 === 0 ? pal.accent : pal.accentAlt, 0.03);
        }
      } else if (aArch.key === 'glow_polyps') {
        var gpN = Math.min(surf.length, Math.max(5, Math.round(8 * aMod.count)));
        for (var gpI = 0; gpI < gpN; gpI++) {
          var gpp = surf[gpI % surf.length];
          addFacetedLobe(m, gpp[0], gpp[1] + 0.02 * g, gpp[2], 0.058 * aSz, 0.062 * aSz, 0.058 * aSz, 5, 2, gpI % 2 === 0 ? pal.accent : pal.accentAlt, 0.02);
        }
      } else if (aArch.key === 'sea_pearls') {
        var spN = Math.min(surf.length, Math.max(3, Math.round(5 * aMod.count)));
        for (var spI2 = 0; spI2 < spN; spI2++) {
          var spp = surf[spI2 % surf.length];
          addFacetedLobe(m, spp[0], spp[1] + 0.02 * g, spp[2], 0.072 * aSz, 0.072 * aSz, 0.072 * aSz, 7, 3, spI2 % 2 === 0 ? '#f8fafc' : '#e0f2fe', 0.01);
        }
      } else if (aArch.key === 'bubble_spores') {
        var bsN = Math.min(surf.length, Math.max(4, Math.round(7 * aMod.count)));
        for (var bsI = 0; bsI < bsN; bsI++) {
          var bsp = surf[bsI % surf.length];
          addFacetedLobe(m, bsp[0], bsp[1] + 0.04 * g, bsp[2], 0.052 * aSz, 0.055 * aSz, 0.052 * aSz, 6, 2, bsI % 2 === 0 ? '#bae6fd' : '#67e8f9', 0.01);
        }
      } else if (aArch.key === 'starfish_gems') {
        var sfR2 = Math.max(0.28 * g, tSockets.baseR * 1.38);
        for (var sfg = 0; sfg < 3; sfg++) {
          var sfga = (sfg / 3) * Math.PI * 2 + 0.4;
          var sfx = Math.cos(sfga) * sfR2, sfz = Math.sin(sfga) * sfR2;
          addFacetedLobe(m, sfx, 0.05 * aSz, sfz, 0.11 * aSz, 0.055 * aSz, 0.11 * aSz, 5, 2, sfg % 2 === 0 ? pal.accent : pal.accentAlt, 0.14);
        }
      } else if (aArch.key === 'pollen_stamen') {
        var psN = Math.max(4, Math.round(6 * aMod.count));
        for (var psi = 0; psi < psN; psi++) {
          var psa = (psi / psN) * Math.PI * 2;
          var psTip = [cSockets.center[0] + Math.cos(psa) * 0.14 * aSz, cSockets.center[1] + 0.26 * aSz, cSockets.center[2] + Math.sin(psa) * 0.14 * aSz];
          addStemTube(m, [cSockets.center, psTip], [0.012 * aSz, 0.010 * aSz], 4, shadeHex(pal.accent, 0.9));
          addFacetedLobe(m, psTip[0], psTip[1], psTip[2], 0.044 * aSz, 0.044 * aSz, 0.044 * aSz, 5, 2, psi % 2 === 0 ? pal.accent : '#fef08a', 0.02);
        }
      } else if (aArch.key === 'floating_petals') {
        var fpN = Math.min(surf.length, Math.max(4, Math.round(6 * aMod.count)));
        for (var fpi = 0; fpi < fpN; fpi++) {
          var fpp = surf[fpi % surf.length];
          addFacetedLobe(m, fpp[0], fpp[1] + 0.02 * g, fpp[2], 0.064 * aSz, 0.036 * aSz, 0.064 * aSz, 5, 2, fpi % 2 === 0 ? pal.accent : pal.accentAlt, 0.03);
        }
      }
    }

    // ------------------------------------------------------------------------
    // STAGE 5: APPLY 3D CLAY SCULPTING DEFORMATION (KEEP ROOTS PINNED AT Y=0!)
    // ------------------------------------------------------------------------
    var totalTwist = (sc.twist || 0) + (tMod.twist || 0) * 0.45;
    var bx = sc.bendX || 0, bz = sc.bendZ || 0, clmp = sc.clump || 0;
    if (Math.abs(totalTwist) > 0.001 || Math.abs(bx) > 0.001 || Math.abs(bz) > 0.001 || Math.abs(clmp) > 0.001) {
      for (var vi = 0; vi < m.vertices.length; vi++) {
        var v = m.vertices[vi];
        var y = v[1];
        if (y <= 0.015) continue; // roots stay firmly planted on the ground!
        var x = v[0], z = v[2];
        if (Math.abs(totalTwist) > 0.001) {
          var twA = y * totalTwist * 0.55;
          var ct = Math.cos(twA), st2 = Math.sin(twA);
          var nx = x * ct - z * st2;
          var nz = x * st2 + z * ct;
          x = nx; z = nz;
        }
        var bendF = y * y * 0.24;
        x += bx * bendF;
        z += bz * bendF;
        if (Math.abs(clmp) > 0.001) {
          var wave = 1 + Math.sin(y * 3.8 + x * 2.5) * clmp * 0.22;
          x *= wave; z *= wave;
        }
        v[0] = x; v[1] = Math.max(0, y); v[2] = z;
      }
    }

    // Guarantee ground contact (if any plant hovered slightly above y=0, drop cleanly to y=0!)
    var minY = Infinity;
    for (var mi2 = 0; mi2 < m.vertices.length; mi2++) {
      if (m.vertices[mi2][1] < minY) minY = m.vertices[mi2][1];
    }
    if (minY > 0.005 && minY < 10) {
      for (var mi3 = 0; mi3 < m.vertices.length; mi3++) m.vertices[mi3][1] -= minY;
    }

    var isCarn = (cArch.key === 'flytrap_jaws' || cArch.key === 'chomper_maw' || cArch.key === 'sundew_tentacles' || cArch.key === 'pitcher_traps');
    var isSeaPlant = !!(cfg.isSea || tArch.isSea || cArch.isSea || bArch.isSea || aArch.isSea);
    return {
      name: cfg.name,
      config: cfg,
      parts: { trunk: pTrunk, canopy: pCanopy, branch: pBranch, accent: pAccent },
      palette: pal,
      isSea: isSeaPlant,
      isCarnivorous: isCarn,
      isAnimatedPlant: isCarn || isSeaPlant || (cArch.key === 'willow_curtain' || cArch.key === 'marsh_reeds' || cArch.key === 'jungle_fronds' || cArch.key === 'sunflower_disc'),
      mesh: m
    };
  }

  // ==========================================================================
  // 3D FACETED PLANT RENDERER (WITH LIVE CARNIVOROUS CHOMP/CURL/SWAY) + SPRITE CACHE
  // ==========================================================================
  function renderPlant3DToCanvas(ctx, model, opts) {
    if (!ctx || !model || !model.mesh) return;
    var o = opts || {};
    var cx = o.cx !== undefined ? o.cx : 64;
    var cy = o.cy !== undefined ? o.cy : 112;
    var scale = o.scale !== undefined ? o.scale : 38;
    var yaw = o.yaw !== undefined ? o.yaw : 0.45;
    var pitch = o.pitch !== undefined ? o.pitch : 0.24;
    var phase = o.phase !== undefined ? o.phase : 0;

    var verts = model.mesh.vertices;
    var vAnim = model.mesh.vAnim;
    var faces = model.mesh.faces;
    var cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);

    // Auto-fit huge/tall plants gently if fitHeight is requested
    var autoScale = scale;
    if (o.autoFitHeight) {
      var maxY = 1.6, maxR = 0.8;
      for (var k = 0; k < verts.length; k++) {
        if (verts[k][1] > maxY) maxY = verts[k][1];
        var rr = Math.sqrt(verts[k][0] * verts[k][0] + verts[k][2] * verts[k][2]);
        if (rr > maxR) maxR = rr;
      }
      var fitH = o.autoFitHeight / (maxY + 0.35);
      var fitW = (o.autoFitWidth || o.autoFitHeight) / (maxR * 2.3 + 0.3);
      autoScale = Math.min(scale, fitH, fitW);
    }

    var doAnim = (Math.abs(phase) > 0.0001);
    var tv = new Array(verts.length);
    for (var i = 0; i < verts.length; i++) {
      var v = verts[i];
      var vx = v[0], vy = v[1], vz = v[2];
      if (doAnim && vy > 0.015) {
        var an = vAnim && vAnim[i];
        if (an) {
          var dx = vx - an.px, dy = vy - an.py, dz = vz - an.pz;
          if (an.type === 'jaw_up' || an.type === 'jaw_dn') {
            // Rhythmic predatory CHOMP & SNAP animation!
            var cw0 = Math.sin(phase * 2.2 + an.ang * 0.8);
            var snap = cw0 > 0.25 ? Math.pow((cw0 - 0.25) / 0.75, 2.0) : 0;
            var hingeA = (an.type === 'jaw_up' ? 1 : -1) * (0.24 - snap * 0.68);
            var ca = Math.cos(an.ang), sa = Math.sin(an.ang);
            // Project onto jaw forward axis (ca, sa) and hinge-vertical axis (y)
            var fwd = dx * ca + dz * sa;
            var lat = -dx * sa + dz * ca;
            var chA = Math.cos(hingeA), shA = Math.sin(hingeA);
            var nFwd = fwd * chA - dy * shA;
            var nDy  = fwd * shA + dy * chA;
            vx = an.px + nFwd * ca - lat * sa + ca * snap * 0.05;
            vy = Math.max(0.02, an.py + nDy);
            vz = an.pz + nFwd * sa + lat * ca + sa * snap * 0.05;
          } else if (an.type === 'tentacle') {
            // Sticky sundew tentacles curling inward & waving like hunting fingers!
            var curl = 1.0 - (0.26 * (0.5 + 0.5 * Math.sin(phase * 2.0 + an.ang * 2.0)));
            var lift = Math.cos(phase * 2.0 + an.ang * 2.0) * 0.07 * dy;
            vx = an.px + dx * curl;
            vy = Math.max(0.02, an.py + dy + lift);
            vz = an.pz + dz * curl;
          } else if (an.type === 'pitcher') {
            // Hanging pitcher traps swinging gently like pendulums!
            var swA = Math.sin(phase * 1.7 + an.ang) * 0.16;
            var csw = Math.cos(swA), ssw = Math.sin(swA);
            vx = an.px + dx * csw - dy * ssw;
            vy = Math.max(0.02, an.py + dx * ssw + dy * csw);
          } else if (an.type === 'kelp_wave') {
            // Graceful underwater ocean-current undulation traveling up kelp ribbons & sea fans!
            var kw = Math.sin(phase * 1.9 + vy * 2.4 + an.ang) * 0.14 * clamp(vy, 0.15, 2.2);
            var kwZ = Math.cos(phase * 1.45 + vy * 1.8 + an.ang) * 0.08 * clamp(vy, 0.15, 2.2);
            vx += kw;
            vz += kwZ;
          } else if (an.type === 'anemone_sway') {
            // Hypnotic underwater anemone tentacle & tube-worm plume curling wave!
            var aw = 1.0 + Math.sin(phase * 2.1 + an.ang * 2.0) * 0.16;
            var aLift = Math.cos(phase * 2.1 + an.ang * 2.0) * 0.08 * Math.max(0.1, dy);
            vx = an.px + dx * aw + Math.sin(phase * 1.4 + dy * 3.0) * 0.04;
            vy = Math.max(0.02, an.py + dy + aLift);
            vz = an.pz + dz * aw;
          } else if (an.type === 'polyp_pulse') {
            // Living bioluminescent deep-sea bulb breathing pulse + gentle buoyant bob!
            var pp = 1.0 + Math.sin(phase * 2.4 + an.ang) * 0.09;
            vx = an.px + dx * pp;
            vy = Math.max(0.02, an.py + dy * pp + Math.sin(phase * 1.6 + an.ang) * 0.03);
            vz = an.pz + dz * pp;
          }
        } else {
          // Gentle natural breeze sway (roots pinned firmly at y=0!)
          var swayAmt = Math.sin(phase * 1.15) * 0.028 * vy * vy;
          vx += swayAmt;
          vz += Math.cos(phase * 0.85) * 0.014 * vy * vy;
        }
      }
      var x1 = vx * cyaw - vz * syaw;
      var z1 = vx * syaw + vz * cyaw;
      var y2 = vy * cp - z1 * sp;
      var z2 = vy * sp + z1 * cp;
      tv[i] = [x1, y2, z2];
    }

    if (o.groundShadow !== false) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, autoScale * 0.62, autoScale * 0.23, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    var tris = [];
    for (var fi = 0; fi < faces.length; fi++) {
      var f = faces[fi];
      var a = tv[f.a], b = tv[f.b], c = tv[f.c];
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      var dot = clamp(nx * 0.42 + ny * 0.76 + nz * 0.48, -1, 1);
      var lit = 0.66 + (dot * 0.5 + 0.5) * 0.44;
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
      ctx.beginPath();
      ctx.moveTo(t.ax, t.ay);
      ctx.lineTo(t.bx, t.by);
      ctx.lineTo(t.cx, t.cy);
      ctx.closePath();
      ctx.fill();
    }
  }

  var spriteCache = Object.create(null);
  function getCachedPlantSprite(presetOrCfg, growthVal, yawBucket, animBin) {
    var cfg = (typeof presetOrCfg === 'string') ? (PLANT_PRESETS[presetOrCfg] || PLANT_PRESETS.berry_bush) : (presetOrCfg || PLANT_PRESETS.berry_bush);
    var gIdx = clamp(Math.round(clamp(growthVal !== undefined ? growthVal : 1.0, 0.25, 1.0) * 3), 0, 3);
    var gNum = [0.34, 0.58, 0.82, 1.02][gIdx];
    var yB = (yawBucket || 0) & 3;
    var cKey = cfg.canopy || '';
    var isAnimC = (
      cKey === 'flytrap_jaws' || cKey === 'chomper_maw' || cKey === 'sundew_tentacles' || cKey === 'pitcher_traps' ||
      cKey === 'kelp_blades' || cKey === 'sea_anemone_crown' || cKey === 'sea_fan_lace' || cKey === 'seagrass_tuft' ||
      cKey === 'tube_plumes' || cKey === 'abyssal_lanterns'
    );
    var aB = isAnimC ? ((animBin || 0) & 3) : 0;
    var sc = cfg.sculpt || {};
    var key = (cfg.id || 'custom') + '|' + (cfg.trunkId || cfg.trunk) + '|' + (cfg.canopyId || cfg.canopy) + '|' + (cfg.branchId || cfg.branch || '') + '|' + (cfg.accentId || cfg.accent) + '|' + (cfg.palette && cfg.palette.foliage) + '|' + (sc.twist || 0) + '|' + (sc.bendX || 0) + '|' + gIdx + '|' + yB + '|' + aB;
    if (spriteCache[key]) return spriteCache[key];
    var cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    var model = buildPlantModel(Object.assign({}, cfg, { growth: gNum }));
    var animPhases = [0.0, 0.85, 1.85, 2.75];
    renderPlant3DToCanvas(cv.getContext('2d'), model, {
      cx: 64, cy: 112, scale: 36, autoFitHeight: 98, autoFitWidth: 110, yaw: 0.35 + yB * 0.82, pitch: 0.24, phase: isAnimC ? animPhases[aB] : 0, groundShadow: true
    });
    spriteCache[key] = cv;
    return cv;
  }

  function getPlantPresetForBiome(biomeName, seed) {
    var b = String(biomeName || '').toLowerCase();
    var s = Math.abs(seed | 0);
    if (/desert|arid|dune|badland|sand/.test(b)) return PLANT_PRESETS.desert_cactus;
    if (/swamp|marsh|wetland|bog|mangrove|lagoon|shallow/.test(b)) {
      var swArr = [PLANT_PRESETS.cup_lotus, PLANT_PRESETS.marsh_reed, PLANT_PRESETS.weeping_willow, PLANT_PRESETS.venus_flytrap, PLANT_PRESETS.sundew_trap];
      return swArr[s % swArr.length];
    }
    if (/jungle|rainforest|tropical/.test(b)) {
      var jArr = [PLANT_PRESETS.berry_bush, PLANT_PRESETS.cup_lotus, PLANT_PRESETS.jungle_canopy, PLANT_PRESETS.glow_mushroom, PLANT_PRESETS.pitcher_plant, PLANT_PRESETS.chomper_plant];
      return jArr[s % jArr.length];
    }
    if (/tundra|snow|ice|alpine|mountain|peak|taiga|boreal/.test(b)) return PLANT_PRESETS.alpine_pine;
    if (/savanna/.test(b)) return (s % 2 === 0) ? PLANT_PRESETS.giant_baobab : PLANT_PRESETS.jungle_canopy;
    if (/grass|plain|meadow|forest|temperate/.test(b)) {
      var tArr = [PLANT_PRESETS.berry_bush, PLANT_PRESETS.silver_birch, PLANT_PRESETS.sakura_tree, PLANT_PRESETS.sunflower_giant];
      return tArr[s % tArr.length];
    }
    return PLANT_PRESETS.berry_bush;
  }

  // ==========================================================================
  // 3D MODULAR SEED ENGINE (SEED -> SURPRISE PLANT & PLANT -> SEED!)
  // ==========================================================================
  var SEED_SHELLS = [
    { key: 'acorn_nut',       name: 'Forest Acorn Nut',       icon: '🌰', habitat: 'land',   hint: 'Often sprouts into broadleaf trees, bushes & oaks' },
    { key: 'winged_samara',   name: 'Winged Samara Seed',     icon: '🍁', habitat: 'land',   hint: 'Glides on wind; grows graceful birches, sakura & willows' },
    { key: 'spiky_bur',       name: 'Desert Spiky Bur',       icon: '🌵', habitat: 'land',   hint: 'Tough barbed husk; hides cacti & hardy desert flora' },
    { key: 'tropical_pod',    name: 'Tropical Coconut Pod',   icon: '🥥', habitat: 'land',   hint: 'Heavy jungle pod; blooms into lush canopies & lotuses' },
    { key: 'floating_seabean',name: 'Ocean Drift Sea-Bean',   icon: '🌊', habitat: 'ocean',  hint: 'Buoyant marine seed; grows 3D corals, kelp & anemones' },
    { key: 'biolume_spore',   name: 'Biolume Crystal Spore',  icon: '✨', habitat: 'any',    hint: 'Glowing deep-forest or abyssal bioluminescent flora' },
    { key: 'fang_pod',        name: 'Carnivorous Fang Pod',   icon: '🦷', habitat: 'land',   hint: 'Predatory seed husk; hatches animated trap plants!' },
    { key: 'mystery_geode',   name: 'Wild Mystery Geode',     icon: '🔮', habitat: 'any',    hint: 'Pure surprise — can grow ANY of 1,989 land or sea parts!' }
  ];

  function buildSeedModel(seedCfg) {
    var sc = Object.assign({
      shell: 'acorn_nut',
      coatColor: '#8c5327',
      accentColor: '#4ade80',
      size: 1.0,
      seedNum: 101
    }, seedCfg || {});
    var m = createMesh(sc.name || 'Mystery Seed');
    var s = clamp(sc.size || 1.0, 0.55, 1.65);
    var cMain = sc.coatColor || '#8c5327';
    var cDark = shadeHex(cMain, 0.72);
    var cAcc  = sc.accentColor || '#4ade80';

    if (sc.shell === 'acorn_nut') {
      // Plump faceted nut body + textured woven cap + little stem nub
      addFacetedLobe(m, 0, 0.42 * s, 0, 0.36 * s, 0.44 * s, 0.36 * s, 8, 5, cMain, 0.04);
      addFacetedLobe(m, 0, 0.72 * s, 0, 0.41 * s, 0.22 * s, 0.41 * s, 8, 3, cDark, 0.08);
      addStemTube(m, [[0, 0.88 * s, 0], [0.06 * s, 1.12 * s, 0]], [0.055 * s, 0.032 * s], 5, cDark);
      addFacetedLobe(m, 0, 0.52 * s, 0.34 * s, 0.07 * s, 0.14 * s, 0.05 * s, 5, 2, cAcc, 0.02);
    } else if (sc.shell === 'winged_samara') {
      // Teardrop seed nutlet + sweeping aerodynamic helicopter wing!
      addFacetedLobe(m, -0.22 * s, 0.34 * s, 0, 0.24 * s, 0.22 * s, 0.19 * s, 7, 4, cMain, 0.04);
      addLeafBlade(m, -0.08 * s, 0.36 * s, 0, 0.05, 0.42, 1.15 * s, 0.28 * s, cAcc, -0.04);
      addLeafBlade(m, -0.10 * s, 0.34 * s, 0, 0.35, 0.25, 0.85 * s, 0.18 * s, shadeHex(cMain, 1.15), -0.02);
    } else if (sc.shell === 'spiky_bur') {
      // Spherical dryland husk covered in crisp faceted radial bur spines!
      addFacetedLobe(m, 0, 0.48 * s, 0, 0.40 * s, 0.40 * s, 0.40 * s, 8, 4, cMain, 0.06);
      for (var bi = 0; bi < 10; bi++) {
        var ba = (bi / 10) * Math.PI * 2;
        var by = (bi % 2 === 0 ? 0.52 : 0.36) * s;
        addLeafBlade(m, Math.cos(ba) * 0.32 * s, by, Math.sin(ba) * 0.32 * s, ba, (bi % 2 === 0 ? 0.45 : -0.15), 0.38 * s, 0.065 * s, bi % 2 === 0 ? cAcc : cDark, 0.0);
      }
      addConeTier(m, 0, 0.80 * s, 0, 0.10 * s, 0.30 * s, 5, cAcc, true);
    } else if (sc.shell === 'tropical_pod') {
      // Heavy ribbed oval rainforest coconut seed pod with leaf tuft crown!
      addFacetedLobe(m, 0, 0.50 * s, 0, 0.44 * s, 0.52 * s, 0.38 * s, 9, 5, cMain, 0.07);
      for (var ri = 0; ri < 4; ri++) {
        var ra = (ri / 4) * Math.PI * 2;
        addLeafBlade(m, 0, 0.92 * s, 0, ra, 0.65, 0.34 * s, 0.10 * s, cAcc, 0.10);
      }
    } else if (sc.shell === 'floating_seabean') {
      // Smooth buoyant heart-oval ocean drift seed with glowing reef bands & floating coral buds!
      addFacetedLobe(m, 0, 0.44 * s, 0, 0.46 * s, 0.34 * s, 0.36 * s, 9, 5, cMain, 0.04);
      addFacetedLobe(m, 0, 0.46 * s, 0, 0.48 * s, 0.11 * s, 0.39 * s, 9, 3, cAcc, 0.03);
      for (var sb = 0; sb < 5; sb++) {
        var sba = (sb / 5) * Math.PI * 2;
        addFacetedLobe(m, Math.cos(sba) * 0.34 * s, 0.66 * s, Math.sin(sba) * 0.28 * s, 0.075 * s, 0.075 * s, 0.075 * s, 5, 2, sb % 2 === 0 ? '#67e8f9' : cAcc, 0.02);
      }
    } else if (sc.shell === 'biolume_spore') {
      // Faceted crystalline bioluminescent spore capsule with radiant floating halo fins!
      addConeTier(m, 0, 0.44 * s, 0, 0.34 * s, 0.62 * s, 6, cAcc, true);
      addConeTier(m, 0, 0.44 * s, 0, 0.34 * s, -0.40 * s, 6, cMain, true);
      for (var sp = 0; sp < 4; sp++) {
        var spa = (sp / 4) * Math.PI * 2 + 0.4;
        addConeTier(m, Math.cos(spa) * 0.28 * s, 0.34 * s, Math.sin(spa) * 0.28 * s, 0.11 * s, 0.38 * s, 5, shadeHex(cAcc, 1.18), true);
      }
    } else if (sc.shell === 'fang_pod') {
      // Menacing veined carnivorous seed pod with jagged ivory teeth ridge!
      addFacetedLobe(m, 0, 0.46 * s, 0, 0.42 * s, 0.44 * s, 0.36 * s, 8, 4, cMain, 0.07);
      addFacetedLobe(m, 0, 0.48 * s, 0.12 * s, 0.32 * s, 0.18 * s, 0.32 * s, 7, 3, cAcc, 0.04);
      for (var tf = -2; tf <= 2; tf++) {
        addConeTier(m, tf * 0.12 * s, 0.68 * s, 0.24 * s, 0.042 * s, 0.18 * s, 4, '#fef3c7', true);
      }
    } else {
      // Mystery Geode Seed — swirling multi-facet crystalline wonder pod!
      addFacetedLobe(m, 0, 0.48 * s, 0, 0.42 * s, 0.46 * s, 0.42 * s, 7, 4, cMain, 0.12);
      for (var gi = 0; gi < 6; gi++) {
        var ga = (gi / 6) * Math.PI * 2;
        addConeTier(m, Math.cos(ga) * 0.24 * s, 0.44 * s, Math.sin(ga) * 0.24 * s, 0.12 * s, 0.44 * s, 5, gi % 2 === 0 ? cAcc : shadeHex(cAcc, 0.8), true);
      }
      addConeTier(m, 0, 0.84 * s, 0, 0.15 * s, 0.36 * s, 5, '#fef08a', true);
    }

    return { name: sc.name || 'Mystery Seed', config: sc, mesh: m };
  }

  function germinateSeedToPlant(seedCfg) {
    var sc = Object.assign({
      shell: 'acorn_nut',
      coatColor: '#8c5327',
      accentColor: '#4ade80',
      size: 1.0,
      habitat: 'auto',
      seedNum: 101
    }, seedCfg || {});

    // Reverse-mode exact seed! Always blooms cleanly into its encoded plant!
    if (sc.encodedPlant) {
      var ep = Object.assign({}, sc.encodedPlant);
      return {
        plantConfig: ep,
        surpriseTitle: ep.name || 'Extracted Plant',
        rarity: 'Exact Clone',
        isSea: !!ep.isSea,
        seedCode: sc.seedCode || ('SEED-' + (hashSeed(ep.name || 'clone') >>> 0).toString(36).toUpperCase().slice(0, 6))
      };
    }

    // 100% DETERMINISTIC SEED SIGNATURE: The exact same seed traits ALWAYS produce the exact same code & plant!
    var normCoat = String(sc.coatColor || '#8c5327').toLowerCase();
    var normAcc  = String(sc.accentColor || '#4ade80').toLowerCase();
    var normSz   = Math.round(clamp(sc.size || 1.0, 0.55, 1.65) * 20);
    var normHab  = String(sc.habitat || 'auto').toLowerCase();
    var seedIdentity = sc.shell + '|' + normCoat + '|' + normAcc + '|' + normSz + '|' + normHab;
    var h = hashSeed(seedIdentity);
    var rng = makeRng(h);
    var cat = PlantCatalog;

    var isSea = (sc.habitat === 'ocean') || (sc.shell === 'floating_seabean') || (sc.habitat === 'auto' && sc.shell === 'biolume_spore' && rng() < 0.5) || (sc.habitat === 'auto' && sc.shell === 'mystery_geode' && rng() < 0.38);
    var pickFromArchs = function (slot, allowedKeys) {
      var list = cat.byCat[slot].filter(function (p) { return allowedKeys.indexOf(p.arch) >= 0; });
      if (!list.length) list = cat.byCat[slot];
      return list[Math.floor(rng() * list.length)];
    };

    var pT, pC, pB, pA;
    if (isSea) {
      pT = pickFromArchs('trunk', ['kelp_stalks', 'staghorn_base', 'brain_mound', 'tube_cluster', 'sea_anemone_foot', 'abyss_crystal_root']);
      pC = pickFromArchs('canopy', ['kelp_blades', 'staghorn_branches', 'sea_anemone_crown', 'sea_fan_lace', 'brain_coral_dome', 'seagrass_tuft', 'tube_plumes', 'abyssal_lanterns']);
      pB = pickFromArchs('branch', ['none', 'kelp_bladders', 'coral_offshoots', 'barnacle_plates', 'sea_whips']);
      pA = pickFromArchs('accent', ['glow_polyps', 'sea_pearls', 'bubble_spores', 'starfish_gems']);
    } else if (sc.shell === 'fang_pod') {
      pT = pickFromArchs('trunk', ['pitcher_stalk', 'sundew_mound', 'corpse_bulb', 'none_bush', 'bonsai_twist']);
      pC = pickFromArchs('canopy', ['flytrap_jaws', 'pitcher_traps', 'sundew_tentacles', 'chomper_maw']);
      pB = pickFromArchs('branch', ['pitcher_tendrils', 'sundew_arms', 'fang_vines', 'basal_ferns']);
      pA = pickFromArchs('accent', ['sticky_dew_drops', 'fang_spines', 'lure_nectar_pods', 'glow_lanterns']);
    } else if (sc.shell === 'spiky_bur') {
      pT = pickFromArchs('trunk', ['desert_cactus', 'baobab_bottle', 'oak_gnarled']);
      pC = pickFromArchs('canopy', ['cactus_arms', 'acacia_flat', 'baobab_crown', 'sunflower_disc']);
      pB = pickFromArchs('branch', ['cactus_pups', 'thorny_boughs', 'none']);
      pA = pickFromArchs('accent', ['desert_blooms', 'crystal_dew', 'marsh_stones']);
    } else if (sc.shell === 'winged_samara') {
      pT = pickFromArchs('trunk', ['birch_cluster', 'bonsai_twist', 'willow_weep', 'pine_taper', 'bamboo_grove']);
      pC = pickFromArchs('canopy', ['sakura_clouds', 'willow_curtain', 'birch_meadow', 'pine_tiers', 'fern_rosette']);
      pB = pickFromArchs('branch', ['forked_limbs', 'willow_shoots', 'spiral_twigs', 'basal_ferns', 'bamboo_leaves']);
      pA = pickFromArchs('accent', ['blossom_sprinkles', 'snow_dust', 'hanging_vines', 'pinecones']);
    } else if (sc.shell === 'tropical_pod') {
      pT = pickFromArchs('trunk', ['jungle_buttress', 'palm_curved', 'mangrove_stilt', 'redwood_pillar', 'none_bush']);
      pC = pickFromArchs('canopy', ['jungle_fronds', 'cup_lotus', 'marsh_reeds', 'sunflower_disc', 'berry_lobes']);
      pB = pickFromArchs('branch', ['aerial_roots', 'moss_skirt', 'spiral_leaves', 'basal_ferns']);
      pA = pickFromArchs('accent', ['hanging_vines', 'fruit_orbs', 'lime_shoots', 'pink_berries']);
    } else if (sc.shell === 'biolume_spore') {
      pT = pickFromArchs('trunk', ['mushroom_stalk', 'bonsai_twist', 'mangrove_stilt', 'flower_stem']);
      pC = pickFromArchs('canopy', ['mushroom_cap', 'cup_lotus', 'fern_rosette', 'sakura_clouds']);
      pB = pickFromArchs('branch', ['shelf_fungi', 'moss_skirt', 'aerial_roots']);
      pA = pickFromArchs('accent', ['glow_lanterns', 'crystal_dew', 'ground_mushrooms']);
    } else if (sc.shell === 'mystery_geode') {
      // Wild Mystery Geode — ANY land, carnivorous, or rare hybrid part!
      pT = cat.byCat.trunk[Math.floor(rng() * cat.byCat.trunk.length)];
      pC = cat.byCat.canopy[1 + Math.floor(rng() * (cat.byCat.canopy.length - 1))];
      pB = cat.byCat.branch[Math.floor(rng() * cat.byCat.branch.length)];
      pA = cat.byCat.accent[Math.floor(rng() * cat.byCat.accent.length)];
    } else {
      // Forest Acorn Nut
      pT = pickFromArchs('trunk', ['oak_gnarled', 'none_bush', 'baobab_bottle', 'birch_cluster', 'redwood_pillar']);
      pC = pickFromArchs('canopy', ['berry_lobes', 'baobab_crown', 'birch_meadow', 'acacia_flat', 'fern_rosette']);
      pB = pickFromArchs('branch', ['forked_limbs', 'moss_skirt', 'shelf_fungi', 'basal_ferns']);
      pA = pickFromArchs('accent', ['pink_berries', 'fruit_orbs', 'ground_mushrooms', 'blossom_sprinkles']);
    }

    var rarRoll = rng();
    var rarity = rarRoll > 0.90 ? 'Mythic' : (rarRoll > 0.72 ? 'Exotic' : (rarRoll > 0.45 ? 'Rare' : 'Common'));
    var adjPool = isSea
      ? ['Tidal', 'Pelagic', 'Luminous', 'Abyssal', 'Reef', 'Sunken', 'Coral', 'Azure']
      : (sc.shell === 'fang_pod' ? ['Venom', 'Snapping', 'Ravenous', 'Crimson', 'Bramble'] : ['Golden', 'Emerald', 'Whispering', 'Starlit', 'Ancient', 'Wild', 'Sunlit', 'Velvet']);
    var adj = adjPool[Math.floor(rng() * adjPool.length)];
    var shortC = pC.archSpec.name.split(' ').slice(-2).join(' ');
    var surpriseTitle = adj + ' ' + shortC;

    var pal = {
      trunk: sc.coatColor || '#593e2b',
      foliage: sc.accentColor || '#2d6e31',
      foliageAlt: shadeHex(sc.accentColor || '#2d6e31', 1.18),
      accent: rarity === 'Mythic' ? '#fde047' : shadeHex(sc.accentColor || '#ff3b6b', 1.32),
      accentAlt: shadeHex(sc.coatColor || '#ff8da8', 1.35)
    };
    var scSize = clamp(sc.size || 1.0, 0.65, 1.55);
    var plantConfig = {
      id: 'seed_grown_' + (h >>> 0).toString(36),
      name: surpriseTitle,
      isSea: isSea,
      trunk: pT.arch, trunkId: pT.id,
      canopy: pC.arch, canopyId: pC.id,
      branch: pB.arch, branchId: pB.id,
      accent: pA.arch, accentId: pA.id,
      growth: clamp(0.85 + scSize * 0.22, 0.7, 1.25),
      sculpt: {
        twist: (rng() - 0.5) * 0.55,
        bendX: (rng() - 0.5) * 0.35,
        bendZ: 0,
        trunkThick: clamp(0.82 + scSize * 0.24, 0.65, 1.55),
        canopyW: clamp(0.85 + rng() * 0.35, 0.7, 1.5),
        canopyH: clamp(0.85 + rng() * 0.35, 0.7, 1.5),
        clump: (rng() - 0.5) * 0.3
      },
      palette: pal
    };

    var seedCode = 'SEED-' + (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
    return {
      plantConfig: plantConfig,
      surpriseTitle: surpriseTitle,
      rarity: rarity,
      isSea: isSea,
      seedCode: seedCode
    };
  }

  function extractSeedFromPlant(plantCfg) {
    var pc = Object.assign({}, PLANT_PRESETS.berry_bush, plantCfg || {});
    var pal = Object.assign({}, PLANT_PRESETS.berry_bush.palette, pc.palette || {});
    var isSea = !!(pc.isSea || /kelp|staghorn|brain|anemone|sea_fan|seagrass|tube|abyss/.test((pc.trunk || '') + ' ' + (pc.canopy || '')));
    var isCarn = /flytrap|pitcher|sundew|chomper/.test((pc.trunk || '') + ' ' + (pc.canopy || ''));
    var shell = 'acorn_nut';
    if (isSea) shell = /abyss|tube/.test((pc.trunk || '') + ' ' + (pc.canopy || '')) ? 'biolume_spore' : 'floating_seabean';
    else if (isCarn) shell = 'fang_pod';
    else if (/cactus/.test((pc.trunk || '') + ' ' + (pc.canopy || ''))) shell = 'spiky_bur';
    else if (/mushroom/.test((pc.trunk || '') + ' ' + (pc.canopy || ''))) shell = 'biolume_spore';
    else if (/sakura|willow|birch|pine/.test((pc.trunk || '') + ' ' + (pc.canopy || ''))) shell = 'winged_samara';
    else if (/jungle|palm|lotus|marsh/.test((pc.trunk || '') + ' ' + (pc.canopy || ''))) shell = 'tropical_pod';

    var cleanClone = JSON.parse(JSON.stringify({
      name: pc.name || 'Custom Plant',
      isSea: isSea,
      trunk: pc.trunk, trunkId: pc.trunkId || null,
      canopy: pc.canopy, canopyId: pc.canopyId || null,
      branch: pc.branch || 'none', branchId: pc.branchId || null,
      accent: pc.accent || 'none', accentId: pc.accentId || null,
      growth: pc.growth || 1.0,
      sculpt: pc.sculpt || { twist: 0, bendX: 0, bendZ: 0, trunkThick: 1.0, canopyW: 1.0, canopyH: 1.0, clump: 0 },
      palette: pal
    }));
    var code = 'SEED-' + (hashSeed(JSON.stringify(cleanClone)) >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
    return {
      name: (pc.name || 'Plant') + ' Seed',
      shell: shell,
      coatColor: pal.trunk || '#6b4932',
      accentColor: pal.foliage || '#2d6e31',
      size: clamp(pc.growth || 1.0, 0.7, 1.35),
      habitat: isSea ? 'ocean' : 'land',
      seedNum: (hashSeed(code) % 9999) + 1,
      seedCode: code,
      encodedPlant: cleanClone
    };
  }

  function renderSeed3DToCanvas(ctx, seedCfg, opts) {
    if (!ctx) return;
    var o = opts || {};
    var revealT = clamp(o.revealT || 0, 0, 1);
    var cx = o.cx !== undefined ? o.cx : 64;
    var cy = o.cy !== undefined ? o.cy : 96;
    var scale = o.scale !== undefined ? o.scale : 48;
    var yaw = o.yaw !== undefined ? o.yaw : 0.5;
    var pitch = o.pitch !== undefined ? o.pitch : 0.25;
    var phase = o.phase || 0;

    if (revealT <= 0.01) {
      var sm = buildSeedModel(seedCfg);
      renderPlant3DToCanvas(ctx, sm, { cx: cx, cy: cy, scale: scale * 1.15, autoFitHeight: o.autoFitHeight, autoFitWidth: o.autoFitWidth, yaw: yaw, pitch: pitch, phase: phase * 0.5, groundShadow: o.groundShadow !== false });
      return;
    }

    // Animated Germination & Surprise Plant Reveal!
    if (revealT < 0.42) {
      // Wobbling seed cracking open with golden/emerald sprout energy!
      var wob = Math.sin(revealT * 52) * 0.24 * (revealT / 0.42);
      var sm2 = buildSeedModel(seedCfg);
      renderPlant3DToCanvas(ctx, sm2, { cx: cx + wob * 12, cy: cy, scale: scale * (1.15 + revealT * 0.35), autoFitHeight: o.autoFitHeight, autoFitWidth: o.autoFitWidth, yaw: yaw + wob, pitch: pitch, phase: 0, groundShadow: true });
      var glowR = scale * (0.4 + revealT * 2.2);
      var gRad = ctx.createRadialGradient(cx, cy - scale * 0.4, 4, cx, cy - scale * 0.4, glowR);
      gRad.addColorStop(0, 'rgba(254, 240, 138, ' + (0.75 * (revealT / 0.42)).toFixed(2) + ')');
      gRad.addColorStop(0.55, 'rgba(74, 222, 128, ' + (0.35 * (revealT / 0.42)).toFixed(2) + ')');
      gRad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = gRad;
      ctx.beginPath(); ctx.arc(cx, cy - scale * 0.4, glowR, 0, Math.PI * 2); ctx.fill();
    } else {
      // Sprouting rapidly from 25% seedling -> 100% revealed surprise 3D plant!
      var growP = clamp((revealT - 0.38) / 0.62, 0.05, 1.0);
      var res = o.revealedPlant ? { plantConfig: o.revealedPlant } : germinateSeedToPlant(seedCfg);
      var grownCfg = Object.assign({}, res.plantConfig, { growth: lerp(0.28, res.plantConfig.growth || 1.0, growP) });
      var pMod = buildPlantModel(grownCfg);
      renderPlant3DToCanvas(ctx, pMod, { cx: cx, cy: cy, scale: scale * 0.85, autoFitHeight: o.autoFitHeight, autoFitWidth: o.autoFitWidth, yaw: yaw, pitch: pitch, phase: phase, groundShadow: true });
    }
  }

  var seedSpriteCache = Object.create(null);
  function getCachedSeedSprite(seedCfg) {
    var sc = seedCfg || {};
    var key = (sc.shell || 'acorn_nut') + '|' + (sc.coatColor || '#8c5327') + '|' + (sc.accentColor || '#4ade80') + '|' + Math.round((sc.size || 1) * 5);
    if (seedSpriteCache[key]) return seedSpriteCache[key];
    var cv = document.createElement('canvas');
    cv.width = 72; cv.height = 72;
    var sm = buildSeedModel(sc);
    renderPlant3DToCanvas(cv.getContext('2d'), sm, { cx: 36, cy: 60, scale: 34, autoFitHeight: 54, autoFitWidth: 62, yaw: 0.55, pitch: 0.28, phase: 0, groundShadow: true });
    seedSpriteCache[key] = cv;
    return cv;
  }

  function getSeaPlantPresetForDepth(depth, seed) {
    var d = depth !== undefined ? depth : 0.12;
    var s = Math.abs(seed | 0);
    if (d < 0.17) {
      var reefArr = [PLANT_PRESETS.staghorn_coral, PLANT_PRESETS.sea_anemone, PLANT_PRESETS.brain_coral, PLANT_PRESETS.seagrass_meadow, PLANT_PRESETS.gorgonian_fan];
      return reefArr[s % reefArr.length];
    }
    if (d < 0.36) {
      var midArr = [PLANT_PRESETS.giant_kelp, PLANT_PRESETS.giant_kelp, PLANT_PRESETS.gorgonian_fan, PLANT_PRESETS.sea_anemone, PLANT_PRESETS.seagrass_meadow];
      return midArr[s % midArr.length];
    }
    var abyssArr = [PLANT_PRESETS.abyssal_bloom, PLANT_PRESETS.tube_worms];
    return abyssArr[s % abyssArr.length];
  }

  return {
    version: '2.2.0',
    PLANT_PARTS: PLANT_PARTS,
    PLANT_PRESETS: PLANT_PRESETS,
    SEA_PLANT_PRESETS: SEA_PLANT_PRESETS,
    SEED_SHELLS: SEED_SHELLS,
    PlantCatalog: PlantCatalog,
    buildPlantModel: buildPlantModel,
    renderPlant3DToCanvas: renderPlant3DToCanvas,
    getCachedPlantSprite: getCachedPlantSprite,
    getPlantPresetForBiome: getPlantPresetForBiome,
    getSeaPlantPresetForDepth: getSeaPlantPresetForDepth,
    buildSeedModel: buildSeedModel,
    germinateSeedToPlant: germinateSeedToPlant,
    extractSeedFromPlant: extractSeedFromPlant,
    renderSeed3DToCanvas: renderSeed3DToCanvas,
    getCachedSeedSprite: getCachedSeedSprite,
    clearSpriteCache: function () { spriteCache = Object.create(null); seedSpriteCache = Object.create(null); }
  };
}));
