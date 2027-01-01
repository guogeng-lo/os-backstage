/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { createScreen } from './screen.js';
import { createPlayer } from './film.js';
import { createStage } from './stage.js';

const FOV = 28;
const SPREAD = 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = t => { const x = clamp(t); return x * x * x * (x * (x * 6 - 15) + 10); };
const ramp = (x, a, b) => smooth((x - a) / (b - a));
const V = (x, y, z) => new THREE.Vector3(x, z, -y);
const bytes = text => { const raw = atob(text), out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out.buffer; };

THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  const mat3 I = mat3( vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ), vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ), vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) );
  const mat3 O = mat3( vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ), vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ), vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ) );
  color = I * ( LINEAR_SRGB_TO_LINEAR_REC2020 * ( color * toneMappingExposure ) );
  color = clamp( ( log2( max( color, 1e-10 ) ) + 12.47393 ) / 16.499999, 0.0, 1.0 );
  color = clamp( ( color - 0.6968 ) * 1.2101 + 0.6968, 0.0, 1.0 );
  color = O * agxDefaultContrastApprox( color );
  color = mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, 1.078 );
  color = clamp( LINEAR_REC2020_TO_LINEAR_SRGB * pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) ), 0.0, 1.0 );
  vec3 v = pow( mix( 1.055 * pow( color, vec3( 1.0 / 2.4 ) ) - 0.055, 12.92 * color, vec3( lessThanEqual( color, vec3( 0.0031308 ) ) ) ), vec3( 0.90 ) );
  v = clamp( ( v * 0.80 + v * v * ( 3.0 - 2.0 * v ) * 0.20 ) * 1.045, 0.0, 1.0 );
  return mix( pow( ( v + 0.055 ) / 1.055, vec3( 2.4 ) ), v / 12.92, vec3( lessThanEqual( v, vec3( 0.04045 ) ) ) );
}`);

export async function createScene(canvas, A, options = {}) {
  const M = A.meta;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: Boolean(options.keep) });
  let ratio = options.ratio || Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = Math.pow(2, .66);
  renderer.setClearColor(0xb9bcc0);
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1.6, .05, 200);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const [CW, CH] = M.dim;
  const right = V(Math.cos(M.theta), Math.sin(M.theta), 0);
  const out = V(Math.sin(M.theta), -Math.cos(M.theta), 0);
  const up = V(0, 0, 1);
  const local = (x, y, z) => V(...M.caseloc).addScaledVector(right, x).addScaledVector(out, -y).addScaledVector(up, z);
  const middle = box => local((box[0][0] + box[1][0]) / 2, box[0][1], (box[0][2] + box[1][2]) / 2);
  const toward = (r, u, o) => new THREE.Vector3().addScaledVector(right, r).addScaledVector(up, u).addScaledVector(out, o).normalize();
  const shift = (point, r, u) => point.clone().addScaledVector(right, r).addScaledVector(up, u);

  const loadTex = (key, { srgb = true, channel = 0, mip = true } = {}) => new Promise((ok, no) => {
    const img = new Image(); img.onload = () => {
      const t = new THREE.Texture(img); t.flipY = false; t.channel = channel; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = mip ? maxAniso : 1; t.needsUpdate = true; ok(t);
    }; img.onerror = () => no(key); img.src = A.tex[key];
  });

  const G = {};
  const DIM = {};
  const COOL = { value: 1 };
  const ghosts = [];
  const MAPS = { Desk: 'Desk', Wall: 'Wall', Pad: 'Pad', Case: 'Case', CaseMesh: 'CaseMesh', Board: 'Board', CPU: 'CPU', SSD: 'CPU', RAM1: 'CPU', RAM2: 'CPU', Cooler: 'Cooler', Monitor: 'Monitor', KbCase: 'Monitor', Mouse: 'Monitor', Rotor: 'Monitor', RotorF1: 'Monitor', RotorF2: 'Monitor', Caps: 'Caps', Legends: 'Caps' };
  const INNER = new Set(['Board', 'CPU', 'SSD', 'RAM1', 'RAM2', 'Rotor', 'RotorF1', 'RotorF2', 'Cooler']);
  const INNER_PARTS = /^(inner|dark|rubber|cable|plug|fan|aluD|filter|steel)$/;

  function patch(material, key, mixing, shade) {
    const dim = DIM[key] || (DIM[key] = { value: 1 });
    material.onBeforeCompile = s => {
      s.uniforms.uDim = dim;
      s.uniforms.uOccMix = { value: mixing };
      s.uniforms.uCool = COOL;
      if (shade) s.uniforms.uShade = { value: shade };
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uDim, uOccMix, uCool;' + (shade ? ' uniform sampler2D uShade;' : '') + '\nvoid main() {').replace('#include <lights_fragment_maps>', `
      float so = 1.0;
      #ifdef USE_LIGHTMAP
        vec3 lmE = texture2D( lightMap, vLightMapUv ).rgb * lightMapIntensity;
        ${shade ? 'lmE *= mix( 1.0, texture2D( uShade, vLightMapUv ).r, uCool );' : ''}
        irradiance += lmE * uDim;
        #ifdef USE_ENVMAP
          so = mix( 1.0, clamp( dot( lmE, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( dot( getIBLIrradiance( geometryNormal ), vec3( 0.2126, 0.7152, 0.0722 ) ), 0.02 ), 0.0, 1.5 ), uOccMix );
        #endif
      #endif
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * so * uDim;
      #endif`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= uDim;');
    };
    material.customProgramCacheKey = () => 'lm' + (shade ? 's' : '');
  }

  function glassMaterial(env, tint, extra, shine = 0) {
    return new THREE.ShaderMaterial({
      transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { env: { value: env }, tint: { value: new THREE.Color(tint) }, body: { value: extra }, k: { value: .55 }, shine: { value: shine } },
      vertexShader: 'varying vec3 vN, vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform sampler2D env; uniform vec3 tint; uniform float body, k, shine; varying vec3 vN, vP;
  #include <common>
  #include <tonemapping_pars_fragment>
        void main(){ vec3 I = normalize(vP - cameraPosition), N = normalize(vN); if (dot(N,I) > 0.0) N = -N; float c = clamp(dot(-I,N),0.0,1.0); float F = 0.04 + 0.96*pow(1.0-c,5.0); F = clamp(F*1.9, 0.0, 0.85);
          vec3 R = reflect(I,N); vec2 uv = vec2( atan(R.z,R.x)*RECIPROCAL_PI2 + 0.5, asin(clamp(R.y,-1.0,1.0))*RECIPROCAL_PI + 0.5 ); vec3 e = min(texture2D(env,uv).rgb, vec3(6.0));
          float a = F*k + body; gl_FragColor = vec4( e*F*k + tint*body, a ); gl_FragColor.rgb = CustomToneMapping(gl_FragColor.rgb / max(a,1e-3))*a; gl_FragColor = vec4( mix( 1.055*pow(max(gl_FragColor.rgb/max(a,1e-3),0.0),vec3(1.0/2.4))-0.055, 12.92*gl_FragColor.rgb/max(a,1e-3), vec3(lessThanEqual(gl_FragColor.rgb/max(a,1e-3),vec3(0.0031308))) )*a, a );
          float s = dot(R, vec3(.81, -.586, 0.0)), v = smoothstep(-.546,-.533,s)*(1.0-smoothstep(-.482,-.469,s)) + .75*smoothstep(-.452,-.444,s)*(1.0-smoothstep(-.434,-.426,s));
          v *= shine * mix(.3, 1.0, smoothstep(-.3, -.07, R.y)); gl_FragColor += vec4(vec3(.94, .97, 1.0) * v, v); }`
    });
  }

  const B = M.box;
  const cpu = middle(B.CPU);
  const ssd = middle(B.SSD);
  const ram = middle([B.RAM1[0], B.RAM2[1]]);
  const board = middle(B.Board);
  const between = (a, b, t = .5) => a.clone().lerp(b, t);
  const TABLE = new THREE.Vector3(-6.3, 0, 2.55);
  const DOWN = new THREE.Vector3(0, .8, .64).normalize();
  const POSES = {
    home: { a: V(2.68, 0, 2.08), d: V(-3.45, -20.6, 4.3).normalize(), w: 10.85, h: 7.1, fill: 1.35 },
    leanCpu: { a: V(2.62, 0, 2.1), d: V(-1.3, -20.6, 5.0).normalize(), w: 10.7, h: 7, fill: 1.35 },
    leanSync: { a: V(2.62, 0, 2.08), d: V(-1.7, -20.6, 3.8).normalize(), w: 10.7, h: 7, fill: 1.35 },
    leanFilm: { a: V(2.42, 0, 2.2), d: V(-2.6, -20.6, 3.9).normalize(), w: 10.6, h: 7, fill: 1.35 },
    leanPage: { a: V(2.62, 0, 2.04), d: V(-1.9, -20.6, 3.0).normalize(), w: 10.7, h: 7, fill: 1.35 },
    screen: { a: V(.08, .7, 2.86), d: V(-.95, -9.3, .62).normalize(), w: 6.1, h: 4.3, fill: 1.35 },
    board: { a: shift(board, .34, .08), d: toward(.39, .30, 7.2), w: 3.5, h: 3.75, fill: 1.9, door: 1, near: 3.6 },
    tour: { a: shift(between(between(cpu, ram), ssd, .42), .06, .12), d: toward(.55, .42, 5.2), w: 2.15, h: 2.45, fill: 2.15, door: 1 },
    cpu: { a: shift(cpu, .06, -.02), d: toward(-.95, .54, 2.75), w: 1.5, h: 1.32, fill: 2.05, door: 1, cooler: 0, lit: ['cpu'] },
    ram: { a: shift(ram, -.02, -.02), d: toward(.58, -.23, 4.0), w: 1.75, h: 1.9, fill: 2.05, door: 1, lit: ['ram'] },
    ssd: { a: shift(ssd, .10, .03), d: toward(-.72, -.64, 2.9), w: 1.4, h: 1.0, fill: 2.05, door: 1, lit: ['ssd'] },
    labCpu: { a: shift(cpu, .10, -.10), d: toward(.12, .24, 4.2), w: 1.55, h: 1.7, fill: 1.95, door: 1, cooler: 0, lit: ['cpu'] },
    labSync: { a: shift(between(cpu, ram), .02, -.04), d: toward(.22, .16, 4.0), w: 1.75, h: 1.8, fill: 1.95, door: 1, cooler: 0, lit: ['cpu', 'ram'] },
    labPage: { a: shift(between(ram, ssd), -.06, .02), d: toward(.26, .04, 3.85), w: 1.95, h: 2.0, fill: 1.95, door: 1, lit: ['ram', 'ssd'] }
  };
  const HOMES = ['home', 'leanCpu', 'leanSync', 'leanPage', 'leanFilm'].map(name => ({ at: POSES[name].a, rest: POSES[name].a.y }));
  function frameHomes(box) {
    const wide = box.w / Math.max(1, box.h);
    const spare = (box.h * POSES.home.w / box.w - POSES.home.h) / 2;
    const low = box.w > innerWidth * .8 ? 0 : spare * .92 * clamp((1.33 - wide) / .22);
    for (const item of HOMES) item.at.y = item.rest - .72 * clamp((wide - 1.3) / .36) + low;
  }
  const VALUES = ['door', 'cooler', 'cpu', 'ram', 'ssd', 'fill', 'w', 'h', 'near'];
  const makePose = () => ({ a: new THREE.Vector3(), d: new THREE.Vector3(0, 0, 1), door: 0, cooler: 1, cpu: 0, ram: 0, ssd: 0, fill: 1, w: 1, h: 1, near: 0 });
  const copyPose = (from, to = makePose()) => { to.a.copy(from.a); to.d.copy(from.d); for (const key of VALUES) to[key] = from[key]; return to; };
  const DESK = { a: new THREE.Vector3(), d: DOWN, w: 1, h: 1, fill: 1.35 };
  function frameDesk({ u, v, top, tag, wide = v[0] }) {
    const focal = innerHeight / SPREAD, width = Math.max(60, region.w), height = Math.max(60, region.h), em = region.em || 14;
    const side = width / 2 - em * (shape === 'tall' ? .3 : 1), half = (u[1] - u[0]) / 20, long = (v[1] - v[0]) / 10, high = top / 10 - .06;
    const fit = extra => {
      const far = Math.max(12, height / 2 - tag * em - extra), near = Math.max(12, height / 2 - em - extra);
      const p = DOWN.y * focal - DOWN.z * far, share = near / (DOWN.y * focal + DOWN.z * near);
      const distance = (long + high * (DOWN.y * far + DOWN.z * focal) / p) / (far / p + share);
      return { distance: distance, near: share * distance, fits: distance + DOWN.z * ((wide - v[0]) / 10 - share * distance) >= focal * half / side };
    };
    let best = fit(0);
    if (!best.fits) {
      let low = 0, more = height / 2 - 12;
      for (let i = 0; i < 24; i++) { const mid = (low + more) / 2; best = fit(mid); if (best.fits) more = mid; else low = mid; }
    }
    DESK.a.set((u[0] + u[1]) / 20, .06, -v[0] / 10 - best.near).add(TABLE);
    DESK.w = half * 2;
    DESK.h = best.distance * SPREAD * height / innerHeight;
    return DESK;
  }
  function setPose(name, to) {
    const p = POSES[name] || frameDesk(stage.layout.views[name]);
    to.a.copy(p.a); to.d.copy(p.d); to.w = p.w; to.h = p.h; to.fill = p.fill; to.near = p.near || 0;
    to.door = p.door || 0; to.cooler = p.cooler === undefined ? 1 : p.cooler;
    for (const key of ['cpu', 'ram', 'ssd']) to[key] = p.lit && p.lit.includes(key) ? 1 : 0;
    return to;
  }
  const turnTo = (a, b, e) => { const q = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a, b), e); return a.clone().applyQuaternion(q).normalize(); };

  function mix(from, goal, e, to, u = e) {
    to.a.copy(from.a).lerp(goal.a, e);
    to.d.copy(turnTo(from.d, goal.d, e));
    for (const key of ['w', 'h']) to[key] = Math.exp(lerp(Math.log(from[key]), Math.log(goal[key]), e));
    to.fill = lerp(from.fill, goal.fill, e);
    to.near = lerp(from.near, goal.near, e);
    to.door = goal.door >= from.door ? lerp(from.door, goal.door, ramp(u, .04, .72)) : lerp(from.door, goal.door, ramp(u, .35, 1));
    to.cooler = lerp(from.cooler, 1, ramp(u, 0, .4));
    for (const key of ['cpu', 'ram', 'ssd']) to[key] = lerp(from[key], 0, ramp(u, 0, .3));
    return to;
  }

  const st = { pose: 'home', trip: null, hover: null };
  const view = makePose();
  const aim = makePose();
  let region = { x: 0, y: 0, w: 1, h: 1 };
  let wantRegion = { x: 0, y: 0, w: 1, h: 1 };
  let yaw = 0, pitch = 0, toYaw = 0, toPitch = 0, spin = 0, dirty = true, stageOn = false, drag = null, gap = 9, glow = 0, pulse = 0, pace = 16, streak = 0;

  function evaluate() {
    setPose(st.pose, aim);
    if (!st.trip) return copyPose(aim, view);
    const u = st.trip.t;
    const e = smooth(u);
    mix(st.trip.from, aim, e, view, u);
    view.cooler = aim.cooler < 1 ? lerp(st.trip.from.cooler, aim.cooler, ramp(u, .62, .97)) : lerp(st.trip.from.cooler, 1, st.trip.late ? ramp(u, .5, .8) : ramp(u, 0, .4));
    if (st.trip.late) {
      view.door = lerp(st.trip.from.door, aim.door, ramp(u, .6, 1));
      if (stageOn && stage.state.chip < 1) view.a.copy(st.trip.from.a).lerp(stage.pathOf(stage.state.chip), ramp(u, 0, .22)).lerp(aim.a, ramp(u, .5, 1));
    }
    for (const key of ['cpu', 'ram', 'ssd']) view[key] = aim[key] >= st.trip.from[key] ? lerp(st.trip.from[key], aim[key], ramp(u, .66, 1)) : lerp(st.trip.from[key], aim[key], ramp(u, 0, .35));
    return view;
  }
  function go(name, seconds) {
    const from = copyPose(view);
    const old = st.pose;
    st.pose = name;
    setPose(name, aim);
    const far = Math.abs(Math.log(from.w / aim.w)) + from.a.distanceTo(aim.a) * .16;
    st.trip = { from: from, t: 0, d: calm ? .01 : seconds || clamp(1.0 + far * .55, 1.0, 2.6), late: name === 'near' && old === 'cpu' };
    toYaw = toPitch = 0;
    dirty = true;
  }

  const limit = () => (view.w < 5 ? (innerWidth < 700 ? .14 : .40) : .34);
  const corner = local(0, 0, 0);
  const inCase = p => { const q = p.clone().sub(corner); return { x: q.dot(right), z: q.dot(up), o: q.dot(out) }; };
  function through(p) {
    if (view.fill < 1.75) return true;
    const from = inCase(p), to = inCase(view.a);
    if (from.o <= 0) return true;
    const t = from.o / (from.o - to.o), x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
    return x > .42 && x < CW - .3 && z > .3 && z < CH - .3;
  }
  function apply() {
    const W = innerWidth, H = innerHeight;
    const distance = Math.max(view.near, Math.max(view.h * H / Math.max(60, region.h), view.w * H / Math.max(60, region.w)) / SPREAD);
    const sweep = view.door * THREE.MathUtils.degToRad(128);
    const along = right.clone().negate().applyAxisAngle(up, sweep);
    const normal = new THREE.Vector3().crossVectors(up, along);
    const hinge = V(...M.piv.Door);
    const place = k => { const q = view.d.clone().multiplyScalar(distance).applyAxisAngle(up, yaw * k); q.applyAxisAngle(new THREE.Vector3().crossVectors(up, q).normalize(), -pitch); return q.add(view.a); };
    const door = p => { const q = p.clone().sub(hinge), s = q.dot(along); return { d: q.dot(normal), near: s > -.35 && s < CW + .3 && p.y < CH + .7 }; };
    const home = door(place(0));
    let k = 1;
    for (; k > 0; k -= .1) { const at = place(k), c = door(at); if ((!c.near || (Math.abs(c.d) > .35 && (!home.near || c.d * home.d > 0))) && through(at)) break; }
    camera.position.copy(place(Math.max(0, k)));
    { const c = door(camera.position); gap = c.near ? Math.abs(c.d) : 9; }
    camera.lookAt(view.a);
    camera.setViewOffset(W, H, W / 2 - (region.x + region.w / 2), H / 2 - (region.y + region.h / 2), W, H);
    camera.near = clamp(camera.position.distanceTo(view.a) * .06, .05, 1.5);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    G.Door.rotation.y = sweep;
    COOL.value = view.cooler;
    const solid = view.cooler > .995, gone = view.cooler < .004;
    for (const g of ghosts) { g.pre.visible = !solid && !gone; g.mesh.visible = !gone; if (g.material.transparent === solid) { g.material.transparent = !solid; g.material.needsUpdate = true; } g.material.opacity = view.cooler; }
    const focus = Math.max(view.cpu, view.ram, view.ssd), inside = clamp((view.fill - 1.35) / .55), outside = lerp(1, .42, inside);
    panel.dim(lerp(1, .16, inside));
    cinema.dim.value = lerp(1, .16, inside);
    patchOfSun.material.opacity = .34 * (1 - inside);
    patchOfSun.visible = inside < .98;
    renderer.setClearColor(CLEAR.copy(WALL).multiplyScalar(outside));
    for (const key in DIM) {
      const own = key === 'CPU' ? view.cpu : key === 'RAM1' || key === 'RAM2' ? view.ram : key === 'SSD' ? view.ssd : 0;
      const lit = key === 'CaseIn' || INNER.has(key);
      DIM[key].value = (lit ? view.fill : outside) * lerp(1, lerp(.62, 1.05, own / Math.max(focus, 1e-4)), focus);
    }
    for (const key in rings) for (const mesh of rings[key]) {
      const hovered = [].concat(st.hover).includes(key) ? glow : 0;
      const value = key.endsWith('Far') ? hovered : Math.max(view[key], hovered);
      mesh.material.opacity = value;
      mesh.visible = value > .01;
      if (key === 'cpu') mesh.scale.setScalar(1 + .07 * pulse);
    }
    G.Rotor.setRotationFromAxisAngle(right, spin);
    G.RotorF1.setRotationFromAxisAngle(right, spin * .8 + 1);
    G.RotorF2.setRotationFromAxisAngle(right, spin * .8);
  }

  const WALL = new THREE.Color(0xb9bcc0), CLEAR = new THREE.Color();
  const rings = {};
  function ring(name, x, z, y, w, h, r, thick = .0085, color = 0xff7a1a) {
    const outline = (a, b, c) => { const s = new THREE.Shape(), l = -a / 2, t = -b / 2; s.moveTo(l + c, t); s.lineTo(l + a - c, t); s.quadraticCurveTo(l + a, t, l + a, t + c); s.lineTo(l + a, t + b - c); s.quadraticCurveTo(l + a, t + b, l + a - c, t + b); s.lineTo(l + c, t + b); s.quadraticCurveTo(l, t + b, l, t + b - c); s.lineTo(l, t + c); s.quadraticCurveTo(l, t, l + c, t); return s; };
    const shape = outline(w + 2 * thick, h + 2 * thick, r + thick);
    shape.holes.push(outline(w, h, r));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 12), new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true }));
    mesh.position.copy(local(x, y, z));
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, out));
    mesh.renderOrder = 5;
    scene.add(mesh);
    (rings[name] = rings[name] || []).push(mesh);
  }
  const around = (name, box, pad, r, thick) => ring(name, (box[0][0] + box[1][0]) / 2, (box[0][2] + box[1][2]) / 2, box[0][1] - .01, box[1][0] - box[0][0] + pad * 2, box[1][2] - box[0][2] + pad * 2, r, thick);

  function perforated() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = '#d8dadd'; x.fillRect(0, 0, 128, 128);
    const g = x.createRadialGradient(64, 58, 20, 64, 64, 46); g.addColorStop(0, '#141517'); g.addColorStop(.82, '#26282b'); g.addColorStop(1, '#b9bcc0'); x.fillStyle = g; x.beginPath(); x.arc(64, 64, 45, 0, 7); x.fill();
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  }

  await MeshoptDecoder.ready;
  const tex = {};
  await Promise.all(Object.keys(A.tex).map(async key => { tex[key] = await loadTex(key, { srgb: !/^(n_|orm_|glyphs|sh_)/.test(key), channel: /^(lm_|col_|screen|sh_)/.test(key) ? 1 : 0, mip: !/^(lm_|sh_)/.test(key) }); }));
  const hdr = text => { const d = new HDRLoader().parse(bytes(text)), t = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type); t.flipY = true; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  const roomMap = hdr(A.env.room), pmrem = new THREE.PMREMGenerator(renderer);
  const envRoom = pmrem.fromEquirectangular(roomMap).texture, envInner = pmrem.fromEquirectangular(hdr(A.env.inner)).texture;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const model = await loader.parseAsync(bytes(A.glb), '');
  model.scene.updateMatrixWorld(true);
  for (const node of [...model.scene.children]) {
    const pivot = M.piv[node.name];
    if (pivot) { const holder = new THREE.Group(); holder.position.copy(V(...pivot)); holder.updateMatrixWorld(true); scene.add(holder); holder.attach(node); G[node.name] = holder; } else { scene.add(node); G[node.name] = node; }
  }
  const panel = createScreen(tex.screen, tex.glyphs, maxAniso);
  const cinema = createPlayer(THREE, true), screens = [];
  for (const group in G) {
    const list = [];
    G[group].traverse(o => { if (o.isMesh) list.push(o); });
    for (const mesh of list) {
      const source = mesh.material, name = source.name.replace(/\.\d+$/, ''), map = MAPS[group];
      if (group === 'Screen') { mesh.material = panel.material; screens.push(mesh); continue; }
      if (name === 'glass') { mesh.material = glassMaterial(roomMap, 0x9fb5b2, .035, .1); mesh.renderOrder = 3; continue; }
      if (name === 'glassEdge') { mesh.material = glassMaterial(roomMap, 0x5aa39b, .62); mesh.renderOrder = 4; continue; }
      const m = new THREE.MeshStandardMaterial({ name, color: source.color, roughness: source.roughness, metalness: source.metalness, side: THREE.DoubleSide, forceSinglePass: true });
      const inner = INNER.has(group) || (group === 'Case' && INNER_PARTS.test(name));
      m.envMap = inner ? envInner : envRoom;
      m.envMapIntensity = inner ? 1.1 : 1;
      if (map && tex['lm_' + map]) { m.lightMap = tex['lm_' + map]; m.lightMapIntensity = Math.PI * M.lmscale[map]; }
      if (group === 'Desk') { m.map = tex.col_Desk; m.color.set(0xffffff); }
      if (group === 'Pad') { m.map = tex.col_Pad; m.color.set(0xffffff); }
      if (group === 'Legends') { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8; }
      if (name === 'perf') { m.map = perforated(); m.color.set(0xffffff); m.metalness = .75; m.roughness = .5; }
      if (name === 'pcb') { m.map = tex.pcb; m.normalMap = tex.n_pcb; m.normalScale.set(.8, .8); m.metalnessMap = m.roughnessMap = tex.orm_pcb; m.metalness = 1; m.roughness = 1; m.color.set(0xffffff); }
      if (name === 'sk') { m.map = tex.socket; m.color.set(0xffffff); }
      if (name === 'led') { m.emissive.set(0xffffff); m.emissiveIntensity = .9; }
      patch(m, inner && group === 'Case' ? 'CaseIn' : group, inner ? .85 : .8, group === 'Board' ? tex.sh_Board : null);
      mesh.material = m;
      if (group === 'Cooler') { const pre = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })); pre.position.copy(mesh.position); pre.quaternion.copy(mesh.quaternion); pre.scale.copy(mesh.scale); pre.renderOrder = 1; mesh.renderOrder = 2; mesh.parent.add(pre); ghosts.push({ mesh, material: m, pre }); }
    }
  }
  { const above = G.Wall.clone(); above.scale.y *= -1; above.position.y = 32 - above.position.y; scene.add(above); }
  around('cpu', B.CPU, .012, .045); around('ram', B.RAM1, .016, .03); around('ram', B.RAM2, .016, .03); around('ssd', B.SSD, .018, .04);
  const cx = (B.CPU[0][0] + B.CPU[1][0]) / 2, cz = (B.CPU[0][2] + B.CPU[1][2]) / 2;
  ring('pumpFar', cx, cz, B.CPU[0][1] - .47, .78, .78, .39, .03);
  around('ramFar', [B.RAM1[0], B.RAM2[1]], .035, .06, .03);
  around('ssdFar', B.SSD, .03, .06, .03);

  const STOPS = { cpu: local(cx, B.CPU[0][1] - .03, cz), ram: middle([B.RAM1[0], B.RAM2[1]]).addScaledVector(out, .05), ssd: middle(B.SSD).addScaledVector(out, .05) };
  const card = stage => new THREE.MeshBasicMaterial({ map: stage.drawCard(), transparent: true, toneMapped: false, depthTest: false });
  let cards = [];
  function setParcels(list) {
    cards.forEach((mesh, i) => {
      const item = list[i];
      mesh.visible = Boolean(item);
      if (!item) return;
      const t = smooth(item.t), from = STOPS[item.from], to = STOPS[item.to];
      mesh.position.copy(from).lerp(to, t).addScaledVector(out, .06 + Math.sin(Math.PI * t) * .35);
      mesh.scale.setScalar(item.size * (item.from === item.to ? 1 : .92 + .2 * Math.sin(Math.PI * t)));
    });
    dirty = true;
  }

  function sunPatch() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 640;
    const x = c.getContext('2d');
    x.filter = 'blur(7px)';
    x.setTransform(1, -.24, -.3, 1, 250, 200);
    x.fillStyle = '#fff';
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) x.fillRect(i * 300, j * 128, 282, 112);
    x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none';
    x.globalCompositeOperation = 'destination-in';
    const fade = x.createLinearGradient(0, 0, 1024, 0); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(.5, 'rgba(0,0,0,.85)'); fade.addColorStop(.95, 'rgba(0,0,0,.1)');
    x.fillStyle = fade; x.fillRect(0, 0, 1024, 640);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 9.6), new THREE.MeshBasicMaterial({ map: t, color: 0xfffaf0, transparent: true, depthWrite: false, toneMapped: false }));
    mesh.position.set(-2.6, 4.9, -3.9);
    scene.add(mesh);
    return mesh;
  }
  const patchOfSun = sunPatch();
  const ANCHORS = {
    cpu: () => local(B.CPU[1][0] + .02, B.CPU[0][1], B.CPU[1][2] - .08), cpuTop: () => local(cx, B.CPU[0][1], B.CPU[1][2] + .2),
    ram: () => local(B.RAM2[1][0] + .02, B.RAM2[0][1], B.RAM2[1][2] - .30), ramTop: () => local((B.RAM1[0][0] + B.RAM2[1][0]) / 2, B.RAM2[0][1], B.RAM2[1][2] + .05),
    ssd: () => local(B.SSD[1][0] + .02, B.SSD[0][1], B.SSD[1][2] - .08), ssdTop: () => local((B.SSD[0][0] + B.SSD[1][0]) / 2, B.SSD[0][1], B.SSD[1][2] + .05),
    bridge: () => local((cx + B.RAM1[0][0]) / 2, B.CPU[0][1] - .1, cz - .12), below: () => local((B.SSD[0][0] + B.SSD[1][0]) / 2, B.SSD[0][1], B.SSD[0][2] - .34),
    pump: () => local(cx + .37, B.CPU[0][1] - .46, cz), pumpLow: () => local(cx - .26, B.CPU[0][1] - .46, cz + .26), ssdPart: () => local(B.SSD[0][0] + .06, B.SSD[0][1], B.SSD[0][2] + .05), ramPart: () => local(B.RAM2[1][0], B.RAM2[0][1], B.RAM2[0][2] + .3),
    screen: () => V(.08, .7, 4.75), wait: () => V(1.32, .7, 2.632), waitA: () => V(1.32, .7, 3.62), waitC: () => V(1.32, .7, 1.77), winA: () => V(-1.98, .7, 3.305), winB: () => V(2.14, .7, 3.305), winC: () => V(2.14, .7, 2.494), winD: () => V(-1.98, .7, 2.494), caseEdge: () => local(CW, 0, CH * .62)
  };
  for (const key in ANCHORS) ANCHORS[key] = ANCHORS[key]();
  const chipParts = [];
  G.CPU.updateMatrixWorld(true);
  G.CPU.traverse(o => { if (o.isMesh) chipParts.push(o); });
  const stage = createStage(THREE, { center: TABLE, env: envRoom, aniso: maxAniso, chip: chipParts, basis: { origin: local(cx, B.CPU[1][1], cz), right, up, out, height: B.CPU[1][1] - B.CPU[0][1] } });
  {
    const material = card(stage), plane = new THREE.PlaneGeometry(.34, .34);
    cards = [0, 1, 2, 3].map(() => { const mesh = new THREE.Mesh(plane, material); mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, out)); mesh.renderOrder = 7; mesh.visible = false; scene.add(mesh); return mesh; });
  }
  const reel = {};
  for (const n of [1, 2, 9, 10]) { const map = stage.stream.film(n).clone(); map.channel = tex.screen.channel; map.flipY = tex.screen.flipY; map.needsUpdate = true; reel[n] = map; }
  cinema.material.map = reel[1];
  let movie = null;
  function setFilm(now) {
    movie = now;
    const material = now ? cinema.material : panel.material;
    for (const mesh of screens) mesh.material = material;
    if (now) {
      cinema.material.map = reel[now.n];
      cinema.set({ Pan: now.part, Veil: now.wait ? .82 : 0, Spin: now.wait ? 0 : -1, Done: (now.n - 1 + now.part) / 10, Load: now.load / 10, Icon: 1, Total: 10 });
    }
    dirty = true;
  }
  const probe = new THREE.Vector3();
  let shape = 'wide';
  function anchor(name) { probe.copy(name.startsWith('@') ? stage.anchor(name.slice(1)) : ANCHORS[name]).project(camera); return { x: (probe.x + 1) / 2 * innerWidth, y: (1 - probe.y) / 2 * innerHeight, front: probe.z < 1 }; }

  canvas.addEventListener('pointerleave', () => { if (!drag && options.onOver) options.onOver(null, null); });
  canvas.addEventListener('pointerdown', e => { if (stageOn && options.onGrab && options.onGrab(stage.hit(aimAt(e)), stage.point(caster), e)) return; drag = { x: e.clientX, y: e.clientY, yaw: toYaw, pitch: toPitch, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) { if (options.onOver) { if (stageOn) options.onOver(stage.hit(aimAt(e)), stage.point(caster), e); else options.onOver(null, null, e); } return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; }
    if (drag.moved) { const k = limit(); toYaw = clamp(drag.yaw - dx * .0032, -k, k); toPitch = clamp(drag.pitch + dy * .0026, view.w < 5 ? -.25 : -.05, .42); dirty = true; }
  });
  const drop = e => { if (drag && !drag.moved && e.type === 'pointerup' && options.onPick) options.onPick(pick(e)); drag = null; };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  const caster = new THREE.Raycaster();
  function aimAt(e) { caster.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); return caster; }
  function touchable() {
    const grow = (low, high, pad) => [new THREE.Vector3(low[0] - pad, low[1] - .01, low[2] - pad), new THREE.Vector3(high[0] + pad, high[1], high[2] + pad)];
    const pump = view.cooler < .5 ? [] : [[...grow([cx - .39, B.CPU[0][1] - .47, cz - .39], [cx + .39, B.CPU[1][1], cz + .39], 0), 'cpu']];
    return [...pump, [...grow(...B.CPU, .02), 'cpu'], [...grow(B.RAM1[0], B.RAM2[1], .04), 'ram'], [...grow(...B.SSD, .05), 'ssd']];
  }
  function pick(e) {
    aimAt(e);
    const from = caster.ray.origin.clone().sub(V(...M.caseloc));
    const flat = v => new THREE.Vector3(v.dot(right), -v.dot(out), v.dot(up));
    const ray = new THREE.Ray(flat(from), flat(caster.ray.direction));
    let best = null;
    for (const [low, high, name] of touchable()) {
      const hit = ray.intersectBox(new THREE.Box3(low, high), new THREE.Vector3());
      if (hit) { const d = hit.distanceTo(ray.origin); if (!best || d < best.d) best = { d, name }; }
    }
    if (best) return best.name;
    for (const [group, name] of [['Screen', 'screen'], ['Case', 'board']]) if (caster.ray.intersectsBox(new THREE.Box3().setFromObject(G[group]))) return name;
    return null;
  }

  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; dirty = true; }
  function setRegion(box, now) { wantRegion = box; region.em = box.em; if (/^(home|lean)/.test(st.pose)) frameHomes(box); if (now) region = { ...box }; dirty = true; }
  function draw() { evaluate(); apply(); paint(); }
  function paint() {
    G.CPU.visible = !stageOn || stage.state.chip <= 0;
    renderer.clear();
    renderer.render(scene, camera);
    if (stageOn) { stage.refresh(); renderer.render(stage.scene, camera); }
  }

  function tick(ms) {
    const dt = clamp(ms / 1000, 0, .05);
    if (st.trip) { st.trip.t += dt / st.trip.d; if (st.trip.t >= 1) { st.trip = null; if (options.onArrive) options.onArrive(); } dirty = true; }
    for (const key of ['x', 'y', 'w', 'h']) { const d = wantRegion[key] - region[key]; if (Math.abs(d) > .4) { region[key] += calm ? d : d * (1 - Math.exp(-dt * 6)); dirty = true; } else region[key] = wantRegion[key]; }
    const wanted = st.hover ? 1 : 0;
    if (Math.abs(wanted - glow) > .005) { glow += (wanted - glow) * (1 - Math.exp(-dt * 14)); dirty = true; }
    if (Math.abs(toYaw - yaw) + Math.abs(toPitch - pitch) > 1e-4) { const k = 1 - Math.exp(-dt * 11); yaw += (toYaw - yaw) * k; pitch += (toPitch - pitch) * k; dirty = true; }
    if (pulse > 0) { pulse = Math.max(0, pulse - dt * 2.2); dirty = true; }
    if (stageOn && stage.tick(dt, calm)) dirty = true;
    if (movie && movie.wait && !calm && dt > 0) { movie.spin = (movie.spin || 0) + dt * 4.6; cinema.set({ Spin: movie.spin % 6.2832 }); dirty = true; }
    if (!dirty) { streak = 0; return false; }
    dirty = false;
    spin += dt * 7;
    draw();
    keepPace(ms);
    return true;
  }

  function keepPace(ms) {
    streak++;
    pace = streak < 5 ? 16 : pace * .92 + ms * .08;
    if (options.ratio || streak < 60 || pace < 27 || ratio <= .75) return;
    ratio = Math.max(.75, ratio * .8);
    renderer.setPixelRatio(ratio);
    resize();
    streak = 0;
  }

  function upload() {
    const maps = new Set([...stage.counter.prepare(), ...stage.pages.prepare(), ...stage.stream.prepare(), ...stage.open.prepare()].map(material => material.map));
    stage.scene.traverse(o => { if (o.material) { maps.add(o.material.map); maps.add(o.material.userData.done); } });
    for (const map of Object.values(reel)) maps.add(map);
    for (const map of maps) if (map) renderer.initTexture(map);
  }

  function warmUp() {
    resize();
    region = { x: 0, y: 0, w: innerWidth, h: innerHeight };
    const keep = copyPose(view);
    evaluate();
    setParcels([{ from: 'ssd', to: 'ssd', t: 0, size: 1 }]);
    setFilm({ n: 1, part: 0, load: 1, wait: true });
    for (const half of [.5, 1]) {
      view.cooler = half;
      view.cpu = view.ram = view.ssd = .5;
      st.hover = 'pumpFar'; glow = .5;
      apply();
      for (const key in rings) for (const mesh of rings[key]) { mesh.visible = true; mesh.material.opacity = .5; }
      renderer.setScissorTest(true); renderer.setScissor(0, 0, 2, 2);
      renderer.render(scene, camera);
      renderer.setScissorTest(false);
    }
    setParcels([]);
    setFilm(null);
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 2, 2); renderer.render(scene, camera); renderer.setScissorTest(false);
    setPose('rows', view);
    apply();
    stage.setJobs(['film', 'image', 'zip', 'extra'].map(kind => ({ id: kind, kind: kind, burst: 1 })));
    Object.assign(stage.state, { mat: 1, chip: 1, ruler: 1, busy: 1, photo: 1 });
    upload();
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 2, 2);
    renderer.render(scene, camera);
    Object.assign(stage.counter.state, { key: 1, glow: 1 });
    Object.assign(stage.pages.state, { list: [1, 2], steps: [{ page: 1, hit: false, frame: 0, evicted: null, frames: [1, null, null] }, { page: 1, hit: true, frame: 0, evicted: null, frames: [1, null, null] }], at: 1.5 });
    Object.assign(stage.locks.state, { frames: [{ keys: ['A', 'B', 'B', 'A'], photo: { A: 0, B: 1 } }], waits: ['A', 'B'].map((who, i) => ({ who: who, lock: 1 - i, from: 0, to: 9 })), pull: { A: 1, B: 1 }, spare: 1 });
    Object.assign(stage.stream.state, { ops: [{ play: 1, from: 0, got: 2, to: 1, over: null, link: 'down', tray: [null, 2, null], count: 1, shown: 1, next: 3, read: 0, write: 1 }], at: .5, net: [1], spots: [0] });
    Object.assign(stage.open.state, { ops: [{ op: 'open', slot: 0 }, { op: 'inside', shared: [4, 5], down: 6, play: 3 }, { op: 'run', load: 6, play: 4, cut: true }], at: 2.5, strip: 1, split: 1, zoom: .5 });
    for (const set of ['cpu', 'cpu', 'sync', 'sync', 'lock', 'lock', 'page', 'page', 'stream', 'stream', 'open', 'open']) { stage.state.set = set; stage.refresh(); renderer.render(stage.scene, camera); }
    renderer.setScissorTest(false);
    stage.state.set = 'cpu';
    Object.assign(stage.counter.state, { key: 0, glow: 0 });
    Object.assign(stage.locks.state, { frames: [stage.locks.start], waits: [], pull: { A: 0, B: 0 }, spare: 0 });
    Object.assign(stage.pages.state, { list: [], steps: [], at: 0 });
    Object.assign(stage.stream.state, { ops: [], at: 0, net: [], spots: [] });
    Object.assign(stage.open.state, { ops: [], at: 0, strip: 0, split: 0, zoom: 0 });
    Object.assign(stage.state, { mat: 0, chip: 0, ruler: 0, busy: 0, photo: 0 });
    st.hover = null; glow = 0;
    copyPose(keep, view);
    dirty = true;
  }
  warmUp();

  return {
    tick, draw, resize, setRegion, go, anchor, pick,
    work: () => panel.read(),
    setWork(progress, status) { panel.set(progress, status); dirty = true; },
    pulse() { pulse = 1; dirty = true; },
    setParcels, setFilm, showing: () => movie !== null, stage, deskPoint(e) { return stage.point(aimAt(e)); }, showStage(on) { stageOn = on; dirty = true; },
    setLayout(name) { if (shape === name) return; shape = name; stage.setLayout(name); upload(); dirty = true; },
    project(p) { probe.copy(p).project(camera); return { x: (probe.x + 1) / 2 * innerWidth, y: (1 - probe.y) / 2 * innerHeight }; },
    get ratio() { return ratio; },
    hover(name) { st.hover = name; dirty = true; },
    wake() { dirty = true; },
    look() { toYaw = toPitch = 0; dirty = true; },
    get view() { return view; }, get moving() { return Boolean(st.trip); }, get turned() { return Math.abs(toYaw) + Math.abs(toPitch) > .02; }, get arriving() { return st.trip ? st.trip.t : 1; },
    info: renderer.info, gl: renderer.getContext(),
    debug: { THREE, renderer, scene, camera, G, right, out, up, local, view, POSES, st, apply, evaluate, limit, region: () => region, setTurn(y, p) { yaw = toYaw = y; pitch = toPitch = p; }, gap: () => gap, CW, CH, setPose, mix, copyPose, makePose, smooth, screen: panel }
  };
}

window.createScene = createScene;
