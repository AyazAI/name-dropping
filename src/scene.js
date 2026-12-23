import * as THREE from 'three';
import { H, sunVector } from './tree.js';

const hex = (s) => new THREE.Color().setStyle(s, THREE.LinearSRGBColorSpace); // colours stay as written
export const KINDS = {
  cherry: { label: 'Cherry', genus: 'Prunus', swatch: '#f0a3bd', leaf: ['#f7b9cd', '#ee8fb0', '#fbdbe4'], bark: '#5d4043', ground: ['#c9d8a4', '#b7ca8d'] },
  maple: { label: 'Maple', genus: 'Acer', swatch: '#e0632c', leaf: ['#e8722f', '#cf4526', '#f2a03d'], bark: '#58443a', ground: ['#dfd3a0', '#d2c188'] },
  jacaranda: { label: 'Jacaranda', genus: 'Jacaranda', swatch: '#8a74d6', leaf: ['#8f7be0', '#7460c4', '#b3a3ee'], bark: '#54474c', ground: ['#d3dba9', '#c2cd92'] },
  ginkgo: { label: 'Ginkgo', genus: 'Ginkgo', swatch: '#edbd2f', leaf: ['#f2c63a', '#dfa324', '#f8df73'], bark: '#5e5146', ground: ['#cfdcae', '#bccd95'] },
  neem: { label: 'Neem', genus: 'Azadirachta', swatch: '#4d8f45', leaf: ['#5a9e4a', '#3f7f3f', '#8cbf57'], bark: '#54463a', ground: ['#e6dbb4', '#d8ca9c'] },
};

const PROJECT = `
  uniform vec3 sun; uniform vec4 region; // centre.xz, half size.xz
  vec4 onGround(vec3 p) {
    vec2 g = p.xz - sun.xz * (max(p.y, 0.) / sun.y);
    return vec4((g - region.xy) / region.zw * vec2(1., -1.), 0., 1.);
  }`;
const LIGHT = `
  uniform vec3 sun, sunCol, skyCol, middle; uniform vec2 crown;
  vec3 light(vec3 p, vec3 n) {
    vec3 q = (p - middle) / vec3(crown.x, crown.y, crown.x);
    float open = smoothstep(-1.1, .9, dot(q, sun));           // inside and far side of the crown are darker
    float top = smoothstep(-1.2, 1., q.y);
    float face = .45 + .55 * abs(dot(n, sun));
    return skyCol * mix(.42, .8, top) + sunCol * face * mix(.12, 1., open);
  }`;

export function createScene(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.autoClear = false;
  const camera = new THREE.PerspectiveCamera(27, 1, 0.5, 900);
  const scene = new THREE.Scene(), caster = new THREE.Scene(), sky = new THREE.Scene();
  const U = {
    sun: { value: new THREE.Vector3(-1, 1, 0) }, region: { value: new THREE.Vector4(0, 0, 1, 1) }, grow: { value: 0 },
    sunCol: { value: new THREE.Color() }, skyCol: { value: new THREE.Color() }, middle: { value: new THREE.Vector3() }, crown: { value: new THREE.Vector2(1, 1) },
    top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, bark: { value: new THREE.Color() },
    a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() },
    g1: { value: new THREE.Color() }, g2: { value: new THREE.Color() }, shade: { value: 0.6 }, map: { value: null }, share: { value: 1 },
    shadeCol: { value: new THREE.Color() },
  };
  const mat = (o) => new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, ...o });

  // --- shadow on the ground: the tree itself, flattened along the sun's rays into a texture
  const maxSize = Math.min(matchMedia('(pointer: coarse)').matches ? 2048 : 4096, gl.capabilities.maxTextureSize);
  const one = new THREE.WebGLRenderTarget(maxSize, maxSize / 2, { samples: 4, depthBuffer: false });
  const sum = new THREE.WebGLRenderTarget(maxSize, maxSize / 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: one.texture }, share: U.share }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D t; uniform float share; varying vec2 q; void main(){ gl_FragColor = vec4(texture2D(t, q).r * share); }',
  }));
  quad.frustumCulled = false;
  const add = new THREE.Scene(); add.add(quad);
  const flat = new THREE.Camera();

  // --- sky
  const dome = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat({
    depthTest: false, depthWrite: false,
    uniforms: { ...U, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() } },
    vertexShader: 'uniform mat4 inv; uniform vec3 eye; varying vec3 ray; void main(){ vec4 p = inv * vec4(position.xy, 1., 1.); ray = p.xyz / p.w - eye; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform vec3 top, low, sun, sunCol, g2; varying vec3 ray;
      void main(){ vec3 r = normalize(ray); float a = atan(r.x, -r.z);
        vec3 c = mix(low, top, smoothstep(0., .42, r.y));
        c += sunCol * .35 * pow(max(dot(r, normalize(sun)), 0.), 24.);
        float far = .045 + .016 * sin(a * 5. + 1.) + .009 * sin(a * 13.), near = .016 + .01 * sin(a * 7. + 4.) + .004 * sin(a * 23.);
        c = mix(c, mix(low, g2, .3) * .93, smoothstep(.0015, -.0015, r.y - far));
        c = mix(c, mix(low, g2, .6) * .9, smoothstep(.0015, -.0015, r.y - near));
        gl_FragColor = vec4(c, 1.); }`,
  }));
  dome.frustumCulled = false; sky.add(dome);

  // --- ground
  const ground = new THREE.Mesh(new THREE.CircleGeometry(420, 64).rotateX(-Math.PI / 2), mat({
    vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 g1, g2, low, sunCol, skyCol, shadeCol; uniform vec4 region; uniform sampler2D map; uniform float shade; varying vec3 w;
      float h(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        float d = length(w.xz), fine = smoothstep(90., 20., d);
        float k = n(w.xz * .13) * .6 + n(w.xz * .6) * .25 + mix(.08, n(w.xz * vec2(14., 7.)) * .16, fine);
        vec3 c = mix(g1, g2, smoothstep(.25, .75, k)) * (skyCol * .66 + sunCol * .56);
        vec2 q = (w.xz - region.xy) / region.zw * vec2(1., -1.) * .5 + .5;
        float s = 0.;
        if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) s = texture2D(map, q).r;
        c = mix(c, c * shadeCol, clamp(s, 0., 1.) * shade);
        c = mix(c, low, smoothstep(60., 260., d));
        gl_FragColor = vec4(c, 1.); }`,
  }));
  scene.add(ground);

  let tree = null, meshes = [], tufts = null, kind = KINDS.cherry;

  function setTree(t) {
    for (const m of meshes) { m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); }
    meshes = [];
    tree = t;
    U.middle.value.set(0, (t.trunk + t.height) / 2, -H / 2);
    U.crown.value.set(H * 0.62, (t.height - t.trunk) / 2);
    const wood = woodGeometry(t);
    const woodVert = (shadow) => `
      attribute vec3 centre; attribute float birth; uniform float grow; varying vec3 w, n;
      ${shadow ? PROJECT : ''}
      void main(){
        vec3 o = position - centre; float g = smoothstep(0., .5, grow - birth * .75);
        w = centre + o * g; n = normalize(o);
        gl_Position = ${shadow ? 'onGround(w)' : 'projectionMatrix * modelViewMatrix * vec4(w, 1.)'};
        if (g <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      }`;
    const lv = leafGeometry(t);
    const leafVert = (shadow) => `
      attribute vec3 at; attribute vec4 rnd; attribute float birth; uniform float grow; uniform float leaf; varying vec3 w, n, tint;
      uniform vec3 a, b, c;
      ${shadow ? PROJECT : ''}
      void main(){
        float g = smoothstep(0., .22, grow - .3 - birth * .75 - rnd.w * .1);
        float t = rnd.x * 6.2832, z = rnd.y * 2. - 1., r = sqrt(1. - z * z), s = rnd.z * 6.2832;
        vec3 N = vec3(r * cos(t), z, r * sin(t));
        vec3 X = normalize(cross(N, abs(N.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), Y = cross(N, X);
        vec3 A = X * cos(s) + Y * sin(s), B = cross(N, A);
        float size = leaf * (.8 + .4 * rnd.w) * g;
        w = at + (A * position.x + B * position.y + N * position.z) * size;
        n = normalize(N + B * sign(position.y) * .35);
        tint = rnd.w < .45 ? a : rnd.w < .8 ? b : c;
        gl_Position = ${shadow ? 'onGround(w)' : 'projectionMatrix * modelViewMatrix * vec4(w, 1.)'};
      }`;
    const uni = { ...U, leaf: { value: t.size } };
    const dark = 'void main(){ gl_FragColor = vec4(1.); }';
    const add = (parent, g, vertexShader, fragmentShader, o = {}) => {
      const m = new THREE.Mesh(g, mat({ uniforms: uni, vertexShader, fragmentShader, ...o }));
      m.frustumCulled = false; parent.add(m); meshes.push(m);
    };
    add(scene, wood, woodVert(false), `uniform vec3 bark; varying vec3 w, n; ${LIGHT} void main(){ gl_FragColor = vec4(bark * light(w, n) * 1.15, 1.); }`);
    add(scene, lv, leafVert(false), `varying vec3 w, n, tint; ${LIGHT} void main(){ gl_FragColor = vec4(tint * light(w, n), 1.); }`);
    add(caster, wood, woodVert(true), dark, { depthTest: false, depthWrite: false });
    add(caster, lv, leafVert(true), dark, { depthTest: false, depthWrite: false });
    makeTufts(t);
  }

  function makeTufts(t) {
    if (tufts) { scene.remove(tufts); tufts.geometry.dispose(); }
    const P = [], T = [];
    let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1500; i++) {
      const x = (r() - 0.35) * 90, z = (r() - 0.6) * 60;
      if (x > -3 && x < t.u0 + t.L + 1.5 && z > -H - 1 && z < 1) continue;
      const flower = r() < 0.12;
      for (let b = 0; b < 4; b++) {
        const a = r() * 6.3, h = 0.13 + r() * 0.2, lean = 0.1;
        P.push(x + Math.cos(a + 1.6) * 0.018, 0, z + Math.sin(a + 1.6) * 0.018, x - Math.cos(a + 1.6) * 0.018, 0, z - Math.sin(a + 1.6) * 0.018, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
        T.push(0.7, 0.7, flower ? 2 : 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('k', new THREE.Float32BufferAttribute(T, 1));
    tufts = new THREE.Mesh(g, mat({
      vertexShader: 'attribute float k; varying float q; varying float d; void main(){ q = k; d = length(position.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 g2, low, skyCol, sunCol; varying float q, d; void main(){ vec3 c = mix(g2 * vec3(.72, .82, .6), vec3(1., .98, .9), smoothstep(1.35, 1.6, q)) * (skyCol * .66 + sunCol * .56); gl_FragColor = vec4(mix(c, low, smoothstep(60., 260., d)), 1.); }',
    }));
    scene.add(tufts);
  }

  function setKind(k) {
    kind = KINDS[k];
    [U.a, U.b, U.c].forEach((u, i) => u.value.copy(hex(kind.leaf[i])));
    U.bark.value.copy(hex(kind.bark)); U.g1.value.copy(hex(kind.ground[0])); U.g2.value.copy(hex(kind.ground[1]));
  }

  function setSun(el, turn, suns = 1) {
    const soft = suns > 1;
    const s = sunVector(Math.max(el, 0.03), turn);
    // colour of the hour: day, golden hour, dusk
    const deg = el * 57.3, day = THREE.MathUtils.smoothstep(deg, 16, 50), up = THREE.MathUtils.smoothstep(deg, -5, 9);
    const mix = (n, g, d) => hex(n).lerp(hex(g), up).lerp(hex(d), day);
    U.top.value.copy(mix('#33406f', '#86b2d3', '#5fa8dc'));
    U.low.value.copy(mix('#a87c93', '#fbdcae', '#dceef2'));
    U.sunCol.value.copy(mix('#3a2a3c', '#ffd6a0', '#fff3da')).multiplyScalar(0.8);
    U.skyCol.value.copy(mix('#5a5f8d', '#d0cbe0', '#cfe0f0'));
    U.shadeCol.value.copy(mix('#5b5a80', '#4a4a72', '#46557a'));
    U.shade.value = THREE.MathUtils.smoothstep(deg, 0, 4) * 0.86;
    // Fit the texture around the shadow. Very long shadows are cut off far from the tree.
    const w = H * 0.8, reach = Math.min(tree.height / s[1], 60);
    const X = [], Z = [];
    for (const x of [-w, w]) for (const y of [0, reach * s[1]]) for (const z of [-H - 0.2, 0.2]) { X.push(x - s[0] * y / s[1]); Z.push(z - s[2] * y / s[1]); }
    const x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z);
    U.region.value.set((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 + 0.1, (z1 - z0) / 2 + 0.1);
    // Crisp: a sun the size of a point. Soft: the real sun, half a degree wide, as many small suns.
    const n = suns;
    U.share.value = 1 / n;
    gl.setRenderTarget(sum); gl.setClearColor(0, 0); gl.clear();
    for (let i = 0; i < n; i++) {
      const r = soft ? 0.00465 * Math.sqrt((i + 0.5) / n) : 0, a = i * 2.39996;
      const e = Math.max(el, 0.03) + r * Math.sin(a);
      U.sun.value.set(...sunVector(e, turn + (r * Math.cos(a)) / Math.cos(e)));
      U.map.value = null;
      gl.setRenderTarget(one); gl.clear(); gl.render(caster, flat);
      gl.setRenderTarget(sum); gl.render(add, flat);
    }
    gl.setRenderTarget(null);
    U.map.value = sum.texture;
    U.sun.value.set(...s);
  }

  /** Points the camera so that the tree and its shadow fill a part of the picture (rect in -1..1). */
  function look(yaw, pitch, zoom, rect, tall = 1) {
    const pts = [];
    for (const x of [-2.2, 2.2]) for (const z of [-H, 0]) pts.push([x, tree.height * tall, z], [x, 0, z]);
    // the far end of the shadow, which at the chosen minute is the end of the word
    const { x, y, z } = U.sun.value, long = Math.hypot(x, z) / y, word = tree.u0 + tree.L;
    const f = Math.min(tree.height, (word * 1.7) / Math.max(long, 1e-3)) / y;
    for (const side of [-H - 0.2, 0.2]) pts.push([0.3 - x * f, 0, side - z * f]);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const target = new THREE.Vector3(word / 2, 1, -H / 2), right = new THREE.Vector3(), up = new THREE.Vector3(), p = new THREE.Vector3();
    let dist = 40;
    for (let i = 0; i < 24; i++) {
      camera.position.copy(target).addScaledVector(dir, dist); camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      let l = 9, r = -9, b = 9, t = -9;
      for (const q of pts) { p.set(...q).project(camera); l = Math.min(l, p.x); r = Math.max(r, p.x); b = Math.min(b, p.y); t = Math.max(t, p.y); }
      const tan = Math.tan((camera.fov * Math.PI) / 360) * dist;
      right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(right, ((l + r) / 2 - (rect[0] + rect[1]) / 2) * tan * camera.aspect * 0.8).addScaledVector(up, ((b + t) / 2 - (rect[2] + rect[3]) / 2) * tan * 0.8);
      dist *= Math.pow(Math.max((r - l) / (rect[1] - rect[0]), (t - b) / (rect[3] - rect[2])), 0.8);
    }
    camera.position.copy(target).addScaledVector(dir, dist / zoom);
    camera.position.y = Math.max(camera.position.y, 0.4);
    camera.lookAt(target); camera.updateMatrixWorld();
  }

  function render() {
    dome.material.uniforms.inv.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    dome.material.uniforms.eye.value.copy(camera.position);
    gl.clear(); gl.render(sky, flat); gl.render(scene, camera);
  }

  /** The shadow alone, straight from above, as the tests and the picture card need it. */
  function readShadow() {
    const w = sum.width, h = sum.height, half = new Uint16Array(w * h * 4);
    gl.readRenderTargetPixels(sum, 0, 0, w, h, half);
    return { w, h, region: U.region.value.toArray(), at: (x, y) => THREE.DataUtils.fromHalfFloat(half[(y * w + x) * 4]) };
  }

  return {
    setTree, setKind, setSun, look, render, readShadow, setGrow: (g) => { U.grow.value = g; },
    size(w, h, dpr) { gl.setPixelRatio(dpr); gl.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
  };
}

function woodGeometry(t) {
  const P = [], C = [], B = [], I = [];
  const a = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), side = new THREE.Vector3();
  for (const chain of t.chains) {
    const m = chain.length;
    if (m < 2) continue;
    const seg = t.radius[chain[1]] > 0.05 ? 9 : t.radius[chain[1]] > 0.02 ? 5 : 3;
    side.set(0.3, 0.1, 1).normalize();
    const base = P.length / 3;
    chain.forEach((i, k) => {
      const p = t.nodes[i], q = t.nodes[chain[Math.max(0, k - 1)]], r = t.nodes[chain[Math.min(m - 1, k + 1)]];
      a.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]).normalize();
      x.copy(side).addScaledVector(a, -side.dot(a));
      if (x.lengthSq() < 1e-4) x.set(a.y, -a.x, 0.1);
      x.normalize(); side.copy(x); y.crossVectors(a, x);
      // a side limb starts as thin as itself, not as thick as the limb it leaves
      const rad = k === 0 && chain[0] !== 0 ? t.radius[chain[1]] : t.radius[i];
      for (let s = 0; s < seg; s++) {
        const c = Math.cos((s / seg) * 6.28319) * rad, d = Math.sin((s / seg) * 6.28319) * rad;
        P.push(p[0] + x.x * c + y.x * d, p[1] + x.y * c + y.y * d, p[2] + x.z * c + y.z * d);
        C.push(p[0], p[1], p[2]); B.push(t.birth[i]);
        if (k) { const e = base + (k - 1) * seg, f = base + k * seg, n = (s + 1) % seg; I.push(e + s, e + n, f + s, e + n, f + n, f + s); }
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('centre', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('birth', new THREE.Float32BufferAttribute(B, 1));
  g.setIndex(I);
  return g;
}

function leafGeometry(t) {
  const g = new THREE.InstancedBufferGeometry();
  // a small folded leaf: two halves along a crease
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.55, 0, 0, 0.6, 0, 0, -0.1, 0.36, 0.1, -0.1, -0.36, 0.1, 0.25, 0.27, 0.08, 0.25, -0.27, 0.08], 3));
  g.setIndex([0, 1, 4, 0, 4, 2, 0, 3, 5, 0, 5, 1]);
  const at = [], rnd = [], birth = [];
  for (const l of t.leaves) { at.push(...l.p); rnd.push(...l.r); birth.push(l.birth); }
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
  g.setAttribute('rnd', new THREE.InstancedBufferAttribute(new Float32Array(rnd), 4));
  g.setAttribute('birth', new THREE.InstancedBufferAttribute(new Float32Array(birth), 1));
  g.instanceCount = t.leaves.length;
  return g;
}
