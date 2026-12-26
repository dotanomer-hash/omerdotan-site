// LOCAL ONLY (2026-12-26, the flat). His words: "the mullions (frames of the windows) always white aluminium, not glass or transparent".
// Measured: the viewer draws a whole window as ONE see-through material, frame included. Here every triangle of a window, a curtain
// panel, a mullion or a glazed door whose Revit material is NOT glass gets a solid copy on top, in the plan's frame material,
// carrying that corner's baked light. plan.frames = { color, rough, metal, env }. No plan.frames = nothing happens.
(function () {
  'use strict';
  window.__dressFrames = function (PLAN) {
    var WM = window.WM, THREE = WM.THREE, P = PLAN.frames, out = { elements: 0, triangles: 0 }; if (!P) return out;
    var names = ((WM.pack.manifest && WM.pack.manifest.materials) || []).map(function (m) { return String(m.name || ''); });
    function isGlass(i) { return /glass|זכוכית/i.test(names[i] || ''); }
    var by = {};
    WM.pack.elements.forEach(function (el) {
      if (!/^(Windows|Curtain Panels|Curtain Wall Mullions|Mullions|Doors)$/.test(el.cat) || !el.mats || !el.mats.length) return;
      if (PLAN.level != null && String(el.level || '').indexOf(PLAN.level) < 0) return;
      var hasGlass = el.mats.some(function (r) { return isGlass(r[1]); });
      if (el.cat === 'Doors' && !hasGlass) return;                       // a plain door keeps its own paint
      var t = el.triStart, list = by[el.mesh || el.cat] || (by[el.mesh || el.cat] = []), n0 = list.length;
      el.mats.forEach(function (r) { if (!isGlass(r[1])) for (var i = 0; i < r[0]; i++) list.push(t + i); t += r[0]; });
      if (list.length > n0) out.elements++;
    });
    Object.keys(by).forEach(function (cat) {
      var D = WM.pack.meshes.get(cat), tris = by[cat]; if (!D || !tris.length) return;
      var pos = D.geometry.getAttribute('position'), idx = D.geometry.getIndex(), col = D.geometry.getAttribute('color');
      var Pp = new Float32Array(tris.length * 9), C = col ? new Float32Array(tris.length * 9) : null;
      for (var i = 0; i < tris.length; i++) for (var k = 0; k < 3; k++) { var v = idx ? idx.getX(tris[i] * 3 + k) : tris[i] * 3 + k, o = i * 9 + k * 3;
        Pp[o] = pos.getX(v); Pp[o + 1] = pos.getY(v); Pp[o + 2] = pos.getZ(v);
        if (C) { C[o] = col.getX(v); C[o + 1] = col.getY(v); C[o + 2] = col.getZ(v); } }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Pp, 3)); if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      var Z = new Float32Array(tris.length * 6); g.setAttribute('uv1', new THREE.BufferAttribute(Z, 2)); g.setAttribute('uv', new THREE.BufferAttribute(Z.slice(), 2)); g.computeVertexNormals();
      var own = (Array.isArray(D.material) ? D.material : [D.material]).filter(function (m) { return m && m.lightMap; })[0];
      var m = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.color || '#f3f3f0'), roughness: P.rough != null ? P.rough : 0.35, metalness: P.metal || 0, vertexColors: !!C, side: THREE.DoubleSide, flatShading: true });
      if (own) { m.lightMap = own.lightMap; m.lightMapIntensity = own.lightMapIntensity; }
      m.envMapIntensity = P.env != null ? P.env : 0.4; m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -6;
      var mesh = new THREE.Mesh(g, m); mesh.name = 'dress-frames:' + cat; mesh.userData.notPack = true; mesh.userData.dressPlan = true; mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false; mesh.matrix.copy(D.matrixWorld); mesh.renderOrder = 1; WM.scene.add(mesh); out.triangles += tris.length;
    });
    // THE PANE ITSELF (his words 12-26: "fix the sky"). Measured: a pane is a 22% film that carries almost no baked light (mean 0.05),
    // so it is a dark film - the sky behind it dropped from 170 to 128. plan.frames.glassOpacity = how much film is left; locked,
    // because the viewer's own loop re-sets material values.
    if (P.glassOpacity != null) WM.pack.meshes.forEach(function (mesh, cat) { if (!/^(Windows|Curtain Panels|Doors)$/.test(cat)) return;
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(function (m) { if (!m || !m.transparent || !(m.opacity < 1) || m.userData.clearPane) return;
        m.userData.clearPane = true; var v = +P.glassOpacity; Object.defineProperty(m, 'opacity', { get: function () { return v; }, set: function () {}, configurable: true }); m.needsUpdate = true; out.panes = (out.panes || 0) + 1; }); });
    console.log('[dress] frames: ' + JSON.stringify(out));
    return out;
  };
})();
