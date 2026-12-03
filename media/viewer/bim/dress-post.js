// LOCAL ONLY (2026-12-03, the Soldiers Club): CONTACT SHADE AND SUN GLOW ON A PC SCREEN. The scene is drawn as always; then the finished
// picture and its depth are copied (no second drawing of the scene). From the depth comes the soft shade where things touch - a chair on
// the deck, a person's feet, leaves over leaves; from the picture comes a soft glow around what is very bright. Never in a headset.
// J.post = { ao, radius, bloom }. ?post=0 turns it off. If the PC is slow (under 30 pictures a second) it turns itself off.
(function () {
  'use strict';
  window.__dressPost = function (WM, P) {
    if (/[?&]post=0/.test(location.search) || /OculusBrowser|Quest/.test(navigator.userAgent)) return;
    var T = WM.THREE, R = WM.renderer, gl = R.getContext(), full = null, half = null, halfB = null, chain = [], w = 0, h = 0, on = true, bad = false;
    var quad = new T.Mesh(new T.PlaneGeometry(2, 2)), scn = new T.Scene(), cam1 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; scn.add(quad);
    var VS = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    function M(fs, u, extra) { return new T.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 vU;\n' + fs, depthTest: false, depthWrite: false, toneMapped: false }, extra || {})); }
    var mAO = M(['uniform sampler2D tD; uniform mat4 uPI; uniform vec2 uS; uniform float uPr; uniform float uR;',
      'vec3 pos(vec2 u) { float d = texture2D(tD, u).r; vec4 p = uPI * vec4(u * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }',
      'void main() { float d0 = texture2D(tD, vU).r; vec3 p = pos(vU); if (d0 >= 0.99999 || p.z < -220.0) { gl_FragColor = vec4(1.0, 1.0, 1000.0, 1.0); return; }',
      ' vec3 l = p - pos(vU - vec2(uS.x, 0.0)), r = pos(vU + vec2(uS.x, 0.0)) - p, b = p - pos(vU - vec2(0.0, uS.y)), t = pos(vU + vec2(0.0, uS.y)) - p;',
      ' vec3 dx = abs(l.z) < abs(r.z) ? l : r, dy = abs(b.z) < abs(t.z) ? b : t; vec3 n = normalize(cross(dx, dy));',
      ' float R1 = uR * clamp(-p.z * 0.16 + 0.35, 0.5, 5.0); float rs = clamp(R1 * uPr / -p.z * 0.5, uS.y * 4.0, 0.16); float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853; float o = 0.0;',
      ' for (int i = 0; i < 18; i++) { float k = (float(i) + 0.5) / 18.0, an = a0 + float(i) * 2.39996; vec2 u = vU + vec2(cos(an) * uS.x / uS.y, sin(an)) * rs * k; if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) continue; vec3 v = pos(u) - p; float q = dot(v, v); o += max(0.0, dot(v, n) / sqrt(q + 1e-5) - 0.12 - 0.0025 * -p.z) * clamp(1.0 - q / (R1 * R1), 0.0, 1.0); }',
      ' float ao = clamp(1.0 - o / 18.0 * 2.6, 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(120.0, 200.0, -p.z)); gl_FragColor = vec4(ao, 1.0, -p.z, 1.0); }'].join('\n'),
      { tD: { value: null }, uPI: { value: new T.Matrix4() }, uS: { value: new T.Vector2() }, uPr: { value: 1 }, uR: { value: P.radius || 0.45 } });
    var mB = M('uniform sampler2D tA; uniform vec2 uS; void main() { vec4 c = texture2D(tA, vU); float s = 0.0, w = 0.0; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec4 q = texture2D(tA, vU + (vec2(float(x), float(y)) + 0.5) * uS); float k = max(0.0, 1.0 - abs(q.b - c.b) * 3.0 / (0.12 + c.b * 0.03)); s += q.r * k; w += k; } gl_FragColor = vec4(w > 0.01 ? s / w : c.r, 1.0, c.b, 1.0); }', { tA: { value: null }, uS: { value: new T.Vector2() } });
    // the full picture: the shade is read from the half-size one by the four nearest, the same depth first; light surfaces keep more of their light
    var mF = M(['uniform sampler2D tA; uniform sampler2D tD; uniform sampler2D tC; uniform vec2 uS; uniform float uK; uniform mat4 uPI;',
      'void main() { float d = texture2D(tD, vU).r; vec4 p = uPI * vec4(vU * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); float z = -p.z / p.w; vec2 f = vU / uS - 0.5, b = (floor(f) + 0.5) * uS; f = fract(f); float s = 0.0, w = 0.0;',
      ' for (int i = 0; i < 4; i++) { vec2 o = vec2(mod(float(i), 2.0), floor(float(i) / 2.0)); vec4 q = texture2D(tA, b + o * uS); float k = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) * max(1e-3, 1.0 - abs(q.b - z) * 3.0 / (0.1 + z * 0.03)); s += q.r * k; w += k; }',
      ' float a = d >= 0.99999 ? 1.0 : s / max(w, 1e-4); float lum = dot(texture2D(tC, vU).rgb, vec3(0.3, 0.6, 0.1)); a = mix(1.0, a, uK * (1.0 - 0.45 * smoothstep(0.75, 1.0, lum))); gl_FragColor = vec4(vec3(a), 1.0); }'].join('\n'),
      { tA: { value: null }, tD: { value: null }, tC: { value: null }, uS: { value: new T.Vector2() }, uK: { value: P.ao == null ? 0.75 : P.ao }, uPI: { value: new T.Matrix4() } }, { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor });
    var mBr = M('uniform sampler2D tC; uniform vec2 uS; void main() { vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(mod(float(i), 2.0), floor(float(i) / 2.0)) - 0.5; vec3 c = texture2D(tC, vU + o * uS).rgb; float m = max(c.r, max(c.g, c.b)); s += c * smoothstep(0.86, 1.0, m) * smoothstep(0.55, 0.9, dot(c, vec3(0.333))); } gl_FragColor = vec4(s * 0.25, 1.0); }', { tC: { value: null }, uS: { value: new T.Vector2() } });
    var mDn = M('uniform sampler2D tC; uniform vec2 uS; void main() { vec3 s = texture2D(tC, vU).rgb * 4.0; s += texture2D(tC, vU + uS).rgb + texture2D(tC, vU - uS).rgb + texture2D(tC, vU + vec2(uS.x, -uS.y)).rgb + texture2D(tC, vU + vec2(-uS.x, uS.y)).rgb; gl_FragColor = vec4(s / 8.0, 1.0); }', { tC: { value: null }, uS: { value: new T.Vector2() } });
    var mUp = M('uniform sampler2D tC; uniform vec2 uS; uniform float uK; void main() { vec3 s = vec3(0.0); s += texture2D(tC, vU + vec2(uS.x * 2.0, 0.0)).rgb + texture2D(tC, vU - vec2(uS.x * 2.0, 0.0)).rgb + texture2D(tC, vU + vec2(0.0, uS.y * 2.0)).rgb + texture2D(tC, vU - vec2(0.0, uS.y * 2.0)).rgb; s += 2.0 * (texture2D(tC, vU + uS).rgb + texture2D(tC, vU - uS).rgb + texture2D(tC, vU + vec2(uS.x, -uS.y)).rgb + texture2D(tC, vU + vec2(-uS.x, uS.y)).rgb); gl_FragColor = vec4(s / 12.0 * uK, 1.0); }', { tC: { value: null }, uS: { value: new T.Vector2() }, uK: { value: 1 } }, { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor });
    function rt(x, y, type) { return new T.WebGLRenderTarget(Math.max(1, x), Math.max(1, y), { type: type, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }); }
    function size(W, H) { w = W; h = H; [full, half, halfB].concat(chain).forEach(function (q) { if (q) { if (q.depthTexture) q.depthTexture.dispose(); q.dispose(); } });
      full = new T.WebGLRenderTarget(W, H, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: true, stencilBuffer: true }); full.depthTexture = new T.DepthTexture(W, H, T.UnsignedInt248Type); full.depthTexture.format = T.DepthStencilFormat; full.depthTexture.minFilter = full.depthTexture.magFilter = T.NearestFilter;
      half = rt(W >> 1, H >> 1, T.HalfFloatType); halfB = rt(W >> 1, H >> 1, T.HalfFloatType); half.texture.minFilter = half.texture.magFilter = halfB.texture.minFilter = halfB.texture.magFilter = T.NearestFilter; chain = []; for (var i = 2; i < 7; i++) chain.push(rt(W >> i, H >> i, T.HalfFloatType)); }
    function draw(m, target) { quad.material = m; R.setRenderTarget(target); r0(scn, cam1); }
    var r0 = null, inner = false, slow = 0, last = 0, vs = new T.Vector2();
    function post(cam) {
      R.getDrawingBufferSize(vs); if (vs.x !== w || vs.y !== h) size(vs.x, vs.y);
      var ac = R.autoClear; R.autoClear = false;
      R.setRenderTarget(full); var fb = R.properties.get(full).__webglFramebuffer; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.disable(gl.SCISSOR_TEST);
      if (!post.checked) for (var ge = 0; ge < 8 && gl.getError(); ge++) ;
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT, gl.NEAREST);
      if (!post.checked) { post.checked = true; var e = gl.getError(); if (e) { bad = true; console.error('[dress] post: the copy of the depth is refused (' + e + ') - off'); } else console.log('[dress] post on ' + w + ' x ' + h); }
      R.resetState();
      if (!bad) {
        mAO.uniforms.tD.value = full.depthTexture; mAO.uniforms.uPI.value.copy(cam.projectionMatrixInverse); mAO.uniforms.uS.value.set(1 / half.width, 1 / half.height); mAO.uniforms.uPr.value = cam.projectionMatrix.elements[5]; draw(mAO, half);
        mB.uniforms.tA.value = half.texture; mB.uniforms.uS.value.set(1 / half.width, 1 / half.height); draw(mB, halfB);
        mBr.uniforms.tC.value = full.texture; mBr.uniforms.uS.value.set(2 / w, 2 / h); draw(mBr, chain[0]);
        for (var i = 1; i < chain.length; i++) { mDn.uniforms.tC.value = chain[i - 1].texture; mDn.uniforms.uS.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height); draw(mDn, chain[i]); }
        for (i = chain.length - 1; i > 0; i--) { mUp.uniforms.tC.value = chain[i].texture; mUp.uniforms.uS.value.set(0.5 / chain[i].width, 0.5 / chain[i].height); mUp.uniforms.uK.value = 0.9; draw(mUp, chain[i - 1]); }
        mF.uniforms.tA.value = halfB.texture; mF.uniforms.tD.value = full.depthTexture; mF.uniforms.tC.value = full.texture; mF.uniforms.uS.value.set(1 / half.width, 1 / half.height); mF.uniforms.uPI.value.copy(cam.projectionMatrixInverse); draw(mF, null);
        mUp.uniforms.tC.value = chain[0].texture; mUp.uniforms.uS.value.set(0.5 / chain[0].width, 0.5 / chain[0].height); mUp.uniforms.uK.value = P.bloom == null ? 0.12 : P.bloom; draw(mUp, null);
      }
      R.setRenderTarget(null); R.autoClear = ac;
    }
    r0 = R.render.bind(R);
    R.render = function (s, c) { r0(s, c); if (inner || bad || !on || s !== WM.scene || c !== WM.camera || R.getRenderTarget() || R.xr.isPresenting) return; inner = true; try { post(c); } catch (e) { bad = true; R.setRenderTarget(null); R.autoClear = true; console.error('[dress] post', e); } inner = false;
      var t = performance.now(); if (last && !document.hidden && t - last < 500) { slow = t - last > 34 ? slow + 1 : Math.max(0, slow - 2); if (slow > 240 && !/[?&]post=1/.test(location.search)) { on = false; console.log('[dress] post: slow, off'); } } last = t; };
    window.__dressPostOn = function (v) { on = v; };
  };
})();
