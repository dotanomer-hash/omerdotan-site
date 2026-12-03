// LOCAL ONLY (2026-11-18, the second building): THE GROUND OUTDOORS - grass, roads and paving with the sun and the shadows.
// Called by dress-plan.js (plan.ground, plan.outdoor). His words: "its also include outdoor - sky, grass, terrain plants. shadows."
// The terrain of a Revit model is a few big triangles with no light layout, so:
//   - its LIGHT is one flat picture over the site (ground.<set>.json + .png, baked by bake_any.py 'ground': sun, sky, the
//     shadow of the building, of the neighbours and of everything the dressing placed);
//   - its FINISH is chosen per Revit material of each triangle (plan.ground.finishes: grass, asphalt, paving ...), a picture
//     laid by the world's x / z, turned as the plan says.
// A copy of the terrain's triangles carries both (never the pack's geometry); the pack's own terrain mesh is switched off
// while the copy is shown. window.__dressGroundAt(x, z) = the ground's height, slope and finish there.
// THE PLANTS (plan.outdoor): spots come from a fixed rule (a hash, the same on every load) inside the site (the floors'
// footprint + a margin); every spot is asked the list 'ground_item' (law D1) - is there ground, is it the ground this plant
// grows on, is it flat enough, is it clear of the building and of everything in the model (an obstacle map of every model
// triangle above the ground, 0.5 m cells), is it clear of the other plants, does the baked light reach it.
(function () {
  'use strict';
  // PLAN.colourOnF (2026-12-02): the '~f' material takes the plan's colour (over its detail picture, divided by the picture's mean)
  // BEFORE it paints anything - the paint system copies the material when it paints a mesh, and a copy made white stays white
  function colourF(PLAN, id) { if (!PLAN.colourOnF) return; var pm = (PLAN.materials || []).filter(function (m) { return m.id === id; })[0]; if (!pm || !pm.detail) return;
    var m = window.WMPaint.materialFor(id + '~f'); if (!m) return; if (pm.tint) { m.color.set(pm.tint); m.needsUpdate = true; return; }   // a tint = the colour under the picture
    m.color.set(pm.color).multiplyScalar(1 / (pm.detailMean || 1));
    m.color.r = Math.min(1, m.color.r); m.color.g = Math.min(1, m.color.g); m.color.b = Math.min(1, m.color.b); m.needsUpdate = true; }
  function h01(n, k) { var h = (Math.imul(n | 0, 2654435761) + Math.imul(k | 0, 40503)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489917) >>> 0; h ^= h >>> 16; return h / 4294967296; }
  window.__dressGround = function (PLAN) {
    var WM = window.WM, T = WM.THREE, G = PLAN.ground, Q = window.__dressQ, out = { made: [], light: false }; if (!G) return out;
    var MATS = (WM.pack.manifest && WM.pack.manifest.materials) || [], q = new URLSearchParams(location.search), set = (q.get('set') || '').replace(/[^a-z0-9_-]/gi, '');
    var base = '../Packs/' + q.get('pack') + '/', lm = null, ltex = null;
    try { var gx = window.__dressGet(base + 'ground.' + set + '.json'); if (gx.status === 200) lm = JSON.parse(gx.text); } catch (e) {}
    var nTri = 0; (G.cats || ['Topography']).forEach(function (cat) { var mesh = WM.pack.meshes.get(cat); if (mesh) WM.pack.elements.forEach(function (el) { if (el.mesh === cat) nTri += el.triCount; }); });
    // LAW D1, the list 'ground_finish': no baked light picture = no answer = the terrain is left as the model draws it
    // A SITE WITH NO TERRAIN (2026-11-24, the WS house: the lawns, the paving and the pool are Revit FLOORS): the plan says
    // ground.cats = [] - there is no terrain to copy, so its question is not asked; the site's floors below are still dressed
    var noTerrain = Array.isArray(G.cats) && !G.cats.length;
    if (Q && !noTerrain) { var res = Q.ask('ground_finish', { given: { has_ground: nTri, has_light: !!lm }, all: true }, {}); if (!res.ok) { Q.refuse('the ground', 'ground_finish', 'the site', 1, {}, res); out.refused = res.failed; return out; } Q.record('the ground', 'the site', res, [0, 0, 0]); }
    if (lm) { ltex = new T.TextureLoader().load(base + lm.file + '?v=' + Date.now()); ltex.flipY = false; ltex.colorSpace = T.SRGBColorSpace; ltex.channel = 1; ltex.wrapS = ltex.wrapT = T.ClampToEdgeWrapping; ltex.generateMipmaps = true; out.light = true; }
    // G.openLight = [r, g, b]: the ground outside the baked picture takes the light of open ground (it was black to the horizon)
    function openLight(m, c) { var ob = m.onBeforeCompile, ok = m.customProgramCacheKey; m.onBeforeCompile = function (sh, r) { if (ob) ob.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#ifdef USE_LIGHTMAP\n { vec2 oq = abs(vLightMapUv - 0.5); float ol = max(irradiance.r, irradiance.g); float ow = max(smoothstep(0.485, 0.498, max(oq.x, oq.y)), 1.0 - smoothstep(0.02, 0.12, ol)); irradiance = mix(irradiance, vec3(' + c.map(function (v) { return (+v).toFixed(3); }).join(',') + '), ow); }\n#endif'); }; m.customProgramCacheKey = function () { return (ok ? ok.call(m) : '') + 'open'; }; }
    var H = [], HF = [];                                       // every ground triangle + its finish, for the height under a point
    (G.cats || ['Topography']).forEach(function (cat) {
      var mesh = WM.pack.meshes.get(cat); if (!mesh) return; var pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.getIndex(), by = {};
      WM.pack.elements.forEach(function (el) { if (el.mesh !== cat) return; var t = el.triStart;
        function fin(name) { for (var i = 0; i < G.finishes.length; i++) if (G.finishes[i].ids && G.finishes[i].ids.indexOf(el.id) >= 0) return G.finishes[i]; for (i = 0; i < G.finishes.length; i++) if (!G.finishes[i].ids && new RegExp(G.finishes[i].match, 'i').test(name || '')) return G.finishes[i]; return G.finishes[G.finishes.length - 1]; }
        var runs = el.mats && el.mats.length ? el.mats : [[el.triCount, -1]];
        runs.forEach(function (r) { var f = fin(r[1] >= 0 ? (MATS[r[1]] || {}).name : ''), b = by[f.finish] || (by[f.finish] = { f: f, P: [], U1: [], U0: [] });
          for (var j = 0; j < r[0]; j++) { var v = [0, 1, 2].map(function (k) { var i = idx ? idx.getX((t + j) * 3 + k) : (t + j) * 3 + k; return [pos.getX(i), pos.getY(i), pos.getZ(i)]; });
            var up = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]); if (up < 0) { var s = v[1]; v[1] = v[2]; v[2] = s; }   // every ground triangle faces up
            H.push(v[0][0], v[0][1], v[0][2], v[1][0], v[1][1], v[1][2], v[2][0], v[2][1], v[2][2]); HF.push(f.finish);
            // G.steep: the steep sides of a terrain (the edge of a raised garden) are a stone kerb, not stretched grass
            var b = by[f.finish], stp = false; if (G.steep) { var ex = v[1][0] - v[0][0], ey = v[1][1] - v[0][1], ez = v[1][2] - v[0][2], gx = v[2][0] - v[0][0], gy2 = v[2][1] - v[0][1], gz = v[2][2] - v[0][2], nx = ey * gz - ez * gy2, ny = ez * gx - ex * gz, nz = ex * gy2 - ey * gx; stp = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1) < 0.55; if (stp) b = by[G.steep] || (by[G.steep] = { f: { finish: G.steep }, P: [], U1: [], U0: [] }); }
            v.forEach(function (p) { b.P.push(p[0], p[1] + (f.lift || 0), p[2]); var tm = f.texM || 2, a = (f.turn || 0) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
              if (stp) b.U0.push((p[0] + p[2]) / tm, p[1] / tm); else b.U0.push((p[0] * c + p[2] * sn) / tm, (-p[0] * sn + p[2] * c) / tm);
              if (lm) b.U1.push((p[0] - lm.box[0]) / (lm.box[2] - lm.box[0]), (p[2] - lm.box[1]) / (lm.box[3] - lm.box[1])); else b.U1.push(0.5, 0.5); }); }
          t += r[0]; }); });
      Object.keys(by).forEach(function (id) { var b = by[id], pm = (PLAN.materials || []).filter(function (m) { return m.id === id; })[0] || {}, ge = new T.BufferGeometry();
        ge.setAttribute('position', new T.BufferAttribute(new Float32Array(b.P), 3)); ge.setAttribute('uv', new T.BufferAttribute(new Float32Array(b.U0), 2)); ge.setAttribute('uv1', new T.BufferAttribute(new Float32Array(b.U1), 2)); ge.computeVertexNormals();
        // the paint system's own material (the plan's colour over its detail picture, laid by the world's x / y / z); '~p' = this copy's own
        var m = window.WMPaint.materialFor(id + '~p'); m.side = T.DoubleSide;
        if (ltex) { m.lightMap = ltex; m.lightMapIntensity = lm.scale * lm.exposure; m.envMapIntensity = 0; if ('specularIntensity' in m) m.specularIntensity = 0; } m.needsUpdate = true; if (G.openLight && ltex) openLight(m, G.openLight);
        var o = new T.Mesh(ge, m); o.name = 'dress-ground:' + cat + ':' + id; o.userData.notPack = true; o.userData.dressPlan = true; o.frustumCulled = false; o.matrixAutoUpdate = false; o.matrix.copy(mesh.matrixWorld); WM.scene.add(o);
        out.made.push({ cat: cat, finish: id, tris: b.P.length / 9 }); });
      mesh.visible = false; mesh.userData.dressHidden = true;       // the copy is shown in its place (a switch, never a change of the pack)
    });
    // THE GENERATED GROUND (2026-11-24, helsinki 16 - a model with NO terrain at all: its two basements stood bare over an empty
    // world). plan.ground.plane = { y, box: [x0, z0, x1, z1], rects: [{ finish, rect }], finish }: one flat plane at street level.
    // Each rect takes its finish where no EARLIER rect lies (first match wins - the entrance path before the garden it crosses);
    // the rest of the box takes 'finish'. Exact rectangles, never a grid: the edges are the plan's (read from the site plan).
    // Lit by the same baked picture as a terrain (bake_any.py bakes the same plane as 'GroundPlane'). Asked 'ground_finish' too.
    if (G.plane) { var GP = G.plane, gy = GP.y, regs = [], done = [];
      var sub = function (a, b) { if (b[0] >= a[2] || b[2] <= a[0] || b[1] >= a[3] || b[3] <= a[1]) return [a]; var r = [];
        if (b[1] > a[1]) r.push([a[0], a[1], a[2], b[1]]); if (b[3] < a[3]) r.push([a[0], b[3], a[2], a[3]]);
        var za = Math.max(a[1], b[1]), zb = Math.min(a[3], b[3]); if (b[0] > a[0]) r.push([a[0], za, b[0], zb]); if (b[2] < a[2]) r.push([b[2], za, a[2], zb]); return r; };
      var clip = function (a) { return [Math.max(Math.min(a[0], a[2]), GP.box[0]), Math.max(Math.min(a[1], a[3]), GP.box[1]), Math.min(Math.max(a[0], a[2]), GP.box[2]), Math.min(Math.max(a[1], a[3]), GP.box[3])]; };
      (GP.rects || []).concat([{ finish: GP.finish, rect: GP.box }]).forEach(function (r) { var parts = [clip(r.rect)];
        done.forEach(function (d) { var nx = []; parts.forEach(function (p) { nx = nx.concat(sub(p, d)); }); parts = nx; });
        // a rect with NO finish is a hole (the plot: its own Revit floors - lawns, decks, the parking ramp - are the ground there)
        parts.forEach(function (p) { if (r.finish && p[2] - p[0] > 1e-3 && p[3] - p[1] > 1e-3) regs.push({ finish: r.finish, rect: p, lift: r.lift || 0 }); }); done.push(clip(r.rect)); });
      if (Q) { var rg = Q.ask('ground_finish', { given: { has_ground: regs.length * 2, has_light: !!lm }, all: true }, {});
        if (!rg.ok) { Q.refuse('the generated ground', 'ground_finish', 'the site', 1, {}, rg); out.refused = rg.failed; return out; } Q.record('the generated ground', 'the site', rg, [0, gy, 0]); }
      // A SLOPED STREET (2026-11-30, Snowdon Towers: one storey stepping -1.80 / -1.05 / 0.00): plane.slope = [per m along x,
      // per m along z] about plane.at = [x, z] - the reader fits it to the street-door sills. A plane stays a plane, so two
      // triangles per rect are still exact. No slope = flat at y, as before.
      var SL = GP.slope || [0, 0], AT = GP.at || [0, 0], hAt = function (x, z) { return gy + SL[0] * (x - AT[0]) + SL[1] * (z - AT[1]); };
      var byF = {}; regs.forEach(function (R) { var b = byF[R.finish] || (byF[R.finish] = { P: [], U0: [], U1: [] }), p = R.rect;
        [[p[0], p[1]], [p[0], p[3]], [p[2], p[3]], [p[0], p[1]], [p[2], p[3]], [p[2], p[1]]].forEach(function (c, ci) {
          b.P.push(c[0], hAt(c[0], c[1]) + R.lift, c[1]); b.U0.push(c[0] / 2, c[1] / 2); if (lm) b.U1.push((c[0] - lm.box[0]) / (lm.box[2] - lm.box[0]), (c[1] - lm.box[1]) / (lm.box[3] - lm.box[1])); else b.U1.push(0.5, 0.5);
          if (ci % 3 === 2) { var o9 = b.P.length - 9; for (var k = 0; k < 9; k++) H.push(b.P[o9 + k]); HF.push(R.finish); } }); });
      Object.keys(byF).forEach(function (id) { var b = byF[id], pm = (PLAN.materials || []).filter(function (m) { return m.id === id; })[0] || {}, ge = new T.BufferGeometry();
        ge.setAttribute('position', new T.BufferAttribute(new Float32Array(b.P), 3)); ge.setAttribute('uv', new T.BufferAttribute(new Float32Array(b.U0), 2)); ge.setAttribute('uv1', new T.BufferAttribute(new Float32Array(b.U1), 2)); ge.computeVertexNormals();
        var m = window.WMPaint.materialFor(id + '~p'); m.side = T.DoubleSide; if (pm.tint) m.color.set(pm.tint);
        if (ltex) { m.lightMap = ltex; m.lightMapIntensity = lm.scale * lm.exposure; m.envMapIntensity = 0; if ('specularIntensity' in m) m.specularIntensity = 0; } m.needsUpdate = true;
        var o = new T.Mesh(ge, m); o.name = 'dress-ground:plane:' + id; o.userData.notPack = true; o.userData.dressPlan = true; o.frustumCulled = false; o.receiveShadow = true; WM.scene.add(o);
        out.made.push({ cat: 'plane', finish: id, tris: b.P.length / 9 }); }); }
    // THE SITE'S OWN FLOORS (plan.ground.site): a Revit model draws its lawn, parking, pavements and flower beds as FLOOR elements
    // and names them (type 'lawn - parking', material 'Site - Grass' ...). Each takes the finish of the first rule its type or
    // material names match - painted by the viewer's own paint (it keeps the element's baked light) - and its upward faces join
    // the ground a plant can stand on.
    if (G.site && G.site.length) { var fmesh = WM.pack.meshes.get('Floors'), fpos = fmesh && fmesh.geometry.getAttribute('position'), fidx = fmesh && fmesh.geometry.getIndex(), groups = {}; out.site = {};
      if (fpos) WM.pack.elements.forEach(function (el) { if (el.mesh !== 'Floors') return; var key = (el.type || '') + ' | ' + (el.mats || []).map(function (r) { return (MATS[r[1]] || {}).name || ''; }).join(' | '), rule = null;
        // a rule may name the very ELEMENTS (ids - the reader's outdoor judgement, 2026-11-30 Snowdon: a type name also caught the
        // parking slab) or a pattern on 'type | material names'
        for (var i = 0; i < G.site.length && !rule; i++) if (G.site[i].ids ? G.site[i].ids.indexOf(el.id) >= 0 : new RegExp(G.site[i].match, 'i').test(key)) rule = G.site[i]; if (!rule) return;
        (groups[rule.finish] = groups[rule.finish] || []).push(el.id); out.site[rule.finish] = (out.site[rule.finish] || 0) + 1;
        for (var t = el.triStart; t < el.triStart + el.triCount; t++) { var v = [0, 1, 2].map(function (k) { var vi = fidx ? fidx.getX(t * 3 + k) : t * 3 + k; return [fpos.getX(vi), fpos.getY(vi), fpos.getZ(vi)]; });
          var n0 = (v[1][1] - v[0][1]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][1] - v[0][1]), n1 = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]), n2 = (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[1][1] - v[0][1]) * (v[2][0] - v[0][0]);
          // its flat faces, EITHER WINDING (2026-11-30, Snowdon: the lawns and roof turf are mirrored - their tops face 'down' by
          // vertex order, so no lawn joined the ground and the lawn became an obstacle round every tree). The bottom faces come
          // too; the ground under a point is the HIGHEST face there, so they never win.
          if (Math.abs(n1) / (Math.hypot(n0, n1, n2) || 1) < 0.7) continue;
          H.push(v[0][0], v[0][1], v[0][2], v[1][0], v[1][1], v[1][2], v[2][0], v[2][1], v[2][2]); HF.push(rule.finish); } });
      // a finish with a 'tint' (2026-11-24, the WS house's lawn): the paint system draws a detail picture on WHITE - the lawn read
      // grey (measured: colour ffffff under the grass picture); the tint is the colour under the picture
      Object.keys(groups).forEach(function (id) { var pmt = (PLAN.materials || []).filter(function (m) { return m.id === id; })[0]; if (pmt && pmt.tint) { var mt = window.WMPaint.materialFor(id + '~f'); if (mt) mt.color.set(pmt.tint); } else colourF(PLAN, id);
        try { WM.applyOp({ type: 'material.set', elementIds: groups[id], materialId: id + '~f' }); } catch (e) { console.error('[dress] site finish failed', id, e); } }); }
    // DECKS (2026-12-02, the Soldiers Club court): a walking surface modelled as a Generic Model (the teak deck 'דק') lies
    // 0.4 m over the outdoor floor the reader found under it. plan.ground.decks = [{ ids, finish }] - its upward faces join the
    // ground, so a person or a plant on the court stands ON the deck, not in it. Nothing is painted here (the rules paint it).
    window.__dressDeckIds = []; (G.decks || []).forEach(function (dk) { if (!dk.lightOnly) window.__dressDeckIds = window.__dressDeckIds.concat(dk.ids); });   // the indoor floor map takes them too (dress-questions.js)
    // 12-03 (his "i stuck behind doors cant move"): the WALKER stands on a deck too and never bumps into it (engine: WM.extraFloorIds)
    if (window.__dressDeckIds.length) { WM.extraFloorIds = new Set(window.__dressDeckIds); if (WM.__resetColliders) WM.__resetColliders(); }
    (G.decks || []).forEach(function (dk) { if (dk.lightOnly) return; WM.pack.elements.forEach(function (el) { if (dk.ids.indexOf(el.id) < 0) return; var mesh = WM.pack.meshes.get(el.mesh); if (!mesh) return;
      var dp = mesh.geometry.getAttribute('position'), di = mesh.geometry.getIndex();
      for (var t = el.triStart; t < el.triStart + el.triCount; t++) { var v = [0, 1, 2].map(function (k) { var vi = di ? di.getX(t * 3 + k) : t * 3 + k; return [dp.getX(vi), dp.getY(vi), dp.getZ(vi)]; });
        var n0 = (v[1][1] - v[0][1]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][1] - v[0][1]), n1 = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]), n2 = (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[1][1] - v[0][1]) * (v[2][0] - v[0][0]);
        if (Math.abs(n1) / (Math.hypot(n0, n1, n2) || 1) < 0.7) continue;
        H.push(v[0][0], v[0][1], v[0][2], v[1][0], v[1][1], v[1][2], v[2][0], v[2][1], v[2][2]); HF.push(dk.finish); } }); });
    // THE DECK'S OWN LIGHT (2026-12-02): dk.light = the name of its baked picture (bake_any 'deck' mode -> deck_<name>.<set>.json).
    // A copy of its TOP faces, 3 mm above, carries the deck finish with that picture laid flat over its box - so the canopy's stripes
    // and the shadows of the chairs fall on the deck. The finish material is COPIED (its own light), coloured from the plan.
    (G.decks || []).forEach(function (dk) { if (!dk.light) return; var dj = null;
      try { var gx2 = window.__dressGet(base + 'deck_' + dk.light + '.' + set + '.json'); if (gx2.status === 200) dj = JSON.parse(gx2.text); } catch (e) {}
      if (!dj) { out.deckLight = 'no picture deck_' + dk.light + '.' + set; return; }
      var P = [], U1 = [], U0 = [], top = -1e9, tri = [];
      WM.pack.elements.forEach(function (el) { if (dk.ids.indexOf(el.id) < 0) return; var mesh = WM.pack.meshes.get(el.mesh); if (!mesh) return;
        var dp = mesh.geometry.getAttribute('position'), di = mesh.geometry.getIndex();
        for (var t = el.triStart; t < el.triStart + el.triCount; t++) { var v = [0, 1, 2].map(function (k) { var vi = di ? di.getX(t * 3 + k) : t * 3 + k; return [dp.getX(vi), dp.getY(vi), dp.getZ(vi)]; });
          var n0 = (v[1][1] - v[0][1]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][1] - v[0][1]), n1 = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]), n2 = (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[1][1] - v[0][1]) * (v[2][0] - v[0][0]);
          if (Math.abs(n1) / (Math.hypot(n0, n1, n2) || 1) < 0.7) continue; if (n1 < 0) { var sw = v[1]; v[1] = v[2]; v[2] = sw; }
          tri.push(v); v.forEach(function (p) { if (p[1] > top) top = p[1]; }); } });
      tri.forEach(function (v) { if ((v[0][1] + v[1][1] + v[2][1]) / 3 < top - 0.012) return;
        v.forEach(function (p) { P.push(p[0], p[1] + 0.003, p[2]); U0.push(p[0] / 2, p[2] / 2); U1.push((p[0] - dj.box[0]) / (dj.box[2] - dj.box[0]), (p[2] - dj.box[1]) / (dj.box[3] - dj.box[1])); }); });
      var ge = new T.BufferGeometry(); ge.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); ge.setAttribute('uv', new T.BufferAttribute(new Float32Array(U0), 2)); ge.setAttribute('uv1', new T.BufferAttribute(new Float32Array(U1), 2)); ge.computeVertexNormals();
      var pm = (PLAN.materials || []).filter(function (m) { return m.id === dk.finish; })[0] || {}, m = window.WMPaint.materialFor(dk.finish + '~p').clone();
      if (pm.tint) m.color.set(pm.tint); else if (pm.color) { m.color.set(pm.color).multiplyScalar(1 / (pm.detailMean || 1)); m.color.r = Math.min(1, m.color.r); m.color.g = Math.min(1, m.color.g); m.color.b = Math.min(1, m.color.b); }
      var dt = new T.TextureLoader().load(base + dj.file + '?v=' + Date.now()); dt.flipY = false; dt.colorSpace = T.SRGBColorSpace; dt.channel = 1; dt.wrapS = dt.wrapT = T.ClampToEdgeWrapping;
      m.lightMap = dt; m.lightMapIntensity = dj.scale * dj.exposure; m.envMapIntensity = 0; if ('specularIntensity' in m) m.specularIntensity = 0; m.polygonOffset = true; m.polygonOffsetUnits = -4; m.needsUpdate = true;
      var o = new T.Mesh(ge, m); o.name = 'dress-deck:' + dk.light; o.userData.notPack = true; o.userData.dressPlan = true; o.frustumCulled = false; WM.scene.add(o);
      out.deckLight = (out.deckLight || 0) + P.length / 9; });
    // the ground under a point: the highest ground triangle there
    var HB = new Float32Array(H), nT = HB.length / 9, cells = {}, big = [], CS = 4;
    for (var t = 0; t < nT; t++) { var o9 = t * 9, x0 = Math.min(HB[o9], HB[o9 + 3], HB[o9 + 6]), x1 = Math.max(HB[o9], HB[o9 + 3], HB[o9 + 6]), z0 = Math.min(HB[o9 + 2], HB[o9 + 5], HB[o9 + 8]), z1 = Math.max(HB[o9 + 2], HB[o9 + 5], HB[o9 + 8]);
      if (x1 - x0 > 400 || z1 - z0 > 400) { big.push(t); continue; }
      for (var gi = Math.floor(x0 / CS); gi <= Math.floor(x1 / CS); gi++) for (var gk = Math.floor(z0 / CS); gk <= Math.floor(z1 / CS); gk++) { var key = gi + ',' + gk; (cells[key] = cells[key] || []).push(t); } }
    function tryTri(ti, x, z, best) { var o = ti * 9, ax = HB[o], az = HB[o + 2], bx = HB[o + 3], bz = HB[o + 5], cx = HB[o + 6], cz = HB[o + 8], den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (den > -1e-12 && den < 1e-12) return best;
      var l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, l3 = 1 - l1 - l2; if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) return best;
      var y = l1 * HB[o + 1] + l2 * HB[o + 4] + l3 * HB[o + 7]; if (best && y <= best.y) return best;
      var e1y = HB[o + 4] - HB[o + 1], e2y = HB[o + 7] - HB[o + 1], n0 = e1y * (cz - az) - (bz - az) * e2y, n1 = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), n2 = (bx - ax) * e2y - e1y * (cx - ax), ln = Math.hypot(n0, n1, n2) || 1;
      return { y: y, slope: Math.acos(Math.min(1, Math.abs(n1) / ln)) * 180 / Math.PI, tri: ti, finish: HF[ti] }; }
    window.__dressGroundAt = function (x, z) { var best = null, list = cells[Math.floor(x / CS) + ',' + Math.floor(z / CS)], i;
      if (list) for (i = 0; i < list.length; i++) best = tryTri(list[i], x, z, best); for (i = 0; i < big.length; i++) best = tryTri(big[i], x, z, best); return best; };
    window.__dressGroundBox = lm ? lm.box : null; window.__dressGroundTris = HB; window.__dressGroundFins = HF.slice();
    // where one finish lies (the box of its triangles): a plant that grows on that finish only is tried there
    window.__dressGroundFinishBox = function (fins) { var b = null; for (var t = 0; t < nT; t++) { if (fins.indexOf(HF[t]) < 0) continue; for (var k = 0; k < 3; k++) { var px = HB[t * 9 + k * 3], pz = HB[t * 9 + k * 3 + 2];
      if (!b) b = [px, pz, px, pz]; else { if (px < b[0]) b[0] = px; if (pz < b[1]) b[1] = pz; if (px > b[2]) b[2] = px; if (pz > b[3]) b[3] = pz; } } } return b; };
    console.log('[dress] ground: ' + JSON.stringify(out));
    return out;
  };

  window.__dressOutdoor = function (PLAN) {
    var WM = window.WM, Q = window.__dressQ, S = window.__dressShared, GA = window.__dressGroundAt, list = PLAN.outdoor, log = { placed: {}, refused: {} }, out = [];
    if (!list || !Q || !S || !GA) { console.error('[dress] outdoor: no ground / no question engine - by law D1 nothing is planted'); return null; }
    var SIZES = S.SIZES, G = PLAN.ground || {}, GC = G.cats || ['Topography'], LB = window.__dressGroundBox, A = PLAN.outdoorSite || (LB ? { box: LB.map(function (v, i) { return v + (i < 2 ? 2 : -2); }) } : { cat: 'Floors', pad: 14 });   // the site = where the ground's light was baked
    // THE SITE: the footprint of the building's floors + a margin (the plan may give a box instead)
    var site = A.box; if (!site) { var fm = WM.pack.meshes.get(A.cat), fp = fm && fm.geometry.getAttribute('position'); if (!fp) return null; site = [1e9, 1e9, -1e9, -1e9];
      for (var i = 0; i < fp.count; i++) { var fx = fp.getX(i), fz = fp.getZ(i); if (fx < site[0]) site[0] = fx; if (fx > site[2]) site[2] = fx; if (fz < site[1]) site[1] = fz; if (fz > site[3]) site[3] = fz; }
      site = [site[0] - A.pad, site[1] - A.pad, site[2] + A.pad, site[3] + A.pad]; }
    // THE ARCHITECT'S OWN POINTS (o.at) are always inside the map (2026-11-30, Snowdon: 11 street lamps on the street fronts stood
    // outside the site box, so 'clear' had no cell to read and every try failed); 3 m of margin for the nudges and the footprint
    site = site.slice(); list.forEach(function (o) { (o.at || []).forEach(function (p) { site[0] = Math.min(site[0], p[0] - 3); site[1] = Math.min(site[1], p[1] - 3); site[2] = Math.max(site[2], p[0] + 3); site[3] = Math.max(site[3], p[1] + 3); }); });
    // THE OBSTACLE MAP: every model triangle that is above the ground (not the terrain itself, not what lies under it) marks the
    // 0.5 m cells it stands over; then the distance of every cell to the nearest marked one.
    var C = 0.5, nx = Math.ceil((site[2] - site[0]) / C), nz = Math.ceil((site[3] - site[1]) / C), occ = new Uint8Array(nx * nz), t0 = performance.now(), nMark = 0;
    // EACH CELL AGAINST ITS OWN GROUND (2026-11-30, Snowdon): a triangle blocks a cell when it rises above THAT cell's ground and
    // starts less than 3 m over it. Judged at the triangle's own centre, the street under it made the furniture of every floor an
    // obstacle on the roof garden 17 m higher, and a canopy two floors up an obstacle in the park. No ground at the cell = blocked.
    var GCY = new Float32Array(nx * nz); for (var gk2 = 0; gk2 < nz; gk2++) for (var gi2 = 0; gi2 < nx; gi2++) { var gg = GA(site[0] + (gi2 + 0.5) * C, site[1] + (gk2 + 0.5) * C); GCY[gk2 * nx + gi2] = gg ? gg.y : NaN; }
    var mTop = 0, mBot = 0;
    // HEIGHT AT THE CELL (2026-12-02, the Soldiers Club ring walk): plan.ground.heightAtCell judges the triangle's OWN height
    // where it crosses the cell (yLo..yHi), not its highest corner - a long SLOPED floor (the walk runs -1.7 .. +1.0 m) is the
    // ground itself, and judged by its top corner it blocked its whole length (every walker refused). Off = the old test.
    var HAC = !!(G.heightAtCell);
    function mark(x, z, yLo, yHi) { var ci = Math.floor((x - site[0]) / C), ck = Math.floor((z - site[1]) / C); if (ci < 0 || ck < 0 || ci >= nx || ck >= nz) return; var c = ck * nx + ci, gy = GCY[c];
      var top = HAC ? yHi : mTop, bot = HAC ? yLo : mBot;
      if (gy !== gy || (top > gy + 0.08 && bot < gy + 3.0)) occ[c] = 1; }
    // A FLAT THIN PIECE (an element at most 10 cm thick: a tree grate, a drain cover, a mat) is in nobody's way (2026-11-30, Snowdon:
    // every honey-locust stands in a grate that is a hole in the lawn - the grate read 0.6 m above the slab under the hole)
    var thin = {}; WM.pack.elements.forEach(function (el) { var b = el.bbox; if (!b || b.max[1] - b.min[1] > 0.1 || !el.triCount) return; var a = thin[el.mesh] || (thin[el.mesh] = []); a.push([el.triStart, el.triStart + el.triCount]); });
    WM.pack.meshes.forEach(function (mesh, cat) { if (GC.indexOf(cat) >= 0 || !mesh.geometry) return; var pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.getIndex(); if (!pos) return;
      var n = idx ? idx.count / 3 : pos.count / 3, v = [0, 0, 0, 0, 0, 0, 0, 0, 0], skip = new Uint8Array(n); (thin[cat] || []).forEach(function (r) { for (var q = r[0]; q < Math.min(n, r[1]); q++) skip[q] = 1; });
      for (var t = 0; t < n; t++) { if (skip[t]) continue; for (var k = 0; k < 3; k++) { var vi = idx ? idx.getX(t * 3 + k) : t * 3 + k; v[k * 3] = pos.getX(vi); v[k * 3 + 1] = pos.getY(vi); v[k * 3 + 2] = pos.getZ(vi); }
        var x0 = Math.min(v[0], v[3], v[6]), x1 = Math.max(v[0], v[3], v[6]), z0 = Math.min(v[2], v[5], v[8]), z1 = Math.max(v[2], v[5], v[8]); if (x1 < site[0] || x0 > site[2] || z1 < site[1] || z0 > site[3]) continue;
        mTop = Math.max(v[1], v[4], v[7]); mBot = Math.min(v[1], v[4], v[7]);       // under the ground, lying on it or high over it: judged per cell (mark)
        nMark++;
        for (var e = 0; e < 3; e++) { var a = e * 3, b = ((e + 1) % 3) * 3, len = Math.hypot(v[b] - v[a], v[b + 2] - v[a + 2]), st = Math.max(1, Math.ceil(len / (C * 0.5)));
          for (var s = 0; s <= st; s++) { var ya = v[a + 1] + (v[b + 1] - v[a + 1]) * Math.max(0, s - 0.5) / st, yb = v[a + 1] + (v[b + 1] - v[a + 1]) * Math.min(st, s + 0.5) / st;
            mark(v[a] + (v[b] - v[a]) * s / st, v[a + 2] + (v[b + 2] - v[a + 2]) * s / st, Math.min(ya, yb), Math.max(ya, yb)); } }
        if (x1 - x0 > C || z1 - z0 > C) { var den = (v[5] - v[8]) * (v[0] - v[6]) + (v[6] - v[3]) * (v[2] - v[8]); if (den > -1e-9 && den < 1e-9) continue;
          for (var px = Math.floor((x0 - site[0]) / C); px <= Math.floor((x1 - site[0]) / C); px++) for (var pz = Math.floor((z0 - site[1]) / C); pz <= Math.floor((z1 - site[1]) / C); pz++) {
            var cx = site[0] + (px + 0.5) * C, cz = site[1] + (pz + 0.5) * C, l1 = ((v[5] - v[8]) * (cx - v[6]) + (v[6] - v[3]) * (cz - v[8])) / den, l2 = ((v[8] - v[2]) * (cx - v[6]) + (v[0] - v[6]) * (cz - v[8])) / den;
            if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) { var yc = l1 * v[1] + l2 * v[4] + (1 - l1 - l2) * v[7]; mark(cx, cz, yc, yc); } } } } });
    var D = new Float32Array(nx * nz), INF = 1e6, x, z, d;
    for (i = 0; i < nx * nz; i++) D[i] = occ[i] ? 0 : INF;
    for (z = 0; z < nz; z++) for (x = 0; x < nx; x++) { i = z * nx + x; d = D[i]; if (x > 0) d = Math.min(d, D[i - 1] + 1); if (z > 0) { d = Math.min(d, D[i - nx] + 1); if (x > 0) d = Math.min(d, D[i - nx - 1] + 1.414); if (x < nx - 1) d = Math.min(d, D[i - nx + 1] + 1.414); } D[i] = d; }
    for (z = nz - 1; z >= 0; z--) for (x = nx - 1; x >= 0; x--) { i = z * nx + x; d = D[i]; if (x < nx - 1) d = Math.min(d, D[i + 1] + 1); if (z < nz - 1) { d = Math.min(d, D[i + nx] + 1); if (x < nx - 1) d = Math.min(d, D[i + nx + 1] + 1.414); if (x > 0) d = Math.min(d, D[i + nx - 1] + 1.414); } D[i] = d; }
    function clearAt(px, pz) { var ci = Math.floor((px - site[0]) / C), ck = Math.floor((pz - site[1]) / C); return ci >= 0 && ck >= 0 && ci < nx && ck < nz ? D[ck * nx + ci] * C : null; }
    // the UP-facing triangles of some finishes, with their running area (a plant is drawn ON its own ground - see 'ON ITS OWN GROUND')
    var HB = window.__dressGroundTris, HFS = window.__dressGroundFins || [], OTC = {};
    function onTris(fins) { var key = fins.join('|'); if (OTC[key] !== undefined) return OTC[key]; var tri = [], cum = [], tot = 0;
      for (var q = 0; q < HFS.length; q++) { if (fins.indexOf(HFS[q]) < 0) continue; var o9 = q * 9, ux = HB[o9 + 3] - HB[o9], uz = HB[o9 + 5] - HB[o9 + 2], vx = HB[o9 + 6] - HB[o9], vz = HB[o9 + 8] - HB[o9 + 2], ar = Math.abs(ux * vz - uz * vx) / 2;
        if (ar < 1e-4) continue; tot += ar; tri.push(q); cum.push(tot); }
      return (OTC[key] = tri.length ? { tri: tri, cum: cum, total: tot } : null); }
    var mapMs = Math.round(performance.now() - t0), placed = [], grows = (G.finishes || []).length ? G.finishes[G.finishes.length - 1].finish : null;
    function ok(it) { log.placed[it] = (log.placed[it] || 0) + 1; } function no(it, why) { var k = it + ': ' + why; log.refused[k] = (log.refused[k] || 0) + 1; }
    // PEOPLE ON THE STREET (2026-12-01, Snowdon - his words "make it much more vivid with many people"): the walking questions and
    // the street_person list, measured on THIS ground (the walk map of a level knows only Revit floors - a sidewalk of the generated
    // ground is not one). o.how 'walk': a route of the planner's, tried as given and moved sideways (0.4 m steps, up to 1.2 m); the
    // walker follows the ground's height as it goes (dress-objects.js walk.onGround). o.how 'stand': at the planner's points (nudged
    // up to 1.5 m) or in a box; o.face = the point the person looks at (a group facing its middle); o.who may be a list.
    function streetPerson(o, oi) { var on = o.on || [grows], whoOf = function (i) { return Array.isArray(o.who) ? o.who[(i + (o.seed || 0)) % o.who.length] : o.who; };
      if (o.how === 'walk') { var base = o.route, dx = base[1][0] - base[0][0], dz = base[1][1] - base[0][1], lr = Math.hypot(dx, dz) || 1, qx = -dz / lr, qz = dx / lr, got = null, lastW = null, triedW = 0, who = whoOf(0);
        [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2].forEach(function (off) { if (got) return; var pts = base.map(function (q) { return [+(q[0] + qx * off).toFixed(2), +(q[1] + qz * off).toFixed(2)]; }), len = 0, onG = 0, tot = 0, free = true, near = 99;
          for (var k = 1; k < pts.length; k++) { var A = pts[k - 1], B = pts[k], l = Math.hypot(B[0] - A[0], B[1] - A[1]); len += l;
            for (var d = 0; d <= l; d += 0.25) { var x = A[0] + (B[0] - A[0]) * d / l, z = A[1] + (B[1] - A[1]) * d / l, g = GA(x, z), cl = clearAt(x, z); tot++;
              if (g && on.indexOf(g.finish) >= 0 && g.slope < 8) onG++; if (cl == null || cl < 0.35) free = false;
              placed.forEach(function (q) { var dd = Math.hypot(q.x - x, q.z - z) - q.r - 0.25; if (dd < near) near = dd; }); } }
          var rw = Q.ask('walking_person', { given: { route_long: +len.toFixed(1), route_on_floor: +(onG / Math.max(1, tot)).toFixed(3), route_free: free, apart: +near.toFixed(2) }, all: true }, {});
          triedW++; lastW = rw; if (rw.ok) got = { pts: pts, res: rw, off: off }; });
        if (!got) { Q.refuse(who, 'walking_person', 'street route ' + JSON.stringify(base), triedW, {}, lastW); return no(who, 'no lane of the street route passes'); }
        var g0 = GA(got.pts[0][0], got.pts[0][1]);
        out.push({ file: '../people/' + who + '.glb', pos: [got.pts[0][0], g0.y, got.pts[0][1]], quat: S.yawQ(0), scale: [1, 1, 1], person: true, walk: { pts: got.pts, speed: o.speed || 0.8, onGround: true } });
        Q.record(who, 'street route' + (got.off ? ' moved ' + got.off + ' m' : ''), got.res, [got.pts[0][0], g0.y, got.pts[0][1]]); return ok(who); }
      for (var i = 0; i < (o.at ? o.at.length : (o.count || 1)); i++) { var done = false, last = null, tried = 0, tally = {}, w = whoOf(i);
        for (var tr = 0; tr < 40 && !done; tr++) { var seed = (oi + 1) * 7919 + i * 97 + tr * 13 + (o.seed || 0) * 31, x, z;
          if (o.at) { var rr = tr === 0 ? 0 : 0.3 + 1.2 * h01(seed, 5), aa = h01(seed, 6) * Math.PI * 2; x = o.at[i][0] + rr * Math.cos(aa); z = o.at[i][1] + rr * Math.sin(aa); }
          else { var bb = o.box || site; x = bb[0] + h01(seed, 1) * (bb[2] - bb[0]); z = bb[1] + h01(seed, 2) * (bb[3] - bb[1]); }
          var g = GA(x, z), cl = clearAt(x, z), gap = 99; placed.forEach(function (q) { var dd = Math.hypot(q.x - x, q.z - z) - q.r - 0.25; if (dd < gap) gap = dd; });
          var r = Q.ask('street_person', { given: { on_ground: !!g, its_ground: !!g && on.indexOf(g.finish) >= 0, not_steep: g ? +g.slope.toFixed(1) : null, elbow_room: cl == null ? 0 : +cl.toFixed(2),
            apart: +gap.toFixed(2), in_light: !LB || (x > LB[0] + 1 && x < LB[2] - 1 && z > LB[1] + 1 && z < LB[3] - 1) }, all: true }, {});
          tried++; last = r; if (!r.ok) { tally[r.failed] = (tally[r.failed] || 0) + 1; continue; }
          var yaw = o.face ? Math.atan2(o.face[0] - x, o.face[1] - z) : (o.yaw != null ? o.yaw * Math.PI / 180 : h01(seed, 4) * Math.PI * 2);
          out.push({ file: '../people/' + w + '.glb', pos: [x, g.y, z], quat: S.yawQ(yaw), scale: [1, 1, 1], person: true }); placed.push({ x: x, z: z, r: 0.25 });
          Q.record(w, 'the street', r, [x, g.y, z]); ok(w); done = true; }
        if (!done) { Q.refuse(w, 'street_person', 'the street', tried, tally, last); no(w, 'no spot passes: ' + Object.keys(tally).sort(function (a, b) { return tally[b] - tally[a]; })[0]); } } }
    list.forEach(function (o, oi) { if (o.how === 'walk' || o.how === 'stand') return streetPerson(o, oi); var s = SIZES[o.item], nodes = o.nodes || (o.node ? [o.node] : [null]), on = o.on || [grows], fb = o.on && window.__dressGroundFinishBox ? window.__dressGroundFinishBox(on) : null;
      var bx = o.box || (fb ? [Math.max(fb[0], site[0]), Math.max(fb[1], site[1]), Math.min(fb[2], site[2]), Math.min(fb[3], site[3])] : site);
      if (!s) { Q.refuse(o.item, 'ground_item', 'the site', 0, { no_model: 1 }); return no(o.item, 'no such model'); }
      // o.at (2026-11-24, helsinki 16): the architect's own points (his 2D tree symbols) - each point is tried where it is drawn, then
      // nudged up to 1.2 m by the same fixed rule; every try is asked the same list. No point = the scattered spots as before.
      for (var n = 0; n < (o.at ? o.at.length : (o.count || 1)); n++) { var done = false, tally = {}, last = null, tried = 0, node = nodes[(n + (o.seed || 0)) % nodes.length], ss = node && s.nodes && s.nodes[node] ? s.nodes[node] : s;
        for (var tr = 0; tr < 40 && !done; tr++) { var seed = (oi + 1) * 100003 + n * 61 + tr * 7 + (o.seed || 0) * 13, px = bx[0] + h01(seed, 1) * (bx[2] - bx[0]), pz = bx[1] + h01(seed, 2) * (bx[3] - bx[1]);
          // ON ITS OWN GROUND (2026-11-30, Snowdon: the lawns and beds are ~5% of a box that spans the building, so 40 random tries
          // missed them): with 'on' and no box, the spot is drawn on a triangle of that finish, chosen by area
          if (!o.at && !o.box && onTris(on)) { var OT = onTris(on), r0 = h01(seed, 1) * OT.total, lo = 0, hi = OT.cum.length - 1;
            while (lo < hi) { var mid = (lo + hi) >> 1; if (OT.cum[mid] < r0) lo = mid + 1; else hi = mid; }
            var tb = OT.tri[lo] * 9, u1 = h01(seed, 2), u2 = h01(seed, 7); if (u1 + u2 > 1) { u1 = 1 - u1; u2 = 1 - u2; }
            px = HB[tb] + u1 * (HB[tb + 3] - HB[tb]) + u2 * (HB[tb + 6] - HB[tb]); pz = HB[tb + 2] + u1 * (HB[tb + 5] - HB[tb + 2]) + u2 * (HB[tb + 8] - HB[tb + 2]); }
          if (o.at) { var rr = tr === 0 ? 0 : 0.25 + 0.95 * h01(seed, 5), aa = h01(seed, 6) * Math.PI * 2; px = o.at[n][0] + rr * Math.cos(aa); pz = o.at[n][1] + rr * Math.sin(aa); }
          var sc = (o.scaleMin || o.scale || 1) + h01(seed, 3) * ((o.scaleMax || o.scale || 1) - (o.scaleMin || o.scale || 1)), rad = Math.max(ss.max[0] - ss.min[0], ss.max[2] - ss.min[2]) / 2 * sc * (o.foot || 0.6), hgt = (ss.max[1] - ss.min[1]) * sc;
          var g = GA(px, pz), cl = clearAt(px, pz), gap = 99; placed.forEach(function (q) { var dd = Math.hypot(q.x - px, q.z - pz) - q.r - rad; if (dd < gap) gap = dd; });
          var res = Q.ask('ground_item', { given: { on_ground: !!g, its_ground: !!g && on.indexOf(g.finish) >= 0, not_steep: g ? +g.slope.toFixed(1) : null, clear: cl != null && cl - rad >= (o.keep || 0.5),
            near_enough: o.within == null ? true : (cl != null && cl <= o.within), apart: +(gap - (o.apart || 0)).toFixed(2), in_light: !LB || (px > LB[0] + 1 && px < LB[2] - 1 && pz > LB[1] + 1 && pz < LB[3] - 1) }, all: true }, {});
          tried++; last = res; if (!res.ok) { tally[res.failed] = (tally[res.failed] || 0) + 1; continue; }
          var it = { file: o.item + '/' + o.item + '.gltf', pos: [px, g.y - (o.sink || 0) * hgt + 0.01, pz], quat: S.yawQ(o.yaw != null ? o.yaw * Math.PI / 180 : h01(seed, 4) * Math.PI * 2), scale: [sc, sc, sc], outdoor: true }; if (node) it.node = node;   // o.yaw: a bench faces the street. The node line sat INSIDE this comment until 2026-11-30 (Snowdon): every one-node item drew the whole model (a shrub = 4 shrubs)
          out.push(it); placed.push({ x: px, z: pz, r: rad }); Q.record(o.item, 'the site', res, [px, g.y, pz]); ok(o.item); done = true; }
        if (!done) { Q.refuse(o.item, 'ground_item', 'the site', tried, tally, last); no(o.item, 'no spot passes: ' + Object.keys(tally).sort(function (a, b) { return tally[b] - tally[a]; })[0]); } } });
    S.load(out); window.__dressOutdoorItems = out;      // what was planted (2026-11-24: the trees are baked into the ground's light from this list)
    var rep = { site: site.map(function (v) { return +v.toFixed(1); }), cells: nx * nz, marked: nMark, mapMs: mapMs, placed: log.placed, refused: log.refused };
    window.__dressOutdoorMap = { site: site, C: C, nx: nx, nz: nz, occ: occ, dist: D, placed: placed };
    console.log('[dress] outdoor: ' + JSON.stringify(rep));
    return rep;
  };
  // THE SHELL BY REVIT NAMES (plan.shell, 2026-11-19 - his words: "the external walls along the cafeteria are a stone wall ...
  // railing is glass"): a wall, a railing or any element of the building takes a finish when its Revit TYPE NAME matches the
  // rule (a wall type 'block wall clad in stone'), or when enough of its triangles carry a Revit MATERIAL that matches
  // ('stone cladding' on 699 of 703). Painted by the viewer's own paint: the element keeps its baked light.
  // finish = a plan material; paint = an entry of the viewer's library as it is (clear glass).
  window.__dressShell = function (PLAN) { var WM = window.WM, MATS = (WM.pack.manifest && WM.pack.manifest.materials) || [], out = [];
    (PLAN.shell || []).forEach(function (r) { var ids = [], tm = r.typeMatch ? new RegExp(r.typeMatch, 'i') : null, mm = r.matMatch ? new RegExp(r.matMatch, 'i') : null, byType = 0, byMat = 0;
      // r.context (2026-12-02, the Soldiers Club's neighbours): only the CONTEXT elements (the massing around the site), every one of them
      WM.pack.elements.forEach(function (el) { if (el.cat !== r.cat && el.mesh !== r.cat) return; if (r.context && !el.context) return; var ok = r.context && !tm && !mm ? true : !!tm && tm.test(el.type || el.name || ''); if (ok) byType++;
        if (!ok && mm && el.mats && el.mats.length) { var hit = 0, all = 0; el.mats.forEach(function (run) { all += run[0]; if (run[1] >= 0 && mm.test((MATS[run[1]] || {}).name || '')) hit += run[0]; }); ok = all > 0 && hit / all >= (r.share || 0.5); if (ok) byMat++; }
        if (ok) ids.push(el.id); });
      if (!r.paint) colourF(PLAN, r.finish);
      var id = r.paint || (r.finish + '~f'); if (ids.length) { try { WM.applyOp({ type: 'material.set', elementIds: ids, materialId: id }); } catch (e) { console.error('[dress] shell finish failed', id, e); } }
      out.push({ cat: r.cat, finish: r.paint || r.finish, elements: ids.length, byType: byType, byMaterial: byMat }); });
    console.log('[dress] shell: ' + JSON.stringify(out)); return out; };
})();
