/**
 * ============================================================================
 *  ANIMAL_MODELS.JS — Spore-Style 3D Modular Creature Engine & Seam Gap Filler
 * ============================================================================
 *  Features:
 *   1. True 3D Low-Poly Triangle Mesh Kernel (lofted organic surfaces, parallel-
 *      transport tubes, angular craniums, bilateral symmetry with winding fix).
 *   2. 10,800+ Distinct Procedural 3D Parts across 7 Spore categories:
 *        - body (2,000)  - head (1,600)  - horn (1,600)  - leg (1,800)
 *        - arm  (1,400)  - eye  (1,200)  - tail (1,200)
 *      Every part ID deterministically builds real 3D geometry + boundary rings.
 *   3. Geometric 3D Gap & Seam Filler (`GapFiller`):
 *      Detects every parent->child attachment boundary, projects flared host
 *      rings flush into parent surfaces, aligns ring phase to prevent twisting,
 *      and lofts multi-ring color-blended faceted muscle/skin bridges that
 *      eliminate floating seams and weird gaps.
 *   4. High-Fidelity Replication of the Reference Creature ("Azure Spire-Strider"):
 *      Tall sloping-back slate-blue ungulate with copper-brown cranial cap,
 *      twin forward ivory needle horns, warm brow patches & glossy eyes,
 *      withers dorsal spikes, mid-back spinelets, pale silver-grey saddle patch,
 *      short stubby tail, okapi-striped legs, and dark espresso cloven hooves.
 *   5. Built-in Zero-Dependency Canvas 2D Flat-Shaded 3D Renderer + Skeletal
 *      Gait Animation + OBJ Export + Genesis Engine 3D Drop-In Adapter.
 * ============================================================================
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AnimalModels = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ==========================================================================
  // 1. VECTOR, COLOR & MATH UTILITIES
  // ==========================================================================
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function v3(x, y, z) { return [x || 0, y || 0, z || 0]; }
  function v3Add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function v3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function v3Scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function v3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function v3Cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function v3Len(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  function v3Dist(a, b) { return v3Len(v3Sub(a, b)); }
  function v3Norm(a) {
    var l = v3Len(a);
    return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
  }
  function v3Lerp(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }
  function v3Clone(a) { return [a[0], a[1], a[2]]; }

  function rotateEulerXYZ(p, rx, ry, rz) {
    var x = p[0], y = p[1], z = p[2];
    if (rx) {
      var cx = Math.cos(rx), sx = Math.sin(rx);
      var y1 = y * cx - z * sx;
      var z1 = y * sx + z * cx;
      y = y1; z = z1;
    }
    if (ry) {
      var cy = Math.cos(ry), sy = Math.sin(ry);
      var x2 = x * cy + z * sy;
      var z2 = -x * sy + z * cy;
      x = x2; z = z2;
    }
    if (rz) {
      var cz = Math.cos(rz), sz = Math.sin(rz);
      var x3 = x * cz - y * sz;
      var y3 = x * sz + y * cz;
      x = x3; y = y3;
    }
    return [x, y, z];
  }

  function hexToRgb(hex) {
    if (Array.isArray(hex)) return hex.slice(0, 3);
    var h = String(hex || '#64748b').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return [100, 116, 139];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    var rr = clamp(Math.round(r), 0, 255).toString(16);
    var gg = clamp(Math.round(g), 0, 255).toString(16);
    var bb = clamp(Math.round(b), 0, 255).toString(16);
    return '#' + (rr.length < 2 ? '0' + rr : rr) +
                 (gg.length < 2 ? '0' + gg : gg) +
                 (bb.length < 2 ? '0' + bb : bb);
  }

  function lerpHex(c1, c2, t) {
    var a = hexToRgb(c1), b = hexToRgb(c2);
    return rgbToHex(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
  }

  function shadeHex(hex, mult) {
    var c = hexToRgb(hex);
    return rgbToHex(c[0] * mult, c[1] * mult, c[2] * mult);
  }

  function hslToHex(h, s, l) {
    var hh = ((h % 360) + 360) % 360 / 360;
    var ss = clamp(s, 0, 100) / 100;
    var ll = clamp(l, 0, 100) / 100;
    function hue2rgb(p, q, t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var r, g, b;
    if (ss === 0) {
      r = g = b = ll;
    } else {
      var q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
      var p = 2 * ll - q;
      r = hue2rgb(p, q, hh + 1 / 3);
      g = hue2rgb(p, q, hh);
      b = hue2rgb(p, q, hh - 1 / 3);
    }
    return rgbToHex(r * 255, g * 255, b * 255);
  }

  function generateRandomPalette(rng, mode) {
    var r = rng || Math.random;
    var m = mode || 'land';
    if (m === 'cell' || m === 'pre_animal') {
      // Soft organic translucent oceanic bio-hues (teal, sea-green, pale cyan, soft amber)
      var cellHues = [168, 186, 145, 198, 42, 128];
      var ch = cellHues[Math.floor(r() * cellHues.length)] + (r() - 0.5) * 20;
      return {
        primary:   hslToHex(ch, 46 + r() * 20, 52 + r() * 14),
        secondary: hslToHex((ch + 28) % 360, 58 + r() * 18, 66 + r() * 10),
        chest:     hslToHex((ch + 14) % 360, 50, 70),
        stripe:    hslToHex((ch + 16) % 360, 48, 42),
        crown:     hslToHex((ch + 44) % 360, 68, 68),
        brow:      hslToHex(ch, 42, 38),
        horn:      hslToHex((ch + 30) % 360, 55, 76),
        hoof:      hslToHex(ch, 35, 30),
        eye:       '#0f172a'
      };
    }
    if (m === 'fish') {
      // Realistic oceanic & reef fish palettes (coral-rose, slate-blue, seafoam, bronze-kelp, reef-gold, silver-pelagic)
      var fishPresets = [
        { h: 356, s: 26, l: 46, fh: 188, fs: 34, fl: 44 }, // Dusty rose & seafoam teal (Sailfish)
        { h: 208, s: 28, l: 42, fh: 196, fs: 32, fl: 30 }, // Pelagic steel-blue & slate
        { h: 176, s: 30, l: 40, fh: 194, fs: 40, fl: 28 }, // Ocean teal & deep marine
        { h: 32,  s: 36, l: 48, fh: 22,  fs: 38, fl: 32 }, // Warm amber-reef & copper
        { h: 152, s: 22, l: 42, fh: 168, fs: 28, fl: 28 }, // Kelp-green & deep jade
        { h: 224, s: 20, l: 44, fh: 205, fs: 26, fl: 32 }, // Deep mackerel silver-indigo
        { h: 16,  s: 34, l: 46, fh: 192, fs: 28, fl: 38 }  // Terracotta snapper & slate-teal
      ];
      var fp = fishPresets[Math.floor(r() * fishPresets.length)];
      var fh = fp.h + (r() - 0.5) * 14;
      var finH = fp.fh + (r() - 0.5) * 16;
      return {
        primary:   hslToHex(fh, clamp(fp.s + (r() - 0.5) * 10, 12, 46), clamp(fp.l + (r() - 0.5) * 8, 34, 58)),
        secondary: hslToHex(200 + (r() - 0.5) * 20, 10 + r() * 10, 62 + r() * 12),
        chest:     hslToHex(200 + (r() - 0.5) * 18, 8 + r() * 10, 72 + r() * 10),
        stripe:    hslToHex(finH, clamp(fp.fs + (r() - 0.5) * 10, 18, 48), clamp(fp.fl - 8, 20, 38)),
        crown:     hslToHex(finH, clamp(fp.fs + (r() - 0.5) * 10, 18, 48), clamp(fp.fl + 8, 36, 56)),
        brow:      hslToHex(fh, 20, 34),
        horn:      hslToHex(finH, 28, 56),
        hoof:      hslToHex(finH, 36, 22),
        eye:       '#0c1322'
      };
    }
    if (m === 'insect') {
      // Naturalistic savanna, woodland & beetle chitin tones (olive-khaki, bark, ochre, moss, bronze)
      var insPresets = [
        { h: 48,  s: 24, l: 42 }, // Savanna olive-khaki (Spine-Weaver)
        { h: 32,  s: 30, l: 34 }, // Bark-umber beetle
        { h: 74,  s: 24, l: 38 }, // Woodland moss mantis
        { h: 22,  s: 34, l: 36 }, // Russet-bronze ant/beetle
        { h: 42,  s: 28, l: 46 }, // Dry-grass ochre locust
        { h: 148, s: 24, l: 30 }  // Forest dark-emerald scarab
      ];
      var ip = insPresets[Math.floor(r() * insPresets.length)];
      var ih = ip.h + (r() - 0.5) * 14;
      var isat = clamp(ip.s + (r() - 0.5) * 8, 14, 40);
      var ilit = clamp(ip.l + (r() - 0.5) * 8, 24, 52);
      return {
        primary:   hslToHex(ih, isat, ilit),
        secondary: hslToHex(ih + 4, Math.max(10, isat - 4), clamp(ilit + 16, 40, 68)),
        chest:     hslToHex(ih, isat, clamp(ilit + 8, 32, 58)),
        stripe:    hslToHex(ih - 4, clamp(isat + 6, 18, 44), clamp(ilit - 18, 12, 26)),
        crown:     hslToHex(ih - 6, isat + 4, clamp(ilit - 10, 16, 36)),
        brow:      hslToHex(ih, isat, clamp(ilit - 14, 14, 30)),
        horn:      hslToHex(ih, Math.max(12, isat - 4), clamp(ilit - 14, 14, 32)),
        hoof:      hslToHex(ih, isat, 15),
        eye:       '#121418'
      };
    }
    // REALISTIC NATURALISTIC LAND ANIMAL COAT FAMILIES (Zero neon pink/purple/lime!)
    var landPresets = [
      { h: 216, s: 24, l: 39, ch: 20,  cs: 40, cl: 40, sh: 214, ss: 14, sl: 60 }, // Dusty Slate-Blue & Chestnut (Okapi/Strider)
      { h: 34,  s: 34, l: 46, ch: 24,  cs: 38, cl: 32, sh: 38,  ss: 28, sl: 68 }, // Savanna Tawny & Sand (Lion/Gazelle)
      { h: 22,  s: 38, l: 34, ch: 18,  cs: 40, cl: 24, sh: 32,  ss: 32, sl: 64 }, // Rich Chestnut & Cream (Deer/Shrew)
      { h: 28,  s: 26, l: 32, ch: 22,  cs: 28, cl: 22, sh: 34,  ss: 20, sl: 56 }, // Deep Umber & Warm Taupe (Bison/Bear)
      { h: 210, s: 10, l: 44, ch: 205, cs: 10, cl: 34, sh: 210, ss: 8,  sl: 64 }, // Ash-Grey & Pale Frost (Rhino/Elephant/Wolf)
      { h: 76,  s: 22, l: 36, ch: 44,  cs: 26, cl: 32, sh: 64,  ss: 20, sl: 56 }, // Mossy Olive & Khaki (Reptile/Woodland)
      { h: 16,  s: 36, l: 40, ch: 14,  cs: 36, cl: 28, sh: 28,  ss: 28, sl: 66 }, // Terracotta Clay & Sand (Bongo/Kangaroo)
      { h: 40,  s: 24, l: 62, ch: 28,  cs: 28, cl: 36, sh: 42,  ss: 18, sl: 76 }, // Desert Cream-Sand & Umber (Oryx/Camel)
      { h: 26,  s: 16, l: 26, ch: 24,  cs: 18, cl: 20, sh: 32,  ss: 12, sl: 52 }, // Charcoal-Umber & Silver (Tapir/Boar)
      { h: 154, s: 18, l: 35, ch: 36,  cs: 26, cl: 36, sh: 148, ss: 14, sl: 56 }  // Muted Sage-Slate & Ochre (Steppe Fauna)
    ];
    var lp = landPresets[Math.floor(r() * landPresets.length)];
    var lh = lp.h + (r() - 0.5) * 12;
    var lsat = clamp(lp.s + (r() - 0.5) * 8, 6, 42);
    var llit = clamp(lp.l + (r() - 0.5) * 8, 22, 66);
    var ch2 = lp.ch + (r() - 0.5) * 10;
    var csat = clamp(lp.cs + (r() - 0.5) * 8, 8, 44);
    var clit = clamp(lp.cl + (r() - 0.5) * 6, 18, 48);

    return {
      primary:   hslToHex(lh, lsat, llit),
      secondary: hslToHex(lp.sh + (r() - 0.5) * 10, clamp(lp.ss + (r() - 0.5) * 6, 6, 34), clamp(lp.sl + (r() - 0.5) * 6, 48, 78)),
      chest:     hslToHex(lp.sh + (r() - 0.5) * 10, clamp(lp.ss + 2, 8, 34), clamp(lp.sl + 4, 52, 80)),
      stripe:    hslToHex(lh, clamp(lsat + 6, 10, 44), clamp(llit - 16, 12, 28)),
      crown:     hslToHex(ch2, csat, clit),
      brow:      hslToHex(ch2, clamp(csat - 4, 8, 38), clamp(clit - 6, 14, 38)),
      horn:      hslToHex(38 + r() * 12, 18 + r() * 18, 76 + r() * 12),
      hoof:      hslToHex(24 + r() * 10, 18 + r() * 14, 15 + r() * 8),
      eye:       '#121620'
    };
  }

  function seededRandom(seed) {
    var s = (seed >>> 0) || 1337;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // ==========================================================================
  // 2. TRUE 3D LOW-POLY MESH BUILDER
  // ==========================================================================
  function createMesh(name) {
    return {
      name: name || 'part',
      vertices: [],   // [[x,y,z], ...]
      faces: [],      // [{ a, b, c, color, zone, isSeam, unlit, spec, bone }, ...]
      seamRings: {},  // { ringName: { indices: [...], center: [x,y,z], normal: [x,y,z], color: '#...', bone: '...' } }
      sockets: {}     // { socketName: { pos: [x,y,z], dir: [x,y,z], up: [x,y,z], radius: r, color: '#...', bone: '...' } }
    };
  }

  function addVertex(mesh, p) {
    var idx = mesh.vertices.length;
    mesh.vertices.push([p[0], p[1], p[2]]);
    return idx;
  }

  function addTri(mesh, a, b, c, color, opts) {
    var o = opts || {};
    mesh.faces.push({
      a: a, b: b, c: c,
      color: color || '#546885',
      zone: o.zone || 'primary',
      isSeam: !!o.isSeam,
      unlit: !!o.unlit,
      spec: o.spec || 0,
      bone: o.bone || 'body',
      alpha: o.alpha !== undefined ? o.alpha : 1.0
    });
  }

  function addQuad(mesh, a, b, c, d, color, opts) {
    addTri(mesh, a, b, c, color, opts);
    addTri(mesh, a, c, d, color, opts);
  }

  function computeRingCenter(mesh, indices) {
    var cx = 0, cy = 0, cz = 0;
    var n = indices.length || 1;
    for (var i = 0; i < indices.length; i++) {
      var p = mesh.vertices[indices[i]];
      cx += p[0]; cy += p[1]; cz += p[2];
    }
    return [cx / n, cy / n, cz / n];
  }

  function computeRingNormal(mesh, indices, center) {
    var nx = 0, ny = 0, nz = 0;
    var c = center || computeRingCenter(mesh, indices);
    var n = indices.length;
    for (var i = 0; i < n; i++) {
      var p0 = v3Sub(mesh.vertices[indices[i]], c);
      var p1 = v3Sub(mesh.vertices[indices[(i + 1) % n]], c);
      var cr = v3Cross(p0, p1);
      nx += cr[0]; ny += cr[1]; nz += cr[2];
    }
    return v3Norm([nx, ny, nz]);
  }

  /**
   * Builds a cross-section ring around `center` using orthogonal basis (right, up).
   * profileFn(angle, cosA, sinA) optionally scales or deforms the ring shape.
   */
  function createCrossSectionRing(mesh, center, axisA, axisB, rx, ry, sides, profileFn) {
    var indices = [];
    for (var i = 0; i < sides; i++) {
      var ang = (i / sides) * Math.PI * 2;
      var ca = Math.cos(ang), sa = Math.sin(ang);
      var u = ca * rx;
      var v = sa * ry;
      if (profileFn) {
        var mod = profileFn(ang, ca, sa, u, v);
        u = mod[0];
        v = mod[1];
      }
      var pt = [
        center[0] + axisA[0] * u + axisB[0] * v,
        center[1] + axisA[1] * u + axisB[1] * v,
        center[2] + axisA[2] * u + axisB[2] * v
      ];
      indices.push(addVertex(mesh, pt));
    }
    return indices;
  }

  /**
   * Lofts a series of equal-length vertex index rings into a watertight mesh.
   * colorFn(ringIdx, sideIdx, angle) returns hex color or { color, zone, spec }.
   */
  function loftRingIndices(mesh, rings, colorFn, opts) {
    var o = opts || {};
    var capStart = o.capStart !== undefined ? o.capStart : true;
    var capEnd = o.capEnd !== undefined ? o.capEnd : true;
    var flipWinding = !!o.flipWinding;
    var bone = o.bone || 'body';

    if (rings.length < 2) return;
    var sides = rings[0].length;

    for (var r = 0; r < rings.length - 1; r++) {
      var r0 = rings[r];
      var r1 = rings[r + 1];
      for (var i = 0; i < sides; i++) {
        var ni = (i + 1) % sides;
        var ang = ((i + 0.5) / sides) * Math.PI * 2;
        var colInfo = typeof colorFn === 'function' ? colorFn(r, i, ang, rings.length - 1) : colorFn;
        var col = typeof colInfo === 'string' ? colInfo : (colInfo && colInfo.color ? colInfo.color : '#546885');
        var fOpts = {
          zone: (colInfo && colInfo.zone) || o.zone || 'primary',
          spec: (colInfo && colInfo.spec) || o.spec || 0,
          unlit: !!(colInfo && colInfo.unlit) || !!o.unlit,
          isSeam: !!o.isSeam,
          bone: (colInfo && colInfo.bone) || bone,
          alpha: (colInfo && colInfo.alpha !== undefined) ? colInfo.alpha : (o.alpha !== undefined ? o.alpha : 1.0)
        };
        if (flipWinding) {
          addQuad(mesh, r0[i], r1[i], r1[ni], r0[ni], col, fOpts);
        } else {
          addQuad(mesh, r0[i], r0[ni], r1[ni], r1[i], col, fOpts);
        }
      }
    }

    if (capStart) {
      var first = rings[0];
      var c0 = computeRingCenter(mesh, first);
      var c0Idx = addVertex(mesh, c0);
      for (var j = 0; j < sides; j++) {
        var nj = (j + 1) % sides;
        var colS = typeof colorFn === 'function' ? colorFn(0, j, ((j + 0.5) / sides) * Math.PI * 2, rings.length - 1) : colorFn;
        var cs = typeof colS === 'string' ? colS : (colS && colS.color ? colS.color : '#546885');
        var sOpts = { zone: (colS && colS.zone) || o.zone || 'primary', bone: (colS && colS.bone) || bone };
        if (flipWinding) addTri(mesh, c0Idx, first[j], first[nj], cs, sOpts);
        else addTri(mesh, c0Idx, first[nj], first[j], cs, sOpts);
      }
    }

    if (capEnd) {
      var last = rings[rings.length - 1];
      var c1 = computeRingCenter(mesh, last);
      var c1Idx = addVertex(mesh, c1);
      for (var k = 0; k < sides; k++) {
        var nk = (k + 1) % sides;
        var colE = typeof colorFn === 'function' ? colorFn(rings.length - 2, k, ((k + 0.5) / sides) * Math.PI * 2, rings.length - 1) : colorFn;
        var ce = typeof colE === 'string' ? colE : (colE && colE.color ? colE.color : '#546885');
        var eOpts = { zone: (colE && colE.zone) || o.zone || 'primary', bone: (colE && colE.bone) || bone };
        if (flipWinding) addTri(mesh, c1Idx, last[nk], last[k], ce, eOpts);
        else addTri(mesh, c1Idx, last[k], last[nk], ce, eOpts);
      }
    }
  }

  /**
   * Builds a smooth parallel-transport swept tube along 3D stations:
   * stations = [{ pos:[x,y,z], rx:r1, ry:r2, color?, profileFn?, bone? }, ...]
   * Ensures consistent outward normals regardless of path direction!
   */
  function buildSweptTube(mesh, stations, sides, colorFn, opts) {
    var o = opts || {};
    var rings = [];
    var n = stations.length;
    if (n < 2) return rings;

    // Initial parallel-transport frame
    var t0 = v3Norm(v3Sub(stations[1].pos, stations[0].pos));
    var refUp = Math.abs(v3Dot(t0, [0, 1, 0])) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    var axisA = v3Norm(v3Cross(refUp, t0));
    var axisB = v3Norm(v3Cross(t0, axisA));

    // Check outward winding: cross(axisA, axisB) points along t0!
    // In createCrossSectionRing, moving around ang 0 -> pi/2 goes axisA -> axisB.
    // On quad (r0[i], r0[ni], r1[ni], r1[i]):
    // edge1 = r0[ni]-r0[i] (tangent around ring), edge2 = r1[i]-r0[i] (+t0).
    // cross(tangent_ccw, +t0) points OUTWARD! So flipWinding = false gives outward normals.
    for (var s = 0; s < n; s++) {
      var st = stations[s];
      var tang;
      if (s === 0) tang = v3Norm(v3Sub(stations[1].pos, stations[0].pos));
      else if (s === n - 1) tang = v3Norm(v3Sub(stations[n - 1].pos, stations[n - 2].pos));
      else tang = v3Norm(v3Sub(stations[s + 1].pos, stations[s - 1].pos));

      // Parallel transport axisA perpendicular to new tangent
      var proj = v3Dot(axisA, tang);
      axisA = v3Sub(axisA, v3Scale(tang, proj));
      if (v3Len(axisA) < 1e-5) {
        var alt = Math.abs(v3Dot(tang, [0, 0, 1])) > 0.9 ? [1, 0, 0] : [0, 0, 1];
        axisA = v3Norm(v3Cross(alt, tang));
      } else {
        axisA = v3Norm(axisA);
      }
      axisB = v3Norm(v3Cross(tang, axisA));

      // Optional forced alignment toward world -Z / +Y for anatomical uprightness:
      // axisA = -Z (left), axisB = cross(tang, axisA) = +Y (dorsal UP, sinA = +1), right-handed with +tang!
      if (o.alignSideZ) {
        var zProj = v3Sub([0, 0, -1], v3Scale(tang, v3Dot([0, 0, -1], tang)));
        if (v3Len(zProj) > 0.2) {
          axisA = v3Norm(zProj);
          axisB = v3Norm(v3Cross(tang, axisA));
        }
      }

      var rx = st.rx !== undefined ? st.rx : (st.r || 0.1);
      var ry = st.ry !== undefined ? st.ry : rx;
      var ring = createCrossSectionRing(mesh, st.pos, axisA, axisB, rx, ry, sides, st.profileFn || o.profileFn);
      rings.push(ring);
    }

    loftRingIndices(mesh, rings, colorFn, o);
    return rings;
  }

  /**
   * Builds a faceted cone/spike from base center along `dir` with length and base radii.
   */
  function buildFacetedSpike(mesh, basePos, dir, length, baseRx, baseRz, sides, color, opts) {
    var o = opts || {};
    var d = v3Norm(dir);
    var ref = Math.abs(v3Dot(d, [0, 1, 0])) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    var axA = v3Norm(v3Cross(ref, d));
    var axB = v3Norm(v3Cross(d, axA));
    var segs = o.segments || 3;
    var curveDir = o.curveDir || [0, 0, 0];
    var curveAmt = o.curveAmt || 0;
    var rings = [];

    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      var taper = Math.pow(1 - t, o.taperPow || 0.85);
      var r1 = Math.max(0.003, baseRx * taper);
      var r2 = Math.max(0.003, baseRz * taper);
      var cOff = v3Scale(curveDir, curveAmt * t * t);
      var pos = v3Add(v3Add(basePos, v3Scale(d, length * t)), cOff);
      rings.push(createCrossSectionRing(mesh, pos, axA, axB, r1, r2, sides, o.profileFn));
    }

    loftRingIndices(mesh, rings, function (segIdx) {
      if (typeof color === 'function') return color(segIdx, segs);
      if (o.tipColor) return lerpHex(color, o.tipColor, segIdx / Math.max(1, segs - 1));
      return color;
    }, {
      capStart: o.capStart !== undefined ? o.capStart : false,
      capEnd: true,
      zone: o.zone || 'horn',
      spec: o.spec || 0,
      bone: o.bone || 'body'
    });
    return rings;
  }

  /**
   * Builds a low-poly icosphere / faceted ellipsoid at center.
   */
  function buildFacetedEllipsoid(mesh, center, rx, ry, rz, latSegs, lonSegs, colorFn, opts) {
    var o = opts || {};
    var rings = [];
    var lats = Math.max(3, latSegs || 4);
    var lons = Math.max(5, lonSegs || 7);

    for (var i = 1; i < lats; i++) {
      var phi = (i / lats) * Math.PI; // 0 (top) to PI (bottom)
      var sinP = Math.sin(phi);
      var cosP = Math.cos(phi);
      var ring = [];
      for (var j = 0; j < lons; j++) {
        var theta = (j / lons) * Math.PI * 2;
        var pt = [
          center[0] + Math.cos(theta) * sinP * rx,
          center[1] + cosP * ry,
          center[2] + Math.sin(theta) * sinP * rz
        ];
        ring.push(addVertex(mesh, pt));
      }
      rings.push(ring);
    }

    var topIdx = addVertex(mesh, [center[0], center[1] + ry, center[2]]);
    var botIdx = addVertex(mesh, [center[0], center[1] - ry, center[2]]);

    // Top cap
    for (var j0 = 0; j0 < lons; j0++) {
      var nj0 = (j0 + 1) % lons;
      var colT = typeof colorFn === 'function' ? colorFn(0, j0, (j0 / lons) * Math.PI * 2) : colorFn;
      addTri(mesh, topIdx, rings[0][nj0], rings[0][j0], colT, o);
    }
    // Middle bands
    for (var r = 0; r < rings.length - 1; r++) {
      for (var j1 = 0; j1 < lons; j1++) {
        var nj1 = (j1 + 1) % lons;
        var colM = typeof colorFn === 'function' ? colorFn(r + 1, j1, (j1 / lons) * Math.PI * 2) : colorFn;
        addQuad(mesh, rings[r][j1], rings[r][nj1], rings[r + 1][nj1], rings[r + 1][j1], colM, o);
      }
    }
    // Bottom cap
    var lastR = rings[rings.length - 1];
    for (var j2 = 0; j2 < lons; j2++) {
      var nj2 = (j2 + 1) % lons;
      var colB = typeof colorFn === 'function' ? colorFn(lats - 1, j2, (j2 / lons) * Math.PI * 2) : colorFn;
      addTri(mesh, botIdx, lastR[j2], lastR[nj2], colB, o);
    }
    return rings;
  }

  /**
   * Transforms all vertices, seamRings, and sockets of a mesh in-place.
   */
  function transformMesh(mesh, offset, rot, scale, mirrorZ) {
    var off = offset || [0, 0, 0];
    var r = rot || [0, 0, 0];
    var sc = typeof scale === 'number' ? [scale, scale, scale] : (scale || [1, 1, 1]);
    var mz = mirrorZ ? -1 : 1;

    function xformPoint(p) {
      var sp = [p[0] * sc[0], p[1] * sc[1], p[2] * sc[2]];
      var rp = rotateEulerXYZ(sp, r[0], r[1], r[2]);
      return [rp[0] + off[0], rp[1] + off[1], (rp[2] + off[2]) * mz];
    }

    function xformDir(d) {
      var rp = rotateEulerXYZ(d, r[0], r[1], r[2]);
      return v3Norm([rp[0], rp[1], rp[2] * mz]);
    }

    for (var i = 0; i < mesh.vertices.length; i++) {
      mesh.vertices[i] = xformPoint(mesh.vertices[i]);
    }

    // Mirror across Z reverses handedness -> flip face winding to preserve outward normals!
    if (mirrorZ) {
      for (var f = 0; f < mesh.faces.length; f++) {
        var tmp = mesh.faces[f].b;
        mesh.faces[f].b = mesh.faces[f].c;
        mesh.faces[f].c = tmp;
      }
    }

    var rk = Object.keys(mesh.seamRings);
    for (var ri = 0; ri < rk.length; ri++) {
      var ring = mesh.seamRings[rk[ri]];
      ring.center = computeRingCenter(mesh, ring.indices);
      ring.normal = xformDir(ring.normal || [0, 1, 0]);
      if (mirrorZ) {
        ring.indices = ring.indices.slice().reverse();
      }
    }

    var sk = Object.keys(mesh.sockets);
    for (var si = 0; si < sk.length; si++) {
      var sock = mesh.sockets[sk[si]];
      sock.pos = xformPoint(sock.pos);
      sock.dir = xformDir(sock.dir || [1, 0, 0]);
      if (sock.up) sock.up = xformDir(sock.up);
      if (sock.radius) sock.radius *= (sc[0] + sc[1] + sc[2]) / 3;
    }
    return mesh;
  }

  /**
   * Clones a mesh deeply.
   */
  function cloneMesh(src) {
    var m = createMesh(src.name);
    for (var i = 0; i < src.vertices.length; i++) m.vertices.push(v3Clone(src.vertices[i]));
    for (var f = 0; f < src.faces.length; f++) {
      var fc = src.faces[f];
      m.faces.push({
        a: fc.a, b: fc.b, c: fc.c,
        color: fc.color, zone: fc.zone, isSeam: fc.isSeam,
        unlit: fc.unlit, spec: fc.spec, bone: fc.bone,
        alpha: fc.alpha !== undefined ? fc.alpha : 1.0
      });
    }
    var rk = Object.keys(src.seamRings);
    for (var r = 0; r < rk.length; r++) {
      var sr = src.seamRings[rk[r]];
      m.seamRings[rk[r]] = {
        indices: sr.indices.slice(),
        center: v3Clone(sr.center),
        normal: v3Clone(sr.normal),
        color: sr.color,
        bone: sr.bone
      };
    }
    var sk = Object.keys(src.sockets);
    for (var s = 0; s < sk.length; s++) {
      var so = src.sockets[sk[s]];
      m.sockets[sk[s]] = {
        pos: v3Clone(so.pos),
        dir: v3Clone(so.dir),
        up: so.up ? v3Clone(so.up) : [0, 1, 0],
        radius: so.radius,
        color: so.color,
        bone: so.bone
      };
    }
    return m;
  }

  /**
   * Merges `src` mesh into `dst` mesh, remapping vertex indices.
   */
  function mergeMeshInto(dst, src, tagPrefix) {
    var vOffset = dst.vertices.length;
    for (var i = 0; i < src.vertices.length; i++) {
      dst.vertices.push(v3Clone(src.vertices[i]));
    }
    for (var f = 0; f < src.faces.length; f++) {
      var fc = src.faces[f];
      dst.faces.push({
        a: fc.a + vOffset,
        b: fc.b + vOffset,
        c: fc.c + vOffset,
        color: fc.color,
        zone: fc.zone,
        isSeam: fc.isSeam,
        unlit: fc.unlit,
        spec: fc.spec,
        bone: fc.bone,
        alpha: fc.alpha !== undefined ? fc.alpha : 1.0
      });
    }
    var pref = tagPrefix ? (tagPrefix + ':') : '';
    var rk = Object.keys(src.seamRings);
    for (var r = 0; r < rk.length; r++) {
      var sr = src.seamRings[rk[r]];
      dst.seamRings[pref + rk[r]] = {
        indices: sr.indices.map(function (idx) { return idx + vOffset; }),
        center: v3Clone(sr.center),
        normal: v3Clone(sr.normal),
        color: sr.color,
        bone: sr.bone
      };
    }
    return vOffset;
  }

  // ==========================================================================
  // 3. GEOMETRIC 3D SEAM & GAP FILLER (`GapFiller`)
  // ==========================================================================
  /**
   * Finds the closest point & normal on a target mesh's surface to a query point `q`.
   * Checks triangle vertices + triangle centroids + closest point on each triangle.
   */
  function closestPointOnTriangle(p, a, b, c) {
    var ab = v3Sub(b, a);
    var ac = v3Sub(c, a);
    var ap = v3Sub(p, a);

    var d1 = v3Dot(ab, ap);
    var d2 = v3Dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;

    var bp = v3Sub(p, b);
    var d3 = v3Dot(ab, bp);
    var d4 = v3Dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;

    var vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      var v = d1 / (d1 - d3);
      return v3Add(a, v3Scale(ab, v));
    }

    var cp = v3Sub(p, c);
    var d5 = v3Dot(ab, cp);
    var d6 = v3Dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;

    var vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      var w = d2 / (d2 - d6);
      return v3Add(a, v3Scale(ac, w));
    }

    var va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
      var w2 = (d4 - d3) / ((d4 - d3) + (d5 - d6));
      return v3Add(b, v3Scale(v3Sub(c, b), w2));
    }

    var denom = 1 / (va + vb + vc);
    var vB = vb * denom;
    var wC = vc * denom;
    return v3Add(a, v3Add(v3Scale(ab, vB), v3Scale(ac, wC)));
  }

  function findClosestSurfaceHit(parentMesh, queryPt) {
    var bestDistSq = Infinity;
    var bestPt = queryPt;
    var bestNorm = [0, 1, 0];
    var bestColor = '#546885';
    var verts = parentMesh.vertices;
    var faces = parentMesh.faces;

    for (var i = 0; i < faces.length; i++) {
      var f = faces[i];
      if (f.isSeam) continue;
      var a = verts[f.a], b = verts[f.b], c = verts[f.c];
      var cp = closestPointOnTriangle(queryPt, a, b, c);
      var dx = queryPt[0] - cp[0];
      var dy = queryPt[1] - cp[1];
      var dz = queryPt[2] - cp[2];
      var d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestPt = cp;
        bestNorm = v3Norm(v3Cross(v3Sub(b, a), v3Sub(c, a)));
        bestColor = f.color;
      }
    }
    return {
      point: bestPt,
      normal: bestNorm,
      distance: Math.sqrt(bestDistSq),
      color: bestColor
    };
  }

  /**
   * Aligns two rings of equal length so corresponding vertices have minimal
   * total squared distance (and matching angular direction) — prevents twisted collars!
   */
  function alignRingPairs(mesh, ringA, ringB) {
    var n = ringA.length;
    if (n !== ringB.length || n === 0) return ringB;

    function score(cand) {
      var sum = 0;
      for (var i = 0; i < n; i++) {
        var d = v3Sub(mesh.vertices[ringA[i]], mesh.vertices[cand[i]]);
        sum += v3Dot(d, d);
      }
      return sum;
    }

    var best = ringB;
    var bestScore = Infinity;
    var variants = [ringB, ringB.slice().reverse()];

    for (var v = 0; v < variants.length; v++) {
      var base = variants[v];
      for (var shift = 0; shift < n; shift++) {
        var rotated = new Array(n);
        for (var i = 0; i < n; i++) rotated[i] = base[(i + shift) % n];
        var sc = score(rotated);
        if (sc < bestScore) {
          bestScore = sc;
          best = rotated;
        }
      }
    }
    return best;
  }

  /**
   * GapFiller — eliminates floating seams, pinholes, and harsh cylindrical cuts
   * between any parent and child modular parts in a Spore creature.
   */
  var GapFiller = {
    /**
     * Bridges a child part's `root` seamRing flush into a parent part's hull.
     * Supports:
     *  - `flare`: expands the host ring into a smooth organic deltoid/haunch/collar skirt
     *  - `embedDepth`: tucks host ring slightly inside the parent surface so zero pinholes occur
     *  - `subdivisions`: intermediate loft rings for smooth curved low-poly fillet transition
     *  - `colorBlend`: blends parent coat color smoothly into child root color
     */
    bridgePartToParent: function (targetMesh, childPart, parentPart, opts) {
      var o = opts || {};
      var rootRing = childPart.mesh.seamRings && childPart.mesh.seamRings.root;
      if (!rootRing || !rootRing.indices || rootRing.indices.length < 3) {
        return { filled: false, trianglesAdded: 0, maxGapBefore: 0, maxGapAfter: 0 };
      }

      var flare = o.flare !== undefined ? o.flare : (childPart.seamFlare !== undefined ? childPart.seamFlare : 1.24);
      var embedDepth = o.embedDepth !== undefined ? o.embedDepth : 0.032;
      var subdivisions = Math.max(1, o.subdivisions !== undefined ? o.subdivisions : 2);
      var muscleBulge = o.muscleBulge !== undefined ? o.muscleBulge : 0.025;

      var childIndices = rootRing.indices;
      var n = childIndices.length;
      var childPts = [];
      for (var i = 0; i < n; i++) {
        childPts.push(v3Clone(childPart.mesh.vertices[childIndices[i]]));
      }

      var rootCenter = computeRingCenter(childPart.mesh, childIndices);
      var centerHit = findClosestSurfaceHit(parentPart.mesh, rootCenter);
      var maxGapBefore = 0;

      // Project each child boundary vertex onto parent surface with organic anatomical flare
      var hostPts = [];
      var hostColors = [];
      for (var j = 0; j < n; j++) {
        var cp = childPts[j];
        var radial = v3Sub(cp, rootCenter);
        var flaredQuery = v3Add(rootCenter, v3Scale(radial, flare));
        var hit = findClosestSurfaceHit(parentPart.mesh, flaredQuery);
        var rawHit = findClosestSurfaceHit(parentPart.mesh, cp);
        if (rawHit.distance > maxGapBefore) maxGapBefore = rawHit.distance;

        // Tuck slightly inside parent surface along inward normal so zero crack can ever open
        var embeddedPt = v3Sub(hit.point, v3Scale(hit.normal, embedDepth));
        hostPts.push(embeddedPt);
        hostColors.push(hit.color || parentPart.primaryColor || '#546885');
      }

      // Create lofted collar rings in targetMesh: hostRing -> midRing(s) -> childRing
      var collarRings = [];
      var ringColors = [];
      var childColor = rootRing.color || childPart.primaryColor || '#546885';
      var hostCenter = [0, 0, 0];
      for (var hc = 0; hc < n; hc++) hostCenter = v3Add(hostCenter, hostPts[hc]);
      hostCenter = v3Scale(hostCenter, 1 / n);

      for (var s = 0; s <= subdivisions; s++) {
        var t = s / subdivisions;
        // Smoothstep S-curve for organic fillet profile
        var smoothT = t * t * (3 - 2 * t);
        var bulge = Math.sin(t * Math.PI) * muscleBulge;
        var ringIdxArr = [];
        for (var k = 0; k < n; k++) {
          var pBase = v3Lerp(hostPts[k], childPts[k], smoothT);
          if (bulge > 0) {
            var ringMidCenter = v3Lerp(hostCenter, rootCenter, smoothT);
            var outDir = v3Norm(v3Sub(pBase, ringMidCenter));
            pBase = v3Add(pBase, v3Scale(outDir, bulge));
          }
          ringIdxArr.push(addVertex(targetMesh, pBase));
        }
        collarRings.push(ringIdxArr);
        ringColors.push(t);
      }

      // Verify outward normal orientation on collar faces relative to collar axis
      var axisDir = v3Norm(v3Sub(rootCenter, hostCenter));
      var r0c = computeRingCenter(targetMesh, collarRings[0]);
      var vA = v3Sub(targetMesh.vertices[collarRings[0][0]], r0c);
      var vB = v3Sub(targetMesh.vertices[collarRings[0][1]], r0c);
      var ringCurl = v3Dot(v3Cross(vA, vB), axisDir);
      var flip = ringCurl < 0;

      // Ensure each consecutive ring pair is twist-free
      for (var ar = 1; ar < collarRings.length; ar++) {
        collarRings[ar] = alignRingPairs(targetMesh, collarRings[ar - 1], collarRings[ar]);
      }

      var beforeFaces = targetMesh.faces.length;
      var boneTag = childPart.seamBone || rootRing.bone || 'body';

      loftRingIndices(targetMesh, collarRings, function (segIdx, sideIdx) {
        var blendT = (segIdx + 0.5) / subdivisions;
        var baseHostCol = o.overrideColor || hostColors[sideIdx] || centerHit.color;
        return {
          color: lerpHex(baseHostCol, childColor, blendT * 0.82),
          zone: 'seam_bridge',
          bone: boneTag
        };
      }, {
        capStart: false,
        capEnd: false,
        flipWinding: flip,
        isSeam: true,
        bone: boneTag
      });

      return {
        filled: true,
        childName: childPart.label || childPart.partId,
        parentName: parentPart.label || parentPart.partId,
        trianglesAdded: targetMesh.faces.length - beforeFaces,
        maxGapBefore: Number(maxGapBefore.toFixed(4)),
        maxGapAfter: 0
      };
    },

    /**
     * Runs gap-filling across an entire assembled list of creature parts.
     */
    fillAllGaps: function (combinedMesh, assembledParts, opts) {
      var partByKey = {};
      for (var i = 0; i < assembledParts.length; i++) {
        partByKey[assembledParts[i].instanceKey] = assembledParts[i];
      }

      var report = {
        seamsFilled: 0,
        bridgeTriangles: 0,
        maxGapBefore: 0,
        maxGapAfter: 0,
        details: []
      };

      for (var j = 0; j < assembledParts.length; j++) {
        var child = assembledParts[j];
        if (!child.parentKey || child.noGapFill) continue;
        var parent = partByKey[child.parentKey];
        if (!parent) continue;

        var res = this.bridgePartToParent(combinedMesh, child, parent, {
          flare: child.seamFlare,
          embedDepth: child.seamEmbed !== undefined ? child.seamEmbed : (opts && opts.embedDepth),
          subdivisions: child.seamSubdivisions !== undefined ? child.seamSubdivisions : (opts && opts.subdivisions),
          muscleBulge: child.seamBulge !== undefined ? child.seamBulge : (opts && opts.muscleBulge),
          overrideColor: child.seamColor
        });

        if (res.filled) {
          report.seamsFilled++;
          report.bridgeTriangles += res.trianglesAdded;
          if (res.maxGapBefore > report.maxGapBefore) report.maxGapBefore = res.maxGapBefore;
          report.details.push(res);
        }
      }
      return report;
    }
  };

  // ==========================================================================
  // 4. PARAMETRIC 10,800-PART SPORE CATALOG (`PartCatalog`)
  // ==========================================================================
  // Combinatorial axes per category — every single axis alters real 3D geometry!
  var CATALOG_SPEC = {
    body: {
      prefix: 'body',
      axes: {
        archetype: [
          { key: 'ungulate_sloping', label: 'Sloping Ungulate', len: 1.18, chestH: 0.42, chestW: 0.25, rumpH: 0.30, rumpW: 0.22, slopeY: 0.20, neckLen: 0.92, neckAng: 0.98, sides: 8 },
          { key: 'giraffe_tall',     label: 'Towering Giraffid', len: 1.12, chestH: 0.44, chestW: 0.24, rumpH: 0.28, rumpW: 0.21, slopeY: 0.26, neckLen: 1.42, neckAng: 1.12, sides: 8 },
          { key: 'antelope_sleek',   label: 'Savanna Antelope',  len: 1.10, chestH: 0.34, chestW: 0.20, rumpH: 0.29, rumpW: 0.19, slopeY: 0.08, neckLen: 0.68, neckAng: 0.88, sides: 8 },
          { key: 'sauropod_barrel',  label: 'Sauropod Barrel',   len: 1.50, chestH: 0.56, chestW: 0.40, rumpH: 0.48, rumpW: 0.36, slopeY: 0.10, neckLen: 1.35, neckAng: 0.72, sides: 8 },
          { key: 'theropod_balanced',label: 'Theropod Hunter',   len: 1.24, chestH: 0.36, chestW: 0.24, rumpH: 0.38, rumpW: 0.26, slopeY: -0.04, neckLen: 0.48, neckAng: 0.58, sides: 8 },
          { key: 'feline_lithe',     label: 'Lithe Feline',      len: 1.28, chestH: 0.30, chestW: 0.21, rumpH: 0.27, rumpW: 0.20, slopeY: 0.03, neckLen: 0.34, neckAng: 0.45, sides: 8 },
          { key: 'ursine_heavy',     label: 'Heavy Ursine',      len: 1.30, chestH: 0.48, chestW: 0.36, rumpH: 0.44, rumpW: 0.34, slopeY: 0.06, neckLen: 0.30, neckAng: 0.32, sides: 8 },
          { key: 'canine_deepchest', label: 'Deep-Chest Canine', len: 1.16, chestH: 0.34, chestW: 0.21, rumpH: 0.25, rumpW: 0.18, slopeY: 0.06, neckLen: 0.40, neckAng: 0.65, sides: 8 },
          { key: 'primate_broad',    label: 'Broad Primate',     len: 0.96, chestH: 0.44, chestW: 0.34, rumpH: 0.30, rumpW: 0.26, slopeY: 0.28, neckLen: 0.22, neckAng: 0.85, sides: 8 },
          { key: 'avian_keeled',     label: 'Keeled Avian',      len: 0.92, chestH: 0.36, chestW: 0.24, rumpH: 0.22, rumpW: 0.18, slopeY: 0.10, neckLen: 0.44, neckAng: 0.92, sides: 7 },
          { key: 'serpentine_long',  label: 'Serpentine Coil',   len: 1.95, chestH: 0.19, chestW: 0.19, rumpH: 0.15, rumpW: 0.15, slopeY: 0.00, neckLen: 0.45, neckAng: 0.25, sides: 7 },
          { key: 'amphibian_squat',  label: 'Squat Amphibian',   len: 0.94, chestH: 0.30, chestW: 0.36, rumpH: 0.26, rumpW: 0.30, slopeY: 0.08, neckLen: 0.15, neckAng: 0.20, sides: 8 },
          { key: 'cetacean_torpedo', label: 'Torpedo Leviathan', len: 1.72, chestH: 0.42, chestW: 0.34, rumpH: 0.24, rumpW: 0.20, slopeY: 0.00, neckLen: 0.20, neckAng: 0.05, sides: 8 },
          { key: 'insectoid_thorax', label: 'Segmented Thorax',  len: 1.22, chestH: 0.28, chestW: 0.26, rumpH: 0.34, rumpW: 0.30, slopeY: -0.02, neckLen: 0.24, neckAng: 0.35, sides: 6 },
          { key: 'arachnid_bulge',   label: 'Arachnid Abdomen',  len: 1.14, chestH: 0.22, chestW: 0.24, rumpH: 0.42, rumpW: 0.38, slopeY: -0.06, neckLen: 0.14, neckAng: 0.15, sides: 8 },
          { key: 'chalicothere_hump',label: 'Chalicothere Hump', len: 1.20, chestH: 0.48, chestW: 0.30, rumpH: 0.28, rumpW: 0.24, slopeY: 0.26, neckLen: 0.72, neckAng: 0.90, sides: 8 },
          { key: 'fish_torpedo',     label: 'Basic Torpedo Fish',len: 1.48, chestH: 0.28, chestW: 0.14, rumpH: 0.14, rumpW: 0.07, slopeY: 0.00, neckLen: 0.00, neckAng: 0.00, sides: 8, isFish: true, fishTier: 1 },
          { key: 'fish_streamlined', label: 'Streamlined Fish',  len: 1.58, chestH: 0.30, chestW: 0.15, rumpH: 0.15, rumpW: 0.07, slopeY: 0.01, neckLen: 0.00, neckAng: 0.00, sides: 8, isFish: true, fishTier: 2 },
          { key: 'fish_sail',        label: 'Sail-Crest Fish',   len: 1.66, chestH: 0.34, chestW: 0.17, rumpH: 0.14, rumpW: 0.07, slopeY: 0.02, neckLen: 0.00, neckAng: 0.00, sides: 8, isFish: true, hasSail: true, fishTier: 3 },
          { key: 'fish_deep_reef',   label: 'Deep Reef Fish',    len: 1.38, chestH: 0.44, chestW: 0.15, rumpH: 0.20, rumpW: 0.08, slopeY: 0.03, neckLen: 0.00, neckAng: 0.00, sides: 8, isFish: true, hasSail: true, fishTier: 3 },
          { key: 'fish_shark_hunter',label: 'Apex Hunter Fish',  len: 1.82, chestH: 0.32, chestW: 0.19, rumpH: 0.14, rumpW: 0.08, slopeY: 0.00, neckLen: 0.00, neckAng: 0.00, sides: 8, isFish: true, isApex: true, fishTier: 4 },
          { key: 'fish_armored_dunk',label: 'Armored Placoderm', len: 1.74, chestH: 0.38, chestW: 0.22, rumpH: 0.16, rumpW: 0.09, slopeY: 0.01, neckLen: 0.00, neckAng: 0.00, sides: 8, isFish: true, isApex: true, fishTier: 4 },
          { key: 'cell_single',      label: 'Single Cell',       len: 0.78, chestH: 0.38, chestW: 0.38, rumpH: 0.36, rumpW: 0.36, slopeY: 0.00, neckLen: 0.00, neckAng: 0.00, sides: 8, isCell: true },
          { key: 'cell_colonial',    label: 'Pre-Animal Blob',   len: 1.12, chestH: 0.34, chestW: 0.36, rumpH: 0.30, rumpW: 0.32, slopeY: 0.00, neckLen: 0.00, neckAng: 0.00, sides: 8, isCell: true, isColony: true }
        ],
        posture: [
          { key: 'sloping_withers', label: 'High Withers',   arch: 0.06, slopeMul: 1.25, neckTilt: 0.06 },
          { key: 'level_stride',    label: 'Level Stride',   arch: 0.02, slopeMul: 0.85, neckTilt: 0.00 },
          { key: 'arched_prowl',    label: 'Arched Prowl',   arch: 0.14, slopeMul: 0.95, neckTilt: -0.10 },
          { key: 'swayback_graze',  label: 'Swayback',       arch: -0.07, slopeMul: 1.05, neckTilt: -0.15 },
          { key: 'upright_stature', label: 'Upright Stance', arch: 0.04, slopeMul: 1.55, neckTilt: 0.22 }
        ],
        crossSection: [
          { key: 'compressed_ungulate', label: 'Compressed', wMul: 0.84, hMul: 1.08, keel: 0.10, flatTop: 0.06 },
          { key: 'rounded_barrel',      label: 'Barrel',     wMul: 1.10, hMul: 1.04, keel: 0.00, flatTop: 0.00 },
          { key: 'triangular_keeled',   label: 'Keeled',     wMul: 0.92, hMul: 1.12, keel: 0.22, flatTop: 0.02 },
          { key: 'wide_armored',        label: 'Wide Armored',wMul: 1.24, hMul: 0.90, keel: -0.05, flatTop: 0.16 },
          { key: 'hex_faceted',         label: 'Faceted Hex',wMul: 0.96, hMul: 1.00, keel: 0.06, flatTop: 0.10 }
        ],
        finish: [
          { key: 'saddle_patch',  label: 'Saddle Patch',  hasSaddle: true,  ridge: 0.02, scutes: false },
          { key: 'smooth_coat',   label: 'Smooth Coat',   hasSaddle: false, ridge: 0.00, scutes: false },
          { key: 'dorsal_ridge',  label: 'Dorsal Ridge',  hasSaddle: false, ridge: 0.09, scutes: false },
          { key: 'plated_scutes', label: 'Plated Scutes', hasSaddle: true,  ridge: 0.07, scutes: true  },
          { key: 'ribbed_flank',  label: 'Ribbed Flank',  hasSaddle: false, ridge: 0.04, scutes: true  }
        ]
      }
    },

    head: {
      prefix: 'head',
      axes: {
        archetype: [
          { key: 'ungulate_angular', label: 'Angular Ungulate', len: 0.54, h: 0.20, w: 0.13, snoutTaper: 0.52, noseDrop: -0.08, crownLift: 0.06 },
          { key: 'equine_long',      label: 'Long Equine',      len: 0.62, h: 0.20, w: 0.12, snoutTaper: 0.48, noseDrop: -0.10, crownLift: 0.04 },
          { key: 'cervid_tapered',   label: 'Slender Cervid',   len: 0.48, h: 0.17, w: 0.11, snoutTaper: 0.36, noseDrop: -0.05, crownLift: 0.05 },
          { key: 'bovine_broad',     label: 'Broad Bovine',     len: 0.50, h: 0.24, w: 0.18, snoutTaper: 0.72, noseDrop: -0.09, crownLift: 0.08 },
          { key: 'feline_short',     label: 'Feline Cranium',   len: 0.36, h: 0.21, w: 0.17, snoutTaper: 0.62, noseDrop: -0.03, crownLift: 0.04 },
          { key: 'canine_snout',     label: 'Canine Snout',     len: 0.50, h: 0.19, w: 0.14, snoutTaper: 0.40, noseDrop: -0.02, crownLift: 0.05 },
          { key: 'theropod_boxy',    label: 'Theropod Skull',   len: 0.64, h: 0.28, w: 0.18, snoutTaper: 0.68, noseDrop: 0.00,  crownLift: 0.07 },
          { key: 'raptor_sleek',     label: 'Raptor Wedge',     len: 0.52, h: 0.18, w: 0.12, snoutTaper: 0.34, noseDrop: -0.01, crownLift: 0.03 },
          { key: 'avian_beaked',     label: 'Avian Beak',       len: 0.46, h: 0.17, w: 0.13, snoutTaper: 0.16, noseDrop: -0.07, crownLift: 0.06 },
          { key: 'hadrosaur_crest',  label: 'Duckbill Crest',   len: 0.58, h: 0.22, w: 0.15, snoutTaper: 0.60, noseDrop: -0.06, crownLift: 0.13 },
          { key: 'rhino_heavy',      label: 'Heavy Rhino',      len: 0.60, h: 0.26, w: 0.19, snoutTaper: 0.76, noseDrop: -0.04, crownLift: 0.06 },
          { key: 'camelid_slender',  label: 'Camelid Browser',  len: 0.52, h: 0.18, w: 0.12, snoutTaper: 0.45, noseDrop: -0.06, crownLift: 0.04 },
          { key: 'primate_domed',    label: 'Domed Primate',    len: 0.34, h: 0.24, w: 0.19, snoutTaper: 0.74, noseDrop: -0.02, crownLift: 0.09 },
          { key: 'serpent_wedge',    label: 'Viper Wedge',      len: 0.48, h: 0.14, w: 0.17, snoutTaper: 0.35, noseDrop: 0.00,  crownLift: 0.02 },
          { key: 'shark_pointed',    label: 'Shark Torpedo',    len: 0.58, h: 0.20, w: 0.18, snoutTaper: 0.20, noseDrop: 0.02,  crownLift: 0.03 },
          { key: 'insect_mandible',  label: 'Insectoid Head',   len: 0.36, h: 0.20, w: 0.20, snoutTaper: 0.46, noseDrop: -0.08, crownLift: 0.05 }
        ],
        crown: [
          { key: 'copper_crest_cap', label: 'Copper Crown Cap', hasCap: true,  dome: 0.04, ridge: 0.02, frill: 0.00 },
          { key: 'flat_cap',         label: 'Flat Crown',       hasCap: true,  dome: 0.00, ridge: 0.00, frill: 0.00 },
          { key: 'domed_brow',       label: 'Domed Brow',       hasCap: false, dome: 0.07, ridge: 0.01, frill: 0.00 },
          { key: 'ridged_casque',    label: 'Ridged Casque',    hasCap: true,  dome: 0.05, ridge: 0.08, frill: 0.00 },
          { key: 'flared_frill',     label: 'Flared Frill',     hasCap: true,  dome: 0.03, ridge: 0.03, frill: 0.14 }
        ],
        muzzle: [
          { key: 'blunt_grazer',    label: 'Blunt Grazer',    lenMul: 1.00, tipW: 1.00, jawDepth: 1.00 },
          { key: 'tapered_browser', label: 'Tapered Browser', lenMul: 1.12, tipW: 0.76, jawDepth: 0.88 },
          { key: 'deep_crusher',    label: 'Deep Crusher',    lenMul: 0.94, tipW: 1.18, jawDepth: 1.24 },
          { key: 'pointed_snapper', label: 'Pointed Snapper', lenMul: 1.22, tipW: 0.58, jawDepth: 0.84 },
          { key: 'narrow_forager',  label: 'Narrow Forager',  lenMul: 1.06, tipW: 0.68, jawDepth: 0.78 }
        ],
        cheek: [
          { key: 'sleek_cheek',  label: 'Sleek Cheek',  flare: 1.00, earSize: 0.00 },
          { key: 'flared_jaw',   label: 'Flared Jaw',   flare: 1.18, earSize: 0.00 },
          { key: 'eared_alert',  label: 'Alert Ears',   flare: 1.04, earSize: 0.12 },
          { key: 'plated_cheek', label: 'Plated Cheek', flare: 1.14, earSize: 0.06 }
        ]
      }
    },

    horn: {
      prefix: 'horn',
      axes: {
        archetype: [
          { key: 'nasal_needle_twin',  label: 'Twin Nasal Needles', len: 0.48, baseR: 0.028, curve: 0.02,  dir: [0.98, 0.14, 0.08],  branch: false, dorsal: false },
          { key: 'oryx_straight',      label: 'Oryx Lance',         len: 0.62, baseR: 0.036, curve: -0.04, dir: [-0.45, 0.88, 0.12], branch: false, dorsal: false },
          { key: 'gazelle_lyre',       label: 'Lyre Horns',         len: 0.44, baseR: 0.032, curve: 0.14,  dir: [-0.20, 0.94, 0.25], branch: false, dorsal: false },
          { key: 'bull_swept',         label: 'Swept Bull Horn',    len: 0.50, baseR: 0.055, curve: 0.20,  dir: [0.22, 0.55, 0.80],  branch: false, dorsal: false },
          { key: 'ram_spiral',         label: 'Spiral Ram Horn',    len: 0.54, baseR: 0.062, curve: 0.34,  dir: [-0.30, 0.45, 0.84], branch: false, dorsal: false },
          { key: 'rhino_blade',        label: 'Rhino Nasal Blade',  len: 0.38, baseR: 0.065, curve: -0.10, dir: [0.40, 0.91, 0.00],  branch: false, dorsal: false },
          { key: 'unicorn_lance',      label: 'Unicorn Spire',      len: 0.66, baseR: 0.042, curve: 0.00,  dir: [0.68, 0.73, 0.00],  branch: false, dorsal: false },
          { key: 'stag_branched',      label: 'Branched Antler',    len: 0.56, baseR: 0.036, curve: 0.10,  dir: [-0.15, 0.90, 0.38], branch: true,  dorsal: false },
          { key: 'moose_palm',         label: 'Palmated Antler',    len: 0.52, baseR: 0.055, curve: 0.12,  dir: [-0.10, 0.68, 0.72], branch: true,  dorsal: false },
          { key: 'ceratops_brow',      label: 'Ceratops Brow Horn', len: 0.58, baseR: 0.052, curve: 0.08,  dir: [0.85, 0.48, 0.20],  branch: false, dorsal: false },
          { key: 'ibex_scimitar',      label: 'Ibex Scimitar',      len: 0.64, baseR: 0.048, curve: -0.26, dir: [-0.55, 0.80, 0.18], branch: false, dorsal: false },
          { key: 'kudu_corkscrew',     label: 'Kudu Twist',         len: 0.68, baseR: 0.040, curve: 0.22,  dir: [-0.28, 0.92, 0.26], branch: false, dorsal: false },
          { key: 'tusks_forward',      label: 'Ivory Tusks',        len: 0.54, baseR: 0.044, curve: 0.18,  dir: [0.92, -0.18, 0.18], branch: false, dorsal: false },
          { key: 'crown_spikes',       label: 'Crown Spikes',       len: 0.26, baseR: 0.040, curve: 0.00,  dir: [-0.35, 0.88, 0.28], branch: false, dorsal: false },
          { key: 'dorsal_withers',     label: 'Withers Fin Spike',  len: 0.30, baseR: 0.072, curve: -0.04, dir: [-0.24, 0.97, 0.00], branch: false, dorsal: true  },
          { key: 'spine_ridge_studs',  label: 'Spine Ridge Studs',  len: 0.08, baseR: 0.026, curve: -0.01, dir: [-0.12, 0.99, 0.00], branch: false, dorsal: true  },
          // === 600 NEW 3D HEAD FEATHER CRESTS (horn_1601..horn_2200 — APPENDED SO EXISTING IDs NEVER SHIFT!) ===
          { key: 'cockatoo_head_feathers', label: 'Cockatoo Head Feathers',    len: 0.56, baseR: 0.030, curve: -0.28, dir: [ 0.15, 0.96, 0.00], branch: false, dorsal: false, isFeather: true, featherStyle: 'cockatoo',  midlineFeather: true  },
          { key: 'raptor_head_plumes',     label: 'Raptor Swept Head Feathers',len: 0.58, baseR: 0.028, curve: -0.22, dir: [-0.62, 0.78, 0.00], branch: false, dorsal: false, isFeather: true, featherStyle: 'raptor',    midlineFeather: true  },
          { key: 'peacock_crown_feathers', label: 'Peacock Crown Feathers',    len: 0.48, baseR: 0.022, curve: -0.10, dir: [ 0.08, 0.98, 0.00], branch: false, dorsal: false, isFeather: true, featherStyle: 'peacock',   midlineFeather: true  },
          { key: 'phoenix_flame_feathers', label: 'Phoenix Flowing Feathers',  len: 0.76, baseR: 0.032, curve: -0.34, dir: [-0.52, 0.84, 0.00], branch: false, dorsal: false, isFeather: true, featherStyle: 'phoenix',   midlineFeather: true  },
          { key: 'secretary_head_quills',  label: 'Secretary Bird Head Quills',len: 0.62, baseR: 0.024, curve: -0.14, dir: [-0.74, 0.66, 0.00], branch: false, dorsal: false, isFeather: true, featherStyle: 'secretary', midlineFeather: true  },
          { key: 'harpy_double_plumes',    label: 'Harpy Twin Head Feathers',  len: 0.46, baseR: 0.030, curve: -0.18, dir: [-0.25, 0.88, 0.36], branch: false, dorsal: false, isFeather: true, featherStyle: 'harpy',     midlineFeather: false }
        ],
        sweep: [
          { key: 'straight_forward', label: 'Straight',    pitchD: 0.00, yawD: 0.00, curveMul: 0.25 },
          { key: 'upswept',          label: 'Upswept',     pitchD: 0.26, yawD: 0.00, curveMul: 1.15 },
          { key: 'backswept',        label: 'Backswept',   pitchD: -0.22, yawD: 0.00, curveMul: 1.25 },
          { key: 'inward_hook',      label: 'Inward Hook', pitchD: 0.10, yawD: -0.22, curveMul: 1.40 },
          { key: 'flared_wide',      label: 'Flared Wide', pitchD: 0.08, yawD: 0.30, curveMul: 0.90 }
        ],
        section: [
          { key: 'smooth_cone',  label: 'Smooth Cone',  sides: 6, ringRib: 0.00, flatRatio: 1.00 },
          { key: 'faceted_hex',  label: 'Faceted Hex',  sides: 5, ringRib: 0.00, flatRatio: 0.92 },
          { key: 'ringed_annuli',label: 'Ringed Bone',  sides: 6, ringRib: 0.16, flatRatio: 1.00 },
          { key: 'fluted_blade', label: 'Fluted Blade', sides: 6, ringRib: 0.04, flatRatio: 0.56 },
          { key: 'ridged_bone',  label: 'Ridged Horn',  sides: 5, ringRib: 0.12, flatRatio: 0.80 }
        ],
        tier: [
          { key: 'short_stub',     label: 'Short',    lenMul: 0.62, rMul: 0.88 },
          { key: 'medium_spear',   label: 'Medium',   lenMul: 0.86, rMul: 1.00 },
          { key: 'long_needle',    label: 'Long',     lenMul: 1.05, rMul: 0.96 },
          { key: 'colossal_lance', label: 'Colossal', lenMul: 1.38, rMul: 1.22 }
        ]
      }
    },

    leg: {
      prefix: 'leg',
      axes: {
        archetype: [
          { key: 'ungulate_tall_fore',  label: 'Tall Ungulate Foreleg', totalH: 1.26, upperR: 0.135, midR: 0.074, lowerR: 0.056, kneeX: 0.02,  hockX: -0.02, kind: 'fore' },
          { key: 'ungulate_angled_hind',label: 'Angled Ungulate Hind',  totalH: 1.26, upperR: 0.168, midR: 0.090, lowerR: 0.058, kneeX: 0.10,  hockX: -0.18, kind: 'hind' },
          { key: 'giraffe_stilt',       label: 'Giraffe Stilt Leg',     totalH: 1.56, upperR: 0.125, midR: 0.068, lowerR: 0.050, kneeX: 0.03,  hockX: -0.04, kind: 'fore' },
          { key: 'deer_slender',        label: 'Slender Cervid Leg',    totalH: 1.18, upperR: 0.115, midR: 0.058, lowerR: 0.044, kneeX: 0.05,  hockX: -0.14, kind: 'hind' },
          { key: 'equine_muscular',     label: 'Equine Runner',         totalH: 1.22, upperR: 0.155, midR: 0.082, lowerR: 0.056, kneeX: 0.04,  hockX: -0.12, kind: 'hind' },
          { key: 'elephant_pillar',     label: 'Titan Pillar Leg',      totalH: 1.20, upperR: 0.210, midR: 0.175, lowerR: 0.165, kneeX: 0.01,  hockX: 0.00,  kind: 'fore' },
          { key: 'feline_digitigrade',  label: 'Feline Prowler Leg',    totalH: 0.96, upperR: 0.145, midR: 0.088, lowerR: 0.064, kneeX: 0.09,  hockX: -0.14, kind: 'hind' },
          { key: 'canine_runner',       label: 'Canine Sprinter',       totalH: 1.02, upperR: 0.130, midR: 0.072, lowerR: 0.052, kneeX: 0.06,  hockX: -0.13, kind: 'hind' },
          { key: 'theropod_raptor',     label: 'Theropod Strider',      totalH: 1.18, upperR: 0.185, midR: 0.100, lowerR: 0.066, kneeX: 0.15,  hockX: -0.20, kind: 'hind' },
          { key: 'kangaroo_spring',     label: 'Macropod Spring Leg',   totalH: 1.04, upperR: 0.175, midR: 0.086, lowerR: 0.058, kneeX: 0.18,  hockX: -0.22, kind: 'hind' },
          { key: 'bear_plantigrade',    label: 'Ursine Heavy Leg',      totalH: 0.94, upperR: 0.180, midR: 0.135, lowerR: 0.110, kneeX: 0.04,  hockX: -0.05, kind: 'fore' },
          { key: 'reptile_sprawling',   label: 'Sprawling Reptile',     totalH: 0.68, upperR: 0.120, midR: 0.085, lowerR: 0.065, kneeX: 0.12,  hockX: 0.08,  kind: 'sprawl' },
          { key: 'insect_jointed',      label: 'Chitin Jointed Leg',    totalH: 0.92, upperR: 0.068, midR: 0.048, lowerR: 0.026, kneeX: 0.16,  hockX: -0.10, kind: 'sprawl' },
          { key: 'crab_armored',        label: 'Armored Crustacean',    totalH: 0.78, upperR: 0.095, midR: 0.070, lowerR: 0.036, kneeX: 0.18,  hockX: -0.06, kind: 'sprawl' },
          { key: 'avian_talon',         label: 'Avian Perch Leg',       totalH: 0.88, upperR: 0.105, midR: 0.052, lowerR: 0.036, kneeX: 0.08,  hockX: -0.16, kind: 'hind' },
          // NEW REPTILE & LOW-SIDE LIZARD LEG DIVERSITY (APPENDED SO EXISTING IDs NEVER SHIFT!)
          { key: 'lizard_side_sprawl',  label: 'Low Side-Splayed Lizard Leg', totalH: 0.62, upperR: 0.105, midR: 0.074, lowerR: 0.052, kneeX: 0.10,  hockX: 0.06,  kind: 'lizard_sprawl', outZ: 0.42, mountDropY: -0.13, lizardToes: 3, webbed: false },
          { key: 'gecko_webbed_sprawl', label: 'Gecko Webbed Lizard Leg',     totalH: 0.78, upperR: 0.088, midR: 0.064, lowerR: 0.044, kneeX: 0.08,  hockX: 0.04,  kind: 'lizard_sprawl', outZ: 0.46, mountDropY: -0.10, lizardToes: 3, webbed: true  },
          { key: 'monitor_reptile_leg', label: 'Monitor Reptile Clawed Leg',  totalH: 0.70, upperR: 0.128, midR: 0.088, lowerR: 0.062, kneeX: 0.12,  hockX: 0.05,  kind: 'lizard_sprawl', outZ: 0.38, mountDropY: -0.12, lizardToes: 4, webbed: false },
          { key: 'salamander_low_leg',  label: 'Low Ground-Hug Reptile Leg',  totalH: 0.46, upperR: 0.096, midR: 0.068, lowerR: 0.048, kneeX: 0.10,  hockX: 0.06,  kind: 'lizard_sprawl', outZ: 0.34, mountDropY: -0.16, lizardToes: 4, webbed: true  },
          { key: 'iguana_climber_leg',  label: 'Sprawled Iguana Lizard Leg',  totalH: 0.84, upperR: 0.100, midR: 0.070, lowerR: 0.048, kneeX: 0.11,  hockX: 0.03,  kind: 'lizard_sprawl', outZ: 0.40, mountDropY: -0.08, lizardToes: 4, webbed: false },
          { key: 'caiman_low_reptile',  label: 'Heavy Low Caiman Reptile Leg',totalH: 0.54, upperR: 0.140, midR: 0.100, lowerR: 0.072, kneeX: 0.09,  hockX: 0.04,  kind: 'lizard_sprawl', outZ: 0.36, mountDropY: -0.15, lizardToes: 4, webbed: true  },
          // NEW SQUATTED LIZARD & SQUATTED NORMAL LEG DIVERSITY (leg_2521..leg_3000 — APPENDED SO EXISTING IDs NEVER SHIFT!)
          { key: 'lizard_squat_low',     label: 'Squatted Low Lizard Leg',      totalH: 0.44, upperR: 0.108, midR: 0.076, lowerR: 0.052, kneeX: 0.16,  hockX: 0.10,  kind: 'lizard_squat',  outZ: 0.44, kneeLift: 0.14, mountDropY: -0.16, lizardToes: 3, webbed: true  },
          { key: 'monitor_squat_crouch', label: 'Squatted Monitor Reptile Leg', totalH: 0.50, upperR: 0.132, midR: 0.092, lowerR: 0.064, kneeX: 0.14,  hockX: 0.06,  kind: 'lizard_squat',  outZ: 0.42, kneeLift: 0.10, mountDropY: -0.15, lizardToes: 4, webbed: false },
          { key: 'normal_squat_fore',    label: 'Squatted Croucher Leg (Fore)', totalH: 0.58, upperR: 0.145, midR: 0.092, lowerR: 0.064, kneeX: -0.22, hockX: 0.12,  kind: 'normal_squat',  mountDropY: -0.10, bendAmt: 0.24 },
          { key: 'normal_squat_hind',    label: 'Squatted Prowler Leg (Hind)',  totalH: 0.60, upperR: 0.162, midR: 0.096, lowerR: 0.064, kneeX: 0.26,  hockX: -0.22, kind: 'normal_squat',  mountDropY: -0.12, bendAmt: 0.30 }
        ],
        foot: [
          { key: 'cloven_hoof',    label: 'Cloven Hoof',    hoofH: 0.11, hoofW: 1.15, claws: 0 },
          { key: 'solid_hoof',     label: 'Solid Hoof',     hoofH: 0.12, hoofW: 1.24, claws: 0 },
          { key: 'padded_paw',     label: 'Padded Paw',     hoofH: 0.09, hoofW: 1.38, claws: 3 },
          { key: 'sickle_claw',    label: 'Sickle Talon',   hoofH: 0.10, hoofW: 1.22, claws: 3 },
          { key: 'three_toed_pad', label: 'Three-Toed Foot',hoofH: 0.11, hoofW: 1.48, claws: 3 },
          { key: 'hooked_talon',   label: 'Raptor Talon',   hoofH: 0.09, hoofW: 1.30, claws: 3 }
        ],
        pattern: [
          { key: 'okapi_stripes',  label: 'Okapi Banded',   bands: 5, bandStart: 0.24 },
          { key: 'solid',          label: 'Solid Coat',     bands: 0, bandStart: 1.00 },
          { key: 'zebra_bands',    label: 'Full Zebra',     bands: 7, bandStart: 0.08 },
          { key: 'socked_ankles',  label: 'Dark Socks',     bands: 1, bandStart: 0.72 },
          { key: 'spotted_knees',  label: 'Banded Knees',   bands: 3, bandStart: 0.35 }
        ],
        build: [
          { key: 'gracile',     label: 'Gracile',     rMul: 0.82, hMul: 1.06 },
          { key: 'athletic',    label: 'Athletic',    rMul: 1.00, hMul: 1.00 },
          { key: 'muscular',    label: 'Muscular',    rMul: 1.20, hMul: 0.96 },
          { key: 'heavy_titan', label: 'Titan Heavy', rMul: 1.42, hMul: 0.92 }
        ]
      }
    },

    arm: {
      prefix: 'arm',
      axes: {
        archetype: [
          { key: 'primate_reach',    label: 'Primate Arm',       len: 0.88, r: 0.092, isWing: false, isFin: false },
          { key: 'raptor_grasper',   label: 'Raptor Forearm',    len: 0.56, r: 0.068, isWing: false, isFin: false },
          { key: 'mantis_scythe',    label: 'Mantis Scythe',     len: 0.78, r: 0.060, isWing: false, isFin: false },
          { key: 'bear_swiper',      label: 'Ursine Forearm',    len: 0.82, r: 0.132, isWing: false, isFin: false },
          { key: 'gorilla_knuckle',  label: 'Knuckle-Walker Arm',len: 0.98, r: 0.125, isWing: false, isFin: false },
          { key: 'crab_pincer',      label: 'Armored Pincer',    len: 0.72, r: 0.105, isWing: false, isFin: false },
          { key: 'feathered_wing',   label: 'Feathered Wing',    len: 1.32, r: 0.075, isWing: true,  isFin: false },
          { key: 'bat_membranous',   label: 'Membranous Wing',   len: 1.38, r: 0.065, isWing: true,  isFin: false },
          { key: 'dragon_spined',    label: 'Dragon Wing',       len: 1.54, r: 0.082, isWing: true,  isFin: false },
          { key: 'insect_gossamer',  label: 'Gossamer Wing',     len: 1.08, r: 0.042, isWing: true,  isFin: false },
          { key: 'flipper_pectoral', label: 'Pectoral Flipper',  len: 0.84, r: 0.095, isWing: false, isFin: true  },
          { key: 'manta_fin',        label: 'Manta Wing Fin',    len: 1.24, r: 0.080, isWing: false, isFin: true  },
          { key: 'tendril_whip',     label: 'Prehensile Tendril',len: 0.96, r: 0.056, isWing: false, isFin: false },
          { key: 'spined_blade_arm', label: 'Blade Forelimb',    len: 0.80, r: 0.086, isWing: false, isFin: false },
          // === 1,000 NEW 3D CLAW PARTS (10 ICONIC ARCHETYPES x 100 VARIANTS = arm_1401..arm_2400; APPENDED SO EXISTING IDs NEVER SHIFT!) ===
          { key: 'therizino_scythe_claw',  label: 'Therizinosaurus Scythe Claw',  len: 0.96, r: 0.084, isWing: false, isFin: false, isClaw: true, clawStyle: 'therizino', clawLen: 0.92, clawCount: 3, curve: 0.42 },
          { key: 'raptor_sickle_claw',     label: 'Raptor Sickle-Hook Claw',      len: 0.72, r: 0.072, isWing: false, isFin: false, isClaw: true, clawStyle: 'sickle',    clawLen: 0.56, clawCount: 3, curve: 0.65 },
          { key: 'mantis_raptorial_claw',  label: 'Mantis Raptorial Scythe Claw', len: 0.88, r: 0.064, isWing: false, isFin: false, isClaw: true, clawStyle: 'mantis',    clawLen: 0.78, clawCount: 1, curve: 0.55 },
          { key: 'sloth_megatherium_claw', label: 'Giant Sloth Hook Claw',        len: 0.92, r: 0.112, isWing: false, isFin: false, isClaw: true, clawStyle: 'sloth',     clawLen: 0.66, clawCount: 3, curve: 0.72 },
          { key: 'mole_digger_claw',       label: 'Giant Mole Spade Claw',        len: 0.68, r: 0.118, isWing: false, isFin: false, isClaw: true, clawStyle: 'spade',     clawLen: 0.44, clawCount: 5, curve: 0.28 },
          { key: 'crab_crusher_claw',      label: 'Colossal Crab Pincer Claw',    len: 0.82, r: 0.115, isWing: false, isFin: false, isClaw: true, clawStyle: 'pincer',    clawLen: 0.54, clawCount: 2, curve: 0.35 },
          { key: 'bear_slasher_claw',      label: 'Grizzly Apex Slasher Claw',    len: 0.86, r: 0.130, isWing: false, isFin: false, isClaw: true, clawStyle: 'slasher',   clawLen: 0.48, clawCount: 5, curve: 0.52 },
          { key: 'dragon_talon_claw',      label: 'Dragon Quad-Talon Claw',       len: 0.90, r: 0.096, isWing: false, isFin: false, isClaw: true, clawStyle: 'dragon',    clawLen: 0.62, clawCount: 4, curve: 0.58 },
          { key: 'pangolin_ripper_claw',   label: 'Pangolin Termite-Ripper Claw', len: 0.78, r: 0.102, isWing: false, isFin: false, isClaw: true, clawStyle: 'ripper',    clawLen: 0.68, clawCount: 3, curve: 0.60 },
          { key: 'scorpion_snare_claw',    label: 'Scorpion Snare Pincer Claw',   len: 0.94, r: 0.088, isWing: false, isFin: false, isClaw: true, clawStyle: 'scorpion',  clawLen: 0.62, clawCount: 2, curve: 0.40 }
        ],
        tip: [
          { key: 'three_claw',      label: '3-Claw Hand',    fingers: 3, spread: 0.22 },
          { key: 'five_finger',     label: '5-Finger Hand',  fingers: 4, spread: 0.28 },
          { key: 'pincer_blade',    label: 'Pincer Blade',   fingers: 2, spread: 0.34 },
          { key: 'hoofed_knuckle',  label: 'Armored Fist',   fingers: 1, spread: 0.10 },
          { key: 'feathered_pinion',label: 'Pinion Tip',     fingers: 3, spread: 0.42 }
        ],
        posture: [
          { key: 'relaxed',         label: 'Relaxed',        bend: 0.35, lift: -0.25 },
          { key: 'forward_reach',   label: 'Forward Reach',  bend: 0.55, lift: 0.10 },
          { key: 'folded_back',     label: 'Folded Back',    bend: 0.85, lift: 0.05 },
          { key: 'spread_wide',     label: 'Spread Wide',    bend: 0.15, lift: 0.32 },
          { key: 'defensive_guard', label: 'Guard Stance',   bend: 0.72, lift: 0.24 }
        ],
        detail: [
          { key: 'smooth',         label: 'Smooth',         band: false, spikes: false },
          { key: 'braced_forearm', label: 'Braced',         band: false, spikes: true  },
          { key: 'spined_elbow',   label: 'Spined Elbow',   band: true,  spikes: true  },
          { key: 'banded_pattern', label: 'Striped Bands',  band: true,  spikes: false }
        ]
      }
    },

    eye: {
      prefix: 'eye',
      axes: {
        archetype: [
          { key: 'ungulate_brow_almond', label: 'Ungulate Brow Eye',   r: 0.044, stretchX: 1.24, stretchY: 0.86, stalk: 0.00 },
          { key: 'predator_slit',        label: 'Predator Slit Eye',   r: 0.042, stretchX: 1.32, stretchY: 0.78, stalk: 0.00 },
          { key: 'round_glossy',         label: 'Round Glossy Eye',    r: 0.048, stretchX: 1.00, stretchY: 1.00, stalk: 0.00 },
          { key: 'avian_keen',           label: 'Keen Avian Eye',      r: 0.046, stretchX: 1.08, stretchY: 0.96, stalk: 0.00 },
          { key: 'insect_compound',      label: 'Compound Facet Eye',  r: 0.062, stretchX: 1.15, stretchY: 1.22, stalk: 0.00 },
          { key: 'stalked_crab',         label: 'Stalked Eye',         r: 0.040, stretchX: 1.00, stretchY: 1.00, stalk: 0.14 },
          { key: 'deep_armored',         label: 'Armored Deep Eye',    r: 0.038, stretchX: 1.18, stretchY: 0.74, stalk: 0.00 },
          { key: 'glowing_biolum',       label: 'Bioluminescent Orb',  r: 0.050, stretchX: 1.04, stretchY: 1.04, stalk: 0.00 },
          { key: 'reptile_hooded',       label: 'Hooded Reptile Eye',  r: 0.044, stretchX: 1.20, stretchY: 0.82, stalk: 0.00 },
          { key: 'mammalian_gentle',     label: 'Gentle Herbivore Eye',r: 0.046, stretchX: 1.16, stretchY: 0.92, stalk: 0.00 },
          { key: 'nocturnal_large',      label: 'Nocturnal Wide Eye',  r: 0.058, stretchX: 1.05, stretchY: 1.05, stalk: 0.00 },
          { key: 'abyssal_lens',         label: 'Abyssal Lens Eye',    r: 0.054, stretchX: 1.00, stretchY: 1.00, stalk: 0.04 }
        ],
        brow: [
          { key: 'warm_brow_patch', label: 'Warm Brow Wrap', browR: 1.52, depth: 0.020 },
          { key: 'heavy_ridge',     label: 'Heavy Brow Ridge',browR: 1.65, depth: 0.032 },
          { key: 'sleek_flush',     label: 'Flush Orbit',    browR: 1.20, depth: 0.012 },
          { key: 'ringed_socket',   label: 'Ringed Socket',  browR: 1.40, depth: 0.024 },
          { key: 'crested_orbit',   label: 'Crested Orbit',  browR: 1.58, depth: 0.028 }
        ],
        pupil: [
          { key: 'round_catchlight',    label: 'Bright Catchlight', glint: 0.34, unlit: true },
          { key: 'horizontal_ungulate', label: 'Ungulate Glint',    glint: 0.28, unlit: true },
          { key: 'vertical_slit',       label: 'Slit Glint',        glint: 0.22, unlit: true },
          { key: 'starburst_glow',      label: 'Luminous Glow',     glint: 0.44, unlit: true },
          { key: 'solid_obsidian',      label: 'Obsidian Gloss',    glint: 0.26, unlit: true }
        ],
        iris: [
          { key: 'obsidian_gloss', label: 'Obsidian Navy',  hex: '#111624' },
          { key: 'amber_gold',     label: 'Amber Gold',     hex: '#d97706' },
          { key: 'emerald_jade',   label: 'Emerald Jade',   hex: '#10b981' },
          { key: 'ice_cyan',       label: 'Glacial Cyan',   hex: '#38bdf8' }
        ]
      }
    },

    tail: {
      prefix: 'tail',
      axes: {
        archetype: [
          { key: 'ungulate_short_stub', label: 'Short Ungulate Stub',  len: 0.19, baseR: 0.052, tipR: 0.016, club: 0, fluke: 0 },
          { key: 'deer_flag',           label: 'Deer Flag Tail',       len: 0.28, baseR: 0.064, tipR: 0.022, club: 0, fluke: 0 },
          { key: 'horse_flowing',       label: 'Flowing Brush Tail',   len: 0.68, baseR: 0.058, tipR: 0.044, club: 0, fluke: 0 },
          { key: 'lion_tufted',         label: 'Tufted Savanna Tail',  len: 0.86, baseR: 0.046, tipR: 0.054, club: 1, fluke: 0 },
          { key: 'wolf_plume',          label: 'Plumed Tail',          len: 0.64, baseR: 0.072, tipR: 0.032, club: 0, fluke: 0 },
          { key: 'theropod_balance',    label: 'Theropod Countertail', len: 1.34, baseR: 0.145, tipR: 0.022, club: 0, fluke: 0 },
          { key: 'sauropod_whip',       label: 'Sauropod Whip Tail',   len: 1.65, baseR: 0.135, tipR: 0.014, club: 0, fluke: 0 },
          { key: 'ankylo_club',         label: 'Ankylosaur Club',      len: 1.05, baseR: 0.095, tipR: 0.135, club: 2, fluke: 0 },
          { key: 'stego_thagomizer',    label: 'Thagomizer Spiked',    len: 1.12, baseR: 0.105, tipR: 0.030, club: 3, fluke: 0 },
          { key: 'scorpion_stinger',    label: 'Arched Stinger Tail',  len: 0.98, baseR: 0.068, tipR: 0.014, club: 0, fluke: 0 },
          { key: 'shark_caudal',        label: 'Shark Caudal Fin',     len: 0.88, baseR: 0.110, tipR: 0.022, club: 0, fluke: 1 },
          { key: 'whale_fluke',         label: 'Cetacean Fluke',       len: 0.96, baseR: 0.115, tipR: 0.028, club: 0, fluke: 2 }
        ],
        posture: [
          { key: 'tucked_down',    label: 'Tucked Down',    pitch: -0.92, droop: -0.18 },
          { key: 'level_straight', label: 'Level',          pitch: -0.12, droop: -0.05 },
          { key: 'arched_high',    label: 'Arched High',    pitch: 0.45,  droop: 0.12  },
          { key: 'curled_tip',     label: 'Curled Tip',     pitch: 0.15,  droop: 0.28  },
          { key: 'sweeping_s',     label: 'S-Curve Sweep',  pitch: -0.20, droop: 0.16  }
        ],
        coating: [
          { key: 'faceted_taper', label: 'Smooth Taper', bands: false, ridge: false },
          { key: 'tufted_end',    label: 'Tufted Tip',   bands: false, ridge: false },
          { key: 'plated_top',    label: 'Plated Ridge', bands: false, ridge: true  },
          { key: 'striped_rings', label: 'Ringed Bands', bands: true,  ridge: false },
          { key: 'finned_keel',   label: 'Keeled Fin',   bands: true,  ridge: true  }
        ],
        lengthTier: [
          { key: 'stubby',     label: 'Stubby', lenMul: 0.88, rMul: 0.96 },
          { key: 'medium',     label: 'Medium', lenMul: 1.00, rMul: 1.00 },
          { key: 'long',       label: 'Long',   lenMul: 1.24, rMul: 1.06 },
          { key: 'whip_giant', label: 'Giant',  lenMul: 1.52, rMul: 1.15 }
        ]
      }
    },

    neck: {
      prefix: 'neck',
      axes: {
        archetype: [
          { key: 'ungulate_sloping', label: 'Sloping Ungulate Neck', len: 0.78, ang: 1.02, baseR: 0.17, tipR: 0.10, curve: -0.06 },
          { key: 'giraffe_tall',     label: 'Towering Giraffe Neck', len: 1.24, ang: 1.16, baseR: 0.16, tipR: 0.09, curve: -0.04 },
          { key: 'muscular_short',   label: 'Thick Muscular Neck',   len: 0.34, ang: 0.48, baseR: 0.19, tipR: 0.15, curve:  0.00 },
          { key: 'swan_curved',      label: 'Swan S-Curve Neck',     len: 0.92, ang: 1.08, baseR: 0.12, tipR: 0.07, curve: -0.14 },
          { key: 'serpent_long',     label: 'Serpent Coil Neck',     len: 1.10, ang: 0.62, baseR: 0.11, tipR: 0.08, curve:  0.12 },
          { key: 'theropod_s_curve', label: 'Theropod Hunter Neck',  len: 0.56, ang: 0.74, baseR: 0.16, tipR: 0.11, curve: -0.10 },
          { key: 'burrower_compact', label: 'Compact Burrower Neck', len: 0.24, ang: 0.22, baseR: 0.16, tipR: 0.13, curve:  0.00 },
          { key: 'avian_slender',    label: 'Slender Avian Neck',    len: 0.62, ang: 0.96, baseR: 0.11, tipR: 0.07, curve: -0.08 },
          { key: 'armored_plated',   label: 'Armored Plated Neck',   len: 0.52, ang: 0.64, baseR: 0.19, tipR: 0.13, curve:  0.02, plated: true },
          { key: 'frilled_throat',   label: 'Dewlap Throat Neck',    len: 0.68, ang: 0.88, baseR: 0.18, tipR: 0.11, curve: -0.04, dewlap: true }
        ],
        lengthTier: [
          { key: 'very_short', label: 'Short',  lenMul: 0.65 },
          { key: 'compact',    label: 'Compact',lenMul: 0.85 },
          { key: 'standard',   label: 'Medium', lenMul: 1.00 },
          { key: 'elongated',  label: 'Long',   lenMul: 1.24 },
          { key: 'colossal',   label: 'Giant',  lenMul: 1.50 }
        ],
        thickness: [
          { key: 'slender', label: 'Slender', rMul: 0.78 },
          { key: 'normal',  label: 'Balanced',rMul: 1.00 },
          { key: 'thick',   label: 'Thick',   rMul: 1.22 },
          { key: 'heavy',   label: 'Heavy',   rMul: 1.42 }
        ],
        posture: [
          { key: 'forward',  label: 'Forward',  angOff: -0.22 },
          { key: 'natural',  label: 'Natural',  angOff:  0.00 },
          { key: 'upright',  label: 'Upright',  angOff:  0.22 }
        ]
      }
    },

    ear: {
      prefix: 'ear',
      axes: {
        archetype: [
          { key: 'pointed_mammal', label: 'Pointed Mammal Ear',  len: 0.14, w: 0.042, t: 0.022, dir: [-0.25, 0.88, 0.40], droop: 0.00 },
          { key: 'shrew_rounded',  label: 'Small Shrew Ear',     len: 0.08, w: 0.044, t: 0.020, dir: [-0.30, 0.78, 0.54], droop: 0.00 },
          { key: 'fox_tall',       label: 'Tall Fox Ear',        len: 0.22, w: 0.052, t: 0.024, dir: [-0.12, 0.94, 0.32], droop: 0.00 },
          { key: 'lop_floppy',     label: 'Floppy Lop Ear',      len: 0.24, w: 0.056, t: 0.022, dir: [-0.15, -0.74, 0.65], droop: -0.10 },
          { key: 'lynx_tufted',    label: 'Tufted Lynx Ear',     len: 0.18, w: 0.046, t: 0.022, dir: [-0.10, 0.92, 0.36], droop: 0.04 },
          { key: 'bat_radar',      label: 'Wide Bat Ear',        len: 0.26, w: 0.072, t: 0.018, dir: [ 0.18, 0.86, 0.48], droop: 0.00 },
          { key: 'deer_leaf',      label: 'Leafy Cervid Ear',    len: 0.19, w: 0.054, t: 0.020, dir: [-0.22, 0.68, 0.70], droop: 0.02 },
          { key: 'fin_frill',      label: 'Aquatic Fin Ear',     len: 0.18, w: 0.068, t: 0.014, dir: [-0.62, 0.28, 0.73], droop: 0.00 },
          { key: 'insect_antenna', label: 'Insect Antenna',      len: 0.42, w: 0.016, t: 0.014, dir: [ 0.78, 0.44, 0.44], droop: -0.06 },
          { key: 'horned_ear',     label: 'Swept Crest Ear',     len: 0.20, w: 0.044, t: 0.024, dir: [-0.68, 0.56, 0.48], droop: 0.00 }
        ],
        size: [
          { key: 'tiny',   label: 'Tiny',   mul: 0.62 },
          { key: 'small',  label: 'Small',  mul: 0.82 },
          { key: 'medium', label: 'Medium', mul: 1.00 },
          { key: 'large',  label: 'Large',  mul: 1.28 },
          { key: 'giant',  label: 'Giant',  mul: 1.56 }
        ],
        angle: [
          { key: 'alert',  label: 'Alert',  rotY:  0.00, rotZ:  0.12 },
          { key: 'swept',  label: 'Swept',  rotY: -0.25, rotZ: -0.18 },
          { key: 'flared', label: 'Flared', rotY:  0.22, rotZ:  0.00 },
          { key: 'pinned', label: 'Pinned', rotY: -0.40, rotZ: -0.32 }
        ],
        tint: [
          { key: 'coat_match', label: 'Coat Tone',   darkTip: false, lightInner: false },
          { key: 'dark_tip',   label: 'Dark Tipped', darkTip: true,  lightInner: false },
          { key: 'pale_inner', label: 'Pale Inner',  darkTip: false, lightInner: true  }
        ]
      }
    }
  };

  // Precompute strides and counts per category so ANY of the 10,800 IDs resolves in O(1)!
  var CATEGORY_META = {};
  var TOTAL_PART_COUNT = 0;

  (function initCatalogMeta() {
    var cats = Object.keys(CATALOG_SPEC);
    for (var i = 0; i < cats.length; i++) {
      var cat = cats[i];
      var axes = CATALOG_SPEC[cat].axes;
      var axisNames = Object.keys(axes);
      var dims = [];
      var total = 1;
      for (var j = 0; j < axisNames.length; j++) {
        var len = axes[axisNames[j]].length;
        dims.push(len);
        total *= len;
      }
      CATEGORY_META[cat] = {
        category: cat,
        axisNames: axisNames,
        dims: dims,
        count: total
      };
      TOTAL_PART_COUNT += total;
    }
  })();

  function pad4(n) {
    var s = String(n);
    while (s.length < 4) s = '0' + s;
    return s;
  }

  function decodePartIndex(cat, zeroBasedIdx) {
    var meta = CATEGORY_META[cat];
    if (!meta || zeroBasedIdx < 0 || zeroBasedIdx >= meta.count) return null;
    var axes = CATALOG_SPEC[cat].axes;
    var axisNames = meta.axisNames;
    var rem = zeroBasedIdx;
    var chosen = {};
    var labelParts = [];

    for (var i = axisNames.length - 1; i >= 0; i--) {
      var aName = axisNames[i];
      var arr = axes[aName];
      var idx = rem % arr.length;
      rem = Math.floor(rem / arr.length);
      chosen[aName] = arr[idx];
    }
    for (var j = 0; j < axisNames.length; j++) {
      labelParts.push(chosen[axisNames[j]].label);
    }

    return {
      id: cat + '_' + pad4(zeroBasedIdx + 1),
      category: cat,
      index: zeroBasedIdx,
      name: labelParts.join(' · '),
      params: chosen,
      symmetry: (cat === 'leg' || cat === 'arm' || cat === 'eye' || cat === 'ear') ? 'bilateral'
              : (cat === 'horn' && !chosen.archetype.dorsal && chosen.archetype.key !== 'unicorn_lance' && chosen.archetype.key !== 'rhino_blade') ? 'bilateral'
              : 'midline'
    };
  }

  function encodePartFromKeys(cat, keyMap) {
    var meta = CATEGORY_META[cat];
    if (!meta) return null;
    var axes = CATALOG_SPEC[cat].axes;
    var axisNames = meta.axisNames;
    var flat = 0;
    for (var i = 0; i < axisNames.length; i++) {
      var aName = axisNames[i];
      var arr = axes[aName];
      var targetKey = keyMap[aName];
      var foundIdx = 0;
      for (var k = 0; k < arr.length; k++) {
        if (arr[k].key === targetKey) { foundIdx = k; break; }
      }
      flat = flat * arr.length + foundIdx;
    }
    return cat + '_' + pad4(flat + 1);
  }

  // Named shortcuts for key iconic parts (including every part used in the Reference Creature!)
  var FEATURED_PARTS = {
    ref_body: encodePartFromKeys('body', {
      archetype: 'ungulate_sloping', posture: 'sloping_withers',
      crossSection: 'compressed_ungulate', finish: 'saddle_patch'
    }),
    ref_head: encodePartFromKeys('head', {
      archetype: 'ungulate_angular', crown: 'copper_crest_cap',
      muzzle: 'blunt_grazer', cheek: 'sleek_cheek'
    }),
    ref_horns: encodePartFromKeys('horn', {
      archetype: 'nasal_needle_twin', sweep: 'straight_forward',
      section: 'smooth_cone', tier: 'long_needle'
    }),
    ref_withers_spike: encodePartFromKeys('horn', {
      archetype: 'dorsal_withers', sweep: 'backswept',
      section: 'faceted_hex', tier: 'medium_spear'
    }),
    ref_spine_studs: encodePartFromKeys('horn', {
      archetype: 'spine_ridge_studs', sweep: 'straight_forward',
      section: 'faceted_hex', tier: 'short_stub'
    }),
    ref_foreleg: encodePartFromKeys('leg', {
      archetype: 'ungulate_tall_fore', foot: 'cloven_hoof',
      pattern: 'okapi_stripes', build: 'athletic'
    }),
    ref_hindleg: encodePartFromKeys('leg', {
      archetype: 'ungulate_angled_hind', foot: 'cloven_hoof',
      pattern: 'okapi_stripes', build: 'athletic'
    }),
    ref_eye: encodePartFromKeys('eye', {
      archetype: 'ungulate_brow_almond', brow: 'warm_brow_patch',
      pupil: 'round_catchlight', iris: 'obsidian_gloss'
    }),
    ref_tail: encodePartFromKeys('tail', {
      archetype: 'ungulate_short_stub', posture: 'tucked_down',
      coating: 'faceted_taper', lengthTier: 'stubby'
    })
  };

  // ==========================================================================
  // 5. PROCEDURAL 3D GEOMETRY GENERATORS FOR ALL 7 CATEGORIES
  // ==========================================================================
  function buildBodyPartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var post = p.posture;
    var cs = p.crossSection;
    var fin = p.finish;

    var primary = o.color || '#4d607e';
    var secondary = o.secondaryColor || '#8d98a8'; // pale saddle patch
    var chestLight = o.chestColor || '#748399';    // cool throat/chest sheen
    var deep = shadeHex(primary, 0.80);

    var mesh = createMesh(desc.id);

    // Special Translucent Cell & Pre-Animal Blob geometry (ONLY cells & pre-animal blobs are translucent!)
    if (arch.isCell) {
      var cellPrimary = o.color || '#38bdf8';
      var nucCol = o.secondaryColor || '#f472b6';
      var orgCol = o.crownColor || '#fde047';
      var baseY = 0.65;
      if (arch.isColony) {
        // Pre-Animal Stage: Pure soft translucent organic jelly blob (simple amorphous multicellular blob!)
        var blobStations = [
          { pos: [-0.46, baseY - 0.02, 0], rx: 0.14, ry: 0.13 },
          { pos: [-0.26, baseY + 0.03, 0], rx: 0.28, ry: 0.25 },
          { pos: [ 0.02, baseY + 0.05, 0], rx: 0.34, ry: 0.30 },
          { pos: [ 0.28, baseY + 0.01, 0], rx: 0.27, ry: 0.24 },
          { pos: [ 0.46, baseY - 0.02, 0], rx: 0.13, ry: 0.12 }
        ];
        // Faint translucent inner core glow + smooth outer jelly blob membrane (just a soft translucent blob!)
        buildFacetedEllipsoid(mesh, [0.0, baseY + 0.02, 0], 0.22, 0.16, 0.17, 4, 8, lerpHex(cellPrimary, '#ffffff', 0.35), { bone: 'body', zone: 'blob_core', alpha: 0.28 });
        buildSweptTube(mesh, blobStations, 10, function () {
          return { color: cellPrimary, zone: 'cell_membrane', bone: 'body', alpha: 0.42 };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body', alpha: 0.42 });
      } else {
        // Cell Stage: Smooth translucent single-cell membrane with bright glowing inner nucleus & tiny vacuoles (no spiky clutter!)
        buildFacetedEllipsoid(mesh, [0.02, baseY + 0.01, 0], 0.14, 0.13, 0.13, 5, 8, nucCol, { bone: 'body', zone: 'nucleus', alpha: 0.94 });
        buildFacetedEllipsoid(mesh, [-0.15, baseY - 0.06, 0.08], 0.055, 0.050, 0.050, 4, 6, orgCol, { bone: 'body', zone: 'organelle', unlit: true, alpha: 0.92 });
        buildFacetedEllipsoid(mesh, [0.16, baseY - 0.05, -0.08], 0.045, 0.042, 0.042, 4, 6, orgCol, { bone: 'body', zone: 'organelle', unlit: true, alpha: 0.92 });
        buildFacetedEllipsoid(mesh, [0, baseY, 0], 0.42, 0.31, 0.32, 7, 12, cellPrimary, { bone: 'body', zone: 'cell_membrane', alpha: 0.34 });
      }
      mesh.sockets = {
        head: { pos: [0.40, baseY, 0], dir: [1, 0, 0], up: [0, 1, 0], radius: 0.10, color: cellPrimary, bone: 'head' },
        neck: { pos: [0.34, baseY, 0], dir: [1, 0, 0], up: [0, 1, 0], radius: 0.10, color: cellPrimary, bone: 'neck' },
        tail: { pos: [-0.38, baseY, 0], dir: [-1, 0, 0], up: [0, 1, 0], radius: 0.06, color: cellPrimary, bone: 'tail' }
      };
      return mesh;
    }

    // Special Streamlined Fish Body geometry (supports Basic Tier 1 -> Apex Tier 4 fish!)
    if (arch.isFish) {
      var fHalf = arch.len * 0.5;
      var fY = 0.72;
      var hScale = (arch.chestH / 0.32) * cs.hMul;
      var wScale = (arch.chestW / 0.16) * cs.wMul;
      var fishStations = [
        { pos: [-fHalf * 1.00, fY, 0],        rx: 0.040 * wScale, ry: 0.054 * hScale },
        { pos: [-fHalf * 0.72, fY, 0],        rx: 0.092 * wScale, ry: 0.140 * hScale },
        { pos: [-fHalf * 0.32, fY + 0.01, 0], rx: 0.145 * wScale, ry: 0.232 * hScale },
        { pos: [ fHalf * 0.10, fY + 0.02, 0], rx: 0.168 * wScale, ry: 0.272 * hScale },
        { pos: [ fHalf * 0.48, fY + 0.01, 0], rx: 0.154 * wScale, ry: 0.242 * hScale },
        { pos: [ fHalf * 0.80, fY - 0.01, 0], rx: 0.110 * wScale, ry: 0.172 * hScale },
        { pos: [ fHalf * 1.02, fY - 0.02, 0], rx: 0.042 * wScale, ry: 0.070 * hScale }
      ];
      var fRings = buildSweptTube(mesh, fishStations, 8, function (segIdx, sideIdx, ang) {
        var sinA = Math.sin(ang);
        // Countershaded fish: upper flanks primary, silver/pale belly & head secondary!
        if (segIdx >= 5 || sinA < -0.14) {
          return { color: secondary, zone: 'belly', bone: 'body' };
        }
        return { color: primary, zone: 'primary', bone: 'body' };
      }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

      var finCol = o.crownColor || '#5a9199';
      var deepFin = o.stripeColor || '#1e5c68';
      var tier = arch.fishTier || 2;
      // Dorsal fins scale from basic 1-fin (Stage 1) -> multi-fin sail (Stages 3–8)
      var sailCount = arch.hasSail ? 5 : (tier === 1 ? 1 : (arch.isApex ? 3 : 2));
      for (var sf = 0; sf < sailCount; sf++) {
        var stFrac = sailCount === 1 ? 0.5 : (sf / (sailCount - 1));
        var sx = lerp(-fHalf * 0.52, fHalf * 0.42, stFrac);
        var sh = arch.hasSail ? (0.24 + Math.sin(stFrac * Math.PI) * 0.24) : (tier === 1 ? 0.14 : (arch.isApex ? 0.30 : 0.20));
        buildFacetedSpike(mesh, [sx, fY + 0.17 * hScale, 0], [-0.34, 0.94, 0], sh, 0.020, 0.10, 5, finCol, { bone: 'body', zone: 'dorsal_fin' });
      }
      // Pectoral fins (L/R)
      var pecLen = tier === 1 ? 0.18 : (arch.isApex ? 0.34 : 0.26);
      for (var fs = -1; fs <= 1; fs += 2) {
        buildFacetedSpike(mesh, [fHalf * 0.36, fY - 0.05 * hScale, fs * 0.13 * wScale], [-0.58, -0.32, fs * 0.74], pecLen, 0.015, 0.072, 4, deepFin, { bone: fs < 0 ? 'arm_l' : 'arm_r', zone: 'pectoral_fin' });
      }
      // Ventral pelvic & anal fins for Stage 2+ fish
      if (tier >= 2) {
        buildFacetedSpike(mesh, [-fHalf * 0.36, fY - 0.17 * hScale, 0], [-0.55, -0.84, 0], 0.16, 0.014, 0.068, 4, deepFin, { bone: 'body', zone: 'anal_fin' });
        buildFacetedSpike(mesh, [ fHalf * 0.12, fY - 0.21 * hScale, 0], [-0.62, -0.78, 0], 0.16, 0.014, 0.058, 4, deepFin, { bone: 'body', zone: 'pelvic_fin' });
      }

      mesh.seamRings.root = { indices: fRings[3], center: computeRingCenter(mesh, fRings[3]), normal: [0, 1, 0], color: primary, bone: 'body' };
      mesh.sockets = {
        head:   { pos: [fHalf * 0.72, fY, 0], dir: [1, 0, 0], up: [0, 1, 0], radius: 0.12, color: secondary, bone: 'head' },
        neck:   { pos: [fHalf * 0.72, fY, 0], dir: [1, 0, 0], up: [0, 1, 0], radius: 0.12, color: secondary, bone: 'neck' },
        armL:   { pos: [fHalf * 0.22, fY + 0.05 * hScale, -0.14 * wScale], dir: [0, 0.2, -1], up: [0, 1, 0], radius: 0.06, color: primary, bone: 'arm_l' },
        armR:   { pos: [fHalf * 0.22, fY + 0.05 * hScale,  0.14 * wScale], dir: [0, 0.2,  1], up: [0, 1, 0], radius: 0.06, color: primary, bone: 'arm_r' },
        eyeL:   { pos: [fHalf * 0.72, fY + 0.04 * hScale, -0.105 * wScale], dir: [0.1, 0, -1], up: [0, 1, 0], radius: 0.036, color: secondary, bone: 'body' },
        eyeR:   { pos: [fHalf * 0.72, fY + 0.04 * hScale,  0.105 * wScale], dir: [0.1, 0,  1], up: [0, 1, 0], radius: 0.036, color: secondary, bone: 'body' },
        tail:   { pos: [-fHalf * 0.92, fY, 0], dir: [-1, 0, 0], up: [0, 1, 0], radius: 0.05, color: deepFin, bone: 'tail' }
      };
      return mesh;
    }

    var halfLen = arch.len * 0.5;
    var slope = arch.slopeY * post.slopeMul;
    var sides = arch.sides || 8;

    // 7 anatomical stations along the torso from rump (0) -> pelvis -> lumbar -> mid -> thorax -> chest -> front brisket (6)
    var stations = [
      { t: 0.00, pos: [-halfLen * 1.14, 1.28 - slope * 0.55, 0], x: -halfLen * 1.14, y: 1.28 - slope * 0.55, rx: arch.rumpW * 0.56 * cs.wMul, ry: arch.rumpH * 0.58 * cs.hMul },
      { t: 0.14, pos: [-halfLen * 0.92, 1.32 - slope * 0.38, 0], x: -halfLen * 0.92, y: 1.32 - slope * 0.38, rx: arch.rumpW * 0.96 * cs.wMul, ry: arch.rumpH * 0.95 * cs.hMul },
      { t: 0.34, pos: [-halfLen * 0.44, 1.35 - slope * 0.12 + post.arch * 0.5, 0], x: -halfLen * 0.44, y: 1.35 - slope * 0.12 + post.arch * 0.5, rx: arch.rumpW * 0.92 * cs.wMul, ry: arch.rumpH * 0.94 * cs.hMul },
      { t: 0.56, pos: [ halfLen * 0.08, 1.39 + slope * 0.16 + post.arch, 0], x: halfLen * 0.08, y: 1.39 + slope * 0.16 + post.arch, rx: lerp(arch.rumpW, arch.chestW, 0.55) * cs.wMul, ry: lerp(arch.rumpH, arch.chestH, 0.52) * cs.hMul },
      { t: 0.78, pos: [ halfLen * 0.56, 1.43 + slope * 0.46 + post.arch * 0.4, 0], x: halfLen * 0.56, y: 1.43 + slope * 0.46 + post.arch * 0.4, rx: arch.chestW * 1.04 * cs.wMul, ry: arch.chestH * 1.04 * cs.hMul },
      { t: 0.92, pos: [ halfLen * 0.88, 1.41 + slope * 0.38, 0], x: halfLen * 0.88, y: 1.41 + slope * 0.38, rx: arch.chestW * 0.86 * cs.wMul, ry: arch.chestH * 0.88 * cs.hMul },
      { t: 1.00, pos: [ halfLen * 1.04, 1.36 + slope * 0.20, 0], x: halfLen * 1.04, y: 1.36 + slope * 0.20, rx: arch.chestW * 0.44 * cs.wMul, ry: arch.chestH * 0.48 * cs.hMul }
    ];

    // Cross-section deformation (axisA = +Z right, axisB = +Y up)
    // angle 0 = +Z (right flank), PI/2 = +Y (dorsal spine), PI = -Z (left flank), 3PI/2 = -Y (belly/keel)
    function torsoProfile(ang, ca, sa, u, v) {
      var uu = u, vv = v;
      if (sa > 0.35) {
        // Dorsal spine shape (flat top vs subtle dorsal ridge)
        vv *= (1 - cs.flatTop * 0.4 + fin.ridge * Math.pow(sa, 3));
        uu *= (1 - cs.flatTop * 0.18);
      } else if (sa < -0.35) {
        // Ventral chest/belly keel
        vv *= (1 + cs.keel * Math.pow(-sa, 2));
        uu *= (1 - cs.keel * 0.35);
      }
      if (fin.scutes && Math.abs(ca) > 0.7) {
        uu *= 1.05;
      }
      return [uu, vv];
    }

    var bodyRings = buildSweptTube(mesh, stations, sides, function (segIdx, sideIdx, ang) {
      var sinA = Math.sin(ang); // +1 top (spine), -1 bottom (belly)
      // Pale silver-grey dorsal saddle patch across the croup & lower back (segments 0..3, upper faces)
      if (fin.hasSaddle && segIdx >= 0 && segIdx <= 2 && sinA > 0.25) {
        return { color: secondary, zone: 'saddle', bone: 'body' };
      }
      // Subtle triangular pale flank accent on the hip right below the saddle
      if (fin.hasSaddle && segIdx === 1 && sideIdx === (sides - 1) && o.hipAccent) {
        return { color: lerpHex(primary, secondary, 0.72), zone: 'saddle_accent', bone: 'body' };
      }
      // Lighter throat/brisket front highlight
      if (segIdx >= 4 && sinA < -0.35) {
        return { color: lerpHex(primary, chestLight, 0.55), zone: 'brisket', bone: 'body' };
      }
      if (sinA < -0.55) {
        return { color: deep, zone: 'belly', bone: 'body' };
      }
      return { color: primary, zone: 'primary', bone: 'body' };
    }, {
      alignSideZ: true,
      profileFn: torsoProfile,
      capStart: true,
      capEnd: true,
      bone: 'body'
    });

    // Optional integrated continuous neck (or expose neckSocket for modular neck/head!)
    var withersPos = [halfLen * 0.58, stations[4].y + stations[4].ry * 0.85, 0];
    var chestFront = [halfLen * 0.78, stations[5].y + stations[5].ry * 0.18, 0];

    var neckLen = o.neckLen !== undefined ? o.neckLen : arch.neckLen;
    var neckAng = (o.neckAng !== undefined ? o.neckAng : arch.neckAng) + post.neckTilt;
    var neckBasePos = [halfLen * 0.62, stations[4].y + stations[4].ry * 0.25, 0];

    var neckTopPos = [
      neckBasePos[0] + Math.cos(neckAng) * neckLen,
      neckBasePos[1] + Math.sin(neckAng) * neckLen,
      0
    ];

    if (o.includeNeck !== false && neckLen > 0.08) {
      var nBaseRx = arch.chestW * 0.66 * cs.wMul;
      var nBaseRy = arch.chestH * 0.54 * cs.hMul;
      var nTopRx = nBaseRx * 0.62;
      var nTopRy = nBaseRy * 0.56;

      var neckStations = [];
      var nSteps = 5;
      for (var ni = 0; ni <= nSteps; ni++) {
        var nt = ni / nSteps;
        // Graceful S-curve neck leaning forward from deep chest up to head
        var curveX = Math.sin(nt * Math.PI) * (-0.06 * neckLen);
        var curveY = Math.sin(nt * Math.PI) * (0.04 * neckLen);
        var px = lerp(neckBasePos[0], neckTopPos[0], nt) + curveX;
        var py = lerp(neckBasePos[1], neckTopPos[1], nt) + curveY;
        // Slightly embed base inside torso so chest->neck flows seamlessly
        if (ni === 0) {
          px -= Math.cos(neckAng) * 0.14;
          py -= Math.sin(neckAng) * 0.14;
        }
        var taper = lerp(1.0, 0.56, Math.pow(nt, 0.82));
        // Slight flared base at chest brisket
        if (ni === 0) taper = 1.24;
        else if (ni === 1) taper = 1.04;
        neckStations.push({
          pos: [px, py, 0],
          rx: nBaseRx * taper,
          ry: nBaseRy * taper
        });
      }

      var neckRings = buildSweptTube(mesh, neckStations, 7, function (segIdx, sideIdx, ang) {
        // Front throat highlight strip facing forward-down
        var sinA = Math.sin(ang);
        if (sinA < -0.45 && segIdx <= 3) {
          return { color: lerpHex(primary, chestLight, 0.68), zone: 'throat', bone: 'neck' };
        }
        return { color: primary, zone: 'neck', bone: 'neck' };
      }, {
        alignSideZ: true,
        capStart: false,
        capEnd: true,
        bone: 'neck'
      });

      mesh.seamRings.neckBase = {
        indices: neckRings[0],
        center: computeRingCenter(mesh, neckRings[0]),
        normal: v3Norm([-Math.cos(neckAng), -Math.sin(neckAng), 0]),
        color: primary,
        bone: 'neck'
      };
      mesh.seamRings.neckTop = {
        indices: neckRings[neckRings.length - 1],
        center: computeRingCenter(mesh, neckRings[neckRings.length - 1]),
        normal: v3Norm([Math.cos(neckAng), Math.sin(neckAng), 0]),
        color: primary,
        bone: 'neck'
      };
    }

    // Record anatomical attachment sockets for modular Spore parts!
    // Tail socket sits slightly inside the rear rump so tails are NEVER disconnected!
    var directHeadPos = [halfLen * 0.88, stations[5].y + stations[5].ry * 0.24, 0];
    mesh.sockets = {
      head:      { pos: (o.includeNeck === false) ? directHeadPos : neckTopPos, dir: [1, 0, 0], up: [0, 1, 0], radius: arch.chestW * 0.42, color: primary, bone: 'head' },
      neck:      { pos: [halfLen * 0.68, stations[4].y + stations[4].ry * 0.22, 0], dir: [0.6, 0.8, 0], up: [0, 1, 0], radius: arch.chestW * 0.55, color: primary, bone: 'neck' },
      shoulderL: { pos: [halfLen * 0.70, stations[4].y - stations[4].ry * 0.36, -arch.chestW * 0.72 * cs.wMul], dir: [0, -1, 0], up: [1, 0, 0], radius: 0.14, color: primary, bone: 'leg_fl' },
      shoulderR: { pos: [halfLen * 0.70, stations[4].y - stations[4].ry * 0.36,  arch.chestW * 0.72 * cs.wMul], dir: [0, -1, 0], up: [1, 0, 0], radius: 0.14, color: primary, bone: 'leg_fr' },
      hipL:      { pos: [-halfLen * 0.70, stations[1].y - stations[1].ry * 0.20, -arch.rumpW * 0.74 * cs.wMul], dir: [0, -1, 0], up: [1, 0, 0], radius: 0.16, color: primary, bone: 'leg_bl' },
      hipR:      { pos: [-halfLen * 0.70, stations[1].y - stations[1].ry * 0.20,  arch.rumpW * 0.74 * cs.wMul], dir: [0, -1, 0], up: [1, 0, 0], radius: 0.16, color: primary, bone: 'leg_br' },
      armL:      { pos: [halfLen * 0.56, stations[4].y + stations[4].ry * 0.06, -arch.chestW * 0.84 * cs.wMul], dir: [0.3, -0.3, -0.9], up: [0, 1, 0], radius: 0.10, color: primary, bone: 'arm_l' },
      armR:      { pos: [halfLen * 0.56, stations[4].y + stations[4].ry * 0.06,  arch.chestW * 0.84 * cs.wMul], dir: [0.3, -0.3,  0.9], up: [0, 1, 0], radius: 0.10, color: primary, bone: 'arm_r' },
      withers:   { pos: withersPos, dir: [-0.20, 0.98, 0], up: [1, 0, 0], radius: 0.08, color: primary, bone: 'body' },
      midBack:   { pos: [halfLen * 0.02, stations[3].y + stations[3].ry * 0.92, 0], dir: [0, 1, 0], up: [1, 0, 0], radius: 0.06, color: primary, bone: 'body' },
      tail:      { pos: [-halfLen * 0.94, stations[0].y + stations[0].ry * 0.14, 0], dir: [-0.85, -0.52, 0], up: [0, 1, 0], radius: 0.06, color: primary, bone: 'tail' },
      chest:     { pos: chestFront, dir: [1, 0, 0], up: [0, 1, 0], radius: 0.16, color: chestLight, bone: 'body' }
    };

    mesh.seamRings.root = {
      indices: bodyRings[Math.floor(bodyRings.length / 2)],
      center: computeRingCenter(mesh, bodyRings[Math.floor(bodyRings.length / 2)]),
      normal: [0, 1, 0],
      color: primary,
      bone: 'body'
    };

    return mesh;
  }

  function buildHeadPartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var crown = p.crown;
    var muz = p.muzzle;
    var chk = p.cheek;

    var primary = o.color || '#455775';
    var crownCol = o.crownColor || '#915538'; // warm copper-chestnut cap
    var muzzleCol = o.muzzleColor || shadeHex(primary, 0.84);
    var lipCol = o.lipColor || '#8d7d82';

    var mesh = createMesh(desc.id);
    var L = arch.len * muz.lenMul;
    var H = arch.h * muz.jawDepth;
    var W = arch.w * chk.flare;

    // 6 stations along head from occiput (-0.12) -> crown/orbit -> bridge -> mid snout -> nostril -> blunt muzzle tip
    var stations = [
      { pos: [-0.14,  0.00, 0], rx: W * 0.82, ry: H * 0.72 }, // occiput / root ring for GapFiller!
      { pos: [-0.02,  0.03 + arch.crownLift + crown.dome, 0], rx: W * 1.04, ry: H * 0.96 }, // cranial dome
      { pos: [L * 0.24, 0.02 + arch.crownLift * 0.65 + crown.dome * 0.5, 0], rx: W * 0.94, ry: H * 0.88 }, // brow / eyes
      { pos: [L * 0.54, arch.noseDrop * 0.52, 0], rx: W * 0.68 * muz.tipW, ry: H * 0.66 }, // nasal bridge
      { pos: [L * 0.84, arch.noseDrop * 0.90, 0], rx: W * 0.54 * arch.snoutTaper * muz.tipW, ry: H * 0.50 }, // front snout
      { pos: [L * 1.00, arch.noseDrop * 1.04, 0], rx: W * 0.42 * arch.snoutTaper * muz.tipW, ry: H * 0.36 }  // blunt nose tip
    ];

    function skullProfile(ang, ca, sa, u, v) {
      var uu = u, vv = v;
      // Crisp angular low-poly ungulate bridge on top, slightly tapered jawline below
      if (sa > 0.3) {
        vv *= (1 + crown.ridge * 1.8 * sa);
        uu *= 0.84;
      } else if (sa < -0.3) {
        uu *= 0.86;
      }
      return [uu, vv];
    }

    var headRings = buildSweptTube(mesh, stations, 8, function (segIdx, sideIdx, ang) {
      var sinA = Math.sin(ang); // +1 top of head/nasal bridge, -1 jaw
      // Warm copper-chestnut cranial cap & nasal bridge sweeping from crown to nose tip!
      if (crown.hasCap && segIdx >= 1 && sinA > 0.24) {
        return { color: crownCol, zone: 'crown_cap', bone: 'head' };
      }
      // Subtle pale muzzle lip highlight at very tip
      if (segIdx >= 4 && sinA > -0.25 && sinA <= 0.24) {
        return { color: lerpHex(muzzleCol, lipCol, 0.35), zone: 'muzzle', bone: 'head' };
      }
      // Darker slate-blue cheeks & muzzle
      if (segIdx >= 2) {
        return { color: muzzleCol, zone: 'muzzle', bone: 'head' };
      }
      return { color: primary, zone: 'head', bone: 'head' };
    }, {
      alignSideZ: true,
      profileFn: skullProfile,
      capStart: false,
      capEnd: true,
      bone: 'head'
    });

    // Optional flared frill or alert ears
    if (crown.frill > 0.01) {
      buildFacetedSpike(mesh, [-0.04, H * 0.72, 0], [-0.55, 0.84, 0], crown.frill * 1.6, 0.04, W * 1.25, 6, crownCol, { bone: 'head', zone: 'frill' });
    }
    if (chk.earSize > 0.01) {
      for (var es = -1; es <= 1; es += 2) {
        buildFacetedSpike(mesh, [-0.03, H * 0.65, es * W * 0.75], [-0.30, 0.82, es * 0.50], chk.earSize * 1.5, 0.035, 0.022, 5, primary, { bone: 'head', zone: 'ear' });
      }
    }

    mesh.seamRings.root = {
      indices: headRings[0],
      center: computeRingCenter(mesh, headRings[0]),
      normal: [-1, -0.35, 0],
      color: primary,
      bone: 'head'
    };

    mesh.sockets = {
      eyeL:     { pos: [L * 0.22, 0.045, -W * 0.88], dir: [0.15, 0.05, -0.98], up: [0, 1, 0], radius: 0.05, color: crownCol, bone: 'head' },
      eyeR:     { pos: [L * 0.22, 0.045,  W * 0.88], dir: [0.15, 0.05,  0.98], up: [0, 1, 0], radius: 0.05, color: crownCol, bone: 'head' },
      earL:     { pos: [-0.02, H * 0.72, -W * 0.74], dir: [-0.20, 0.85, -0.48], up: [0, 1, 0], radius: 0.04, color: primary, bone: 'head' },
      earR:     { pos: [-0.02, H * 0.72,  W * 0.74], dir: [-0.20, 0.85,  0.48], up: [0, 1, 0], radius: 0.04, color: primary, bone: 'head' },
      snoutTop: { pos: [L * 0.70, arch.noseDrop * 0.55 + H * 0.34, 0], dir: [0.98, 0.14, 0], up: [0, 1, 0], radius: 0.04, color: crownCol, bone: 'head' },
      crownTop: { pos: [0.02, H * 0.96 + arch.crownLift, 0], dir: [0, 1, 0], up: [1, 0, 0], radius: 0.05, color: crownCol, bone: 'head' }
    };

    return mesh;
  }

  function buildHornPartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var swp = p.sweep;
    var sec = p.section;
    var tier = p.tier;

    var color = o.color || (arch.dorsal ? '#4a5d7b' : '#ebe2c8');
    var tipColor = o.tipColor || (arch.dorsal ? shadeHex(color, 0.78) : '#f7f1de');
    var bone = o.bone || (arch.dorsal ? 'body' : 'head');

    var mesh = createMesh(desc.id);
    var len = (o.length !== undefined ? o.length : arch.len * tier.lenMul);
    var baseR = (o.baseRadius !== undefined ? o.baseRadius : arch.baseR * tier.rMul);

    // === 3D SCULPTED HEAD FEATHER CRESTS (FLAT LAYERED FEATHER VANES + CONTRASTING PLUME TIPS!) ===
    if (arch.isFeather) {
      var fColMain = o.crownColor || o.color || '#e07a32';
      var fColTip  = o.stripeColor || o.accentColor || shadeHex(fColMain, 0.62);
      var fColHi   = lerpHex(fColMain, '#fef08a', 0.36);
      var fStyle   = arch.featherStyle || 'cockatoo';
      var fBase = buildSweptTube(mesh, [
        { pos: [0, -0.02, 0], rx: 0.026, ry: 0.026 },
        { pos: [-0.03, 0.02, 0], rx: 0.020, ry: 0.020 }
      ], 5, fColMain, { capStart: false, capEnd: true, bone: bone });

      // Helper: builds a sculpted curved flat 3D feather blade (vane + midrib + tapered tip)
      function addHeadFeatherPlume(rootPt, dirVec, fLen, fWidth, curveBack, colBase, colEnd, hasEyeDrop) {
        var dn = v3Norm(dirVec);
        var sideV = v3Norm([0, -dn[2], dn[1] + 0.001]);
        if (Math.abs(dn[2]) < 0.05) sideV = [0, 0, 1];
        var perpUp = v3Norm(v3Cross(sideV, dn));
        var segN = 4;
        var rings = [];
        for (var k = 0; k <= segN; k++) {
          var kt = k / segN;
          var dropX = -Math.pow(kt, 1.75) * fLen * Math.abs(curveBack);
          var dropY = -Math.pow(kt, 2.1) * fLen * Math.abs(curveBack) * 0.42;
          var cx = rootPt[0] + dn[0] * fLen * kt + dropX;
          var cy = rootPt[1] + dn[1] * fLen * kt + dropY;
          var cz = rootPt[2] + dn[2] * fLen * kt;
          var wProfile = Math.sin(Math.pow(kt, 0.72) * Math.PI) * fWidth;
          if (k === 0) wProfile = fWidth * 0.22;
          if (k === segN) wProfile = 0.003;
          var tThick = Math.max(0.003, wProfile * 0.18);
          var vL = addVertex(mesh, [cx + sideV[0] * wProfile, cy + sideV[1] * wProfile, cz + sideV[2] * wProfile]);
          var vR = addVertex(mesh, [cx - sideV[0] * wProfile, cy - sideV[1] * wProfile, cz - sideV[2] * wProfile]);
          var vT = addVertex(mesh, [cx + perpUp[0] * tThick,  cy + perpUp[1] * tThick,  cz + perpUp[2] * tThick]);
          rings.push([vL, vT, vR]);
        }
        for (var rk = 0; rk < segN; rk++) {
          var cSeg = rk >= 2 ? colEnd : (rk === 1 ? lerpHex(colBase, colEnd, 0.35) : colBase);
          addQuad(mesh, rings[rk][0], rings[rk][1], rings[rk + 1][1], rings[rk + 1][0], cSeg, { bone: bone, zone: 'head_feather' });
          addQuad(mesh, rings[rk][1], rings[rk][2], rings[rk + 1][2], rings[rk + 1][1], shadeHex(cSeg, 0.92), { bone: bone, zone: 'head_feather' });
          addQuad(mesh, rings[rk][2], rings[rk][0], rings[rk + 1][0], rings[rk + 1][2], shadeHex(cSeg, 0.80), { bone: bone, zone: 'head_feather' });
        }
        if (hasEyeDrop) {
          var tipP = [
            rootPt[0] + dn[0] * fLen - fLen * Math.abs(curveBack),
            rootPt[1] + dn[1] * fLen - fLen * Math.abs(curveBack) * 0.42,
            rootPt[2] + dn[2] * fLen
          ];
          buildFacetedEllipsoid(mesh, tipP, fWidth * 1.15, fWidth * 1.35, fWidth * 0.42, 2, 6, fColHi, { bone: bone, zone: 'head_feather' });
        }
      }

      var pitchAdj = swp.pitchD * 0.65;
      if (fStyle === 'cockatoo') {
        for (var ci = 0; ci < 5; ci++) {
          var cf = ci / 4;
          var rP = [0.07 - cf * 0.16, -0.01, (ci % 2 === 0 ? 0.010 : -0.010)];
          var cDir = [0.36 - cf * 0.72, 0.94 - cf * 0.18 + pitchAdj, (ci - 2) * 0.06];
          addHeadFeatherPlume(rP, cDir, len * (1.08 - cf * 0.22), 0.056 * sec.flatRatio, 0.34, ci % 2 === 0 ? fColMain : fColHi, fColTip, false);
        }
      } else if (fStyle === 'raptor') {
        for (var ri = 0; ri < 6; ri++) {
          var rf = ri / 5;
          var rSide = (ri % 2 === 0 ? 1 : -1) * (0.018 + rf * 0.025);
          addHeadFeatherPlume([0.04 - rf * 0.18, 0.00 - rf * 0.02, rSide], [-0.58 - rf * 0.25, 0.78 - rf * 0.34 + pitchAdj, rSide * 2.4], len * (0.82 + Math.sin(rf * Math.PI) * 0.32), 0.048 * sec.flatRatio, 0.24, fColMain, ri % 2 === 0 ? fColTip : fColHi, false);
        }
      } else if (fStyle === 'peacock') {
        for (var pi = 0; pi < 5; pi++) {
          var pf = (pi / 4) - 0.5;
          var pDir = [pf * 0.55 - 0.08, 0.98 + pitchAdj, pf * 0.45];
          addHeadFeatherPlume([pf * 0.06, 0.0, pf * 0.03], pDir, len * (1.0 - Math.abs(pf) * 0.20), 0.024, 0.10, fColMain, fColTip, true);
        }
      } else if (fStyle === 'phoenix') {
        for (var phi = 0; phi < 5; phi++) {
          var phf = phi / 4;
          var phZ = (phi - 2) * 0.026;
          addHeadFeatherPlume([0.04 - phf * 0.12, 0.01, phZ], [-0.42 - phf * 0.30, 0.86 - phf * 0.24 + pitchAdj, phZ * 3.5], len * (1.16 - Math.abs(phf - 0.5) * 0.34), 0.064 * sec.flatRatio, 0.42, phi % 2 === 0 ? fColMain : fColHi, fColTip, false);
        }
      } else if (fStyle === 'secretary') {
        for (var si2 = 0; si2 < 7; si2++) {
          var sf = (si2 / 6) - 0.5;
          addHeadFeatherPlume([-0.04, 0.00, sf * 0.05], [-0.74, 0.52 + (1 - Math.abs(sf)) * 0.38 + pitchAdj, sf * 0.65], len * (0.95 - Math.abs(sf) * 0.24), 0.036, 0.14, fColMain, '#141720', false);
        }
      } else {
        // Harpy twin bilateral crown feather fans (+Z outward!)
        for (var hi = 0; hi < 4; hi++) {
          var hf = hi / 3;
          addHeadFeatherPlume([0.02 - hf * 0.10, 0.00, 0.02 + hf * 0.02], [-0.18 - hf * 0.36, 0.86 - hf * 0.18 + pitchAdj, 0.36 + hf * 0.26], len * (1.02 - hf * 0.18), 0.058 * sec.flatRatio, 0.22, fColMain, fColTip, false);
        }
      }

      mesh.seamRings.root = {
        indices: fBase[0],
        center: computeRingCenter(mesh, fBase[0]),
        normal: [0, -1, 0],
        color: fColMain,
        bone: bone
      };
      return mesh;
    }

    var d0 = rotateEulerXYZ(arch.dir, 0, swp.yawD, swp.pitchD);
    var d = v3Norm(d0);
    var segs = sec.ringRib > 0 ? 6 : 4;
    var stations = [];

    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      var rib = sec.ringRib > 0 ? (1 + Math.sin(t * Math.PI * 6) * sec.ringRib * (1 - t)) : 1;
      var taper = Math.pow(1 - t, 0.86);
      var rA = Math.max(0.0025, baseR * taper * rib);
      var rB = Math.max(0.0025, baseR * taper * rib * sec.flatRatio);

      // Smooth curve along horn length
      var cBend = arch.curve * swp.curveMul * t * t * len;
      var pos = [
        d[0] * len * t,
        d[1] * len * t + cBend * 0.75,
        d[2] * len * t + cBend * 0.35
      ];
      stations.push({ pos: pos, rx: rA, ry: rB });
    }

    var hornRings = buildSweptTube(mesh, stations, sec.sides, function (segIdx) {
      return {
        color: lerpHex(color, tipColor, segIdx / Math.max(1, segs - 1)),
        zone: arch.dorsal ? 'dorsal_spike' : 'horn',
        spec: arch.dorsal ? 0.08 : 0.25,
        bone: bone
      };
    }, {
      capStart: false,
      capEnd: true,
      bone: bone
    });

    // Optional antler branching tines
    if (arch.branch) {
      var midPt = stations[Math.floor(segs * 0.52)].pos;
      var tineDir = v3Norm([d[0] + 0.45, d[1] + 0.55, d[2] + 0.25]);
      buildFacetedSpike(mesh, midPt, tineDir, len * 0.42, baseR * 0.52, baseR * 0.48, sec.sides, color, {
        tipColor: tipColor, bone: bone, zone: 'horn'
      });
      var upPt = stations[Math.floor(segs * 0.74)].pos;
      var tineDir2 = v3Norm([d[0] - 0.30, d[1] + 0.65, d[2] + 0.35]);
      buildFacetedSpike(mesh, upPt, tineDir2, len * 0.32, baseR * 0.36, baseR * 0.34, sec.sides, color, {
        tipColor: tipColor, bone: bone, zone: 'horn'
      });
    }

    mesh.seamRings.root = {
      indices: hornRings[0],
      center: computeRingCenter(mesh, hornRings[0]),
      normal: v3Scale(d, -1),
      color: color,
      bone: bone
    };

    return mesh;
  }

  function buildLegPartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var foot = p.foot;
    var pat = p.pattern;
    var bld = p.build;

    var primary = o.color || '#4e6281';
    var stripeCol = o.stripeColor || '#2a344d'; // deep navy-indigo okapi stripes
    var hoofCol = o.hoofColor || '#3a2a22';     // dark espresso cloven hoof
    var bone = o.bone || (arch.kind === 'hind' ? 'leg_bl' : 'leg_fl');

    var mesh = createMesh(desc.id);
    var totalH = (o.height !== undefined ? o.height : arch.totalH * bld.hMul);
    var rMul = (o.radiusMul !== undefined ? o.radiusMul : bld.rMul);
    var upperR = arch.upperR * rMul;
    var midR = arch.midR * rMul;
    var lowerR = arch.lowerR * rMul;
    var hoofH = foot.hoofH * (totalH / 1.24);

    // Build 11 detailed vertical stations from hip/shoulder (y=0) down to hoof base (y=-totalH)
    // Having 10 segments lets okapi horizontal leg stripes align with razor-sharp crisp polygon bands!
    var stations = [];
    var segCount = 10;
    for (var i = 0; i <= segCount; i++) {
      var t = i / segCount; // 0 = top (shoulder/hip), 1 = ground
      var y = -t * totalH;
      var x = 0;
      var z = 0;
      var rx, rz;

      if (arch.kind === 'hind') {
        // Authentic curved ungulate hind leg: muscular thigh -> forward stifle -> backward hock -> vertical cannon -> hoof
        if (t < 0.34) {
          var lt = t / 0.34;
          x = lerp(0.00, arch.kneeX, Math.sin(lt * Math.PI * 0.5));
          rx = lerp(upperR * 1.18, upperR * 0.88, lt);
          rz = lerp(upperR * 0.86, upperR * 0.68, lt);
        } else if (t < 0.62) {
          var mt = (t - 0.34) / 0.28;
          x = lerp(arch.kneeX, arch.hockX, mt);
          rx = lerp(upperR * 0.88, midR * 0.94, mt);
          rz = lerp(upperR * 0.68, midR * 0.78, mt);
        } else if (t < 0.91) {
          var ct = (t - 0.62) / 0.29;
          x = lerp(arch.hockX, arch.hockX + 0.04, ct);
          rx = lerp(midR * 0.86, lowerR * 0.96, ct);
          rz = lerp(midR * 0.74, lowerR * 0.88, ct);
        } else {
          // Hoof flare
          var ht = (t - 0.91) / 0.09;
          x = arch.hockX + 0.04 + ht * 0.032;
          rx = lowerR * foot.hoofW * lerp(0.95, 1.18, ht);
          rz = lowerR * foot.hoofW * lerp(0.88, 1.04, ht);
        }
      } else if (arch.kind === 'lizard_squat') {
        // Deeply SQUATTED crouched lizard/reptile leg: femur kicks UP & OUTWARD to a high bent side-knee, then drops steeply to flat splayed lizard feet!
        var sqOutZ = (arch.outZ || 0.42) * clamp(totalH / 0.52, 0.78, 1.32);
        var sqLift = (arch.kneeLift || 0.12);
        if (t < 0.42) {
          var sq1 = t / 0.42;
          y = Math.sin(sq1 * Math.PI * 0.5) * sqLift;
          x = lerp(0.0, arch.kneeX, sq1);
          z = lerp(0.0, sqOutZ, Math.sin(sq1 * Math.PI * 0.5));
          rx = lerp(upperR * 1.18, midR * 1.12, sq1);
          rz = rx * 0.92;
        } else {
          var sq2 = (t - 0.42) / 0.58;
          y = lerp(sqLift, -totalH, Math.pow(sq2, 0.92));
          x = lerp(arch.kneeX, arch.hockX + 0.06, sq2);
          z = lerp(sqOutZ, sqOutZ * 1.10, sq2);
          rx = lerp(midR * 1.05, lowerR * (t > 0.88 ? 1.26 : 0.94), sq2);
          rz = rx * 0.92;
        }
      } else if (arch.kind === 'normal_squat') {
        // Deeply SQUATTED normal mammal/predator/amphibian leg: folded Z-crouch keeping the body low & poised to pounce!
        if (t < 0.36) {
          var ns1 = t / 0.36;
          y = -ns1 * totalH * 0.28;
          x = lerp(0.0, arch.kneeX, Math.sin(ns1 * Math.PI * 0.5));
          z = lerp(0.0, 0.08, ns1);
          rx = lerp(upperR * 1.22, midR * 1.10, ns1);
          rz = rx * 0.88;
        } else if (t < 0.72) {
          var ns2 = (t - 0.36) / 0.36;
          y = lerp(-totalH * 0.28, -totalH * 0.76, ns2);
          x = lerp(arch.kneeX, arch.hockX, ns2);
          z = lerp(0.08, 0.06, ns2);
          rx = lerp(midR * 1.06, lowerR * 1.02, ns2);
          rz = rx * 0.86;
        } else {
          var ns3 = (t - 0.72) / 0.28;
          y = lerp(-totalH * 0.76, -totalH, ns3);
          x = lerp(arch.hockX, arch.hockX + 0.09, ns3);
          z = lerp(0.06, 0.04, ns3);
          rx = lowerR * foot.hoofW * lerp(0.96, 1.24, ns3);
          rz = lowerR * foot.hoofW * lerp(0.86, 1.08, ns3);
        }
      } else if (arch.kind === 'lizard_sprawl') {
        // True low-slung side-splayed lizard/reptile leg: femur juts OUTWARD to a sharp horizontal knee, then descends to a flat splayed lizard foot!
        var outZ = (arch.outZ || 0.40) * clamp(totalH / 0.70, 0.72, 1.35);
        if (t < 0.36) {
          var lt2 = t / 0.36;
          y = -lt2 * totalH * 0.14;
          x = lerp(0.0, arch.kneeX, lt2);
          z = lerp(0.0, outZ, Math.sin(lt2 * Math.PI * 0.5));
          rx = lerp(upperR * 1.15, midR * 1.08, lt2);
          rz = rx * 0.90;
        } else {
          var st2 = (t - 0.36) / 0.64;
          y = lerp(-totalH * 0.14, -totalH, st2);
          x = lerp(arch.kneeX, arch.hockX + 0.05, st2);
          z = lerp(outZ, outZ * 1.06, st2);
          rx = lerp(midR * 1.02, lowerR * (t > 0.88 ? 1.24 : 0.92), st2);
          rz = rx * 0.92;
        }
      } else if (arch.kind === 'sprawl') {
        x = Math.sin(t * Math.PI) * arch.kneeX;
        z = Math.sin(t * Math.PI * 0.75) * 0.26;
        rx = lerp(upperR, lowerR, t);
        rz = rx * 0.88;
      } else {
        // Tall slender ungulate foreleg: muscular deltoid -> subtle carpus/knee -> straight slender cannon -> cloven hoof
        if (t < 0.28) {
          var ft = t / 0.28;
          x = lerp(0.00, arch.kneeX, ft);
          rx = lerp(upperR * 1.12, midR * 1.12, ft);
          rz = lerp(upperR * 0.88, midR * 0.92, ft);
        } else if (t < 0.91) {
          var st = (t - 0.28) / 0.63;
          x = lerp(arch.kneeX, arch.hockX, st);
          rx = lerp(midR * 1.04, lowerR * 0.92, st);
          rz = lerp(midR * 0.88, lowerR * 0.84, st);
          // Tiny joint knob at knee (t ~ 0.52)
          if (Math.abs(t - 0.50) < 0.07) { rx *= 1.08; rz *= 1.06; }
        } else {
          var hft = (t - 0.91) / 0.09;
          x = arch.hockX + hft * 0.034;
          rx = lowerR * foot.hoofW * lerp(0.96, 1.20, hft);
          rz = lowerR * foot.hoofW * lerp(0.86, 1.05, hft);
        }
      }

      stations.push({ pos: [x, y, z], rx: rx, ry: rz });
    }

    var bandStart = o.bandStart !== undefined ? o.bandStart : pat.bandStart;
    var legRings = buildSweptTube(mesh, stations, 7, function (segIdx) {
      var t = (segIdx + 0.5) / segCount;
      // Bottom hoof segment
      if (segIdx === segCount - 1) {
        return { color: hoofCol, zone: 'hoof', bone: bone };
      }
      // Crisp alternating horizontal okapi/zebra stripes!
      if (pat.bands > 0 && t >= bandStart) {
        if (pat.bands === 1) {
          return { color: stripeCol, zone: 'leg_stripe', bone: bone };
        }
        // Alternate dark navy & slate-blue cleanly by segment!
        var bandStep = segIdx - Math.floor(bandStart * segCount);
        if (bandStep >= 0 && (bandStep % 2 === 0)) {
          return { color: stripeCol, zone: 'leg_stripe', bone: bone };
        }
      }
      return { color: primary, zone: 'leg', bone: bone };
    }, {
      capStart: false,
      capEnd: true,
      bone: bone
    });

    // Splayed multi-toed lizard/gecko feet for sprawling & squatted reptile legs, OR forward claws for padded paws/talons
    if (arch.kind === 'lizard_sprawl' || arch.kind === 'lizard_squat') {
      var lFoot = stations[stations.length - 1].pos;
      var toeCount = arch.lizardToes || 3;
      var toeCol = arch.webbed ? (o.footColor || o.stripeColor || hoofCol) : hoofCol;
      var toeLen = Math.max(0.14, lowerR * 3.15);
      // Flat ankle palm pad on the ground
      buildFacetedSpike(mesh, [lFoot[0] - lowerR * 0.4, lFoot[1] + 0.025, lFoot[2]], [0.96, -0.10, 0.22], toeLen * 0.55, lowerR * 1.15, lowerR * 0.52, 5, toeCol, { bone: bone, zone: 'lizard_foot' });
      for (var ti = 0; ti < toeCount; ti++) {
        var frac = toeCount === 1 ? 0 : ((ti / (toeCount - 1)) - 0.5) * 2.0; // -1 .. +1
        var dirX = 0.88 - Math.abs(frac) * 0.26;
        var dirZ = 0.28 + frac * 0.68;
        var dl = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
        buildFacetedSpike(
          mesh,
          [lFoot[0] + lowerR * 0.25, lFoot[1] + 0.022, lFoot[2] + frac * lowerR * 0.55],
          [dirX / dl, -0.12, dirZ / dl],
          toeLen * (1.06 - Math.abs(frac) * 0.14),
          lowerR * (arch.webbed ? 0.52 : 0.36),
          lowerR * 0.26,
          4, toeCol, { tipColor: arch.webbed ? toeCol : '#1a1512', bone: bone, zone: 'lizard_toe' }
        );
      }
    } else if (foot.claws > 0) {
      var footPos = stations[stations.length - 1].pos;
      for (var c = -1; c <= 1; c++) {
        buildFacetedSpike(mesh, [footPos[0] + lowerR * 0.8, footPos[1] + 0.03, footPos[2] + c * lowerR * 0.55],
          [0.95, -0.25, c * 0.18], 0.09, 0.018, 0.014, 4, hoofCol, { bone: bone, zone: 'claw' });
      }
    }

    mesh.seamRings.root = {
      indices: legRings[0],
      center: computeRingCenter(mesh, legRings[0]),
      normal: [0, 1, 0],
      color: primary,
      bone: bone
    };

    mesh.sockets = {
      foot: { pos: v3Clone(stations[stations.length - 1].pos), dir: [0, -1, 0], radius: lowerR, color: hoofCol, bone: bone }
    };

    return mesh;
  }

  function buildArmPartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var tip = p.tip;
    var post = p.posture;
    var det = p.detail;

    var primary = o.color || '#4d607e';
    var accent = o.accentColor || o.stripeColor || shadeHex(primary, 0.58);
    var clawCol = o.clawColor || o.hoofColor || '#3a2a22';
    var bone = o.bone || 'arm_l';

    var mesh = createMesh(desc.id);
    var L = arch.len;
    var R = arch.r;

    if (arch.isWing) {
      // Sculpted, articulated 3D wings — 4 distinct anatomical wing types with ZERO gaps between spar & membrane!
      var wLift = Math.max(0.18, (post.lift || 0) + 0.24);
      var sparColor = (arch.key === 'bat_membranous' || arch.key === 'dragon_spined') ? shadeHex(primary, 0.76) : primary;
      var memMain = (arch.key === 'insect_gossamer') ? lerpHex(primary, '#e0f2fe', 0.45)
                  : (arch.key === 'bat_membranous') ? lerpHex(primary, accent, 0.35)
                  : (arch.key === 'dragon_spined') ? lerpHex(primary, accent, 0.42)
                  : primary;
      var memTip = (arch.key === 'insect_gossamer') ? '#f0f9ff' : lerpHex(memMain, accent, 0.38);
      var wAlpha = (arch.key === 'insect_gossamer') ? 0.66 : 1.0;

      // 4-station curved leading wing spar (shoulder -> elbow -> wrist -> wingtip)
      var sparStations = [
        { pos: [0.00, 0.00, 0.00],                 rx: R * 1.15, ry: R * 0.85 },
        { pos: [0.14, wLift * 0.55, L * 0.34],     rx: R * 0.84, ry: R * 0.56 },
        { pos: [0.04, wLift * 0.82, L * 0.68],     rx: R * 0.58, ry: R * 0.36 },
        { pos: [-0.14, wLift * 0.64, L * 1.02],    rx: R * 0.24, ry: R * 0.16 }
      ];
      var sparRings = buildSweptTube(mesh, sparStations, 6, function (segIdx) {
        return { color: (det.band && segIdx % 2 === 1) ? accent : sparColor, zone: 'wing_spar', bone: bone };
      }, { capStart: false, capEnd: true, bone: bone });

      // Helper: sample exact point along the 3-segment curved spar so membranes/feathers ALWAYS weld directly to the bone!
      function sampleSpar(t) {
        var sT = clamp(t, 0, 1) * 3;
        var idx = Math.min(2, Math.floor(sT));
        return v3Lerp(sparStations[idx].pos, sparStations[idx + 1].pos, sT - idx);
      }

      if (arch.key === 'insect_gossamer') {
        // Fairy / Insect Gossamer Wing: translucent iridescent forewing + swept lower hindwing with crisp vein ribs!
        var fwLead = [
          sparStations[0].pos,
          [0.12, wLift * 0.72, L * 0.42],
          [0.02, wLift * 0.96, L * 0.82],
          [-0.12, wLift * 0.78, L * 1.06]
        ];
        var fwTrail = [
          [-0.08, -0.02, 0.02],
          [-0.36, wLift * 0.30, L * 0.38],
          [-0.42, wLift * 0.48, L * 0.74],
          [-0.26, wLift * 0.62, L * 0.98]
        ];
        for (var fi = 0; fi < 3; fi++) {
          var fa0 = addVertex(mesh, fwLead[fi]);
          var fa1 = addVertex(mesh, fwLead[fi + 1]);
          var fb1 = addVertex(mesh, fwTrail[fi + 1]);
          var fb0 = addVertex(mesh, fwTrail[fi]);
          var fCol = (fi === 2) ? memTip : memMain;
          addQuad(mesh, fa0, fa1, fb1, fb0, fCol, { bone: bone, zone: 'wing_membrane', alpha: wAlpha });
          addQuad(mesh, fa0, fb0, fb1, fa1, shadeHex(fCol, 0.90), { bone: bone, zone: 'wing_membrane', alpha: wAlpha });
        }
        // Lower swept hindwing lobe
        var hw0 = addVertex(mesh, [-0.04, -0.02, 0.04]);
        var hw1 = addVertex(mesh, [-0.30, wLift * 0.14, L * 0.44]);
        var hw2 = addVertex(mesh, [-0.56, wLift * 0.02, L * 0.56]);
        var hw3 = addVertex(mesh, [-0.46, -0.10, L * 0.20]);
        addQuad(mesh, hw0, hw1, hw2, hw3, memTip, { bone: bone, zone: 'wing_membrane', alpha: wAlpha });
        addQuad(mesh, hw0, hw3, hw2, hw1, shadeHex(memTip, 0.88), { bone: bone, zone: 'wing_membrane', alpha: wAlpha });
      } else if (arch.key === 'bat_membranous' || arch.key === 'dragon_spined') {
        // Bat & Dragon Wing: wrist claw/horn + 4 radiating finger bones with scalloped leathery membrane webbing!
        var wristPos = sparStations[2].pos;
        var clawLen = (arch.key === 'dragon_spined') ? 0.26 : 0.14;
        buildFacetedSpike(mesh, wristPos, v3Norm([0.75, 0.65, 0.20]), clawLen, R * 0.42, R * 0.34, 4, clawCol, { bone: bone, zone: 'wing_claw' });

        var fingerTips = [
          sparStations[3].pos,
          [-L * 0.42, wLift * 0.36, L * 0.84],
          [-L * 0.56, wLift * 0.16, L * 0.56],
          [-L * 0.52, -0.04,        L * 0.24],
          [-L * 0.26, -0.08,        0.02]
        ];
        // Draw slender dark wing finger bones from wrist to tips
        for (var bi = 1; bi <= 3; bi++) {
          var fVec = v3Sub(fingerTips[bi], wristPos);
          var fLen = v3Len(fVec);
          if (fLen > 0.05) {
            buildFacetedSpike(mesh, wristPos, v3Norm(fVec), fLen, R * 0.34, R * 0.26, 4, sparColor, { bone: bone, zone: 'wing_spar' });
          }
        }
        // Leading-edge patagium webbing (shoulder -> elbow -> wrist -> base)
        var pS0 = addVertex(mesh, sparStations[0].pos);
        var pS1 = addVertex(mesh, sparStations[1].pos);
        var pS2 = addVertex(mesh, sparStations[2].pos);
        var pBodyBack = addVertex(mesh, fingerTips[4]);
        addQuad(mesh, pS0, pS1, pS2, pBodyBack, memMain, { bone: bone, zone: 'wing_membrane' });
        addQuad(mesh, pS0, pBodyBack, pS2, pS1, shadeHex(memMain, 0.84), { bone: bone, zone: 'wing_membrane' });

        // Scalloped membrane fans between adjacent fingers!
        for (var mi = 0; mi < 4; mi++) {
          var tA = fingerTips[mi];
          var tB = fingerTips[mi + 1];
          var midScallop = [
            (tA[0] + tB[0]) * 0.5 + 0.08,
            (tA[1] + tB[1]) * 0.5 + 0.03,
            (tA[2] + tB[2]) * 0.5
          ];
          var rootAnchor = (mi === 3) ? sparStations[1].pos : wristPos;
          var vmR = addVertex(mesh, rootAnchor);
          var vmA = addVertex(mesh, tA);
          var vmM = addVertex(mesh, midScallop);
          var vmB = addVertex(mesh, tB);
          var mCol = (mi % 2 === 0) ? memMain : memTip;
          addQuad(mesh, vmR, vmA, vmM, vmB, mCol, { bone: bone, zone: 'wing_membrane' });
          addQuad(mesh, vmR, vmB, vmM, vmA, shadeHex(mCol, 0.84), { bone: bone, zone: 'wing_membrane' });
        }
      } else {
        // Feathered Bird Wing: curved leading spar + 6 sweeping layered primary & secondary flight feather panels!
        var panels = 6;
        for (var wp = 0; wp < panels; wp++) {
          var t0 = wp / panels;
          var t1 = (wp + 1) / panels;
          var pLead0 = sampleSpar(t0);
          var pLead1 = sampleSpar(t1);
          var chord0 = L * 0.46 * Math.sin((t0 * 0.82 + 0.14) * Math.PI);
          var chord1 = L * 0.46 * Math.sin((t1 * 0.82 + 0.14) * Math.PI);
          var sweep0 = t0 * 0.12;
          var sweep1 = t1 * 0.12;
          var pTrail0 = [pLead0[0] - chord0, pLead0[1] - 0.06, pLead0[2] - sweep0];
          var pTrail1 = [pLead1[0] - chord1, pLead1[1] - 0.06, pLead1[2] - sweep1];
          var a0 = addVertex(mesh, pLead0);
          var a1 = addVertex(mesh, pLead1);
          var b1 = addVertex(mesh, pTrail1);
          var b0 = addVertex(mesh, pTrail0);
          var wCol = (wp >= 4) ? memTip : ((wp % 2 === 0) ? lerpHex(primary, accent, 0.22) : primary);
          addQuad(mesh, a0, a1, b1, b0, wCol, { bone: bone, zone: 'wing_membrane' });
          addQuad(mesh, a0, b0, b1, a1, shadeHex(wCol, 0.86), { bone: bone, zone: 'wing_membrane' });
        }
      }

      mesh.seamRings.root = {
        indices: sparRings[0],
        center: computeRingCenter(mesh, sparRings[0]),
        normal: [0, 0, -1],
        color: primary,
        bone: bone
      };
      return mesh;
    }

    // Articulated arm or flipper
    var stations = [
      { pos: [0, 0, 0], rx: R * 1.15, ry: R * 1.05 },
      { pos: [L * 0.16, -L * 0.26 + post.lift * 0.3, L * 0.18], rx: R * 0.90, ry: R * 0.86 },
      { pos: [L * 0.38 * (1 + post.bend * 0.4), -L * 0.44 + post.lift * 0.5, L * 0.22], rx: R * 0.74, ry: R * 0.72 },
      { pos: [L * 0.62 * (1 + post.bend * 0.3), -L * 0.52 + post.lift * 0.6, L * 0.20], rx: arch.isFin ? R * 1.35 : R * 0.64, ry: arch.isFin ? R * 0.28 : R * 0.60 },
      { pos: [L * 0.76, -L * 0.56 + post.lift * 0.6, L * 0.18], rx: arch.isFin ? R * 0.55 : R * 0.46, ry: arch.isFin ? R * 0.16 : R * 0.42 }
    ];

    var armRings = buildSweptTube(mesh, stations, 6, function (segIdx) {
      return { color: (det.band && segIdx % 2 === 1) ? accent : primary, zone: 'arm', bone: bone };
    }, { capStart: false, capEnd: true, bone: bone });

    if (!arch.isFin) {
      var handPos = stations[stations.length - 1].pos;
      if (arch.isClaw) {
        // === MULTI-SEGMENT CURVED 3D CLAW GEOMETRY (THERIZINOSAURUS SCYTHES, SICKLES, PINCERS, SPADES & TALONS!) ===
        var cStyle = arch.clawStyle || 'therizino';
        var cLenBase = (arch.clawLen || 0.62) * (tip.key === 'feathered_pinion' ? 1.15 : (tip.key === 'hoofed_knuckle' ? 0.82 : 1.0));
        var cCurve = arch.curve || 0.45;
        var cColBase = (cStyle === 'therizino' || cStyle === 'sloth' || cStyle === 'pangolin') ? lerpHex(clawCol, '#efe6cf', 0.52) : clawCol;
        var cColTip  = (cStyle === 'dragon' || cStyle === 'scorpion') ? '#151218' : shadeHex(cColBase, 0.74);

        // Helper: builds a true multi-segment curved tapering 3D scythe/talon blade welded right onto handPos!
        function addCurvedClawBlade(rootPt, dirVec, bladeLen, baseRx, baseRy, curveAmt, colA, colB) {
          var d = v3Norm(dirVec);
          var perpZ = v3Norm([-d[2], 0, d[0] + 0.001]);
          var bSt = [];
          var segs = 5;
          for (var si = 0; si <= segs; si++) {
            var st = si / segs;
            var drop = -Math.pow(st, 1.85) * bladeLen * curveAmt;
            var px = rootPt[0] + d[0] * bladeLen * st;
            var py = rootPt[1] + d[1] * bladeLen * st + drop;
            var pz = rootPt[2] + d[2] * bladeLen * st + perpZ[2] * Math.sin(st * Math.PI) * bladeLen * 0.04;
            var taper = Math.max(0.006, Math.pow(1 - st, 0.78));
            bSt.push({ pos: [px, py, pz], rx: baseRx * taper, ry: baseRy * taper });
          }
          buildSweptTube(mesh, bSt, 5, function (sg) {
            return { color: sg >= 3 ? colB : colA, zone: 'claw_blade', bone: bone };
          }, { capStart: true, capEnd: true, bone: bone });
        }

        if (cStyle === 'pincer' || cStyle === 'scorpion') {
          // Heavy articulated crushing / snapping dual pincer jaws with inner serration teeth!
          var jawBulk = (cStyle === 'pincer') ? 1.55 : 0.95;
          var palmEnd = [handPos[0] + 0.16 * jawBulk, handPos[1] - 0.02, handPos[2] + 0.04];
          buildSweptTube(mesh, [
            { pos: handPos, rx: R * 0.78, ry: R * 0.68 },
            { pos: palmEnd, rx: R * 1.25 * jawBulk, ry: R * 0.95 * jawBulk }
          ], 7, accent, { capStart: true, capEnd: true, bone: bone });
          // Upper pincer jaw
          addCurvedClawBlade([palmEnd[0], palmEnd[1] + R * 0.42, palmEnd[2]], [0.92, 0.34, 0.14], cLenBase, R * 0.52 * jawBulk, R * 0.36 * jawBulk, 0.56, cColBase, cColTip);
          // Lower opposing pincer jaw
          addCurvedClawBlade([palmEnd[0], palmEnd[1] - R * 0.42, palmEnd[2]], [0.94, -0.22, -0.06], cLenBase * 0.92, R * 0.46 * jawBulk, R * 0.32 * jawBulk, -0.34, accent, cColTip);
          // Inner crushing serration teeth
          for (var pt = 0; pt < 3; pt++) {
            buildFacetedSpike(mesh, [palmEnd[0] + cLenBase * (0.24 + pt * 0.22), palmEnd[1] + R * 0.10, palmEnd[2] + 0.02], [0.1, -0.95, 0], 0.075, 0.022, 0.020, 4, '#f5f0e1', { bone: bone, zone: 'pincer_tooth' });
          }
        } else if (cStyle === 'mantis') {
          // Giant folded serrated ambush-predator scythe blade with inner grabbing spines!
          var mCol = lerpHex(primary, '#84cc16', 0.28);
          addCurvedClawBlade(handPos, [0.76, -0.58, 0.14], cLenBase, R * 0.56, R * 0.28, cCurve, mCol, cColTip);
          for (var ms = 0; ms < 5; ms++) {
            var mt = 0.18 + ms * 0.15;
            buildFacetedSpike(mesh, [handPos[0] + cLenBase * mt * 0.72, handPos[1] - cLenBase * mt * 0.62, handPos[2] + 0.06], [-0.55, -0.78, 0.2], 0.11 - ms * 0.01, 0.020, 0.016, 4, '#f4ebd0', { bone: bone, zone: 'mantis_spine' });
          }
        } else {
          // Therizinosaurus Scythe Claws, Raptor Sickles, Megatherium Sloth Hooks, Mole Spades, Grizzly Slashers, Dragon Talons & Pangolin Rippers!
          var nClaws = arch.clawCount || 3;
          if (tip.key === 'five_finger' && nClaws < 5) nClaws = Math.min(5, nClaws + 1);
          var fanSpread = (cStyle === 'spade' ? 0.52 : (cStyle === 'therizino' ? 0.34 : 0.38)) * (0.85 + tip.spread);
          // Broad muscular palm/wrist cuff welding claws cleanly to the forearm
          buildFacetedEllipsoid(mesh, [handPos[0] + 0.04, handPos[1], handPos[2]], R * 0.85, R * 0.58, R * 0.92, 2, 6, accent, { bone: bone, zone: 'claw_palm' });
          for (var ci = 0; ci < nClaws; ci++) {
            var cFrac = nClaws > 1 ? ((ci / (nClaws - 1)) - 0.5) * 2.0 : 0; // -1 .. +1
            var midBoost = (cStyle === 'ripper') ? (1.0 - Math.abs(cFrac) * 0.42) : (1.0 - Math.abs(cFrac) * 0.14);
            var thisLen = cLenBase * midBoost;
            var bladeW = (cStyle === 'spade') ? R * 0.44 : (cStyle === 'therizino' ? R * 0.28 : R * 0.34);
            var bladeH = (cStyle === 'therizino' || cStyle === 'sickle') ? R * 0.48 : R * 0.30;
            var rootOff = [handPos[0] + 0.04, handPos[1] + (cStyle === 'therizino' ? 0.02 : 0), handPos[2] + cFrac * R * 0.82];
            var dirC = [0.88 - Math.abs(cFrac) * 0.14, (cStyle === 'therizino' ? -0.10 : -0.22) + post.lift * 0.22, cFrac * fanSpread + 0.08];
            addCurvedClawBlade(rootOff, dirC, thisLen, bladeW, bladeH, cCurve, cColBase, cColTip);
          }
          // Opposable dewclaw / thumb talon on Dragon & Raptor claws
          if (cStyle === 'dragon' || cStyle === 'sickle') {
            addCurvedClawBlade([handPos[0] - 0.02, handPos[1] - 0.02, handPos[2] - R * 0.65], [0.42, -0.52, -0.72], cLenBase * 0.52, R * 0.24, R * 0.32, 0.55, cColBase, cColTip);
          }
        }
      } else {
        for (var f = 0; f < tip.fingers; f++) {
          var frac = tip.fingers > 1 ? (f / (tip.fingers - 1) - 0.5) : 0;
          var fDir = v3Norm([0.85, -0.30, frac * tip.spread * 2.0]);
          buildFacetedSpike(mesh, handPos, fDir, 0.14, R * 0.24, R * 0.20, 4, clawCol, { bone: bone, zone: 'claw' });
        }
      }
    }

    if (det.spikes) {
      buildFacetedSpike(mesh, stations[2].pos, [-0.6, 0.3, 0.7], 0.14, R * 0.32, R * 0.28, 4, accent, { bone: bone, zone: 'arm_spike' });
    }

    mesh.seamRings.root = {
      indices: armRings[0],
      center: computeRingCenter(mesh, armRings[0]),
      normal: [0, 0, -1],
      color: primary,
      bone: bone
    };

    return mesh;
  }

  function buildEyePartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var brow = p.brow;
    var pup = p.pupil;
    var iris = p.iris;

    var browCol = o.browColor || '#78442a'; // warm chestnut-brown eye wrap
    var irisCol = o.irisColor || iris.hex;
    var glintCol = '#ffffff';
    var bone = o.bone || 'head';

    var mesh = createMesh(desc.id);
    var r = (o.radius !== undefined ? o.radius : arch.r);
    var zOff = arch.stalk;

    // Optional stalked eye peduncle
    if (arch.stalk > 0.005) {
      var stRings = buildSweptTube(mesh, [
        { pos: [0, 0, 0], rx: r * 0.45, ry: r * 0.45 },
        { pos: [0, arch.stalk * 0.65, arch.stalk], rx: r * 0.38, ry: r * 0.38 }
      ], 5, browCol, { capStart: false, capEnd: false, bone: bone });
      mesh.seamRings.root = {
        indices: stRings[0],
        center: computeRingCenter(mesh, stRings[0]),
        normal: [0, 0, -1],
        color: browCol,
        bone: bone
      };
    }

    // 1. Warm chestnut-brown almond brow/eyelid wrap sitting flush on the skull
    var browRings = buildFacetedEllipsoid(
      mesh,
      [0, 0, zOff - brow.depth * 0.35],
      r * arch.stretchX * brow.browR,
      r * arch.stretchY * (brow.browR * 0.78),
      brow.depth * 1.15,
      3, 6, browCol, { bone: bone, zone: 'eye_brow' }
    );

    // 2. Dark glossy cornea / eyeball
    buildFacetedEllipsoid(
      mesh,
      [0.004, -0.002, zOff + brow.depth * 0.32],
      r * arch.stretchX * 0.88,
      r * arch.stretchY * 0.88,
      r * 0.62,
      4, 7, irisCol, { bone: bone, zone: 'eye_iris', spec: 0.75, unlit: false }
    );

    // 3. Crisp bright white catchlight specular facet on the upper-front iris!
    var gr = r * pup.glint;
    buildFacetedEllipsoid(
      mesh,
      [r * 0.24, r * 0.22, zOff + brow.depth * 0.32 + r * 0.56],
      gr, gr * 0.95, gr * 0.45,
      3, 5, glintCol, { bone: bone, zone: 'eye_glint', unlit: true }
    );

    if (!mesh.seamRings.root) {
      mesh.seamRings.root = {
        indices: browRings[0],
        center: computeRingCenter(mesh, browRings[0]),
        normal: [0, 0, -1],
        color: browCol,
        bone: bone
      };
    }

    return mesh;
  }

  function buildTailPartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var post = p.posture;
    var coat = p.coating;
    var lTier = p.lengthTier;

    var primary = o.color || '#4a5d7b';
    var accent = o.accentColor || o.stripeColor || shadeHex(primary, 0.58);
    var bone = o.bone || 'tail';

    var mesh = createMesh(desc.id);
    var len = (o.length !== undefined ? o.length : arch.len * lTier.lenMul);
    var baseR = arch.baseR * lTier.rMul;
    var tipR = arch.tipR * lTier.rMul;
    var segs = len < 0.30 ? 3 : 6;
    var pitch = post.pitch;
    if (o.minPitch !== undefined) pitch = Math.max(o.minPitch, pitch);
    if (o.maxPitch !== undefined) pitch = Math.min(o.maxPitch, pitch);
    var droop = post.droop;
    if (o.naturalDroop) droop = Math.min(droop, -0.18);

    var stations = [];
    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      // Start station 0 slightly embedded forward (+0.05) so tail root is ALWAYS connected inside rump!
      var x = 0.05 - Math.cos(pitch) * len * t;
      var y = Math.sin(pitch) * len * t + droop * len * t * t;
      var z = 0;
      var r = lerp(baseR, tipR, Math.pow(t, 0.85));
      if (arch.club === 1 && t > 0.82) r *= 1.45; // lion tuft
      if (arch.club === 2 && t > 0.78) r *= 1.85; // ankylosaur club
      stations.push({ pos: [x, y, z], rx: r, ry: r * (coat.ridge ? 1.15 : 0.95) });
    }

    var tailRings = buildSweptTube(mesh, stations, 6, function (segIdx) {
      var col = (coat.bands && segIdx % 2 === 1) ? accent : primary;
      if (coat.key === 'tufted_end' && segIdx === segs - 1) col = accent;
      return { color: col, zone: 'tail', bone: bone };
    }, {
      capStart: false,
      capEnd: true,
      bone: bone
    });

    // Optional thagomizer spikes or caudal flukes
    if (arch.club === 3) {
      var tipPos = stations[segs - 1].pos;
      for (var s = -1; s <= 1; s += 2) {
        buildFacetedSpike(mesh, tipPos, [-0.4, 0.35, s * 0.85], 0.24, 0.032, 0.026, 4, accent, { bone: bone, zone: 'tail_spike' });
      }
    }
    if (arch.fluke > 0) {
      var endP = stations[segs].pos;
      var fDir1 = arch.fluke === 1 ? [-0.6, 0.8, 0] : [-0.4, 0, 0.9];
      var fDir2 = arch.fluke === 1 ? [-0.6, -0.7, 0] : [-0.4, 0, -0.9];
      buildFacetedSpike(mesh, endP, fDir1, len * 0.42, 0.04, 0.11, 4, primary, { bone: bone, zone: 'fluke' });
      buildFacetedSpike(mesh, endP, fDir2, len * 0.38, 0.04, 0.11, 4, primary, { bone: bone, zone: 'fluke' });
    }

    mesh.seamRings.root = {
      indices: tailRings[0],
      center: computeRingCenter(mesh, tailRings[0]),
      normal: [1, 0, 0],
      color: primary,
      bone: bone
    };

    return mesh;
  }

  function buildNeckPartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var lTier = p.lengthTier;
    var thick = p.thickness;
    var post = p.posture;

    var primary = o.color || '#4d607e';
    var chestLight = o.chestColor || '#748399';
    var bone = o.bone || 'neck';

    var mesh = createMesh(desc.id);
    var len = (o.length !== undefined ? o.length : arch.len * lTier.lenMul);
    var ang = clamp(arch.ang + post.angOff, o.minAngle !== undefined ? o.minAngle : 0.08, o.maxAngle !== undefined ? o.maxAngle : 1.45);
    var nRMul = (o.radiusMul !== undefined ? o.radiusMul : thick.rMul);
    var baseR = arch.baseR * nRMul;
    var tipR = arch.tipR * nRMul;

    var stations = [];
    var segs = 5;
    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      var cX = Math.sin(t * Math.PI) * arch.curve * len;
      var cY = Math.sin(t * Math.PI) * Math.abs(arch.curve) * 0.4 * len;
      // Slightly root station 0 inside chest socket so neck base is never detached
      var d = (i === 0) ? -0.08 : (t * len);
      var px = Math.cos(ang) * d + cX;
      var py = Math.sin(ang) * d + cY;
      var r = lerp(baseR * 1.14, tipR, Math.pow(t, 0.85));
      var ry = r * (arch.dewlap && t > 0.15 && t < 0.75 ? 1.24 : 1.08);
      stations.push({ pos: [px, py, 0], rx: r, ry: ry });
    }

    var nRings = buildSweptTube(mesh, stations, 8, function (segIdx, sideIdx, a) {
      var sinA = Math.sin(a);
      if (sinA < -0.40) return { color: lerpHex(primary, chestLight, 0.62), zone: 'throat', bone: bone };
      if (arch.plated && sinA > 0.45) return { color: shadeHex(primary, 0.80), zone: 'neck_plate', bone: bone };
      return { color: primary, zone: 'neck', bone: bone };
    }, { alignSideZ: true, capStart: false, capEnd: true, bone: bone });

    var tipPos = v3Clone(stations[segs].pos);
    mesh.seamRings.root = {
      indices: nRings[0],
      center: computeRingCenter(mesh, nRings[0]),
      normal: [-Math.cos(ang), -Math.sin(ang), 0],
      color: primary,
      bone: bone
    };
    mesh.sockets = {
      head: { pos: tipPos, dir: [1, 0, 0], up: [0, 1, 0], radius: tipR, color: primary, bone: 'head' }
    };
    return mesh;
  }

  function buildEarPartMesh(desc, opts) {
    var o = opts || {};
    var p = desc.params;
    var arch = p.archetype;
    var sz = p.size;
    var ang = p.angle;
    var tint = p.tint;

    var primary = o.color || '#4d607e';
    var inner = o.chestColor || lerpHex(primary, '#e2c4a8', 0.45);
    var tipCol = tint.darkTip ? shadeHex(primary, 0.56) : (tint.lightInner ? inner : primary);
    var bone = o.bone || 'head';

    var mesh = createMesh(desc.id);
    var len = (o.length !== undefined ? o.length : arch.len * sz.mul);
    var dir = v3Norm(rotateEulerXYZ(arch.dir, 0, ang.rotY, ang.rotZ));
    var w = arch.w * sz.mul;
    var t = arch.t * sz.mul;

    var earRings = buildFacetedSpike(mesh, [0, 0, 0], dir, len, t, w, 5, primary, {
      tipColor: tipCol,
      curveDir: [0, arch.droop, 0],
      curveAmt: Math.abs(arch.droop) * 1.4,
      segments: arch.key === 'insect_antenna' ? 4 : 3,
      taperPow: arch.key === 'shrew_rounded' ? 0.52 : 0.86,
      bone: bone,
      zone: 'ear'
    });

    mesh.seamRings.root = {
      indices: earRings[0],
      center: computeRingCenter(mesh, earRings[0]),
      normal: v3Scale(dir, -1),
      color: primary,
      bone: bone
    };
    return mesh;
  }

  // ==========================================================================
  // 5B. CUSTOM SCULPTED CLAY PARTS REGISTRY (NEUTRAL CLAY -> COLOR AT END!)
  // ==========================================================================
  var CUSTOM_PARTS_STORAGE_KEY = 'genesis_custom_parts_v1';
  var CUSTOM_ROLE_META = {
    body: { category: 'body', label: 'Body',  defaultBase: 'body_0001', isWing: false },
    head: { category: 'head', label: 'Head',  defaultBase: 'head_0001', isWing: false },
    neck: { category: 'neck', label: 'Neck',  defaultBase: 'neck_0001', isWing: false },
    horn: { category: 'horn', label: 'Horns', defaultBase: 'horn_0201', isWing: false },
    ear:  { category: 'ear',  label: 'Ears',  defaultBase: 'ear_0001',  isWing: false },
    leg:  { category: 'leg',  label: 'Legs',  defaultBase: 'leg_0001',  isWing: false },
    arm:  { category: 'arm',  label: 'Arms',  defaultBase: 'arm_0001',  isWing: false },
    wing: { category: 'arm',  label: 'Wings', defaultBase: 'arm_0801',  isWing: true  },
    eye:  { category: 'eye',  label: 'Eyes',  defaultBase: 'eye_0001',  isWing: false },
    tail: { category: 'tail', label: 'Tail',  defaultBase: 'tail_0001', isWing: false }
  };

  var _customPartsList = [];
  var _customPartsLoaded = false;

  function loadCustomPartsFromStorage() {
    if (_customPartsLoaded) return _customPartsList;
    _customPartsLoaded = true;
    try {
      if (typeof localStorage !== 'undefined') {
        var raw = localStorage.getItem(CUSTOM_PARTS_STORAGE_KEY);
        if (raw) {
          var arr = JSON.parse(raw);
          if (Array.isArray(arr)) _customPartsList = arr;
        }
      }
    } catch (e) {}
    return _customPartsList;
  }

  function persistCustomPartsToStorage() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CUSTOM_PARTS_STORAGE_KEY, JSON.stringify(_customPartsList));
      }
    } catch (e) {}
  }

  function decodeBasePartId(partId) {
    if (!partId || typeof partId !== 'string') return null;
    var m = /^([a-z]+)_(\d+)$/.exec(partId);
    if (!m) return null;
    return decodePartIndex(m[1], parseInt(m[2], 10) - 1);
  }

  // ==========================================================================
  // 4.55 FROM-SCRATCH PRESET-STYLE AI PART SCULPTOR (BUILDS BESPOKE PARTS FROM SCRATCH!)
  // ==========================================================================
  function buildScratchPartMesh(def, o, neutralClayMode) {
    var spec = (def && def.scratchSpec) ? def.scratchSpec : {};
    var role = (def && def.role && CUSTOM_ROLE_META[def.role]) ? def.role : 'body';
    var mesh = createMesh(def.name || ('Scratch ' + role));
    var pCol  = neutralClayMode ? '#adb6c2' : (o.color || '#6b7580');
    var sCol  = neutralClayMode ? '#bcc5d0' : (o.secondaryColor || '#b8c0c8');
    var cCol  = neutralClayMode ? '#9ea8b5' : (o.crownColor || o.accentColor || pCol);
    var stCol = neutralClayMode ? '#8a94a2' : (o.stripeColor || shadeHex(pCol, 0.70));
    var hCol  = neutralClayMode ? '#cfd6df' : (o.hornColor || '#e8e0cc');
    var fCol  = neutralClayMode ? '#7e8896' : (o.hoofColor || o.clawColor || '#322b26');
    var eCol  = neutralClayMode ? '#475569' : (o.irisColor || '#181c22');
    var keepCol = !!(def && def.customColor);
    var bone  = (role === 'head') ? 'head' : (role === 'tail' ? 'tail' : (role === 'neck' ? 'neck' : (role === 'arm' || role === 'wing' ? (o.bone || 'arm_l') : (role === 'leg' ? (o.bone || 'leg_fl') : (role === 'horn' || role === 'ear' || role === 'eye' ? 'head' : 'body')))));

    function faceMeta(col, zone, bName, preserve) {
      return { color: col, zone: zone || role, bone: bName || bone, preserveColor: !!(preserve || keepCol) };
    }

    // 1. FROM-SCRATCH BODY (9-station bespoke swept torso fitted to species anatomy + Wikipedia photo silhouette!)
    if (role === 'body') {
      var bk = spec.bodyKind || 'generic_photo';
      var isFish = (bk.indexOf('fish_') === 0);
      var isInsect = (bk === 'insect_segmented');
      var len = clamp(Number(spec.len) || (isFish ? 1.50 : 1.12), 0.72, 1.90);
      var baseH = clamp(Number(spec.chestH) || 0.32, 0.16, 0.56);
      var baseW = clamp(Number(spec.chestW) || 0.24, 0.12, 0.48);
      var rumpH = clamp(Number(spec.rumpH) || baseH * 0.86, 0.14, 0.52);
      var rumpW = clamp(Number(spec.rumpW) || baseW * 0.88, 0.11, 0.46);
      var arch  = clamp(Number(spec.arch) || 0.04, -0.14, 0.24);
      var prof  = Array.isArray(spec.photoProfile) && spec.photoProfile.length >= 6 ? spec.photoProfile : null;
      var yOff  = isFish ? 0.55 : (bk === 'croc_low' || bk === 'turtle_shell' || bk === 'dino_ankylo' ? 0.42 : (bk === 'bird_keeled' ? 0.62 : 0.78));

      var stArr = [];
      var nSt = 9;
      for (var i = 0; i < nSt; i++) {
        var t = i / (nSt - 1); // 0 = rump (-X), 1 = chest/snout (+X)
        var x = -len * 0.5 + t * len;
        var env = Math.sin(t * Math.PI);
        var capEnv = (i === 0 || i === nSt - 1) ? 0.22 : Math.pow(Math.max(0.18, env), 0.44);
        var ry = (rumpH * (1 - t) + baseH * t) * capEnv;
        var rx = (rumpW * (1 - t) + baseW * t) * capEnv;
        var y = yOff + Math.sin(t * Math.PI) * arch;

        // Species silhouette sculpting
        if (bk === 'elephant_pillar') {
          y += Math.sin(t * Math.PI) * 0.08 + t * 0.05;
          ry *= (0.94 + Math.sin(t * Math.PI) * 0.24);
          rx *= (0.96 + Math.sin(t * Math.PI) * 0.22);
        } else if (bk === 'dino_stego') {
          // Iconic arched Stegosaurus back peaking over hips!
          y += Math.sin(Math.pow(t, 0.78) * Math.PI) * 0.16;
          ry *= (0.92 + Math.sin(t * Math.PI) * 0.24);
        } else if (bk === 'dino_ceratops') {
          y += Math.sin(t * Math.PI) * 0.08 - t * 0.03;
          rx *= 1.18; ry *= 1.06;
        } else if (bk === 'dino_theropod' || bk === 'dino_spino') {
          y += (t - 0.35) * 0.10;
          if (t < 0.35) { ry *= 0.84; rx *= 0.82; }
        } else if (bk === 'bird_keeled') {
          // Deep keeled bird breastbone forward, sleek taper toward tail
          y += (t - 0.42) * 0.14;
          if (t > 0.52) ry *= 1.14;
        } else if (bk === 'giraffe_sloped') {
          // High sloping shoulders down toward rump
          y += (t - 0.5) * 0.24;
        } else if (bk === 'feline_muscular' || bk === 'canine_agile') {
          // Deep chest, tucked athletic waist!
          if (t > 0.22 && t < 0.52) { ry *= 0.78; y += 0.04; }
          if (t >= 0.62) { ry *= 1.10; }
        } else if (bk === 'bear_panda') {
          // Plush rounded barrel torso
          ry *= 1.12; rx *= 1.18;
        } else if (bk === 'penguin_upright' || bk === 'kangaroo_upright') {
          // Upright tilted torso!
          x = -len * 0.32 + t * len * 0.64;
          y = 0.46 + t * (len * 0.66);
          ry *= 0.92; rx *= 1.08;
        } else if (bk === 'croc_low' || bk === 'dino_ankylo') {
          // Wide flat armored low body
          ry *= 0.68; rx *= 1.32;
        } else if (bk === 'insect_segmented') {
          // Pinch waist between abdomen and thorax!
          if (Math.abs(t - 0.55) < 0.14) { rx *= 0.56; ry *= 0.58; }
        } else if (isFish) {
          // Streamlined hydrodynamic fish/shark hull tapering smoothly to peduncle & snout!
          var fEnv = (t < 0.5) ? Math.pow(Math.max(0.14, t * 2), 0.62) : Math.pow(Math.max(0.12, (1 - t) * 2), 0.56);
          rx = baseW * (0.20 + fEnv * 0.92);
          ry = baseH * (0.18 + fEnv * 0.98);
          if (i === nSt - 1) { rx = 0.045; ry = 0.036; }
          if (i === 0) { rx = 0.055; ry = 0.062; }
        }

        // Blend actual Wikipedia Reference Photo silhouette contour directly into the 3D torso stations!
        if (prof && i > 0 && i < nSt - 1 && bk !== 'penguin_upright' && bk !== 'kangaroo_upright') {
          var pIdx = Math.min(prof.length - 1, Math.round(t * (prof.length - 1)));
          var pr = prof[pIdx];
          if (pr && isFinite(pr.h)) {
            var hFactor = clamp(0.76 + pr.h * 0.48, 0.74, 1.24);
            ry = ry * 0.66 + (ry * hFactor) * 0.34;
            if (isFinite(pr.mid)) {
              y += clamp((pr.mid - 0.5) * 0.16, -0.08, 0.08);
            }
          }
        }

        stArr.push({ pos: [x, y, 0], rx: Math.max(0.04, rx), ry: Math.max(0.04, ry) });
      }

      buildSweptTube(mesh, stArr, 10, function (si, sideI, ang) {
        if (Math.sin(ang) < -0.35) return faceMeta(sCol, 'belly', 'body');
        if (Math.sin(ang) > 0.55) return faceMeta(cCol, 'back', 'body');
        return faceMeta(pCol, 'body', 'body');
      }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

      // Integrated from-scratch torso anatomy directly anchored to the exact station spine!
      if (bk === 'fish_shark' || bk === 'fish_hammerhead' || bk === 'fish_torpedo' || bk === 'fish_narwhal') {
        var stMid = stArr[4], stFront = stArr[7], stNose = stArr[8];
        // Dorsal fin rooted deep inside mid-back station
        if (bk !== 'fish_narwhal') {
          var dfH = (bk === 'fish_torpedo') ? 0.24 : 0.44;
          buildFacetedSpike(mesh, [stMid.pos[0] + 0.04, stMid.pos[1] + stMid.ry * 0.55, 0], [-0.36, 0.93, 0], dfH + stMid.ry * 0.45, 0.024, 0.15, 5, faceMeta(pCol, 'dorsal_fin', 'body').color, { tipColor: shadeHex(pCol, 0.85), bone: 'body', zone: 'dorsal_fin' });
        }
        // Symmetrical swept pectoral fins rooted inside lower flanks!
        for (var pSide = -1; pSide <= 1; pSide += 2) {
          buildSweptTube(mesh, [
            { pos: [stFront.pos[0] - 0.10, stFront.pos[1] - stFront.ry * 0.36, pSide * stFront.rx * 0.55], rx: 0.055, ry: 0.022 },
            { pos: [stFront.pos[0] - 0.24, stFront.pos[1] - stFront.ry * 0.56, pSide * (stFront.rx + 0.22)], rx: 0.085, ry: 0.016 },
            { pos: [stFront.pos[0] - 0.38, stFront.pos[1] - stFront.ry * 0.70, pSide * (stFront.rx + 0.42)], rx: 0.036, ry: 0.008 }
          ], 5, pCol, { capStart: true, capEnd: true, bone: 'body' });
        }
        if (bk === 'fish_hammerhead') {
          // Seamless T-shaped cephalofoil hammerhead welded into nose station!
          var hx = stNose.pos[0] - 0.05, hy = stNose.pos[1];
          buildSweptTube(mesh, [
            { pos: [hx - 0.04, hy, -0.42], rx: 0.078, ry: 0.040 },
            { pos: [hx - 0.02, hy, -0.20], rx: 0.098, ry: 0.052 },
            { pos: [hx,        hy,  0.00], rx: 0.115, ry: 0.064 },
            { pos: [hx - 0.02, hy,  0.20], rx: 0.098, ry: 0.052 },
            { pos: [hx - 0.04, hy,  0.42], rx: 0.078, ry: 0.040 }
          ], 8, pCol, { capStart: true, capEnd: true, bone: 'body' });
        } else if (bk === 'fish_narwhal') {
          // Single spiraled ivory narwhal lance rooted deep into front snout!
          var nx0 = stNose.pos[0] - 0.14, ny0 = stNose.pos[1] + 0.01;
          buildSweptTube(mesh, [
            { pos: [nx0,        ny0,        0], rx: 0.034, ry: 0.034 },
            { pos: [nx0 + 0.42, ny0 + 0.03, 0], rx: 0.024, ry: 0.024 },
            { pos: [nx0 + 0.86, ny0 + 0.05, 0], rx: 0.014, ry: 0.014 },
            { pos: [nx0 + 1.24, ny0 + 0.07, 0], rx: 0.004, ry: 0.004 }
          ], 6, hCol, { capStart: true, capEnd: true, bone: 'body' });
        }
      } else if (bk === 'dino_stego') {
        // 7 alternating diamond Stegosaurus plates rooted deep into the EXACT scratch torso stations!
        for (var spi = 1; spi <= 7; spi++) {
          var sSt = stArr[spi];
          var tSp = (spi - 1) / 6;
          var sSide = (spi % 2 === 0) ? -1 : 1;
          var pEmbed = sSt.ry * 0.42;
          var pH = 0.24 + Math.sin(tSp * Math.PI) * 0.28 + pEmbed;
          buildFacetedSpike(mesh, [sSt.pos[0], sSt.pos[1] + sSt.ry - pEmbed, sSide * Math.min(0.052, sSt.rx * 0.34)], [-0.08, 0.99, sSide * 0.14], pH, 0.026, pH * 0.36, 4, cCol, { tipColor: shadeHex(cCol, 1.18), bone: 'body', zone: 'dorsal_plate' });
        }
      } else if (bk === 'dino_spino') {
        // Towering Spinosaurus dorsal spine sail + fleshy ridge rooted directly into stations 1..7!
        var spRidge = [];
        for (var ssi = 1; ssi <= 7; ssi++) {
          var spSt = stArr[ssi];
          var tSs = (ssi - 1) / 6;
          var sEmb = spSt.ry * 0.42;
          var sH = 0.28 + Math.sin(tSs * Math.PI) * 0.48 + sEmb;
          spRidge.push({ pos: [spSt.pos[0], spSt.pos[1] + spSt.ry - sEmb * 0.5, 0], rx: 0.046, ry: 0.08 });
          buildFacetedSpike(mesh, [spSt.pos[0], spSt.pos[1] + spSt.ry - sEmb, 0], [-0.05, 0.99, 0], sH, 0.020, 0.10, 4, (ssi % 2 === 0) ? cCol : stCol, { bone: 'body', zone: 'dorsal_sail' });
        }
        buildSweptTube(mesh, spRidge, 6, cCol, { capStart: true, capEnd: true, bone: 'body' });
      } else if (bk === 'turtle_shell' || bk === 'dino_ankylo') {
        // Domed faceted carapace hugging exact scratch torso stations!
        var shCol = cCol, shRim = shadeHex(cCol, 0.76);
        var carSt = stArr.map(function (st, idx) {
          var m = (idx === 0 || idx === stArr.length - 1) ? 0.78 : 1.24;
          return { pos: [st.pos[0], st.pos[1] + st.ry * 0.14, 0], rx: st.rx * m, ry: st.ry * m };
        });
        buildSweptTube(mesh, carSt, 10, function (si, sideI, ang) {
          if (Math.sin(ang) < -0.22) return faceMeta(sCol, 'plastron', 'body', true);
          return faceMeta(((si + sideI) % 2 === 0) ? shCol : shRim, 'shell', 'body', true);
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });
      } else if (bk === 'camel_humped') {
        var hB = stArr[2], hM = stArr[4], hF = stArr[6];
        buildSweptTube(mesh, [
          { pos: [hB.pos[0], hB.pos[1] + hB.ry * 0.45, 0], rx: hB.rx * 0.66, ry: 0.14 },
          { pos: [hM.pos[0], hM.pos[1] + hM.ry + 0.14, 0], rx: hM.rx * 0.78, ry: 0.28 },
          { pos: [hF.pos[0], hF.pos[1] + hF.ry * 0.45, 0], rx: hF.rx * 0.66, ry: 0.14 }
        ], 8, pCol, { capStart: true, capEnd: true, bone: 'body' });
      } else if (bk === 'croc_low') {
        // Armored dorsal osteoderm scute ridge along back!
        for (var cri = 1; cri <= 7; cri++) {
          var crSt = stArr[cri];
          buildFacetedSpike(mesh, [crSt.pos[0], crSt.pos[1] + crSt.ry * 0.62, 0], [-0.20, 0.98, 0], 0.14, 0.022, 0.048, 4, stCol, { bone: 'body', zone: 'dorsal_plate' });
        }
      }

      // Compute exact surface-flush sockets directly from the scratch torso stations!
      var stTail = stArr[0], stHip = stArr[2], stSh = stArr[6], stChest = stArr[7], stFrontEnd = stArr[8];
      mesh.sockets = {
        neck:      { pos: [stChest.pos[0] + 0.04, stChest.pos[1] + stChest.ry * 0.22, 0], dir: [0.85, 0.52, 0], radius: Math.max(0.08, stChest.rx * 0.58), color: pCol, bone: 'neck' },
        head:      { pos: [stFrontEnd.pos[0] - 0.04, stFrontEnd.pos[1] + 0.02, 0], dir: [1, 0, 0], radius: Math.max(0.08, stChest.rx * 0.52), color: pCol, bone: 'head' },
        tail:      { pos: [stTail.pos[0] + 0.04, stTail.pos[1], 0], dir: [-1, 0, 0], radius: Math.max(0.06, stTail.ry * 0.85), color: pCol, bone: 'tail' },
        shoulderL: { pos: [stSh.pos[0], stSh.pos[1] - stSh.ry * 0.56, -stSh.rx * 0.66], dir: [0, -1, 0], radius: Math.max(0.07, stSh.rx * 0.42), color: pCol, bone: 'leg_fl' },
        shoulderR: { pos: [stSh.pos[0], stSh.pos[1] - stSh.ry * 0.56,  stSh.rx * 0.66], dir: [0, -1, 0], radius: Math.max(0.07, stSh.rx * 0.42), color: pCol, bone: 'leg_fr' },
        hipL:      { pos: [stHip.pos[0], stHip.pos[1] - stHip.ry * 0.56, -stHip.rx * 0.66], dir: [0, -1, 0], radius: Math.max(0.07, stHip.rx * 0.44), color: pCol, bone: 'leg_bl' },
        hipR:      { pos: [stHip.pos[0], stHip.pos[1] - stHip.ry * 0.56,  stHip.rx * 0.66], dir: [0, -1, 0], radius: Math.max(0.07, stHip.rx * 0.44), color: pCol, bone: 'leg_br' },
        armL:      { pos: [stSh.pos[0] + 0.02, stSh.pos[1] + (bk === 'bird_keeled' ? stSh.ry * 0.25 : -stSh.ry * 0.08), -stSh.rx * 0.72], dir: [0, 0.2, -1], radius: Math.max(0.06, stSh.rx * 0.36), color: pCol, bone: 'arm_l' },
        armR:      { pos: [stSh.pos[0] + 0.02, stSh.pos[1] + (bk === 'bird_keeled' ? stSh.ry * 0.25 : -stSh.ry * 0.08),  stSh.rx * 0.72], dir: [0, 0.2,  1], radius: Math.max(0.06, stSh.rx * 0.36), color: pCol, bone: 'arm_r' }
      };
      if (isFish) {
        var eyeZ = (bk === 'fish_hammerhead') ? 0.38 : (stChest.rx * 0.88);
        var eyeX = (bk === 'fish_hammerhead') ? (stFrontEnd.pos[0] - 0.06) : (stChest.pos[0] + 0.04);
        var eyeY = (bk === 'fish_hammerhead') ? (stFrontEnd.pos[1] + 0.02) : (stChest.pos[1] + stChest.ry * 0.28);
        mesh.sockets.eyeL = { pos: [eyeX, eyeY, -eyeZ], dir: [0.2, 0.1, -1], radius: 0.04, color: pCol, bone: 'body' };
        mesh.sockets.eyeR = { pos: [eyeX, eyeY,  eyeZ], dir: [0.2, 0.1,  1], radius: 0.04, color: pCol, bone: 'body' };
      }
      return mesh;
    }

    // 2. FROM-SCRATCH NECK
    if (role === 'neck') {
      var nk = spec.neckKind || 'standard';
      var nLen = clamp(Number(spec.neckLen) || (nk === 'giraffe_tall' ? 1.25 : (nk === 'swan_s_curve' ? 0.82 : (nk === 'thick_pillar' ? 0.32 : (nk === 'avian_short' ? 0.28 : 0.46)))), 0.20, 1.48);
      var r0 = clamp(Number(spec.baseR) || (nk === 'thick_pillar' ? 0.17 : (nk === 'giraffe_tall' || nk === 'swan_s_curve' ? 0.105 : 0.12)), 0.07, 0.22);
      var r1 = r0 * (nk === 'giraffe_tall' || nk === 'swan_s_curve' ? 0.66 : 0.80);
      var nSts = [];
      for (var ni = 0; ni < 6; ni++) {
        var nt = ni / 5;
        var nx, ny;
        if (nk === 'giraffe_tall') {
          nx = nt * nLen * 0.44; ny = nt * nLen * 0.90;
        } else if (nk === 'swan_s_curve') {
          nx = nt * nLen * 0.42 + Math.sin(nt * Math.PI * 1.5) * 0.11;
          ny = nt * nLen * 0.86;
        } else if (nk === 'tapered_low') {
          nx = nt * nLen * 0.90; ny = nt * nLen * 0.24;
        } else if (nk === 'thick_pillar') {
          nx = nt * nLen * 0.78; ny = nt * nLen * 0.46;
        } else {
          nx = nt * nLen * 0.62; ny = nt * nLen * 0.74;
        }
        var nr = r0 * (1 - nt) + r1 * nt;
        nSts.push({ pos: [nx, ny, 0], rx: nr, ry: nr * 1.04 });
      }
      var nTube = buildSweptTube(mesh, nSts, 8, function (si, sideI, ang) {
        if (Math.sin(ang) < -0.32) return faceMeta(sCol, 'throat', 'neck');
        return faceMeta(pCol, 'neck', 'neck');
      }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'neck' });
      var topSt = nSts[nSts.length - 1];
      mesh.sockets = { head: { pos: [topSt.pos[0], topSt.pos[1], 0], dir: [0.85, 0.45, 0], radius: topSt.rx, color: pCol, bone: 'head' } };
      if (nTube && nTube.rings && nTube.rings.length) {
        mesh.seamRings.root = { indices: nTube.rings[0], center: computeRingCenter(mesh, nTube.rings[0]), normal: [-0.8, -0.5, 0], color: pCol, bone: 'neck' };
      }
      return mesh;
    }

    // 3. FROM-SCRATCH HEAD (Unified sculpted skull + jaw + species facial features, just like presets!)
    if (role === 'head') {
      var hk = spec.headKind || 'generic_photo';
      var hSts;
      if (hk === 'elephant') {
        hSts = [
          { pos: [-0.06, 0.00, 0], rx: 0.16, ry: 0.17 },
          { pos: [ 0.08, 0.06, 0], rx: 0.22, ry: 0.24 },
          { pos: [ 0.22, 0.02, 0], rx: 0.19, ry: 0.20 },
          { pos: [ 0.34, -0.04, 0], rx: 0.13, ry: 0.14 }
        ];
      } else if (hk === 'bald_eagle' || hk === 'raptor_bird') {
        hSts = [
          { pos: [-0.06, 0.00, 0], rx: 0.105, ry: 0.108 },
          { pos: [ 0.06, 0.03, 0], rx: 0.118, ry: 0.120 },
          { pos: [ 0.18, 0.02, 0], rx: 0.086, ry: 0.088 },
          { pos: [ 0.26, 0.00, 0], rx: 0.056, ry: 0.060 }
        ];
      } else if (hk === 'triceratops') {
        hSts = [
          { pos: [-0.06, 0.02, 0], rx: 0.18, ry: 0.17 },
          { pos: [ 0.12, 0.03, 0], rx: 0.20, ry: 0.19 },
          { pos: [ 0.30, -0.02, 0], rx: 0.15, ry: 0.15 },
          { pos: [ 0.44, -0.07, 0], rx: 0.09, ry: 0.10 }
        ];
      } else if (hk === 'trex_jaw' || hk === 'dragon_head') {
        hSts = [
          { pos: [-0.08, 0.02, 0], rx: 0.17, ry: 0.18 },
          { pos: [ 0.12, 0.06, 0], rx: 0.19, ry: 0.20 },
          { pos: [ 0.34, 0.04, 0], rx: 0.14, ry: 0.14 },
          { pos: [ 0.54, 0.01, 0], rx: 0.10, ry: 0.10 }
        ];
      } else if (hk === 'croc_jaw') {
        hSts = [
          { pos: [-0.06, 0.00, 0], rx: 0.16, ry: 0.11 },
          { pos: [ 0.14, 0.01, 0], rx: 0.14, ry: 0.09 },
          { pos: [ 0.38, -0.01, 0], rx: 0.095, ry: 0.065 },
          { pos: [ 0.62, -0.02, 0], rx: 0.072, ry: 0.048 }
        ];
      } else if (hk === 'lion_mane' || hk === 'panda_bear') {
        hSts = [
          { pos: [-0.06, 0.00, 0], rx: 0.17, ry: 0.16 },
          { pos: [ 0.08, 0.03, 0], rx: 0.20, ry: 0.19 },
          { pos: [ 0.22, -0.01, 0], rx: 0.15, ry: 0.14 },
          { pos: [ 0.33, -0.03, 0], rx: 0.10, ry: 0.09 }
        ];
      } else if (hk === 'herbivore_long' || hk === 'canine') {
        hSts = [
          { pos: [-0.06, 0.00, 0], rx: 0.12, ry: 0.12 },
          { pos: [ 0.08, 0.04, 0], rx: 0.13, ry: 0.14 },
          { pos: [ 0.26, -0.01, 0], rx: 0.092, ry: 0.092 },
          { pos: [ 0.42, -0.04, 0], rx: 0.064, ry: 0.062 }
        ];
      } else if (hk === 'dino_small') {
        hSts = [
          { pos: [-0.04, 0.00, 0], rx: 0.10, ry: 0.095 },
          { pos: [ 0.08, 0.01, 0], rx: 0.105, ry: 0.10 },
          { pos: [ 0.22, -0.02, 0], rx: 0.068, ry: 0.068 }
        ];
      } else {
        hSts = [
          { pos: [-0.06, 0.00, 0], rx: 0.13, ry: 0.13 },
          { pos: [ 0.08, 0.03, 0], rx: 0.15, ry: 0.15 },
          { pos: [ 0.24, -0.01, 0], rx: 0.11, ry: 0.10 },
          { pos: [ 0.36, -0.03, 0], rx: 0.075, ry: 0.072 }
        ];
      }

      var hTube = buildSweptTube(mesh, hSts, 8, function (si, sideI, ang) {
        if (Math.sin(ang) > 0.48) return faceMeta(cCol, 'crown', 'head');
        if (Math.sin(ang) < -0.40) return faceMeta(sCol, 'jaw', 'head');
        return faceMeta(pCol, 'head', 'head');
      }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'head' });

      var hTip = hSts[hSts.length - 1];
      var hMid = hSts[1];

      // Sculpt integrated facial anatomy straight out of the scratch skull stations!
      if (hk === 'elephant') {
        // Continuous curving trunk growing out of front station + twin sweeping upward ivory tusks!
        buildSweptTube(mesh, [
          { pos: [hTip.pos[0] - 0.08, hTip.pos[1] - 0.01, 0], rx: 0.105, ry: 0.105 },
          { pos: [hTip.pos[0] + 0.10, hTip.pos[1] - 0.08, 0], rx: 0.084, ry: 0.084 },
          { pos: [hTip.pos[0] + 0.24, hTip.pos[1] - 0.28, 0], rx: 0.066, ry: 0.066 },
          { pos: [hTip.pos[0] + 0.30, hTip.pos[1] - 0.54, 0], rx: 0.050, ry: 0.050 },
          { pos: [hTip.pos[0] + 0.26, hTip.pos[1] - 0.78, 0], rx: 0.038, ry: 0.036 },
          { pos: [hTip.pos[0] + 0.38, hTip.pos[1] - 0.90, 0], rx: 0.028, ry: 0.026 }
        ], 8, function (si) { return faceMeta(si % 2 === 0 ? pCol : shadeHex(pCol, 0.92), 'trunk', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
        for (var ets = -1; ets <= 1; ets += 2) {
          buildSweptTube(mesh, [
            { pos: [hTip.pos[0] - 0.10, hTip.pos[1] - 0.04, ets * 0.085], rx: 0.040, ry: 0.040 },
            { pos: [hTip.pos[0] + 0.16, hTip.pos[1] - 0.10, ets * 0.135], rx: 0.033, ry: 0.033 },
            { pos: [hTip.pos[0] + 0.42, hTip.pos[1] - 0.03, ets * 0.175], rx: 0.024, ry: 0.024 },
            { pos: [hTip.pos[0] + 0.62, hTip.pos[1] + 0.15, ets * 0.155], rx: 0.012, ry: 0.012 },
            { pos: [hTip.pos[0] + 0.70, hTip.pos[1] + 0.29, ets * 0.130], rx: 0.004, ry: 0.004 }
          ], 6, faceMeta(hCol, 'tusk', 'head', true).color, { capStart: true, capEnd: true, bone: 'head' });
        }
      } else if (hk === 'bald_eagle' || hk === 'raptor_bird') {
        var bkC = (hk === 'bald_eagle') ? '#f59e0b' : (hCol || '#eab308');
        buildSweptTube(mesh, [
          { pos: [hTip.pos[0] - 0.06, hTip.pos[1] + 0.01, 0], rx: 0.056, ry: 0.060 },
          { pos: [hTip.pos[0] + 0.08, hTip.pos[1] + 0.00, 0], rx: 0.042, ry: 0.046 },
          { pos: [hTip.pos[0] + 0.18, hTip.pos[1] - 0.05, 0], rx: 0.024, ry: 0.028 },
          { pos: [hTip.pos[0] + 0.22, hTip.pos[1] - 0.15, 0], rx: 0.007, ry: 0.009 }
        ], 6, function () { return faceMeta(bkC, 'beak', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (hk === 'duck_bill') {
        buildSweptTube(mesh, [
          { pos: [hTip.pos[0] - 0.06, hTip.pos[1] - 0.01, 0], rx: 0.095, ry: 0.048 },
          { pos: [hTip.pos[0] + 0.14, hTip.pos[1] - 0.03, 0], rx: 0.118, ry: 0.030 },
          { pos: [hTip.pos[0] + 0.30, hTip.pos[1] - 0.04, 0], rx: 0.105, ry: 0.020 },
          { pos: [hTip.pos[0] + 0.36, hTip.pos[1] - 0.04, 0], rx: 0.060, ry: 0.012 }
        ], 8, function () { return faceMeta('#d99a38', 'bill', 'head', true); }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'head' });
      } else if (hk === 'flamingo_beak') {
        buildSweptTube(mesh, [
          { pos: [hTip.pos[0] - 0.05, hTip.pos[1],        0], rx: 0.052, ry: 0.056 },
          { pos: [hTip.pos[0] + 0.14, hTip.pos[1] - 0.02, 0], rx: 0.038, ry: 0.042 },
          { pos: [hTip.pos[0] + 0.28, hTip.pos[1] - 0.12, 0], rx: 0.026, ry: 0.030 },
          { pos: [hTip.pos[0] + 0.34, hTip.pos[1] - 0.24, 0], rx: 0.011, ry: 0.013 }
        ], 6, function (si) { return faceMeta(si >= 2 ? '#1e2430' : cCol, 'beak', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (hk === 'triceratops') {
        // Integrated sweeping scalloped bony frill + 3 horns!
        var frX = -0.02, frY = 0.06;
        buildSweptTube(mesh, [
          { pos: [frX + 0.06, frY,        0], rx: 0.18, ry: 0.16 },
          { pos: [frX - 0.14, frY + 0.14, 0], rx: 0.38, ry: 0.32 },
          { pos: [frX - 0.30, frY + 0.28, 0], rx: 0.46, ry: 0.36 },
          { pos: [frX - 0.35, frY + 0.32, 0], rx: 0.36, ry: 0.07 }
        ], 10, function (si) { return faceMeta(si >= 2 ? cCol : pCol, 'frill', 'head', true); }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'head' });
        for (var tfe = -3; tfe <= 3; tfe++) {
          var tea = tfe * 0.32;
          buildFacetedSpike(mesh, [frX - 0.28, frY + 0.28 + Math.cos(tea) * 0.24, Math.sin(tea) * 0.34], [-0.42, Math.cos(tea) * 0.78, Math.sin(tea) * 0.78], 0.14, 0.026, 0.030, 4, hCol, { bone: 'head', zone: 'frill_spike' });
        }
        for (var ths = -1; ths <= 1; ths += 2) {
          buildFacetedSpike(mesh, [hMid.pos[0] + 0.04, hMid.pos[1] + hMid.ry * 0.55, ths * 0.10], [0.84, 0.48, ths * 0.22], 0.64, 0.038, 0.038, 5, hCol, { bone: 'head', zone: 'horn' });
        }
        buildFacetedSpike(mesh, [hTip.pos[0] - 0.04, hTip.pos[1] + hTip.ry * 0.50, 0], [0.46, 0.88, 0], 0.28, 0.032, 0.032, 5, hCol, { bone: 'head', zone: 'horn' });
      } else if (hk === 'trex_jaw' || hk === 'croc_jaw' || hk === 'dragon_head') {
        // Sculpted lower jaw + sharp white conical teeth!
        buildSweptTube(mesh, [
          { pos: [0.02, -0.06, 0], rx: hMid.rx * 0.72, ry: 0.055 },
          { pos: [hTip.pos[0] * 0.55, -0.08, 0], rx: hTip.rx * 0.92, ry: 0.046 },
          { pos: [hTip.pos[0] * 0.96, -0.07, 0], rx: hTip.rx * 0.72, ry: 0.036 }
        ], 6, function () { return faceMeta(sCol, 'jaw', 'head'); }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'head' });
        var tCount = (hk === 'croc_jaw') ? 5 : 4;
        for (var tti = 0; tti < tCount; tti++) {
          var ttx = 0.18 + tti * ((hTip.pos[0] - 0.20) / Math.max(1, tCount - 1));
          for (var tts = -1; tts <= 1; tts += 2) {
            buildFacetedSpike(mesh, [ttx, -0.01, tts * (hTip.rx * 0.78)], [0.08, -0.99, 0], 0.068, 0.014, 0.014, 4, '#f8fafc', { bone: 'head', zone: 'teeth' });
          }
        }
        if (hk === 'dragon_head') {
          for (var dci = 0; dci < 3; dci++) {
            buildFacetedSpike(mesh, [0.06 - dci * 0.07, hMid.pos[1] + hMid.ry * 0.65, 0], [-0.58, 0.81, 0], 0.26 - dci * 0.04, 0.022, 0.055, 4, cCol, { bone: 'head', zone: 'crest' });
          }
        }
      } else if (hk === 'lion_mane') {
        // Lush royal lion mane collar + 14 layered radial mane tufts!
        buildSweptTube(mesh, [
          { pos: [ 0.06, 0.01, 0], rx: 0.22, ry: 0.22 },
          { pos: [-0.06, 0.01, 0], rx: 0.26, ry: 0.26 },
          { pos: [-0.15, 0.00, 0], rx: 0.16, ry: 0.16 }
        ], 8, function () { return faceMeta(shadeHex(cCol, 0.86), 'mane', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
        for (var lmi = 0; lmi < 14; lmi++) {
          var lma = (lmi / 14) * Math.PI * 2;
          buildFacetedSpike(mesh, [-0.04, 0.01 + Math.sin(lma) * 0.09, Math.cos(lma) * 0.09], [-0.50, Math.sin(lma) * 0.86, Math.cos(lma) * 0.86], 0.34 + (lmi % 2) * 0.06, 0.068, 0.078, 5, (lmi % 2 === 0) ? cCol : shadeHex(cCol, 0.80), { bone: 'head', zone: 'mane' });
        }
      } else if (hk === 'panda_bear' || hk === 'canine') {
        // Crisp dark nose tip!
        buildSweptTube(mesh, [
          { pos: [hTip.pos[0] - 0.02, hTip.pos[1] + 0.01, 0], rx: 0.044, ry: 0.036 },
          { pos: [hTip.pos[0] + 0.03, hTip.pos[1] + 0.01, 0], rx: 0.032, ry: 0.026 }
        ], 6, function () { return faceMeta('#181b22', 'nose', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (hk === 'peacock_crest') {
        for (var pci = 0; pci < 3; pci++) {
          buildFacetedSpike(mesh, [0.06 - pci * 0.04, hMid.pos[1] + hMid.ry * 0.65, 0], [-0.36, 0.93, 0], 0.18, 0.014, 0.036, 4, '#22d3ee', { bone: 'head', zone: 'crest' });
        }
      }

      mesh.sockets = {
        eyeL:  { pos: [hMid.pos[0] + 0.07, hMid.pos[1] + hMid.ry * 0.24, -hMid.rx * 0.84], dir: [0.25, 0.1, -1], radius: 0.036, color: pCol, bone: 'head' },
        eyeR:  { pos: [hMid.pos[0] + 0.07, hMid.pos[1] + hMid.ry * 0.24,  hMid.rx * 0.84], dir: [0.25, 0.1,  1], radius: 0.036, color: pCol, bone: 'head' },
        earL:  { pos: [hMid.pos[0] - 0.06, hMid.pos[1] + hMid.ry * 0.62, -hMid.rx * 0.72], dir: [-0.2, 0.7, -0.7], radius: 0.048, color: pCol, bone: 'head' },
        earR:  { pos: [hMid.pos[0] - 0.06, hMid.pos[1] + hMid.ry * 0.62,  hMid.rx * 0.72], dir: [-0.2, 0.7,  0.7], radius: 0.048, color: pCol, bone: 'head' },
        hornL: { pos: [hMid.pos[0] + 0.02, hMid.pos[1] + hMid.ry * 0.78, -hMid.rx * 0.42], dir: [0.1, 0.95, -0.25], radius: 0.038, color: pCol, bone: 'head' },
        hornR: { pos: [hMid.pos[0] + 0.02, hMid.pos[1] + hMid.ry * 0.78,  hMid.rx * 0.42], dir: [0.1, 0.95,  0.25], radius: 0.038, color: pCol, bone: 'head' },
        crownTop: { pos: [hMid.pos[0] + 0.02, hMid.pos[1] + hMid.ry * 0.82, 0], dir: [0, 1, 0], up: [1, 0, 0], radius: 0.048, color: cCol, bone: 'head' }
      };
      if (hTube && hTube.rings && hTube.rings.length) {
        mesh.seamRings.root = { indices: hTube.rings[0], center: computeRingCenter(mesh, hTube.rings[0]), normal: [-1, 0, 0], color: pCol, bone: 'head' };
      }
      return mesh;
    }

    // 4. FROM-SCRATCH LEG
    if (role === 'leg') {
      var lk = spec.legKind || 'paw_muscular';
      var lH = clamp(Number(spec.legH) || (lk === 'hooved_slender' ? 1.18 : (lk === 'sprawl' ? 0.62 : (lk === 'raptor_talon' ? 0.68 : 0.96))), 0.48, 1.44);
      var lSts;
      if (lk === 'pillar') {
        lSts = [
          { pos: [0, 0.03, 0], rx: 0.155, ry: 0.155 },
          { pos: [0.01, -lH * 0.35, 0], rx: 0.132, ry: 0.132 },
          { pos: [0.00, -lH * 0.72, 0], rx: 0.118, ry: 0.118 },
          { pos: [0.02, -lH, 0], rx: 0.130, ry: 0.130 }
        ];
      } else if (lk === 'hooved_slender') {
        lSts = [
          { pos: [0, 0.03, 0], rx: 0.105, ry: 0.105 },
          { pos: [-0.04, -lH * 0.34, 0], rx: 0.068, ry: 0.068 },
          { pos: [-0.02, -lH * 0.70, 0], rx: 0.046, ry: 0.046 },
          { pos: [0.02, -lH * 0.92, 0], rx: 0.042, ry: 0.042 },
          { pos: [0.03, -lH, 0], rx: 0.052, ry: 0.048 }
        ];
      } else if (lk === 'theropod_hind') {
        lSts = [
          { pos: [0, 0.04, 0], rx: 0.175, ry: 0.165 },
          { pos: [0.09, -lH * 0.36, 0], rx: 0.125, ry: 0.118 },
          { pos: [-0.10, -lH * 0.68, 0], rx: 0.078, ry: 0.078 },
          { pos: [0.02, -lH * 0.96, 0], rx: 0.068, ry: 0.068 }
        ];
      } else if (lk === 'raptor_talon') {
        lSts = [
          { pos: [0, 0.03, 0], rx: 0.092, ry: 0.092 },
          { pos: [0.04, -lH * 0.36, 0], rx: 0.062, ry: 0.062 },
          { pos: [-0.04, -lH * 0.72, 0], rx: 0.036, ry: 0.036 },
          { pos: [0.03, -lH, 0], rx: 0.034, ry: 0.034 }
        ];
      } else if (lk === 'sprawl') {
        lSts = [
          { pos: [0, 0.02, 0], rx: 0.115, ry: 0.115 },
          { pos: [0.03, -lH * 0.42, -0.10], rx: 0.088, ry: 0.088 },
          { pos: [0.05, -lH * 0.82, -0.12], rx: 0.072, ry: 0.072 },
          { pos: [0.09, -lH, -0.11], rx: 0.085, ry: 0.065 }
        ];
      } else if (lk === 'insect_jointed') {
        lSts = [
          { pos: [0, 0.00, 0], rx: 0.038, ry: 0.038 },
          { pos: [0.02, 0.12, -0.22], rx: 0.028, ry: 0.028 },
          { pos: [0.04, -lH * 0.45, -0.34], rx: 0.022, ry: 0.022 },
          { pos: [0.04, -lH * 0.95, -0.28], rx: 0.012, ry: 0.012 }
        ];
      } else {
        // paw_muscular (Lion, Bear, Panda, Wolf)
        lSts = [
          { pos: [0, 0.03, 0], rx: 0.135, ry: 0.135 },
          { pos: [-0.03, -lH * 0.38, 0], rx: 0.100, ry: 0.100 },
          { pos: [-0.01, -lH * 0.74, 0], rx: 0.080, ry: 0.080 },
          { pos: [0.05, -lH, 0], rx: 0.098, ry: 0.080 }
        ];
      }
      var lTube = buildSweptTube(mesh, lSts, 7, function (si) {
        if (si >= lSts.length - 2 && (lk === 'hooved_slender' || lk === 'raptor_talon')) return faceMeta(lk === 'raptor_talon' ? (o.color || '#d99a1e') : fCol, 'hoof', bone, true);
        return faceMeta(pCol, 'leg', bone);
      }, { capStart: true, capEnd: true, bone: bone });
      var footPt = lSts[lSts.length - 1].pos;
      if (lk === 'raptor_talon' || lk === 'theropod_hind') {
        for (var ftI = -1; ftI <= 1; ftI++) {
          buildFacetedSpike(mesh, [footPt[0], footPt[1] + 0.02, footPt[2] + ftI * 0.02], [0.92, -0.28, ftI * 0.34], lk === 'raptor_talon' ? 0.14 : 0.22, 0.016, 0.016, 4, fCol, { bone: bone, zone: 'claw' });
        }
      } else if (lk === 'pillar') {
        for (var tnI = -1; tnI <= 1; tnI++) {
          buildFacetedSpike(mesh, [footPt[0] + 0.09, footPt[1] + 0.03, tnI * 0.048], [0.88, -0.46, tnI * 0.25], 0.055, 0.020, 0.020, 4, hCol, { bone: bone, zone: 'hoof' });
        }
      }
      if (Array.isArray(lTube) && lTube.length) {
        mesh.seamRings.root = { indices: lTube[0], center: computeRingCenter(mesh, lTube[0]), normal: [0, 1, 0], color: pCol, bone: bone };
      }
      // Flip -Z authored scratch bilateral parts to +Z convention so assembleCreature mirrors L(-Z) and R(+Z) OUTWARD!
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
      return mesh;
    }

    // 5. FROM-SCRATCH ARM / WING (Always LEFT-side local coords -Z outward; assembleCreature mirrors Z for right!)
    if (role === 'arm' || role === 'wing') {
      var ak = spec.armKind || (role === 'wing' ? 'feathered_wing' : 'trex_tiny');
      var aTube;
      if (ak === 'feathered_wing' || ak === 'dragon_wing') {
        var spanW = (ak === 'dragon_wing') ? 1.42 : 1.24;
        aTube = buildSweptTube(mesh, [
          { pos: [ 0.02,  0.00,  0.02], rx: 0.088, ry: 0.044 },
          { pos: [ 0.06,  0.14, -spanW * 0.34], rx: 0.118, ry: 0.032 },
          { pos: [ 0.02,  0.18, -spanW * 0.70], rx: 0.098, ry: 0.022 },
          { pos: [-0.08,  0.08, -spanW],        rx: 0.048, ry: 0.014 }
        ], 6, function () { return faceMeta(pCol, 'wing', bone); }, { capStart: true, capEnd: true, bone: bone });
        // Layered sculpted primary & secondary flight feathers / wing membrane panels!
        var fCnt = (ak === 'dragon_wing') ? 5 : 7;
        for (var wfi = 0; wfi < fCnt; wfi++) {
          var wt = (wfi + 1) / (fCnt + 1);
          var wx = 0.05 - wt * 0.10;
          var wy = 0.08 + Math.sin(wt * Math.PI) * 0.12;
          var wz = -spanW * (0.18 + wt * 0.78);
          var fLen = (ak === 'dragon_wing') ? (0.56 - wt * 0.16) : (0.44 + Math.sin(wt * Math.PI) * 0.16);
          buildFacetedSpike(mesh, [wx, wy, wz], [-0.92, -0.14, -0.32 * wt], fLen, 0.014, 0.095, 4, (wfi % 2 === 0) ? pCol : sCol, { bone: bone, zone: 'wing' });
        }
      } else if (ak === 'flipper') {
        aTube = buildSweptTube(mesh, [
          { pos: [ 0.00,  0.00,  0.02], rx: 0.068, ry: 0.036 },
          { pos: [-0.06, -0.08, -0.20], rx: 0.118, ry: 0.026 },
          { pos: [-0.14, -0.18, -0.44], rx: 0.098, ry: 0.018 },
          { pos: [-0.22, -0.24, -0.62], rx: 0.040, ry: 0.010 }
        ], 6, function () { return faceMeta(pCol, 'flipper', bone); }, { capStart: true, capEnd: true, bone: bone });
      } else if (ak === 'pincer') {
        aTube = buildSweptTube(mesh, [
          { pos: [0.00, 0.00,  0.00], rx: 0.055, ry: 0.050 },
          { pos: [0.18, -0.02, -0.16], rx: 0.050, ry: 0.046 },
          { pos: [0.38, -0.04, -0.14], rx: 0.082, ry: 0.062 }
        ], 6, function () { return faceMeta(pCol, 'arm', bone); }, { capStart: true, capEnd: true, bone: bone });
        buildFacetedSpike(mesh, [0.36, -0.04, -0.16], [0.92, 0.05, 0.38], 0.22, 0.026, 0.034, 4, cCol, { bone: bone, zone: 'claw' });
        buildFacetedSpike(mesh, [0.36, -0.04, -0.12], [0.94, -0.05, -0.32], 0.20, 0.022, 0.030, 4, cCol, { bone: bone, zone: 'claw' });
      } else {
        var armL = (ak === 'trex_tiny') ? 0.34 : 0.62;
        aTube = buildSweptTube(mesh, [
          { pos: [0.00,  0.00,  0.00], rx: 0.068, ry: 0.068 },
          { pos: [0.04, -armL * 0.50, -0.06], rx: 0.048, ry: 0.048 },
          { pos: [0.14, -armL * 0.90, -0.05], rx: 0.038, ry: 0.038 }
        ], 6, function () { return faceMeta(pCol, 'arm', bone); }, { capStart: true, capEnd: true, bone: bone });
        buildFacetedSpike(mesh, [0.14, -armL * 0.90, -0.06], [0.85, -0.52, -0.1], 0.09, 0.012, 0.012, 4, fCol, { bone: bone, zone: 'claw' });
        buildFacetedSpike(mesh, [0.14, -armL * 0.90, -0.03], [0.85, -0.52,  0.1], 0.09, 0.012, 0.012, 4, fCol, { bone: bone, zone: 'claw' });
      }
      if (Array.isArray(aTube) && aTube.length) {
        mesh.seamRings.root = { indices: aTube[0], center: computeRingCenter(mesh, aTube[0]), normal: [0, 0, -1], color: pCol, bone: bone };
      }
      // Flip -Z authored scratch wings/arms/pincers/flippers to +Z so they spread OUTWARD instead of crossing inside the chest!
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
      return mesh;
    }

    // 6. FROM-SCRATCH TAIL
    if (role === 'tail') {
      var tk = spec.tailKind || 'heavy_dino';
      var tSts;
      if (tk === 'shark_fluke' || tk === 'whale_fluke') {
        tSts = [
          { pos: [ 0.06, 0, 0], rx: 0.075, ry: 0.080 },
          { pos: [-0.14, 0, 0], rx: 0.058, ry: 0.062 },
          { pos: [-0.30, 0, 0], rx: 0.042, ry: 0.045 }
        ];
      } else if (tk === 'bird_rudder') {
        tSts = [
          { pos: [ 0.06, 0.00, 0], rx: 0.088, ry: 0.048 },
          { pos: [-0.18, 0.02, 0], rx: 0.165, ry: 0.026 },
          { pos: [-0.46, 0.04, 0], rx: 0.240, ry: 0.016 },
          { pos: [-0.58, 0.04, 0], rx: 0.160, ry: 0.010 }
        ];
      } else if (tk === 'paddle_flat') {
        tSts = [
          { pos: [ 0.06,  0.00, 0], rx: 0.085, ry: 0.056 },
          { pos: [-0.22, -0.02, 0], rx: 0.150, ry: 0.028 },
          { pos: [-0.52, -0.04, 0], rx: 0.165, ry: 0.020 },
          { pos: [-0.72, -0.05, 0], rx: 0.090, ry: 0.014 }
        ];
      } else if (tk === 'short_stub') {
        tSts = [
          { pos: [ 0.05,  0.00, 0], rx: 0.075, ry: 0.072 },
          { pos: [-0.12, -0.04, 0], rx: 0.055, ry: 0.052 },
          { pos: [-0.24, -0.08, 0], rx: 0.022, ry: 0.022 }
        ];
      } else if (tk === 'tufted') {
        tSts = [
          { pos: [ 0.05,  0.00, 0], rx: 0.046, ry: 0.046 },
          { pos: [-0.22, -0.10, 0], rx: 0.036, ry: 0.036 },
          { pos: [-0.50, -0.22, 0], rx: 0.028, ry: 0.028 },
          { pos: [-0.76, -0.20, 0], rx: 0.024, ry: 0.024 }
        ];
      } else {
        // heavy_dino / stego_thagomizer / ankylo_club / peacock_fan / scorpion_stinger / bushy
        var tLen = (tk === 'bushy') ? 0.78 : (tk === 'peacock_fan' ? 0.42 : 1.18);
        var rBase = (tk === 'bushy') ? 0.095 : 0.135;
        tSts = [
          { pos: [ 0.06,          0.00, 0], rx: rBase,        ry: rBase * 1.04 },
          { pos: [-tLen * 0.25,  -0.02, 0], rx: rBase * 0.84, ry: rBase * 0.86 },
          { pos: [-tLen * 0.55,  -0.03, 0], rx: rBase * 0.62, ry: rBase * 0.64 },
          { pos: [-tLen * 0.82,   0.00, 0], rx: rBase * 0.42, ry: rBase * 0.44 },
          { pos: [-tLen,          0.02, 0], rx: (tk === 'bushy' ? 0.06 : 0.028), ry: (tk === 'bushy' ? 0.06 : 0.028) }
        ];
      }
      var tTube = buildSweptTube(mesh, tSts, 7, function (si, sideI, ang) {
        if (Math.sin(ang) < -0.35) return faceMeta(sCol, 'tail', 'tail');
        return faceMeta(pCol, 'tail', 'tail');
      }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'tail' });

      var tTip = tSts[tSts.length - 1].pos;
      if (tk === 'shark_fluke') {
        buildFacetedSpike(mesh, [tTip[0] + 0.04, tTip[1], 0], [-0.56,  0.83, 0], 0.64, 0.024, 0.14, 5, pCol, { bone: 'tail', zone: 'tail' });
        buildFacetedSpike(mesh, [tTip[0] + 0.04, tTip[1], 0], [-0.62, -0.78, 0], 0.42, 0.022, 0.11, 5, pCol, { bone: 'tail', zone: 'tail' });
      } else if (tk === 'whale_fluke') {
        for (var wfS = -1; wfS <= 1; wfS += 2) {
          buildFacetedSpike(mesh, [tTip[0] + 0.04, tTip[1], 0], [-0.45, 0, wfS * 0.89], 0.56, 0.022, 0.15, 5, pCol, { bone: 'tail', zone: 'tail' });
        }
      } else if (tk === 'stego_thagomizer') {
        for (var sti = 0; sti < 2; sti++) {
          var sP = tSts[tSts.length - 1 - sti].pos;
          for (var sts = -1; sts <= 1; sts += 2) {
            buildFacetedSpike(mesh, [sP[0] + 0.04, sP[1], sts * 0.018], [-0.26, 0.52, sts * 0.81], 0.38, 0.024, 0.024, 4, hCol, { bone: 'tail', zone: 'tail_spike' });
          }
        }
      } else if (tk === 'ankylo_club') {
        buildSweptTube(mesh, [
          { pos: [tTip[0] + 0.08, tTip[1], 0], rx: 0.062, ry: 0.062 },
          { pos: [tTip[0] - 0.06, tTip[1], 0], rx: 0.175, ry: 0.140 },
          { pos: [tTip[0] - 0.22, tTip[1], 0], rx: 0.180, ry: 0.142 },
          { pos: [tTip[0] - 0.32, tTip[1], 0], rx: 0.082, ry: 0.070 }
        ], 8, function () { return faceMeta(cCol, 'tail_spike', 'tail', true); }, { capStart: true, capEnd: true, bone: 'tail' });
      } else if (tk === 'peacock_fan') {
        for (var pfi = -5; pfi <= 5; pfi++) {
          var pfa = pfi * 0.21;
          buildFacetedSpike(mesh, [tTip[0] + 0.08, tTip[1], 0], [-0.48, Math.cos(pfa) * 0.86, Math.sin(pfa) * 0.88], 1.02 - Math.abs(pfi) * 0.03, 0.018, 0.082, 4, (Math.abs(pfi) % 2 === 0) ? '#0d9488' : '#22d3ee', { tipColor: '#facc15', bone: 'tail', zone: 'fan_tail' });
        }
      } else if (tk === 'scorpion_stinger') {
        buildSweptTube(mesh, [
          { pos: [tTip[0] + 0.08, tTip[1],        0], rx: 0.056, ry: 0.054 },
          { pos: [tTip[0] - 0.12, tTip[1] + 0.18, 0], rx: 0.048, ry: 0.046 },
          { pos: [tTip[0] - 0.08, tTip[1] + 0.44, 0], rx: 0.040, ry: 0.040 },
          { pos: [tTip[0] + 0.14, tTip[1] + 0.58, 0], rx: 0.034, ry: 0.034 },
          { pos: [tTip[0] + 0.28, tTip[1] + 0.50, 0], rx: 0.026, ry: 0.026 }
        ], 6, stCol, { capStart: true, capEnd: true, bone: 'tail' });
        buildFacetedSpike(mesh, [tTip[0] + 0.26, tTip[1] + 0.50, 0], [0.86, -0.50, 0], 0.20, 0.022, 0.022, 4, '#1e1b24', { bone: 'tail', zone: 'stinger' });
      } else if (tk === 'tufted') {
        buildSweptTube(mesh, [
          { pos: [tTip[0] + 0.06, tTip[1],        0], rx: 0.030, ry: 0.030 },
          { pos: [tTip[0] - 0.06, tTip[1] - 0.01, 0], rx: 0.070, ry: 0.070 },
          { pos: [tTip[0] - 0.18, tTip[1] - 0.03, 0], rx: 0.044, ry: 0.044 },
          { pos: [tTip[0] - 0.26, tTip[1] - 0.05, 0], rx: 0.008, ry: 0.008 }
        ], 6, function () { return faceMeta(cCol, 'mane', 'tail', true); }, { capStart: true, capEnd: true, bone: 'tail' });
      }
      if (Array.isArray(tTube) && tTube.length) {
        mesh.seamRings.root = { indices: tTube[0], center: computeRingCenter(mesh, tTube[0]), normal: [1, 0, 0], color: pCol, bone: 'tail' };
      }
      return mesh;
    }

    // 7. FROM-SCRATCH EAR (LEFT-side local coords -Z outward!)
    if (role === 'ear') {
      var ek = spec.earKind || 'pointed_tall';
      var eTube;
      if (ek === 'elephant_fan') {
        eTube = buildSweptTube(mesh, [
          { pos: [ 0.02,  0.00,  0.02], rx: 0.065, ry: 0.110 },
          { pos: [-0.08, -0.04, -0.18], rx: 0.045, ry: 0.240 },
          { pos: [-0.18, -0.10, -0.34], rx: 0.030, ry: 0.260 },
          { pos: [-0.22, -0.16, -0.40], rx: 0.016, ry: 0.120 }
        ], 8, function () { return faceMeta(pCol, 'ear', 'head'); }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (ek === 'round_bear') {
        eTube = buildSweptTube(mesh, [
          { pos: [ 0.00, -0.02,  0.01], rx: 0.055, ry: 0.055 },
          { pos: [-0.02,  0.06, -0.05], rx: 0.072, ry: 0.072 },
          { pos: [-0.03,  0.11, -0.08], rx: 0.042, ry: 0.042 }
        ], 7, function () { return faceMeta(pCol, 'ear', 'head'); }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (ek === 'antenna') {
        eTube = buildSweptTube(mesh, [
          { pos: [0.00, 0.00,  0.00], rx: 0.014, ry: 0.014 },
          { pos: [0.10, 0.14, -0.08], rx: 0.011, ry: 0.011 },
          { pos: [0.24, 0.22, -0.16], rx: 0.007, ry: 0.007 }
        ], 5, function () { return faceMeta(cCol, 'ear', 'head'); }, { capStart: true, capEnd: true, bone: 'head' });
      } else {
        var eH = (ek === 'feline_tri') ? 0.14 : 0.24;
        eTube = buildSweptTube(mesh, [
          { pos: [ 0.00, -0.02,  0.01], rx: 0.048, ry: 0.036 },
          { pos: [-0.02,  eH * 0.52, -0.06], rx: 0.052, ry: 0.028 },
          { pos: [-0.04,  eH,        -0.10], rx: 0.012, ry: 0.010 }
        ], 6, function () { return faceMeta(pCol, 'ear', 'head'); }, { capStart: true, capEnd: true, bone: 'head' });
      }
      if (Array.isArray(eTube) && eTube.length) {
        mesh.seamRings.root = { indices: eTube[0], center: computeRingCenter(mesh, eTube[0]), normal: [0, -0.4, -1], color: pCol, bone: 'head' };
      }
      // Flip -Z authored scratch ears/antennae to +Z so they protrude OUTWARD from the skull!
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
      return mesh;
    }

    // 8. FROM-SCRATCH HORN / ANTLERS (LEFT-side local coords -Z outward!)
    if (role === 'horn') {
      var hrk = spec.hornKind || 'bovid_curved';
      var hrTube;
      if (hrk === 'antlers') {
        var ap0 = [0, -0.04, 0], ap1 = [0.03, 0.15, -0.06], ap2 = [0.01, 0.32, -0.14], ap3 = [-0.04, 0.48, -0.20];
        hrTube = buildSweptTube(mesh, [
          { pos: ap0, rx: 0.028, ry: 0.028 },
          { pos: ap1, rx: 0.022, ry: 0.022 },
          { pos: ap2, rx: 0.018, ry: 0.018 },
          { pos: ap3, rx: 0.010, ry: 0.010 }
        ], 5, function () { return faceMeta(hCol, 'antler', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
        buildFacetedSpike(mesh, ap1, [0.58, 0.78, -0.22], 0.25, 0.018, 0.018, 4, hCol, { bone: 'head', zone: 'antler' });
        buildFacetedSpike(mesh, ap2, [0.42, 0.88, -0.20], 0.27, 0.016, 0.016, 4, hCol, { bone: 'head', zone: 'antler' });
        buildFacetedSpike(mesh, ap3, [-0.28, 0.92, -0.26], 0.22, 0.014, 0.014, 4, hCol, { bone: 'head', zone: 'antler' });
      } else if (hrk === 'ossicones') {
        hrTube = buildSweptTube(mesh, [
          { pos: [0, -0.02, 0], rx: 0.024, ry: 0.024 },
          { pos: [-0.01, 0.12, -0.02], rx: 0.020, ry: 0.020 },
          { pos: [-0.02, 0.17, -0.03], rx: 0.026, ry: 0.026 }
        ], 6, function (si) { return faceMeta(si >= 1 ? cCol : pCol, 'horn', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (hrk === 'rhino_blade' || hrk === 'unicorn_lance') {
        var rLen = (hrk === 'unicorn_lance') ? 0.56 : 0.36;
        hrTube = buildSweptTube(mesh, [
          { pos: [ 0.10, -0.02, 0], rx: 0.052, ry: 0.058 },
          { pos: [ 0.16 + rLen * 0.45, 0.12 + rLen * 0.35, 0], rx: 0.034, ry: 0.038 },
          { pos: [ 0.22 + rLen, 0.22 + rLen * 0.65, 0], rx: 0.008, ry: 0.008 }
        ], 6, function () { return faceMeta(hCol, 'horn', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (hrk === 'ram_curl') {
        hrTube = buildSweptTube(mesh, [
          { pos: [ 0.00, -0.02,  0.00], rx: 0.044, ry: 0.044 },
          { pos: [-0.06,  0.12, -0.10], rx: 0.038, ry: 0.038 },
          { pos: [-0.14,  0.04, -0.18], rx: 0.030, ry: 0.030 },
          { pos: [-0.04, -0.08, -0.20], rx: 0.020, ry: 0.020 },
          { pos: [ 0.08, -0.04, -0.16], rx: 0.009, ry: 0.009 }
        ], 6, function () { return faceMeta(hCol, 'horn', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (hrk === 'dragon_swept') {
        hrTube = buildSweptTube(mesh, [
          { pos: [ 0.00, -0.03,  0.00], rx: 0.044, ry: 0.044 },
          { pos: [-0.14,  0.16, -0.08], rx: 0.034, ry: 0.034 },
          { pos: [-0.36,  0.30, -0.15], rx: 0.022, ry: 0.022 },
          { pos: [-0.56,  0.36, -0.19], rx: 0.006, ry: 0.006 }
        ], 6, function () { return faceMeta(hCol, 'horn', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
      } else {
        hrTube = buildSweptTube(mesh, [
          { pos: [ 0.00, -0.03,  0.00], rx: 0.042, ry: 0.042 },
          { pos: [ 0.05,  0.12, -0.12], rx: 0.032, ry: 0.032 },
          { pos: [ 0.14,  0.28, -0.18], rx: 0.020, ry: 0.020 },
          { pos: [ 0.16,  0.42, -0.13], rx: 0.006, ry: 0.006 }
        ], 6, function () { return faceMeta(hCol, 'horn', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
      }
      if (Array.isArray(hrTube) && hrTube.length) {
        mesh.seamRings.root = { indices: hrTube[0], center: computeRingCenter(mesh, hrTube[0]), normal: [0, -1, 0], color: hCol, bone: 'head' };
      }
      // Flip -Z authored scratch antlers/horns to +Z so they sweep OUTWARD on both sides!
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
      return mesh;
    }

    // 9. FROM-SCRATCH EYE
    var eyk = spec.eyeKind || 'expressive';
    if (eyk === 'panda_patch') {
      // Iconic black oval panda eye patch surrounding the glossy eye!
      buildSweptTube(mesh, [
        { pos: [-0.04, -0.01,  0.015], rx: 0.046, ry: 0.056 },
        { pos: [ 0.00,  0.00, -0.006], rx: 0.068, ry: 0.056 },
        { pos: [ 0.04,  0.01,  0.015], rx: 0.042, ry: 0.048 }
      ], 8, function () { return faceMeta('#151821', 'eye', 'head', true); }, { capStart: true, capEnd: true, bone: 'head' });
    }
    var eyR = (eyk === 'raptor_fierce') ? 0.036 : (eyk === 'compound' ? 0.048 : 0.032);
    buildSweptTube(mesh, [
      { pos: [0, 0,  0.012], rx: eyR * 0.85, ry: eyR * 0.85 },
      { pos: [0, 0, -0.012], rx: eyR,        ry: eyR },
      { pos: [0, 0, -0.026], rx: eyR * 0.56, ry: eyR * 0.56 }
    ], 7, function (si) {
      if (si >= 1) return faceMeta('#0c0f17', 'pupil', 'head', true);
      return faceMeta(eyk === 'raptor_fierce' ? '#eab308' : (eyk === 'compound' ? '#1f2937' : '#f8fafc'), 'eye', 'head', true);
    }, { capStart: true, capEnd: true, bone: 'head' });
    // Flip -Z authored scratch eye/pupil to +Z so pupils face OUTWARD instead of inward into the skull!
    transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
    return mesh;
  }

  function buildCustomClayDeformedMesh(def, opts, neutralClayMode) {
    var role = (def && def.role && CUSTOM_ROLE_META[def.role]) ? def.role : 'body';
    var rMeta = CUSTOM_ROLE_META[role];
    var baseId = (def && def.basePartId && (/^([a-z]+)_(\d+)$/.test(def.basePartId) || PRESET_PART_DEFS[def.basePartId])) ? def.basePartId : rMeta.defaultBase;
    var baseDesc = PRESET_PART_DEFS[baseId] ? makePresetPartDescriptor(PRESET_PART_DEFS[baseId]) : (decodeBasePartId(baseId) || decodeBasePartId(rMeta.defaultBase));
    var buildOpts = neutralClayMode
      ? Object.assign({}, opts || {}, {
          color: '#a3adb8',
          secondaryColor: '#bcc5d0',
          chestColor: '#b0b9c5',
          stripeColor: '#8d97a4',
          accentColor: '#96a0ad',
          crownColor: '#b6c0cc',
          browColor: '#919ba8',
          hoofColor: '#7e8896',
          clawColor: '#7e8896',
          irisColor: '#6b7280'
        })
      : Object.assign({}, opts || {});
    if (!neutralClayMode && def) {
      if (def.customColor) {
        buildOpts.color = def.customColor;
        buildOpts.crownColor = def.customCrownColor || def.customColor;
        buildOpts.accentColor = def.customColor;
      }
      if (def.customSecondaryColor) {
        buildOpts.secondaryColor = def.customSecondaryColor;
        buildOpts.chestColor = def.customSecondaryColor;
      }
      if (def.customStripeColor) {
        buildOpts.stripeColor = def.customStripeColor;
      }
    }

    var mesh;
    if (def && def.fromScratch && def.scratchSpec) {
      mesh = buildScratchPartMesh(def, buildOpts, neutralClayMode);
    } else if (PRESET_PART_DEFS[baseId]) {
      mesh = buildPresetPartMesh(baseId, buildOpts);
    } else switch (baseDesc.category) {
      case 'body': mesh = buildBodyPartMesh(baseDesc, buildOpts); break;
      case 'neck': mesh = buildNeckPartMesh(baseDesc, buildOpts); break;
      case 'head': mesh = buildHeadPartMesh(baseDesc, buildOpts); break;
      case 'ear':  mesh = buildEarPartMesh(baseDesc, buildOpts); break;
      case 'horn': mesh = buildHornPartMesh(baseDesc, buildOpts); break;
      case 'leg':  mesh = buildLegPartMesh(baseDesc, buildOpts); break;
      case 'arm':  mesh = buildArmPartMesh(baseDesc, buildOpts); break;
      case 'eye':  mesh = buildEyePartMesh(baseDesc, buildOpts); break;
      case 'tail': mesh = buildTailPartMesh(baseDesc, buildOpts); break;
      default:     mesh = buildBodyPartMesh(baseDesc, buildOpts); break;
    }

    var verts = mesh.vertices;
    if (!verts.length) return mesh;
    var cx = 0, cy = 0, cz = 0;
    var minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (var i = 0; i < verts.length; i++) {
      var v = verts[i];
      cx += v[0]; cy += v[1]; cz += v[2];
      if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
      if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
      if (v[2] < minZ) minZ = v[2]; if (v[2] > maxZ) maxZ = v[2];
    }
    cx /= verts.length; cy /= verts.length; cz /= verts.length;
    var span = Math.max(0.25, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ));

    var sx = clamp(Number(def && def.sx) || 1.0, 0.35, 2.4);
    var sy = clamp(Number(def && def.sy) || 1.0, 0.35, 2.4);
    var sz = clamp(Number(def && def.sz) || 1.0, 0.35, 2.4);
    var twist = clamp(Number(def && def.twist) || 0, -2.5, 2.5);
    var bulge = clamp(Number(def && def.bulge) || 0, -0.5, 0.9);
    var bumps = (def && Array.isArray(def.bumps)) ? def.bumps : [];

    var ancX = (role === 'body') ? cx : 0;
    var ancY = (role === 'body') ? cy : 0;
    var ancZ = (role === 'body') ? cz : 0;

    function deformPt(pt, applyBumps) {
      var lx = (pt[0] - ancX) * sx;
      var ly = (pt[1] - ancY) * sy;
      var lz = (pt[2] - ancZ) * sz;

      if (Math.abs(bulge) > 0.001) {
        var rDist = Math.hypot(lx, ly, lz);
        var bFactor = 1 + bulge * Math.exp(-(rDist * rDist) / Math.max(0.06, span * span * 0.18));
        lx *= bFactor; ly *= bFactor; lz *= bFactor;
      }

      if (Math.abs(twist) > 0.001) {
        var ang = (lx / Math.max(0.25, span * 0.5)) * twist;
        var ct = Math.cos(ang), st = Math.sin(ang);
        var ny = ly * ct - lz * st;
        var nz = ly * st + lz * ct;
        ly = ny; lz = nz;
      }

      var px = ancX + lx, py = ancY + ly, pz = ancZ + lz;

      if (applyBumps && bumps.length) {
        for (var bi = 0; bi < bumps.length; bi++) {
          var bm = bumps[bi];
          if (!bm || !bm.pos) continue;
          var dx = px - bm.pos[0];
          var dy = py - bm.pos[1];
          var dz = pz - bm.pos[2];
          var d2 = dx * dx + dy * dy + dz * dz;
          var br = Math.max(0.04, Number(bm.r) || 0.22);
          if (d2 >= br * br) continue;
          var w = 1 - Math.sqrt(d2) / br;
          var falloff = w * w * (3 - 2 * w);
          if (bm.mode === 'smooth') {
            px += (bm.pos[0] - px) * falloff * 0.25;
            py += (bm.pos[1] - py) * falloff * 0.25;
            pz += (bm.pos[2] - pz) * falloff * 0.25;
          } else {
            var dirX = bm.dir ? bm.dir[0] : (px - cx);
            var dirY = bm.dir ? bm.dir[1] : (py - cy);
            var dirZ = bm.dir ? bm.dir[2] : (pz - cz);
            var dLen = Math.hypot(dirX, dirY, dirZ) || 1;
            dirX /= dLen; dirY /= dLen; dirZ /= dLen;
            var str = (Number(bm.amt) || 0.12) * (bm.mode === 'spike' ? (falloff * falloff * 2.1) : falloff);
            if (bm.mode === 'carve') str = -Math.abs(str);
            px += dirX * str;
            py += dirY * str;
            pz += dirZ * str;
          }
        }
      }
      return [px, py, pz];
    }

    for (var vi = 0; vi < verts.length; vi++) {
      verts[vi] = deformPt(verts[vi], true);
    }
    if (mesh.sockets) {
      var skKeys = Object.keys(mesh.sockets);
      for (var si = 0; si < skKeys.length; si++) {
        var sk = mesh.sockets[skKeys[si]];
        if (sk && sk.pos) sk.pos = deformPt(sk.pos, false);
      }
    }
    if (mesh.seamRings && mesh.seamRings.root && mesh.seamRings.root.indices) {
      mesh.seamRings.root.center = computeRingCenter(mesh, mesh.seamRings.root.indices);
    }
    // Optional procedural 3D anatomy features sculpted by AI Wikipedia Research!
    if (def && Array.isArray(def.features) && def.features.length) {
      appendCustomAnatomyFeatures(mesh, def.features, role, buildOpts, neutralClayMode);
    }
    if (neutralClayMode) {
      for (var fi = 0; fi < mesh.faces.length; fi++) {
        mesh.faces[fi].color = (fi % 2 === 0) ? '#adb6c2' : '#a1abb8';
      }
    }
    return mesh;
  }

  // Procedural 3D anatomical feature builder welded directly onto CustomParts sculpted by AI Wiki Research!
  // Uses exact local base-mesh surface sampling and deep root embedding so ZERO bits ever float!
  function appendCustomAnatomyFeatures(mesh, features, role, o, neutralClayMode) {
    if (!mesh || !features || !features.length) return;
    var origVertCount = mesh.vertices.length;
    if (!origVertCount) return;

    var pCol = neutralClayMode ? '#adb6c2' : (o.color || '#6b7580');
    var sCol = neutralClayMode ? '#bcc5d0' : (o.secondaryColor || '#b8c0c8');
    var cCol = neutralClayMode ? '#9ea8b5' : (o.crownColor || o.accentColor || pCol);
    var hCol = neutralClayMode ? '#cfd6df' : (o.hornColor || '#e8e0cc');
    var stCol = neutralClayMode ? '#8a94a2' : (o.stripeColor || shadeHex(pCol, 0.72));
    var bone = (role === 'head') ? 'head' : (role === 'tail' ? 'tail' : (role === 'neck' ? 'neck' : (role === 'arm' || role === 'wing' ? (o.bone || 'arm_l') : (role === 'horn' ? (o.bone || 'head') : 'body'))));

    // Compute exact bounding box of the ORIGINAL deformed base mesh (before appending features)
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
    for (var vi = 0; vi < origVertCount; vi++) {
      var v = mesh.vertices[vi];
      if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
      if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
      if (v[2] < minZ) minZ = v[2]; if (v[2] > maxZ) maxZ = v[2];
    }
    var midX = (minX + maxX) * 0.5, midY = (minY + maxY) * 0.5;
    var lenX = Math.max(0.2, maxX - minX), hY = Math.max(0.2, maxY - minY), wZ = Math.max(0.15, maxZ - minZ);

    // Local cross-section surface sampler at any X coordinate along the original base mesh
    function sampleSliceX(targetX, halfWin) {
      var win = Math.max(0.06, halfWin || lenX * 0.14);
      var sTop = -1e9, sBot = 1e9, sMaxZ = -1e9, sMinZ = 1e9, sumY = 0, cnt = 0;
      for (var pass = 0; pass < 2 && cnt < 3; pass++) {
        var curW = pass === 0 ? win : win * 2.6;
        sTop = -1e9; sBot = 1e9; sMaxZ = -1e9; sMinZ = 1e9; sumY = 0; cnt = 0;
        for (var i = 0; i < origVertCount; i++) {
          var p = mesh.vertices[i];
          if (Math.abs(p[0] - targetX) <= curW) {
            if (p[1] > sTop) sTop = p[1];
            if (p[1] < sBot) sBot = p[1];
            if (p[2] > sMaxZ) sMaxZ = p[2];
            if (p[2] < sMinZ) sMinZ = p[2];
            sumY += p[1];
            cnt++;
          }
        }
      }
      if (cnt === 0) {
        return { topY: maxY, botY: minY, midY: midY, halfZ: wZ * 0.5, height: hY };
      }
      return {
        topY: sTop,
        botY: sBot,
        midY: sumY / cnt,
        halfZ: Math.max(0.04, (sMaxZ - sMinZ) * 0.5),
        height: Math.max(0.08, sTop - sBot)
      };
    }

    // Sample the exact frontmost (+X) or rearmost (-X) end cluster of the base mesh (snout tip / tail tip)
    function sampleEndX(which) {
      var isFront = which === 'front';
      var thresh = isFront ? (maxX - lenX * 0.22) : (minX + lenX * 0.22);
      var sTop = -1e9, sBot = 1e9, sMaxZ = -1e9, sMinZ = 1e9, sumY = 0, sumX = 0, cnt = 0;
      for (var i = 0; i < origVertCount; i++) {
        var p = mesh.vertices[i];
        if (isFront ? (p[0] >= thresh) : (p[0] <= thresh)) {
          if (p[1] > sTop) sTop = p[1];
          if (p[1] < sBot) sBot = p[1];
          if (p[2] > sMaxZ) sMaxZ = p[2];
          if (p[2] < sMinZ) sMinZ = p[2];
          sumX += p[0];
          sumY += p[1];
          cnt++;
        }
      }
      if (cnt === 0) {
        return { x: isFront ? maxX : minX, midY: midY, topY: maxY, botY: minY, halfZ: wZ * 0.45, height: hY };
      }
      return {
        x: isFront ? maxX : minX,
        avgX: sumX / cnt,
        midY: sumY / cnt,
        topY: sTop,
        botY: sBot,
        halfZ: Math.max(0.04, (sMaxZ - sMinZ) * 0.5),
        height: Math.max(0.08, sTop - sBot)
      };
    }

    var front = sampleEndX('front');
    var back  = sampleEndX('back');

    for (var fi = 0; fi < features.length; fi++) {
      var ft = features[fi];
      var kind = typeof ft === 'string' ? ft : (ft && ft.kind);
      var col = (ft && ft.color && !neutralClayMode) ? ft.color : null;
      if (!kind) continue;

      if (kind === 'trunk') {
        // Long curving muscular elephant/mammoth trunk rooted deep inside the snout!
        var tCol = col || pCol;
        var tx0 = front.x - Math.min(0.18, lenX * 0.28), ty0 = front.midY - 0.01;
        var tR0 = Math.max(0.085, Math.min(0.13, front.halfZ * 0.72));
        buildSweptTube(mesh, [
          { pos: [tx0,        ty0,        0], rx: tR0,       ry: tR0 },
          { pos: [front.x + 0.06, ty0 - 0.05, 0], rx: tR0 * 0.84, ry: tR0 * 0.84 },
          { pos: [front.x + 0.20, ty0 - 0.22, 0], rx: 0.064, ry: 0.064 },
          { pos: [front.x + 0.28, ty0 - 0.46, 0], rx: 0.048, ry: 0.048 },
          { pos: [front.x + 0.24, ty0 - 0.70, 0], rx: 0.036, ry: 0.036 },
          { pos: [front.x + 0.34, ty0 - 0.82, 0], rx: 0.028, ry: 0.026 }
        ], 8, function (si) { return { color: si % 2 === 0 ? tCol : shadeHex(tCol, 0.92), zone: 'trunk', bone: 'head' }; }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (kind === 'tusks') {
        // Twin long sweeping curved ivory tusks rooted deep inside the upper jaw!
        var tuCol = col || hCol;
        var ux0 = front.x - Math.min(0.20, lenX * 0.30), uy0 = front.midY - 0.03;
        var uz0 = Math.max(0.05, Math.min(0.095, front.halfZ * 0.62));
        for (var ts = -1; ts <= 1; ts += 2) {
          buildSweptTube(mesh, [
            { pos: [ux0,            uy0,        ts * uz0], rx: 0.040, ry: 0.040 },
            { pos: [front.x + 0.14, uy0 - 0.07, ts * (uz0 + 0.05)], rx: 0.033, ry: 0.033 },
            { pos: [front.x + 0.38, uy0 - 0.02, ts * (uz0 + 0.09)], rx: 0.024, ry: 0.024 },
            { pos: [front.x + 0.56, uy0 + 0.14, ts * (uz0 + 0.07)], rx: 0.012, ry: 0.012 },
            { pos: [front.x + 0.64, uy0 + 0.28, ts * (uz0 + 0.04)], rx: 0.004, ry: 0.004 }
          ], 6, tuCol, { capStart: true, capEnd: true, bone: 'head' });
        }
      } else if (kind === 'walrus_tusks') {
        // Twin downward-pointing ivory walrus tusks rooted deep inside the upper snout!
        var wtCol = col || hCol;
        var wx0 = front.x - Math.min(0.16, lenX * 0.26), wy0 = front.midY - 0.02;
        var wz0 = Math.max(0.04, Math.min(0.075, front.halfZ * 0.55));
        for (var wts = -1; wts <= 1; wts += 2) {
          buildSweptTube(mesh, [
            { pos: [wx0,            wy0,        wts * wz0], rx: 0.032, ry: 0.032 },
            { pos: [front.x + 0.02, wy0 - 0.16, wts * (wz0 + 0.01)], rx: 0.024, ry: 0.024 },
            { pos: [front.x - 0.01, wy0 - 0.34, wts * (wz0 + 0.01)], rx: 0.013, ry: 0.013 },
            { pos: [front.x - 0.03, wy0 - 0.44, wts * wz0], rx: 0.004, ry: 0.004 }
          ], 6, wtCol, { capStart: true, capEnd: true, bone: 'head' });
        }
      } else if (kind === 'frill') {
        // Broad flared Triceratops bony neck frill rooted deep into the back of the skull with flush rim horns!
        var fCol = col || pCol;
        var fx0 = back.x + Math.min(0.16, lenX * 0.28), fy0 = back.midY + 0.02;
        var fRimX = fx0 - 0.30, fRimY = fy0 + 0.26;
        buildSweptTube(mesh, [
          { pos: [fx0 + 0.04, fy0 - 0.02, 0], rx: 0.18, ry: 0.16 },
          { pos: [fx0 - 0.14, fy0 + 0.12, 0], rx: 0.38, ry: 0.32 },
          { pos: [fRimX,      fRimY,      0], rx: 0.46, ry: 0.36 },
          { pos: [fRimX - 0.05, fRimY + 0.04, 0], rx: 0.36, ry: 0.07 }
        ], 10, function (si) { return { color: si >= 2 ? cCol : fCol, zone: 'frill', bone: 'head' }; }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'head' });
        // Rim spikes rooted inside station 2 perimeter so every spike merges solidly into the frill edge
        for (var fe = -3; fe <= 3; fe++) {
          var ea = fe * 0.32;
          var rY = Math.cos(ea) * 0.24;
          var rZ = Math.sin(ea) * 0.34;
          buildFacetedSpike(mesh, [fRimX + 0.02, fRimY + rY, rZ], [-0.42, Math.cos(ea) * 0.78, Math.sin(ea) * 0.78], 0.14, 0.028, 0.032, 4, hCol, { bone: 'head', zone: 'frill_spike' });
        }
      } else if (kind === 'tri_horns') {
        // Iconic 3 Triceratops horns rooted deep into local skull surface!
        var thCol = col || hCol;
        var slBrow = sampleSliceX(midX + lenX * 0.05, lenX * 0.20);
        var browZ = Math.max(0.05, Math.min(0.11, slBrow.halfZ * 0.62));
        for (var hs = -1; hs <= 1; hs += 2) {
          buildFacetedSpike(mesh, [midX + lenX * 0.04, slBrow.topY - 0.08, hs * browZ], [0.82, 0.50, hs * 0.24], 0.64, 0.038, 0.038, 5, thCol, { bone: 'head', zone: 'horn' });
        }
        buildFacetedSpike(mesh, [front.x - Math.min(0.10, lenX * 0.16), front.topY - 0.08, 0], [0.45, 0.89, 0], 0.30, 0.034, 0.034, 5, thCol, { bone: 'head', zone: 'horn' });
      } else if (kind === 'shell') {
        // Domed faceted tortoise/turtle/armadillo carapace hugging the actual torso slice heights!
        var shCol = col || cCol;
        var shRim = shadeHex(shCol, 0.76);
        var shXs = [minX + lenX * 0.04, midX - lenX * 0.24, midX, midX + lenX * 0.24, maxX - lenX * 0.04];
        var shMulR = [0.68, 1.18, 1.28, 1.16, 0.66];
        var shMulY = [0.62, 1.12, 1.22, 1.10, 0.60];
        var shSt = [];
        for (var shi = 0; shi < shXs.length; shi++) {
          var slSh = sampleSliceX(shXs[shi], lenX * 0.16);
          shSt.push({
            pos: [shXs[shi], slSh.midY + slSh.height * 0.10, 0],
            rx: Math.max(0.14, slSh.halfZ * shMulR[shi]),
            ry: Math.max(0.12, slSh.height * 0.56 * shMulY[shi])
          });
        }
        buildSweptTube(mesh, shSt, 10, function (si, sideI, ang) {
          if (Math.sin(ang) < -0.25) return { color: sCol, zone: 'plastron', bone: 'body' };
          return { color: ((si + sideI) % 2 === 0) ? shCol : shRim, zone: 'shell', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });
      } else if (kind === 'plates') {
        // Double alternating row of diamond Stegosaurus dorsal armor plates — SAMPLED TO LOCAL SPINE & DEEP-EMBEDDED!
        var plCol = col || cCol;
        for (var pi = 0; pi < 7; pi++) {
          var tP = pi / 6;
          var px = (maxX - lenX * 0.16) - tP * (lenX * 0.68);
          var slP = sampleSliceX(px, lenX * 0.14);
          var embed = Math.max(0.13, slP.height * 0.30);
          var ph = 0.22 + Math.sin(tP * Math.PI) * 0.28 + embed;
          var ps = ((pi % 2 === 0) ? -1 : 1) * Math.min(0.052, slP.halfZ * 0.34);
          buildFacetedSpike(mesh, [px, slP.topY - embed, ps], [-0.10, 0.99, ps * 1.8], ph, 0.026, ph * 0.36, 4, plCol, { tipColor: shadeHex(plCol, 1.18), bone: 'body', zone: 'dorsal_plate' });
        }
      } else if (kind === 'sail') {
        // Towering Spinosaurus / Dimetrodon dorsal spine sail — SAMPLED TO LOCAL SPINE & CONTINUOUS RIDGE BASE!
        var slCol = col || cCol;
        var ridgePts = [];
        for (var si2 = 0; si2 < 9; si2++) {
          var tS = si2 / 8;
          var sx2 = (maxX - lenX * 0.12) - tS * (lenX * 0.76);
          var slS = sampleSliceX(sx2, lenX * 0.13);
          var embedS = Math.max(0.14, slS.height * 0.32);
          var sh2 = 0.26 + Math.sin(tS * Math.PI) * 0.46 + embedS;
          ridgePts.push({ pos: [sx2, slS.topY - embedS * 0.45, 0], rx: 0.045, ry: 0.08 });
          buildFacetedSpike(mesh, [sx2, slS.topY - embedS, 0], [-0.06, 0.99, 0], sh2, 0.020, 0.095, 4, (si2 % 2 === 0) ? slCol : stCol, { bone: 'body', zone: 'dorsal_sail' });
        }
        buildSweptTube(mesh, ridgePts, 6, slCol, { capStart: true, capEnd: true, bone: 'body' });
      } else if (kind === 'mane') {
        // Lush layered royal lion mane halo rooted deep inside the rear of the skull/neck junction!
        var mnCol = col || cCol;
        var mx0 = back.x + Math.min(0.18, lenX * 0.32);
        var mRingR = Math.max(0.04, Math.min(0.085, back.halfZ * 0.52));
        // Solid inner mane collar so zero gaps can show between tufts and head
        buildSweptTube(mesh, [
          { pos: [mx0 + 0.08, back.midY, 0], rx: Math.max(0.14, back.halfZ * 1.12), ry: Math.max(0.14, back.height * 0.56) },
          { pos: [mx0 - 0.05, back.midY, 0], rx: Math.max(0.18, back.halfZ * 1.28), ry: Math.max(0.18, back.height * 0.64) },
          { pos: [mx0 - 0.14, back.midY, 0], rx: Math.max(0.12, back.halfZ * 0.85), ry: Math.max(0.12, back.height * 0.44) }
        ], 8, shadeHex(mnCol, 0.88), { capStart: true, capEnd: true, bone: bone });
        for (var mi = 0; mi < 12; mi++) {
          var ma = (mi / 12) * Math.PI * 2;
          buildFacetedSpike(mesh, [mx0, back.midY + Math.sin(ma) * mRingR, Math.cos(ma) * mRingR], [-0.52, Math.sin(ma) * 0.86, Math.cos(ma) * 0.86], 0.32 + (mi % 2) * 0.07, 0.070, 0.078, 5, (mi % 2 === 0) ? mnCol : shadeHex(mnCol, 0.82), { bone: bone, zone: 'mane' });
        }
      } else if (kind === 'hump') {
        // Prominent camel / bison dorsal hump rooted deep into the local back contour!
        var hmCol = col || pCol;
        var slHB = sampleSliceX(midX - lenX * 0.22, lenX * 0.16);
        var slHM = sampleSliceX(midX,               lenX * 0.16);
        var slHF = sampleSliceX(midX + lenX * 0.22, lenX * 0.16);
        buildSweptTube(mesh, [
          { pos: [midX - lenX * 0.22, slHB.topY - 0.14, 0], rx: Math.min(0.18, slHB.halfZ * 0.78), ry: 0.14 },
          { pos: [midX,               slHM.topY + 0.12, 0], rx: Math.min(0.24, slHM.halfZ * 0.88), ry: 0.28 },
          { pos: [midX + lenX * 0.22, slHF.topY - 0.14, 0], rx: Math.min(0.18, slHF.halfZ * 0.78), ry: 0.14 }
        ], 8, hmCol, { capStart: true, capEnd: true, bone: 'body' });
      } else if (kind === 'bill') {
        // Broad flat duck / platypus bill rooted deep inside the snout!
        var blCol = col || '#d99a38';
        var bx0 = front.x - Math.min(0.16, lenX * 0.28), by0 = front.midY - 0.02;
        buildSweptTube(mesh, [
          { pos: [bx0,            by0,        0], rx: 0.095, ry: 0.052 },
          { pos: [front.x + 0.12, by0 - 0.02, 0], rx: 0.115, ry: 0.032 },
          { pos: [front.x + 0.26, by0 - 0.04, 0], rx: 0.105, ry: 0.022 },
          { pos: [front.x + 0.34, by0 - 0.04, 0], rx: 0.062, ry: 0.014 }
        ], 8, blCol, { alignSideZ: true, capStart: true, capEnd: true, bone: 'head' });
      } else if (kind === 'curved_beak') {
        // Long downward-curved flamingo / ibis / toucan beak rooted deep inside the head!
        var cbCol = col || cCol;
        var cbx0 = front.x - Math.min(0.14, lenX * 0.26), cby0 = front.midY;
        buildSweptTube(mesh, [
          { pos: [cbx0,           cby0,        0], rx: 0.054, ry: 0.058 },
          { pos: [front.x + 0.12, cby0 - 0.02, 0], rx: 0.038, ry: 0.042 },
          { pos: [front.x + 0.26, cby0 - 0.12, 0], rx: 0.026, ry: 0.030 },
          { pos: [front.x + 0.34, cby0 - 0.24, 0], rx: 0.012, ry: 0.014 }
        ], 6, function (si) { return { color: si >= 2 ? '#1e2430' : cbCol, zone: 'beak', bone: 'head' }; }, { capStart: true, capEnd: true, bone: 'head' });
      } else if (kind === 'hooked_beak') {
        // Sharp golden hooked raptor / eagle / hawk / owl beak rooted deep inside the skull!
        var hbCol = col || '#eab308';
        var hbx0 = front.x - Math.min(0.14, lenX * 0.26), hby0 = front.midY + 0.01;
        buildSweptTube(mesh, [
          { pos: [hbx0,           hby0,        0], rx: 0.058, ry: 0.064 },
          { pos: [front.x + 0.08, hby0 - 0.01, 0], rx: 0.042, ry: 0.048 },
          { pos: [front.x + 0.18, hby0 - 0.06, 0], rx: 0.024, ry: 0.028 },
          { pos: [front.x + 0.22, hby0 - 0.16, 0], rx: 0.008, ry: 0.010 }
        ], 6, hbCol, { capStart: true, capEnd: true, bone: 'head' });
      } else if (kind === 'crest') {
        // Swept cranial head crest rooted deep inside the skull roof!
        var crCol = col || cCol;
        var slCr = sampleSliceX(midX - lenX * 0.08, lenX * 0.20);
        for (var ci = 0; ci < 3; ci++) {
          buildFacetedSpike(mesh, [midX - ci * 0.07, slCr.topY - 0.09, 0], [-0.58, 0.81, 0], 0.26 - ci * 0.04, 0.022, 0.055, 4, crCol, { bone: 'head', zone: 'crest' });
        }
      } else if (kind === 'hammerhead') {
        // Wide T-shaped cephalofoil hammerhead shark lobes welded straight into the front snout!
        var hhCol = col || pCol;
        var hhx = front.x - Math.min(0.08, lenX * 0.10), hhy = front.midY;
        buildSweptTube(mesh, [
          { pos: [hhx - 0.04, hhy, -0.44], rx: 0.085, ry: 0.044 },
          { pos: [hhx - 0.02, hhy, -0.22], rx: 0.105, ry: 0.058 },
          { pos: [hhx,        hhy,  0.00], rx: 0.125, ry: 0.072 },
          { pos: [hhx - 0.02, hhy,  0.22], rx: 0.105, ry: 0.058 },
          { pos: [hhx - 0.04, hhy,  0.44], rx: 0.085, ry: 0.044 }
        ], 8, hhCol, { capStart: true, capEnd: true, bone: bone });
      } else if (kind === 'dorsal_fin') {
        // Iconic tall swept shark / orca / dolphin dorsal fin rooted deep into local back surface!
        var dfCol = col || pCol;
        var slDf = sampleSliceX(midX + lenX * 0.04, lenX * 0.16);
        var dfEmbed = Math.max(0.14, slDf.height * 0.32);
        buildFacetedSpike(mesh, [midX + lenX * 0.04, slDf.topY - dfEmbed, 0], [-0.36, 0.93, 0], 0.46 + dfEmbed, 0.028, 0.16, 5, dfCol, { tipColor: shadeHex(dfCol, 0.85), bone: 'body', zone: 'dorsal_fin' });
      } else if (kind === 'fan_tail') {
        // Magnificent Peacock / bird-of-paradise radial tail plume fan rooted deep inside the tail tip!
        var ftCol = col || cCol;
        var ftA = '#22d3ee', ftB = '#facc15';
        var ftx = back.x + Math.min(0.16, lenX * 0.24), fty = back.midY;
        for (var fi2 = -4; fi2 <= 4; fi2++) {
          var fa = fi2 * 0.24;
          buildFacetedSpike(mesh, [ftx, fty, 0], [-0.50, Math.cos(fa) * 0.85, Math.sin(fa) * 0.86], 0.96 - Math.abs(fi2) * 0.04, 0.020, 0.084, 4, (Math.abs(fi2) % 2 === 0) ? ftCol : ftA, { tipColor: ftB, bone: 'tail', zone: 'fan_tail' });
        }
      } else if (kind === 'thagomizer') {
        // 4 sharp Stegosaurus twin tail spikes rooted directly into the exact tail-tip core!
        var thX0 = back.x + Math.min(0.06, lenX * 0.10);
        var thX1 = back.x + Math.min(0.20, lenX * 0.26);
        var slTh0 = sampleSliceX(thX0, lenX * 0.12);
        var slTh1 = sampleSliceX(thX1, lenX * 0.12);
        var thPts = [
          { x: thX0, y: slTh0.midY, z: Math.min(0.022, slTh0.halfZ * 0.35) },
          { x: thX1, y: slTh1.midY, z: Math.min(0.028, slTh1.halfZ * 0.35) }
        ];
        for (var ti = 0; ti < 2; ti++) {
          for (var ts2 = -1; ts2 <= 1; ts2 += 2) {
            buildFacetedSpike(mesh, [thPts[ti].x, thPts[ti].y, ts2 * thPts[ti].z], [-0.26, 0.50, ts2 * 0.82], 0.36, 0.024, 0.024, 4, hCol, { bone: 'tail', zone: 'tail_spike' });
          }
        }
      } else if (kind === 'tail_club') {
        // Heavy armored Ankylosaurus bone tail club welded directly onto the exact tail tip!
        var tcCol = col || cCol;
        var tcx = back.x + Math.min(0.14, lenX * 0.22), tcy = back.midY;
        buildSweptTube(mesh, [
          { pos: [tcx,        tcy, 0], rx: 0.062, ry: 0.062 },
          { pos: [back.x - 0.04, tcy, 0], rx: 0.165, ry: 0.135 },
          { pos: [back.x - 0.18, tcy, 0], rx: 0.175, ry: 0.140 },
          { pos: [back.x - 0.28, tcy, 0], rx: 0.085, ry: 0.075 }
        ], 8, tcCol, { capStart: true, capEnd: true, bone: 'tail' });
      } else if (kind === 'tail_tuft') {
        // Connected fur tuft at tail tip (Lion / Giraffe / Elephant)!
        var tfCol = col || cCol;
        var tfx = back.x + Math.min(0.10, lenX * 0.16), tfy = back.midY;
        buildSweptTube(mesh, [
          { pos: [tfx,        tfy, 0], rx: 0.032, ry: 0.032 },
          { pos: [back.x - 0.06, tfy - 0.02, 0], rx: 0.068, ry: 0.068 },
          { pos: [back.x - 0.16, tfy - 0.04, 0], rx: 0.042, ry: 0.042 },
          { pos: [back.x - 0.24, tfy - 0.06, 0], rx: 0.008, ry: 0.008 }
        ], 6, tfCol, { capStart: true, capEnd: true, bone: 'tail' });
      } else if (kind === 'stinger') {
        // Curved arachnid scorpion tail stinger welded directly onto the exact tail tip!
        var sgCol = col || stCol;
        var sgx = back.x + Math.min(0.12, lenX * 0.20), sgy = back.midY;
        buildSweptTube(mesh, [
          { pos: [sgx,           sgy,        0], rx: 0.062, ry: 0.058 },
          { pos: [back.x - 0.12, sgy + 0.16, 0], rx: 0.052, ry: 0.050 },
          { pos: [back.x - 0.10, sgy + 0.42, 0], rx: 0.044, ry: 0.042 },
          { pos: [back.x + 0.10, sgy + 0.56, 0], rx: 0.036, ry: 0.036 },
          { pos: [back.x + 0.26, sgy + 0.50, 0], rx: 0.028, ry: 0.028 }
        ], 6, sgCol, { capStart: true, capEnd: true, bone: 'tail' });
        buildFacetedSpike(mesh, [back.x + 0.24, sgy + 0.50, 0], [0.86, -0.50, 0], 0.19, 0.022, 0.022, 4, '#1e1b24', { bone: 'tail', zone: 'stinger' });
      } else if (kind === 'antlers') {
        // Multi-tine branched deer / elk / moose antlers — 100% physically welded beam & tines (LEFT-side local coords, mirrored for right)!
        var anCol = col || hCol;
        var p0 = [0, -0.04, 0];
        var p1 = [0.03, 0.14, -0.05];
        var p2 = [0.01, 0.30, -0.12];
        var p3 = [-0.04, 0.45, -0.18];
        buildSweptTube(mesh, [
          { pos: p0, rx: 0.026, ry: 0.026 },
          { pos: p1, rx: 0.022, ry: 0.022 },
          { pos: p2, rx: 0.018, ry: 0.018 },
          { pos: p3, rx: 0.010, ry: 0.010 }
        ], 5, anCol, { capStart: true, capEnd: true, bone: 'head' });
        buildFacetedSpike(mesh, p1, [0.58, 0.78, -0.22], 0.24, 0.018, 0.018, 4, anCol, { bone: 'head', zone: 'antler' });
        buildFacetedSpike(mesh, p2, [0.42, 0.88, -0.20], 0.26, 0.016, 0.016, 4, anCol, { bone: 'head', zone: 'antler' });
        buildFacetedSpike(mesh, p3, [-0.28, 0.92, -0.26], 0.22, 0.014, 0.014, 4, anCol, { bone: 'head', zone: 'antler' });
      } else if (kind === 'narwhal_tusk') {
        // Single long spiraled ivory narwhal unicorn lance rooted deep inside the snout!
        var ntx = front.x - Math.min(0.18, lenX * 0.26), nty = front.midY + 0.01;
        buildSweptTube(mesh, [
          { pos: [ntx,            nty,        0], rx: 0.036, ry: 0.036 },
          { pos: [front.x + 0.32, nty + 0.03, 0], rx: 0.025, ry: 0.025 },
          { pos: [front.x + 0.74, nty + 0.05, 0], rx: 0.015, ry: 0.015 },
          { pos: [front.x + 1.14, nty + 0.07, 0], rx: 0.004, ry: 0.004 }
        ], 6, hCol, { capStart: true, capEnd: true, bone: bone });
      } else if (kind === 'flippers') {
        // Sleek wide aquatic sea-turtle / penguin / seal / walrus flippers in LEFT-side local coords (-Z outward; assembleCreature mirrors Z for right!)
        var flCol = col || pCol;
        buildSweptTube(mesh, [
          { pos: [ 0.00,  0.00,  0.02], rx: 0.065, ry: 0.036 },
          { pos: [-0.06, -0.08, -0.18], rx: 0.115, ry: 0.028 },
          { pos: [-0.14, -0.16, -0.40], rx: 0.095, ry: 0.020 },
          { pos: [-0.20, -0.22, -0.58], rx: 0.042, ry: 0.012 }
        ], 6, flCol, { capStart: true, capEnd: true, bone: bone });
      }
    }
  }

  function makeCustomPartDescriptor(def) {
    var role = (def && CUSTOM_ROLE_META[def.role]) ? def.role : 'body';
    var rMeta = CUSTOM_ROLE_META[role];
    var baseDesc = decodeBasePartId(def.basePartId) || decodeBasePartId(rMeta.defaultBase);
    var archCopy = baseDesc && baseDesc.params && baseDesc.params.archetype
      ? Object.assign({}, baseDesc.params.archetype, {
          label: def.name || ('Custom ' + rMeta.label),
          isWing: role === 'wing' ? true : (role === 'arm' ? false : !!baseDesc.params.archetype.isWing),
          isCustom: true
        })
      : { key: 'custom_' + role, label: def.name || ('Custom ' + rMeta.label), len: 1.0, chestH: 0.36, chestW: 0.25, rumpH: 0.30, rumpW: 0.22, neckLen: 0.5, upperR: 0.12, baseR: 0.12, isWing: role === 'wing', isCustom: true };
    var paramsCopy = baseDesc && baseDesc.params ? Object.assign({}, baseDesc.params, { archetype: archCopy }) : { archetype: archCopy };
    return {
      id: def.id,
      category: rMeta.category,
      role: role,
      isCustom: true,
      customDef: def,
      index: -1,
      name: '⭐ ' + (def.name || ('Custom ' + rMeta.label)) + ' (Custom ' + rMeta.label + ')',
      params: paramsCopy,
      symmetry: (rMeta.category === 'leg' || rMeta.category === 'arm' || rMeta.category === 'eye' || rMeta.category === 'ear' || rMeta.category === 'horn') ? 'bilateral' : 'midline'
    };
  }

  var CustomParts = {
    ROLE_META: CUSTOM_ROLE_META,
    list: function (filterRoleOrCat) {
      var all = loadCustomPartsFromStorage();
      if (!filterRoleOrCat || filterRoleOrCat === 'all') return all.slice();
      return all.filter(function (p) {
        if (p.role === filterRoleOrCat) return true;
        var rm = CUSTOM_ROLE_META[p.role];
        return rm && rm.category === filterRoleOrCat;
      });
    },
    get: function (id) {
      var all = loadCustomPartsFromStorage();
      for (var i = 0; i < all.length; i++) {
        if (all[i].id === id) return all[i];
      }
      return null;
    },
    save: function (def) {
      var all = loadCustomPartsFromStorage();
      var role = (def && CUSTOM_ROLE_META[def.role]) ? def.role : 'body';
      var rMeta = CUSTOM_ROLE_META[role];
      var id = (def && def.id && String(def.id).indexOf('custom_') === 0)
        ? def.id
        : ('custom_' + role + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 999));
      var clean = {
        id: id,
        name: (def && def.name && String(def.name).trim()) ? String(def.name).trim().slice(0, 36) : ('Custom ' + rMeta.label + ' ' + (all.length + 1)),
        role: role,
        category: rMeta.category,
        basePartId: (def && def.basePartId) || rMeta.defaultBase,
        sx: clamp(Number(def && def.sx) || 1.0, 0.35, 2.4),
        sy: clamp(Number(def && def.sy) || 1.0, 0.35, 2.4),
        sz: clamp(Number(def && def.sz) || 1.0, 0.35, 2.4),
        twist: clamp(Number(def && def.twist) || 0, -2.5, 2.5),
        bulge: clamp(Number(def && def.bulge) || 0, -0.5, 0.9),
        bumps: Array.isArray(def && def.bumps) ? def.bumps.slice(0, 96).map(function (b) {
          return { pos: [Number(b.pos[0]) || 0, Number(b.pos[1]) || 0, Number(b.pos[2]) || 0], dir: b.dir ? [Number(b.dir[0]) || 0, Number(b.dir[1]) || 1, Number(b.dir[2]) || 0] : null, r: Number(b.r) || 0.2, amt: Number(b.amt) || 0.12, mode: b.mode || 'pull' };
        }) : [],
        features: Array.isArray(def && def.features) ? def.features.slice(0, 8) : [],
        customColor: (def && typeof def.customColor === 'string' && def.customColor) ? def.customColor : null,
        customSecondaryColor: (def && typeof def.customSecondaryColor === 'string' && def.customSecondaryColor) ? def.customSecondaryColor : null,
        customCrownColor: (def && typeof def.customCrownColor === 'string' && def.customCrownColor) ? def.customCrownColor : null,
        customStripeColor: (def && typeof def.customStripeColor === 'string' && def.customStripeColor) ? def.customStripeColor : null,
        fromScratch: !!(def && def.fromScratch),
        scratchSpec: (def && def.scratchSpec && typeof def.scratchSpec === 'object') ? def.scratchSpec : null,
        isWikiPart: !!(def && def.isWikiPart)
      };
      var idx = -1;
      for (var i = 0; i < all.length; i++) if (all[i].id === id) { idx = i; break; }
      if (idx >= 0) all[idx] = clean;
      else {
        all.push(clean);
        // Keep storage tidy: if > 80 custom parts, prune oldest auto-generated Wiki parts first (never user clay parts!)
        while (all.length > 80) {
          var wIdx = -1;
          for (var wi = 0; wi < all.length - 1; wi++) { if (all[wi].isWikiPart) { wIdx = wi; break; } }
          if (wIdx >= 0) all.splice(wIdx, 1);
          else break;
        }
      }
      persistCustomPartsToStorage();
      return clean;
    },
    remove: function (id) {
      var all = loadCustomPartsFromStorage();
      for (var i = all.length - 1; i >= 0; i--) {
        if (all[i].id === id) all.splice(i, 1);
      }
      persistCustomPartsToStorage();
    },
    buildClayMesh: buildCustomClayDeformedMesh,
    renderClayPreview: function (ctx, mesh, opts) {
      if (!ctx || !mesh || !mesh.vertices || !mesh.vertices.length) return null;
      var o = opts || {};
      var W = o.width || ctx.canvas.width || 420;
      var H = o.height || ctx.canvas.height || 340;
      var cx = W * 0.5, cy = H * 0.52;
      var yaw = o.yaw !== undefined ? o.yaw : 0.65;
      var pitch = o.pitch !== undefined ? o.pitch : 0.25;
      var zoom = o.zoom || 1.0;

      var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
      for (var i = 0; i < mesh.vertices.length; i++) {
        var v = mesh.vertices[i];
        if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
        if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
        if (v[2] < minZ) minZ = v[2]; if (v[2] > maxZ) maxZ = v[2];
      }
      var midX = (minX + maxX) * 0.5, midY = (minY + maxY) * 0.5, midZ = (minZ + maxZ) * 0.5;
      var radius = Math.max(0.18, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5);
      var scale = (Math.min(W, H) * 0.38 * zoom) / radius;
      var cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
      var cp = Math.cos(pitch), sp = Math.sin(pitch);

      var proj = new Array(mesh.vertices.length);
      for (var vi = 0; vi < mesh.vertices.length; vi++) {
        var vv = mesh.vertices[vi];
        var dx = vv[0] - midX, dy = vv[1] - midY, dz = vv[2] - midZ;
        var rx = dx * cyaw - dz * syaw;
        var rz = dx * syaw + dz * cyaw;
        var ry = dy * cp - rz * sp;
        var rz2 = dy * sp + rz * cp;
        var persp = 1 / (1 + clamp(rz2 / (radius * 7.5), -0.35, 0.8));
        proj[vi] = [cx + rx * scale * persp, cy - ry * scale * persp, rz2];
      }

      var tris = [];
      var lx = 0.45, ly = 0.72, lz = -0.52;
      for (var fi = 0; fi < mesh.faces.length; fi++) {
        var f = mesh.faces[fi];
        var pA = proj[f.a], pB = proj[f.b], pC = proj[f.c];
        if (!pA || !pB || !pC) continue;
        var va = mesh.vertices[f.a], vb = mesh.vertices[f.b], vc = mesh.vertices[f.c];
        var e1x = vb[0] - va[0], e1y = vb[1] - va[1], e1z = vb[2] - va[2];
        var e2x = vc[0] - va[0], e2y = vc[1] - va[1], e2z = vc[2] - va[2];
        var nx = e1y * e2z - e1z * e2y;
        var ny = e1z * e2x - e1x * e2z;
        var nz = e1x * e2y - e1y * e2x;
        var nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        var rnx = nx * cyaw - nz * syaw;
        var rnz = nx * syaw + nz * cyaw;
        var rny = ny * cp - rnz * sp;
        var rnz2 = ny * sp + rnz * cp;
        var ndl = Math.max(0, rnx * lx + rny * ly + rnz2 * lz);
        var rim = Math.pow(1 - Math.abs(rnz2), 2) * 0.22;
        var shade = clamp(0.36 + ndl * 0.56 + rim, 0.22, 0.98);
        var gVal = Math.round(shade * 228);
        tris.push({
          z: (pA[2] + pB[2] + pC[2]) / 3,
          pA: pA, pB: pB, pC: pC,
          vCenter: [(va[0] + vb[0] + vc[0]) / 3, (va[1] + vb[1] + vc[1]) / 3, (va[2] + vb[2] + vc[2]) / 3],
          nrm: [nx, ny, nz],
          col: 'rgb(' + gVal + ',' + Math.round(gVal * 1.02) + ',' + Math.min(255, Math.round(gVal * 1.06)) + ')'
        });
      }
      tris.sort(function (a, b) { return b.z - a.z; });

      ctx.save();
      for (var ti = 0; ti < tris.length; ti++) {
        var t = tris[ti];
        ctx.beginPath();
        ctx.moveTo(t.pA[0], t.pA[1]);
        ctx.lineTo(t.pB[0], t.pB[1]);
        ctx.lineTo(t.pC[0], t.pC[1]);
        ctx.closePath();
        ctx.fillStyle = t.col;
        ctx.fill();
        ctx.strokeStyle = o.wireframe ? 'rgba(56,189,248,0.65)' : 'rgba(15,23,42,0.16)';
        ctx.lineWidth = o.wireframe ? 0.9 : 0.6;
        ctx.stroke();
      }
      ctx.restore();

      return { tris: tris, radius: radius, mid: [midX, midY, midZ] };
    }
  };

  // ==========================================================================
  // 5C. ACTUAL PRESET PARTS CATALOG (EVERY PART FROM ALL 4 REFERENCE PRESETS!)
  // ==========================================================================
  var PRESET_PART_DEFS = {
    preset_strider_body:  { id: 'preset_strider_body',  preset: 'strider', category: 'body', role: 'body', name: '👑 Spire-Strider Torso (Preset)',            baseFallback: 'body_0001' },
    preset_strider_neck:  { id: 'preset_strider_neck',  preset: 'strider', category: 'neck', role: 'neck', name: '👑 Spire-Strider Long Neck (Preset)',        baseFallback: 'neck_0001' },
    preset_strider_head:  { id: 'preset_strider_head',  preset: 'strider', category: 'head', role: 'head', name: '👑 Spire-Strider Angular Head (Preset)',     baseFallback: 'head_0001' },
    preset_strider_horns: { id: 'preset_strider_horns', preset: 'strider', category: 'horn', role: 'horn', name: '👑 Spire-Strider Nose Needles (Preset)',     baseFallback: 'horn_0003' },
    preset_strider_legs:  { id: 'preset_strider_legs',  preset: 'strider', category: 'leg',  role: 'leg',  name: '👑 Spire-Strider Okapi Legs (Preset)',       baseFallback: 'leg_0001'  },
    preset_strider_tail:  { id: 'preset_strider_tail',  preset: 'strider', category: 'tail', role: 'tail', name: '👑 Spire-Strider Stub Tail (Preset)',        baseFallback: 'tail_0001' },
    preset_mammal_body:   { id: 'preset_mammal_body',   preset: 'mammal',  category: 'body', role: 'body', name: '👑 Burrow-Shrew Crouching Torso (Preset)',   baseFallback: 'body_0626' },
    preset_mammal_head:   { id: 'preset_mammal_head',   preset: 'mammal',  category: 'head', role: 'head', name: '👑 Burrow-Shrew Pointed Head (Preset)',      baseFallback: 'head_0401' },
    preset_mammal_ears:   { id: 'preset_mammal_ears',   preset: 'mammal',  category: 'ear',  role: 'ear',  name: '👑 Burrow-Shrew Rounded Ears (Preset)',      baseFallback: 'ear_0061'  },
    preset_mammal_tusks:  { id: 'preset_mammal_tusks',  preset: 'mammal',  category: 'horn', role: 'horn', name: '👑 Burrow-Shrew Forward Tusks (Preset)',     baseFallback: 'horn_0003' },
    preset_mammal_arms:   { id: 'preset_mammal_arms',   preset: 'mammal',  category: 'arm',  role: 'arm',  name: '👑 Burrow-Shrew Digging Forepaws (Preset)',  baseFallback: 'arm_0101'  },
    preset_mammal_legs:   { id: 'preset_mammal_legs',   preset: 'mammal',  category: 'leg',  role: 'leg',  name: '👑 Burrow-Shrew Hind Legs (Preset)',         baseFallback: 'leg_0721'  },
    preset_mammal_tail:   { id: 'preset_mammal_tail',   preset: 'mammal',  category: 'tail', role: 'tail', name: '👑 Burrow-Shrew Bicolor Tail (Preset)',      baseFallback: 'tail_0201' },
    preset_fish_body:     { id: 'preset_fish_body',     preset: 'fish',    category: 'body', role: 'body', name: '👑 Sailfish Pelagic Hull & Fins (Preset)',   baseFallback: 'body_2251' },
    preset_fish_tail:     { id: 'preset_fish_tail',     preset: 'fish',    category: 'tail', role: 'tail', name: '👑 Sailfish Forked Caudal Fin (Preset)',     baseFallback: 'tail_1001' },
    preset_insect_body:   { id: 'preset_insect_body',   preset: 'insect',  category: 'body', role: 'body', name: '👑 Spine-Weaver Striped Thorax (Preset)',    baseFallback: 'body_1626' },
    preset_strider_eyes:  { id: 'preset_strider_eyes',  preset: 'strider', category: 'eye',  role: 'eye',  name: '👑 Spire-Strider Glossy Eyes (Preset)',      baseFallback: 'eye_0001'  },
    preset_mammal_eyes:   { id: 'preset_mammal_eyes',   preset: 'mammal',  category: 'eye',  role: 'eye',  name: '👑 Burrow-Shrew Glossy Eyes (Preset)',       baseFallback: 'eye_0001'  },
    preset_fish_eyes:     { id: 'preset_fish_eyes',     preset: 'fish',    category: 'eye',  role: 'eye',  name: '👑 Sailfish Deep-Sea Eyes (Preset)',         baseFallback: 'eye_0001'  },
    preset_insect_eyes:   { id: 'preset_insect_eyes',   preset: 'insect',  category: 'eye',  role: 'eye',  name: '👑 Spine-Weaver Compound Eyes (Preset)',     baseFallback: 'eye_0401'  },
    // === EXTRA PRESETS: PUFFER, CROC, PLUME (ISOLATED — SAFE TO REMOVE) ===
    preset_puffer_body:   { id: 'preset_puffer_body',   preset: 'puffer',  category: 'body', role: 'body', name: '👑 Spiny Pufferfish Bulbous Body (Preset)',  baseFallback: 'body_2251' },
    preset_puffer_head:   { id: 'preset_puffer_head',   preset: 'puffer',  category: 'head', role: 'head', name: '👑 Spiny Pufferfish Blunt Head (Preset)',    baseFallback: 'head_1401' },
    preset_puffer_eyes:   { id: 'preset_puffer_eyes',   preset: 'puffer',  category: 'eye',  role: 'eye',  name: '👑 Spiny Pufferfish Giant Eyes (Preset)',    baseFallback: 'eye_0001'  },
    preset_puffer_fins:   { id: 'preset_puffer_fins',   preset: 'puffer',  category: 'arm',  role: 'arm',  name: '👑 Spiny Pufferfish Scalloped Fins (Preset)',baseFallback: 'arm_0101'  },
    preset_puffer_spikes: { id: 'preset_puffer_spikes', preset: 'puffer',  category: 'horn', role: 'horn', name: '👑 Spiny Pufferfish Bone Spikes (Preset)',   baseFallback: 'horn_0003' },
    preset_puffer_tail:   { id: 'preset_puffer_tail',   preset: 'puffer',  category: 'tail', role: 'tail', name: '👑 Spiny Pufferfish Upturned Tail (Preset)', baseFallback: 'tail_1001' },
    preset_croc_body:     { id: 'preset_croc_body',     preset: 'croc',    category: 'body', role: 'body', name: '👑 Ridge-Croc Spined Torso (Preset)',        baseFallback: 'body_0626' },
    preset_croc_neck:     { id: 'preset_croc_neck',     preset: 'croc',    category: 'neck', role: 'neck', name: '👑 Ridge-Croc Spined Neck (Preset)',         baseFallback: 'neck_0001' },
    preset_croc_head:     { id: 'preset_croc_head',     preset: 'croc',    category: 'head', role: 'head', name: '👑 Ridge-Croc Toothy Gharial Jaws (Preset)', baseFallback: 'head_0201' },
    preset_croc_eyes:     { id: 'preset_croc_eyes',     preset: 'croc',    category: 'eye',  role: 'eye',  name: '👑 Ridge-Croc Amber Brow Eyes (Preset)',     baseFallback: 'eye_0001'  },
    preset_croc_spikes:   { id: 'preset_croc_spikes',   preset: 'croc',    category: 'horn', role: 'horn', name: '👑 Ridge-Croc Ivory Brow Spikes (Preset)',   baseFallback: 'horn_0003' },
    preset_croc_legs:     { id: 'preset_croc_legs',     preset: 'croc',    category: 'leg',  role: 'leg',  name: '👑 Ridge-Croc Predator Legs (Preset)',       baseFallback: 'leg_0721'  },
    preset_croc_arms:     { id: 'preset_croc_arms',     preset: 'croc',    category: 'arm',  role: 'arm',  name: '👑 Ridge-Croc Clawed Forelimbs (Preset)',    baseFallback: 'arm_0101'  },
    preset_croc_tail:     { id: 'preset_croc_tail',     preset: 'croc',    category: 'tail', role: 'tail', name: '👑 Ridge-Croc Spined Tail (Preset)',         baseFallback: 'tail_0201' },
    preset_plume_body:    { id: 'preset_plume_body',    preset: 'plume',   category: 'body', role: 'body', name: '👑 Plume-Strider Fan-Crest Torso (Preset)',  baseFallback: 'body_0001' },
    preset_plume_neck:    { id: 'preset_plume_neck',    preset: 'plume',   category: 'neck', role: 'neck', name: '👑 Plume-Strider Spotted Neck (Preset)',     baseFallback: 'neck_0001' },
    preset_plume_head:    { id: 'preset_plume_head',    preset: 'plume',   category: 'head', role: 'head', name: '👑 Plume-Strider Coral-Snout Head (Preset)', baseFallback: 'head_0001' },
    preset_plume_ears:    { id: 'preset_plume_ears',    preset: 'plume',   category: 'ear',  role: 'ear',  name: '👑 Plume-Strider Tufted Ears (Preset)',      baseFallback: 'ear_0061'  },
    preset_plume_eyes:    { id: 'preset_plume_eyes',    preset: 'plume',   category: 'eye',  role: 'eye',  name: '👑 Plume-Strider Gold-Rim Eyes (Preset)',    baseFallback: 'eye_0001'  },
    preset_plume_crest:   { id: 'preset_plume_crest',   preset: 'plume',   category: 'horn', role: 'horn', name: '👑 Plume-Strider Flame Crest (Preset)',      baseFallback: 'horn_0003' },
    preset_plume_fans:    { id: 'preset_plume_fans',    preset: 'plume',   category: 'arm',  role: 'arm',  name: '👑 Plume-Strider Rainbow Fan Plumes (Preset)', baseFallback: 'arm_0101' },
    preset_plume_legs:    { id: 'preset_plume_legs',    preset: 'plume',   category: 'leg',  role: 'leg',  name: '👑 Plume-Strider Ringed Legs (Preset)',      baseFallback: 'leg_0001'  },
    preset_plume_tail:    { id: 'preset_plume_tail',    preset: 'plume',   category: 'tail', role: 'tail', name: '👑 Plume-Strider Star-Bloom Tail (Preset)',  baseFallback: 'tail_0001' },
    // === NEW PRESET PARTS: REEF PROWLER, BIRCH GRAZER, FLAME-REPTILE ===
    preset_reef_body:     { id: 'preset_reef_body',     preset: 'reef',    category: 'body', role: 'body', name: '👑 Reef-Prowler Sleek Striped Torso (Preset)', baseFallback: 'body_0626' },
    preset_reef_head:     { id: 'preset_reef_head',     preset: 'reef',    category: 'head', role: 'head', name: '👑 Reef-Prowler Tapered Snout Head (Preset)',  baseFallback: 'head_0201' },
    preset_reef_ears:     { id: 'preset_reef_ears',     preset: 'reef',    category: 'ear',  role: 'ear',  name: '👑 Reef-Prowler Swept Fin-Ears (Preset)',      baseFallback: 'ear_0061'  },
    preset_reef_eyes:     { id: 'preset_reef_eyes',     preset: 'reef',    category: 'eye',  role: 'eye',  name: '👑 Reef-Prowler Golden Eyes (Preset)',         baseFallback: 'eye_0001'  },
    preset_reef_legs:     { id: 'preset_reef_legs',     preset: 'reef',    category: 'leg',  role: 'leg',  name: '👑 Reef-Prowler Low Crouch Swim Legs (Preset)',baseFallback: 'leg_1801'  },
    preset_reef_tail:     { id: 'preset_reef_tail',     preset: 'reef',    category: 'tail', role: 'tail', name: '👑 Reef-Prowler Long Whip Tail (Preset)',      baseFallback: 'tail_0201' },
    preset_birch_body:    { id: 'preset_birch_body',    preset: 'birch',   category: 'body', role: 'body', name: '👑 Birch-Grazer Arched Torso (Preset)',        baseFallback: 'body_0001' },
    preset_birch_neck:    { id: 'preset_birch_neck',    preset: 'birch',   category: 'neck', role: 'neck', name: '👑 Birch-Grazer Tall Sleek Neck (Preset)',     baseFallback: 'neck_0001' },
    preset_birch_head:    { id: 'preset_birch_head',    preset: 'birch',   category: 'head', role: 'head', name: '👑 Birch-Grazer Upright Head (Preset)',        baseFallback: 'head_0001' },
    preset_birch_eyes:    { id: 'preset_birch_eyes',    preset: 'birch',   category: 'eye',  role: 'eye',  name: '👑 Birch-Grazer Amber Eyes (Preset)',          baseFallback: 'eye_0001'  },
    preset_birch_legs:    { id: 'preset_birch_legs',    preset: 'birch',   category: 'leg',  role: 'leg',  name: '👑 Birch-Grazer Dark-Socked Legs (Preset)',    baseFallback: 'leg_0001'  },
    preset_birch_tail:    { id: 'preset_birch_tail',    preset: 'birch',   category: 'tail', role: 'tail', name: '👑 Birch-Grazer Tapered Tail (Preset)',        baseFallback: 'tail_0001' },
    preset_flame_body:    { id: 'preset_flame_body',    preset: 'flame',   category: 'body', role: 'body', name: '👑 Flame-Reptile Spotted Torso (Preset)',      baseFallback: 'body_0626' },
    preset_flame_neck:    { id: 'preset_flame_neck',    preset: 'flame',   category: 'neck', role: 'neck', name: '👑 Flame-Reptile Spiky Flame Ruff (Preset)',   baseFallback: 'neck_0001' },
    preset_flame_head:    { id: 'preset_flame_head',    preset: 'flame',   category: 'head', role: 'head', name: '👑 Flame-Reptile Gaping Gecko Head (Preset)',  baseFallback: 'head_0201' },
    preset_flame_eyes:    { id: 'preset_flame_eyes',    preset: 'flame',   category: 'eye',  role: 'eye',  name: '👑 Flame-Reptile Octagonal Yellow Eyes (Preset)', baseFallback: 'eye_0001' },
    preset_flame_legs:    { id: 'preset_flame_legs',    preset: 'flame',   category: 'leg',  role: 'leg',  name: '👑 Flame-Reptile Webbed Side Lizard Legs (Preset)', baseFallback: 'leg_1921' },
    preset_flame_tail:    { id: 'preset_flame_tail',    preset: 'flame',   category: 'tail', role: 'tail', name: '👑 Flame-Reptile Flame-Plume Tail (Preset)',   baseFallback: 'tail_0201' },
    preset_flame_crest:   { id: 'preset_flame_crest',   preset: 'flame',   category: 'horn', role: 'horn', name: '👑 Flame-Reptile Dorsal Flame Spikes (Preset)',baseFallback: 'horn_0003' }
    // === END EXTRA PRESETS ===
  };

  function makePresetPartDescriptor(def) {
    var baseDesc = decodeBasePartId(def.baseFallback);
    var archCopy = baseDesc && baseDesc.params && baseDesc.params.archetype
      ? Object.assign({}, baseDesc.params.archetype, {
          label: def.name,
          isPresetPart: true
        })
      : { key: def.id, label: def.name, len: 1.15, chestH: 0.36, chestW: 0.25, rumpH: 0.30, rumpW: 0.22, neckLen: 0.5, upperR: 0.12, baseR: 0.12, isPresetPart: true };
    var paramsCopy = baseDesc && baseDesc.params ? Object.assign({}, baseDesc.params, { archetype: archCopy }) : { archetype: archCopy };
    return {
      id: def.id,
      category: def.category,
      role: def.role,
      isPresetPart: true,
      presetKey: def.preset,
      index: -1,
      name: def.name,
      params: paramsCopy,
      symmetry: (def.category === 'leg' || def.category === 'arm' || def.category === 'eye' || def.category === 'ear' || def.category === 'horn') ? 'bilateral' : 'midline'
    };
  }

  function presetPaletteFromOpts(opts) {
    var o = opts || {};
    var pal = {};
    if (o.color) pal.primary = o.color;
    if (o.secondaryColor) pal.secondary = o.secondaryColor;
    // Only use chestColor if explicitly different from the default steel-blue fallback, otherwise use secondaryColor (Belly)!
    if (o.chestColor && o.chestColor !== '#748399') pal.chest = o.chestColor;
    else if (o.secondaryColor) pal.chest = o.secondaryColor;
    if (o.stripeColor || o.accentColor) pal.stripe = o.stripeColor || o.accentColor;
    if (o.crownColor) pal.crown = o.crownColor;
    if (o.browColor) pal.brow = o.browColor;
    if (o.hoofColor || o.clawColor) pal.hoof = o.hoofColor || o.clawColor;
    if (o.irisColor) pal.eye = o.irisColor;
    return pal;
  }

  function buildPresetPartMesh(partId, opts) {
    var def = PRESET_PART_DEFS[partId];
    if (!def) throw new Error('Unknown Preset Part: ' + partId);
    var o = opts || {};
    var pal = presetPaletteFromOpts(o);
    var ref, mesh, sock, boneName;

    if (partId === 'preset_strider_body') {
      // Spire-Strider sculpted sloping torso + frosty saddle + dorsal withers spikes & spine studs (WITHOUT baked neck, so Neck is its own real part!)
      var sp = Object.assign({ primary: '#4b5e7c', primaryDk: '#3a4a66', chest: '#7d8897', saddle: '#8e98a6', spinelet: '#2c384e' }, pal);
      if (pal.primary) { sp.primaryDk = shadeHex(pal.primary, 0.78); sp.spinelet = shadeHex(pal.primary, 0.58); }
      if (pal.secondary) { sp.saddle = pal.secondary; sp.chest = pal.secondary; }
      mesh = createMesh('preset_strider_body');
      var tSt = [
        { pos: [-0.66, 1.32, 0], rx: 0.145, ry: 0.175 },
        { pos: [-0.52, 1.36, 0], rx: 0.228, ry: 0.240 },
        { pos: [-0.28, 1.39, 0], rx: 0.232, ry: 0.238 },
        { pos: [-0.04, 1.43, 0], rx: 0.225, ry: 0.250 },
        { pos: [ 0.18, 1.48, 0], rx: 0.246, ry: 0.298 },
        { pos: [ 0.37, 1.48, 0], rx: 0.264, ry: 0.344 },
        { pos: [ 0.51, 1.42, 0], rx: 0.212, ry: 0.278 },
        { pos: [ 0.59, 1.38, 0], rx: 0.118, ry: 0.150 }
      ];
      var trS = buildSweptTube(mesh, tSt, 8, function (segIdx, sideIdx, ang) {
        var sinA = Math.sin(ang), cosA = Math.cos(ang);
        if (segIdx >= 0 && segIdx <= 2 && sinA > 0.10) return { color: sp.saddle, zone: 'saddle', bone: 'body' };
        if (segIdx === 1 && Math.abs(cosA) > 0.72 && sinA <= 0.10 && sinA > -0.40) return { color: lerpHex(sp.primary, sp.saddle, 0.50), zone: 'hip_accent', bone: 'body' };
        if (segIdx >= 5 && sinA < -0.15) return { color: lerpHex(sp.primary, sp.chest, 0.55), zone: 'brisket', bone: 'body' };
        if (sinA < -0.58) return { color: sp.primaryDk, zone: 'belly', bone: 'body' };
        return { color: sp.primary, zone: 'primary', bone: 'body' };
      }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });
      // Add Spire-Strider's signature dorsal withers spikes & spine studs
      ref = buildReferenceCreature(pal);
      ['withers_spike_main', 'withers_spike_front', 'spine_stud_1', 'spine_stud_2', 'spine_stud_3'].forEach(function (k) {
        if (ref._partMeshes[k] && ref._partMeshes[k].mesh) mergeMeshInto(mesh, ref._partMeshes[k].mesh, k);
      });
      mesh.seamRings.root = { indices: trS[3], center: computeRingCenter(mesh, trS[3]), normal: [0, 1, 0], color: sp.primary, bone: 'body' };
      mesh.sockets = {
        neck:      { pos: [0.30, 1.46, 0],     dir: [0.42, 0.90, 0], radius: 0.22, color: sp.primary, bone: 'neck' },
        head:      { pos: [0.56, 1.56, 0],     dir: [1, 0, 0],       radius: 0.14, color: sp.primary, bone: 'head' },
        shoulderL: { pos: [0.34, 1.24, -0.155],dir: [0, -1, 0],      radius: 0.14, color: sp.primary, bone: 'leg_fl' },
        shoulderR: { pos: [0.34, 1.24,  0.155],dir: [0, -1, 0],      radius: 0.14, color: sp.primary, bone: 'leg_fr' },
        hipL:      { pos: [-0.44, 1.24, -0.165],dir:[0, -1, 0],      radius: 0.17, color: sp.primary, bone: 'leg_bl' },
        hipR:      { pos: [-0.44, 1.24,  0.165],dir:[0, -1, 0],      radius: 0.17, color: sp.primary, bone: 'leg_br' },
        armL:      { pos: [0.30, 1.44, -0.19], dir: [0, 0.2, -1],    radius: 0.10, color: sp.primary, bone: 'arm_l' },
        armR:      { pos: [0.30, 1.44,  0.19], dir: [0, 0.2,  1],    radius: 0.10, color: sp.primary, bone: 'arm_r' },
        tail:      { pos: [-0.66, 1.38, 0],    dir: [-0.68, -0.73, 0],radius:0.05, color: sp.primary, bone: 'tail' }
      };
      return mesh;
    }
    if (partId === 'preset_strider_neck') {
      var snp = Object.assign({ primary: '#4b5e7c', chest: '#7d8897' }, pal);
      if (pal.secondary) snp.chest = pal.secondary;
      mesh = createMesh('preset_strider_neck');
      var nSt = [
        { pos: [0.00, 0.00, 0], rx: 0.238, ry: 0.305 },
        { pos: [0.12, 0.20, 0], rx: 0.205, ry: 0.258 },
        { pos: [0.21, 0.42, 0], rx: 0.168, ry: 0.208 },
        { pos: [0.29, 0.62, 0], rx: 0.142, ry: 0.172 },
        { pos: [0.36, 0.79, 0], rx: 0.122, ry: 0.146 },
        { pos: [0.41, 0.88, 0], rx: 0.106, ry: 0.126 }
      ];
      var nrS = buildSweptTube(mesh, nSt, 8, function (segIdx, sideIdx, ang) {
        var sinA = Math.sin(ang);
        if (sinA < -0.40) return { color: lerpHex(snp.primary, snp.chest, 0.72), zone: 'throat', bone: 'neck' };
        return { color: snp.primary, zone: 'neck', bone: 'neck' };
      }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'neck' });
      mesh.seamRings.root = { indices: nrS[0], center: computeRingCenter(mesh, nrS[0]), normal: [-0.42, -0.90, 0], color: snp.primary, bone: 'neck' };
      mesh.sockets = {
        head: { pos: [0.41, 0.88, 0], dir: [1, -0.10, 0], radius: 0.12, color: snp.primary, bone: 'head' }
      };
      return mesh;
    }
    if (partId === 'preset_strider_head') {
      ref = buildReferenceCreature(pal);
      mesh = cloneMesh(ref._partMeshes.head.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.head.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      if (!mesh.sockets.crownTop) mesh.sockets.crownTop = { pos: [0.06, 0.14, 0], dir: [0, 1, 0], radius: 0.05, color: pal.crown || '#94583b', bone: 'head' };
      if (!mesh.sockets.earL) mesh.sockets.earL = { pos: [-0.04, 0.11, -0.10], dir: [-0.2, 0.9, -0.4], radius: 0.04, color: pal.primary || '#4b5e7c', bone: 'head' };
      if (!mesh.sockets.earR) mesh.sockets.earR = { pos: [-0.04, 0.11,  0.10], dir: [-0.2, 0.9,  0.4], radius: 0.04, color: pal.primary || '#4b5e7c', bone: 'head' };
      return mesh;
    }
    if (partId === 'preset_mammal_body') {
      var mPalB = Object.assign({}, pal);
      // Keep Burrow-Shrew's dark chocolate dorsal rump patch + warm sandy belly matching Image 1!
      mPalB.chest = pal.chest || pal.secondary || '#cfa484';
      mPalB.secondary = pal.primary ? shadeHex(pal.primary, 0.72) : '#3b2016';
      ref = buildReferenceMammal(mPalB);
      mesh = cloneMesh(ref._partMeshes.torso.mesh);
      return mesh;
    }
    if (partId === 'preset_mammal_head') {
      var mPalH = Object.assign({}, pal);
      mPalH.chest = pal.chest || pal.secondary || '#cfa484';
      ref = buildReferenceMammal(mPalH);
      mesh = cloneMesh(ref._partMeshes.head.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.head.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      if (!mesh.sockets.crownTop) mesh.sockets.crownTop = { pos: [0.08, 0.13, 0], dir: [0, 1, 0], radius: 0.04, color: pal.crown || '#47271b', bone: 'head' };
      return mesh;
    }
    if (partId === 'preset_mammal_tail') {
      var mPalT = Object.assign({}, pal);
      mPalT.chest = pal.chest || pal.secondary || '#cfa484';
      ref = buildReferenceMammal(mPalT);
      mesh = cloneMesh(ref._partMeshes.tail.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.tail.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      return mesh;
    }
    if (partId === 'preset_fish_body') {
      ref = buildReferenceFish(pal);
      mesh = cloneMesh(ref._partMeshes.torso.mesh);
      var fy0 = 0.68;
      if (!mesh.sockets.neck) mesh.sockets.neck = { pos: [0.64, fy0, 0], dir: [1, 0, 0], radius: 0.10, color: pal.secondary || '#93a5aa', bone: 'neck' };
      if (!mesh.sockets.armL) mesh.sockets.armL = { pos: [0.22, fy0 + 0.04, -0.14], dir: [0, 0.2, -1], radius: 0.06, color: pal.primary || '#925e62', bone: 'arm_l' };
      if (!mesh.sockets.armR) mesh.sockets.armR = { pos: [0.22, fy0 + 0.04,  0.14], dir: [0, 0.2,  1], radius: 0.06, color: pal.primary || '#925e62', bone: 'arm_r' };
      if (!mesh.sockets.shoulderL) mesh.sockets.shoulderL = { pos: [0.24, fy0 - 0.16, -0.12], dir: [0, -1, 0], radius: 0.08, color: pal.primary || '#925e62', bone: 'leg_fl' };
      if (!mesh.sockets.shoulderR) mesh.sockets.shoulderR = { pos: [0.24, fy0 - 0.16,  0.12], dir: [0, -1, 0], radius: 0.08, color: pal.primary || '#925e62', bone: 'leg_fr' };
      if (!mesh.sockets.hipL) mesh.sockets.hipL = { pos: [-0.32, fy0 - 0.14, -0.10], dir: [0, -1, 0], radius: 0.08, color: pal.primary || '#925e62', bone: 'leg_bl' };
      if (!mesh.sockets.hipR) mesh.sockets.hipR = { pos: [-0.32, fy0 - 0.14,  0.10], dir: [0, -1, 0], radius: 0.08, color: pal.primary || '#925e62', bone: 'leg_br' };
      return mesh;
    }
    if (partId === 'preset_fish_tail') {
      ref = buildReferenceFish(pal);
      mesh = cloneMesh(ref._partMeshes.tail.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.tail.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      return mesh;
    }
    if (partId === 'preset_insect_body') {
      ref = buildReferenceInsect(pal);
      mesh = cloneMesh(ref._partMeshes.torso.mesh);
      var ym0 = 0.44;
      if (!mesh.sockets.neck) mesh.sockets.neck = { pos: [0.34, ym0, 0], dir: [1, 0, 0], radius: 0.08, color: pal.primary || '#837a52', bone: 'neck' };
      if (!mesh.sockets.armL) mesh.sockets.armL = { pos: [0.16, ym0 + 0.08, -0.14], dir: [0, 0.2, -1], radius: 0.06, color: pal.primary || '#837a52', bone: 'arm_l' };
      if (!mesh.sockets.armR) mesh.sockets.armR = { pos: [0.16, ym0 + 0.08,  0.14], dir: [0, 0.2,  1], radius: 0.06, color: pal.primary || '#837a52', bone: 'arm_r' };
      return mesh;
    }

    // Signature preset accessories delegate to their exact catalog builds!
    if (partId === 'preset_strider_horns') {
      return buildHornPartMesh(decodeBasePartId(FEATURED_PARTS.ref_horns), Object.assign({ length: 0.62, baseRadius: 0.017 }, o));
    }
    if (partId === 'preset_mammal_tusks') {
      return buildHornPartMesh(decodeBasePartId(FEATURED_PARTS.ref_horns), Object.assign({ length: 0.52, baseRadius: 0.016 }, o));
    }
    if (partId === 'preset_strider_legs') {
      return buildLegPartMesh(decodeBasePartId(FEATURED_PARTS.ref_foreleg), Object.assign({ height: 1.28, bandStart: 0.18 }, o));
    }
    if (partId === 'preset_strider_tail') {
      return buildTailPartMesh(decodeBasePartId(FEATURED_PARTS.ref_tail), o);
    }
    if (partId === 'preset_mammal_ears') {
      var earCol = (o.browColor && o.browColor !== '#78442a') ? o.browColor : (o.crownColor || '#381e15');
      var earOpts = Object.assign({}, o, { color: earCol });
      return buildEarPartMesh(decodeBasePartId(encodePartFromKeys('ear', { archetype: 'shrew_rounded', size: 'medium', angle: 'alert', tint: 'dark_tip' })), earOpts);
    }
    if (partId === 'preset_mammal_arms') {
      mesh = buildArmPartMesh(decodeBasePartId(encodePartFromKeys('arm', { archetype: 'raptor_grasper', tip: 'three_claw', posture: 'forward_reach', detail: 'smooth' })), o);
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [0.68, 0.72, 0.68], false);
      return mesh;
    }
    if (partId === 'preset_mammal_legs') {
      var reqLegH = (o && isFinite(o.height) && o.height > 0.15) ? o.height : 0.4816;
      var yRatio = clamp(reqLegH / 0.86, 0.42, 1.55);
      mesh = buildLegPartMesh(decodeBasePartId(encodePartFromKeys('leg', { archetype: 'feline_digitigrade', foot: 'padded_paw', pattern: 'okapi_stripes', build: 'muscular' })), Object.assign({}, o, { height: 0.86, radiusMul: 1.05, bandStart: 0.16 }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1.0, yRatio, 1.0], false);
      return mesh;
    }
    if (partId === 'preset_strider_eyes') {
      mesh = buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: pal.brow || '#78442a', irisColor: pal.eye || '#121726', radius: 0.044 }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1.08, 0.96, 0.88], false);
      return mesh;
    }
    if (partId === 'preset_mammal_eyes') {
      mesh = buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: pal.brow || '#381e15', irisColor: pal.eye || '#12141a', radius: 0.038 }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1.0, 0.95, 0.82], false);
      return mesh;
    }
    if (partId === 'preset_fish_eyes') {
      mesh = buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: pal.secondary || '#93a5aa', irisColor: pal.eye || '#0e1522', radius: 0.034 }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [0.92, 0.92, 0.72], false);
      return mesh;
    }
    if (partId === 'preset_insect_eyes') {
      mesh = buildEyePartMesh(decodeBasePartId(encodePartFromKeys('eye', { archetype: 'insect_compound', brow: 'sleek_flush', pupil: 'solid_obsidian', iris: 'obsidian_gloss' })), Object.assign({}, o, { browColor: pal.stripe || '#3b3522', irisColor: pal.eye || '#111317', radius: 0.032 }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [0.85, 0.85, 0.75], false);
      return mesh;
    }
    // === EXTRA PRESETS PART EXTRACTORS: PUFFER, CROC, PLUME (SAFE TO REMOVE) ===
    if (partId === 'preset_puffer_body') {
      ref = buildReferencePuffer(pal);
      mesh = cloneMesh(ref._partMeshes.torso.mesh);
      var pfY = 0.62;
      if (!mesh.sockets.neck) mesh.sockets.neck = { pos: [0.48, pfY + 0.04, 0], dir: [1, 0, 0], radius: 0.12, color: pal.primary || '#63341b', bone: 'neck' };
      if (!mesh.sockets.armL) mesh.sockets.armL = { pos: [0.10, pfY - 0.08, -0.34], dir: [0, 0.1, -1], radius: 0.08, color: pal.stripe || '#4a2512', bone: 'arm_l' };
      if (!mesh.sockets.armR) mesh.sockets.armR = { pos: [0.10, pfY - 0.08,  0.34], dir: [0, 0.1,  1], radius: 0.08, color: pal.stripe || '#4a2512', bone: 'arm_r' };
      if (!mesh.sockets.shoulderL) mesh.sockets.shoulderL = { pos: [0.18, pfY - 0.28, -0.22], dir: [0, -1, 0], radius: 0.09, color: pal.secondary || '#cbb892', bone: 'leg_fl' };
      if (!mesh.sockets.shoulderR) mesh.sockets.shoulderR = { pos: [0.18, pfY - 0.28,  0.22], dir: [0, -1, 0], radius: 0.09, color: pal.secondary || '#cbb892', bone: 'leg_fr' };
      if (!mesh.sockets.hipL) mesh.sockets.hipL = { pos: [-0.20, pfY - 0.26, -0.20], dir: [0, -1, 0], radius: 0.09, color: pal.secondary || '#cbb892', bone: 'leg_bl' };
      if (!mesh.sockets.hipR) mesh.sockets.hipR = { pos: [-0.20, pfY - 0.26,  0.20], dir: [0, -1, 0], radius: 0.09, color: pal.secondary || '#cbb892', bone: 'leg_br' };
      return mesh;
    }
    if (partId === 'preset_puffer_tail') {
      ref = buildReferencePuffer(pal);
      mesh = cloneMesh(ref._partMeshes.tail.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.tail.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      return mesh;
    }
    if (partId === 'preset_croc_body') {
      ref = buildReferenceCroc(pal);
      mesh = cloneMesh(ref._partMeshes.torso.mesh);
      return mesh;
    }
    if (partId === 'preset_croc_head') {
      ref = buildReferenceCroc(pal);
      mesh = cloneMesh(ref._partMeshes.head.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.head.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      if (!mesh.sockets.crownTop) mesh.sockets.crownTop = { pos: [0.06, 0.14, 0], dir: [0, 1, 0], radius: 0.05, color: pal.primary || '#b32815', bone: 'head' };
      return mesh;
    }
    if (partId === 'preset_croc_legs') {
      var reqCrocH = (o && isFinite(o.height) && o.height > 0.15) ? o.height : 0.60;
      var cRatio = clamp(reqCrocH / 0.86, 0.45, 1.50);
      mesh = buildLegPartMesh(decodeBasePartId(encodePartFromKeys('leg', { archetype: 'feline_digitigrade', foot: 'padded_paw', pattern: 'okapi_stripes', build: 'muscular' })), Object.assign({}, o, {
        color: pal.primary || '#b32815',
        stripeColor: pal.stripe || '#3b1109',
        hoofColor: pal.hoof || '#2a0d07',
        height: 0.86, radiusMul: 1.22, bandStart: 0.22
      }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1.10, cRatio, 1.10], false);
      return mesh;
    }
    if (partId === 'preset_croc_tail') {
      ref = buildReferenceCroc(pal);
      mesh = cloneMesh(ref._partMeshes.tail.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.tail.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      return mesh;
    }
    if (partId === 'preset_plume_body') {
      ref = buildReferencePlume(pal);
      mesh = cloneMesh(ref._partMeshes.torso.mesh);
      return mesh;
    }
    if (partId === 'preset_plume_neck') {
      ref = buildReferencePlume(pal);
      mesh = cloneMesh(ref._partMeshes.neck.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.neck.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      return mesh;
    }
    if (partId === 'preset_plume_head') {
      ref = buildReferencePlume(pal);
      mesh = cloneMesh(ref._partMeshes.head.mesh);
      sock = ref._partMeshes.neck.mesh.sockets.head.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      return mesh;
    }
    if (partId === 'preset_plume_crest') {
      var crCol = o.hornColor || pal.crown || '#ff7a1a';
      var crTip = '#facc15';
      var bH = o.bone || 'head';
      mesh = createMesh('preset_plume_crest');
      // Swept-back fiery flame-orange curved twin crest blades (exact Image 3 silhouette!)
      var cSegs = [
        { pos: [ 0.06, 0.00, 0], rx: 0.024, ry: 0.044 },
        { pos: [-0.08, 0.09, 0], rx: 0.022, ry: 0.056 },
        { pos: [-0.26, 0.14, 0], rx: 0.018, ry: 0.050 },
        { pos: [-0.46, 0.13, 0], rx: 0.012, ry: 0.032 },
        { pos: [-0.62, 0.07, 0], rx: 0.005, ry: 0.012 }
      ];
      var crR = buildSweptTube(mesh, cSegs, 6, function (segIdx) {
        return { color: segIdx <= 1 ? crCol : lerpHex(crCol, crTip, segIdx / 4), zone: 'horn', bone: bH };
      }, { capStart: false, capEnd: true, bone: bH });
      mesh.seamRings.root = { indices: crR[0], center: computeRingCenter(mesh, crR[0]), normal: [0, -1, 0], color: crCol, bone: bH };
      return mesh;
    }
    if (partId === 'preset_plume_legs') {
      var reqPlH = (o && isFinite(o.height) && o.height > 0.15) ? o.height : 1.24;
      var pRatio = clamp(reqPlH / 1.24, 0.55, 1.45);
      mesh = buildLegPartMesh(decodeBasePartId(FEATURED_PARTS.ref_foreleg), Object.assign({}, o, {
        color: pal.primary || '#5a3ec2',
        stripeColor: pal.stripe || '#2be8db',
        hoofColor: pal.hoof || '#26175c',
        height: 1.24, radiusMul: 0.88, bandStart: 0.42
      }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [0.95, pRatio, 0.95], false);
      return mesh;
    }
    if (partId === 'preset_plume_tail') {
      ref = buildReferencePlume(pal);
      mesh = cloneMesh(ref._partMeshes.tail.mesh);
      sock = ref._partMeshes.torso.mesh.sockets.tail.pos;
      transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
      return mesh;
    }
    if (partId === 'preset_puffer_head') {
      var pfP = pal.primary || '#63341b', pfS = pal.secondary || '#cbb892', pfBr = pal.brow || '#522a15';
      mesh = createMesh('preset_puffer_head');
      var phSt = [
        { pos: [-0.04,  0.00, 0], rx: 0.165, ry: 0.155 },
        { pos: [ 0.10,  0.02, 0], rx: 0.195, ry: 0.175 },
        { pos: [ 0.24, -0.02, 0], rx: 0.155, ry: 0.140 },
        { pos: [ 0.34, -0.05, 0], rx: 0.085, ry: 0.078 }
      ];
      var phR = buildSweptTube(mesh, phSt, 8, function (segIdx, sideIdx, ang) {
        return { color: Math.sin(ang) < -0.15 ? pfS : pfP, zone: 'head', bone: 'head' };
      }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'head' });
      buildFacetedSpike(mesh, [0.12, 0.16, 0], [0.22, 0.96, 0], 0.13, 0.024, 0.042, 4, pal.crown || '#c9cec6', { bone: 'head', zone: 'dorsal_spike' });
      mesh.seamRings.root = { indices: phR[0], center: computeRingCenter(mesh, phR[0]), normal: [-1, 0, 0], color: pfP, bone: 'head' };
      mesh.sockets = {
        eyeL: { pos: [0.15, -0.01, -0.18], dir: [0.2, 0, -1], radius: 0.065, color: pfBr, bone: 'head' },
        eyeR: { pos: [0.15, -0.01,  0.18], dir: [0.2, 0,  1], radius: 0.065, color: pfBr, bone: 'head' },
        hornL: { pos: [0.08, 0.15, -0.06], dir: [-0.1, 0.95, -0.2], radius: 0.03, color: pal.crown || '#c9cec6', bone: 'head' },
        hornR: { pos: [0.08, 0.15,  0.06], dir: [-0.1, 0.95,  0.2], radius: 0.03, color: pal.crown || '#c9cec6', bone: 'head' },
        earL: { pos: [0.00, 0.10, -0.14], dir: [-0.2, 0.7, -0.7], radius: 0.03, color: pfP, bone: 'head' },
        earR: { pos: [0.00, 0.10,  0.14], dir: [-0.2, 0.7,  0.7], radius: 0.03, color: pfP, bone: 'head' },
        crownTop: { pos: [0.10, 0.16, 0], dir: [0, 1, 0], radius: 0.04, color: pfP, bone: 'head' }
      };
      return mesh;
    }
    if (partId === 'preset_puffer_eyes') {
      mesh = buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: pal.brow || '#522a15', irisColor: pal.eye || '#080b12', radius: 0.052 }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1.65, 1.65, 1.45], false);
      return mesh;
    }
    if (partId === 'preset_puffer_fins') {
      var pfFinCol = pal.stripe || '#4a2512';
      var bFin = o.bone || 'arm_l';
      var sFin = (bFin === 'arm_r' || o.side === 1) ? 1 : -1;
      mesh = createMesh('preset_puffer_fins');
      var fRoot = buildSweptTube(mesh, [
        { pos: [ 0.00, 0.00, 0], rx: 0.042, ry: 0.035 },
        { pos: [-0.08, -0.05, sFin * 0.12], rx: 0.032, ry: 0.025 }
      ], 6, pfFinCol, { capStart: false, capEnd: true, bone: bFin });
      for (var fr = -1; fr <= 1; fr++) {
        buildFacetedSpike(mesh, [-0.04, -0.03 + fr * 0.025, sFin * 0.08], [-0.42, -0.58 + fr * 0.18, sFin * 0.68], 0.24, 0.018, 0.068, 4, pfFinCol, { bone: bFin, zone: 'pectoral_fin' });
      }
      mesh.seamRings.root = { indices: fRoot[0], center: computeRingCenter(mesh, fRoot[0]), normal: [0, 0, -sFin], color: pfFinCol, bone: bFin };
      return mesh;
    }
    if (partId === 'preset_puffer_spikes') {
      var spCol = o.hornColor || pal.crown || '#c9cec6';
      var bSpk = o.bone || 'head';
      mesh = createMesh('preset_puffer_spikes');
      var sr0 = buildSweptTube(mesh, [{ pos: [0, 0, 0], rx: 0.032, ry: 0.032 }, { pos: [0, 0.05, 0], rx: 0.024, ry: 0.024 }], 5, spCol, { capStart: false, capEnd: true, bone: bSpk });
      buildFacetedSpike(mesh, [ 0.04, 0.00, 0], [ 0.18, 0.98, 0], 0.22, 0.030, 0.055, 5, spCol, { tipColor: '#ecefe8', bone: bSpk, zone: 'horn' });
      buildFacetedSpike(mesh, [-0.08, 0.00, 0], [-0.14, 0.98, 0], 0.26, 0.032, 0.062, 5, spCol, { tipColor: '#ecefe8', bone: bSpk, zone: 'horn' });
      buildFacetedSpike(mesh, [-0.20, -0.02, 0], [-0.34, 0.94, 0], 0.19, 0.026, 0.048, 5, spCol, { tipColor: '#ecefe8', bone: bSpk, zone: 'horn' });
      mesh.seamRings.root = { indices: sr0[0], center: computeRingCenter(mesh, sr0[0]), normal: [0, -1, 0], color: spCol, bone: bSpk };
      return mesh;
    }
    if (partId === 'preset_croc_neck') {
      var crP = pal.primary || '#b32815', crS = pal.secondary || '#dfd5c3', crSt = pal.stripe || '#3b1109', crC = pal.crown || '#ece9df';
      mesh = createMesh('preset_croc_neck');
      var cnSt = [
        { pos: [0.00, 0.00, 0], rx: 0.175, ry: 0.155 },
        { pos: [0.16, 0.02, 0], rx: 0.158, ry: 0.142 },
        { pos: [0.32, 0.03, 0], rx: 0.145, ry: 0.130 }
      ];
      var cnR = buildSweptTube(mesh, cnSt, 8, function (segIdx, sideIdx, ang) {
        if (Math.sin(ang) < -0.35) return { color: crS, zone: 'throat', bone: 'neck' };
        return { color: segIdx === 1 && Math.sin(ang) > 0.2 ? crSt : crP, zone: 'neck', bone: 'neck' };
      }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'neck' });
      buildFacetedSpike(mesh, [0.08, 0.13, 0], [-0.20, 0.97, 0], 0.15, 0.020, 0.042, 4, crC, { tipColor: '#ffffff', bone: 'neck', zone: 'dorsal_spike' });
      buildFacetedSpike(mesh, [0.22, 0.12, 0], [-0.18, 0.98, 0], 0.13, 0.018, 0.038, 4, crC, { tipColor: '#ffffff', bone: 'neck', zone: 'dorsal_spike' });
      mesh.seamRings.root = { indices: cnR[0], center: computeRingCenter(mesh, cnR[0]), normal: [-1, 0, 0], color: crP, bone: 'neck' };
      mesh.sockets = { head: { pos: [0.32, 0.03, 0], dir: [1, 0, 0], radius: 0.135, color: crP, bone: 'head' } };
      return mesh;
    }
    if (partId === 'preset_croc_eyes') {
      mesh = buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: pal.stripe || '#3b1109', irisColor: pal.eye || '#e8b923', radius: 0.040 }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1.22, 1.22, 1.0], false);
      return mesh;
    }
    if (partId === 'preset_croc_spikes') {
      var csCol = o.hornColor || pal.crown || '#ece9df';
      var bCs = o.bone || 'head';
      mesh = createMesh('preset_croc_spikes');
      var csr = buildSweptTube(mesh, [{ pos: [0, 0, 0], rx: 0.022, ry: 0.022 }, { pos: [-0.04, 0.04, 0], rx: 0.016, ry: 0.016 }], 4, csCol, { capStart: false, capEnd: true, bone: bCs });
      buildFacetedSpike(mesh, [ 0.02, 0.00, 0], [-0.32, 0.94, 0], 0.24, 0.024, 0.046, 4, csCol, { tipColor: '#ffffff', bone: bCs, zone: 'horn' });
      buildFacetedSpike(mesh, [-0.10, 0.00, 0], [-0.42, 0.90, 0], 0.20, 0.020, 0.038, 4, csCol, { tipColor: '#ffffff', bone: bCs, zone: 'horn' });
      mesh.seamRings.root = { indices: csr[0], center: computeRingCenter(mesh, csr[0]), normal: [0, -1, 0], color: csCol, bone: bCs };
      return mesh;
    }
    if (partId === 'preset_croc_arms') {
      mesh = buildArmPartMesh(decodeBasePartId(encodePartFromKeys('arm', { archetype: 'raptor_grasper', tip: 'three_claw', posture: 'forward_reach', detail: 'smooth' })), Object.assign({}, o, {
        color: pal.primary || '#b32815', stripeColor: pal.stripe || '#3b1109', clawColor: pal.hoof || '#2a0d07'
      }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [0.95, 0.92, 0.95], false);
      return mesh;
    }
    if (partId === 'preset_plume_eyes') {
      mesh = buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: pal.eye || '#facc15', irisColor: '#0e1320', radius: 0.042 }));
      transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1.35, 1.35, 1.05], false);
      return mesh;
    }
    if (partId === 'preset_plume_ears') {
      var peCol = pal.primary || '#5a3ec2';
      return buildEarPartMesh(decodeBasePartId(encodePartFromKeys('ear', { archetype: 'lynx_tufted', size: 'medium', angle: 'swept', tint: 'dark_tip' })), Object.assign({}, o, {
        color: peCol, secondaryColor: pal.stripe || '#2be8db'
      }));
    }
    if (partId === 'preset_plume_fans') {
      // Swept-back multicolored feathered dorsal fan plumes (fiery orange, gold, teal & dark vane tips) as standalone equippable Arms/Plumes!
      var bFan = o.bone || 'arm_l';
      var sFan = (bFan === 'arm_r' || o.side === 1) ? 1 : -1;
      var fC1 = pal.crown || '#ff7a1a', fC2 = pal.stripe || '#2be8db';
      mesh = createMesh('preset_plume_fans');
      var fBase = buildSweptTube(mesh, [
        { pos: [0, 0, 0], rx: 0.040, ry: 0.040 },
        { pos: [-0.08, 0.06, sFan * 0.06], rx: 0.032, ry: 0.032 }
      ], 6, fC1, { capStart: false, capEnd: true, bone: bFan });
      var fanCols = ['#ff3b30', fC1, '#facc15', fC2, '#1e293b'];
      for (var fi = 0; fi < fanCols.length; fi++) {
        var fAng = -0.35 - fi * 0.11;
        buildFacetedSpike(
          mesh,
          [-0.04 - fi * 0.025, 0.02 + fi * 0.01, sFan * (0.04 + fi * 0.018)],
          [Math.cos(fAng) * -0.78, Math.sin(-fAng) * 0.88, sFan * (0.34 + fi * 0.06)],
          0.66 - fi * 0.03, 0.016, 0.052, 4, fanCols[fi],
          { bone: bFan, zone: 'fan_plume' }
        );
      }
      mesh.seamRings.root = { indices: fBase[0], center: computeRingCenter(mesh, fBase[0]), normal: [0, 0, -sFan], color: fC1, bone: bFan };
      return mesh;
    }
    // === NEW PRESET PART EXTRACTORS: REEF PROWLER, BIRCH GRAZER, FLAME-REPTILE ===
    if (partId.indexOf('preset_reef_') === 0) {
      var rfPal = Object.assign({ primary: '#1e6b6b', secondary: '#c8d6be', stripe: '#d4a656', crown: '#124247', hoof: '#16353a', eye: '#f5d03b' }, pal);
      if (partId === 'preset_reef_body') {
        ref = buildReferenceReefProwler(rfPal);
        return cloneMesh(ref._partMeshes.torso.mesh);
      }
      if (partId === 'preset_reef_head') {
        ref = buildReferenceReefProwler(rfPal);
        mesh = cloneMesh(ref._partMeshes.head.mesh);
        sock = ref._partMeshes.torso.mesh.sockets.neck.pos;
        transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
      if (partId === 'preset_reef_tail') {
        ref = buildReferenceReefProwler(rfPal);
        mesh = cloneMesh(ref._partMeshes.tail.mesh);
        sock = ref._partMeshes.torso.mesh.sockets.tail.pos;
        transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
      if (partId === 'preset_reef_ears') {
        return buildEarPartMesh(decodeBasePartId(encodePartFromKeys('ear', { archetype: 'lynx_tufted', size: 'small', angle: 'swept', tint: 'pale_inner' })), Object.assign({}, o, { color: rfPal.crown, secondaryColor: rfPal.secondary }));
      }
      if (partId === 'preset_reef_eyes') {
        return buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: rfPal.crown, irisColor: rfPal.eye, radius: 0.036 }));
      }
      if (partId === 'preset_reef_legs') {
        return buildLegPartMesh(decodeBasePartId(encodePartFromKeys('leg', { archetype: 'salamander_low_leg', foot: 'padded_paw', pattern: 'solid', build: 'muscular' })), Object.assign({}, o, { color: rfPal.primary, hoofColor: rfPal.hoof, height: (o && isFinite(o.height) ? clamp(o.height, 0.38, 0.72) : 0.48) }));
      }
    }
    if (partId.indexOf('preset_birch_') === 0) {
      var bgPal = Object.assign({ primary: '#5a6359', secondary: '#8b968a', stripe: '#353d35', crown: '#3c453c', hoof: '#1d2220', eye: '#f4c531' }, pal);
      if (partId === 'preset_birch_body') {
        ref = buildReferenceBirchGrazer(bgPal);
        return cloneMesh(ref._partMeshes.torso.mesh);
      }
      if (partId === 'preset_birch_neck') {
        ref = buildReferenceBirchGrazer(bgPal);
        mesh = cloneMesh(ref._partMeshes.neck.mesh);
        sock = ref._partMeshes.torso.mesh.sockets.neck.pos;
        transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
      if (partId === 'preset_birch_head') {
        ref = buildReferenceBirchGrazer(bgPal);
        mesh = cloneMesh(ref._partMeshes.head.mesh);
        sock = ref._partMeshes.neck.mesh.sockets.head.pos;
        transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
      if (partId === 'preset_birch_tail') {
        ref = buildReferenceBirchGrazer(bgPal);
        mesh = cloneMesh(ref._partMeshes.tail.mesh);
        sock = ref._partMeshes.torso.mesh.sockets.tail.pos;
        transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
      if (partId === 'preset_birch_eyes') {
        return buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: bgPal.crown, irisColor: bgPal.eye, radius: 0.040 }));
      }
      if (partId === 'preset_birch_legs') {
        return buildLegPartMesh(decodeBasePartId(encodePartFromKeys('leg', { archetype: 'deer_slender', foot: 'cloven_hoof', pattern: 'socked_ankles', build: 'athletic' })), Object.assign({}, o, { color: bgPal.secondary, stripeColor: bgPal.hoof, hoofColor: bgPal.hoof }));
      }
    }
    if (partId.indexOf('preset_flame_') === 0) {
      var flPal = Object.assign({ primary: '#5a3018', secondary: '#824722', stripe: '#361909', crown: '#f59e0b', hoof: '#f59e0b', eye: '#fde047' }, pal);
      if (partId === 'preset_flame_body') {
        ref = buildReferenceFlameReptile(flPal);
        return cloneMesh(ref._partMeshes.torso.mesh);
      }
      if (partId === 'preset_flame_neck') {
        var fnB = o.bone || 'neck';
        mesh = createMesh('preset_flame_neck');
        var fnR = buildSweptTube(mesh, [
          { pos: [0.00, 0.00, 0], rx: 0.17, ry: 0.16 },
          { pos: [0.18, 0.02, 0], rx: 0.16, ry: 0.15 }
        ], 8, flPal.primary, { alignSideZ: true, capStart: false, capEnd: true, bone: fnB });
        for (var fs = -1; fs <= 1; fs += 2) {
          for (var fri = 0; fri < 5; fri++) {
            var fa = -0.35 + fri * 0.42;
            buildFacetedSpike(mesh, [0.08, Math.sin(fa) * 0.11, fs * (0.14 + Math.cos(fa) * 0.04)], [-0.62, Math.sin(fa) * 0.65 + 0.25, fs * 0.48], 0.34, 0.042, 0.072, 4, fri % 2 === 0 ? flPal.crown : '#ff7b00', { tipColor: '#ffe047', bone: fnB, zone: 'mane' });
          }
        }
        mesh.seamRings.root = { indices: fnR[0], center: computeRingCenter(mesh, fnR[0]), normal: [-1, 0, 0], color: flPal.primary, bone: fnB };
        mesh.sockets = { head: { pos: [0.18, 0.02, 0], dir: [1, 0, 0], radius: 0.16, color: flPal.primary, bone: 'head' } };
        return mesh;
      }
      if (partId === 'preset_flame_head') {
        ref = buildReferenceFlameReptile(flPal);
        mesh = cloneMesh(ref._partMeshes.head.mesh);
        sock = ref._partMeshes.torso.mesh.sockets.head.pos;
        transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
      if (partId === 'preset_flame_tail') {
        ref = buildReferenceFlameReptile(flPal);
        mesh = cloneMesh(ref._partMeshes.tail.mesh);
        sock = ref._partMeshes.torso.mesh.sockets.tail.pos;
        transformMesh(mesh, [-sock[0], -sock[1], -sock[2]], [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
      if (partId === 'preset_flame_eyes') {
        mesh = buildEyePartMesh(decodeBasePartId(FEATURED_PARTS.ref_eye), Object.assign({}, o, { browColor: '#fde047', irisColor: '#f97316', radius: 0.052 }));
        transformMesh(mesh, [0, 0, 0], [0, 0, 0], [1.45, 1.45, 1.15], false);
        return mesh;
      }
      if (partId === 'preset_flame_legs') {
        return buildLegPartMesh(decodeBasePartId(encodePartFromKeys('leg', { archetype: 'gecko_webbed_sprawl', foot: 'three_toed_pad', pattern: 'spotted_knees', build: 'gracile' })), Object.assign({}, o, { color: flPal.primary, stripeColor: flPal.stripe, hoofColor: flPal.hoof, footColor: flPal.crown }));
      }
      if (partId === 'preset_flame_crest') {
        var fcB = o.bone || 'head';
        mesh = createMesh('preset_flame_crest');
        var fcR = buildSweptTube(mesh, [{ pos: [0, 0, 0], rx: 0.025, ry: 0.025 }, { pos: [-0.04, 0.03, 0], rx: 0.018, ry: 0.018 }], 4, flPal.crown, { capStart: false, capEnd: true, bone: fcB });
        for (var fk = 0; fk < 4; fk++) {
          buildFacetedSpike(mesh, [-fk * 0.055, 0.01, (fk % 2 === 0 ? 0.025 : -0.025)], [-0.62, 0.76, (fk % 2 === 0 ? 0.18 : -0.18)], 0.30 - fk * 0.03, 0.036, 0.022, 4, fk % 2 === 0 ? '#f59e0b' : '#facc15', { tipColor: '#fef08a', bone: fcB, zone: 'flame_crest' });
        }
        mesh.seamRings.root = { indices: fcR[0], center: computeRingCenter(mesh, fcR[0]), normal: [0, -1, 0], color: flPal.crown, bone: fcB };
        return mesh;
      }
    }
    // === END EXTRA PRESETS PART EXTRACTORS ===
    return buildBodyPartMesh(decodeBasePartId(def.baseFallback), o);
  }

  // ==========================================================================
  // 6. PUBLIC PART CATALOG API (13,000 CATALOG PARTS + PRESET PARTS + CUSTOM PARTS!)
  // ==========================================================================
  var PartCatalog = {
    getTotalCount: function () { return TOTAL_PART_COUNT + Object.keys(PRESET_PART_DEFS).length + loadCustomPartsFromStorage().length; },

    getCategoryCounts: function () {
      var out = {};
      var cats = Object.keys(CATEGORY_META);
      for (var i = 0; i < cats.length; i++) out[cats[i]] = CATEGORY_META[cats[i]].count;
      return out;
    },

    getCategories: function () { return Object.keys(CATEGORY_META); },

    getFeaturedId: function (key) { return FEATURED_PARTS[key] || null; },

    getPresetParts: function (filterCat) {
      var keys = Object.keys(PRESET_PART_DEFS);
      var out = [];
      for (var i = 0; i < keys.length; i++) {
        var d = PRESET_PART_DEFS[keys[i]];
        if (!filterCat || filterCat === 'all' || filterCat === 'preset' || d.category === filterCat || d.role === filterCat) {
          out.push(makePresetPartDescriptor(d));
        }
      }
      return out;
    },

    getPartById: function (partId) {
      if (!partId || typeof partId !== 'string') return null;
      if (partId.indexOf('custom_') === 0) {
        var cDef = CustomParts.get(partId);
        return cDef ? makeCustomPartDescriptor(cDef) : null;
      }
      if (PRESET_PART_DEFS[partId]) {
        return makePresetPartDescriptor(PRESET_PART_DEFS[partId]);
      }
      return decodeBasePartId(partId);
    },

    findPartId: function (category, keyMap) {
      return encodePartFromKeys(category, keyMap || {});
    },

    /**
     * Searches/browses ALL 13,000 catalog parts + Preset Parts + Custom Sculpted Parts.
     */
    searchParts: function (opts) {
      var o = opts || {};
      var reqCat = o.category || '';
      var query = o.query ? String(o.query).trim().toLowerCase() : '';
      var offset = Math.max(0, o.offset || 0);
      var limit = Math.max(1, Math.min(200, o.limit || 30));

      var results = [];
      var matched = 0;

      // 1. Custom Sculpted Parts first so user creations appear right at the top!
      if (!reqCat || reqCat === 'custom' || CUSTOM_ROLE_META[reqCat] || CATEGORY_META[reqCat]) {
        var cList = CustomParts.list(reqCat === 'custom' ? 'all' : reqCat);
        for (var ci = 0; ci < cList.length; ci++) {
          var cd = makeCustomPartDescriptor(cList[ci]);
          var hayC = (cd.name + ' ' + cd.id + ' ' + cd.role + ' custom sculpted').toLowerCase();
          if (query && hayC.indexOf(query) === -1) continue;
          if (matched >= offset && results.length < limit) results.push(cd);
          matched++;
        }
      }
      if (reqCat === 'custom') {
        return { items: results, totalMatched: matched, truncated: results.length < matched };
      }

      // 2. Actual Reference Preset Parts (Spire-Strider, Burrow-Shrew, Sailfish, Spine-Weaver, Pufferfish, Ridge-Croc, Plume-Strider)!
      var qNoSpace = query ? query.replace(/\s+/g, '') : '';
      var qWords = query ? query.split(/\s+/).filter(Boolean) : [];
      function matchQuery(hay) {
        if (!query) return true;
        if (hay.indexOf(query) !== -1) return true;
        if (qNoSpace && hay.replace(/\s+/g, '').indexOf(qNoSpace) !== -1) return true;
        for (var wi = 0; wi < qWords.length; wi++) {
          if (hay.indexOf(qWords[wi]) === -1) return false;
        }
        return qWords.length > 0;
      }
      if (!reqCat || reqCat === 'preset' || CATEGORY_META[reqCat]) {
        var pList = this.getPresetParts(reqCat === 'preset' ? 'all' : reqCat);
        for (var pi = 0; pi < pList.length; pi++) {
          var pd = pList[pi];
          var hayP = (pd.name + ' ' + pd.id + ' ' + pd.category + ' ' + pd.presetKey + ' preset').toLowerCase();
          if (!matchQuery(hayP)) continue;
          if (matched >= offset && results.length < limit) results.push(pd);
          matched++;
        }
      }
      if (reqCat === 'preset') {
        return { items: results, totalMatched: matched, truncated: results.length < matched };
      }

      // 3. All 13,000 procedural catalog parts!
      var wantWingsOnly = (reqCat === 'wing');
      var cats = wantWingsOnly ? ['arm'] : (reqCat && CATEGORY_META[reqCat] ? [reqCat] : Object.keys(CATEGORY_META));
      for (var c = 0; c < cats.length; c++) {
        var cat = cats[c];
        var meta = CATEGORY_META[cat];
        if (!meta) continue;
        for (var i = 0; i < meta.count; i++) {
          var desc = decodePartIndex(cat, i);
          if (!desc) continue;
          if (wantWingsOnly && !(desc.params && desc.params.archetype && desc.params.archetype.isWing)) continue;
          if (o.archetype && desc.params.archetype.key !== o.archetype) continue;
          if (query) {
            var hay = (desc.name + ' ' + desc.id + ' ' + desc.category + ' ' + (desc.params.archetype ? desc.params.archetype.key : '')).toLowerCase();
            if (hay.indexOf(query) === -1) continue;
          }
          if (matched >= offset && results.length < limit) {
            results.push(desc);
          }
          matched++;
          if (!o.countTotal && results.length >= limit) {
            return { items: results, totalMatched: matched, truncated: true };
          }
        }
      }
      return { items: results, totalMatched: matched, truncated: false };
    },

    /**
     * Instantiates the true 3D low-poly mesh for ANY of the 13,000 catalog parts, Preset Parts, OR Custom Sculpted Parts.
     */
    buildPartMesh: function (partId, opts) {
      if (partId && typeof partId === 'string' && partId.indexOf('custom_') === 0) {
        var cDef = CustomParts.get(partId);
        if (!cDef) throw new Error('Unknown Custom Part: ' + partId);
        return buildCustomClayDeformedMesh(cDef, opts, false);
      }
      if (partId && PRESET_PART_DEFS[partId]) {
        return buildPresetPartMesh(partId, opts);
      }
      var desc = this.getPartById(partId);
      if (!desc) throw new Error('Unknown AnimalModels partId: ' + partId);
      switch (desc.category) {
        case 'body': return buildBodyPartMesh(desc, opts);
        case 'neck': return buildNeckPartMesh(desc, opts);
        case 'head': return buildHeadPartMesh(desc, opts);
        case 'ear':  return buildEarPartMesh(desc, opts);
        case 'horn': return buildHornPartMesh(desc, opts);
        case 'leg':  return buildLegPartMesh(desc, opts);
        case 'arm':  return buildArmPartMesh(desc, opts);
        case 'eye':  return buildEyePartMesh(desc, opts);
        case 'tail': return buildTailPartMesh(desc, opts);
        default: throw new Error('Unsupported part category: ' + desc.category);
      }
    }
  };

  // ==========================================================================
  // 7. SPORE CREATURE BUILDER (MODULAR ASSEMBLY + AUTO GAP FILLING)
  // ==========================================================================
  function SporeCreatureBuilder(name, palette) {
    this.name = name || 'Custom Spore Creature';
    var inPal = palette || {};
    this.palette = Object.assign({
      primary:   '#4d607e',
      secondary: '#8d98a8',
      chest:     inPal.chest || inPal.secondary || '#748399',
      stripe:    '#2a344d',
      crown:     '#915538',
      brow:      '#78442a',
      horn:      '#ebe2c8',
      hoof:      '#3a2a22',
      eye:       '#121726'
    }, inPal);
    this.specs = [];
    this.buildQueue = [];
    this.gapFillerOpts = { embedDepth: 0.032, subdivisions: 2, muscleBulge: 0.022 };
    this.creatureMode = 'land'; // 'land' | 'fish' | 'insect' | 'cell' | 'pre_animal'
    this.legMode = 'quadruped'; // 'quadruped' | 'biped' | 'insect6' | 'arachnid8' | 'none'
    this.sizeScale = 1.0;
    this.stage = null;
    this.pattern = 'none';
    this.patternSeed = 1;
  }

  SporeCreatureBuilder.prototype.setMeta = function (meta) {
    if (!meta) return this;
    if (meta.creatureMode) this.creatureMode = meta.creatureMode;
    if (meta.legMode) this.legMode = meta.legMode;
    if (meta.sizeScale !== undefined) this.sizeScale = meta.sizeScale;
    if (meta.stage !== undefined) this.stage = meta.stage;
    if (meta.pattern !== undefined) this.pattern = meta.pattern || 'none';
    if (meta.patternSeed !== undefined) this.patternSeed = meta.patternSeed || 1;
    return this;
  };

  // ==========================================================================
  // 5.5 3D SURFACE-MORPHING BODY PATTERN ENGINE (ZERO GEOMETRY CHANGES!)
  // Wraps stripes, rosettes, giraffe patches, dapples, countershading & scales
  // organically around the 3D curvature of torso, neck, limbs & tail!
  // ==========================================================================
  var BODY_PATTERNS = [
    { key: 'none',            label: 'None (Solid)' },
    { key: 'tiger_stripes',   label: 'Tiger Stripes' },
    { key: 'zebra_stripes',   label: 'Zebra Stripes' },
    { key: 'leopard_spots',   label: 'Leopard Rosettes' },
    { key: 'giraffe_patches', label: 'Giraffe Patches' },
    { key: 'panda_blocks',    label: 'Panda Saddle' },
    { key: 'countershade',    label: 'Countershading' },
    { key: 'dappled_fawn',    label: 'Dappled Fawn' },
    { key: 'saddle_back',     label: 'Saddle Back' },
    { key: 'marbled_scales',  label: 'Marbled Scales' }
  ];

  function mixHexColors(hexA, hexB, t) {
    var a = hexToRgb(hexA || '#7a8596'), b = hexToRgb(hexB || '#2a344d');
    var k = clamp(t, 0, 1);
    return rgbToHex(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
  }

  function voronoi3D(x, y, z, seed) {
    var ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    var f1 = 9e9, f2 = 9e9;
    for (var dx = -1; dx <= 1; dx++) {
      for (var dy = -1; dy <= 1; dy++) {
        for (var dz = -1; dz <= 1; dz++) {
          var cx = ix + dx, cy = iy + dy, cz = iz + dz;
          var h1 = Math.sin(cx * 127.1 + cy * 311.7 + cz * 74.7 + seed * 19.3) * 43758.5453;
          var h2 = Math.sin(cx * 269.5 + cy * 183.3 + cz * 246.1 + seed * 31.7) * 43758.5453;
          var h3 = Math.sin(cx * 113.5 + cy * 271.9 + cz * 124.6 + seed * 47.1) * 43758.5453;
          var px = cx + (h1 - Math.floor(h1));
          var py = cy + (h2 - Math.floor(h2));
          var pz = cz + (h3 - Math.floor(h3));
          var d = Math.hypot(x - px, y - py, z - pz);
          if (d < f1) { f2 = f1; f1 = d; }
          else if (d < f2) { f2 = d; }
        }
      }
    }
    return { f1: f1, f2: f2, edge: f2 - f1 };
  }

  function applyBodyPatternToMesh(combined, patternKey, pal, seed) {
    if (!combined || !combined.faces || !combined.faces.length) return;
    if (!patternKey || patternKey === 'none') return;
    var s0 = ((seed || 1) % 997) * 0.137;
    var verts = combined.vertices;

    // Measure torso bounding box so pattern coordinates wrap cleanly around the spine!
    var bMinX = 1e9, bMaxX = -1e9, bMinY = 1e9, bMaxY = -1e9, bMaxZ = 0.15;
    for (var i = 0; i < combined.faces.length; i++) {
      var f0 = combined.faces[i];
      if (f0.bone === 'body') {
        var pa = verts[f0.a], pb = verts[f0.b], pc = verts[f0.c];
        var mx = (pa[0] + pb[0] + pc[0]) / 3;
        var my = (pa[1] + pb[1] + pc[1]) / 3;
        var mz = Math.abs((pa[2] + pb[2] + pc[2]) / 3);
        if (mx < bMinX) bMinX = mx; if (mx > bMaxX) bMaxX = mx;
        if (my < bMinY) bMinY = my; if (my > bMaxY) bMaxY = my;
        if (mz > bMaxZ) bMaxZ = mz;
      }
    }
    if (!isFinite(bMinX)) { bMinX = -0.6; bMaxX = 0.6; bMinY = 0.2; bMaxY = 1.0; }
    var bLen = Math.max(0.25, bMaxX - bMinX);
    var bH   = Math.max(0.20, bMaxY - bMinY);
    var bMidY = (bMinY + bMaxY) * 0.5;

    var skipZones = {
      eye: 1, pupil: 1, iris: 1, sclera: 1, eye_highlight: 1,
      horn: 1, antler: 1, tusk: 1, beak: 1, bill: 1, claw: 1, hoof: 1,
      tooth: 1, teeth: 1, stinger: 1, tail_spike: 1, frill_spike: 1,
      dorsal_plate: 1, dorsal_sail: 1, fan_tail: 1, mane: 1, nose: 1,
      plastron: 1, shell: 1, crest: 1
    };

    var pCol  = pal.primary   || '#7a8596';
    var sCol  = pal.secondary || '#d4d8df';
    var cCol  = pal.crown     || shadeHex(pCol, 0.72);
    var stCol = pal.stripe    || shadeHex(pCol, 0.45);

    for (var fi = 0; fi < combined.faces.length; fi++) {
      var f = combined.faces[fi];
      if (!f || f.preserveColor) continue;
      if (f.zone && skipZones[f.zone]) continue;
      var va = verts[f.a], vb = verts[f.b], vc = verts[f.c];
      if (!va || !vb || !vc) continue;

      var fx = (va[0] + vb[0] + vc[0]) / 3;
      var fy = (va[1] + vb[1] + vc[1]) / 3;
      var fz = (va[2] + vb[2] + vc[2]) / 3;

      // Outward 3D face normal
      var e1x = vb[0] - va[0], e1y = vb[1] - va[1], e1z = vb[2] - va[2];
      var e2x = vc[0] - va[0], e2y = vc[1] - va[1], e2z = vc[2] - va[2];
      var nx = e1y * e2z - e1z * e2y;
      var ny = e1z * e2x - e1x * e2z;
      var nz = e1x * e2y - e1y * e2x;
      var nLen = Math.hypot(nx, ny, nz) || 1;
      ny /= nLen;

      // Symmetrical 3D cylindrical-spine coordinates + organic 3D surface warp so patterns MORPH around curves!
      var u = (fx - bMinX) / bLen;
      var vNorm = clamp((fy - bMinY) / bH, 0, 1);
      var az = Math.abs(fz);
      var theta = Math.atan2(fy - bMidY, az + 0.015);
      var isLeg = (f.bone === 'leg_fl' || f.bone === 'leg_fr' || f.bone === 'leg_bl' || f.bone === 'leg_br');
      var isBelly = (ny < -0.45 && vNorm < 0.36 && f.bone === 'body');

      // Domain-warped 3D coordinates (symmetric across left/right flanks so markings wrap naturally!)
      var wx = fx / bLen * 3.6 + 0.24 * Math.sin(fy / bH * 4.8 + az / bMaxZ * 2.6 + s0);
      var wy = fy / bH   * 3.2 + 0.20 * Math.cos(fx / bLen * 5.2 - az / bMaxZ * 2.4 + s0 * 1.3);
      var wz = az / bMaxZ * 2.4 + 0.18 * Math.sin(fx / bLen * 4.1 + fy / bH * 3.9 + s0 * 0.7);

      if (patternKey === 'tiger_stripes') {
        if (isBelly) { f.color = sCol; continue; }
        var bandCoord = isLeg ? (fy * 14.0 + Math.sin(fx * 6.0) * 0.7) : (u * 13.5 + Math.cos(theta * 1.25) * 0.95 + Math.sin(wy * 1.6 + s0) * 0.55);
        var wave = Math.sin(bandCoord * Math.PI);
        if (wave > 0.36 && (vNorm > 0.22 || isLeg || f.bone === 'tail')) {
          f.color = mixHexColors(f.color || pCol, stCol, 0.86);
        }
      } else if (patternKey === 'zebra_stripes') {
        var zCoord = isLeg
          ? (fy * 19.0 + Math.sin(fx * 7.0) * 0.4)
          : (u * 16.0 + Math.sin(theta * 1.45) * 1.1 + Math.sin(wy * 1.4) * 0.35);
        var zw = Math.sin(zCoord * Math.PI);
        f.color = (zw > 0.05) ? '#151820' : '#f0f2f6';
      } else if (patternKey === 'leopard_spots') {
        if (isBelly) { f.color = sCol; continue; }
        var lv = voronoi3D(wx * 2.05, wy * 2.05, wz * 1.85, s0 + 3.1);
        if (lv.f1 < 0.30) {
          // Dark rosette ring with warm center!
          f.color = (lv.f1 > 0.16) ? mixHexColors(f.color || pCol, stCol, 0.90) : mixHexColors(pCol, cCol, 0.45);
        }
      } else if (patternKey === 'giraffe_patches') {
        if (isBelly) { f.color = sCol; continue; }
        var gv = voronoi3D(wx * 1.48, wy * 1.55, wz * 1.35, s0 + 7.4);
        // Reticulated chestnut patches separated by crisp pale cream veins!
        if (gv.edge < 0.14) {
          f.color = mixHexColors(sCol, '#f3e5c8', 0.65);
        } else {
          f.color = mixHexColors(cCol, stCol, 0.42);
        }
      } else if (patternKey === 'panda_blocks') {
        // Bold Giant Panda shoulder saddle band + dark limbs + crisp white core!
        if (isLeg || f.bone === 'arm_l' || f.bone === 'arm_r' || f.bone === 'neck' || (f.bone === 'body' && u > 0.56 && u < 0.88)) {
          f.color = '#181c24';
        } else if (f.bone === 'body' || f.bone === 'head' || f.bone === 'tail') {
          f.color = '#f2f5f9';
        }
      } else if (patternKey === 'countershade') {
        var dorsal = clamp((ny * 0.5 + 0.5) * 0.65 + vNorm * 0.35, 0, 1);
        if (dorsal > 0.62) f.color = mixHexColors(f.color || pCol, cCol, (dorsal - 0.62) * 1.55);
        else if (dorsal < 0.36) f.color = mixHexColors(f.color || pCol, sCol, (0.36 - dorsal) * 2.1);
      } else if (patternKey === 'dappled_fawn') {
        if (isBelly) { f.color = sCol; continue; }
        if (vNorm > 0.35 || ny > 0.15) {
          var dv = voronoi3D(wx * 2.35, wy * 2.25, wz * 2.1, s0 + 11.2);
          if (dv.f1 < 0.23) f.color = mixHexColors(sCol, '#f8eedc', 0.55);
        }
      } else if (patternKey === 'saddle_back') {
        var saddleMask = (vNorm + ny * 0.32) - Math.abs(u - 0.52) * 0.45 + 0.10 * Math.sin(wx * 2.2);
        if (saddleMask > 0.58 && !isLeg) {
          f.color = mixHexColors(f.color || pCol, stCol, 0.78);
        } else if (isBelly) {
          f.color = sCol;
        }
      } else if (patternKey === 'marbled_scales') {
        if (isBelly) { f.color = sCol; continue; }
        var mVal = Math.sin(wx * 2.8 + Math.cos(wy * 2.6 + s0)) * Math.cos(wz * 2.5 - wy * 1.9);
        if (mVal > 0.28) f.color = mixHexColors(f.color || pCol, stCol, 0.62);
        else if (mVal < -0.42) f.color = mixHexColors(f.color || pCol, cCol, 0.45);
      }
    }
  }

  SporeCreatureBuilder.prototype.setPalette = function (pal) {
    this.palette = Object.assign({}, this.palette, pal || {});
    return this;
  };

  SporeCreatureBuilder.prototype.setGapFillerOptions = function (opts) {
    this.gapFillerOpts = Object.assign({}, this.gapFillerOpts, opts || {});
    return this;
  };

  /**
   * Adds any part from the 10,800-part catalog, snapped to a parent socket or explicit 3D position.
   */
  SporeCreatureBuilder.prototype.addPart = function (cfg) {
    var spec = Object.assign({
      instanceKey: 'part_' + this.buildQueue.length,
      partId: FEATURED_PARTS.ref_body,
      parentKey: null,
      socket: null,
      offset: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      symmetry: 'single', // 'single' | 'bilateral'
      seamFlare: 1.24,
      seamSubdivisions: 2,
      seamBulge: 0.02,
      noGapFill: false,
      opts: {}
    }, cfg || {});
    this.specs.push(spec);
    this.buildQueue.push({ kind: 'catalog', spec: spec });
    return this;
  };

  /**
   * Allows registering a sculpted bespoke sub-mesh (e.g. exact silhouette overrides)
   * that still participates in sockets & GapFiller seam bridging!
   */
  SporeCreatureBuilder.prototype.addCustomMeshPart = function (cfg) {
    this.buildQueue.push({ kind: 'custom', cfg: cfg });
    return this;
  };

  SporeCreatureBuilder.prototype.build = function () {
    var assembled = [];
    var byKey = {};
    var pal = this.palette;

    // 1. Instantiate all catalog & custom parts strictly in registration hierarchy order!
    for (var qi = 0; qi < this.buildQueue.length; qi++) {
      var item = this.buildQueue[qi];

      if (item.kind === 'custom') {
        var cb = item.cfg;
        var cMesh = cb.build(pal, byKey);
        var cInst = {
          instanceKey: cb.instanceKey,
          partId: cb.partId || 'custom_sculpt',
          label: cb.label || cb.instanceKey,
          category: cb.category || 'body',
          parentKey: cb.parentKey || null,
          mesh: cMesh,
          primaryColor: cb.primaryColor || pal.primary,
          seamFlare: cb.seamFlare !== undefined ? cb.seamFlare : 1.24,
          seamEmbed: cb.seamEmbed,
          seamSubdivisions: cb.seamSubdivisions !== undefined ? cb.seamSubdivisions : 2,
          seamBulge: cb.seamBulge !== undefined ? cb.seamBulge : 0.02,
          seamColor: cb.seamColor,
          seamBone: cb.seamBone || 'body',
          noGapFill: !!cb.noGapFill
        };
        assembled.push(cInst);
        byKey[cInst.instanceKey] = cInst;
        continue;
      }

      var sp = item.spec;
      var desc = PartCatalog.getPartById(sp.partId);
      if (!desc) continue;

      var sides = (sp.symmetry === 'bilateral') ? ['L', 'R'] : ['C'];
      for (var si = 0; si < sides.length; si++) {
        var side = sides[si];
        var isRight = (side === 'R');
        // Parts are authored protruding toward +Z (Right); mirror across Z for Left (-Z) side!
        var mirrorZ = (sp.symmetry === 'bilateral') ? !isRight : !!sp.mirrorZ;

        // Build part mesh with palette defaults
        var pOpts = Object.assign({
          color: pal.primary,
          secondaryColor: pal.secondary,
          chestColor: pal.chest,
          stripeColor: pal.stripe,
          accentColor: pal.stripe,
          crownColor: pal.crown,
          browColor: pal.brow,
          hoofColor: pal.hoof,
          clawColor: pal.hoof,
          irisColor: pal.eye
        }, sp.opts || {});

        if (desc.category === 'horn' && !desc.params.archetype.dorsal && !(sp.opts && sp.opts.color)) {
          pOpts.color = pal.horn;
        }
        if (sp.bone) {
          pOpts.bone = sp.bone;
        } else if (sp.parentKey === 'head') {
          // Rigidly inherit head bone so horns, ears, and eyes NEVER detach or float when head moves!
          pOpts.bone = 'head';
        } else if (sp.parentKey === 'neck') {
          pOpts.bone = (desc.category === 'head') ? 'head' : 'neck';
        } else if (desc.category === 'leg' && sp.symmetry === 'bilateral') {
          var isHind = sp.socket === 'hip' || desc.params.archetype.kind === 'hind';
          pOpts.bone = isHind ? (isRight ? 'leg_br' : 'leg_bl') : (isRight ? 'leg_fr' : 'leg_fl');
        } else if (desc.category === 'arm' && sp.symmetry === 'bilateral') {
          pOpts.bone = isRight ? 'arm_r' : 'arm_l';
        } else if (desc.category === 'neck') {
          pOpts.bone = 'neck';
        } else if (desc.category === 'ear') {
          pOpts.bone = 'head';
        }

        var mesh = PartCatalog.buildPartMesh(sp.partId, pOpts);

        // Resolve socket anchor from parent if specified
        var anchor = [0, 0, 0];
        var sockName = sp.socket;
        if (sockName && sp.symmetry === 'bilateral') {
          sockName = sockName + (isRight ? 'R' : 'L');
        }
        var parentInst = sp.parentKey ? byKey[sp.parentKey] : null;
        if (parentInst && sockName && parentInst.mesh.sockets[sockName]) {
          anchor = v3Clone(parentInst.mesh.sockets[sockName].pos);
        } else if (parentInst && sp.socket && parentInst.mesh.sockets[sp.socket]) {
          anchor = v3Clone(parentInst.mesh.sockets[sp.socket].pos);
        }

        var off = sp.offset || [0, 0, 0];
        // Support lower-mounted reptile/lizard leg diversity cleanly on the sides of the torso!
        var legDropY = (desc.category === 'leg' && desc.params && desc.params.archetype && isFinite(desc.params.archetype.mountDropY)) ? desc.params.archetype.mountDropY : 0;
        var finalOff = [
          anchor[0] + off[0],
          anchor[1] + off[1] + legDropY,
          anchor[2] + (mirrorZ ? -off[2] : off[2])
        ];
        // transformMesh mirrors Z at the end when mirrorZ=true, so pass pre-mirrored offset Z
        var preOff = [finalOff[0], finalOff[1], mirrorZ ? -finalOff[2] : finalOff[2]];
        transformMesh(mesh, preOff, sp.rotation, sp.scale, mirrorZ);

        var instKey = sp.symmetry === 'bilateral' ? (sp.instanceKey + '_' + side) : sp.instanceKey;
        var inst = {
          instanceKey: instKey,
          partId: sp.partId,
          label: desc.name + (sp.symmetry === 'bilateral' ? (' (' + side + ')') : ''),
          category: desc.category,
          parentKey: sp.parentKey,
          mesh: mesh,
          primaryColor: pOpts.color,
          seamFlare: sp.seamFlare,
          seamEmbed: sp.seamEmbed,
          seamSubdivisions: sp.seamSubdivisions,
          seamBulge: sp.seamBulge,
          seamColor: sp.seamColor,
          seamBone: pOpts.bone || sp.seamBone,
          noGapFill: !!sp.noGapFill
        };
        assembled.push(inst);
        byKey[instKey] = inst;
      }
    }

    // 3. Combine all part meshes into one unified 3D creature mesh
    var combined = createMesh(this.name);
    for (var k = 0; k < assembled.length; k++) {
      mergeMeshInto(combined, assembled[k].mesh, assembled[k].instanceKey);
    }

    // 4. Run the Geometric 3D Seam & Gap Filler across every parent->child connection!
    var seamReport = GapFiller.fillAllGaps(combined, assembled, this.gapFillerOpts);

    // 4.5 Apply uniform sizeScale to combined mesh ONLY (NEVER mutate assembled[ak].mesh.sockets in place,
    // so preset part extraction always preserves exact 1.0x uncorrupted local sockets!)
    var scU = this.sizeScale || 1.0;
    if (Math.abs(scU - 1.0) > 1e-4) {
      for (var vs = 0; vs < combined.vertices.length; vs++) {
        combined.vertices[vs][0] *= scU;
        combined.vertices[vs][1] *= scU;
        combined.vertices[vs][2] *= scU;
      }
    }

    // 4.55 Apply 3D Surface-Morphing Body Pattern (face-color wrap only — NEVER modifies any vertices or geometry!)
    if (this.pattern && this.pattern !== 'none' && this.creatureMode !== 'cell' && this.creatureMode !== 'pre_animal') {
      applyBodyPatternToMesh(combined, this.pattern, pal, this.patternSeed || 1);
    }

    // 5. Foot-first zero-levitation auto-grounding!
    // Never let a drooping tail, long wingtip, or dangling tusk lift the creature's feet into midair!
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    var minFootY = Infinity;
    var minBodyY = Infinity;
    var hasLegs = false;
    var hasArms = false;
    for (var fi = 0; fi < combined.faces.length; fi++) {
      var fB = combined.faces[fi].bone;
      if (fB === 'leg_fl' || fB === 'leg_fr' || fB === 'leg_bl' || fB === 'leg_br') {
        hasLegs = true;
        var yA = combined.vertices[combined.faces[fi].a][1];
        var yB = combined.vertices[combined.faces[fi].b][1];
        var yC = combined.vertices[combined.faces[fi].c][1];
        if (yA < minFootY) minFootY = yA;
        if (yB < minFootY) minFootY = yB;
        if (yC < minFootY) minFootY = yC;
      } else if (fB === 'arm_l' || fB === 'arm_r') {
        hasArms = true;
      } else if (fB === 'body') {
        var ybA = combined.vertices[combined.faces[fi].a][1];
        if (ybA < minBodyY) minBodyY = ybA;
      }
    }

    for (var vi = 0; vi < combined.vertices.length; vi++) {
      var pt = combined.vertices[vi];
      if (pt[0] < minX) minX = pt[0]; if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1]; if (pt[1] > maxY) maxY = pt[1];
      if (pt[2] < minZ) minZ = pt[2]; if (pt[2] > maxZ) maxZ = pt[2];
    }

    var isAquatic = (this.creatureMode === 'fish' || this.creatureMode === 'cell' || this.creatureMode === 'pre_animal');
    var groundShiftY = 0;
    if (isAquatic) {
      // Fish & cells hover gracefully slightly above the floor plane
      groundShiftY = isFinite(minY) ? (minY - 0.36 * scU) : 0;
    } else if (hasLegs && isFinite(minFootY)) {
      groundShiftY = minFootY;
    } else if (isFinite(minBodyY)) {
      groundShiftY = minBodyY;
    } else if (isFinite(minY)) {
      groundShiftY = minY;
    }

    if (Math.abs(groundShiftY) > 1e-4) {
      for (var vj = 0; vj < combined.vertices.length; vj++) {
        combined.vertices[vj][1] -= groundShiftY;
      }
      maxY -= groundShiftY;
      minY -= groundShiftY;
    }

    // Detect wings & build clean partIds lookup BEFORE floor clamping & pivot computation!
    var hasWings = false;
    var partIdsMap = {};
    for (var wi = 0; wi < assembled.length; wi++) {
      var aItem = assembled[wi];
      var baseKey = String(aItem.instanceKey || '').replace(/_[LR]$/, '');
      if (baseKey && aItem.partId && !partIdsMap[baseKey]) partIdsMap[baseKey] = aItem.partId;
      var wDesc = PartCatalog.getPartById(aItem.partId);
      if (wDesc && wDesc.category === 'arm' && wDesc.params && wDesc.params.archetype && wDesc.params.archetype.isWing) {
        hasWings = true;
      }
    }

    // Prevent long drooping tails/arms on land animals from poking beneath the ground plane (NEVER crush raised wings flat!)
    if (!isAquatic) {
      for (var fi2 = 0; fi2 < combined.faces.length; fi2++) {
        var fb2 = combined.faces[fi2].bone;
        if (fb2 === 'tail' || ((fb2 === 'arm_l' || fb2 === 'arm_r') && !hasWings)) {
          var idxs = [combined.faces[fi2].a, combined.faces[fi2].b, combined.faces[fi2].c];
          for (var ii = 0; ii < 3; ii++) {
            if (combined.vertices[idxs[ii]][1] < 0.02) combined.vertices[idxs[ii]][1] = 0.02;
          }
        }
      }
      minY = Math.max(0, minY);
    }

    // Compute exact anatomical bone pivot anchors from torso/neck/head & actual attached arm/wing roots!
    var torsoInst = byKey.torso || assembled[0];
    var neckInst = byKey.neck || null;
    var ts = (torsoInst && torsoInst.mesh && torsoInst.mesh.sockets) ? torsoInst.mesh.sockets : {};
    var ns = (neckInst && neckInst.mesh && neckInst.mesh.sockets) ? neckInst.mesh.sockets : {};
    function shiftedSock(sockObj, fallback) {
      if (sockObj && sockObj.pos) {
        return [sockObj.pos[0] * scU, sockObj.pos[1] * scU - groundShiftY, sockObj.pos[2] * scU];
      }
      return fallback;
    }
    function shiftedRootRing(instObj, fallbackSock, fallbackPos) {
      var rc = instObj && instObj.mesh && instObj.mesh.seamRings && instObj.mesh.seamRings.root && instObj.mesh.seamRings.root.center;
      if (rc) {
        return [rc[0] * scU, rc[1] * scU - groundShiftY, rc[2] * scU];
      }
      return shiftedSock(fallbackSock, fallbackPos);
    }

    var shL = shiftedSock(ts.shoulderL, [maxX * 0.34, Math.max(0.25, maxY * 0.46), -0.16 * scU]);
    var shR = shiftedSock(ts.shoulderR, [maxX * 0.34, Math.max(0.25, maxY * 0.46),  0.16 * scU]);
    var hpL = shiftedSock(ts.hipL,      [minX * 0.62, Math.max(0.25, maxY * 0.46), -0.17 * scU]);
    var hpR = shiftedSock(ts.hipR,      [minX * 0.62, Math.max(0.25, maxY * 0.46),  0.17 * scU]);
    var hdP = shiftedSock(ns.head || ts.head, [maxX * 0.56, maxY * 0.85, 0.00]);
    var tlP = shiftedSock(ts.tail,      [minX * 0.86, maxY * 0.52, 0.00]);
    var nkP = shiftedSock(ts.neck,      [lerp(shL[0], hdP[0], 0.14), shL[1] + 0.28 * scU, 0]);
    var armLPiv = shiftedRootRing(byKey.arms_L || byKey.forearms_L, ts.armL, [shL[0], shL[1] + 0.12 * scU, shL[2] - 0.08 * scU]);
    var armRPiv = shiftedRootRing(byKey.arms_R || byKey.forearms_R, ts.armR, [shR[0], shR[1] + 0.12 * scU, shR[2] + 0.08 * scU]);

    var pivots = {
      body:   [(shL[0] + hpL[0]) * 0.5, (shL[1] + hpL[1]) * 0.5 + 0.14 * scU, 0],
      neck:   nkP,
      head:   hdP,
      tail:   tlP,
      leg_fl: shL,
      leg_fr: shR,
      leg_bl: hpL,
      leg_br: hpR,
      arm_l:  armLPiv,
      arm_r:  armRPiv,
      snout:  [hdP[0] + 0.48 * scU, hdP[1] - 0.05 * scU, 0],
      hornTip:[hdP[0] + 0.86 * scU, hdP[1] + 0.04 * scU, 0]
    };

    var heightSpan = Math.max(0.1, maxY - minY);
    var isSmall = !isAquatic && (heightSpan <= 1.38 || scU <= 0.72 || this.creatureMode === 'insect');
    var tooBigToFlap = (scU > 1.15 || heightSpan > 2.45);
    var flightMode = !hasWings ? 'none' : (tooBigToFlap ? 'glide' : 'fly');

    var model = {
      name: this.name,
      creatureMode: this.creatureMode,
      legMode: this.legMode,
      stage: this.stage,
      sizeScale: scU,
      hasLegs: hasLegs,
      hasArms: hasArms,
      hasWings: hasWings,
      partIds: partIdsMap,
      flightMode: flightMode,
      canFly: flightMode === 'fly',
      canGlide: flightMode === 'glide' || flightMode === 'fly',
      isSmall: isSmall,
      canBurrow: isSmall && !isAquatic,
      palette: Object.assign({}, pal),
      parts: assembled.map(function (a) {
        return {
          instanceKey: a.instanceKey,
          partId: a.partId,
          label: a.label,
          category: a.category,
          parentKey: a.parentKey,
          vertexCount: a.mesh.vertices.length,
          faceCount: a.mesh.faces.length
        };
      }),
      specs: this.specs.slice(),
      _partMeshes: byKey,
      mesh: combined,
      seamReport: seamReport,
      pivots: pivots,
      bounds: {
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
        size: [maxX - minX, maxY - minY, maxZ - minZ],
        center: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5]
      },
      render: function (ctx, renderOpts) {
        return AnimalRenderer.renderCreatureToCanvas(ctx, model, renderOpts);
      },
      toOBJ: function () {
        return exportMeshToOBJ(model.mesh, model.name);
      }
    };

    return model;
  };

  // ==========================================================================
  // 8. PERFECT REPLICATION OF THE REFERENCE CREATURE ("Azure Spire-Strider")
  // ==========================================================================
  /**
   * Builds a high-fidelity 3D low-poly replication of the uploaded creature:
   *  - Tall, slender sloping-back slate-blue ungulate (high withers, lower rump)
   *  - Continuous sculpted chest -> long forward-sloping neck with pale throat edge
   *  - Angular deer/okapi skull with warm chestnut-copper crown cap & nasal crest
   *  - Twin razor-thin straight pale-ivory needle horns projecting forward from the nose
   *  - Warm brown almond brow wraps, large dark obsidian eyes, crisp white catchlights
   *  - Prominent slate-blue conical dorsal spike on the withers + paired smaller shoulder ridge
   *  - 3 dark charcoal dorsal spinelets along the mid-back ridge
   *  - Pale frosty silver-grey faceted saddle patch across the croup + small hip accent
   *  - Short stubby tucked slate-blue tail
   *  - 4 tall slender legs (straight forelegs, curved hock hindlegs) with crisp dark-navy
   *    okapi horizontal stripes & dark espresso cloven hooves
   *  - Every joint (head->neck, forelegs->shoulders, hindlegs->hips, spikes->withers,
   *    horns->snout, tail->rump) seamlessly welded by GapFiller!
   */
  function unwrapRefPaletteArg(arg) {
    if (!arg) return {};
    return (arg.palette && typeof arg.palette === 'object') ? arg.palette : arg;
  }

  function buildReferenceCreature(customPalette) {
    var pal = Object.assign({
      primary:    '#4b5e7c',  // Signature dusty slate-blue coat
      primaryLit: '#5a6e8e',  // Sunlit slate-blue
      primaryDk:  '#3a4a66',  // Shaded slate-blue belly/cheeks
      chest:      '#7d8897',  // Cool pale grey-blue throat/chest front strip
      saddle:     '#8e98a6',  // Pale frosty silver-grey croup/lower-back saddle patch
      stripe:     '#2a354d',  // Deep navy-indigo okapi leg bands
      crown:      '#94583b',  // Warm chestnut / terracotta cranial cap & nasal crest
      brow:       '#7a462d',  // Warm dark chestnut eye-wrap / brow patch
      horn:       '#ebe2c7',  // Pale cream-ivory forward needle horns
      hornTip:    '#f7f1de',  // Bright ivory needle tips
      spinelet:   '#2c384e',  // Dark slate-charcoal mid-back spinelets
      hoof:       '#3c2c23',  // Dark espresso-brown cloven hooves
      muzzleLip:  '#8f7f82',  // Subtle pale dusty-rose/grey snout tip
      eye:        '#121726'   // Glossy dark obsidian iris
    }, unwrapRefPaletteArg(customPalette));

    var builder = new SporeCreatureBuilder('Azure Spire-Strider', pal);
    builder.setGapFillerOptions({ embedDepth: 0.026, subdivisions: 2, muscleBulge: 0.018 });

    // --- 1. CORE SCULPTED BODY + CONTINUOUS NECK (using ref_body part lineage) ---
    builder.addCustomMeshPart({
      instanceKey: 'torso',
      partId: FEATURED_PARTS.ref_body,
      label: 'Sloping Ungulate Torso & Long Neck',
      category: 'body',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_torso');

        // Sculpted sloping-back ungulate torso (rump x=-0.66 -> withers/chest x=+0.48)
        // Tall proud withers & deep chest sloping smoothly down to rounded croup!
        var torsoStations = [
          { pos: [-0.66, 1.32, 0], rx: 0.145, ry: 0.175 }, // rear rump tip
          { pos: [-0.52, 1.36, 0], rx: 0.228, ry: 0.240 }, // croup / hip peak (pale grey saddle!)
          { pos: [-0.28, 1.39, 0], rx: 0.232, ry: 0.238 }, // pelvis / saddle mid
          { pos: [-0.04, 1.43, 0], rx: 0.225, ry: 0.250 }, // lumbar / saddle front
          { pos: [ 0.18, 1.48, 0], rx: 0.246, ry: 0.298 }, // thorax / withers rise
          { pos: [ 0.37, 1.48, 0], rx: 0.264, ry: 0.344 }, // deep broad chest / shoulders
          { pos: [ 0.51, 1.42, 0], rx: 0.212, ry: 0.278 }, // front brisket
          { pos: [ 0.59, 1.38, 0], rx: 0.118, ry: 0.150 }  // chest point
        ];

        function ungulateCrossSection(ang, ca, sa, u, v) {
          var uu = u, vv = v;
          // Slightly laterally compressed ungulate ribcage with crisp low-poly ridge
          if (sa > 0.35) {
            uu *= 0.85;
            vv *= 1.04;
          } else if (sa < -0.35) {
            uu *= 0.80;
            vv *= 1.08;
          }
          return [uu, vv];
        }

        var tRings = buildSweptTube(mesh, torsoStations, 8, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang); // +1 dorsal top, -1 ventral belly
          var cosA = Math.cos(ang);
          // Frosty pale silver-grey faceted saddle patch across lower back & croup (segments 0..2, dorsal/upper flank)
          if (segIdx >= 0 && segIdx <= 2 && sinA > 0.10) {
            return { color: p.saddle, zone: 'saddle', bone: 'body' };
          }
          // Signature crisp light-grey triangular hip accent facet on the outer flank right below the saddle!
          if (segIdx === 1 && Math.abs(cosA) > 0.72 && sinA <= 0.10 && sinA > -0.40) {
            return { color: lerpHex(p.primary, p.saddle, 0.50), zone: 'hip_accent', bone: 'body' };
          }
          // Sunlit cool-grey brisket front strip
          if (segIdx >= 5 && sinA < -0.15) {
            return { color: lerpHex(p.primary, p.chest, 0.55), zone: 'brisket', bone: 'body' };
          }
          if (sinA < -0.58) {
            return { color: p.primaryDk, zone: 'belly', bone: 'body' };
          }
          return { color: p.primary, zone: 'primary', bone: 'body' };
        }, {
          alignSideZ: true,
          profileFn: ungulateCrossSection,
          capStart: true,
          capEnd: true,
          bone: 'body'
        });

        // Continuous sculpted thick, proud sloping ungulate neck flowing organically out of the deep chest!
        var neckStations = [
          { pos: [0.30, 1.46, 0], rx: 0.238, ry: 0.305 }, // deeply rooted inside broad chest/withers
          { pos: [0.42, 1.66, 0], rx: 0.205, ry: 0.258 }, // strong muscular lower neck
          { pos: [0.51, 1.88, 0], rx: 0.168, ry: 0.208 }, // mid-lower neck
          { pos: [0.59, 2.08, 0], rx: 0.142, ry: 0.172 }, // mid-upper neck
          { pos: [0.66, 2.25, 0], rx: 0.122, ry: 0.146 }, // upper neck / throatlatch
          { pos: [0.71, 2.34, 0], rx: 0.106, ry: 0.126 }  // atlas / poll joint
        ];

        var nRings = buildSweptTube(mesh, neckStations, 8, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang); // -1 faces forward-down throat/chest edge!
          // Crisp pale cool-grey throat highlight stripe running smoothly down the front of the neck
          if (sinA < -0.40) {
            return { color: lerpHex(p.primary, p.chest, 0.72), zone: 'throat', bone: 'neck' };
          }
          return { color: p.primary, zone: 'neck', bone: 'neck' };
        }, {
          alignSideZ: true,
          capStart: false,
          capEnd: true,
          bone: 'neck'
        });

        mesh.seamRings.root = {
          indices: tRings[3],
          center: computeRingCenter(mesh, tRings[3]),
          normal: [0, 1, 0],
          color: p.primary,
          bone: 'body'
        };

        // Exact anatomical sockets for every modular part
        mesh.sockets = {
          head:        { pos: [0.71, 2.34, 0],   dir: [1, -0.10, 0], radius: 0.12, color: p.primary, bone: 'head' },
          shoulderL:   { pos: [0.34, 1.24, -0.155], dir: [0, -1, 0], radius: 0.14, color: p.primary, bone: 'leg_fl' },
          shoulderR:   { pos: [0.34, 1.24,  0.155], dir: [0, -1, 0], radius: 0.14, color: p.primary, bone: 'leg_fr' },
          hipL:        { pos: [-0.44, 1.24, -0.165], dir: [0, -1, 0], radius: 0.17, color: p.primary, bone: 'leg_bl' },
          hipR:        { pos: [-0.44, 1.24,  0.165], dir: [0, -1, 0], radius: 0.17, color: p.primary, bone: 'leg_br' },
          withersMain: { pos: [0.16, 1.76, -0.02], dir: [-0.26, 0.96, 0], radius: 0.09, color: p.primary, bone: 'body' },
          withersAlt:  { pos: [0.27, 1.81,  0.04], dir: [-0.15, 0.98, 0], radius: 0.06, color: p.primary, bone: 'body' },
          spine1:      { pos: [0.00, 1.66, 0],   dir: [-0.10, 0.99, 0], radius: 0.03, color: p.spinelet, bone: 'body' },
          spine2:      { pos: [-0.08, 1.63, 0],  dir: [-0.10, 0.99, 0], radius: 0.03, color: p.spinelet, bone: 'body' },
          spine3:      { pos: [-0.16, 1.60, 0],  dir: [-0.10, 0.99, 0], radius: 0.03, color: p.spinelet, bone: 'body' },
          tail:        { pos: [-0.66, 1.38, 0],  dir: [-0.68, -0.73, 0], radius: 0.05, color: p.primary, bone: 'tail' }
        };

        return mesh;
      }
    });

    // --- 2. HEAD WITH COPPER-BROWN CROWN CAP & ANGULAR SLATE MUZZLE ---
    builder.addCustomMeshPart({
      instanceKey: 'head',
      partId: FEATURED_PARTS.ref_head,
      label: 'Angular Ungulate Head (Copper Crown Cap)',
      category: 'head',
      parentKey: 'torso',
      primaryColor: pal.primary,
      seamFlare: 1.22,
      seamSubdivisions: 2,
      seamBulge: 0.015,
      seamBone: 'head',
      build: function (p, byKey) {
        var mesh = createMesh('ref_head');
        var sock = byKey.torso.mesh.sockets.head.pos;

        // Chunky angular faceted deer/okapi skull with tall copper-brown cranial dome sloping smoothly to snout!
        var hStations = [
          { pos: [-0.11, -0.02, 0], rx: 0.112, ry: 0.138 }, // rear occiput (slate-blue poll)
          { pos: [ 0.03,  0.045, 0], rx: 0.140, ry: 0.164 }, // tall copper crown peak
          { pos: [ 0.18,  0.025, 0], rx: 0.132, ry: 0.144 }, // orbital brow / eye line
          { pos: [ 0.34, -0.022, 0], rx: 0.096, ry: 0.108 }, // sloping nasal bridge
          { pos: [ 0.48, -0.050, 0], rx: 0.078, ry: 0.084 }, // front muzzle
          { pos: [ 0.54, -0.062, 0], rx: 0.054, ry: 0.060 }  // blunt squared snout tip
        ];

        function headProfile(ang, ca, sa, u, v) {
          var uu = u, vv = v;
          if (sa > 0.25) {
            uu *= 0.82;
            vv *= 1.08;
          } else if (sa < -0.35) {
            uu *= 0.86;
            vv *= 0.94;
          }
          return [uu, vv];
        }

        var hRings = buildSweptTube(mesh, hStations, 8, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang); // +1 TOP (crown & nasal bridge), -1 chin/jaw!
          // Leave rear occiput bevel (segIdx === 0) cool slate-blue just like the reference image!
          if (segIdx === 0) {
            return { color: p.primary, zone: 'occiput', bone: 'head' };
          }
          // Warm copper-chestnut crown cap running across the top of the skull & all the way down the nose bridge!
          if (segIdx >= 1 && segIdx <= 4 && sinA > 0.12) {
            return { color: p.crown, zone: 'crown_cap', bone: 'head' };
          }
          // Subtle pale dusty-rose/grey lip trim at very front of snout
          if (segIdx === 4 && sinA > -0.25 && sinA <= 0.12) {
            return { color: lerpHex(p.primaryDk, p.muzzleLip, 0.36), zone: 'snout_tip', bone: 'head' };
          }
          // Slate-blue cheeks & muzzle
          return { color: segIdx >= 2 ? p.primaryDk : p.primary, zone: 'cheek', bone: 'head' };
        }, {
          alignSideZ: true,
          profileFn: headProfile,
          capStart: false,
          capEnd: true,
          bone: 'head'
        });

        mesh.seamRings.root = {
          indices: hRings[0],
          center: computeRingCenter(mesh, hRings[0]),
          normal: [-0.95, -0.32, 0],
          color: p.primary,
          bone: 'head'
        };

        // Sockets on the head: snug lateral eyes + parallel twin forward ivory nasal needle horns!
        mesh.sockets = {
          eyeL:  { pos: [0.09, 0.022, -0.118], dir: [0.06, 0.0, -0.99], radius: 0.042, color: p.brow, bone: 'head' },
          eyeR:  { pos: [0.09, 0.022,  0.118], dir: [0.06, 0.0,  0.99], radius: 0.042, color: p.brow, bone: 'head' },
          hornL: { pos: [0.40, -0.005, -0.072], dir: [0.98, 0.12, -0.04], radius: 0.020, color: p.crown, bone: 'head' },
          hornR: { pos: [0.40, -0.005,  0.072], dir: [0.98, 0.12,  0.04], radius: 0.020, color: p.crown, bone: 'head' }
        };

        transformMesh(mesh, sock, [0, 0, -0.04], [1, 1, 1], false);
        return mesh;
      }
    });

    // --- 3. TWIN FORWARD-POINTING IVORY NEEDLE HORNS (Part Catalog) ---
    // Wide ~64-deg forward V-fork of slender pale-ivory needle horns matching the reference creature!
    builder.addPart({
      instanceKey: 'nasal_horns',
      partId: FEATURED_PARTS.ref_horns,
      parentKey: 'head',
      socket: 'horn',
      symmetry: 'bilateral',
      offset: [-0.01, 0.008, 0.0],
      rotation: [0, -0.48, -0.06],
      scale: [1.14, 0.82, 0.82],
      seamFlare: 1.26,
      seamEmbed: 0.014,
      seamSubdivisions: 1,
      seamBulge: 0.004,
      seamColor: pal.crown,
      bone: 'head',
      opts: {
        color: pal.horn,
        tipColor: pal.hornTip,
        length: 0.60,
        baseRadius: 0.017
      }
    });

    // --- 4. EXPRESSIVE EYES WITH WARM BROWN BROW WRAP & WHITE CATCHLIGHT ---
    builder.addPart({
      instanceKey: 'eyes',
      partId: FEATURED_PARTS.ref_eye,
      parentKey: 'head',
      socket: 'eye',
      symmetry: 'bilateral',
      offset: [0.02, 0.008, 0.010],
      rotation: [0, 0, 0],
      scale: [1.08, 0.96, 0.72],
      noGapFill: true, // seated cleanly on exterior orbital skull socket
      bone: 'head',
      opts: {
        browColor: pal.brow,
        irisColor: pal.eye,
        radius: 0.042
      }
    });

    // --- 5. WITHERS DORSAL SPIKES (Primary + Secondary Shoulder Fin Spikes) ---
    builder.addPart({
      instanceKey: 'withers_spike_main',
      partId: FEATURED_PARTS.ref_withers_spike,
      parentKey: 'torso',
      socket: 'withersMain',
      symmetry: 'single',
      offset: [0.0, -0.055, 0.0],
      rotation: [0, 0, 0.05],
      scale: [1.14, 1.10, 0.88],
      seamFlare: 1.48,
      seamEmbed: 0.026,
      seamSubdivisions: 2,
      seamBulge: 0.016,
      seamColor: pal.primary,
      bone: 'body',
      opts: {
        color: pal.primary,
        tipColor: pal.primaryDk,
        length: 0.30,
        baseRadius: 0.082
      }
    });

    builder.addPart({
      instanceKey: 'withers_spike_front',
      partId: FEATURED_PARTS.ref_withers_spike,
      parentKey: 'torso',
      socket: 'withersAlt',
      symmetry: 'single',
      offset: [0.0, -0.045, 0.0],
      rotation: [0, 0, -0.05],
      scale: [0.78, 0.78, 0.72],
      seamFlare: 1.42,
      seamEmbed: 0.022,
      seamSubdivisions: 1,
      seamBulge: 0.010,
      seamColor: pal.primary,
      bone: 'body',
      opts: {
        color: pal.primary,
        tipColor: pal.primaryDk,
        length: 0.21,
        baseRadius: 0.060
      }
    });

    // --- 6. THREE SMALL DARK MID-BACK SPINELETS (Behind Withers Spike) ---
    var spineSockets = ['spine1', 'spine2', 'spine3'];
    for (var spIdx = 0; spIdx < spineSockets.length; spIdx++) {
      builder.addPart({
        instanceKey: 'spine_stud_' + (spIdx + 1),
        partId: FEATURED_PARTS.ref_spine_studs,
        parentKey: 'torso',
        socket: spineSockets[spIdx],
        symmetry: 'single',
        offset: [0, 0.018, 0],
        rotation: [0, 0, 0],
        scale: [1.05 - spIdx * 0.08, 1.15 - spIdx * 0.08, 0.95],
        seamFlare: 1.30,
        seamEmbed: 0.015,
        seamSubdivisions: 1,
        seamBulge: 0.005,
        seamColor: pal.primary,
        bone: 'body',
        opts: {
          color: pal.spinelet,
          tipColor: '#1e2738',
          length: 0.105 - spIdx * 0.008,
          baseRadius: 0.026
        }
      });
    }

    // --- 7. SHORT STUBBY TUCKED SLATE-BLUE TAIL ---
    builder.addPart({
      instanceKey: 'tail',
      partId: FEATURED_PARTS.ref_tail,
      parentKey: 'torso',
      socket: 'tail',
      symmetry: 'single',
      offset: [-0.01, 0.00, 0],
      rotation: [0, 0, 0.28],
      scale: [1.02, 1.02, 0.94],
      seamFlare: 1.38,
      seamEmbed: 0.022,
      seamSubdivisions: 1,
      seamBulge: 0.012,
      seamColor: pal.primary,
      bone: 'tail',
      opts: {
        color: pal.primary,
        accentColor: pal.primaryDk,
        length: 0.21
      }
    });

    // --- 8. TALL SLENDER FORELEG PAIR (Okapi Stripes + Dark Cloven Hooves) ---
    builder.addPart({
      instanceKey: 'forelegs',
      partId: FEATURED_PARTS.ref_foreleg,
      parentKey: 'torso',
      socket: 'shoulder',
      symmetry: 'bilateral',
      offset: [0.0, 0.06, 0.0],
      rotation: [0, 0, 0],
      scale: [1.0, 1.0, 1.0],
      seamFlare: 1.40,
      seamEmbed: 0.034,
      seamSubdivisions: 2,
      seamBulge: 0.028,
      seamColor: pal.primary,
      opts: {
        color: pal.primary,
        stripeColor: pal.stripe,
        hoofColor: pal.hoof,
        height: 1.24,
        radiusMul: 0.96,
        bandStart: 0.22
      }
    });

    // --- 9. MUSCULAR ANGLED HINDLEG PAIR (Solid Slate Thigh -> Okapi-Striped Hock/Shin + Hooves) ---
    builder.addPart({
      instanceKey: 'hindlegs',
      partId: FEATURED_PARTS.ref_hindleg,
      parentKey: 'torso',
      socket: 'hip',
      symmetry: 'bilateral',
      offset: [0.0, 0.06, 0.0],
      rotation: [0, 0, 0],
      scale: [1.0, 1.0, 1.0],
      seamFlare: 1.48,
      seamEmbed: 0.038,
      seamSubdivisions: 2,
      seamBulge: 0.036,
      seamColor: pal.primary,
      opts: {
        color: pal.primary,
        stripeColor: pal.stripe,
        hoofColor: pal.hoof,
        height: 1.24,
        radiusMul: 1.12,
        bandStart: 0.42
      }
    });

    return builder.build();
  }

  // ==========================================================================
  // 8B. REPLICATION #1 — SMALL BURROWING MAMMAL ("Russet Burrow-Shrew", Image 1)
  // ==========================================================================
  function buildReferenceMammal(customPalette) {
    var pal = Object.assign({
      primary:   '#543022', // Rich chestnut-chocolate coat
      secondary: '#3b2016', // Darker chocolate oval dorsal rump patch
      chest:     '#cfa484', // Warm sandy-peach cheeks, throat & belly
      stripe:    '#2c1710', // Deep espresso hind-thigh stripes
      crown:     '#47271b', // Deep brown crown
      brow:      '#381e15', // Dark brown ear/brow accent
      horn:      '#ede2c2', // Twin pale-ivory forward needle tusks
      hornTip:   '#f8f2dc',
      hoof:      '#2b1a13', // Dark claws/paws
      eye:       '#12141a'
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Russet Burrow-Shrew', pal);
    b.setMeta({ creatureMode: 'land', legMode: 'biped', sizeScale: 0.72, stage: 'stage_7' });
    b.setGapFillerOptions({ embedDepth: 0.022, subdivisions: 2, muscleBulge: 0.014 });

    // Sleek crouching burrowing mammal torso (deep chest, arched lower rump, cream belly!)
    b.addCustomMeshPart({
      instanceKey: 'torso',
      partId: FEATURED_PARTS.ref_body,
      label: 'Crouching Burrowing Mammal Torso',
      category: 'body',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p) {
        var mesh = createMesh('mammal_torso');
        var stations = [
          { pos: [-0.66, 0.56, 0], rx: 0.14, ry: 0.15 },
          { pos: [-0.46, 0.60, 0], rx: 0.24, ry: 0.24 }, // arched muscular rump with dark oval patch
          { pos: [-0.18, 0.56, 0], rx: 0.23, ry: 0.22 }, // mid-back
          { pos: [ 0.12, 0.55, 0], rx: 0.25, ry: 0.24 }, // broad chest/shoulders
          { pos: [ 0.36, 0.58, 0], rx: 0.21, ry: 0.20 }, // thick short neck blend
          { pos: [ 0.50, 0.62, 0], rx: 0.15, ry: 0.15 }  // occiput socket
        ];
        var tRings = buildSweptTube(mesh, stations, 8, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          // Darker oval dorsal patch on upper rump (matches Image 1!)
          if (segIdx >= 0 && segIdx <= 1 && sinA > 0.22) {
            return { color: p.secondary, zone: 'rump_patch', bone: 'body' };
          }
          // Warm sandy-tan throat/chest & belly underside
          if (sinA < -0.35) {
            return { color: p.chest, zone: 'belly', bone: 'body' };
          }
          return { color: p.primary, zone: 'primary', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

        mesh.seamRings.root = { indices: tRings[2], center: computeRingCenter(mesh, tRings[2]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          head:      { pos: [0.50, 0.64, 0],    dir: [1, 0, 0], radius: 0.13, color: p.primary, bone: 'head' },
          neck:      { pos: [0.36, 0.60, 0],    dir: [1, 0.2, 0], radius: 0.16, color: p.primary, bone: 'neck' },
          armL:      { pos: [0.16, 0.44, -0.18], dir: [0.4, -0.8, -0.3], radius: 0.09, color: p.primary, bone: 'arm_l' },
          armR:      { pos: [0.16, 0.44,  0.18], dir: [0.4, -0.8,  0.3], radius: 0.09, color: p.primary, bone: 'arm_r' },
          shoulderL: { pos: [0.16, 0.44, -0.18], dir: [0, -1, 0], radius: 0.09, color: p.primary, bone: 'arm_l' },
          shoulderR: { pos: [0.16, 0.44,  0.18], dir: [0, -1, 0], radius: 0.09, color: p.primary, bone: 'arm_r' },
          hipL:      { pos: [-0.36, 0.48, -0.18], dir: [0, -1, 0], radius: 0.16, color: p.primary, bone: 'leg_bl' },
          hipR:      { pos: [-0.36, 0.48,  0.18], dir: [0, -1, 0], radius: 0.16, color: p.primary, bone: 'leg_br' },
          tail:      { pos: [-0.60, 0.58, 0],    dir: [-0.9, -0.3, 0], radius: 0.08, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    // Tapered shrew/otter head with sandy-tan cheek/chin, dark crown & black nose tip
    b.addCustomMeshPart({
      instanceKey: 'head',
      partId: FEATURED_PARTS.ref_head,
      label: 'Tapered Burrow-Shrew Skull',
      category: 'head',
      parentKey: 'torso',
      primaryColor: pal.primary,
      seamFlare: 1.24,
      seamBone: 'head',
      build: function (p, byKey) {
        var mesh = createMesh('mammal_head');
        var sock = byKey.torso.mesh.sockets.head.pos;
        var hStations = [
          { pos: [-0.08, 0.00, 0], rx: 0.145, ry: 0.145 },
          { pos: [ 0.06, 0.03, 0], rx: 0.142, ry: 0.142 },
          { pos: [ 0.22, 0.00, 0], rx: 0.105, ry: 0.102 },
          { pos: [ 0.36, -0.02, 0], rx: 0.068, ry: 0.066 },
          { pos: [ 0.46, -0.03, 0], rx: 0.036, ry: 0.036 }
        ];
        var hRings = buildSweptTube(mesh, hStations, 8, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          if (segIdx === 3 && sinA > 0.0) return { color: '#1b1411', zone: 'nose_tip', bone: 'head' };
          if (sinA < -0.15) return { color: p.chest, zone: 'cheek_cream', bone: 'head' };
          return { color: p.primary, zone: 'head', bone: 'head' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'head' });

        mesh.seamRings.root = { indices: hRings[0], center: computeRingCenter(mesh, hRings[0]), normal: [-1, 0, 0], color: p.primary, bone: 'head' };
        mesh.sockets = {
          eyeL:  { pos: [0.14, 0.03, -0.115], dir: [0.1, 0, -1], radius: 0.038, color: p.brow, bone: 'head' },
          eyeR:  { pos: [0.14, 0.03,  0.115], dir: [0.1, 0,  1], radius: 0.038, color: p.brow, bone: 'head' },
          earL:  { pos: [0.02, 0.12, -0.082], dir: [-0.2, 0.9, -0.35], radius: 0.035, color: p.brow, bone: 'head' },
          earR:  { pos: [0.02, 0.12,  0.082], dir: [-0.2, 0.9,  0.35], radius: 0.035, color: p.brow, bone: 'head' },
          hornL: { pos: [0.34, -0.01, -0.048], dir: [0.94, 0.02, -0.32], radius: 0.018, color: p.primary, bone: 'head' },
          hornR: { pos: [0.34, -0.01,  0.048], dir: [0.94, 0.02,  0.32], radius: 0.018, color: p.primary, bone: 'head' }
        };
        transformMesh(mesh, sock, [0, 0, -0.06], [1, 1, 1], false);
        return mesh;
      }
    });

    // Small dark pointed mammal ears on crown
    b.addPart({
      instanceKey: 'ears',
      partId: encodePartFromKeys('ear', { archetype: 'shrew_rounded', size: 'medium', angle: 'alert', tint: 'dark_tip' }),
      parentKey: 'head', socket: 'ear', symmetry: 'bilateral',
      offset: [0, -0.01, 0], seamFlare: 1.25, seamSubdivisions: 1, bone: 'head',
      opts: { color: pal.brow }
    });

    // Glossy eyes with bright white catchlight
    b.addPart({
      instanceKey: 'eyes',
      partId: FEATURED_PARTS.ref_eye,
      parentKey: 'head', socket: 'eye', symmetry: 'bilateral',
      offset: [0, 0, -0.012], scale: [1.0, 0.95, 0.62], noGapFill: true, bone: 'head',
      opts: { browColor: pal.brow, irisColor: pal.eye, radius: 0.038 }
    });

    // Twin forward-pointing slender ivory needle horns/tusks (exact V-fork matching Image 1!)
    b.addPart({
      instanceKey: 'tusks',
      partId: FEATURED_PARTS.ref_horns,
      parentKey: 'head', socket: 'horn', symmetry: 'bilateral',
      offset: [-0.01, 0.005, 0], rotation: [0, -0.44, -0.08], scale: [1.05, 0.80, 0.80],
      seamFlare: 1.25, seamSubdivisions: 1, seamColor: pal.primary, bone: 'head',
      opts: { color: pal.horn, tipColor: pal.hornTip, length: 0.52, baseRadius: 0.016 }
    });

    // Compact dark digging front arms/forepaws (so it digs with its arms!)
    b.addPart({
      instanceKey: 'forearms',
      partId: encodePartFromKeys('arm', { archetype: 'raptor_grasper', tip: 'three_claw', posture: 'forward_reach', detail: 'smooth' }),
      parentKey: 'torso', socket: 'arm', symmetry: 'bilateral',
      offset: [0.02, -0.02, -0.02], rotation: [0.18, 0.25, -0.25], scale: [0.68, 0.72, 0.68],
      seamFlare: 1.35, seamSubdivisions: 2, seamColor: pal.primary,
      opts: { color: pal.primary, accentColor: pal.stripe, clawColor: pal.hoof }
    });

    // Muscular crouched dark-striped hind legs (2 hind legs + digging arms!)
    b.addPart({
      instanceKey: 'hindlegs',
      partId: encodePartFromKeys('leg', { archetype: 'feline_digitigrade', foot: 'padded_paw', pattern: 'okapi_stripes', build: 'muscular' }),
      parentKey: 'torso', socket: 'hip', symmetry: 'bilateral',
      offset: [0.0, 0.06, 0.0], scale: [1.0, 0.56, 1.0],
      seamFlare: 1.46, seamSubdivisions: 2, seamBulge: 0.028, seamColor: pal.primary,
      opts: { color: pal.primary, stripeColor: pal.stripe, hoofColor: pal.hoof, height: 0.86, radiusMul: 1.05, bandStart: 0.16 }
    });

    // Long thick curved tail (dark chocolate top ridge + pale cream-beige underside matching Image 1!)
    b.addCustomMeshPart({
      instanceKey: 'tail',
      partId: FEATURED_PARTS.ref_tail,
      label: 'Curved Bicolor Mammal Tail',
      category: 'tail',
      parentKey: 'torso',
      primaryColor: pal.primary,
      seamFlare: 1.34,
      seamSubdivisions: 2,
      seamBone: 'tail',
      build: function (p, byKey) {
        var mesh = createMesh('mammal_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        var stations = [
          { pos: [ 0.06,  0.00, 0], rx: 0.088, ry: 0.088 },
          { pos: [-0.14, -0.03, 0], rx: 0.078, ry: 0.080 },
          { pos: [-0.36, -0.10, 0], rx: 0.066, ry: 0.068 },
          { pos: [-0.56, -0.22, 0], rx: 0.052, ry: 0.056 },
          { pos: [-0.70, -0.36, 0], rx: 0.032, ry: 0.034 }
        ];
        var tr = buildSweptTube(mesh, stations, 7, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang); // Since tail runs toward -X, +sinA is ventral underside (cream) and -sinA is dorsal top (chocolate)!
          return { color: (sinA > 0.10) ? p.chest : p.primary, zone: 'tail', bone: 'tail' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'tail' });
        mesh.seamRings.root = { indices: tr[0], center: computeRingCenter(mesh, tr[0]), normal: [1, 0, 0], color: p.primary, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    return b.build();
  }

  // ==========================================================================
  // 8C. REPLICATION #2 — SPINED PELAGIC FISH ("Coral-Crest Sailfish", Image 2)
  // ==========================================================================
  function buildReferenceFish(customPalette) {
    var pal = Object.assign({
      primary:   '#925e62', // Dusty rose / terracotta-mauve upper flanks
      secondary: '#93a5aa', // Cool pale silvery slate-grey head & belly
      chest:     '#a5b5ba', // Bright silver ventral belly
      crown:     '#5f969e', // Seafoam-teal tall dorsal sail plates
      stripe:    '#1f5d69', // Deep ocean-teal pectoral, ventral & forked caudal fins
      brow:      '#6f8187',
      horn:      '#5f969e',
      hoof:      '#1a4e58',
      eye:       '#0e1522'
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Coral-Crest Sailfish', pal);
    b.setMeta({ creatureMode: 'fish', legMode: 'none', sizeScale: 1.0, stage: 'stage_3' });
    b.setGapFillerOptions({ embedDepth: 0.018, subdivisions: 1, muscleBulge: 0.008 });

    b.addCustomMeshPart({
      instanceKey: 'torso',
      partId: encodePartFromKeys('body', { archetype: 'fish_sail', posture: 'level_stride', crossSection: 'compressed_ungulate', finish: 'smooth_coat' }),
      label: 'Coral-Crest Sailfish Body & Fins',
      category: 'body',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_fish');
        var fy = 0.68;
        // Streamlined countershaded low-poly torpedo fish hull
        var stations = [
          { pos: [-0.84, fy,        0], rx: 0.036, ry: 0.048 }, // caudal peduncle
          { pos: [-0.58, fy + 0.01, 0], rx: 0.088, ry: 0.132 }, // rear flank
          { pos: [-0.22, fy + 0.02, 0], rx: 0.145, ry: 0.220 }, // mid-rear body
          { pos: [ 0.18, fy + 0.02, 0], rx: 0.168, ry: 0.252 }, // widest mid-front thorax
          { pos: [ 0.54, fy + 0.01, 0], rx: 0.142, ry: 0.212 }, // gill plate
          { pos: [ 0.78, fy - 0.01, 0], rx: 0.095, ry: 0.145 }, // silvery snout
          { pos: [ 0.94, fy - 0.02, 0], rx: 0.036, ry: 0.058 }  // nose tip
        ];
        var fRings = buildSweptTube(mesh, stations, 8, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          // Silvery slate-grey head/snout (segments 4..5) AND entire lower belly (sinA < -0.10)!
          if (segIdx >= 4 || sinA < -0.10) {
            return { color: (sinA < -0.45) ? p.chest : p.secondary, zone: 'belly', bone: 'body' };
          }
          // Dusty rose-mauve upper flank/back (exact Image 2 color split!)
          return { color: p.primary, zone: 'primary', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

        // Iconic row of 6 tall, overlapping triangular faceted seafoam-teal dorsal sail fin plates!
        var dorsalSpecs = [
          { x:  0.54, h: 0.20, w: 0.085, tilt: -0.35 },
          { x:  0.30, h: 0.34, w: 0.115, tilt: -0.32 },
          { x:  0.04, h: 0.44, w: 0.135, tilt: -0.28 },
          { x: -0.20, h: 0.38, w: 0.125, tilt: -0.30 },
          { x: -0.42, h: 0.30, w: 0.105, tilt: -0.34 },
          { x: -0.60, h: 0.18, w: 0.075, tilt: -0.40 }
        ];
        for (var d = 0; d < dorsalSpecs.length; d++) {
          var ds = dorsalSpecs[d];
          var dCol = (d % 2 === 0) ? p.crown : shadeHex(p.crown, 0.92);
          buildFacetedSpike(mesh, [ds.x, fy + 0.14, 0], [ds.tilt, 0.94, 0], ds.h, 0.018, ds.w, 5, dCol, {
            bone: 'body', zone: 'dorsal_fin', taperPow: 0.92
          });
        }

        // Deep ocean-teal triangular pectoral fins (L & R)
        for (var s = -1; s <= 1; s += 2) {
          buildFacetedSpike(mesh, [0.34, fy - 0.04, s * 0.14], [-0.52, -0.24, s * 0.82], 0.28, 0.014, 0.078, 4, p.stripe, {
            bone: s < 0 ? 'arm_l' : 'arm_r', zone: 'pectoral_fin'
          });
        }
        // Small deep-teal ventral pelvic & anal fins
        buildFacetedSpike(mesh, [ 0.12, fy - 0.21, 0], [-0.58, -0.81, 0], 0.16, 0.014, 0.068, 4, p.stripe, { bone: 'body', zone: 'pelvic_fin' });
        buildFacetedSpike(mesh, [-0.36, fy - 0.16, 0], [-0.48, -0.88, 0], 0.18, 0.014, 0.078, 4, p.stripe, { bone: 'body', zone: 'anal_fin' });

        mesh.seamRings.root = { indices: fRings[3], center: computeRingCenter(mesh, fRings[3]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          head: { pos: [0.70, fy, 0], dir: [1, 0, 0], radius: 0.10, color: p.secondary, bone: 'body' },
          eyeL: { pos: [0.68, fy + 0.04, -0.105], dir: [0.1, 0, -1], radius: 0.032, color: p.secondary, bone: 'body' },
          eyeR: { pos: [0.68, fy + 0.04,  0.105], dir: [0.1, 0,  1], radius: 0.032, color: p.secondary, bone: 'body' },
          tail: { pos: [-0.80, fy, 0], dir: [-1, 0, 0], radius: 0.048, color: p.stripe, bone: 'tail' }
        };
        return mesh;
      }
    });

    // Subtle fish eyes embedded on silver head sides
    b.addPart({
      instanceKey: 'eyes',
      partId: FEATURED_PARTS.ref_eye,
      parentKey: 'torso', socket: 'eye', symmetry: 'bilateral',
      offset: [0, 0, -0.008], scale: [0.85, 0.85, 0.50], noGapFill: true, bone: 'body',
      opts: { browColor: pal.secondary, irisColor: pal.eye, radius: 0.030 }
    });

    // Crisp V-forked crescent ocean-teal caudal tail fin (connected solidly to peduncle!)
    b.addCustomMeshPart({
      instanceKey: 'tail',
      partId: encodePartFromKeys('tail', { archetype: 'shark_caudal', posture: 'level_straight', coating: 'finned_keel', lengthTier: 'medium' }),
      label: 'V-Forked Ocean-Teal Caudal Fin',
      category: 'tail',
      parentKey: 'torso',
      primaryColor: pal.stripe,
      seamFlare: 1.25,
      seamSubdivisions: 1,
      seamColor: pal.primary,
      seamBone: 'tail',
      build: function (p, byKey) {
        var mesh = createMesh('ref_fish_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        // Root stalk embedded into peduncle + symmetrical crisp V-forked upper & lower tail lobes!
        var stalk = buildSweptTube(mesh, [
          { pos: [ 0.06, 0, 0], rx: 0.038, ry: 0.052 },
          { pos: [-0.08, 0, 0], rx: 0.024, ry: 0.042 }
        ], 6, p.stripe, { capStart: false, capEnd: true, bone: 'tail' });
        buildFacetedSpike(mesh, [-0.04,  0.02, 0], [-0.74,  0.67, 0], 0.44, 0.014, 0.088, 5, p.stripe, { tipColor: shadeHex(p.stripe, 0.82), bone: 'tail', zone: 'caudal_fin' });
        buildFacetedSpike(mesh, [-0.04, -0.02, 0], [-0.72, -0.69, 0], 0.42, 0.014, 0.084, 5, p.stripe, { tipColor: shadeHex(p.stripe, 0.82), bone: 'tail', zone: 'caudal_fin' });
        mesh.seamRings.root = { indices: stalk[0], center: computeRingCenter(mesh, stalk[0]), normal: [1, 0, 0], color: p.stripe, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    return b.build();
  }

  // ==========================================================================
  // 8D. REPLICATION #3 — STRIPED SPINED INSECT/ARACHNID ("Savanna Spine-Weaver", Image 3 right)
  // ==========================================================================
  function buildReferenceInsect(customPalette) {
    var pal = Object.assign({
      primary:   '#837a52', // Savanna olive-khaki chitin
      secondary: '#9b9268', // Pale olive-tan stripes & joints
      chest:     '#736b47',
      stripe:    '#3b3522', // Deep umber-olive horizontal stripes & dorsal spikes
      crown:     '#474029',
      brow:      '#36301f',
      horn:      '#3a3320', // Sharp dark chitin spikes
      hoof:      '#2b2619',
      eye:       '#111317'
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Savanna Spine-Weaver', pal);
    b.setMeta({ creatureMode: 'insect', legMode: 'arachnid8', sizeScale: 0.78, stage: 'stage_7' });
    b.setGapFillerOptions({ embedDepth: 0.018, subdivisions: 1, muscleBulge: 0.008 });

    b.addCustomMeshPart({
      instanceKey: 'torso',
      partId: encodePartFromKeys('body', { archetype: 'arachnid_bulge', posture: 'level_stride', crossSection: 'rounded_barrel', finish: 'smooth_coat' }),
      label: 'Striped Arachnid Thorax, Abdomen & Spindly Limbs',
      category: 'body',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_insect');
        var yMid = 0.44;

        // 1. Plump horizontally zebra-striped oval abdomen (-0.70 to -0.05) + narrow waist + pointed cephalothorax (-0.05 to +0.52)
        var stations = [
          { pos: [-0.72, yMid - 0.02, 0], rx: 0.06, ry: 0.06 }, // tail-lance root
          { pos: [-0.62, yMid + 0.01, 0], rx: 0.18, ry: 0.15 }, // rear abdomen
          { pos: [-0.42, yMid + 0.03, 0], rx: 0.24, ry: 0.20 }, // plump mid abdomen
          { pos: [-0.20, yMid + 0.02, 0], rx: 0.21, ry: 0.18 }, // front abdomen
          { pos: [-0.04, yMid - 0.02, 0], rx: 0.09, ry: 0.08 }, // pedicel waist pinch!
          { pos: [ 0.16, yMid + 0.01, 0], rx: 0.15, ry: 0.12 }, // cephalothorax
          { pos: [ 0.36, yMid - 0.01, 0], rx: 0.11, ry: 0.09 }, // head segment
          { pos: [ 0.48, yMid - 0.03, 0], rx: 0.04, ry: 0.04 }  // pointed mouthparts
        ];
        var bRings = buildSweptTube(mesh, stations, 10, function (segIdx, sideIdx, ang) {
          // Crisp horizontal dark-umber & olive-khaki stripes running lengthwise across abdomen & thorax (matching Image 3!)
          var isStripe = (sideIdx % 2 === 0);
          return {
            color: isStripe ? p.stripe : ((segIdx <= 3) ? p.secondary : p.primary),
            zone: isStripe ? 'stripe' : 'primary',
            bone: 'body'
          };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

        // 2. Signature sharp dark dorsal spikes: 1 on rear thorax + 2 prominent dark conical spikes on upper front abdomen!
        buildFacetedSpike(mesh, [ 0.06, yMid + 0.09, 0], [-0.35, 0.94, 0], 0.24, 0.048, 0.036, 5, p.stripe, { bone: 'body', zone: 'dorsal_spike' });
        buildFacetedSpike(mesh, [-0.18, yMid + 0.16, 0], [-0.22, 0.97, 0], 0.24, 0.056, 0.042, 5, p.stripe, { bone: 'body', zone: 'dorsal_spike' });
        buildFacetedSpike(mesh, [-0.34, yMid + 0.17, 0], [-0.18, 0.98, 0], 0.20, 0.050, 0.038, 5, p.stripe, { bone: 'body', zone: 'dorsal_spike' });

        // 3. Long, straight, razor-sharp tapered khaki-brown tail-lance extending straight behind the abdomen!
        buildFacetedSpike(mesh, [-0.66, yMid - 0.01, 0], [-0.99, -0.06, 0], 0.92, 0.055, 0.048, 6, p.primary, {
          tipColor: p.stripe, bone: 'tail', zone: 'tail_lance', segments: 4
        });

        // 4. Jointed multi-segment spindly arachnid/insect legs (4 pairs: 2 ultra-long forward-arching pairs + 2 walking rear pairs!)
        function addInsectLeg(hipPos, kneePos, anklePos, footPos, rBase, boneTag) {
          var lStations = [
            { pos: hipPos,   rx: rBase * 1.15, ry: rBase * 1.15 },
            { pos: v3Lerp(hipPos, kneePos, 0.5), rx: rBase * 0.90, ry: rBase * 0.90 },
            { pos: kneePos,  rx: rBase * 0.84, ry: rBase * 0.84 },
            { pos: v3Lerp(kneePos, anklePos, 0.5), rx: rBase * 0.64, ry: rBase * 0.64 },
            { pos: anklePos, rx: rBase * 0.48, ry: rBase * 0.48 },
            { pos: footPos,  rx: rBase * 0.22, ry: rBase * 0.22 }
          ];
          buildSweptTube(mesh, lStations, 5, function (segIdx) {
            return { color: (segIdx % 2 === 1) ? p.stripe : p.primary, zone: 'insect_leg', bone: boneTag };
          }, { capStart: false, capEnd: true, bone: boneTag });
        }

        for (var s = -1; s <= 1; s += 2) {
          var bF = s < 0 ? 'leg_fl' : 'leg_fr';
          var bB = s < 0 ? 'leg_bl' : 'leg_br';
          // Pair 1: Ultra-long forward-reaching front legs arching high up & way forward (exact Image 3 silhouette!)
          addInsectLeg(
            [0.32, yMid - 0.02, s * 0.10],
            [0.54, yMid + 0.34, s * 0.28],
            [0.92, yMid + 0.14, s * 0.38],
            [1.24, 0.00,        s * 0.44],
            0.028, bF
          );
          // Pair 2: Long forward-sweeping second pair (slightly lower & wider!)
          addInsectLeg(
            [0.20, yMid - 0.02, s * 0.12],
            [0.42, yMid + 0.24, s * 0.34],
            [0.74, yMid + 0.06, s * 0.46],
            [1.04, 0.00,        s * 0.52],
            0.026, bF
          );
          // Pair 3: Mid walking legs
          addInsectLeg(
            [0.02, yMid - 0.03, s * 0.12],
            [-0.04, yMid + 0.18, s * 0.36],
            [-0.12, yMid * 0.50, s * 0.44],
            [-0.18, 0.00,        s * 0.46],
            0.025, bB
          );
          // Pair 4: Rear walking legs supporting striped abdomen
          addInsectLeg(
            [-0.22, yMid - 0.04, s * 0.18],
            [-0.34, yMid + 0.14, s * 0.40],
            [-0.46, yMid * 0.48, s * 0.46],
            [-0.54, 0.00,        s * 0.48],
            0.026, bB
          );
          // Short forward mandibles / palps
          buildFacetedSpike(mesh, [0.44, yMid - 0.03, s * 0.04], [0.94, -0.18, s * 0.26], 0.24, 0.016, 0.014, 4, p.secondary, { bone: 'head', zone: 'mandible' });
        }

        mesh.seamRings.root = { indices: bRings[2], center: computeRingCenter(mesh, bRings[2]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          head:      { pos: [0.36, yMid, 0], dir: [1, 0, 0], radius: 0.08, color: p.primary, bone: 'head' },
          eyeL:      { pos: [0.38, yMid + 0.02, -0.09], dir: [0.2, 0, -1], radius: 0.026, color: p.stripe, bone: 'body' },
          eyeR:      { pos: [0.38, yMid + 0.02,  0.09], dir: [0.2, 0,  1], radius: 0.026, color: p.stripe, bone: 'body' },
          shoulderL: { pos: [0.24, yMid, -0.12], dir: [0, -1, 0], radius: 0.05, color: p.primary, bone: 'leg_fl' },
          shoulderR: { pos: [0.24, yMid,  0.12], dir: [0, -1, 0], radius: 0.05, color: p.primary, bone: 'leg_fr' },
          hipL:      { pos: [-0.22, yMid, -0.18], dir: [0, -1, 0], radius: 0.06, color: p.primary, bone: 'leg_bl' },
          hipR:      { pos: [-0.22, yMid,  0.18], dir: [0, -1, 0], radius: 0.06, color: p.primary, bone: 'leg_br' },
          tail:      { pos: [-0.68, yMid, 0], dir: [-1, 0, 0], radius: 0.05, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    // Small dark compound insect eyes
    b.addPart({
      instanceKey: 'eyes',
      partId: encodePartFromKeys('eye', { archetype: 'insect_compound', brow: 'sleek_flush', pupil: 'solid_obsidian', iris: 'obsidian_gloss' }),
      parentKey: 'torso', socket: 'eye', symmetry: 'bilateral',
      offset: [0, 0, -0.005], scale: [0.65, 0.65, 0.55], noGapFill: true, bone: 'body',
      opts: { browColor: pal.stripe, irisColor: pal.eye, radius: 0.028 }
    });

    return b.build();
  }

  // ==========================================================================
  // === EXTRA PRESETS: PUFFER, CROC, PLUME (ISOLATED — SAFE TO REMOVE) ===
  // ==========================================================================

  // EXTRA PRESET #1: SPINY PUFFER ("Spiny Puffer", round brown/cream dorsal-spiked pufferfish)
  function buildReferencePuffer(customPalette) {
    var pal = Object.assign({
      primary:   '#63341b', // Warm chestnut brown upper dome
      secondary: '#cbb892', // Sandy cream rounded belly
      chest:     '#d8c8a6', // Pale lower belly
      crown:     '#c9cec6', // Pale bone-grey dorsal spikes
      stripe:    '#4a2512', // Dark brown scalloped fins & eye brow
      brow:      '#522a15',
      horn:      '#c9cec6',
      hoof:      '#3b1e0e',
      eye:       '#080b12'  // Glossy black large puffer eyes
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Spiny Puffer', pal);
    b.setMeta({ creatureMode: 'fish', legMode: 'none', sizeScale: 1.0, stage: 'stage_3' });
    b.setGapFillerOptions({ embedDepth: 0.018, subdivisions: 1, muscleBulge: 0.008 });

    b.addCustomMeshPart({
      instanceKey: 'torso',
      partId: 'preset_puffer_body',
      label: 'Spiny Puffer Bulbous Body & Dorsal Spikes',
      category: 'body',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_puffer');
        var fy = 0.62;
        // Plump, chubby spherical pufferfish hull!
        var stations = [
          { pos: [-0.52, fy + 0.02, 0], rx: 0.075, ry: 0.078 }, // tail root
          { pos: [-0.40, fy + 0.01, 0], rx: 0.220, ry: 0.215 }, // rear bulge
          { pos: [-0.20, fy + 0.00, 0], rx: 0.365, ry: 0.340 }, // mid-rear globe
          { pos: [ 0.04, fy + 0.00, 0], rx: 0.415, ry: 0.368 }, // widest round belly
          { pos: [ 0.28, fy - 0.01, 0], rx: 0.360, ry: 0.315 }, // front cheeks
          { pos: [ 0.45, fy - 0.02, 0], rx: 0.235, ry: 0.205 }, // blunt brown forehead/snout
          { pos: [ 0.56, fy - 0.03, 0], rx: 0.095, ry: 0.088 }  // nose tip
        ];
        var fRings = buildSweptTube(mesh, stations, 10, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          if (segIdx >= 5 && sinA > -0.25) return { color: shadeHex(p.primary, 0.88), zone: 'snout', bone: 'body' };
          if (sinA < -0.06) return { color: sinA < -0.52 ? p.chest : p.secondary, zone: 'belly', bone: 'body' };
          return { color: p.primary, zone: 'primary', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

        // Row of 7 pale bone-grey triangular dorsal spikes curving over the round brown back!
        var spikeSpecs = [
          { x:  0.34, y: fy + 0.23, h: 0.14, w: 0.046, tilt:  0.32 },
          { x:  0.22, y: fy + 0.30, h: 0.18, w: 0.056, tilt:  0.18 },
          { x:  0.09, y: fy + 0.34, h: 0.22, w: 0.064, tilt:  0.05 },
          { x: -0.05, y: fy + 0.34, h: 0.23, w: 0.066, tilt: -0.08 },
          { x: -0.18, y: fy + 0.30, h: 0.20, w: 0.058, tilt: -0.22 },
          { x: -0.30, y: fy + 0.23, h: 0.17, w: 0.050, tilt: -0.36 },
          { x: -0.40, y: fy + 0.15, h: 0.13, w: 0.040, tilt: -0.48 }
        ];
        for (var i = 0; i < spikeSpecs.length; i++) {
          var spk = spikeSpecs[i];
          buildFacetedSpike(mesh, [spk.x, spk.y, 0], [spk.tilt, 0.95, 0], spk.h, 0.028, spk.w, 5, p.crown, {
            tipColor: '#e4e8e0', bone: 'body', zone: 'dorsal_spike'
          });
        }

        // Pair of cute scalloped brown pectoral fins on lower flanks + fleshy brown brow rims
        for (var s = -1; s <= 1; s += 2) {
          buildFacetedSpike(mesh, [0.06, fy - 0.20, s * 0.30], [-0.35, -0.68, s * 0.64], 0.22, 0.022, 0.095, 5, p.stripe, {
            bone: s < 0 ? 'arm_l' : 'arm_r', zone: 'pectoral_fin'
          });
          // Rounded brown eye-brow hood cupping the big black puffer eye
          var browSt = [
            { pos: [0.24, fy - 0.04, s * 0.28], rx: 0.095, ry: 0.095 },
            { pos: [0.34, fy - 0.04, s * 0.31], rx: 0.118, ry: 0.118 },
            { pos: [0.41, fy - 0.05, s * 0.24], rx: 0.085, ry: 0.085 }
          ];
          buildSweptTube(mesh, browSt, 7, p.brow, { capStart: true, capEnd: true, bone: 'body' });
        }

        mesh.seamRings.root = { indices: fRings[3], center: computeRingCenter(mesh, fRings[3]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          head: { pos: [0.48, fy, 0], dir: [1, 0, 0], radius: 0.12, color: p.primary, bone: 'body' },
          eyeL: { pos: [0.34, fy - 0.05, -0.345], dir: [0.25, 0, -1], radius: 0.085, color: p.brow, bone: 'body' },
          eyeR: { pos: [0.34, fy - 0.05,  0.345], dir: [0.25, 0,  1], radius: 0.085, color: p.brow, bone: 'body' },
          tail: { pos: [-0.48, fy + 0.02, 0], dir: [-1, 0.1, 0], radius: 0.075, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    // Huge glossy obsidian-black puffer eyes!
    b.addPart({
      instanceKey: 'eyes',
      partId: FEATURED_PARTS.ref_eye,
      parentKey: 'torso', socket: 'eye', symmetry: 'bilateral',
      offset: [0, 0, 0.01], scale: [2.65, 2.65, 2.25], noGapFill: true, bone: 'body',
      opts: { browColor: pal.brow, irisColor: pal.eye, radius: 0.042 }
    });

    // Short stubby chestnut/cream upturned caudal tail!
    b.addCustomMeshPart({
      instanceKey: 'tail',
      partId: 'preset_puffer_tail',
      label: 'Spiny Puffer Stubby Upturned Tail',
      category: 'tail',
      parentKey: 'torso',
      primaryColor: pal.primary,
      seamFlare: 1.2,
      seamSubdivisions: 1,
      seamColor: pal.primary,
      seamBone: 'tail',
      build: function (p, byKey) {
        var mesh = createMesh('ref_puffer_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        var st = [
          { pos: [ 0.05,  0.00, 0], rx: 0.068, ry: 0.076 },
          { pos: [-0.10,  0.04, 0], rx: 0.056, ry: 0.070 },
          { pos: [-0.24,  0.02, 0], rx: 0.042, ry: 0.082 },
          { pos: [-0.34, -0.02, 0], rx: 0.022, ry: 0.052 }
        ];
        var rings = buildSweptTube(mesh, st, 7, function (segIdx, sideIdx, ang) {
          return { color: Math.sin(ang) < -0.18 ? p.secondary : p.primary, zone: 'tail', bone: 'tail' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'tail' });
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [1, 0, 0], color: p.primary, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    return b.build();
  }

  // EXTRA PRESET #2: CRIMSON RIDGE-CROC ("Crimson Ridge-Croc", prehistoric spined toothy red croc)
  function buildReferenceCroc(customPalette) {
    var pal = Object.assign({
      primary:   '#b32815', // Deep crimson-red scales
      secondary: '#dfd5c3', // Pale cream-ivory belly
      chest:     '#dfd5c3',
      crown:     '#ece9df', // Pale bone-white dorsal spikes & teeth
      stripe:    '#3b1109', // Dark mahogany camo blotches & bands
      brow:      '#52180c',
      horn:      '#ece9df',
      hoof:      '#2a0d07',
      eye:       '#e8b923'  // Fierce golden-amber crocodile eye
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Crimson Ridge-Croc', pal);
    b.setMeta({ creatureMode: 'land', legMode: 'quadruped', sizeScale: 1.0, stage: 'stage_8' });
    b.setGapFillerOptions({ embedDepth: 0.020, subdivisions: 1, muscleBulge: 0.012 });

    b.addCustomMeshPart({
      instanceKey: 'torso',
      partId: 'preset_croc_body',
      label: 'Crimson Ridge-Croc Spined Muscular Torso',
      category: 'body',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_croc_body');
        var y0 = 0.64;
        // Sleek, muscular, forward-crouched crocodilian predatory torso (shoulders crouched lower than hips, clean ground clearance!)
        var stations = [
          { pos: [-0.88, y0 + 0.01, 0], rx: 0.180, ry: 0.162 }, // heavy tail base
          { pos: [-0.62, y0 + 0.04, 0], rx: 0.258, ry: 0.224 }, // raised muscular hips
          { pos: [-0.26, y0 + 0.04, 0], rx: 0.295, ry: 0.242 }, // strong mid-rear barrel
          { pos: [ 0.12, y0 + 0.01, 0], rx: 0.302, ry: 0.240 }, // forward-leaning ribcage
          { pos: [ 0.46, y0 - 0.04, 0], rx: 0.258, ry: 0.214 }, // crouched predatory shoulders
          { pos: [ 0.72, y0 - 0.05, 0], rx: 0.192, ry: 0.160 }, // crouched low neck base
          { pos: [ 0.88, y0 - 0.04, 0], rx: 0.142, ry: 0.124 }  // low skull collar
        ];
        var tRings = buildSweptTube(mesh, stations, 10, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          if (sinA < -0.34) return { color: p.secondary, zone: 'belly', bone: 'body' };
          // Dark mahogany camo blotches across flanks & back (exact Image 2 pattern!)
          if ((segIdx === 1 && sinA > -0.15 && sinA < 0.55) || (segIdx === 3 && sinA > 0.35) || (segIdx === 4 && Math.abs(Math.cos(ang)) > 0.68 && sinA > -0.20)) {
            return { color: p.stripe, zone: 'blotch', bone: 'body' };
          }
          return { color: p.primary, zone: 'primary', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

        // Continuous jagged ridge of 10 pale bone-white triangular dorsal spikes following the crouched spine!
        for (var d = 0; d < 10; d++) {
          var sx = 0.62 - d * 0.155;
          var sh = 0.13 + Math.sin((d / 9) * Math.PI) * 0.13;
          var slopeOff = lerp(-0.04, 0.03, d / 9);
          var sy = y0 + slopeOff + 0.15 + Math.sin((d / 9) * Math.PI) * 0.08;
          buildFacetedSpike(mesh, [sx, sy, 0], [-0.26, 0.96, 0], sh, 0.022, 0.048, 4, p.crown, {
            tipColor: '#ffffff', bone: 'body', zone: 'dorsal_spike'
          });
        }

        mesh.seamRings.root = { indices: tRings[3], center: computeRingCenter(mesh, tRings[3]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          neck:      { pos: [0.76, y0 - 0.05, 0], dir: [1, 0.04, 0], radius: 0.15, color: p.primary, bone: 'neck' },
          head:      { pos: [0.86, y0 - 0.04, 0], dir: [1, 0, 0], radius: 0.14, color: p.primary, bone: 'head' },
          shoulderL: { pos: [0.42, y0 - 0.10, -0.21], dir: [0, -1, 0], radius: 0.13, color: p.primary, bone: 'leg_fl' },
          shoulderR: { pos: [0.42, y0 - 0.10,  0.21], dir: [0, -1, 0], radius: 0.13, color: p.primary, bone: 'leg_fr' },
          hipL:      { pos: [-0.58, y0 - 0.05, -0.21], dir: [0, -1, 0], radius: 0.14, color: p.primary, bone: 'leg_bl' },
          hipR:      { pos: [-0.58, y0 - 0.05,  0.21], dir: [0, -1, 0], radius: 0.14, color: p.primary, bone: 'leg_br' },
          armL:      { pos: [0.38, y0 + 0.01, -0.25], dir: [0, 0.2, -1], radius: 0.09, color: p.primary, bone: 'arm_l' },
          armR:      { pos: [0.38, y0 + 0.01,  0.25], dir: [0, 0.2,  1], radius: 0.09, color: p.primary, bone: 'arm_r' },
          tail:      { pos: [-0.86, y0 + 0.01, 0], dir: [-1, 0, 0], radius: 0.17, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    // Long slender toothy gharial/crocodilian snout with upper + lower jaws and sharp white teeth!
    b.addCustomMeshPart({
      instanceKey: 'head',
      partId: 'preset_croc_head',
      label: 'Crimson Ridge-Croc Toothy Gharial Jaws',
      category: 'head',
      parentKey: 'torso',
      primaryColor: pal.primary,
      seamFlare: 1.18,
      seamSubdivisions: 1,
      seamColor: pal.primary,
      seamBone: 'head',
      build: function (p, byKey) {
        var mesh = createMesh('ref_croc_head');
        var sock = byKey.torso.mesh.sockets.head.pos;
        // Upper skull + long narrow gharial snout!
        var upSt = [
          { pos: [-0.06,  0.02, 0], rx: 0.148, ry: 0.125 },
          { pos: [ 0.14,  0.05, 0], rx: 0.132, ry: 0.105 }, // raised eye brow dome
          { pos: [ 0.34,  0.03, 0], rx: 0.092, ry: 0.064 },
          { pos: [ 0.62,  0.02, 0], rx: 0.066, ry: 0.044 },
          { pos: [ 0.88,  0.02, 0], rx: 0.052, ry: 0.038 },
          { pos: [ 0.96,  0.03, 0], rx: 0.038, ry: 0.030 }  // upturned snout tip
        ];
        var uRings = buildSweptTube(mesh, upSt, 8, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          if (segIdx >= 2 && sinA > 0.20) return { color: p.stripe, zone: 'snout_top', bone: 'head' };
          if (sinA < -0.35) return { color: p.secondary, zone: 'palate', bone: 'head' };
          return { color: p.primary, zone: 'head', bone: 'head' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'head' });

        // Slightly open lower jaw lined with teeth!
        var lowSt = [
          { pos: [ 0.02, -0.06, 0], rx: 0.110, ry: 0.048 },
          { pos: [ 0.30, -0.09, 0], rx: 0.076, ry: 0.034 },
          { pos: [ 0.64, -0.10, 0], rx: 0.054, ry: 0.028 },
          { pos: [ 0.90, -0.09, 0], rx: 0.042, ry: 0.024 }
        ];
        buildSweptTube(mesh, lowSt, 6, function (segIdx, sideIdx, ang) {
          return { color: Math.sin(ang) < -0.1 ? p.secondary : p.stripe, zone: 'jaw', bone: 'head' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'head' });

        // Interlocking sharp white conical crocodile teeth along BOTH sides of upper & lower jaws!
        for (var s = -1; s <= 1; s += 2) {
          for (var ti = 0; ti < 6; ti++) {
            var tx = 0.30 + ti * 0.115;
            var tz = s * (0.065 - ti * 0.004);
            buildFacetedSpike(mesh, [tx, -0.005, tz], [0.08, -0.99, s * 0.12], 0.085, 0.011, 0.011, 4, '#f8fafc', { bone: 'head', zone: 'tooth' });
            buildFacetedSpike(mesh, [tx + 0.05, -0.082, tz * 0.92], [0.08, 0.99, s * 0.10], 0.072, 0.010, 0.010, 4, '#f8fafc', { bone: 'head', zone: 'tooth' });
          }
          // Raised small eye ridge crest above each eye
          buildFacetedSpike(mesh, [0.14, 0.13, s * 0.075], [-0.15, 0.96, s * 0.25], 0.075, 0.022, 0.028, 4, p.stripe, { bone: 'head', zone: 'brow' });
        }

        mesh.seamRings.root = { indices: uRings[0], center: computeRingCenter(mesh, uRings[0]), normal: [-1, 0, 0], color: p.primary, bone: 'head' };
        mesh.sockets = {
          eyeL: { pos: [0.16, 0.115, -0.105], dir: [0.1, 0.1, -1], radius: 0.036, color: p.primary, bone: 'head' },
          eyeR: { pos: [0.16, 0.115,  0.105], dir: [0.1, 0.1,  1], radius: 0.036, color: p.primary, bone: 'head' },
          hornL: { pos: [0.12, 0.13, -0.07], dir: [-0.2, 0.9, -0.3], radius: 0.03, color: p.crown, bone: 'head' },
          hornR: { pos: [0.12, 0.13,  0.07], dir: [-0.2, 0.9,  0.3], radius: 0.03, color: p.crown, bone: 'head' },
          earL: { pos: [0.02, 0.10, -0.11], dir: [-0.3, 0.6, -0.7], radius: 0.03, color: p.primary, bone: 'head' },
          earR: { pos: [0.02, 0.10,  0.11], dir: [-0.3, 0.6,  0.7], radius: 0.03, color: p.primary, bone: 'head' },
          crownTop: { pos: [0.10, 0.14, 0], dir: [0, 1, 0], radius: 0.05, color: p.primary, bone: 'head' }
        };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    // Golden-amber crocodile predator eyes
    b.addPart({
      instanceKey: 'eyes',
      partId: FEATURED_PARTS.ref_eye,
      parentKey: 'head', socket: 'eye', symmetry: 'bilateral',
      offset: [0, 0, 0.004], scale: [1.12, 1.12, 0.85], noGapFill: true, bone: 'head',
      opts: { browColor: pal.stripe, irisColor: pal.eye, radius: 0.036 }
    });

    // 4 thick, muscular crimson predator legs!
    var crocLegs = [
      { key: 'leg_fl', sock: 'shoulderL', bone: 'leg_fl' },
      { key: 'leg_fr', sock: 'shoulderR', bone: 'leg_fr' },
      { key: 'leg_bl', sock: 'hipL',      bone: 'leg_bl' },
      { key: 'leg_br', sock: 'hipR',      bone: 'leg_br' }
    ];
    for (var li = 0; li < crocLegs.length; li++) {
      b.addPart({
        instanceKey: crocLegs[li].key,
        partId: 'preset_croc_legs',
        parentKey: 'torso',
        socket: crocLegs[li].sock,
        bone: crocLegs[li].bone,
        opts: { color: pal.primary, stripeColor: pal.stripe, hoofColor: pal.hoof, height: 0.60 }
      });
    }

    // Very long, heavy, mahogany-banded spined crocodile tail!
    b.addCustomMeshPart({
      instanceKey: 'tail',
      partId: 'preset_croc_tail',
      label: 'Crimson Ridge-Croc Long Spined Tail',
      category: 'tail',
      parentKey: 'torso',
      primaryColor: pal.primary,
      seamFlare: 1.18,
      seamSubdivisions: 1,
      seamColor: pal.primary,
      seamBone: 'tail',
      build: function (p, byKey) {
        var mesh = createMesh('ref_croc_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        var st = [
          { pos: [ 0.06,  0.00, 0], rx: 0.175, ry: 0.168 },
          { pos: [-0.26, -0.02, 0], rx: 0.145, ry: 0.142 },
          { pos: [-0.62, -0.04, 0], rx: 0.112, ry: 0.112 },
          { pos: [-0.98, -0.05, 0], rx: 0.078, ry: 0.078 },
          { pos: [-1.32, -0.06, 0], rx: 0.044, ry: 0.045 },
          { pos: [-1.56, -0.06, 0], rx: 0.018, ry: 0.018 }
        ];
        var rings = buildSweptTube(mesh, st, 8, function (segIdx, sideIdx, ang) {
          if (Math.sin(ang) < -0.45) return { color: p.secondary, zone: 'tail_belly', bone: 'tail' };
          return { color: (segIdx === 1 || segIdx === 3) ? p.stripe : p.primary, zone: 'tail', bone: 'tail' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'tail' });
        for (var ts = 0; ts < 5; ts++) {
          var tx = -0.14 - ts * 0.24;
          buildFacetedSpike(mesh, [tx, 0.10 - ts * 0.018, 0], [-0.36, 0.93, 0], 0.13 - ts * 0.018, 0.018, 0.038, 4, p.crown, { bone: 'tail', zone: 'tail_spike' });
        }
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [1, 0, 0], color: p.primary, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    return b.build();
  }

  // EXTRA PRESET #3: VIOLET PLUME-STRIDER ("Violet Plume-Strider", spotted indigo strider with flame crest & fan plumes!)
  function buildReferencePlume(customPalette) {
    var pal = Object.assign({
      primary:   '#5a3ec2', // Vivid royal indigo-violet
      secondary: '#cec0a2', // Warm pale cream belly & throat
      chest:     '#cec0a2',
      crown:     '#ff7a1a', // Fiery flame-orange head crest & fan plumes
      stripe:    '#2be8db', // Glowing cyan-turquoise polka spots, leg rings & tail stripes
      brow:      '#e68aa2', // Corrugated coral-pink fleshy snout tip
      horn:      '#ff951a', // Flame-orange twin crest
      hoof:      '#26175c', // Deep indigo hooves
      eye:       '#facc15'  // Bright yellow-rimmed eye
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Violet Plume-Strider', pal);
    b.setMeta({ creatureMode: 'land', legMode: 'quadruped', sizeScale: 1.0, stage: 'stage_8' });
    b.setGapFillerOptions({ embedDepth: 0.018, subdivisions: 1, muscleBulge: 0.010 });

    b.addCustomMeshPart({
      instanceKey: 'torso',
      partId: 'preset_plume_body',
      label: 'Violet Plume-Strider Spotted Torso & Fan Plumes',
      category: 'body',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_plume_body');
        var y0 = 1.24;
        var stations = [
          { pos: [-0.72, y0 - 0.02, 0], rx: 0.145, ry: 0.175 },
          { pos: [-0.52, y0 + 0.04, 0], rx: 0.245, ry: 0.255 },
          { pos: [-0.18, y0 + 0.07, 0], rx: 0.268, ry: 0.278 },
          { pos: [ 0.18, y0 + 0.06, 0], rx: 0.262, ry: 0.275 },
          { pos: [ 0.46, y0 + 0.04, 0], rx: 0.232, ry: 0.250 },
          { pos: [ 0.62, y0 + 0.06, 0], rx: 0.155, ry: 0.175 }
        ];
        var tRings = buildSweptTube(mesh, stations, 10, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          if (sinA < -0.35) return { color: p.secondary, zone: 'belly', bone: 'body' };
          return { color: (segIdx % 2 === 0 && sinA > 0.25) ? shadeHex(p.primary, 0.90) : p.primary, zone: 'primary', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

        // Raised bright cyan-turquoise hexagonal spots dotting both flanks!
        var spotCoords = [[-0.50, 0.06], [-0.30, 0.11], [-0.08, 0.09], [0.12, 0.13], [0.32, 0.08], [0.48, 0.14], [-0.18, -0.02], [0.22, -0.01]];
        for (var s = -1; s <= 1; s += 2) {
          for (var si = 0; si < spotCoords.length; si++) {
            var sc = spotCoords[si];
            buildFacetedSpike(mesh, [sc[0], y0 + sc[1], s * 0.245], [0, 0.05, s], 0.032, 0.044, 0.044, 6, p.stripe, { bone: 'body', zone: 'cyan_spot' });
          }
          // Dramatic swept-back multicolored dorsal fan plumes (fiery orange, gold, teal & dark tips!)
          var fanCols = ['#ff3b30', p.crown, '#facc15', p.stripe, '#1e293b'];
          for (var fi = 0; fi < fanCols.length; fi++) {
            var fAng = -0.45 - fi * 0.09;
            buildFacetedSpike(
              mesh,
              [-0.42 - fi * 0.03, y0 + 0.23, s * (0.05 + fi * 0.014)],
              [Math.cos(fAng) * -0.78, Math.sin(-fAng) * 0.85, s * (0.28 + fi * 0.05)],
              0.56 - fi * 0.03, 0.014, 0.044, 4, fanCols[fi],
              { bone: 'body', zone: 'fan_plume' }
            );
          }
        }

        mesh.seamRings.root = { indices: tRings[2], center: computeRingCenter(mesh, tRings[2]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          neck:      { pos: [0.50, y0 + 0.10, 0], dir: [0.32, 0.94, 0], radius: 0.18, color: p.primary, bone: 'neck' },
          head:      { pos: [0.64, y0 + 0.18, 0], dir: [1, 0, 0], radius: 0.12, color: p.primary, bone: 'head' },
          shoulderL: { pos: [0.36, y0 - 0.12, -0.17], dir: [0, -1, 0], radius: 0.12, color: p.primary, bone: 'leg_fl' },
          shoulderR: { pos: [0.36, y0 - 0.12,  0.17], dir: [0, -1, 0], radius: 0.12, color: p.primary, bone: 'leg_fr' },
          hipL:      { pos: [-0.46, y0 - 0.12, -0.17], dir: [0, -1, 0], radius: 0.13, color: p.primary, bone: 'leg_bl' },
          hipR:      { pos: [-0.46, y0 - 0.12,  0.17], dir: [0, -1, 0], radius: 0.13, color: p.primary, bone: 'leg_br' },
          armL:      { pos: [0.32, y0 + 0.08, -0.22], dir: [0, 0.2, -1], radius: 0.09, color: p.primary, bone: 'arm_l' },
          armR:      { pos: [0.32, y0 + 0.08,  0.22], dir: [0, 0.2,  1], radius: 0.09, color: p.primary, bone: 'arm_r' },
          tail:      { pos: [-0.70, y0 + 0.02, 0], dir: [-0.85, 0.52, 0], radius: 0.08, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    // Long graceful spotted royal-violet neck with cream throat strip!
    b.addCustomMeshPart({
      instanceKey: 'neck',
      partId: 'preset_plume_neck',
      label: 'Violet Plume-Strider Tall Spotted Neck',
      category: 'neck',
      parentKey: 'torso',
      primaryColor: pal.primary,
      seamFlare: 1.18,
      seamSubdivisions: 1,
      seamColor: pal.primary,
      seamBone: 'neck',
      build: function (p, byKey) {
        var mesh = createMesh('ref_plume_neck');
        var sock = byKey.torso.mesh.sockets.neck.pos;
        var st = [
          { pos: [0.00, 0.00, 0], rx: 0.175, ry: 0.205 },
          { pos: [0.16, 0.24, 0], rx: 0.142, ry: 0.162 },
          { pos: [0.24, 0.50, 0], rx: 0.118, ry: 0.134 },
          { pos: [0.27, 0.76, 0], rx: 0.102, ry: 0.116 },
          { pos: [0.30, 0.98, 0], rx: 0.088, ry: 0.100 }
        ];
        var rings = buildSweptTube(mesh, st, 8, function (segIdx, sideIdx, ang) {
          return { color: Math.sin(ang) < -0.35 ? p.secondary : p.primary, zone: 'neck', bone: 'neck' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'neck' });
        for (var s = -1; s <= 1; s += 2) {
          for (var ns = 1; ns <= 4; ns++) {
            var pt = st[ns].pos;
            buildFacetedSpike(mesh, [pt[0], pt[1] - 0.06, s * (st[ns].rx * 0.92)], [0, 0, s], 0.026, 0.032, 0.032, 6, p.stripe, { bone: 'neck', zone: 'cyan_spot' });
          }
        }
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [-0.32, -0.94, 0], color: p.primary, bone: 'neck' };
        mesh.sockets = { head: { pos: [0.30, 0.98, 0], dir: [1, -0.1, 0], radius: 0.095, color: p.primary, bone: 'head' } };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    // Sleek narrow royal-violet head with corrugated coral-pink nose tip!
    b.addCustomMeshPart({
      instanceKey: 'head',
      partId: 'preset_plume_head',
      label: 'Violet Plume-Strider Coral-Snout Head',
      category: 'head',
      parentKey: 'neck',
      primaryColor: pal.primary,
      seamFlare: 1.15,
      seamSubdivisions: 1,
      seamColor: pal.primary,
      seamBone: 'head',
      build: function (p, byKey) {
        var mesh = createMesh('ref_plume_head');
        var sock = byKey.neck.mesh.sockets.head.pos;
        var st = [
          { pos: [-0.08,  0.00, 0], rx: 0.092, ry: 0.096 },
          { pos: [ 0.08,  0.03, 0], rx: 0.096, ry: 0.098 },
          { pos: [ 0.28, -0.02, 0], rx: 0.068, ry: 0.066 },
          { pos: [ 0.46, -0.06, 0], rx: 0.052, ry: 0.050 },
          { pos: [ 0.56, -0.08, 0], rx: 0.044, ry: 0.042 } // coral fleshy nose tip!
        ];
        var rings = buildSweptTube(mesh, st, 8, function (segIdx) {
          return { color: segIdx >= 3 ? p.brow : p.primary, zone: segIdx >= 3 ? 'coral_snout' : 'head', bone: 'head' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'head' });
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [-1, 0, 0], color: p.primary, bone: 'head' };
        mesh.sockets = {
          eyeL: { pos: [0.10, 0.04, -0.088], dir: [0.1, 0, -1], radius: 0.038, color: p.primary, bone: 'head' },
          eyeR: { pos: [0.10, 0.04,  0.088], dir: [0.1, 0,  1], radius: 0.038, color: p.primary, bone: 'head' },
          hornL: { pos: [0.06, 0.11, -0.038], dir: [-0.6, 0.8, -0.2], radius: 0.028, color: p.crown, bone: 'head' },
          hornR: { pos: [0.06, 0.11,  0.038], dir: [-0.6, 0.8,  0.2], radius: 0.028, color: p.crown, bone: 'head' },
          earL: { pos: [-0.04, 0.08, -0.07], dir: [-0.3, 0.8, -0.5], radius: 0.03, color: p.primary, bone: 'head' },
          earR: { pos: [-0.04, 0.08,  0.07], dir: [-0.3, 0.8,  0.5], radius: 0.03, color: p.primary, bone: 'head' },
          crownTop: { pos: [0.04, 0.12, 0], dir: [0, 1, 0], radius: 0.04, color: p.crown, bone: 'head' }
        };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    // Bright yellow-rimmed eyes + fiery flame-orange twin swept head crest!
    b.addPart({
      instanceKey: 'eyes',
      partId: FEATURED_PARTS.ref_eye,
      parentKey: 'head', socket: 'eye', symmetry: 'bilateral',
      offset: [0, 0, 0.005], scale: [1.35, 1.35, 0.95], noGapFill: true, bone: 'head',
      opts: { browColor: pal.eye, irisColor: '#0e1320', radius: 0.038 }
    });
    b.addPart({
      instanceKey: 'horns',
      partId: 'preset_plume_crest',
      parentKey: 'head', socket: 'horn', symmetry: 'bilateral',
      bone: 'head',
      opts: { hornColor: pal.crown, crownColor: pal.crown }
    });

    // Long slender royal-violet strider legs with vivid cyan-turquoise ankle/shin rings!
    var plLegs = [
      { key: 'leg_fl', sock: 'shoulderL', bone: 'leg_fl' },
      { key: 'leg_fr', sock: 'shoulderR', bone: 'leg_fr' },
      { key: 'leg_bl', sock: 'hipL',      bone: 'leg_bl' },
      { key: 'leg_br', sock: 'hipR',      bone: 'leg_br' }
    ];
    for (var pli = 0; pli < plLegs.length; pli++) {
      b.addPart({
        instanceKey: plLegs[pli].key,
        partId: 'preset_plume_legs',
        parentKey: 'torso',
        socket: plLegs[pli].sock,
        bone: plLegs[pli].bone,
        opts: { color: pal.primary, stripeColor: pal.stripe, hoofColor: pal.hoof, height: 1.24 }
      });
    }

    // Upward-curving cyan-striped violet tail tipped with fiery 3-petal coral-pink & orange star-bloom!
    b.addCustomMeshPart({
      instanceKey: 'tail',
      partId: 'preset_plume_tail',
      label: 'Violet Plume-Strider Striped Star-Bloom Tail',
      category: 'tail',
      parentKey: 'torso',
      primaryColor: pal.primary,
      seamFlare: 1.15,
      seamSubdivisions: 1,
      seamColor: pal.primary,
      seamBone: 'tail',
      build: function (p, byKey) {
        var mesh = createMesh('ref_plume_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        var st = [
          { pos: [ 0.05,  0.00, 0], rx: 0.072, ry: 0.072 },
          { pos: [-0.18, -0.06, 0], rx: 0.058, ry: 0.058 },
          { pos: [-0.42,  0.02, 0], rx: 0.048, ry: 0.048 },
          { pos: [-0.60,  0.18, 0], rx: 0.038, ry: 0.038 },
          { pos: [-0.70,  0.38, 0], rx: 0.028, ry: 0.028 },
          { pos: [-0.74,  0.56, 0], rx: 0.020, ry: 0.020 }
        ];
        var rings = buildSweptTube(mesh, st, 7, function (segIdx) {
          return { color: (segIdx % 2 === 1) ? p.stripe : p.primary, zone: 'tail_band', bone: 'tail' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'tail' });
        // 3-petal fiery coral-pink & flame-orange star-bloom fan at tail tip!
        buildFacetedSpike(mesh, [-0.74, 0.56, 0], [-0.08, 0.99,  0.00], 0.30, 0.018, 0.085, 4, '#ff2e63', { tipColor: '#ff7a1a', bone: 'tail', zone: 'tail_bloom' });
        buildFacetedSpike(mesh, [-0.74, 0.54, 0], [-0.62, 0.72, -0.32], 0.25, 0.016, 0.072, 4, '#ff7a1a', { tipColor: '#facc15', bone: 'tail', zone: 'tail_bloom' });
        buildFacetedSpike(mesh, [-0.74, 0.54, 0], [ 0.42, 0.76,  0.32], 0.25, 0.016, 0.072, 4, '#ff7a1a', { tipColor: '#facc15', bone: 'tail', zone: 'tail_bloom' });
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [1, 0, 0], color: p.primary, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    return b.build();
  }
  // === END EXTRA PRESETS ===

  // === SECRET PRESET: THE SURVEYOR (SAFE TO REMOVE) ===
  function buildReferenceSurveyor(customPalette) {
    var pal = Object.assign({
      primary:   '#bab031', // Backrooms mustard-yellow blocky chassis
      secondary: '#9c9122', // Shaded mustard underside & seams
      chest:     '#c7bc3a', // Lighter yellow highlight panels
      crown:     '#0c131c', // Glossy pitch-black CRT/camera monitor face
      stripe:    '#1d3044', // Subtle dark steel-blue monitor glass reflection
      brow:      '#171a20', // Dark recessed conduit sockets
      horn:      '#a89d26', // Ribbed diagonal side-conduit braces
      hoof:      '#14171d', // Jet-black curved claws & 3-toed feet
      eye:       '#0c131c'
    }, unwrapRefPaletteArg(customPalette));

    function addBlockSeg(mesh, p0, p1, halfW0, halfH0, halfW1, halfH1, color, opts) {
      var o = opts || {};
      var dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
      var fwd = [dx / len, dy / len, dz / len];
      var refUp = Math.abs(fwd[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
      var right = v3Norm(v3Cross(fwd, refUp));
      var up = v3Norm(v3Cross(right, fwd));
      function makeRing(pt, hw, hh) {
        var c0 = [pt[0] - right[0] * hw + up[0] * hh, pt[1] - right[1] * hw + up[1] * hh, pt[2] - right[2] * hw + up[2] * hh];
        var c1 = [pt[0] + right[0] * hw + up[0] * hh, pt[1] + right[1] * hw + up[1] * hh, pt[2] + right[2] * hw + up[2] * hh];
        var c2 = [pt[0] + right[0] * hw - up[0] * hh, pt[1] + right[1] * hw - up[1] * hh, pt[2] + right[2] * hw - up[2] * hh];
        var c3 = [pt[0] - right[0] * hw - up[0] * hh, pt[1] - right[1] * hw - up[1] * hh, pt[2] - right[2] * hw - up[2] * hh];
        return [addVertex(mesh, c0), addVertex(mesh, c1), addVertex(mesh, c2), addVertex(mesh, c3)];
      }
      var r0 = makeRing(p0, halfW0, halfH0);
      var r1 = makeRing(p1, halfW1, halfH1);
      var topCol = o.topColor || color;
      var botCol = o.bottomColor || shadeHex(color, 0.86);
      var sideCol = o.sideColor || color;
      var frontCol = o.frontColor || color;
      var backCol = o.backColor || shadeHex(color, 0.92);
      // 4 side quads (outward normals)
      addQuad(mesh, r0[0], r0[1], r1[1], r1[0], topCol, o);   // +up
      addQuad(mesh, r0[1], r0[2], r1[2], r1[1], sideCol, o);  // +right
      addQuad(mesh, r0[2], r0[3], r1[3], r1[2], botCol, o);   // -up
      addQuad(mesh, r0[3], r0[0], r1[0], r1[3], sideCol, o);  // -right
      if (o.capStart !== false) addQuad(mesh, r0[3], r0[2], r0[1], r0[0], backCol, o);
      if (o.capEnd !== false) addQuad(mesh, r1[0], r1[1], r1[2], r1[3], frontCol, o);
      return [r0, r1];
    }

    function addAxisBox(mesh, x0, x1, y0, y1, z0, z1, colors, opts) {
      var o = opts || {};
      var c = typeof colors === 'string'
        ? { px: colors, nx: colors, py: colors, ny: shadeHex(colors, 0.86), pz: colors, nz: colors }
        : colors;
      var v000 = addVertex(mesh, [x0, y0, z0]);
      var v100 = addVertex(mesh, [x1, y0, z0]);
      var v110 = addVertex(mesh, [x1, y1, z0]);
      var v010 = addVertex(mesh, [x0, y1, z0]);
      var v001 = addVertex(mesh, [x0, y0, z1]);
      var v101 = addVertex(mesh, [x1, y0, z1]);
      var v111 = addVertex(mesh, [x1, y1, z1]);
      var v011 = addVertex(mesh, [x0, y1, z1]);
      addQuad(mesh, v100, v110, v111, v101, c.px, o); // +X front
      addQuad(mesh, v001, v011, v010, v000, c.nx, o); // -X back
      addQuad(mesh, v010, v011, v111, v110, c.py, o); // +Y top
      addQuad(mesh, v001, v000, v100, v101, c.ny, o); // -Y bottom
      addQuad(mesh, v001, v101, v111, v011, c.pz, o); // +Z right
      addQuad(mesh, v100, v000, v010, v110, c.nz, o); // -Z left
      return [v000, v100, v110, v010];
    }

    var b = new SporeCreatureBuilder('The Surveyor', pal);
    b.setMeta({ creatureMode: 'land', legMode: 'biped', sizeScale: 1.08, stage: 'stage_8' });
    b.setGapFillerOptions({ embedDepth: 0.012, subdivisions: 0, muscleBulge: 0.004 });

    // 1. BLOCKY MUSTARD-YELLOW CHASSIS TORSO + RIBBED SIDE CONDUITS
    b.addCustomMeshPart({
      instanceKey: 'torso',
      partId: 'secret_surveyor_body',
      label: 'Surveyor Yellow Surveillance Chassis',
      category: 'body',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_surveyor_body');
        var bodyOpt = { bone: 'body', zone: 'primary' };
        var darkOpt = { bone: 'body', zone: 'socket' };
        var strutOpt = { bone: 'body', zone: 'conduit' };

        // Upper angled rectangular chassis block (iconic boxy backpack frame sloping forward-up!)
        var chassisRings = addBlockSeg(
          mesh,
          [-0.36, 1.16, 0],
          [ 0.34, 1.40, 0],
          0.225, 0.215,
          0.235, 0.230,
          p.primary,
          { bone: 'body', zone: 'primary', topColor: p.chest, bottomColor: p.secondary }
        );
        // Forward chest / sternum stepped block sloping down between arms
        addBlockSeg(
          mesh,
          [0.14, 1.02, 0],
          [0.44, 1.26, 0],
          0.195, 0.165,
          0.175, 0.155,
          p.primary,
          { bone: 'body', zone: 'primary', topColor: p.chest, bottomColor: p.secondary }
        );
        // Lower belly & pelvic block connecting chassis to thick hips
        addBlockSeg(
          mesh,
          [-0.44, 0.94, 0],
          [ 0.22, 1.04, 0],
          0.195, 0.165,
          0.210, 0.185,
          p.primary,
          { bone: 'body', zone: 'belly', bottomColor: p.secondary }
        );
        // Rear upper hip housing block (stepped ridge right above the tail base)
        addBlockSeg(
          mesh,
          [-0.50, 0.96, 0],
          [-0.14, 1.12, 0],
          0.185, 0.140,
          0.220, 0.175,
          p.primary,
          bodyOpt
        );

        // Two distinctive ribbed yellow diagonal side-conduit braces + dark sockets on BOTH flanks!
        for (var s = -1; s <= 1; s += 2) {
          // Upper shoulder flare collar
          addBlockSeg(
            mesh,
            [0.24, 1.06, s * 0.18],
            [0.37, 1.04, s * 0.25],
            0.068, 0.068,
            0.058, 0.058,
            p.primary,
            bodyOpt
          );
          // Front diagonal conduit brace (dark upper socket -> angled yellow pipe -> dark lower socket)
          addAxisBox(mesh, 0.09, 0.19, 1.24, 1.37, s > 0 ? 0.21 : -0.255, s > 0 ? 0.255 : -0.21, p.brow, darkOpt);
          addAxisBox(mesh, -0.05, 0.05, 0.87, 0.99, s > 0 ? 0.19 : -0.245, s > 0 ? 0.245 : -0.19, p.brow, darkOpt);
          addBlockSeg(mesh, [0.14, 1.31, s * 0.255], [0.22, 1.14, s * 0.285], 0.036, 0.036, 0.036, 0.036, p.horn, strutOpt);
          addBlockSeg(mesh, [0.22, 1.14, s * 0.285], [0.02, 0.93, s * 0.250], 0.036, 0.036, 0.034, 0.034, p.horn, strutOpt);

          // Rear diagonal conduit brace (parallel rib slightly behind the first)
          addAxisBox(mesh, -0.08, 0.02, 1.18, 1.31, s > 0 ? 0.21 : -0.255, s > 0 ? 0.255 : -0.21, p.brow, darkOpt);
          addAxisBox(mesh, -0.21, -0.11, 0.85, 0.96, s > 0 ? 0.19 : -0.245, s > 0 ? 0.245 : -0.19, p.brow, darkOpt);
          addBlockSeg(mesh, [-0.03, 1.25, s * 0.255], [0.05, 1.09, s * 0.282], 0.036, 0.036, 0.036, 0.036, p.horn, strutOpt);
          addBlockSeg(mesh, [0.05, 1.09, s * 0.282], [-0.15, 0.90, s * 0.248], 0.036, 0.036, 0.034, 0.034, p.horn, strutOpt);
        }

        mesh.seamRings.root = { indices: chassisRings[0], center: computeRingCenter(mesh, chassisRings[0]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          neck:      { pos: [0.36, 1.30, 0],     dir: [0.25, 0.97, 0],  radius: 0.16, color: p.primary, bone: 'neck' },
          head:      { pos: [0.50, 2.15, 0],     dir: [1, 0, 0],        radius: 0.12, color: p.primary, bone: 'head' },
          shoulderL: { pos: [0.34, 1.03, -0.24], dir: [0, -1, 0],       radius: 0.08, color: p.primary, bone: 'arm_l' },
          shoulderR: { pos: [0.34, 1.03,  0.24], dir: [0, -1, 0],       radius: 0.08, color: p.primary, bone: 'arm_r' },
          armL:      { pos: [0.34, 1.03, -0.24], dir: [0.2, -0.8, -0.2],radius: 0.08, color: p.primary, bone: 'arm_l' },
          armR:      { pos: [0.34, 1.03,  0.24], dir: [0.2, -0.8,  0.2],radius: 0.08, color: p.primary, bone: 'arm_r' },
          hipL:      { pos: [-0.14, 0.94, -0.22],dir: [0, -1, 0],       radius: 0.16, color: p.primary, bone: 'leg_bl' },
          hipR:      { pos: [-0.14, 0.94,  0.22],dir: [0, -1, 0],       radius: 0.16, color: p.primary, bone: 'leg_br' },
          tail:      { pos: [-0.46, 1.00, 0],    dir: [-0.95, 0.30, 0], radius: 0.14, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    // 2. TALL STEPPED BLOCKY YELLOW NECK
    b.addCustomMeshPart({
      instanceKey: 'neck',
      partId: 'secret_surveyor_neck',
      label: 'Surveyor Stepped Blocky Neck',
      category: 'neck',
      parentKey: 'torso',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p, byKey) {
        var mesh = createMesh('ref_surveyor_neck');
        var sock = byKey.torso.mesh.sockets.neck.pos;
        var opt = { bone: 'neck', zone: 'neck', topColor: p.chest, bottomColor: p.secondary };
        var rBase = addBlockSeg(mesh, [-0.06, -0.08, 0], [0.12, 0.24, 0], 0.145, 0.140, 0.128, 0.124, p.primary, opt);
        addBlockSeg(mesh, [0.11, 0.21, 0], [0.14, 0.50, 0], 0.126, 0.122, 0.112, 0.110, p.primary, opt);
        addBlockSeg(mesh, [0.13, 0.47, 0], [0.08, 0.74, 0], 0.112, 0.110, 0.104, 0.106, p.primary, opt);
        addBlockSeg(mesh, [0.08, 0.71, 0], [0.10, 0.92, 0], 0.108, 0.110, 0.114, 0.114, p.primary, opt);
        mesh.seamRings.root = { indices: rBase[0], center: computeRingCenter(mesh, rBase[0]), normal: [0, -1, 0], color: p.primary, bone: 'neck' };
        mesh.sockets = { head: { pos: [0.11, 0.87, 0], dir: [1, 0, 0], radius: 0.12, color: p.primary, bone: 'head' } };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    // 3. PROTRUDING BOXY GLOSSY BLACK CRT / CAMERA MONITOR HEAD (NO NORMAL EYES!)
    b.addCustomMeshPart({
      instanceKey: 'head',
      partId: 'secret_surveyor_head',
      label: 'Surveyor Black Monitor Camera Head',
      category: 'head',
      parentKey: 'neck',
      primaryColor: pal.crown,
      noGapFill: true,
      build: function (p, byKey) {
        var mesh = createMesh('ref_surveyor_head');
        var sock = byKey.neck.mesh.sockets.head.pos;
        // Yellow rear housing & crown collar wrapping around the back of the monitor
        var housingR = addAxisBox(mesh, -0.14, 0.09, -0.145, 0.155, -0.132, 0.132, {
          px: p.brow, nx: p.primary, py: p.chest, ny: p.secondary, pz: p.primary, nz: p.primary
        }, { bone: 'head', zone: 'head_housing' });
        // Protruding boxy glossy pitch-black CRT / surveillance lens cube!
        addAxisBox(mesh, 0.03, 0.36, -0.125, 0.135, -0.148, 0.148, {
          px: p.crown,
          nx: p.crown,
          py: p.stripe,
          ny: '#070c12',
          pz: '#0e1722',
          nz: '#0e1722'
        }, { bone: 'head', zone: 'monitor_glass', spec: 0.9 });
        // Subtle glossy diagonal glass sheen pane right across the dark front lens face
        addAxisBox(mesh, 0.358, 0.366, -0.095, 0.105, -0.115, 0.115, {
          px: p.stripe, nx: p.crown, py: p.stripe, ny: p.crown, pz: p.stripe, nz: p.stripe
        }, { bone: 'head', zone: 'monitor_screen', spec: 1.0 });

        mesh.seamRings.root = { indices: housingR, center: [-0.04, 0, 0], normal: [-1, 0, 0], color: p.primary, bone: 'head' };
        mesh.sockets = {
          eyeL: { pos: [0.34, 0.02, -0.08], dir: [1, 0, 0], radius: 0.02, color: p.crown, bone: 'head' },
          eyeR: { pos: [0.34, 0.02,  0.08], dir: [1, 0, 0], radius: 0.02, color: p.crown, bone: 'head' },
          hornL: { pos: [0.00, 0.16, -0.06], dir: [0, 1, 0], radius: 0.03, color: p.primary, bone: 'head' },
          hornR: { pos: [0.00, 0.16,  0.06], dir: [0, 1, 0], radius: 0.03, color: p.primary, bone: 'head' },
          earL: { pos: [-0.04, 0.10, -0.13], dir: [0, 0.4, -1], radius: 0.03, color: p.primary, bone: 'head' },
          earR: { pos: [-0.04, 0.10,  0.13], dir: [0, 0.4,  1], radius: 0.03, color: p.primary, bone: 'head' },
          crownTop: { pos: [0.02, 0.16, 0], dir: [0, 1, 0], radius: 0.05, color: p.primary, bone: 'head' }
        };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    // 4. SLENDER BLOCKY YELLOW ARMS WITH 3-FINGERED CURVED JET-BLACK CLAWS
    var armSpecs = [
      { key: 'arm_l', sock: 'armL', bone: 'arm_l', side: -1 },
      { key: 'arm_r', sock: 'armR', bone: 'arm_r', side:  1 }
    ];
    for (var ai = 0; ai < armSpecs.length; ai++) {
      (function (as) {
        b.addCustomMeshPart({
          instanceKey: as.key,
          partId: 'secret_surveyor_arm',
          label: 'Surveyor Clawed Raptor Arm',
          category: 'arm',
          parentKey: 'torso',
          primaryColor: pal.primary,
          noGapFill: true,
          build: function (p, byKey) {
            var mesh = createMesh('ref_surveyor_' + as.key);
            var sock = byKey.torso.mesh.sockets[as.sock].pos;
            var s = as.side;
            var aOpt = { bone: as.bone, zone: 'arm', topColor: p.chest, bottomColor: p.secondary };
            var cOpt = { bone: as.bone, zone: 'claw' };
            // Upper arm angled slightly back & down
            var r0 = addBlockSeg(mesh, [0.00, 0.02, -s * 0.02], [-0.07, -0.18, s * 0.04], 0.052, 0.054, 0.044, 0.046, p.primary, aOpt);
            // Forearm angled forward & down
            addBlockSeg(mesh, [-0.07, -0.16, s * 0.04], [0.14, -0.34, s * 0.06], 0.044, 0.044, 0.036, 0.036, p.primary, aOpt);
            // Black palm hub
            addBlockSeg(mesh, [0.12, -0.33, s * 0.06], [0.18, -0.39, s * 0.06], 0.034, 0.034, 0.030, 0.030, p.hoof, cOpt);
            // 3 curved segmented jet-black raptor claws!
            var spreads = [-0.028, 0.0, 0.028];
            var lengths = [0.88, 1.08, 0.90];
            for (var fi = 0; fi < 3; fi++) {
              var zOff = s * 0.06 + spreads[fi];
              var fL = lengths[fi];
              var pKnuckle = [0.17, -0.38, zOff];
              var pMid = [0.22 + 0.03 * fL, -0.47 - 0.02 * fL, zOff + spreads[fi] * 0.35];
              var pTip = [0.15 + 0.01 * fL, -0.54 - 0.03 * fL, zOff + spreads[fi] * 0.20];
              addBlockSeg(mesh, pKnuckle, pMid, 0.016, 0.016, 0.013, 0.013, p.hoof, cOpt);
              addBlockSeg(mesh, pMid, pTip, 0.013, 0.013, 0.004, 0.005, p.hoof, cOpt);
            }
            mesh.seamRings.root = { indices: r0[0], center: [0, 0, 0], normal: [0, 1, 0], color: p.primary, bone: as.bone };
            transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
            return mesh;
          }
        });
      })(armSpecs[ai]);
    }

    // 5. STRONG ANGULAR BIPEDAL DIGITIGRADE HIND LEGS & 3-TOED JET-BLACK CLAWED FEET (PLANTED AT Y=0!)
    var legSpecs = [
      { key: 'leg_bl', sock: 'hipL', bone: 'leg_bl', side: -1 },
      { key: 'leg_br', sock: 'hipR', bone: 'leg_br', side:  1 }
    ];
    for (var li = 0; li < legSpecs.length; li++) {
      (function (ls) {
        b.addCustomMeshPart({
          instanceKey: ls.key,
          partId: 'secret_surveyor_leg',
          label: 'Surveyor Digitigrade Bipedal Leg',
          category: 'leg',
          parentKey: 'torso',
          primaryColor: pal.primary,
          noGapFill: true,
          build: function (p, byKey) {
            var mesh = createMesh('ref_surveyor_' + ls.key);
            var sock = byKey.torso.mesh.sockets[ls.sock].pos;
            var s = ls.side;
            var lOpt = { bone: ls.bone, zone: 'leg', topColor: p.chest, bottomColor: p.secondary };
            var fOpt = { bone: ls.bone, zone: 'hoof' };
            // Heavy blocky yellow thigh angling forward & down to knee
            var rHip = addBlockSeg(mesh, [0.00, 0.08, -s * 0.03], [0.17, -0.32, s * 0.02], 0.135, 0.175, 0.092, 0.105, p.primary, lOpt);
            // Angular yellow shin angling back & down to hock/ankle
            addBlockSeg(mesh, [0.16, -0.29, s * 0.02], [-0.14, -0.60, s * 0.03], 0.088, 0.095, 0.068, 0.072, p.primary, lOpt);
            // Strong vertical-forward yellow metatarsal down to ankle pad
            addBlockSeg(mesh, [-0.13, -0.58, s * 0.03], [0.01, -0.87, s * 0.03], 0.066, 0.070, 0.064, 0.068, p.primary, lOpt);
            // Jet-black blocky foot pad resting cleanly on ground (sock.y = 0.94 => y = -0.94 is exact ground y = 0!)
            addAxisBox(mesh, -0.06, 0.11, -0.94, -0.84, s * 0.03 - 0.072, s * 0.03 + 0.072, p.hoof, fOpt);
            // 3 thick forward-pointing jet-black clawed toes flat on ground
            var toeZ = [-0.048, 0.0, 0.048];
            var toeX = [0.22, 0.27, 0.22];
            for (var ti = 0; ti < 3; ti++) {
              var tz = s * 0.03 + toeZ[ti];
              addBlockSeg(
                mesh,
                [0.08, -0.895, tz],
                [toeX[ti], -0.918, tz + toeZ[ti] * 0.35],
                0.024, 0.042,
                0.010, 0.020,
                p.hoof,
                fOpt
              );
            }
            mesh.seamRings.root = { indices: rHip[0], center: [0, 0.04, 0], normal: [0, 1, 0], color: p.primary, bone: ls.bone };
            transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
            return mesh;
          }
        });
      })(legSpecs[li]);
    }

    // 6. SWEEPING S-CURVED TAPERED BLOCKY YELLOW COUNTERBALANCE TAIL
    b.addCustomMeshPart({
      instanceKey: 'tail',
      partId: 'secret_surveyor_tail',
      label: 'Surveyor Blocky Counterbalance Tail',
      category: 'tail',
      parentKey: 'torso',
      primaryColor: pal.primary,
      noGapFill: true,
      build: function (p, byKey) {
        var mesh = createMesh('ref_surveyor_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        var tOpt = { bone: 'tail', zone: 'tail', topColor: p.chest, bottomColor: p.secondary };
        var pts = [
          { p: [ 0.08,  0.00, 0], w: 0.155, h: 0.175 },
          { p: [-0.22,  0.03, 0], w: 0.125, h: 0.145 },
          { p: [-0.52,  0.13, 0], w: 0.095, h: 0.108 },
          { p: [-0.80,  0.25, 0], w: 0.072, h: 0.080 },
          { p: [-1.06,  0.33, 0], w: 0.054, h: 0.058 },
          { p: [-1.28,  0.34, 0], w: 0.042, h: 0.044 },
          { p: [-1.48,  0.25, 0], w: 0.030, h: 0.032 }
        ];
        var firstRing = null;
        for (var ti = 0; ti < pts.length - 1; ti++) {
          var segR = addBlockSeg(mesh, pts[ti].p, pts[ti + 1].p, pts[ti].w, pts[ti].h, pts[ti + 1].w, pts[ti + 1].h, p.primary, tOpt);
          if (ti === 0) firstRing = segR[0];
        }
        mesh.seamRings.root = { indices: firstRing, center: [0.06, 0, 0], normal: [1, 0, 0], color: p.primary, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    return b.build();
  }
  // === END SECRET PRESET: THE SURVEYOR ===

  // ==========================================================================
  // 8C. NEW MODULAR PARTS (SHELLS + LONG TONGUES) & 3 IMAGE-INSPIRED PRESETS
  //     (100% Additive — Zero Changes to Any Existing Parts or Part Styles!)
  // ==========================================================================
  var SHELL_TYPES = [
    { key: 'none',         label: 'None' },
    { key: 'dome_turtle',  label: '🐢 Turtle Dome Shell' },
    { key: 'ridged_shell', label: '🛡️ Ribbed Banded Shell' },
    { key: 'spiked_shell', label: '🐊 Spiked Ankylosaur Shell' },
    { key: 'spiral_shell', label: '🐚 Spiral Nautilus Shell' }
  ];

  function addShellAttachment(b, shellType, pal) {
    if (!shellType || shellType === 'none') return;
    b.addCustomMeshPart({
      instanceKey: 'shell',
      partId: 'mod_shell_' + shellType,
      label: 'Dorsal Shell (' + shellType + ')',
      category: 'body',
      parentKey: 'torso',
      primaryColor: pal.crown || pal.stripe || '#5c4a32',
      noGapFill: true,
      build: function (p, byKey) {
        var mesh = createMesh('mod_shell_' + shellType);
        var tm = byKey && byKey.torso && byKey.torso.mesh;
        var minX = -0.55, maxX = 0.55, minY = 0.7, maxY = 1.25, maxZ = 0.28;
        if (tm && tm.vertices && tm.vertices.length) {
          minX = 1e9; maxX = -1e9; minY = 1e9; maxY = -1e9; maxZ = 0.14;
          for (var vi = 0; vi < tm.vertices.length; vi++) {
            var v = tm.vertices[vi];
            if (v[0] < minX) minX = v[0];
            if (v[0] > maxX) maxX = v[0];
            if (v[1] < minY) minY = v[1];
            if (v[1] > maxY) maxY = v[1];
            if (Math.abs(v[2]) > maxZ) maxZ = Math.abs(v[2]);
          }
        }
        var cx = (minX + maxX) * 0.5;
        var len = Math.max(0.45, (maxX - minX) * 0.78);
        var halfL = len * 0.5;
        var baseY = maxY - Math.min(0.14, (maxY - minY) * 0.24);
        var wZ = Math.max(0.20, maxZ * 1.18);
        var shellMain = p.crown || p.stripe || '#6b5536';
        var shellRim = p.horn || p.secondary || '#d8ccb0';
        var shellBand = shadeHex(shellMain, 0.72);

        if (shellType === 'spiral_shell') {
          // Coiled ammonite/nautilus shell seated solidly into the back!
          var stSp = [];
          for (var si = 0; si <= 10; si++) {
            var t = si / 10;
            var ang = -0.4 + t * Math.PI * 2.25;
            var radOrb = (0.30 * (1 - t * 0.62)) * (len / 0.85);
            var rx = Math.max(0.05, wZ * 0.62 * (1 - t * 0.64));
            var ry = Math.max(0.05, 0.20 * (1 - t * 0.60));
            stSp.push({
              pos: [cx - 0.06 + Math.cos(ang) * radOrb, baseY + 0.18 + Math.sin(ang) * radOrb, 0],
              rx: rx, ry: ry
            });
          }
          buildSweptTube(mesh, stSp, 8, function (segIdx) {
            return { color: segIdx % 2 === 0 ? shellMain : shellRim, zone: 'shell', bone: 'body' };
          }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });
        } else {
          // Smooth turtle dome, ribbed armadillo shell, or spiked ankylosaur carapace
          var domeH = shellType === 'dome_turtle' ? Math.max(0.26, wZ * 0.92) : Math.max(0.20, wZ * 0.72);
          var st = [
            { pos: [cx - halfL,         baseY - 0.02, 0], rx: wZ * 0.42, ry: domeH * 0.25 },
            { pos: [cx - halfL * 0.62,  baseY + domeH * 0.46, 0], rx: wZ * 0.92, ry: domeH * 0.62 },
            { pos: [cx - halfL * 0.15,  baseY + domeH * 0.72, 0], rx: wZ * 1.06, ry: domeH * 0.78 },
            { pos: [cx + halfL * 0.25,  baseY + domeH * 0.68, 0], rx: wZ * 1.02, ry: domeH * 0.74 },
            { pos: [cx + halfL * 0.68,  baseY + domeH * 0.40, 0], rx: wZ * 0.84, ry: domeH * 0.56 },
            { pos: [cx + halfL,         baseY - 0.02, 0], rx: wZ * 0.38, ry: domeH * 0.24 }
          ];
          buildSweptTube(mesh, st, 10, function (segIdx, sideIdx, ang) {
            var sinA = Math.sin(ang);
            if (sinA < -0.25) return { color: shellRim, zone: 'shell_rim', bone: 'body' };
            if (shellType === 'ridged_shell') {
              return { color: (segIdx % 2 === 0) ? shellMain : shellBand, zone: 'shell', bone: 'body' };
            }
            return { color: ((segIdx + sideIdx) % 2 === 0) ? shellMain : shadeHex(shellMain, 0.86), zone: 'shell', bone: 'body' };
          }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

          if (shellType === 'spiked_shell') {
            for (var s = -1; s <= 1; s += 2) {
              for (var k = 0; k < 4; k++) {
                var sx = cx - halfL * 0.55 + k * (len * 0.36);
                buildFacetedSpike(mesh, [sx, baseY + domeH * 0.88, s * (wZ * 0.48)], [0, 0.88, s * 0.48], 0.16, 0.05, 0.05, 5, shellRim, { bone: 'body', zone: 'shell_spike' });
              }
            }
            for (var c2 = 0; c2 < 3; c2++) {
              buildFacetedSpike(mesh, [cx - halfL * 0.38 + c2 * (len * 0.38), baseY + domeH * 1.04, 0], [0, 1, 0], 0.18, 0.055, 0.055, 5, shellRim, { bone: 'body', zone: 'shell_spike' });
            }
          }
        }
        return mesh;
      }
    });
  }

  function addLongTongueAttachment(b, pal, lengthMul) {
    var lMul = lengthMul || 1.0;
    b.addCustomMeshPart({
      instanceKey: 'tongue',
      partId: 'mod_long_tongue',
      label: 'Long Animated Reptile Tongue (In & Out in Attack/Eat/Drink)',
      category: 'head',
      parentKey: 'head',
      primaryColor: '#e84868',
      noGapFill: true,
      build: function (p, byKey) {
        var mesh = createMesh('mod_long_tongue');
        var hm = byKey && byKey.head && byKey.head.mesh;
        var tipX = 0.45, midY = 1.15, midZ = 0;
        if (hm && hm.vertices && hm.vertices.length) {
          var maxX = -1e9, minY = 1e9, sumY = 0, cnt = 0;
          for (var vi = 0; vi < hm.vertices.length; vi++) {
            if (hm.vertices[vi][0] > maxX) maxX = hm.vertices[vi][0];
            if (hm.vertices[vi][1] < minY) minY = hm.vertices[vi][1];
          }
          for (var vi2 = 0; vi2 < hm.vertices.length; vi2++) {
            if (hm.vertices[vi2][0] > maxX - 0.18) { sumY += hm.vertices[vi2][1]; cnt++; }
          }
          tipX = maxX - 0.12;
          midY = (cnt ? sumY / cnt : 1.15) - 0.05;
        }
        var len = 0.72 * lMul;
        var st = [
          { pos: [tipX,                 midY + 0.00,        midZ], rx: 0.034, ry: 0.022 },
          { pos: [tipX + len * 0.28,    midY - 0.02 * lMul, midZ], rx: 0.030, ry: 0.020 },
          { pos: [tipX + len * 0.58,    midY - 0.05 * lMul, midZ + 0.01], rx: 0.026, ry: 0.018 },
          { pos: [tipX + len * 0.85,    midY - 0.01 * lMul, midZ - 0.01], rx: 0.024, ry: 0.017 },
          { pos: [tipX + len,           midY + 0.05 * lMul, midZ], rx: 0.036, ry: 0.026 } // sticky chameleon pad!
        ];
        buildSweptTube(mesh, st, 6, function (segIdx) {
          return { color: segIdx >= 3 ? '#ff6b8b' : '#e03a5c', zone: 'tongue', bone: 'tongue' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'tongue' });
        mesh.sockets = { tongueRoot: { pos: [tipX, midY, midZ], dir: [1, 0, 0], radius: 0.03, color: '#e03a5c', bone: 'tongue' } };
        return mesh;
      }
    });
  }

  // NEW PRESET #1 (IMAGE 1): TEAL REEF-PROWLER (Sleek striped teal reptile-otter prowler with golden bars & toothy snout!)
  function buildReferenceReefProwler(customPalette) {
    var pal = Object.assign({
      primary:   '#1a6b73', // Deep oceanic teal-cyan
      secondary: '#cfc8ad', // Pale cream-sand belly & jaw
      chest:     '#cfc8ad',
      crown:     '#124c52',
      stripe:    '#c9a24b', // Iconic golden-ochre vertical dorsal stripes!
      brow:      '#14565c',
      horn:      '#f5f2e6', // Tiny ivory fangs
      hoof:      '#103d42',
      eye:       '#facc15'  // Bright golden eye
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Teal Reef-Prowler', pal);
    b.setMeta({ creatureMode: 'land', legMode: 'quadruped', sizeScale: 1.05, stage: 'stage_8', isReptile: true });
    b.setGapFillerOptions({ embedDepth: 0.016, subdivisions: 1, muscleBulge: 0.010 });

    b.addCustomMeshPart({
      instanceKey: 'torso', partId: 'preset_reefprowler_body', label: 'Teal Reef-Prowler Striped Body',
      category: 'body', primaryColor: pal.primary, noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_reefprowler_body');
        var y0 = 0.44;
        var st = [
          { pos: [-0.84, y0 - 0.02, 0], rx: 0.13, ry: 0.14 },
          { pos: [-0.56, y0 + 0.08, 0], rx: 0.23, ry: 0.24 }, // muscular hip haunch
          { pos: [-0.20, y0 + 0.02, 0], rx: 0.19, ry: 0.18 }, // lithe waist
          { pos: [ 0.22, y0 + 0.06, 0], rx: 0.24, ry: 0.24 }, // proud shoulder hump
          { pos: [ 0.56, y0 + 0.05, 0], rx: 0.17, ry: 0.17 },
          { pos: [ 0.78, y0 + 0.04, 0], rx: 0.12, ry: 0.12 }
        ];
        var rings = buildSweptTube(mesh, st, 10, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          if (sinA < -0.35) return { color: p.secondary, zone: 'belly', bone: 'body' };
          if (segIdx <= 3 && sinA > 0.05 && segIdx % 2 === 1) return { color: p.stripe, zone: 'stripe', bone: 'body' };
          return { color: p.primary, zone: 'primary', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });
        // Golden vertical dorsal stripe chevrons across back & flanks!
        var sxPts = [-0.62, -0.44, -0.26, -0.08, 0.10];
        for (var si = 0; si < sxPts.length; si++) {
          for (var s = -1; s <= 1; s += 2) {
            buildFacetedSpike(mesh, [sxPts[si], y0 + 0.16, s * 0.16], [0, 0.35, s * 0.94], 0.065, 0.024, 0.075, 4, p.stripe, { bone: 'body', zone: 'stripe' });
          }
        }
        mesh.seamRings.root = { indices: rings[2], center: computeRingCenter(mesh, rings[2]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          neck:      { pos: [0.72, y0 + 0.05, 0], dir: [1, 0.05, 0], radius: 0.12, color: p.primary, bone: 'neck' },
          head:      { pos: [0.76, y0 + 0.05, 0], dir: [1, 0, 0], radius: 0.12, color: p.primary, bone: 'head' },
          shoulderL: { pos: [0.36, y0 - 0.10, -0.18], dir: [0, -1, 0], radius: 0.09, color: p.primary, bone: 'leg_fl' },
          shoulderR: { pos: [0.36, y0 - 0.10,  0.18], dir: [0, -1, 0], radius: 0.09, color: p.primary, bone: 'leg_fr' },
          hipL:      { pos: [-0.52, y0 - 0.10, -0.18], dir: [0, -1, 0], radius: 0.10, color: p.primary, bone: 'leg_bl' },
          hipR:      { pos: [-0.52, y0 - 0.10,  0.18], dir: [0, -1, 0], radius: 0.10, color: p.primary, bone: 'leg_br' },
          armL:      { pos: [0.32, y0, -0.22], dir: [0, 0, -1], radius: 0.08, color: p.primary, bone: 'arm_l' },
          armR:      { pos: [0.32, y0,  0.22], dir: [0, 0,  1], radius: 0.08, color: p.primary, bone: 'arm_r' },
          tail:      { pos: [-0.82, y0 - 0.02, 0], dir: [-1, -0.05, 0], radius: 0.12, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    // Sleek pointed toothy snout head + alert white-rimmed ears + bright golden eyes!
    b.addCustomMeshPart({
      instanceKey: 'head', partId: 'preset_reefprowler_head', label: 'Teal Reef-Prowler Pointed Snout',
      category: 'head', parentKey: 'torso', primaryColor: pal.primary, seamFlare: 1.16, seamBone: 'head',
      build: function (p, byKey) {
        var mesh = createMesh('ref_reefprowler_head');
        var sock = byKey.torso.mesh.sockets.head.pos;
        var st = [
          { pos: [-0.06, 0.02, 0], rx: 0.12, ry: 0.11 },
          { pos: [ 0.12, 0.03, 0], rx: 0.10, ry: 0.09 },
          { pos: [ 0.34, 0.00, 0], rx: 0.065, ry: 0.055 },
          { pos: [ 0.56, -0.02, 0], rx: 0.034, ry: 0.030 }
        ];
        var rings = buildSweptTube(mesh, st, 8, function (segIdx, sideIdx, ang) {
          return { color: Math.sin(ang) < -0.25 ? p.secondary : p.primary, zone: 'head', bone: 'head' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'head' });
        for (var s = -1; s <= 1; s += 2) {
          // Small alert dark/white-lined ears
          buildFacetedSpike(mesh, [0.00, 0.10, s * 0.08], [-0.25, 0.92, s * 0.30], 0.11, 0.022, 0.045, 4, p.crown, { tipColor: '#f5f2e6', bone: 'head', zone: 'ear' });
          // Tiny ivory fang points peeking from snout!
          buildFacetedSpike(mesh, [0.42, -0.04, s * 0.036], [0.1, -0.98, 0], 0.045, 0.010, 0.010, 4, p.horn, { bone: 'head', zone: 'tooth' });
        }
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [-1, 0, 0], color: p.primary, bone: 'head' };
        mesh.sockets = {
          eyeL: { pos: [0.18, 0.045, -0.082], dir: [0.15, 0, -1], radius: 0.032, color: p.eye, bone: 'head' },
          eyeR: { pos: [0.18, 0.045,  0.082], dir: [0.15, 0,  1], radius: 0.032, color: p.eye, bone: 'head' }
        };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });
    b.addPart({
      instanceKey: 'eyes', partId: FEATURED_PARTS.ref_eye, parentKey: 'head', socket: 'eye', symmetry: 'bilateral',
      offset: [0, 0, 0.004], scale: [1.1, 1.1, 0.8], noGapFill: true, bone: 'head',
      opts: { browColor: pal.eye, irisColor: '#0e1318', radius: 0.032 }
    });

    // Low prowling crouched limbs planted firmly on y = 0
    var rpLegs = [
      { key: 'leg_fl', sock: 'shoulderL', bone: 'leg_fl', s: -1 },
      { key: 'leg_fr', sock: 'shoulderR', bone: 'leg_fr', s:  1 },
      { key: 'leg_bl', sock: 'hipL',      bone: 'leg_bl', s: -1 },
      { key: 'leg_br', sock: 'hipR',      bone: 'leg_br', s:  1 }
    ];
    for (var rli = 0; rli < rpLegs.length; rli++) {
      (function (lg) {
        b.addCustomMeshPart({
          instanceKey: lg.key, partId: 'preset_reefprowler_leg', label: 'Teal Reef-Prowler Crouched Leg',
          category: 'leg', parentKey: 'torso', primaryColor: pal.primary, noGapFill: true,
          build: function (p, byKey) {
            var mesh = createMesh('ref_rp_' + lg.key);
            var sock = byKey.torso.mesh.sockets[lg.sock].pos;
            var isF = lg.key.indexOf('_f') !== -1;
            var st = [
              { pos: [0, 0.06, -lg.s * 0.02], rx: 0.082, ry: 0.082 },
              { pos: [isF ? -0.06 : -0.10, -0.18, lg.s * 0.05], rx: 0.064, ry: 0.064 },
              { pos: [isF ? 0.08 : 0.04, -0.32, lg.s * 0.04], rx: 0.052, ry: 0.045 },
              { pos: [isF ? 0.16 : 0.10, -0.34, lg.s * 0.04], rx: 0.048, ry: 0.032 }
            ];
            buildSweptTube(mesh, st, 7, function (segIdx) {
              return { color: segIdx >= 2 ? p.hoof : p.primary, zone: 'leg', bone: lg.bone };
            }, { alignSideZ: true, capStart: true, capEnd: true, bone: lg.bone });
            transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
            return mesh;
          }
        });
      })(rpLegs[rli]);
    }

    // Long tapering sleek aquatic-reptile tail
    b.addCustomMeshPart({
      instanceKey: 'tail', partId: 'preset_reefprowler_tail', label: 'Teal Reef-Prowler Sleek Tail',
      category: 'tail', parentKey: 'torso', primaryColor: pal.primary, seamFlare: 1.15, seamBone: 'tail',
      build: function (p, byKey) {
        var mesh = createMesh('ref_rp_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        var st = [
          { pos: [ 0.06, 0.00, 0], rx: 0.125, ry: 0.130 },
          { pos: [-0.30, -0.04, 0], rx: 0.095, ry: 0.100 },
          { pos: [-0.72, -0.08, 0], rx: 0.062, ry: 0.065 },
          { pos: [-1.14, -0.10, 0], rx: 0.034, ry: 0.036 },
          { pos: [-1.46, -0.10, 0], rx: 0.015, ry: 0.016 }
        ];
        var rings = buildSweptTube(mesh, st, 7, function (segIdx) {
          return { color: segIdx === 1 ? p.stripe : p.primary, zone: 'tail', bone: 'tail' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'tail' });
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [1, 0, 0], color: p.primary, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });
    return b.build();
  }

  // NEW PRESET #2 (IMAGE 2): SAGE BIRCH-GRAZER (Tall olive-grey long-necked strider with bright yellow eyes & dark shins!)
  function buildReferenceBirchGrazer(customPalette) {
    var pal = Object.assign({
      primary:   '#5f6f5d', // Soft olive-sage coat
      secondary: '#8f9e92', // Pale grey-sage underside
      chest:     '#8f9e92',
      crown:     '#3a423b', // Dark slate head & neck crest
      stripe:    '#333b33', // Subtle charcoal dorsal smudge stripes
      brow:      '#2d332e',
      horn:      '#cbd5ce',
      hoof:      '#212726', // Dark charcoal lower shins & hooves
      eye:       '#facc15'  // Bright yellow eyes!
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Sage Birch-Grazer', pal);
    b.setMeta({ creatureMode: 'land', legMode: 'quadruped', sizeScale: 1.24, stage: 'stage_8' });
    b.setGapFillerOptions({ embedDepth: 0.016, subdivisions: 1, muscleBulge: 0.010 });

    b.addCustomMeshPart({
      instanceKey: 'torso', partId: 'preset_birchgrazer_body', label: 'Sage Birch-Grazer Rounded Body',
      category: 'body', primaryColor: pal.primary, noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_bg_body');
        var y0 = 1.06;
        var st = [
          { pos: [-0.68, y0 - 0.04, 0], rx: 0.16, ry: 0.18 },
          { pos: [-0.36, y0 + 0.08, 0], rx: 0.30, ry: 0.29 },
          { pos: [ 0.06, y0 + 0.10, 0], rx: 0.32, ry: 0.31 },
          { pos: [ 0.44, y0 + 0.06, 0], rx: 0.26, ry: 0.26 },
          { pos: [ 0.66, y0 + 0.06, 0], rx: 0.15, ry: 0.17 }
        ];
        var rings = buildSweptTube(mesh, st, 10, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          if (sinA < -0.35) return { color: p.secondary, zone: 'belly', bone: 'body' };
          if ((segIdx === 1 || segIdx === 3) && sinA > 0.25) return { color: p.stripe, zone: 'stripe', bone: 'body' };
          return { color: p.primary, zone: 'primary', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });
        mesh.seamRings.root = { indices: rings[2], center: computeRingCenter(mesh, rings[2]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          neck:      { pos: [0.58, y0 + 0.12, 0], dir: [0.15, 0.98, 0], radius: 0.14, color: p.primary, bone: 'neck' },
          head:      { pos: [0.68, y0 + 0.88, 0], dir: [1, 0, 0], radius: 0.10, color: p.crown, bone: 'head' },
          shoulderL: { pos: [0.36, y0 - 0.12, -0.20], dir: [0, -1, 0], radius: 0.11, color: p.secondary, bone: 'leg_fl' },
          shoulderR: { pos: [0.36, y0 - 0.12,  0.20], dir: [0, -1, 0], radius: 0.11, color: p.secondary, bone: 'leg_fr' },
          hipL:      { pos: [-0.38, y0 - 0.10, -0.22], dir: [0, -1, 0], radius: 0.12, color: p.secondary, bone: 'leg_bl' },
          hipR:      { pos: [-0.38, y0 - 0.10,  0.22], dir: [0, -1, 0], radius: 0.12, color: p.secondary, bone: 'leg_br' },
          tail:      { pos: [-0.66, y0 - 0.02, 0], dir: [-0.88, -0.46, 0], radius: 0.12, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    b.addCustomMeshPart({
      instanceKey: 'neck', partId: 'preset_birchgrazer_neck', label: 'Sage Birch-Grazer Vertical Neck',
      category: 'neck', parentKey: 'torso', primaryColor: pal.crown, seamFlare: 1.15, seamBone: 'neck',
      build: function (p, byKey) {
        var mesh = createMesh('ref_bg_neck');
        var sock = byKey.torso.mesh.sockets.neck.pos;
        var st = [
          { pos: [0.00, 0.00, 0], rx: 0.14, ry: 0.15 },
          { pos: [0.06, 0.26, 0], rx: 0.11, ry: 0.12 },
          { pos: [0.09, 0.56, 0], rx: 0.092, ry: 0.10 },
          { pos: [0.11, 0.80, 0], rx: 0.082, ry: 0.088 }
        ];
        var rings = buildSweptTube(mesh, st, 8, function (segIdx) {
          return { color: segIdx === 0 ? p.primary : p.crown, zone: 'neck', bone: 'neck' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'neck' });
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [0, -1, 0], color: p.primary, bone: 'neck' };
        mesh.sockets = { head: { pos: [0.11, 0.80, 0], dir: [0.4, 0.9, 0], radius: 0.085, color: p.crown, bone: 'head' } };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    b.addCustomMeshPart({
      instanceKey: 'head', partId: 'preset_birchgrazer_head', label: 'Sage Birch-Grazer Sleek Head',
      category: 'head', parentKey: 'neck', primaryColor: pal.crown, seamFlare: 1.12, seamBone: 'head',
      build: function (p, byKey) {
        var mesh = createMesh('ref_bg_head');
        var sock = byKey.neck.mesh.sockets.head.pos;
        var st = [
          { pos: [-0.04, -0.02, 0], rx: 0.082, ry: 0.090 },
          { pos: [ 0.06,  0.10, 0], rx: 0.080, ry: 0.085 },
          { pos: [ 0.18,  0.16, 0], rx: 0.055, ry: 0.060 },
          { pos: [ 0.28,  0.14, 0], rx: 0.036, ry: 0.038 }
        ];
        var rings = buildSweptTube(mesh, st, 8, function () { return { color: p.crown, zone: 'head', bone: 'head' }; }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'head' });
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [0, -1, 0], color: p.crown, bone: 'head' };
        mesh.sockets = {
          eyeL: { pos: [0.06, 0.10, -0.082], dir: [0, 0, -1], radius: 0.040, color: p.eye, bone: 'head' },
          eyeR: { pos: [0.06, 0.10,  0.082], dir: [0, 0,  1], radius: 0.040, color: p.eye, bone: 'head' }
        };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });
    b.addPart({
      instanceKey: 'eyes', partId: FEATURED_PARTS.ref_eye, parentKey: 'head', socket: 'eye', symmetry: 'bilateral',
      offset: [0, 0, 0.006], scale: [1.35, 1.35, 0.9], noGapFill: true, bone: 'head',
      opts: { browColor: pal.eye, irisColor: '#0e1318', radius: 0.040 }
    });

    // Slender legs with dark charcoal lower shins!
    var bgLegs = [
      { key: 'leg_fl', sock: 'shoulderL', bone: 'leg_fl', s: -1 },
      { key: 'leg_fr', sock: 'shoulderR', bone: 'leg_fr', s:  1 },
      { key: 'leg_bl', sock: 'hipL',      bone: 'leg_bl', s: -1 },
      { key: 'leg_br', sock: 'hipR',      bone: 'leg_br', s:  1 }
    ];
    for (var bgi = 0; bgi < bgLegs.length; bgi++) {
      (function (lg) {
        b.addCustomMeshPart({
          instanceKey: lg.key, partId: 'preset_birchgrazer_leg', label: 'Sage Birch-Grazer Dark-Shin Leg',
          category: 'leg', parentKey: 'torso', primaryColor: pal.secondary, noGapFill: true,
          build: function (p, byKey) {
            var mesh = createMesh('ref_bg_' + lg.key);
            var sock = byKey.torso.mesh.sockets[lg.sock].pos;
            var isF = lg.key.indexOf('_f') !== -1;
            var st = [
              { pos: [0, 0.06, -lg.s * 0.02], rx: 0.105, ry: 0.115 },
              { pos: [isF ? 0.04 : -0.04, -0.44, lg.s * 0.01], rx: 0.072, ry: 0.078 },
              { pos: [isF ? -0.02 : -0.10, -0.74, lg.s * 0.01], rx: 0.052, ry: 0.055 },
              { pos: [0.02, -0.96, lg.s * 0.01], rx: 0.048, ry: 0.048 }
            ];
            buildSweptTube(mesh, st, 7, function (segIdx) {
              return { color: segIdx >= 1 ? p.hoof : p.secondary, zone: segIdx >= 1 ? 'hoof' : 'leg', bone: lg.bone };
            }, { alignSideZ: true, capStart: true, capEnd: true, bone: lg.bone });
            transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
            return mesh;
          }
        });
      })(bgLegs[bgi]);
    }

    b.addCustomMeshPart({
      instanceKey: 'tail', partId: 'preset_birchgrazer_tail', label: 'Sage Birch-Grazer Tapering Tail',
      category: 'tail', parentKey: 'torso', primaryColor: pal.primary, seamFlare: 1.14, seamBone: 'tail',
      build: function (p, byKey) {
        var mesh = createMesh('ref_bg_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        var st = [
          { pos: [ 0.04, 0.02, 0], rx: 0.12, ry: 0.12 },
          { pos: [-0.28, -0.12, 0], rx: 0.08, ry: 0.08 },
          { pos: [-0.62, -0.28, 0], rx: 0.045, ry: 0.045 },
          { pos: [-0.92, -0.40, 0], rx: 0.020, ry: 0.020 }
        ];
        var rings = buildSweptTube(mesh, st, 7, function () { return { color: p.primary, zone: 'tail', bone: 'tail' }; }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'tail' });
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [1, 0, 0], color: p.primary, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });
    return b.build();
  }

  // NEW PRESET #3 (IMAGES 1-3 CUTE & FAITHFUL REMAKE — ADORABLE FLAME LIZARD REPTILE WITH ANIMATED LONG TONGUE!)
  function buildReferenceFlameReptile(customPalette) {
    var pal = Object.assign({
      primary:   '#5c3721', // Warm rich chocolate-brown gecko/frog skin
      secondary: '#7a4c30', // Soft warm caramel-umber underside
      chest:     '#7a4c30',
      crown:     '#ff8f14', // Plump sunny golden-orange flame ruff & back mane!
      stripe:    '#29150b', // Cute espresso leopard spots & curved forehead stripes!
      brow:      '#ff8e1a', // Warm bright orange smiling open mouth interior!
      horn:      '#ffe047', // Bright sunny-yellow flame tips!
      hoof:      '#f59e0b', // Cute bright golden-orange 3-toed webbed gecko paddle feet!
      eye:       '#ffe838'  // Huge adorable octagonal bright-yellow googly frog eyes!
    }, unwrapRefPaletteArg(customPalette));

    var b = new SporeCreatureBuilder('Flame-Mane Reptile', pal);
    b.setMeta({ creatureMode: 'land', legMode: 'quadruped', sizeScale: 1.48, stage: 'stage_8', isReptile: true, isGiantReptile: true, hasLongTongue: true });
    b.setGapFillerOptions({ embedDepth: 0.014, subdivisions: 1, muscleBulge: 0.008 });

    // 1. Compact, sleek, slightly arched spotted gecko torso + fluffy golden-orange back saddle mane!
    b.addCustomMeshPart({
      instanceKey: 'torso', partId: 'preset_flamereptile_body', label: 'Flame Lizard Spotted Gecko Torso & Fluffy Mane',
      category: 'body', primaryColor: pal.primary, noGapFill: true,
      build: function (p) {
        var mesh = createMesh('ref_fr_body');
        var y0 = 0.94;
        var st = [
          { pos: [-0.66, y0 - 0.01, 0], rx: 0.15, ry: 0.14 },
          { pos: [-0.36, y0 + 0.06, 0], rx: 0.24, ry: 0.22 },
          { pos: [ 0.02, y0 + 0.08, 0], rx: 0.26, ry: 0.23 },
          { pos: [ 0.36, y0 + 0.05, 0], rx: 0.24, ry: 0.21 },
          { pos: [ 0.58, y0 + 0.03, 0], rx: 0.19, ry: 0.18 }
        ];
        var rings = buildSweptTube(mesh, st, 10, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          if (sinA < -0.45) return { color: p.secondary, zone: 'belly', bone: 'body' };
          return { color: p.primary, zone: 'primary', bone: 'body' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'body' });

        // Cute rounded dark espresso leopard/gecko spots nestled flush on the flanks (Image 3!)
        var spots = [[-0.48, 0.04, 0.045], [-0.28, 0.08, 0.055], [-0.08, 0.02, 0.052], [0.14, 0.06, 0.050], [0.34, 0.01, 0.044], [-0.20, -0.05, 0.042], [0.16, -0.05, 0.044]];
        for (var s = -1; s <= 1; s += 2) {
          for (var si = 0; si < spots.length; si++) {
            var sp = spots[si];
            buildFacetedEllipsoid(mesh, [sp[0], y0 + sp[1], s * 0.225], sp[2], sp[2] * 0.85, 0.022, 2, 6, p.stripe, { bone: 'body', zone: 'spot' });
          }
          // Cluster 2: Lush fluffy golden-orange back saddle flame mane (with natural collar break before head ruff!)
          for (var mi = 0; mi < 6; mi++) {
            var mx = -0.24 + mi * 0.115;
            var tuftH = 0.28 + Math.sin((mi / 5) * Math.PI) * 0.12;
            buildFacetedSpike(
              mesh,
              [mx, y0 + 0.21, s * (0.07 + (mi % 2) * 0.04)],
              [-0.74, 0.62, s * 0.28],
              tuftH, 0.052, 0.088, 5, (mi % 2 === 0) ? p.crown : '#ff7b0a',
              { tipColor: p.horn || '#ffe047', bone: 'body', zone: 'mane' }
            );
          }
        }
        // Center dorsal fluffy flame ridge along the back saddle
        for (var mc = 0; mc < 5; mc++) {
          var cmx = -0.20 + mc * 0.125;
          var cLen = 0.30 + Math.sin((mc / 4) * Math.PI) * 0.14;
          buildFacetedSpike(mesh, [cmx, y0 + 0.24, 0], [-0.68, 0.72, 0], cLen, 0.055, 0.092, 5, p.crown, { tipColor: p.horn || '#ffe047', bone: 'body', zone: 'mane' });
        }

        mesh.seamRings.root = { indices: rings[2], center: computeRingCenter(mesh, rings[2]), normal: [0, 1, 0], color: p.primary, bone: 'body' };
        mesh.sockets = {
          neck:      { pos: [0.56, y0 + 0.03, 0], dir: [1, 0, 0], radius: 0.17, color: p.primary, bone: 'head' },
          head:      { pos: [0.58, y0 + 0.03, 0], dir: [1, 0, 0], radius: 0.19, color: p.primary, bone: 'head' },
          shoulderL: { pos: [0.28, y0 - 0.05, -0.22], dir: [0, -1, 0], radius: 0.09, color: p.primary, bone: 'leg_fl' },
          shoulderR: { pos: [0.28, y0 - 0.05,  0.22], dir: [0, -1, 0], radius: 0.09, color: p.primary, bone: 'leg_fr' },
          hipL:      { pos: [-0.36, y0 - 0.05, -0.20], dir: [0, -1, 0], radius: 0.09, color: p.primary, bone: 'leg_bl' },
          hipR:      { pos: [-0.36, y0 - 0.05,  0.20], dir: [0, -1, 0], radius: 0.09, color: p.primary, bone: 'leg_br' },
          tail:      { pos: [-0.64, y0 - 0.01, 0], dir: [-1, 0, 0], radius: 0.14, color: p.primary, bone: 'tail' }
        };
        return mesh;
      }
    });

    // 2. CUTE CHUBBY ROUNDED FROG-GECKO HEAD (Images 1, 2 & 3!)
    //    - Plump wide rounded snout, 5 dark forehead stripes, cute dark nostril dots
    //    - HUGE ADORABLE OCTAGONAL YELLOW EYES (rounded domes, NOT pointy spikes!) with orange iris, black pupil & white sparkle!
    //    - Wide happy smiling orange mouth lined with tiny cute soft cream teeth + lush sunburst flame collar ruff!
    b.addCustomMeshPart({
      instanceKey: 'head', partId: 'preset_flamereptile_head', label: 'Flame Lizard Cute Frog-Gecko Head',
      category: 'head', parentKey: 'torso', primaryColor: pal.primary, seamFlare: 1.10, seamBone: 'head',
      build: function (p, byKey) {
        var mesh = createMesh('ref_fr_head');
        var sock = byKey.torso.mesh.sockets.head.pos;

        // Plump, chubby, wide rounded frog-gecko upper head dome (wider & shorter = WAY cuter!)
        var stUp = [
          { pos: [-0.04,  0.04, 0], rx: 0.30, ry: 0.19 },
          { pos: [ 0.16,  0.08, 0], rx: 0.34, ry: 0.18 },
          { pos: [ 0.38,  0.06, 0], rx: 0.28, ry: 0.13 },
          { pos: [ 0.52,  0.02, 0], rx: 0.18, ry: 0.075 }
        ];
        var rings = buildSweptTube(mesh, stUp, 12, function (segIdx, sideIdx, ang) {
          var sinA = Math.sin(ang);
          // Cute parallel dark forehead tiger-stripes curving across top of snout (Images 1 & 2!)
          if (sinA > 0.32 && (sideIdx === 2 || sideIdx === 3 || sideIdx === 4) && segIdx >= 1) {
            return { color: (sideIdx % 2 === 0) ? p.stripe : p.primary, zone: 'forehead_stripe', bone: 'head' };
          }
          return { color: p.primary, zone: 'head', bone: 'head' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'head' });

        // Extra crisp dark curved brow stripes on top of the chubby snout (Matches Image 1 & 2!)
        for (var fsi = -2; fsi <= 2; fsi++) {
          var fsz = fsi * 0.058;
          buildSweptTube(mesh, [
            { pos: [0.06, 0.23 - Math.abs(fsi) * 0.015, fsz], rx: 0.014, ry: 0.008 },
            { pos: [0.24, 0.24 - Math.abs(fsi) * 0.018, fsz * 1.05], rx: 0.014, ry: 0.008 },
            { pos: [0.42, 0.17 - Math.abs(fsi) * 0.014, fsz * 0.85], rx: 0.011, ry: 0.007 }
          ], 4, p.stripe, { capStart: true, capEnd: true, bone: 'head' });
        }

        // Cute wide happy smiling lower jaw showing warm bright tangerine-orange inner mouth!
        var stLow = [
          { pos: [0.00, -0.05, 0], rx: 0.28, ry: 0.095 },
          { pos: [0.20, -0.15, 0], rx: 0.27, ry: 0.072 },
          { pos: [0.40, -0.17, 0], rx: 0.21, ry: 0.056 },
          { pos: [0.50, -0.13, 0], rx: 0.13, ry: 0.042 }
        ];
        buildSweptTube(mesh, stLow, 10, function (segIdx, sideIdx, ang) {
          return { color: Math.sin(ang) > -0.15 ? p.brow : p.primary, zone: 'jaw', bone: 'head' };
        }, { alignSideZ: true, capStart: true, capEnd: true, bone: 'head' });

        // Soft glowing warm-orange tongue cushion resting inside the cute open smile
        buildFacetedEllipsoid(mesh, [0.25, -0.10, 0], 0.18, 0.045, 0.16, 2, 7, '#ff7b14', { bone: 'head', zone: 'mouth_inside' });

        for (var s = -1; s <= 1; s += 2) {
          // Cute tiny dark nostril dot on the round nose tip
          buildFacetedEllipsoid(mesh, [0.49, 0.06, s * 0.075], 0.018, 0.016, 0.016, 2, 5, p.stripe, { bone: 'head', zone: 'nostril' });

          // Cluster 1: Lush fluffy golden-orange sunburst head-collar ruff framing the cheeks & neck (Images 1 & 3!)
          for (var ri = 0; ri < 7; ri++) {
            var rAng = -0.58 + ri * 0.36;
            var rLen = (ri >= 2 && ri <= 5) ? 0.38 : 0.30;
            buildFacetedSpike(
              mesh,
              [-0.03, 0.05 + Math.sin(rAng) * 0.15, s * (0.16 + Math.cos(rAng) * 0.11)],
              [-0.56, Math.sin(rAng) * 0.72 + 0.24, s * 0.56],
              rLen, 0.048, 0.082, 5, (ri % 2 === 0) ? p.crown : '#ff7b0a',
              { tipColor: p.horn || '#ffe047', bone: 'head', zone: 'mane' }
            );
          }

          // Cute tiny rounded cream-white button teeth along the happy smiling rim!
          for (var ti = 0; ti < 5; ti++) {
            var tx = 0.14 + ti * 0.078;
            var tz = s * (0.23 - ti * 0.025);
            buildFacetedEllipsoid(mesh, [tx, -0.12 - ti * 0.006, tz], 0.016, 0.024, 0.015, 2, 5, '#fffbeb', { bone: 'head', zone: 'tooth' });
            buildFacetedEllipsoid(mesh, [tx + 0.02, -0.01, tz], 0.014, 0.020, 0.014, 2, 5, '#fffbeb', { bone: 'head', zone: 'tooth' });
          }

          // HUGE ADORABLE OCTAGONAL BRIGHT-YELLOW GOOGLY FROG/GECKO EYES (Rounded plump domes — NO spiky cones!)
          var ex = 0.22, ey = 0.145, ez = s * 0.275;
          // 1. Plump bright-yellow octagonal eye dome sitting proudly on the brow/cheek
          buildFacetedEllipsoid(mesh, [ex, ey, ez], 0.132, 0.138, 0.085, 3, 8, p.eye, { bone: 'head', zone: 'eye_yellow' });
          // 2. Crisp dark-chocolate iris outline ring (makes the googly eyes pop like Image 1 & 3!)
          buildFacetedEllipsoid(mesh, [ex + 0.015, ey + 0.005, ez + s * 0.052], 0.078, 0.082, 0.036, 2, 8, '#3b1c0a', { bone: 'head', zone: 'eye_ring' });
          // 3. Warm glowing orange iris disc
          buildFacetedEllipsoid(mesh, [ex + 0.020, ey + 0.006, ez + s * 0.068], 0.064, 0.068, 0.026, 2, 8, '#ff7a14', { bone: 'head', zone: 'eye_iris' });
          // 4. Cute big round glossy black pupil
          buildFacetedEllipsoid(mesh, [ex + 0.024, ey + 0.008, ez + s * 0.082], 0.036, 0.038, 0.018, 2, 8, '#0b0e13', { bone: 'head', zone: 'eye_pupil' });
          // 5. Adorable white sparkle glint dot (instant cuteness!)
          buildFacetedEllipsoid(mesh, [ex + 0.044, ey + 0.028, ez + s * 0.094], 0.014, 0.014, 0.010, 2, 6, '#ffffff', { bone: 'head', zone: 'eye_glint' });
        }

        // Top crown fluffy flame tuft right behind forehead
        for (var cf = -1; cf <= 1; cf++) {
          buildFacetedSpike(mesh, [-0.02, 0.22, cf * 0.08], [-0.52, 0.85, cf * 0.22], 0.36, 0.048, 0.082, 5, p.crown, { tipColor: p.horn || '#ffe047', bone: 'head', zone: 'mane' });
        }

        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [-1, 0, 0], color: p.primary, bone: 'head' };
        mesh.sockets = {
          eyeL: { pos: [0.22, 0.145, -0.275], dir: [0.15, 0.1, -1], radius: 0.09, color: p.eye, bone: 'head' },
          eyeR: { pos: [0.22, 0.145,  0.275], dir: [0.15, 0.1,  1], radius: 0.09, color: p.eye, bone: 'head' },
          crownTop: { pos: [0.10, 0.22, 0], dir: [0, 1, 0], radius: 0.06, color: p.primary, bone: 'head' }
        };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    // 3. Long Animated Pink-Red Reptile Tongue (shoots OUT & IN during Attack, Eat, and Drink — tucked cleanly inside mouth otherwise!)
    addLongTongueAttachment(b, pal, 1.55);

    // 4. Quirky Cute Bent Frog-Gecko Legs (Images 2 & 3!) — chocolate-brown upper & flared lower shins with cute golden-orange 3-toed webbed paddle feet + rounded toe pads!
    var frLegs = [
      { key: 'leg_fl', sock: 'shoulderL', bone: 'leg_fl', s: -1 },
      { key: 'leg_fr', sock: 'shoulderR', bone: 'leg_fr', s:  1 },
      { key: 'leg_bl', sock: 'hipL',      bone: 'leg_bl', s: -1 },
      { key: 'leg_br', sock: 'hipR',      bone: 'leg_br', s:  1 }
    ];
    for (var fli = 0; fli < frLegs.length; fli++) {
      (function (lg) {
        b.addCustomMeshPart({
          instanceKey: lg.key, partId: 'preset_flamereptile_leg', label: 'Flame Lizard Cute Bent Gecko Leg',
          category: 'leg', parentKey: 'torso', primaryColor: pal.primary, noGapFill: true,
          build: function (p, byKey) {
            var mesh = createMesh('ref_fr_' + lg.key);
            var sock = byKey.torso.mesh.sockets[lg.sock].pos;
            var isF = lg.key.indexOf('_f') !== -1;
            // Iconic Image 2 & 3 silhouette: thigh juts OUTWARD & forward/back to a crisp cute 90° gecko knee, then shin flares gently wider toward the ankle!
            var kneeX = isF ? 0.16 : -0.22;
            var kneeY = isF ? -0.02 : 0.03;
            var kneeZ = lg.s * 0.24;
            var ankleX = kneeX + (isF ? 0.04 : 0.06);
            var ankleZ = kneeZ * 0.96;
            var st = [
              { pos: [0.00, 0.03, -lg.s * 0.02], rx: 0.074, ry: 0.074 },
              { pos: [kneeX, kneeY, kneeZ], rx: 0.066, ry: 0.066 },            // crisp frog/gecko knee!
              { pos: [lerp(kneeX, ankleX, 0.55), -0.48, ankleZ], rx: 0.068, ry: 0.068 },
              { pos: [ankleX, -0.82, ankleZ], rx: 0.088, ry: 0.088 },         // cute chunky flared lower calf (Images 2 & 3!)
              { pos: [ankleX, -0.88, ankleZ], rx: 0.062, ry: 0.036 }
            ];
            buildSweptTube(mesh, st, 7, function (segIdx) {
              return { color: segIdx === 3 ? shadeHex(p.primary, 0.88) : p.primary, zone: 'leg', bone: lg.bone };
            }, { alignSideZ: true, capStart: true, capEnd: true, bone: lg.bone });
            // Cute dark spot on outer knee & shin (Image 3!)
            buildFacetedEllipsoid(mesh, [kneeX, kneeY, kneeZ + lg.s * 0.055], 0.036, 0.034, 0.020, 2, 5, p.stripe, { bone: lg.bone, zone: 'spot' });
            buildFacetedEllipsoid(mesh, [ankleX, -0.56, ankleZ + lg.s * 0.068], 0.038, 0.042, 0.020, 2, 5, p.stripe, { bone: lg.bone, zone: 'spot' });

            // Bright golden-orange flat 3-toed webbed gecko paddle foot with cute rounded suction toe pads!
            var footY = -0.87;
            buildFacetedEllipsoid(mesh, [ankleX + 0.04, footY, ankleZ], 0.085, 0.028, 0.078, 2, 6, p.hoof, { bone: lg.bone, zone: 'hoof' });
            var tAngs = [-0.66, 0.0, 0.66];
            for (var ti = 0; ti < 3; ti++) {
              var ta = tAngs[ti] + lg.s * 0.14;
              var tLen = (ti === 1) ? 0.24 : 0.20;
              var dx = Math.cos(ta), dz = Math.sin(ta);
              buildSweptTube(mesh, [
                { pos: [ankleX + 0.03, footY, ankleZ], rx: 0.030, ry: 0.022 },
                { pos: [ankleX + 0.03 + dx * tLen, footY - 0.005, ankleZ + dz * tLen], rx: 0.024, ry: 0.018 }
              ], 5, p.hoof, { capStart: true, capEnd: true, bone: lg.bone });
              // Cute rounded bulbous gecko toe pad!
              buildFacetedEllipsoid(mesh, [ankleX + 0.03 + dx * (tLen + 0.025), footY - 0.005, ankleZ + dz * (tLen + 0.025)], 0.042, 0.024, 0.042, 2, 6, '#ffb020', { bone: lg.bone, zone: 'hoof' });
            }
            transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
            return mesh;
          }
        });
      })(frLegs[fli]);
    }

    // 5. Compact spotted gecko tail ending in a cute bushy golden-orange flame pom-pom fan (Image 3!)
    b.addCustomMeshPart({
      instanceKey: 'tail', partId: 'preset_flamereptile_tail', label: 'Flame Lizard Cute Plume Tail',
      category: 'tail', parentKey: 'torso', primaryColor: pal.primary, seamFlare: 1.12, seamBone: 'tail',
      build: function (p, byKey) {
        var mesh = createMesh('ref_fr_tail');
        var sock = byKey.torso.mesh.sockets.tail.pos;
        var st = [
          { pos: [ 0.04, 0.00, 0], rx: 0.140, ry: 0.135 },
          { pos: [-0.28, 0.02, 0], rx: 0.102, ry: 0.098 },
          { pos: [-0.58, 0.04, 0], rx: 0.064, ry: 0.062 },
          { pos: [-0.84, 0.05, 0], rx: 0.038, ry: 0.038 }
        ];
        var rings = buildSweptTube(mesh, st, 8, function () {
          return { color: p.primary, zone: 'tail', bone: 'tail' };
        }, { alignSideZ: true, capStart: false, capEnd: true, bone: 'tail' });
        // Cute dark leopard spots along the tail
        for (var ts = -1; ts <= 1; ts += 2) {
          buildFacetedEllipsoid(mesh, [-0.24, 0.03, ts * 0.095], 0.042, 0.038, 0.018, 2, 5, p.stripe, { bone: 'tail', zone: 'spot' });
          buildFacetedEllipsoid(mesh, [-0.52, 0.04, ts * 0.062], 0.034, 0.030, 0.015, 2, 5, p.stripe, { bone: 'tail', zone: 'spot' });
        }
        // Small mini flame cuff right before tip (Image 3!)
        for (var mf = 0; mf < 4; mf++) {
          var ma = (mf / 4) * Math.PI * 2 + 0.4;
          buildFacetedSpike(mesh, [-0.78, 0.05, 0], [-0.55, Math.sin(ma) * 0.72, Math.cos(ma) * 0.72], 0.18, 0.026, 0.042, 4, p.crown, { tipColor: p.horn || '#ffe047', bone: 'tail', zone: 'tail_plume' });
        }
        // Bushy starburst golden-orange flame tail fan!
        var fDirs = [[-0.92, 0.38, 0], [-0.95, 0.12, -0.44], [-0.95, 0.12, 0.44], [-0.90, -0.30, -0.28], [-0.90, -0.30, 0.28], [-0.98, 0.02, 0]];
        for (var fi = 0; fi < fDirs.length; fi++) {
          buildFacetedSpike(mesh, [-0.84, 0.05, 0], fDirs[fi], 0.36, 0.034, 0.064, 5, fi % 2 === 0 ? p.crown : '#ff7b0a', { tipColor: p.horn || '#ffe047', bone: 'tail', zone: 'tail_plume' });
        }
        mesh.seamRings.root = { indices: rings[0], center: computeRingCenter(mesh, rings[0]), normal: [1, 0, 0], color: p.primary, bone: 'tail' };
        transformMesh(mesh, sock, [0, 0, 0], [1, 1, 1], false);
        return mesh;
      }
    });

    return b.build();
  }
  // === END NEW MODULAR PARTS & 3 IMAGE-INSPIRED PRESETS ===

  // ==========================================================================
  // 9. MODULAR GENISLE GENERATOR, STRICT STAGE LOCKS, PROBABILITIES & 8 STAGES
  // ==========================================================================
  var EVOLUTION_STAGES = [
    { key: 'cell',       label: 'Cell Stage · Single Cell Only',                  allowedModes: ['cell'],                   desc: 'Only translucent single cells exist (no fish, insects, or land Genisles yet).' },
    { key: 'pre_animal', label: 'Pre-Animal Stage · Translucent Blobs Only',      allowedModes: ['pre_animal'],             desc: 'Only soft translucent pre-animal blobs exist.' },
    { key: 'stage_1',    label: 'Stage 1 · Basic Fish',                           allowedModes: ['fish'],                   desc: 'First basic fish evolve (no land animals until Stage 5).' },
    { key: 'stage_2',    label: 'Stage 2 · More Advanced Fish',                   allowedModes: ['fish'],                   desc: 'Streamlined fish with pelvic & anal fins (no land animals yet).' },
    { key: 'stage_3',    label: 'Stage 3 · Armored & Crested Fish',               allowedModes: ['fish'],                   desc: 'Tall sail-crested & deep-reef fish (no land animals yet).' },
    { key: 'stage_4',    label: 'Stage 4 · Even More Advanced Fish',              allowedModes: ['fish'],                   desc: 'Apex predatory & armored placoderm fish (no land animals yet).' },
    { key: 'stage_5',    label: 'Stage 5 · Advanced Fish / Land Pioneers',        allowedModes: ['fish', 'land'],           desc: 'Advanced fish & first lobe-finned pioneers moving onto land!' },
    { key: 'stage_6',    label: 'Stage 6 · Fish / Insects / Basic Amphibians',    allowedModes: ['fish', 'insect', 'land'], desc: 'Advanced fish, early 6-legged insects & basic land amphibians.' },
    { key: 'stage_7',    label: 'Stage 7 · Fish / Better Insects / Land Animals', allowedModes: ['fish', 'insect', 'land'], desc: 'Advanced fish, better insects & full land Genisles.' },
    { key: 'stage_8',    label: 'Stage 8 · Slightly More Advanced Fish & Apex Era',allowedModes: ['fish', 'insect', 'land'],desc: 'Peak sleek ocean fish, apex insects & giant land Genisles!' }
  ];

  function getStageInfo(stageKey) {
    for (var i = 0; i < EVOLUTION_STAGES.length; i++) {
      if (EVOLUTION_STAGES[i].key === stageKey) return EVOLUTION_STAGES[i];
    }
    return EVOLUTION_STAGES[EVOLUTION_STAGES.length - 1];
  }

  function isModeAllowedInStage(stageKey, mode) {
    var info = getStageInfo(stageKey);
    return info.allowedModes.indexOf(mode) !== -1;
  }

  function isBodyValidForMode(partId, mode) {
    var d = PartCatalog.getPartById(partId);
    if (!d || d.category !== 'body') return false;
    if (d.isCustom || d.isPresetPart) return true;
    var a = d.params.archetype;
    if (mode === 'cell') return !!(a.isCell && !a.isColony);
    if (mode === 'pre_animal') return !!(a.isCell && a.isColony);
    if (mode === 'fish') return !!a.isFish;
    if (mode === 'insect') return (a.key === 'insectoid_thorax' || a.key === 'arachnid_bulge');
    return (!a.isFish && !a.isCell);
  }

  function isNaturalWildHornAllowed(a) {
    // Nose horns (nasal_needle_twin, rhino_blade, tusks_forward) are NOT naturally found on wild animals
    // — ONLY presets (like Spire-Strider) and custom Workshop animals may have nose horns!
    return !a.dorsal && a.key !== 'nasal_needle_twin' && a.key !== 'rhino_blade' && a.key !== 'tusks_forward';
  }

  function pickRandomPartId(cat, rng, archetypeFilter) {
    var meta = CATEGORY_META[cat];
    if (!archetypeFilter) {
      var idx = Math.floor(rng() * meta.count);
      return cat + '_' + pad4(idx + 1);
    }
    var arr = CATALOG_SPEC[cat].axes.archetype;
    var validArch = [];
    for (var i = 0; i < arr.length; i++) {
      if (archetypeFilter(arr[i])) validArch.push(arr[i].key);
    }
    if (!validArch.length) return pickRandomPartId(cat, rng);
    var pickKey = validArch[Math.floor(rng() * validArch.length)];
    var keyMap = { archetype: pickKey };
    for (var a = 1; a < meta.axisNames.length; a++) {
      var aName = meta.axisNames[a];
      var aArr = CATALOG_SPEC[cat].axes[aName];
      keyMap[aName] = aArr[Math.floor(rng() * aArr.length)].key;
    }
    return encodePartFromKeys(cat, keyMap);
  }

  /**
   * Builds a modular Genisle (Spore creature) with strict mode filtering & evolution odds:
   *  - 30% of Genisles have horns
   *  - 80% of land Genisles have ears
   *  - 5% of Genisles evolve to be GIANT (1.85x scale!)
   *  - Fish mode STRICTLY uses finished fish bodies + always keeps a caudal tail (never a cell or land torso!)
   *  - Cell mode ONLY builds translucent single cells; Pre-Animal ONLY builds translucent soft blobs!
   *  - Insect arms stick prominently FORWARD ahead of the thorax!
   */
  function generateSporeCreature(seed, options) {
    var o = options || {};
    var rng = seededRandom(seed || Math.floor(Math.random() * 1e9));
    var mode = o.mode || 'land';
    var pal = o.palette || generateRandomPalette(rng, mode);

    // Wild Evolution Trait Odds (strictly preserving existing parts & part styles!):
    // - 18% Reptiles + 10% Giant Reptiles (inspired by Flame-Mane Reptile & Teal Reef-Prowler!)
    // - 30% Huge (or Giant Reptile)
    // - ONLY 30% of species have Long Tongues
    // - 18% have 6 Legs ('hexapod6')
    // - Shell Parts on wild reptiles (~24%) & land animals (~10%), or explicit Workshop shellType!
    var isRealAnimal = (mode !== 'cell' && mode !== 'pre_animal');
    var isGiantReptile = (o.isGiantReptile !== undefined) ? !!o.isGiantReptile : (mode === 'land' && !o.isCustomCreature && rng() < 0.10);
    var isReptile = (o.isReptile !== undefined) ? !!o.isReptile : (isGiantReptile || (mode === 'land' && !o.isCustomCreature && rng() < 0.18));
    var isHuge = (o.isHuge !== undefined) ? !!o.isHuge : (isGiantReptile || (isRealAnimal && !o.isCustomCreature && rng() < 0.30));
    var isGiant = (o.isGiant !== undefined) ? !!o.isGiant : (isGiantReptile || (isRealAnimal && !o.isCustomCreature && rng() < 0.05));
    var hasLongTongue = (o.longTongue !== undefined) ? !!o.longTongue : (isRealAnimal && mode !== 'fish' && !o.isCustomCreature && rng() < 0.30);
    var shellType = (o.shellType !== undefined) ? o.shellType : (
      (mode === 'land' && !o.isCustomCreature && rng() < (isReptile ? 0.30 : 0.16))
        ? ['dome_turtle', 'ridged_shell', 'spiked_shell', 'spiral_shell'][Math.floor(rng() * 4)]
        : 'none'
    );
    var baseScale = o.sizeScale !== undefined ? o.sizeScale : (mode === 'insect' ? 0.78 : (mode === 'cell' || mode === 'pre_animal' ? 0.85 : 1.0));
    var sizeScale = isGiant ? (baseScale * 1.85) : (isHuge ? (baseScale * 1.42) : baseScale);

    // Give wild Reptiles naturalistic reptilian hues inspired by Teal Reef-Prowler & Flame-Mane Reptile!
    if (isReptile && !o.palette) {
      var repPals = [
        { primary: '#1b6b72', secondary: '#cfc8ad', chest: '#cfc8ad', crown: '#134e54', stripe: '#c9a24b', brow: '#16585e', horn: '#ede4ca', hoof: '#103c40', eye: '#facc15' },
        { primary: '#4d3328', secondary: '#785442', chest: '#785442', crown: '#e67e22', stripe: '#24140f', brow: '#3a241b', horn: '#f59e0b', hoof: '#d97706', eye: '#fde047' },
        { primary: '#4b633c', secondary: '#b8b88a', chest: '#b8b88a', crown: '#314226', stripe: '#22301a', brow: '#2e3d24', horn: '#d6cfa8', hoof: '#1c2616', eye: '#eab308' },
        { primary: '#6e5c3e', secondary: '#cfc39e', chest: '#cfc39e', crown: '#8f4f24', stripe: '#382a1a', brow: '#4d3b26', horn: '#e5dac0', hoof: '#281f14', eye: '#f59e0b' }
      ];
      pal = Object.assign({}, repPals[Math.floor(rng() * repPals.length)]);
    }

    var defaultLabel = (isGiantReptile ? 'GIANT Reptile ' : (isGiant ? 'GIANT ' : (isHuge ? 'Huge ' : ''))) +
      (mode === 'cell' ? 'Cell Genisle'
      : mode === 'pre_animal' ? 'Pre-Animal Blob'
      : mode === 'fish' ? 'Fish Genisle'
      : mode === 'insect' ? 'Insect Genisle'
      : (isReptile ? 'Reptile Genisle' : 'Land Genisle')) + ' #' + ((seed || 1) % 10000);
    var name = o.name ? (isGiant && o.name.indexOf('GIANT') === -1 ? ('GIANT ' + o.name) : o.name) : defaultLabel;

    // --- CELL STAGE (Translucent single cell with glowing nucleus & optional flagellum) ---
    if (mode === 'cell') {
      var cellBodyId = encodePartFromKeys('body', {
        archetype: 'cell_single', posture: 'level_stride', crossSection: 'rounded_barrel', finish: 'smooth_coat'
      });
      var bc = new SporeCreatureBuilder(name, pal);
      bc.setMeta({ creatureMode: 'cell', legMode: 'none', sizeScale: sizeScale, stage: o.stage || 'cell' });
      bc.addPart({ instanceKey: 'torso', partId: cellBodyId, noGapFill: true, opts: { color: pal.primary, secondaryColor: pal.secondary, crownColor: pal.crown } });
      if (o.tailId !== null && (o.tailId || rng() < 0.65)) {
        var flagId = encodePartFromKeys('tail', { archetype: 'sauropod_whip', posture: 'sweeping_s', coating: 'faceted_taper', lengthTier: 'stubby' });
        bc.addPart({ instanceKey: 'tail', partId: flagId, parentKey: 'torso', socket: 'tail', scale: [0.46, 0.24, 0.24], noGapFill: true, opts: { color: pal.secondary } });
      }
      var cm = bc.build();
      cm.isGiant = false;
      return cm;
    }

    // --- PRE-ANIMAL STAGE (Just a clean translucent soft blob!) ---
    if (mode === 'pre_animal') {
      var blobBodyId = encodePartFromKeys('body', {
        archetype: 'cell_colonial', posture: 'level_stride', crossSection: 'rounded_barrel', finish: 'smooth_coat'
      });
      var bp = new SporeCreatureBuilder(name, pal);
      bp.setMeta({ creatureMode: 'pre_animal', legMode: 'none', sizeScale: sizeScale, stage: o.stage || 'pre_animal' });
      bp.addPart({ instanceKey: 'torso', partId: blobBodyId, noGapFill: true, opts: { color: pal.primary, secondaryColor: pal.secondary, crownColor: pal.crown } });
      var pm = bp.build();
      pm.isGiant = false;
      return pm;
    }

    // --- FISH MODE (STRICTLY finished fish bodies + eyes + caudal tail — NEVER a cell or land body!) ---
    if (mode === 'fish') {
      var fBodyId = (o.bodyId && isBodyValidForMode(o.bodyId, 'fish'))
        ? o.bodyId
        : pickRandomPartId('body', rng, function (a) {
            if (!a.isFish) return false;
            if (o.fishTierMax && a.fishTier > o.fishTierMax) return false;
            if (o.fishTierMin && a.fishTier < o.fishTierMin) return false;
            return true;
          });
      // Fish ALWAYS has a caudal tail (0 tail disabled for fish!)
      var fTailId = (o.tailId && o.tailId !== 'none')
        ? o.tailId
        : pickRandomPartId('tail', rng, function (a) { return a.fluke > 0 || a.key === 'shark_caudal' || a.key === 'whale_fluke'; });
      var fEyeId = o.eyeId || pickRandomPartId('eye', rng);
      // 30% horn/rostrum chance on fish (unless Stage 1–2 basic fish or explicit null)
      var wantFishHorn = (o.hornId !== undefined)
        ? (o.hornId !== null && o.hornId !== 'none')
        : (rng() < 0.30);
      var fHornId = wantFishHorn
        ? ((o.hornId && o.hornId !== 'none') ? o.hornId : pickRandomPartId('horn', rng, function (a) { return a.key === 'unicorn_lance' || a.key === 'oryx_straight' || a.key === 'crown_spikes'; }))
        : null;

      var bf = new SporeCreatureBuilder(name, pal);
      var fPat = (o.pattern !== undefined) ? o.pattern : (rng() < 0.65 ? ['countershade', 'tiger_stripes', 'dappled_fawn', 'marbled_scales'][Math.floor(rng() * 4)] : 'none');
      bf.setMeta({ creatureMode: 'fish', legMode: 'none', sizeScale: sizeScale, stage: o.stage || 'stage_2', pattern: fPat, patternSeed: o.patternSeed || o.seed || 1 });
      bf.addPart({ instanceKey: 'torso', partId: fBodyId, noGapFill: true });
      if (o.isCustomCreature && o.headId && o.headId.indexOf('preset_') === 0 && o.headId !== 'preset_puffer_head') {
        bf.addPart({ instanceKey: 'head', partId: o.headId, parentKey: 'torso', socket: 'head', scale: [0.85, 0.85, 0.85], seamFlare: 1.2, bone: 'head' });
        bf.addPart({ instanceKey: 'eyes', partId: fEyeId, parentKey: 'head', socket: 'eye', symmetry: 'bilateral', offset: [0, 0, 0.004], scale: [0.85, 0.85, 0.65], noGapFill: true, bone: 'head' });
      } else {
        bf.addPart({ instanceKey: 'eyes', partId: fEyeId, parentKey: 'torso', socket: 'eye', symmetry: 'bilateral', offset: [0, 0, 0.004], scale: [0.76, 0.76, 0.55], noGapFill: true, bone: 'body' });
      }
      bf.addPart({ instanceKey: 'tail', partId: fTailId, parentKey: 'torso', socket: 'tail', scale: [0.64, 0.80, 0.65], seamFlare: 1.24, seamSubdivisions: 1, opts: { color: pal.stripe } });
      if (fHornId) {
        var fHO = (o.isCustomCreature && Array.isArray(o.hornOffset)) ? o.hornOffset : [0, 0, 0];
        var fHR = (o.isCustomCreature && Array.isArray(o.hornRot)) ? o.hornRot : [0, 0, 0];
        var fHS = (o.isCustomCreature && isFinite(o.hornScale)) ? clamp(o.hornScale, 0.35, 2.2) : 1.0;
        bf.addPart({ instanceKey: 'horns', partId: fHornId, parentKey: 'torso', socket: 'head', symmetry: 'single', offset: [0.16 + fHO[0], 0.02 + fHO[1], fHO[2]], rotation: fHR, scale: [0.62 * fHS, 0.62 * fHS, 0.62 * fHS], seamFlare: 1.24, bone: 'body' });
      }
      if (o.armId && o.armId !== 'none') {
        var fArmDesc = PartCatalog.getPartById(o.armId);
        var fIsWing = fArmDesc && fArmDesc.params && fArmDesc.params.archetype && fArmDesc.params.archetype.isWing;
        bf.addPart({
          instanceKey: 'arms',
          partId: o.armId,
          parentKey: 'torso',
          socket: 'arm',
          symmetry: 'bilateral',
          offset: fIsWing ? [-0.04, 0.06, 0] : [0, -0.02, 0],
          scale: fIsWing ? [0.85, 0.85, 0.85] : [0.72, 0.72, 0.72],
          seamFlare: 1.24
        });
      }
      var fm = bf.build();
      fm.isGiant = isGiant;
      return fm;
    }

    // --- INSECT MODE (Segmented insect/arachnid body + forward-reaching insect arms + 6/8 jointed legs) ---
    if (mode === 'insect') {
      var iBodyId = (o.bodyId && isBodyValidForMode(o.bodyId, 'insect'))
        ? o.bodyId
        : pickRandomPartId('body', rng, function (a) { return a.key === 'insectoid_thorax' || a.key === 'arachnid_bulge'; });
      var iHeadId = o.headId || pickRandomPartId('head', rng, function (a) { return a.key === 'insect_mandible' || a.key === 'serpent_wedge'; });
      var iEyeId = o.eyeId || pickRandomPartId('eye', rng, function (a) { return a.key === 'insect_compound' || a.key === 'stalked_crab'; });
      var iLegId = o.forelegId || pickRandomPartId('leg', rng, function (a) { return a.key === 'insect_jointed' || a.key === 'crab_armored'; });
      var iLegMode = (o.legMode === 'arachnid8' || o.legMode === 'insect6' || o.legMode === 'hexapod6' || o.legMode === 'quadruped' || o.legMode === 'biped')
        ? (o.legMode === 'hexapod6' ? 'insect6' : o.legMode)
        : (rng() > 0.5 ? 'arachnid8' : 'insect6');

      var bi = new SporeCreatureBuilder(name, pal);
      var iPat = (o.pattern !== undefined) ? o.pattern : (rng() < 0.45 ? ['tiger_stripes', 'marbled_scales', 'saddle_back'][Math.floor(rng() * 3)] : 'none');
      bi.setMeta({ creatureMode: 'insect', legMode: iLegMode, sizeScale: sizeScale, stage: o.stage || 'stage_6', pattern: iPat, patternSeed: o.patternSeed || o.seed || 1 });
      bi.addPart({ instanceKey: 'torso', partId: iBodyId, noGapFill: true, opts: { includeNeck: false } });
      bi.addPart({ instanceKey: 'head', partId: iHeadId, parentKey: 'torso', socket: 'head', scale: [0.85, 0.85, 0.85], seamFlare: 1.24, bone: 'head' });
      bi.addPart({ instanceKey: 'eyes', partId: iEyeId, parentKey: 'head', socket: 'eye', symmetry: 'bilateral', offset: [0, 0, 0.006], scale: [0.85, 0.85, 0.65], noGapFill: true, bone: 'head' });

      if (o.earId !== null && o.earId !== 'none') {
        var antId = o.earId || encodePartFromKeys('ear', { archetype: 'insect_antenna', size: 'medium', angle: 'alert', tint: 'dark_tip' });
        bi.addPart({ instanceKey: 'antennae', partId: antId, parentKey: 'head', socket: 'ear', symmetry: 'bilateral', seamFlare: 1.2, seamSubdivisions: 1, bone: 'head' });
      }
      // 30% horns on insects (no wild nose horns!)
      var wantIHorn = (o.hornId !== undefined) ? (o.hornId !== null && o.hornId !== 'none') : (rng() < 0.30);
      if (wantIHorn) {
        var iHornId = (o.hornId && o.hornId !== 'none') ? o.hornId : pickRandomPartId('horn', rng, isNaturalWildHornAllowed);
        var iHO = (o.isCustomCreature && Array.isArray(o.hornOffset)) ? o.hornOffset : [0, 0, 0];
        var iHR = (o.isCustomCreature && Array.isArray(o.hornRot)) ? o.hornRot : [0, 0, 0];
        var iHS = (o.isCustomCreature && isFinite(o.hornScale)) ? clamp(o.hornScale, 0.35, 2.2) : 1.0;
        bi.addPart({ instanceKey: 'horns', partId: iHornId, parentKey: 'head', socket: 'crownTop', symmetry: 'bilateral', offset: [iHO[0], iHO[1], 0.04 + iHO[2]], rotation: iHR, scale: [0.68 * iHS, 0.68 * iHS, 0.68 * iHS], seamFlare: 1.24, bone: 'head' });
      }
      // 2, 4, 6, or 8 jointed insect legs cleanly distributed along thorax
      var legXOffs = (iLegMode === 'arachnid8') ? [0.16, -0.02, -0.22, -0.44]
        : (iLegMode === 'quadruped' ? [0.10, -0.28] : (iLegMode === 'biped' ? [-0.10] : [0.14, -0.10, -0.34]));
      for (var li = 0; li < legXOffs.length; li++) {
        bi.addPart({
          instanceKey: 'ileg_' + li,
          partId: iLegId,
          parentKey: 'torso',
          socket: 'shoulder',
          symmetry: 'bilateral',
          offset: [legXOffs[li], 0.04, 0.02],
          rotation: [0, (li - 1) * -0.18, 0],
          scale: [0.88, 0.85, 0.92],
          seamFlare: 1.30, seamSubdivisions: 1
        });
      }
      // Insect arms stick prominently FORWARD ahead of the thorax (mantis/raptorial/pincer/scorpion claws!)
      var wantIArm = (o.armId !== undefined) ? (o.armId !== null && o.armId !== 'none') : (rng() < 0.62);
      if (wantIArm) {
        var iArmId = (o.armId && o.armId !== 'none') ? o.armId : pickRandomPartId('arm', rng, function (a) { return a.key === 'mantis_raptorial_claw' || a.key === 'crab_crusher_claw' || a.key === 'scorpion_snare_claw' || a.key === 'mantis_scythe' || a.key === 'crab_pincer' || a.key === 'insect_gossamer'; });
        var iArmDesc = PartCatalog.getPartById(iArmId);
        var isInsectWing = iArmDesc && iArmDesc.params.archetype.isWing;
        bi.addPart({
          instanceKey: 'arms',
          partId: iArmId,
          parentKey: 'torso',
          socket: 'arm',
          symmetry: 'bilateral',
          offset: isInsectWing ? [-0.08, 0.16, 0] : [0.28, 0.04, 0.0],
          rotation: isInsectWing ? [0, 0, 0] : [0.05, 0.62, 0.46], // angled clearly FORWARD!
          scale: isInsectWing ? [0.82, 0.82, 0.82] : [0.95, 0.90, 0.90],
          seamFlare: 1.24
        });
      }
      if (o.tailId !== null && o.tailId !== 'none') {
        var iTailId = o.tailId || pickRandomPartId('tail', rng, function (a) { return a.key === 'scorpion_stinger' || a.key === 'ungulate_short_stub'; });
        bi.addPart({ instanceKey: 'tail', partId: iTailId, parentKey: 'torso', socket: 'tail', seamFlare: 1.28, seamSubdivisions: 1 });
      }
      var im = bi.build();
      im.isGiant = isGiant;
      return im;
    }

    // --- LAND MODE (30% Horns, 80% Ears, 5% Giant, 30% Long Tongues, Shells, 1,000 Claws & Squatted/Lizard Legs!) ---
    var addArms = (o.includeArms !== undefined) ? !!o.includeArms : (o.armId && o.armId !== 'none' ? true : (rng() < 0.36));
    var wantWildClaw = addArms && !o.armId && rng() < 0.72;
    var armId   = (addArms && o.armId !== null && o.armId !== 'none')
      ? (o.armId || (wantWildClaw
          ? pickRandomPartId('arm', rng, function (a) { return !!a.isClaw; })
          : pickRandomPartId('arm', rng, function (a) {
              return !a.isFin && a.key !== 'crab_pincer' && a.key !== 'mantis_scythe' && a.key !== 'insect_gossamer' && a.key !== 'tendril_whip';
            })))
      : null;
    // Smart Leg Mode: 18% of wild land species have 6 Legs ('hexapod6'); if creature has arms/wings, default to 2 HIND LEGS ('biped')!
    var legMode = o.legMode || ((!o.isCustomCreature && !armId && rng() < 0.18) ? 'hexapod6' : (armId ? 'biped' : 'quadruped'));

    // Pick anatomically balanced bodies (reptiles lean toward sleek/low/theropod/serpentine bodies!)
    var bipedBodyKeys = ['theropod_balanced', 'avian_keeled', 'primate_broad', 'antelope_sleek', 'canine_deepchest', 'ungulate_sloping'];
    var reptileBodyKeys = ['amphibian_squat', 'serpentine_long', 'theropod_balanced', 'feline_lithe', 'sauropod_arch'];
    var bodyId = (o.bodyId && isBodyValidForMode(o.bodyId, 'land'))
      ? o.bodyId
      : pickRandomPartId('body', rng, function (a) {
          if (a.isFish || a.isCell || a.key === 'insectoid_thorax' || a.key === 'arachnid_bulge' || a.key === 'cetacean_torpedo') return false;
          if (legMode === 'biped') return bipedBodyKeys.indexOf(a.key) !== -1;
          if (isReptile) return reptileBodyKeys.indexOf(a.key) !== -1;
          return true;
        });

    var bodyDesc = PartCatalog.getPartById(bodyId);
    var bArch = bodyDesc.params.archetype;
    var bCs = bodyDesc.params.crossSection;
    var bodyLen = bArch.len;
    var chestH = bArch.chestH * bCs.hMul;
    var chestW = bArch.chestW * bCs.wMul;
    var rumpH = bArch.rumpH * bCs.hMul;
    var bodyMass = (chestH + rumpH) * 0.5;

    // Derive natural, harmonious anatomical proportions from the body archetype!
    var isLowSprawl = (bArch.key === 'amphibian_squat' || bArch.key === 'serpentine_long');
    var targetLegH = isLowSprawl ? 0.64
                   : (bArch.key === 'feline_lithe' || bArch.key === 'canine_deepchest' || bArch.key === 'ursine_heavy') ? 0.94
                   : (bArch.key === 'giraffe_tall') ? 1.26
                   : (bArch.key === 'ungulate_sloping' || bArch.key === 'antelope_sleek' || bArch.key === 'chalicothere_hump') ? 1.14
                   : (legMode === 'biped') ? 1.00
                   : 1.06;
    // Guarantee deep-chested quadrupeds always have natural belly clearance (never boxy body on stubby nubs)
    if (!isLowSprawl && legMode === 'quadruped') {
      targetLegH = Math.max(targetLegH, clamp(chestH * 2.20, 0.88, 1.32));
    }
    // Single target upper-leg radius derived from body mass so forelegs & hindlegs ALWAYS match each other and body weight!
    var targetLegR = clamp(0.082 + (bodyMass - 0.24) * 0.22, 0.082, 0.148);
    var headScale = clamp(0.78 + (chestH - 0.28) * 0.88, 0.78, 1.10);
    var neckMaxLen = (bArch.key === 'giraffe_tall') ? (bodyLen * 0.76) : (bodyLen * 0.54);
    var neckTargetLen = clamp(bArch.neckLen * 0.72, 0.22, neckMaxLen);
    var neckMinAng = (bArch.key === 'giraffe_tall') ? 0.72 : (neckTargetLen > 0.44 ? 0.50 : 0.28);
    var tailScale = clamp(rumpH / 0.30, 0.76, 1.08);
    var earHornScale = clamp(headScale * 0.84, 0.72, 1.00);

    var headId = o.headId || pickRandomPartId('head', rng, function (a) { return a.key !== 'shark_pointed' && a.key !== 'insect_mandible'; });
    var eyeId  = o.eyeId  || pickRandomPartId('eye', rng, function (a) { return a.key !== 'stalked_crab' && a.key !== 'insect_compound'; });

    var hasNeck = (o.neckId !== null && o.neckId !== 'none');
    var neckId  = hasNeck ? (o.neckId || (rng() < 0.78 ? pickRandomPartId('neck', rng) : null)) : null;

    // 30% of Genisles have horns (or 3D Head Feathers for winged / biped / feathered reptiles!)
    var hasHorn = (o.hornId !== null && o.hornId !== 'none');
    var armIsWingTmp = armId && PartCatalog.getPartById(armId) && PartCatalog.getPartById(armId).params && PartCatalog.getPartById(armId).params.archetype && PartCatalog.getPartById(armId).params.archetype.isWing;
    var wantWildHeadFeathers = hasHorn && !o.hornId && (armIsWingTmp ? rng() < 0.45 : ((legMode === 'biped' || isReptile) ? rng() < 0.22 : rng() < 0.08));
    var hornId  = hasHorn ? (o.hornId || (wantWildHeadFeathers
      ? pickRandomPartId('horn', rng, function (a) { return !!a.isFeather; })
      : (rng() < 0.30 ? pickRandomPartId('horn', rng, function (a) { return isNaturalWildHornAllowed(a) && !a.isFeather; }) : null))) : null;

    // 80% of land Genisles have ears!
    var hasEar  = (o.earId !== null && o.earId !== 'none');
    var earId   = hasEar  ? (o.earId  || (rng() < 0.80 ? pickRandomPartId('ear', rng, function (a) { return a.key !== 'insect_antenna' && a.key !== 'fin_frill'; }) : null)) : null;

    var hasTail = (o.tailId !== null && o.tailId !== 'none');
    var tailId  = hasTail ? (o.tailId || (rng() < 0.80 ? pickRandomPartId('tail', rng, function (a) { return !a.fluke && a.key !== 'scorpion_stinger'; }) : null)) : null;

    var foreId, hindId;
    if (isReptile && !o.forelegId && !o.hindlegId && rng() < 0.85) {
      // Reptiles love low side-splayed & squatted lizard/gecko/monitor/caiman legs with webbed & clawed lizard feet!
      var repLegKeys = ['lizard_squat_low', 'monitor_squat_crouch', 'lizard_side_sprawl', 'gecko_webbed_sprawl', 'monitor_reptile_leg', 'salamander_low_leg', 'iguana_climber_leg', 'caiman_low_reptile'];
      var chosenRepLeg = repLegKeys[Math.floor(rng() * repLegKeys.length)];
      foreId = pickRandomPartId('leg', rng, function (a) { return a.key === chosenRepLeg; });
      hindId = pickRandomPartId('leg', rng, function (a) { return a.key === chosenRepLeg; });
      var repArchH = PartCatalog.getPartById(foreId).params.archetype.totalH || 0.56;
      targetLegH = clamp(repArchH * (0.90 + rng() * 0.22), 0.40, 0.88);
    } else if (!o.forelegId && !o.hindlegId && (isLowSprawl || rng() < 0.28)) {
      // Squatted normal legs & low lizard legs for authentic crouch / ground-hugging diversity!
      if (rng() < 0.55) {
        foreId = pickRandomPartId('leg', rng, function (a) { return a.key === 'normal_squat_fore'; });
        hindId = pickRandomPartId('leg', rng, function (a) { return a.key === 'normal_squat_hind'; });
        targetLegH = clamp(0.56 + rng() * 0.14, 0.50, 0.72);
      } else {
        var lowLegKeys = ['lizard_squat_low', 'monitor_squat_crouch', 'lizard_side_sprawl', 'salamander_low_leg'];
        var chosenLow = lowLegKeys[Math.floor(rng() * lowLegKeys.length)];
        foreId = pickRandomPartId('leg', rng, function (a) { return a.key === chosenLow; });
        hindId = pickRandomPartId('leg', rng, function (a) { return a.key === chosenLow; });
        targetLegH = clamp((PartCatalog.getPartById(foreId).params.archetype.totalH || 0.52) * 1.02, 0.40, 0.72);
      }
    } else {
      foreId  = o.forelegId || pickRandomPartId('leg', rng, function (a) { return a.kind === 'fore' && a.key !== 'insect_jointed' && a.key !== 'crab_armored'; });
      hindId  = o.hindlegId || pickRandomPartId('leg', rng, function (a) { return a.kind === 'hind' && a.key !== 'insect_jointed' && a.key !== 'crab_armored'; });
    }

    // Normalize fore & hind radiusMul against each leg archetype's own upperR for seamless limb-to-limb matching!
    var foreDesc = PartCatalog.getPartById(foreId);
    var hindDesc = PartCatalog.getPartById(hindId);
    var foreRMul = clamp(targetLegR / Math.max(0.065, foreDesc.params.archetype.upperR), 0.62, 1.48);
    var hindRMul = clamp((targetLegR * 1.12) / Math.max(0.065, hindDesc.params.archetype.upperR), 0.62, 1.48);

    var b = new SporeCreatureBuilder(name, pal);
    var lPat = (o.pattern !== undefined) ? o.pattern : (rng() < 0.72 ? ['countershade', 'tiger_stripes', 'leopard_spots', 'dappled_fawn', 'saddle_back', 'marbled_scales'][Math.floor(rng() * 6)] : 'none');
    b.setMeta({ creatureMode: 'land', legMode: legMode, sizeScale: sizeScale, stage: o.stage || 'stage_7', pattern: lPat, patternSeed: o.patternSeed || o.seed || 1 });
    var isMammalPresetBody = (bodyId === 'preset_mammal_body');
    var isStriderPresetBody = (bodyId === 'preset_strider_body');
    if (isMammalPresetBody) {
      b.setGapFillerOptions({ embedDepth: 0.022, subdivisions: 2, muscleBulge: 0.014 });
    }

    b.addPart({ instanceKey: 'torso', partId: bodyId, noGapFill: true, opts: { includeNeck: false } });

    var headParent = 'torso';
    if (neckId) {
      var neckDesc = PartCatalog.getPartById(neckId);
      var neckBaseChest = isMammalPresetBody ? 0.24 : chestH;
      var neckRMul = clamp((neckBaseChest * 0.42) / Math.max(0.08, neckDesc.params.archetype.baseR), 0.72, 1.38);
      b.addPart({
        instanceKey: 'neck', partId: neckId, parentKey: 'torso', socket: 'neck',
        seamFlare: 1.28, seamSubdivisions: 2,
        opts: { length: isMammalPresetBody ? Math.min(neckTargetLen, 0.36) : neckTargetLen, minAngle: neckMinAng, maxAngle: 1.15, radiusMul: neckRMul }
      });
      headParent = 'neck';
    }
    var isMammalPresetHead = (headId === 'preset_mammal_head');
    var effHeadScale = (isMammalPresetHead || headId === 'preset_strider_head') ? 1.0 : (isMammalPresetBody ? clamp(headScale * 0.82, 0.68, 0.90) : headScale);
    var effTailScale = (tailId === 'preset_mammal_tail' || tailId === 'preset_fish_tail') ? 1.0 : (isMammalPresetBody ? clamp(tailScale * 0.85, 0.68, 0.92) : tailScale);
    var effEarScale = (earId === 'preset_mammal_ears') ? 1.0 : (isMammalPresetHead ? 0.86 : earHornScale);

    b.addPart({
      instanceKey: 'head', partId: headId, parentKey: headParent, socket: 'head',
      scale: [effHeadScale, effHeadScale, effHeadScale],
      seamFlare: 1.24, seamSubdivisions: 2, bone: 'head'
    });
    b.addPart({
      instanceKey: 'eyes', partId: eyeId, parentKey: 'head', socket: 'eye', symmetry: 'bilateral',
      offset: isMammalPresetHead ? [0, 0, -0.012] : [0.01 * effHeadScale, 0.004 * effHeadScale, 0.006 * effHeadScale],
      scale: isMammalPresetHead ? [1.0, 0.95, 0.62] : [effHeadScale * 0.96, effHeadScale * 0.92, effHeadScale * 0.64],
      noGapFill: true, bone: 'head',
      opts: isMammalPresetHead ? { radius: 0.038 } : {}
    });

    if (earId) {
      b.addPart({
        instanceKey: 'ears', partId: earId, parentKey: 'head', socket: 'ear', symmetry: 'bilateral',
        offset: (earId === 'preset_mammal_ears') ? [0, -0.01, 0] : [0, 0, 0],
        scale: [effEarScale, effEarScale, effEarScale],
        seamFlare: 1.24, seamSubdivisions: 1, bone: 'head'
      });
    }
    if (hornId) {
      var lHO = (o.isCustomCreature && Array.isArray(o.hornOffset)) ? o.hornOffset : [0, 0, 0];
      var lHR = (o.isCustomCreature && Array.isArray(o.hornRot)) ? o.hornRot : [0, 0, 0];
      var lHS = (o.isCustomCreature && isFinite(o.hornScale)) ? clamp(o.hornScale, 0.35, 2.2) : 1.0;
      var useSnoutHornSocket = (hornId === 'preset_mammal_tusks' || hornId === 'preset_strider_horns') && (isMammalPresetHead || headId === 'preset_strider_head');
      if (useSnoutHornSocket) {
        var isMammalT = (hornId === 'preset_mammal_tusks');
        b.addPart({
          instanceKey: 'horns', partId: hornId, parentKey: 'head', socket: 'horn', symmetry: 'bilateral',
          offset: [(isMammalT ? -0.01 : 0) + lHO[0], (isMammalT ? 0.005 : 0) + lHO[1], lHO[2]],
          rotation: [lHR[0], (isMammalT ? -0.44 : -0.54) + lHR[1], (isMammalT ? -0.08 : 0.02) + lHR[2]],
          scale: [(isMammalT ? 1.05 : 1.0) * lHS, (isMammalT ? 0.80 : 1.0) * lHS, (isMammalT ? 0.80 : 1.0) * lHS],
          seamFlare: 1.25, seamSubdivisions: 1, bone: 'head'
        });
      } else {
        var hDesc = PartCatalog.getPartById(hornId);
        var hCustomDef = (hornId.indexOf('custom_') === 0) ? CustomParts.get(hornId) : null;
        var hScratchK = hCustomDef && hCustomDef.scratchSpec && hCustomDef.scratchSpec.hornKind;
        var isSingleCenterHorn = (hScratchK === 'rhino_blade' || hScratchK === 'unicorn_lance')
          || (hDesc && hDesc.params && hDesc.params.archetype && (hDesc.params.archetype.key === 'rhino_blade' || hDesc.params.archetype.key === 'unicorn_lance' || hDesc.params.archetype.midlineFeather));
        b.addPart({
          instanceKey: 'horns', partId: hornId, parentKey: 'head', socket: 'crownTop',
          symmetry: isSingleCenterHorn ? 'single' : 'bilateral',
          offset: [lHO[0], -0.02 * effHeadScale + lHO[1], isSingleCenterHorn ? lHO[2] : Math.max(0, 0.045 * effHeadScale + lHO[2])],
          rotation: lHR,
          scale: [earHornScale * 0.88 * lHS, earHornScale * 0.88 * lHS, earHornScale * 0.88 * lHS],
          seamFlare: 1.28, seamSubdivisions: 1, bone: 'head'
        });
      }
    }

    var effLegH = isMammalPresetBody ? 0.4816 : (isStriderPresetBody ? 1.26 : targetLegH);
    if (legMode === 'quadruped') {
      b.addPart({
        instanceKey: 'forelegs', partId: foreId, parentKey: 'torso', socket: 'shoulder', symmetry: 'bilateral',
        offset: [0, 0.06, 0], seamFlare: 1.38,
        opts: { height: effLegH, radiusMul: foreRMul }
      });
      b.addPart({
        instanceKey: 'hindlegs', partId: hindId, parentKey: 'torso', socket: 'hip', symmetry: 'bilateral',
        offset: [0, 0.06, 0], seamFlare: 1.42,
        opts: { height: effLegH, radiusMul: hindRMul }
      });
    } else if (legMode === 'biped') {
      b.addPart({
        instanceKey: 'hindlegs', partId: hindId, parentKey: 'torso', socket: 'hip', symmetry: 'bilateral',
        offset: [isMammalPresetBody ? 0 : (bodyLen * 0.22), 0.06, 0], seamFlare: 1.46, seamBulge: isMammalPresetBody ? 0.028 : 0.02,
        opts: { height: effLegH, radiusMul: hindRMul * 1.05 }
      });
    } else if (legMode === 'hexapod6' || legMode === 'insect6' || legMode === 'arachnid8') {
      var multiLegPairs = (legMode === 'arachnid8') ? 4 : 3;
      for (var ml = 0; ml < multiLegPairs; ml++) {
        var mlT = multiLegPairs === 1 ? 0.5 : (ml / (multiLegPairs - 1));
        var mlX = lerp(bodyLen * 0.06, -bodyLen * 0.64, mlT);
        b.addPart({
          instanceKey: ml === 0 ? 'forelegs' : (ml === multiLegPairs - 1 ? 'hindlegs' : ('midlegs_' + ml)),
          partId: ml === 0 ? foreId : hindId,
          parentKey: 'torso',
          socket: 'shoulder',
          symmetry: 'bilateral',
          offset: [mlX, 0.06, 0.02],
          seamFlare: 1.36,
          opts: { height: effLegH * 0.94, radiusMul: (ml === 0 ? foreRMul : hindRMul) * 0.88 }
        });
      }
    }

    if (armId) {
      var isMammalPresetArms = (armId === 'preset_mammal_arms');
      var armSc = isMammalPresetArms ? 1.0 : clamp(bodyLen / 1.18, 0.78, 1.08);
      var lArmDesc = PartCatalog.getPartById(armId);
      var lIsWing = lArmDesc && lArmDesc.params && lArmDesc.params.archetype && lArmDesc.params.archetype.isWing;
      b.addPart({
        instanceKey: 'arms', partId: armId, parentKey: 'torso', socket: 'arm', symmetry: 'bilateral',
        offset: lIsWing ? [-0.04, 0.14, 0] : (isMammalPresetArms ? [0.02, -0.02, -0.02] : [0, 0, 0]),
        rotation: isMammalPresetArms ? [0.18, 0.25, -0.25] : [0, 0, 0],
        scale: [armSc, armSc, armSc], seamFlare: 1.35
      });
    }
    if (tailId) {
      var tailDesc = PartCatalog.getPartById(tailId);
      var tailLen = clamp(tailDesc.params.archetype.len * tailDesc.params.lengthTier.lenMul, 0.16, bodyLen * 0.80);
      b.addPart({
        instanceKey: 'tail', partId: tailId, parentKey: 'torso', socket: 'tail',
        scale: [effTailScale, effTailScale, effTailScale], seamFlare: 1.36,
        opts: { length: tailLen, minPitch: -0.34, maxPitch: 0.20, naturalDroop: true }
      });
    }

    // Optional 3D Shell Part & Long Tongue Part (only 30% wild long tongue, shell on armored/reptile species or Workshop!)
    if (shellType && shellType !== 'none') {
      addShellAttachment(b, shellType, pal);
    }
    if (hasLongTongue) {
      addLongTongueAttachment(b, pal, isGiantReptile ? 1.45 : 1.0);
    }

    var lm = b.build();
    lm.isGiant = isGiant;
    lm.isHuge = isHuge;
    lm.isReptile = isReptile;
    lm.isGiantReptile = isGiantReptile;
    lm.hasLongTongue = hasLongTongue;
    lm.shellType = shellType;
    if (isGiant && lm.hasWings) {
      lm.flightMode = 'glide';
      lm.canFly = false;
    }
    return lm;
  }

  /**
   * Generates a Genisle strictly matching the rules of each Evolutionary Stage:
   * - Cell Stage -> ONLY Single Cell
   * - Pre-Animal -> ONLY Translucent Pre-Animal Blob
   * - Stages 1–4 -> ONLY Fish (no land animals until Stage 5!)
   * - Stage 5    -> Advanced Fish & First Land Pioneers
   * - Stage 6    -> Advanced Fish, Early Insects & Basic Land Amphibians
   * - Stage 7    -> Advanced Fish, Better Insects & Advanced Land Animals
   * - Stage 8    -> Peak Fish, Apex Insects & Advanced/Giant Land Animals
   */
  function generateForStage(stageKey, seed, opts) {
    var o = opts || {};
    var rng = seededRandom(seed || Math.floor(Math.random() * 1e9));
    var sk = stageKey || 'stage_7';
    var reqMode = o.mode || null;

    // Enforce strict stage -> mode lock!
    if (sk === 'cell') {
      return generateSporeCreature(seed, Object.assign({}, o, { mode: 'cell', stage: sk, name: 'Cell Stage · Single Cell Genisle' }));
    }
    if (sk === 'pre_animal') {
      return generateSporeCreature(seed, Object.assign({}, o, { mode: 'pre_animal', stage: sk, name: 'Pre-Animal · Translucent Blob' }));
    }
    if (sk === 'stage_1') {
      return generateSporeCreature(seed, Object.assign({}, o, {
        mode: 'fish', stage: sk, name: 'Stage 1 · Basic Fish Genisle',
        fishTierMin: 1, fishTierMax: 1, hornId: null, sizeScale: o.sizeScale || 0.80
      }));
    }
    if (sk === 'stage_2') {
      return generateSporeCreature(seed, Object.assign({}, o, {
        mode: 'fish', stage: sk, name: 'Stage 2 · Advanced Fish Genisle',
        fishTierMin: 1, fishTierMax: 2, hornId: null, sizeScale: o.sizeScale || 0.90
      }));
    }
    if (sk === 'stage_3') {
      return generateSporeCreature(seed, Object.assign({}, o, {
        mode: 'fish', stage: sk, name: 'Stage 3 · Crested Fish Genisle',
        fishTierMin: 2, fishTierMax: 3, sizeScale: o.sizeScale || 1.00
      }));
    }
    if (sk === 'stage_4') {
      return generateSporeCreature(seed, Object.assign({}, o, {
        mode: 'fish', stage: sk, name: 'Stage 4 · Apex Pelagic Fish Genisle',
        fishTierMin: 3, fishTierMax: 4, sizeScale: o.sizeScale || 1.10
      }));
    }
    if (sk === 'stage_5') {
      var m5 = (reqMode === 'fish' || reqMode === 'land') ? reqMode : (rng() < 0.45 ? 'fish' : 'land');
      if (m5 === 'fish') {
        return generateSporeCreature(seed, Object.assign({}, o, {
          mode: 'fish', stage: sk, name: 'Stage 5 · Lobe-Fin Fish Genisle', fishTierMin: 3, fishTierMax: 4
        }));
      }
      return generateSporeCreature(seed, Object.assign({}, o, {
        mode: 'land', stage: sk, name: 'Stage 5 · Land Pioneer Genisle', sizeScale: o.sizeScale || 0.72, legMode: 'quadruped',
        bodyId: encodePartFromKeys('body', { archetype: 'amphibian_squat', posture: 'level_stride', crossSection: 'wide_armored', finish: 'smooth_coat' }),
        neckId: null, earId: null, hornId: null, includeArms: false,
        forelegId: encodePartFromKeys('leg', { archetype: 'reptile_sprawling', foot: 'three_toed_pad', pattern: 'solid', build: 'athletic' }),
        hindlegId: encodePartFromKeys('leg', { archetype: 'reptile_sprawling', foot: 'three_toed_pad', pattern: 'solid', build: 'athletic' }),
        tailId: encodePartFromKeys('tail', { archetype: 'shark_caudal', posture: 'level_straight', coating: 'finned_keel', lengthTier: 'medium' })
      }));
    }
    if (sk === 'stage_6') {
      var m6 = (reqMode === 'fish' || reqMode === 'insect' || reqMode === 'land') ? reqMode : (rng() < 0.30 ? 'fish' : (rng() < 0.50 ? 'insect' : 'land'));
      if (m6 === 'fish') {
        return generateSporeCreature(seed, Object.assign({}, o, { mode: 'fish', stage: sk, name: 'Stage 6 · Reef Fish Genisle', fishTierMin: 3, fishTierMax: 4 }));
      }
      if (m6 === 'insect') {
        return generateSporeCreature(seed, Object.assign({}, o, { mode: 'insect', stage: sk, name: 'Stage 6 · Early Insect Genisle', legMode: 'insect6', sizeScale: o.sizeScale || 0.68 }));
      }
      return generateSporeCreature(seed, Object.assign({}, o, {
        mode: 'land', stage: sk, name: 'Stage 6 · Basic Amphibian Genisle', sizeScale: o.sizeScale || 0.76, legMode: 'quadruped',
        bodyId: encodePartFromKeys('body', { archetype: 'amphibian_squat', posture: 'level_stride', crossSection: 'rounded_barrel', finish: 'smooth_coat' }),
        neckId: null, earId: null, includeArms: false,
        forelegId: encodePartFromKeys('leg', { archetype: 'reptile_sprawling', foot: 'padded_paw', pattern: 'solid', build: 'athletic' }),
        hindlegId: encodePartFromKeys('leg', { archetype: 'reptile_sprawling', foot: 'padded_paw', pattern: 'solid', build: 'athletic' })
      }));
    }
    if (sk === 'stage_7') {
      var m7 = (reqMode === 'fish' || reqMode === 'insect' || reqMode === 'land') ? reqMode : (rng() < 0.25 ? 'fish' : (rng() < 0.40 ? 'insect' : 'land'));
      if (m7 === 'fish') {
        return generateSporeCreature(seed, Object.assign({}, o, { mode: 'fish', stage: sk, name: 'Stage 7 · Advanced Fish Genisle', fishTierMin: 3, fishTierMax: 4 }));
      }
      if (m7 === 'insect') {
        return generateSporeCreature(seed, Object.assign({}, o, { mode: 'insect', stage: sk, name: 'Stage 7 · Armored Insect Genisle', legMode: 'arachnid8', sizeScale: o.sizeScale || 0.78 }));
      }
      return generateSporeCreature(seed, Object.assign({}, o, { mode: 'land', stage: sk, name: 'Stage 7 · Land Genisle' }));
    }
    // Stage 8: Slightly more advanced fish, apex insects & advanced/giant land Genisles
    var m8 = (reqMode === 'fish' || reqMode === 'insect' || reqMode === 'land') ? reqMode : (rng() < 0.35 ? 'fish' : (rng() < 0.45 ? 'insect' : 'land'));
    if (m8 === 'fish') {
      return generateSporeCreature(seed, Object.assign({}, o, {
        mode: 'fish', stage: sk, name: 'Stage 8 · Apex Ocean Fish Genisle', fishTierMin: 3, fishTierMax: 4, sizeScale: o.sizeScale || 1.15
      }));
    }
    if (m8 === 'insect') {
      return generateSporeCreature(seed, Object.assign({}, o, { mode: 'insect', stage: sk, name: 'Stage 8 · Apex Arachnid Genisle', legMode: 'arachnid8', sizeScale: o.sizeScale || 0.84 }));
    }
    return generateSporeCreature(seed, Object.assign({}, o, { mode: 'land', stage: sk, name: 'Stage 8 · Apex Land Genisle' }));
  }

  // ==========================================================================
  // 10. HIERARCHICAL 3D SKELETAL ANIMATION ENGINE + FLAT-SHADED 3D RENDERER
  // ==========================================================================
  var ANIMATIONS = ['idle', 'walking', 'running', 'jumping', 'swimming', 'digging', 'burrowing', 'attacking', 'eating', 'drinking', 'roaring', 'playing', 'sleeping', 'flying', 'gliding'];

  function smooth01(t) {
    var c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  function makeLegPose(hipSwing, kneeBend, liftY, spreadZ, tuckFold) {
    return {
      hipSwing: hipSwing || 0,
      kneeBend: kneeBend || 0,
      liftY: liftY || 0,
      spreadZ: spreadZ || 0,
      tuckFold: tuckFold || 0
    };
  }

  /**
   * Computes a full hierarchical 3D pose state for all 15 animations:
   * 'idle' | 'walking' | 'running' | 'jumping' | 'swimming' | 'digging' | 'burrowing' |
   * 'attacking' | 'eating' | 'drinking' | 'roaring' | 'playing' | 'sleeping' | 'flying' | 'gliding'
   */
  function computeAnimationPose(animName, phase, model, opts) {
    var o = opts || {};
    var a = animName;
    if (!a) {
      if (o.sleeping) a = 'sleeping';
      else if (o.grazing) a = 'eating';
      else if (o.atkTimer > 0) a = 'attacking';
      else if (o.walkAmp && o.walkAmp > 0.01) a = 'walking';
      else a = 'idle';
    }

    // Calm, natural biomechanical pacing: larger / giant creatures move with weightier, slower majesty!
    var scM = (model && model.sizeScale) ? model.sizeScale : 1.0;
    var sizeSpd = clamp(1.0 / Math.pow(Math.max(0.45, scM), 0.28), 0.62, 1.16);
    var p = (phase || 0) * 0.56 * sizeSpd;

    var pose = {
      animation: a,
      bodyOffset: [0, 0, 0],
      bodyPitch: 0,
      bodyRoll: 0,
      bodyYaw: 0,
      breathe: Math.sin(p * 1.15) * 0.016,
      neckPitch: 0,
      neckYaw: 0,
      headPitch: 0,
      headYaw: 0,
      tailPitch: 0,
      tailYaw: Math.sin(p * 1.1) * 0.08,
      legs: {
        leg_fl: makeLegPose(0, 0, 0, 0, 0),
        leg_fr: makeLegPose(0, 0, 0, 0, 0),
        leg_bl: makeLegPose(0, 0, 0, 0, 0),
        leg_br: makeLegPose(0, 0, 0, 0, 0)
      },
      arms: {
        arm_l: { swingX: 0, swingZ: 0 },
        arm_r: { swingX: 0, swingZ: 0 }
      },
      eyesClosed: false,
      groundClamp: false,
      burrowClipY: null,
      swimWave: 0,
      swimSpeed: 0,
      shadowScale: [1.0, 1.0],
      fx: null
    };

    var cMode = (model && model.creatureMode) ? model.creatureMode : 'land';
    var isFish = (cMode === 'fish' || cMode === 'cell' || cMode === 'pre_animal');
    var isCell = (cMode === 'cell' || cMode === 'pre_animal');
    var isInsect = (cMode === 'insect');
    var digWithArms = !!(model && (model.hasArms || model.isSmall || model.legMode === 'biped'));

    // Periodic natural blink (~160ms every ~4.5s)
    var blinkCycle = (((phase || 0) * 0.14) % 1 + 1) % 1;
    var naturalBlink = blinkCycle > 0.955;

    // ------------------------------------------------------------------
    // 1. UNIVERSAL LIFELIKE IDLE ANIMATION (FOR EVERY CREATURE TYPE!)
    // ------------------------------------------------------------------
    if (a === 'idle') {
      if (isCell) {
        // Gentle translucent cytoplasmic breathing & peaceful suspended float
        var ci = p * 1.25;
        pose.breathe = Math.sin(ci * 1.4) * 0.036;
        pose.swimWave = 0.038;
        pose.swimSpeed = ci * 1.15;
        pose.bodyOffset[1] = Math.sin(ci * 0.95) * 0.055;
        pose.bodyRoll = Math.sin(ci * 0.72) * 0.07;
        pose.bodyYaw = Math.sin(ci * 0.45) * 0.14;
        pose.tailYaw = Math.sin(ci * 1.4) * 0.22;
        pose.shadowScale = [0.82, 0.82];
        pose.fx = { kind: 'swim_bubbles', phase: p * 0.55 };
        return pose;
      }
      if (isFish) {
        // Calm hovering fish: slow rhythmic tail scull, delicate pectoral fin feathering, gentle buoyancy bob
        var fi = p * 1.45;
        pose.swimWave = 0.048;
        pose.swimSpeed = fi * 1.35;
        pose.bodyOffset[1] = Math.sin(fi * 0.85) * 0.055;
        pose.bodyPitch = Math.sin(fi * 0.65) * 0.035;
        pose.bodyRoll = Math.sin(fi * 1.15) * 0.045;
        pose.tailYaw = Math.sin(fi * 1.35 - 0.8) * 0.28;
        pose.arms.arm_l.swingX = Math.sin(fi * 1.2) * 0.22;
        pose.arms.arm_r.swingX = -Math.sin(fi * 1.2) * 0.22;
        pose.arms.arm_l.swingZ = Math.cos(fi * 1.2) * 0.10;
        pose.arms.arm_r.swingZ = Math.cos(fi * 1.2) * 0.10;
        pose.shadowScale = [0.85, 0.85];
        pose.fx = { kind: 'swim_bubbles', phase: p * 0.65 };
        return pose;
      }
      if (isInsect) {
        // Alert insect/arachnid idle: rhythmic abdomen breathing, poised leg micro-shift, curious head scan!
        var ii = p * 1.35;
        var scan = Math.sin(ii * 0.65) * Math.sin(ii * 0.65) * Math.sign(Math.sin(ii * 0.33));
        pose.breathe = Math.sin(ii * 1.6) * 0.022;
        pose.bodyOffset[1] = Math.sin(ii * 1.1) * 0.018;
        pose.bodyPitch = Math.sin(ii * 1.4) * 0.032;
        pose.bodyRoll = Math.sin(ii * 0.55) * 0.024;
        pose.headYaw = scan * 0.18;
        pose.headPitch = Math.sin(ii * 0.9) * 0.06;
        pose.arms.arm_l.swingZ = Math.sin(ii * 1.8) * 0.12;
        pose.arms.arm_r.swingZ = Math.sin(ii * 1.8 + 0.9) * 0.12;
        pose.legs.leg_fl = makeLegPose(Math.sin(ii * 0.7) * 0.04, 0, 0, 0, 0);
        pose.legs.leg_fr = makeLegPose(-Math.sin(ii * 0.7) * 0.04, 0, 0, 0, 0);
        pose.tailPitch = Math.sin(ii * 1.2) * 0.08;
        pose.tailYaw = Math.sin(ii * 0.85) * 0.12;
        return pose;
      }
      // Rich organic Land Idle: deep calm breathing, subtle weight shift, curious look-around & sniff, relaxed tail sway!
      var li = p * 1.05;
      var lookSweep = Math.sin(li * 0.48) * 0.16 + Math.sin(li * 1.12) * 0.04;
      pose.breathe = Math.sin(li * 1.35) * 0.022;
      pose.bodyOffset[1] = Math.sin(li * 1.35 - 0.4) * 0.014;
      pose.bodyPitch = Math.sin(li * 1.35) * 0.014;
      pose.bodyRoll = Math.sin(li * 0.42) * 0.018;
      pose.neckPitch = Math.sin(li * 0.62) * 0.045 + Math.sin(li * 1.35) * 0.018;
      pose.neckYaw = lookSweep * 0.65;
      pose.headYaw = lookSweep * 0.55 + Math.sin(li * 0.9 + 0.6) * 0.05;
      pose.headPitch = Math.sin(li * 0.78 + 0.4) * 0.045;
      pose.tailYaw = Math.sin(li * 1.25) * 0.16 + Math.sin(li * 0.52) * 0.06;
      pose.tailPitch = Math.sin(li * 0.72) * 0.06;
      if (model && model.hasWings) {
        // Fold wings gracefully UP & BACK above the shoulders (NEVER down through the legs/ground!)
        pose.arms.arm_l.swingX =  0.44 + Math.sin(li * 1.35) * 0.05;
        pose.arms.arm_r.swingX = -0.44 - Math.sin(li * 1.35) * 0.05;
        pose.arms.arm_l.swingZ = -0.14;
        pose.arms.arm_r.swingZ = -0.14;
      } else {
        pose.arms.arm_l.swingX = Math.sin(li * 0.95) * 0.06;
        pose.arms.arm_r.swingX = -Math.sin(li * 0.95) * 0.06;
        pose.arms.arm_l.swingZ = Math.sin(li * 0.65) * 0.05;
        pose.arms.arm_r.swingZ = -Math.sin(li * 0.65) * 0.05;
      }
      pose.eyesClosed = naturalBlink;
      return pose;
    }

    // ------------------------------------------------------------------
    // 2. SWIMMING ANIMATION (WORKS FOR FISH, CELLS, INSECTS & LAND SWIMMERS!)
    // ------------------------------------------------------------------
    if (a === 'swimming' || (isFish && (a === 'walking' || a === 'running'))) {
      var isFastSwim = (a === 'running');
      if (isFish) {
        var swSpd = isFastSwim ? 4.2 : 2.35;
        var swAmp = isFastSwim ? 0.15 : 0.095;
        pose.swimWave = swAmp;
        pose.swimSpeed = p * swSpd;
        pose.bodyOffset[1] = Math.sin(p * 1.15) * 0.06;
        pose.bodyPitch = Math.sin(p * 0.85) * 0.04;
        pose.bodyRoll = Math.sin(p * swSpd) * (isCell ? 0.05 : 0.09);
        pose.tailYaw = Math.sin(p * swSpd - 0.95) * (isFastSwim ? 0.56 : 0.36);
        pose.arms.arm_l.swingX = Math.sin(p * swSpd * 0.75) * 0.28;
        pose.arms.arm_r.swingX = -Math.sin(p * swSpd * 0.75) * 0.28;
        pose.shadowScale = [0.85, 0.85];
        pose.fx = { kind: 'swim_bubbles', phase: p * (isFastSwim ? 1.8 : 1.0) };
        return pose;
      }
      // Realistic land-animal & insect swimming: chin lifted above water, rhythmic dog-paddle / kick & gentle buoyancy!
      var swL = p * 2.55;
      var padFL = Math.sin(swL);
      var padFR = Math.sin(swL + Math.PI);
      var padBL = Math.sin(swL + Math.PI * 0.85);
      var padBR = Math.sin(swL + Math.PI * 1.85);
      pose.swimWave = 0.045;
      pose.swimSpeed = swL * 0.9;
      pose.bodyOffset[1] = 0.04 + Math.sin(swL * 0.85) * 0.065;
      pose.bodyPitch = 0.12 + Math.sin(swL * 0.85) * 0.045; // chest buoyant, nose angled up to breathe!
      pose.bodyRoll = Math.sin(swL) * 0.085;
      pose.neckPitch = 0.18 + Math.sin(swL * 0.85 - 0.5) * 0.05;
      pose.headPitch = -0.10 + Math.sin(swL * 0.85) * 0.03;
      pose.legs.leg_fl = makeLegPose(padFL * 0.46 + 0.18, Math.max(0, Math.cos(swL)) * 0.58, Math.max(0, Math.cos(swL)) * 0.14, -0.08, 0);
      pose.legs.leg_fr = makeLegPose(padFR * 0.46 + 0.18, Math.max(0, Math.cos(swL + Math.PI)) * 0.58, Math.max(0, Math.cos(swL + Math.PI)) * 0.14, 0.08, 0);
      pose.legs.leg_bl = makeLegPose(padBL * 0.52 - 0.22, -Math.max(0, Math.cos(swL + Math.PI * 0.85)) * 0.48, Math.max(0, Math.cos(swL + Math.PI * 0.85)) * 0.12, -0.06, 0);
      pose.legs.leg_br = makeLegPose(padBR * 0.52 - 0.22, -Math.max(0, Math.cos(swL + Math.PI * 1.85)) * 0.48, Math.max(0, Math.cos(swL + Math.PI * 1.85)) * 0.12, 0.06, 0);
      if (model && model.hasWings) {
        pose.arms.arm_l.swingX =  0.42;
        pose.arms.arm_r.swingX = -0.42;
        pose.arms.arm_l.swingZ = -0.14;
        pose.arms.arm_r.swingZ = -0.14;
      } else {
        pose.arms.arm_l.swingZ = padFR * 0.45 + 0.12;
        pose.arms.arm_r.swingZ = padFL * 0.45 + 0.12;
      }
      pose.tailYaw = Math.sin(swL - 0.8) * 0.42;
      pose.tailPitch = -0.10;
      pose.shadowScale = [0.78, 0.78];
      pose.fx = { kind: 'swim_bubbles', phase: p * 1.25 };
      return pose;
    }

    // ------------------------------------------------------------------
    // 3. WALKING (WEIGHTY, FLUID 4-BEAT GAIT WITH NATURAL FOLLOW-THROUGH)
    // ------------------------------------------------------------------
    if (a === 'walking') {
      var w = p * (isInsect ? 2.85 : 2.05);
      var amp = o.walkAmp !== undefined ? o.walkAmp : 1.0;
      var sFL = Math.sin(w);
      var sFR = Math.sin(w + Math.PI);
      var sBL = Math.sin(w + Math.PI * 1.35);
      var sBR = Math.sin(w + Math.PI * 0.35);

      pose.bodyOffset[1] = Math.abs(Math.sin(w)) * 0.046 * amp;
      pose.bodyPitch = Math.sin(w * 2.0 - 0.35) * 0.028 * amp;
      pose.bodyRoll = Math.sin(w) * 0.036 * amp;
      pose.bodyYaw = Math.cos(w) * 0.024 * amp;

      // Delayed organic head/neck stabilization bob
      pose.neckPitch = -0.05 + Math.sin(w * 2.0 - 0.75) * 0.062 * amp;
      pose.neckYaw = Math.sin(w - 0.35) * 0.048 * amp;
      pose.headPitch = 0.04 - Math.sin(w * 2.0 - 1.15) * 0.046 * amp;
      pose.headYaw = -Math.sin(w - 0.55) * 0.028 * amp;

      pose.legs.leg_fl = makeLegPose(sFL * 0.33 * amp, Math.max(0, Math.cos(w)) * 0.38 * amp, Math.max(0, Math.cos(w)) * 0.085 * amp, 0, 0);
      pose.legs.leg_fr = makeLegPose(sFR * 0.33 * amp, Math.max(0, Math.cos(w + Math.PI)) * 0.38 * amp, Math.max(0, Math.cos(w + Math.PI)) * 0.085 * amp, 0, 0);
      pose.legs.leg_bl = makeLegPose(sBL * 0.31 * amp, -Math.max(0, Math.cos(w + Math.PI * 1.35)) * 0.34 * amp, Math.max(0, Math.cos(w + Math.PI * 1.35)) * 0.078 * amp, 0, 0);
      pose.legs.leg_br = makeLegPose(sBR * 0.31 * amp, -Math.max(0, Math.cos(w + Math.PI * 0.35)) * 0.34 * amp, Math.max(0, Math.cos(w + Math.PI * 0.35)) * 0.078 * amp, 0, 0);

      if (model && model.hasWings) {
        pose.arms.arm_l.swingX =  0.42 + Math.sin(w * 2.0) * 0.06;
        pose.arms.arm_r.swingX = -0.42 - Math.sin(w * 2.0) * 0.06;
        pose.arms.arm_l.swingZ = -0.14;
        pose.arms.arm_r.swingZ = -0.14;
      } else {
        pose.arms.arm_l.swingZ = sFR * 0.28 * amp;
        pose.arms.arm_r.swingZ = sFL * 0.28 * amp;
      }
      pose.tailYaw = Math.sin(w - 0.65) * 0.24;
      pose.tailPitch = 0.08 + Math.sin(w * 2.0 - 0.4) * 0.06;
      pose.eyesClosed = naturalBlink;
      return pose;
    }

    // ------------------------------------------------------------------
    // 4. RUNNING (POWERFUL, BALANCED ROTARY GALLOP — NO FRANTIC HYPER-SPEED!)
    // ------------------------------------------------------------------
    if (a === 'running') {
      var r = p * (isInsect ? 4.4 : 3.35);
      var sFL = Math.sin(r);
      var sFR = Math.sin(r + 0.42);
      var sBL = Math.sin(r + Math.PI + 0.15);
      var sBR = Math.sin(r + Math.PI + 0.58);

      var bounce = Math.sin(r - 0.5);
      pose.bodyOffset[0] = Math.cos(r) * 0.095;
      pose.bodyOffset[1] = 0.10 + bounce * 0.135;
      pose.bodyPitch = Math.cos(r - 0.35) * 0.155;
      pose.bodyRoll = Math.sin(r) * 0.055;

      pose.neckPitch = -0.24 + Math.cos(r - 0.95) * 0.12;
      pose.headPitch = 0.16 - Math.cos(r - 1.2) * 0.085;

      pose.legs.leg_fl = makeLegPose(sFL * 0.58 + 0.08, Math.max(0, Math.cos(r)) * 0.64, Math.max(0, Math.cos(r)) * 0.16, 0, 0);
      pose.legs.leg_fr = makeLegPose(sFR * 0.58 + 0.08, Math.max(0, Math.cos(r + 0.42)) * 0.64, Math.max(0, Math.cos(r + 0.42)) * 0.16, 0, 0);
      pose.legs.leg_bl = makeLegPose(sBL * 0.60 - 0.06, -Math.max(0, Math.cos(r + Math.PI + 0.15)) * 0.54, Math.max(0, Math.cos(r + Math.PI + 0.15)) * 0.15, 0, 0);
      pose.legs.leg_br = makeLegPose(sBR * 0.60 - 0.06, -Math.max(0, Math.cos(r + Math.PI + 0.58)) * 0.54, Math.max(0, Math.cos(r + Math.PI + 0.58)) * 0.15, 0, 0);

      if (model && model.hasWings) {
        pose.arms.arm_l.swingX =  0.32 + Math.sin(r) * 0.24;
        pose.arms.arm_r.swingX = -0.32 - Math.sin(r) * 0.24;
      } else {
        pose.arms.arm_l.swingZ = Math.sin(r + Math.PI) * 0.42;
        pose.arms.arm_r.swingZ = Math.sin(r) * 0.42;
      }
      pose.tailPitch = 0.40 + Math.sin(r - 0.4) * 0.22;
      pose.tailYaw = Math.cos(r - 0.5) * 0.18;
      var shScale = 1.0 - Math.max(0, bounce) * 0.18;
      pose.shadowScale = [shScale * 1.08, shScale];
      pose.fx = { kind: 'run_dust', phase: r };
      return pose;
    }

    // ------------------------------------------------------------------
    // 5. JUMPING (NEW! CROUCH ANTICIPATION -> EXPLOSIVE LEAP -> LANDING!)
    // ------------------------------------------------------------------
    if (a === 'jumping') {
      var jt = (((p * 0.52) % 1) + 1) % 1;
      var jY = 0, jX = 0, jPitch = 0, nP = 0, hP = 0;
      var flS = 0, flK = 0, blS = 0, blK = 0;
      if (jt < 0.24) {
        // 1. Coiled crouch anticipation
        var u1 = smooth01(jt / 0.24);
        jY = lerp(0, -0.22, u1);
        jX = lerp(0, -0.08, u1);
        jPitch = lerp(0, -0.14, u1);
        nP = lerp(0, -0.22, u1);
        hP = lerp(0, 0.18, u1);
        flS = lerp(0, 0.28, u1); flK = lerp(0, 0.48, u1);
        blS = lerp(0, -0.36, u1); blK = lerp(0, -0.45, u1);
      } else if (jt < 0.74) {
        // 2. Parabolic airborne leap!
        var u2 = (jt - 0.24) / 0.50;
        var arc = Math.sin(u2 * Math.PI);
        jY = -0.22 * (1 - Math.min(1, u2 * 3)) + arc * 0.88 * Math.min(1.4, scM);
        jX = Math.sin(u2 * Math.PI) * 0.18;
        jPitch = lerp(0.36, -0.26, u2);
        nP = lerp(0.16, -0.24, u2);
        hP = lerp(-0.10, 0.16, u2);
        flS = lerp(0.55, 0.35, u2); flK = 0.68 * arc;
        blS = lerp(-0.72, -0.18, u2); blK = -0.22 * (1 - arc);
      } else {
        // 3. Soft cushioned landing squash & settle
        var u3 = smooth01((jt - 0.74) / 0.26);
        var sq = Math.sin(u3 * Math.PI);
        jY = -0.16 * sq;
        jPitch = -0.12 * sq;
        nP = -0.14 * sq;
        flS = 0.22 * sq; flK = 0.36 * sq;
        blS = -0.20 * sq; blK = -0.26 * sq;
      }
      pose.bodyOffset[0] = jX;
      pose.bodyOffset[1] = jY;
      pose.bodyPitch = jPitch;
      pose.neckPitch = nP;
      pose.headPitch = hP;
      pose.legs.leg_fl = makeLegPose(flS, flK, Math.max(0, jY) * 0.22, -0.05, 0);
      pose.legs.leg_fr = makeLegPose(flS * 0.94, flK, Math.max(0, jY) * 0.22, 0.05, 0);
      pose.legs.leg_bl = makeLegPose(blS, blK, 0, -0.04, 0);
      pose.legs.leg_br = makeLegPose(blS * 0.96, blK, 0, 0.04, 0);
      if (model && model.hasWings) {
        var airW = jt >= 0.24 && jt < 0.74 ? Math.sin(((jt - 0.24) / 0.50) * Math.PI) : 0;
        pose.arms.arm_l.swingX = lerp(-0.45, 0.55, airW);
        pose.arms.arm_r.swingX = lerp( 0.45, -0.55, airW);
      } else {
        pose.arms.arm_l.swingZ = flS * 0.9;
        pose.arms.arm_r.swingZ = flS * 0.9;
      }
      pose.tailPitch = -jPitch * 0.8 + 0.18;
      var shJ = clamp(1.0 - Math.max(0, jY) * 0.45, 0.42, 1.12);
      pose.shadowScale = [shJ, shJ];
      if (jt > 0.72) pose.fx = { kind: 'run_dust', phase: jt * 6.28 };
      return pose;
    }

    // ------------------------------------------------------------------
    // 6. DIGGING (CALMER, WEIGHTIER PAW SCOOPS OR HOOF ARCS)
    // ------------------------------------------------------------------
    if (a === 'digging') {
      var d = p * (digWithArms ? 3.5 : 2.65);
      var cyc = ((d / (Math.PI * 2)) % 1 + 1) % 1;
      var kickStrength = 0;

      if (digWithArms) {
        var armL = Math.sin(d);
        var armR = Math.sin(d + Math.PI);
        kickStrength = 0.55 + 0.45 * Math.abs(Math.cos(d));

        pose.bodyOffset[1] = -0.04;
        pose.bodyPitch = -0.22 - Math.sin(d * 2) * 0.04;
        pose.bodyYaw = Math.sin(d) * 0.09;
        pose.neckPitch = -0.36;
        pose.headPitch = -0.18 + Math.sin(d * 2) * 0.06;

        pose.arms.arm_l.swingZ = armL * 0.70 + 0.18;
        pose.arms.arm_r.swingZ = armR * 0.70 + 0.18;
        pose.arms.arm_l.swingX = 0.20 + Math.max(0, armL) * 0.26;
        pose.arms.arm_r.swingX = -0.20 - Math.max(0, armR) * 0.26;

        pose.legs.leg_fl = makeLegPose(armL * 0.44 + 0.12, Math.max(0, armL) * 0.46, Math.max(0, armL) * 0.12, -0.08, 0);
        pose.legs.leg_fr = makeLegPose(armR * 0.44 + 0.12, Math.max(0, armR) * 0.46, Math.max(0, armR) * 0.12,  0.08, 0);
        pose.legs.leg_bl = makeLegPose(-0.12, 0.04, 0, -0.06, 0);
        pose.legs.leg_br = makeLegPose(-0.12, 0.04, 0,  0.06, 0);
        pose.tailPitch = 0.22 + Math.sin(d * 2) * 0.10;
        pose.tailYaw = Math.sin(d) * 0.22;
        pose.fx = { kind: 'dig_dirt', phase: d, intensity: kickStrength, useArms: true };
        return pose;
      }

      var pawSwing, pawKnee, pawLift;
      if (cyc < 0.34) {
        var u1d = smooth01(cyc / 0.34);
        pawSwing = lerp(-0.24, 0.54, u1d);
        pawKnee = lerp(0.14, 0.56, u1d);
        pawLift = Math.sin(u1d * Math.PI) * 0.24;
      } else if (cyc < 0.72) {
        var u2d = smooth01((cyc - 0.34) / 0.38);
        pawSwing = lerp(0.54, -0.32, u2d);
        pawKnee = lerp(0.56, 0.18, u2d);
        pawLift = 0.04;
        kickStrength = Math.sin(u2d * Math.PI);
      } else {
        var u3d = smooth01((cyc - 0.72) / 0.28);
        pawSwing = lerp(-0.32, -0.24, u3d);
        pawKnee = lerp(0.18, 0.14, u3d);
        pawLift = Math.sin(u3d * Math.PI) * 0.12;
      }

      pose.bodyOffset[0] = -0.04 - kickStrength * 0.03;
      pose.bodyOffset[1] = -0.03;
      pose.bodyPitch = -0.09 - kickStrength * 0.03;
      pose.bodyYaw = 0.06 + kickStrength * 0.05;
      pose.neckPitch = -0.56 - kickStrength * 0.05;
      pose.neckYaw = -0.14;
      pose.headPitch = -0.16 + Math.sin(d) * 0.05;
      pose.headYaw = -0.08;
      pose.legs.leg_fl = makeLegPose(pawSwing, pawKnee, pawLift, -0.06, 0);
      pose.legs.leg_fr = makeLegPose(0.08, 0.04, 0, 0.10, 0);
      pose.legs.leg_bl = makeLegPose(-0.10, 0.02, 0, -0.05, 0);
      pose.legs.leg_br = makeLegPose(-0.08, 0.02, 0,  0.05, 0);
      pose.tailPitch = 0.18 + kickStrength * 0.14;
      pose.tailYaw = Math.sin(d * 1.4) * 0.22;
      pose.fx = { kind: 'dig_dirt', phase: d, intensity: kickStrength, useArms: false };
      return pose;
    }

    // ------------------------------------------------------------------
    // 7. BURROWING (SMOOTH 4-PHASE DIG -> DIVE -> TREMOR -> POP-OUT)
    // ------------------------------------------------------------------
    if (a === 'burrowing') {
      var bt = (((p * 0.30) % 1) + 1) % 1;
      var scr = p * 5.2;
      var sinkFrac = 0, moundScale = 1.0, pitchDown = 0, armDig = 0;

      if (bt < 0.25) {
        var uB1 = smooth01(bt / 0.25);
        pitchDown = lerp(-0.15, -0.58, uB1);
        armDig = 1.0;
        moundScale = lerp(0.35, 1.0, uB1);
      } else if (bt < 0.52) {
        var uB2 = smooth01((bt - 0.25) / 0.27);
        sinkFrac = uB2;
        pitchDown = lerp(-0.58, -0.82, uB2);
        armDig = 1.0 - uB2 * 0.4;
      } else if (bt < 0.72) {
        sinkFrac = 1.05;
        pitchDown = -0.35;
        armDig = 0.2;
      } else {
        var uB4 = smooth01((bt - 0.72) / 0.28);
        sinkFrac = lerp(1.05, 0.0, uB4);
        pitchDown = lerp(0.55, 0.0, uB4);
        armDig = (1 - uB4) * 0.5;
        pose.bodyRoll = Math.sin(uB4 * Math.PI * 4) * 0.16 * (1 - uB4);
      }

      var bH = (model && model.bounds) ? Math.max(0.75, model.bounds.size[1]) : 1.0;
      pose.bodyOffset[1] = -sinkFrac * (bH * 1.05);
      pose.bodyOffset[0] = (bt >= 0.25 && bt < 0.55) ? (sinkFrac * 0.22) : 0;
      pose.bodyPitch = pitchDown;
      pose.neckPitch = pitchDown * 0.35;
      pose.headPitch = -0.10;

      var sA = Math.sin(scr) * armDig;
      var sB = Math.sin(scr + Math.PI) * armDig;
      pose.arms.arm_l.swingZ = sA * 0.75 + 0.24;
      pose.arms.arm_r.swingZ = sB * 0.75 + 0.24;
      pose.legs.leg_fl = makeLegPose(sA * 0.52, Math.max(0, sA) * 0.48, Math.max(0, sA) * 0.12, -0.06, 0);
      pose.legs.leg_fr = makeLegPose(sB * 0.52, Math.max(0, sB) * 0.48, Math.max(0, sB) * 0.12,  0.06, 0);
      pose.legs.leg_bl = makeLegPose(-0.25 - sinkFrac * 0.35, 0.15, 0, 0, 0);
      pose.legs.leg_br = makeLegPose(-0.25 - sinkFrac * 0.35, 0.15, 0, 0, 0);
      pose.tailPitch = 0.20;
      pose.burrowClipY = 0.01;
      pose.shadowScale = [Math.max(0.2, 1.0 - sinkFrac * 0.75), Math.max(0.2, 1.0 - sinkFrac * 0.75)];
      pose.fx = { kind: 'burrow_mound', phase: scr, cycle: bt, sink: sinkFrac, moundScale: moundScale };
      return pose;
    }

    // ------------------------------------------------------------------
    // 8. ATTACKING (DRAMATIC WEIGHTED WINDUP -> STRIKE -> RECOVERY!)
    // ------------------------------------------------------------------
    if (a === 'attacking') {
      var tRaw = (o.atkTimer > 0 && o.atkTimer <= 1) ? (1 - o.atkTimer) : (((p * 0.56) % 1 + 1) % 1);
      var surgeX = 0, surgeY = 0, bPitch = 0, nPitch = 0, hPitch = 0, strikeGlow = 0;
      var flSwing = 0, flKnee = 0, frSwing = 0, frKnee = 0, blSwing = 0, brSwing = 0;

      if (tRaw < 0.32) {
        var uW = smooth01(tRaw / 0.32);
        surgeX = lerp(0, -0.22, uW);
        surgeY = lerp(0, -0.12, uW);
        bPitch = lerp(0, -0.11, uW);
        nPitch = lerp(0, -0.58, uW);
        hPitch = lerp(0, 0.14, uW);
        flSwing = lerp(0, 0.36, uW);
        flKnee = lerp(0, 0.40, uW);
        frSwing = lerp(0, 0.22, uW);
        blSwing = lerp(0, -0.28, uW);
        brSwing = lerp(0, -0.22, uW);
      } else if (tRaw < 0.58) {
        var uS = smooth01((tRaw - 0.32) / 0.26);
        surgeX = lerp(-0.22, 0.38, uS);
        surgeY = Math.sin(uS * Math.PI) * 0.16;
        bPitch = lerp(-0.11, 0.15, uS);
        nPitch = lerp(-0.58, -0.10, uS);
        hPitch = lerp(0.14, 0.24, uS);
        flSwing = lerp(0.36, 0.62, uS);
        flKnee = lerp(0.40, 0.52, Math.sin(uS * Math.PI));
        frSwing = lerp(0.22, -0.32, uS);
        blSwing = lerp(-0.28, -0.48, uS);
        brSwing = lerp(-0.22, -0.42, uS);
        strikeGlow = Math.sin(uS * Math.PI);
      } else {
        var uR = smooth01((tRaw - 0.58) / 0.42);
        surgeX = lerp(0.38, 0, uR);
        surgeY = 0;
        bPitch = lerp(0.15, 0, uR);
        nPitch = lerp(-0.10, 0, uR);
        hPitch = lerp(0.24, 0, uR);
        flSwing = lerp(0.62, 0, uR);
        frSwing = lerp(-0.32, 0, uR);
        blSwing = lerp(-0.48, 0, uR);
        brSwing = lerp(-0.42, 0, uR);
      }

      pose.bodyOffset[0] = surgeX;
      pose.bodyOffset[1] = surgeY;
      pose.bodyPitch = bPitch;
      pose.neckPitch = nPitch;
      pose.headPitch = hPitch;
      if (isFish) {
        pose.swimWave = 0.14;
        pose.swimSpeed = p * 4.2;
      }
      pose.legs.leg_fl = makeLegPose(flSwing, flKnee, Math.max(0, surgeY) * 0.7, -0.05, 0);
      pose.legs.leg_fr = makeLegPose(frSwing, frKnee, Math.max(0, surgeY) * 0.4, 0.05, 0);
      pose.legs.leg_bl = makeLegPose(blSwing, 0, 0, 0, 0);
      pose.legs.leg_br = makeLegPose(brSwing, 0, 0, 0, 0);
      pose.arms.arm_l.swingZ = flSwing * 1.15;
      pose.arms.arm_r.swingZ = frSwing * 1.15;
      pose.tailPitch = 0.52 * strikeGlow + 0.15;
      pose.tailYaw = Math.sin(p * 5.2) * 0.22 * strikeGlow;
      pose.tongueExt = Math.max(0.04, strikeGlow * 1.48);
      pose.fx = { kind: 'attack_gore', intensity: strikeGlow, phase: tRaw };
      return pose;
    }

    // ------------------------------------------------------------------
    // 9. EATING (CALM, REALISTIC GRAZING & MUNCHING — NO FAKE GRASS!)
    // ------------------------------------------------------------------
    if (a === 'eating') {
      var e = p * 1.65;
      var nibble = Math.sin(e * 2.2);
      var chewSweep = Math.sin(e * 0.58);

      pose.bodyOffset[1] = -0.16;
      pose.bodyPitch = -0.20;
      pose.neckPitch = -1.20 + nibble * 0.065;
      pose.neckYaw = chewSweep * 0.14;
      pose.headPitch = 0.40 + nibble * 0.15;
      pose.headYaw = Math.sin(e * 1.1) * 0.09;

      pose.legs.leg_fl = makeLegPose(0.18, 0.06, 0, -0.18, 0);
      pose.legs.leg_fr = makeLegPose(0.14, 0.06, 0,  0.18, 0);
      pose.legs.leg_bl = makeLegPose(-0.08, 0, 0, -0.04, 0);
      pose.legs.leg_br = makeLegPose(-0.06, 0, 0,  0.04, 0);
      pose.arms.arm_l.swingZ = -0.22;
      pose.arms.arm_r.swingZ = -0.22;
      pose.tailYaw = Math.sin(p * 1.4) * 0.22;
      pose.tailPitch = -0.05;
      pose.tongueExt = Math.max(0.04, (nibble * 0.5 + 0.5) * 1.15);
      pose.eyesClosed = naturalBlink;
      pose.groundClamp = true;
      pose.fx = null;
      return pose;
    }

    // ------------------------------------------------------------------
    // 10. DRINKING (NEW! DEEP NECK DIP, GENTLE LAPPING & WATER RIPPLES!)
    // ------------------------------------------------------------------
    if (a === 'drinking') {
      var dr = p * 1.45;
      var sipCycle = (((dr * 0.22) % 1) + 1) % 1;
      var dipDown = sipCycle < 0.72 ? smooth01(Math.min(1, sipCycle / 0.18)) : (1 - smooth01((sipCycle - 0.72) / 0.28));
      var lap = Math.sin(dr * 3.4) * dipDown;

      pose.bodyOffset[1] = -0.18 * dipDown;
      pose.bodyPitch = -0.22 * dipDown;
      pose.neckPitch = -1.28 * dipDown + lap * 0.045;
      pose.headPitch = 0.36 * dipDown + lap * 0.10;
      pose.legs.leg_fl = makeLegPose(0.22 * dipDown, 0.08 * dipDown, 0, -0.22 * dipDown, 0);
      pose.legs.leg_fr = makeLegPose(0.20 * dipDown, 0.08 * dipDown, 0,  0.22 * dipDown, 0);
      pose.legs.leg_bl = makeLegPose(-0.08 * dipDown, 0, 0, -0.04, 0);
      pose.legs.leg_br = makeLegPose(-0.08 * dipDown, 0, 0,  0.04, 0);
      pose.tailYaw = Math.sin(p * 1.1) * 0.14;
      pose.tongueExt = Math.max(0.04, dipDown * (Math.sin(dr * 3.4) * 0.5 + 0.5) * 1.05);
      pose.eyesClosed = naturalBlink;
      pose.groundClamp = true;
      if (dipDown > 0.55) pose.fx = { kind: 'drink_ripples', phase: dr };
      return pose;
    }

    // ------------------------------------------------------------------
    // 11. ROARING / ALPHA CALL (NEW! REARING DISPLAY, HEAD BACK & SONIC RINGS!)
    // ------------------------------------------------------------------
    if (a === 'roaring') {
      var rt = (((p * 0.42) % 1) + 1) % 1;
      var roarPeak = 0;
      if (rt < 0.24) roarPeak = smooth01(rt / 0.24);
      else if (rt < 0.72) roarPeak = 1.0;
      else roarPeak = 1.0 - smooth01((rt - 0.72) / 0.28);
      var vibe = Math.sin(p * 12.0) * 0.045 * roarPeak;

      pose.bodyOffset[1] = 0.14 * roarPeak;
      pose.bodyOffset[0] = -0.06 * roarPeak;
      pose.bodyPitch = 0.26 * roarPeak;
      pose.breathe = 0.042 * roarPeak;
      pose.neckPitch = 0.34 * roarPeak + vibe;
      pose.headPitch = 0.38 * roarPeak + vibe * 1.4;
      pose.headYaw = Math.sin(p * 3.2) * 0.16 * roarPeak;
      pose.legs.leg_fl = makeLegPose(0.42 * roarPeak, 0.36 * roarPeak, 0.18 * roarPeak, -0.14 * roarPeak, 0);
      pose.legs.leg_fr = makeLegPose(0.38 * roarPeak, 0.32 * roarPeak, 0.15 * roarPeak,  0.14 * roarPeak, 0);
      pose.legs.leg_bl = makeLegPose(-0.22 * roarPeak, 0.08 * roarPeak, 0, -0.08 * roarPeak, 0);
      pose.legs.leg_br = makeLegPose(-0.22 * roarPeak, 0.08 * roarPeak, 0,  0.08 * roarPeak, 0);
      if (model && model.hasWings) {
        pose.arms.arm_l.swingX =  0.72 * roarPeak + Math.sin(p * 5.0) * 0.10 * roarPeak;
        pose.arms.arm_r.swingX = -0.72 * roarPeak - Math.sin(p * 5.0) * 0.10 * roarPeak;
      } else {
        pose.arms.arm_l.swingX =  0.38 * roarPeak;
        pose.arms.arm_r.swingX = -0.38 * roarPeak;
        pose.arms.arm_l.swingZ =  0.48 * roarPeak;
        pose.arms.arm_r.swingZ =  0.48 * roarPeak;
      }
      pose.tailPitch = 0.42 * roarPeak;
      pose.tailYaw = Math.sin(p * 4.0) * 0.32 * roarPeak;
      if (roarPeak > 0.35) pose.fx = { kind: 'roar_rings', phase: p * 2.2, intensity: roarPeak };
      return pose;
    }

    // ------------------------------------------------------------------
    // 12. PLAYING (NEW! JOYFUL PLAY-BOW, HAPPY HOP & WAGGY TAIL!)
    // ------------------------------------------------------------------
    if (a === 'playing') {
      var pl = p * 2.1;
      var bow = Math.sin(pl);
      var hop = Math.max(0, -bow);
      var crouch = Math.max(0, bow);

      pose.bodyOffset[1] = -0.14 * crouch + 0.24 * hop;
      pose.bodyPitch = -0.26 * crouch + 0.16 * hop;
      pose.bodyRoll = Math.sin(pl * 0.5) * 0.12;
      pose.neckPitch = 0.14 * crouch + 0.08 * hop;
      pose.headYaw = Math.sin(pl * 0.5) * 0.26;
      pose.headPitch = -0.08 + Math.sin(pl * 2.0) * 0.08;
      pose.legs.leg_fl = makeLegPose(0.42 * crouch + 0.28 * hop, 0.22 * crouch + 0.42 * hop, 0.16 * hop, -0.16 * crouch, 0);
      pose.legs.leg_fr = makeLegPose(0.38 * crouch + 0.24 * hop, 0.22 * crouch + 0.42 * hop, 0.16 * hop,  0.16 * crouch, 0);
      pose.legs.leg_bl = makeLegPose(-0.18 * crouch - 0.26 * hop, 0, 0.10 * hop, -0.06, 0);
      pose.legs.leg_br = makeLegPose(-0.18 * crouch - 0.26 * hop, 0, 0.10 * hop,  0.06, 0);
      pose.arms.arm_l.swingZ = 0.36 * hop - 0.15 * crouch;
      pose.arms.arm_r.swingZ = 0.36 * hop - 0.15 * crouch;
      pose.tailPitch = 0.48 + Math.sin(pl * 2.0) * 0.14;
      pose.tailYaw = Math.sin(pl * 3.0) * 0.46;
      pose.fx = { kind: 'play_notes', phase: pl };
      return pose;
    }

    // ------------------------------------------------------------------
    // 13. SLEEPING (PEACEFUL, DEEP SLOW BREATHING & TUCKED LIMBS)
    // ------------------------------------------------------------------
    if (a === 'sleeping') {
      var sl = p * 0.92;
      var slowBreath = Math.sin(sl);
      var legH = Math.max(0.75, (model && model.pivots && model.pivots.leg_fl) ? model.pivots.leg_fl[1] : 1.15);
      var dropY = -(legH * 0.78);

      pose.bodyOffset[1] = dropY + slowBreath * 0.018;
      pose.bodyPitch = -0.06;
      pose.bodyRoll = 0.11 + slowBreath * 0.015;
      pose.breathe = slowBreath * 0.028;

      pose.neckPitch = -0.78 + slowBreath * 0.025;
      pose.neckYaw = 0.38;
      pose.headPitch = 0.32 + slowBreath * 0.018;
      pose.headYaw = 0.24;

      pose.legs.leg_fl = makeLegPose(0.32, 0, 0, -0.10, 1.0);
      pose.legs.leg_fr = makeLegPose(0.26, 0, 0,  0.10, 1.0);
      pose.legs.leg_bl = makeLegPose(-0.24, 0, 0, -0.10, 1.0);
      pose.legs.leg_br = makeLegPose(-0.28, 0, 0,  0.10, 1.0);

      pose.arms.arm_l.swingX = -0.35;
      pose.arms.arm_r.swingX = 0.35;
      pose.tailPitch = -0.22;
      pose.tailYaw = 0.18;
      pose.eyesClosed = true;
      pose.groundClamp = true;
      pose.shadowScale = [1.18, 1.24];
      pose.fx = { kind: 'sleep_zzz', phase: p };
      return pose;
    }

    // ------------------------------------------------------------------
    // 14 & 15. FLYING & GLIDING (SMOOTH, WEIGHTY WINGSTROKES & THERMAL SOAR!)
    // ------------------------------------------------------------------
    if (a === 'flying' || a === 'gliding') {
      var forceGlide = (a === 'gliding') || (model && (model.flightMode === 'glide' || model.isGiant || model.sizeScale > 1.15));
      var scF = scM;

      if (forceGlide) {
        var gl = p * 0.92;
        var thermalLift = Math.sin(gl) * 0.16 * scF;
        pose.animation = 'gliding';
        pose.bodyOffset[1] = 0.56 * scF + thermalLift;
        pose.bodyPitch = -0.10 + Math.cos(gl) * 0.07;
        pose.bodyRoll = Math.sin(gl * 0.72) * 0.18;
        pose.neckPitch = -0.22 + Math.cos(gl) * 0.04;
        pose.headPitch = 0.14;

        var tipFlex = Math.sin(gl) * 0.07;
        pose.arms.arm_l.swingX =  0.14 + tipFlex;
        pose.arms.arm_r.swingX = -0.14 - tipFlex;
        pose.arms.arm_l.swingZ = -0.08;
        pose.arms.arm_r.swingZ = -0.08;

        pose.legs.leg_fl = makeLegPose(-0.68, 0.45, 0, 0, 0);
        pose.legs.leg_fr = makeLegPose(-0.68, 0.45, 0, 0, 0);
        pose.legs.leg_bl = makeLegPose(-0.74, 0.36, 0, 0, 0);
        pose.legs.leg_br = makeLegPose(-0.74, 0.36, 0, 0, 0);

        pose.tailPitch = 0.06 + Math.cos(gl) * 0.05;
        pose.tailYaw = Math.sin(gl * 0.72) * 0.14;
        pose.shadowScale = [0.64, 0.58];
        pose.fx = { kind: 'glide_wind', phase: p * 1.4 };
        return pose;
      }

      var flSpd = isInsect ? 6.4 : 3.65;
      var fl = p * flSpd;
      var flapSin = Math.sin(fl);
      var liftBob = Math.sin(fl - 0.85) * 0.15 * scF;

      pose.animation = 'flying';
      pose.bodyOffset[1] = 0.74 * scF + liftBob;
      pose.bodyPitch = -0.14 + Math.cos(fl) * 0.085;
      pose.bodyRoll = Math.sin(p * 1.1) * 0.10;
      pose.neckPitch = -0.26 + Math.cos(fl - 0.4) * 0.06;
      pose.headPitch = 0.18;

      var flapAmp = isInsect ? 0.62 : 0.72;
      var flapAngle = flapSin * flapAmp + 0.14;
      pose.arms.arm_l.swingX =  flapAngle;
      pose.arms.arm_r.swingX = -flapAngle;
      pose.arms.arm_l.swingZ = Math.cos(fl) * 0.14;
      pose.arms.arm_r.swingZ = Math.cos(fl) * 0.14;

      pose.legs.leg_fl = makeLegPose(-0.72, 0.58, 0, 0, 0);
      pose.legs.leg_fr = makeLegPose(-0.72, 0.58, 0, 0, 0);
      pose.legs.leg_bl = makeLegPose(-0.82, 0.52, 0, 0, 0);
      pose.legs.leg_br = makeLegPose(-0.82, 0.52, 0, 0, 0);

      pose.tailPitch = 0.10 - Math.sin(fl - 0.6) * 0.11;
      pose.tailYaw = Math.sin(p * 1.1) * 0.15;
      pose.shadowScale = [0.56, 0.50];
      pose.fx = { kind: 'fly_wind', phase: p * 1.9 };
      return pose;
    }

    return pose;
  }

  // Reusable scalar scratch buffer for zero-allocation hierarchical bone deformation
  var _defOut = new Float32Array(3);

  function rotEulerInPlace(x, y, z, rx, ry, rz, out) {
    if (rx) {
      var cx = Math.cos(rx), sx = Math.sin(rx);
      var y1 = y * cx - z * sx;
      var z1 = y * sx + z * cx;
      y = y1; z = z1;
    }
    if (ry) {
      var cy = Math.cos(ry), sy = Math.sin(ry);
      var x2 = x * cy + z * sy;
      var z2 = -x * sy + z * cy;
      x = x2; z = z2;
    }
    if (rz) {
      var cz = Math.cos(rz), sz = Math.sin(rz);
      var x3 = x * cz - y * sz;
      var y3 = x * sz + y * cz;
      x = x3; y = y3;
    }
    out[0] = x; out[1] = y; out[2] = z;
  }

  /**
   * Zero-allocation hierarchical bone deformation writing directly into `out` (Float32Array[3]).
   * Produces 100% identical vertex coordinates with zero per-vertex array allocations!
   */
  function deformVertexInto(pt, bone, pivots, pose, out) {
    var px = pt[0], py = pt[1], pz = pt[2];
    var bodyPiv = pivots.body;

    // 1. Local hierarchical bone deformation
    if (bone === 'body') {
      var dyB = py - bodyPiv[1];
      if (dyB > -0.25) {
        py += pose.breathe * smooth01((dyB + 0.25) / 0.55);
      }
    } else if (bone === 'neck') {
      var nkPiv = pivots.neck;
      var hdPiv = pivots.head;
      var span = Math.max(0.28, (hdPiv[1] - nkPiv[1]) * 0.52);
      var wN = smooth01((py - (nkPiv[1] - 0.14)) / span);
      rotEulerInPlace(px - nkPiv[0], py - nkPiv[1], pz - nkPiv[2], 0, pose.neckYaw * wN, pose.neckPitch * wN, out);
      px = nkPiv[0] + out[0];
      py = nkPiv[1] + out[1] + pose.breathe * (1 - wN * 0.6);
      pz = nkPiv[2] + out[2];
    } else if (bone === 'head' || bone === 'tongue') {
      var hPiv = pivots.head;
      if (bone === 'tongue') {
        var tExt = (pose.tongueExt !== undefined) ? pose.tongueExt : 0.04;
        var tRootX = hPiv[0] + 0.12;
        var tRootY = hPiv[1] - 0.06;
        if (px > tRootX) px = tRootX + (px - tRootX) * tExt;
        py = tRootY + (py - tRootY) * (0.20 + Math.min(1, tExt) * 0.80);
        pz = pz * (0.20 + Math.min(1, tExt) * 0.80);
      }
      rotEulerInPlace(px - hPiv[0], py - hPiv[1], pz - hPiv[2], 0, pose.headYaw, pose.headPitch, out);
      var lhx = hPiv[0] + out[0], lhy = hPiv[1] + out[1], lhz = hPiv[2] + out[2];
      var nPiv = pivots.neck;
      rotEulerInPlace(lhx - nPiv[0], lhy - nPiv[1], lhz - nPiv[2], 0, pose.neckYaw, pose.neckPitch, out);
      px = nPiv[0] + out[0];
      py = nPiv[1] + out[1] + pose.breathe * 0.4;
      pz = nPiv[2] + out[2];
    } else if (bone === 'tail') {
      var tPiv = pivots.tail;
      var tdx = px - tPiv[0], tdy = py - tPiv[1], tdz = pz - tPiv[2];
      var wT = smooth01(Math.sqrt(tdx * tdx + tdy * tdy + tdz * tdz) / 0.08);
      rotEulerInPlace(tdx, tdy, tdz, 0, pose.tailYaw * wT, pose.tailPitch * wT, out);
      px = tPiv[0] + out[0]; py = tPiv[1] + out[1]; pz = tPiv[2] + out[2];
    } else if (bone === 'leg_fl' || bone === 'leg_fr' || bone === 'leg_bl' || bone === 'leg_br') {
      var lp = pivots[bone] || bodyPiv;
      var legPose = pose.legs[bone];
      var legH = Math.max(0.45, lp[1]);
      var rlx = px - lp[0], rly = py - lp[1], rlz = pz - lp[2];
      var dFrac = clamp(-rly / legH, 0, 1);
      var wHip = smooth01(dFrac / 0.24);

      if (legPose.tuckFold > 0.001) {
        var tf = legPose.tuckFold * wHip;
        var isFront = (bone === 'leg_fl' || bone === 'leg_fr');
        var sideSign = (bone === 'leg_fr' || bone === 'leg_br') ? 1 : -1;
        rly = lerp(rly, -0.22 * legH * dFrac, tf);
        rlx += (isFront ? 0.22 : -0.14) * Math.sin(dFrac * Math.PI) * tf;
        rlz += sideSign * 0.05 * tf;
        px = lp[0] + rlx; py = lp[1] + rly; pz = lp[2] + rlz;
      } else {
        if (Math.abs(legPose.kneeBend) > 0.001 && dFrac > 0.46) {
          var kpY = lp[1] - legH * 0.46;
          var wKnee = smooth01((dFrac - 0.46) / 0.22);
          rotEulerInPlace(px - lp[0], py - kpY, pz - lp[2], 0, 0, legPose.kneeBend * wKnee, out);
          px = lp[0] + out[0]; py = kpY + out[1]; pz = lp[2] + out[2];
        }
        rotEulerInPlace(px - lp[0], py - lp[1], pz - lp[2], legPose.spreadZ * wHip, 0, legPose.hipSwing * wHip, out);
        px = lp[0] + out[0];
        py = lp[1] + out[1] + legPose.liftY * wHip;
        pz = lp[2] + out[2];
      }
    } else if (bone === 'arm_l' || bone === 'arm_r') {
      var aPiv = pivots[bone] || bodyPiv;
      var aPose = pose.arms[bone];
      var adx = px - aPiv[0], ady = py - aPiv[1], adz = pz - aPiv[2];
      var wA = smooth01(Math.sqrt(adx * adx + ady * ady + adz * adz) / 0.14);
      rotEulerInPlace(adx, ady, adz, aPose.swingX * wA, 0, aPose.swingZ * wA, out);
      px = aPiv[0] + out[0]; py = aPiv[1] + out[1]; pz = aPiv[2] + out[2];
    }

    // 2. Root body transform (inherits cleanly across every bone!)
    if (pose.swimWave > 0.001) {
      var swDist = (bodyPiv[0] - px);
      pz += Math.sin(pose.swimSpeed - swDist * 3.4) * pose.swimWave * (0.45 + (swDist > 0 ? swDist : 0) * 0.9);
    }
    if (pose.bodyPitch || pose.bodyRoll || pose.bodyYaw) {
      rotEulerInPlace(px - bodyPiv[0], py - bodyPiv[1], pz - bodyPiv[2], pose.bodyRoll, pose.bodyYaw, pose.bodyPitch, out);
      px = bodyPiv[0] + out[0]; py = bodyPiv[1] + out[1]; pz = bodyPiv[2] + out[2];
    }
    px += pose.bodyOffset[0];
    py += pose.bodyOffset[1];
    pz += pose.bodyOffset[2];

    if (pose.groundClamp && py < 0.0) {
      py = 0.0;
    }
    out[0] = px; out[1] = py; out[2] = pz;
    return out;
  }

  /**
   * Deforms a single 3D vertex using the hierarchical pose state (zero seam tearing!).
   */
  function deformVertexWithPose(pt, bone, pivots, pose) {
    deformVertexInto(pt, bone, pivots, pose, _defOut);
    return [_defOut[0], _defOut[1], _defOut[2]];
  }

  /**
   * Renders lightweight 3D-projected animation visual effects (digging dirt clods,
   * attacking horn-gore sparks, eating grass wisps, sleeping floating Zzz, running dust).
   */
  function renderAnimationFx(ctx, model, pose, projectPoint, scale) {
    var fx = pose.fx;
    if (!fx) return;
    ctx.save();

    if (fx.kind === 'dig_dirt') {
      // Dirt clods & earthy dust kicking backward from the digging arms/forepaws/hoof!
      var digBone = fx.useArms ? (model.hasArms ? 'arm_l' : 'leg_fl') : 'leg_fl';
      var digSrc = fx.useArms && model.hasArms ? [model.pivots.arm_l[0] + 0.14, 0.06, 0] : [model.pivots.leg_fl[0] + 0.06, 0.04, model.pivots.leg_fl[2]];
      var hoofBase = deformVertexWithPose(digSrc, digBone, model.pivots, pose);
      for (var i = 0; i < 8; i++) {
        var age = (((fx.phase / (Math.PI * 2)) + i * 0.125) % 1 + 1) % 1;
        var vx = -0.35 - (i % 3) * 0.15;
        var vy = 0.48 + (i % 2) * 0.22;
        var vz = ((i % 3) - 1) * 0.16;
        var px = hoofBase[0] + vx * age;
        var py = Math.max(0.02, hoofBase[1] + vy * age - 0.68 * age * age);
        var pz = hoofBase[2] + vz * age;
        var sp = projectPoint([px, py, pz]);
        var rad = Math.max(2.4, (1 - age * 0.65) * (4.2 + (i % 3) * 1.8) * (scale / 140));
        ctx.fillStyle = (i % 2 === 0)
          ? ('rgba(92, 58, 32, ' + ((1 - age) * 0.94).toFixed(2) + ')')
          : ('rgba(138, 94, 48, ' + ((1 - age) * 0.82).toFixed(2) + ')');
        ctx.beginPath();
        ctx.rect(sp.sx - rad, sp.sy - rad, rad * 2, rad * 1.7);
        ctx.fill();
      }
    } else if (fx.kind === 'burrow_mound') {
      // 3D earthen burrow mound + dark hole ring + flying dirt spray!
      var mPos = projectPoint([model.bounds.center[0] + 0.15, 0.01, model.bounds.center[2]]);
      var ms = (scale / 140) * fx.moundScale;
      // Outer fresh soil rim
      ctx.fillStyle = '#6b4728';
      ctx.beginPath();
      ctx.ellipse(mPos.sx, mPos.sy + 4 * ms, 46 * ms, 18 * ms, 0, 0, Math.PI * 2);
      ctx.fill();
      // Dark underground burrow opening
      ctx.fillStyle = '#23170d';
      ctx.beginPath();
      ctx.ellipse(mPos.sx, mPos.sy + 2 * ms, 31 * ms, 11 * ms, 0, 0, Math.PI * 2);
      ctx.fill();
      // Flying dirt clods & underground tremor pebbles
      for (var bi = 0; bi < 8; bi++) {
        var bAge = (((fx.phase / (Math.PI * 2)) + bi * 0.13) % 1 + 1) % 1;
        var bAng = (bi / 8) * Math.PI * 2;
        var bPx = model.bounds.center[0] + 0.15 + Math.cos(bAng) * 0.35 * bAge;
        var bPy = Math.max(0.02, 0.05 + (0.48 + (bi % 2) * 0.18) * bAge - 0.65 * bAge * bAge);
        var bPz = model.bounds.center[2] + Math.sin(bAng) * 0.32 * bAge;
        var bp = projectPoint([bPx, bPy, bPz]);
        var bRad = Math.max(2.0, (1 - bAge * 0.6) * 4.5 * ms);
        ctx.fillStyle = (bi % 2 === 0) ? 'rgba(92, 58, 32, 0.92)' : 'rgba(146, 102, 54, 0.85)';
        ctx.fillRect(bp.sx - bRad, bp.sy - bRad, bRad * 2, bRad * 1.6);
      }
    } else if (fx.kind === 'swim_bubbles') {
      // Rising aquatic bubbles for fish & cells
      var bs = scale / 140;
      for (var sb = 0; sb < 6; sb++) {
        var st = (((fx.phase * 0.32) + sb * 0.17) % 1 + 1) % 1;
        var bpt = projectPoint([model.bounds.center[0] - 0.15 - st * 0.55 + (sb % 3) * 0.22, model.bounds.center[1] + st * 0.85, ((sb % 3) - 1) * 0.18]);
        var br = (2.2 + (sb % 3) * 1.4) * bs;
        ctx.strokeStyle = 'rgba(224, 242, 254, ' + ((1 - st) * 0.72).toFixed(2) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bpt.sx, bpt.sy, br, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (fx.kind === 'attack_gore' && fx.intensity > 0.06) {
      // Dramatic ivory-gold horn-thrust crescent arcs & sparks bursting off the twin horn tips!
      var tipPos = deformVertexWithPose(model.pivots.hornTip || [1.45, 2.35, 0], 'head', model.pivots, pose);
      var tp = projectPoint(tipPos);
      var alpha = clamp(fx.intensity * 0.95, 0, 1);
      var arcR = (28 + fx.intensity * 26) * (scale / 140);
      ctx.strokeStyle = 'rgba(254, 243, 199, ' + alpha.toFixed(2) + ')';
      ctx.lineWidth = Math.max(2, 3.8 * (scale / 140));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(tp.sx, tp.sy, arcR, Math.PI * 0.62, Math.PI * 1.42);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 191, 36, ' + (alpha * 0.82).toFixed(2) + ')';
      ctx.lineWidth = Math.max(1.4, 2.4 * (scale / 140));
      ctx.beginPath();
      ctx.arc(tp.sx - arcR * 0.28, tp.sy, arcR * 1.22, Math.PI * 0.68, Math.PI * 1.36);
      ctx.stroke();

      // Spark shards
      for (var s = 0; s < 5; s++) {
        var ang = Math.PI * (0.72 + s * 0.16);
        var r1 = arcR * 0.75, r2 = arcR * (1.28 + (s % 2) * 0.25);
        ctx.beginPath();
        ctx.moveTo(tp.sx + Math.cos(ang) * r1, tp.sy + Math.sin(ang) * r1);
        ctx.lineTo(tp.sx + Math.cos(ang) * r2, tp.sy + Math.sin(ang) * r2);
        ctx.stroke();
      }
    } else if (fx.kind === 'sleep_zzz') {
      // Peaceful floating Z z z drifting slowly upward from the resting head!
      var headPos = deformVertexWithPose(model.pivots.head, 'head', model.pivots, pose);
      var hp = projectPoint([headPos[0] + 0.15, headPos[1] + 0.28, headPos[2]]);
      var zs = scale / 140;
      ctx.font = 'bold ' + Math.round(14 * zs) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (var z = 0; z < 3; z++) {
        var zt = (((fx.phase * 0.24) + z * 0.33) % 1 + 1) % 1;
        var alphaZ = Math.sin(zt * Math.PI) * 0.92;
        var ox = Math.sin(zt * Math.PI * 2 + z) * 9 * zs + zt * 14 * zs;
        var oy = -zt * 54 * zs;
        var scZ = 0.72 + zt * 0.55;
        ctx.save();
        ctx.translate(hp.sx + ox, hp.sy + oy);
        ctx.scale(scZ, scZ);
        ctx.fillStyle = 'rgba(241, 245, 249, ' + alphaZ.toFixed(2) + ')';
        ctx.strokeStyle = 'rgba(30, 41, 59, ' + (alphaZ * 0.75).toFixed(2) + ')';
        ctx.lineWidth = 2.4;
        ctx.strokeText('Z', 0, 0);
        ctx.fillText('Z', 0, 0);
        ctx.restore();
      }
    } else if (fx.kind === 'fly_wind' || fx.kind === 'glide_wind') {
      // Sweeping 3D aerodynamic wind-stream ribbons trailing past flying/gliding wingtips!
      var ws = scale / 140;
      var isGl = (fx.kind === 'glide_wind');
      var streakCount = isGl ? 4 : 6;
      ctx.lineCap = 'round';
      for (var w = 0; w < streakCount; w++) {
        var wt = (((fx.phase * 0.55) + w * (1 / streakCount)) % 1 + 1) % 1;
        var sideZ = (w % 2 === 0 ? -1 : 1) * (0.45 + (w % 3) * 0.28) * (model.sizeScale || 1.0);
        var wY = (model.pivots.body[1] + pose.bodyOffset[1]) + ((w % 3) - 1) * 0.22;
        var xStart = model.bounds.center[0] + 0.55 - wt * 1.95;
        var xEnd = xStart - (isGl ? 0.58 : 0.42);
        var p1 = projectPoint([xStart, wY, sideZ]);
        var p2 = projectPoint([xEnd, wY - (isGl ? 0.04 : 0.08), sideZ]);
        var wAlpha = Math.sin(wt * Math.PI) * (isGl ? 0.52 : 0.62);
        ctx.strokeStyle = 'rgba(241, 245, 249, ' + wAlpha.toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.2, (isGl ? 2.2 : 1.7) * ws);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }
    } else if (fx.kind === 'run_dust') {
      // Golden savanna dust clouds trailing behind galloping hooves!
      var hindBase = [model.pivots.leg_bl[0] - 0.18, 0.05, 0];
      var rs = scale / 140;
      for (var rd = 0; rd < 5; rd++) {
        var rt = (((fx.phase / (Math.PI * 2)) + rd * 0.20) % 1 + 1) % 1;
        var dp = projectPoint([hindBase[0] - rt * 0.75, 0.04 + rt * 0.26, ((rd % 3) - 1) * 0.18]);
        var dRad = (4 + rt * 9) * rs;
        ctx.fillStyle = 'rgba(186, 152, 74, ' + ((1 - rt) * 0.45).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(dp.sx, dp.sy, dRad, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (fx.kind === 'drink_ripples') {
      // Expanding crystal-blue water ripples beneath the drinking snout
      var hPosD = deformVertexWithPose(model.pivots.head || [0.7, 0.6, 0], 'head', model.pivots, pose);
      var dp0 = projectPoint([hPosD[0] + 0.22, 0.01, hPosD[2]]);
      var drs = scale / 140;
      for (var ri = 0; ri < 3; ri++) {
        var ageR = (((fx.phase * 0.45) + ri * 0.33) % 1 + 1) % 1;
        ctx.strokeStyle = 'rgba(125, 211, 252, ' + ((1 - ageR) * 0.72).toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.2, 2.0 * drs);
        ctx.beginPath();
        ctx.ellipse(dp0.sx, dp0.sy, (10 + ageR * 36) * drs, (4 + ageR * 13) * drs, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (fx.kind === 'roar_rings') {
      // Expanding golden-amber sonic call rings pulsing outward from the roaring head!
      var hPosR = deformVertexWithPose(model.pivots.head || [0.7, 1.4, 0], 'head', model.pivots, pose);
      var rp0 = projectPoint([hPosR[0] + 0.32, hPosR[1] + 0.16, hPosR[2]]);
      var rrs = scale / 140;
      for (var rri = 0; rri < 3; rri++) {
        var ageRr = (((fx.phase * 0.55) + rri * 0.33) % 1 + 1) % 1;
        ctx.strokeStyle = 'rgba(251, 191, 36, ' + ((1 - ageRr) * 0.80 * (fx.intensity || 1)).toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.4, (2.8 - ageRr * 1.4) * rrs);
        ctx.beginPath();
        ctx.arc(rp0.sx, rp0.sy, (10 + ageRr * 42) * rrs, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (fx.kind === 'play_notes') {
      // Joyful floating sparkle particles during Play animation
      var hPosP = deformVertexWithPose(model.pivots.head || [0.6, 1.2, 0], 'head', model.pivots, pose);
      var prs = scale / 140;
      for (var pi = 0; pi < 4; pi++) {
        var ageP = (((fx.phase * 0.35) + pi * 0.25) % 1 + 1) % 1;
        var pp = projectPoint([hPosP[0] + (pi - 1.5) * 0.18, hPosP[1] + 0.22 + ageP * 0.55, hPosP[2] + Math.sin(ageP * 6 + pi) * 0.14]);
        var pr = (3.0 + (1 - ageP) * 2.5) * prs;
        ctx.fillStyle = (pi % 2 === 0 ? 'rgba(253, 224, 71, ' : 'rgba(110, 231, 183, ') + ((1 - ageP) * 0.85).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(pp.sx, pp.sy, Math.max(1.5, pr), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  var AnimationEngine = {
    ANIMATIONS: ANIMATIONS,
    BODY_PATTERNS: BODY_PATTERNS,
    applyBodyPatternToMesh: applyBodyPatternToMesh,
    computePose: computeAnimationPose,
    deformVertex: deformVertexWithPose
  };

  // Reusable scratch buffers for zero-GC 60fps Canvas 2D software projection (100% identical visuals!)
  var _vCap = 0;
  var _vStamp = null, _vBone = null;
  var _vWx = null, _vWy = null, _vWz = null;
  var _vSx = null, _vSy = null, _vPz = null;
  var _renderSeq = 0;
  var _triPool = [];
  var _triDraw = [];

  function ensureScratchVerts(n) {
    if (n <= _vCap) return;
    _vCap = Math.max(n + 256, _vCap * 2, 2048);
    _vStamp = new Int32Array(_vCap);
    _vBone = new Array(_vCap);
    _vWx = new Float32Array(_vCap);
    _vWy = new Float32Array(_vCap);
    _vWz = new Float32Array(_vCap);
    _vSx = new Float32Array(_vCap);
    _vSy = new Float32Array(_vCap);
    _vPz = new Float32Array(_vCap);
  }

  var AnimalRenderer = {
    /**
     * Projects and flat-shades a CreatureModel onto any HTML5 Canvas 2D context.
     * Supports all animations ('idle', 'walking', 'running', 'digging',
     * 'attacking', 'eating', 'sleeping', 'burrowing', 'flying', 'gliding'),
     * 3D camera yaw/pitch/fov, directional flat shading, closed eyelids, action FX,
     * wireframe, and seam-highlight debug!
     */
    renderCreatureToCanvas: function (ctx, model, opts) {
      var o = opts || {};
      var mesh = model.mesh;
      var verts = mesh.vertices;
      var faces = mesh.faces;

      var cx = o.cx !== undefined ? o.cx : (ctx.canvas ? ctx.canvas.width * 0.5 : 256);
      var cy = o.cy !== undefined ? o.cy : (ctx.canvas ? ctx.canvas.height * 0.78 : 360);
      var scale = o.scale !== undefined ? o.scale : 135;
      var yaw = o.yaw !== undefined ? o.yaw : 2.68;
      var pitch = o.pitch !== undefined ? o.pitch : 0.34;
      var fov = o.fov !== undefined ? o.fov : 9.0;
      var phase = o.phase || 0;
      var highlightSeams = !!o.highlightSeamBridges;
      var wireframe = !!o.wireframe;

      var pose = computeAnimationPose(o.animation, phase, model, o);
      var eyelidCol = (model.palette && (model.palette.brow || model.palette.crown)) || '#7a462d';

      var centerX = model.bounds.center[0];
      var centerZ = model.bounds.center[2];

      var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      var cosP = Math.cos(pitch), sinP = Math.sin(pitch);

      var sunDir = v3Norm(o.sunDir || [0.48, 0.76, -0.44]);
      var sunX = sunDir[0], sunY = sunDir[1], sunZ = sunDir[2];

      function projectPoint(pt) {
        var x = pt[0] - centerX;
        var y = pt[1];
        var z = pt[2] - centerZ;

        var rx = x * cosY - z * sinY;
        var rz = x * sinY + z * cosY;

        var ry = y * cosP - rz * sinP;
        var rz2 = y * sinP + rz * cosP;

        var persp = fov > 0 ? (fov / (fov - rz2)) : 1;
        return {
          sx: cx + rx * scale * persp,
          sy: cy - ry * scale * persp,
          z: rz2,
          vx: rx, vy: ry, vz: rz2
        };
      }

      // Ground contact shadow ellipse (tracks root X lunge and airborne gallop scale!)
      if (o.groundShadow !== false) {
        var shP = projectPoint([centerX + pose.bodyOffset[0] * 0.85, 0.01, centerZ + pose.bodyOffset[2] * 0.85]);
        var shRx = (model.bounds.size[0] * 0.56) * scale * pose.shadowScale[0];
        var shRy = (model.bounds.size[0] * 0.24) * scale * (0.45 + Math.abs(sinP) * 0.75) * pose.shadowScale[1];
        if (shRx > 0.2 && shRy > 0.2) {
          ctx.save();
          ctx.fillStyle = o.shadowColor || 'rgba(42, 34, 20, 0.34)';
          ctx.beginPath();
          ctx.ellipse(shP.sx, shP.sy, shRx, shRy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Per-vertex transform + projection cache: deforms & projects each shared vertex ONCE with ZERO allocations!
      ensureScratchVerts(verts.length);
      _renderSeq = (_renderSeq + 1) | 0;
      if (_renderSeq <= 0) { _renderSeq = 1; _vStamp.fill(0); }
      var seq = _renderSeq;
      var pivots = model.pivots;

      function ensureVert(vIdx, bone) {
        if (_vStamp[vIdx] === seq && _vBone[vIdx] === bone) return;
        deformVertexInto(verts[vIdx], bone, pivots, pose, _defOut);
        var wx = _defOut[0], wy = _defOut[1], wz = _defOut[2];
        var x = wx - centerX;
        var z = wz - centerZ;
        var rx = x * cosY - z * sinY;
        var rz = x * sinY + z * cosY;
        var ry = wy * cosP - rz * sinP;
        var rz2 = wy * sinP + rz * cosP;
        var persp = fov > 0 ? (fov / (fov - rz2)) : 1;
        _vWx[vIdx] = wx; _vWy[vIdx] = wy; _vWz[vIdx] = wz;
        _vSx[vIdx] = cx + rx * scale * persp;
        _vSy[vIdx] = cy - ry * scale * persp;
        _vPz[vIdx] = rz2;
        _vStamp[vIdx] = seq;
        _vBone[vIdx] = bone;
      }

      // Build animated flat-shaded triangle list into pooled objects (zero GC allocations per frame!)
      var drawCount = 0;
      var cullThresh = o.fastMode ? -0.25 : -0.001;
      var doCull = o.backfaceCull !== false;
      var clipY = pose.burrowClipY;
      var eyesClosed = !!pose.eyesClosed;

      for (var i = 0; i < faces.length; i++) {
        var f = faces[i];
        if (eyesClosed && f.zone === 'eye_glint') continue;

        var ia = f.a, ib = f.b, ic = f.c, fb = f.bone;
        ensureVert(ia, fb);
        ensureVert(ib, fb);
        ensureVert(ic, fb);

        var way = _vWy[ia], wby = _vWy[ib], wcy = _vWy[ic];
        if (clipY !== null && way < clipY && wby < clipY && wcy < clipY) continue;

        var sax = _vSx[ia], say = _vSy[ia];
        var sbx = _vSx[ib], sby = _vSy[ib];
        var scx = _vSx[ic], scy = _vSy[ic];

        var cross2D = (sbx - sax) * (scy - say) - (sby - say) * (scx - sax);
        if (doCull && cross2D >= cullThresh) continue;

        var wax = _vWx[ia], waz = _vWz[ia];
        var e1x = _vWx[ib] - wax, e1y = wby - way, e1z = _vWz[ib] - waz;
        var e2x = _vWx[ic] - wax, e2y = wcy - way, e2z = _vWz[ic] - waz;
        var nx = e1y * e2z - e1z * e2y;
        var ny = e1z * e2x - e1x * e2z;
        var nz = e1x * e2y - e1y * e2x;
        var nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= nLen; ny /= nLen; nz /= nLen;

        var baseCol = (eyesClosed && f.zone === 'eye_iris') ? eyelidCol : f.color;
        var shadeCol;

        if (highlightSeams && f.isSeam) {
          shadeCol = '#22d3ee';
        } else if (f.unlit && !eyesClosed) {
          shadeCol = baseCol;
        } else {
          var ndl = nx * sunX + ny * sunY + nz * sunZ;
          var skyBounce = ny * 0.5 + 0.5;
          if (skyBounce < 0) skyBounce = 0; else if (skyBounce > 1) skyBounce = 1;
          var light = 0.65 + (ndl > 0 ? ndl * 0.44 : ndl * 0.10) + skyBounce * 0.14;
          if (f.spec > 0 && !eyesClosed && ndl > 0.35) {
            light += Math.pow(ndl, 6) * f.spec * 0.55;
          }
          if (light < 0.48) light = 0.48; else if (light > 1.26) light = 1.26;
          if (!f._rgb || baseCol !== f._rgbHex) {
            f._rgb = hexToRgb(baseCol);
            f._rgbHex = baseCol;
            f._shadeLut = new Array(25);
          }
          var lBin = ((light - 0.48) * 30.7692) | 0;
          if (lBin < 0) lBin = 0; else if (lBin > 24) lBin = 24;
          shadeCol = f._shadeLut[lBin];
          if (!shadeCol) {
            var qLight = 0.48 + lBin * 0.0325;
            var fr = (f._rgb[0] * qLight) | 0; if (fr > 255) fr = 255;
            var fg = (f._rgb[1] * qLight) | 0; if (fg > 255) fg = 255;
            var fbl = (f._rgb[2] * qLight) | 0; if (fbl > 255) fbl = 255;
            shadeCol = 'rgb(' + fr + ',' + fg + ',' + fbl + ')';
            f._shadeLut[lBin] = shadeCol;
          }
        }

        var alpha = (f.alpha !== undefined) ? f.alpha : 1.0;
        var avgZ = (_vPz[ia] + _vPz[ib] + _vPz[ic]) * 0.333333;
        if (f.zone === 'eye_glint') avgZ += 0.012;
        else if (f.zone === 'eye_iris') avgZ += 0.006;
        if (alpha < 0.99) avgZ += 0.35;

        var slot = _triPool[drawCount];
        if (!slot) {
          slot = { ax: 0, ay: 0, bx: 0, by: 0, cx: 0, cy: 0, z: 0, color: '', alpha: 1, isSeam: false };
          _triPool[drawCount] = slot;
        }
        slot.ax = sax; slot.ay = say;
        slot.bx = sbx; slot.by = sby;
        slot.cx = scx; slot.cy = scy;
        slot.z = avgZ;
        slot.color = shadeCol;
        slot.alpha = alpha;
        slot.isSeam = f.isSeam;
        _triDraw[drawCount] = slot;
        drawCount++;
      }
      _triDraw.length = drawCount;
      _triDraw.sort(function (a, b) { return a.z - b.z; });

      var doAntiSeamStroke = !wireframe && !o.fastMode && scale >= 44;
      ctx.save();
      if (wireframe || doAntiSeamStroke) ctx.lineJoin = 'round';
      var lastAlpha = -1;
      var lastFill = '';
      for (var d = 0; d < drawCount; d++) {
        var tri = _triDraw[d];
        if (tri.alpha !== lastAlpha) {
          ctx.globalAlpha = tri.alpha;
          lastAlpha = tri.alpha;
        }
        if (tri.color !== lastFill) {
          ctx.fillStyle = tri.color;
          lastFill = tri.color;
        }
        ctx.beginPath();
        ctx.moveTo(tri.ax, tri.ay);
        ctx.lineTo(tri.bx, tri.by);
        ctx.lineTo(tri.cx, tri.cy);
        ctx.fill();

        if (wireframe) {
          ctx.closePath();
          ctx.strokeStyle = tri.isSeam ? 'rgba(34,211,238,0.85)' : 'rgba(15,23,42,0.35)';
          ctx.lineWidth = tri.isSeam ? 1.1 : 0.7;
          ctx.stroke();
        } else if (doAntiSeamStroke && tri.alpha >= 0.99) {
          ctx.closePath();
          ctx.strokeStyle = tri.color;
          ctx.lineWidth = 0.65;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1.0;
      ctx.restore();

      // Render 3D world-space animation effects (dirt clods, attack arcs, grass, Zzz, run dust)
      if (o.showAnimFx !== false && o.actionFx !== false && pose.fx) {
        renderAnimationFx(ctx, model, pose, projectPoint, scale);
      }

      return {
        animation: pose.animation,
        trianglesDrawn: drawCount,
        totalTriangles: faces.length,
        seamTriangles: model.seamReport ? model.seamReport.bridgeTriangles : 0
      };
    }
  };

  // ==========================================================================
  // 11. WAVEFRONT .OBJ EXPORTER & GENESIS ENGINE 3D ADAPTER
  // ==========================================================================
  function exportMeshToOBJ(mesh, name) {
    var lines = ['# Exported from AnimalModels.js (' + (name || 'creature') + ')'];
    lines.push('o ' + String(name || 'creature').replace(/\s+/g, '_'));
    for (var i = 0; i < mesh.vertices.length; i++) {
      var v = mesh.vertices[i];
      lines.push('v ' + v[0].toFixed(5) + ' ' + v[1].toFixed(5) + ' ' + v[2].toFixed(5));
    }
    for (var f = 0; f < mesh.faces.length; f++) {
      var fc = mesh.faces[f];
      lines.push('f ' + (fc.a + 1) + ' ' + (fc.b + 1) + ' ' + (fc.c + 1));
    }
    return lines.join('\n');
  }

  /**
   * Drop-in adapter for genesis_engine_3d_planetary_evolutionary_sandbox.html!
   * Call `AnimalModels.renderForGenesisEngine(gCtx, dna, cx, cy, scale, yaw, pitch, phase, atkTimer, cMeta)`
   * whenever `dna.sporeModel` is attached to a Genesis Engine creature.
   */
  function renderForGenesisEngine(gCtx, dna, cx, cy, scale, yaw, pitch, phase, atkTimer, cMeta) {
    var model = (dna && dna.sporeModel) ? dna.sporeModel : getCachedReferenceCreature();
    var ageScale = (cMeta && cMeta.ageScale) ? cMeta.ageScale : 1.0;
    var s = scale * (dna && dna.size ? dna.size : 1.0) * ageScale * 15.5;
    var anim = (cMeta && cMeta.animation) ? cMeta.animation
             : (cMeta && cMeta.sleeping) ? 'sleeping'
             : (atkTimer > 0) ? 'attacking'
             : (cMeta && cMeta.digging) ? 'digging'
             : (cMeta && cMeta.grazing) ? 'eating'
             : (cMeta && cMeta.running) ? 'running'
             : 'walking';
    return AnimalRenderer.renderCreatureToCanvas(gCtx, model, {
      cx: cx,
      cy: cy + s * 0.42,
      scale: s,
      yaw: yaw !== undefined ? yaw : 2.68,
      pitch: pitch !== undefined ? clamp(pitch, -0.5, 0.85) : 0.34,
      phase: phase || 0,
      animation: anim,
      atkTimer: atkTimer || 0,
      groundShadow: true
    });
  }

  function createGenesisDnaFromModel(model) {
    var m = model || buildReferenceCreature();
    return {
      name: m.name,
      habitat: 'land',
      diet: 'herbivore',
      size: 1.45,
      legs: 4,
      hue: 217,
      sat: 28,
      light: 40,
      accentHue: 22,
      bodyProfile: 'giraffe_tall',
      sporeModel: m,
      partCount: m.parts.length,
      seamReport: m.seamReport
    };
  }

  var _cachedRef = null;
  function getCachedReferenceCreature() {
    if (!_cachedRef) _cachedRef = buildReferenceCreature();
    return _cachedRef;
  }

  // ==========================================================================
  // 12. PUBLIC EXPORTS
  // ==========================================================================
  return {
    version: '2.1.0',
    ANIMATIONS: ANIMATIONS,
    BODY_PATTERNS: BODY_PATTERNS,
    applyBodyPatternToMesh: applyBodyPatternToMesh,
    EVOLUTION_STAGES: EVOLUTION_STAGES,
    getStageInfo: getStageInfo,
    isModeAllowedInStage: isModeAllowedInStage,
    isBodyValidForMode: isBodyValidForMode,
    AnimationEngine: AnimationEngine,
    PartCatalog: PartCatalog,
    CustomParts: CustomParts,
    PRESET_PART_DEFS: PRESET_PART_DEFS,
    GapFiller: GapFiller,
    SporeCreatureBuilder: SporeCreatureBuilder,
    AnimalRenderer: AnimalRenderer,
    renderCreatureToCanvas: AnimalRenderer.renderCreatureToCanvas,
    FEATURED_PARTS: FEATURED_PARTS,
    generateRandomPalette: generateRandomPalette,
    buildReferenceCreature: buildReferenceCreature,
    buildReferenceMammal: buildReferenceMammal,
    buildReferenceFish: buildReferenceFish,
    buildReferenceInsect: buildReferenceInsect,
    // === EXTRA PRESETS EXPORTS (SAFE TO REMOVE) ===
    buildReferencePuffer: buildReferencePuffer,
    buildReferenceCroc: buildReferenceCroc,
    buildReferencePlume: buildReferencePlume,
    // === END EXTRA PRESETS EXPORTS ===
    // === SECRET PRESET EXPORTS (SAFE TO REMOVE) ===
    buildReferenceSurveyor: buildReferenceSurveyor,
    // === END SECRET PRESET EXPORTS ===
    // === NEW REPTILE / SHELL / TONGUE / PRESET EXPORTS (SAFE TO REMOVE) ===
    SHELL_TYPES: SHELL_TYPES,
    buildReferenceReefProwler: buildReferenceReefProwler,
    buildReferenceBirchGrazer: buildReferenceBirchGrazer,
    buildReferenceFlameReptile: buildReferenceFlameReptile,
    // === END NEW PRESET EXPORTS ===
    generateSporeCreature: generateSporeCreature,
    generateForStage: generateForStage,
    exportMeshToOBJ: exportMeshToOBJ,
    renderForGenesisEngine: renderForGenesisEngine,
    createGenesisDnaFromModel: createGenesisDnaFromModel,
    get REFERENCE_CREATURE() { return getCachedReferenceCreature(); }
  };
}));
