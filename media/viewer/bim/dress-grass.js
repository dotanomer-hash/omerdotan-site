// LOCAL ONLY (2026-12-03, the Soldiers Club): REAL GRASS near the eye (his words: "the sub, the glass materials plants"). J.grass.file = a
// map of the lawn (a height per 0.25 m cell, sc_tm/lawn.py). Tufts of bent blades stand in squares of 8 m around the eye; they shrink to
// nothing at J.grass.far, where the photo lawn goes on. Their light is the lawn's own baked light. In a headset: shorter reach.
(function () {
  'use strict';
  window.__dressGrass = function (WM, G) {
    var T = WM.THREE, quest = /OculusBrowser|Quest/.test(navigator.userAgent), far = quest ? 9 : (G.far || 24), CH = 8;
    fetch('bakelib/' + G.file + '?v=' + (G.v || 1)).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
      var F = new Float32Array(buf), X0 = F[0], Z0 = F[1], S = F[2], W = F[3], H = F[4], Y = F.subarray(5), chunks = {}, seed = 5;
      function R() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      // a tuft: 8 blades, each 3 triangles, bent outwards; y 0..1, the colour darker at the foot
      var P = [], C = [], B = [], i, k; for (i = 0; i < 13; i++) { var a = R() * 6.283, r = 0.15 * Math.sqrt(R()), x = Math.cos(a) * r, z = Math.sin(a) * r, f = R() * 6.283, fx = Math.cos(f), fz = Math.sin(f), h = 0.55 + 0.55 * R(), w = 0.0021 + 0.0016 * R(), bd = 0.2 + 0.8 * R(), sx = -fz * w, sz = fx * w, hue = R();
        var p0 = [x - sx, 0, z - sz], p1 = [x + sx, 0, z + sz], m = [x + fx * bd * 0.03, h * 0.55, z + fz * bd * 0.03], q0 = [m[0] - sx * 0.8, m[1], m[2] - sz * 0.8], q1 = [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8], tp = [x + fx * bd * 0.10, h * (1 - 0.12 * bd), z + fz * bd * 0.10];
        [p0, p1, q0, q0, p1, q1, q0, q1, tp].forEach(function (v) { var t = v[1]; P.push(v[0], v[1], v[2]); var d = 0.45 + 0.75 * Math.min(1, t); C.push(d * (0.92 + 0.5 * hue * t), d, d * (0.75 + 0.25 * hue)); B.push(t * t); }); }
      var g0 = new T.BufferGeometry(); g0.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g0.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g0.setAttribute('bend', new T.Float32BufferAttribute(B, 1));
      var gm = null; WM.scene.traverse(function (o) { if (!gm && o.name === 'dress-ground:Topography:g-grass') gm = o.material; });
      var lmT = gm && gm.lightMap, box = window.__dressGroundBox, U = { gT: { value: 0 }, gFar: { value: far }, gC: { value: new T.Vector3().fromArray(G.col || [0.10, 0.15, 0.035]) }, gL: { value: lmT || null }, gB: { value: new T.Vector4().fromArray(box || [0, 0, 1, 1]) }, gK: { value: gm ? gm.lightMapIntensity / Math.PI : 1 } };
      var mt = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false });
      mt.onBeforeCompile = function (sh) { Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float bend; uniform float gT; uniform float gFar; varying vec3 vGw;').replace('#include <project_vertex>', ['vec4 gw = instanceMatrix * vec4(transformed, 1.0); vec3 gr = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float gd = distance(gr.xz, cameraPosition.xz); float gk = 1.0 - smoothstep(gFar * 0.55, gFar, gd + fract(gr.x * 7.31 + gr.z * 3.77) * gFar * 0.25); gw.xyz = mix(gr - vec3(0.0, 0.03, 0.0), gw.xyz, gk);',
          'float gp = gT * 1.6 + gr.x * 0.9 + gr.z * 0.7; gw.xz += bend * 0.018 * vec2(sin(gp) + 0.5 * sin(gp * 2.3 + gr.x * 4.0), cos(gp * 0.8 + gr.z * 3.0)); vGw = gw.xyz; vec4 mvPosition = viewMatrix * gw; gl_Position = projectionMatrix * mvPosition;'].join('\n'));
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw; uniform sampler2D gL; uniform vec4 gB; uniform vec3 gC; uniform float gK;').replace('#include <opaque_fragment>', 'vec2 gu = (vGw.xz - gB.xy) / (gB.zw - gB.xy); vec3 gl0 = texture2D(gL, gu).rgb * gK; gl0 = mix(gl0, vec3(0.80, 0.79, 0.76), 1.0 - smoothstep(0.02, 0.10, max(gl0.r, gl0.g))); float pt = 0.85 + 0.3 * sin(vGw.x * 0.7 + sin(vGw.z * 0.5) * 2.0) * sin(vGw.z * 0.6 + 1.0); outgoingLight = diffuseColor.rgb * gC * mix(vec3(1.0), vec3(1.25, 1.02, 0.8), pt - 0.7) * gl0 * 1.25;\n#include <opaque_fragment>'); };
      mt.customProgramCacheKey = function () { return 'grass2'; };
      function build(cx, cz) { var key = cx + ',' + cz; if (chunks[key] !== undefined) return chunks[key]; var L = [], n = Math.round(CH / S), i0 = Math.round((cx * CH - X0) / S), j0 = Math.round((cz * CH - Z0) / S); seed = 1 + Math.abs((cx * 7919 + cz * 104729) | 0) % 100000; R(); R();
        for (var j = j0; j < j0 + n; j++) for (var i = i0; i < i0 + n; i++) { if (i < 0 || j < 0 || i >= W || j >= H) continue; var y = Y[j * W + i]; if (y < -50) continue; L.push(X0 + (i + R()) * S, y, Z0 + (j + R()) * S); if (!quest) { L.push(X0 + (i + R()) * S, y, Z0 + (j + R()) * S); if (R() < 0.5) L.push(X0 + (i + R()) * S, y, Z0 + (j + R()) * S); } }
        if (!L.length) return (chunks[key] = null); var o = new T.InstancedMesh(g0, mt, L.length / 3), M = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), p = new T.Vector3(), s = new T.Vector3();
        for (var k = 0; k < L.length / 3; k++) { var hh = (G.h || 0.085) * (0.6 + 0.8 * R()), ww = 1.0 + 0.5 * R(); q.setFromAxisAngle(up, R() * 6.283); M.compose(p.set(L[k * 3], L[k * 3 + 1] - 0.004, L[k * 3 + 2]), q, s.set(ww, hh, ww)); o.setMatrixAt(k, M); }
        o.frustumCulled = true; o.computeBoundingSphere(); o.boundingSphere.radius += 1; o.name = 'dress-grass'; o.userData.notPack = true; o.userData.dressPlan = true; o.raycast = function () {}; WM.scene.add(o); return (chunks[key] = o); }
      var tmp = new T.Vector3(); WM.on('frame', function (dt) { U.gT.value += Math.min(dt, 0.1); var c = WM.camera.getWorldPosition(tmp), r = Math.ceil(far / CH), cx = Math.floor(c.x / CH), cz = Math.floor(c.z / CH), made = 0, k;
        for (k in chunks) if (chunks[k]) chunks[k].visible = false;
        for (var a = -r; a <= r; a++) for (var b = -r; b <= r; b++) { var dx = Math.max(0, Math.abs((cx + a + 0.5) * CH - c.x) - CH / 2), dz = Math.max(0, Math.abs((cz + b + 0.5) * CH - c.z) - CH / 2); if (dx * dx + dz * dz > far * far) continue; var key = (cx + a) + ',' + (cz + b), o = chunks[key]; if (o === undefined) { if (made++ > 3) continue; o = build(cx + a, cz + b); } if (o) o.visible = c.y < 14; } });
      console.log('[dress] grass: ready, far ' + far); }).catch(function (e) { console.error('[dress] grass', e); });
  };
})();
