// LOCAL ONLY (2026-12-03, the Soldiers Club): REAL REFLECTIONS. His words: "its still not realstic enoguh - the sub, the glass materials".
// J.env.probes = the places where the building is photographed all around. When everything is loaded, each probe takes one
// 360-degree picture (with a true bright sun in it); the pictures sit in one sheet. Every glass pane and every glossy finish
// (dress-tm.js) reads the picture of the room the pane looks into, moved to the walls of that room (box projection), so a
// reflection stands where the real thing stands. Two sheets: a sharp one, and a soft one for satin surfaces.
(function () {
  'use strict';
  var COLS = 4, U = { tmEnv: { value: null }, tmEnvB: { value: null }, tmEnvOn: { value: 0 }, tmInside: { value: 0 } };
  var E = window.__tmEnv = { U: U, list: [], glsl: '', ready: false };
  function f(v) { v = +v; return (Math.round(v * 1000) / 1000).toFixed(3); }
  function v3(a) { return 'vec3(' + a.map(f).join(',') + ')'; }
  E.N = /OculusBrowser|Quest/.test(navigator.userAgent) ? 512 : 1024; E.NB = 128;
  // the shader text: which probe belongs to a point, and its colour in a direction
  E.make = function (list) {
    E.list = list; var rows = Math.ceil(list.length / COLS), s = 'uniform sampler2D tmEnv; uniform sampler2D tmEnvB; uniform float tmEnvOn; uniform float tmInside;\n';
    s += 'vec2 tmOct(vec3 d) { d /= (abs(d.x) + abs(d.y) + abs(d.z)); vec2 p = d.xz; if (d.y < 0.0) p = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); return p * 0.5 + 0.5; }\n';
    s += 'vec3 tmRefl(vec3 P, vec3 N, vec3 r, float rough) { vec3 q = P + N * 0.5; float k = 0.0; vec3 c = vec3(0.0), lo = vec3(0.0), hi = vec3(0.0);\n';
    list.forEach(function (p, i) { s += (i ? ' else ' : ' ') + (p.sel ? 'if (all(greaterThan(q, ' + v3(p.sel[0]) + ')) && all(lessThan(q, ' + v3(p.sel[1]) + '))) ' : '') + '{ k = ' + i + '.0; c = ' + v3(p.pos) + '; lo = ' + v3(p.box[0]) + '; hi = ' + v3(p.box[1]) + '; }\n'; });
    s += ' vec3 ir = 1.0 / (r + vec3(1e-5)); vec3 ta = (hi - P) * ir, tb = (lo - P) * ir, tm = max(ta, tb); float t = min(min(tm.x, tm.y), tm.z); vec3 d = t > 0.0 ? P + r * t - c : r;\n';
    s += ' vec2 o = tmOct(normalize(d)); vec2 cell = vec2(mod(k, ' + COLS + '.0), floor(k / ' + COLS + '.0)), gs = vec2(' + COLS + '.0, ' + rows + '.0);\n';
    s += ' vec3 A = texture2D(tmEnv, (cell + (2.0 + o * ' + (E.N - 4).toFixed(1) + ') / ' + E.N.toFixed(1) + ') / gs).rgb; vec3 B = texture2D(tmEnvB, (cell + (2.0 + o * ' + (E.NB - 4).toFixed(1) + ') / ' + E.NB.toFixed(1) + ') / gs).rgb;\n';
    s += ' return min(mix(A, B, smoothstep(0.12, 0.5, rough)), vec3(8.0)); }\n';
    E.glsl = s; E.rows = rows; };
  E.start = function (WM, cfg, sun) {
    var T = WM.THREE, R = WM.renderer, list = E.list, big = null, small = null;
    function target(w, h) { return new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }); }
    var OCT = 'vec3 dirOf(vec2 p) { if (p.x > 1.0) p = vec2(2.0 - p.x, -p.y); else if (p.x < -1.0) p = vec2(-2.0 - p.x, -p.y); if (p.y > 1.0) p = vec2(-p.x, 2.0 - p.y); else if (p.y < -1.0) p = vec2(-p.x, -2.0 - p.y); float y = 1.0 - abs(p.x) - abs(p.y); vec3 d = vec3(p.x, y, p.y); if (y < 0.0) d.xz = (1.0 - abs(p.yx)) * vec2(p.x >= 0.0 ? 1.0 : -1.0, p.y >= 0.0 ? 1.0 : -1.0); return normalize(d); }';
    var SOFT = 'vec3 up = abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0); vec3 a = normalize(cross(up, d)), b = cross(d, a); vec3 s = vec3(0.0); float w = 0.0; for (int i = 0; i < 48; i++) { float r = sqrt((float(i) + 0.5) / 48.0), t = float(i) * 2.39996; vec3 q = normalize(d + (a * cos(t) + b * sin(t)) * r * 0.42); float k = 1.0 - r * 0.7; s += min(textureCube(tC, q, 3.5).rgb, vec3(6.0)) * k; w += k; } gl_FragColor = vec4(s / w, 1.0);';
    function mat(blur) { return new T.ShaderMaterial({ uniforms: { tC: { value: null }, uN: { value: blur ? E.NB : E.N } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform samplerCube tC; uniform float uN;\n' + OCT + '\nvoid main() { vec2 p = ((vU * uN - 2.0) / (uN - 4.0)) * 2.0 - 1.0; vec3 d = dirOf(p); ' + (blur ? SOFT : 'gl_FragColor = vec4(min(textureCube(tC, d).rgb, vec3(40.0)), 1.0);') + ' }' }); }
    var quad = new T.Mesh(new T.PlaneGeometry(2, 2)), cam1 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), scn = new T.Scene(), mS = mat(false), mB = mat(true); quad.frustumCulled = false; scn.add(quad);
    function shoot(i, done) {
      var p = list[i], rt = new T.WebGLCubeRenderTarget(E.N, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cam = new T.CubeCamera(0.15, 900, rt);
      cam.position.fromArray(p.pos); WM.scene.add(cam);
      var sunM = new T.Mesh(new T.SphereGeometry(5.5, 16, 12), new T.MeshBasicMaterial({ toneMapped: false, fog: false })); sunM.material.color.setRGB(60, 54, 44); sunM.position.copy(sun).multiplyScalar(420).add(cam.position); sunM.userData.notPack = true; WM.scene.add(sunM);
      var hid = []; WM.scene.traverse(function (o) { if (o.visible && (o.name === 'dress-person' || o.name === 'dress-hero:halo' || o.name === 'dress-hero:beams' || o.name === 'dress-shadow')) { o.visible = false; hid.push(o); } });
      var xr = R.xr.enabled, old = R.getRenderTarget(), ac = R.autoClear; R.xr.enabled = false; R.autoClear = true; cam.update(R, WM.scene); WM.scene.remove(cam); WM.scene.remove(sunM); hid.forEach(function (o) { o.visible = true; });
      R.autoClear = false; var x = i % COLS, y = Math.floor(i / COLS);
      [[big, mS, E.N], [small, mB, E.NB]].forEach(function (q) { q[1].uniforms.tC.value = rt.texture; quad.material = q[1]; q[0].viewport.set(x * q[2], y * q[2], q[2], q[2]); q[0].scissor.set(x * q[2], y * q[2], q[2], q[2]); q[0].scissorTest = true; R.setRenderTarget(q[0]); R.render(scn, cam1); });
      R.setRenderTarget(old); R.autoClear = ac; R.xr.enabled = xr; rt.dispose(); setTimeout(done, 60); }
    E.take = function (cb) { if (E.busy || R.xr.isPresenting) return; E.busy = true; if (!big) { big = target(COLS * E.N, E.rows * E.N); small = target(COLS * E.NB, E.rows * E.NB); }
      (function go(i) { if (i >= list.length) { U.tmEnv.value = big.texture; U.tmEnvB.value = small.texture; U.tmEnvOn.value = 1; E.ready = true; E.busy = false; console.log('[dress] env: ' + list.length + ' probes of ' + E.N); if (cb) cb(); return; }
        try { shoot(i, function () { go(i + 1); }); } catch (e) { E.busy = false; console.error('[dress] env probe ' + i, e); } })(0); };
    // the eye inside a room: the glass is clear from inside and dark from outside (tmInside), as the panoramas show it
    var ins = cfg.inside || [], cur = null, e0 = null, ec = 1, tmp = new T.Vector3();
    WM.on('frame', function (dt) { var c = WM.camera.getWorldPosition(tmp), hit = 0, ex = 1; for (var i = 0; i < ins.length; i++) { var b = ins[i]; if (c.x > b[0][0] && c.y > b[0][1] && c.z > b[0][2] && c.x < b[1][0] && c.y < b[1][1] && c.z < b[1][2]) { hit = 1; ex = b[2] || 1; } }
      cur = cur == null ? hit : cur + (hit - cur) * Math.min(1, dt * 2.5); U.tmInside.value = cur;
      // the eye gets used to a darker room, as the camera of the panoramas does
      if (E.busy) return; if (e0 == null) { e0 = WM.renderer.toneMappingExposure; ec = ex; } ec += (ex - ec) * Math.min(1, dt * 1.8); WM.renderer.toneMappingExposure = e0 * ec; });
  };
})();
