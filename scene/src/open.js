/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
import { drawFrame, drawBoat, createPlayer } from './film.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { const x = clamp(t); return x * x * (3 - 2 * x); };
const part = (t, a, b) => clamp((t - a) / (b - a));
const mix = (a, b, e) => ({ u: lerp(a.u, b.u, e), h: lerp(a.h, b.h, e), v: lerp(a.v, b.v, e), size: lerp(a.size, b.size, e) });

const NUMBERS = [205, 318, 467];
const TRAY = { w: 6.9, h: .42 };
const TAG = { w: 3.1, h: .34, d: 1.8 };
const FILE = { w: 6.6, h: .5, d: 3.4 };
const SCREEN = { w: 6.24, d: 3.9 };
const CHIP = { w: 7.4, d: 7.4, h: .42 };
const SHARE = { w: 12.4, d: 4.2 };
const PIECE = { w: 3.4, h: .42, d: 2.9 };
const LONG = 180, CROSS = 40;
const OPENS = { fly: [.03, .36], grow: [.33, .48], tag: [.48, .6], film: [.6, .84], play: [.84, .95] };
const CLOSES = { dark: [0, .22], go: [.2, .8], mark: [.55, .95] };
const MOVES = [.12, .78];
const RUNS = { load: [.04, .46], play: [.5, .9] };

const PLACES = {
  wide: {
    ssd: [-12.75, 4.7, 8.7, 8.9], app: [-12.75, 6.72], film: [-12.75, 2.68], file: 1.12,
    memory: [4.65, 4.7, 25.2, 8.9], slot: i => [4.65 + (i - 1) * 8.15, 4.7], size: 1.08,
    deep: 7.2, face: { screen: [0, 1.36, 1], tag: [-1.62, -2.36, 1], clock: [1.72, -2.36, 1] }, inside: { down: [-1.72, 1.42, .445], play: [1.72, 1.42, .445], share: [1.62, -2.32, .262], tag: [-1.62, -2.36, 1] },
    ready: [-11.2, -4.1], cpu: [0, -4.1], wait: [11.2, -4.1], pad: [11, 4], board: [7, 4.4], lid: [5.6, 3.2], seat: j => [-11.2 + (j ? -2.55 : 2.55), -4.1], tag: 1.5,
    inner: [0, 4.7, 34, 9.3], down: [-12.7, 4.7], play: [12.7, 4.7], share: [0, 4.7], chip: 1.06, shelf: 1.24
  },
  tall: {
    ssd: [0, 14.6, 19.8, 4.9], app: [-4.85, 14.6], film: [4.85, 14.6], file: 1.25,
    memory: [0, 4.9, 20, 9.8], slot: i => [(i - 1) * 6.5, 4.9], size: .9,
    deep: 9.7, face: { screen: [0, 2.6, 1], tag: [0, -.92, 1.34], clock: [0, -3.36, 1.24] }, inside: { down: [-1.72, 2.86, .445], play: [1.72, 2.86, .445], share: [0, -.3, .53], tag: [0, -3.1, 1.34] },
    ready: [-6.8, -5.6], cpu: [0, -5.6], wait: [6.8, -5.6], pad: [6, 5.4], board: [6, 5.4], lid: [4.9, 4], seat: (j, n) => [-6.8, -5.6 + (n < 2 ? 0 : j ? -1.22 : 1.22)], tag: 1.22,
    inner: [0, 7.6, 20.2, 17], down: [-4.95, 11.15], play: [4.95, 11.15], share: [0, 2.55], chip: 1.17, shelf: 1.48
  }
};

export function createOpen(THREE, tools) {
  const { plate, solid, metal, paint, carve, shaded, decal, RoundedBoxGeometry, FLOOR } = tools;
  const group = new THREE.Group();
  group.visible = false;
  tools.group.add(group);
  let P = PLACES.wide;
  const state = { ops: [], at: 0, strip: 0, who: 0, split: 0, zoom: 0, clock: [0, 0, 0], spin: 0, spent: 0, look: null, want: {}, lift: {} };
  const add = mesh => { shaded(mesh); group.add(mesh); return mesh; };
  const set = (mesh, u, h, v, size = 1) => { mesh.position.set(u, h, -v); mesh.scale.setScalar(Math.max(.001, size)); mesh.visible = size > .01; };
  const wear = (mesh, material) => { if (mesh.material !== material) mesh.material = material; };
  const font = (size, weight = 600) => weight + ' ' + size + 'px "Backstage TC", sans-serif';
  const shapes = {};
  const shape = (w, d, h, r) => shapes[[w, d, h]] || (shapes[[w, d, h]] = plate(w, d, h, r));
  const flat = mesh => { Object.assign(mesh.material, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); return mesh; };

  const steel = solid({ color: '#3f4851', roughness: .45, metalness: .35, envMapIntensity: .7 });
  const blue = solid({ color: '#30567c', roughness: .55, metalness: .15, envMapIntensity: .55 });
  const deep = solid({ color: '#234361', roughness: .7, metalness: .1, envMapIntensity: .35 });
  const black = solid({ color: '#15181c', roughness: .38, metalness: .4, envMapIntensity: .85 });
  const green = solid({ color: '#2f6b4a', roughness: .6, metalness: .15, envMapIntensity: .5 });
  const silver = solid({ color: '#c9ced3', roughness: .34, metalness: .75, envMapIntensity: .95 });
  const grey = solid({ color: '#69737d', roughness: .5, metalness: .2, envMapIntensity: .55 });
  const TINT = ['#2f77b5', '#2c7d55', '#7a55a5'];
  const tints = TINT.map(color => solid({ color: color, roughness: .5, metalness: .12, envMapIntensity: .6 }));
  const darks = ['#1d4f7c', '#1c5638', '#523672'].map(color => solid({ color: color, roughness: .6, metalness: .12, envMapIntensity: .45 }));
  const ssd = add(new THREE.Mesh(shape(8.7, 8.9, .4, .7), steel));
  const memory = add(new THREE.Mesh(shape(25.2, 8.9, .3, .6), blue));
  const wells = NUMBERS.map(() => add(new THREE.Mesh(shape(TRAY.w + .36, P.deep + .36, .06, .5), deep)));
  const pads = { ready: add(new THREE.Mesh(shape(11, 4.5, .16, .5), blue)), wait: add(new THREE.Mesh(shape(11, 4.5, .16, .5), grey)), cpu: add(new THREE.Mesh(shape(7, 4.9, .26, .3), green)) };
  const lid = add(new THREE.Mesh(shape(5.6, 3.5, .26, .3), silver));
  const engraved = flat(decal(3.4, 1.5, paint(340, 150, (x, w, h) => { x.fillStyle = 'rgba(40,46,52,.72)'; x.font = font(112); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CPU', w / 2, h / 2 + 6); }), group));

  const scenery = paint(960, 600, (x, w, h) => drawFrame(x, w, h, 2, true));
  const sail = (x, cx, cy, k) => { x.save(); x.translate(cx, cy); x.scale(k, k); drawBoat(x); x.restore(); };
  const skinOf = draw => { const material = metal(paint(792, 408, draw)); material.metalness = .05; material.roughness = .6; return material; };
  const appSkin = skinOf((x, w, h) => {
    x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#15181c'; x.beginPath(); x.roundRect(40, 62, 300, h - 124, 34); x.fill();
    x.fillStyle = '#ff7a1a'; x.strokeStyle = '#ff7a1a'; x.lineWidth = 20; x.lineJoin = 'round'; x.beginPath(); x.moveTo(150, 140); x.lineTo(254, h / 2); x.lineTo(150, h - 140); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#15181c'; x.font = font(118); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('播放器', 566, h / 2 + 6);
  });
  const filmSkin = skinOf((x, w, h) => {
    x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, w, h);
    x.save(); x.beginPath(); x.roundRect(40, 62, 300, h - 124, 26); x.clip();
    x.drawImage(scenery.image, 250, 0, 636, 600, 40, 62, 300, h - 124); sail(x, 150, 262, .72);
    x.restore();
    x.fillStyle = '#15181c'; x.font = font(118); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('影片', 566, h / 2 - 32);
    x.fillStyle = '#4c5560'; x.font = font(62); x.fillText('小船出海', 566, h / 2 + 74);
  });
  const slab = carve(new RoundedBoxGeometry(FILE.w, FILE.h, FILE.d, 3, .13));
  const files = { app: add(new THREE.Mesh(slab, appSkin)), film: add(new THREE.Mesh(slab, filmSkin)) };
  const copies = { app: add(new THREE.Mesh(slab, appSkin)), film: add(new THREE.Mesh(slab, filmSkin)) };
  const wheel = (ink, pale) => paint(150, 150, x => { x.lineWidth = 19; x.lineCap = 'round'; x.strokeStyle = pale; x.beginPath(); x.arc(75, 75, 52, 0, 7); x.stroke(); x.strokeStyle = ink; x.beginPath(); x.arc(75, 75, 52, -1.5, .5); x.stroke(); });
  const reading = flat(decal(2.1, 2.1, paint(210, 210, x => { x.fillStyle = 'rgba(21,24,28,.82)'; x.beginPath(); x.arc(105, 105, 102, 0, 7); x.fill(); x.lineWidth = 19; x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.arc(105, 105, 58, 0, 7); x.stroke(); x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(105, 105, 58, -1.5, .5); x.stroke(); }), group));

  const boatMap = paint(300, 280, x => sail(x, 148, 218, 1.34));
  const clockText = value => Math.floor(value / 60) + ':' + String(Math.floor(value) % 60).padStart(2, '0');
  const trays = NUMBERS.map((number, i) => {
    const player = createPlayer(THREE, false);
    player.material.map = scenery;
    player.set({ Icon: 0, Total: 1, Load: 1 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.d), player.material);
    screen.rotation.x = -Math.PI / 2;
    group.add(screen);
    const canvas = document.createElement('canvas'); canvas.width = 340; canvas.height = 190;
    const face = new THREE.CanvasTexture(canvas); face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 4;
    return { body: add(new THREE.Mesh(shape(TRAY.w, P.deep, TRAY.h, .5), tints[i])), rim: add(new THREE.Mesh(shape(SCREEN.w + .26, SCREEN.d + .26, .08, .2), black)), screen: screen, player: player, boat: flat(decal(1.5, 1.4, boatMap, group)), clock: flat(decal(3.3, 1.84, face, group)), face: face, canvas: canvas, said: '' };
  });
  function write(tray, seconds) {
    const text = clockText(seconds), tall = P === PLACES.tall;
    if (tray.said === text + tall) return;
    tray.said = text + tall;
    const x = tray.canvas.getContext('2d'), w = tray.canvas.width;
    x.clearRect(0, 0, w, tray.canvas.height);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (!tall) { x.font = font(50); x.fillText('小船出海', w / 2, 40); }
    x.font = font(tall ? 126 : 104); x.fillText(text, w / 2, tall ? 92 : 126);
    tray.face.needsUpdate = true;
  }
  const tagShape = carve(new RoundedBoxGeometry(TAG.w, TAG.h, TAG.d, 3, .12));
  const tags = NUMBERS.map((number, i) => {
    const material = metal(paint(434, 252, (x, w, h) => {
      x.fillStyle = '#f6f8fa'; x.fillRect(0, 0, w, h);
      x.fillStyle = TINT[i]; x.fillRect(0, h - 44, w, 44); x.fillRect(0, 0, w, 18);
      x.fillStyle = '#15181c'; x.font = font(168); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(number), w / 2, h / 2 - 2);
    }));
    material.metalness = .04;
    return add(new THREE.Mesh(tagShape, material));
  });
  const gaps = NUMBERS.map(() => flat(decal(TAG.w, TAG.d, paint(310, 180, (x, w, h) => { x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 7; x.lineCap = 'round'; x.setLineDash([20, 15]); x.beginPath(); x.roundRect(8, 8, w - 16, h - 16, 24); x.stroke(); }), group)));
  const ends = NUMBERS.map(number => ['wide', 'tall'].map(name => flat(decal(TRAY.w, PLACES[name].deep, paint(552, Math.round(PLACES[name].deep * 80), (x, w, h) => {
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 9; x.lineCap = 'round'; x.setLineDash([30, 24]); x.beginPath(); x.roundRect(14, 14, w - 28, h - 28, 46); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.56)'; x.font = font(170); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(number), w / 2, h / 2 + (name === 'wide' ? 10 : -40));
  }), group))));

  const whole = add(new THREE.Mesh(shape(34, 9.3, TRAY.h, .9), tints[0]));
  const chips = ['down', 'play'].map(() => add(new THREE.Mesh(shape(CHIP.w, CHIP.d, .22, .6), darks[0])));
  const words = ['下載', '播放'].map(word => flat(decal(5.4, 2, paint(540, 200, (x, w, h) => { x.fillStyle = '#ffffff'; x.font = font(158); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(word, w / 2, h / 2 + 6); }), group)));
  const arrow = flat(decal(4.2, 4.2, paint(420, 420, x => { x.strokeStyle = '#ffffff'; x.lineWidth = 42; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(210, 48); x.lineTo(210, 262); x.moveTo(118, 176); x.lineTo(210, 268); x.lineTo(302, 176); x.moveTo(92, 364); x.lineTo(328, 364); x.stroke(); }), group));
  const stuck = flat(decal(4, 4, wheel('#ffffff', 'rgba(255,255,255,.26)'), group));
  const shelf = add(new THREE.Mesh(shape(SHARE.w, SHARE.d, .18, .45), blue));
  const cells = [0, 1, 2].map(() => add(new THREE.Mesh(shape(3.74, 3.24, .05, .3), deep)));
  const pieceShape = carve(new RoundedBoxGeometry(PIECE.w, PIECE.h, PIECE.d, 3, .12));
  const pieces = [4, 5, 6, 7].map(n => {
    const material = metal(paint(408, 348, (x, w, h) => {
      x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, w, h);
      x.save(); x.beginPath(); x.rect(18, 18, w - 36, h - 36); x.clip(); x.drawImage(scenery.image, 180, 0, 715, 600, 18, 18, w - 36, h - 36); sail(x, 40 + n * 38, 238, .86); x.restore();
      x.fillStyle = '#15181c'; x.beginPath(); x.roundRect(18, 18, 104, 118, [0, 0, 24, 0]); x.fill();
      x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font(94); x.fillText(String(n), 70, 82);
    }));
    material.metalness = .05;
    return add(new THREE.Mesh(pieceShape, material));
  });
  const pieceOf = n => pieces[n - 4];

  function after(list) {
    const now = { life: [0, 0, 0], spot: [null, null, null], line: [], reading: null, shared: [], down: 0, play: 0, cut: false };
    for (const op of list) {
      if (op.op === 'open') { now.life[op.slot] = 1; now.spot[op.slot] = 'home'; }
      if (op.op === 'close') { now.life[op.slot] = 2; now.spot[op.slot] = null; }
      if (op.op === 'move') {
        for (const slot in op.to) { now.line = now.line.filter(other => other !== Number(slot)); now.spot[slot] = op.to[slot]; }
        for (const slot in op.to) if (op.to[slot] === 'ready') now.line.push(Number(slot));
        if (op.read !== undefined) now.reading = op.read;
      }
      if (op.op === 'fetch') now.reading = null;
      if (op.op === 'inside') Object.assign(now, { shared: op.shared.slice(), down: op.down, play: op.play, cut: false });
      if (op.op === 'run') {
        if (op.load) { now.shared.push(op.load); now.down = op.load + 1; }
        if (op.play) { now.shared = now.shared.filter(n => n !== op.play); now.play = op.play; }
        now.cut = Boolean(op.cut);
      }
    }
    return now;
  }
  function moment() {
    const total = state.ops.length, at = clamp(state.at, 0, total), k = Math.min(Math.floor(at + 1e-6), total), t = at - k < 1e-5 ? 0 : at - k;
    return { k: k, t: t, step: t > 0 ? state.ops[k] : null, last: k > 0 ? state.ops[k - 1] : null };
  }
  function now() {
    const { k, t, step } = moment(), before = after(state.ops.slice(0, k));
    if (!step) return before;
    const then = after(state.ops.slice(0, k + 1));
    if (step.op === 'open') return t >= OPENS.tag[1] ? then : before;
    if (step.op === 'close') return t >= CLOSES.go[1] ? then : before;
    if (step.op === 'move') return t >= MOVES[1] - .04 ? then : before;
    if (step.op === 'fetch') return t >= .8 ? then : before;
    if (step.op === 'run') return Object.assign({}, then, { shared: then.shared, down: t >= RUNS.load[1] ? then.down : before.down, play: t >= RUNS.play[1] - .05 ? then.play : before.play, cut: step.cut && t > .1 });
    return then;
  }
  function runs(facts, i) { return facts.life[i] === 1 && (facts.spot[i] === 'home' ? facts.spot.every(spot => !spot || spot === 'home') : facts.spot[i] === 'cpu'); }

  const base = i => { const [u, v] = P.slot(i); return { u: u, h: FLOOR + .36, v: v, size: P.size }; };
  const on = (tray, [u, v, own = 1], h = 0, size = 1) => ({ u: tray.u + u * tray.size, h: tray.h + h * tray.size, v: tray.v + v * tray.size, size: tray.size * size * own });
  const perch = (i, tray = base(i), up = 0) => { const { face, inside } = P, k = i === state.who ? Math.max(ease(state.split), ease(state.zoom)) : 0, at = face.tag.map((value, j) => lerp(value, inside.tag[j], k)); return on(tray, at, TRAY.h + .04 + TAG.h / 2 * at[2] + up); };
  const fileAt = name => ({ u: P[name][0], h: FLOOR + .42 + FILE.h / 2 * P.file, v: P[name][1], size: P.file });
  function seatOf(facts, i) {
    const spot = facts.spot[i];
    if (spot === 'ready') { const [u, v] = P.seat(Math.max(0, facts.line.indexOf(i)), facts.line.length); return { u: u, h: FLOOR + .2 + TAG.h / 2 * P.tag, v: v, size: P.tag }; }
    if (spot === 'wait') return { u: P.wait[0], h: FLOOR + .2 + TAG.h / 2 * P.tag, v: P.wait[1], size: P.tag };
    if (spot === 'cpu') return { u: P.cpu[0], h: FLOOR + .56 + TAG.h / 2 * P.tag, v: P.cpu[1], size: P.tag };
    return perch(i);
  }
  const small = name => on(base(state.who), P.inside[name], TRAY.h + .04);
  const large = name => ({ u: P[name][0], h: FLOOR + .5, v: P[name][1], size: name === 'share' ? P.shelf : P.chip });
  let grown = 1;
  const spread = name => mix(small(name), large(name), ease(state.zoom));
  const pose = name => { const at = spread(name); at.size *= grown; return at; };
  const cellOf = n => { const shelf = pose('share'); return { u: shelf.u + ((n - 1) % 3 - 1) * 4.02 * shelf.size, h: shelf.h + (.25 + PIECE.h / 2) * shelf.size, v: shelf.v, size: shelf.size }; };
  const arc = (from, to, e, high) => { const at = mix(from, to, e); at.h += Math.sin(Math.PI * e) * high; return at; };
  const put = (mesh, at, size = 1) => set(mesh, at.u, at.h, at.v, at.size * size);

  function refresh() {
    const { k, t, step } = moment(), before = after(state.ops.slice(0, k)), then = step ? after(state.ops.slice(0, k + 1)) : before, facts = now();
    const zoom = ease(state.zoom), rest = 1 - ease(part(state.zoom, 0, .6)), strip = ease(state.strip) * rest, open = Math.max(ease(state.split), zoom);
    const does = name => Boolean(step) && step.op === name;
    grown = open > .02 ? ease(part(open, .1, .8)) : 1;

    ssd.geometry = shape(P.ssd[2], P.ssd[3], .4, .7); set(ssd, P.ssd[0], FLOOR, P.ssd[1], rest);
    memory.geometry = shape(P.memory[2], P.memory[3], .3, .6); set(memory, P.memory[0], FLOOR, P.memory[1], rest);
    wells.forEach((mesh, i) => { const at = base(i); mesh.geometry = shape(TRAY.w + .36, P.deep + .36, .06, .5); set(mesh, at.u, FLOOR + .33, at.v, at.size * rest); });
    for (const name of ['ready', 'wait']) { pads[name].geometry = shape(P.pad[0], P.pad[1], .16, .5); set(pads[name], P[name][0], FLOOR, P[name][1], strip); }
    pads.cpu.geometry = shape(P.board[0], P.board[1], .26, .3); set(pads.cpu, P.cpu[0], FLOOR, P.cpu[1], strip);
    lid.geometry = shape(P.lid[0], P.lid[1], .26, .3); set(lid, P.cpu[0], FLOOR + .26, P.cpu[1], strip);
    set(engraved, P.cpu[0], FLOOR + .6, P.cpu[1], strip);

    const busy = before.reading !== null ? 1 : does('move') && step.read !== undefined && step.read !== null ? part(t, .3, .6) : 0, done = does('fetch') ? 1 - part(t, .1, .3) : 1;
    for (const name in files) { const at = fileAt(name); at.h += (state.lift[name] || 0) * .5 + (name === 'film' ? busy * done * .25 : 0); put(files[name], at, rest); }
    { const at = fileAt('film'); reading.visible = busy * done * rest > .02; if (reading.visible) { set(reading, at.u - 1.95 * P.file, files.film.position.y + FILE.h / 2 * P.file + .03, at.v, P.file * busy * done); reading.rotation.z = -state.spin % 6.2832; } }

    copies.app.visible = copies.film.visible = false;
    if (does('open')) {
      const to = base(step.slot), e = ease(part(t, ...OPENS.fly)), melt = ease(part(t, OPENS.grow[0], OPENS.grow[1] - .03));
      if (t > OPENS.fly[0] && melt < 1) { const at = arc(fileAt('app'), { u: to.u, h: to.h + .5, v: to.v, size: P.size * .96 }, e, 1.5); put(copies.app, at, (1 - melt) * rest); }
      const f = ease(part(t, ...OPENS.film)), aim = on(to, P.face.screen, TRAY.h + .5, .74);
      if (t > OPENS.film[0] && t < OPENS.play[1]) put(copies.film, arc(fileAt('film'), aim, f, 1.5), (1 - ease(part(t, OPENS.film[1], OPENS.play[1]))) * rest);
    }
    if (does('fetch')) {
      const aim = on(base(step.slot), P.face.screen, TRAY.h + .5, .5), f = ease(part(t, .12, .78)), from = fileAt('film');
      from.size *= .72;
      if (t > .12 && t < .98) put(copies.film, arc(from, aim, f, 1.6), (1 - ease(part(t, .78, .96))) * rest);
    }

    trays.forEach((tray, i) => {
      const at = base(i), mine = i === state.who, seen = mine ? 1 : rest;
      let size = before.life[i] === 1 ? 1 : 0, screen = size, up = 0, gone = before.life[i] === 2 ? 1 : 0;
      if (does('open') && step.slot === i) { size = ease(part(t, ...OPENS.grow)); screen = ease(part(t, ...OPENS.play)); gone = 0; }
      if (does('close') && step.slot === i) { const e = ease(part(t, ...CLOSES.go)); screen = 1 - ease(part(t, ...CLOSES.dark)); size = 1 - e; up = e * 2.2; gone = ease(part(t, ...CLOSES.mark)); }
      at.h += up + (state.lift['proc' + i] || 0) * .55;
      at.size *= Math.max(.001, size);
      const shown = size > .01 ? 1 : 0;
      const hide = mine ? 1 - ease(part(state.zoom, 0, .35)) : 1;
      tray.body.geometry = shape(TRAY.w, P.deep, TRAY.h, .5);
      put(tray.body, at, shown * seen * hide);
      const normal = on(at, P.face.screen, TRAY.h);
      let spot = normal;
      if (mine && open > 0) { const chip = spread('play'), there = { u: chip.u, h: chip.h + .24 * chip.size, v: chip.v + 1.2 * chip.size, size: chip.size * 1.02 }; spot = state.zoom > 0 || state.split >= 1 ? mix(normal, there, state.split >= 1 ? 1 : open) : mix(normal, there, open); }
      put(tray.rim, spot, shown * seen);
      set(tray.screen, spot.u, spot.h + .15 * spot.size, spot.v, spot.size * shown * seen);
      const was = before.life[i] === 1 && !runs(before, i) ? 1 : 0, will = then.life[i] === 1 && !runs(then, i) ? 1 : 0, still = step ? lerp(was, will, part(t, .55, .8)) : was;
      const waits = facts.reading === i && facts.spot[i] === 'wait', film = mine && facts.play ? segment(before, then, step, t) : state.clock[i], share = clamp(film % LONG / LONG), lap = film / (mine && facts.play ? LONG : CROSS), back = Math.floor(lap) % 2 === 1, across = back ? 1 - lap % 1 : lap % 1;
      tray.player.set({ Pan: share, Veil: Math.max(1 - screen, still * (waits ? .78 : .5)), Spin: waits ? state.spin % 6.2832 : -1, Done: screen > .5 ? share : 0, Icon: screen > .5 ? 1 : 0 });
      const bright = screen > .5 ? 1 - .72 * still * (waits ? .78 : .5) : 0;
      tray.boat.material.color.setScalar(bright);
      const bob = Math.sin(state.clock[i] * 1.7) * .035;
      set(tray.boat, spot.u + lerp(-2.55, 2.45, across) * spot.size, spot.h + .17 * spot.size, spot.v + (.1 + bob) * spot.size, bright > 0 ? spot.size * shown * seen : 0);
      if (back) tray.boat.scale.x *= -1;
      tray.boat.rotation.z = Math.sin(state.clock[i] * 1.2) * .05;
      write(tray, film % LONG);
      const shows = shown * seen * (mine ? 1 - ease(part(open, 0, .4)) : 1);
      const face = on(at, P.face.clock, TRAY.h + .1);
      put(tray.clock, face, shows);

      const tag = tags[i];
      let here = seatOf(before, i), show = shown;
      if (before.spot[i] === 'home') here = perch(i, at);
      if (does('open') && step.slot === i) { const e = ease(part(t, ...OPENS.tag)); show = e; here = perch(i, base(i), (1 - e) * 3); }
      if (does('move')) {
        const there = seatOf(then, i), far = Math.hypot(there.u - here.u, there.v - here.v), e = ease(part(t, ...MOVES));
        if (far > .1) { const left = there.u < here.u - .5 && before.spot[i] !== 'home'; here = arc(here, there, e, left ? 2.6 : 1.1); here.v += Math.sin(Math.PI * e) * (left ? -1.3 : .5); }
      }
      here.h += (state.lift['tag' + i] || 0) * .5;
      put(tag, here, show * (mine ? rest : seen));
      const away = before.spot[i] && before.spot[i] !== 'home' ? (does('move') && then.spot[i] === 'home' ? 1 - part(t, .5, .8) : 1) : does('move') && then.spot[i] && then.spot[i] !== 'home' ? part(t, .15, .35) : 0;
      put(gaps[i], on(at, P.face.tag, TRAY.h + .1), away > .02 ? shown * (mine ? rest : seen) : 0);
      gaps[i].material.opacity = away;
      const mark = base(i);
      ends[i].forEach((mesh, j) => { set(mesh, mark.u, FLOOR + .43, mark.v, gone > .02 && (P === PLACES.tall) === Boolean(j) ? mark.size * rest : 0); mesh.material.opacity = gone; });
    });

    const mine = state.who, inside = open > .02 && before.life[mine] === 1, stay = inside ? 1 : 0;
    wear(whole, tints[mine]);
    whole.geometry = shape(P.inner[2], P.inner[3], TRAY.h, .9);
    { const a = base(mine), e = zoom; whole.visible = inside && state.zoom > .001; whole.position.set(lerp(a.u, P.inner[0], e), FLOOR + lerp(.36, .02, e), -lerp(a.v, P.inner[1], e)); whole.scale.set(lerp(TRAY.w * a.size / P.inner[2], 1, e), 1, lerp(P.deep * a.size / P.inner[3], 1, e)); }
    const [down, play] = ['down', 'play'].map(pose), shared = pose('share');
    [down, play].forEach((at, i) => { wear(chips[i], darks[mine]); at.h += (state.lift[i ? 'play' : 'down'] || 0) * .5; put(chips[i], at, stay); put(words[i], { u: at.u, h: at.h + .31 * at.size, v: at.v - 2.45 * at.size, size: at.size }, stay); });
    const cut = facts.cut ? 1 : 0, icon = { u: down.u, h: down.h + .31 * down.size, v: down.v + 1.15 * down.size, size: down.size };
    put(arrow, icon, stay * (cut ? .42 : 1)); arrow.material.opacity = cut ? .6 : 1;
    put(stuck, icon, stay * cut); stuck.rotation.z = -state.spin % 6.2832;
    put(shelf, shared, stay);
    cells.forEach((mesh, i) => { const at = cellOf(i + 1); set(mesh, at.u, shared.h + .2 * shared.size, at.v, at.size * stay); });
    pieces.forEach(mesh => { mesh.visible = false; });
    if (inside) {
      for (const n of before.shared) if (!(does('run') && step.play === n)) put(pieceOf(n), cellOf(n), stay);
      if (does('run') && step.load) { const from = { u: down.u, h: down.h + .5, v: down.v + 1.1 * down.size, size: down.size * .9 }, e = ease(part(t, .14, RUNS.load[1])); put(pieceOf(step.load), arc(from, cellOf(step.load), e, 1.8), stay * ease(part(t, RUNS.load[0], .14))); }
      if (does('run') && step.play) {
        const e = ease(part(t, ...RUNS.play)), to = { u: play.u, h: play.h + .8, v: play.v + 1.2 * play.size, size: play.size };
        if (e < 1) put(pieceOf(step.play), arc(cellOf(step.play), to, e, 1.8), stay * (1 - ease(part(e, .78, 1))));
      }
    }
  }
  function segment(before, then, step, t) {
    const at = step ? lerp(before.play, then.play, ease(part(t, .86, 1))) : before.play;
    return (at - .5) * LONG / 10 + Math.sin(state.clock[state.who] * .9) * .5;
  }

  let owed = 0;
  function tick(dt, jump) {
    let moved = false;
    for (const name in state.want) {
      const goal = state.want[name], value = state.lift[name] || 0;
      if (Math.abs(goal - value) < .004) { if (value !== goal) { state.lift[name] = goal; moved = true; } continue; }
      state.lift[name] = jump ? goal : value + (goal - value) * (1 - Math.exp(-dt * 13));
      moved = true;
    }
    if (jump || dt <= 0 || state.spent > 60) return moved;
    const facts = now();
    let live = facts.cut || facts.spot.includes('wait') || facts.reading !== null;
    NUMBERS.forEach((_, i) => { if (runs(facts, i)) { state.clock[i] += dt; live = true; } });
    state.spin += dt * 4.6;
    state.spent += dt;
    owed += dt;
    if (live && owed > .08) { owed = 0; return true; }
    return moved;
  }

  function anchor(name) {
    const edge = (at, h) => ({ u: at[0], h: FLOOR + h, v: at[1] });
    if (name === 'ssd') return edge([P.ssd[0], P.ssd[1] + P.ssd[3] / 2], .5);
    if (name === 'memory') return edge([P.memory[0], P.memory[1] + P.memory[3] / 2], .5);
    if (files[name]) return { u: P[name][0], h: files[name].position.y + .3, v: P[name][1] + FILE.d / 2 * P.file };
    if (/^under(app|film)$/.test(name)) return edge([P[name.slice(5)][0], P[name.slice(5)][1] - FILE.d / 2 * P.file], .5);
    if (/^(proc|end|foot|tag)\d$/.test(name)) {
      const i = Number(name.slice(-1)), at = base(i), kind = name.slice(0, -1);
      if (kind === 'proc') return { u: at.u, h: FLOOR + .9, v: at.v + P.deep / 2 * at.size };
      if (kind === 'foot') return { u: at.u, h: FLOOR + .3, v: at.v - P.deep / 2 * at.size };
      if (kind === 'end') return { u: at.u, h: FLOOR + .4, v: at.v - (P === PLACES.tall ? .9 : 1.3) * at.size };
      const p = tags[i].position; return { u: p.x, h: p.y + .2, v: -p.z + TAG.d / 2 * P.tag };
    }
    if (name === 'ready' || name === 'wait') return edge([P[name][0], P[name][1] + P.pad[1] / 2], .3);
    if (name === 'cpu') return edge([P.cpu[0], P.cpu[1] + P.board[1] / 2], .5);
    if (name === 'inner') return edge([P.inner[0], P.inner[1] + P.inner[3] / 2], .5);
    if (name === 'down' || name === 'play') { const at = pose(name); return { u: at.u, h: at.h + .4, v: at.v + CHIP.d / 2 * at.size }; }
    if (name === 'share') { const at = pose(name); return { u: at.u, h: at.h + .4, v: at.v + SHARE.d / 2 * at.size }; }
    if (name === 'undershare') { const at = pose('share'); return { u: at.u, h: at.h, v: at.v - SHARE.d / 2 * at.size }; }
    return { u: 0, h: 0, v: 0 };
  }

  function spotOf(name) {
    if (files[name]) return [P[name][0], P[name][1], FILE.w * P.file, FILE.d * P.file, FLOOR + .42 + FILE.h * P.file];
    if (/^(proc|end)\d$/.test(name)) { const at = base(Number(name.slice(-1))); return [at.u, at.v, TRAY.w * at.size, P.deep * at.size, name[0] === 'e' ? FLOOR + .42 : at.h + TRAY.h * at.size]; }
    if (/^tag\d$/.test(name)) { const mesh = tags[Number(name.slice(-1))], p = mesh.position, size = mesh.scale.x; return [p.x, -p.z, TAG.w * size, TAG.d * size, p.y + TAG.h / 2 * size]; }
    if (name === 'ready' || name === 'wait') return [...P[name], ...P.pad, FLOOR + .2];
    if (name === 'cpu') return [...P.cpu, ...P.board, FLOOR + .3];
    if (name === 'down' || name === 'play') { const at = pose(name); return [at.u, at.v, CHIP.w * at.size, CHIP.d * at.size, at.h + .26 * at.size]; }
    if (name === 'share') { const at = pose(name); return [at.u, at.v, SHARE.w * at.size, Math.max(SHARE.d * at.size, TAG.d * P.size), at.h + .2 * at.size]; }
    return null;
  }
  function touching() {
    const facts = now(), list = [];
    if (facts.play && Math.max(state.split, state.zoom) > .9) list.push('down', 'play', 'share');
    if (state.zoom > .5) return list;
    NUMBERS.forEach((_, i) => { if (facts.life[i]) list.push((facts.life[i] === 1 ? 'proc' : 'end') + i); });
    list.push('app', 'film');
    if (state.strip > .9) list.push('ready', 'cpu', 'wait');
    return list;
  }
  function hit(caster, world) {
    let best = null, near = Infinity;
    const at = new THREE.Vector3();
    for (const name of touching()) {
      const [u, v, w, d, h] = spotOf(name);
      if (!caster.ray.intersectBox(new THREE.Box3().setFromPoints([world(u - w / 2, 0, v - d / 2), world(u + w / 2, h, v + d / 2)]), at)) continue;
      const far = at.distanceTo(caster.ray.origin);
      if (far < near - 1e-6) { best = name; near = far; }
    }
    return best;
  }
  function outline(name) {
    const spot = spotOf(name);
    if (!spot) return [];
    const [u, v, w, d, h] = spot, pad = .14;
    return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => tools.world(u + x * (w / 2 + pad), h, v + z * (d / 2 + pad)));
  }
  function prepare() {
    trays.forEach(tray => write(tray, 0));
    return [appSkin, filmSkin, ...tags.map(mesh => mesh.material), ...pieces.map(mesh => mesh.material), { map: scenery }, { map: boatMap }];
  }
  function setLayout(name) { P = PLACES[name]; }
  const vital = [files.app, files.film, copies.app, copies.film, ...tags, ...chips, ...pieces];
  return { group, state, now, numbers: NUMBERS, refresh, tick, anchor, hit, outline, touching, prepare, setLayout, vital };
}
