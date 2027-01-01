/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createCounter } from './counter.js';
import { createPages } from './pages.js';
import { createLocks } from './locks.js';
import { createStream } from './stream.js';
import { createOpen } from './open.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { const x = clamp(t); return x * x * (3 - 2 * x); };

const LOOK = {
  film: { base: '#282d35', mark: '#c9d0d8' },
  image: { base: '#2c69a6', mark: '#ffffff' },
  zip: { base: '#d4d9de', mark: '#39424c' },
  extra: { base: '#8d98a3', mark: '#ffffff' }
};
const BLOCK = { w: .95, h: .72, d: 2.2 };
const FLOOR = .36;
const RULER = { d: 3.3, h: .12, edge: 1.3 };
const ROW = RULER.d / 2 + .16 + BLOCK.d / 2;
const PHOTO = { w: 6.2, d: 4.5 };
const RUSH = .46;
const REST = .8;
const LAND = .6;
const HOP = .36;

const LAYOUTS = {
  wide: {
    mat: { w: 42, d: 20.4, v: 3 }, chip: { u: -13.9, v: 3.6 }, line: { start: -9, gap: 3.3, tight: 2.1, v: 3.6, cols: 8 }, photo: { u: -.6, v: 3.5 }, arrow: { u: -10.35, v: 3.6, turn: 0 },
    span: 30, base: -4.8, step: 6.3, apart: 0, dim: { u: -15, scale: 1, v: 1.75, step: 1.8 },
    views: { near: { u: [-16.9, 3.9], v: [-6.5, 5.8], top: 1.3, tag: 3.6 }, table: { u: [-16.6, 16.6], v: [-6.5, 5], top: 2.6, tag: 3.9 }, rows: { u: [-16.6, 16.6], v: [-6.5, 11.6], top: 1.2, tag: 3.3 }, count: { u: [-17.8, 17.8], v: [-8.2, 7.8], top: 1.6, tag: 2.6, wide: 2.5 }, keys: { u: [-17.8, 17.8], v: [-8.2, 7.8], top: 1.6, tag: 2.6, wide: 2.5 }, pair: { u: [-17.8, 17.8], v: [.2, 7.9], top: 1.4, tag: 2.6 }, page: { u: [-17, 17], v: [-7.4, 9.9], top: 1.4, tag: 2.6 }, film: { u: [-17.8, 17.8], v: [-6.9, 9.8], top: 2.2, tag: 2.8, wide: -5.5 }, flow: { u: [-17.4, 17.4], v: [.8, 9.8], top: 2.2, tag: 2.8, wide: 2 }, open: { u: [-17.5, 17.5], v: [-.7, 9.3], top: 1.7, tag: 2.8 }, inside: { u: [-17.5, 17.5], v: [-1.3, 9.5], top: 1.7, tag: 2.8 }, turns: { u: [-17.5, 17.5], v: [-7.1, 9.3], top: 1.7, tag: 2.8 } }
  },
  tall: {
    mat: { w: 21.4, d: 46, v: 10 }, chip: { u: -6.3, v: 15.8 }, line: { start: -8.8, gap: 2.2, tight: .35, v: 5.3, cols: 6 }, photo: { u: 4.6, v: 15.8 }, arrow: { u: -2.9, v: 13.2, turn: -Math.PI / 2 },
    span: 15, base: -9.4, step: 5.8, apart: 1.7, dim: { u: -8.4, scale: .56, v: 3.8, step: 2.7 },
    views: { near: { u: [-8.9, 8.9], v: [-5.3, 18.8], top: 1.3, tag: 2.4 }, table: { u: [-8.9, 8.9], v: [-11.1, 17.9], top: 1.3, tag: 3.8 }, rows: { u: [-8.9, 8.9], v: [-11.1, 27], top: 1.2, tag: 2.9 }, count: { u: [-10.1, 10.1], v: [-11.1, 14.9], top: 1.6, tag: 2.8 }, keys: { u: [-10.1, 10.1], v: [-11.1, 14.6], top: 1.4, tag: 2.8 }, pair: { u: [-9.4, 9.4], v: [-1.6, 14.6], top: 1.4, tag: 2.8 }, page: { u: [-10.1, 10.1], v: [-13.2, 14.8], top: 1.4, tag: 2.8 }, film: { u: [-10.2, 10.2], v: [-13, 17.9], top: 2.2, tag: 2.6 }, flow: { u: [-10.2, 10.2], v: [-1.5, 17.9], top: 2.2, tag: 2.6 }, open: { u: [-10.2, 10.2], v: [-.4, 17.1], top: 1.7, tag: 2.6 }, inside: { u: [-10.2, 10.2], v: [-3.2, 16.1], top: 1.7, tag: 2.6 }, turns: { u: [-10.2, 10.2], v: [-8.4, 17.1], top: 1.7, tag: 2.6 } }
  }
};

function drawMark(x, kind, color, cx, cy, size, base) {
  const k = size / 100;
  x.save();
  x.translate(cx - size / 2, cy - size / 2);
  x.scale(k, k);
  x.fillStyle = x.strokeStyle = color;
  x.lineJoin = x.lineCap = 'round';
  x.lineWidth = 8;
  if (kind === 'film') { x.beginPath(); x.moveTo(24, 14); x.lineTo(84, 50); x.lineTo(24, 86); x.closePath(); x.fill(); x.stroke(); }
  if (kind === 'image') {
    x.beginPath(); x.arc(72, 26, 11, 0, 7); x.fill();
    x.beginPath(); x.moveTo(6, 84); x.lineTo(38, 36); x.lineTo(56, 62); x.lineTo(68, 48); x.lineTo(94, 84); x.closePath(); x.fill(); x.stroke();
  }
  if (kind === 'zip') {
    x.beginPath(); x.roundRect(14, 8, 72, 84, 10); x.fill();
    x.fillStyle = base;
    for (let i = 0; i < 4; i++) x.fillRect(i % 2 ? 50 : 38, 14 + i * 11, 12, 9);
    x.beginPath(); x.roundRect(37, 60, 26, 21, 5); x.fill();
  }
  if (kind === 'extra') { x.beginPath(); x.arc(50, 50, 26, 0, 7); x.stroke(); }
  x.restore();
}

function drawScenery(x, l, t, w, h, colors) {
  const sky = x.createLinearGradient(0, t, 0, t + h); sky.addColorStop(0, colors[0]); sky.addColorStop(1, colors[1]);
  x.fillStyle = sky; x.fillRect(l, t, w, h);
  x.fillStyle = colors[2]; x.beginPath(); x.arc(l + w * .72, t + h * .27, h * .1, 0, 7); x.fill();
  const hill = (color, points) => { x.fillStyle = color; x.beginPath(); x.moveTo(l, t + h); for (const [px, py] of points) x.lineTo(l + w * px, t + h * py); x.lineTo(l + w, t + h); x.closePath(); x.fill(); };
  hill(colors[3], [[0, .62], [.16, .4], [.3, .58], [.46, .3], [.63, .56], [.8, .42], [1, .64]]);
  hill(colors[4], [[0, .8], [.2, .66], [.38, .8], [.6, .62], [.82, .8], [1, .7]]);
  x.fillStyle = colors[5]; x.fillRect(l, t + h * .86, w, h * .14);
}

export function createStage(THREE, options) {
  const { center, env, aniso, chip, basis } = options;
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  group.position.copy(center);
  group.scale.setScalar(.1);
  scene.add(group);
  const cpuSet = new THREE.Group();
  group.add(cpuSet);
  let L = LAYOUTS.wide;

  const paint = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
  };
  const solid = extra => new THREE.MeshStandardMaterial(Object.assign({ roughness: .62, envMap: env, envMapIntensity: .5 }, extra));

  const sun = new THREE.DirectionalLight(0xfff0dc, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .004;
  sun.shadow.autoUpdate = false;
  scene.add(sun, sun.target);

  const plate = (w, d, h, r) => {
    const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d); s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2, curveSegments: 10 });
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, -p.getZ(i) / d + .5);
    return g;
  };
  const decal = (w, d, texture, parent = group) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: texture })); mesh.rotation.x = -Math.PI / 2; parent.add(mesh); return mesh; };
  const shades = { many: new THREE.MeshDepthMaterial(), one: new THREE.MeshDepthMaterial() };
  const shaded = mesh => { mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = mesh.isInstancedMesh ? shades.many : shades.one; return mesh; };

  const matMaterial = solid({ roughness: .92 });
  const mat = new THREE.Mesh(new THREE.BufferGeometry(), matMaterial);
  mat.receiveShadow = true;
  group.add(mat);
  const under = decal(1, 1, paint(480, 264, (x, w, h) => { x.filter = 'blur(9px)'; x.fillStyle = 'rgba(28,20,14,.6)'; x.fillRect(32, 30, w - 62, h - 58); }));
  under.renderOrder = -1;
  const arrow = decal(2, 1.6, paint(256, 205, (x, w, h) => { x.strokeStyle = '#ffffff'; x.lineWidth = 20; x.lineJoin = x.lineCap = 'round'; for (const px of [40, 140]) { x.beginPath(); x.moveTo(px + 68, 36); x.lineTo(px, h / 2); x.lineTo(px + 68, h - 36); x.stroke(); } }), cpuSet);

  const rulerTexture = (from, to) => paint(Math.round((to - from + RULER.edge * 2) * 80), 264, (x, w, h) => {
    const k = 80, x0 = RULER.edge * k;
    x.fillStyle = '#d6d9dc'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1d2126';
    for (let i = 0; i <= (to - from) * 2; i++) { const whole = i % 2 === 0, five = (from * 2 + i) % 10 === 0; x.fillRect(x0 + i * k / 2 - (five ? 3 : whole ? 2 : 1), 0, five ? 6 : whole ? 4 : 2, five ? 74 : whole ? 54 : 30); }
    x.textAlign = 'center';
    for (let i = from; i <= to; i++) { const five = i % 5 === 0; x.fillStyle = five ? '#0f1215' : '#4c545d'; x.font = (five ? '600 68px' : '400 45px') + ' "Backstage TC", sans-serif'; x.fillText(String(i), x0 + (i - from) * k, five ? 144 : 136); }
    if (to === 30) { x.font = '400 45px "Backstage TC", sans-serif'; x.textAlign = 'left'; x.fillStyle = '#39414a'; x.fillText('秒', x0 + (to - from) * k + 44, 142); }
  });
  let rulers = [];
  const rulerShapes = {}, rulerSkins = {};
  function buildRulers() {
    for (const mesh of rulers) cpuSet.remove(mesh);
    rulers = [];
    const pieces = 30 / L.span;
    rulerShapes[L.span] = rulerShapes[L.span] || plate(L.span + RULER.edge * 2, RULER.d, RULER.h, .25);
    for (let row = 0; row < 3; row++) for (let piece = 0; piece < pieces; piece++) {
      const key = L.span + '-' + piece;
      rulerSkins[key] = rulerSkins[key] || solid({ map: rulerTexture(piece * L.span, (piece + 1) * L.span), metalness: .3, roughness: .45, envMapIntensity: .55 });
      const mesh = shaded(new THREE.Mesh(rulerShapes[L.span], rulerSkins[key]));
      mesh.userData = { row: row, piece: piece };
      cpuSet.add(mesh);
      rulers.push(mesh);
    }
  }

  const die = new THREE.Group();
  die.matrixAutoUpdate = false;
  for (const source of chip) {
    const old = source.material;
    const mesh = shaded(new THREE.Mesh(source.geometry, new THREE.MeshStandardMaterial({ color: old.color, roughness: Math.max(.34, old.roughness), metalness: old.metalness, envMap: env, envMapIntensity: .95 })));
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(source.matrixWorld);
    mesh.frustumCulled = false;
    die.add(mesh);
  }
  scene.add(die);
  const homeTurn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(basis.right, basis.up, basis.out));
  const flat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)));
  const one = new THREE.Vector3(1, 1, 1);
  const seat = new THREE.Vector3();
  const away = new THREE.Matrix4().compose(basis.origin, homeTurn, one).invert();
  const place = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const path = new THREE.Vector3();
  const OUT = 2.75;
  function pathOf(t) {
    const carry = ease((t - .26) / .74);
    path.copy(basis.origin).addScaledVector(basis.out, ease(t / .34) * OUT).lerp(seat, carry);
    path.y += Math.sin(Math.PI * carry) * 1.1;
    return path;
  }
  function placeChip(t, aside, low) {
    const e = clamp(t);
    const p = pathOf(e);
    p.x -= aside * 2.8;
    p.y -= e * low;
    place.compose(p, turn.copy(homeTurn).slerp(flat, ease((e - .34) / .6)), one);
    die.matrix.multiplyMatrices(place, away);
    die.matrixWorldNeedsUpdate = true;
  }
  const top = basis.height * 10 + FLOOR;
  const glow = decal(5.7, 5.7, paint(256, 256, x => { x.strokeStyle = '#ff7a1a'; x.lineWidth = 13; x.beginPath(); x.roundRect(20, 20, 216, 216, 30); x.stroke(); }), cpuSet);

  const photoShape = plate(PHOTO.w, PHOTO.d, .05, .12);
  const printed = (colors, lines) => paint(744, 540, (x, w, h) => {
    x.fillStyle = '#f7f8f9'; x.fillRect(0, 0, w, h);
    x.save(); x.beginPath(); x.rect(30, 30, w - 60, h - 60); x.clip();
    drawScenery(x, 30, 30, w - 60, h - 60, colors);
    x.restore();
    x.fillStyle = '#f7f8f9';
    if (lines) for (const i of [1, 2]) x.fillRect(30 + (w - 60) * i / 3 - 2, 30, 4, h - 60);
  });
  const PICTURES = {
    grey: ['#a9b0b7', '#bcc2c8', '#cdd2d6', '#949ca4', '#858d96', '#a3aab1'],
    blue: ['#3f8ed0', '#bfe0f3', '#fff1c9', '#3f6f9c', '#2c5278', '#7fb7d8'],
    green: ['#7fbfc4', '#e4f0dd', '#fff3cf', '#5f9a79', '#2f6b4f', '#9cc7a6']
  };
  function makePhoto(before, after, lines) {
    const reach = { value: 0 };
    const material = solid({ map: printed(PICTURES[before], lines), roughness: .5, envMapIntensity: .4 });
    const done = { value: printed(PICTURES[after], lines) };
    material.onBeforeCompile = s => {
      s.uniforms.uDone = done;
      s.uniforms.uReach = reach;
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D uDone; uniform float uReach;\nvoid main() {').replace('#include <map_fragment>', 'diffuseColor *= mix( texture2D( map, vMapUv ), texture2D( uDone, vMapUv ), step( vMapUv.x, uReach ) );');
    };
    material.customProgramCacheKey = () => 'photo';
    material.userData.done = done.value;
    const mesh = shaded(new THREE.Mesh(photoShape, material));
    mesh.userData.reach = value => { reach.value = value <= 0 ? -1 : value >= 1 ? 2 : (30 + 684 * value) / 744; };
    return mesh;
  }
  const photo = makePhoto('grey', 'blue', true);
  cpuSet.add(photo);

  const carve = geometry => {
    const uv = geometry.attributes.uv, normal = geometry.attributes.normal;
    for (let i = 0; i < uv.count; i++) if (normal.getY(i) < .9) uv.setXY(i, .02, .02);
    return geometry;
  };
  const block = carve(new RoundedBoxGeometry(BLOCK.w, BLOCK.h, BLOCK.d, 2, .07));
  const metal = map => solid({ roughness: .42, metalness: .28, envMapIntensity: .75, map: map });
  const skins = {};
  for (const kind in LOOK) skins[kind] = metal(paint(190, 440, (x, w, h) => {
    x.fillStyle = LOOK[kind].base; x.fillRect(0, 0, w, h);
    drawMark(x, kind, LOOK[kind].mark, w / 2, h * .34, 104, LOOK[kind].base);
    x.fillStyle = LOOK[kind].mark; x.textAlign = 'center'; x.font = '600 74px "Backstage TC", sans-serif'; x.fillText('1秒', w / 2, h * .78);
  }));
  let piles = [];

  const state = { chip: 0, aside: 0, ruler: 0, photo: 0, photoGone: 0, done: 0, time: 0, flow: 1, back: null, plan: null, hand: null, order: [], rows: [], spread: 0, busy: 0, lift: null, held: null, leap: null, set: 'cpu', mat: 0, sink: 0, grip: null };
  const pages = createPages(THREE, { group, plate, solid, metal, paint, carve, shaded, decal, drawScenery, PICTURES, RoundedBoxGeometry, FLOOR, world: (u, h, v) => world(u, h, v) });
  const counter = createCounter(THREE, { group, plate, solid, metal, paint, carve, shaded, decal, makePhoto, RoundedBoxGeometry, FLOOR, PHOTO });
  const locks = createLocks(THREE, { group, plate, solid, metal, paint, carve, shaded, decal, makePhoto, RoundedBoxGeometry, FLOOR });
  const stream = createStream(THREE, { group, plate, solid, metal, paint, carve, shaded, decal, RoundedBoxGeometry, FLOOR, world: (u, h, v) => world(u, h, v) });
  const open = createOpen(THREE, { group, plate, solid, metal, paint, carve, shaded, decal, RoundedBoxGeometry, FLOOR, world: (u, h, v) => world(u, h, v) });
  const gears = { sync: counter, lock: locks, page: pages, stream: stream, open: open };
  const gear = () => gears[state.set] || counter;

  const stack = job => { const cols = Math.min(job.burst, L.line.cols); return { cols: cols, layers: Math.ceil(job.burst / cols) }; };
  function setJobs(jobs) {
    for (const pile of piles) { cpuSet.remove(pile.mesh); pile.mesh.dispose(); }
    piles = jobs.map(job => {
      const mesh = shaded(new THREE.InstancedMesh(block, skins[job.kind] || skins.extra, job.burst * 4));
      mesh.frustumCulled = false;
      cpuSet.add(mesh);
      return { job: job, mesh: mesh, ...stack(job), u: null, goal: 0, drop: 0, born: 1, raise: 0 };
    });
    setOrder(jobs.map(job => job.id), true);
  }
  const pileOf = id => piles.find(item => item.job.id === id);
  function seats(ids) {
    const gap = ids.length > 3 ? L.line.tight : L.line.gap;
    let u = L.line.start;
    return ids.map(id => { const width = pileOf(id).cols, middle = u + width / 2; u += width + gap; return middle; });
  }
  function setOrder(ids, now) {
    state.order = ids.slice();
    seats(ids).forEach((middle, i) => {
      const pile = pileOf(ids[i]);
      pile.goal = middle;
      if (now || pile.u === null) pile.u = middle;
    });
  }
  function orderAt(id, u) {
    const others = state.order.filter(other => other !== id);
    let best = null;
    for (let i = 0; i <= others.length; i++) {
      const ids = [...others.slice(0, i), id, ...others.slice(i)];
      const far = Math.abs(seats(ids)[i] - u);
      if (best === null || far < best.far) best = { ids: ids, far: far };
    }
    return best.ids;
  }

  const rowV = (row, count, piece) => {
    const pieces = 30 / L.span;
    const last = L.base + (pieces - 1 - piece) * L.step;
    return lerp(last, last + (count - 1 - row) * (pieces * L.step + L.apart), ease(state.spread));
  };
  const spot = { u: 0, h: 0, v: 0 };
  function locate(second, end) {
    const piece = second >= 30 || (end && second > 0 && second % L.span === 0) ? Math.ceil(second / L.span) - 1 : Math.floor(second / L.span);
    return { piece: piece, u: second - piece * L.span - L.span / 2 };
  }
  function slot(second, row, count, out = spot) {
    const piece = Math.floor(second / L.span);
    out.u = second - piece * L.span - L.span / 2 + .5; out.h = FLOOR + BLOCK.h / 2; out.v = rowV(row, count, piece) + ROW;
    return out;
  }

  const A = { u: 0, h: 0, v: 0 }, B = { u: 0, h: 0, v: 0 }, C = { u: 0, h: 0, v: 0 };
  function nest(pile, index, out) {
    const back = pile.job.burst - 1 - index;
    const flatRow = pile.cols === pile.job.burst;
    out.u = pile.u + ((flatRow ? index : back % pile.cols) - (pile.cols - 1) / 2);
    out.h = FLOOR + BLOCK.h / 2 + (flatRow ? 0 : Math.floor(back / pile.cols)) * (BLOCK.h + .015) + pile.raise;
    out.v = L.line.v;
    return out;
  }
  function put(mesh, index, at, sx = 1, sy = sx, sz = sx) {
    const m = mesh.instanceMatrix.array, o = index * 16;
    m[o] = sx; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = sy; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = sz; m[o + 11] = 0;
    m[o + 12] = at.u; m[o + 13] = at.h; m[o + 14] = -at.v; m[o + 15] = 1;
  }
  function hop(a, b, t, height) {
    const e = ease(t);
    C.u = lerp(a.u, b.u, e); C.h = lerp(a.h, b.h, e) + Math.sin(Math.PI * e) * height; C.v = lerp(a.v, b.v, e);
    return C;
  }
  const HIDE = .0001;

  let kept = null, gone = 0, undo = [];
  function keep() {
    kept = new Map();
    gone = 0;
    (function walk(node) {
      if (!node.visible) return;
      if (node.isMesh && !node.isInstancedMesh) kept.set(node, [node.position.clone(), node.quaternion.clone(), node.scale.clone()]);
      node.children.forEach(walk);
    })(gear().group);
  }
  function settle(e) { gone = e; if (e >= 1) kept = null; }
  function goBack() {
    const e = ease(gone);
    gear().group.traverse(node => {
      if (!node.isMesh || node.isInstancedMesh) return;
      const was = kept.get(node);
      if (was || node.visible) undo.push([node, node.position.clone(), node.quaternion.clone(), node.scale.clone(), node.visible]);
      if (!was) { if (node.visible) node.scale.multiplyScalar(Math.max(.001, e)); return; }
      if (!node.visible) { node.visible = e < .98; node.position.copy(was[0]); node.quaternion.copy(was[1]); node.scale.copy(was[2]).multiplyScalar(Math.max(.001, 1 - e)); return; }
      const far = was[0].distanceTo(node.position);
      node.position.lerpVectors(was[0], node.position, e);
      node.position.y += Math.sin(Math.PI * e) * Math.min(1.2, far * .12);
      node.quaternion.slerpQuaternions(was[1], node.quaternion, e);
      node.scale.lerpVectors(was[2], node.scale, e);
    });
  }

  function refresh() {
    const cpu = state.set === 'cpu';
    const low = (1 - ease(state.mat)) * .7;
    group.visible = state.mat > .001;
    group.position.y = center.y - low;
    cpuSet.position.y = -ease(state.sink) * 6;
    cpuSet.visible = cpu;
    die.visible = cpu && (state.chip < 1 || state.mat > .001) && state.aside < .995;
    for (const name in gears) { gears[name].group.visible = state.set === name; gears[name].group.position.y = cpuSet.position.y; }
    for (const [node, position, turn, size, seen] of undo.splice(0)) { node.position.copy(position); node.quaternion.copy(turn); node.scale.copy(size); node.visible = seen; }
    if (cpu) refreshCpu(); else gear().refresh();
    if (kept && !cpu) goBack();
    sun.shadow.needsUpdate = true;
  }
  function refreshCpu() {
    const plan = state.plan;
    const time = state.time;
    const rush = clamp(HOP * state.flow, RUSH, 1), land = clamp(HOP * state.flow, LAND, 1.6);
    const many = state.rows.length;
    const pad = { u: L.chip.u, h: top + BLOCK.h / 2, v: L.chip.v };
    placeChip(state.chip, ease(state.aside), (1 - ease(state.mat)) * .7 + ease(state.sink) * .6);
    glow.position.set(L.chip.u, FLOOR + .04, -L.chip.v);
    glow.material.opacity = state.busy * (1 - ease(state.aside * 2));
    glow.visible = glow.material.opacity > .01;
    arrow.material.opacity = .85 * ease((state.chip - .9) * 10) * (1 - ease(state.aside * 2)) * ease(state.ruler);
    arrow.visible = arrow.material.opacity > .01;
    for (const mesh of rulers) {
      const { row, piece } = mesh.userData;
      mesh.visible = (many ? row < many : row === 0) && state.ruler > .001;
      mesh.position.set(0, FLOOR + (1 - ease(state.ruler)) * 7, -rowV(many ? row : 0, many || 1, piece));
    }
    photo.visible = state.photo > .001 && state.photoGone < .999;
    if (photo.visible) {
      const gone = ease(state.photoGone);
      photo.position.set(L.photo.u + gone * (L.span === 30 ? 34 : 16), FLOOR + (1 - state.photo * state.photo) * 8 + Math.sin(Math.PI * clamp(state.photoGone * 3)) * .6, -L.photo.v);
      photo.userData.reach(state.done / 3);
    }
    for (const pile of piles) {
      const seconds = plan ? plan.seconds[pile.job.id] : null;
      const burst = pile.job.burst;
      for (let i = 0; i < burst; i++) {
        const s = seconds ? seconds[i] : undefined;
        const from = nest(pile, i, A);
        if (many || pile.drop <= 0) put(pile.mesh, i, from, HIDE);
        else if (pile.born < 1) {
          const t = clamp(pile.born * 1.5 - i * .25), e = ease(t);
          B.u = L.photo.u + (i - 1) * PHOTO.w * .305; B.h = FLOOR + .1; B.v = L.photo.v;
          if (pile.born <= 0) put(pile.mesh, i, B, HIDE);
          else put(pile.mesh, i, hop(B, from, t, 2.2), lerp(PHOTO.w * .3 / BLOCK.w, 1, e), lerp(.08, 1, ease(t * 2)), lerp((PHOTO.d - .5) / BLOCK.d, 1, e));
        } else if (pile.drop < 1) {
          const wait = clamp(pile.drop * 1.7 - (burst < 4 ? i * .2 : (1 - i / burst) * .7));
          from.h += (1 - wait * wait) * 7;
          put(pile.mesh, i, from, wait > 0 ? 1 : HIDE);
        } else if (state.hand && state.hand.id === pile.job.id) {
          const { done, t } = state.hand;
          if (i < done) put(pile.mesh, i, slot(i, 0, 1));
          else if (i === done && state.grip) { C.u = state.grip.u; C.h = FLOOR + 2.1; C.v = state.grip.v; put(pile.mesh, i, C, 1.06); }
          else if (i > done || t <= 0) put(pile.mesh, i, from);
          else if (t < .3) put(pile.mesh, i, hop(from, pad, t / .3, 2));
          else if (t < .66) put(pile.mesh, i, pad);
          else put(pile.mesh, i, hop(pad, slot(i, 0, 1), (t - .66) / .34, 1.6));
        } else if (state.back && s < state.back.time) {
          const e = clamp(state.back.e * 1.4 - s / state.back.time * .4);
          put(pile.mesh, i, hop(s < state.back.time - REST ? slot(s, 0, 1) : pad, from, e, 1.6));
        } else if (s === undefined || time <= Math.max(0, s - rush)) put(pile.mesh, i, from);
        else if (time < Math.max(s, rush)) put(pile.mesh, i, hop(from, pad, (time - Math.max(0, s - rush)) / rush, 2));
        else if (time < s + REST) put(pile.mesh, i, pad);
        else put(pile.mesh, i, hop(pad, slot(s, 0, 1), (time - s - REST) / land, 1.6));
      }
      for (let row = 0; row < 3; row++) for (let i = 0; i < burst; i++) {
        if (row < many) put(pile.mesh, burst * (row + 1) + i, slot(state.rows[row].seconds[pile.job.id][i], row, many));
        else put(pile.mesh, burst * (row + 1) + i, spot, HIDE);
      }
      pile.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  function setLayout(name) {
    if (L === LAYOUTS[name] && rulers.length) return;
    L = LAYOUTS[name];
    if (mat.geometry) mat.geometry.dispose();
    mat.geometry = plate(L.mat.w, L.mat.d, .3, 1);
    mat.position.z = -L.mat.v;
    if (matMaterial.map) matMaterial.map.dispose();
    matMaterial.map = paint(Math.round(L.mat.w * 48), Math.round(L.mat.d * 48), (x, w, h) => {
      x.fillStyle = '#7f8892'; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(255,255,255,.13)';
      for (let i = 1; i <= L.mat.w; i += 5) x.fillRect(i * 48 - 1, 0, 2, h);
      for (let i = 0; i <= L.mat.d; i += 5) x.fillRect(0, i * 48 - 1, w, 2);
      x.fillStyle = 'rgb(26 30 36 / .5)'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.font = '600 ' + (L.mat.w > 30 ? 29 : 36) + 'px "Backstage TC", sans-serif'; x.fillText('OS：幕後 © guogeng-lo', w / 2 + 48 * (L.mat.w > 30 ? 16.7 : 8.4), h - (L.mat.w > 30 ? 21 : 32));
    });
    under.scale.set(L.mat.w + 6, L.mat.d + 6, 1);
    under.position.set(.5, .025, .3 - L.mat.v);
    arrow.position.set(L.arrow.u, FLOOR + .03, -L.arrow.v);
    arrow.rotation.z = L.arrow.turn;
    seat.copy(center).add(path.set(L.chip.u * .1, FLOOR * .1, -L.chip.v * .1));
    const deep = center.z - L.mat.v * .1;
    sun.target.position.set(center.x, center.y, deep);
    sun.position.set(center.x - 4.6, center.y + 3.6, deep + 1.5);
    const reach = Math.max(L.mat.w, L.mat.d) / 20 + .5;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: .5, far: 13 });
    sun.shadow.camera.updateProjectionMatrix();
    buildRulers();
    for (const pile of piles) Object.assign(pile, stack(pile.job));
    if (piles.length) setOrder(state.order, true);
    for (const item of Object.values(gears)) item.setLayout(name);
  }

  const clear = id => Math.max(...piles.filter(pile => pile.job.id !== id).map(pile => pile.layers), 1) * (BLOCK.h + .015) + .35;
  function tick(dt, jump) {
    if (state.set !== 'cpu') return gear().tick(dt, jump);
    let moved = false;
    const near = (value, goal, speed) => {
      if (Math.abs(goal - value) < .002) return goal;
      moved = true;
      return jump ? goal : value + (goal - value) * (1 - Math.exp(-dt * speed));
    };
    for (const pile of piles) {
      const id = pile.job.id;
      const up = state.held === id || state.leap === id;
      const u = near(pile.u, pile.goal, state.held === id ? 30 : 8), raise = near(pile.raise, up ? clear(id) : state.lift === id ? .35 : 0, state.leap === id ? 20 : 14);
      if (u !== pile.u || raise !== pile.raise) moved = true;
      pile.u = u; pile.raise = raise;
    }
    const working = state.grip ? overChip(state.grip) : state.hand ? state.hand.t > .27 && state.hand.t < .72 : Boolean(state.plan && !state.rows.length && state.plan.at(state.time));
    const busy = near(state.busy, working ? 1 : 0, 14);
    if (busy !== state.busy) moved = true;
    state.busy = busy;
    return moved;
  }

  const world = (u, h, v) => new THREE.Vector3(u * .1, h * .1, -v * .1).add(center);
  function anchor(name) {
    if (state.set !== 'cpu') { const p = gear().anchor(name); return world(p.u, p.h, p.v); }
    const many = state.rows.length;
    const edge = BLOCK.d / 2;
    if (name === 'chip') return world(L.chip.u, top + .4, L.chip.v + 2.6);
    if (name === 'photo') return world(L.photo.u, FLOOR + .1, L.photo.v + PHOTO.d / 2 + .25);
    if (name.startsWith('tick')) { const at = locate(Number(name.slice(4))); return world(at.u, FLOOR + BLOCK.h, rowV(0, 1, at.piece) + ROW + edge + .1); }
    if (name.startsWith('foot')) { const at = locate(Number(name.slice(4))); return world(at.u, FLOOR + RULER.h, rowV(0, 1, at.piece) + RULER.d / 2 - .1); }
    if (name.startsWith('dim')) { const [second, row] = name.slice(3).split(',').map(Number); return world(L.dim.u + second * L.dim.scale, FLOOR, (L.span === 30 ? L.base + ROW + edge : 0) + L.dim.v + row * L.dim.step); }
    if (name.startsWith('cap')) { const at = locate(Number(name.slice(3)), true); return world(at.u, FLOOR, rowV(0, many || 1, at.piece) + ROW + edge + 1.1); }
    if (name.startsWith('end')) { const [row, second] = name.slice(3).split(',').map(Number); const at = locate(second, true); return world(at.u, FLOOR, rowV(row, many, at.piece) + ROW - edge - .1); }
    if (name.startsWith('row')) return world(-L.span / 2, FLOOR + BLOCK.h, rowV(Number(name.slice(3)), many, 0) + ROW + edge + .15);
    const seat = name.startsWith('seat');
    const pile = pileOf(seat ? name.slice(4) : name);
    if (pile && seat) return world(pile.goal, FLOOR + pile.layers * BLOCK.h + .15, L.line.v + edge);
    return pile ? world(pile.u, FLOOR + pile.layers * BLOCK.h + .15 + pile.raise, L.line.v + edge) : world(0, 0, 0);
  }
  const overChip = p => Math.abs(p.u - L.chip.u) < 3.4 && Math.abs(p.v - L.chip.v) < 3.2;
  function frames(from, to, row = 0, count = 1) {
    const list = [];
    for (let piece = 0; piece < 30 / L.span; piece++) {
      const a = Math.max(from, piece * L.span), b = Math.min(to, (piece + 1) * L.span);
      if (a >= b) continue;
      const left = a - piece * L.span - L.span / 2, right = b - piece * L.span - L.span / 2, v = rowV(row, count, piece) + ROW, h = FLOOR + BLOCK.h;
      list.push([world(left, h, v + BLOCK.d / 2), world(right, h, v + BLOCK.d / 2), world(right, h, v - BLOCK.d / 2), world(right, FLOOR, v - BLOCK.d / 2), world(left, FLOOR, v - BLOCK.d / 2), world(left, h, v - BLOCK.d / 2)]);
    }
    return list;
  }
  function hit(caster) {
    if (state.set !== 'cpu') return gear().hit(caster, world);
    if (state.rows.length) return jobAt(point(caster));
    if (state.photo > .9 && state.photoGone < .1) {
      const box = new THREE.Box3(world(L.photo.u - PHOTO.w / 2, 0, L.photo.v + PHOTO.d / 2), world(L.photo.u + PHOTO.w / 2, FLOOR + .3, L.photo.v - PHOTO.d / 2));
      if (caster.ray.intersectBox(box, new THREE.Vector3())) return 'photo';
    }
    for (const pile of piles) {
      if (pile.drop < 1) continue;
      const half = pile.cols * .5 + .45, deep = BLOCK.d / 2 + .5;
      const box = new THREE.Box3(world(pile.u - half, 0, L.line.v + deep), world(pile.u + half, FLOOR + pile.layers * BLOCK.h + .3, L.line.v - deep));
      if (caster.ray.intersectBox(box, new THREE.Vector3())) return pile.job.id;
    }
    return null;
  }
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(center.y + (FLOOR + .3) * .1));
  function point(caster) {
    const p = caster.ray.intersectPlane(ground, new THREE.Vector3());
    return p ? { u: (p.x - center.x) * 10, v: (center.z - p.z) * 10 } : null;
  }
  function jobAt(p) {
    const many = state.rows.length;
    for (let row = 0; p && row < many; row++) for (let piece = 0; piece < 30 / L.span; piece++) {
      const second = Math.floor(p.u + L.span / 2) + piece * L.span;
      if (Math.abs(p.v - rowV(row, many, piece) - ROW) < BLOCK.d / 2 + .35 && Math.abs(p.u) < L.span / 2) return state.rows[row].at(second);
    }
    return null;
  }
  function secondAt(p) {
    if (!p) return null;
    for (let piece = 0; piece < 30 / L.span; piece++) {
      const v = rowV(0, 1, piece);
      if (p.v < v + ROW + BLOCK.d / 2 + .6 && p.v > v - RULER.d / 2 - .8 && Math.abs(p.u) < L.span / 2 + 1.5) return clamp(p.u + L.span / 2, 0, L.span) + piece * L.span;
    }
    return null;
  }

  setLayout('wide');
  const drawCard = () => paint(256, 256, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(4, 4, w - 8, h - 8, 40); x.fill();
    x.fillStyle = LOOK.film.base; x.beginPath(); x.roundRect(20, 20, w - 40, 142, 28); x.fill();
    drawMark(x, 'film', '#ffffff', w / 2 + 4, 92, 84, LOOK.film.base);
    x.fillStyle = '#15181c'; x.textAlign = 'center'; x.font = '600 58px "Backstage TC", sans-serif'; x.fillText('影片', w / 2, 224);
  });

  const boxes = new Map(), back = new THREE.Matrix4(), corner = new THREE.Vector3();
  function boxOf(node) {
    if (!boxes.has(node)) {
      const box = new THREE.Box3();
      back.copy(node.matrixWorld).invert();
      node.traverse(part => {
        if (!part.isMesh) return;
        if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
        box.union(part.geometry.boundingBox.clone().applyMatrix4(part.matrixWorld.clone().premultiply(back)));
      });
      boxes.set(node, box);
    }
    return boxes.get(node);
  }
  function vital(project) {
    if (!group.visible) return [];
    const list = state.set === 'cpu' ? [die] : gear().vital, out = [];
    for (const node of list) {
      if (!node.visible || node.scale.x < .3) continue;
      node.updateWorldMatrix(true, true);
      const { min, max } = boxOf(node), box = { left: 1e9, right: -1e9, top: 1e9, bottom: -1e9 };
      for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) {
        const at = project(corner.set(x, max.y, z).applyMatrix4(node.matrixWorld));
        box.left = Math.min(box.left, at.x); box.right = Math.max(box.right, at.x); box.top = Math.min(box.top, at.y); box.bottom = Math.max(box.bottom, at.y);
      }
      out.push(box);
    }
    return out;
  }
  return { keep, settle, vital, drawCard, scene, group, die, sun, state, counter, pages, locks, stream, open, gear, setJobs, setOrder, orderAt, setLayout, refresh, tick, anchor, frames, hit, point, secondAt, overChip, pathOf, pileOf, world, get piles() { return piles; }, get layout() { return L; }, BLOCK, ROW, FLOOR };
}
